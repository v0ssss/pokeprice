import {STOCK, LANGS, TYPES, group, fromIndex, fromFile, shops, search, results, newFilters, noFilters, readFilters, writeFilters, maxPrice,
  pageFilters, browseLink, firstLook, inStock, weekChange, dayOf, shopList, releaseList, releaseOf, isOut} from './data.js';
import {h, put, icon, cross, mark, letter, tick, lens, money, amount, plural, day, ago, productLink, status, picture, shopLink} from './ui.js';
import {productView, productHead, listHead, tile as card, compareWords, parts, partTitle, isCheapest, lateNote, preNote, secondHand, named, shopsView, shopPanel, SHOPS,
  releasesView, comingPanel, releaseLink, countdown, RELEASES} from './views.js';
import {reportButton} from './wrong-match.js';
import {shareButton} from './pass-on.js';
import * as config from './config.js';
import * as account from './account.js';
import * as pages from './account-pages.js';
import * as alerts from './alert-pages.js';
import * as legal from './legal.js';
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
let view = '', f = newFilters(), landed = null, shown = PAGE, typing, updateBrowse;
const SLIDE_SECONDS = 5; // how long each popular product shows on the homepage
let rotating, slide = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- small parts ----------
// `at` is for a product read from its own file. Without it, the time follows the search index.
const checked = (before = '', at) => h('span', {class: 'ago', 'data-before': before, 'data-at': at}, `${before}checked ${ago(at || data.checked)}`);
const oldNotice = (at = data.checked) => Date.now() / 1000 - at > 3 * 3600 && h('p', {class: 'warn', role: 'status'}, `Prices were last checked ${ago(at)}, so they may be out of date.`);

