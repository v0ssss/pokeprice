// Phone notifications: what they say, and sending one to a browser. docs/sw.js shows it there.
// Each is scrambled for one browser (RFC 8291), so the service that passes it on can't read it, and signed with our key (RFC 8292).
import {createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign} from 'node:crypto';
import {address, money, named} from './email.mjs';

const sleep = ms => new Promise(done => setTimeout(done, ms));
// The services browsers use. Someone's browser says which, so never contact anywhere else. The phones table in supabase/migrations has the same
// list: change both together.
const SERVICES = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|[a-z0-9-]+\.push\.apple\.com)$/;
const KEEP = 12 * 3600; // seconds to keep trying a phone that's off. After that the price is old news

// ---------- what it says ----------
const at = i => `at ${i.store}`, one = i => i.one ? ` at ${i.store}` : '', was = i => i.was ? `, was ${money(i.was)}` : '';
const SAYS = {
  target: i => `At your price: ${money(i.price)}${i.status === 'preorder' ? ' on pre-order' : ''} ${at(i)}`,
  drop: i => `Down to ${money(i.price)} ${at(i)}${was(i)}`,
  rise: i => `Up to ${money(i.price)}${one(i)}${was(i)}`, // no shop is named for a dearer price, unless they watch that shop
  percent: i => `${i.price < i.was ? 'Down' : 'Up'} ${Math.round(Math.abs(i.price - i.was) / i.was * 100)}% to ${money(i.price)}${i.price < i.was ? ` ${at(i)}` : one(i)}${was(i)}`,
  stock: i => `In stock again ${at(i)} for ${money(i.price)}`,
  listed: i => `Listed again ${at(i)}. Check the stock with them`,
  pre: i => `Pre-orders are open ${at(i)} for ${money(i.price)}`,
  sold: i => `${i.status === 'sold' ? 'Sold out' : 'Not in stock any more'}${one(i)}`,
  now: i => `Your alerts are working. It’s ${money(i.price)} ${at(i)}`,
};
const LINES = 4;
const short = (s, most) => { const words = [...String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').trim()]; return words.length > most ? words.slice(0, most - 1).join('').trim() + '…' : words.join(''); };
// A shop's own photo of it, small, when that shop can make one small. Android shows it beside the words, and an iPhone shows our icon.
function photo(i) {
  let u;
  try { u = new URL(i.image); } catch { return ''; }
  if (u.protocol !== 'https:' || !u.pathname.includes('/cdn/shop/') && u.hostname !== 'cdn.shopify.com') return '';
  u.searchParams.set('width', '192');
  return u.href.length < 600 ? u.href : '';
}
// One notification for everything that changed. Tapping it opens the product, or the watchlist when there are several. A second one with the same
// `tag` takes the place of the first, so sending it again can't show it twice.
export function note({id, detail}) {
  const items = detail.items || [], [i] = items, when = items.length ? Math.min(...items.map(x => x.at)) : 0;
  const made = (title, lines, to, icon) => ({title: short(title, 100), body: lines.join('\n'), to, tag: id, ...(icon ? {icon} : {}), ...(when ? {at: when} : {})});
  if (!i) return made('Your alerts are working', ['Watch a product and we’ll tell you about its price and stock.'], '/browse');
  const to = address(i, '/');
  if (items.length === 1) return made(named(i), [short(SAYS[i.why](i), 200)], to.length < 600 ? to : '/watchlist', photo(i));
  const set = items.every(x => x.why === 'pre' && x.release === i.release) && i.release, shown = items.slice(0, items.length > LINES ? LINES - 1 : LINES);
  return made(set ? `Pre-orders are open for ${set}` : `${items.length} changes on your watchlist`,
    [...shown.map(x => `${short(named(x), 60)}: ${short(SAYS[x.why](x), 90).replace(/^[A-Z]/, c => c.toLowerCase())}`), ...(shown.length < items.length ? [`And ${items.length - shown.length} more`] : [])], set ? '/releases' : '/watchlist', photo(i));
}

// ---------- scrambling it ----------
const hmac = (key, ...parts) => { const h = createHmac('sha256', key); parts.forEach(p => h.update(p)); return h.digest(); };
// `own` and `salt` are only given by the test that checks this against the example in the standard. They're made afresh for every notification.
export function scramble(text, {p256dh, auth}, {own, salt = randomBytes(16)} = {}) {
  const pair = createECDH('prime256v1'), theirs = Buffer.from(p256dh, 'base64url');
  if (own) pair.setPrivateKey(own); else pair.generateKeys();
  const ours = pair.getPublicKey(), secret = hmac(Buffer.from(auth, 'base64url'), pair.computeSecret(theirs));
  const mixed = hmac(salt, hmac(secret, 'WebPush: info\0', theirs, ours, '\x01'));
  const key = hmac(mixed, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16), nonce = hmac(mixed, 'Content-Encoding: nonce\0\x01').subarray(0, 12);
  const box = createCipheriv('aes-128-gcm', key, nonce), size = Buffer.alloc(5);
  size.writeUInt32BE(4096);
  size[4] = ours.length;
  return Buffer.concat([salt, size, ours, box.update(text), box.update('\x02'), box.final(), box.getAuthTag()]);
}

// ---------- sending it. Each answers sent, gone (that browser has turned them off), refused (something is wrong) or later ----------
const b64 = x => Buffer.from(x).toString('base64url');
export function keys(secret) {
  const d = Buffer.from(secret, 'base64url'), pair = createECDH('prime256v1');
  if (d.length !== 32) throw new Error('PUSH_PRIVATE_KEY isn’t one of our keys');
  pair.setPrivateKey(d);
  const k = pair.getPublicKey();
  return {open: b64(k), sign: createPrivateKey({format: 'jwk', key: {kty: 'EC', crv: 'P-256', d: b64(d), x: b64(k.subarray(1, 33)), y: b64(k.subarray(33))}})};
}
export function pusher(secret, site, get = fetch) {
  const {open, sign: key} = keys(secret), passes = new Map();
  // Says who we are, to one service, for the next 12 hours. Apple asks for the same one to be used again rather than a new one each time.
  const pass = service => {
    if (!passes.has(service)) {
      const claim = [{typ: 'JWT', alg: 'ES256'}, {aud: service, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: site}].map(x => b64(JSON.stringify(x))).join('.');
      passes.set(service, `vapid t=${claim}.${b64(sign('sha256', Buffer.from(claim), {key, dsaEncoding: 'ieee-p1363'}))}, k=${open}`);
    }
    return passes.get(service);
  };
  return async (phone, message) => {
    let to, body;
    try { to = new URL(phone.endpoint); body = scramble(JSON.stringify(message), phone); } catch { return 'gone'; } // not a browser's own address or keys
    if (to.origin !== `https://${to.hostname}` || to.username || !SERVICES.test(to.hostname)) return 'gone';
    for (let tries = 0; tries < 3; tries++) {
      let r;
      try {
        r = await get(to.href, {method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15e3), body,
          headers: {Authorization: pass(to.origin), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(KEEP), Urgency: 'high'}});
      } catch { await sleep(1000); continue; }
      if (r.ok) return 'sent';
      if (r.status === 404 || r.status === 410) return 'gone';
      if (r.status === 429 || r.status >= 500) { await sleep(Math.min(Number(r.headers.get('retry-after')) || 1, 10) * 1000); continue; }
      console.error(`${to.hostname} turned a notification away: ${r.status}`); // its name is public. Never print the rest of the address
      return 'refused';
    }
    return 'later';
  };
}
