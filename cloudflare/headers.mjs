// Told to every browser: other sites can't show this one inside theirs, which could trick someone into pressing a button. Always use
// https here. Tell other sites which site someone came from, never which page. Nothing here needs a camera, microphone or location.
// build.mjs puts these on every file. Cloudflare doesn't add those to the pages worker.mjs makes, so it adds them itself.
export const HEADERS = {
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
// On a page, no-transform stops Cloudflare adding its own visitor counting script. The site counts for itself, in docs/count.js, and the privacy policy says how.
// It also stops Cloudflare packing the page, so worker.mjs sees to that.
export const PAGE = 'public, max-age=0, must-revalidate, no-transform';
