import {STOCK, LANGS, TYPES, GROUPS, groupOf, faces, alike, curly, group, fromIndex, fromFile, shops, search, results, newFilters, noFilters, readFilters, writeFilters, sorts, maxPrice, filtered, didYouMean, picks,
  pageFilters, browseLink, firstLook, inStock, shopList, sortShops, findShops, SHOP_SORTS, releaseList, releaseOf, isOut, coverDeal, newestSets, setFacts} from './data.js';
import {h, put, cross, mark, letter, tick, lens, money, plural, ago, productLink, disc, picture, shopLink} from './ui.js';
import {homePage} from './home.js';
import {suggest} from './suggest.js';
import {productView, productHead, listHead, filterWords, inWords, bay as lit, shelf, darkShelf, kinds, field, everyLanguage, compareWords, parts, shopRows, preNote, secondHand, saveRow, named, shopsView, shopWall, shopPanel, SHOPS,
  setView, releasesView, comingPanel, RELEASES} from './views.js';
import {weeklyView, weeklyHead} from './price-report.js';
import {reportButton} from './wrong-match.js';
import {shareButton} from './pass-on.js';
import * as config from './config.js';
import * as account from './account.js';
import * as pages from './account-pages.js';
import * as alerts from './alert-pages.js';
import * as phone from './phone.js';
import * as legal from './legal.js';
import {aboutView, ABOUT} from './about.js';
window.ppStarted = true; // see the end of theme.js
const count = import('./count.js').catch(() => null); // an ad blocker can stop this one, and the site works without it

const $ = id => document.getElementById(id);
const main = $('main'), dialog = $('compare');
// Made here, not in index.html: for 10 minutes after an update a browser can pair this file with the page it kept from before.
const asking = h('dialog', {id: 'ask', tabindex: -1, 'aria-labelledby': 'ask-title'}), toastBox = h('div', {id: 'toast', role: 'status'});
document.body.append(asking, toastBox);
const PAGE = 48;
let data = null, groups = new Map(), past = {}, failed = false, loadedAt = 0; // every product, once a page needs them
const files = new Map(), moves = new Map(); // products read from their own files, by address, and the products that old keys lead to now
const weeks = new Map(); // weekly price reports, by date, with the newest one under ''
let view = '', f = newFilters(), landed = null, shown = PAGE, finding, typing, updateBrowse;

// ---------- small parts ----------
// `at` is for a product read from its own file. Without it, the time follows the search index.
const checked = (before = '', at) => h('span', {class: 'ago', 'data-before': before, 'data-at': at}, `${before}checked ${ago(at || data.checked)}`);
const oldNotice = (at = data.checked) => Date.now() / 1000 - at > 3 * 3600 && h('p', {class: 'warn', role: 'status'}, `Prices were last checked ${ago(at)}, so they may be out of date.`);

