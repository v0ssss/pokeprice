// Makes every product about the same size in its white circle, however much blank space a shop leaves around its photo.
// The price check looks at each photo once and saves where the product is in it: [left, top, width, height], in thousandths of the square the photo just
// fits in. It keeps only those numbers, in photos.json, never the photo. split.mjs puts what to do about them after a # in the photo's address, which goes wherever the
// photo does: #145.2.-1 means 145% as wide as the circle, 2 steps right and 1 up. photo() in docs/ui.js turns that into classes, because the site's own
// rules don't allow styles in a page, and docs/style.css has one for each number here. test.mjs checks that it has them all.
export const SIZES = [54, 57, 60, 63, 67, 71, 75, 79, 84, 89, 94, 100, 106, 112, 119, 126, 134, 142, 150, 159, 169, 179, 190, 201, 213, 226, 239, 253];
export const STEPS = 12; // the furthest a photo can be moved, and each step is 2% of the circle

// A square product fills 54% of the circle's width, and a long one up to 68%. Its corners stay inside the circle.
export function fit([left, top, width, height]) {
  const w = width / 1000, h = height / 1000, want = 100 * Math.min(.54 / Math.sqrt(w * h), .68 / Math.max(w, h), .86 / Math.hypot(w, h)), size = SIZES.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a);
  const step = middle => Math.max(-STEPS, Math.min(STEPS, Math.round((.5 - middle / 1000) * size / 2))) || 0; // never -0
  return `#${size}.${step(left + width / 2)}.${step(top + height / 2)}`;
}
// `sizes` is that record: {"the photo's address": [left, top, width, height]}, or 0 for a photo that couldn't be measured
export function measured(image, sizes = {}) {
  const box = image && sizes[image];
  return Array.isArray(box) && box.length === 4 && box.every(n => n >= 0 && n <= 1000) && box[2] && box[3] ? image.split('#')[0] + fit(box) : image;
}
