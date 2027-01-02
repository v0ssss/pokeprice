// Browse, with its filters, and a set's own page. Both start from the page's own small file, and read every product once someone changes something: see prices.js.
import {STOCK, LANGS, TYPES, GROUPS, groupOf, faces, choices, curly, fromList, search, results, newFilters, noFilters, readFilters, writeFilters, sorts, maxPrice, filtered, didYouMean, picks, pageFilters, browseLink, firstLook, shopList, releaseList, isOut,
  newestSets, setFacts} from './data.js';
import {h, put, cross, money, plural, ago} from './ui.js';
import {BROWSE, listHead, filterWords, inWords, shelf, kinds, field, everyLanguage, preNote, secondHand, saveRow, shopPanel, comingPanel, setView} from './views.js';
import * as account from './account.js';
import {canonical, checked, here, main, missing, now, oldNotice, PAGE} from './now.js';
import {data, groups, load} from './prices.js';
import {bay} from './compare.js';
import {tellMe, watchButton} from './watching.js';

export let f = newFilters(), updateBrowse = null; // what's chosen, and the way to draw the list again while Browse is on the screen
let landed = null, typing;
export const leaveBrowse = () => { clearTimeout(typing); updateBrowse = null; };

// what a page about one set, type or shop shows first
const look = (own, d) => data ? (({found, ...more}) => ({...more, found, count: found.length}))(firstLook(groups, own, data.sets)) : {f: {...own, ...(d.any ? {stock: []} : {})}, found: fromList(d), pre: d.pre || 0, count: d.count};

