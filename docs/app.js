// The site in the browser: which page an address is for, going from one to another, and logging in and out. Each page is drawn in its own file.
import {fromIndex, inStock, newFilters, readFilters, writeFilters, browseLink, releaseList, search} from './data.js';
import {h, put, lens, ago, productLink, shopLink} from './ui.js';
import {darkShelf} from './views.js';
import {suggest} from './suggest.js';
import {homeFacts} from './home.js';
import {aboutView, ABOUT} from './about.js';
import * as config from './config.js';
import * as account from './account.js';
import * as pages from './account-pages.js';
import * as alerts from './alert-pages.js';
import * as phone from './phone.js';
import * as legal from './legal.js';
import {canonical, checked, here, main, missing, now, PAGE, WATCHED} from './now.js';
import {data, groups, past, files, moves, sheets, OLD, whenRead, read, load, loadPast, sheet, keep, file, known, details} from './prices.js';
import {ask, asking, closeAsk, dialog, toast} from './windows.js';
import {bay, compare} from './compare.js';
import {asItem, checks, mend, shopName, unwatch, watchButton, watchPrompt, weeklyEmail, willTell} from './watching.js';
import {browse, f, leaveBrowse, setPage, updateBrowse} from './browse.js';
import {home, look, product, releasesPage, shopsPage, weeklyPage} from './places.js';
window.ppStarted = true; // see the end of theme.js
const count = import('./count.js').catch(() => null); // an ad blocker can stop this one, and the site works without it

const $ = id => document.getElementById(id);

// ---------- opening packs. Its code and its look only load when someone goes there ----------
let packs, openable; // `openable` is every product that can be opened
const packStyle = () => new Promise((done, failed) => {
  const href = new URL(config.FILES['open.css'] || 'open.css', import.meta.url).href, here = [...document.querySelectorAll('link[rel=stylesheet]')].find(l => l.href === href);
  if (here) return here.sheet ? done() : (here.addEventListener('load', done), here.addEventListener('error', failed));
  const link = h('link', {rel: 'stylesheet', href, onload: done, onerror: e => { link.remove(); failed(e); }});
  document.head.append(link);
});
// After an update to the site this version's code has gone, and the page from the server has the new one. That's tried once.
const packCode = () => import('./open.js').then(m => { try { sessionStorage.removeItem('pp-open'); } catch { /* storage is off */ } return m; }, e => {
  try { if (navigator.onLine && !sessionStorage.getItem('pp-open')) { sessionStorage.setItem('pp-open', 'tried'); location.reload(); return new Promise(() => { /* the page is going */ }); } } catch { /* nowhere to note that it was tried */ }
  throw e;
});
async function getPacks(ready) {
  const [m, ok] = await Promise.all([packCode(), ready, packStyle()]);
  if (!ok) return false;
  const d = sheets.get('open.json')?.d;
  openable = d?.products ? fromIndex(d) : groups;
  await m.prepare(shared);
  packs = m;
  return true;
}

// ---------- pages and addresses: /, /browse?q=etb, /product/NAME, /set/NAME, /type/NAME, /shop/ID, /shops, /releases, /open?p=NAME, /price-report, /about and the account pages ----------
// Cloudflare sends the first page with its words already in it (cloudflare/pages.mjs). From then on, pages are drawn here.
const PRICES = {home: (r, d) => home(d), product, browse, set: setPage, shops: shopsPage, releases: releasesPage, open: r => packs.open(r.params), 'price-report': weeklyPage};
const LISTS = {dashboard: pages.dashboard, watchlist: pages.watchlist, alerts: alerts.alerts}; // the pages in WATCHED
const FORMS = {login: () => pages.login(), register: pages.register, reset: pages.reset, 'new-password': r => pages.newPassword(r.params), confirm: r => pages.confirm(r.params), unsubscribe: r => alerts.unsubscribe(r.params)};
const READ = {about() { document.title = ABOUT.title; put(main, aboutView({by: config.RUN_BY, contact: config.CONTACT})); }, privacy: legal.privacy, terms: legal.terms, 'my-visits': legal.myVisits, missing: () => missing()};
const ALL = {...PRICES, ...READ, ...(account.on ? {...LISTS, ...FORMS, settings: r => pages.settings(r.params)} : {})};
const HIDDEN = ['new-password', 'confirm', 'unsubscribe']; // their codes stay after the #, because browsers never send that part to a server
let from = '', fromBack; // the product or search someone was on before they went to log in, and the way back it had

