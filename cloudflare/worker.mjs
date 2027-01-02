// Answers every address on the site that isn't a file: the pages (see pages.mjs), the prices they read, the pictures shown with shared links (see
// picture.mjs), the sitemap, the visitor counts, reports of wrong matches, and the Unsubscribe button email apps show.
import * as config from '../.site/config.js'; // made by build.mjs just before this
import {answer, pictured, unavailable} from './pages.mjs';
import {draw} from './picture.mjs';
import {HEADERS, PAGE, policy} from './headers.mjs';

const {API, KEY} = config, SITE = 'https://pokeprice.org', PRICES = 'https://raw.githubusercontent.com/v0ssss/pokeprice/data/';
const CODE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FRESH = 2 * 60e3, KEEP = 86400; // use a small file for 2 minutes, and keep it a day in case GitHub doesn't answer
const send = (status, body, more) => new Response(body, {status, headers: {...HEADERS, ...more}});
// Cloudflare packs most things by itself, but not a page marked no-transform (see headers.mjs). Saying it's gzip makes it pack the page on its way out, to about a
// fifth of the size. Cloudflare can change the usual header that says what a browser can open, and keeps the browser's own words in `cf`.
const opensGzip = request => /\bgzip\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/.test(request.cf?.clientAcceptEncoding ?? request.headers.get('Accept-Encoding') ?? '');
const page = ({status, page}, request) => send(status, page, {'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': policy(page), 'Cache-Control': PAGE, Vary: 'Accept-Encoding', ...(opensGzip(request) ? {'Content-Encoding': 'gzip'} : {})});

// One of the small files, or null if there's no such file. GitHub's own mark for this version of it comes along as its ETag.
async function file(name, {env, origin, later}) {
  const cache = globalThis.caches?.default, key = `${origin}/_prices/${name}`, kept = await cache?.match(key);
  if (kept && Date.now() - kept.headers.get('X-Saved') < FRESH) return kept;
  let r;
  try { r = await fetch((env.PRICES || PRICES) + name, {headers: {'User-Agent': 'pokeprice.org'}, signal: AbortSignal.timeout(8000)}); } catch { /* the one we kept is next */ }
  if (r?.ok) {
    const body = await r.arrayBuffer(), tag = r.headers.get('ETag'), one = new Response(body, {headers: {'Cache-Control': `public, max-age=${KEEP}`, 'X-Saved': String(Date.now()), ...(tag ? {ETag: tag} : {})}});
    if (cache) later(cache.put(key, one.clone()).catch(() => { /* it's only a spare */ }));
    return one;
  }
  if (r?.status === 404) return null;
  if (kept) return kept;
  throw new Error('The prices can’t be read');
}
const read = async (name, tools) => (await file(name, tools))?.text() ?? null;

