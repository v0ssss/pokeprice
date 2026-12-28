import {STOCK, LANGS, TYPES, ACCESSORIES, group, shops, search, newFilters, noFilters, readFilters, writeFilters, maxPrice,
  dayOf, today, inStock, span, weekChange, line, goodPrice} from './data.js';

const $ = id => document.getElementById(id);
const main = $('main'), dialog = $('compare');
const PAGE = 48;
let data = null, groups = new Map(), past = {}, failed = false, loadedAt = 0;
let view = '', f = newFilters(), shown = PAGE, typing, updateBrowse;
const SLIDE_SECONDS = 5; // how long each popular product shows on the homepage
let rotating, slide = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- building blocks. Shop titles only ever go in as text, never as HTML ----------
function h(tag, props, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  put(e, ...children);
  return e;
}
// replaces what's inside, skipping parts that were left out
const put = (e, ...children) => e.replaceChildren(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
function svg(attrs, ...paths) {
  const make = (tag, a) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const e = make('svg', attrs);
  e.append(...paths.map(p => make(p.r ? 'circle' : 'path', p)));
  return e;
}
const icon = (...paths) => svg({viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true'}, ...paths);
const cross = () => icon({d: 'M6 6l12 12M18 6 6 18'});
const lens = () => icon({r: 7, cx: 11, cy: 11}, {d: 'm20 20-4-4'});

const money = n => '$' + n.toLocaleString('en-AU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const plural = (n, w) => `${n.toLocaleString('en-AU')} ${w}${n === 1 ? '' : 's'}`;
const day = (d, year) => new Date(d * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', timeZone: 'UTC', ...(year ? {year: 'numeric'} : {})});
function ago(seconds) {
  const m = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  return m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.floor(m / 60), 'hour') + ' ago' : plural(Math.floor(m / 1440), 'day') + ' ago';
}
const checked = (before = '') => h('span', {class: 'ago', 'data-before': before}, `${before}checked ${ago(data.checked)}`);
const productLink = g => '#/product?' + new URLSearchParams({id: g.key});
const status = s => h('span', {class: 'st s-' + s}, STOCK[s]);

const SHAPE = {'Elite Trainer Box': 'etb', 'Pokémon Center ETB': 'etb', 'Booster Pack': 'pack', 'Sleeved Pack': 'pack', 'Booster Bundle': 'pack', 'Blister': 'pack', 'Tin': 'tin', 'Mini Tin': 'tin'};
function picture(g, size = '') {
  const colour = [...(g.set || g.name)].reduce((n, c) => n + c.charCodeAt(0), 0) % 6 + 1;
  const box = h('div', {class: `th ${SHAPE[g.type] || 'box'} c${colour} ${size}`});
  const shape = () => { box.classList.remove('photo'); box.replaceChildren(h('i')); };
  let u;
  try { u = new URL(g.image); } catch { /* no photo */ }
  if (!u || !/^https?:$/.test(u.protocol)) { shape(); return box; }
  if (u.pathname.includes('/cdn/shop/') || u.hostname === 'cdn.shopify.com') u.searchParams.set('width', {l: '800', s: '200'}[size] || '400');
  box.classList.add('photo');
  const img = h('img', {alt: '', loading: size === 'l' ? null : 'lazy', decoding: 'async'});
  img.onerror = shape;
  img.src = u.href;
  box.append(img);
  return box;
}

const ACT = {in: 'Buy', listed: 'Check stock', preorder: 'Pre-order', sold: 'View'};
function shopLink(i, long) {
  if (!/^https?:\/\//.test(i.url)) return null;
  return h('a', {class: i.status === 'in' ? 'b' : 'b q', href: i.url, target: '_blank', rel: 'noopener'},
    long ? `${ACT[i.status]} at ${i.store}` : ACT[i.status], h('span', {class: 'hide'}, long ? ' (opens in a new tab)' : ` at ${i.store} (opens in a new tab)`));
}
const outOfDate = i => i.stale || (data.stores[i.store] || {ok: true}).ok === false;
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
      h('div', {class: 'rt'}, h('div', {class: 'pr'}, money(i.price)), isCheapest(g, i) && h('span', {class: 'dn'}, 'Cheapest')),
      shopLink(i))))))),
    h('div', {class: 'cmp-foot'}, h('p', {class: 'mut sm'}, 'Prices don’t include postage.'),
      h('a', {class: 'b q full', href: productLink(g)}, 'View product page and price history')));
  document.documentElement.style.setProperty('--bar', innerWidth - document.documentElement.clientWidth + 'px'); // the page behind must not jump sideways
  dialog.showModal();
  dialog.focus(); // not the first link: phones would draw a ring around it
  dialog.querySelector('.cmp-list').scrollTop = 0;
}
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

