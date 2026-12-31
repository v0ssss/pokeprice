// Tests for the small files, the addresses and the pages Cloudflare sends: node --test cloudflare/test.mjs
import test from 'node:test';
import {deepEqual, equal, match, doesNotMatch, ok} from 'node:assert/strict';
import {crc32, gunzipSync, inflateSync} from 'node:zlib';
import {addresses, split, websites} from '../split.mjs';
import {group, fromIndex, fromFile, search, results, firstLook, newFilters, browseLink, pageFilters, readFilters, slug, PLURAL, TYPES, GROUPS, ACCESSORIES, groupOf, faces, typeOf, typical, today, stretches, shopList, releaseList, releaseOf, WRONG} from '../docs/data.js';

const NOW = Math.floor(Date.now() / 1000);
let n = 0;
const listing = (more = {}) => ({url: `https://shop.example/${n++}`, store: 'Shop A', title: 'Pokemon TCG Delta Reign Booster Box', price: 300, status: 'in', image: 'https://cdn.shopify.com/a.jpg?v=1', kind: 'sealed', type: 'Booster Box', set: 'Delta Reign', lang: 'English',
  key: 'English|Booster Box|Delta Reign', name: 'Delta Reign Booster Box', since: 0, ...more});
const loose = (title, more) => listing({title, key: undefined, name: undefined, set: '', type: 'Collection Box', ...more});
const world = items => ({checked: NOW, sets: ['Flowing Fists', 'Delta Reign'], stores: Object.fromEntries(['Shop A', 'Shop B', 'Shop C', 'Shop D', 'Shop E', ...items.map(i => i.store)].map(s => [s, {ok: s !== 'Shop C', id: slug(s)}])), items: structuredClone(items)});
const run = (items, more) => split({data: world(items), ...more}), json = (files, path) => JSON.parse(files.get(path) ?? 'null'), record = files => json(files, 'names.json');
const next = (files, was, items) => run(items, {old: record(files), before: was});

// ---------- addresses ----------
test('an address says what the product is', () => {
  const files = run([listing(), listing({lang: 'Japanese', key: 'Japanese|Booster Box|Delta Reign'}), loose('Pokémon TCG: Poké Ball & Friend’s "Gift" Box [Sealed]'), loose('ポケモン')]);
  deepEqual([...files.keys()].filter(k => k.startsWith('product/')).sort(), ['product/delta-reign-booster-box-english.json', 'product/delta-reign-booster-box-japanese.json', 'product/poke-ball-and-friends-gift-box-english.json', 'product/product-english.json']);
});
test('two products never share an address, and each keeps its own', () => {
  const a = loose('Mystery Gift Box'), b = loose('Mystery Gift Box'), one = run([a, b]), names = record(one).names;
  deepEqual([names[a.url], names[b.url]].sort(), ['mystery-gift-box-english', 'mystery-gift-box-english-2']);
  const two = next(one, [a, b], [b, loose('Mystery Gift Box')]); // the first one has gone and another has come
  equal(record(two).names[b.url], names[b.url]);
  equal(new Set(Object.values(record(two).names)).size, 3); // nobody gets the address of the one that's gone
});
test('better matching: the same words keep the address, new words send the old one on', () => {
  const was = [listing({key: 'English|Booster Box|delta reign'}), listing({key: 'English|Booster Box|delta reign', store: 'Shop B'})], one = run(was);
  const same = was.map(i => ({...i, key: 'English|Booster Box|Delta Reign'})), two = next(one, was, same);
  equal(record(two).names['English|Booster Box|Delta Reign'], 'delta-reign-booster-box-english');
  equal(json(two, 'product/delta-reign-booster-box-english.json').key, 'English|Booster Box|Delta Reign');
  deepEqual(json(two, 'product/delta-reign-booster-box-english.json').was, ['English|Booster Box|delta reign']);

  const other = same.map(i => ({...i, key: 'English|Case / multi-buy|6 Delta Reign', name: 'Delta Reign Booster Box × 6'})), three = next(two, same, other);
  deepEqual(json(three, 'product/delta-reign-booster-box-english.json'), {to: 'delta-reign-booster-box-6-english'});
  deepEqual(JSON.parse(gunzipSync(three.get('search.json.gz'))).moved, {'English|Booster Box|delta reign': 'English|Case / multi-buy|6 Delta Reign', 'English|Booster Box|Delta Reign': 'English|Case / multi-buy|6 Delta Reign'}); // both old keys, for watches and old links

  const back = next(three, other, same); // and if that turns out to be wrong
  equal(json(back, 'product/delta-reign-booster-box-english.json').key, 'English|Booster Box|Delta Reign');
  deepEqual(json(back, 'product/delta-reign-booster-box-6-english.json'), {to: 'delta-reign-booster-box-english'});
});
test('a product goes where most of its listings went, and one that loses only some stays', () => {
  const was = ['A', 'B', 'C'].map(s => listing({store: 'Shop ' + s})), box = i => ({...i, key: 'English|Tin|Delta Reign', type: 'Tin', name: 'Delta Reign Tin'}), one = run(was);
  equal(json(next(one, was, [was[0], box(was[1]), box(was[2])]), 'product/delta-reign-booster-box-english.json').items.length, 1);
  deepEqual(json(next(one, was, [{...was[0], key: 'English|Deck|Delta Reign', type: 'Deck', name: 'Delta Reign Deck'}, box(was[1]), box(was[2])]), 'product/delta-reign-booster-box-english.json'), {to: 'delta-reign-tin-english'});
});
test('a product nobody lists keeps its address for when it comes back', () => {
  const a = listing(), one = run([a]), two = next(one, [a], [loose('Something else')]), three = next(two, [], [loose('Something else'), listing()]);
  equal(two.has('product/delta-reign-booster-box-english.json'), false);
  equal(record(three).names[a.key], 'delta-reign-booster-box-english');
});
test('a record that goes in circles doesn’t hang', () => {
  const groups = group(world([listing()]));
  equal(addresses(groups, [], {names: {x: 'x', y: 'y'}, moved: {x: 'y', y: 'x'}}).end('x') in {x: 1, y: 1}, true);
});