// The same files for the browser, so it never has to ask GitHub. Only the ones the site reads are passed on. A browser keeps each for a minute, and after
// that only downloads it again when it has changed. docs/prices.js goes to GitHub itself when this has no answer, such as after too many requests in a day.
const PRICE_FILE = /^((home|browse|open|shops|releases|price-report|history|card-prices)\.json|(search\.json|data\.json)\.gz|(product|set|type|shop)\/[a-z0-9-]{1,120}\.json|price-report\/\d{4}-\d\d-\d\d\.json)$/;
async function prices(name, request, tools) {
  const r = PRICE_FILE.test(name) ? await file(name, tools).catch(() => undefined) : null, tag = r?.headers.get('ETag'), plain = t => t?.replace(/^W\//, '');
  if (!r) return send(r === null ? 404 : 503, null, {'Cache-Control': 'no-store'});
  const about = {'Cache-Control': 'public, max-age=60', ...(tag ? {ETag: tag} : {})};
  return tag && plain(request.headers.get('If-None-Match')) === plain(tag) ? send(304, null, about) : send(200, r.body, {...about, 'Content-Type': name.endsWith('.gz') ? 'application/gzip' : 'application/json'});
}

// The picture shown with a shared link to a product. Cloudflare keeps each one for a day, so while it says the same thing it's only drawn once.
async function picture(name, tools) {
  const about = await pictured(name, file => read(file, tools));
  if (!about) return send(404);
  if (about.to) return send(301, null, {Location: tools.origin + about.to, 'Cache-Control': 'public, max-age=600'});
  const cache = globalThis.caches?.default, key = `${tools.origin}/_kept${about.link}`, kept = await cache?.match(key), png = kept ? kept.body : draw(about.words);
  if (cache && !kept) tools.later(cache.put(key, new Response(png, {headers: {'Cache-Control': `public, max-age=${KEEP}`}})).catch(() => { /* it's drawn again next time */ }));
  return send(200, png, {'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=600'});
}

// Calls one of the functions in the database that need no login: see supabase/migrations. `more` is for the site's own key.
const call = (name, what, more) => fetch(`${API}/rest/v1/rpc/${name}`, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json', ...more}, body: JSON.stringify(what), signal: AbortSignal.timeout(10e3)});
// Counts and reports carry this, so the database knows they came from here. WORKER_KEY is a secret in Cloudflare: see stats.new_key() in supabase/migrations.
const ours = env => env.WORKER_KEY ? {'X-Worker-Key': env.WORKER_KEY.trim()} : {};
// Whether too many came from one internet address in the last minute. wrangler.jsonc has the limits. Cloudflare keeps that tally and drops it after the minute, and
// nothing here saves the address. One person can have a huge block of the newer, longer addresses, so those go by their first half, which says whose they are.
const home = ip => { if (!ip.includes(':')) return ip; const [a, b] = ip.split('::').map(s => s.split(':').filter(Boolean)); return [...a, ...Array(b ? Math.max(0, 8 - a.length - b.length) : 0).fill('0'), ...(b || [])].slice(0, 4).join(':'); };
async function tooMany(limit, request) {
  const ip = request.headers.get('CF-Connecting-IP');
  if (!limit || !ip) return false; // a preview has no limits
  try { return !(await limit.limit({key: home(ip)})).success; } catch { return false; } // trouble with the tally isn't the visitor's fault
}
const wait = () => send(429, null, {'Retry-After': '60'});
// What one of our own pages sent, or null if it came from anywhere else, is too long or can't be read. It stops reading at `most`, because the
// length someone says it has can be missing or wrong.
async function sentHere(request, url, most) {
  if (request.headers.get('Origin') !== url.origin || !request.body) return null;
  const reader = request.body.getReader(), words = new TextDecoder();
  let text = '';
  try {
    for (let part; !(part = await reader.read()).done;) if ((text += words.decode(part.value, {stream: true})).length > most) return null;
    return JSON.parse(text);
  } catch { return null; }
}

// The press of an email app's own Unsubscribe button comes here without opening a page. Opened in a browser, the address is the site's
// unsubscribe page, with the code after the # so it isn't sent again. The one in the weekly price report only stops that email.
async function unsubscribe(request, url) {
  const token = url.searchParams.get('token') || '', only = url.searchParams.get('only') === 'report';
  if (request.method !== 'POST') return send(302, null, {Location: `${url.origin}/unsubscribe#${new URLSearchParams({token, ...(only ? {only: 'report'} : {})})}`});
  if (!CODE.test(token)) return send(400);
  return send((await call('unsubscribe', {p_token: token, ...(only ? {p_only: 'report'} : {})})).ok ? 200 : 502);
}

// docs/count.js sends one of these for each page opened and each link to a shop followed. This passes on the page or the shop, and whether it's a
// new visit. Who sent it stops here: the database only ever hears from Cloudflare. The patterns are the same as in count_visit() there.
const PAGES = /^\/([a-z-]{1,20}|(product|set|type|shop)\/[a-z0-9-]{1,120})?$/, SHOP = /^(?=.{4,100}$)[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63}){1,4}$/;
const ROBOT = /(?<!cu)bot|crawl|spider|slurp|preview|headless|lighthouse/i; // Cubot makes phones
async function count(request, url, env, later) {
  const {page, shop, visit} = await sentHere(request, url, 300) || {}, isPage = typeof page === 'string' && PAGES.test(page), isShop = typeof shop === 'string' && SHOP.test(shop);
  if (isPage === isShop) return send(400);
  if (API && !ROBOT.test(request.headers.get('User-Agent') || 'bot')) {
    if (await tooMany(env.COUNTS, request)) return wait();
    later(call('count_visit', isPage ? {p_page: page, p_visit: visit === true} : {p_shop: shop}, ours(env))
      .then(r => { if (!r.ok) console.error('A count wasn’t saved:', r.status); }, () => console.error('A count wasn’t saved')));
  }
  return send(204);
}

// docs/wrong-match.js sends one of these when someone reports a listing. This passes on what they said and nothing about them. The database
// decides if it makes sense, and stops at 200 a day.
async function wrongMatch(request, url, env) {
  const {product, url: listing, why, note} = await sentHere(request, url, 4000) || {};
  if (!API || [product, listing, why, note].some(s => typeof s !== 'string')) return send(400);
  if (await tooMany(env.REPORTS, request)) return wait();
  const r = await call('report_match', {p_product: product, p_url: listing, p_why: why, p_note: note}, ours(env)).catch(() => null);
  if (r?.ok || [400, 429].includes(r?.status)) return send(r.ok ? 204 : r.status);
  console.error('A report wasn’t saved:', r?.status);
  return send(502);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname;
    if (path === '/unsubscribe' && API && (request.method === 'POST' || url.searchParams.has('token'))) return unsubscribe(request, url);
    if (path === '/count' && request.method === 'POST') return count(request, url, env, job => ctx.waitUntil(job));
    if (path === '/wrong-match' && request.method === 'POST') return wrongMatch(request, url, env);
    if (!['GET', 'HEAD'].includes(request.method)) return send(405);
    if (url.hostname === 'www.pokeprice.org') return send(301, null, {Location: SITE + path + url.search});
    if (path !== '/' && path.endsWith('/')) return send(301, null, {Location: url.origin + path.replace(/\/+$/, '') + url.search});
    const tools = {env, origin: url.origin, later: job => ctx.waitUntil(job)};
    if (path === '/sitemap.xml') {
      const list = await read('sitemap.xml', tools).catch(() => undefined);
      return list ? send(200, list, {'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600'}) : send(list === null ? 404 : 503);
    }
    const [, pictureOf] = /^\/picture\/([a-z0-9-]{1,120})\.png$/.exec(path) || [];
    if (pictureOf) return picture(pictureOf, tools).catch(e => { console.error(e.message); return send(302, null, {Location: `${url.origin}/share.png`}); }); // the site's own will do
    if (path.startsWith('/prices/')) return prices(path.slice(8), request, tools);
    if (/\.\w+$/.test(path)) return env.ASSETS.fetch(request); // a file that isn't there

    const shell = await (await env.ASSETS.fetch(new URL('/', url))).text();
    let result;
    try { result = await answer(path, url.search, {shell, read: name => read(name, tools), about: config}); } catch (e) { console.error(e.message); result = unavailable(shell, path); }
    // an old address. Browsers may only remember this for a while, because better matching could change it again
    return result.to ? send(301, null, {Location: url.origin + result.to, 'Cache-Control': 'public, max-age=600'}) : page(result, request);
  },
};