// ---------- compare ----------
// It opens straight away, and the shops' titles and links follow from the product's own file.
let comparing;
function compare(g) {
  const close = h('button', {class: 'corner', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close()}, cross()), list = h('div', {class: 'cmp-list'}), about = h('p');
  const mine = comparing = {};
  const fill = g => {
    put(about, `${g.lang}, ${plural(g.total, 'shop')}, `, checked('', g.checked));
    put(list, parts(g).map(p => h('section', null, shopRows(g, p, {bookmark: i => shopWatch(g, i), report: i => report(g, i)}))));
  };
  const get = () => {
    if (g.items[0].url) return fill(g);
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
function open(d) {
  if (!document.querySelector('dialog[open]')) document.documentElement.style.setProperty('--bar', innerWidth - document.documentElement.clientWidth + 'px'); // the page behind must not jump sideways
  d.showModal();
  d.focus(); // not the first link: phones would draw a ring around it
}
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

// ---------- small windows and messages ----------
function ask(title, ...parts) {
  put(asking, h('div', {class: 'col g20'}, h('h2', {id: 'ask-title'}, title), ...parts));
  open(asking);
}
asking.addEventListener('click', e => { if (e.target === asking) asking.close(); });
asking.addEventListener('close', () => { if (!asking.open) { settle(); asking.replaceChildren(); } }); // a typed password must not stay in the page
dialog.addEventListener('close', () => settle());
// While a window is open, nothing outside it can be seen clearly or pressed, so the message moves into it.
const settle = () => { const at = asking.open ? asking : dialog.open ? dialog : document.body; if (toastBox.parentNode !== at) at.append(toastBox); };
let toastEnds;
function toast(text, ...actions) {
  clearTimeout(toastEnds);
  settle();
  actions = actions.filter(Boolean);
  const from = document.activeElement; // where the keyboard goes back to
  const end = () => {
    if (toastBox.matches(':hover') || toastBox.querySelector(':focus-visible')) { toastEnds = setTimeout(end, 2000); return; } // still being used
    const lost = toastBox.contains(document.activeElement);
    toastBox.replaceChildren();
    if (lost) back();
  };
  const back = () => (from?.isConnected && from !== document.body && !toastBox.contains(from) ? from : main.querySelector('h1') || main).focus({preventScroll: true});
  put(toastBox, h('span', null, text), actions.length > 0 && h('span', {class: 'row'}, actions.map(a => h('button', {class: 'link', type: 'button', onclick: () => { toastBox.replaceChildren(); back(); a.run(); }}, a.label))));
  toastEnds = setTimeout(end, actions.length ? 10e3 : 5e3);
}

// The flag beside a shop's listing. Reports go into the same database as accounts.
const report = (g, i) => account.on && reportButton(g, i, {ask, close: () => asking.close(), toast});

// ---------- watching ----------
// The item to save, for every shop or for one. Its shop pages go with it, that shop's own first, so it can be found again if its key ever changes.
const linksOf = (g, shop) => [...new Set([...g.items.filter(i => shop && i.shop === shop).map(i => i.url), ...new Map(g.items.map(i => [i.store, i.url])).values()])].filter(u => u && u.length <= 500).slice(0, 5);
const asItem = (g, i) => ({kind: 'product', term: g.key, label: g.name, links: linksOf(g, i?.shop), ...(i ? {shop_id: i.shop, shop: i.store} : {})});
// A shop's name from its id. For a shop we no longer check, the id is all that's left, so heaps-good-cards becomes Heaps Good Cards.
const checks = id => Object.values(data?.stores || {}).some(s => s.id === id);
const shopName = id => Object.keys(data?.stores || {}).find(s => data.stores[s].id === id) || [...files.values()].flatMap(g => g?.items || []).find(i => i.shop === id)?.store || id.replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
async function toggleWatch(item, g) {
  const row = account.find(item.kind, item.term, item.shop_id);
  if (row) return unwatch(row);
  if (!account.user) return watchPrompt(item, g);
  try {
    if (g && !item.links.length) item.links = await linksFor(g);
    const added = await account.add(item);
    if (item.kind === 'release') return willTell(item, added);
    toast(item.shop_id ? `Watching at ${item.shop}.` : 'Added to your watchlist.', added && item.kind === 'product' && {label: 'Set an alert', run: () => setAlert(added, g)}, added && {label: 'Undo', run: () => unwatch(added)});
  } catch (e) { toast(account.explain(e)); }
}
// a product watched from "More like this" may not be here in full yet, and the form says who has it now
const setAlert = async (row, g) => alerts.edit(row, known(row.term) || g && await details(g).catch(() => g));
// after asking to hear about a release
const willTell = (item, row) => account.settings?.email_on === false && !account.rings() ? toast('Saved, but your emails are all off, so this one won’t be sent.', {label: 'Turn them on', run: () => go('/alerts')})
  : toast(`We’ll ${account.rings() ? 'notify' : 'email'} you when ${item.more ? `another kind of ${item.label} product opens for pre-order` : `${item.label} pre-orders open`}.`, row && {label: 'Undo', run: () => unwatch(row)});
async function unwatch(row) {
  try { await account.remove(row); } catch (e) { return toast(account.explain(e)); }
  const release = row.kind === 'release';
  // the other ways they watch this product stay, so say so
  const left = row.kind === 'product' ? account.watches.filter(w => w.kind === 'product' && w.term === row.term) : [], every = left.some(w => !w.shop_id);
  const still = row.shop_id ? every && 'all shops' : left.length === 1 ? `it at ${shopName(left[0].shop_id)}` : left.length > 1 && `it at ${left.length} shops`;
  // a release starts afresh when it's put back, or it would send news from before again
  toast(release ? `You won’t hear about ${row.label} pre-orders.` : `Removed ${row.label}${row.shop_id ? ` at ${shopName(row.shop_id)}` : ''}.${still ? ` You still watch ${still}.` : ''}`,
    {label: 'Undo', run: () => account.add(release ? {...row, created_at: null} : row).catch(e => toast(account.explain(e)))});
  if (['watchlist', 'alerts'].includes(view)) toastBox.querySelector('button')?.focus({preventScroll: true}); // the button they pressed has gone
}
// The weekly price report by email. Someone without an account logs in first, and then arrive() switches it on.
async function weeklyEmail(on) {
  try { await account.saveSettings({report: on}); } catch (e) { return toast(account.explain(e)); }
  document.querySelectorAll('.w8').forEach(e => e.sync?.());
  if (on && !account.settings.email_on) return toast('Saved, but your emails are all off, so this one won’t be sent.', {label: 'Turn them on', run: () => go('/alerts')});
  toast(on ? 'We’ll email you the price report on Sundays.' : 'You won’t get the price report by email.', {label: 'Undo', run: () => weeklyEmail(!on)});
}
function weeklyButton(cls, words) {
  const is = () => Boolean(account.user && account.settings?.email_on && account.settings.report);
  const b = h('button', {class: cls + ' w8 mail', type: 'button', onclick: () => account.user ? weeklyEmail(!is()) : watchPrompt({kind: 'report', term: 'weekly', label: 'Weekly price report', links: []})});
  b.sync = () => { b.setAttribute('aria-pressed', is()); put(b, is() ? tick() : letter(), is() ? 'We’ll email you on Sundays' : words); };
  b.sync();
  return b;
}
function watchPrompt(item, g) {
  if (g && !item.links.length) linksFor(g).then(links => { item.links = links; }); // here long before anyone finishes logging in
  const wait = () => account.waiting.set({...item, path: item.shop_id ? productLink(g) : here()});
  const release = item.kind === 'release', weekly = item.kind === 'report';
  ask(release || weekly ? 'Log in to get this email' : item.alert ? 'Log in to save this alert' : 'Log in to watch this',
    h('div', {class: 'row item-wait'}, g && picture(g, 's'), h('div', {class: 'grow'}, h('strong', null, item.kind === 'search' ? `Search: ${item.label}` : item.label), h('p', {class: 'mut sm'}, [item.shop_id && `At ${item.shop}. `, weekly ? 'By email, every Sunday morning' : item.alert || release ? `Email me when: ${item.more ? 'more ' : ''}${alerts.says(item).toLowerCase()}` : 'Ready to add to your watchlist']))),
    h('p', {class: 'mut'}, 'A free account keeps your watchlist on every device and emails you about price drops and restocks.'),
    h('div', {class: 'col'}, h('a', {class: 'b full', href: '/register', onclick: wait}, 'Create free account'), h('a', {class: 'b q full', href: '/login', onclick: wait}, 'I have an account, log in'),
      h('button', {class: 'b q full bare', type: 'button', onclick: () => asking.close()}, 'Not now, keep browsing')));
}
// a button that shows whether the item is on the list, and flips it. It fills as soon as it's tapped, and sync() puts it right if saving fails
function watchButton(item, g, big) {
  let busy = false;
  const release = item.kind === 'release', b = h('button', {class: release ? 'b q w8 mail' : big ? 'b q w8' : item.shop_id ? 'b q ic w8' : 'w8 corner', type: 'button', onclick: async () => {
    if (busy) return;
    busy = true;
    if (account.user) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    await toggleWatch(item, g);
    busy = false;
    b.sync();
  }});
  b.sync = () => {
    const is = Boolean(account.find(item.kind, item.term, item.shop_id));
    b.setAttribute('aria-pressed', is);
    if (release) return put(b, is ? tick() : letter(), h('span', null, is ? `We’ll ${account.rings() ? 'notify' : 'email'} you` : `${account.rings() ? 'Notify' : 'Email'} me when ${item.more ? 'more' : 'pre-orders'} open`, h('span', {class: 'hide'}, is ? ` about ${item.label} pre-orders` : ` for ${item.label}`)));
    const what = item.kind === 'search' ? 'this search' : item.shop_id ? `${named(g)} at ${item.shop}` : `${item.label}, ${g.lang}`;
    if (big) put(b, mark(), h('span', null, is ? 'Watching' : 'Watch', item.kind === 'search' ? ' this search' : h('span', {class: 'hide'}, ` ${what}`))); else { put(b, mark()); b.setAttribute('aria-label', `Watch ${what}`); }
  };
  b.sync();
  return b;
}
// The bookmark beside one shop's button. Price files from before shops had ids can't have one.
const shopWatch = (g, i) => account.on && i.shop && watchButton(asItem(g, i), g);
// The way to hear when a release's pre-orders open. A box people can already pre-order gets the usual button instead.
function tellMe(r) {
  if (!account.on || config.ALERTS !== 'on') return null;
  const g = !r.set && r.pre > 0 && groups.get(r.first.key);
  return g ? watchButton(asItem(g), g, true) : watchButton({kind: 'release', term: r.name, label: r.name, links: [], more: r.pre > 0});
}
// Watching every shop doesn't fill the shops' own bookmarks, because each does something different. This says so beside their heading.
function watchingAll(g) {
  const e = h('span', {class: 'w8 every'}, mark(), 'Watching all shops');
  e.sync = () => { e.hidden = !account.find('product', g.key); };
  e.sync();
  return e;
}
// The product's shop pages come from its own file. Without them it can still be watched, because split.mjs keeps track of changed keys.
const linksFor = g => details(g).then(full => linksOf(full), () => []);
// If better title matching changed a product's key, move the watch to the new one. split.mjs records most of these. For the rest, look for
// one of the shop pages saved with the watch in the full price file, once, and only on a page that shows the watchlist.
const mending = new Set();
let lookedUp = false;
async function mend() {
  if (account.state !== 'ready') return;
  const list = account.watches.filter(w => w.kind === 'product' && !groups.has(w.term) && !mending.has(w.id));
  const move = async (w, g) => {
    mending.add(w.id);
    try {
      const {term, label, links} = asItem(await details(g), w.shop_id && {shop: w.shop_id});
      await (account.find('product', term, w.shop_id) ? account.remove(w) : account.edit(w, {term, label, links}));
    } catch { /* tried again next visit */ }
    mending.delete(w.id);
  };
  const lost = list.filter(w => { const g = known(moves.get(w.term)); if (g) move(w, g); return !g; });
  if (!data || !LISTS[view] || lookedUp || !lost.some(w => w.links.length)) return;
  lookedUp = true;
  const byLink = new Map([...(data.items ? groups : (await readAll().catch(() => ({groups: new Map()}))).groups).values()].flatMap(g => g.items.map(i => [i.url, g])));
  for (const w of lost) { const g = w.links.map(u => byLink.get(u)).find(Boolean); if (g) move(w, groups.get(g.key) || g); }
}

// ---------- a product on a shelf ----------
const bay = (g, best, more) => lit(g, best, {...more, corner: account.on && watchButton(asItem(g), g), button: h('button', {class: 'b q', type: 'button', 'aria-haspopup': 'dialog', onclick: () => compare(g)}, compareWords(g))});

// ---------- what's under a search box while someone types ----------
// The first five products, in the same order as the list they'd get, and how many there are in all. Someone who's on a page that only has one product
// waits for the rest of them first.
async function look(q) {
  if (!data) {
    await load();
    if (!data) { failed = false; return null; } // the page they're on doesn't need them
  }
  const usual = {...newFilters(), q}, {found} = results(groups, usual, data.sets), all = found.length ? found : search(groups, {...usual, stock: []}, data.sets), meant = !all.length && didYouMean(groups, q);
  return {found: all.slice(0, 5), all: all.length, href: browseLink(found.length ? usual : {...usual, stock: []}, data), meant: meant && {q: meant, href: browseLink({...newFilters(), q: meant}, data)}};
}

// ---------- home ----------
// Its top shows and can be used before the prices are here. From then on the same page is filled in again when there are new ones.
let front;
function home() {
  if (front?.box.parentNode !== main) {
    const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Search products', placeholder: 'Try “elite trainer box”', autocomplete: 'off', enterkeyhint: 'search'});
    front = homePage(suggest(h('form', {class: 'find', role: 'search', onsubmit: e => { e.preventDefault(); go(browseLink({...newFilters(), q: q.value})); }}, q, h('button', {class: 'b ink', type: 'submit'}, 'Search')), q, look));
    put(main, front.box);
  }
  document.title = 'PokePrice: compare Pokémon TCG prices in Australia';
  if (!data) return;
  // split.mjs chooses the deal, because the shop's link and its title aren't in the search index. Price files from before that have no link for it
  const chosen = groups.get(data.deal?.key), own = !chosen && coverDeal(groups), deal = chosen ? {...data.deal, g: chosen} : own && {...own, url: own.g.items[0].url};
  front.fill({data, groups, past, deal}, {corner: g => account.on && watchButton(asItem(g), g), checked, pitch: account.on && !account.user, dashboard: account.user, notice: oldNotice()});
}

// ---------- browse ----------
function browse() {
  const flip = (k, v) => { f[k] = f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]; };
  // the heading and the shop's panel can get taller or shorter, and the filters must stay under the finger that's using them
  const again = () => { const was = strip.getBoundingClientRect().top; shown = PAGE; update(); scrollBy(0, strip.getBoundingClientRect().top - was); };
  const change = fn => { fn(); clearTimeout(typing); again(); };
  const later = fn => { fn(); clearTimeout(typing); typing = setTimeout(again, 150); };

  const title = h('h1', {tabindex: -1});
  // a type belongs to one of the kinds, so choosing either puts the other away, and the kind of the chosen type stays lit
  const kind = kinds(faces(groups), (k, ...inside) => {
    const b = h('button', {class: k && 'type-' + k, type: 'button', onclick: () => change(() => Object.assign(f, {group: f.group === k ? '' : k, type: ''}))}, inside);
    b.sync = () => b.setAttribute('aria-pressed', (f.type ? groupOf(f.type) : f.group) === k);
    return b;
  });
  const q = h('input', {class: 'in', type: 'search', placeholder: 'Product, set or type', autocomplete: 'off', enterkeyhint: 'search', oninput: () => later(() => f.q = q.value)});
  const pick = (label, k, options) => {
    if (f[k] && !options.some(([v]) => v === f[k])) options = [...options, [f[k], f[k]]]; // from an old link: keep it visible so it can be removed
    const s = h('select', {class: 'in', autocomplete: 'off', onchange: () => change(() => { f[k] = s.value; if (k === 'type') f.group = ''; })}, options.map(([v, text]) => h('option', {value: v}, text)));
    s.sync = () => s.value = f[k];
    return field(label, s);
  };
  const same = list => list.map(v => [v, curly(v)]), used = new Set([...groups.values()].map(g => g.set));
  const max = h('input', {class: 'in num', inputmode: 'decimal', placeholder: 'Max $', autocomplete: 'off', enterkeyhint: 'done', 'aria-describedby': 'max-says', oninput: () => later(() => f.max = max.value)});
  const maxSays = h('p', {id: 'max-says', class: 'max-says', role: 'status'});
  // phones have the list below all of this, so searching from the keyboard goes down to it
  const strip = h('form', {class: 'strip', role: 'search', onsubmit: e => { e.preventDefault(); document.activeElement.blur(); if (count.getBoundingClientRect().top > innerHeight * .6) count.scrollIntoView(); }},
    field('Search', q, 'wide'), field('Highest price', max, 'max'), maxSays, pick('Product type', 'type', [['', 'All product types'], ...same(Object.keys(TYPES))]), pick('Set', 'set', [['', 'All sets'], ...same((data.sets || []).filter(s => used.has(s)))]),
    pick('Shop', 'store', [['', 'All shops'], ...same(Object.keys(data.stores).sort((a, b) => a.localeCompare(b)))]), pick('Sort', 'sort', sorts()));
  const chip = (label, is, fn) => {
    const b = h('button', {class: 'chip', type: 'button', onclick: () => change(fn)}, label);
    b.sync = () => b.setAttribute('aria-pressed', is());
    return b;
  };
  const langs = [chip(everyLanguage(), () => !f.lang.length, () => f.lang = []), ...LANGS.map(l => chip(l, () => f.lang.includes(l), () => flip('lang', l)))];
  const stock = Object.keys(STOCK).map(s => chip(STOCK[s], () => f.stock.includes(s), () => flip('stock', s)));
  // back to how Browse starts, which is what's in stock or may be. The words they searched for and the order of the list stay
  const start = () => ({...noFilters(), stock: newFilters().stock}), taken = h('div', {role: 'group', 'aria-label': 'Chosen filters'});
  const clear = h('button', {class: 'link', type: 'button', onclick: () => { change(() => Object.assign(f, start())); langs[0].focus({preventScroll: true}); }}, 'Clear all filters');
  const pills = h('div', {class: 'pills'}, h('div', {role: 'group', 'aria-label': 'Language'}, langs), h('div', {role: 'group', 'aria-label': 'Availability'}, stock), clear, taken);
  const total = h('strong', {role: 'status'}), count = h('p', {class: 'count'}, total, ' ', h('span', {class: 'mut'}, checked())), list = h('div', {id: 'results'}), empty = h('div', {class: 'none'}), popular = h('div'), instead = h('div', {class: 'instead', role: 'status'}), shopInfo = h('div'), dates = h('div');
  const more = h('button', {class: 'b', type: 'button', onclick: () => { const n = shown; shown += PAGE; update(); list.querySelectorAll('.bay-info>a')[n]?.focus({preventScroll: true}); }}, 'Show more');
  const links = h('div', {class: 'col'});

  const active = () => [
    ...f.stock.map(s => ({k: 'stock', label: STOCK[s], off: () => flip('stock', s)})),
    ...f.lang.map(l => ({k: 'lang', label: l, off: () => flip('lang', l)})),
    ...(f.group ? [{k: 'group', label: GROUPS[f.group].name, off: () => f.group = ''}] : []),
    ...['type', 'set', 'store'].filter(k => f[k]).map(k => ({k, label: curly(f[k]), off: () => f[k] = ''})),
    ...(maxPrice(f) ? [{k: 'max', label: `Up to ${money(maxPrice(f))}`, off: () => f.max = ''}] : [])];
  let on = [];

  function nothing() {
    const asked = f.q.trim(), without = search(groups, {...f, ...noFilters()}, data.sets).length;
    if (!without && asked) {
      const meant = didYouMean(groups, asked);
      put(popular, h('h2', null, 'Popular products'), shelf(picks(groups, data.sets, 6).map(g => bay(g, g.items[0]))));
      return put(empty, h('h2', null, 'No products match'), h('p', null, `No shop we check lists “${asked}”. ${meant ? `Did you mean ${meant}?` : 'Check the spelling or try fewer words.'}`),
        meant && h('button', {class: 'b ink', type: 'button', onclick: () => { change(() => f.q = meant); title.focus({preventScroll: true}); }}, `Search for ${meant}`));
    }
    // the right products, but not the right availability: say which, because taking off one stock filter alone wouldn't help
    const other = f.stock.length ? search(groups, {...f, stock: []}, data.sets) : [], n = other.length;
    if (n) return put(empty, h('h2', null, 'No products match'), h('p', null, `${plural(n, 'product')} would match, but ${other.every(x => x.best.status === 'sold') ? n === 1 ? 'it’s sold out' : 'they’re all sold out' : 'not with the availability you chose'}.`),
      h('button', {class: 'b ink', type: 'button', onclick: () => { change(() => f.stock = []); list.querySelector('a')?.focus({preventScroll: true}); }}, n === 1 ? 'Show it' : 'Show them'));
    // which filters, taken off one at a time, would bring something back?
    const blocking = on.filter(a => results(groups, {...f, [a.k]: noFilters()[a.k]}, data.sets).found.length);
    const names = list => new Intl.ListFormat('en-AU').format([...new Set(list.map(a => a.label))]);
    // when even the usual availability would leave nothing, it goes too
    const usual = results(groups, {...f, ...start()}, data.sets).found.length;
    put(empty, h('h2', null, 'No products match'), h('p', null, blocking.length ? `In the way: ${names(blocking)}. Remove ${blocking.length > 1 ? 'one of them' : 'it'} to see more.` : `These filters don’t have a product in common: ${names(on)}.`),
      on.length > 0 && without > 0 && h('button', {class: 'b ink', type: 'button', onclick: () => { change(() => Object.assign(f, usual ? start() : noFilters())); q.focus(); }}, 'Clear all filters'));
  }

  function update() {
    const {found, pre} = results(groups, f, data.sets);
    on = active();
    // a set's own page has no filters, so choosing one here stays here
    const p = writeFilters(f), link = browseLink(f, data), page = /^\/(set|type|shop)\//.exec(link)?.[1], url = landed?.as === p ? landed.path : page === 'set' ? '/browse?' + p : link, about = page && listHead(page, f[page === 'shop' ? 'store' : page]);
    title.textContent = f.q.trim() ? `Results for “${f.q.trim()}”` : about ? about.name : f.group ? GROUPS[f.group].name : 'All products';
    document.title = about ? about.title : (f.q.trim() ? `${f.q.trim()}, ` : '') + 'Browse, PokePrice';
    if (q.value.trim() !== f.q.trim()) q.value = f.q;
    if (max.value.trim() !== f.max.trim()) max.value = f.max;
    const wrong = /[^$\s]/.test(f.max) && !maxPrice(f);
    max.setAttribute('aria-invalid', wrong);
    put(maxSays, wrong && 'Use a number above 0, such as 150.');
    clear.hidden = !filtered(f);
    [...kind.children, ...strip.querySelectorAll('select'), ...langs, ...stock].forEach(e => e.sync());
    total.textContent = plural(found.length, 'product');
    const words = filterWords(f);
    // a type's or shop's own page goes by its name, and any other list by how many it found and what was chosen
    listed = url.startsWith('/type/') ? {text: 'Back to ' + inWords(listHead('type', f.type).name)} : url.startsWith('/shop/') ? {text: 'Back to ' + f.store}
      : words.length ? {text: `Back to ${plural(found.length, 'product')}`, kept: words} : {text: 'Back to all products'};
    // the buttons above already show the kind, the languages and the availability. What's chosen from a menu gets one of its own
    const own = on.filter(a => ['type', 'set', 'store', 'max'].includes(a.k));
    taken.hidden = !own.length;
    put(taken, own.map((a, i) => h('button', {class: 'chip act', type: 'button', 'aria-label': 'Remove filter ' + a.label, onclick: () => {
      change(a.off);
      (taken.children[Math.min(i, taken.children.length - 1)] || q).focus({preventScroll: true});
    }}, a.label, cross())));
    put(list, found.length > 0 && shelf(found.slice(0, shown).map(({g, best}) => bay(g, best, {from: f.store ? 'At ' + best.store : ''}))));
    const shop = f.store && shopList(data.stores, groups).find(s => s.name === f.store);
    shopInfo.hidden = !shop;
    put(shopInfo, shop && shopPanel(shop, {checked, when: ago}));
    const coming = f.set && releaseList(data, groups, r => r.set === f.set && !isOut(r) && (!f.lang.length || f.lang.includes(r.lang)))[0];
    dates.hidden = !coming;
    put(dates, coming && comingPanel(coming, tellMe(coming)));
    if (instead.dataset.for !== `${pre} ${found.length}`) { instead.dataset.for = `${pre} ${found.length}`; put(instead, preNote(pre, found.length)); } // it's read out each time it changes
    more.hidden = found.length <= shown;
    empty.hidden = found.length > 0;
    put(popular);
    if (!found.length) nothing();
    // sorting and the usual availability aren't part of what's being watched
    const saved = writeFilters({...f, sort: 'shops'}), asked = saved && saved.length <= 500 && {kind: 'search', term: saved, label: words.join(', ').slice(0, 200)};
    put(links, account.on && asked && saveRow(watchButton(asked, null, true)), secondHand('Check second-hand listings too.',
      ['pokemon', f.lang.length === 1 && f.lang[0] !== 'English' && f.lang[0], f.q.trim(), f.set, TYPES[f.type || GROUPS[f.group]?.types[0]]].filter(Boolean).join(' ')));
    if (here() !== url) history.replaceState(history.state, '', url);
    canonical();
  }
  updateBrowse = update;

  put(main, h('div', {class: 'browse'}, title, oldNotice(), shopInfo, dates, kind, strip, pills, h('h2', {class: 'hide'}, 'Products'), count, instead, list, empty, popular, more), links);
  update();
  const lit = kind.querySelector('[aria-pressed=true]'); // the buttons are wider than a phone
  if (lit) kind.scrollLeft = lit.offsetLeft - (kind.clientWidth - lit.clientWidth) / 2;
}

// ---------- a set ----------
function setPage({name}) {
  const own = pageFilters('set', name, data);
  if (!own) return missing();
  const {set} = own, {f, found, pre} = firstLook(groups, own, data.sets), term = writeFilters(f), release = data.releases?.find(r => r.set === set), items = found.map(x => x.g), shelves = h('div', {id: 'results'});
  const more = h('button', {class: 'b', type: 'button', onclick: () => { const n = shown; shown += PAGE; fill(); rememberSoon(); shelves.querySelectorAll('.bay-info>a')[n]?.focus({preventScroll: true}); }}, 'Show more');
  const fill = () => { put(shelves, shelf(found.slice(0, shown).map(({g, best}) => bay(g, best)))); more.hidden = found.length <= shown; };
  fill();
  document.title = listHead('set', set).title;
  listed = {text: 'Back to ' + set};
  put(main, setView({set, release, list: items.slice(0, PAGE), count: found.length, pre, facts: setFacts(set, groups, newestSets(data, groups, 4))}, {checked, shelf: [shelves, more], button: tellMe, notice: oldNotice(),
    save: account.on && watchButton({kind: 'search', term, label: set + (f.stock.length ? '' : ', Any availability')}, null, true)}));
}

// ---------- product ----------
// It's in the page Cloudflare sent, in the product's own file, or in the full price file if there are no small files.
const opened = new Map(); // what someone has opened on each product's page, and where they left the slider, so new prices or going back don't change it
function product({name, id}) {
  const g = name ? files.get(name) : known(id) || known(moves.get(id));
  if (!g) return missing('We can’t find that product', 'No shop we check lists it any more, or the link is incomplete.');
  document.title = productHead(g).title;
  if (!opened.has(g.key)) opened.set(g.key, {});
  const at = g.checked || data.checked;
  put(main, productView(g, {back: history.state?.back, hist: g.history || past[g.key], at, checked: before => checked(before, g.checked), notice: oldNotice(g.checked), share: shareButton(g, {at, ask, close: () => asking.close(), toast}),
    watch: account.on && watchButton(asItem(g), g, true), watching: account.on && watchingAll(g), bookmark: i => shopWatch(g, i), report: account.on && (i => report(g, i)), alert: account.on && alerts.panel(g, asItem(g)), corner: x => account.on && watchButton(asItem(x), x),
    open: opened.get(g.key), release: g.release || releaseOf(data?.releases, g), like: g.like || data && alike(groups)(g)}));
}
function missing(heading = 'We can’t find that page', text = 'The link may be incomplete.') {
  lost = true;
  document.title = heading.replace('We can’t find that', 'No such') + ', PokePrice';
  put(main, h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, heading), h('p', {class: 'mut'}, text), h('div', null, h('a', {class: 'b', href: '/browse'}, 'Browse all products'))));
}

