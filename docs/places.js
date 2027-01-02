// The pages with prices on them, apart from Browse and the sets: Home, a product, the shops, the release calendar and the weekly price report.
import {alike, browseLink, didYouMean, findShops, newFilters, releaseList, releaseOf, results, search, shopList, sortShops, SHOP_SORTS} from './data.js';
import {h, put, plural, ago} from './ui.js';
import {homePage} from './home.js';
import {suggest} from './suggest.js';
import {productView, productHead, shopsView, shopWall, SHOPS, releasesView, RELEASES} from './views.js';
import {weeklyView, weeklyHead} from './price-report.js';
import {shareButton} from './pass-on.js';
import * as config from './config.js';
import * as account from './account.js';
import * as alerts from './alert-pages.js';
import {checked, main, missing, now, oldNotice} from './now.js';
import {data, groups, files, moves, known, load} from './prices.js';
import {ask, closeAsk, toast} from './windows.js';
import {report} from './compare.js';
import {asItem, shopWatch, tellMe, watchButton, watchingAll, weeklyButton} from './watching.js';

// ---------- what's under a search box while someone types ----------
// The first five products, in the same order as the list they'd get, and how many there are in all. Someone who's on a page that only has one product
// waits for the rest of them first.
export async function look(q) {
  if (!data && !await load()) return null;
  const usual = {...newFilters(), q}, {found} = results(groups, usual, data.sets), all = found.length ? found : search(groups, {...usual, stock: []}, data.sets), meant = !all.length && didYouMean(groups, q);
  return {found: all.slice(0, 5), all: all.length, href: browseLink(found.length ? usual : {...usual, stock: []}, data), meant: meant && {q: meant, href: browseLink({...newFilters(), q: meant}, data)}};
}

// ---------- home ----------
// Its top shows and can be used before the prices are here. From then on the same page is filled in again when there are new ones.
let front;
// `d` is home.json, or what homeFacts() made when there isn't one
export function home(d) {
  if (front?.box.parentNode !== main) {
    const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Search products', placeholder: 'Try “elite trainer box”', autocomplete: 'off', enterkeyhint: 'search'});
    front = homePage(suggest(h('form', {class: 'find', role: 'search', onsubmit: e => { e.preventDefault(); now.go(browseLink({...newFilters(), q: q.value})); }}, q, h('button', {class: 'b ink', type: 'submit'}, 'Search')), q, look));
    q.addEventListener('focus', () => { if (!data) load(); }); // a head start, before they type
    put(main, front.box);
  }
  document.title = 'PokePrice: compare Pokémon TCG prices in Australia';
  if (d) front.fill(d, {corner: g => account.on && watchButton(asItem(g), g), checked, pitch: account.on && !account.user, dashboard: account.user, notice: oldNotice()});
}

// ---------- product ----------
// It's in the page Cloudflare sent, in the product's own file, or in the full price file if there are no small files.
const opened = new Map(); // what someone has opened on each product's page, and where they left the slider, so new prices or going back don't change it
export function product({name, id}) {
  const g = name ? files.get(name) : known(id) || known(moves.get(id));
  if (!g) return missing('We can’t find that product', 'No shop we check lists it any more, or the link is incomplete.');
  document.title = productHead(g).title;
  if (!opened.has(g.key)) opened.set(g.key, {});
  const at = g.checked || data.checked;
  put(main, productView(g, {back: history.state?.back, hist: g.history, at, checked: before => checked(before, g.checked), notice: oldNotice(g.checked), share: shareButton(g, {at, ask, close: closeAsk, toast}),
    watch: account.on && watchButton(asItem(g), g, true), watching: account.on && watchingAll(g), bookmark: i => shopWatch(g, i), report: account.on && (i => report(g, i)), alert: account.on && alerts.panel(g, asItem(g)), corner: x => account.on && watchButton(asItem(x), x),
    open: opened.get(g.key), release: g.release || releaseOf(data?.releases, g), like: g.like || data && alike(groups)(g)}));
}

// ---------- the shops we check, and the release calendar ----------
// Each of these has a file of its own, `d`, for when not every product is here.
export function shopsPage(r, d) {
  document.title = SHOPS.title;
  const list = data ? shopList(data.stores, groups) : d.shops, wall = h('div'), says = h('p', {class: 'mut', role: 'status'});
  const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Find a shop', placeholder: 'Find a shop', value: now.finding.q, autocomplete: 'off', enterkeyhint: 'search', oninput: () => { now.finding.q = q.value; fill(); now.remember(); }});
  const buttons = Object.entries(SHOP_SORTS).map(([by, label]) => { const b = h('button', {class: 'chip', type: 'button', onclick: () => { now.finding.by = by; fill(); now.remember(); }}, label); b.sync = () => b.setAttribute('aria-pressed', now.finding.by === by); return b; });
  // someone looking for a shop we have no prices from finds it too, and why
  const fill = () => {
    const asked = now.finding.q.trim(), found = asked ? findShops(list, asked) : list.filter(s => s.all);
    buttons.forEach(b => b.sync());
    put(wall, shopWall(sortShops(found, now.finding.by), ago));
    put(says, asked && (found.length ? `${plural(found.length, 'shop')} with “${asked}” in the name.` : `We don’t check a shop called “${asked}”. Look for another part of its name.`));
  };
  fill();
  // on a phone the keyboard goes away, and the shops come up to where they can be seen
  const find = h('form', {class: 'shop-find', role: 'search', onsubmit: e => { e.preventDefault(); q.blur(); if (wall.getBoundingClientRect().top > innerHeight * .6) find.scrollIntoView(); }}, q, h('div', {role: 'group', 'aria-label': 'Sort shops'}, buttons));
  put(main, shopsView(list, {checked, when: ago, find, wall: [says, wall]}));
}
export function releasesPage(r, d) {
  document.title = RELEASES.title;
  put(main, releasesView(data ? releaseList(data, groups) : d.releases, {checked, button: tellMe}));
}

// the newest weekly price report, or the one with this date. Until the first one, or a check has made its file, the page says when it comes out
export function weeklyPage({name}, d) {
  if (name && !d) return missing('We can’t find that report', 'There wasn’t one that day, or the link is incomplete.');
  document.title = weeklyHead(d || {}, name).title;
  put(main, weeklyView(d || {}, {button: account.on && config.ALERTS === 'on' && weeklyButton, corner: g => account.on && watchButton(asItem(g), g)}));
}
