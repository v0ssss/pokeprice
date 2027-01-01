// Counts pages opened, visits and clicks to shops. Only a total for each day is kept: the privacy policy says what, so change that first.
// Nothing here says who someone is. It sets no cookies, and never sends search words or anything about an account. It keeps nothing in the browser
// either, unless someone asks not to be counted at /my-visits (myVisits() in legal.js). Then that's what it keeps.
import * as config from './config.js';

const OFF = 'pp-uncounted';
export const counted = () => { try { return localStorage.getItem(OFF) !== 'yes'; } catch { return true; } };
export const setCounted = yes => { if (yes) localStorage.removeItem(OFF); else localStorage.setItem(OFF, 'yes'); }; // an error means this browser won't keep it

const send = what => { if (config.COUNTS && !navigator.webdriver && counted()) navigator.sendBeacon?.('/count', JSON.stringify(what)); };

// A visit starts when someone comes from another site or opens this one directly, not when they refresh or go back.
let last, visit = performance.getEntriesByType('navigation')[0]?.type === 'navigate' && !document.referrer.startsWith(location.origin + '/');
export function page(path) {
  if (document.prerendering) return document.addEventListener('prerenderingchange', () => page(path), {once: true}); // the browser got it ready, but nobody has seen it
  if (path === last || path === '/my-visits') return; // the same page, drawn again with newer prices. Or the page for not being counted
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
