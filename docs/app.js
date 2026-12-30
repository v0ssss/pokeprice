import {STOCK, LANGS, TYPES, ACCESSORIES, group, shops, search, newFilters, noFilters, readFilters, writeFilters, maxPrice,
  dayOf, today, inStock, span, weekChange, line, goodPrice} from './data.js';
import {h, put, svg, icon, cross, mark, lens, money, amount, plural, day, ago, productLink, status, picture, shopLink} from './ui.js';
import * as account from './account.js';
import * as pages from './account-pages.js';
import * as alerts from './alert-pages.js';
import * as legal from './legal.js';

const $ = id => document.getElementById(id);
const main = $('main'), dialog = $('compare');
// Made here, not in index.html: for 10 minutes after an update a browser can pair this file with the page it kept from before.
const asking = h('dialog', {id: 'ask', tabindex: -1, 'aria-labelledby': 'ask-title'}), toastBox = h('div', {id: 'toast', role: 'status'});
document.body.append(asking, toastBox);
const PAGE = 48;
let data = null, groups = new Map(), past = {}, failed = false, loadedAt = 0;
let view = '', f = newFilters(), shown = PAGE, typing, updateBrowse;
const SLIDE_SECONDS = 5; // how long each popular product shows on the homepage
let rotating, slide = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- small parts ----------
const checked = (before = '') => h('span', {class: 'ago', 'data-before': before}, `${before}checked ${ago(data.checked)}`);
const outOfDate = i => (data.stores[i.store] || {ok: true}).ok === false;
const lateNote = () => h('span', {class: 'own warn'}, 'We couldn’t check this shop last time, so its price may be out of date.');

function secondHand(text, find) {
  const q = encodeURIComponent(find), a = (label, href) => h('a', {href, target: '_blank', rel: 'noopener'}, label, h('span', {class: 'hide'}, ' (opens in a new tab)'));
  return h('div', {class: 'note row sp'}, h('span', null, text), h('div', {class: 'row'},
    a('Search eBay', 'https://www.ebay.com.au/sch/i.html?_nkw=' + q), a('Search Facebook Marketplace', 'https://www.facebook.com/marketplace/search/?query=' + q)));
}
const oldNotice = () => Date.now() / 1000 - data.checked > 3 * 3600 && h('p', {class: 'warn', role: 'status'}, `Prices were last checked ${ago(data.checked)}, so they may be out of date.`);

// ---------- compare ----------
// Shops you can buy from come first. Each part has its own heading, because the prices start again from the cheapest.
const parts = g => Object.keys(STOCK).map(s => ({s, items: g.items.filter(i => i.status === s)})).filter(p => p.items.length);
const partTitle = ({s, items}) => [h('span', {class: 'st s-' + s}, STOCK[s]), h('span', {class: 'mut sm'},
  [plural(shops(items), 'shop'), items.length > 1 && 'cheapest first', s === 'sold' && 'last known prices'].filter(Boolean).join(', '))];