// ---------- the small files ----------
test('the search index and the product files say the same as the full price file', () => {
  const items = [listing({title: 'Delta Reign booster box WITH acrylic case', price: 320}), listing({store: 'Shop B', status: 'sold', price: null}), listing({store: 'Shop C', status: 'preorder', price: 280}), listing({since: NOW - 60, store: 'Shop A', price: 310}),
    loose('Pikachu Gift Box', {since: 5}), listing({kind: 'accessory', type: 'Accessories & merch', key: undefined, name: undefined, title: 'Pikachu Binder', image: ''}), listing({lang: 'Japanese', key: 'Japanese|Booster Box|Delta Reign'})];
  const files = run(items), full = group(world(items)), index = JSON.parse(gunzipSync(files.get('search.json.gz'))), light = fromIndex(index), names = record(files).names;
  deepEqual([...light.keys()], [...full.keys()]);
  for (const [key, g] of full) {
    const l = light.get(key), p = fromFile(json(files, `product/${names[key]}.json`));
    equal(l.slug, names[key]);
    for (const k of ['key', 'name', 'type', 'lang', 'kind', 'total']) { equal(l[k], g[k], k); equal(p[k], g[k], k); }
    deepEqual(l.items, g.items.map(i => ({store: i.store, shop: i.shop, status: i.status, price: i.price, changed: i.changed, late: i.late})));
    deepEqual(p.items.map(i => [i.url, i.shop, i.title, i.price, Boolean(i.late)]), g.items.map(i => [i.url, slug(i.store), i.title, i.price, i.late]));
  }
  for (const q of ['', 'acrylic case', 'pikachu', 'booster boxes', 'japanese', 'acrylic gift', 'nothing'])
    for (const f of [{}, {stock: []}, {type: 'Accessories & merch', stock: []}, {store: 'Shop C', stock: []}, {sort: 'new'}]) deepEqual(search(light, {...newFilters(), ...f, q}, index.sets).map(x => [x.g.key, x.best.price, x.n]), search(full, {...newFilters(), ...f, q}, index.sets).map(x => [x.g.key, x.best.price, x.n]), q);
});
test('a search with nothing in stock shows pre-orders, and says how many', () => {
  const thing = (key, status, price, store = 'Shop A') => listing({key, name: key, title: key, status, price, store, set: key.split(' ')[0]});
  const groups = group({items: [thing('Red Tin', 'preorder', 30), thing('Red Box', 'sold', 90), thing('Blue Tin', 'listed', 20), thing('Blue Box', 'preorder', 80), thing('Green Tin', 'in', 25), thing('Green Box', 'preorder', 85), thing('Grey Tin', 'sold', 9)], stores: {}});
  const show = f => { const {found, pre} = results(groups, {...newFilters(), sort: 'low', ...f}, []); return [found.map(x => x.g.key).join(), pre]; };
  deepEqual(show({q: 'red'}), ['Red Tin', 1], 'without the sold out one');
  deepEqual(show({q: 'blue'}), ['Blue Tin,Blue Box', 1], 'beside what needs checking with the shop');
  deepEqual(show({q: 'green'}), ['Green Tin', 0], 'something is in stock, so nothing is added');
  deepEqual(show({q: 'grey'}), ['', 0]);
  deepEqual(show({q: 'red', stock: ['in']}), ['Red Tin', 1]);
  for (const stock of [['listed'], ['sold']]) equal(show({q: 'blue', stock})[1], 0, 'only for someone looking for stock');
  deepEqual(show({q: 'red', stock: []}), ['Red Tin,Red Box', 0], 'they’re asked for already');
  deepEqual(show({q: 'blue', max: '50'}), ['Blue Tin', 0], 'the other filters still count');
  deepEqual(show({q: 'red', max: '50'}), ['Red Tin', 1]);
  deepEqual([firstLook(groups, {...newFilters(), set: 'Red'}, []).pre, firstLook(groups, {...newFilters(), set: 'Grey'}, []).found.length], [1, 1], 'a set’s page does the same, and shows a sold out set as it is');
});
test('the typical price is the middle one across shops with stock, each counted once at its cheapest', () => {
  const look = (...items) => typical([...group({items: items.map(([store, price, status = 'in']) => listing({store, price, status})), stores: {}}).values()][0]), four = [['A', 10], ['B', 20], ['C', 30], ['D', 40]];
  equal(look(...four), null, 'four shops say too little');
  equal(look(...four, ['D', 45], ['E', 50, 'sold'], ['F', 50, 'preorder'], ['G', 50, 'listed']), null, 'so do four with stock and others without');
  deepEqual(look(...four, ['E', 90]), {shops: 5, price: 30});
  deepEqual(look(...four, ['E', 90], ['F', 95.55]), {shops: 6, price: 35}, 'halfway between the two in the middle');
  deepEqual(look(...four, ['E', 90], ['A', 95], ['A', 96], ['A', 97]), {shops: 5, price: 30}, 'a shop’s dearer listings don’t count');
  deepEqual(look(['A', 10], ['B', 20], ['C', 30.05], ['D', 40.1], ['E', 90], ['F', 95]), {shops: 6, price: 35.08}, 'to the cent');
});
test('days start at midnight in Brisbane, the same as in the price checker', () => {
  deepEqual([1798639199, 1798639200].map(t => new Date(today(t * 1000) * 864e5).toISOString().slice(0, 10)), ['2026-12-30', '2026-12-31']);
});
test('the record of every day opens out into stretches, and stops at the last check', () => {
  const days = [['2027-01-01', 9], ['2027-01-04', 8, 'Shop A', null, 2], ['2027-01-06'], ['2027-01-08', 7, 'Shop B', 9, 5]], at = d => Date.parse(d) / 864e5, look = (from, to) => stretches(days, at(from), at(to)).map(r => [r.from - at('2027-01-01') + 1, r.to - at('2027-01-01') + 1, r.price, r.shop, r.typical, r.shops]);
  deepEqual(look('2027-01-01', '2027-01-10'), [[1, 3, 9, undefined, undefined, undefined], [4, 5, 8, 'Shop A', null, 2], [6, 7, undefined, undefined, undefined, undefined], [8, 10, 7, 'Shop B', 9, 5]]);
  deepEqual(look('2027-01-05', '2027-01-07').map(r => r.slice(0, 3)), [[5, 5, 8], [6, 7, undefined]], 'only the days asked for');
});
test('the sitemap has the pages search engines are asked to list, and no others', () => {
  const five = ['A', 'B', 'C', 'D', 'E'].map(s => listing({store: 'Shop ' + s})), map = run([...five, loose('Rare Box')]).get('sitemap.xml'), links = [...map.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1].replace('https://pokeprice.org', ''));
  deepEqual(links, ['/', '/browse', '/releases', '/shops', '/type/booster-boxes', '/type/collection-boxes', '/set/delta-reign', '/product/delta-reign-booster-box-english']);
});
test('the list of shops counts products the way each shop’s own page does', () => {
  const thing = (key, store, status, more) => listing({key, name: key, title: key, store, status, ...more});
  const items = [thing('Red Tin', 'Shop B', 'in'), thing('Red Tin', 'Shop B', 'sold'), thing('Red Tin', 'Shop B', 'in', {price: 5}), thing('Red Tin', 'Shop B', 'preorder'), thing('Blue Tin', 'Shop B', 'preorder'), thing('Grey Tin', 'Shop B', 'sold'),
    thing('Red Tin', 'Shop A', 'listed'), thing('Binder', 'Shop D', 'in', {kind: 'accessory', type: 'Accessories & merch'}), thing('Red Tin', 'Shop C', 'sold')];
  const sites = {'shop-a': 'https://a.example/', 'shop-b': 'https://b.example/'}, files = run(items, {sites}), index = JSON.parse(gunzipSync(files.get('search.json.gz'))), list = json(files, 'shops.json').shops, groups = fromIndex(index);
  deepEqual(list.map(s => [s.name, s.in, s.listed, s.pre, s.all]), [['Shop A', 0, 1, 0, 1], ['Shop B', 1, 0, 2, 3], ['Shop C', 0, 0, 0, 1], ['Shop D', 0, 0, 0, 0], ['Shop E', 0, 0, 0, 0]]);
  deepEqual(shopList(index.stores, groups), list.map(s => ({site: undefined, error: undefined, read: undefined, ...s})), 'the browser works out the same from the search index');
  for (const s of list) for (const [stock, n] of [['in', s.in], ['listed', s.listed], ['preorder', s.pre]]) equal(search(groups, {...newFilters(), store: s.name, stock: [stock]}).length, n, `${s.name} ${stock}`);
  deepEqual(json(files, 'shop/shop-b.json').shop, list[1]);
  equal(json(files, 'shop/shop-d.json'), null, 'no page for a shop with nothing sealed');
});
// Dates are counted from today, so these tests don't go stale.
const on = n => new Date((today() + n) * 864e5).toISOString().slice(0, 10), AU = 'https://press.pokemon.com/en-AU/x', release = (name, days, more = {}) => ({name, date: on(days), from: AU, lang: 'English', set: name, ...more});
const fists = (type, store, price, status = 'preorder', more) => listing({key: `English|${type}|Flowing Fists`, name: 'Flowing Fists ' + type, title: 'Flowing Fists ' + type, type, set: 'Flowing Fists', store, price, status, ...more});
const heart = more => loose('Valentine’s Box', {key: 'English|Collection Box|box valentines', name: 'Valentine’s Box', status: 'preorder', price: 75, ...more});
const BOX = release('Valentine’s Box', 1, {from: 'https://www.pokemon.com/us/y', set: undefined, keys: [heart().key]}), DATES = [release('Later Set', 60), release('Flowing Fists', 37, {note: 'Some shops start earlier.'}), BOX, release('Delta Reign', -3)];
const COMING = [fists('Booster Box', 'Shop A', 299), fists('Booster Box', 'Shop B', 289), fists('Booster Box', 'Shop B', 285), fists('Tin', 'Shop B', 30), fists('Elite Trainer Box', 'Shop C', 109, 'sold'), fists('Case / multi-buy', 'Shop D', 999, 'sold'), fists('Booster Box', 'Shop E', 9, 'preorder', {lang: 'Japanese', key: 'Japanese|Booster Box|Flowing Fists'}), heart(), listing(), listing({store: 'Shop B', status: 'sold'})];
const dated = (items, releases = DATES) => split({data: {...world(items), releases}});
test('the calendar has who takes pre-orders for each release, the next one first', () => {
  const files = dated(COMING), list = json(files, 'releases.json').releases, index = JSON.parse(gunzipSync(files.get('search.json.gz'))), [box, set, later, out] = list;
  deepEqual(list.map(r => r.name), ['Valentine’s Box', 'Flowing Fists', 'Later Set', 'Delta Reign']);
  deepEqual([set.pre, set.total, set.opens, set.page, set.first.name], [2, 4, 2, '/set/flowing-fists', 'Flowing Fists Booster Box'], 'each shop once, without the Japanese box');
  deepEqual(set.open.map(o => [o.name, o.at, o.price]), [['Flowing Fists Booster Box', ['Shop B', 'Shop A'], 285], ['Flowing Fists Tin', ['Shop B'], 30]]);
  deepEqual([set.shops, set.closed], [[['Shop A', 1], ['Shop B', 2]], ['Elite Trainer Box']], 'a case isn’t a kind of its own');
  deepEqual([box.pre, box.first.slug, box.page, box.keys, box.closed], [1, 'valentines-box-english', undefined, undefined, []]);
  deepEqual([later.total, later.first, later.open], [0, undefined, []]);
  deepEqual([out.in, out.total, out.open], [1, 2, undefined]);
  deepEqual(JSON.parse(JSON.stringify(releaseList(index, fromIndex(index)))), list, 'the browser works out the same from the search index');
  deepEqual(releaseList(index, fromIndex(index), r => r.name === 'Flowing Fists').length, 1);
  deepEqual(json(split({data: world(COMING)}), 'releases.json').releases, [], 'price files from before there were dates');
  const dates = [...DATES, release('Older Set', -90)], names = d => json(dated(COMING, d), 'releases.json').releases.map(r => r.name);
  for (const d of [dates, [...dates].reverse()]) deepEqual(names(d), ['Valentine’s Box', 'Flowing Fists', 'Later Set', 'Delta Reign', 'Older Set'], 'in any order in the file');
  const face = (...items) => json(dated(items), 'releases.json').releases.find(r => r.name === 'Flowing Fists').first.type, more = [...['Shop A', 'Shop B', 'Shop C'].map(s => fists('Case / multi-buy', s, 999)), ...['Shop A', 'Shop B'].map(s => fists('Tin', s, 30))];
  deepEqual([face(...more, fists('Booster Box', 'Shop A', 299)), face(...more)], ['Booster Box', 'Tin'], 'the booster box stands for the set, or what most shops have, but never a case');
});
test('a product’s own date beats its set’s, wherever it is in the file', () => {
  const own = release('Flowing Fists Tin', 9, {set: undefined, keys: ['English|Tin|Flowing Fists']}), tin = {key: 'English|Tin|Flowing Fists', set: 'Flowing Fists', lang: 'English'};
  for (const list of [[own, ...DATES], [...DATES, own]]) deepEqual([releaseOf(list, tin).name, releaseOf(list, {...tin, key: 'x'}).name, releaseOf(list, {...tin, key: 'x', lang: 'Japanese'})], ['Flowing Fists Tin', 'Flowing Fists', undefined]);
  equal(json(dated(COMING, [...DATES, own]), 'releases.json').releases.find(r => r.name === 'Flowing Fists').opens, 1, 'and it only counts there');
});
test('every shop has a website to link to, and nothing private goes with it', () => {
  const sites = websites(), shops = JSON.parse(readFileSync(new URL('../stores.json', import.meta.url), 'utf8'));
  equal(Object.keys(sites).length, shops.length);
  for (const s of shops) match(sites[s.id], /^https:\/\/[a-z0-9.-]+\/$/, s.name);
  const data = world([listing()]);
  data.stores['Shop A'].asks = {rules: 'long'};
  equal('asks' in JSON.parse(gunzipSync(split({data}).get('search.json.gz'))).stores['Shop A'], false, 'what its robots.txt says stays in the price file');
});
test('every type and set has an address that leads back to it', () => {
  const d = {sets: ['Delta Reign', 'Pokémon GO', 'Sword & Shield'], stores: {'Shop A': {id: 'shop-a'}}};
  deepEqual(Object.keys(PLURAL), Object.keys(TYPES));
  for (const type of Object.keys(TYPES)) { const link = browseLink({...newFilters(), type}, d); equal(typeOf[link.slice(6)], type); equal(pageFilters('type', link.slice(6), d).type, type); }
  for (const set of d.sets) equal(pageFilters('set', browseLink({...newFilters(), set}, d).slice(5), d).set, set);
  equal(browseLink({...newFilters(), store: 'Shop A'}, d), '/shop/shop-a');
  equal(pageFilters('set', 'no-such-set', d), null);
  for (const f of [{q: 'etb'}, {set: 'Delta Reign', stock: []}, {set: 'Delta Reign', type: 'Tin'}, {set: 'Unknown'}, {}]) { const [path, query] = browseLink({...newFilters(), ...f}, d).split('?'); equal(path, '/browse'); deepEqual(readFilters(new URLSearchParams(query)), {...newFilters(), ...f}); }
});

