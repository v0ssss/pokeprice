import {STOCK, groupOf} from './data.js';
import {drawing} from './art.js';

// ---------- building blocks. Shop titles only ever go in as text, never as HTML ----------
export function h(tag, props, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  put(e, ...children);
  return e;
}
// replaces what's inside, skipping parts that were left out
export const put = (e, ...children) => e.replaceChildren(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
// one part of a drawing, such as a line
export function shape(tag, attrs, ...inside) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  e.append(...inside);
  return e;
}
// each part is one of those, or only what a path or a circle needs
export const svg = (attrs, ...parts) => shape('svg', attrs, ...parts.map(p => p.d ? shape('path', p) : p.r ? shape('circle', p) : p));
export const icon = (...paths) => svg({viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true'}, ...paths);
export const cross = () => icon({d: 'M6 6l12 12M18 6 6 18'});
export const mark = () => icon({d: 'M6 4h12v16l-6-4-6 4z'});
export const tick = () => icon({d: 'm5 13 4 4L19 7'});
export const letter = () => icon({d: 'M3 6h18v12H3z'}, {d: 'm3 7 9 6 9-6'});
export const flag = () => icon({d: 'M6 21V4h12l-3 4.5 3 4.5H6'});
export const send = () => icon({d: 'M12 15V4M8 8l4-4 4 4'}, {d: 'M6 12v8h12v-8'});
export const lens = () => icon({r: 7, cx: 11, cy: 11}, {d: 'm20 20-4-4'});

// Made once and kept, because toLocaleString() makes a new one for every price.
const CENTS = new Intl.NumberFormat('en-AU', {minimumFractionDigits: 2, maximumFractionDigits: 2}), WHOLE = new Intl.NumberFormat('en-AU');
// The cents are left out when they're .00, here and in price() below, so a price looks the same everywhere.
export const money = n => '$' + CENTS.format(n).replace('.00', '');
// a sold-out listing whose last price can't be right has none: see group() in data.js
export const amount = n => n < Infinity ? money(n) : h('span', {class: 'mut noprice'}, 'No price');
// A price the way the site draws it: a small $, the dollars, and raised cents if it has any. Screen readers get it as one piece.
export function splitPrice(n) {
  const full = money(n), [dollars, cents = ''] = full.slice(1).split('.');
  return {dollars, cents, full};
}
export function price(n) {
  if (!(n < Infinity)) return amount(Infinity);
  const {dollars, cents, full} = splitPrice(n);
  return h('span', {class: 'price'}, h('span', {class: 'hide'}, full), h('span', {'aria-hidden': 'true'}, h('i', null, '$'), dollars, cents ? h('sup', null, cents) : null));
}
export const plural = (n, w) => `${WHOLE.format(n)} ${w}${n === 1 ? '' : 's'}`;
// Written out here, because toLocaleDateString() is slow and the release calendar has a lot of days.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const day = (d, year, short) => { const on = new Date(d * 864e5), month = MONTHS[on.getUTCMonth()]; return `${on.getUTCDate()} ${short ? month.slice(0, 3) : month}${year ? ' ' + on.getUTCFullYear() : ''}`; }; // a list has short months, and a sentence has whole ones
export function ago(seconds) {
  const m = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  return m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago';
}
export const productLink = g => g.slug ? '/product/' + g.slug : '/product?' + new URLSearchParams({id: g.key}); // the second is for when split.mjs hasn't named it
export const status = s => h('span', {class: 'st s-' + s}, STOCK[s]);

// A slider. `set` gets each new number. A finger that's only scrolling past moves it first, and that isn't a choice, so then it goes back.
export function slider(attrs, set) {
  let was;
  const bar = h('input', {type: 'range', ...attrs, autocomplete: 'off', oninput: () => set(Number(bar.value)), onpointerdown: () => { was = Number(bar.value); }, onpointercancel: () => set(was)});
  return bar;
}

// where a shop's photo is, at about the size it's shown
function source(image, size) {
  let u;
  try { u = new URL(image); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  u.hash = '';
  if (u.pathname.includes('/cdn/shop/') || u.hostname === 'cdn.shopify.com') u.searchParams.set('width', {l: '800', s: '200'}[size] || '400');
  return u;
}
// What's after the # in a photo's address says how big it is in its circle and how far to move it: see photo-sizes.mjs. This is the classes for that. One
// that hasn't been measured yet has none, and goes in the middle at the usual size.
function placed(image) {
  const [, wide = 0, x, y] = /#(\d+)\.(-?\d+)\.(-?\d+)$/.exec(image) || [];
  return {wide, cls: wide ? `photo k${wide} x${x} y${y}` : 'photo'};
}
// A product's picture: a shop's own photo, or our drawing when no shop has one or it doesn't load. It always goes in a disc(), where its white background
// can't be seen. One with a dark background fills the circle instead. `says` is its words for someone who can't see it, for when nothing beside it has them.
export function photo(g, size = '', says = '') {
  const drawn = () => drawing(groupOf(g.type), g.set || g.name), {wide, cls} = placed(g.image);
  const u = source(g.image, wide > 110 ? size === 's' ? '' : 'l' : size); // one with a lot of blank space is drawn bigger, so it needs more dots
  if (!u) return h('img', {alt: '', src: drawn()});
  const small = size === 'l' && u.searchParams.has('width') && new URL(u); // a phone shows it smaller
  if (small) small.searchParams.set('width', '400');
  const instead = e => { if (e.target.className) { e.target.className = e.target.alt = ''; e.target.removeAttribute('srcset'); e.target.src = drawn(); } };
  return h('img', {class: g.dark ? 'photo whole' : cls, alt: says, ...(small ? {srcset: `${small.href} 400w, ${u.href} 800w`, sizes: '(max-width: 760px) 300px, 46vw'} : {}), ...(size === 'l' ? {fetchpriority: 'high'} : {loading: 'lazy'}), decoding: 'async', onerror: instead, src: u.href});
}
// Calls `ready` once a picture can be drawn straight away, which is a moment after it loads, and `lost` if it doesn't load
export const painted = (ready, lost) => ({decoding: 'async', onload: e => (e.target.decode ? e.target.decode() : Promise.resolve()).catch(() => { /* it's here anyway */ }).then(ready), onerror: lost});
// The white circle every product's picture goes in, in its own colours. `cls` says where the circle goes.
export const disc = (g, size, cls, says) => h('span', {class: cls ? `disc ${cls}` : 'disc'}, photo(g, size, says));
// only a photo, and an empty circle without one
export const face = image => { const u = source(image); return h('span', {class: 'face'}, h('span', {class: 'disc'}, u && h('img', {class: placed(image).cls, alt: '', decoding: 'async', src: u.href}))); };
export const picture = (g, size = '') => h('div', {class: `th type-${groupOf(g.type)} ${size}`.trim()}, disc(g, size));

const ACT = {in: 'Buy', listed: 'Check stock', preorder: 'Pre-order', sold: 'View'};
export function shopLink(i, long) {
  if (!/^https?:\/\//.test(i.url)) return null;
  return h('a', {class: i.status === 'in' || long && i.status !== 'sold' ? 'b' : 'b q', href: i.url, target: '_blank', rel: 'noopener', 'data-shop': true},
    long ? `${ACT[i.status]} at ${i.store}` : ACT[i.status], h('span', {class: 'hide'}, long ? ' (opens in a new tab)' : ` at ${i.store} (opens in a new tab)`));
}