const isCheapest = (g, i) => i === g.items[0] && i.status === 'in' && g.total > 1;
function compare(g) {
  const close = h('button', {class: 'b q ic', type: 'button', 'aria-label': 'Close', onclick: () => dialog.close()}, cross());
  dialog.replaceChildren(
    h('div', {class: 'cmp-head'}, h('a', {class: 'nm', href: productLink(g)}, picture(g, 's'),
      h('div', null, h('h2', {id: 'compare-name'}, g.name), h('p', {class: 'mut sm'}, `${g.lang}, ${plural(g.total, 'shop')}, `, checked()))), close),
    h('div', {class: 'cmp-list'}, parts(g).map(p => h('section', null, h('h3', {class: 'part'}, partTitle(p)), h('ul', null, p.items.map(i => h('li', null,
      h('div', null, h('h4', null, i.store), status(i.status), h('span', {class: 'own'}, i.title), outOfDate(i) && lateNote()),
      h('div', {class: 'rt'}, h('div', {class: 'pr'}, amount(i.price)), isCheapest(g, i) && h('span', {class: 'dn'}, 'Cheapest')),
      shopLink(i))))))),
    h('div', {class: 'cmp-foot'}, h('p', {class: 'mut sm'}, 'Prices don’t include postage.'),
      h('a', {class: 'b q full', href: productLink(g)}, 'View product page and price history')));
  open(dialog);
  dialog.querySelector('.cmp-list').scrollTop = 0;
}
function open(d) {
  document.documentElement.style.setProperty('--bar', innerWidth - document.documentElement.clientWidth + 'px'); // the page behind must not jump sideways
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
asking.addEventListener('close', () => { if (!asking.open) asking.replaceChildren(); }); // a typed password must not stay in the page
let toastEnds;
function toast(text, action) {
  clearTimeout(toastEnds);
  const end = () => {
    if (toastBox.matches(':hover') || toastBox.querySelector(':focus-visible')) { toastEnds = setTimeout(end, 2000); return; } // still being used
    const lost = toastBox.contains(document.activeElement);
    toastBox.replaceChildren();
    if (lost) (main.querySelector('h1') || main).focus({preventScroll: true});
  };
  put(toastBox, h('span', null, text), action && h('button', {class: 'link', type: 'button', onclick: () => { toastBox.replaceChildren(); action.run(); }}, action.label));
  toastEnds = setTimeout(end, action ? 10e3 : 5e3);
}

// ---------- watching ----------
// the item to save. Its shop pages go with it, so it can be found again if its key ever changes.
const linksOf = g => [...new Map(g.items.map(i => [i.store, i.url])).values()].filter(u => u.length <= 500).slice(0, 5);
const asItem = g => ({kind: 'product', term: g.key, label: g.name, links: linksOf(g)});
async function toggleWatch(item, g) {
  const row = account.find(item.kind, item.term);
  if (row) return unwatch(row);
  if (!account.user) return watchPrompt(item, g);
  try {
    const added = await account.add(item);
    toast('Added to your watchlist.', added && item.kind === 'product' && {label: 'Set an alert', run: () => alerts.edit(added)});
  } catch (e) { toast(account.explain(e)); }
}
async function unwatch(row) {
  try { await account.remove(row); } catch (e) { return toast(account.explain(e)); }
  toast(`Removed ${row.label}.`, {label: 'Undo', run: () => account.add(row).catch(e => toast(account.explain(e)))});
  if (view === 'watchlist') toastBox.querySelector('button')?.focus({preventScroll: true}); // the button they pressed has gone
}
function watchPrompt(item, g) {
  const wait = () => account.waiting.set({...item, path: location.hash || '#/'});
  ask(item.alert ? 'Log in to save this alert' : 'Log in to watch this',
    h('div', {class: 'row item-wait'}, g && picture(g, 's'), h('div', {class: 'grow'}, h('strong', null, g ? item.label : `Search: ${item.label}`), h('p', {class: 'mut sm'}, item.alert ? `Email me when: ${alerts.says(item).toLowerCase()}` : 'Ready to add to your watchlist'))),
    h('p', {class: 'mut'}, 'A free account keeps your watchlist on every device and emails you about price drops and restocks.'),
    h('div', {class: 'col'}, h('a', {class: 'b full', href: '#/register', onclick: wait}, 'Create free account'), h('a', {class: 'b q full', href: '#/login', onclick: wait}, 'I have an account, log in'),
      h('button', {class: 'b q full bare', type: 'button', onclick: () => asking.close()}, 'Not now, keep browsing')));
}
// a button that shows whether the item is on the list, and flips it
function watchButton(item, g, big) {
  let busy = false;
  const b = h('button', {class: big ? 'b q w8' : 'w8 corner', type: 'button', onclick: async () => { if (busy) return; busy = true; await toggleWatch(item, g); busy = false; }});
  b.sync = () => {
    const is = Boolean(account.find(item.kind, item.term)), what = item.kind === 'search' ? 'this search' : `${item.label}, ${g.lang}`;
    b.setAttribute('aria-pressed', is);
    if (big) put(b, mark(), h('span', null, is ? 'Watching' : 'Watch', item.kind === 'search' ? ' this search' : h('span', {class: 'hide'}, ` ${what}`))); else { put(b, mark()); b.setAttribute('aria-label', `Watch ${what}`); }
  };
  b.sync();
  return b;
}
// If better title matching changed a product's key, find it again through the shop pages saved with it.
function mend() {
  if (!data || account.state !== 'ready') return;
  let byLink;
  for (const w of account.watches.filter(w => w.kind === 'product')) {
    let g = groups.get(w.term);
    if (!g) {
      byLink ??= new Map([...groups.values()].flatMap(x => x.items.map(i => [i.url, x])));
      g = w.links.map(u => byLink.get(u)).find(Boolean);
      if (!g) continue;
      const {term, label, links} = asItem(g);
      (account.find('product', term) ? account.remove(w) : account.edit(w, {term, label, links})).catch(() => { /* tried again next visit */ });
    } else if (!w.links.some(u => g.items.some(i => i.url === u))) account.edit(w, {links: linksOf(g)}).catch(() => { /* as above */ });
  }
}

// ---------- product tiles ----------
function tile(g, best, {level = 'h2', from, extra} = {}) {
  return h('article', {class: 'tile'}, picture(g), account.on && watchButton(asItem(g), g),
    h('a', {class: 'nm', href: productLink(g)}, h(level, null, g.name), h('span', {class: 'mut sm'}, g.lang)),
    h('div', {class: 'end'}, h('div', {class: 'mut sm'}, from || (g.total > 1 ? 'Best price, ' : 'At ') + best.store),
      h('div', {class: 'pr'}, amount(best.price)), extra || status(best.status)),
    h('button', {class: 'b', type: 'button', 'aria-haspopup': 'dialog', onclick: () => compare(g)}, g.total > 1 ? `Compare ${g.total} shops` : 'See 1 shop',
      h('span', {class: 'hide'}, ` for ${g.name}, ${g.lang}`)));
}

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
  const go = e => { e.preventDefault(); location.hash = '#/browse?' + writeFilters({...newFilters(), q: q.value}); };
  const shortcut = (label, type) => h('a', {class: 'chip', href: '#/browse?' + new URLSearchParams({type})}, label);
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

  // needs a week of history, and at least four real drops
  const drops = all.map(g => ({g, c: weekChange(g, past[g.key] || [])})).filter(d => d.c && d.c.percent < 0).sort((a, b) => a.c.percent - b.c.percent).slice(0, 4);

  const week = Date.now() / 1000 - 7 * 86400;
  const fresh = all.map(g => ({g, i: g.items.filter(i => i.status === 'in' && i.changed > week && !outOfDate(i)).sort((a, b) => b.changed - a.changed)[0]}))
    .filter(x => x.i).sort((a, b) => b.i.changed - a.i.changed || b.g.total - a.g.total).slice(0, 6);

  put(main,
    h('div', {class: 'hero'},
      h('div', {class: 'col g24'},
        h('h1', {tabindex: -1}, 'Compare Pokémon TCG prices across Australian shops'),
        h('p', {class: 'lead mut'}, 'See who has it in stock and what it costs today.'),
        account.user && h('p', {class: 'only'}, h('a', {class: 'see', href: '#/dashboard'}, 'Open your dashboard')),
        oldNotice(),
        h('form', {class: 'find', role: 'search', onsubmit: go}, h('div', {class: 'srch'}, lens(), q), h('button', {class: 'b', type: 'submit'}, 'Search')),
        h('div', {class: 'row g8'}, shortcut('Booster boxes', 'Booster Box'), shortcut('Elite Trainer Boxes', 'Elite Trainer Box'), shortcut('Tins', 'Tin'), shortcut('Booster bundles', 'Booster Bundle'))),
      popular.length > 0 && showcase(popular, at)),
    sets.length > 2 && h('section', {class: 'col g20'}, h('h2', null, 'Newest sets'),
      h('div', {class: 'sets'}, sets.map(({set, status, n, face}) => h('a', {class: 'tile', href: '#/browse?' + writeFilters({...newFilters(), set, stock: [status]})}, picture(face),
        h('span', null, h('span', {class: 'ttl'}, set), h('span', {class: 'sub mut sm'}, `${plural(n, 'product')} ${status === 'in' ? 'in stock' : 'on pre-order'}`)))))),
    more.length === 4 && h('section', {class: 'col g20'},
      h('div', {class: 'row sp'}, h('h2', null, 'More pre-orders'), h('a', {class: 'see', href: '#/browse?stock=preorder'}, 'See all pre-orders')),
      h('div', {class: 'g4'}, more.map(g => tile(g, g.items.find(i => i.status === 'preorder'), {level: 'h3'})))),
    drops.length === 4 && h('section', {class: 'col g20'}, h('h2', null, 'Biggest price drops this week'),
      h('div', {class: 'g4'}, drops.map(({g, c}) => tile(g, inStock(g), {level: 'h3', extra: h('span', {class: 'dn'}, `▼ ${-c.percent}%, was ${money(c.was)}`)})))),
    fresh.length > 2 && h('section', {class: 'panel col'}, h('h2', null, 'Just in stock'),
      h('ul', {class: 'news'}, fresh.map(({g, i}) => h('li', null, h('a', {href: productLink(g)}, picture(g, 's'),
        h('span', null, h('span', {class: 'ttl'}, g.name), h('span', {class: 'sub mut sm'}, `${g.lang === 'English' ? '' : g.lang + ', '}${i.store}, ${ago(i.changed)}`)),
        h('strong', {class: 'num'}, money(i.price))))))),
    account.on && !account.user && h('section', {class: 'panel row sp pitch'},
      h('div', {class: 'col g8'}, h('h2', null, 'Keep an eye on the ones you want'), h('p', {class: 'mut'}, 'A free account saves your watchlist and emails you when a price drops or something is back in stock.')),
      h('div', {class: 'row'}, h('a', {class: 'b', href: '#/register'}, 'Create free account'), h('a', {class: 'b q', href: '#/login'}, 'Log in'))),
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
  const used = new Set(data.items.map(i => i.set));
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
    pick('Shop', 'store', 'All shops', [...new Set([...Object.keys(data.stores), ...data.items.map(i => i.store)])].sort((a, b) => a.localeCompare(b))),
    h('label', {class: 'fld'}, 'Highest price', max),
    h('button', {class: 'b q', type: 'button', onclick: clear}, 'Clear all filters'), done);
  const sort = h('select', {class: 'in', 'aria-label': 'Sort', autocomplete: 'off', onchange: () => change(() => f.sort = sort.value)},
    [['shops', 'Most shops first'], ['new', 'Just restocked'], ['low', 'Cheapest first'], ['high', 'Dearest first']].map(([v, t]) => h('option', {value: v}, t)));
  const count = h('strong', {role: 'status'}), pills = h('div', {class: 'row g8'}), list = h('div', {class: 'tiles', id: 'results'}), empty = h('div', {class: 'panel col'});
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
    // which filters, taken off one at a time, would bring something back?
    const blocking = on.filter(a => search(groups, {...f, [a.k]: noFilters()[a.k]}, data.sets).length);
    const names = list => new Intl.ListFormat('en-AU').format([...new Set(list.map(a => a.label))]);
    put(empty, h('h2', null, 'No products match'), h('p', {class: 'mut'},
      !without && asked ? `No shop we check lists “${asked}”. Check the spelling or try fewer words.`
        : blocking.length ? `In the way: ${names(blocking)}. Remove ${blocking.length > 1 ? 'one of them' : 'it'} to see more.`
          : `These filters don’t have a product in common: ${names(on)}.`),
      on.length > 0 && without > 0 && h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { clear(); q.focus(); }}, 'Clear all filters')));
  }

  function update() {
    const found = search(groups, f, data.sets), n = plural(found.length, 'product');
    on = active();
    title.textContent = f.q.trim() ? `Results for “${f.q.trim()}”` : 'All products';
    document.title = (f.q.trim() ? `${f.q.trim()}, ` : '') + 'Browse, PokePrice';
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
    more.hidden = found.length <= shown;
    empty.hidden = found.length > 0;
    if (!found.length) nothing();
    // sorting and the usual availability aren't part of what's being watched
    const saved = writeFilters({...f, sort: 'shops'}), asked = saved && saved.length <= 500 && {kind: 'search', term: saved, label: [f.q.trim() && `“${f.q.trim()}”`, ...on.filter(a => a.k !== 'stock').map(a => a.label),
      ...(saved.includes('stock=') ? [f.stock.length ? new Intl.ListFormat('en-AU', {type: 'disjunction'}).format(f.stock.map(s => STOCK[s])) : 'Any availability'] : [])].filter(Boolean).join(', ').slice(0, 200)};
    put(links, account.on && asked && h('div', {class: 'panel row sp'}, h('div', {class: 'grow'}, h('h3', null, 'Come back to this search'), h('p', {class: 'mut sm'}, 'Save it to your watchlist to see what matches later.')), watchButton(asked, null, true)), secondHand('Check second-hand listings too.',
      ['pokemon', f.lang.length === 1 && f.lang[0] !== 'English' && f.lang[0], f.q.trim(), f.set, TYPES[f.type]].filter(Boolean).join(' ')));
    const p = writeFilters(f), url = '#/browse' + (p ? '?' + p : '');
    if (location.hash !== url) history.replaceState(history.state, '', url);
  }
  updateBrowse = update;

  put(main,
    h('div', {class: 'col g20'}, title, h('form', {class: 'srch', role: 'search', onsubmit: e => { e.preventDefault(); q.blur(); }}, lens(), q),
      h('div', {class: 'row g8 langs', role: 'group', 'aria-label': 'Language'}, langs), oldNotice()),
    h('div', {class: 'side'},
      h('div', {class: 'bar-top row sp'}, toggle, h('p', {class: 'count'}, count, ' ', h('span', {class: 'mut'}, checked())), h('label', {class: 'sort'}, h('span', {class: 'mut sm'}, 'Sort'), sort)),
      panel,
      h('div', {class: 'res col'}, h('h2', {class: 'hide'}, 'Products'), pills, list, empty, more, links)));
  update();
}