// ---------- the pages ----------
Object.assign(process.env, {SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test'}); // made up. Nothing here goes further than a stand-in for fetch()
await import('./build.mjs');
const {default: worker} = await import('./worker.mjs');
const {readFileSync} = await import('node:fs'), {pictureWords, pictureLink, shelf, darkShelf} = await import('../docs/views.js'), {h, splitPrice, price, photo} = await import('../docs/ui.js'), {drawing, pattern} = await import('../docs/art.js'), {html} = await import('./html.mjs'), {draw} = await import('./picture.mjs'), {FONTS, PAIRS, OWN, COLOURS} = structuredClone(await import('./letters.mjs').then(m => ({...m})));
const shell = readFileSync(new URL('../.site/index.html', import.meta.url), 'utf8'), real = globalThis.fetch;
const NASTY = '<img src=x onerror=alert(1)></script><script>alert(2)</script>"\'&';
const five = ['A', 'B', 'C', 'D', 'E'].map((s, n) => listing({store: 'Shop ' + s, price: 300 + n, title: s === 'B' ? NASTY : undefined, ...(s === 'E' ? {status: 'sold', price: null} : {})}));
const files = run([...five, loose('Rare "Box" ' + NASTY), listing({set: 'Flowing Fists', key: 'English|Booster Box|Flowing Fists', name: 'Flowing Fists Booster Box', status: 'preorder'})], {past: {'English|Booster Box|Delta Reign': [['2026-12-20', 320], ['2026-12-28', 300]]}});
files.set('product/old-name.json', '{"to":"delta-reign-booster-box-english"}');
let asked = [], down = false;
async function open(path, {method = 'GET', host = 'https://pokeprice.org', caches} = {}) {
  asked = [];
  globalThis.fetch = async url => { asked.push(String(url)); if (down) throw new Error('down'); const f = files.get(String(url).split('/data/')[1]); return new Response(f ?? 'Not found', {status: f === undefined ? 404 : 200}); };
  globalThis.caches = caches;
  const later = [];
  try {
    const r = await worker.fetch(new Request(host + path, {method}), {ASSETS: {fetch: async r => new URL(r.url ?? r).pathname === '/' ? new Response(shell) : new Response(null, {status: 404})}}, {waitUntil: p => later.push(p)}), bytes = Buffer.from(await r.arrayBuffer()), body = String(bytes);
    await Promise.all(later);
    return {status: r.status, to: r.headers.get('location'), headers: r.headers, bytes, body, head: body.split('</head>')[0], main: /<main[^]*<\/main>/.exec(body)?.[0] || ''};
  } finally { globalThis.fetch = real; delete globalThis.caches; }
}
const hidden = p => /<meta name="robots" content="noindex">/.test(p.head);

test('a product page has its words, price, shops and time before any script runs', async () => {
  const p = await open('/product/delta-reign-booster-box-english');
  equal(p.status, 200);
  for (const words of ['<title>Delta Reign Booster Box price in Australia: compare 5 shops | PokePrice</title>', '<meta name="description" content="$300.00 at Shop A is the cheapest in stock.', '<link rel="canonical" href="https://pokeprice.org/product/delta-reign-booster-box-english">',
    '<meta property="og:title" content="Delta Reign Booster Box price in Australia: compare 5 shops">', '<meta property="og:url" content="https://pokeprice.org/product/delta-reign-booster-box-english">']) ok(p.head.includes(words), words);
  for (const words of ['>Delta Reign Booster Box</h1>', '$300.00', 'Cheapest in stock, at Shop A', ...['A', 'B', 'C', 'D', 'E'].map(s => `>Shop ${s}<`), 'Sold out', 'No price', 'Prices checked at ', '(Sydney time)', 'href="https://shop.example/', 'Lowest seen: $300.00']) ok(p.main.includes(words), words);
  doesNotMatch(p.main, /<button|Watching/); // watching needs a script and an account
  equal(hidden(p), false);
  equal(asked.length, 1); // one small file, never the full prices
  equal(p.body.match(/<h1/g).length, 1);
});
test('a product page is in the order phones show it, with sold out shops folded away', async () => {
  const view = async items => { files.set('product/many.json', run(items).get('product/delta-reign-booster-box-english.json')); return (await open('/product/many')).main; }, count = (text, what) => text.split(what).length - 1;
  const shop = (s, more) => listing({store: 'Shop ' + s, ...more}), stock = [...'ABCDEFG'].map((s, n) => shop(s, {price: 300 + n * 10})), gone = [...'HIJ'].map(s => shop(s, {status: 'sold'}));
  const page = await view([...stock, ...gone]), at = ['class="pic"', '<h1', '$300.00', 'Buy at Shop A', 'Typical price', 'Compare shops', 'Price history', 'Details'].map(w => page.indexOf(w));
  ok(at.every((n, i) => n > (at[i - 1] ?? 0)), at.join());
  ok(page.includes('$330.00') && page.includes('$30.00 (9%) less') && page.includes('at the 7 shops with it in stock'));
  const [first, rest] = page.split('<details'), rows = /<tr[^>]*class="rest"/g;
  equal(count(first, 'class="own"'), 7);
  equal(first.match(rows).length, 2, 'the sixth and seventh wait for the button');
  ok(/ 3 sold-out shops/.test(rest) && count(rest, 'class="own"') === 3);
  doesNotMatch(page, /<details[^>]* open|<button/); // the button needs a script, so app.js adds it
  ok(/ 4 sold-out listings/.test(await view([...stock, ...gone, shop('A', {status: 'sold'})])), 'a shop that has it in stock too isn’t called sold out');
  const none = await view(gone);
  doesNotMatch(none, /<details|Typical price/); // nothing to fold them behind
  equal(count(none, 'class="own"'), 3);
  files.delete('product/many.json');
});
test('the price history has a line that breaks when nothing was in stock, a typical line, and the same as a table', async () => {
  const day = n => new Date((today() - n) * 864e5).toISOString().slice(0, 10), key = 'English|Booster Box|Delta Reign';
  const view = async days => { files.set('product/kept.json', run([listing()], {days: {[key]: days}, past: {[key]: [[day(9), 300]]}}).get('product/delta-reign-booster-box-english.json')); return (await open('/product/kept')).main; };
  const page = await view([[day(9), 100], [day(7), 100, NASTY, 120, 5], [day(5)], [day(3), 50, 'Shop A', null, 1]]), path = kind => new RegExp(`class="${kind}" d="([^"]*)"`).exec(page)?.[1];
  equal(path('trend'), 'M0.0 120.0H120.0H240.0M360.0 240.0H600.0'); // ten days: four with stock, two without, then four more. The scale is $50 to $150
  equal(path('usually'), 'M120.0 72.0H240.0'); // only the two days with five shops
  for (const words of ['Lowest seen: $50.00', 'Nothing in stock', 'Not saved', '<details', 'Show as table', 'There are days without stock.', 'we only saved the cheapest price']) ok(page.includes(words), words);
  doesNotMatch(page, /<img src=x|<button|<input/);
  deepEqual(JSON.parse(files.get('product/kept.json')).days, [[day(9), 100], [day(7), 100, null, 120, 5], [day(5)], [day(3), 50, 'Shop A', null, 1]], 'a shop that has come off the site isn’t named on old days either');
  const plain = await view([[day(9), 100, 'Shop A', null, 1]]);
  doesNotMatch(plain, /usually|Typical/); // under five shops there's no typical price to draw
  match(await view([[day(0), 100, 'Shop A', null, 1]]), /We started tracking this on [^<]*\$100\.00\. The chart starts the day after\./);
  match(await view(undefined), /class="trend"/); // before the record began there's still the short history
  files.delete('product/kept.json');
});
test('a shop’s words can’t become part of the page', async () => {
  for (const path of ['/product/delta-reign-booster-box-english', '/product/' + record(files).names[[...Object.keys(record(files).names)].find(k => k.startsWith('https://'))], '/type/collection-boxes']) {
    const p = await open(path), text = p.body.replace(shell.split('<!-- head -->')[0], '');
    equal(p.status, 200, path);
    doesNotMatch(p.main, /<img src=x|<script/);
    equal((p.body.match(/<script/g) || []).length, (shell.match(/<script/g) || []).length + (path.startsWith('/product') ? 1 : 0), path);
    for (const tag of p.main.match(/<[^>]*>/g)) doesNotMatch(tag, /\s(on\w+|style)=/); // the security policy would refuse these
    ok(text.includes('&#60;img src=x'), path);
    if (path.startsWith('/product')) ok(JSON.parse(/<script type="application\/json" id="first">([^<]*)<\/script>/.exec(p.body)[1]).items.length);
  }
});
test('search engines are asked to skip products only a few shops sell', async () => {
  equal(hidden(await open('/product/flowing-fists-booster-box-english')), true);
  for (const path of ['/set/delta-reign', '/type/booster-boxes', '/browse', '/releases', '/shops', '/privacy']) equal(hidden(await open(path)), false, path);
  for (const path of ['/shop/shop-a', '/browse?q=etb', '/login', '/watchlist', '/product?id=x', '/product/nothing']) equal(hidden(await open(path)), true, path);
});
test('sets, types and shops list their products', async () => {
  const set = await open('/set/delta-reign'), shop = await open('/shop/shop-a'), next = await open('/set/flowing-fists'), all = await open('/browse');
  match(set.head, /<title>Delta Reign: Pokémon TCG prices in Australia \| PokePrice<\/title>/);
  match(set.main, /<h1[^>]*>Delta Reign<\/h1>.*href="\/product\/delta-reign-booster-box-english".*Compare 5 shops/);
  match(shop.main, /At Shop A/);
  match(next.main, /Nothing that matches is in stock, so here’s a pre-order\..*Flowing Fists Booster Box.*Pre-order/); // nobody has it in stock yet, so its page shows what's on pre-order
  doesNotMatch(set.main + shop.main, /Nothing that matches/);
  for (const link of ['/type/booster-boxes', '/set/delta-reign', '/set/flowing-fists']) ok(all.main.includes(`href="${link}"`), link);
});
test('the shops page lists every shop, and says in plain words why some have no prices', async () => {
  const items = [listing({store: 'Shop A'}), listing({store: 'Shop C', status: 'preorder'}), loose('Old tin', {store: 'Shop B', status: 'sold'})], data = world(items), was = files.get('shops.json');
  Object.assign(data.stores['Shop C'], {last_ok: Date.parse('2027-01-13T02:00Z') / 1000, error: 'couldn\'t be reached'}); // a shop that doesn't answer keeps its last prices
  const why = {'blocks automatic checks (403)': 'turns away', 'answered with error 401': 'turns away', 'asked us to slow down (429)': 'slow down', 'answered with error 404': 'can’t find a product list', 'has no public product list': 'can’t find a product list', 'answered with error 418': 'answered with an error',
    'answered with error 503': 'answered with an error', 'couldn\'t be reached': 'didn’t answer', 'took too long to read': 'too long', 'asks not to be checked automatically': 'so we don’t', 'no Pokémon products found': 'no Pokémon products there', 'its product list is empty': 'list is empty',
    'prices are in USD, not Australian dollars': 'aren’t in Australian dollars', 'sent too much to read': 'can’t read', 'its feed has no title column': 'can’t read', [NASTY]: 'can’t read'};
  Object.keys(why).forEach((error, n) => { data.stores[`Quiet shop ${n}`] = {ok: false, id: `quiet-${n}`, error}; });
  data.stores['New shop'] = {id: 'new-shop'};
  const made = split({data, sites: {'quiet-0': 'https://quiet.example/'}});
  files.set('shops.json', made.get('shops.json')); files.set('shop/late.json', made.get('shop/shop-c.json')); files.set('shop/quiet.json', JSON.stringify({...json(made, 'shop/shop-a.json'), shop: json(made, 'shops.json').shops.find(s => s.id === 'quiet-0')}));
  try {
    const p = await open('/shops'), rows = [...p.main.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1].replace(/<span class="hide">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '|').replace(/\|+/g, '|'));
    deepEqual([p.status, hidden(p), asked.length], [200, false, 1]);
    match(p.head, /<title>Shops we check \| PokePrice<\/title>[^]*<link rel="canonical" href="https:\/\/pokeprice\.org\/shops">/);
    match(p.main, /3 shops with prices, <time[^>]*>checked at /);
    deepEqual(rows.slice(0, 3), ['|Shop A|1 in stock|', '|Shop B|Everything is sold out|', '|Shop C|1 on pre-order|We couldn’t check it last time. These prices are from 1:00 pm on 13 January 2027 (Sydney time).|']);
    Object.values(why).forEach((words, n) => ok(rows.find(r => r.startsWith(`|Quiet shop ${n}|`))?.includes(words), words));
    ok(rows.includes('|New shop|We haven’t checked it yet|'));
    match(p.main, /<a href="\/shop\/shop-a">Shop A<\/a>/);
    match(p.main, /<a href="https:\/\/quiet\.example\/" target="_blank" rel="noopener" data-shop="">Quiet shop 0</);
    doesNotMatch(p.main, /40[134]|418|429|503|<img|<button/); // no codes, and nothing a shop said
    match((await open('/shop/late')).main, /<strong>1 on pre-order<\/strong>.*We couldn’t check it last time/);
    match((await open('/shop/quiet')).main, /No prices from this shop right now\. Its website turns away automatic checks\..*Visit the shop/);
    files.delete('shops.json');
    match((await open('/shops')).main, /Loading prices/); // before the first check with the new split.mjs, the browser makes the list
    equal((await open('/shops/x')).status, 404);
  } finally { files.set('shops.json', was); files.delete('shop/late.json'); files.delete('shop/quiet.json'); }
});
test('the release calendar can be read before any script runs', async () => {
  const was = files.get('releases.json'), show = async (items, dates, change = x => x) => { files.set('releases.json', change(dated(items, dates).get('releases.json'))); return open('/releases'); }, plain = p => p.main.replace(/<span class="hide">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '|').replace(/\|+/g, '|');
  try {
    const p = await show(COMING), text = plain(p), written = n => new Date((today() + n) * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}), week = n => new Date((today() + n) * 864e5).toLocaleDateString('en-AU', {weekday: 'long', timeZone: 'UTC'});
    deepEqual([p.status, hidden(p), asked.length, p.body.match(/<h1/g).length], [200, false, 1, 1]);
    match(p.head, /<title>Pokémon TCG release dates in Australia \| PokePrice<\/title>[^]*<link rel="canonical" href="https:\/\/pokeprice\.org\/releases">/);
    for (const words of [`Valentine’s Box|${week(1)} ${written(1)}|Tomorrow|Pre-orders are open at 1 shop.|Valentine’s Box|At Shop A|$75.00|`, `Flowing Fists|${week(37)} ${written(37)}|In 37 days|Pre-orders are open at 2 shops.|Flowing Fists Booster Box|At Shop B and Shop A|from $285.00|Flowing Fists Tin|At Shop B|$30.00|`,
      '|Hide| the 2 shops with pre-orders|Shop A|1 product|Shop B|2 products|', '|No pre-orders right now for Elite Trainer Boxes.|Some shops start earlier.|See all 2 on pre-order|Date from |Pokémon’s Australian site|', '|Pokémon’s US site|', `Later Set|${week(60)} ${written(60)}|In 60 days|No shop we check lists it yet.|`, `|Out now|Delta Reign|${written(-3)}|, in stock at 1 shop|`]) ok(text.includes(words), words);
    for (const link of ['/set/flowing-fists', '/product/valentines-box-english', '/browse?set=Flowing+Fists&#38;lang=English&#38;stock=preorder', '/browse?set=Flowing+Fists&#38;store=Shop+B&#38;lang=English&#38;stock=preorder', AU]) ok(p.main.includes(`href="${link}"`), link);
    doesNotMatch(p.main, /<button|<details[^>]* open|Email me/); // hearing about it needs a script and an account
    match(plain(await show([heart({status: 'sold'})])), /No pre-orders are open right now\. 1 shop lists it\./);
    match(plain(await show(COMING, DATES, text => text.replaceAll(on(37), on(0)))), /\|Out now\|Flowing Fists\|[^|]*\|, on pre-order at 2 shops/); // it came out since the last check
    match(plain(await show(COMING, [])), /No new dates right now/);
    doesNotMatch((await show([fists('Booster Box', NASTY, 5)])).main, /<img src=x|<script/);
    files.delete('releases.json');
    match((await open('/releases')).main, /Loading prices/); // until the first check with the new split.mjs, the browser makes the list
    equal((await open('/releases/x')).status, 404);
  } finally { files.set('releases.json', was); }
});
test('a set and a product that are still to come say when', async () => {
  const made = dated(COMING), at = {'set/soon.json': 'set/flowing-fists.json', 'set/out.json': 'set/delta-reign.json', 'product/soon.json': 'product/flowing-fists-tin-english.json', 'product/own.json': 'product/valentines-box-english.json', 'product/out.json': 'product/delta-reign-booster-box-english.json'};
  for (const [to, from] of Object.entries(at)) files.set(to, made.get(from));
  try {
    const [set, old, tin, own, out] = await Promise.all(['set/soon', 'set/out', 'product/soon', 'product/own', 'product/out'].map(async p => (await open('/' + p)).main));
    match(set, /Comes out on <time datetime="[^"]*">[A-Z][a-z]+day \d+ [^<]* 20\d\d<\/time><\/strong><\/p><p class="mut sm">In 37 days\. <a class="see" href="\/releases">/);
    match(tin, /<\/h1><p>Comes out on <time[^>]*>[^<]*<\/time>\. In 37 days\.<\/p>.*<dt[^>]*>Release date<\/dt><dd><a href="\/releases"><time/);
    match(own, /Comes out on <time[^>]*>[^<]*<\/time>\. Tomorrow\./);
    doesNotMatch(old + out, /Comes out on/);
    match(out, /<dt[^>]*>Release date<\/dt>/);
    doesNotMatch(set + tin, /<button/);
  } finally { Object.keys(at).forEach(f => files.delete(f)); }
});
test('a shop’s own page says what it has, and leads to its pre-orders and its website', async () => {
  const items = [listing(), listing({lang: 'Japanese', key: 'Japanese|Booster Box|Delta Reign'}), listing({set: 'Flowing Fists', key: 'English|Booster Box|Flowing Fists', name: 'Flowing Fists Booster Box', status: 'preorder'})], data = world(items);
  data.stores['Shop A'].last_ok = Date.parse('2027-01-13T02:00Z') / 1000;
  files.set('shop/shown.json', split({data, sites: {'shop-a': 'https://a.example/'}}).get('shop/shop-a.json'));
  const {main} = await open('/shop/shown');
  files.delete('shop/shown.json');
  match(main, /<strong>2 in stock, 1 on pre-order<\/strong>/);
  match(main, /This shop was last checked at 1:00 pm on 13 January 2027 \(Sydney time\)/);
  match(main, /<a class="b q" href="\/browse\?store=Shop\+A&#38;stock=preorder">See pre-orders/);
  match(main, /<a class="b q" href="https:\/\/a\.example\/" target="_blank" rel="noopener" data-shop="">Visit the shop/);
  doesNotMatch((await open('/set/delta-reign')).main, /Visit the shop/);
});
test('old and untidy addresses lead to the right one', async () => {
  const old = await open('/product/old-name');
  deepEqual([old.status, old.to], [301, 'https://pokeprice.org/product/delta-reign-booster-box-english']);
  match(old.headers.get('cache-control'), /max-age=600/); // not for good, because matching can change back
  equal((await open('/set/delta-reign/?a=1')).to, 'https://pokeprice.org/set/delta-reign?a=1');
  equal((await open('//evil.example//')).to, 'https://pokeprice.org//evil.example');
  equal((await open('/browse?q=etb', {host: 'https://www.pokeprice.org'})).to, 'https://pokeprice.org/browse?q=etb');
});
test('an address that leads nowhere says so', async () => {
  for (const path of ['/product/nothing', '/product/..%2Fnames', '/product/NAMES', '/set/nothing', '/type/x', '/shop/x', '/zzz', '/login/x', '/browse/x/y', '/__proto__', '/constructor']) { const p = await open(path); equal(p.status, 404, path); match(p.main, /We can’t find that/, path); }
  equal((await open('/wp-login.php')).status, 404);
  equal((await open('/browse', {method: 'DELETE'})).status, 405);
});
test('when GitHub doesn’t answer: the last copy, or a page that loads by itself and asks search engines to come back', async () => {
  const kept = new Map(), caches = {default: {match: async k => kept.get(k)?.clone(), put: async (k, r) => { kept.set(k, r); }}}, path = '/product/delta-reign-booster-box-english';
  await open(path, {caches});
  equal(kept.size, 1);
  await open(path, {caches});
  equal(asked.length, 0); // read a moment ago
  const [[key, r]] = kept, text = await r.text();
  kept.set(key, new Response(text, {headers: {'X-Saved': '1'}}));
  down = true;
  try {
    const old = await open(path, {caches});
    equal(asked.length, 1);
    match(old.main, /\$300\.00/);
    const none = await open(path);
    deepEqual([none.status, /Loading prices/.test(none.main), hidden(none)], [503, true, true]);
    equal((await open('/sitemap.xml')).status, 503);
  } finally { down = false; }
});
test('every answer carries the security headers, and pages stay as they were made', async () => {
  for (const path of ['/product/delta-reign-booster-box-english', '/zzz', '/product/old-name', '/sitemap.xml']) { const {headers} = await open(path); equal(headers.get('content-security-policy'), "frame-ancestors 'none'", path); equal(headers.get('x-content-type-options'), 'nosniff', path); }
  const p = await open('/browse');
  match(p.headers.get('cache-control'), /no-transform/);
  match(p.head, /default-src 'none'; script-src 'self'/);
  doesNotMatch(p.head, /unsafe/);
  match((await open('/sitemap.xml')).headers.get('content-type'), /xml/);
  match(readFileSync(new URL('../.site/robots.txt', import.meta.url), 'utf8'), /Sitemap: https:\/\/pokeprice\.org\/sitemap\.xml/);
});