// ---------- the way back from a product ----------
// The browser's own Back button brings a list back as they left it: see remember(). The bar over a product goes back the same way, so nothing is lost.
// Each page someone opens knows how many came before it, and a product also knows which of those was the list. A product opened from another one keeps the first one's list.
const PLACES = {home: 'home', releases: 'releases', open: 'opening packs', 'price-report': 'the price report', watchlist: 'your watchlist', alerts: 'your alerts', dashboard: 'your dashboard'};
const before = () => history.state?.before || 0;
function wayBack(href) {
  if (!/^\/product[/?]/.test(href)) return;
  if (now.view === 'product') return history.state?.back;
  if (Object.hasOwn(FORMS, now.view)) return href === from ? fromBack : undefined; // they logged in, and it's the product they were on
  const list = ['browse', 'set'].includes(now.view) ? now.listed : PLACES[now.view] && {text: 'Back to ' + PLACES[now.view]};
  return list && {...list, href: here(), at: before()};
}
// what the browser keeps with the next page
const next = (href, instead) => ({before: before() + (instead ? 0 : 1), back: wayBack(href)});

// Addresses used to start with #/. Shared links, bookmarks and older emails still do, and the ones before those looked like #q=etb&set=...
function modern(hash) {
  const [path, query = ''] = (hash.startsWith('#/') ? hash.slice(2) : 'browse?' + hash.slice(1)).split(/\?(.*)/s), page = path.replace(/[^a-z-]/g, '');
  return page === 'browse' ? browseLink(readFilters(new URLSearchParams(query)), data) : '/' + page + (query && (HIDDEN.includes(page) ? '#' : '?') + query);
}
function route() {
  const {pathname, search, hash} = location, old = hash.startsWith('#/') || pathname === '/' && hash.includes('=');
  if (old) { // for a login from an email, this also takes it out of the address bar straight away
    const to = !hash.startsWith('#/') && account.on && account.openLink(hash) || modern(hash);
    history.replaceState(null, '', to + (to.startsWith('/confirm#') && search === '?go=delete' ? '&go=delete' : '')); // see remove() in account-pages.js
    return route();
  }
  const [first = 'home', name = '', ...more] = pathname.split('/').filter(Boolean), params = new URLSearchParams(HIDDEN.includes(first) ? hash.slice(1) : search);
  if (first === 'product' && !more.length && (name || params.get('id'))) return {page: 'product', name, id: params.get('id'), params};
  if (first === 'set' && name && !more.length) return {page: 'set', name, params};
  if (first === 'price-report' && /^(\d{4}-\d\d-\d\d)?$/.test(name) && !more.length) return {page: first, name, params};
  if (['type', 'shop'].includes(first) && name && !more.length) return {page: 'browse', kind: first, name, params};
  return {page: !name && first !== 'product' && Object.hasOwn(ALL, first) ? first : 'missing', params};
}
function go(href, instead) {
  clearTimeout(scrolling);
  now.failed = false;
  if (!instead) remember();
  history[instead ? 'replaceState' : 'pushState'](next(href, instead), '', href);
  show(true);
}
now.go = go;

// ---------- what a page needs before it can be drawn ----------
// The small file behind a page, and the part of it the page can't do without. One from before the last update may not have that. Home and the price report
// are only ever drawn from theirs. The rest use every product once they're here, and so does a list someone comes back to after pressing "Show more".
const OWN = ['home', 'price-report'];
function sheetOf({page, kind, name, params}) {
  const short = (history.state?.shown || PAGE) <= PAGE, tidy = /^[a-z0-9-]{1,120}$/.test(name);
  if (page === 'price-report') return [name ? `price-report/${name}.json` : 'price-report.json'];
  if (['home', 'shops', 'releases', 'open'].includes(page)) return [page + '.json', {home: 'popular', open: 'products'}[page] || page];
  if (page === 'set' || page === 'browse' && kind) return short && tidy ? [`${kind || page}/${name}.json`, 'choices'] : [];
  return page === 'browse' && short && !writeFilters(readFilters(params)) ? ['browse.json', 'choices'] : [];
}
// what's in it, if it's here and the page is drawn from it
function sheetFor(r) {
  const [name, part] = sheetOf(r), d = name && (!data || OWN.includes(r.page)) && sheets.get(name)?.d;
  return d && (!part || d[part]) ? d : undefined;
}
async function fetchFor(r) {
  const [name, part] = sheetOf(r), own = name && (!data || OWN.includes(r.page)) ? await sheet(name) : undefined;
  if (name && !part || own?.[part]) return true;
  const [ok] = await Promise.all([Boolean(data) || load(), (r.page === 'home' || WATCHED.includes(r.page)) && loadPast()]);
  if (ok && r.page === 'home') sheets.set(name, {d: homeFacts(data, groups, past), at: Date.now()});
  return ok;
}
// Is it all here? If not, ask for it and draw the page once it comes.
function ready(r, moved) {
  const {page, name, id} = r, again = () => { const r = route(); if (r.page === page && r.name === name && r.id === id && !drawn) show(moved); }, failed = () => { now.failed = true; };
  if (page === 'product' && name) {
    const kept = files.get(name); // null: there's no such product
    if (kept === null || kept && Date.now() - kept.at < OLD) return true;
    file(name).then(again, e => { if (e.message === '404') files.set(name, null); else if (kept) kept.at = Date.now(); else failed(); again(); });
    return false;
  }
  if (!PRICES[page] && !LISTS[page]) return true;
  const [own] = sheetOf(r), kept = own && sheets.get(own), fresh = kept && Date.now() - kept.at < OLD;
  if (page === 'open' ? packs && (data || fresh) : LISTS[page] ? data && loadPast.done : OWN.includes(page) ? fresh : data || fresh && sheetFor(r)) return true;
  (page === 'open' ? getPacks(fetchFor(r)) : fetchFor(r)).then(ok => { if (!ok) failed(); }, failed).then(again);
  return false;
}

