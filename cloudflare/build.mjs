// Cloudflare runs this before it publishes the site. It copies docs/ to .site/ and switches accounts on there.
// The project's address and publishable key come from Cloudflare's build variables, so docs/config.js stays empty and the
// GitHub Pages site keeps accounts off. Without the variables, the copy has accounts off too.
import {cpSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), out = root + '.site/';
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const stop = why => { console.error(why); process.exit(1); }; // never prints what was entered

if (Boolean(url) !== Boolean(key)) stop('Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or neither.');
if (url && !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) stop('SUPABASE_URL should look like https://abcdefgh.supabase.co');
if (key && !/^sb_publishable_[\w-]+$/.test(key)) stop('SUPABASE_PUBLISHABLE_KEY must be the key that starts with sb_publishable_. Never use the secret key here.');

rmSync(out, {recursive: true, force: true});
cpSync(root + 'docs', out, {recursive: true});
if (url) {
  writeFileSync(out + 'config.js', `export const API = ${JSON.stringify(url)};\nexport const KEY = ${JSON.stringify(key)};\n`);
  const page = readFileSync(out + 'index.html', 'utf8'), any = 'https://*.supabase.co';
  if (page.split(any).length !== 2) stop(`Expected ${any} once in docs/index.html.`);
  writeFileSync(out + 'index.html', page.replace(any, url)); // the page may only talk to this one project
}
// Other sites can't show this one inside theirs, which could trick someone into pressing a button.
writeFileSync(out + '_headers', "/*\n  Content-Security-Policy: frame-ancestors 'none'\n  X-Content-Type-Options: nosniff\n");
console.log(`Site ready in .site/, accounts ${url ? 'on' : 'off'}.`);
