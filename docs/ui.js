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
export const money = n => '$' + CENTS.format(n);
// a sold-out listing whose last price can't be right has none: see group() in data.js
export const amount = n => n < Infinity ? money(n) : h('span', {class: 'mut noprice'}, 'No price');
// A price the way the site draws it: a small $, the dollars, and raised cents that are left out when they're .00. Screen readers get it in full.
export function splitPrice(n) {
  const full = money(n), [dollars, cents] = full.slice(1).split('.');
  return {dollars, cents: cents === '00' ? '' : cents, full};
}
export function price(n) {
  if (!(n < Infinity)) return amount(Infinity);
  const {dollars, cents, full} = splitPrice(n);
  return h('span', {class: 'price'}, h('span', {class: 'hide'}, full), h('span', {'aria-hidden': 'true'}, h('i', null, '$'), dollars, cents ? h('sup', null, cents) : null));
}
export const plural = (n, w) => `${WHOLE.format(n)} ${w}${n === 1 ? '' : 's'}`;
// Written out here, because toLocaleDateString() is slow and the release calendar has a lot of days.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const day = (d, year) => { const on = new Date(d * 864e5); return `${on.getUTCDate()} ${MONTHS[on.getUTCMonth()]}${year ? ' ' + on.getUTCFullYear() : ''}`; };
export function ago(seconds) {
  const m = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  return m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago';
}
export const productLink = g => g.slug ? '/product/' + g.slug : '/product?' + new URLSearchParams({id: g.key}); // the second is for when split.mjs hasn't named it
export const status = s => h('span', {class: 'st s-' + s}, STOCK[s]);

const SHAPE = {'Elite Trainer Box': 'etb', 'Pokémon Center ETB': 'etb', 'Booster Pack': 'pack', 'Sleeved Pack': 'pack', 'Booster Bundle': 'pack', 'Blister': 'pack', 'Tin': 'tin', 'Mini Tin': 'tin'};
// the box in the picture that goes with a shared link: its shape, and which of its six colours it has. The same set always has the same colour
export const look = g => ({shape: SHAPE[g.type] || 'box', colour: [...(g.set || g.name)].reduce((n, c) => n + c.charCodeAt(0), 0) % 6 + 1});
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
  if (u.pathname.includes('/cdn/shop/') || u.hostname === 'cdn.shopify.com') u.searchParams.set('width', {l: '800', s: '200'}[size] || '400');
  return u;
}
// A product's picture: a shop's own photo, or our drawing when no shop has one or it doesn't load. Put it on the colour of its kind, where style.css
// makes a photo's white background disappear. One with a dark background fills its place instead.
export function photo(g, size = '') {
  const drawn = () => drawing(groupOf(g.type), g.set || g.name), u = source(g.image, size);
  if (!u) return h('img', {alt: '', src: drawn()});
  const small = size === 'l' && u.searchParams.has('width') && new URL(u); // a phone shows it smaller
  if (small) small.searchParams.set('width', '400');
  const instead = e => { if (e.target.className) { e.target.className = ''; e.target.removeAttribute('srcset'); e.target.src = drawn(); } };
  return h('img', {class: g.dark ? 'photo whole' : 'photo', alt: '', ...(small ? {srcset: `${small.href} 400w, ${u.href} 800w`, sizes: '(max-width: 760px) 300px, 46vw'} : {}), loading: size === 'l' ? null : 'lazy', decoding: 'async', onerror: instead, src: u.href});
}
// only a photo, and an empty space without one
export const face = image => { const u = source(image); return h('span', {class: 'face'}, u && h('img', {alt: '', decoding: 'async', src: u.href})); };
export const picture = (g, size = '') => h('div', {class: `th type-${groupOf(g.type)} ${size}`.trim()}, photo(g, size));

const ACT = {in: 'Buy', listed: 'Check stock', preorder: 'Pre-order', sold: 'View'};
export function shopLink(i, long) {
  if (!/^https?:\/\//.test(i.url)) return null;
  return h('a', {class: i.status === 'in' || long && i.status !== 'sold' ? 'b' : 'b q', href: i.url, target: '_blank', rel: 'noopener', 'data-shop': true},
    long ? `${ACT[i.status]} at ${i.store}` : ACT[i.status], h('span', {class: 'hide'}, long ? ' (opens in a new tab)' : ` at ${i.store} (opens in a new tab)`));
}
