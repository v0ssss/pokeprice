// Shows the site on this computer the way Cloudflare does, with today's live prices split into small files here. preview.py starts it.
//     node cloudflare/preview.mjs [port] [folder with data.json, history.json and names.json, instead of the live ones]
import {createServer} from 'node:http';
import {existsSync, readFileSync, statSync} from 'node:fs';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync, gzipSync} from 'node:zlib';
import {split} from '../split.mjs';
import {HEADERS, PAGE} from './headers.mjs';

await import('./build.mjs'); // makes .site/
const {default: worker} = await import('./worker.mjs');
const LIVE = 'https://raw.githubusercontent.com/v0ssss/pokeprice/data/', SITE = fileURLToPath(new URL('../.site/', import.meta.url)), port = Number(process.argv[2]) || 8000, folder = process.argv[3];
const KINDS = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.xml': 'application/xml'};

async function get(name) {
  if (folder) return existsSync(`${folder}/${name}`) ? readFileSync(`${folder}/${name}`) : null;
  const r = await fetch(LIVE + name, {signal: AbortSignal.timeout(60e3)});
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
const [prices, history, names] = await Promise.all([get(folder ? 'data.json' : 'data.json.gz'), get('history.json'), get('names.json')]);
if (!prices) { console.error('Today’s prices didn’t load. Check your connection, then try again.'); process.exit(1); }
const data = folder ? prices : gunzipSync(prices), text = b => JSON.parse(b || '{}');
const files = split({data: text(data), past: text(history), old: text(names)}).set('history.json', history || '{}').set('data.json.gz', gzipSync(data));

const file = path => { const at = SITE + (path === '/' ? 'index.html' : path.slice(1)); return !path.includes('..') && existsSync(at) && statSync(at).isFile() ? readFileSync(at) : null; };
const site = async request => { // what Cloudflare does for a file
  const path = new URL(request.url ?? request).pathname, body = path === '/config.js' ? readFileSync(SITE + 'config.js', 'utf8').replace(/export const PRICES = .*/, "export const PRICES = location.origin + '/data/';") : file(path);
  return new Response(body, {status: body ? 200 : 404, headers: {...HEADERS, 'Content-Type': KINDS[path === '/' ? '.html' : extname(path)] || 'application/octet-stream', 'Cache-Control': path === '/' ? PAGE : 'no-store'}});
};
const env = {PRICES: `http://localhost:${port}/data/`, ASSETS: {fetch: site}};

createServer(async (req, res) => {
  const url = new URL(`http://${req.headers.host}${req.url}`), path = decodeURIComponent(url.pathname);
  let r;
  try {
    const small = path.startsWith('/data/') && files.get(path.slice(6));
    r = small ? new Response(small) : path.startsWith('/data/') ? new Response('', {status: 404}) : file(path) ? await site(url) : await worker.fetch(new Request(url, {method: req.method}), env, {waitUntil() {}});
  } catch (e) { console.error(e); r = new Response('Something went wrong here', {status: 500}); }
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`Ready: http://localhost:${port}`));