// ---------- product ----------
function product(key) {
  const g = groups.get(key);
  if (!g) {
    document.title = 'Product not found, PokePrice';
    main.replaceChildren(h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, 'We can’t find that product'),
      h('p', {class: 'mut'}, 'No shop we check lists it any more, or the link is incomplete.'), h('div', null, h('a', {class: 'b', href: '#/browse'}, 'Browse all products'))));
    return;
  }
  document.title = `${g.name}, PokePrice`;
  const best = g.items[0], hist = past[g.key] || [], change = weekChange(g, hist), good = goodPrice(g, hist);
  const where = {in: `${g.total > 1 ? 'Cheapest in stock, at' : 'In stock at'} ${best.store}`, listed: `Check stock with ${best.store}`, preorder: `Pre-order at ${best.store}`,
    sold: g.total > 1 ? `Sold out at ${g.total === 2 ? 'both' : `all ${g.total}`} shops.` + (best.price < Infinity ? ` Lowest last price, at ${best.store}` : '')
      : best.price < Infinity ? `Sold out. Last price at ${best.store}` : `Sold out at ${best.store}`}[best.status];
  const fact = (k, v) => v && h('div', null, h('dt', {class: 'mut'}, k), h('dd', null, v));

  put(main,
    h('div', {class: 'item'},
      h('div', {class: 'pic'}, picture(g, 'l')),
      h('div', {class: 'info col g24'},
        h('div', {class: 'col g8'}, h('p', {class: 'mut'}, [g.type, g.set, g.lang].filter(Boolean).join(' · ')), h('h1', {tabindex: -1}, g.name)),
        oldNotice(),
        h('div', {class: 'row sp'}, h('div', null, h('div', {class: 'pr big'}, amount(best.price)), h('p', {class: 'mut'}, where), outOfDate(best) && lateNote()),
          change && h('div', {class: 'chg'}, change.percent ? h('div', {class: change.percent < 0 ? 'dn' : 'up'}, `${change.percent < 0 ? '▼' : '▲'} ${Math.abs(change.percent)}%`) : null,
            h('div', {class: 'mut sm'}, change.percent ? `since last week, was ${money(change.was)}` : 'About the same as last week'))),
        good && goodBar(good),
        account.on ? h('div', {class: 'two'}, shopLink(best, true), watchButton(asItem(g), g, true)) : shopLink(best, true),
        account.on && alerts.panel(g, asItem(g))),
      h('div', {class: 'panel det'}, h('h2', null, 'Details'), h('dl', null, fact('Set', g.set), fact('Type', g.type), fact('Language', g.lang), fact('Sold by', plural(g.total, 'shop'))))),
    historyPanel(g, hist),
    h('section', {class: 'panel'}, h('div', {class: 'row sp'}, h('h2', null, 'Compare shops'), h('p', {class: 'mut sm'}, checked('Prices '))),
      // roles are spelled out because phones show each row as a block, which makes browsers drop the table meaning
      h('table', {class: 'tb', role: 'table', 'aria-label': 'Compare shops'},
        h('thead', {role: 'rowgroup'}, h('tr', {role: 'row'}, ['Shop', 'Stock', 'Price', 'Shop link'].map((t, n) => h('th', {scope: 'col', role: 'columnheader', class: n > 1 ? 'r' : null}, t)))),
        parts(g).map(p => h('tbody', {role: 'rowgroup'}, h('tr', {role: 'row', class: 'part'}, h('th', {scope: 'rowgroup', role: 'rowheader', colspan: 4}, h('div', null, partTitle(p)))), p.items.map(i => h('tr', {role: 'row'},
          h('th', {scope: 'row', role: 'rowheader'}, i.store, h('span', {class: 'own'}, i.title), outOfDate(i) && lateNote()),
          h('td', {role: 'cell', class: 'stk'}, status(i.status)),
          h('td', {role: 'cell', class: 'r'}, h('strong', {class: 'pr'}, amount(i.price)), isCheapest(g, i) && h('div', {class: 'dn'}, 'Cheapest')),
          h('td', {role: 'cell', class: 'r go'}, shopLink(i)))))))),
    secondHand('Compare second-hand listings for this item.', ['pokemon', g.lang !== 'English' && !g.name.includes(g.lang) && g.lang, g.name].filter(Boolean).join(' ')),
  );
}