// ---------- the shops we check, and the release calendar ----------
function shopsPage() {
  document.title = SHOPS.title;
  const list = shopList(data.stores, groups), wall = h('div'), says = h('p', {class: 'mut', role: 'status'});
  const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Find a shop', placeholder: 'Find a shop', value: finding.q, autocomplete: 'off', enterkeyhint: 'search', oninput: () => { finding.q = q.value; fill(); rememberSoon(); }});
  const buttons = Object.entries(SHOP_SORTS).map(([by, label]) => { const b = h('button', {class: 'chip', type: 'button', onclick: () => { finding.by = by; fill(); rememberSoon(); }}, label); b.sync = () => b.setAttribute('aria-pressed', finding.by === by); return b; });
  // someone looking for a shop we have no prices from finds it too, and why
  const fill = () => {
    const asked = finding.q.trim(), found = asked ? findShops(list, asked) : list.filter(s => s.all);
    buttons.forEach(b => b.sync());
    put(wall, shopWall(sortShops(found, finding.by), ago));
    put(says, asked && (found.length ? `${plural(found.length, 'shop')} with “${asked}” in the name.` : `We don’t check a shop called “${asked}”. Look for another part of its name.`));
  };
  fill();
  // on a phone the keyboard goes away, and the shops come up to where they can be seen
  const find = h('form', {class: 'shop-find', role: 'search', onsubmit: e => { e.preventDefault(); q.blur(); if (wall.getBoundingClientRect().top > innerHeight * .6) find.scrollIntoView(); }}, q, h('div', {role: 'group', 'aria-label': 'Sort shops'}, buttons));
  put(main, shopsView(list, {checked, when: ago, find, wall: [says, wall]}));
}
function releasesPage() {
  document.title = RELEASES.title;
  put(main, releasesView(releaseList(data, groups), {checked, button: tellMe}));
}

