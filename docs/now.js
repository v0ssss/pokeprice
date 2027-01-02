// The page on the screen, for every part of the site that needs to know about it or change it. app.js decides which one that is.
import {h, put, ago} from './ui.js';

export const main = document.getElementById('main'), PAGE = 48; // as many products as a list shows before "Show more"
export const WATCHED = ['dashboard', 'watchlist', 'alerts']; // the pages with someone's watchlist on them. They need a login, and every product
export const now = {
  view: '',       // which page it is
  shown: PAGE,    // how many products of a long list
  finding: null,  // what they typed and chose on the page about shops
  listed: null,   // what to call the list on it, for the way back from a product
  checked: 0,     // when the prices on it were checked
  failed: false,  // the prices it needs didn't load
  lost: false,    // there's no such page
  go() {}, show() {}, remember() {}, // open an address, draw this page again, and note where they are on it: see app.js
};
export const here = () => location.pathname + location.search;
// Phones share this address, and search engines keep it.
export const canonical = () => document.querySelector('link[rel=canonical]')?.setAttribute('href', 'https://pokeprice.org' + location.pathname);
export function missing(heading = 'We can’t find that page', text = 'The link may be incomplete.') {
  now.lost = true;
  document.title = heading.replace('We can’t find that', 'No such') + ', PokePrice';
  put(main, h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, heading), h('p', {class: 'mut'}, text), h('div', null, h('a', {class: 'b', href: '/browse'}, 'Browse all products'))));
}
// `at` is for a product read from its own file. Without it, the time follows the prices on the page.
export const checked = (before = '', at) => h('span', {class: 'ago', 'data-before': before, 'data-at': at}, `${before}checked ${ago(at || now.checked)}`);
export const oldNotice = (at = now.checked) => Date.now() / 1000 - at > 3 * 3600 && h('p', {class: 'warn', role: 'status'}, `Prices were last checked ${ago(at)}, so they may be out of date.`);