// ---------- compare ----------
// It opens straight away, and the shops' titles and links follow from the product's own file.
let comparing;
function compare(g) {
  const close = h('button', {class: 'b q ic', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close()}, cross()), list = h('div', {class: 'cmp-list'}), about = h('p', {class: 'mut sm'});
  const mine = comparing = {};
  const fill = g => {
    put(about, `${g.lang}, ${plural(g.total, 'shop')}, `, checked('', g.checked));
    put(list, parts(g).map(p => h('section', null, h('h3', {class: 'part'}, partTitle(p)), h('ul', null, p.items.map(i => h('li', null,
      h('div', null, h('h4', null, i.store), h('div', {class: 'stk'}, status(i.status), report(g, i)), h('span', {class: 'own'}, i.title), i.late && lateNote()),
      h('div', {class: 'rt'}, h('div', {class: 'pr'}, amount(i.price)), isCheapest(g, i) && h('span', {class: 'dn'}, 'Cheapest')),
      h('div', {class: 'acts'}, shopWatch(g, i), shopLink(i))))))));
  };
  const get = () => {
    if (g.items[0].url) return fill(g);
    put(about, `${g.lang}, ${plural(g.total, 'shop')}`);
    put(list, h('p', {class: 'mut', role: 'status'}, 'Loading the shops…'));
    details(g).then(full => { if (comparing === mine && dialog.open) fill(full); }, () => { if (comparing === mine) put(list, h('div', {class: 'col'}, h('p', {class: 'mut', role: 'alert'}, 'The shops didn’t load. Check your connection, then try again.'), h('div', null, h('button', {class: 'b', type: 'button', onclick: get}, 'Try again')))); });
  };
  dialog.replaceChildren(
    h('div', {class: 'cmp-head'}, h('a', {class: 'nm', href: productLink(g)}, picture(g, 's'), h('div', null, h('h2', {id: 'compare-name'}, g.name), about)), close), list,
    h('div', {class: 'cmp-foot'}, h('p', {class: 'mut sm'}, 'Prices don’t include postage.'),
      h('a', {class: 'b q full', href: productLink(g)}, 'View product page and price history')));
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
    toast(item.shop_id ? `Watching at ${item.shop}.` : 'Added to your watchlist.', added && item.kind === 'product' && {label: 'Set an alert', run: () => alerts.edit(added)}, added && {label: 'Undo', run: () => unwatch(added)});
  } catch (e) { toast(account.explain(e)); }
}
// after asking to hear about a release
const willTell = (item, row) => account.settings?.email_on === false ? toast('Saved, but your emails are all off, so this one won’t be sent.', {label: 'Turn them on', run: () => go('/alerts')})
  : toast(`We’ll email you when ${item.more ? `another kind of ${item.label} product opens for pre-order` : `${item.label} pre-orders open`}.`, row && {label: 'Undo', run: () => unwatch(row)});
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
function watchPrompt(item, g) {
  if (g && !item.links.length) linksFor(g).then(links => { item.links = links; }); // here long before anyone finishes logging in
  const wait = () => account.waiting.set({...item, path: item.shop_id ? productLink(g) : here()});
  const release = item.kind === 'release';
  ask(release ? 'Log in to get this email' : item.alert ? 'Log in to save this alert' : 'Log in to watch this',
    h('div', {class: 'row item-wait'}, g && picture(g, 's'), h('div', {class: 'grow'}, h('strong', null, item.kind === 'search' ? `Search: ${item.label}` : item.label), h('p', {class: 'mut sm'}, [item.shop_id && `At ${item.shop}. `, item.alert || release ? `Email me when: ${item.more ? 'more ' : ''}${alerts.says(item).toLowerCase()}` : 'Ready to add to your watchlist']))),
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
    if (release) return put(b, is ? tick() : letter(), h('span', null, is ? 'We’ll email you' : `Email me when ${item.more ? 'more' : 'pre-orders'} open`, h('span', {class: 'hide'}, is ? ` about ${item.label} pre-orders` : ` for ${item.label}`)));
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

// ---------- product tiles ----------
const tile = (g, best, more) => card(g, best, {...more, corner: account.on && watchButton(asItem(g), g), button: h('button', {class: 'b', type: 'button', 'aria-haspopup': 'dialog', onclick: () => compare(g)}, compareWords(g))});

// ---------- home ----------
// One popular product at a time. It waits while someone is pointing at it, using the keyboard in it or comparing.
function showcase(list, at) {
  const step = by => { slide = (slide + by + list.length) % list.length; draw(); };
  const slides = list.map(g => {
    const soon = !at(g, 'in');
    const rows = g.items.filter((i, n) => i.price < Infinity && g.items.findIndex(o => o.store === i.store) === n).slice(0, 3), top = Math.max(...rows.map(i => i.price));
    return h('div', {class: 'slide col', role: 'group', 'aria-roledescription': 'slide', 'aria-label': g.name},
      h('div', {class: 'row'}, picture(g, 'm'), h('div', {class: 'who'},
        h('span', {class: 'badge' + (soon ? ' soon' : '')}, soon ? `Upcoming, pre-order at ${plural(at(g, 'preorder'), 'shop')}` : `In stock at ${plural(at(g, 'in'), 'shop')}`),
        h('a', {class: 'nm', href: productLink(g)}, h('h3', null, g.name), h('span', {class: 'mut sm'}, g.lang + ', ', checked())))),
      h('ul', {class: 'bars'}, rows.map(i => {
        const bar = h('div', {class: 'bar'});
        bar.style.width = Math.max(4, i.price / top * 85) + '%';
        return h('li', null, h('div', {class: 'row'}, h('b', null, i.store), status(i.status), h('strong', {class: 'num'}, money(i.price))), bar);
      })),
      h('button', {class: 'b full end', type: 'button', 'aria-haspopup': 'dialog', onclick: () => compare(g)}, `Compare all ${g.total} shops`, h('span', {class: 'hide'}, ` for ${g.name}`)));
  });
  const stack = h('div', {class: 'stack'}, slides), place = h('span', {class: 'mut sm num'});
  const control = (label, path, fn) => h('button', {class: 'b q ic', type: 'button', 'aria-label': label, onclick: fn}, icon({d: path}));
  const hold = control('Pause', '', () => { paused = !paused; draw(); });
  const box = h('section', {class: 'panel col show', 'aria-roledescription': 'carousel', 'aria-label': 'Current Popular Products'},
    h('h2', {class: 'sub2'}, 'Current Popular Products'), stack,
    h('div', {class: 'row sp'}, place, h('div', {class: 'row g8'}, control('Previous product', 'M15 5l-7 7 7 7', () => step(-1)), hold, control('Next product', 'M9 5l7 7-7 7', () => step(1)))));
  const mouse = matchMedia('(hover: hover)').matches;
  const waiting = () => paused || document.hidden || dialog.open || mouse && box.matches(':hover') || box.querySelector(':focus-visible');
  function draw() {
    slide %= list.length;
    slides.forEach((e, n) => e.classList.toggle('on', n === slide));
    place.textContent = `${slide + 1} of ${list.length}`;
    hold.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    hold.replaceChildren(icon({d: paused ? 'M8 5l11 7-11 7z' : 'M9 5v14M15 5v14'}));
    stack.setAttribute('aria-live', paused ? 'polite' : 'off'); // read out changes only when the visitor makes them
    clearInterval(rotating);
    rotating = setInterval(() => { if (!waiting()) step(1); }, SLIDE_SECONDS * 1000);
  }
  draw();
  return box;
}

function home() {
  const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Search products', placeholder: 'Try “elite trainer box”', autocomplete: 'off', enterkeyhint: 'search'});
  const find = e => { e.preventDefault(); go(browseLink({...newFilters(), q: q.value})); };
  const shortcut = (label, type) => h('a', {class: 'chip', href: browseLink({...newFilters(), type})}, label);
  const all = [...groups.values()].filter(g => g.kind === 'sealed');
  const at = (g, status) => shops(g.items.filter(i => i.status === status));

  // Popular means the most shops have it. Upcoming means it's on pre-order and nobody has it in stock yet.
  const variety = (list, most, clash) => list.reduce((kept, g) => kept.length < most && !clash(kept, g) ? [...kept, g] : kept, []);
  const ready = all.filter(g => g.image && g.total > 2);
  const rank = status => (a, b) => at(b, status) - at(a, status) || b.total - a.total;
  const upcoming = all.filter(g => g.image && at(g, 'preorder') && !at(g, 'in')).sort(rank('preorder'));
  const next = variety(upcoming.filter(g => g.total > 2), 3, (kept, g) => kept.some(k => k.type === g.type));
  const now = variety(ready.filter(g => at(g, 'in') > 2).sort(rank('in')), 7 - next.length, (kept, g) => kept.some(k => (k.set || k.key) === (g.set || g.key)) || kept.filter(k => k.type === g.type).length > 1);
  const popular = now.flatMap((g, n) => [next[n], g]).filter(Boolean);
  const more = upcoming.filter(g => !popular.includes(g)).slice(0, 4);

  const sets = (data.sets || []).map(set => {
    const inSet = all.filter(g => g.set === set), status = inSet.some(g => at(g, 'in')) ? 'in' : 'preorder';
    const n = inSet.filter(g => at(g, status)).length, face = inSet.filter(g => g.image).sort((a, b) => (b.type === 'Booster Box') - (a.type === 'Booster Box') || b.total - a.total)[0];
    return n && face && {set, status, n, face};
  }).filter(Boolean).slice(0, 6);

  const soon = releaseList(data, groups, r => !isOut(r)).slice(0, 4);

  // needs a week of history, and at least four real drops
  const drops = all.map(g => ({g, c: weekChange(g, past[g.key] || [])})).filter(d => d.c && d.c.percent < 0).sort((a, b) => a.c.percent - b.c.percent).slice(0, 4);

  const week = Date.now() / 1000 - 7 * 86400;
  const fresh = all.map(g => ({g, i: g.items.filter(i => i.status === 'in' && i.changed > week && !i.late).sort((a, b) => b.changed - a.changed)[0]}))
    .filter(x => x.i).sort((a, b) => b.i.changed - a.i.changed || b.g.total - a.g.total).slice(0, 6);

  put(main,
    h('div', {class: 'hero'},
      h('div', {class: 'col g24'},
        h('h1', {tabindex: -1}, 'Compare Pokémon TCG prices across Australian shops'),
        h('p', {class: 'lead mut'}, 'See who has it in stock and what it costs today.'),
        account.user && h('p', {class: 'only'}, h('a', {class: 'see', href: '/dashboard'}, 'Open your dashboard')),
        oldNotice(),
        h('form', {class: 'find', role: 'search', onsubmit: find}, h('div', {class: 'srch'}, lens(), q), h('button', {class: 'b', type: 'submit'}, 'Search')),
        h('div', {class: 'row g8'}, shortcut('Booster boxes', 'Booster Box'), shortcut('Elite Trainer Boxes', 'Elite Trainer Box'), shortcut('Tins', 'Tin'), shortcut('Booster bundles', 'Booster Bundle'))),
      popular.length > 0 && showcase(popular, at)),
    sets.length > 2 && h('section', {class: 'col g20'}, h('h2', null, 'Newest sets'),
      h('div', {class: 'sets'}, sets.map(({set, status, n, face}) => h('a', {class: 'tile', href: browseLink({...newFilters(), set, stock: [status]})}, picture(face),
        h('span', null, h('span', {class: 'ttl'}, set), h('span', {class: 'sub mut sm'}, `${plural(n, 'product')} ${status === 'in' ? 'in stock' : 'on pre-order'}`)))))),
    soon.length > 0 && h('section', {class: 'panel col'}, h('div', {class: 'row sp'}, h('h2', null, 'Coming out soon'), h('a', {class: 'see', href: '/releases'}, 'Release calendar')),
      h('ul', {class: 'news'}, soon.map(r => h('li', null, h('a', {href: releaseLink(r) || '/releases'}, picture(r.first || r, 's'),
        h('span', null, h('span', {class: 'ttl'}, named(r)), h('span', {class: 'sub mut sm'}, h('time', {datetime: r.date}, day(dayOf(r.date))), r.pre ? `, pre-orders at ${plural(r.pre, 'shop')}` : ', no pre-orders yet')),
        h('strong', {class: 'num'}, countdown(r))))))),
    more.length === 4 && h('section', {class: 'col g20'},
      h('div', {class: 'row sp'}, h('h2', null, 'More pre-orders'), h('a', {class: 'see', href: '/browse?stock=preorder'}, 'See all pre-orders')),
      h('div', {class: 'g4'}, more.map(g => tile(g, g.items.find(i => i.status === 'preorder'), {level: 'h3'})))),
    drops.length === 4 && h('section', {class: 'col g20'}, h('h2', null, 'Biggest price drops this week'),
      h('div', {class: 'g4'}, drops.map(({g, c}) => tile(g, inStock(g), {level: 'h3', extra: h('span', {class: 'dn'}, `▼ ${-c.percent}%, was ${money(c.was)}`)})))),
    fresh.length > 2 && h('section', {class: 'panel col'}, h('h2', null, 'Just in stock'),
      h('ul', {class: 'news'}, fresh.map(({g, i}) => h('li', null, h('a', {href: productLink(g)}, picture(g, 's'),
        h('span', null, h('span', {class: 'ttl'}, g.name), h('span', {class: 'sub mut sm'}, `${g.lang === 'English' ? '' : g.lang + ', '}${i.store}, ${ago(i.changed)}`)),
        h('strong', {class: 'num'}, money(i.price))))))),
    account.on && !account.user && h('section', {class: 'panel row sp pitch'},
      h('div', {class: 'col g8'}, h('h2', null, 'Keep an eye on the ones you want'), h('p', {class: 'mut'}, 'A free account saves your watchlist and emails you when a price drops or something is back in stock.')),
      h('div', {class: 'row'}, h('a', {class: 'b', href: '/register'}, 'Create free account'), h('a', {class: 'b q', href: '/login'}, 'Log in'))),
  );
  document.title = 'PokePrice: compare Pokémon TCG prices in Australia';
}

// ---------- browse ----------
function browse() {
  const flip = (k, v) => { f[k] = f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]; };
  const change = fn => { fn(); clearTimeout(typing); shown = PAGE; update(); };
  const later = fn => { fn(); clearTimeout(typing); typing = setTimeout(() => { shown = PAGE; update(); }, 150); };

  const title = h('h1', {class: 'mid', tabindex: -1});
  const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Search products', placeholder: 'Search a product, set or type', autocomplete: 'off', enterkeyhint: 'search', oninput: () => later(() => f.q = q.value)});
  const langs = [['All languages', ''], ...LANGS.map(l => [l, l])].map(([label, l]) => {
    const b = h('button', {class: 'chip', type: 'button', onclick: () => change(() => l ? flip('lang', l) : f.lang = [])}, label);
    b.sync = () => b.setAttribute('aria-pressed', l ? f.lang.includes(l) : !f.lang.length);
    return b;
  });
  const ticks = Object.keys(STOCK).map(s => {
    const c = h('input', {type: 'checkbox', autocomplete: 'off', onchange: () => change(() => flip('stock', s))});
    c.sync = () => c.checked = f.stock.includes(s);
    return h('label', {class: 'ck'}, c, STOCK[s]);
  });
  const pick = (label, k, first, options) => {
    if (f[k] && !options.includes(f[k])) options = [f[k], ...options]; // from an old link: keep it visible so it can be removed
    const s = h('select', {class: 'in', autocomplete: 'off', onchange: () => change(() => f[k] = s.value)}, h('option', {value: ''}, first), options.map(o => h('option', {value: o}, o)));
    s.sync = () => s.value = f[k];
    return h('label', {class: 'fld'}, label, s);
  };
  const all = [...groups.values()], used = new Set(all.map(g => g.set));
  const max = h('input', {class: 'in num', inputmode: 'decimal', placeholder: 'Max $', autocomplete: 'off', oninput: () => later(() => f.max = max.value)});
  const clear = () => change(() => Object.assign(f, noFilters()));

  const openPanel = (open, back) => {
    panel.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
    syncToggle();
    if (back) { toggle.focus({preventScroll: true}); toggle.scrollIntoView({block: 'start'}); }
  };
  const toggle = h('button', {class: 'b q only', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'filters', onclick: () => openPanel(!panel.classList.contains('open'))});
  const done = h('button', {class: 'b only', type: 'button', onclick: () => openPanel(false, true)});
  const panel = h('div', {class: 'filt col g20', id: 'filters', role: 'group', 'aria-label': 'Filters'},
    h('fieldset', null, h('legend', null, 'Availability'), ticks),
    pick('Product type', 'type', 'All product types', Object.keys(TYPES)),
    pick('Set', 'set', 'All sets', (data.sets || []).filter(s => used.has(s))),
    pick('Shop', 'store', 'All shops', Object.keys(data.stores).sort((a, b) => a.localeCompare(b))),
    h('label', {class: 'fld'}, 'Highest price', max),
    h('button', {class: 'b q', type: 'button', onclick: clear}, 'Clear all filters'), done);
  const sort = h('select', {class: 'in', 'aria-label': 'Sort', autocomplete: 'off', onchange: () => change(() => f.sort = sort.value)},
    [['shops', 'Most shops first'], ['new', 'Just restocked'], ['low', 'Cheapest first'], ['high', 'Dearest first']].map(([v, t]) => h('option', {value: v}, t)));
  const count = h('strong', {role: 'status'}), pills = h('div', {class: 'row g8'}), list = h('div', {class: 'tiles', id: 'results'}), empty = h('div', {class: 'panel col'}), instead = h('div', {class: 'instead', role: 'status'}), shopInfo = h('div'), dates = h('div');
  const more = h('button', {class: 'b q', type: 'button', onclick: () => { const n = shown; shown += PAGE; update(); list.children[n]?.querySelector('a').focus({preventScroll: true}); }}, 'Show more');
  const links = h('div', {class: 'col'});

  const active = () => [
    ...f.stock.map(s => ({k: 'stock', label: STOCK[s], off: () => flip('stock', s)})),
    ...f.lang.map(l => ({k: 'lang', label: l, off: () => flip('lang', l)})),
    ...['type', 'set', 'store'].filter(k => f[k]).map(k => ({k, label: f[k], off: () => f[k] = ''})),
    ...(maxPrice(f) ? [{k: 'max', label: `Up to ${money(maxPrice(f))}`, off: () => f.max = ''}] : [])];
  let on = [];
  const syncToggle = () => { toggle.textContent = (panel.classList.contains('open') ? 'Hide filters' : 'Filters') + (on.length ? ` (${on.length})` : ''); };

  function nothing() {
    const asked = f.q.trim(), without = search(groups, {...f, ...noFilters()}, data.sets).length;
    // the right products, but not the right availability: say which, because taking off one stock filter alone wouldn't help
    const other = f.stock.length ? search(groups, {...f, stock: []}, data.sets) : [], n = other.length;
    if (n) return put(empty, h('h2', null, 'No products match'), h('p', {class: 'mut'}, `${plural(n, 'product')} would match, but ${other.every(x => x.best.status === 'sold') ? n === 1 ? 'it’s sold out' : 'they’re all sold out' : 'not with the availability you chose'}.`),
      h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { change(() => f.stock = []); list.querySelector('a')?.focus({preventScroll: true}); }}, n === 1 ? 'Show it' : 'Show them')));
    // which filters, taken off one at a time, would bring something back?
    const blocking = on.filter(a => results(groups, {...f, [a.k]: noFilters()[a.k]}, data.sets).found.length);
    const names = list => new Intl.ListFormat('en-AU').format([...new Set(list.map(a => a.label))]);
    put(empty, h('h2', null, 'No products match'), h('p', {class: 'mut'},
      !without && asked ? `No shop we check lists “${asked}”. Check the spelling or try fewer words.`
        : blocking.length ? `In the way: ${names(blocking)}. Remove ${blocking.length > 1 ? 'one of them' : 'it'} to see more.`
          : `These filters don’t have a product in common: ${names(on)}.`),
      on.length > 0 && without > 0 && h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { clear(); q.focus(); }}, 'Clear all filters')));
  }

  function update() {
    const {found, pre} = results(groups, f, data.sets), n = plural(found.length, 'product');
    on = active();
    const p = writeFilters(f), url = landed?.as === p ? landed.path : browseLink(f, data), kind = /^\/(set|type|shop)\//.exec(url)?.[1], about = kind && listHead(kind, f[kind === 'shop' ? 'store' : kind]);
    title.textContent = f.q.trim() ? `Results for “${f.q.trim()}”` : about ? about.name : 'All products';
    document.title = about ? about.title : (f.q.trim() ? `${f.q.trim()}, ` : '') + 'Browse, PokePrice';
    if (q.value.trim() !== f.q.trim()) q.value = f.q;
    if (max.value.trim() !== f.max.trim()) max.value = f.max;
    sort.value = f.sort;
    [...langs, ...panel.querySelectorAll('input,select')].forEach(e => e.sync?.());
    count.textContent = n;
    done.textContent = `Show ${n}`;
    syncToggle();
    pills.hidden = !on.length;
    pills.replaceChildren(...on.map((a, i) => h('button', {class: 'chip act', type: 'button', 'aria-label': 'Remove filter ' + a.label, onclick: () => {
      change(a.off);
      (pills.children[Math.min(i, pills.children.length - 1)] || q).focus({preventScroll: true});
    }}, a.label, cross())));
    list.replaceChildren(...found.slice(0, shown).map(({g, best}) => tile(g, best, {from: f.store ? 'At ' + best.store : ''})));
    const shop = f.store && shopList(data.stores, groups).find(s => s.name === f.store);
    shopInfo.hidden = !shop;
    put(shopInfo, shop && shopPanel(shop, {checked, when: ago}));
    const coming = f.set && releaseList(data, groups, r => r.set === f.set && !isOut(r) && (!f.lang.length || f.lang.includes(r.lang)))[0];
    dates.hidden = !coming;
    put(dates, coming && comingPanel(coming, tellMe(coming)));
    if (instead.dataset.for !== `${pre} ${found.length}`) { instead.dataset.for = `${pre} ${found.length}`; put(instead, preNote(pre, found.length)); } // it's read out each time it changes
    more.hidden = found.length <= shown;
    empty.hidden = found.length > 0;
    if (!found.length) nothing();
    // sorting and the usual availability aren't part of what's being watched
    const saved = writeFilters({...f, sort: 'shops'}), asked = saved && saved.length <= 500 && {kind: 'search', term: saved, label: [f.q.trim() && `“${f.q.trim()}”`, ...on.filter(a => a.k !== 'stock').map(a => a.label),
      ...(saved.includes('stock=') ? [f.stock.length ? new Intl.ListFormat('en-AU', {type: 'disjunction'}).format(f.stock.map(s => STOCK[s])) : 'Any availability'] : [])].filter(Boolean).join(', ').slice(0, 200)};
    put(links, account.on && asked && h('div', {class: 'panel row sp'}, h('div', {class: 'grow'}, h('h3', null, 'Come back to this search'), h('p', {class: 'mut sm'}, 'Save it to your watchlist to see what matches later.')), watchButton(asked, null, true)), secondHand('Check second-hand listings too.',
      ['pokemon', f.lang.length === 1 && f.lang[0] !== 'English' && f.lang[0], f.q.trim(), f.set, TYPES[f.type]].filter(Boolean).join(' ')));
    if (here() !== url) history.replaceState(history.state, '', url);
    canonical();
  }
  updateBrowse = update;

  put(main,
    h('div', {class: 'col g20'}, title, h('form', {class: 'srch', role: 'search', onsubmit: e => { e.preventDefault(); q.blur(); }}, lens(), q),
      h('div', {class: 'row g8 langs', role: 'group', 'aria-label': 'Language'}, langs), oldNotice()),
    h('div', {class: 'side'},
      h('div', {class: 'bar-top row sp'}, toggle, h('p', {class: 'count'}, count, ' ', h('span', {class: 'mut'}, checked())), h('label', {class: 'sort'}, h('span', {class: 'mut sm'}, 'Sort'), sort)),
      panel,
      h('div', {class: 'res col'}, shopInfo, dates, h('h2', {class: 'hide'}, 'Products'), pills, instead, list, empty, more, links)));
  update();
}

