import { Product, Category, Collection, Order } from '../models/index.js';
import { deleteImages, storageRef } from './upload.service.js';

/** Every image URL a product uses (its own photos and each finish's photos). */
export const productImages = (p) => [...(p?.images || []), ...(p?.variants || []).flatMap((v) => v.images || [])];
/** Image URLs a category or collection uses. */
export const entityImages = (item) => [item?.image, item?.bannerImage].filter(Boolean);

/** Is this URL still used anywhere in the catalogue or order history? */
async function inUse(url) {
  const [p, c, k, o] = await Promise.all([
    Product.exists({ $or: [{ images: url }, { 'variants.images': url }] }),
    Category.exists({ $or: [{ image: url }, { bannerImage: url }] }),
    Collection.exists({ $or: [{ image: url }, { bannerImage: url }] }),
    // Order history keeps its own copy of the item's image URL; keep those files so past orders still show a picture.
    Order.exists({ 'items.image': url }),
  ]);
  return Boolean(p || c || k || o);
}

/**
 * Call AFTER the database change has been saved, with the image URLs that were removed.
 * Deletes each uploaded file that nothing else still uses. Static /assets images, external
 * URLs and shared images are kept. Never throws, so cleanup can't fail a successful save.
 */
export async function releaseImages(urls) {
  try {
    const candidates = [...new Set(urls)].filter((u) => storageRef(u));
    const unused = [];
    for (const url of candidates) if (!(await inUse(url))) unused.push(url);
    if (unused.length) await deleteImages(unused);
  } catch (err) {
    console.error('[images] cleanup failed:', err.message);
  }
}

/** URLs in `before` that are not in `after`. */
export const removedImages = (before, after) => {
  const keep = new Set(after);
  return before.filter((u) => !keep.has(u));
};