// ---------- product tiles ----------
function tile(g, best, {level = 'h2', from, extra} = {}) {
  return h('article', {class: 'tile'}, picture(g),
    h('a', {class: 'nm', href: productLink(g)}, h(level, null, g.name), h('span', {class: 'mut sm'}, g.lang)),
    h('div', {class: 'end'}, h('div', {class: 'mut sm'}, from || (g.total > 1 ? 'Best price, ' : 'At ') + best.store),
      h('div', {class: 'pr'}, money(best.price)), extra || status(best.status)),
    h('button', {class: 'b', type: 'button', 'aria-haspopup': 'dialog', onclick: () => compare(g)}, g.total > 1 ? `Compare ${g.total} shops` : 'See 1 shop',
      h('span', {class: 'hide'}, ` for ${g.name}, ${g.lang}`)));
}

// ---------- home ----------
// One popular product at a time. It waits while someone is pointing at it, using the keyboard in it or comparing.
function showcase(list, at) {
  const step = by => { slide = (slide + by + list.length) % list.length; draw(); };
  const slides = list.map(g => {
    const soon = !at(g, 'in');
    const rows = g.items.filter((i, n) => g.items.findIndex(o => o.store === i.store) === n).slice(0, 3), top = Math.max(...rows.map(i => i.price));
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
  const links = h('div');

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
    links.replaceChildren(secondHand('Check second-hand listings too.',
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
    sold: g.total > 1 ? `Sold out at ${g.total === 2 ? 'both' : `all ${g.total}`} shops. Lowest last price, at ${best.store}` : `Sold out. Last price at ${best.store}`}[best.status];
  const fact = (k, v) => v && h('div', null, h('dt', {class: 'mut'}, k), h('dd', null, v));

  put(main,
    h('div', {class: 'item'},
      h('div', {class: 'pic'}, picture(g, 'l')),
      h('div', {class: 'info col g24'},
        h('div', {class: 'col g8'}, h('p', {class: 'mut'}, [g.type, g.set, g.lang].filter(Boolean).join(' · ')), h('h1', {tabindex: -1}, g.name)),
        oldNotice(),
        h('div', {class: 'row sp'}, h('div', null, h('div', {class: 'pr big'}, money(best.price)), h('p', {class: 'mut'}, where), outOfDate(best) && lateNote()),
          change && h('div', {class: 'chg'}, change.percent ? h('div', {class: change.percent < 0 ? 'dn' : 'up'}, `${change.percent < 0 ? '▼' : '▲'} ${Math.abs(change.percent)}%`) : null,
            h('div', {class: 'mut sm'}, change.percent ? `since last week, was ${money(change.was)}` : 'About the same as last week'))),
        good && goodBar(good),
        shopLink(best, true)),
      h('div', {class: 'panel det'}, h('h2', null, 'Details'), h('dl', null, fact('Set', g.set), fact('Type', g.type), fact('Language', g.lang), fact('Sold by', plural(g.total, 'shop'))))),
    historyPanel(g, hist),
    h('section', {class: 'panel'}, h('div', {class: 'row sp'}, h('h2', null, 'Compare shops'), h('p', {class: 'mut sm'}, checked('Prices '))),
      // roles are spelled out because phones show each row as a block, which makes browsers drop the table meaning
      h('table', {class: 'tb', role: 'table', 'aria-label': 'Compare shops'},
        h('thead', {role: 'rowgroup'}, h('tr', {role: 'row'}, ['Shop', 'Stock', 'Price', 'Shop link'].map((t, n) => h('th', {scope: 'col', role: 'columnheader', class: n > 1 ? 'r' : null}, t)))),
        parts(g).map(p => h('tbody', {role: 'rowgroup'}, h('tr', {role: 'row', class: 'part'}, h('th', {scope: 'rowgroup', role: 'rowheader', colspan: 4}, h('div', null, partTitle(p)))), p.items.map(i => h('tr', {role: 'row'},
          h('th', {scope: 'row', role: 'rowheader'}, i.store, h('span', {class: 'own'}, i.title), outOfDate(i) && lateNote()),
          h('td', {role: 'cell', class: 'stk'}, status(i.status)),
          h('td', {role: 'cell', class: 'r'}, h('strong', {class: 'pr'}, money(i.price)), isCheapest(g, i) && h('div', {class: 'dn'}, 'Cheapest')),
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
function route() {
  const hash = location.hash;
  if (hash && !hash.startsWith('#/') && hash.includes('=')) { // links shared from the old site: #q=etb&set=...
    history.replaceState(null, '', '#/browse?' + writeFilters(readFilters(new URLSearchParams(hash.slice(1)))));
    return route();
  }
  const [path, query] = hash.slice(2).split(/\?(.*)/s);
  return {page: path === 'browse' || path === 'product' ? path : 'home', params: new URLSearchParams(query || '')};
}
function show(moved) {
  clearTimeout(typing);
  clearInterval(rotating);
  if (dialog.open) dialog.close();
  const {page, params} = route(), state = history.state || {};
  view = page;
  updateBrowse = null;
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === (page === 'product' ? 'browse' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('head-search').hidden = page !== 'product';
  $('head-search').querySelector('input').value = '';
  if (!data) { waiting(); return; }
  shown = state.shown || PAGE;
  if (page === 'browse') { f = readFilters(params); browse(); } else if (page === 'product') product(params.get('id')); else home();
  if (moved) {
    // back to a list: return to the same product. Anywhere else: start at the top.
    const link = state.link && [...main.querySelectorAll('a')].find(a => a.getAttribute('href') === state.link);
    (link || main.querySelector('h1') || main).focus({preventScroll: true});
  }
  scrollTo(0, state.y || 0);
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
  if (href === location.hash) { e.preventDefault(); dialog.close(); scrollTo(0, 0); return; }
  remember(href);
});
addEventListener('hashchange', () => { clearTimeout(scrolling); show(true); });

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
const pages = location.hostname.endsWith('.github.io');
const source = `https://raw.githubusercontent.com/${pages ? location.hostname.split('.')[0] : 'v0ssss'}/${pages && location.pathname.split('/')[1] || 'pokeprice'}/data/`;
async function load() {
  loadedAt = Date.now();
  const read = async url => { const r = await fetch(url, {cache: 'no-cache'}); if (!r.ok) throw new Error(r.status); return r.json(); };
  const [d, old] = await Promise.allSettled([read(source + 'data.json'), read(source + 'history.json')]);
  if (old.status === 'fulfilled') past = old.value;
  if (d.status === 'rejected') { if (!data) { failed = true; waiting(); } return; }
  if (data && data.checked === d.value.checked) return;
  const first = !data;
  data = d.value;
  groups = group(data);
  footer();
  // new prices while someone is reading: refresh the page they're on without moving them
  if (first) show(); else if (updateBrowse) updateBrowse(); else { const y = scrollY; show(); scrollTo(0, y); }
}
const busy = () => dialog.open || main.contains(document.activeElement) && document.activeElement !== main && document.activeElement.tagName !== 'H1';
setInterval(() => {
  window.ppTheme.apply(chosen);
  if (!data) return;
  document.querySelectorAll('.ago').forEach(e => { e.textContent = `${e.dataset.before}checked ${ago(data.checked)}`; });
  if (Date.now() - loadedAt > 10 * 60e3 && !document.hidden && !busy()) load();
}, 60e3);
show();
load();