// ---------- product ----------
// It's in the page Cloudflare sent, in the product's own file, or in the full price file if there are no small files.
const opened = new Map(); // which lists someone has opened on each product's page, so new prices or going back don't close them
function product({name, id}) {
  const g = name ? files.get(name) : known(id) || known(moves.get(id));
  if (!g) return missing('We can’t find that product', 'No shop we check lists it any more, or the link is incomplete.');
  document.title = productHead(g).title;
  if (!opened.has(g.key)) opened.set(g.key, {});
  const open = opened.get(g.key), at = g.checked || data.checked;
  put(main, productView(g, {hist: g.history || past[g.key], at, checked: before => checked(before, g.checked), notice: oldNotice(g.checked), share: shareButton(g, {at, ask, close: () => asking.close(), toast}),
    watch: account.on && watchButton(asItem(g), g, true), watching: account.on && watchingAll(g), bookmark: i => shopWatch(g, i), report: account.on && (i => report(g, i)), alert: account.on && alerts.panel(g, asItem(g), open), open, release: g.release || releaseOf(data?.releases, g)}));
  arrange();
}
// In one column the shops come before the alert, the history and the details. On wide screens the alert and the details are beside the photo,
// so there they come first. The parts really move, which keeps the keyboard and screen readers in the order people see.
const WIDE = matchMedia('(min-width:1041px)');
function arrange() {
  const item = main.querySelector('.item'), at = document.activeElement;
  if (!item) return;
  item.append(...(WIDE.matches ? ['pic', 'info', 'when', 'det', 'hist', 'comp'] : ['pic', 'info', 'comp', 'when', 'hist', 'det']).map(c => item.querySelector(':scope>.' + c)).filter(Boolean));
  if (at !== document.activeElement) at.focus({preventScroll: true});
}
WIDE.addEventListener?.('change', arrange);
function missing(heading = 'We can’t find that page', text = 'The link may be incomplete.') {
  lost = true;
  document.title = heading.replace('We can’t find that', 'No such') + ', PokePrice';
  put(main, h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, heading), h('p', {class: 'mut'}, text), h('div', null, h('a', {class: 'b', href: '/browse'}, 'Browse all products'))));
}

