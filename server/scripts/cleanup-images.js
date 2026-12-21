/**
 * Finds uploaded image files (in UPLOAD_DIR) that no product, category, collection or order uses,
 * e.g. a photo uploaded in the admin form that was then never saved.
 *
 *   npm run images:cleanup            → only lists them (nothing is deleted)
 *   npm run images:cleanup -- --delete → deletes them
 *
 * Files newer than 24 hours are always skipped, so a form being filled in right now is safe.
 * Only applies to local storage; with Cloudinary, unused files can be reviewed in its Media Library.
 */
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { Product, Category, Collection, Order } from '../src/models/index.js';
import { UPLOAD_DIR, deleteImages, storageRef } from '../src/services/upload.service.js';

const DELETE = process.argv.includes('--delete');
const MIN_AGE_MS = 24 * 60 * 60 * 1000;

await mongoose.connect(env.mongoUri);
const used = new Set(
  [
    ...(await Product.distinct('images')),
    ...(await Product.distinct('variants.images')),
    ...(await Category.distinct('image')),
    ...(await Category.distinct('bannerImage')),
    ...(await Collection.distinct('image')),
    ...(await Collection.distinct('bannerImage')),
    ...(await Order.distinct('items.image')),
  ].map((u) => (u.startsWith('http') ? new URL(u).pathname : u)),
);

const unused = [];
for (const folder of await readdir(UPLOAD_DIR).catch(() => [])) {
  for (const file of await readdir(join(UPLOAD_DIR, folder)).catch(() => [])) {
    const url = `/uploads/${folder}/${file}`;
    if (!storageRef(url) || used.has(url)) continue;
    if (Date.now() - (await stat(join(UPLOAD_DIR, folder, file))).mtimeMs < MIN_AGE_MS) continue;
    unused.push(url);
  }
}

console.log(`${unused.length} unused uploaded image(s) in ${UPLOAD_DIR}`);
for (const u of unused) console.log('  ' + u);
if (unused.length && DELETE) {
  await deleteImages(unused);
  console.log('Deleted.');
} else if (unused.length) {
  console.log('\nNothing deleted. Run again with --delete to remove them.');
}
await mongoose.disconnect();