// the newest weekly price report, or the one with this date. Until the first one, or a check has made its file, the page says when it comes out
function weeklyPage({name}) {
  const {d} = weeks.get(name);
  if (name && !d) return missing('We can’t find that report', 'There wasn’t one that day, or the link is incomplete.');
  document.title = weeklyHead(d || {}, name).title;
  put(main, weeklyView(d || {}, {button: account.on && config.ALERTS === 'on' && weeklyButton, corner: g => account.on && watchButton(asItem(g), g)}));
}

// ---------- opening packs. Its code and its look only load when someone goes there ----------
let packs;
const packStyle = () => new Promise((done, failed) => {
  const href = new URL('open.css', import.meta.url).href, here = [...document.querySelectorAll('link[rel=stylesheet]')].find(l => l.href === href);
  if (here) return here.sheet ? done() : (here.addEventListener('load', done), here.addEventListener('error', failed));
  const link = h('link', {rel: 'stylesheet', href, onload: done, onerror: e => { link.remove(); failed(e); }});
  document.head.append(link);
});
async function getPacks() {
  const [m] = await Promise.all([import('./open.js'), load(), packStyle()]);
  if (!data) return; // load() has said why
  await m.prepare(shared);
  packs = m;
}

// ---------- pages and addresses: /, /browse?q=etb, /product/NAME, /set/NAME, /type/NAME, /shop/ID, /shops, /releases, /open?p=NAME, /price-report, /about and the account pages ----------
// Cloudflare sends the first page with its words already in it (cloudflare/pages.mjs). From then on, pages are drawn here.
const PRICES = {home, product, set: setPage, shops: shopsPage, releases: releasesPage, open: r => packs.open(r.params), 'price-report': weeklyPage, browse({kind, name, params}) {
  landed = null;
  f = kind ? pageFilters(kind, name, data) : readFilters(params);
  if (!f) { f = newFilters(); return missing(); }
  if (kind) { f = firstLook(groups, f, data.sets).f; landed = {path: location.pathname, as: writeFilters(f)}; }
  browse();
}};
const LISTS = {dashboard: pages.dashboard, watchlist: pages.watchlist, alerts: alerts.alerts}; // these need the prices, and a login
const FORMS = {login: () => pages.login(), register: pages.register, reset: pages.reset, 'new-password': r => pages.newPassword(r.params), confirm: r => pages.confirm(r.params), unsubscribe: r => alerts.unsubscribe(r.params)};
const READ = {about() { document.title = ABOUT.title; put(main, aboutView({by: config.RUN_BY, contact: config.CONTACT})); }, privacy: legal.privacy, terms: legal.terms, 'my-visits': legal.myVisits, missing: () => missing()};
const ALL = {...PRICES, ...READ, ...(account.on ? {...LISTS, ...FORMS, settings: r => pages.settings(r.params)} : {})};
const HIDDEN = ['new-password', 'confirm', 'unsubscribe']; // their codes stay after the #, because browsers never send that part to a server
let from = '', fromBack; // the product or search someone was on before they went to log in, and the way back it had
const here = () => location.pathname + location.search;

