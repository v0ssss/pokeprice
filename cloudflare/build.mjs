// Cloudflare runs this before it publishes the site. It copies docs/ to .site/ and switches accounts on there.
// The project's address and publishable key come from Cloudflare's build variables, so docs/config.js stays empty and the
// GitHub Pages site keeps accounts off. Without the variables, the copy has accounts off too.
// Five more are optional: TURNSTILE_SITE_KEY switches on the bot check, RUN_BY and CONTACT_EMAIL finish the privacy policy and terms, ALERTS is set
// to on once alert emails are really being sent, so the site stops saying they aren't, and PUSH_KEY switches on phone notifications (alerts/keys.mjs makes it).
import {cpSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {html} from './html.mjs'; // must come first: the site's display code needs it
import {slug} from '../docs/data.js';
import {homePage} from '../docs/home.js';
import * as usual from '../docs/config.js';
import {HEADERS, PAGE, policy} from './headers.mjs';
import {join} from './join.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), out = root + '.site/';
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const bot = (process.env.TURNSTILE_SITE_KEY || '').trim(), by = (process.env.RUN_BY || '').trim(), contact = (process.env.CONTACT_EMAIL || '').trim(), alerts = (process.env.ALERTS || '').trim(), push = (process.env.PUSH_KEY || '').trim();
const stop = why => { console.error(why); process.exit(1); }; // never prints what was entered

if (Boolean(url) !== Boolean(key)) stop('Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or neither.');
if (url && !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) stop('SUPABASE_URL should look like https://abcdefgh.supabase.co');
if (key && !/^sb_publishable_[\w-]+$/.test(key)) stop('SUPABASE_PUBLISHABLE_KEY must be the key that starts with sb_publishable_. Never use the secret key here.');
if (bot && !/^\dx[\w-]{20,26}$/.test(bot)) stop('TURNSTILE_SITE_KEY must be the shorter key, the site key. Never use the secret key here.');
if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) stop('CONTACT_EMAIL should be an email address.');
if (alerts && alerts !== 'on') stop('ALERTS should be the word on, or left out.');
if (push && !/^B[\w-]{86}$/.test(push)) stop('PUSH_KEY must be the longer key, the public one. Never use the private key here.');

try { rmSync(out, {recursive: true, force: true}); } catch { /* OneDrive can hold on to the folder during a preview. The files in it are replaced below */ }
cpSync(root + 'docs', out, {recursive: true});
let page = readFileSync(out + 'index.html', 'utf8');
const swap = (from, to) => { if (page.split(from).length !== 2) stop(`Expected ${from} once in docs/index.html.`); page = page.replace(from, () => to); };
// Pages have addresses like /product/NAME, so their files must be asked for from the top. docs/ can't do that itself, because the old
// GitHub Pages address is a folder down, and theme.js has to load there to send people here.
for (const part of ['head', 'main']) for (const end of ['', '/']) swap(`<!-- ${end}${part} -->`, `<!-- ${end}${part} -->`); // pages.mjs fills these in
// The top of Home, as docs/app.js draws it. The prices come later, because this only runs when the site changes.
swap(/<!-- main -->[^]*<!-- \/main -->/.exec(page)?.[0], `<!-- main -->\n<main class="w" id="main" tabindex="-1" data-first="/">${html([homePage().box])}</main>\n<!-- /main -->`);
// The newest sets, at the foot of every page. catalog.py has every set, newest first.
const newest = [...readFileSync(root + 'catalog.py', 'utf8').split('\nSETS = {')[1].matchAll(/"([^"]+)": "/g)].slice(0, 3).map(m => m[1]);
if (newest.length < 3) stop('Expected the sets in catalog.py.');
swap(/<!-- sets -->[^]*<!-- \/sets -->/.exec(page)?.[0], newest.map(name => `<li><a href="/set/${slug(name)}">${name.replace(/[&<>]/g, c => `&#${c.charCodeAt()};`)}</a></li>`).join(''));
if (url) {
  swap('https://*.supabase.co', url); // the page may only talk to this one project
  if (bot) swap("script-src 'self'", "script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com");
}
// PREVIEW is for cloudflare/preview.mjs. It counts visits without saving them, and with accounts it keeps the code apart, because preview.py has its own config.js
const {PREVIEW, TEST_API = '', TEST_KEY = ''} = process.env;
const values = {...usual, PRICES: '/prices/', ...(url ? {API: url, KEY: key, ALERTS: alerts, PUSH_KEY: push, COUNTS: 'on', BOT_KEY: bot, RUN_BY: by, CONTACT: contact} : PREVIEW ? {COUNTS: 'on', API: TEST_API, KEY: TEST_KEY} : {})};
const settle = files => writeFileSync(out + 'config.js', Object.entries({...values, FILES: files}).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};\n`).join(''));
settle({});
const joined = TEST_API ? null : await join(out, settle), name = file => joined?.files[file] || '/' + file;
swap('src="theme.js"', `src="${name('theme.js')}"`);
swap('href="archivo.woff2"', `href="${name('archivo.woff2')}"`);
swap('href="style.css"', `href="${name('style.css')}"`);
swap('<script type="module" src="app.js"></script>', [`<script type="module" src="${name('app.js')}"></script>`, ...(joined?.app || []).map(path => `<link rel="modulepreload" href="${path}">`)].join('\n'));
// Home asks for its prices before its code is here, and meets the host of most shops' photos. Other pages have their own: see pages.mjs
swap('<!-- /head -->', '<link rel="preload" href="/prices/home.json" as="fetch" crossorigin>\n<link rel="preconnect" href="https://cdn.shopify.com">\n<!-- /head -->');
writeFileSync(out + 'index.html', page);
writeFileSync(out + '_headers', `/*
${Object.entries({...HEADERS, 'Content-Security-Policy': policy(page)}).map(([k, v]) => `  ${k}: ${v}\n`).join('')}/
  Cache-Control: ${PAGE}
/built/*
  Cache-Control: public, max-age=31536000, immutable
`);
console.log(`Site ready in .site/, ${joined ? 'code joined' : TEST_API ? 'code in separate files' : 'CODE NOT JOINED, because esbuild isn’t here'}, accounts and visitor counts ${url ? 'on' : 'off'}, bot check ${url && bot ? 'on' : 'off'}, alert emails ${url && alerts ? 'on' : 'off'}, phone notifications ${url && push ? 'on' : 'off'}.`);