// ---------- the look ----------
test('a price is split into dollars and cents, and screen readers get all of it', () => {
  const cut = n => { const {dollars, cents, full} = splitPrice(n); return [dollars, cents, full]; };
  deepEqual([190, 259.95, 1339, 9789.1, .5].map(cut), [['190', '', '$190.00'], ['259', '95', '$259.95'], ['1,339', '', '$1,339.00'], ['9,789', '10', '$9,789.10'], ['0', '50', '$0.50']]);
  equal(html(price(259.95)), '<span class="price"><span class="hide">$259.95</span><span aria-hidden="true"><i>$</i>259<sup>95</sup></span></span>');
  doesNotMatch(html(price(190)), /<sup>/);
  match(html(price(Infinity)), /No price/);
});
test('every type is one of the six kinds, and choosing a kind finds all of its types', () => {
  deepEqual(Object.values(GROUPS).flatMap(g => g.types).sort(), Object.keys(TYPES).sort());
  equal(groupOf('Something new'), 'collection');
  const groups = group(world(Object.keys(TYPES).map(type => listing({type, key: type, name: type, kind: type === ACCESSORIES ? 'accessory' : 'sealed'})))), find = f => search(groups, {...newFilters(), ...f}).map(x => x.g.type).sort();
  for (const [k, {types}] of Object.entries(GROUPS)) deepEqual(find({group: k}), types.filter(t => t !== ACCESSORIES).sort(), k);
  deepEqual(find({type: ACCESSORIES}), [ACCESSORIES], 'accessories only show when they’re asked for');
  deepEqual(['group=etb', 'group=x', 'group=constructor', 'group=etb&type=Tin'].map(q => readFilters(new URLSearchParams(q)).group), ['etb', '', '', ''], 'a type says more than its kind');
  equal(browseLink({...newFilters(), group: 'etb'}, {}), '/browse?group=etb');
});
test('a product’s photo is a clean one if any shop has one, a dark one fills its place, and our drawing is only for a product without a photo', () => {
  const from = (stores, more) => [...group(world(stores.map((store, n) => listing({store, price: 100 + n, image: `https://x.example/${slug(store)}.jpg`, ...more})))).values()][0], shop = (...stores) => /example\/(.*)\.jpg/.exec(from(stores).image)?.[1];
  equal(shop('Heaps Good Cards', 'Savvy Trainer', 'Shop A', 'Shop B'), 'shop-a');
  equal(shop('Heaps Good Cards', 'Savvy Trainer'), 'savvy-trainer', 'a busy background is better than a dark one');
  equal(shop('Heaps Good Cards'), 'heaps-good-cards', 'and a dark one is better than a drawing');
  const one = store => from([store]), files = run([listing({store: 'Heaps Good Cards'})]), [light] = fromIndex(JSON.parse(gunzipSync(files.get('search.json.gz')))).values();
  deepEqual([one('Heaps Good Cards').dark, one('Savvy Trainer').dark, one('Shop A').dark, light.dark, json(files, 'product/delta-reign-booster-box-english.json').dark, json(files, 'set/delta-reign.json').products[0].dark], [true, undefined, undefined, true, true, true]);
  match(html(photo(one('Heaps Good Cards'))), /^<img class="photo whole" /);
  equal(faces(group(world([listing({store: 'Heaps Good Cards'})]))).box, undefined, 'the buttons are white, so they need a clean one');
  const g = {type: 'Booster Box', set: 'Delta Reign'};
  for (const image of [undefined, '', 'nowhere', 'javascript:alert(1)', 'data:image/png;base64,AA']) equal(html(photo({...g, image})), `<img alt="" src="${drawing('box', 'Delta Reign')}">`);
  match(html(photo({...g, image: 'https://cdn.shopify.com/a.jpg?v=1'}, 's')), /^<img class="photo" alt="" [^>]*src="https:\/\/cdn\.shopify\.com\/a\.jpg\?v=1&#38;width=200">$/);
});
test('the button for each kind has a real product on it, the same one before and after the browser takes over', async () => {
  const thing = (type, set, many, more) => [...'ABCDE'].slice(0, many).map(s => listing({store: 'Shop ' + s, type, set, key: `English|${type}|${set}`, name: `${set} ${type}`, image: `https://x.example/${slug(set + ' ' + type)}.jpg`, ...more}));
  const items = [thing('Booster Box', 'Delta Reign', 5), thing('Booster Box', 'Flowing Fists', 4), thing('Elite Trainer Box', 'Delta Reign', 4), thing('Elite Trainer Box', 'Flowing Fists', 2), thing('Tin', 'Chaos Rising', 3), thing('Booster Pack', 'Perfect Order', 5, {status: 'sold'}), thing('Blister', 'Pitch Black', 5, {image: ''}), thing(ACCESSORIES, '151', 5, {kind: 'accessory'})].flat();
  const made = run(items), shows = Object.fromEntries(Object.entries(faces(group(world(items)))).map(([k, image]) => [k || 'everything', image?.slice(18, -4)]));
  deepEqual(shows, {box: 'delta-reign-booster-box', etb: 'flowing-fists-elite-trainer-box', bundle: undefined, pack: undefined, blister: undefined, collection: undefined, everything: 'chaos-rising-tin'}, 'each from another set, and nothing that’s sold out everywhere');
  const plain = JSON.parse(JSON.stringify(faces(group(world(items)))));
  deepEqual(faces(fromIndex(JSON.parse(gunzipSync(made.get('search.json.gz'))))), faces(group(world(items))));
  for (const path of ['browse', 'set/delta-reign', 'type/tins', 'shop/shop-a']) deepEqual(json(made, path + '.json').faces, plain, path);
  const was = files.get('browse.json');
  files.set('browse.json', made.get('browse.json')); files.set('type/tins.json', made.get('type/tins.json'));
  try {
    const all = await open('/browse'), tins = await open('/type/tins'), kinds = p => /<div class="types"[^]*?<\/div>/.exec(p.main)[0];
    ok(kinds(all).includes('<a class="on" href="/browse"><span class="face"><img alt="" decoding="async" src="https://x.example/chaos-rising-tin.jpg"></span><span>Everything</span></a>'));
    ok(kinds(all).includes('<a class="type-etb" href="/type/elite-trainer-boxes"><span class="face"><img alt="" decoding="async" src="https://x.example/flowing-fists-elite-trainer-box.jpg"></span><span>Elite Trainer Box</span></a>'));
    ok(kinds(all).includes('<a class="type-pack" href="/type/booster-packs"><span class="face"></span><span>Booster Pack</span></a>'), 'no photo, so no picture, and never a drawing');
    equal(kinds(all).match(/<a /g).length, 7);
    match(kinds(tins), /<a class="type-collection on" href="\/type\/collection-boxes">/);
    equal(kinds(tins).match(/ on"|"on"/g).length, 1);
    files.set('browse.json', JSON.stringify({...json(files, 'browse.json'), faces: undefined}));
    match(kinds(await open('/browse')), /<span class="face"><\/span><span>Everything/); // price files from before there were photos in them
  } finally { files.set('browse.json', was); files.delete('type/tins.json'); }
});
test('the last row of a shelf is always full, however many fit across', () => {
  const unlit = (page, across) => (page.match(/class="bay is-unlit [^"]*"/g) || []).filter(c => c.slice(7, -1).split(' ').includes('n' + across)).length;
  for (const across of [2, 3, 4, 5, 6]) {
    for (let n = 1; n <= 13; n++) { const page = html(shelf(Array.from({length: n}, () => h('article', {class: 'bay'})))), extra = unlit(page, across); deepEqual([(n + extra) % across, extra < across], [0, true], `${n} products, ${across} across`); equal(page.match(/<article/g).length, n); }
    equal(unlit(html(darkShelf()), across), 2 * across, 'two rows while the prices load');
  }
  for (const bay of html([darkShelf(), shelf([h('article')])]).match(/<div class="bay is-unlit[^>]*>/g)) match(bay, /aria-hidden="true"/);
});
test('a page keeps the place of its filters, without anything that needs a script', async () => {
  for (const [path, ...chosen] of [['/browse'], ['/set/delta-reign', 'Delta Reign'], ['/type/booster-boxes', 'Booster Box'], ['/shop/shop-a', 'Shop A']]) {
    const {main} = await open(path), place = /<div class="space" aria-hidden="true">([^]*?)<h2/.exec(main)[1];
    for (const words of ['Search', 'Product type', 'Highest price', 'Most shops first', 'All languages', 'Japanese', 'Pre-order', 'Clear all filters', ...chosen]) ok(place.includes(`>${words}<`), `${path} ${words}`);
    equal(place.match(/aria-pressed="true"/g).length, 3, 'every language, in stock and check with shop');
    doesNotMatch(main, /<(button|input|select|a [^>]*href="#)/);
  }
});
test('our drawings are small, safe to put in a page, and the same for every set we have no look for', () => {
  for (const set of ['Delta Reign', '30th Celebration', 'Something new', '', undefined, 'constructor', '__proto__', NASTY]) for (const src of [pattern(set), ...Object.keys(GROUPS).map(k => drawing(k, set)), drawing('box', set, 36)]) {
    match(src, /^data:image\/svg\+xml,%3Csvg /);
    doesNotMatch(src, /["<>&#]|NaN|undefined|script/, String(set));
    ok(src.length < 12e3, `${set} ${src.length}`);
  }
  equal(new Set(['Something new', '', undefined, 'constructor', NASTY].map(set => drawing('etb', set))).size, 1);
  equal(pattern('Valentine\'s Box'), pattern('Valentine’s Box'));
  equal(new Set(['Valentine’s Box', 'Delta Reign', 'x'].map(pattern)).size, 3);
});
test('the three newest sets are at the foot of every page', () => {
  const links = [.../Newest sets<\/h2><ul>(.*?)<\/ul>/.exec(shell)[1].matchAll(/<li><a href="\/set\/([^"]+)">([^<]+)<\/a><\/li>/g)], known = readFileSync(new URL('../catalog.py', import.meta.url), 'utf8').split('SETS = {')[1];
  equal(links.length, 3);
  for (const [, address, name] of links) { equal(address, slug(name)); ok(known.includes(`"${name}": "`)); }
});

// ---------- the pictures shown with shared links ----------
// What's in a PNG, checking every part's sum on the way: the dots without the byte that starts each row, and the colours they stand for.
function look(png) {
  equal(png.toString('latin1', 1, 4), 'PNG');
  const parts = {};
  let at = 8;
  while (at < png.length) { const size = png.readUInt32BE(at), body = png.subarray(at + 4, at + 8 + size), name = String(body.subarray(0, 4)); equal(png.readUInt32BE(at + 8 + size), crc32(body), name); parts[name] = body.subarray(4); at += size + 12; }
  deepEqual([Object.keys(parts).join(), at], ['IHDR,PLTE,IDAT,IEND', png.length]);
  deepEqual([...parts.IHDR], [0, 0, 4, 176, 0, 0, 2, 118, 8, 3, 0, 0, 0]); // 1200 by 630, a byte for each dot
  const all = inflateSync(parts.IDAT), dots = [];
  equal(all.length, 1201 * 630);
  for (let y = 0; y < 630; y++) { equal(all[y * 1201], 0); dots.push(all.subarray(y * 1201 + 1, (y + 1) * 1201)); }
  return {dots, colours: parts.PLTE};
}
// Reads a line of a picture back, by finding the letter whose dots are at each place. `y` is the line it sits on. A few dots can be wrong, because
// letters that sit close together can touch.
function read(dots, font, x, y) {
  const {about, letters, rows, size, pairs} = FONTS[font], bytes = FONTS[font].open ??= inflateSync(Buffer.from(rows, 'base64'));
  let text = '', blank = 0;
  while (blank < 3) {
    let best = {letter: ' ', score: 0, next: x + about[letters.indexOf(' ') * 5]};
    [...letters].forEach((letter, i) => {
      const [next, right, down, count, from] = about.slice(i * 5, i * 5 + 5), start = x + (PAIRS[pairs][text.slice(-1) + letter] || 0) * size / 1000;
      let ink = 0, wrong = 0, at = from + count * 4;
      for (let row = 0; row < count; row++) {
        const skip = bytes.readUInt16LE(from + row * 4), n = bytes.readUInt16LE(from + row * 4 + 2), left = Math.round(start) + right + skip;
        for (let i = 0; i < n; i++) if (bytes[at + i] !== dots[y + down + row][left + i] && ++wrong > 24) return;
        at += n; ink += n;
      }
      if (ink - wrong * 10 > best.score) best = {letter, score: ink - wrong * 10, next: start + next};
    });
    text += best.letter; x = best.next; blank = best.letter === ' ' ? blank + 1 : 0;
  }
  return text.trim();
}
const SHOWN = {name: 'Delta Reign Booster Box', price: '$1,300.95', where: 'Cheapest in stock, at Shop A', more: 'Typical price $1,339.00 across 17 shops', small: 'Postage not included', date: '31 December 2026', shape: 'box', colour: 3};
const says = (dots, name = [['name', 214]]) => [...name.map(([font, y]) => read(dots, font, 64, y)), read(dots, 'price', 60, 412), read(dots, 'shop', 64, 468), read(dots, 'small', 64, 512), read(dots, 'small', 64, 580)];

test('a product’s picture says its name, price, shop and date, and has our address', () => {
  const {dots, colours} = look(Buffer.from(draw(SHOWN))), of = c => [...colours.subarray(c * 3, c * 3 + 3)];
  deepEqual(says(dots), [SHOWN.name, SHOWN.price, SHOWN.where, SHOWN.more, SHOWN.small]);
  const date = [...Array(300).keys()].find(n => read(dots, 'small', 800 + n, 82) === SHOWN.date);
  ok(date > 0 && dots.slice(55, 90).some(row => row[1134]), 'the date ends at the right-hand side');
  deepEqual([of(0), of(47)], [[16, 17, 35], OWN[2]]); // the background, and the box in the product's own colour
  const any = (top, bottom, left, right) => dots.slice(top, bottom).some(row => row.subarray(left, right).some(v => v));
  ok(any(46, 94, 64, 118) && any(50, 90, 126, 300), 'our logo and name');
  ok(dots[410][986] >= 46 && dots[565].subarray(918, 1136).some(v => v > 30 && v < 46), 'the box and our address');
  deepEqual(look(Buffer.from(draw({...SHOWN, name: 'Something else', price: 'Sold out', small: ''}))).dots.length, 630);
  deepEqual(says(look(Buffer.from(draw(SHOWN))).dots), [SHOWN.name, SHOWN.price, SHOWN.where, SHOWN.more, SHOWN.small], 'nothing is left over from the picture before');
});
test('the box has the shape for its type, and one of six colours', () => {
  const boxes = ['box', 'etb', 'pack', 'tin'].map(shape => look(Buffer.from(draw({...SHOWN, shape}))).dots.slice(292, 528).map(row => row.subarray(836, 1136).toString('latin1')).join());
  equal(new Set(boxes).size, 4);
  const colours = new Set();
  for (const [type, shape] of [['Booster Box', 'box'], ['Elite Trainer Box', 'etb'], ['Booster Pack', 'pack'], ['Tin', 'tin'], ['Something new', 'box']]) for (let n = 0; n < 6; n++) {
    const g = {name: `Set ${n} ${type}`, type, set: `Set ${n}`, lang: 'English', total: 1, items: [listing()]}, words = pictureWords(g, NOW);
    equal(words.shape, shape);
    colours.add(words.colour);
  }
  deepEqual([...colours].sort(), [1, 2, 3, 4, 5, 6]);
});
test('long names get smaller, then stop in dots, and nothing runs into the box or off the side', () => {
  const said = (more, lines) => says(look(Buffer.from(draw({...SHOWN, ...more}))).dots, lines);
  equal(said({name: 'Shrouded Fable Kingdra ex Special Illustration Collection'}, [['name', 180], ['name', 248]]).slice(0, 2).join('|'), 'Shrouded Fable Kingdra ex Special|Illustration Collection');
  equal(said({name: 'Dream Painting Vol.2 – Water Ecology Figurine Set (Simplified Chinese) (Display Case (12 Boxes)) and more words than there is room for on three lines'}, [['long', 160], ['long', 211], ['long', 262]]).slice(0, 3).join('|'),
    'Dream Painting Vol.2 – Water Ecology Figurine Set|(Simplified Chinese) (Display Case (12 Boxes)) and|more words than there is room for on three lines');
  equal(said({name: 'AV'.repeat(12) + 'A'})[0], 'AV'.repeat(12) + 'A'); // these fit on one line because they sit so close together
  match(said({name: 'word '.repeat(60)}, [['long', 262]])[0], /^(word )+\w+…$/);
  for (let n = 0; n < 6; n++) match(said({where: 'i'.repeat(n) + ' a, (b)'.repeat(40)})[2], /[ab)]…$/, 'wherever it stops, not after a space, a comma or an opening bracket');
  match(said({where: 'Cheapest in stock, at A Shop With A Remarkably Long Name'})[2], /^Cheapest in stock, at A Shop With A Rem\w+…$/);
  for (const name of ['W'.repeat(200), 'word '.repeat(60), NASTY.repeat(3), 'Tin', '光', '']) {
    const {dots} = look(Buffer.from(draw({...SHOWN, name, price: '$88,888.88', where: 'W'.repeat(90), more: 'W'.repeat(90)})));
    ok(dots.every((row, y) => row.subarray(0, 58).every(v => !v) && row.subarray(1140).every(v => !v)), 'the sides are clear: ' + name.slice(0, 20));
    ok(dots.slice(292, 528).every(row => row.subarray(818, 836).every(v => !v)), 'so is the gap before the box: ' + name.slice(0, 20));
    ok(dots.slice(275, 292).every(row => row.every(v => !v)), 'and the one above it');
  }
});
test('letters we don’t have become plain ones, or are left out with their brackets', () => {
  const said = name => says(look(Buffer.from(draw({...SHOWN, name}))).dots)[0];
  equal(said('🎄 AVATAR Pokémon Tin™ ｜ Ťo (光) 5½'), 'AVATAR Pokémon Tin™ | To 5½');
  equal(said('Poke\u0301mon\u00a0 Tin'), 'Pokémon Tin');
});
test('what a picture says depends on who has it, and it never names a dearer shop', () => {
  const words = (items, releases) => { const g = json(dated(items, releases), 'product/delta-reign-booster-box-english.json'); return pictureWords(fromFile(g), Date.parse('2026-11-30T14:01Z') / 1000); }, at = (store, price, status = 'in') => listing({store: 'Shop ' + store, price, status});
  const many = words([at('A', 10), at('B', 20), at('D', 30), at('E', 40), at('F', 50), at('G', 5, 'preorder')]);
  deepEqual(many, {name: 'Delta Reign Booster Box', price: '$10.00', where: 'Cheapest in stock, at Shop A', more: 'Typical price $30.00 across 5 shops', small: 'Postage not included', date: '1 December 2026', shape: 'box', colour: many.colour}); // the day it was in Brisbane when the prices were checked
  const some = (...list) => { const {price, where, more, small} = words(...list); return [price, where, more, small].filter(Boolean).join(' / '); };
  equal(some([at('A', 10)]), '$10.00 / In stock at Shop A / Postage not included');
  equal(some([at('A', 1234.5, 'listed'), at('B', 9, 'sold')]), '$1,234.50 / Check stock with Shop A / Postage not included');
  equal(some([at('C', 10), at('B', 20)]), '$10.00 / Cheapest in stock, at Shop C / This price may be out of date / Postage not included'); // Shop C didn't answer last time
  equal(some([at('A', 10, 'preorder')], [release('Delta Reign', 5, {date: '2099-02-06'})]), '$10.00 / Pre-order at Shop A / Comes out on 6 February 2099 / Postage not included');
  equal(some([at('A', 10, 'preorder')], [release('Delta Reign', -3)]), '$10.00 / Pre-order at Shop A / Postage not included'); // it's out already
  equal(some([at('A', 10, 'sold')]), 'Sold out / At Shop A');
  equal(some([at('C', 10, 'sold'), at('B', 20, 'sold')]), 'Sold out / At both shops that list it');
  equal(some([at('A', 10, 'sold'), at('B', 20, 'sold'), at('D', null, 'sold')]), 'Sold out / At all 3 shops that list it');
});
test('a product’s page leads to its picture, and the address changes when the words do', async () => {
  const path = '/product/delta-reign-booster-box-english', tag = p => /<meta property="og:image" content="https:\/\/pokeprice\.org(\/[^"]*)">\s+<meta property="og:image:width" content="1200">\s+<meta property="og:image:height" content="630">\s+<meta property="og:image:alt" content="([^"]*)">/.exec(p.head) || [];
  const page = await open(path), [, link, alt] = tag(page);
  match(link, /^\/picture\/delta-reign-booster-box-english\.png\?[a-z0-9]+$/);
  match(alt, /^Delta Reign Booster Box, \$300\.00\. Cheapest in stock, at Shop A\. Postage not included\. \d+ [A-Z][a-z]+ 20\d\d$/);
  const r = await open(link);
  deepEqual([r.status, r.headers.get('content-type'), r.headers.get('cache-control'), r.headers.get('x-content-type-options')], [200, 'image/png', 'public, max-age=600', 'nosniff']);
  deepEqual(says(look(r.bytes).dots), ['Delta Reign Booster Box', '$300.00', 'Cheapest in stock, at Shop A', '', 'Postage not included']);
  const g = fromFile(json(files, 'product/delta-reign-booster-box-english.json')), same = pictureWords(g, g.checked);
  equal(pictureLink(g, same), link); // the Share button in the browser works it out the same way
  for (const more of [{price: '$299.00'}, {where: 'Cheapest in stock, at Shop B'}, {date: '1 January 2027'}]) ok(pictureLink(g, {...same, ...more}) !== link, JSON.stringify(more));
  for (const other of ['/', '/browse', '/set/delta-reign', '/shop/shop-a', '/shops', '/releases', '/privacy', '/product/nothing']) { const p = other === '/' ? {head: shell} : await open(other); equal(tag(p)[1], '/share.png', other); equal(p.head.match(/og:image"/g).length, 1, other); }
});
test('a picture that isn’t there, has moved, or can’t be made', async () => {
  equal((await open('/picture/nothing.png')).status, 404);
  for (const path of ['/picture/NAMES.png', '/picture/..%2Fnames.png', '/picture/x/y.png', '/picture/.png', '/picture/delta-reign-booster-box-english.jpg']) deepEqual([(await open(path)).status, asked], [404, []], path); // and nothing is asked for by such a name
  const moved = await open('/picture/old-name.png?1');
  deepEqual([moved.status, moved.to], [301, 'https://pokeprice.org/picture/delta-reign-booster-box-english.png']);
  down = true;
  try { const r = await open('/picture/delta-reign-booster-box-english.png'); deepEqual([r.status, r.to], [302, 'https://pokeprice.org/share.png']); } finally { down = false; }
});
test('a picture is drawn once while it says the same thing', async () => {
  const kept = new Map(), caches = {default: {match: async k => kept.get(k)?.clone(), put: async (k, r) => { kept.set(k, r); }}}, path = '/picture/delta-reign-booster-box-english.png', file = 'product/delta-reign-booster-box-english.json', was = files.get(file), pictures = () => [...kept.keys()].filter(k => k.includes('/_kept/picture/'));
  const first = await open(path, {caches});
  equal(pictures().length, 1);
  match(kept.get(pictures()[0]).headers.get('cache-control'), /max-age=86400/);
  kept.set(pictures()[0], new Response('the kept one'));
  const again = await open(path + '?anything', {caches});
  deepEqual([again.body, again.headers.get('content-type'), again.headers.get('cache-control')], ['the kept one', 'image/png', 'public, max-age=600']);
  try {
    files.set(file, was.replace('"price":300,', '"price":290,'));
    for (const k of kept.keys()) if (!k.includes('/_kept/')) kept.delete(k);
    const cheaper = await open(path, {caches});
    equal(says(look(cheaper.bytes).dots)[1], '$290.00');
    equal(pictures().length, 2);
    ok(!cheaper.bytes.equals(first.bytes));
  } finally { files.set(file, was); }
});
test('Cloudflare is told the pictures need its Node library', () => { // they have the old look until design/letters.html is redone
  match(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'), /"compatibility_flags": \["nodejs_compat"\]/);
});

// ---------- visitor counts ----------
const PHONE = 'Mozilla/5.0 (Linux; Android 14; CUBOT X70) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36';
async function sendCount(what, {origin = 'https://pokeprice.org', agent = PHONE, method = 'POST'} = {}) {
  const saved = [], later = [], body = typeof what === 'string' ? what : JSON.stringify(what);
  globalThis.fetch = async (url, options) => { saved.push({url: String(url), ...options, body: JSON.parse(options.body)}); return new Response(null, {status: 204}); };
  try {
    const r = await worker.fetch(new Request('https://pokeprice.org/count', {method, body: method === 'POST' ? body : undefined, headers: {Origin: origin, 'User-Agent': agent, 'Content-Length': String(body.length), 'CF-Connecting-IP': '203.0.113.9', Cookie: 'a=b', Referer: 'https://pokeprice.org/browse?q=secret'}}),
      {ASSETS: {fetch: async () => new Response(shell)}}, {waitUntil: p => later.push(p)});
    await Promise.all(later);
    return {status: r.status, headers: r.headers, saved};
  } finally { globalThis.fetch = real; }
}
test('a count passes on the page or the shop, and nothing about who sent it', async () => {
  const page = await sendCount({page: '/product/delta-reign-booster-box-english', visit: true, email: 'a@example.com'}), shop = await sendCount({shop: 'shop.example'});
  equal(page.status, 204);
  equal(page.headers.get('Set-Cookie'), null);
  deepEqual(page.saved.map(s => [s.url, s.method, Object.keys(s.headers).sort(), s.body]), [['https://abcdefgh.supabase.co/rest/v1/rpc/count_visit', 'POST', ['Content-Type', 'apikey'], {p_page: '/product/delta-reign-booster-box-english', p_visit: true}]]);
  deepEqual(shop.saved.map(s => s.body), [{p_shop: 'shop.example'}]);
  for (const path of ['/', '/browse', '/set/delta-reign', '/type/tins', '/shop/kanga-tcg', '/new-password']) equal((await sendCount({page: path})).saved[0].body.p_page, path);
});
test('a count of anything else is refused', async () => {
  for (const what of [{page: '/browse?q=my+name'}, {page: '/#token=1'}, {page: '/product/a/b'}, {page: 'https://pokeprice.org/'}, {page: '/product/' + 'a'.repeat(121)}, {shop: 'https://shop.example/a'}, {shop: 'someone@shop.example'}, {shop: 'x'}, {page: '/', shop: 'shop.example'}, {page: ['/']}, {}, null, 'no', '']) {
    const r = await sendCount(what);
    deepEqual([r.status, r.saved.length], [400, 0], JSON.stringify(what));
  }
  deepEqual(await sendCount({page: '/'}, {origin: 'https://elsewhere.example'}).then(r => [r.status, r.saved.length]), [400, 0]);
  equal((await sendCount({page: '/', x: 'x'.repeat(300)})).status, 400);
  equal((await sendCount({page: '/'}, {method: 'GET'})).saved.length, 0);
});
test('search engines and other programs aren’t counted', async () => {
  for (const agent of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 HeadlessChrome/143.0', 'facebookexternalhit/1.1 (link preview)', '']) equal((await sendCount({page: '/'}, {agent})).saved.length, 0, agent);
  match(readFileSync(new URL('../.site/robots.txt', import.meta.url), 'utf8'), /^Disallow: \/count$/m);
});
test('the browser, the worker and the database agree on what counts', async () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261231000000_counts.sql', import.meta.url), 'utf8'), code = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
  equal(/p_page ~ '([^']+)'/.exec(sql)[1], /PAGES = \/(.+?)\/, SHOP/.exec(code)[1].replaceAll('\\/', '/'));
  equal(/p_shop ~ '([^']+)'/.exec(sql)[1], /SHOP = \/(.+?)\/;/.exec(code)[1].replace('(?=.{4,100}$)', ''));
  const {PRIVATE, APP} = await import('./pages.mjs');
  for (const page of Object.keys({...PRIVATE, ...APP})) ok(/^[a-z-]{1,20}$/.test(page), page); // each of the site's own pages can be counted
});

// ---------- reports of wrong matches ----------
const WORDS = {product: 'English|Booster Box|Delta Reign', url: 'https://shop.example/1?a=b', why: 'product', note: 'It’s a “tin”'};
async function sendReport(what, {origin = 'https://pokeprice.org', method = 'POST', answer = 204, stream} = {}) {
  const saved = [], body = stream || (typeof what === 'string' ? what : JSON.stringify(what)), quiet = console.error, lines = [];
  globalThis.fetch = async (url, options) => { saved.push({url: String(url), ...options, body: JSON.parse(options.body)}); if (!answer) throw new Error('down'); return new Response(null, {status: answer}); };
  console.error = (...a) => lines.push(a.join(' '));
  try {
    const r = await worker.fetch(new Request('https://pokeprice.org/wrong-match', {method, duplex: 'half', body: method === 'POST' ? body : undefined, headers: {Origin: origin, 'User-Agent': PHONE, 'CF-Connecting-IP': '203.0.113.9', Cookie: 'a=b', Referer: 'https://pokeprice.org/product/x'}}),
      {ASSETS: {fetch: async () => new Response(shell)}}, {waitUntil() {}});
    return {status: r.status, saved, lines, headers: r.headers};
  } finally { globalThis.fetch = real; console.error = quiet; }
}
test('a report passes on what someone said, and nothing about who said it', async () => {
  const {status, saved, headers} = await sendReport({...WORDS, email: 'a@example.com', user: 'x'});
  deepEqual([status, headers.get('Set-Cookie')], [204, null]);
  deepEqual(saved.map(s => [s.url, s.method, Object.keys(s.headers).sort(), s.body]), [['https://abcdefgh.supabase.co/rest/v1/rpc/report_match', 'POST', ['Content-Type', 'apikey'], {p_product: WORDS.product, p_url: WORDS.url, p_why: 'product', p_note: WORDS.note}]]);
});
test('a report from another site, or of the wrong shape, goes no further', async () => {
  for (const what of [{...WORDS, note: undefined}, {...WORDS, url: ['x']}, {...WORDS, why: 1}, {...WORDS, product: null}, {}, [], null, 'no', '']) deepEqual(await sendReport(what).then(r => [r.status, r.saved.length]), [400, 0], JSON.stringify(what));
  for (const more of [{origin: 'https://elsewhere.example'}, {origin: ''}]) deepEqual(await sendReport(WORDS, more).then(r => [r.status, r.saved.length]), [400, 0], JSON.stringify(more));
  deepEqual(await sendReport({...WORDS, note: 'x'.repeat(4000)}).then(r => [r.status, r.saved.length]), [400, 0], 'too long');
  let read = 0;
  const stream = new ReadableStream({pull(to) { if (++read > 100) to.error(new Error('still reading')); else to.enqueue(new Uint8Array(1000).fill(32)); }});
  deepEqual(await sendReport('', {stream}).then(r => [r.status, r.saved.length]), [400, 0], 'one that never ends');
  ok(read < 10, `it stops reading at the limit (${read})`);
  equal((await sendReport(WORDS, {method: 'GET'})).status, 404);
});
test('the visitor hears whether it was kept, was too many for one day, or went wrong', async () => {
  for (const [answer, want, lines] of [[204, 204, 0], [400, 400, 0], [429, 429, 0], [401, 502, 1], [500, 502, 1], [0, 502, 1]]) deepEqual(await sendReport(WORDS, {answer}).then(r => [r.status, r.lines.length]), [want, lines], String(answer));
  doesNotMatch((await sendReport(WORDS, {answer: 500})).lines.join(), /shop\.example|tin/); // these logs say nothing about it
});
test('the site and the database know the same reasons, and robots stay away', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261231050000_reports.sql', import.meta.url), 'utf8');
  deepEqual([.../why in \(([^)]*)\)/.exec(sql)[1].matchAll(/'(\w+)'/g)].map(m => m[1]), Object.keys(WRONG));
  match(readFileSync(new URL('../.site/robots.txt', import.meta.url), 'utf8'), /^Disallow: \/wrong-match$/m);
});