// ---------- the way back from a product ----------
// The browser's own Back button brings a list back as they left it: see remember(). The bar over a product goes back the same way, so nothing is lost.
// Each page someone opens knows how many came before it, and a product also knows which of those was the list. A product opened from another one keeps the first one's list.
let listed; // what to call the list on the screen
const PLACES = {home: 'home', releases: 'releases', open: 'opening packs', 'price-report': 'the price report', watchlist: 'your watchlist', alerts: 'your alerts', dashboard: 'your dashboard'};
const before = () => history.state?.before || 0;
function wayBack(href) {
  if (!/^\/product[/?]/.test(href)) return;
  if (view === 'product') return history.state?.back;
  if (Object.hasOwn(FORMS, view)) return href === from ? fromBack : undefined; // they logged in, and it's the product they were on
  const list = ['browse', 'set'].includes(view) ? listed : PLACES[view] && {text: 'Back to ' + PLACES[view]};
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
  if (!instead) remember();
  history[instead ? 'replaceState' : 'pushState'](next(href, instead), '', href);
  show(true);
}
// Phones share this address, and search engines keep it.
const canonical = () => document.querySelector('link[rel=canonical]')?.setAttribute('href', 'https://pokeprice.org' + location.pathname);

// Is what the page needs here? If not, ask for it and draw the page once it comes.
function ready({page, name, id}, moved) {
  const again = () => { const r = route(); if (r.page === page && r.name === name && r.id === id && !drawn) show(moved); };
  if (page === 'product' && name) {
    const kept = files.get(name); // null: there's no such product
    if (kept === null || kept && Date.now() - kept.at < 10 * 60e3) return true;
    file(name).then(again, e => { if (e.message === '404') files.set(name, null); else if (kept) kept.at = Date.now(); else failed = true; again(); });
  } else if (page === 'price-report') { // it only needs its own small file
    const kept = weeks.get(name);
    if (kept && Date.now() - kept.at < 10 * 60e3) return true;
    read(name ? `price-report/${name}.json` : 'price-report.json').catch(e => { if (e.message === '404') return null; if (kept) return kept.d; throw e; }).then(d => { weeks.set(name, {d, at: Date.now()}); }, () => { failed = true; }).then(again);
  } else if (page === 'open') {
    if (packs && data) return true;
    getPacks().catch(() => { failed = true; }).then(again);
  } else if (!PRICES[page] && !LISTS[page] || data) return true;
  else load().then(again);
  return false;
}
let drawn = false, slow, lost, last; // is the page they asked for on the screen? Or was there no such page? And what was there before it?
function show(moved) {
  clearTimeout(typing);
  clearTimeout(slow);
  if (dialog.open) dialog.close();
  if (asking.open) asking.close();
  const r = route(), {page} = r, state = history.state || {};
  if (['login', 'register', 'reset'].includes(page) && account.user) return go('/dashboard', true);
  if (view === 'open' && page !== 'open') packs?.leave();
  view = page;
  updateBrowse = null;
  if (PRICES[page]) { from = page === 'home' ? '' : here(); fromBack = state.back; }
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === (['product', 'set'].includes(page) ? 'browse' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('head-search').hidden = page === 'home' || page === 'browse' || Object.hasOwn(FORMS, page);
  $('head-search').querySelector('input').value = '';
  const needsLogin = !account.user && (LISTS[page] || page === 'settings');
  drawn = false;
  if (!needsLogin && (failed || !ready(r, moved))) {
    if (failed || !moved) waiting(); else slow = setTimeout(waiting, 250); // most come sooner, so the page doesn't flash
    return;
  }
  if (page === 'product') { // an old address, or one with the product's key in it: change it to the product's own
    const g = r.name ? files.get(r.name) : known(r.id) || known(moves.get(r.id));
    if (g?.slug && g.slug !== r.name) { history.replaceState(history.state, '', productLink(g)); return show(moved); }
  }
  shown = state.shown || PAGE;
  finding = state.finding || {q: '', by: 'stock'}; // what they typed and chose on the page about shops
  delete main.dataset.first;
  lost = false;
  if (needsLogin) pages.login({asked: page}); else ALL[page](r);
  drawn = true;
  canonical();
  if (!lost) { const path = needsLogin ? '/login' : page === 'price-report' ? '/price-report' : location.pathname; count.then(c => c?.page(path)); } // every week's report is counted as one page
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
function waiting() {
  if (!failed && view === 'home') return home(); // its top doesn't need the prices
  if (!failed && main.dataset.first === location.pathname) return; // the page Cloudflare sent is already worth reading
  main.replaceChildren(failed ? h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, 'Prices didn’t load'), h('p', {class: 'mut', role: 'alert'}, 'Check your connection, then try again.'),
    h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { failed = false; show(); }}, 'Try again'))) : h('div', null, darkShelf()));
}
history.scrollRestoration = 'manual';
const remember = link => drawn && history.replaceState({...history.state, y: Math.round(scrollY), shown, finding, ...(link ? {link} : {})}, '');
let scrolling;
const rememberSoon = () => { clearTimeout(scrolling); scrolling = setTimeout(remember, 200); };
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
  if (href === here()) { dialog.close(); asking.close(); scrollTo(0, 0); return; }
  remember(href);
  history.pushState(next(href), '', href);
  show(true);
});
addEventListener('popstate', () => { clearTimeout(scrolling); failed = false; show(true); });
// Going backwards with the Tab key, Safari and Firefox can leave what's chosen behind the bar over a product. This brings it out.
main.addEventListener('focusin', e => requestAnimationFrame(() => {
  const bar = main.querySelector('.back')?.getBoundingClientRect(), to = e.target.getBoundingClientRect();
  if (bar && bar.top < 1 && to.top < bar.bottom && e.target !== main && !e.target.closest('.back,h1') && e.target.matches(':focus-visible')) scrollBy(0, to.top - bar.bottom - 12);
}));
addEventListener('hashchange', () => { if (location.hash.startsWith('#/')) show(true); }); // someone pasted an old address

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
  if (['confirm', 'new-password', 'unsubscribe'].includes(view)) return; // these pages finish their own work first
  if (account.user && Object.hasOwn(FORMS, view)) { arrive(); return; }
  if (!account.user && (LISTS[view] || view === 'settings')) { go('/', true); return; }
  const y = scrollY;
  show();
  scrollTo(0, y);
});
account.when('watches', () => {
  header();
  mend();
  document.querySelectorAll('.w8').forEach(e => e.sync?.());
  if (LISTS[view] && drawn && account.user) relist();
  phone.sync();
});
function relist() { const y = scrollY; LISTS[view]?.(); scrollTo(0, y); }
addEventListener('visibilitychange', () => { if (!document.hidden && account.user && !busy()) account.refresh(); }); // changes made on another device