function goodBar({days, low, high, now}) {
  const dot = h('span'), at = (now - low) / (high - low);
  dot.style.left = at * 100 + '%';
  const verdict = at === 0 ? `Lowest in ${days} days` : at < 1 / 3 ? 'Near the low' : at > 2 / 3 ? 'Near the high' : 'In the middle';
  return h('div', {class: 'col g8'}, h('div', {class: 'track', 'aria-hidden': 'true'}, dot),
    h('div', {class: 'row sp sm num ends'}, h('span', {class: 'mut'}, `${days}-day low ${money(low)}`), h('strong', null, verdict), h('span', {class: 'mut'}, `High ${money(high)}`)));
}

function historyPanel(g, hist) {
  const box = h('section', {class: 'panel col g24'});
  const head = h('div', {class: 'row sp'}, h('h2', null, 'Price history'));
  if (hist.length < 2) {
    box.append(head, h('p', {class: 'mut'}, hist.length ? `We started tracking this on ${day(dayOf(hist[0][0]))}, when the cheapest in stock was ${money(hist[0][1])}. A chart will show here once the price changes.`
      : g.items[0].key ? 'We haven’t seen this in stock yet, so there’s no price history.' : 'We can’t track this product’s price history, because its title doesn’t say enough to match it with other shops.'));
    return box;
  }
  const total = span(hist), ranges = [[7, '7D'], [30, '30D'], [90, '90D'], [365, '1Y']].filter(r => total >= r[0]);
  if (!ranges.length || ranges.at(-1)[0] < total) ranges.push([total, 'All']);
  const low = hist.reduce((a, b) => b[1] < a[1] ? b : a), plot = h('div');
  const buttons = ranges.map(([days, label]) => h('button', {type: 'button', onclick: () => draw(days)}, label));
  function draw(days) {
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', ranges[n][0] === days));
    plot.replaceChildren(chart(line(g, hist, days)));
  }
  if (ranges.length > 1) head.append(h('div', {class: 'seg', role: 'group', 'aria-label': 'Time range'}, buttons));
  draw((ranges.find(r => r[0] === 90) || ranges.at(-1))[0]);
  box.append(head, plot, h('p', {class: 'mut sm'}, `Cheapest in-stock price each day. Lowest seen: ${money(low[1])} on ${day(dayOf(low[0]), true)}.`));
  return box;
}