let drawn = false, slow, last; // is the page they asked for on the screen? And what was there before it?
function show(moved) {
  leaveBrowse();
  clearTimeout(slow);
  if (dialog.open) dialog.close();
  if (asking.open) closeAsk();
  const r = route(), {page} = r, state = history.state || {};
  if (['login', 'register', 'reset'].includes(page) && account.user) return go('/dashboard', true);
  if (now.view === 'open' && page !== 'open') packs?.leave();
  now.view = page;
  if (PRICES[page]) { from = page === 'home' ? '' : here(); fromBack = state.back; }
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === (['product', 'set'].includes(page) ? 'browse' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('head-search').hidden = page === 'home' || page === 'browse' || Object.hasOwn(FORMS, page);
  $('head-search').querySelector('input').value = '';
  const needsLogin = !account.user && (LISTS[page] || page === 'settings');
  drawn = false;
  if (!needsLogin && (now.failed || !ready(r, moved))) {
    if (now.failed || !moved) waiting(); else slow = setTimeout(waiting, 250); // most come sooner, so the page doesn't flash
    return;
  }
  if (page === 'product') { // an old address, or one with the product's key in it: change it to the product's own
    const g = r.name ? files.get(r.name) : known(r.id) || known(moves.get(r.id));
    if (g?.slug && g.slug !== r.name) { history.replaceState(history.state, '', productLink(g)); return show(moved); }
  }
  now.shown = state.shown || PAGE;
  now.finding = state.finding || {q: '', by: 'stock'}; // what they typed and chose on the page about shops
  const before = main.dataset.first ? [...main.querySelectorAll('img')] : [], d = sheetFor(r);
  delete main.dataset.first;
  now.lost = false;
  now.checked = (d || data)?.checked;
  if (needsLogin) pages.login({asked: page}); else ALL[page](r, d);
  keepPhotos(before);
  drawn = true;
  canonical();
  if (!now.lost) { const path = needsLogin ? '/login' : page === 'price-report' ? '/price-report' : location.pathname; count.then(c => c?.page(path)); } // every week's report is counted as one page
  mend();
  if (LISTS[page] && account.state === 'ready') account.refresh(); // it may have changed in another tab
  if (moved && !busy()) { // they may have started typing on Home while the prices were coming
    // back to a list: return to the same product. Anywhere else: start at the top.
    const link = state.link && [...main.querySelectorAll('a')].find(a => a.getAttribute('href') === state.link);
    (link || main.querySelector('h1') || main).focus({preventScroll: true});
    if (last === 'product') link?.closest('.bay')?.classList.add('just-seen'); // until the list changes
  }
  last = page;
  // On a phone, Browse has its list below all the filters. Someone who came with a search starts at the list.
  const list = page === 'browse' && f.q && main.querySelector('.count'), below = list ? list.getBoundingClientRect().top + scrollY : 0;
  scrollTo(0, state.y ?? (below > innerHeight * .9 ? below - 12 : 0));
  const part = page === 'settings' && !state.y && document.getElementById(r.params.get('go')); // one section of the settings
  if (part) { part.scrollIntoView(); part.querySelector('h2')?.focus({preventScroll: true}); }
}
now.show = show;
function waiting() {
  if (!now.failed && now.view === 'home') return home(); // its top doesn't need the prices
  if (!now.failed && main.dataset.first === location.pathname) return; // the page Cloudflare sent is already worth reading
  main.replaceChildren(now.failed ? h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, 'Prices didn’t load'), h('p', {class: 'mut', role: 'alert'}, 'Check your connection, then try again.'),
    h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { now.failed = false; show(); }}, 'Try again'))) : h('div', null, darkShelf()));
}
history.scrollRestoration = 'manual';
const remember = link => drawn && history.replaceState({...history.state, y: Math.round(scrollY), shown: now.shown, finding: now.finding, ...(link ? {link} : {})}, '');
let scrolling;
const rememberSoon = now.remember = () => { clearTimeout(scrolling); scrolling = setTimeout(remember, 200); };
addEventListener('scroll', rememberSoon, {passive: true});
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]'), href = a?.getAttribute('href');
  if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (href === '#main') { e.preventDefault(); main.focus(); return; }
  if (!/^\/(?!\/)/.test(href) || a.target || a.download) return; // another site, a new tab, or a file to save
  e.preventDefault();
  clearTimeout(scrolling);
  const back = a.classList.contains('back') && history.state?.back;
  if (back && back.at < before()) return history.go(back.at - before());
  if (href === here()) { dialog.close(); closeAsk(); scrollTo(0, 0); return; }
  now.failed = false;
  remember(href);
  history.pushState(next(href), '', href);
  show(true);
});
addEventListener('popstate', () => { clearTimeout(scrolling); now.failed = false; show(true); });
// Going backwards with the Tab key, Safari and Firefox can leave what's chosen behind the bar over a product. This brings it out.
main.addEventListener('focusin', e => requestAnimationFrame(() => {
  const bar = main.querySelector('.back')?.getBoundingClientRect(), to = e.target.getBoundingClientRect();
  if (bar && bar.top < 1 && to.top < bar.bottom && e.target !== main && !e.target.closest('.back,h1') && e.target.matches(':focus-visible')) scrollBy(0, to.top - bar.bottom - 12);
}));
addEventListener('hashchange', () => { if (location.hash.startsWith('#/')) show(true); }); // someone pasted an old address
// The photos in the page Cloudflare sent go into the same page drawn here, so that none of them blinks.
function keepPhotos(before) {
  const same = i => [i.className, i.src, i.srcset].join(' '), here = new Map(before.filter(i => i.complete && i.naturalWidth).map(i => [same(i), i]));
  for (const i of here.size ? main.querySelectorAll('img') : []) { const old = here.get(same(i)); if (old) { here.delete(same(i)); i.replaceWith(old); } }
}