// ---------- the shops we check, and the release calendar ----------
function shopsPage() {
  document.title = SHOPS.title;
  put(main, shopsView(shopList(data.stores, groups), {checked, when: ago}));
}
function releasesPage() {
  document.title = RELEASES.title;
  put(main, releasesView(releaseList(data, groups), {checked, button: tellMe}));
}

// ---------- pages and addresses: /, /browse?q=etb, /product/NAME, /set/NAME, /type/NAME, /shop/ID, /shops, /releases and the account pages ----------
// Cloudflare sends the first page with its words already in it (cloudflare/pages.mjs). From then on, pages are drawn here.
const PRICES = {home, product, shops: shopsPage, releases: releasesPage, browse({kind, name, params}) {
  landed = null;
  f = kind ? pageFilters(kind, name, data) : readFilters(params);
  if (!f) { f = newFilters(); return missing(); }
  if (kind) { f = firstLook(groups, f, data.sets).f; landed = {path: location.pathname, as: writeFilters(f)}; }
  browse();
}};
const LISTS = {dashboard: pages.dashboard, watchlist: pages.watchlist, alerts: alerts.alerts}; // these need the prices, and a login
const FORMS = {login: () => pages.login(), register: pages.register, reset: pages.reset, 'new-password': r => pages.newPassword(r.params), confirm: r => pages.confirm(r.params), unsubscribe: r => alerts.unsubscribe(r.params)};
const READ = {privacy: legal.privacy, terms: legal.terms, missing: () => missing()};
const ALL = {...PRICES, ...READ, ...(account.on ? {...LISTS, ...FORMS, settings: r => pages.settings(r.params)} : {})};
const HIDDEN = ['new-password', 'confirm', 'unsubscribe']; // their codes stay after the #, because browsers never send that part to a server
let from = ''; // the product or search someone was on before they went to log in
const here = () => location.pathname + location.search;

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
  if (['set', 'type', 'shop'].includes(first) && name && !more.length) return {page: 'browse', kind: first, name, params};
  return {page: !name && first !== 'product' && Object.hasOwn(ALL, first) ? first : 'missing', params};
}
function go(href, instead) {
  clearTimeout(scrolling);
  if (!instead) remember();
  history[instead ? 'replaceState' : 'pushState'](null, '', href);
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
  } else if (!PRICES[page] && !LISTS[page] || data) return true;
  else load().then(again);
  return false;
}
let drawn = false, slow, lost; // is the page they asked for on the screen? Or was there no such page?
function show(moved) {
  clearTimeout(typing);
  clearTimeout(slow);
  clearInterval(rotating);
  if (dialog.open) dialog.close();
  if (asking.open) asking.close();
  const r = route(), {page} = r, state = history.state || {};
  if (['login', 'register', 'reset'].includes(page) && account.user) return go('/dashboard', true);
  view = page;
  updateBrowse = null;
  if (PRICES[page]) from = page === 'home' ? '' : here();
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === (page === 'product' ? 'browse' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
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
  delete main.dataset.first;
  lost = false;
  if (needsLogin) pages.login({asked: page}); else ALL[page](r);
  drawn = true;
  canonical();
  if (!lost) { const path = needsLogin ? '/login' : location.pathname; count.then(c => c?.page(path)); }
  mend();
  if (LISTS[page] && account.state === 'ready') account.refresh(); // it may have changed in another tab
  if (moved) {
    // back to a list: return to the same product. Anywhere else: start at the top.
    const link = state.link && [...main.querySelectorAll('a')].find(a => a.getAttribute('href') === state.link);
    (link || main.querySelector('h1') || main).focus({preventScroll: true});
  }
  scrollTo(0, state.y || 0);
  const part = page === 'settings' && !state.y && document.getElementById(r.params.get('go')); // one section of the settings
  if (part) { part.scrollIntoView(); part.querySelector('h2')?.focus({preventScroll: true}); }
}
function waiting() {
  if (!failed && main.dataset.first === location.pathname) return; // the page Cloudflare sent is already worth reading
  main.replaceChildren(failed ? h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, 'Prices didn’t load'), h('p', {class: 'mut', role: 'alert'}, 'Check your connection, then try again.'),
    h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { failed = false; show(); }}, 'Try again'))) : h('p', {class: 'mut', role: 'status'}, 'Loading prices…'));
}
history.scrollRestoration = 'manual';
const remember = link => drawn && history.replaceState({...history.state, y: Math.round(scrollY), shown, ...(link ? {link} : {})}, '');
let scrolling;
addEventListener('scroll', () => { clearTimeout(scrolling); scrolling = setTimeout(remember, 200); }, {passive: true});
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href]'), href = a?.getAttribute('href');
  if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (href === '#main') { e.preventDefault(); main.focus(); return; }
  if (!/^\/(?!\/)/.test(href) || a.target || a.download) return; // another site, a new tab, or a file to save
  e.preventDefault();
  clearTimeout(scrolling);
  if (href === here()) { dialog.close(); asking.close(); scrollTo(0, 0); return; }
  remember(href);
  history.pushState(null, '', href);
  show(true);
});
addEventListener('popstate', () => { clearTimeout(scrolling); failed = false; show(true); });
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
  if (LISTS[view] && drawn && account.user) { const y = scrollY; LISTS[view](); scrollTo(0, y); }
});
addEventListener('visibilitychange', () => { if (!document.hidden && account.user && !busy()) account.refresh(); }); // changes made on another device

// ---------- header ----------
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
  if (!drawn || Object.hasOwn(FORMS, view) || Object.hasOwn(READ, view) || view === 'settings') return;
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
const shared = {main, header, load, go, known, arrive, ask, watchPrompt, closeAsk: () => asking.close(), toast, unwatch, compare, checked, lens, shopLink: laterLink, shopName, checks,
  get data() { return data; }, get groups() { return groups; }, get past() { return past; },
  releases: names => releaseList(data, groups, r => names.includes(r.name)), // `data` is here on every page that asks
  suggestions: () => search(groups, {...newFilters(), stock: ['in']}, data.sets).filter(x => x.g.image).slice(0, 4).map(({g, best}) => tile(g, best, {level: 'h3'}))};
pages.use(shared);
alerts.use(shared);
account.start();
header();
const sent = $('first'); // the product in the page Cloudflare sent, so it needn't be asked for again
if (sent) { try { keep(JSON.parse(sent.textContent)); } catch { /* it's asked for instead */ } sent.remove(); }
show();