// a stepped line, because shop prices jump rather than slide
function chart(points) {
  const prices = points.map(p => p[1]), min = Math.min(...prices), max = Math.max(...prices);
  const rough = Math.max((max - min) / 2, max * .02, .5), size = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(n => n * size).find(n => n >= rough);
  let bottom = Math.floor(min / step) * step, gap = step;
  while (bottom + gap * 2 < max) gap += step;
  const top = bottom + gap * 2, from = points[0][0], to = Math.max(points.at(-1)[0], from + 1);
  const x = d => ((d - from) / (to - from) * 600).toFixed(1), y = p => ((top - p) / (top - bottom) * 240).toFixed(1);
  const d = points.map(([when, p], n) => n ? `H${x(when)}V${y(p)}` : `M${x(when)} ${y(p)}`).join('');
  const label = n => Number.isInteger(gap) && Number.isInteger(bottom) ? '$' + n.toLocaleString('en-AU') : money(n), date = n => n === today() ? 'Today' : new Date(n * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'short', timeZone: 'UTC'});
  return h('div', {class: 'plot'}, h('div', {class: 'y', 'aria-hidden': 'true'}, [top, bottom + gap, bottom].map(n => h('span', null, label(n)))),
    svg({viewBox: '0 0 600 240', preserveAspectRatio: 'none', role: 'img', 'aria-label': `Price from ${money(prices[0])} on ${day(from)} to ${money(prices.at(-1))} on ${day(points.at(-1)[0])}. Lowest ${money(min)}, highest ${money(max)}.`},
      {class: 'grid', fill: 'none', 'vector-effect': 'non-scaling-stroke', d: 'M0 0H600M0 120H600M0 240H600'}, {class: 'trend', fill: 'none', 'vector-effect': 'non-scaling-stroke', d}),
    h('div', {class: 'x', 'aria-hidden': 'true'}, h('span', null, date(from)), to - from > 3 && h('span', null, date(Math.round((from + to) / 2))), h('span', null, date(to))));
}

