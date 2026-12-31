import {STOCK} from './data.js';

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
export function svg(attrs, ...paths) {
  const make = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const e = make('svg', attrs);
  e.append(...paths.map(p => make(p.r ? 'circle' : 'path', p)));
  return e;
}
export const icon = (...paths) => svg({viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true'}, ...paths);
export const cross = () => icon({d: 'M6 6l12 12M18 6 6 18'});
export const mark = () => icon({d: 'M6 4h12v16l-6-4-6 4z'});
export const tick = () => icon({d: 'm5 13 4 4L19 7'});
export const letter = () => icon({d: 'M3 6h18v12H3z'}, {d: 'm3 7 9 6 9-6'});
export const flag = () => icon({d: 'M6 21V4h12l-3 4.5 3 4.5H6'});
export const send = () => icon({d: 'M12 15V4M8 8l4-4 4 4'}, {d: 'M6 12v8h12v-8'});
export const lens = () => icon({r: 7, cx: 11, cy: 11}, {d: 'm20 20-4-4'});

export const money = n => '$' + n.toLocaleString('en-AU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
// a sold-out listing whose last price can't be right has none: see group() in data.js
export const amount = n => n < Infinity ? money(n) : h('span', {class: 'mut noprice'}, 'No price');
export const plural = (n, w) => `${n.toLocaleString('en-AU')} ${w}${n === 1 ? '' : 's'}`;
export const day = (d, year) => new Date(d * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', timeZone: 'UTC', ...(year ? {year: 'numeric'} : {})});
export function ago(seconds) {
  const m = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  return m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago';
}
export const productLink = g => g.slug ? '/product/' + g.slug : '/product?' + new URLSearchParams({id: g.key}); // the second is for when split.mjs hasn't named it
export const status = s => h('span', {class: 'st s-' + s}, STOCK[s]);

const SHAPE = {'Elite Trainer Box': 'etb', 'Pokémon Center ETB': 'etb', 'Booster Pack': 'pack', 'Sleeved Pack': 'pack', 'Booster Bundle': 'pack', 'Blister': 'pack', 'Tin': 'tin', 'Mini Tin': 'tin'};
// the box we draw when there's no photo: its shape, and which of the six colours it has. The same set always has the same colour
export const look = g => ({shape: SHAPE[g.type] || 'box', colour: [...(g.set || g.name)].reduce((n, c) => n + c.charCodeAt(0), 0) % 6 + 1});
export function picture(g, size = '') {
  const {shape: kind, colour} = look(g), box = h('div', {class: `th ${kind} c${colour} ${size}`});
  const shape = () => { box.classList.remove('photo'); box.replaceChildren(h('i')); };
  let u;
  try { u = new URL(g.image); } catch { /* no photo */ }
  if (!u || !/^https?:$/.test(u.protocol)) { shape(); return box; }
  if (u.pathname.includes('/cdn/shop/') || u.hostname === 'cdn.shopify.com') u.searchParams.set('width', {l: '800', s: '200'}[size] || '400');
  box.classList.add('photo');
  const small = size === 'l' && u.searchParams.has('width') && new URL(u); // one column shows the big photo small
  if (small) small.searchParams.set('width', '400');
  const img = h('img', {alt: '', ...(small ? {srcset: `${small.href} 400w, ${u.href} 800w`, sizes: '(max-width: 1040px) 180px, 480px'} : {}), loading: size === 'l' ? null : 'lazy', decoding: 'async'});
  img.onerror = shape;
  img.setAttribute('src', u.href);
  box.append(img);
  return box;
}

const ACT = {in: 'Buy', listed: 'Check stock', preorder: 'Pre-order', sold: 'View'};
export function shopLink(i, long) {
  if (!/^https?:\/\//.test(i.url)) return null;
  return h('a', {class: i.status === 'in' ? 'b' : 'b q', href: i.url, target: '_blank', rel: 'noopener', 'data-shop': true},
    long ? `${ACT[i.status]} at ${i.store}` : ACT[i.status], h('span', {class: 'hide'}, long ? ' (opens in a new tab)' : ` at ${i.store} (opens in a new tab)`));
}
