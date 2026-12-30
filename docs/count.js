// Counts pages opened, visits and clicks to shops. Only a total for each day is kept: the privacy policy says what, so change that first.
// Nothing here says who someone is. It sets no cookies, keeps nothing in the browser, and never sends search words or anything about an account.
import * as config from './config.js';

const send = what => { if (config.COUNTS && !navigator.webdriver) navigator.sendBeacon?.('/count', JSON.stringify(what)); };

// A visit starts when someone comes from another site or opens this one directly, not when they refresh or go back.
let last, visit = performance.getEntriesByType('navigation')[0]?.type === 'navigate' && !document.referrer.startsWith(location.origin + '/');
export function page(path) {
  if (document.prerendering) return document.addEventListener('prerenderingchange', () => page(path), {once: true}); // the browser got it ready, but nobody has seen it
  if (path === last) return; // the same page, drawn again with newer prices
  last = path;
  send({page: path, visit});
  visit = false;
}

// Links to shops carry data-shop: see shopLink() in ui.js. A middle click opens a new tab without being a "click".
function shop(e) {
  const link = e.target.closest?.('a[data-shop]');
  if (link && (e.type === 'click' ? e.detail < 2 : e.button === 1)) send({shop: new URL(link.href).hostname.replace(/^www\./, '')});
}
document.addEventListener('click', shop);
document.addEventListener('auxclick', shop);