// ---------- pages and addresses: #/, #/browse?q=etb, #/product?id=... ----------
const PRICES = {home, browse: params => { f = readFilters(params); browse(); }, product: params => product(params.get('id'))}; // these need the prices first
const LISTS = {dashboard: pages.dashboard, watchlist: pages.watchlist, alerts: alerts.alerts}; // so do these, and a login
const FORMS = {login: () => pages.login(), register: pages.register, reset: pages.reset, 'new-password': pages.newPassword, confirm: pages.confirm, unsubscribe: alerts.unsubscribe};
const READ = {privacy: legal.privacy, terms: legal.terms};
const ALL = {...PRICES, ...(account.on ? {...LISTS, ...FORMS, ...READ, settings: pages.settings} : {})};
let from = ''; // the product or search someone was on before they went to log in
function route() {
  const hash = location.hash, old = hash && !hash.startsWith('#/') && hash.includes('=');
  const emailed = old && account.on && account.openLink(hash);
  if (emailed) { history.replaceState(null, '', emailed); return route(); } // takes the login out of the address bar straight away
  if (old) { // links shared from the old site: #q=etb&set=...
    history.replaceState(null, '', '#/browse?' + writeFilters(readFilters(new URLSearchParams(hash.slice(1)))));
    return route();
  }
  const [path, query] = hash.slice(2).split(/\?(.*)/s);
  return {page: Object.hasOwn(ALL, path) ? path : 'home', params: new URLSearchParams(query || '')};
}
function show(moved) {
  clearTimeout(typing);
  clearInterval(rotating);
  if (dialog.open) dialog.close();
  if (asking.open) asking.close();
  const {page, params} = route(), state = history.state || {};
  if (['login', 'register', 'reset'].includes(page) && account.user) { location.replace('#/dashboard'); return; }
  view = page;
  updateBrowse = null;
  if (PRICES[page]) from = page === 'home' ? '' : location.hash;
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === (page === 'product' ? 'browse' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('head-search').hidden = page === 'home' || page === 'browse' || Object.hasOwn(FORMS, page);
  $('head-search').querySelector('input').value = '';
  const needsLogin = !account.user && (LISTS[page] || page === 'settings');
  if (!data && !needsLogin && (PRICES[page] || LISTS[page])) { waiting(); return; }
  shown = state.shown || PAGE;
  if (needsLogin) pages.login({asked: page}); else ALL[page](params);
  if (LISTS[page] && account.state === 'ready') account.refresh(); // it may have changed in another tab
  if (moved) {
    // back to a list: return to the same product. Anywhere else: start at the top.
    const link = state.link && [...main.querySelectorAll('a')].find(a => a.getAttribute('href') === state.link);
    (link || main.querySelector('h1') || main).focus({preventScroll: true});
  }
  scrollTo(0, state.y || 0);
  const part = page === 'settings' && !state.y && document.getElementById(params.get('go')); // one section of the settings
  if (part) { part.scrollIntoView(); part.querySelector('h2')?.focus({preventScroll: true}); }
}
function waiting() {
  main.replaceChildren(failed ? h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, 'Prices didn’t load'), h('p', {class: 'mut', role: 'alert'}, 'Check your connection, then try again.'),
    h('div', null, h('button', {class: 'b', type: 'button', onclick: () => { failed = false; waiting(); load(); }}, 'Try again'))) : h('p', {class: 'mut', role: 'status'}, 'Loading prices…'));
}
history.scrollRestoration = 'manual';
const remember = link => data && history.replaceState({...history.state, y: Math.round(scrollY), shown, ...(link ? {link} : {})}, '');
let scrolling;
addEventListener('scroll', () => { clearTimeout(scrolling); scrolling = setTimeout(remember, 200); }, {passive: true});
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const href = a.getAttribute('href');
  if (href === '#main') { e.preventDefault(); main.focus(); return; }
  clearTimeout(scrolling);
  if (href === location.hash) { e.preventDefault(); dialog.close(); asking.close(); scrollTo(0, 0); return; }
  remember(href);
});
addEventListener('hashchange', () => { clearTimeout(scrolling); show(true); });

