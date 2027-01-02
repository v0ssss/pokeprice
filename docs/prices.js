// Reads the prices. GitHub Actions saves them to the "data" branch, where split.mjs makes the small files, and on pokeprice.org Cloudflare passes them on
// (see prices() in cloudflare/worker.mjs). A page reads its own small file. Every product together is about 400 KB, so that's only read once someone
// searches or filters, or opens a page that needs it.
import * as config from './config.js';
import {group, fromIndex, fromFile} from './data.js';

export let data = null, groups = new Map(); // every product, once something needs them
export let past = {}; // what each product has cost, for the watchlist
export const files = new Map(), moves = new Map(); // products read from their own files, by address, and the products that old keys lead to now
export const sheets = new Map(); // the files behind the other pages, by name: {d, at}. `d` is null when there's no such file
export const OLD = 10 * 60e3; // how long before something is read again
let tell = () => {};
export const whenRead = fn => { tell = fn; }; // `fn` runs each time every product has been read, and hears if it's the first time

// A copy of the site on another account reads that account's prices. If Cloudflare can't pass a file on, it comes from GitHub, and so do the prices for
// browsers that can't open the small version.
const onGitHub = location.hostname.endsWith('.github.io');
const GITHUB = `https://raw.githubusercontent.com/${onGitHub ? location.hostname.split('.')[0] : 'v0ssss'}/${onGitHub && location.pathname.split('/')[1] || 'pokeprice'}/data/`, WHOLE = 'data.json';
async function grab(name) {
  const ours = config.PRICES && name !== WHOLE && await fetch(config.PRICES + name).catch(() => null);
  const r = ours && (ours.ok || ours.status === 404) ? ours : await fetch(GITHUB + name, {cache: 'no-cache'});
  if (!r.ok) throw new Error(r.status);
  return r;
}
export const read = async name => (await grab(name)).json();
const unzip = async name => new Response((await grab(name)).body.pipeThrough(new DecompressionStream('gzip'))).json();
// Every listing in full, about 1 MB. Only for when the small files are missing, the browser is too old to open them, or a lost watch has to be found.
export async function readAll() {
  const d = await (window.DecompressionStream ? unzip('data.json.gz').catch(() => read(WHOLE)) : read(WHOLE));
  return {data: d, groups: group(d)};
}
async function readIndex() {
  const d = await unzip('search.json.gz');
  return {data: d, groups: fromIndex(d)};
}
// Every product. Gives false when they can't be read and there are none from before.
let loading;
export const load = () => loading ??= (async () => {
  try {
    const now = await (window.DecompressionStream ? readIndex().catch(readAll) : readAll()), first = !data;
    if (data?.checked !== now.data.checked) {
      ({data, groups} = now);
      Object.entries(data.moved || {}).forEach(([key, to]) => moves.set(key, to));
      tell(first);
    }
  } catch { /* whoever asked says so */ }
  return Boolean(data);
})().finally(() => { loading = null; });
// The watchlist's pages show how prices have moved too. They work without it.
export const loadPast = () => read('history.json').then(d => { past = d; }, () => { /* the next one may work */ }).then(() => { loadPast.done = true; });

// one of the other pages' files. It's only read again after ten minutes, or when `now` says so
export async function sheet(name, now) {
  const kept = sheets.get(name);
  if (kept && !now && Date.now() - kept.at < OLD) return kept.d;
  const d = await read(name).catch(e => { if (e.message === '404') return null; if (kept) return kept.d; throw e; });
  sheets.set(name, {d, at: Date.now()});
  return d;
}

// one product's own file. An old address leads to the new one.
const asked = new Map();
export function keep(p) {
  files.set(p.slug, Object.assign(fromFile(p), {at: Date.now()}));
  (p.was || []).forEach(key => moves.set(key, p.key));
  return p;
}
export function file(name) {
  if (!asked.has(name)) asked.set(name, read(`product/${name}.json`).then(async p => { if (!p.to) return keep(p); const g = await file(p.to); files.set(name, g); return g; }).finally(() => asked.delete(name)));
  return asked.get(name);
}
export const known = key => groups.get(key) || key && [...files.values()].find(g => g?.key === key);
// the same product with every listing's title and link
export async function details(g) {
  if (g.items[0]?.url) return g;
  const kept = files.get(g.slug);
  if (kept && (data ? kept.checked >= data.checked : Date.now() - kept.at < OLD)) return kept;
  return file(g.slug).catch(e => { if (kept) return kept; throw e; });
}
