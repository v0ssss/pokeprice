// Turns the shops' listings into products. No page code in here.
import {COUNTS, packsInside, perPack} from './packs.js';

export const STOCK = {in: 'In stock', listed: 'Check with shop', preorder: 'Pre-order', sold: 'Sold out'};
export const LANGS = ['English', 'Japanese', 'Chinese', 'Korean'];
export const ACCESSORIES = 'Accessories & merch';
// product types, and the words that find them on eBay and Marketplace
export const TYPES = {'Booster Box': 'booster box', 'Elite Trainer Box': 'elite trainer box', 'Pokémon Center ETB': 'center elite trainer box',
  'Booster Bundle': 'booster bundle', 'Ultra / Super Premium': 'premium collection', 'Collection Box': 'collection', 'Tin': 'tin', 'Mini Tin': 'mini tin',
  'Blister': 'blister', 'Booster Pack': 'booster pack', 'Sleeved Pack': 'sleeved booster', 'Build & Battle': 'build battle', 'Deck': 'deck',
  'Case / multi-buy': '', [ACCESSORIES]: ''};
export const CASES = 'Case / multi-buy';
const RANK = {in: 0, listed: 1, preorder: 2, sold: 3};
// what a page about one type is called. Its address comes from this too, so changing one changes the address
export const PLURAL = {'Booster Box': 'Booster boxes', 'Elite Trainer Box': 'Elite Trainer Boxes', 'Pokémon Center ETB': 'Pokémon Center ETBs', 'Booster Bundle': 'Booster bundles',
  'Ultra / Super Premium': 'Ultra and Super Premium collections', 'Collection Box': 'Collection boxes', 'Tin': 'Tins', 'Mini Tin': 'Mini tins', 'Blister': 'Blister packs', 'Booster Pack': 'Booster packs',
  'Sleeved Pack': 'Sleeved booster packs', 'Build & Battle': 'Build & Battle boxes', 'Deck': 'Decks', 'Case / multi-buy': 'Cases and multi-buys', [ACCESSORIES]: ACCESSORIES};
// The six kinds of product. Each has a colour of its own, everywhere on the site, and a button on Browse: `label` is on the button and `name` is
// the heading for the whole kind. Accessories have the last one's colour, but only show when someone picks them as a type.
export const GROUPS = {
  box: {label: 'Booster Box', name: 'Booster boxes and cases', types: ['Booster Box', CASES]},
  etb: {label: 'Elite Trainer Box', name: 'Elite Trainer Boxes', types: ['Elite Trainer Box', 'Pokémon Center ETB']},
  bundle: {label: 'Booster Bundle', name: 'Booster bundles and decks', types: ['Booster Bundle', 'Build & Battle', 'Deck']},
  pack: {label: 'Booster Pack', name: 'Booster packs', types: ['Booster Pack', 'Sleeved Pack']},
  blister: {label: 'Blister', name: 'Blister packs', types: ['Blister']},
  collection: {label: 'Collection', name: 'Collections and tins', types: ['Collection Box', 'Ultra / Super Premium', 'Tin', 'Mini Tin', ACCESSORIES]}};
export const groupOf = type => Object.keys(GROUPS).find(k => GROUPS[k].types.includes(type)) || 'collection';

// ---------- search ----------
// same clean-up as norm() in catalog.py: change both together
export const norm = s => s.replace(/[\u2010-\u2015\u2022|]/g, ' ').replace(/\bpok(?:\?|\ufffd| )mon\b/gi, 'pokemon')
  .normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/'/g, '')
  .replace(/\betbs?\b/g, 'elite trainer box').replace(/[^a-z0-9&/+]+/g, ' ').trim();
// "tins" should find a tin, and "booster boxes" a booster box
const single = w => w.length < 4 || w.endsWith('ss') ? w : w.replace(/(x|ch|sh)es$/, '$1').replace(/s$/, '');
export const words = s => (norm(s).match(/[a-z0-9]+/g) || []).map(single);
export const plainWords = s => norm(s).replace(/[^a-z0-9]+/g, ' ');