// ---------- logging in and out ----------
function header() {
  document.querySelectorAll('[data-who]').forEach(e => { e.hidden = !account.on || !{in: account.user, out: !account.user, any: true}[e.dataset.who]; });
  if ($('avatar')) $('avatar').textContent = [...account.displayName()][0]?.toUpperCase() || '';
}
// after logging in: save the item they were waiting to watch, then go back to where they were
async function arrive() {
  const w = account.waiting.get();
  account.waiting.clear();
  location.replace(w ? w.path : from || '#/dashboard');
  if (!w) return;
  try {
    const row = await account.add({...w, links: (w.links || []).filter(u => typeof u === 'string').slice(0, 5)});
    if (w.alert && row && !row.alert) await account.edit(row, {alert: w.alert, target: w.target, percent: w.percent}); // it was on the list already
    toast(`Added ${w.label} to your watchlist.${w.alert ? ' Your alert is on.' : ''}`, row && w.kind === 'product' && !w.alert && {label: 'Set an alert', run: () => alerts.edit(row)});
  } catch (e) { toast(account.explain(e)); }
}
account.when('user', () => {
  header();
  if (['confirm', 'new-password', 'unsubscribe'].includes(view)) return; // these pages finish their own work first
  if (account.user && Object.hasOwn(FORMS, view)) { arrive(); return; }
  if (!account.user && (LISTS[view] || view === 'settings')) { location.replace('#/'); return; }
  const y = scrollY;
  show();
  scrollTo(0, y);
});
account.when('watches', () => {
  mend();
  document.querySelectorAll('.w8').forEach(e => e.sync?.());
  if (LISTS[view] && data && account.user) { const y = scrollY; LISTS[view](); scrollTo(0, y); }
});
addEventListener('visibilitychange', () => { if (!document.hidden && account.user && !busy()) account.refresh(); }); // changes made on another device

