// The one address on the site that isn't a file. Email apps show their own Unsubscribe button and send its press here,
// without opening the page. Someone who opens the address in a browser gets the site's unsubscribe page.
import {API, KEY} from '../.site/config.js'; // made by build.mjs just before this

const CODE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const empty = status => new Response(null, {status});

export default {
  async fetch(request, env) {
    const url = new URL(request.url), token = url.searchParams.get('token') || '';
    if (url.pathname !== '/unsubscribe' || !API) return env.ASSETS.fetch(request);
    if (request.method === 'GET' || request.method === 'HEAD') return Response.redirect(`${url.origin}/#/unsubscribe?${new URLSearchParams({token})}`, 302);
    if (request.method !== 'POST') return empty(405);
    if (!CODE.test(token)) return empty(400);
    const r = await fetch(`${API}/rest/v1/rpc/unsubscribe`, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({p_token: token})});
    return empty(r.ok ? 200 : 502);
  },
};