// ---------- logging in and out ----------
function header() {
  document.querySelectorAll('[data-who]').forEach(e => { e.hidden = !account.on || !{in: account.user, out: !account.user, any: true}[e.dataset.who]; });
  if ($('avatar')) $('avatar').textContent = [...account.displayName()][0]?.toUpperCase() || '';
  // how many products are on the watchlist, the same as its own page says
  const n = account.user && account.state === 'ready' ? new Set(account.watches.filter(w => w.kind === 'product').map(w => w.term)).size : 0;
  if ($('watching')) { $('watching').hidden = !n; put($('watching'), n, h('span', {class: 'hide'}, n === 1 ? ' product' : ' products')); }
}
// after logging in: save the item they were waiting to watch, then go back to where they were
async function arrive() {
  const w = account.waiting.get();
  account.waiting.clear();
  go(w ? w.path.startsWith('#/') ? modern(w.path) : w.path : from || '/dashboard', true);
  if (!w) return;
  if (w.kind === 'report') return weeklyEmail(true);
  try {
    const row = await account.add({...w, links: (w.links || []).filter(u => typeof u === 'string').slice(0, 5)});
    if (w.kind === 'release') return willTell(w, row);
    if (w.alert && row && !row.alert) await account.edit(row, {alert: w.alert, target: w.target, percent: w.percent, count_preorders: w.count_preorders}); // it was on the list already
    toast(`Added ${w.label}${w.shop_id ? ` at ${w.shop}` : ''} to your watchlist.${w.alert ? ' Your alert is on.' : ''}`, row && w.kind === 'product' && !w.alert && {label: 'Set an alert', run: () => alerts.edit(row)});
  } catch (e) { toast(account.explain(e)); }
}
account.when('user', () => {
  header();
  if (['confirm', 'new-password', 'unsubscribe'].includes(now.view)) return; // these pages finish their own work first
  if (account.user && Object.hasOwn(FORMS, now.view)) { arrive(); return; }
  if (!account.user && (LISTS[now.view] || now.view === 'settings')) { go('/', true); return; }
  const y = scrollY;
  show();
  scrollTo(0, y);
});
account.when('watches', () => {
  header();
  mend();
  document.querySelectorAll('.w8').forEach(e => e.sync?.());
  if (LISTS[now.view] && drawn && account.user) relist();
  phone.sync();
});
function relist() { const y = scrollY; LISTS[now.view]?.(); scrollTo(0, y); }
addEventListener('visibilitychange', () => { if (!document.hidden && account.user && !busy()) account.refresh(); }); // changes made on another device