// ---------- header, footer ----------
$('head-search').addEventListener('submit', e => {
  e.preventDefault();
  remember();
  location.hash = '#/browse?' + writeFilters({...newFilters(), q: e.target.querySelector('input').value});
});
function footer() {
  const all = Object.entries(data.stores || {}).sort((a, b) => a[1].ok - b[1].ok || a[0].localeCompare(b[0])), count = {};
  data.items.forEach(i => { if (i.kind) count[i.store] = (count[i.store] || 0) + 1; });
  $('health').replaceChildren(`${all.filter(s => s[1].ok).length} of ${plural(all.length, 'shop')} answered their last check.`);
  $('shops').replaceChildren(...all.map(([name, s]) => h('li', null, h('b', null, name), s.ok ? `, ${plural(count[name] || 0, 'listing')}` : h('span', {class: 'warn'}, `: ${s.error || 'not checked yet'}`))));
}
function themes() {
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === chosen));
}
let chosen = window.ppTheme.get();
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { chosen = b.dataset.mode; window.ppTheme.set(chosen); themes(); }));
themes();

// ---------- prices ----------
// GitHub Actions saves them to the "data" branch. A copy of the site on another account reads that account's prices.
const onGitHub = location.hostname.endsWith('.github.io');
const source = `https://raw.githubusercontent.com/${onGitHub ? location.hostname.split('.')[0] : 'v0ssss'}/${onGitHub && location.pathname.split('/')[1] || 'pokeprice'}/data/`;
const read = async url => { const r = await fetch(url, {cache: 'no-cache'}); if (!r.ok) throw new Error(r.status); return r.json(); };
// GitHub sends the price file as it is, nearly 9 MB, so read the squashed copy, about 1 MB. If that fails for any reason, read the full one.
async function readPrices() {
  if (window.DecompressionStream) {
    try {
      const r = await fetch(source + 'data.json.gz', {cache: 'no-cache'});
      if (r.ok) return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
    } catch { /* the full one is next */ }
  }
  return read(source + 'data.json');
}
let loadedOnce;
const loaded = new Promise(done => { loadedOnce = done; });
async function load() {
  loadedAt = Date.now();
  const [d, old] = await Promise.allSettled([readPrices(), read(source + 'history.json')]);
  if (old.status === 'fulfilled') past = old.value;
  if (d.status === 'rejected') { if (!data) { failed = true; waiting(); } return; }
  if (data && data.checked === d.value.checked) return;
  const first = !data;
  data = d.value;
  groups = group(data);
  footer();
  mend();
  loadedOnce();
  // new prices while someone is reading: refresh the page they're on without moving them. Never while they're filling in a form.
  if (Object.hasOwn(FORMS, view) || Object.hasOwn(READ, view) || view === 'settings') return;
  if (first) show(); else if (updateBrowse) updateBrowse(); else { const y = scrollY; show(); scrollTo(0, y); }
}
const busy = () => dialog.open || asking.open || main.contains(document.activeElement) && document.activeElement !== main && document.activeElement.tagName !== 'H1';
setInterval(() => {
  window.ppTheme.apply(chosen);
  if (!data) return;
  document.querySelectorAll('.ago').forEach(e => { e.textContent = `${e.dataset.before}checked ${ago(data.checked)}`; });
  if (Date.now() - loadedAt > 10 * 60e3 && !document.hidden && !busy()) load();
}, 60e3);
const shared = {main, header, loaded, arrive, ask, watchPrompt, closeAsk: () => asking.close(), toast, unwatch, compare, checked, lens,
  get data() { return data; }, get groups() { return groups; }, get past() { return past; },
  suggestions: () => search(groups, {...newFilters(), stock: ['in']}, data.sets).filter(x => x.g.image).slice(0, 4).map(({g, best}) => tile(g, best, {level: 'h3'}))};
pages.use(shared);
alerts.use(shared);
account.start();
header();
show();
load();