export function browse({kind, name, params}, d) {
  landed = null;
  f = kind ? pageFilters(kind, name, data || d.choices) : readFilters(params);
  if (!f) { f = newFilters(); return missing(); }
  if (kind) { f = look(f, d).f; landed = {path: location.pathname, as: writeFilters(f)}; }
  draw(d);
}
// `d` is the page's own file, for when not every product is here
function draw(d) {
  const menus = data ? {...choices(data, groups), faces: faces(groups)} : {...d.choices, faces: d.faces}, asSent = writeFilters(f), first = d && !data && fromList(d);
  const flip = (k, v) => { f[k] = f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]; };
  // the heading and the shop's panel can get taller or shorter, and the filters must stay under the finger that's using them
  const steady = fn => { const was = strip.getBoundingClientRect().top; fn(); scrollBy(0, strip.getBoundingClientRect().top - was); }, again = () => steady(() => { now.shown = PAGE; update(); });
  const change = fn => { fn(); clearTimeout(typing); again(); };
  const later = fn => { fn(); clearTimeout(typing); typing = setTimeout(again, 150); };

  const title = h('h1', {tabindex: -1});
  // a type belongs to one of the kinds, so choosing either puts the other away, and the kind of the chosen type stays lit
  const kind = kinds(menus.faces, (k, ...inside) => {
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
  const same = list => list.map(v => [v, curly(v)]);
  const max = h('input', {class: 'in num', inputmode: 'decimal', placeholder: 'Max $', autocomplete: 'off', enterkeyhint: 'done', 'aria-describedby': 'max-says', oninput: () => later(() => f.max = max.value)});
  const maxSays = h('p', {id: 'max-says', class: 'max-says', role: 'status'});
  // phones have the list below all of this, so searching from the keyboard goes down to it
  const strip = h('form', {class: 'strip', role: 'search', onsubmit: e => { e.preventDefault(); document.activeElement.blur(); if (count.getBoundingClientRect().top > innerHeight * .6) count.scrollIntoView(); }},
    field('Search', q, 'wide'), field('Highest price', max, 'max'), maxSays, pick('Product type', 'type', [['', 'All product types'], ...same(Object.keys(TYPES))]), pick('Set', 'set', [['', 'All sets'], ...same(menus.sets)]),
    pick('Shop', 'store', [['', 'All shops'], ...same(Object.keys(menus.stores).sort((a, b) => a.localeCompare(b)))]), pick('Sort', 'sort', sorts()));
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
  const more = h('button', {class: 'b', type: 'button', onclick: async () => { const n = now.shown; now.shown += PAGE; await update(); list.querySelectorAll('.bay-info>a')[n]?.focus({preventScroll: true}); }}, 'Show more');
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

  // Every product is only needed once something changes. Until they're here, the list stays as it was, dimmed, and everything over it says what was chosen.
  let coming;
  const wait = () => coming ??= load().then(ok => {
    coming = null;
    if (updateBrowse !== update) return; // they've gone somewhere else
    if (ok) steady(update); else { now.failed = true; now.show(); }
  });
  function update() {
    const sent = first && !data && now.shown <= PAGE && writeFilters(f) === asSent;
    on = active();
    // a set's own page has no filters, so choosing one here stays here
    const p = writeFilters(f), link = browseLink(f, data || d.choices), page = /^\/(set|type|shop)\//.exec(link)?.[1], url = landed?.as === p ? landed.path : page === 'set' ? '/browse?' + p : link, about = page && listHead(page, f[page === 'shop' ? 'store' : page]);
    title.textContent = f.q.trim() ? `Results for “${f.q.trim()}”` : about ? about.name : f.group ? GROUPS[f.group].name : 'All products';
    document.title = about ? about.title : f.q.trim() ? `${f.q.trim()}, Browse, PokePrice` : BROWSE.title;
    if (q.value.trim() !== f.q.trim()) q.value = f.q;
    if (max.value.trim() !== f.max.trim()) max.value = f.max;
    const wrong = /[^$\s]/.test(f.max) && !maxPrice(f);
    max.setAttribute('aria-invalid', wrong);
    put(maxSays, wrong && 'Use a number above 0, such as 150.');
    clear.hidden = !filtered(f);
    [...kind.children, ...strip.querySelectorAll('select'), ...langs, ...stock].forEach(e => e.sync());
    if (here() !== url) history.replaceState(history.state, '', url);
    canonical();
    const words = filterWords(f), busy = !data && !sent;
    list.setAttribute('aria-busy', busy);
    if (busy) {
      total.textContent = 'Loading prices…';
      now.listed = {text: 'Back to the list', kept: words};
      return wait();
    }
    const {found, pre} = sent ? {found: first, pre: d.pre || 0} : results(groups, f, data.sets), many = sent ? d.count : found.length;
    now.checked = (data || d).checked;
    total.textContent = plural(many, 'product');
    // a type's or shop's own page goes by its name, and any other list by how many it found and what was chosen
    now.listed = url.startsWith('/type/') ? {text: 'Back to ' + inWords(listHead('type', f.type).name)} : url.startsWith('/shop/') ? {text: 'Back to ' + f.store}
      : words.length ? {text: `Back to ${plural(many, 'product')}`, kept: words} : {text: 'Back to all products'};
    // the buttons above already show the kind, the languages and the availability. What's chosen from a menu gets one of its own
    const own = on.filter(a => ['type', 'set', 'store', 'max'].includes(a.k));
    taken.hidden = !own.length;
    put(taken, own.map((a, i) => h('button', {class: 'chip act', type: 'button', 'aria-label': 'Remove filter ' + a.label, onclick: () => {
      change(a.off);
      (taken.children[Math.min(i, taken.children.length - 1)] || q).focus({preventScroll: true});
    }}, a.label, cross())));
    put(list, found.length > 0 && shelf(found.slice(0, now.shown).map(({g, best}) => bay(g, best, {from: f.store ? 'At ' + best.store : ''}))));
    const shop = sent ? d.shop : f.store && shopList(data.stores, groups).find(s => s.name === f.store);
    shopInfo.hidden = !shop;
    put(shopInfo, shop && shopPanel(shop, {checked, when: ago}));
    const release = !sent && f.set && releaseList(data, groups, r => r.set === f.set && !isOut(r) && (!f.lang.length || f.lang.includes(r.lang)))[0];
    dates.hidden = !release;
    put(dates, release && comingPanel(release, tellMe(release)));
    if (instead.dataset.for !== `${pre} ${many}`) { instead.dataset.for = `${pre} ${many}`; put(instead, preNote(pre, many)); } // it's read out each time it changes
    more.hidden = many <= now.shown;
    empty.hidden = found.length > 0;
    put(popular);
    if (!found.length) nothing();
    // sorting and the usual availability aren't part of what's being watched
    const saved = writeFilters({...f, sort: 'shops'}), asked = saved && saved.length <= 500 && {kind: 'search', term: saved, label: words.join(', ').slice(0, 200)};
    put(links, account.on && asked && saveRow(watchButton(asked, null, true)), secondHand('Check second-hand listings too.',
      ['pokemon', f.lang.length === 1 && f.lang[0] !== 'English' && f.lang[0], f.q.trim(), f.set, TYPES[f.type || GROUPS[f.group]?.types[0]]].filter(Boolean).join(' ')));
  }
  updateBrowse = update;

  put(main, h('div', {class: 'browse'}, title, oldNotice(), shopInfo, dates, kind, strip, pills, h('h2', {class: 'hide'}, 'Products'), count, instead, list, empty, popular, more), links);
  for (const e of [kind, strip, pills, more]) for (const touched of ['pointerdown', 'focusin']) e.addEventListener(touched, () => { if (!data) load(); }, {passive: true}); // a head start, before anything changes
  update();
  const lit = kind.querySelector('[aria-pressed=true]'); // the buttons are wider than a phone
  if (lit) kind.scrollLeft = lit.offsetLeft - (kind.clientWidth - lit.clientWidth) / 2;
}

// ---------- a set ----------
// `d` is its own file, for when not every product is here. That one has the first products on the page.
export function setPage({name}, d) {
  const own = pageFilters('set', name, data || d.choices), whole = Boolean(data);
  if (!own) return missing();
  const {set} = own, {f, found, pre, count} = look(own, d), term = writeFilters(f), release = data ? data.releases?.find(r => r.set === set) : d.release, items = found.map(x => x.g), shelves = h('div', {id: 'results'});
  const more = h('button', {class: 'b', type: 'button', onclick: async () => {
    const n = now.shown;
    now.shown += PAGE;
    if (whole) fill(); else if (data || await load()) setPage({name}); else now.shown = n;
    now.remember();
    main.querySelectorAll('#results .bay-info>a')[n]?.focus({preventScroll: true});
  }}, 'Show more');
  const fill = () => { put(shelves, shelf(found.slice(0, now.shown).map(({g, best}) => bay(g, best)))); more.hidden = count <= now.shown; };
  fill();
  document.title = listHead('set', set).title;
  now.listed = {text: 'Back to ' + set};
  put(main, setView({set, release, list: items.slice(0, PAGE), count, pre, facts: data ? setFacts(set, groups, newestSets(data, groups, 4)) : d.facts}, {checked, shelf: [shelves, more], button: tellMe, notice: oldNotice(),
    save: account.on && watchButton({kind: 'search', term, label: set + (f.stock.length ? '' : ', Any availability')}, null, true)}));
}
