// Answers every address on the site that isn't a file: the pages (see pages.mjs), the sitemap, and the Unsubscribe button email apps show.
import {API, KEY} from '../.site/config.js'; // made by build.mjs just before this
import {answer, unavailable} from './pages.mjs';
import {HEADERS, PAGE} from './headers.mjs';

const SITE = 'https://pokeprice.org', PRICES = 'https://raw.githubusercontent.com/v0ssss/pokeprice/data/';
const CODE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FRESH = 2 * 60e3, KEEP = 86400; // use a small file for 2 minutes, and keep it a day in case GitHub doesn't answer
const send = (status, body, more) => new Response(body, {status, headers: {...HEADERS, ...more}});
const page = ({status, page}) => send(status, page, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': PAGE});

// one of the small files, as text, or null if there's no such file
async function read(name, {env, origin, later}) {
  const cache = globalThis.caches?.default, key = `${origin}/_prices/${name}`, kept = await cache?.match(key);
  if (kept && Date.now() - kept.headers.get('X-Saved') < FRESH) return kept.text();
  let r;
  try { r = await fetch((env.PRICES || PRICES) + name, {headers: {'User-Agent': 'pokeprice.org'}, signal: AbortSignal.timeout(8000)}); } catch { /* the one we kept is next */ }
  if (r?.ok) {
    const text = await r.text();
    if (cache) later(cache.put(key, new Response(text, {headers: {'Cache-Control': `public, max-age=${KEEP}`, 'X-Saved': String(Date.now())}})).catch(() => { /* it's only a spare */ }));
    return text;
  }
  if (r?.status === 404) return null;
  if (kept) return kept.text();
  throw new Error('The prices can’t be read');
}

// The press of an email app's own Unsubscribe button comes here without opening a page. Opened in a browser, the address is the site's
// unsubscribe page, with the code after the # so it isn't sent again.
async function unsubscribe(request, url) {
  const token = url.searchParams.get('token') || '';
  if (request.method !== 'POST') return send(302, null, {Location: `${url.origin}/unsubscribe#${new URLSearchParams({token})}`});
  if (!CODE.test(token)) return send(400);
  const r = await fetch(`${API}/rest/v1/rpc/unsubscribe`, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({p_token: token})});
  return send(r.ok ? 200 : 502);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname;
    if (path === '/unsubscribe' && API && (request.method === 'POST' || url.searchParams.has('token'))) return unsubscribe(request, url);
    if (!['GET', 'HEAD'].includes(request.method)) return send(405);
    if (url.hostname === 'www.pokeprice.org') return send(301, null, {Location: SITE + path + url.search});
    if (path !== '/' && path.endsWith('/')) return send(301, null, {Location: url.origin + path.replace(/\/+$/, '') + url.search});
    const tools = {env, origin: url.origin, later: job => ctx.waitUntil(job)};
    if (path === '/sitemap.xml') {
      const list = await read('sitemap.xml', tools).catch(() => undefined);
      return list ? send(200, list, {'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600'}) : send(list === null ? 404 : 503);
    }
    if (/\.\w+$/.test(path)) return env.ASSETS.fetch(request); // a file that isn't there

    const shell = await (await env.ASSETS.fetch(new URL('/', url))).text();
    let result;
    try { result = await answer(path, url.search, {shell, read: name => read(name, tools)}); } catch (e) { console.error(e.message); result = unavailable(shell, path); }
    // an old address. Browsers may only remember this for a while, because better matching could change it again
    return result.to ? send(301, null, {Location: url.origin + result.to, 'Cache-Control': 'public, max-age=600'}) : page(result);
  },
};
