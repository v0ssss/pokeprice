// The window that compares every shop with one product, and the products on a shelf, which have the button for it.
import {groupOf} from './data.js';
import {h, put, cross, plural, productLink, disc} from './ui.js';
import {bay as lit, compareWords, parts, shopRows} from './views.js';
import {reportButton} from './wrong-match.js';
import {checked} from './now.js';
import {details} from './prices.js';
import {ask, closeAsk, dialog, open, toast} from './windows.js';
import {asItem, shopWatch, watchButton} from './watching.js';
import * as account from './account.js';

// It opens straight away, and the shops' titles and links follow from the product's own file.
let comparing;
export function compare(g) {
  const close = h('button', {class: 'corner', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close()}, cross()), list = h('div', {class: 'cmp-list'}), about = h('p');
  const mine = comparing = {};
  const fill = g => {
    put(about, `${g.lang}, ${plural(g.total, 'shop')}, `, checked('', g.checked));
    put(list, parts(g).map(p => h('section', null, shopRows(g, p, {bookmark: i => shopWatch(g, i), report: i => report(g, i)}))));
  };
  const get = () => {
    if (g.items[0]?.url) return fill(g);
    put(about, `${g.lang}, ${plural(g.total, 'shop')}`);
    put(list, h('p', {class: 'mut', role: 'status'}, 'Loading the shops…'));
    details(g).then(full => { if (comparing === mine && dialog.open) fill(full); }, () => { if (comparing === mine) put(list, h('div', {class: 'col'}, h('p', {class: 'mut', role: 'alert'}, 'The shops didn’t load. Check your connection, then try again.'), h('div', null, h('button', {class: 'b', type: 'button', onclick: get}, 'Try again')))); });
  };
  dialog.replaceChildren(
    h('div', {class: `cmp-head type-${groupOf(g.type)}`}, disc(g, 's'), h('div', null, h('h2', {id: 'compare-name'}, h('a', {href: productLink(g)}, g.name)), about), close), list,
    h('div', {class: 'cmp-foot'}, h('p', null, 'Prices don’t include postage.'), h('a', {class: 'b', href: productLink(g)}, 'View product page')));
  open(dialog);
  get();
  list.scrollTop = 0;
}

// The flag beside a shop's listing. Reports go into the same database as accounts.
export const report = (g, i) => account.on && reportButton(g, i, {ask, close: closeAsk, toast});

// a product on a shelf
export const bay = (g, best, more) => lit(g, best, {...more, corner: account.on && watchButton(asItem(g), g), button: h('button', {class: 'b q', type: 'button', 'aria-haspopup': 'dialog', onclick: () => compare(g)}, compareWords(g))});