// ---------- what a product is called ----------
// catalog.py names the usual kinds of product. The rest go by a shop's own title, without the words shops add to sell it, and with ordinary capitals.
const SELLING = /\((?:[^()]*(?:www\.|\$\d|\b(?:cyber monday|black friday|clearance|in-?store)\b)[^()]*|mint \(m\)[^()]*|(?:new|fs|mi|unopened)|release date[^()]*)\)|\*/gi;
const SEALED = /\bpokémon card product\b|(?:\bpokémon[\s:|–—-]*)?\b(?:tcg|(?:trading )?card game)\b(?! classic\b)|\b(?:factory |brand new )?sealed\b|\bbrand new\b|\bpre[- ]?orders?\b|\blocal pick[- ]?up only\b/gi;
const LEAD = /^pokémon\b(?!['’]s| (?:cent(?:er|re)|go|day|league|worlds?|trainer|select|concierge)\b)[\s:|–—-]*(?=\S+ \S)/i; // "Pokémon" at the start of a name, unless it's part of it
const SERIES = '(?:(?:scarlet & violet|mega evolution|sword & shield|sun & moon|xy)(?: [\\d.]+)?[\\s:|–—-]+)+';
const AS_IS = /^(?:VMAX|VSTAR|GMAX|BREAK|UNION|WOTC|SWSH|NYCC|SDCC|NISB)$/, SHORT = /^(?:BOX|TIN|SET|NEW|ONE|TWO|RED|ART|DAY|KIT|LID|MEW|POP|PRE|FIG|UP|YU)$/, JOIN = /^(?:OF|AND|THE|WITH|FOR|IN|OR)$/;
const CHINESE = /^(?:[([]?s(?:implified)?[- ]?chinese[)\]]?[\s:|–—-]*|s-(?=\d)|s (?=chasing ))(?=\S+ \S)/i; // the language has a place of its own
const SMALL = /^(?:and|of|the|with|for|in|or|to|on|at|by|from|an?|ex|x|vs|per|each|its|both|no|cm|mm|ml|ct|pcs|nanoblock)$/;
const capital = w => w[0].toUpperCase() + w.slice(1).toLowerCase();
export const curly = s => s.replace(/(?<=\p{L})'/gu, '’'); // sets and releases keep a straight one in the data, because it's part of their name there
export function tidy(title, set) {
  const t = title.replace(/\s+/g, ' ').replace(/\bpok[eé]mon\b/gi, 'Pokémon').replace(SELLING, ' ').replace(SEALED, ' ').replace(/[([]\s*[)\]]/g, ' ').replace(/\s+/g, ' ')
    .replace(/(?<=\b(?:box|tin|blister|deck|collection|pack|bundle))(?:[–-](?=\p{Lu})|—)/giu, m => ` ${m} `).replace(/(?: ?[:|–—-] (?=[:|–—-]))+/g, '').replace(/ {2,}/g, ' ').replace(/([([]) | (?=[)\]:,])/g, '$1').replace(/^[\s:|–—,-]+|[\s:|–—,-]+$/g, '').replace(LEAD, '').replace(CHINESE, '').replace(LEAD, '').replace(/\b(?:csv|cbb)\d+(?:\.\d)?c?\b/gi, m => m.toUpperCase()).replace(/(?: [|–—-])? Pokémon$/, '').replace(/(?<=\S \S.*)(?: [|–—-])? [([]?(?:assorted|random)(?: (?:art(?:work)?|designs?|styles?))?[)\]]?$/i, '').replace(/(?<=\d)(?:St|Nd|Rd|Th)\b/gi, m => m.toLowerCase());
  const short = set ? t.replace(new RegExp(`^${SERIES}(?=${set.replace(/^Pokémon /, '').replace(/[^\p{L}\d ]/gu, '.')})`, 'iu'), '') : t; // a set says enough without its series
  return curly((short || title).replace(/(?<![\p{L}\d.’'-])\p{L}+/gu, (w, at) => /^[A-Z]{4,}$/.test(w) && !AS_IS.test(w) || SHORT.test(w) ? capital(w) : JOIN.test(w) ? w.toLowerCase() : /^(?:Vmax|Vstar|Gx|Xy|Etb|Upc)$/.test(w) ? w.toUpperCase()
    : /^(?:Ex|eX)$/.test(w) && at ? 'ex' : /^[a-z]{2,}$/.test(w) && !SMALL.test(w) ? capital(w) : w)).replace(/^\p{Ll}(?!x )/u, c => c.toUpperCase());
}
// Shops write the same name in many ways. This is the one most of them use, then the way most of those write its apostrophes, and the shortest of those.
function called(items, set) {
  const names = items.map(i => tidy(i.title, set)), votes = way => { const all = names.map(way), n = new Map(); for (const v of all) n.set(v, (n.get(v) || 0) + 1); return all.map(v => n.get(v)); };
  const same = votes(plainWords), exact = votes(name => name.toLowerCase().replace(/[^\p{L}\d’]+/gu, ' ').trim());
  return names.map((name, n) => ({name, n})).sort((a, b) => same[b.n] - same[a.n] || exact[b.n] - exact[a.n] || a.name.length - b.name.length)[0].name;
}
// what most of the listings say, when a few shops leave it out
const usual = list => { const n = {}; for (const v of list) if (v) n[v] = (n[v] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };

// ---------- one entry per product, with every shop's listing inside ----------
export const shops = items => new Set(items.map(i => i.store)).size;
// A product's photo is a shop's own. These shops have a dark or a busy background, or put their logo in each one, so another shop's photo comes first.
// `dark` is for when there's no other: the photo then fills its place, because it can't sit on a colour.
const DARK = ['heaps-good-cards', 'pokeplatinum', 'tcgroup-au', 'the-card-spot', 'ace-collectibles'];
const BUSY = ['savvy-trainer', 'stellar-vault', 'blue-flag-collectables', 'boomerang-collectables', 'collectible-madness', 'gd-games', 'light-of-cards', 'spellroo-gaming', 'tabletop-warfare', 'the-wandering-collector', 'trainer-town', 'urban-empire-collectables'];
function photoOf(items) {
  const all = items.filter(i => i.image), not = ids => all.find(i => !ids.includes(i.shop)), best = not([...DARK, ...BUSY]) || not(DARK) || all[0];
  return {image: best?.image, dark: DARK.includes(best?.shop) || undefined};
}

export function group(data) {
  // The first time a shop is read, every listing gets that moment as its "since". Nothing was restocked
  // then, so a shop's oldest time counts as unknown.
  const first = {};
  for (const i of data.items) if (i.since) first[i.store] = Math.min(i.since, first[i.store] ?? Infinity);

  const groups = new Map();
  for (const i of data.items) {
    if (!i.kind) continue;
    i.text = ' ' + plainWords([i.title, i.name, i.set, i.type, i.lang].filter(Boolean).join(' '));
    i.price ??= Infinity; // sold out, and its last price can't be right. This way it sorts last and never fits under a highest price
    i.changed = i.since > first[i.store] ? i.since : 0;
    i.late = data.stores?.[i.store]?.ok === false; // its shop didn't answer last time
    i.shop = data.stores?.[i.store]?.id; // stays the same when a shop changes its name
    const key = i.key || i.url;
    if (!groups.has(key)) groups.set(key, {key, items: []});
    groups.get(key).items.push(i);
  }
  for (const g of groups.values()) {
    g.items.sort((a, b) => RANK[a.status] - RANK[b.status] || a.price - b.price);
    const f = g.items[0];
    const set = usual(g.items.map(i => i.set)) || f.set, name = f.name ? curly(f.name) : called(g.items, set);
    Object.assign(g, {type: f.type, set, lang: f.lang, kind: f.kind, total: shops(g.items), texts: [...new Set(g.items.map(i => i.text))], own: ' ' + plainWords([name, set, f.type, f.lang].filter(Boolean).join(' ')), ...photoOf(g.items), name});
  }
  return groups;
}
// The photos on the buttons above a shelf, by kind, and '' for everything. Each is of a real product: the one at the most shops that someone has in
// stock, from a set the other buttons don't show.
export function faces(groups) {
  const all = [...groups.values()].filter(g => g.kind === 'sealed' && g.image && !g.dark && g.items[0].status === 'in').sort((a, b) => b.total - a.total), used = new Set();
  return Object.fromEntries([...Object.keys(GROUPS), ''].map(k => {
    const g = all.find(g => (!k || g.type === GROUPS[k].types[0]) && !used.has(g.set || g.key));
    used.add(g?.set || g?.key);
    return [k, g?.image];
  }));
}

// What the menus over a list offer: the sets and the shops. The file behind each list has these too, so the menus work before every product is here.
export function choices(d, groups) {
  const used = new Set([...groups.values()].map(g => g.set));
  return {sets: (d.sets || []).filter(s => used.has(s)), stores: Object.fromEntries(Object.entries(d.stores).map(([name, {id}]) => [name, {id}]))};
}

// ---------- the small files split.mjs makes from the price file ----------
// the products in the file behind a list, the way search() gives them. Each only has the listing that's shown
export const fromList = d => d.products.map(({best, ...g}) => { const i = {...best, price: best.price ?? Infinity}; return {g: {...g, items: [i]}, best: i}; });
// The search index: every product, with what a list or a search needs. Its listings have no titles or links: those are in the product's own file.
export function fromIndex(d) {
  const shop = Object.keys(d.stores), groups = new Map();
  for (const [address, key, name, type, set, lang, image, extra, flat, dark] of d.products) {
    const g = {name, type: d.types[type], set: d.setNames[set] || '', lang: LANGS[lang] || '', image, dark: Boolean(dark) || undefined, items: []}, base = ' ' + plainWords([name, g.set, g.type, g.lang].join(' ')) + ' ';
    g.key = key || [g.lang, g.type, g.set].join('|');
    g.slug = address || usualSlug(g);
    for (let n = 0; n < flat.length; n += 4) g.items.push({store: shop[flat[n]], shop: d.stores[shop[flat[n]]].id, status: Object.keys(STOCK)[flat[n + 1]], price: flat[n + 2] ?? Infinity, changed: flat[n + 3], late: d.stores[shop[flat[n]]].ok === false});
    groups.set(g.key, Object.assign(g, {kind: g.type === ACCESSORIES ? 'accessory' : 'sealed', total: shops(g.items), own: base, texts: extra.map(t => base + t)}));
  }
  return groups;
}
// one product's own file, with every listing's title and link
export function fromFile(p) {
  for (const i of p.items) i.price ??= Infinity;
  return Object.assign(p, {total: shops(p.items)});
}

// ---------- addresses ----------
export const slug = (s, most = 80) => {
  const t = s.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return t.length > most ? t.slice(0, most + 1).replace(/-[^-]*$/, '') : t;
};
// the words in a product's address, before split.mjs makes sure no two products share one
export const usualSlug = g => { const name = slug(g.name, 70), lang = slug(g.lang || ''); return [name || 'product', !name.includes(lang) && lang].filter(Boolean).join('-'); };
export const typeOf = Object.fromEntries(Object.entries(PLURAL).map(([type, name]) => [slug(name), type]));
// The filters behind /set/…, /type/… and /shop/…, or null if there's no such page. `d` has the sets and the shops.
export function pageFilters(kind, name, d) {
  const value = kind === 'type' ? typeOf[name] : kind === 'set' ? (d.sets || []).find(s => slug(s) === name) : Object.keys(d.stores || {}).find(s => d.stores[s].id === name);
  return value ? {...newFilters(), [kind === 'shop' ? 'store' : kind]: value} : null;
}
// Where a search lives. One set, type or shop with nothing else chosen has a page of its own.
export function browseLink(f, d) {
  const p = writeFilters(f), only = ['set', 'type', 'store'].find(k => f[k] && p === new URLSearchParams({[k]: f[k]}).toString());
  if (only === 'type' && PLURAL[f.type]) return '/type/' + slug(PLURAL[f.type]);
  if (only === 'set' && d?.sets?.includes(f.set)) return '/set/' + slug(f.set);
  if (only === 'store' && d?.stores?.[f.store]?.id) return '/shop/' + d.stores[f.store].id;
  return '/browse' + (p ? '?' + p : '');
}
// What one of those pages shows first: what can be bought or pre-ordered, or everything if nothing can.
export function firstLook(groups, f, sets) {
  const {found, pre} = results(groups, f, sets);
  return found.length ? {f, found, pre} : {f: {...f, stock: []}, found: search(groups, {...f, stock: []}, sets), pre: 0};
}

// What someone can say is wrong with a listing. The database has the same five words: change both together.
export const WRONG = {product: 'It’s a different product', language: 'It’s in another language', amount: 'It’s a different amount, such as a case or a single pack', price: 'The price or stock is wrong', other: 'Something else'};

// ---------- the shops ----------
// Every shop we check, A to Z, with how many of its products are in stock, to check with the shop, or on pre-order. `all` counts sold out ones
// too, and 0 means it has nothing here. Accessories don't count, the same as on the shop's own page.
export function shopList(stores, groups) {
  const count = {};
  for (const g of groups.values()) if (g.kind === 'sealed') for (const at of new Set(g.items.flatMap(i => [`all ${i.store}`, `${i.status} ${i.store}`]))) count[at] = (count[at] || 0) + 1;
  const n = (what, name) => count[`${what} ${name}`] || 0;
  return Object.entries(stores).map(([name, s]) => ({name, id: s.id, site: s.site, ok: s.ok, error: s.error, read: s.last_ok, in: n('in', name), listed: n('listed', name), pre: n('preorder', name), all: n('all', name)}))
    .sort((a, b) => a.name.localeCompare(b.name, 'en-AU'));
}
// how full a shop's shelves are, which gives it its colour on the page about the shops
export const stockStep = n => n >= 100 ? 'high' : n >= 20 ? 'mid' : n > 0 ? 'low' : 'none';
// The ways to sort that page. The list is A to Z to begin with, so that settles every tie.
export const SHOP_SORTS = {stock: 'Most in stock', name: 'A to Z', pre: 'Has pre-orders'};
export const sortShops = (list, by) => by === 'name' ? list : [...list].sort((a, b) => by === 'pre' && b.pre - a.pre || b.in - a.in || b.listed - a.listed || b.pre - a.pre || b.all - a.all);
// The shops with every typed word in their name, so "poke box" finds PokeBox. If there are none, the spaces in a name don't count, and "gdgames" finds GD Games.
export function findShops(list, q) {
  const asked = slug(q).split('-'), having = parts => list.filter(s => asked.every(w => parts(slug(s.name)).some(p => p.includes(w)))), found = having(name => name.split('-'));
  return found.length ? found : having(name => [name.replace(/-/g, '')]);
}

// ---------- the release calendar ----------
// The dates are in releases.json. check.py puts them in the price file, each with the set or the products it covers.
// A product's own date beats its set's, because some boxes come out later. release() in catalog.py does the same: change both together.
export const releaseOf = (releases = [], g) => releases.find(r => r.keys?.includes(g.key)) || releases.find(r => r.set && r.set === g.set && r.lang === g.lang);
export const isOut = (r, now = today()) => dayOf(r.date) <= now; // it comes out at midnight
// The sealed products in each release, as a map. `wanted` can leave some releases out.
export function released(releases = [], groups, wanted = () => true) {
  const inside = new Map(releases.filter(wanted).map(r => [r, []]));
  if (inside.size) for (const g of groups.values()) if (g.kind === 'sealed') inside.get(releaseOf(releases, g))?.push(g);
  return inside;
}
// Each release with what the shops have: the next one to come out first, then the ones that are out, newest first. `first` is the product that
// stands for all of it. `in`, `listed` and `pre` count shops, and `total` is how many list anything in it. The rest is only for ones still to come
// out: `open` has the products on pre-order at the most shops, `opens` how many there are, `shops` who has them, and `closed` the kinds of product nobody has.
export function releaseList({releases, sets = []}, groups, wanted) {
  const about = ({key, slug, name, type, set, lang, image, dark}) => ({key, slug, name, type, set, lang, image, dark});
  const where = (list, status) => new Set(list.flatMap(g => g.items.filter(i => !status || i.status === status).map(i => i.store)));
  return [...released(releases, groups, wanted)].map(([{keys, ...r}, all]) => {
    all.sort((a, b) => (a.type === CASES) - (b.type === CASES) || (b.type === 'Booster Box') - (a.type === 'Booster Box') || b.total - a.total);
    const known = {...r, ...(sets.includes(r.set) ? {page: '/set/' + slug(r.set)} : {}), ...(all.length ? {first: about(all[0])} : {}), in: where(all, 'in').size, listed: where(all, 'listed').size, pre: where(all, 'preorder').size, total: where(all).size};
    if (isOut(r)) return known;
    const open = all.filter(preorder).map(g => ({...about(g), at: [...where([g], 'preorder')], price: preorder(g).price})).sort((a, b) => b.at.length - a.at.length || a.price - b.price), n = {};
    for (const o of open) for (const name of o.at) n[name] = (n[name] || 0) + 1;
    return {...known, open: open.slice(0, 6), opens: open.length, shops: Object.entries(n).sort(([a], [b]) => a.localeCompare(b, 'en-AU')),
      closed: r.set ? Object.keys(TYPES).filter(t => t !== CASES && all.some(g => g.type === t) && !open.some(o => o.type === t)) : []};
  }).sort((a, b) => isOut(a) - isOut(b) || (isOut(a) ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}

// The months to draw over the list: up to three that have a release or prerelease events still to come. `skip` is how many days of the first week belong to the month before,
// because weeks start on a Monday. Each day has what comes out on it, and what has prerelease events starting on it.
export function releaseMonths(list, most = 3) {
  const coming = list.filter(r => !isOut(r)).flatMap(r => [r.date, r.prerelease]).filter(d => d && dayOf(d) >= today());
  const months = [...new Set(coming.map(d => d.slice(0, 7)))].sort().slice(0, most);
  return months.map(month => {
    const first = dayOf(month + '-01'), next = new Date(first * 864e5);
    next.setUTCMonth(next.getUTCMonth() + 1);
    return {first, skip: (first + 3) % 7, days: Array.from({length: next / 864e5 - first}, (_, n) => ({day: first + n, out: list.filter(r => dayOf(r.date) === first + n), early: list.filter(r => r.prerelease && dayOf(r.prerelease) === first + n)}))};
  });
}

// ---------- filters ----------
export const DEFAULT_STOCK = ['in', 'listed'];
export const noFilters = () => ({stock: [], lang: [], group: '', type: '', set: '', store: '', max: ''});
export const newFilters = () => ({q: '', sort: 'shops', ...noFilters(), stock: [...DEFAULT_STOCK]});
// the highest price someone typed, or 0 if it isn't a number above zero
export const maxPrice = f => { const typed = String(f.max).replace(/[$,\s]/g, ''), n = /^\d*\.?\d*$/.test(typed) ? parseFloat(typed) : 0; return n > 0 && n < 1e7 ? n : 0; };
// has anything been chosen besides the words to search for and the order of the list?
export const filtered = f => writeFilters({...f, q: '', sort: 'shops'}) !== '';

// the ways to sort a list. The price per pack is only there when we know what's in some products
export const sorts = () => [['shops', 'Most shops first'], ['new', 'Just restocked'], ['low', 'Cheapest first'], ...(COUNTS.size ? [['pack', 'Cheapest per pack']] : []), ['high', 'Dearest first']];

export function readFilters(params) {
  const f = newFilters(), list = (name, ok) => (params.get(name) || '').split(',').filter(v => ok.includes(v));
  for (const k of ['q', 'type', 'set', 'store', 'max']) f[k] = params.get(k) || '';
  if (!maxPrice(f)) f.max = '';
  if (!f.type && Object.hasOwn(GROUPS, params.get('group') || '')) f.group = params.get('group'); // a type says more than its kind
  if (params.has('stock')) f.stock = list('stock', Object.keys(STOCK));
  f.lang = list('lang', LANGS);
  if (sorts().some(([k]) => k === params.get('sort'))) f.sort = params.get('sort');
  return f;
}
export function writeFilters(f) {
  const p = new URLSearchParams();
  for (const k of ['q', 'group', 'type', 'set', 'store']) if (f[k].trim()) p.set(k, f[k].trim());
  if (maxPrice(f)) p.set('max', maxPrice(f));
  if (f.lang.length) p.set('lang', f.lang.join(','));
  if ([...f.stock].sort().join() !== [...DEFAULT_STOCK].sort().join()) p.set('stock', f.stock.join(',') || 'any');
  if (f.sort !== 'shops') p.set('sort', f.sort);
  return p.toString();
}

// "pokemon" and "tcg" are left out of names, so a search can have them without missing a name
const SAYS_LITTLE = ['pokemon', 'tcg'];
export function search(groups, f, sets = []) {
  const q = words(f.q), max = maxPrice(f), found = [], telling = q.filter(w => !SAYS_LITTLE.includes(w));
  // 0 when a product's own name, set and type have every word, or 1 without those two. 2 when only a shop's wording has them all
  const far = g => q.every(w => g.own.includes(' ' + w)) ? 0 : telling.length && telling.every(w => g.own.includes(' ' + w)) ? 1 : 2;
  const newest = s => { const n = sets.indexOf(s); return n < 0 ? 999 : n; };
  for (const g of groups.values()) {
    if (f.type ? g.type !== f.type : g.kind !== 'sealed' || f.group && groupOf(g.type) !== f.group) continue;
    if (f.set && g.set !== f.set || f.lang.length && !f.lang.includes(g.lang)) continue;
    const fits = g.items.filter(i => (!f.stock.length || f.stock.includes(i.status)) && (!f.store || i.store === f.store) && (!max || i.price <= max));
    if (!fits.length || q.length && !g.texts.some(t => q.every(w => t.includes(' ' + w)))) continue;
    found.push({g, best: fits[0], n: shops(fits), far: q.length ? far(g) : 0, changed: Math.max(...fits.map(i => i.status === 'sold' ? 0 : i.changed))});
  }
  const most = (a, b) => b.g.total - a.g.total || b.n - a.n || newest(a.g.set) - newest(b.g.set) || a.best.price - b.best.price;
  const dear = x => x.best.price < Infinity ? x.best.price : 0, each = x => perPack(x.best.price, packsInside(x.g)) ?? Infinity;
  return found.sort({shops: (a, b) => a.far - b.far || most(a, b), new: (a, b) => b.changed - a.changed || most(a, b), pack: (a, b) => each(a) - each(b) || most(a, b),
    low: (a, b) => a.best.price - b.best.price || most(a, b), high: (a, b) => dear(b) - dear(a) || most(a, b)}[f.sort]);
}

// What a search shows. If someone wants what's in stock and nothing is, it shows pre-orders as well, and `pre` is how many. Pages must say so.
export function results(groups, f, sets) {
  const found = search(groups, f, sets), just = {found, pre: 0};
  if (!f.stock.includes('in') || f.stock.includes('preorder') || found.some(x => x.best.status === 'in')) return just;
  const more = search(groups, {...f, stock: [...f.stock, 'preorder']}, sets), pre = more.filter(x => x.best.status === 'preorder').length;
  return pre ? {found: more, pre} : just;
}

// ---------- a search that finds nothing ----------
// How many letters to add, drop, change or swap to get from one word to the other, or Infinity if it's more than `most`
function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return Infinity;
  let above = [], row = Array.from({length: b.length + 1}, (_, n) => n);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], above[j - 2] + 1);
    }
    [above, row] = [row, next];
  }
  return row[b.length] <= most ? row[b.length] : Infinity;
}
// Every word in the products' own names, sets and types, with how many products have it and how it's usually written
function vocabulary(groups) {
  const all = new Map();
  for (const g of groups.values()) if (g.kind === 'sealed') for (const w of new Set([g.name, g.set, g.type].filter(Boolean).join(' ').match(/[\p{L}\d’']+/gu))) {
    const [is, ...more] = words(w);
    if (!is || more.length) continue;
    const e = all.get(is) || all.set(is, {n: 0, ways: {}}).get(is);
    e.n++;
    e.ways[w] = (e.ways[w] || 0) + 1;
  }
  return all;
}
// What someone may have meant by a search that finds nothing: each word that no product has becomes the nearest one that some do. Gives '' when there
// isn't one, or when that wouldn't find anything either.
export function didYouMean(groups, typed) {
  const all = vocabulary(groups), texts = [...groups.values()].filter(g => g.kind === 'sealed').flatMap(g => g.texts), known = w => texts.some(t => t.includes(' ' + w));
  const written = w => { const {ways} = all.get(w); return Object.keys(ways).sort((a, b) => ways[b] - ways[a])[0]; };
  const nearest = w => {
    const close = [...all].filter(([, e]) => e.n > 1).map(([to, e]) => ({to, n: e.n, by: w.length < 4 ? Infinity : apart(w, to, w.length < 6 ? 1 : 2), same: to[0] === w[0]})).filter(c => c.by < Infinity).sort((a, b) => a.by - b.by || b.same - a.same || b.n - a.n)[0];
    if (close?.by === 1) return written(close.to);
    for (let n = 3; n <= w.length - 3; n++) if (all.get(w.slice(0, n))?.n > 1 && all.get(w.slice(n))?.n > 1) return `${written(w.slice(0, n))} ${written(w.slice(n))}`; // two words typed as one
    return close && written(close.to);
  };
  let changed = false;
  const meant = typed.trim().split(/\s+/).map(part => {
    if (words(part).every(known)) return part;
    changed = true;
    return nearest(words(part).join(''));
  });
  if (!changed || meant.includes(undefined)) return '';
  const q = meant.join(' ');
  return search(groups, {...newFilters(), ...noFilters(), q}).length ? q : '';
}

// ---------- price history: [date, cheapest in-stock price], added only when the price changes ----------
export const dayOf = d => Date.parse(d + 'T00:00Z') / 864e5;
// A day here starts at midnight in Brisbane, so it's close to midnight for all of Australia. local_day() in check.py does the same: change both together.
export const today = (at = Date.now()) => Math.floor((at + 36e6) / 864e5);
export const inStock = g => g.items.find(i => i.status === 'in');
export const preorder = g => g.items.find(i => i.status === 'preorder');
// The listing that meets a watch's target price, if there is one. Pre-orders only count when the watch says so. `fits` can rule listings out.
const counts = (i, w) => i.status === 'in' || w.count_preorders && i.status === 'preorder';
export const meets = (g, w, fits = () => true) => w.target ? g.items.find(i => counts(i, w) && i.price <= Number(w.target) && fits(i)) : undefined;
// How far a product still is from a watch's target price: the cheapest listing that counts, how much is left to go, and how much of the way it is, from
// 0 to 1. Null when no listing that counts has a price.
export function towards(g, w) {
  const best = w.target ? g.items.filter(i => counts(i, w) && i.price < Infinity).sort((a, b) => a.price - b.price)[0] : null;
  return best ? {best, left: Math.max(0, Math.round((best.price - w.target) * 100) / 100), share: Math.min(1, w.target / best.price)} : null;
}
// the product as only these shops have it. They're ids, such as heaps-good-cards, and it can end up with no listings
export const atShops = (g, ids) => ({...g, items: g.items.filter(i => ids.includes(i.shop))});
// the middle one of some prices, cheapest first, or halfway between the middle two
const middle = p => { const half = p.length >> 1; return p.length % 2 ? p[half] : (p[half - 1] + p[half]) / 2; };
// The typical price: the middle one across the shops that have it in stock, each counted once at its cheapest. Under 5 shops it says too little.
// check.py saves the same figure each day: change both together.
export function typical(g) {
  const cheapest = new Map(); // listings come cheapest first
  for (const i of g.items) if (i.status === 'in' && !cheapest.has(i.store)) cheapest.set(i.store, i.price);
  const p = [...cheapest.values()];
  return p.length < 5 ? null : {shops: p.length, price: Math.round(middle(p) * 100) / 100};
}
// ---------- the slider on a product's page ----------
// The ends and steps for a slider over these prices, or null when it would say nothing: under five of them, or all about the same.
export function limitRange(prices) {
  const min = Math.min(...prices), max = Math.max(...prices), span = max - min;
  if (prices.length < 5 || span < 1) return null;
  const step = span > 200 ? 10 : span > 50 ? 5 : span > 10 ? 1 : .5;
  return {min: Math.floor(min / step) * step, max: Math.ceil(max / step) * step, step};
}
export const shopsWithin = (items, limit) => items.filter(i => i.price <= limit);
// The slider for one product, over every price someone could pay. `bars` is how many shops charge each one, to the dollar, rounded up so that a bar
// is under the limit only when its shops are. A few prices far over the rest would squash them, so those `far` ones aren't drawn, and the slider's
// far end stands for every price. It starts just under the typical price, or higher if that shows fewer than five shops.
export function priceLimits(g) {
  const all = g.items.filter(i => i.status !== 'sold' && i.price < Infinity).sort((a, b) => a.price - b.price), usual = typical(g), over = items => limitRange(items.map(i => i.price));
  if (all.length < 5) return null;
  let drawn = shopsWithin(all, 1.4 * (usual?.price ?? all[all.length >> 1].price)), range = drawn.length >= all.length * .75 && over(drawn);
  if (!range) { drawn = all; range = over(all); }
  if (!range) return null;
  const {min, max, step} = range, unit = Math.min(step, 1), bars = new Map();
  for (const i of drawn) { const at = Math.ceil(i.price / unit - 1e-9) * unit; bars.set(at, (bars.get(at) || new Set()).add(i.store)); }
  let start = usual ? Math.max(min, Math.floor(usual.price / step) * step) : max;
  while (start < max && shops(shopsWithin(all, start)) < Math.min(5, shops(all))) start += step;
  return {...range, start, bars: [...bars].map(([at, who]) => ({at, shops: who.size})), low: drawn[0].price, high: drawn.at(-1).price, far: all.length - drawn.length};
}
// What a shop's own title says about how it sells this. Only ever what the title says.
const NOTES = [[/pre[- ]?owned|second[- ]?hand/i, 'Pre-owned'], [/pick[- ]?up only/i, 'Pick up only'], [/no shrink|without shrink/i, 'No shrink wrap'], [/protector|acrylic|semi[- ]?rigid/i, 'Comes in a protector case']];
export const listingNotes = title => NOTES.filter(([words]) => words.test(title)).map(([, note]) => note);

// ---------- more like this ----------
const plain = g => Boolean(g.image && !g.dark); // it has a photo with a clean background
// what a price tile needs to know about a product, and no more
export const brief = ({key, slug, name, type, set, lang, image, dark, total, items: [{store, shop, status, price}]}) => ({key, slug, name, type, set, lang, image, dark, total, items: [{store, shop, status, price}]});
// Makes a function that gives four more products for the foot of a product's page, all in stock: two from its set, then the same kind of product from
// other sets, each from the one at the most shops down. What's popular fills any gap. Ones without a clean photo come last.
export function alike(groups) {
  const by = {};
  const all = [...groups.values()].filter(g => g.kind === 'sealed' && g.type !== CASES && g.items[0].status === 'in').sort((a, b) => plain(b) - plain(a) || b.total - a.total);
  for (const g of all) for (const k of [`set ${g.set} ${g.lang}`, `type ${g.type} ${g.lang}`, 'type ' + g.type]) (by[k] ??= []).push(g);
  return (g, most = 4) => {
    if (g.kind !== 'sealed') return [];
    const own = g.set && by[`set ${g.set} ${g.lang}`] || [], from = list => (list || []).slice(0, 30).filter(x => x.key !== g.key);
    return [...new Set([...from(own).slice(0, 2), ...from(by[`type ${g.type} ${g.lang}`]).filter(x => !g.set || x.set !== g.set), ...from(own), ...from(by['type ' + g.type]), ...from(all)])].slice(0, most);
  };
}

// ---------- home ----------
// a product to put forward has one of those photos
const clean = g => g.kind === 'sealed' && plain(g), many = (g, status) => shops(g.items.filter(i => i.status === status));
// Today's deal, for the top of Home: the lowest price that's furthest under the typical one, in percent, as `under`. The product has to be in stock at
// ten shops or more. Over 40% under is more likely a wrong match, so it doesn't count, and neither does a listing with a note, such as pre-owned, one
// that says it's a pre-order, because a shop can forget to take that off or to close its orders, or one we couldn't check last time. On a day with no deal it's the product at the most shops, and `under` is 0.
export function coverDeal(groups) {
  const fine = [...groups.values()].filter(g => { const [best] = g.items; return clean(g) && best.status === 'in' && !best.late && !listingNotes(best.title || '').length && !/pre[- ]?order/i.test(`${best.title} ${best.url}`); });
  const off = g => { const usual = typical(g), less = usual?.shops >= 10 ? 1 - g.items[0].price / usual.price : 0; return less >= .05 && less <= .4 ? less : 0; };
  const [first] = fine.map(g => ({g, less: off(g)})).sort((a, b) => b.less - a.less || b.g.total - a.g.total);
  return first ? {g: first.g, under: Math.round(first.less * 100)} : null;
}
// The products on Home's tiles. First the newest set's booster box, or if it has none, what most shops have from that set. Then the one of each kind that
// most shops have in stock, and after that a second of the kinds more shops have. Each is from a set of its own.
export function picks(groups, sets = [], most = 8) {
  const all = [...groups.values()].filter(g => clean(g) && g.type !== CASES && ['in', 'preorder'].includes(g.items[0].status)), first = [], rest = [];
  for (const set of sets) if (all.some(g => g.set === set)) { first.push(standsFor(all.filter(g => g.set === set))); break; }
  const popular = all.filter(g => many(g, 'in') > 2).sort((a, b) => many(b, 'in') - many(a, 'in') || b.total - a.total);
  for (const twice of [0, 1]) for (const g of popular) {
    if (first.length + rest.length < most && ![...first, ...rest].some(k => (k.set || k.key) === (g.set || g.key)) && rest.filter(k => groupOf(k.type) === groupOf(g.type)).length <= twice) rest.push(g);
  }
  return [...first, ...rest];
}
// A set's products by how well each one stands for it: the ones with a clean photo first, its booster box before the rest, then from the most shops down.
// Some sets have no booster box in English, only an imported one, and shops don't always say so. That's why it has to be in the same language as the
// product at the most shops, with at least a quarter as many shops.
function byFame(list) {
  const {lang, total} = [...list].sort((a, b) => b.total - a.total)[0] || {}, box = g => g.type === 'Booster Box' && g.lang === lang && g.total * 4 >= total;
  return [...list].sort((a, b) => plain(b) - plain(a) || (a.type === CASES) - (b.type === CASES) || box(b) - box(a) || b.total - a.total);
}
const standsFor = list => byFame(list)[0];
// The newest sets that someone can buy or pre-order from. `face` is the product that stands for one, and `shops` how many have it in stock, or on pre-order
// when `pre` says so.
export function newestSets({sets = [], releases = []}, groups, most = 6) {
  const list = [], by = {};
  for (const g of groups.values()) if (g.kind === 'sealed' && g.set) (by[g.set] ??= []).push(g);
  for (const set of sets) {
    const all = by[set] || [], at = status => new Set(all.flatMap(g => g.items.filter(i => i.status === status).map(i => i.store))).size, now = at('in'), n = now || at('preorder');
    if (n && list.length < most) list.push({set, shops: n, pre: !now, face: standsFor(all), release: releases.find(r => r.set === set)});
  }
  return list;
}
// What Home's budget tool and a set's prices per pack choose from: each product we know the packs in, at the lowest price someone can buy or pre-order it
// for. They look for the very cheapest, so a wrong match would win every time. That's why three shops or more must have it, and the price can't be over
// 40% under the middle one.
export function packBuys(products) {
  const buys = [];
  for (const g of products) {
    const packs = packsInside(g), all = packs ? g.items.filter(i => ['in', 'preorder'].includes(i.status) && i.price < Infinity && !i.late) : [], by = new Map();
    for (const {store, price} of all) by.set(store, Math.min(price, by.get(store) ?? Infinity));
    const prices = [...by.values()].sort((a, b) => a - b);
    if (prices.length > 2 && all[0].price >= .6 * middle(prices)) buys.push({g, packs, price: all[0].price, pre: all[0].status === 'preorder'});
  }
  return buys;
}
// the kinds of product that are compared by the pack
export const COMPARED = [['Booster Pack', 'Sleeved Pack'], ['Booster Box'], ['Blister'], ['Booster Bundle'], ['Elite Trainer Box']];

// ---------- a set's own page ----------
// What it says around its list: how many products the set has, how many shops have any of it, and the lowest price for a pack in each kind of product,
// cheapest first. `newest` comes from newestSets(), so that's only made once, and three of those are the way on to other sets.
export function setFacts(set, groups, newest) {
  const all = [...groups.values()].filter(g => g.kind === 'sealed' && g.set === set), at = status => shops(all.flatMap(g => g.items.filter(i => i.status === status))), buys = packBuys(all).map(b => ({...b, each: perPack(b.price, b.packs)}));
  const packs = COMPARED.map(types => buys.filter(b => types.includes(b.g.type)).sort((a, b) => a.each - b.each)[0]).filter(Boolean).sort((a, b) => a.each - b.each);
  return {all: all.length, in: at('in'), listed: at('listed'), pre: at('preorder'), packs: packs.map(({g: {key, slug, type}, packs, price, pre}) => ({key, slug, type, packs, price, pre})), more: newest.filter(n => n.set !== set).slice(0, 3)};
}
// The photos at the top, up to three, from the products in the list, each of another kind. A second of the same kind fills a gap, and one with a dark
// background only when there's nothing else. Products without a photo are never here.
export function showcase(list, most = 3) {
  const all = byFame(list.filter(g => g.image)), kinds = new Set();
  const first = all.filter(g => { const k = groupOf(g.type), other = plain(g) && !kinds.has(k); kinds.add(k); return other; });
  return [...new Set([...first, ...all])].slice(0, most);
}

// What came into stock in the last week, newest first, with the listing that did. A shop may have had it before, or only just added it.
export function justIn(groups, most = 6, now = Date.now() / 1000) {
  return [...groups.values()].filter(g => g.kind === 'sealed').map(g => ({g, i: g.items.filter(i => i.status === 'in' && i.changed > now - 7 * 86400 && !i.late).sort((a, b) => b.changed - a.changed)[0]}))
    .filter(x => x.i).sort((a, b) => b.i.changed - a.i.changed || b.g.total - a.g.total).slice(0, most);
}

// ---------- the week's price changes, on Home and in the weekly price report ----------
// The typical price of a product whose cheapest one can go in these lists, or null. People see the biggest changes there, so a wrong match or one shop's
// clearance would win every time. That's why five shops or more must have it in stock, and a case doesn't count, nor a price over 40% under the typical
// one, a listing with a note, such as pre-owned, or one we couldn't check last time.
export function trusted(g) {
  const usual = g.kind === 'sealed' && g.type !== CASES && typical(g), [best] = g.items;
  return usual && !best.late && best.price >= .6 * usual.price && !listingNotes(best.title || '').length ? usual : null;
}
// Each of those, next to a week ago. `before` gives a product's cheapest price then, and its typical one if that's known.
export function weekMoves(groups, before) {
  const moves = [];
  for (const g of groups.values()) {
    const usual = trusted(g), then = usual && before(g), [{price: now}] = g.items, was = then?.price;
    if (was && was >= .6 * (then.typical ?? usual.price)) moves.push({g, usual, now, was, percent: Math.sign(now - was) * Math.round(Math.abs(now - was) / was * 100)});
  }
  return moves;
}
// the ones worth a place in a list, the biggest first: 5% and $2 or more. `way` is -1 for what got cheaper, and 1 for what got dearer
export const bigMoves = (moves, way) => moves.filter(m => m.percent * way >= 5 && Math.abs(m.now - m.was) >= 2).sort((a, b) => (b.now / b.was - a.now / a.was) * way);
// Home has the four biggest drops. That takes a week of prices and four real drops.
export function drops(groups, past) {
  const all = bigMoves(weekMoves(groups, g => { const change = weekChange(g, past[g.key] || []); return change && {price: change.was}; }), -1);
  return all.length < 4 ? [] : all.slice(0, 4);
}

export const span = past => past.length ? today() - dayOf(past[0][0]) : 0;
const priceOn = (past, day) => { let p = null; for (const [d, price] of past) if (dayOf(d) <= day) p = price; return p; };

export function weekChange(g, past, days = 7) {
  const now = inStock(g), was = span(past) >= days ? priceOn(past, today() - days) : null;
  return now && was ? {was, now: now.price, percent: Math.round((now.price - was) / was * 100)} : null;
}
// The record of every day (see check.py) as stretches where nothing changed, between two days. One without a price had nothing in stock.
export const stretches = (days, from, end) => days.map(([date, price, shop, typical, shops], n) => ({from: Math.max(dayOf(date), from), to: Math.min(n + 1 < days.length ? dayOf(days[n + 1][0]) - 1 : end, end), price, shop, typical, shops})).filter(r => r.from <= r.to);
// the line for the last `days` days, as [day, price], starting from the price that applied back then
export function line(g, past, days) {
  const start = Math.max(today() - days, dayOf(past[0][0])), now = inStock(g);
  const points = [[start, priceOn(past, start)], ...past.map(([d, p]) => [dayOf(d), p]).filter(p => p[0] > start)];
  if (now) points.push([today(), now.price]);
  return points;
}
export function goodPrice(g, past) {
  const now = inStock(g), days = Math.min(90, span(past));
  if (!now || days < 30) return null;
  const prices = line(g, past, days).map(p => p[1]), low = Math.min(...prices), high = Math.max(...prices);
  return high > low ? {days, low, high, now: now.price} : null;
}
