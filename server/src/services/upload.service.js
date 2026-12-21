import crypto from 'node:crypto';
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ApiError } from '../utils/ApiError.js';
import { slugify } from '../utils/text.js';

/**
 * Image storage for admin uploads (products, categories, collections, banners).
 *
 * Two backends, chosen automatically:
 *  • Cloudinary: when CLOUDINARY_URL is set (cloudinary://<api_key>:<api_secret>@<cloud_name>).
 *    Files live in Cloudinary, so they survive restarts and redeploys on any host.
 *  • Local disk (default): files are saved in UPLOAD_DIR and served at /uploads/...
 *    UPLOAD_DIR MUST point to a folder outside the deployed app (e.g. /home/<user>/dara-uploads),
 *    otherwise a redeploy replaces the folder and the images are lost.
 *
 * The database stores only the image URL. Either kind of URL can always be deleted later,
 * whichever backend is active now, so existing /uploads/... images keep working after a switch.
 */

/** Where uploaded images are stored on this server. Served publicly at /uploads/... */
export const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR || fileURLToPath(new URL('../../uploads', import.meta.url)));

const cloudinary = (() => {
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@([\w-]+)$/.exec(process.env.CLOUDINARY_URL || '');
  return m ? { apiKey: m[1], apiSecret: m[2], cloud: m[3], root: process.env.CLOUDINARY_FOLDER || 'dara' } : null;
})();
export const storageDriver = cloudinary ? 'cloudinary' : 'local';

/** Allowed target folders and the largest size (px) images in each are scaled down to. */
const FOLDERS = {
  products: 1600,
  categories: 1000,
  collections: 1600,
  banners: 2000,
};

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Formats sharp must actually detect in the file, so a renamed non-image is rejected even if its type header lies. */
const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/**
 * Converts an uploaded image to an optimised WebP (auto-rotated, scaled to fit the folder's
 * maximum size, metadata stripped) and stores it under a unique name.
 * Returns { url, id, width, height, size }: url is what the database stores, id the storage identifier.
 */
export async function saveImage(buffer, originalName, folder) {
  if (!Object.hasOwn(FOLDERS, folder)) throw ApiError.badRequest(`Unknown upload folder "${folder}"`);
  const max = FOLDERS[folder];
  const base = slugify(String(originalName || 'image').replace(/\.[^.]+$/, '')).slice(0, 60) || 'image';
  const name = `${base}-${crypto.randomBytes(4).toString('hex')}`;

  let output;
  try {
    const image = sharp(buffer, { failOn: 'error', limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!ALLOWED_FORMATS.includes(format)) throw new Error('unsupported format');
    output = await image
      .rotate()
      .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw ApiError.badRequest('This file could not be read as an image. Please upload a JPG, PNG or WebP.');
  }
  const { data, info } = output;

  if (cloudinary) {
    const result = await cloudinaryUpload(data, `${cloudinary.root}/${folder}`, name);
    return { url: result.secure_url, id: result.public_id, width: info.width, height: info.height, size: info.size };
  }

  const dir = join(UPLOAD_DIR, folder);
  await mkdir(dir, { recursive: true });
  // Write to a temporary name first, so a half-written file is never served.
  const file = join(dir, `${name}.webp`);
  await writeFile(`${file}.tmp`, data);
  await rename(`${file}.tmp`, file);
  const url = `/uploads/${folder}/${name}.webp`;
  return { url, id: url, width: info.width, height: info.height, size: info.size };
}

/**
 * Says whether an image URL was uploaded through this site (and so may be deleted by it).
 * Static /assets/... files, external links and anything else are never touched.
 */
export function storageRef(url) {
  if (typeof url !== 'string') return null;
  const local = /^\/uploads\/([a-z]+)\/([a-z0-9-]+\.webp)$/.exec(url);
  if (local && Object.hasOwn(FOLDERS, local[1])) return { driver: 'local', folder: local[1], file: local[2] };
  if (cloudinary) {
    const prefix = `https://res.cloudinary.com/${cloudinary.cloud}/image/upload/`;
    if (url.startsWith(prefix)) {
      const publicId = url
        .slice(prefix.length)
        .replace(/^v\d+\//, '')
        .replace(/\.[a-z0-9]+$/i, '');
      const [root, folder] = publicId.split('/');
      if (root === cloudinary.root && Object.hasOwn(FOLDERS, folder) && /^[\w/-]+$/.test(publicId)) return { driver: 'cloudinary', publicId };
    }
  }
  return null;
}

/**
 * Deletes stored images by URL. Only images this site uploaded are deleted; a file that is
 * already gone is fine. Never throws: a failed delete is logged and leaves a harmless extra file.
 */
export async function deleteImages(urls) {
  const results = await Promise.allSettled(
    [...new Set(urls)].map(async (url) => {
      const ref = storageRef(url);
      if (!ref) return;
      if (ref.driver === 'local') {
        const path = resolve(UPLOAD_DIR, ref.folder, ref.file);
        if (!path.startsWith(UPLOAD_DIR + sep)) return; // belt and braces: never leave the upload folder
        await unlink(path).catch((err) => {
          if (err.code !== 'ENOENT') throw err;
        });
      } else {
        await cloudinaryDestroy(ref.publicId);
      }
    }),
  );
  results.forEach((r, i) => r.status === 'rejected' && console.error(`[images] could not delete ${urls[i]}:`, r.reason?.message || r.reason));
}

// Cloudinary REST API (signed requests; no SDK needed)

function sign(params) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + cloudinary.apiSecret).digest('hex');
}

async function cloudinaryCall(action, params, file) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signed = { ...params, timestamp };
  const form = new FormData();
  for (const [k, v] of Object.entries(signed)) form.append(k, String(v));
  form.append('api_key', cloudinary.apiKey);
  form.append('signature', sign(signed));
  if (file) form.append('file', new Blob([file], { type: 'image/webp' }), 'image.webp');
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudinary.cloud}/image/${action}`, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `Cloudinary ${action} failed (${res.status})`);
  return body;
}

async function cloudinaryUpload(data, folder, name) {
  try {
    return await cloudinaryCall('upload', { folder, public_id: name, overwrite: 'false' }, data);
  } catch (err) {
    console.error('[images] Cloudinary upload failed:', err.message);
    throw new ApiError(502, 'The image could not be stored right now. Please try again.');
  }
}

async function cloudinaryDestroy(publicId) {
  const body = await cloudinaryCall('destroy', { public_id: publicId, invalidate: 'true' });
  if (body.result !== 'ok' && body.result !== 'not found') throw new Error(`Cloudinary destroy: ${body.result}`);
}
