// Shows the site on this computer the way Cloudflare does, with today's live prices split into small files here. preview.py starts it.
//     node cloudflare/preview.mjs [port] [folder with data.json, history.json, days.json.gz, names.json, price-reports.json and photos.json, instead of the live ones]
// It prints what the visitor counts would add. They're only saved when preview.py gives it the test database, in TEST_API and TEST_KEY.
import {createServer} from 'node:http';
import {existsSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync, gzipSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {split, websites, corrected} from '../split.mjs';
import {ask, cardLists, firstPrices, refresh} from '../card-prices.mjs';
import {HEADERS, PAGE} from './headers.mjs';

await import('./build.mjs'); // makes .site/
const CONFIG = new URL('../.site/config.js', import.meta.url), {TEST_API = '', TEST_KEY = ''} = process.env;
const config = more => Object.entries(more).reduce((text, [k, v]) => text.replace(new RegExp(`export const ${k} = '';`), () => `export const ${k} = ${v};`), readFileSync(CONFIG, 'utf8'));
if (TEST_API) writeFileSync(CONFIG, config({API: JSON.stringify(TEST_API), KEY: JSON.stringify(TEST_KEY)}));
const {default: worker} = await import('./worker.mjs');
const LIVE = 'https://raw.githubusercontent.com/v0ssss/pokeprice/data/', SITE = fileURLToPath(new URL('../.site/', import.meta.url)), port = Number(process.argv[2]) || 8000, folder = process.argv[3];
const KINDS = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.xml': 'application/xml', '.webmanifest': 'application/manifest+json'};

async function get(name) {
  if (folder) return existsSync(`${folder}/${name}`) ? readFileSync(`${folder}/${name}`) : null;
  const r = await fetch(LIVE + name, {signal: AbortSignal.timeout(60e3)});
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
const [prices, history, days, names, reports, sizes] = await Promise.all([get(folder ? 'data.json' : 'data.json.gz'), get('history.json'), get('days.json.gz'), get('names.json'), get('price-reports.json'), get('photos.json')]);
if (!prices) { console.error('Today’s prices didn’t load. Check your connection, then try again.'); process.exit(1); }
const data = folder ? prices : gunzipSync(prices), text = b => JSON.parse(b || '{}');
const files = split({data: text(data), past: text(history), days: text(days && gunzipSync(days)), old: text(names), sites: websites(), reports: text(reports), wrong: corrected(), sizes: text(sizes)}).set('history.json', history || '{}').set('data.json.gz', gzipSync(data));

// What cards sell for. Until the live site has a record of them, this reads them here, and keeps them so they're asked for once a day at most.
async function cards() {
  const live = await get('card-prices.json').catch(() => null), docs = fileURLToPath(new URL('../docs', import.meta.url)), here = tmpdir() + '/pokeprice-card-prices.json';
  if (live || folder) return live;
  let old = firstPrices(docs);
  try { old = JSON.parse(readFileSync(here, 'utf8')); } catch { /* the first time */ }
  console.error('Reading what cards sell for. The first time takes about 20 seconds.'); // preview.py only shows this kind before the site is ready
  try { const {record} = await refresh(old, cardLists(docs), ask); writeFileSync(here, JSON.stringify(record)); return JSON.stringify(record); } catch { console.log('Card prices didn’t load, so the page for opening packs has only the newest sets.'); return null; }
}
const sold = await cards();
if (sold) files.set('card-prices.json', sold);

const file = path => { const at = SITE + (path === '/' ? 'index.html' : path.slice(1)); return !path.includes('..') && existsSync(at) && statSync(at).isFile() ? readFileSync(at) : null; };
const site = async request => { // what Cloudflare does for a file
  const path = new URL(request.url ?? request).pathname, body = path === '/config.js' ? config({PRICES: "location.origin + '/data/'", COUNTS: "'on'"}) : file(path);
  return new Response(body, {status: body ? 200 : 404, headers: {...HEADERS, 'Content-Type': KINDS[path === '/' ? '.html' : extname(path)] || 'application/octet-stream', 'Cache-Control': path === '/' ? PAGE : 'no-store'}});
};
const env = {PRICES: `http://localhost:${port}/data/`, ASSETS: {fetch: site}};

createServer(async (req, res) => {
  const url = new URL(`http://${req.headers.host}${req.url}`), path = decodeURIComponent(url.pathname);
  let r, sent;
  if (req.method === 'POST') { sent = ''; for await (const part of req) sent += part; }
  try {
    const small = path.startsWith('/data/') && files.get(path.slice(6));
    r = small ? new Response(small) : path.startsWith('/data/') ? new Response('', {status: 404}) : file(path) ? await site(url) : await worker.fetch(new Request(url, {method: req.method, headers: sent === undefined ? {} : {'Origin': req.headers.origin || '', 'User-Agent': req.headers['user-agent'] || '', 'Content-Length': String(sent.length)}, body: sent}), env, {waitUntil() {}});
    if (path === '/count' && sent !== undefined) console.log(r.status === 204 ? 'Counted:' : 'Not counted:', sent.slice(0, 200));
  } catch (e) { console.error(e); r = new Response('Something went wrong here', {status: 500}); }
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`Ready: http://localhost:${port}`));