// ---------- header ----------
suggest($('head-search'), $('head-search').querySelector('input'), look);
$('head-search').querySelector('input').addEventListener('focus', () => { if (!data) load(); }); // a head start, before they type
$('head-search').addEventListener('submit', e => {
  e.preventDefault();
  go(browseLink({...newFilters(), q: e.target.querySelector('input').value}));
});
function themes() {
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === chosen));
}
let chosen = window.ppTheme.get();
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { chosen = b.dataset.mode; window.ppTheme.set(chosen); themes(); }));
themes();

// ---------- newer prices ----------
whenRead(first => { mend(); if (!first && !OWN.includes(now.view)) redraw(); });
// New prices while someone is reading: refresh the page they're on without moving them. Never while they're filling in a form.
function redraw() {
  if (!drawn || Object.hasOwn(FORMS, now.view) || Object.hasOwn(READ, now.view) || ['settings', 'price-report', 'open'].includes(now.view)) return;
  if (updateBrowse && data) updateBrowse(); else { const y = scrollY; show(); scrollTo(0, y); }
}
let renewed = Date.now();
async function renew() {
  renewed = Date.now();
  const r = route(), {page, name} = r, was = page === 'product' ? files.get(name)?.checked : now.checked;
  if (data) await load(); // this draws the page again itself
  if (LISTS[page]) await loadPast();
  const [own] = sheetOf(r), newest = page === 'product' ? was && file(name) : own && !['price-report', 'open'].includes(page) && (!data || OWN.includes(page)) && sheet(own, true);
  if (newest && ((await newest.catch(() => null))?.checked ?? was) !== was && !busy()) redraw();
}
const busy = () => dialog.open || asking.open || main.contains(document.activeElement) && document.activeElement !== main && document.activeElement.tagName !== 'H1';
setInterval(() => {
  window.ppTheme.apply(chosen);
  document.querySelectorAll('.ago').forEach(e => { const at = e.dataset.at || now.checked; if (at) e.textContent = `${e.dataset.before}checked ${ago(at)}`; });
  if (Date.now() - renewed > OLD && !document.hidden && !busy()) renew();
}, 60e3);

// ---------- what the account, alert and phone pages share with the rest ----------
// Where a list only knows a product's shops, its link to the shop comes a moment later. Until then the button opens the product.
// `pick` chooses the listing. Without it, that's the cheapest in stock.
function laterLink(g, pick = full => inStock(full) || full.items[0]) {
  const a = h('a', {class: 'b', href: productLink(g)}, 'See the shop', h('span', {class: 'hide'}, ` for ${g.name}`));
  details(g).then(full => { const i = pick(full); a.replaceWith(i && shopLink(i) || a); }, () => { /* the product page still works */ });
  return a;
}
const shared = {main, header, load, go, known, arrive, read, corner: g => account.on && watchButton(asItem(g), g), ask, watchPrompt, closeAsk, toast, unwatch, compare, checked, lens, shopLink: laterLink, shopName, checks, relist,
  get data() { return data; }, get groups() { return groups; }, get past() { return past; }, get openable() { return openable; },
  releases: names => releaseList(data, groups, r => names.includes(r.name)), // `data` is here on every page that asks
  suggestions: () => search(groups, {...newFilters(), stock: ['in']}, data.sets).filter(x => x.g.image).slice(0, 5).map(({g, best}) => bay(g, best))};
pages.use(shared);
alerts.use(shared);
phone.use(shared);
account.start();
header();
const sent = $('first'); // the small file behind the page Cloudflare sent, so it needn't be asked for again
if (sent) {
  try { const d = JSON.parse(sent.textContent), r = route(); if (r.page === 'product') keep(d); else sheets.set(sheetOf(r)[0], {d, at: Date.now()}); } catch { /* it's asked for instead */ }
  sent.remove();
}
show();
