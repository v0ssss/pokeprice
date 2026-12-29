// Cloudflare runs this before it publishes the site. It copies docs/ to .site/ and switches accounts on there.
// The project's address and publishable key come from Cloudflare's build variables, so docs/config.js stays empty and the
// GitHub Pages site keeps accounts off. Without the variables, the copy has accounts off too.
// Four more are optional: TURNSTILE_SITE_KEY switches on the bot check, RUN_BY and CONTACT_EMAIL finish the privacy policy and terms, and
// ALERTS is set to on once alert emails are really being sent, so the site stops saying they aren't.
import {cpSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), out = root + '.site/';
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const bot = (process.env.TURNSTILE_SITE_KEY || '').trim(), by = (process.env.RUN_BY || '').trim(), contact = (process.env.CONTACT_EMAIL || '').trim(), alerts = (process.env.ALERTS || '').trim();
const stop = why => { console.error(why); process.exit(1); }; // never prints what was entered

if (Boolean(url) !== Boolean(key)) stop('Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or neither.');
if (url && !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) stop('SUPABASE_URL should look like https://abcdefgh.supabase.co');
if (key && !/^sb_publishable_[\w-]+$/.test(key)) stop('SUPABASE_PUBLISHABLE_KEY must be the key that starts with sb_publishable_. Never use the secret key here.');
if (bot && !/^\dx[\w-]{20,26}$/.test(bot)) stop('TURNSTILE_SITE_KEY must be the shorter key, the site key. Never use the secret key here.');
if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) stop('CONTACT_EMAIL should be an email address.');
if (alerts && alerts !== 'on') stop('ALERTS should be the word on, or left out.');

rmSync(out, {recursive: true, force: true});
cpSync(root + 'docs', out, {recursive: true});
if (url) {
  writeFileSync(out + 'config.js', Object.entries({API: url, KEY: key, ALERTS: alerts, BOT_KEY: bot, RUN_BY: by, CONTACT: contact}).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};\n`).join(''));
  let page = readFileSync(out + 'index.html', 'utf8');
  const swap = (from, to) => { if (page.split(from).length !== 2) stop(`Expected ${from} once in docs/index.html.`); page = page.replace(from, () => to); };
  swap('https://*.supabase.co', url); // the page may only talk to this one project
  if (bot) swap("script-src 'self'", "script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com");
  writeFileSync(out + 'index.html', page);
}
// Told to every browser: other sites can't show this one inside theirs, which could trick someone into pressing a button. Always use
// https here. Tell other sites which site someone came from, never which page. Nothing here needs a camera, microphone or location.
// On the page itself, no-transform stops Cloudflare adding its visitor counting script, because the privacy policy says there isn't one.
writeFileSync(out + '_headers', `/*
  Content-Security-Policy: frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Strict-Transport-Security: max-age=31536000
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
/
  Cache-Control: public, max-age=0, must-revalidate, no-transform
`);
console.log(`Site ready in .site/, accounts ${url ? 'on' : 'off'}, bot check ${url && bot ? 'on' : 'off'}, alert emails ${url && alerts ? 'on' : 'off'}.`);