// ---------- header ----------
suggest($('head-search'), $('head-search').querySelector('input'), look);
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

// ---------- prices ----------
// GitHub Actions saves them to the "data" branch, and split.mjs makes the small files there. A copy of the site on another account reads
// that account's prices, and a preview reads its own.
const onGitHub = location.hostname.endsWith('.github.io');
const source = config.PRICES || `https://raw.githubusercontent.com/${onGitHub ? location.hostname.split('.')[0] : 'v0ssss'}/${onGitHub && location.pathname.split('/')[1] || 'pokeprice'}/data/`;
const grab = async name => { const r = await fetch(source + name, {cache: 'no-cache'}); if (!r.ok) throw new Error(r.status); return r; };
const read = async name => (await grab(name)).json(), unzip = async name => new Response((await grab(name)).body.pipeThrough(new DecompressionStream('gzip'))).json();
// Every listing in full, about 1 MB. Only for when the small files are missing, the browser is too old to open them, or a lost watch has to be found.
async function readAll() {
  const d = await (window.DecompressionStream ? unzip('data.json.gz').catch(() => read('data.json')) : read('data.json'));
  return {data: d, groups: group(d)};
}
async function readIndex() {
  const d = await unzip('search.json.gz');
  return {data: d, groups: fromIndex(d)};
}
// one product's own file. An old address leads to the new one.
const asked = new Map();
function keep(p) {
  files.set(p.slug, Object.assign(fromFile(p), {at: Date.now()}));
  loadedAt ||= Date.now();
  (p.was || []).forEach(key => moves.set(key, p.key));
  return p;
}
function file(name) {
  if (!asked.has(name)) asked.set(name, read(`product/${name}.json`).then(async p => { if (!p.to) return keep(p); const g = await file(p.to); files.set(name, g); return g; }).finally(() => asked.delete(name)));
  return asked.get(name);
}
const known = key => groups.get(key) || key && [...files.values()].find(g => g?.key === key);
// the same product with every listing's title and link
async function details(g) {
  const kept = files.get(g.slug);
  if (g.items[0].url || kept && data && kept.checked >= data.checked) return g.items[0].url ? g : kept;
  return file(g.slug).catch(e => { if (kept) return kept; throw e; });
}
let loading;
const load = () => loading ??= (async () => {
  loadedAt = Date.now();
  const [d, old] = await Promise.allSettled([window.DecompressionStream ? readIndex().catch(readAll) : readAll(), read('history.json')]);
  if (old.status === 'fulfilled') past = old.value;
  if (d.status === 'rejected') { if (!data) failed = true; return; }
  if (data && data.checked === d.value.data.checked) return;
  const first = !data;
  ({data, groups} = d.value);
  Object.entries(data.moved || {}).forEach(([key, to]) => moves.set(key, to));
  mend();
  if (!first) redraw();
})().finally(() => { loading = null; });
// new prices while someone is reading: refresh the page they're on without moving them. Never while they're filling in a form.
function redraw() {
  if (!drawn || Object.hasOwn(FORMS, view) || Object.hasOwn(READ, view) || ['settings', 'price-report', 'open'].includes(view)) return;
  if (updateBrowse) updateBrowse(); else { const y = scrollY; show(); scrollTo(0, y); }
}
async function renew() {
  const {page, name} = route(), was = page === 'product' && files.get(name)?.checked;
  if (data || !was) await load();
  if (was) { loadedAt = Date.now(); if ((await file(name).catch(() => ({checked: was}))).checked !== was && !busy()) redraw(); }
}
const busy = () => dialog.open || asking.open || main.contains(document.activeElement) && document.activeElement !== main && document.activeElement.tagName !== 'H1';
setInterval(() => {
  window.ppTheme.apply(chosen);
  document.querySelectorAll('.ago').forEach(e => { const at = e.dataset.at || data?.checked; if (at) e.textContent = `${e.dataset.before}checked ${ago(at)}`; });
  if (loadedAt && Date.now() - loadedAt > 10 * 60e3 && !document.hidden && !busy()) renew();
}, 60e3);
// Where a list only knows a product's shops, its link to the shop comes a moment later. Until then the button opens the product.
// `pick` chooses the listing. Without it, that's the cheapest in stock.
function laterLink(g, pick = full => inStock(full) || full.items[0]) {
  const a = h('a', {class: 'b', href: productLink(g)}, 'See the shop', h('span', {class: 'hide'}, ` for ${g.name}`));
  details(g).then(full => { const i = pick(full); a.replaceWith(i && shopLink(i) || a); }, () => { /* the product page still works */ });
  return a;
}
const shared = {main, header, load, go, known, arrive, read, corner: g => account.on && watchButton(asItem(g), g), ask, watchPrompt, closeAsk: () => asking.close(), toast, unwatch, compare, checked, lens, shopLink: laterLink, shopName, checks, relist,
  get data() { return data; }, get groups() { return groups; }, get past() { return past; },
  releases: names => releaseList(data, groups, r => names.includes(r.name)), // `data` is here on every page that asks
  suggestions: () => search(groups, {...newFilters(), stock: ['in']}, data.sets).filter(x => x.g.image).slice(0, 5).map(({g, best}) => bay(g, best))};
pages.use(shared);
alerts.use(shared);
phone.use(shared);
account.start();
header();
const sent = $('first'); // the product or the price report in the page Cloudflare sent, so it needn't be asked for again
if (sent) {
  try { const d = JSON.parse(sent.textContent), {page, name} = route(); if (page === 'price-report') weeks.set(name, {d, at: Date.now()}); else keep(d); } catch { /* it's asked for instead */ }
  sent.remove();
}
show();
