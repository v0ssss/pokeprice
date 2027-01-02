// Where accounts are kept. While these are empty, accounts are off and nothing about them shows on the site.
// All of these are meant to be public: the database's own rules decide who can read what.
// Never put a secret key in this file.
// Leave them empty here: cloudflare/build.mjs fills them in for the copy on Cloudflare.
export const API = '';
export const KEY = '';
export const ALERTS = '';  // 'on' once alert emails are really being sent
export const PUSH_KEY = ''; // the public half of the key for phone notifications. They're off without it
export const COUNTS = '';  // 'on' counts pages opened and clicks to shops. See count.js
export const BOT_KEY = ''; // Cloudflare Turnstile's site key, for the bot check
export const RUN_BY = '';  // who runs the site and where to write, for the privacy policy and terms
export const CONTACT = '';
export const PRICES = ''; // where to read prices. Empty: from GitHub. On Cloudflare they come through the site's own address
export const FILES = {};  // the names files have on Cloudflare, by their names here. See cloudflare/join.mjs
