// Tests for the small files, the addresses and the pages Cloudflare sends: node --test cloudflare/test.mjs
import test, {mock} from 'node:test';
import {deepEqual, equal, match, doesNotMatch, ok, throws} from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {crc32, gunzipSync, inflateSync} from 'node:zlib';
import {addresses, split, websites, corrected} from '../split.mjs';
import {group, fromIndex, fromFile, towards, search, results, firstLook, newFilters, noFilters, filtered, maxPrice, didYouMean, tidy, browseLink, pageFilters, readFilters, slug, PLURAL, TYPES, GROUPS, ACCESSORIES, groupOf, faces, alike, coverDeal, picks, packBuys, newestSets, setFacts, showcase, stockStep, sortShops, findShops, justIn, trusted, weekMoves, bigMoves, drops, sorts, writeFilters, typeOf, typical, limitRange, shopsWithin, priceLimits, listingNotes, today, stretches, shopList, releaseList, releaseOf, releaseMonths, dayOf, WRONG} from '../docs/data.js';
import {aboutView} from '../docs/about.js';
import {COUNTS, TABLE, packsInside, perPack, bestBuy} from '../docs/packs.js';

for (const [set, n] of TABLE) COUNTS.set(set, n); // prices per pack are tested whether or not the site shows them yet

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
test('a product’s own name comes before a shop’s wording, and more shops come first after that', () => {
  const at = (n, more) => Array.from({length: n}, (_, k) => listing({store: 'Shop ' + (k + 1), ...more})), full = group(world([...at(5, {key: 'packs', name: 'Mega Brave Booster Pack', title: 'Mega Brave Booster Pack, not from Pokemon Center', type: 'Booster Pack', set: 'Mega Brave'}),
    ...at(2, {key: 'two', name: 'Delta Reign Pokémon Center ETB', title: 'Delta Reign Center box', type: 'Pokémon Center ETB'}), ...at(3, {key: 'three', name: 'Pitch Black Pokémon Center ETB', title: 'Pitch Black Pokemon Center', type: 'Pokémon Center ETB', set: 'Pitch Black'}), ...at(4, {key: 'zard', name: 'Charizard ex Box', title: 'Pokemon Charizard ex Box', type: 'Collection Box', set: ''}), ...at(5, {key: 'tin', name: 'Kanto Tin', title: 'Pokemon Kanto Tin with Charizard', type: 'Tin', set: ''})]));
  const light = fromIndex(JSON.parse(gunzipSync(split({data: world([...full.values()].flatMap(g => g.items.map(i => listing({...i, title: i.title}))))}).get('search.json.gz'))));
  for (const groups of [full, light]) {
    const keys = (q, sort = 'shops') => search(groups, {...newFilters(), q, sort}).map(x => x.g.key).join();
    equal(keys('pokemon center'), 'three,two,packs');
    equal(keys('pokemon charizard'), 'zard,tin', 'names leave out the word Pokémon');
    equal(keys('pokemon tcg'), ''); equal(keys('pokemon').split(',').length, 5);
  }
});
test('a search that finds nothing suggests the nearest name', () => {
  const groups = group(world(['Charizard ex Box', 'Mega Charizard Tin', 'Umbreon ex Box', 'Umbreon Tin', 'Delta Reign Tin', 'Delta Reign Box', 'Team Rocket’s Mewtwo Box', 'Team Rocket’s Tin'].map(name => listing({key: name, name, title: name, set: '', type: name.split(' ').at(-1) === 'Tin' ? 'Tin' : 'Collection Box'}))));
  const meant = q => didYouMean(groups, q);
  deepEqual(['charzard', 'chraizard', 'CHARIZRAD', 'umbreom tin', 'deltareign', 'charzard umbreon', 'xyzzy', 'zz', ''].map(meant), ['Charizard', 'Charizard', 'Charizard', 'Umbreon tin', 'Delta Reign', '', '', '', '']);
  equal(meant('charizard tin'), '', 'every word is right already');
  for (const q of ['charzard', 'umbreom tin', 'deltareign']) ok(search(groups, {...newFilters(), ...noFilters(), q: meant(q)}).length, q);
});
test('the highest price has to be a number above zero', () => {
  deepEqual(['150', '$1,200.50', ' 99 ', '1.', '.5'].map(max => maxPrice({max})), [150, 1200.5, 99, 1, .5]);
  for (const max of ['', '-5', '0', 'abc', '12abc', '1e5', '1.2.3', '$', '99999999999']) { equal(maxPrice({max}), 0, max); equal(writeFilters({...newFilters(), max}), '', max); equal(readFilters(new URLSearchParams({max})).max, '', max); }
  equal(writeFilters({...newFilters(), max: '$1,200.50'}), 'max=1200.5');
});
test('there’s something to clear only when a filter isn’t how Browse starts', () => {
  for (const f of [{}, {q: 'etb'}, {sort: 'low'}, {max: '-5'}, {stock: ['listed', 'in']}]) equal(filtered({...newFilters(), ...f}), false, JSON.stringify(f));
  for (const f of [{max: '50'}, {stock: []}, {stock: ['in']}, {lang: ['Japanese']}, {group: 'box'}, {type: 'Tin'}, {set: 'Delta Reign'}, {store: 'Shop A'}]) equal(filtered({...newFilters(), ...f}), true, JSON.stringify(f));
});
test('a shop’s title loses the words that sell it, and gets ordinary capitals', () => {
  for (const [title, name, set] of [
    ['[PRE-ORDER] POKÉMON TCG: Heroic Charge Tin [assorted]', 'Heroic Charge Tin'], ['Triple Whammy Collector Tin - Assorted Artwork', 'Triple Whammy Collector Tin'], ['25Th Anniversary First Partner Pack SINNOH', '25th Anniversary First Partner Pack Sinnoh'], ['Pokemon TCG - Crown Zenith Elite Trainer Box x10 Sealed CASE', 'Crown Zenith Elite Trainer Box x10 Case'],
    ['XY Evolutions Theme Deck ($20/deck at www.shop.example)', 'XY Evolutions Theme Deck'], ['Chaos Rising ETB + Booster Bundle (Extended Cyber Monday Deal)', 'Chaos Rising ETB + Booster Bundle'],
    ['Enhanced 2-Pack Blister 2026 (Release Date 10 Apr 2026)', 'Enhanced 2-Pack Blister 2026'], ['Mini Tin 10-Pack | Pokemon TCG (Mint (M) / Tin / Anime)', 'Mini Tin 10-Pack'], ['Chaos rising toxel blister', 'Chaos Rising Toxel Blister'],
    ['Special BOX Pokemon Center Tohoku', 'Special Box Pokémon Center Tohoku'], ['Pokemon Center Tohoku Box', 'Pokémon Center Tohoku Box'], ['Pokemon Tin', 'Pokémon Tin'], ['POKEMON GO Tin', 'Pokémon GO Tin'], ['Pokemon TCG Classic', 'TCG Classic'],
    ["Iono's Bellibolt Ex Premium Collection", 'Iono’s Bellibolt ex Premium Collection'], ['Crown Zenith Pikachu Vmax Box', 'Crown Zenith Pikachu VMAX Box'], ['EX Power Keepers Booster Pack', 'EX Power Keepers Booster Pack'], ['151 Collection—Zapdos ex', '151 Collection — Zapdos ex'],
    ['Scarlet & Violet 3: Obsidian Flames - Booster Box Case', 'Obsidian Flames - Booster Box Case', 'Obsidian Flames'], ['Scarlet & Violet 151 Poster Collection', '151 Poster Collection', 'Pokémon 151'], ['Scarlet & Violet Booster Box', 'Scarlet & Violet Booster Box', 'Scarlet & Violet'],
    ['Pokemon TCG S-CHINESE [ csv10C ] Chasing Glory Together Booster Box', '[CSV10C] Chasing Glory Together Booster Box'], ['Pokemon TCG S-30th Celebrations Anniversary Sylveon Ex Box (Simplified Chinese)', '30th Celebrations Anniversary Sylveon ex Box (Simplified Chinese)'], ['[Simplified Chinese] Pokemon Crystal Gathering Pendant Gift Box', 'Crystal Gathering Pendant Gift Box'], ['Pokemon’s 30th ditto box', 'Pokémon’s 30th Ditto Box'],
    ['Sealed', 'Sealed'], ['ポケモン', 'ポケモン']]) equal(tidy(title, set), name, title);
  const named = (...titles) => [...group(world(titles.map((title, n) => listing({store: 'Shop ' + n, key: 'one', name: undefined, title, set: n ? 'Delta Reign' : ''})))).values()].map(g => [g.name, g.set])[0];
  deepEqual(named('Luminose Mini Tin', 'Lumiose City Mini Tin', 'Pokemon TCG: Lumiose City Mini Tin (Sealed)'), ['Lumiose City Mini Tin', 'Delta Reign'], 'the name most shops use, and the set most of them say');
  deepEqual(named("Ionos Box", "Iono's ex Box", "Iono’s ex Box - Pokemon TCG", 'Ionos ex Box')[0], 'Iono’s ex Box');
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
  deepEqual(links, ['/', '/browse', '/releases', '/shops', '/open', '/about', '/type/booster-boxes', '/type/collection-boxes', '/set/delta-reign', '/product/delta-reign-booster-box-english']);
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
const PUSH = 'B' + 'x'.repeat(86);
Object.assign(process.env, {SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', PUSH_KEY: PUSH}); // made up. Nothing here goes further than a stand-in for fetch()
await import('./build.mjs');
const {default: worker} = await import('./worker.mjs');
const {pictureWords, pictureLink, productView, bay, tile, shelf, darkShelf, emptyShelf, releasesView, shopsView, shopWall, setView, whyNot, filterWords, inWords} = await import('../docs/views.js'), {h, splitPrice, price, photo, day} = await import('../docs/ui.js'), {homeFacts, homePage, budgetRows, buyRow} = await import('../docs/home.js'), {drawing, pattern, setColour} = await import('../docs/art.js'), {html} = await import('./html.mjs'), {draw} = await import('./picture.mjs'), {FONTS, PAIRS} = structuredClone(await import('./letters.mjs').then(m => ({...m})));
const shell = readFileSync(new URL('../.site/index.html', import.meta.url), 'utf8'), real = globalThis.fetch;
const NASTY = '<img src=x onerror=alert(1)></script><script>alert(2)</script>"\'&';
const five = ['A', 'B', 'C', 'D', 'E'].map((s, n) => listing({store: 'Shop ' + s, price: 300 + n, title: s === 'B' ? NASTY : undefined, ...(s === 'E' ? {status: 'sold', price: null} : {})}));
const files = run([...five, loose('Rare "Box" ' + NASTY), listing({set: 'Flowing Fists', key: 'English|Booster Box|Flowing Fists', name: 'Flowing Fists Booster Box', status: 'preorder'})], {past: {'English|Booster Box|Delta Reign': [[on(-20), 320], [on(-3), 300]]}});
files.set('product/old-name.json', '{"to":"delta-reign-booster-box-english"}');
let asked = [], down = false;
async function open(path, {method = 'GET', host = 'https://pokeprice.org', caches, headers, tag} = {}) {
  asked = [];
  globalThis.fetch = async url => { asked.push(String(url)); if (down) throw new Error('down'); const f = files.get(String(url).split('/data/')[1]); return new Response(f ?? 'Not found', {status: f === undefined ? 404 : 200, headers: tag ? {ETag: tag} : {}}); };
  globalThis.caches = caches;
  const later = [];
  try {
    const r = await worker.fetch(new Request(host + path, {method, headers}), {ASSETS: {fetch: async r => new URL(r.url ?? r).pathname === '/' ? new Response(shell) : new Response(null, {status: 404})}}, {waitUntil: p => later.push(p)}), bytes = Buffer.from(await r.arrayBuffer()), body = String(bytes);
    await Promise.all(later);
    return {status: r.status, to: r.headers.get('location'), headers: r.headers, bytes, body, head: body.split('</head>')[0], main: /<main[^]*<\/main>/.exec(body)?.[0] || ''};
  } finally { globalThis.fetch = real; delete globalThis.caches; }
}
const hidden = p => /<meta name="robots" content="noindex">/.test(p.head);

test('a product page has its words, price, shops and time before any script runs', async () => {
  const p = await open('/product/delta-reign-booster-box-english');
  equal(p.status, 200);
  for (const words of ['<title>Delta Reign Booster Box price in Australia: compare 5 shops | PokePrice</title>', '<meta name="description" content="$300 at Shop A is the cheapest in stock.', '<link rel="canonical" href="https://pokeprice.org/product/delta-reign-booster-box-english">',
    '<meta property="og:title" content="Delta Reign Booster Box price in Australia: compare 5 shops">', '<meta property="og:url" content="https://pokeprice.org/product/delta-reign-booster-box-english">']) ok(p.head.includes(words), words);
  for (const words of ['>Delta Reign Booster Box</h1>', '$300', 'Cheapest in stock, at Shop A', ...['A', 'B', 'C', 'D', 'E'].map(s => `>Shop ${s}<`), ' 1 sold-out shop', 'No price', 'Prices checked at ', '(Sydney time)', 'href="https://shop.example/', 'Lowest seen: $300']) ok(p.main.includes(words), words);
  doesNotMatch(p.main, /<button|Watching/); // watching needs a script and an account
  equal(hidden(p), false);
  equal(asked.length, 1); // one small file, never the full prices
  equal(p.body.match(/<h1/g).length, 1);
});
test('the bar over a product leads to more of its type until the browser knows which list it came from', async () => {
  const bar = page => /<a class="back" href="([^"]*)"[^]*?<strong>([^<]*)<\/strong>([^]*?)<\/a>/.exec(page).slice(1).map(t => t.replace(/<[^>]*>/g, '')), g = more => productView({...priced(['A', 10]), ...more}, {checked: () => ''});
  const {main} = await open('/product/delta-reign-booster-box-english');
  deepEqual(bar(main), ['/type/booster-boxes', 'Browse booster boxes', ', From every set']);
  ok(main.indexOf('class="back"') < main.indexOf('class="product-hero"'));
  deepEqual(bar(html(g({type: 'Something new'}))), ['/browse', 'Browse all products', '']);
  deepEqual(bar(html(productView(priced(['A', 10]), {checked: () => '', back: {href: '/browse?q=etb&max=250', text: 'Back to 28 products', kept: [NASTY, 'Up to $250']}}))),
    ['/browse?q=etb&#38;max=250', 'Back to 28 products', `, ${NASTY.replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`)}, Up to $250`]);
});
test('what’s been chosen on Browse, in words', () => {
  const words = f => filterWords({...newFilters(), ...f});
  deepEqual(words({}), []);
  deepEqual(words({sort: 'low', stock: ['listed', 'in'], q: '  ', max: 'cheap'}), [], 'a sort, the usual availability in any order and a price that isn’t one aren’t choices');
  deepEqual(words({q: ' etb ', lang: ['English', 'Japanese'], type: 'Elite Trainer Box', set: 'Delta Reign', store: 'Gameology', max: '$1,250', stock: ['in']}),
    ['“etb”', 'English', 'Japanese', 'Elite Trainer Box', 'Delta Reign', 'Gameology', 'Up to $1,250', 'In stock']);
  deepEqual([words({group: 'etb', stock: ['in', 'preorder']}), words({stock: []})], [['Elite Trainer Boxes', 'In stock or Pre-order'], ['Any availability']]);
  deepEqual(['Booster boxes', 'Elite Trainer Boxes', 'Build & Battle boxes', 'Tins'].map(inWords), ['booster boxes', 'Elite Trainer Boxes', 'Build & Battle boxes', 'tins']);
});
test('a product page is in the order phones show it, with sold out shops folded away', async () => {
  const view = async items => { files.set('product/many.json', run(items).get('product/delta-reign-booster-box-english.json')); return (await open('/product/many')).main; }, count = (text, what) => text.split(what).length - 1;
  const shop = (s, more) => listing({store: 'Shop ' + s, ...more}), stock = [...'ABCDEFG'].map((s, n) => shop(s, {price: 300 + n * 10})), gone = [...'HIJ'].map(s => shop(s, {status: 'sold'}));
  const page = await view([...stock, ...gone]), at = ['class="media', '<h1', '$300', '$30 under typical', 'That’s 9% under the typical price of $330, the middle one at the 7 shops with it in stock.', 'Buy at Shop A', 'Compared at', 'class="limit-band', 'Compare shops', 'sold-out shops', 'class="alert-band', 'Price history', 'Second-hand'].map(w => page.indexOf(w));
  ok(at.every((n, i) => n > (at[i - 1] ?? 0)), at.join());
  const [first, rest] = page.split('<details');
  equal(count(first, '<h4>'), 7);
  equal(count(first, '<li class="later">'), 2, 'the slider starts at the typical price, and then goes up until five shops fit');
  ok(/ 3 sold-out shops/.test(rest) && count(rest, '<h4>') === 3);
  doesNotMatch(page, /<details[^>]* open|<button/); // the buttons need a script, so app.js adds them
  ok(/ 4 sold-out listings/.test(await view([...stock, ...gone, shop('A', {status: 'sold'})])), 'a shop that has it in stock too isn’t called sold out');
  const none = await view(gone);
  doesNotMatch(none, /<details|ypical|class="limit-band/); // nothing to fold them behind, and no price to choose a limit from
  equal(count(none, '<h4>'), 3);
  match(none, /class="now was"[^]*<span class="st s-sold">Sold out<\/span><\/p><p>Sold out at all 3 shops\. Lowest last price, at Shop H\./);
  files.delete('product/many.json');
});
test('the price history has a line that breaks when nothing was in stock, a typical line, and the same as a table', async () => {
  const day = n => new Date((today() - n) * 864e5).toISOString().slice(0, 10), key = 'English|Booster Box|Delta Reign';
  const view = async days => { files.set('product/kept.json', run([listing()], {days: {[key]: days}, past: {[key]: [[day(19), 300]]}}).get('product/delta-reign-booster-box-english.json')); return (await open('/product/kept')).main; };
  const page = await view([[day(19), 100], [day(15), 100, NASTY, 120, 5], [day(11)], [day(7), 50, 'Shop A', null, 1]]), path = kind => new RegExp(`class="${kind}" d="([^"]*)"`).exec(page)?.[1];
  equal(path('trend'), 'M0.0 120.0H120.0H240.0M360.0 240.0H600.0'); // 20 days: eight with stock, four without, then eight more. The scale is $50 to $150
  equal(path('usually'), 'M120.0 72.0H240.0'); // only the four days with five shops
  for (const words of ['Lowest seen: $50', 'Nothing in stock', 'Not saved', '<details', 'Show as table', 'There are days without stock.', 'we only saved the cheapest price']) ok(page.includes(words), words);
  doesNotMatch(page, /<img src=x|<button|<input/);
  deepEqual(JSON.parse(files.get('product/kept.json')).days, [[day(19), 100], [day(15), 100, null, 120, 5], [day(11)], [day(7), 50, 'Shop A', null, 1]], 'a shop that has come off the site isn’t named on old days either');
  const plain = await view([[day(19), 100, 'Shop A', null, 1]]);
  doesNotMatch(plain, /usually|Typical/); // under five shops there's no typical price to draw
  const says = async (...days) => { const p = await view(days); return [p.includes('class="trend"'), /Price history<\/h2><p class="mut">([^<]*)</.exec(p)?.[1]]; }, on = n => new Date((today() - n) * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}), soon = ' The chart appears here once there are 14 days to draw.';
  deepEqual(await says([day(0), 100, 'Shop A', null, 1]), [false, `We started tracking this on ${on(0)}, when the lowest price was $100.${soon}`]);
  deepEqual(await says([day(12), 100, 'Shop A', null, 1]), [false, `The lowest price has been $100 every day since ${on(12)}.${soon}`], 'thirteen days');
  deepEqual(await says([day(12), 100, 'Shop A', null, 1], [day(5)], [day(3), 90, 'Shop A', null, 1]), [false, `The lowest price has been between $90 and $100 since ${on(12)}, on the days it was in stock.${soon}`]);
  deepEqual(await says([day(13), 100, 'Shop A', null, 1]), [true, undefined], 'fourteen');
  match(await view(undefined), /class="trend"/); // before the record began there's still the short history
  files.delete('product/kept.json');
});
test('a shop’s words can’t become part of the page', async () => {
  for (const path of ['/product/delta-reign-booster-box-english', '/product/' + record(files).names[[...Object.keys(record(files).names)].find(k => k.startsWith('https://'))], '/type/collection-boxes']) {
    const p = await open(path), text = p.body.replace(shell.split('<!-- head -->')[0], '');
    equal(p.status, 200, path);
    doesNotMatch(p.main, /<img src=x|<script/);
    const scripts = s => [...s.matchAll(/<script(?: type="([^"]*)")?/g)].map(m => m[1] || 'code').sort(), usual = scripts(shell).filter(type => type !== 'application/ld+json'); // Home's facts are its own
    deepEqual(scripts(p.body), [...usual, 'application/json', ...Array(path.startsWith('/type') || p.head.includes('"Product"') ? path.startsWith('/type') ? 1 : 2 : 1).fill('application/ld+json')].sort(), path);
    for (const [, facts] of p.head.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)) { doesNotMatch(facts, /</); ok(JSON.parse(facts)['@type'], path); }
    for (const tag of p.main.match(/<[^>]*>/g)) doesNotMatch(tag, /\s(on\w+|style)=/); // the security policy would refuse these
    ok(/&#60;img src=x/i.test(text), path); // names have their capitals put right
    const first = JSON.parse(/<script type="application\/json" id="first">([^<]*)<\/script>/.exec(p.body)[1]); ok((first.items || first.products).length);
  }
});
test('the page about PokePrice says who runs it, and only the browser says where to write', async () => {
  const {status, main, body} = await open('/about');
  equal(status, 200); match(main, /<h1 tabindex="-1">About PokePrice<\/h1>/); match(main, /isn’t affiliated with/); doesNotMatch(main, /PokePrice is run by|mailto|undefined/, 'the settings are empty here');
  equal(hidden(await open('/about')), false); match(body, /<a href="\/about">About PokePrice<\/a>/);
  const here = html(aboutView({by: 'Someone', contact: 'someone@example.com'})), first = html(aboutView({by: 'Someone', contact: 'someone@example.com', still: true}));
  match(here, /PokePrice is run by Someone\./); match(here, /href="mailto:someone@example\.com"/); match(first, /run by Someone/); doesNotMatch(first, /someone@/);
  equal((await open('/about/more')).status, 404);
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
  match(next.main, /Nothing from this set is in stock, so here’s a pre-order\..*Flowing Fists Booster Box.*Pre-order/); // nobody has it in stock yet, so its page shows what's on pre-order
  doesNotMatch(set.main + shop.main, /Nothing (that|from)/);
  for (const [path, p] of Object.entries({set, shop, next, type: await open('/type/booster-boxes')})) {
    const [, ...bays] = p.main.split('<article class="bay');
    ok(bays.length, path);
    for (const b of bays) match(b, /<div class="bay-info"><a href="\/product\/[a-z0-9-]+"><h3>[^<]+<\/h3>/, path + ': each product’s name opens its page');
  }
  for (const link of ['/type/booster-boxes', '/set/delta-reign', '/set/flowing-fists']) ok(all.main.includes(`href="${link}"`), link);
});
test('the shops page lists every shop, and says in plain words why some have no prices', async () => {
  const items = [listing({store: 'Shop A'}), listing({store: 'Shop C', status: 'preorder'}), loose('Old tin', {store: 'Shop B', status: 'sold'})], data = world(items), was = files.get('shops.json');
  data.checked = Date.parse('2027-01-13T03:00Z') / 1000;
  Object.assign(data.stores['Shop C'], {last_ok: data.checked - 3600, error: 'couldn\'t be reached'}); // a shop that doesn't answer keeps its last prices
  Object.assign(data.stores['Shop B'], {ok: false, last_ok: data.checked - 86400});
  const AWAY = 'Turn away automatic checks', NO_LIST = 'No product list we can find', NO_ANSWER = 'Website didn’t answer or gave an error', UNREAD = 'A product list we can’t read';
  const why = {'blocks automatic checks (403)': ['turns away', AWAY], 'answered with error 401': ['turns away', AWAY], 'asked us to slow down (429)': ['slow down', 'Asked us to slow down'], 'answered with error 404': ['can’t find a product list', NO_LIST], 'has no public product list': ['can’t find a product list', NO_LIST], 'answered with error 418': ['answered with an error', NO_ANSWER],
    'answered with error 503': ['answered with an error', NO_ANSWER], 'couldn\'t be reached': ['didn’t answer', NO_ANSWER], 'took too long to read': ['too long', NO_ANSWER], 'asks not to be checked automatically': ['so we don’t', 'Ask not to be checked, so we don’t'], 'no Pokémon products found': ['no Pokémon products there', 'No Pokémon or sealed products found'], 'its product list is empty': ['list is empty', NO_LIST],
    'prices are in USD, not Australian dollars': ['aren’t in Australian dollars', 'Prices aren’t in Australian dollars'], 'sent too much to read': ['can’t read', UNREAD], 'its feed has no title column': ['can’t read', UNREAD], [NASTY]: ['can’t read', UNREAD]};
  Object.keys(why).forEach((error, n) => { data.stores[`Quiet shop ${n}`] = {ok: false, id: `quiet-${n}`, error}; });
  data.stores['New shop'] = {id: 'new-shop'};
  const made = split({data, sites: {'quiet-0': 'https://quiet.example/'}});
  files.set('shops.json', made.get('shops.json')); files.set('shop/late.json', made.get('shop/shop-c.json')); files.set('shop/quiet.json', JSON.stringify({...json(made, 'shop/shop-a.json'), shop: json(made, 'shops.json').shops.find(s => s.id === 'quiet-0')}));
  try {
    const p = await open('/shops'), words = s => s.replace(/<span class="hide">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '|').replace(/\|+/g, '|'), within = part => new RegExp(`<${part}">(.*?)</${part.split(' ')[0]}>`).exec(p.main)[1];
    deepEqual([p.status, hidden(p), asked.length], [200, false, 1]);
    match(p.head, /<title>Shops we check \| PokePrice<\/title>[^]*<link rel="canonical" href="https:\/\/pokeprice\.org\/shops">/);
    match(p.main, /<p>3 shops with prices, and 1 listing in stock between them\.<\/p><p class="sm"><time[^>]*>Prices checked at /);
    deepEqual(within('ul class="shop-wall').split('</li>').slice(0, -1).map(words), ['|SA|Shop A|1 in stock|', '|SC|Shop C|1 on pre-order|We couldn’t check it last time. |Prices from 1:00 pm.|', '|SB|Shop B|Everything is sold out|We couldn’t check it last time. |Prices from 12 January.|'], 'the ones with something in stock first');
    match(p.main, /<li><a href="\/shop\/shop-a"><b class="display stock-low" aria-hidden="true">SA<\/b>/);
    equal(within('ul class="shop-wall').match(/<li class="bare">/g).length, 2, 'the ones with nothing in stock aren’t filled in');
    const groups = Object.fromEntries(within('section class="wide band without').split('<h3>').slice(1).map(g => words(g).split('|').filter(Boolean)).map(([title, ...shops]) => [title, shops]));
    deepEqual(Object.keys(groups), [AWAY, 'Ask not to be checked, so we don’t', 'No Pokémon or sealed products found', NO_LIST, NO_ANSWER, 'Asked us to slow down', 'Prices aren’t in Australian dollars', UNREAD, 'Not checked yet']);
    Object.entries(why).forEach(([error, [says, title]], n) => { ok(whyNot({ok: false, error}).includes(says), error); ok(groups[title].includes(`Quiet shop ${n}`), error); });
    ok(groups['Not checked yet'].includes('New shop')); equal(whyNot({ok: true}), 'It has no sealed products right now'); equal(whyNot({}), 'We haven’t checked it yet');
    match(p.main, /<h2>19 shops without prices<\/h2>/);
    match(p.main, /<a href="https:\/\/quiet\.example\/" target="_blank" rel="noopener" data-shop="">Quiet shop 0</);
    match(p.main, /<div class="space shop-find" aria-hidden="true"><span class="in">Find a shop<\/span><div><span class="chip" aria-pressed="true">Most in stock<\/span>.*Has pre-orders/, 'the place of the search, which needs a script');
    doesNotMatch(p.main, /40[134]|418|429|503|<img|<button/); // no codes, and nothing a shop said
    match((await open('/shop/late')).main, /<strong>1 on pre-order<\/strong>.*We couldn’t check it last time/);
    match((await open('/shop/quiet')).main, /No prices from this shop right now\. Its website turns away automatic checks\..*Visit the shop/);
    files.delete('shops.json');
    match((await open('/shops')).main, /Loading prices/); // before the first check with the new split.mjs, the browser makes the list
    equal((await open('/shops/x')).status, 404);
  } finally { files.set('shops.json', was); files.delete('shop/late.json'); files.delete('shop/quiet.json'); }
});
test('the ten shops with the most in stock are drawn to scale, each with its number', () => {
  const shop = k => ({name: 'Shop ' + String.fromCharCode(65 + k), id: 'shop-' + k, in: k * 25, listed: 0, pre: 0, all: k * 25 + 1}), view = n => html(shopsView(Array.from({length: n}, (_, k) => shop(k)), {checked: () => 'Prices checked just now', when: () => ''})), page = view(12);
  const bars = [...page.matchAll(/<rect width="([\d.]+)%" height="100%"><\/rect><text x="([\d.]+)%"[^>]*>(\d+)<\/text><\/svg><span class="hide"> (\d+) in stock</g)].map(m => m.slice(1).map(Number));
  deepEqual(bars.map(b => b[2]), [275, 250, 225, 200, 175, 150, 125, 100, 75, 50]);
  ok(bars.every(([width, x, n, said]) => Math.abs(width - n / 2.75) < .06 && x === width && said === n));
  match(page, /12 shops with prices, and 1,650 listings in stock between them\. These ten have the fullest shelves\./);
  deepEqual(['high', 'mid', 'low', 'none'].map(step => page.split('shop-wall')[1].split(`display stock-${step}"`).length - 1), [8, 3, 0, 1]);
  match(view(4), /in stock between them\. These have the fullest shelves\.<\/p>.*<ol>/);
  doesNotMatch(view(3), /fullest|<ol>|without prices/, 'two aren’t worth drawing');
});
test('shops are sorted and found the way someone looking for one would', () => {
  const shop = (name, now, pre = 0, listed = 0) => ({name, in: now, pre, listed, all: now + pre + listed}), list = [shop('ACE', 5), shop('Card Bot', 0), shop('EB Games', 0, 0, 9), shop('GD Games', 20, 2), shop('PokeBox', 20, 7), shop('PokéPlatinum', 20), shop('The Card Spot', 0, 1), shop('Kastle Cards & Games', 3)], order = (...a) => sortShops(list, ...a).map(s => s.name).join();
  equal(order('stock'), 'PokeBox,GD Games,PokéPlatinum,ACE,Kastle Cards & Games,EB Games,The Card Spot,Card Bot'); equal(order(), order('stock'));
  equal(order('name'), list.map(s => s.name).join());
  equal(order('pre'), 'PokeBox,GD Games,The Card Spot,PokéPlatinum,ACE,Kastle Cards & Games,EB Games,Card Bot');
  equal(list[0].name, 'ACE', 'the list it was given stays as it was');
  const find = q => findShops(list, q).map(s => s.name).join();
  for (const [q, names] of [['card', 'Card Bot,The Card Spot,Kastle Cards & Games'], ['cards', 'Kastle Cards & Games'], ['Poke Box', 'PokeBox'], ['pokeplatinum', 'PokéPlatinum'], ['PLATINUM', 'PokéPlatinum'], ['games eb', 'EB Games'], ['gdgames', 'GD Games'], ['cards and games', 'Kastle Cards & Games'], ['zzz', ''], ['  !! ', list.map(s => s.name).join()]]) equal(find(q), names, q);
  deepEqual([0, 1, 19, 20, 99, 100, 469].map(stockStep), ['none', 'low', 'low', 'mid', 'mid', 'high', 'high']);
});
test('a shop’s block has its letters, and one without prices says why and leads to its own website', () => {
  const wall = (name, more) => html([shopWall([{name, id: 'x', site: 'https://x.example/', in: 5, listed: 0, pre: 0, all: 5, ...more}], () => 'yesterday')]);
  for (const [name, two] of [['The Card Spot', 'CS'], ['PokeBox', 'PO'], ['X-Playground', 'XP'], ['88 Games Arena', '8G'], ['Kastle Cards & Games', 'KC'], ['PokéPlatinum', 'PO'], ['É', 'É'], ['&!', '&#38;!']]) match(wall(name), new RegExp(`aria-hidden="true">${two}</b>`), name);
  const quiet = {in: 0, all: 0, error: 'blocks automatic checks (403)'};
  match(wall('EB Games', quiet), /<li class="bare"><a href="https:\/\/x\.example\/" target="_blank" rel="noopener" data-shop=""><b class="display stock-none".*<strong>EB Games<\/strong><p class="mut sm">Its website turns away automatic checks\.<\/p><span class="hide"> \(opens in a new tab\)/);
  doesNotMatch(wall('EB Games', {...quiet, site: undefined}), /<a /);
  match(wall('Late', {ok: false}), /<a href="\/shop\/x">.*5 in stock<\/p><p class="warn sm">We couldn’t check it last time\. <span>Prices from yesterday\.<\/span><\/p>/);
});
test('the release calendar can be read before any script runs', async () => {
  const was = files.get('releases.json'), show = async (items, dates, change = x => x) => { files.set('releases.json', change(dated(items, dates).get('releases.json'))); return open('/releases'); };
  const plain = p => p.main.replace(/<span class="hide">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '|').replace(/\|\s*(?=\|)/g, '').replace(/\| | \|/g, '|');
  try {
    const p = await show(COMING), text = plain(p), written = n => new Date((today() + n) * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}), week = n => new Date((today() + n) * 864e5).toLocaleDateString('en-AU', {weekday: 'long', timeZone: 'UTC'});
    const row = (name, n, left) => `|${name}|${written(n).replace(' ', '|')}|${week(n)}, ${left}|`;
    deepEqual([p.status, hidden(p), asked.length, p.body.match(/<h1/g).length], [200, false, 1, 1]);
    match(p.head, /<title>Pokémon TCG release dates in Australia \| PokePrice<\/title>[^]*<link rel="canonical" href="https:\/\/pokeprice\.org\/releases">/);
    for (const words of [`${row('Valentine’s Box', 1, 'tomorrow')}Pre-orders at Shop A|$|75|Watch|Date from|Pokémon’s US site|`, `${row('Flowing Fists', 37, 'in 37 days')}Pre-orders at Shop A and Shop B|Booster Box|2 shops|from|$285|Tin|Shop B|$30|Shop A|1 product|Shop B|2 products|`,
      '|No pre-orders right now for Elite Trainer Boxes.|Some shops start earlier.|See all 2 on pre-order|Email me when more open|Date from|Pokémon’s Australian site|', `${row('Later Set', 60, 'in 60 days')}No shop we check lists it yet.|Email me when pre-orders open|Date from|`, `|Out now|The number is how many shops have it in stock.|Delta Reign|${new Date((today() - 3) * 864e5).toUTCString().slice(5, 16).replace(/^0/, '')}|1|`]) ok(text.includes(words), words + '\n' + text);
    for (const link of ['/set/flowing-fists', '/product/flowing-fists-tin-english', '/product/valentines-box-english', '/browse?set=Flowing+Fists&#38;lang=English&#38;stock=preorder', '/browse?set=Flowing+Fists&#38;store=Shop+B&#38;lang=English&#38;stock=preorder', AU]) ok(p.main.includes(`href="${link}"`), link);
    // hearing about it needs a script and an account, so the page only keeps the button's place. Nothing is folded away for two shops
    doesNotMatch(p.main, /<button|<details/);
    equal(p.main.match(/<span class="b q hold" aria-hidden="true">/g).length, 3);
    match(p.main, /<span class="hide">Flowing Fists<\/span> Booster Box/); // in full when it's read out
    for (const [type, name] of [['collection', 'valentines-box-english'], ['box', '../set/flowing-fists']]) ok(p.main.includes(`<a class="release-pic type-${type}" href="${new URL('/product/' + name, 'https://x.y').pathname}" tabindex="-1" aria-hidden="true"><span class="disc"><img`), type);
    equal(p.main.match(/release-pic/g).length, 2, 'no picture without a product');
    const four = plain(await show(['A', 'B', 'C', 'D'].map((s, n) => fists('Booster Box', 'Shop ' + s, 299 + n))));
    ok(four.includes('|Pre-orders at 4 shops|Booster Box|4 shops|from|$299|Show|Hide|the 4 shops with pre-orders|Shop A|1 product|'), four);
    doesNotMatch((await open('/releases')).main, /<details[^>]* open/);
    match(plain(await show([heart(), heart({store: 'Shop B', price: 70})])), /\|Pre-orders at (Shop A and Shop B|Shop B and Shop A)\|from\|\$\|70\|/);
    match(plain(await show([heart({status: 'sold'})])), /\|No pre-orders are open right now\. 1 shop lists it\.\|Email me when pre-orders open\|/);
    match(plain(await show(COMING, DATES, text => text.replaceAll(on(37), on(0)))), /\|Out now\|[^|]*\|Flowing Fists\|[^|]*\|, on pre-order at 2 shops\|0\|/); // it came out since the last check
    const none = await show(COMING, DATES.slice(-1));
    match(plain(none), /No new dates right now/);
    doesNotMatch(none.main, /month-grid|release-row/);
    doesNotMatch((await show([fists('Booster Box', NASTY, 5)])).main, /<img src=x|<script/);
    files.delete('releases.json');
    match((await open('/releases')).main, /Loading prices/); // until the first check with the new split.mjs, the browser makes the list
    equal((await open('/releases/x')).status, 404);
  } finally { files.set('releases.json', was); }
});
test('the months start on a Monday, and show what comes out and when prerelease events start', async () => {
  const at = n => new Date((today() + n) * 864e5), month = n => on(n).slice(0, 7), list = [release('Out', -2), release('One', 10, {prerelease: on(-1)}), release('Also', 10), release('Two', 50, {prerelease: on(47)}), release('Three', 100), release('Four', 150)];
  const months = releaseMonths(list);
  deepEqual(months.map(m => new Date(m.first * 864e5).toISOString().slice(0, 10)), [...new Set([10, 47, 50, 100, 150].map(month))].slice(0, 3).map(m => m + '-01'), 'three at most, and none with nothing to come');
  for (const m of months) {
    const first = new Date(m.first * 864e5), year = first.getUTCFullYear(), n = first.getUTCMonth();
    deepEqual([m.skip, m.days.length], [['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(first.toLocaleDateString('en-AU', {weekday: 'short', timeZone: 'UTC'}).slice(0, 3)), new Date(Date.UTC(year, n + 1, 0)).getUTCDate()], first.toISOString());
    for (const [i, d] of m.days.entries()) deepEqual([d.day, d.out.map(r => r.name), d.early.map(r => r.name)], [m.first + i, list.filter(r => dayOf(r.date) === d.day).map(r => r.name), list.filter(r => r.prerelease && dayOf(r.prerelease) === d.day).map(r => r.name)]);
  }
  deepEqual([releaseMonths(list.slice(0, 1)), releaseMonths([])], [[], []], 'nothing to come');
  for (const [year, days] of [[2096, 29], [2097, 28]]) equal(releaseMonths([{name: 'x', date: year + '-02-10'}])[0].days.length, days, 'February ' + year);
  const seen = html(releasesView(releaseList({releases: list}, new Map()), {checked: () => 'Prices checked'})), says = n => `${at(n).getUTCDate()}<span class="hide"> ${at(n).toLocaleDateString('en-AU', {month: 'long', timeZone: 'UTC'})}, `;
  ok(seen.includes(`<div class="comes"><span>${says(10)}Also and One</span></span></div>`) || seen.includes(`<div class="comes"><span>${says(10)}One and Also</span></span></div>`), 'two on one day, and nobody lists them yet');
  ok(seen.includes(`<div class="early">${says(47)}Two prerelease events start</span></div>`));
  match(seen, new RegExp(`The dark square on ${at(47).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', timeZone: 'UTC'})} is when Two prerelease events start\\.`));
  equal(seen.includes('One prerelease events started'), month(-1) === month(10), 'once they have begun');
  equal(seen.match(/<div aria-hidden="true">\d+<\/div>/g).length + seen.match(/class="(comes|early)"/g).length, months.reduce((n, m) => n + m.days.length, 0), 'the empty days aren’t read out');
  doesNotMatch(seen, /style=|<button/);
  // a link only when one thing comes out that day and there's a page for it
  const day10 = items => html(releasesView(json(dated(items, [release('Flowing Fists', 10), {...BOX, date: on(10)}]), 'releases.json').releases, {checked: () => ''}));
  match(day10([fists('Booster Box', 'Shop A', 299), heart()]), /<div class="comes"><span>\d+<span class="hide">[^<]*<\/span><\/span>(<span class="disc"><img[^>]*><\/span>){2}<\/div>/);
  match(html(releasesView(json(dated([heart()], [BOX]), 'releases.json').releases, {checked: () => ''})), /<a class="comes" href="\/product\/valentines-box-english"><span>\d+<span class="hide"> [A-Z][a-z]+, Valentine’s Box<\/span><\/span><span class="disc"><img[^>]*><\/span><\/a>/);
});
test('part-way through a month, what has already come out stays marked', () => {
  const list = [['Early Bird', '2027-01-15'], ['Later Set', '2027-01-29'], ['Flowing Fists', '2027-02-06', '2027-01-18']].map(([name, date, prerelease]) => ({...release(name, 0), date, prerelease}));
  const seen = now => { mock.timers.enable({apis: ['Date'], now: Date.parse(now)}); try { return html(releasesView(releaseList({releases: list}, new Map()), {checked: () => ''})); } finally { mock.timers.reset(); } };
  const before = seen('2027-01-10T02:00Z'), after = seen('2027-01-20T02:00Z'), last = seen('2027-01-31T02:00Z');
  for (const page of [before, after]) for (const day of ['15<span class="hide"> January, Early Bird', '29<span class="hide"> January, Later Set', '6<span class="hide"> February, Flowing Fists']) ok(page.includes(`<div class="comes"><span>${day}</span></span></div>`), day);
  match(before, /<div class="early">18<span class="hide"> January, Flowing Fists prerelease events start<\/span><\/div>.*The dark square on 18 January is when Flowing Fists prerelease events start\./);
  match(after, /<div class="early">18<span class="hide"> January, Flowing Fists prerelease events started<\/span><\/div>.*The dark square on 18 January is when Flowing Fists prerelease events started\./);
  deepEqual([before, after, last].map(page => page.match(/<h2>[A-Z][a-z]+ 2027<\/h2>/g).join()), ['<h2>January 2027</h2>,<h2>February 2027</h2>', '<h2>January 2027</h2>,<h2>February 2027</h2>', '<h2>February 2027</h2>'], 'a month goes when nothing more comes out in it');
  doesNotMatch(last, /class="early"|class="dark-day"/);
  deepEqual([before, after, last].map(page => page.match(/release-row/g).length), [3, 2, 1]);
  match(before, /<time datetime="2027-01-15"><span class="display">15<\/span> January 2027<\/time><p>Friday, in 5 days<\/p>/);
  list.splice(0, 3, {...release('Late Set', 0), date: '2027-03-02', prerelease: '2027-02-27'}); // its prerelease events have a month to themselves
  const months = page => page.match(/<h2>[A-Z][a-z]+ 2027<\/h2>/g).map(m => m.slice(4, -10)).join(), alone = seen('2027-01-31T02:00Z'), that = seen('2027-02-27T02:00Z'), next = seen('2027-02-28T02:00Z');
  deepEqual([alone, that, next].map(months), ['February,March', 'February,March', 'March']);
  for (const page of [alone, that]) match(page, /<div class="early">27<span class="hide"> February, Late Set prerelease events start<\/span><\/div>.*The dark square on 27 February is when Late Set prerelease events start\./);
  doesNotMatch(next, /class="early"|class="dark-day"/);
});
test('a date reads the same as the browser would write it', () => {
  for (let d = 0; d < 40000; d += 37) for (const year of [false, true]) equal(day(d, year), new Date(d * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', timeZone: 'UTC', ...(year ? {year: 'numeric'} : {})}));
});
test('white words can be read on every set’s colour', () => {
  const light = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const names = JSON.parse(readFileSync(new URL('../releases.json', import.meta.url), 'utf8')).map(r => r.name), colours = [...names, 'Surging Sparks', 'Some Other Set', undefined].map(setColour);
  for (const [i, c] of colours.entries()) ok(1.05 / (light(c) + .05) >= 4.5, `${names[i]} ${c}`);
  ok(new Set(colours).size > 12);
});
test('a set and a product that are still to come say when', async () => {
  const made = dated(COMING), at = {'set/soon.json': 'set/flowing-fists.json', 'set/out.json': 'set/delta-reign.json', 'product/soon.json': 'product/flowing-fists-tin-english.json', 'product/own.json': 'product/valentines-box-english.json', 'product/out.json': 'product/delta-reign-booster-box-english.json'};
  for (const [to, from] of Object.entries(at)) files.set(to, made.get(from));
  try {
    const [set, old, tin, own, out] = await Promise.all(['set/soon', 'set/out', 'product/soon', 'product/own', 'product/out'].map(async p => (await open('/' + p)).main));
    match(set, /<h1[^>]*>Flowing Fists<\/h1><p>Comes out on <time datetime="[^"]*">[A-Z][a-z]+day \d+ [^<]* 20\d\d<\/time>, in 37 days\. Pre-orders at 3 shops\.<\/p><div class="row"><a class="see" href="\/releases">See the release calendar<\/a><span class="b q hold" aria-hidden="true">.*?Email me when more open<\/span>/);
    match(old, /<h1[^>]*>Delta Reign<\/h1><p>Out since <time[^>]*>[^<]*<\/time>\. In stock at 1 shop\.<\/p><\/div>/);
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
    match(old.main, /\$300/);
    const none = await open(path);
    deepEqual([none.status, /Loading prices/.test(none.main), hidden(none)], [503, true, true]);
    equal((await open('/sitemap.xml')).status, 503);
  } finally { down = false; }
});
test('a page is sent packed to every browser that can open it, and plain to the rest', async () => {
  const how = async (accept, path = '/browse') => { const {headers} = await open(path, {headers: accept === undefined ? {} : {'Accept-Encoding': accept}}); return [headers.get('content-encoding'), headers.get('vary')]; };
  for (const accept of ['gzip, deflate, br, zstd', 'gzip', 'br;q=1.0, gzip;q=0.8']) for (const path of ['/browse', '/product/delta-reign-booster-box-english', '/zzz']) deepEqual(await how(accept, path), ['gzip', 'Accept-Encoding'], accept + path);
  for (const accept of [undefined, 'identity', 'br', 'gzip;q=0', 'gzip; q=0.0, br']) deepEqual(await how(accept), [null, 'Accept-Encoding'], accept);
  deepEqual((await how('gzip', '/product/old-name'))[0], null, 'there’s nothing in a move to another address to pack');
  // what Cloudflare says the browser sent comes before the header it may have changed
  const asks = (cf, accept) => worker.fetch(Object.assign(new Request('https://pokeprice.org/zzz', {headers: {'Accept-Encoding': accept}}), {cf}), {ASSETS: {fetch: async () => new Response(shell)}}, {waitUntil() {}}).then(r => r.headers.get('content-encoding'));
  deepEqual([await asks({clientAcceptEncoding: 'identity'}, 'gzip, br'), await asks({clientAcceptEncoding: 'gzip'}, 'br'), await asks({}, 'gzip')], [null, 'gzip', 'gzip']);
});
test('every answer carries the security headers, and pages stay as they were made', async () => {
  for (const path of ['/product/delta-reign-booster-box-english', '/zzz', '/product/old-name', '/sitemap.xml']) { const {headers} = await open(path); equal(headers.get('content-security-policy').endsWith("; frame-ancestors 'none'"), true, path); equal(headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains'); equal(headers.get('x-content-type-options'), 'nosniff', path); }
  const p = await open('/browse');
  match(p.headers.get('cache-control'), /no-transform/);
  match(p.head, /default-src 'none'; script-src 'self'/);
  // the header has every rule the page has, and one more that only works in a header
  const rules = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(p.head)[1], full = `${rules}; frame-ancestors 'none'`, files = readFileSync(new URL('../.site/_headers', import.meta.url), 'utf8');
  for (const path of ['/browse', '/product/delta-reign-booster-box-english', '/zzz']) equal((await open(path)).headers.get('content-security-policy'), full, path);
  deepEqual(files.match(/Content-Security-Policy: .*/g), ['Content-Security-Policy: ' + full], 'and so do Home and every file, once');
  match(rules, /img-src 'self' https: data:;/);
  match(rules, /connect-src 'self' https:\/\/raw\.githubusercontent\.com https:\/\/abcdefgh\.supabase\.co;/);
  doesNotMatch(full, /http:|\*/);
  equal((await open('/sitemap.xml')).headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'", 'nothing runs in what isn’t a page');
  doesNotMatch(p.head, /unsafe/);
  match((await open('/sitemap.xml')).headers.get('content-type'), /xml/);
  match(readFileSync(new URL('../.site/robots.txt', import.meta.url), 'utf8'), /Sitemap: https:\/\/pokeprice\.org\/sitemap\.xml/);
});

// ---------- the look ----------
test('a price is split into dollars and cents, and screen readers get all of it', () => {
  const cut = n => { const {dollars, cents, full} = splitPrice(n); return [dollars, cents, full]; };
  deepEqual([190, 259.95, 1339, 9789.1, .5].map(cut), [['190', '', '$190'], ['259', '95', '$259.95'], ['1,339', '', '$1,339'], ['9,789', '10', '$9,789.10'], ['0', '50', '$0.50']]);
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
  equal(faces(group(world([listing({store: 'Heaps Good Cards'})]))).box, undefined, 'the buttons need a clean one');
  const g = {type: 'Booster Box', set: 'Delta Reign'};
  for (const image of [undefined, '', 'nowhere', 'javascript:alert(1)', 'data:image/png;base64,AA']) equal(html(photo({...g, image})), `<img alt="" src="${drawing('box', 'Delta Reign')}">`);
  match(html(photo({...g, image: 'https://cdn.shopify.com/a.jpg?v=1'}, 's')), /^<img class="photo" alt="" [^>]*src="https:\/\/cdn\.shopify\.com\/a\.jpg\?v=1&#38;width=200">$/);
});
test('every product is about the same size and in the middle of its circle, however much blank space its photo has', async () => {
  const css = readFileSync(new URL('../docs/style.css', import.meta.url), 'utf8'), {fit, measured, SIZES, STEPS} = await import('../photo-sizes.mjs');
  for (const n of SIZES) ok(css.includes(`.k${n}{--k:${n}}`), `size ${n}`);
  for (let n = -STEPS; n <= STEPS; n++) if (n) for (const way of 'xy') ok(css.includes(`.${way}${n}{--${way}:${n}}`), way + n);
  const where = box => { const [size, x, y] = fit(box).slice(1).split('.').map(Number), [left, top, w, h] = box.map(v => v / 1000 * size); return {w, h, off: [x * 2 - size / 2 + left + w / 2, y * 2 - size / 2 + top + h / 2]}; };
  for (const box of [[0, 0, 1000, 1000], [315, 170, 370, 660], [220, 0, 560, 1000], [0, 180, 1000, 640], [60, 120, 700, 620], [420, 300, 340, 560]]) {
    const {w, h, off} = where(box);
    ok(Math.abs(Math.sqrt(w * h) - 54) < 7 && Math.max(w, h) < 70.5 && Math.hypot(w, h) < 89, `${box}: ${w} by ${h}`);
    ok(off.every(v => Math.abs(v) <= 1), `${box} is ${off} from the middle`);
  }
  equal(fit([400, 400, 20, 20]).split('.')[0], '#253', 'something tiny is never blown up without end');
  equal(fit([0, 0, 300, 300]), `#179.${STEPS}.${STEPS}`, 'and nothing moves further than there are classes for');
  // the record has each photo's address as the shop wrote it
  const at = 'https://cdn.shopify.com/a.jpg?v=1', sizes = {[at]: [330, 220, 300, 600]}, items = [listing(), listing({store: 'Heaps Good Cards', key: 'English|Tin|Delta Reign', type: 'Tin', name: 'Delta Reign Tin'})], files = run(items, {sizes}), box = json(files, 'product/delta-reign-booster-box-english.json').image;
  equal(box, at + fit(sizes[at]));
  deepEqual([json(files, 'set/delta-reign.json').products.find(p => p.type === 'Booster Box').image, [...fromIndex(JSON.parse(gunzipSync(files.get('search.json.gz')))).values()].find(g => g.type === 'Booster Box').image], [box, box]);
  equal(json(files, 'product/delta-reign-tin-english.json').image, at, 'a dark one fills its circle');
  deepEqual([measured(at, {}), measured(at, {[at]: 0}), measured(at, {[at]: -1}), measured(at, {[at]: [0, 0, '9', 'x']}), measured(at, {[at]: [0, 0, 0, 9]}), measured('', sizes), measured(undefined, sizes)], [at, at, at, at, at, '', undefined], 'not measured yet, couldn’t be, damaged numbers, and no photo');
  const g = {type: 'Booster Box', set: 'Delta Reign', image: box}, [, k, x, y] = /#(\d+)\.(-?\d+)\.(-?\d+)$/.exec(box), shown = html(photo(g));
  ok(shown.startsWith(`<img class="photo k${k} x${x} y${y}" alt=""`) && !shown.includes('#1') && !/style=/.test(shown), shown);
  match(shown, /width=800"/); // it's drawn bigger than its circle, so it needs more dots
  match(html(photo({...g, image: at})), /^<img class="photo" .*width=400"/, 'the usual size, in the middle');
  match(html(photo({...g, dark: true})), /^<img class="photo whole" /);
  match(html(tile(...Object.values({g: {...g, name: 'Box', items: [], total: 1}, best: {status: 'in', store: 'Shop A', price: 9}}))), /<span class="disc tile-pic"><img class="photo k/);
});
test('white words can be read on the colour of every kind', () => {
  const css = readFileSync(new URL('../docs/style.css', import.meta.url), 'utf8'), light = hex => hex.match(/../g).map(c => parseInt(c, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const colours = [...css.matchAll(/\.(type-\w+|deep|tone-\d)\{--type:#(\w{6})\}/g)];
  equal(colours.length, 11);
  for (const [, name, hex] of colours) ok(1.05 / (light(hex) + .05) >= 4.5, name);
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
    ok(kinds(all).includes('<a class="on" href="/browse"><span class="face"><span class="disc"><img class="photo" alt="" decoding="async" src="https://x.example/chaos-rising-tin.jpg"></span></span><span>Everything</span></a>'));
    ok(kinds(all).includes('<a class="type-etb" href="/type/elite-trainer-boxes"><span class="face"><span class="disc"><img class="photo" alt="" decoding="async" src="https://x.example/flowing-fists-elite-trainer-box.jpg"></span></span><span>Elite Trainer Box</span></a>'));
    ok(kinds(all).includes('<a class="type-pack" href="/type/booster-packs"><span class="face"><span class="disc"></span></span><span>Booster Pack</span></a>'), 'no photo, so an empty circle, and never a drawing');
    equal(kinds(all).match(/<a /g).length, 7);
    match(kinds(tins), /<a class="type-collection on" href="\/type\/collection-boxes">/);
    equal(kinds(tins).match(/ on"|"on"/g).length, 1);
    files.set('browse.json', JSON.stringify({...json(files, 'browse.json'), faces: undefined}));
    match(kinds(await open('/browse')), /<span class="face"><span class="disc"><\/span><\/span><span>Everything/); // price files from before there were photos in them
  } finally { files.set('browse.json', was); files.delete('type/tins.json'); }
});
test('the last row of a shelf is always full, however many fit across', () => {
  const unlit = (page, across) => (page.match(/class="bay is-unlit [^"]*"/g) || []).filter(c => c.slice(7, -1).split(' ').includes('n' + across)).length;
  for (const across of [2, 3, 4, 5, 6]) {
    for (let n = 1; n <= 13; n++) { const page = html(shelf(Array.from({length: n}, () => h('article', {class: 'bay'})))), extra = unlit(page, across); deepEqual([(n + extra) % across, extra < across], [0, true], `${n} products, ${across} across`); equal(page.match(/<article/g).length, n); }
    equal(unlit(html(darkShelf()), across), 2 * across, 'two rows while the prices load');
  }
  for (const bay of html([darkShelf(), shelf([h('article')]), emptyShelf(1)]).match(/<div class="bay is-unlit[^>]*>/g)) match(bay, /aria-hidden="true"/);
});
test('a shelf can hold something nobody has a price for, or nobody lists', () => {
  const [g] = group(world(sold('Booster Box', 'Delta Reign', [299]))).values(), say = (...a) => html([bay(...a)]);
  const none = say(g, undefined, {from: 'Not listed now at Shop 2'});
  match(none, /<a href="\/product\?id=[^"]*"><h3>Delta Reign Booster Box<\/h3><\/a><span>Not listed now at Shop 2<\/span><\/div>/); doesNotMatch(none, /price-tag|class="st/);
  const gone = say({name: 'An <b>old</b> box', type: 'Tin', lang: 'Japanese'}, undefined, {from: 'No shop we check lists it now'});
  match(gone, /class="bay type-collection"/); match(html(darkShelf('Loading your watchlist…')), /role="status">Loading your watchlist…</); match(html(darkShelf()), />Loading prices…</);
  match(gone, /<div><h3>An &#60;b&#62;old&#60;\/b&#62; box<\/h3><span>Japanese<\/span><\/div><span>No shop/); doesNotMatch(gone, /<a |price-tag/);
});
test('a page keeps the place of its filters, without anything that needs a script', async () => {
  for (const [path, ...chosen] of [['/browse'], ['/type/booster-boxes', 'Booster Box'], ['/shop/shop-a', 'Shop A']]) {
    const {main} = await open(path), place = /<div class="space" aria-hidden="true">([^]*?)<h2/.exec(main)[1];
    for (const words of ['Search', 'Product type', 'Highest price', 'Most shops first', 'Japanese', 'Pre-order', ...chosen]) ok(place.includes(`>${words}<`), `${path} ${words}`);
    match(place, />All<span class="rest"> languages</);
    equal(place.includes('Clear all filters'), chosen.length > 0, 'nothing to clear until something is chosen');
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

// ---------- the product page ----------
const priced = (...items) => [...group({items: items.map(([store, price, status = 'in', title]) => listing({store: 'Shop ' + store, price, status, ...(title ? {title} : {})})), stores: {}}).values()][0], letters = (n, price) => Array.from({length: n}, (_, k) => [k + 1, price(k)]);
test('the slider covers the prices, in steps that suit them, and stays away when it would say nothing', () => {
  deepEqual([[190, 199.95, 235, 249, 314], [289, 300, 310, 320, 480], [7.7, 8, 9, 10, 12.95], [85, 90, 95, 100, 140], [20, 21, 25, 26, 29]].map(limitRange), [{min: 190, max: 315, step: 5}, {min: 280, max: 480, step: 5}, {min: 7.5, max: 13, step: .5}, {min: 85, max: 140, step: 5}, {min: 20, max: 29, step: .5}].map((r, n) => n === 1 ? {min: 285, max: 480, step: 5} : r));
  deepEqual([limitRange([1500, 1700, 1800, 1900, 2300]).step, limitRange([10, 20, 30, 40, 60]).step], [10, 1]);
  deepEqual([[10, 20, 30, 40], [], [10, 10, 10, 10, 10], [10, 10.5, 10.2, 10, 10.9]].map(limitRange), [null, null, null, null], 'under five prices, or all about the same');
  equal(shopsWithin([{price: 10}, {price: 10.01}, {price: Infinity}], 10).length, 1);
});
test('the slider starts at the typical price with at least five shops, and a few far dearer prices aren’t drawn', () => {
  const look = (...items) => { const r = priceLimits(priced(...items)); return r && [r.min, r.max, r.step, r.start, r.far]; };
  deepEqual(look(...letters(9, k => 100 + k * 10)), [100, 180, 5, 140, 0], 'the middle one of nine');
  deepEqual(look(...letters(5, k => 100 + k * 10)), [100, 140, 1, 140, 0], 'the middle one of five has two over it, so it goes up until all five fit');
  deepEqual(look(...letters(9, k => 100 + k * 10), ['X', 900], ['Y', 950, 'listed']), [100, 180, 5, 145, 2]);
  deepEqual(look(...letters(6, k => 100 + k * 10), ...['W', 'X', 'Y'].map(s => [s, 900])), [100, 900, 10, 140, 0], 'a third of them isn’t a few');
  deepEqual(look(...letters(6, k => 100 + k * 10).map(i => [...i, 'preorder'])), [100, 150, 1, 150, 0], 'without a typical price it starts with every shop');
  equal(look(...letters(4, k => 100 + k * 10), ['X', 200, 'sold'], ['Y', null, 'listed']), null, 'what’s sold out or has no price doesn’t count');
  const bars = (...items) => priceLimits(priced(...items)).bars.map(b => [b.at, b.shops]);
  deepEqual(bars(['A', 100], ['A', 99.5], ['B', 99.95], ['C', 120.01], ['D', 130], ['E', 150]), [[100, 2], [121, 1], [130, 1], [150, 1]], 'a shop counts once in each bar, and a bar never stands under its price');
  for (const n of [5, 8, 13, 30]) { const g = priced(...letters(n, k => 40 + (k * 37 % 50) + k % 3 * .95)), r = priceLimits(g); equal(r.bars.filter(b => b.at <= r.start).length > 0, true); ok(r.start >= r.min && r.start <= r.max && g.items.filter(i => i.price <= r.start).length >= 5, String(n)); }
});
test('at every position the slider’s words, its bars and the list say the same', () => {
  const g = priced(...letters(16, k => 100 + k * 7.95), [3, 131.5, 'listed'], ...['P', 'Q'].map((s, k) => [s, 105 + k * 50, 'preorder']), ['X', 700], ['Y', null, 'listed'], ['Z', 90, 'sold']), r = priceLimits(g), live = g.items.filter(i => i.status !== 'sold'), shops = l => new Set(l.map(i => i.store)).size;
  const text = s => s.replace(/<[^>]*>/g, '');
  for (let limit = r.min; limit <= r.max; limit += r.step) for (const all of [false, true]) {
    const page = html(productView(g, {still: true, checked: () => 'Prices', open: {limit, all}})), near = limit === r.max ? live : live.filter(i => i.price <= limit), at = `$${limit}${all ? ', all' : ''}`, list = page.split('Compare shops')[1].split('<details')[0];
    equal(text(/class="limit-band[^>]*>.*?<h2>(.*?)<noscript>/.exec(page)[1]), `${shops(near)} shop${shops(near) === 1 ? '' : 's'} at ${limit === r.max ? 'any price' : `$${limit} or less`}`, at);
    const parts = list.split('<section').slice(1), order = ['in', 'listed', 'preorder'], shown = []; let left = all ? Infinity : 12;
    parts.forEach((part, n) => {
      const fits = near.filter(i => i.status === order[n]), mine = live.filter(i => i.status === order[n]), rows = part.match(/<li[^]*?<\/li>/g), seen = rows.filter(row => !row.startsWith('<li class="later">')), want = fits.slice(0, left);
      left -= want.length;
      deepEqual(seen.map(row => /<h4>([^<]*)<\/h4>/.exec(row)[1]), want.map(i => i.store), at);
      equal(rows.length, mine.length, 'the rest are there for people without JavaScript');
      equal(part.startsWith(' class="later"'), !want.length, at);
      equal(text(/<h3 class="part">(.*?)<\/h3>/.exec(part)[1]).replace(/^(In stock|Check with shop|Pre-order)/, ''), `${fits.length < mine.length ? `${shops(fits)} of ` : ''}${shops(mine)} shop${shops(mine) === 1 ? '' : 's'}${mine.length > 1 ? ', cheapest first' : ''}`, at);
    });
    const lines = [...page.matchAll(/<line x1="([\d.]+)%"[^>]*class="(near|over)"/g)].map(m => [r.min + m[1] / 100 * (r.max - r.min), m[2]]);
    equal(lines.length, r.bars.length);
    for (const [price, is] of lines) equal(is, limit === r.max || price <= limit + .02 ? 'near' : 'over', `${price} at ${at}`);
    const far = live.length - near.length;
    equal(/Show (\d+) dearer/.exec(list)?.[1], far ? String(far) : undefined, at);
    equal(/Show all (\d+)/.exec(list)?.[1], near.length > 12 && !all ? String(near.length) : undefined, at);
  }
});
test('without JavaScript there’s no slider to move, and the heading and the list have every shop', async () => {
  const page = html(productView(priced(...letters(16, k => 100 + k * 10)), {still: true, checked: () => 'Prices'}));
  match(page, /<h2><span class="js">\d+ shops at \$\d+ or less<\/span><noscript>16 shops from \$100<\/noscript><\/h2>/);
  match(page, /<input type="range"[^>]* disabled=""/);
  for (const place of page.match(/<(?:span|div|p)[^>]*\bhold\b[^>]*>/g)) match(place, /aria-hidden="true"|class="mut sm tell hold"/, 'an empty place isn’t read out');
  match(page, /^<div class="wide item still">/);
  doesNotMatch(html(productView(priced(['A', 10]), {checked: () => 'Prices'})), /still|hold|noscript|limit-band/, 'the browser’s own page has none of that');
});
test('a listing says what the shop’s title says about it, and no more', () => {
  deepEqual(['Delta Reign Booster Box (Pre-Owned)', 'Tin PREOWNED', 'Box - Pick Up Only', 'Box - PICKUP ONLY!', 'ETB with acrylic case', 'Box + Protector (pickup only)', 'Booster Box', 'Owned by Team Rocket', 'Pick a box', ''].map(t => listingNotes(t).join(', ')),
    ['Pre-owned', 'Pre-owned', 'Pick up only', 'Pick up only', 'Comes in a protector case', 'Pick up only, Comes in a protector case', '', '', '', '']);
  const page = html(productView(priced(['A', 10, 'in', 'Box with protector, pre-owned'], ['B', 12]), {checked: () => 'Prices'}));
  match(page, /Cheapest in stock, at Shop A\.<span class="listing-note"> Pre-owned, comes in a protector case\.<\/span>/);
  equal(page.match(/class="own listing-note">Pre-owned, comes in a protector case</g).length, 1, 'and beside that shop only');
});
test('how good a price is: beside the typical one in every row, and against its own low and high after a month', () => {
  const g = priced(['A', 190], ['B', 200], ['C', 230], ['D', 240], ['E', 250.5]), page = past => html(productView(g, {hist: past, checked: () => 'Prices'}));
  deepEqual([...page([]).matchAll(/<span class="own">((?:<strong class="dn">Cheapest<\/strong>, )?[^<]*typical[^<]*)<\/span>/gi)].map(m => m[1].replace(/<[^>]*>/g, '')), ['Cheapest, $40 under typical', '$30 under typical', 'The typical price', '$10 over typical', '$20.50 over typical']);
  match(page([]), /<p class="saving">\$40 under typical<\/p>/);
  doesNotMatch(html(productView(priced(...'ABCDE'.split('').map(s => [s, 190])), {checked: () => 'Prices'})), /class="saving"/, 'nothing is saved when they all ask the same');
  doesNotMatch(page([[on(-20), 250]]), /class="good"/, 'three weeks say too little');
  match(page([[on(-40), 250], [on(-9), 150], [on(-2), 190]]), /class="here" x1="40\.0%" x2="40\.0%".*40-day low \$150<\/span><strong>In the middle<\/strong><span class="mut">High \$250/);
  match(page([[on(-40), 250], [on(-9), 190]]), /<strong>Lowest in 40 days<\/strong>/);
  match(page([[on(-40), 250], [on(-9), 190]]), /▼ 24%<\/span> since last week, was \$250|About the same as last week/);
});
test('more like this: two from its set, then the same kind of product, all in stock, and never itself', () => {
  const thing = (type, set, shops, more) => [...'ABCDEFGH'].slice(0, shops).map(s => listing({store: 'Shop ' + s, type, set, key: `English|${type}|${set}`, name: `${set} ${type}`, image: `https://x.example/${slug(set + type)}.jpg`, ...more}));
  const items = [thing('Booster Box', 'Delta Reign', 5), thing('Tin', 'Delta Reign', 4), thing('Booster Pack', 'Delta Reign', 3), thing('Blister', 'Delta Reign', 2), thing('Case / multi-buy', 'Delta Reign', 8), thing('Booster Box', 'Flowing Fists', 7), thing('Booster Box', 'Chaos Rising', 6), thing('Booster Box', 'Perfect Order', 8, {status: 'sold'}),
    thing('Booster Box', 'Pitch Black', 8, {key: 'Japanese|Booster Box|Pitch Black', lang: 'Japanese'}), thing('Elite Trainer Box', 'Old One', 2), thing(ACCESSORIES, '', 8, {kind: 'accessory', key: 'binder', name: 'Binder'})].flat();
  const groups = group(world(items)), find = alike(groups), names = key => find(groups.get(key)).map(g => g.name);
  deepEqual(names('English|Booster Box|Delta Reign'), ['Delta Reign Tin', 'Delta Reign Booster Pack', 'Flowing Fists Booster Box', 'Chaos Rising Booster Box']);
  deepEqual(names('English|Booster Box|Perfect Order'), ['Flowing Fists Booster Box', 'Chaos Rising Booster Box', 'Delta Reign Booster Box', 'Pitch Black Booster Box'], 'other languages only fill a gap');
  equal(names('English|Elite Trainer Box|Old One').length, 4);
  deepEqual(names('binder'), []);
  const foot = like => html(productView(groups.get('binder'), {like, checked: () => 'Prices'}));
  doesNotMatch(foot([]) + foot(undefined), /More like this/, 'nothing at all when there are none');
  match(foot(find(groups.get('English|Booster Box|Delta Reign'))), /More like this.*Delta Reign Tin/);
  for (const g of groups.values()) { const list = find(g); equal(new Set([g, ...list]).size, list.length + 1); ok(list.every(x => x.items[0].status === 'in' && x.kind === 'sealed' && x.type !== 'Case / multi-buy')); }
  const made = run(items), file = json(made, 'product/delta-reign-booster-box-english.json');
  deepEqual(file.like.map(g => [g.name, g.total, g.items.length, g.items[0].price, g.slug]), [['Delta Reign Tin', 4, 1, 300, 'delta-reign-tin-english'], ['Delta Reign Booster Pack', 3, 1, 300, 'delta-reign-booster-pack-english'], ['Flowing Fists Booster Box', 7, 1, 300, 'flowing-fists-booster-box-english'], ['Chaos Rising Booster Box', 6, 1, 300, 'chaos-rising-booster-box-english']], 'the page as sent has the same four');
  const page = html(productView(fromFile(file), {still: true, checked: () => 'Prices'})), old = html(productView(fromFile({...file, like: undefined}), {still: true, checked: () => 'Prices'}));
  equal(page.match(/<article class="tile /g).length, 4);
  match(page, /<article class="tile type-collection"><h3><a href="\/product\/delta-reign-tin-english">Delta Reign Tin<\/a><\/h3>.*?<p>In stock at Shop A, best of 4<\/p>/);
  doesNotMatch(old, /More like this|undefined/, 'price files from before there were any');
});

// ---------- home ----------
const sold = (type, set, prices, more) => prices.map((price, k) => listing({store: 'Shop ' + (k + 1), type, set, key: `English|${type}|${set}`, name: `${set} ${type}`, title: `${set} ${type}`, price, image: `https://x.example/${slug(`${set} ${type}`)}.jpg`, ...more}));
const same = (n, price = 100) => Array(n).fill(price), named = list => list.map(g => g.name);
test('the deal on Home is the furthest under typical at ten shops or more, and never one that looks like a mistake', () => {
  const deal = (...lists) => { const d = coverDeal(group(world(lists.flat()))); return d && [d.g.name, d.under]; }, box = (set, low, more, first) => { const l = sold('Booster Box', set, [low, ...same(10)], more); Object.assign(l[0], first); return l; };
  deepEqual(deal(box('A', 80), box('B', 70), box('C', 90)), ['B Booster Box', 30]);
  deepEqual(deal(box('A', 80), box('B', 59)), ['A Booster Box', 20], 'over 40% under is more likely a wrong match');
  deepEqual([deal(box('A', 60)), deal(box('A', 95)), deal(box('A', 95.5))], [['A Booster Box', 40], ['A Booster Box', 5], ['A Booster Box', 0]]);
  deepEqual(deal(sold('Tin', 'A', [70, ...same(8)]), box('B', 90)), ['B Booster Box', 10], 'nine shops are too few');
  for (const [first, why] of [[{title: 'A Booster Box (pre-owned)'}, 'pre-owned'], [{title: 'A Booster Box, pick up only'}, 'pick up only'], [{title: 'A Booster Box (No Shrink)'}, 'without its wrap'], [{title: '[PRE-ORDER] A Booster Box'}, 'says it’s a pre-order'],
    [{url: 'https://shop.example/products/preorder-a-booster-box'}, 'its address says so'], [{store: 'Shop C'}, 'its shop didn’t answer last time']]) deepEqual(deal(box('A', 70, {}, first), box('B', 90)), ['B Booster Box', 10], why);
  deepEqual(deal(box('A', 70, {image: ''}), box('B', 90)), ['B Booster Box', 10], 'no photo');
  deepEqual(deal(box('A', 70, {kind: 'accessory'}), box('B', 90)), ['B Booster Box', 10], 'not sealed');
  deepEqual(deal(box('A', 70, {image: ''}, {store: 'Heaps Good Cards', image: 'https://x.example/dark.jpg'}), box('B', 90)), ['B Booster Box', 10], 'only a dark photo');
  deepEqual(deal(sold('Tin', 'A', same(3)), sold('Tin', 'B', same(12)), sold('Tin', 'C', same(14), {status: 'preorder'}), sold('Tin', 'D', same(15), {status: 'sold'})), ['B Tin', 0], 'on a day without one, it’s what most shops have in stock');
  equal(deal(sold('Tin', 'A', same(3), {status: 'sold'})), null);
  equal(deal([]), null);
});
test('the deal comes with its link to the shop, because the search index has no others', () => {
  const items = [...sold('Tin', 'Delta Reign', same(4)), ...sold('Booster Box', 'Delta Reign', [80, ...same(10)])], index = more => JSON.parse(gunzipSync(run(items.map(i => ({...i, ...more}))).get('search.json.gz')));
  deepEqual(index().deal, {key: 'English|Booster Box|Delta Reign', under: 20, url: items[4].url});
  equal(coverDeal(fromIndex(index())).g.key, index().deal.key);
  equal('deal' in index({status: 'sold'}), false);
});
test('Home’s tiles: the newest set’s booster box, then what most shops have of each kind, each from a set of its own', () => {
  const things = [sold('Booster Box', 'New One', same(2), {status: 'preorder'}), sold('Tin', 'New One', same(8), {status: 'preorder'}), sold('Booster Box', 'A', same(20)), sold('Elite Trainer Box', 'A', same(19)), sold('Case / multi-buy', 'B', same(18)), sold('Elite Trainer Box', 'C', same(12)), sold('Booster Box', 'D', same(11)), sold('Booster Box', 'E', same(10)),
    sold('Booster Pack', 'F', same(5)), sold('Blister', 'G', same(4)), sold('Tin', 'H', same(3)), sold('Booster Bundle', 'I', same(2)), sold('Booster Pack', 'J', same(8), {image: ''}), sold('Booster Pack', 'K', same(8), {image: ''}), listing({store: 'Heaps Good Cards', type: 'Booster Pack', set: 'K', key: 'English|Booster Pack|K', name: 'K Booster Pack'}), sold(ACCESSORIES, 'L', same(20), {kind: 'accessory'}), sold('Elite Trainer Box', 'M', same(6))].flat(), groups = group(world(things));
  deepEqual(named(picks(groups, ['Nobody Has It', 'New One', 'A'])), ['New One Booster Box', 'A Booster Box', 'C Elite Trainer Box', 'F Booster Pack', 'G Blister', 'H Tin', 'D Booster Box', 'M Elite Trainer Box'], 'never a case, an accessory, two shops, or one without a clean photo');
  deepEqual(named(picks(groups, ['New One'], 3)), ['New One Booster Box', 'A Booster Box', 'C Elite Trainer Box']);
  deepEqual(named(picks(groups)).slice(0, 2), ['A Booster Box', 'C Elite Trainer Box'], 'with no list of sets');
  deepEqual(named(picks(group(world(sold('Tin', 'New One', same(4)))), ['New One'])), ['New One Tin'], 'the newest set without a booster box');
  const imported = (n, more) => named(picks(group(world([...sold('Tin', 'New One', same(9)), ...sold('Booster Box', 'New One', same(n), more)])), ['New One'], 1))[0];
  deepEqual([imported(3), imported(2), imported(9, {lang: 'Japanese', key: 'Japanese|Booster Box|New One'})], ['New One Booster Box', 'New One Tin', 'New One Tin'], 'a box few shops have, or in another language, isn’t what the set is known for');
  deepEqual(picks(new Map()), []);
});
test('Home’s newest sets are ones someone can buy or pre-order, with how many shops have them', () => {
  const things = [sold('Tin', 'Next', same(4), {status: 'preorder'}), sold('Booster Box', 'Next', same(2), {status: 'preorder'}), sold('Tin', 'Now', same(3)), sold('Tin', 'Now', same(6), {status: 'preorder', key: 'x', name: 'Later Tin'}), sold('Tin', 'Gone', same(5), {status: 'sold'}), sold('Tin', 'Old', same(1))].flat(), dates = [release('Next', 3), release('Old', -90)];
  const sets = newestSets({sets: ['Nothing', 'Next', 'Gone', 'Now', 'Old'], releases: dates}, group(world(things)));
  deepEqual(sets.map(s => [s.set, s.shops, s.pre, s.face.name, s.release?.date]), [['Next', 4, true, 'Next Booster Box', on(3)], ['Now', 3, false, 'Later Tin', undefined], ['Old', 1, false, 'Old Tin', on(-90)]]);
  equal(newestSets({sets: ['Next', 'Now', 'Old']}, group(world(things)), 2).length, 2);
  deepEqual(newestSets({}, new Map()), []);
});
test('what just came into stock: the last week, newest first, and nothing from a shop that didn’t answer', () => {
  const first = {since: 1}, came = (name, ago, more) => [listing({key: name, name, ...first, store: more?.store || 'Shop A', status: 'sold'}), listing({key: name, name, since: NOW - ago, ...more})];
  const list = justIn(group(world([came('Tin', 9e4), came('Box', 60), came('Pack', 8 * 86400), came('Deck', 30, {status: 'sold'}), came('Late', 20, {store: 'Shop C'}), came('Soon', 10, {status: 'preorder'}), came('Binder', 5, {kind: 'accessory'})].flat())));
  deepEqual(list.map(({g, i}) => [g.name, i.changed]), [['Box', NOW - 60], ['Tin', NOW - 9e4]]);
  equal(justIn(group(world([listing({since: 0}), listing({since: NOW - 5})]))).length, 0, 'the first time a shop is read, everything looks new');
});
test('the week’s biggest price drops need a week of prices and four real drops', () => {
  const groups = group(world(['A', 'B', 'C', 'D', 'E'].flatMap((s, k) => sold('Tin', s, same(5, 100 - k * 10))))), was = (keys, days = -9) => Object.fromEntries(keys.map(s => [`English|Tin|${s}`, [[on(days), 100]]]));
  deepEqual(drops(groups, was(['A', 'B', 'C', 'D', 'E'])).map(d => [d.g.name, d.was, d.now, d.percent]), [['E Tin', 100, 60, -40], ['D Tin', 100, 70, -30], ['C Tin', 100, 80, -20], ['B Tin', 100, 90, -10]]);
  deepEqual([drops(groups, was(['A', 'B', 'C', 'D'])), drops(groups, was(['A', 'B', 'C', 'D', 'E'], -6)), drops(groups, {})], [[], [], []], 'three drops, six days, and nothing yet');
});

// ---------- the weekly price report ----------
const one = (prices, more, type = 'Tin') => group(world(sold(type, 'X', prices, more))).values().next().value;
test('a price only counts in the week’s changes when five shops have it and it doesn’t look like a mistake', () => {
  deepEqual(trusted(one([90, 100, 110, 120, 130])), {price: 110, shops: 5});
  equal(trusted(one([90, 100, 110, 120])), null, 'four shops');
  equal(trusted(one(same(9), {status: 'preorder'})), null, 'nobody has it yet');
  equal(trusted(one([60, ...same(5)])).shops, 6);
  equal(trusted(one([59, ...same(5)])), null, 'over 40% under the typical price');
  equal(trusted(one(same(6), {}, 'Case / multi-buy')), null, 'a case');
  equal(trusted(one(same(6), {kind: 'accessory'})), null, 'a binder');
  equal(trusted(group(world([listing({price: 90, title: 'Delta Reign Booster Box (pre-owned)'}), ...sold('Booster Box', 'Delta Reign', same(6))])).values().next().value), null, 'the cheapest is pre-owned');
  equal(trusted(group(world([listing({price: 90, store: 'Shop C'}), ...sold('Booster Box', 'Delta Reign', same(6))])).values().next().value), null, 'the cheapest is from a shop that didn’t answer');
});
test('the week’s changes: 5% and $2 or more, the biggest first, and never from a price that was a mistake', () => {
  const groups = group(world(Object.entries({A: 87.5, B: 95, C: 95.6, D: 100, E: 105, F: 130, G: 100}).flatMap(([set, price]) => sold('Tin', set, same(5, price))).concat(sold('Booster Pack', 'P', same(5, 9))))), was = {G: {price: 62, typical: 110}, P: {price: 10.9}};
  const moves = weekMoves(groups, g => g.set === 'D' ? null : was[g.set] || {price: 100}), list = way => bigMoves(moves, way).map(m => [m.g.set, m.was, m.now, m.percent]);
  deepEqual(moves.map(m => m.g.set), ['A', 'B', 'C', 'E', 'F', 'P'], 'nothing to compare D with, and G’s old price was a mistake');
  deepEqual(list(-1), [['A', 100, 87.5, -13], ['B', 100, 95, -5]], 'not 4.4%, and not 17% of a $10.90 pack');
  deepEqual(list(1), [['F', 100, 130, 30], ['E', 100, 105, 5]]);
});

const sundays = (date, time = '07:12') => Date.parse(`${date}T${time}+11:00`) / 1000, tins = (prices, more) => Object.entries(prices).flatMap(([set, price]) => sold('Tin', set, [price, ...same(5, Math.round(price * 105) / 100)], more));
const week = (prices, from = '2027-01-01') => Object.fromEntries(Object.entries(prices).map(([set, price]) => [`English|Tin|${set}`, [[from, price, 'Shop 1', price * 1.1, 6]]]));
const LAST = {A: 100, B: 100, C: 100, D: 100, E: 50}, NOW_ = {A: 80, B: 90, C: 130, D: 99.5, E: 55};
const morning = (when = sundays('2027-01-10'), {items = tins(NOW_), days = week(LAST), ...more} = {}) => { const files = split({data: {...world(items), checked: when}, days, ...more}); return {files, page: json(files, 'price-report.json'), record: json(files, 'price-reports.json')}; };
test('a report is made at the first check from 7 am on a Sunday, once there’s a full week to compare', () => {
  const early = morning(sundays('2027-01-10', '06:59'));
  deepEqual([early.record, early.page.first, early.page.date, early.page.picks.length], [{}, '2027-01-10', undefined, 2], 'until then the page says when, with a few popular products');
  ok(early.page.picks.every(g => g.image && g.slug && g.items.length === 1));
  doesNotMatch(early.files.get('sitemap.xml'), /price-report/);
  const {page, record, files} = morning(sundays('2027-01-10', '07:00'));
  deepEqual([Object.keys(record), page.date, page.since, page.time, page.newest, page.earlier], [['2027-01-10'], '2027-01-10', '2027-01-03', '7:00 am', '2027-01-10', []]);
  equal(files.get('price-report/2027-01-10.json'), files.get('price-report.json'));
  match(files.get('sitemap.xml'), /org\/price-report<\/loc>.*\n.*org\/price-report\/2027-01-10<\/loc>/);
  for (const [when, first] of [['2027-01-09', '2027-01-10'], ['2027-01-11', '2027-01-17']]) deepEqual([morning(sundays(when)).record, morning(sundays(when)).page.first], [{}, first], when);
  const short = morning(sundays('2027-01-10'), {days: week(LAST, '2027-01-04')});
  deepEqual([short.record, short.page.first], [{}, '2027-01-17'], 'six days of prices');
  deepEqual(morning(sundays('2027-01-10'), {days: {}}).page.first, '2027-01-17', 'none at all');
});
test('trouble with the report never stops the prices, and its record goes on as it was', () => {
  const {error} = console, said = [], reports = {...morning().record, '2027-01-17': {date: '2027-01-17'}};
  console.error = (...x) => said.push(x);
  try {
    const {files, record} = morning(sundays('2027-01-18'), {reports});
    deepEqual([record, said.length, files.has('price-report.json')], [reports, 1, false]);
    ok(['product/a-tin-english.json', 'search.json.gz', 'sitemap.xml'].every(name => files.has(name)));
  } finally { console.error = error; }
});
test('a report has what got cheaper and dearer, and what each kind costs', () => {
  const {page, record} = morning();
  deepEqual([page.of, page.down, page.up], [5, 2, 2], 'half a per cent isn’t cheaper');
  equal(morning(undefined, {days: {'English|Tin|A': [['2027-01-01', 200], ['2027-01-03', 100], ['2027-01-04', 60]]}}).page.drops[0].was, 100, 'the price a week ago to the day, not before or after');
  deepEqual(page.drops.map(d => [d.name, d.was, d.items[0].price, d.items[0].store, d.total]), [['A Tin', 100, 80, 'Shop 1', 6], ['B Tin', 100, 90, 'Shop 1', 6]]);
  deepEqual(page.rises.map(d => [d.name, d.was, d.price, d.shops]), [['C Tin', 100, 130, 6], ['E Tin', 50, 55, 6]]);
  doesNotMatch(JSON.stringify([page.rises, page.guide]), /Shop/, 'no shop is named for a dearer price');
  doesNotMatch(JSON.stringify(page), /https:\/\/shop\.example/, 'links to shops stay in the record');
  ok(record['2027-01-10'].drops.every(d => d.url.startsWith('https://shop.example/')));
  const many = Object.fromEntries(Array.from({length: 20}, (_, k) => ['S' + k, 80])), long = morning(undefined, {items: tins(many), days: week(Object.fromEntries(Object.keys(many).map((s, k) => [s, 90 + k])))});
  deepEqual([long.page.down, long.page.drops.length, long.record['2027-01-10'].drops.length, long.page.drops[0].name], [20, 8, 12, 'S19 Tin'], 'the record keeps spares');
  const box = (set, shops, price, more) => sold('Booster Box', set, [price, ...same(shops - 1, price + 20)], more), {page: {guide}} = morning(undefined, {items: [box('A', 5, 200), box('B', 9, 300), box('C', 4, 90), box('J', 6, 90, {lang: 'Japanese', key: 'Japanese|Booster Box|J'})].flat(),
    days: {'English|Booster Box|B': [['2027-01-01', 310, 'Shop 1', 350, 9]], 'English|Booster Box|A': [['2026-12-28', 200]]}});
  deepEqual(guide.map(k => [k.type, k.lang, k.rows.map(r => [r.name, r.price, r.typical, r.before, r.shops])]), [['Booster Box', 'English', [['B Booster Box', 300, 320, 350, 9], ['A Booster Box', 200, 220, undefined, 5]]], ['Booster Box', 'Japanese', [['J Booster Box', 90, 110, undefined, 6]]]], 'the ones most shops have, and only kinds with something in them');
});
test('a report keeps the prices of its morning, and says what has changed since', () => {
  const {record} = morning(), later = (prices, more = {}) => morning(sundays('2027-01-10', '15:00'), {items: tins(prices), reports: record, ...more});
  const same_ = later(NOW_);
  deepEqual([same_.record, same_.page.time, same_.page.drops.map(d => d.now)], [record, '7:12 am', [undefined, undefined]]);
  const {page, record: kept} = later({...NOW_, A: 85, C: 99});
  deepEqual(kept, record);
  deepEqual([page.drops.map(d => [d.items[0].price, d.now]), page.rises.map(d => [d.price, d.now])], [[[80, 85], [90, undefined]], [[130, 99], [55, undefined]]]);
  const none = morning(sundays('2027-01-12'), {items: [...tins({A: 80}, {status: 'sold'}), ...tins({C: 130})], reports: record}).page;
  deepEqual(none.drops.map(d => [d.name, d.now, d.gone]), [['A Tin', 0, undefined], ['B Tin', undefined, true]], 'sold out everywhere, and not listed any more');
  const next = morning(sundays('2027-01-17'), {items: tins({A: 70, B: 90}), days: week({A: 80, B: 90}), reports: record});
  deepEqual([Object.keys(next.record), next.page.date, next.page.newest, next.page.earlier, next.page.drops.map(d => [d.name, d.was])], [['2027-01-10', '2027-01-17'], '2027-01-17', '2027-01-17', ['2027-01-10'], [['A Tin', 80]]]);
  deepEqual([json(next.files, 'price-report/2027-01-10.json').newest, json(next.files, 'price-report/2027-01-10.json').earlier], ['2027-01-17', []], 'an old one leads to the newest');
  const without = morning(sundays('2027-01-12'), {items: tins(NOW_).map(i => ({...i, store: i.store.replace('Shop 1', 'Shop 9')})), reports: record}).page;
  deepEqual(without.drops.map(d => d.items), [[{status: 'in', price: 80}], [{status: 'in', price: 90}]], 'a shop that’s off the site isn’t named');
});
test('a listing that turns out to be another product takes its row out of the report, for good', () => {
  const items = tins(NOW_), first = morning(undefined, {items}), url = items[0].url, again = (more, list = items) => morning(sundays('2027-01-10', '09:00'), {items: list, reports: first.record, ...more});
  equal(first.page.drops[0].name, 'A Tin');
  for (const [what, wrong] of [['left out by hand', {[url]: null}], ['every option of it', {[url]: null, x: 'y'}]]) deepEqual(again({wrong}).page.drops.map(d => d.name), ['B Tin'], what);
  const option = items.map(i => i.url === url ? {...i, url: url + '?variant=1'} : i), moved = items.map(i => i.url === url ? {...i, key: 'English|Tin|Other', name: 'Other Tin', set: 'Other'} : i);
  deepEqual(morning(sundays('2027-01-10', '09:00'), {items: option, reports: morning(undefined, {items: option}).record, wrong: {[url]: null}}).page.drops.map(d => d.name), ['B Tin'], 'a page with several options');
  const after = again({}, moved);
  deepEqual(after.page.drops.map(d => d.name), ['B Tin'], 'matched to another product now');
  deepEqual(again({reports: after.record}).page.drops.map(d => d.name), ['B Tin'], 'and it doesn’t come back');
  deepEqual(again({wrong: {'https://elsewhere.example/1': null}}).record, first.record);
  const better = items.map(i => i.set === 'A' ? {...i, key: 'English|Tin|A2', name: 'A2 Tin'} : i), renamed = again({old: record(first.files), before: items}, better).page;
  deepEqual([renamed.drops[0].name, renamed.drops[0].key, renamed.drops[0].slug, renamed.drops[0].items[0].price], ['A2 Tin', 'English|Tin|A2', 'a2-tin-english', 80], 'a product with a better name keeps its row');
  ok(corrected() && typeof corrected() === 'object');
});
test('the report’s page arrives whole, and stays off search engines until there’s a report', async () => {
  const waits = morning(sundays('2027-01-09')), done = morning(sundays('2027-01-17'), {items: tins({...NOW_, A: 70}, {name: undefined}), days: week(NOW_), reports: morning().record}), kept = new Map(files);
  const at = async (from, path) => { files.clear(); for (const [k, v] of from) files.set(k, v); const p = await open(path); equal(asked.length <= 1, true, 'one small file'); return p; };
  try {
    const before = await at(waits.files, '/price-report');
    equal(before.status, 200);
    ok(hidden(before));
    for (const words of ['>Weekly price report</h1>', 'The first one comes out on ', 'Sunday 10 January 2027', 'A Tin']) ok(before.main.includes(words), words);
    const now = await at(done.files, '/price-report');
    equal(now.status, 200);
    equal(hidden(now), false);
    for (const words of ['<title>Pokémon TCG prices in Australia this week | PokePrice</title>', '<link rel="canonical" href="https://pokeprice.org/price-report">', 'The week to 17 January 2027 at Australian shops: 1 product cheaper and 0 dearer']) ok(now.head.includes(words), words);
    for (const words of ['Sunday 17 January 2027', '>1</b>', '>0</b>', 'Out of 5 products in stock at five shops or more. In-stock prices from 7:12 am Sydney time, postage not included.', 'At Shop 1, best of 6', 'href="/product/a-tin-english"', '▼ 13%', 'was $80', 'How we work it out', 'on 17 January next to its cheapest price on 10 January', 'not advice', 'href="/price-report/2027-01-10"']) ok(now.main.includes(words), words);
    doesNotMatch(now.main, /See the newest report/, 'it is the newest');
    for (const p of [before, now]) { doesNotMatch(p.main, /<button|style=| on[a-z]+=|undefined|NaN|\[object/); equal(p.body.match(/<h1/g).length, 1); match(p.main, /class="b[^"]* hold" aria-hidden="true"/); }
    equal(JSON.parse(/<script type="application\/json" id="first">([^]*?)<\/script>/.exec(now.body)[1]).date, '2027-01-17', 'the browser reads the same file from the page');
    const old = await at(done.files, '/price-report/2027-01-10');
    for (const words of ['<title>Pokémon TCG prices in Australia, 10 January 2027 | PokePrice</title>', '<link rel="canonical" href="https://pokeprice.org/price-report/2027-01-10">']) ok(old.head.includes(words), words);
    for (const words of ['href="/price-report">See the newest report', 'Now $70', 'Dearer this week', '▲ 30%, was $100. In stock at 6 shops']) ok(old.main.includes(words), words);
    for (const path of ['/price-report/2027-01-11', '/price-report/soon', '/price-report/..%2Fdata']) { const p = await at(done.files, path); equal(p.status, 404, path); match(p.main, /We can’t find that report/); }
    const nothing = await at(new Map(), '/price-report');
    deepEqual([nothing.status, hidden(nothing), /comes out on a Sunday soon/.test(nothing.main)], [200, true, true], 'before the first check that makes the file');
  } finally { files.clear(); for (const [k, v] of kept) files.set(k, v); }
});
test('a shop’s words can’t become part of the report', async () => {
  const kept = new Map(files), bad = tins(NOW_).map(i => ({...i, name: `${i.set} ${NASTY}`}));
  try {
    files.clear(); for (const [k, v] of morning(undefined, {items: bad}).files) files.set(k, v);
    const p = await open('/price-report');
    doesNotMatch(p.body, /<img src=x|<script>alert/);
    ok(p.main.includes('&#60;img src=x onerror=alert(1)&#62;'));
  } finally { files.clear(); for (const [k, v] of kept) files.set(k, v); }
});
test('the browser adds the email and watch buttons, and nothing leads to a product that has gone', async () => {
  const {weeklyView} = await import('../docs/price-report.js'), made = [], tools = {button: (cls, words) => { made.push([cls, words]); return h('button', {class: cls}, words); }, corner: g => h('button', {class: 'corner'}, g.name)};
  const {page} = morning(), first = html(weeklyView(page, tools));
  deepEqual(made, [['b', 'Email me this on Sundays'], ['b ink', 'Email me this on Sundays']]);
  equal(first.match(/class="corner"/g).length, 2);
  doesNotMatch(html(weeklyView(page, {})), /button|hold|Get it by email/, 'without email there’s no way to ask for it');
  const later = morning(sundays('2027-01-17'), {items: tins({C: 140}), days: week({C: 140}), reports: morning().record}), old = json(later.files, 'price-report/2027-01-10.json'), text = html(weeklyView(old, tools));
  match(text, /See the newest report/);
  equal(text.match(/No shop lists it now/g).length, 3, 'two drops and one rise');
  deepEqual([...new Set(text.match(/href="\/product[^"]*"/g))], ['href="/product/c-tin-english"']);
  equal(text.match(/class="corner"/g), null);
  match(html(weeklyView(morning(sundays('2027-01-12'), {items: tins({A: 80}, {status: 'sold'}), reports: morning().record}).page, {})), /At Shop 1, best of 6.*Not in stock now/s);
  for (const [n, wide, xl] of [[1, 0, 1], [2, 2, 0], [3, 1, 0], [4, 0, 0], [5, 3, 0], [8, 0, 0]]) { const p = {...page, drops: Array.from({length: n}, () => page.drops[0])}, out = html(weeklyView(p, {})); deepEqual([out.match(/tile-wide/g)?.length || 0, out.match(/tile-xl/g)?.length || 0], [wide, xl], `${n} drops fill their rows`); }
  match(html(weeklyView({...page, drops: [], down: 0}, {})), /class="mosaic of-1"/);
});
// ---------- a set's own page ----------
test('the photos at the top of a set: its booster box, then another kind of product each time', () => {
  const g = (type, total, more) => ({name: `${type} ${total}`, type, total, lang: 'English', image: 'x.jpg', ...more}), shown = (...list) => named(showcase(list)), dark = {dark: true}, asian = {lang: 'Japanese'};
  deepEqual(shown(g('Booster Pack', 40), g('Elite Trainer Box', 30), g('Pokémon Center ETB', 20), g('Booster Box', 10), g('Tin', 5)), ['Booster Box 10', 'Booster Pack 40', 'Elite Trainer Box 30']);
  deepEqual(shown(g('Booster Pack', 40), g('Booster Box', 9)), ['Booster Pack 40', 'Booster Box 9'], 'under a quarter as many shops have the box');
  deepEqual(shown(g('Booster Pack', 40), g('Booster Box', 39, asian)), ['Booster Pack 40', 'Booster Box 39'], 'the box is an imported one');
  deepEqual(shown(g('Booster Pack', 40, asian), g('Booster Box', 10, asian), g('Tin', 5)), ['Booster Box 10', 'Booster Pack 40', 'Tin 5'], 'a set that’s mostly sold in Japanese');
  deepEqual(shown(g('Case / multi-buy', 50), g('Booster Box', 20)), ['Booster Box 20', 'Case / multi-buy 50'], 'a case is a photo of the same box');
  deepEqual(shown(g('Case / multi-buy', 50), g('Tin', 10)), ['Tin 10', 'Case / multi-buy 50']);
  deepEqual(shown(g('Booster Pack', 10), g('Sleeved Pack', 9), g('Tin', 3)), ['Booster Pack 10', 'Tin 3', 'Sleeved Pack 9'], 'a second of a kind fills the gap');
  deepEqual(shown(g('Booster Box', 40, dark), g('Tin', 3), g('Mini Tin', 2)), ['Tin 3', 'Mini Tin 2', 'Booster Box 40'], 'a dark one only when there’s nothing else');
  deepEqual(shown(g('Booster Box', 40, dark)), ['Booster Box 40']);
  deepEqual([shown(g('Booster Box', 40, {image: ''}), g('Tin', 1, {image: undefined})), shown()], [[], []], 'never a drawing');
});
const REIGN = [sold('Booster Pack', 'Delta Reign', [7.95, 8.5, 9, 9, 9]), sold('Sleeved Pack', 'Delta Reign', [7.5, 8, 8.2]), sold('Booster Box', 'Delta Reign', [288, 300, 310]), sold('Blister', 'Delta Reign', [23.55, 27, 28], {name: 'Delta Reign 3-Pack Blister'}), sold('Booster Bundle', 'Delta Reign', [60, 61]), sold('Elite Trainer Box', 'Delta Reign', [90, 95, 99, 99], {status: 'preorder'}),
  sold('Tin', 'Delta Reign', same(9, 30), {status: 'sold'}), sold('Booster Box', 'Delta Reign', same(3, 200), {lang: 'Japanese', key: 'Japanese|Booster Box|Delta Reign'}), sold(ACCESSORIES, 'Delta Reign', same(5, 9), {kind: 'accessory'}), sold('Tin', 'Flowing Fists', same(4, 30), {status: 'preorder'}), sold('Booster Box', 'A', same(3)), sold('Tin', 'B', same(2)), sold('Tin', 'C', same(1)), sold('Tin', 'D', same(1))].flat();
const reign = (items = REIGN, releases = DATES) => split({data: {...world(items), sets: ['Flowing Fists', 'Delta Reign', 'A', 'B', 'C', 'D'], releases}});
test('what a set’s page says about it: who has it, the lowest price per pack of each kind, and three other sets', () => {
  const made = reign(), {facts} = json(made, 'set/delta-reign.json'), index = JSON.parse(gunzipSync(made.get('search.json.gz'))), groups = fromIndex(index);
  deepEqual([facts.all, facts.in, facts.listed, facts.pre], [8, 5, 0, 4], 'every language, without the accessories');
  deepEqual(facts.packs, [['Sleeved Pack', 1, 7.5, false], ['Blister', 3, 23.55, false], ['Booster Box', 36, 288, false], ['Elite Trainer Box', 9, 90, true]].map(([type, packs, price, pre]) => ({key: `English|${type}|Delta Reign`, slug: `delta-reign-${type === 'Blister' ? '3-pack-blister' : slug(type)}-english`, type, packs, price, pre})), 'cheapest per pack first, and not the bundle at two shops');
  const short = list => list.map(({set, shops, pre, face, release}) => [set, shops, pre, face.name, face.image, release?.date]);
  deepEqual(short(facts.more), [['Flowing Fists', 4, true, 'Flowing Fists Tin', 'https://x.example/flowing-fists-tin.jpg', on(37)], ['A', 3, false, 'A Booster Box', 'https://x.example/a-booster-box.jpg', undefined], ['B', 2, false, 'B Tin', 'https://x.example/b-tin.jpg', undefined]]);
  const there = setFacts('Delta Reign', groups, newestSets(index, groups, 4));
  deepEqual([JSON.parse(JSON.stringify({...there, more: 0})), short(there.more)], [{...facts, more: 0}, short(facts.more)], 'the browser works out the same from the search index');
  equal('facts' in json(made, 'type/tins.json'), false);
  uncounted(() => deepEqual(json(reign(), 'set/delta-reign.json').facts.packs, []));
});
test('a set’s page arrives with real products on its colour, the price of a pack, its products and the way on', async () => {
  const was = files.get('set/delta-reign.json'), show = async (...a) => { files.set('set/delta-reign.json', reign(...a).get('set/delta-reign.json')); return open('/set/delta-reign'); };
  try {
    const p = await show(), text = plain(p.main);
    deepEqual([p.status, hidden(p), asked.length, p.main.match(/<h1/g).length], [200, false, 1, 1]);
    ok(p.main.includes(`<section class="set-banner"><svg aria-hidden="true"><rect width="100%" height="100%" fill="${setColour('Delta Reign')}"></rect></svg><div class="set-pics" aria-hidden="true">`));
    const pics = p.main.split('class="set-pics"')[1].split('</div>')[0];
    deepEqual([...pics.matchAll(/<a class="type-(\w+)" href="([^"]*)" tabindex="-1"><span class="disc"><img class="photo" alt="" [^>]*src="([^"]*)">/g)].map(m => m.slice(1)), [['box', 'booster-box'], ['pack', 'booster-pack'], ['blister', '3-pack-blister', 'blister']].map(([kind, name, file = name]) => [kind, `/product/delta-reign-${name}-english`, `https://x.example/delta-reign-${file}.jpg`]), 'from the products it lists, and neither the keyboard nor a screen reader stops there');
    equal(pics.match(/<img/g).length, 3);
    match(text, /\|Delta Reign\|Out since \|[^|]*\|\. In stock at 5 shops\.\|What each pack comes to\|\$\|7\|50\|for a sleeved pack\|\$\|7\|85\|a pack, in a blister of 3\|\$\|8\|a pack, in a booster box of 36\|\$\|10\|a pack, in an Elite Trainer Box of 9, on pre-order\|In this set\|Filter all 8 products\|6 products\|/);
    for (const link of ['/product/delta-reign-sleeved-pack-english', '/browse?set=Delta+Reign&#38;stock=any', '/set/flowing-fists', '/set/a', '/set/b', '/browse']) ok(p.main.includes(`href="${link}"`), link);
    match(text, /\|More sets\|Browse all products\|Flowing Fists\|4 shops\|in 37 days\|A\|3 shops\|B\|2 shops\|$/);
    doesNotMatch(p.main, /href="\/set\/(delta-reign|c|d)"/, 'three others, and never itself');
    match(p.main, /<h3>Come back to this search<\/h3>.*<span class="b q hold" aria-hidden="true">.*?Watch this search<\/span>.*Check second-hand listings too\./);
    doesNotMatch(p.main, /<button|<input|class="[^"]*(filters|kinds|strip)|style=/, 'the filters are in Browse');
    doesNotMatch((await show(REIGN.filter(i => ['Booster Box', 'Tin'].includes(i.type)))).main, /What each pack comes to/, 'one kind has nothing to compare it with');
    doesNotMatch((await uncounted(() => show())).main, /What each pack comes to/);
    match((await show(Array.from({length: 50}, (_, k) => listing({key: 'k' + k, name: 'Thing ' + k})))).main, /<strong>50 products<\/strong>.*These are the first 48\./);
    const nasty = (await show([listing({key: undefined, name: undefined, title: NASTY, image: 'https://x.example/"onerror=alert(1)'}), listing({store: NASTY})])).main;
    doesNotMatch(nasty, /<img src=x|<script/); for (const tag of nasty.match(/<[^>]*>/g)) doesNotMatch(tag.replace(/"[^"]*"/g, ''), /\son\w+=/);
  } finally { files.set('set/delta-reign.json', was); }
});
test('a set says who has it, however little that is', () => {
  const facts = {all: 4, in: 0, listed: 0, pre: 0, packs: [], more: []}, view = (more, release, rest) => html(setView({set: 'Delta Reign', release, list: [], count: 4, facts: more && {...facts, ...more}, ...rest}, {checked: () => 'Prices', still: true})), says = (...a) => plain(view(...a)).split('|')[2];
  const next = release('Delta Reign', 1), out = release('Delta Reign', 0), old = release('Delta Reign', -1);
  for (const [more, words] of [[{in: 2, listed: 1, pre: 1}, 'In stock at 2 shops.'], [{in: 1}, 'In stock at 1 shop.'], [{listed: 2, pre: 3}, 'Listed at 2 shops, so check the stock with them.'], [{listed: 1}, 'Listed at 1 shop, so check the stock with it.'], [{pre: 1}, 'On pre-order at 1 shop.'], [{}, 'Sold out at every shop we check.'], [{all: 0}, 'No shop we check lists it right now.'], [undefined, 'In this set']]) equal(says(more), words);
  equal(says({in: 1}, out), 'Out today. In stock at 1 shop.');
  const whole = (...a) => plain(view(...a)).split('|In this set')[0].replace(/\|/g, '');
  match(whole({in: 1}, old), /^Delta ReignOut since [^.]*\. In stock at 1 shop\.$/);
  match(whole({pre: 2, in: 1}, next), /, tomorrow\. Pre-orders at 2 shops\.See the release calendar.*Email me when more open$/);
  match(whole({}, next), /, tomorrow\. No pre-orders are open right now\.See the release calendar.*Email me when pre-orders open$/);
  match(whole(undefined, next), /^Delta ReignComes out on [^.]*, tomorrow\. See the release calendar.*Email me when pre-orders open$/, 'a file from before the facts');
  match(view(), /Filter these products<\/a>/); match(view({all: 1}), /Filter 1 product</); match(view({all: 2}), /Filter 2 products</);
  doesNotMatch(view(undefined, undefined, {count: 0}), /In this set|class="shelf|undefined/);
  doesNotMatch(view({}), /set-pics|pack-prices|More sets/, 'no photos, no prices and no other sets');
  const packs = [{type: 'Booster Pack', packs: 1, price: 7.5, pre: true}, {type: 'Booster Box', packs: 36, price: 288, pre: true}];
  deepEqual([view({pre: 3, packs}, next), view({pre: 3, in: 1, packs})].map(p => p.split('class="pack-prices"')[1].match(/on pre-order/g)?.length), [undefined, 2], 'when all of it is on pre-order, the prices needn’t say so');
  match(html(setView({set: 'X', list: [], count: 1, facts}, {checked: () => '', save: h('button', null, 'Watch')})), /<h3>Come back to this search<\/h3>.*<button>Watch<\/button>/);
  equal(view({}, next).match(/ hold"/g).length, 2); equal(html(setView({set: 'X', list: [], count: 1, facts}, {checked: () => ''})).match(/ hold"|Come back/g), null, 'the browser has no need to keep a place');
});
const HOME = [sold('Booster Box', 'Flowing Fists', same(4, 299), {status: 'preorder'}), sold('Booster Box', 'Delta Reign', [1240.5, ...same(11, 1550)]), sold('Elite Trainer Box', 'A', same(11)), sold('Booster Pack', 'B', same(10, 7.95)), sold('Booster Bundle', 'C', same(9)), sold('Blister', 'D', same(8)), sold('Tin', 'E', same(7)), sold('Booster Box', 'F', same(6), {lang: 'Japanese'}), listing({store: 'Binder Shop', type: ACCESSORIES, kind: 'accessory', key: 'binder', name: 'Binder'})].flat();
function front(items, {past = {}, sets, search, ...tools} = {}, releases = []) { // from the search index, as the browser does it
  const made = {...world(items), releases}, data = JSON.parse(gunzipSync(split({data: {...made, sets: sets || made.sets}}).get('search.json.gz'))), groups = fromIndex(data), page = homePage(search);
  page.fill(homeFacts(data, groups, past), {corner: () => null, checked: () => 'Prices checked just now', ...tools});
  return html([page.box]);
}
const plain = s => s.replace(/<span class="hide">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '|').replace(/\|+/g, '|');
test('Home arrives with its heading, its line and its links, and nothing that needs a script', () => {
  const main = /<main[^]*<\/main>/.exec(shell)[0];
  match(main, /^<main class="w" id="main" tabindex="-1" data-first="\/"><div class="wide home">/);
  match(main, /<h1 tabindex="-1">Who’s got it cheapest today\?<\/h1><p>Compare Pokémon TCG prices across <span><\/span>Australian shops\.<\/p>/);
  deepEqual([...main.matchAll(/<a href="([^"]+)">/g)].map(m => m[1]), ['/browse', '/type/booster-boxes', '/type/elite-trainer-boxes', '/type/tins', '/type/booster-bundles']);
  match(main, /<noscript><p>Searching needs JavaScript\./);
  equal(main.match(/<div class="tile /g).length, 8, 'the shape of the tiles');
  for (const wait of ['class="mosaic js" aria-hidden="true"', 'class="js" role="status"', 'class="find hold" aria-hidden="true"']) ok(main.includes(wait), `${wait} is only for people with JavaScript`);
  doesNotMatch(main, /<(button|input|img)| on\w+=|style=|undefined|\[object/);
  match(shell, /<title>PokePrice: compare Pokémon TCG prices in Australia<\/title>/);
});
test('Home with prices: the deal and its Buy link, then the tiles, the newest sets and what’s coming', () => {
  const page = front(HOME, {pitch: true, sets: ['Flowing Fists', 'Delta Reign', 'A']}, [release('Flowing Fists', 37), release('Later', 60), BOX, release('Delta Reign', -9)]), words = plain(page), cover = page.split('class="mosaic"')[0];
  match(plain(cover), /Compare Pokémon TCG prices across \|12 \|Australian shops\./);
  match(cover, /<h2><a href="\/product\/delta-reign-booster-box-english">Delta Reign Booster Box<\/a><\/h2><p class="cover-price long">/);
  match(plain(cover), /\|In stock at Shop 1\. That’s \$309\.50 under the typical price\.\|/);
  ok(cover.includes(`href="${HOME[4].url}"`) && /<a [^>]*href="https:\/\/shop\.example\/\d+"[^>]*data-shop=""/.test(cover) && /rel="[^"]*noopener/.test(cover), 'the button goes to the cheapest listing, and is counted');
  const tiles = [...page.split('Popular products')[1].split('</section>')[0].matchAll(/<article class="([^"]*)">.*?<h3><a[^>]*>([^<]*)/g)].map(m => [m[1], m[2]]);
  deepEqual(tiles, [['tile type-box tile-xl deep', 'Flowing Fists Booster Box'], ['tile type-box long', 'Delta Reign Booster Box'], ['tile type-etb', 'A Elite Trainer Box'], ['tile type-pack', 'B Booster Pack'], ['tile type-bundle', 'C Booster Bundle'], ['tile type-collection tile-wide', 'E Tin'], ['tile type-blister', 'D Blister'], ['tile type-box', 'F Booster Box (Japanese)']]);
  match(words, new RegExp(`\\|Comes out ${new Date((today() + 37) * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'long', timeZone: 'UTC'})}\\|`));
  const [sets, soon] = [page.split('Newest sets')[1].split('</section>')[0], page.split('Coming out soon')[1].split('</section>')[0]];
  doesNotMatch(sets, /\[object|undefined/);
  match(soon, /<div class="mosaic of-3"><article class="tile deep tone-1">.*?Valentine’s Box/);
  match(plain(soon), /\|1\| day\|/);
  match(plain(soon), /\|37\| days\|.*pre-orders\| at 4 shops\|.*\|60\| days\|[^]*, no \|pre-orders\| yet\|/);
  match(page, /href="\/register">Create free account<\/a>/);
  doesNotMatch(page, /undefined|NaN|\[object|Loading prices|Biggest price drops/);
});
test('Home’s parts stay away until they have something real to show', () => {
  doesNotMatch(front(HOME), /Get an email when it drops|Your dashboard|Just in stock|Coming out soon|Biggest price drops/);
  match(front(HOME, {dashboard: true}), /<li class="only"><a href="\/dashboard">Your dashboard<\/a><\/li>/);
  const none = front([]); doesNotMatch(none, /cover-words|class="tile|Newest sets/); match(none, /Who’s got it cheapest today/);
  const quiet = front(sold('Tin', 'Delta Reign', same(12))); match(plain(quiet), /\|In stock at Shop 1\. The cheapest of 12 shops with it in stock\.\|/); doesNotMatch(quiet, /under the typical/);
  match(plain(front(sold('Tin', 'Delta Reign', [97, ...same(11)]))), /The cheapest of 12 shops/, '3% under isn’t a deal');
  doesNotMatch(front(HOME, {}, [release('Flowing Fists', 0)]), /Comes out/, 'it’s out');
  const few = front([...sold('Tin', 'A', same(4)), ...sold('Tin', 'B', same(3))]); equal(few.match(/<article class="tile type-collection">/g).length, 2, 'under eight, they’re all the same size');
  equal(front([...sold('Tin', 'Flowing Fists', same(3)), ...sold('Tin', 'Delta Reign', same(2))]).includes('Newest sets'), false, 'two sets aren’t a list');
  const week = front(HOME, {past: Object.fromEntries(['Elite Trainer Box|A', 'Booster Pack|B', 'Booster Bundle|C', 'Blister|D'].map(k => ['English|' + k, [[on(-9), 125]]]))}); match(plain(week.split('Biggest price drops this week')[1]), /\|▼ 94%\|, was \$125\|/); equal(week.split('Biggest price drops this week')[1].split('</section>')[0].match(/<article/g).length, 4);
});
test('one of Home’s newest sets: how many shops have it, then when it comes out or since when', () => {
  const page = front([...sold('Tin', 'One', same(3), {status: 'preorder'}), ...sold('Tin', 'Two', same(2), {status: 'preorder'}), ...sold('Tin', 'Three', same(1)), ...sold('Tin', 'Four', same(4))], {sets: ['One', 'Two', 'Three', 'Four']}, [release('One', 5), release('Two', 1), release('Three', -200)]);
  const rows = [...page.split('Newest sets')[1].split('</section>')[0].matchAll(/<li><a href="\/set\/(\w+)">.*?<\/li>/g)].map(m => [m[1], m[0].replace(/<img[^>]*>/, '').replace(/<[^>]*>/g, '|').replace(/\|+/g, '|')]);
  deepEqual(rows, [['one', '|One|3 shops| with pre-orders|in 5 days|'], ['two', '|Two|2 shops| with pre-orders|tomorrow|'], ['three', `|Three|1 shop| with it in stock|${new Date((today() - 200) * 864e5).toUTCString().slice(8, 16)}|`], ['four', '|Four|4 shops| with it in stock|']]);
});

// ---------- the price of a pack ----------
const inside = (type, set, more) => packsInside({lang: 'English', type, set, key: `English|${type}|${set}`, name: `${set} ${type}`, ...more});
// what the site is like before anyone has checked the counts
function uncounted(look) { const all = [...COUNTS]; COUNTS.clear(); try { return look(); } finally { for (const [set, n] of all) COUNTS.set(set, n); } }
test('the packs in a product: only a count we know, for the plain English one', () => {
  const kinds = ['Booster Box', 'Elite Trainer Box', 'Pokémon Center ETB', 'Booster Bundle', 'Booster Pack', 'Sleeved Pack'], counts = set => kinds.map(type => inside(type, set));
  deepEqual([counts('Delta Reign'), counts('Ascended Heroes'), counts('Evolving Skies'), counts('Crown Zenith')], [[36, 9, 11, 6, 1, 1], [0, 9, 11, 6, 1, 1], [36, 8, 10, 0, 1, 1], [0, 10, 12, 6, 1, 1]]);
  equal(inside('Booster Box', 'Journey Together', {key: 'English|Booster Box|booster enhanced journey together'}), 36, 'the Enhanced box');
  for (const [type, set, more, why] of [['Tin', 'Delta Reign', {}, 'tins differ'], ['Build & Battle', 'Delta Reign', {}, 'no count for these'], ['Case / multi-buy', 'Delta Reign', {}, 'a case'], ['Booster Box', 'Team Up', {}, 'a set we haven’t checked'], ['Booster Box', '', {}, 'no set'],
    ['Booster Box', 'Delta Reign', {lang: 'Japanese', key: 'Japanese|Booster Box|Delta Reign'}, 'Japanese'], ['Booster Box', 'Delta Reign', {key: 'English|Booster Box|Delta Reign|half'}, 'half a box'], ['Booster Box', 'Journey Together', {key: 'English|Booster Box|booster enhanced journey together topper'}, 'an unusual box'],
    ['Booster Pack', 'Perfect Order', {key: 'English|Booster Pack|fun perfect'}, 'a small pack'], ['Booster Box', 'Delta Reign', {key: undefined}, 'a file from before it had the key']]) equal(inside(type, set, more), 0, why);
  const blister = name => inside('Blister', 'Pitch Black', {key: 'x', name});
  deepEqual(['Pitch Black Three-Booster Blister', 'Pitch Black 3 Pack Blister Binacle', '2-Pack Blister [Zarude]', 'Mega Evolutions 5 Pitch Black Three Booster Blister', 'Three Pack Booster Blister (2. Jolteon)', 'Pin Blister (2. Inteleon)', 'Checklane Blister', '13 Pack Blister', undefined].map(blister), [3, 3, 2, 3, 3, 0, 0, 0, 0]);
  equal(inside('Blister', 'Pitch Black', {name: '3-Pack Blister', lang: 'Korean'}), 0);
});
test('every set with a count is spelt the way the catalogue spells it', () => {
  const known = readFileSync(new URL('../catalog.py', import.meta.url), 'utf8').split('SETS = {')[1];
  for (const [set, counts] of COUNTS) { ok(known.includes(`"${set}": "`), set); ok(counts.length === 4 && counts.every(n => [0, 6, 8, 9, 10, 11, 12, 36].includes(n)), set); }
});
test('the best buy: the most packs, then the lower total, then the lower price', () => {
  equal(perPack(259.95, 36).toFixed(2), '7.22'); equal(perPack(259.95, 0), null);
  const p = (name, price, packs) => ({name, price, packs}), best = (list, budget) => { const b = bestBuy(list, budget); return b && [b.product.name, b.units, b.packs, Number(b.total.toFixed(2))]; };
  deepEqual(best([p('box', 260, 36), p('bundle', 55, 6), p('pack', 7.5, 1)], 300), ['pack', 40, 40, 300], 'to the cent');
  deepEqual(best([p('box', 260, 36), p('bundle', 55, 6)], 259.99), ['bundle', 4, 24, 220]);
  deepEqual(best([p('a', 50, 6), p('b', 45, 6)], 100), ['b', 2, 12, 90], 'the same packs for less');
  deepEqual(best([p('one', 10, 1), p('two', 19, 2)], 20), ['two', 1, 2, 19], 'the same packs for less, though each costs more');
  deepEqual(best([p('two', 20, 2), p('one', 10, 1)], 20), ['one', 2, 2, 20], 'the same packs for the same, to the cent');
  deepEqual([best([p('a', 100, 9)], 100), best([p('a', .1, 1)], .3)], [['a', 1, 9, 100], ['a', 3, 3, .3]], 'all of it, and adding cents up');
  deepEqual([best([p('a', 20, 0)], 100), best([p('a', 101, 9)], 100), best([], 100)], [null, null, null]);
});
test('Cheapest per pack: a way to sort, with what we can’t count last', () => {
  const items = [sold('Booster Box', 'Delta Reign', [288]), sold('Booster Pack', 'Delta Reign', [7.95, 9]), sold('Booster Bundle', 'Delta Reign', [60]), sold('Tin', 'Delta Reign', [5]), sold('Tin', 'Flowing Fists', [6, 7])].flat(), look = sort => search(group(world(items)), {...newFilters(), sort}).map(x => x.g.name);
  deepEqual(look('pack'), ['Delta Reign Booster Pack', 'Delta Reign Booster Box', 'Delta Reign Booster Bundle', 'Flowing Fists Tin', 'Delta Reign Tin']);
  const f = readFilters(new URLSearchParams('sort=pack')); equal(f.sort, 'pack'); equal(writeFilters(f), 'sort=pack');
  deepEqual(sorts().map(([, label]) => label), ['Most shops first', 'Just restocked', 'Cheapest first', 'Cheapest per pack', 'Dearest first']);
  uncounted(() => { equal(readFilters(new URLSearchParams('sort=pack')).sort, 'shops'); equal(sorts().length, 4); });
  equal(readFilters(new URLSearchParams('sort=low')).sort, 'low'); equal(readFilters(new URLSearchParams('sort=x')).sort, 'shops');
});
test('what each pack comes to, on a shelf, a tile and the product’s page', async () => {
  const best = (type, more) => { const [g] = group(world(sold(type, 'Delta Reign', [299], more))).values(); return [g, g.items[0]]; }, shown = (...a) => [html([bay(...best(...a))]), html([tile(...best(...a))])].map(s => /class="(?:tile-)?per-pack">([^<]*)</.exec(s)?.[1]);
  deepEqual(shown('Booster Box'), ['$8.31 a pack', '$8.31 a pack']);
  deepEqual([shown('Booster Box', {status: 'preorder'})[0], shown('Booster Box', {status: 'listed'})[0]], ['$8.31 a pack', '$8.31 a pack']);
  for (const [why, ...a] of [['one pack', 'Booster Pack'], ['sold out', 'Booster Box', {status: 'sold'}], ['no price', 'Booster Box', {status: 'sold', price: null}], ['unknown', 'Tin']]) deepEqual(shown(...a), [undefined, undefined], why);
  match((await open('/product/delta-reign-booster-box-english')).main, /<dl class="facts"><div><dt>Each of 36 packs<\/dt><dd>\$8\.33<\/dd><\/div><div><dt>Compared at/);
  match((await open('/type/booster-boxes')).main, /<span class="per-pack">\$8\.33 a pack<\/span><a class="b q"/, 'it’s in the page as sent');
  uncounted(() => { deepEqual(shown('Booster Box'), [undefined, undefined]); doesNotMatch(html(productView(best('Booster Box')[0], {still: true, checked: () => ''})), /Each of/); });
});
test('what a budget can buy: only prices more than one shop backs up', () => {
  const buys = (...lists) => packBuys(group(world(lists.flat())).values()).map(b => [b.g.name, b.packs, b.price, b.pre]), box = (prices, more) => sold('Booster Box', 'Delta Reign', prices, more), first = (list, more) => { Object.assign(list[0], more); return list; };
  deepEqual(buys(box([299, 310, 320])), [['Delta Reign Booster Box', 36, 299, false]]);
  deepEqual(buys(box([299, 310, 320], {status: 'preorder'})), [['Delta Reign Booster Box', 36, 299, true]]);
  deepEqual(buys(first(box([320, 299, 310], {status: 'preorder'}), {status: 'in'})), [['Delta Reign Booster Box', 36, 320, false]], 'in stock before pre-orders');
  deepEqual(buys(box([299, 310])), [], 'two shops');
  deepEqual(buys(first(box([299, 310, 320]), {store: 'Shop 2'})), [], 'two shops, one with it twice');
  deepEqual(buys(box([299, 310, 320], {status: 'listed'})), [], 'the shop doesn’t say it has any');
  deepEqual(buys(first(box([299, 310, 320]), {status: 'sold'})), [], 'one of the three is sold out');
  deepEqual([buys(box([180, 300, 320])).length, buys(box([179, 300, 320])).length], [1, 0], 'over 40% under the middle price is more likely a wrong match');
  deepEqual(buys(first(box([250, 300, 310, 320]), {store: 'Shop C'})), [['Delta Reign Booster Box', 36, 300, false]], 'its shop didn’t answer last time');
  deepEqual(buys(sold('Tin', 'Delta Reign', same(5))), [], 'nobody knows how many packs');
});
test('what a budget buys, in words, with the most packs first', () => {
  const things = [sold('Booster Pack', 'Chaos Rising', same(3, 7.15)), sold('Sleeved Pack', 'Chaos Rising', same(3, 7.95)), sold('Booster Box', 'Delta Reign', same(3, 299)), sold('Booster Box', 'Perfect Order', same(3, 259.95)), sold('Blister', 'Flowing Fists', same(3, 26), {status: 'preorder', name: 'Flowing Fists Three-Booster Blister'}),
    sold('Booster Bundle', 'Pitch Black', same(3, 54.99)), sold('Elite Trainer Box', 'Flowing Fists', same(3, 109.9), {status: 'preorder'}), sold('Pokémon Center ETB', 'Pitch Black', same(3, 90))].flat(), buys = packBuys(group(world(things)).values());
  const rows = (amount, from = buys) => budgetRows(from, amount).map(r => plain(html([buyRow(r)])).slice(1, -1));
  deepEqual(rows(300), ['41| packs|41 single packs of Chaos Rising, $293.15 all up', '36| packs|1 booster box of Perfect Order, $259.95 all up', '33| packs|11 three-pack blisters of Flowing Fists on pre-order, $286 all up',
    '30| packs|5 booster bundles of Pitch Black, $274.95 all up', '18| packs|2 Elite Trainer Boxes of Flowing Fists on pre-order, $219.80 all up']);
  deepEqual(rows(20), ['2| packs|2 single packs of Chaos Rising, $14.30 all up', '0| packs|Three-pack blisters start at $26, for Flowing Fists on pre-order', '0| packs|Booster bundles start at $54.99, for Pitch Black',
    '0| packs|Elite Trainer Boxes start at $109.90, for Flowing Fists on pre-order', '0| packs|Booster boxes start at $259.95, for Perfect Order']);
  equal(rows(10)[0], '1| pack|1 single pack of Chaos Rising, $7.15 all up');
  const [pack] = rows(30, packBuys(group(world([...sold('Sleeved Pack', 'Chaos Rising', same(3, 6.95)), ...sold('Booster Pack', 'Chaos Rising', same(3, 7.15))])).values())); equal(pack, '4| packs|4 sleeved packs of Chaos Rising, $27.80 all up');
  equal(rows(30, packBuys(group(world(sold('Blister', 'Prismatic Evolutions', same(3, 12), {name: 'Two-Booster Blister'}))).values()))[0], '4| packs|2 two-pack blisters of Prismatic Evolutions, $24 all up');
  const row = html([buyRow(budgetRows(buys, 300)[1])]); match(row, /^<li class="type-box"><a href="\/product\?id=English%7CBooster\+Box%7CPerfect\+Order">/); equal(row.match(/<i><\/i>/g).length, 36, 'a block for each pack'); match(row, /<span class="pack-blocks" aria-hidden="true">/);
  doesNotMatch(html([buyRow(budgetRows(buys, 20)[4])]), /pack-blocks/);
});
test('the budget tool on Home: only in the browser, and only when there’s something to buy', () => {
  const items = [...sold('Booster Pack', 'Chaos Rising', same(3, 7.15)), ...sold('Booster Box', 'Perfect Order', same(3, 259.95))], find = {search: h('form')};
  const tool = front(items, find);
  match(tool, /<section class="band budget"[^>]*><div class="section-head"><h2>What does your money get\?<\/h2><p>The best English set for each kind of product, if the shop lets you buy that many\. Postage is extra\.<\/p>/);
  match(tool, /<label for="budget">Your budget<\/label><p class="sum" aria-hidden="true"><span class="price">.*?<input type="range" id="budget" min="20" max="600" step="10" value="300" autocomplete="off" aria-valuetext="\$300, up to 41 packs">/);
  ok(tool.indexOf('Popular products') < tool.indexOf('What does your money get'), 'it’s under the tiles');
  doesNotMatch(front(items), /class="band budget"/, 'not in the page as sent'); doesNotMatch(shell, /What does your money get/);
  const page = homePage(find.search), box = page.box.children.find(c => c.attributes.class === 'band budget'), fill = items => { const data = world(items); page.fill(homeFacts(data, group(data)), {corner: () => null, checked: () => ''}); return box.hidden; };
  deepEqual([fill(items), fill(sold('Tin', 'Delta Reign', same(4))), fill(items), uncounted(() => fill(items))], [false, true, false, true]);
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
// how far some words go across, the same sum as in picture.mjs
const across = (font, text) => { const {about, letters, pairs, size} = FONTS[font]; return [...text].reduce((sum, c, i) => sum + about[letters.indexOf(c) * 5] + (i && (PAIRS[pairs][text[i - 1] + c] || 0) * size / 1000), 0); };
// What a picture says: its name, the price on the tag, up to two lines and two more beside the tag, and what's under it. `name` is the size of each of
// its lines and where it sits. The tag is as wide as its price, so what's beside it starts 40 dots after the last dark one.
function says(dots, name = [['name', 330]]) {
  const beside = dots[386].lastIndexOf(2) + 41, lines = (font, y, step) => { const all = []; for (let line; line = read(dots, font, beside, y + all.length * step);) all.push(line); return all; };
  const sign = read(dots, 'mark', 148, 465), from = 148 + (sign ? Math.round(across('mark', '$')) + 2 : 0), dollars = read(dots, 'price', from, 516), cents = read(dots, 'mark', from + Math.round(across('price', dollars)) + 5, 465);
  const where = lines('shop', 444, 40), more = lines('small', 446 + where.length * 40, 34);
  return [name.map(([font, y]) => read(dots, font, 61, y)).join(' / '), sign + dollars + (cents && '.' + cents), where.join(' / '), more.join(' / '), read(dots, 'small', 64, 600)];
}
const SHOWN = {name: 'Delta Reign Booster Box', price: '$1,300.95', where: 'Cheapest in stock, at Shop A', more: 'Typical price $1,339 across 17 shops', small: 'Postage not included', date: '31 December 2026', type: 'box', pre: false};
const drawn = more => look(Buffer.from(draw({...SHOWN, ...more})));

test('a product’s picture says its name, price, shop and date, and has our address', () => {
  const all = [SHOWN.name, SHOWN.price, SHOWN.where, SHOWN.more, SHOWN.small], first = Buffer.from(draw(SHOWN)), {dots} = look(first), date = Math.round(1136 - across('date', SHOWN.date));
  deepEqual(says(dots), all);
  equal(read(dots, 'date', date, 78), SHOWN.date, 'it ends at the right-hand side');
  const any = (top, bottom, left, right) => dots.slice(top, bottom).some(row => row.subarray(left, right).some(v => v !== row[0]));
  ok(any(40, 88, 64, 112) && any(48, 80, 126, 300) && !any(0, 88, 330, date - 4), 'our logo and name');
  ok(any(576, 606, 920, 1136), 'our address');
  deepEqual(says(drawn({name: 'Tin', price: 'Sold out', where: 'At Shop A', more: '', small: ''}).dots), ['Tin', 'Sold out', 'At Shop A', '', '']);
  ok(first.equals(Buffer.from(draw(SHOWN))), 'nothing is left over from the picture before');
});
test('a picture’s price is written the way the site writes it, on a tag that fits it', () => {
  const price = p => { const {dots} = drawn({price: p}); return [says(dots)[1], dots[386].lastIndexOf(2)]; };
  deepEqual(['$300', '$0.99', '$12.50', '$9,789', '$88,888.88'].map(p => price(p)[0]), ['$300', '$0.99', '$12.50', '$9,789', '$88,888.88']); // no cents when they're .00
  ok(price('$9')[1] < price('$9.95')[1] && price('$9.95')[1] < price('$1,234.50')[1]);
  const {dots} = drawn();
  ok(dots.slice(382, 554).every((row, y) => row[140] === 2 && row[63] === row[0] && (y > 29 && y < 142) === (row[64] === 2)) && dots[381][140] !== 2 && dots[554][140] !== 2, 'its left-hand corners are cut off, and it’s 172 dots tall');
  ok(dots[468].subarray(98, 115).some(v => v > 1 && v !== 2), 'and it has a hole');
});
test('a picture’s colours are the ones the site uses for each kind of product, and for pre-orders', () => {
  const css = readFileSync(new URL('../docs/style.css', import.meta.url), 'utf8'), named = Object.fromEntries([...css.slice(0, css.indexOf('*,*::before')).matchAll(/--([\w-]+):([^;}]+)/g)].map(m => m.slice(1))); // the light theme comes last
  const rgb = v => { v = v.replace(/^var\(--([\w-]+)\)$/, (_, n) => named[n]).slice(1); return (v.length === 3 ? [...v].map(c => c + c) : v.match(/../g)).map(c => parseInt(c, 16)); };
  const colours = more => { const all = drawn(more).colours; return n => [...all.subarray(n * 3, n * 3 + 3)]; }, kinds = Object.keys(GROUPS);
  equal(kinds.length, 6);
  for (const k of kinds) deepEqual(colours({type: k})(0), rgb(new RegExp(`\\.type-${k}\\{--type:([^}]+)\\}`).exec(css)[1]), k);
  const of = colours(), edge = /\.shelf-edge\{[^}]*linear-gradient\(([^,]+),(.+?) 38%,([^)]+)\)/.exec(css).slice(1).map(rgb), near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 3);
  deepEqual([of(1), of(2), colours({pre: true})(2)], [rgb('#fff'), rgb(named.tag), rgb(named['tag-pre'])]);
  deepEqual([0, 1, 2, 3, 4, 5].map(n => of(40 + n * 15)), ['tag-text', 'tag-text', 'text', 'text-muted', 'accent', 'tag-text'].map(n => rgb(named[n])), 'the name, logo, shop, small print, address and price');
  deepEqual([of(4), of(25)], [edge[0], edge[2]], 'the edge of the shelf');
  ok(near(of(12), edge[1]) && drawn().dots.slice(372, 394).every((row, n) => row.subarray(700).every(v => v === 4 + n)));
  for (const [type, kind] of [...Object.entries(GROUPS).flatMap(([kind, {types}]) => types.map(type => [type, kind])), ['Something new', 'collection']]) for (const status of ['in', 'preorder']) {
    const words = pictureWords({name: type, type, set: 'Delta Reign', lang: 'English', total: 1, items: [listing({status})]}, NOW);
    deepEqual([words.type, words.pre], [kind, status === 'preorder'], type);
  }
});
test('long names get smaller, then stop in dots, and nothing runs into anything else or off the side', () => {
  const said = (more, lines) => says(drawn(more).dots, lines), two = [['name', 242], ['name', 330]], long = n => Array.from({length: n}, (_, i) => ['long', 330 - (n - 1 - i) * 60]);
  equal(said({name: 'Ascended Heroes Elite Trainer Box'}, two)[0], 'Ascended Heroes / Elite Trainer Box'); // as even as two lines can be
  equal(said({name: 'Shrouded Fable Kingdra ex Special Illustration Collection'}, two)[0], 'Shrouded Fable Kingdra ex / Special Illustration Collection');
  equal(said({name: '30th Celebration Umbreon ex Deluxe Deck Set (Simplified Chinese)'}, long(2))[0], '30th Celebration Umbreon ex Deluxe / Deck Set (Simplified Chinese)');
  equal(said({name: '(Decidueye/Incineroar/Primarina) Tin'}, long(1))[0], '(Decidueye/Incineroar/Primarina) Tin', 'no word is broken if it fits in the smaller size');
  equal(said({name: 'Dream Painting Vol.2 – Water Ecology Figurine Set (Simplified Chinese) (Display Case (12 Boxes)) and more words than there is room for on three lines'}, long(4))[0],
    'Dream Painting Vol.2 – Water Ecology / Figurine Set (Simplified Chinese) (Display / Case (12 Boxes)) and more words than there / is room for on three lines');
  equal(said({name: 'AV'.repeat(10) + 'A'})[0], 'AV'.repeat(10) + 'A'); // these fit on one line because they sit so close together
  match(said({name: 'word '.repeat(80)}, long(4))[0], /^((word )+\/ ){3}(word )+\w+…$/);
  equal(said({price: '$190', where: 'Cheapest in stock, at The Pokémon Boys Collectables'})[2], 'Cheapest in stock, at The Pokémon Boys / Collectables');
  match(said({more: 'word '.repeat(60)})[3], /^(word )+\/ (word )+\w*…$/, 'two lines at most, so it never reaches the postage');
  for (let n = 0; n < 6; n++) match(said({where: 'i'.repeat(n) + ' a, (b)'.repeat(40)})[2], /[ab)]…$/, 'wherever it stops, not after a space, a comma or an opening bracket');
  for (const name of ['W'.repeat(200), 'word '.repeat(80), NASTY.repeat(3), 'gjpqy '.repeat(6), 'Tin', '光', '']) for (const price of ['$88,888.88', '$1', 'Sold out']) {
    const {dots} = drawn({name, price, where: 'Wy'.repeat(60), more: 'Wy'.repeat(60)}), end = dots[386].lastIndexOf(2) + 1, same = (rows, what) => ok(rows.every(row => row.every(v => v === row[0])), `${what}: ${name.slice(0, 20)} ${price}`);
    ok(end > 200 && end < 760, 'the tag leaves room for what’s beside it');
    ok(dots.every(row => row.subarray(0, 56).every(v => v === row[0]) && row.subarray(1141).every(v => v === row[0])), 'the sides are clear');
    same(dots.slice(362, 372), 'so is the space under the name'); same(dots.slice(92, 96), 'and over it');
    same(dots.slice(394, 568).map(row => row.subarray(end, end + 38)), 'and beside the tag'); same(dots.slice(568, 574), 'and under it all');
  }
});
test('letters we don’t have become plain ones, or are left out with their brackets', () => {
  const said = (name, font) => says(drawn({name}).dots, [[font, 330]])[0];
  equal(said('🎄 AVATAR Pokémon Tin｜Ťo (光) 5', 'name'), 'AVATAR Pokémon Tin|To 5');
  equal(said('Poke\u0301mon\u00a0 Tin', 'name'), 'Pokémon Tin');
  equal(said('🎄 Pokémon Tin™ ｜ Flabébé Ö 5½', 'long'), 'Pokémon Tin™ | Flabébé Ö 5½'); // the biggest size doesn't have all of these
  equal(said('Tin™', 'long'), 'Tin™');
});
test('what a picture says depends on who has it, and it never names a dearer shop', () => {
  const words = (items, releases) => { const g = json(dated(items, releases), 'product/delta-reign-booster-box-english.json'); return pictureWords(fromFile(g), Date.parse('2026-11-30T14:01Z') / 1000); }, at = (store, price, status = 'in') => listing({store: 'Shop ' + store, price, status});
  const many = words([at('A', 10), at('B', 20), at('D', 30), at('E', 40), at('F', 50), at('G', 5, 'preorder')]);
  deepEqual(many, {name: 'Delta Reign Booster Box', price: '$10', where: 'Cheapest in stock, at Shop A', more: 'Typical price $30 across 5 shops', small: 'Postage not included', date: '1 December 2026', type: 'box', pre: false}); // the day it was in Brisbane when the prices were checked
  const some = (...list) => { const {price, where, more, small} = words(...list); return [price, where, more, small].filter(Boolean).join(' / '); };
  equal(some([at('A', 10)]), '$10 / In stock at Shop A / Postage not included');
  equal(some([at('A', 1234.5, 'listed'), at('B', 9, 'sold')]), '$1,234.50 / Check stock with Shop A / Postage not included');
  equal(some([at('C', 10), at('B', 20)]), '$10 / Cheapest in stock, at Shop C / This price may be out of date / Postage not included'); // Shop C didn't answer last time
  equal(some([at('A', 10, 'preorder')], [release('Delta Reign', 5, {date: '2099-02-06'})]), '$10 / Pre-order at Shop A / Comes out on 6 February 2099 / Postage not included');
  equal(some([at('A', 10, 'preorder')], [release('Delta Reign', -3)]), '$10 / Pre-order at Shop A / Postage not included'); // it's out already
  equal(some([at('A', 10, 'sold')]), 'Sold out / At Shop A');
  equal(some([at('C', 10, 'sold'), at('B', 20, 'sold')]), 'Sold out / At both shops that list it');
  equal(some([at('A', 10, 'sold'), at('B', 20, 'sold'), at('D', null, 'sold')]), 'Sold out / At all 3 shops that list it');
});
test('a product’s page leads to its picture, and the address changes when the words do', async () => {
  const path = '/product/delta-reign-booster-box-english', tag = p => /<meta property="og:image" content="https:\/\/pokeprice\.org(\/[^"]*)">\s+<meta property="og:image:width" content="1200">\s+<meta property="og:image:height" content="630">\s+<meta property="og:image:alt" content="([^"]*)">/.exec(p.head) || [];
  const page = await open(path), [, link, alt] = tag(page);
  match(link, /^\/picture\/delta-reign-booster-box-english\.png\?[a-z0-9]+$/);
  match(alt, /^Delta Reign Booster Box, \$300\. Cheapest in stock, at Shop A\. Postage not included\. \d+ [A-Z][a-z]+ 20\d\d$/);
  const r = await open(link);
  deepEqual([r.status, r.headers.get('content-type'), r.headers.get('cache-control'), r.headers.get('x-content-type-options')], [200, 'image/png', 'public, max-age=600', 'nosniff']);
  deepEqual(says(look(r.bytes).dots), ['Delta Reign Booster Box', '$300', 'Cheapest in stock, at Shop A', '', 'Postage not included']);
  const g = fromFile(json(files, 'product/delta-reign-booster-box-english.json')), same = pictureWords(g, g.checked);
  equal(pictureLink(g, same), link); // the Share button in the browser works it out the same way
  for (const more of [{price: '$299'}, {where: 'Cheapest in stock, at Shop B'}, {date: '1 January 2020'}]) ok(pictureLink(g, {...same, ...more}) !== link, JSON.stringify(more));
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
    equal(says(look(cheaper.bytes).dots)[1], '$290');
    equal(pictures().length, 2);
    ok(!cheaper.bytes.equals(first.bytes));
  } finally { files.set(file, was); }
});
test('Cloudflare is told the pictures need its Node library', () => {
  match(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'), /"compatibility_flags": \["nodejs_compat"\]/);
});

// ---------- visitor counts ----------
const PHONE = 'Mozilla/5.0 (Linux; Android 14; CUBOT X70) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36';
async function sendCount(what, {origin = 'https://pokeprice.org', agent = PHONE, method = 'POST', ip = '203.0.113.9', env} = {}) {
  const saved = [], later = [], body = typeof what === 'string' ? what : JSON.stringify(what);
  globalThis.fetch = async (url, options) => { saved.push({url: String(url), ...options, body: JSON.parse(options.body)}); return new Response(null, {status: 204}); };
  try {
    const r = await worker.fetch(new Request('https://pokeprice.org/count', {method, body: method === 'POST' ? body : undefined, headers: {Origin: origin, 'User-Agent': agent, 'Content-Length': String(body.length), 'CF-Connecting-IP': ip, Cookie: 'a=b', Referer: 'https://pokeprice.org/browse?q=secret'}}),
      {ASSETS: {fetch: async () => new Response(shell)}, ...env}, {waitUntil: p => later.push(p)});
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
test('a browser that asked not to be counted sends nothing, until it asks to be counted again', async () => {
  const had = ['localStorage', 'navigator', 'performance', 'location'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]), kept = new Map(), sent = [], on = {}, give = (k, value) => Object.defineProperty(globalThis, k, {value, configurable: true, writable: true});
  let full = false;
  const link = {closest: () => ({href: 'https://www.shop.example/a'})}, took = () => sent.splice(0);
  try {
    give('localStorage', {getItem: k => kept.get(k) ?? null, setItem(k, v) { if (full) throw new Error('full'); kept.set(k, v); }, removeItem: k => kept.delete(k)});
    give('navigator', {sendBeacon: (to, what) => sent.push([to, JSON.parse(what)])});
    give('performance', {getEntriesByType: () => [{type: 'navigate'}]});
    give('location', {origin: 'https://pokeprice.org'});
    Object.assign(document, {referrer: '', addEventListener: (name, f) => { on[name] = f; }});
    const counts = await import('../.site/count.js');
    counts.page('/my-visits');
    deepEqual([counts.counted(), took()], [true, []], 'looking at the switch isn’t a visit');
    counts.setCounted(false);
    counts.page('/browse'); on.click({target: link, type: 'click', detail: 1}); on.auxclick({target: link, type: 'auxclick', button: 1});
    deepEqual([counts.counted(), took(), [...kept]], [false, [], [['pp-uncounted', 'yes']]]);
    counts.setCounted(true);
    counts.page('/shops'); on.click({target: link, type: 'click', detail: 1});
    deepEqual([counts.counted(), took(), kept.size], [true, [['/count', {page: '/shops', visit: false}], ['/count', {shop: 'shop.example'}]], 0]);
    full = true;
    throws(() => counts.setCounted(false), 'the page has to say so');
    give('localStorage', {getItem() { throw new Error('blocked'); }});
    equal(counts.counted(), true);
  } finally { delete document.referrer; delete document.addEventListener; for (const [k, was] of had) if (was) Object.defineProperty(globalThis, k, was); else delete globalThis[k]; }
});
test('the page for not being counted opens, and search engines are asked to leave it out', async () => {
  const p = await open('/my-visits');
  deepEqual([p.status, hidden(p)], [200, true]);
  match(readFileSync(new URL('../docs/legal.js', import.meta.url), 'utf8'), /href: '\/my-visits'/, 'the iPhone app has no address bar, so something has to link to it');
});
test('the browser, the worker and the database agree on what counts', async () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261231000000_counts.sql', import.meta.url), 'utf8'), code = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
  equal(/p_page ~ '([^']+)'/.exec(sql)[1], /PAGES = \/(.+?)\/, SHOP/.exec(code)[1].replaceAll('\\/', '/'));
  equal(/p_shop ~ '([^']+)'/.exec(sql)[1], /SHOP = \/(.+?)\/;/.exec(code)[1].replace('(?=.{4,100}$)', ''));
  const {PRIVATE, APP} = await import('./pages.mjs');
  for (const page of Object.keys({...PRIVATE, ...APP})) ok(/^[a-z-]{1,20}$/.test(page), page); // each of the site's own pages can be counted
});

// ---------- the Unsubscribe button email apps show ----------
async function stops(query, method = 'POST') {
  const saved = [];
  globalThis.fetch = async (url, options) => { saved.push([String(url).split('/').at(-1), JSON.parse(options.body)]); return new Response('true'); };
  try { const r = await worker.fetch(new Request('https://pokeprice.org/unsubscribe?' + query, {method, body: method === 'POST' ? 'List-Unsubscribe=One-Click' : undefined}), {ASSETS: {fetch: async () => new Response(shell)}}, {waitUntil() {}}); return {status: r.status, to: r.headers.get('Location'), saved}; } finally { globalThis.fetch = real; }
}
test('the Unsubscribe button works without a page, and the one in the price report only stops that email', async () => {
  const code = '0b0bf219-0000-4000-8000-000000000001';
  deepEqual(await stops('token=' + code), {status: 200, to: null, saved: [['unsubscribe', {p_token: code}]]});
  deepEqual(await stops(`token=${code}&only=report`), {status: 200, to: null, saved: [['unsubscribe', {p_token: code, p_only: 'report'}]]});
  deepEqual((await stops(`token=${code}&only=everything`)).saved, [['unsubscribe', {p_token: code}]], 'anything else stops them all');
  deepEqual(await stops('token=nonsense&only=report'), {status: 400, to: null, saved: []});
  deepEqual(await stops(`token=${code}&only=report`, 'GET'), {status: 302, to: `https://pokeprice.org/unsubscribe#token=${code}&only=report`, saved: []}, 'in a browser, the page asks');
  equal((await stops('token=' + code, 'GET')).to, 'https://pokeprice.org/unsubscribe#token=' + code);
});

// ---------- reports of wrong matches ----------
const WORDS = {product: 'English|Booster Box|Delta Reign', url: 'https://shop.example/1?a=b', why: 'product', note: 'It’s a “tin”'};
async function sendReport(what, {origin = 'https://pokeprice.org', method = 'POST', answer = 204, stream, env} = {}) {
  const saved = [], body = stream || (typeof what === 'string' ? what : JSON.stringify(what)), quiet = console.error, lines = [];
  globalThis.fetch = async (url, options) => { saved.push({url: String(url), ...options, body: JSON.parse(options.body)}); if (!answer) throw new Error('down'); return new Response(null, {status: answer}); };
  console.error = (...a) => lines.push(a.join(' '));
  try {
    const r = await worker.fetch(new Request('https://pokeprice.org/wrong-match', {method, duplex: 'half', body: method === 'POST' ? body : undefined, headers: {Origin: origin, 'User-Agent': PHONE, 'CF-Connecting-IP': '203.0.113.9', Cookie: 'a=b', Referer: 'https://pokeprice.org/product/x'}}),
      {ASSETS: {fetch: async () => new Response(shell)}, ...env}, {waitUntil() {}});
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

// ---------- only the site may count or report ----------
test('counts and reports carry the site’s key, and nothing else ever does', async () => {
  const env = {WORKER_KEY: ' a-made-up-key\n'}; // pasted with a space and a new line
  for (const r of [await sendCount({page: '/'}, {env}), await sendReport(WORDS, {env})]) deepEqual([r.status, r.saved[0].headers['X-Worker-Key'], [...r.headers.values()].join().includes('made-up')], [204, 'a-made-up-key', false]);
  for (const r of [await sendCount({page: '/'}), await sendReport(WORDS)]) deepEqual(Object.keys(r.saved[0].headers).sort(), ['Content-Type', 'apikey'], 'without one, they’re sent as before');
  let sent;
  globalThis.fetch = async (url, options) => { sent = options.headers; return new Response('true'); };
  try { await worker.fetch(new Request('https://pokeprice.org/unsubscribe?token=0b0bf219-0000-4000-8000-000000000001', {method: 'POST'}), {...env, ASSETS: {}}, {waitUntil() {}}); } finally { globalThis.fetch = real; }
  deepEqual(Object.keys(sent).sort(), ['Content-Type', 'apikey'], 'unsubscribing has a code of its own');
  const sql = readFileSync(new URL('../supabase/migrations/20270102000000_site_only.sql', import.meta.url), 'utf8');
  match(sql, /'x-worker-key'/); equal(sql.match(/perform stats\.from_site\(\);/g).length, 2);
  for (const file of ['config.js', 'index.html', '_headers']) doesNotMatch(readFileSync(new URL('../.site/' + file, import.meta.url), 'utf8'), /WORKER_KEY|X-Worker-Key/i, file);
});
test('one internet address can only send so many a minute', async () => {
  const limit = (answer, asked = []) => ({asked, limit: async ({key}) => { asked.push(key); if (answer === 'broken') throw new Error('no answer'); return {success: answer}; }});
  for (const [answer, status, saved] of [[true, 204, 1], [false, 429, 0], ['broken', 204, 1]]) {
    const counts = limit(answer), reports = limit(answer), a = await sendCount({page: '/'}, {env: {COUNTS: counts}}), b = await sendReport(WORDS, {env: {REPORTS: reports}});
    for (const r of [a, b]) deepEqual([r.status, r.saved.length, r.headers.get('retry-after')], [status, saved, status === 429 ? '60' : null], String(answer));
    deepEqual([counts.asked, reports.asked], [['203.0.113.9'], ['203.0.113.9']]);
  }
  // a whole household, or one person's block, counts as one
  const of = async ip => { const counts = limit(true); await sendCount({page: '/'}, {ip, env: {COUNTS: counts}}); return counts.asked[0]; };
  deepEqual([await of('2001:db8:1:2:3:4:5:6'), await of('2001:db8:1:2::9'), await of('2001:db8::1'), await of('::1')], ['2001:db8:1:2', '2001:db8:1:2', '2001:db8:0:0', '0:0:0:0']);
  const not = limit(true);
  await sendCount({page: '/'}, {agent: 'Googlebot/2.1', env: {COUNTS: not}}); await sendCount({page: '/?'}, {env: {COUNTS: not}}); await sendReport({}, {env: {REPORTS: not}}); await sendReport(WORDS, {origin: 'https://elsewhere.example', env: {REPORTS: not}});
  deepEqual(not.asked, [], 'what’s refused anyway doesn’t use any up');
  const set = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  for (const name of ['COUNTS', 'REPORTS']) match(set, new RegExp(`"name": "${name}", "namespace_id": "\\d+", "simple": {"limit": \\d+, "period": 60}`));
  equal((await sendReport(WORDS, {answer: 429})).headers.get('retry-after'), null, 'the day’s limit says tomorrow, not in a minute');
});

// ---------- the watchlist ----------
test('how far a product is from the price someone waits for', () => {
  const at = (...items) => ({items: items.map(([status, price]) => ({status, price}))}), way = (g, w) => { const t = towards(g, w); return t && [t.best.status, t.best.price, t.left, Number(t.share.toFixed(3))]; };
  deepEqual(way(at(['in', 65], ['in', 70]), {target: 50}), ['in', 65, 15, .769]);
  deepEqual(way(at(['in', 59.99]), {target: '59.98'}), ['in', 59.99, .01, 1]); // to the cent, and the database can send a price as text
  deepEqual(way(at(['in', 65]), {target: 80}), ['in', 65, 0, 1]);
  deepEqual(way(at(['in', 65], ['preorder', 60]), {target: 50}), ['in', 65, 15, .769]);
  deepEqual(way(at(['in', 65], ['preorder', 60]), {target: 50, count_preorders: true}), ['preorder', 60, 10, .833]);
  for (const [why, g, w] of [['no target', at(['in', 65]), {}], ['not in stock', at(['listed', 40], ['sold', 30]), {target: 50}], ['only on pre-order', at(['preorder', 60]), {target: 50}], ['nowhere', at(), {target: 50}], ['no price', at(['in', Infinity]), {target: 50}]]) equal(way(g, w), null, why);
});

// The page itself, from the same code as in the browser, with a pretend account. `rows` is what the database has for it.
const find = (e, fits) => [e].flat(3).flatMap(x => x?.children ? [...(fits(x) ? [x] : []), ...find(x.children, fits)] : []), classed = c => x => (x.attributes.class || '').split(' ').includes(c);
const say = e => { const parts = x => [x].flat(3).flatMap(x => x?.children ? x.attributes['aria-hidden'] ? [] : parts(x.children) : x || x === 0 ? [String(x)] : []); return parts(e).join(' ').replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim(); }; // as a screen reader has it
let account, database = {};
async function watchlist(rows, items, {own = {}, checks = () => true, past = {}, page = 'watchlist'} = {}) {
  if (!account) {
    const keep = more => { const m = new Map(more); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)}; }, query = table => { const q = {then: done => done({data: database[table] || [], error: null})}; for (const step of ['select', 'order', 'eq', 'not', 'limit']) q[step] = () => q; return q; };
    let tell;
    globalThis.window = {localStorage: keep([['pp-session', '{"access_token":"x"}']]), sessionStorage: keep(), supabase: {createClient: () => ({from: query, auth: {onAuthStateChange: fn => { tell = fn; }, signInWithPassword: async () => { tell('SIGNED_IN', {access_token: 'x', user: {id: 'me', email: 'me@example.com'}}); return {}; }}})}};
    document.head = {append: script => queueMicrotask(script.onload)};
    account = await import('../docs/account.js');
    await account.logIn('me@example.com', 'x', true);
    while (!account.user) await new Promise(r => setTimeout(r, 2));
  }
  database = {watches: rows.map((w, id) => ({id: 'w' + id, kind: 'product', shop_id: null, links: [], alert: null, target: null, percent: null, count_preorders: false, hit_at: null, created_at: '2026-12-30T00:00:00Z', ...w})), alert_settings: [{email_on: true, drops: true, targets: true, back_in_stock: true, ...own}]};
  await account.refresh();
  const pages = await import('../docs/account-pages.js'), alerts = await import('../docs/alert-pages.js'), data = world(items), main = {children: [], contains: () => false, querySelector: () => null, replaceChildren(...all) { this.children = all; }};
  const site = {main, data, groups: group(data), past, checks, releases: () => [], shopName: id => Object.keys(data.stores).find(s => slug(s) === id) || id, toast() {}, checked: () => 'Prices checked', shopLink: () => h('a', {class: 'b'}, 'Buy')};
  pages.use(site); alerts.use(site); pages[page]();
  const bays = find(main.children, x => x.tag === 'article');
  return {main, bays, named: n => bays.find(b => say(find(b, x => x.tag === 'h3')) === n), under: n => say(find(bays[n], classed('price-ask'))), tabs: find(main.children, classed('chip')).map(say), page: say(main.children)};
}
const DR = 'English|Booster Box|Delta Reign', FF = 'English|Booster Box|Flowing Fists', wants = (target, more) => ({term: DR, label: 'Delta Reign Booster Box', alert: 'target', target, ...more});
test('the watchlist has each product once, however many ways it’s watched', async () => {
  const box = {term: DR, label: 'Delta Reign Booster Box'}, stock = [...sold('Booster Box', 'Delta Reign', [299, 310, 330]), ...sold('Booster Box', 'Flowing Fists', [280], {status: 'preorder'})];
  const {bays, named, tabs, page} = await watchlist([{...box, alert: 'target', target: 250}, {...box, shop_id: 'shop-2', alert: 'stock'}, {...box, shop_id: 'shop-3', alert: 'target', target: 330}, {...box, shop_id: 'old-shop'}, {term: FF, label: 'Flowing Fists Booster Box', shop_id: 'shop-1'}], stock, {checks: id => id !== 'old-shop'});
  equal(bays.length, 2);
  const dr = named('Delta Reign Booster Box'), ff = named('Flowing Fists Booster Box'), about = b => say(find(b, classed('bay-info')));
  match(about(dr), /^Delta Reign Booster Box \$299 In stock Best at Shop 1, in stock at 3 shops \$8\.31 a pack Email me at \(\$\) for Delta Reign Booster Box More alert choices for Delta Reign Booster Box \$49 to go Also at /);
  deepEqual(find(find(dr, classed('also')), x => x.tag === 'li').map(say), ['old-shop We no longer check this shop, so this watch is paused. Remove Delta Reign Booster Box at old-shop', 'Shop 2 $310 In stock or pre-order opens Edit Delta Reign Booster Box at Shop 2', 'Shop 3 $330 $330 or less, reached Edit Delta Reign Booster Box at Shop 3']);
  match(about(ff), /^Flowing Fists Booster Box \$280 Pre-order At Shop 1\. You only watch this shop\. /);
  deepEqual(tabs, ['All (2)', 'All shops (1)', 'One shop (2)', 'Target reached (1)']); match(page, /2 items\. \$299 to buy the 1 in stock today\./); doesNotMatch(page, /Pre-order emails|Watched searches/);
  equal(find(dr, x => x.attributes['aria-pressed'])[0].attributes['aria-label'], 'Watch Delta Reign Booster Box'); equal(find(ff, x => x.attributes['aria-pressed'])[0].attributes['aria-label'], 'Watch Flowing Fists Booster Box at Shop 1');
  const {bays: [only]} = await watchlist(Array.from({length: 6}, (_, k) => ({...box, shop_id: 'shop-' + (k + 1)})), sold('Booster Box', 'Delta Reign', [299, 310, 330, 340, 350, 360]));
  match(about(only), /At Shop 1, the cheapest of the 6 shops you watch /); equal(find(find(only, x => x.tag === 'details'), x => x.tag === 'li').length, 3); match(about(only), /Shop 3 .* 3 more shops Shop 4 /);
});
test('the watchlist says whose price it is, and how the other shops are going', async () => {
  const box = {term: DR, label: 'Delta Reign Booster Box'}, at = (...all) => all.map(([n, price, status = 'in']) => ({...sold('Booster Box', 'Delta Reign', [price])[0], store: 'Shop ' + n, status})), one = (n, more) => ({...box, shop_id: 'shop-' + n, ...more});
  const about = async (rows, items, how) => { const {bays: [b]} = await watchlist(rows, items, how); return [say(find(b, classed('bay-info'))[0].children.filter(x => ['price-tag', 'st', undefined].some(c => c ? classed(c)(x) : x.tag === 'span'))), find(find(b, classed('also')), x => x.tag === 'li').map(say).join(' / '), find(b, x => x.tag === 'details').length]; };
  for (const [rows, items, ...want] of [
    [[box], at([1, 299], [2, 250, 'preorder'], [3, 200, 'sold']), '$299 In stock Best at Shop 1 $8.31 a pack', '', 0],
    [[box], at([1, 299], [2, 310], [3, 250, 'preorder'], [4, 200, 'sold']), '$299 In stock Best at Shop 1, in stock at 2 shops $8.31 a pack', '', 0],
    [[one(1)], at([1, 299, 'sold'], [2, 310]), '$299 Sold out Last price at Shop 1. You only watch this shop.', '', 0],
    [[one(1)], at([1, null, 'sold'], [2, 310]), 'No price Sold out At Shop 1. You only watch this shop.', '', 0],
    [[one(5)], at([1, 299]), 'Not listed now at shop-5. You only watch this shop.', '', 0],
    [[one(1), one(2), one(3)], at([1, 250, 'sold'], [2, 310], [3, 300]), '$300 In stock At Shop 3, the cheapest of the 3 shops you watch $8.33 a pack', 'Shop 1 Sold out, was $250 Your general settings Edit Delta Reign Booster Box at Shop 1 / Shop 2 $310 Your general settings Edit Delta Reign Booster Box at Shop 2', 0],
    [[box, one(1), one(2), one(3)], at([1, null, 'sold'], [2, 310, 'preorder'], [4, 299]), '$299 In stock Best at Shop 4 $8.31 a pack', 'Shop 1 Sold out Your general settings Edit Delta Reign Booster Box at Shop 1 / Shop 2 $310, pre-order Your general settings Edit Delta Reign Booster Box at Shop 2 / shop-3 Not listed there now Your general settings Edit Delta Reign Booster Box at shop-3', 0],
  ]) deepEqual(await about(rows, items), want);
  const paused = [one(1)], none = {checks: () => false}, {bays: [b]} = await watchlist(paused, at([1, 299]), none);
  deepEqual(await about(paused, at([1, 299]), none), ['We no longer check Shop 1, so this watch is paused.', '', 0]);
  deepEqual([find(b, classed('price-ask')).length, find(b, classed('price-tag')).length, say(find(b, x => x.tag === 'button').slice(1, 2))], [0, 0, 'Remove Delta Reign Booster Box at Shop 1']);
});
test('the watchlist shows a week’s change for all shops, with the biggest drop first', async () => {
  const box = {term: DR, label: 'Delta Reign Booster Box'}, fists = {term: FF, label: 'Flowing Fists Booster Box'}, stock = [...sold('Booster Box', 'Delta Reign', [299]), ...sold('Booster Box', 'Flowing Fists', [210])], past = {[DR]: [[on(-20), 350]], [FF]: [[on(-20), 300]]};
  const {bays, main} = await watchlist([box, fists], stock, {past}), about = b => say(find(b, classed('bay-info')));
  match(about(bays[0]), /^Flowing Fists Booster Box \$210 In stock At Shop 1 ▼ 30% since last week \$5\.83 a pack Email me/); match(about(bays[1]), /^Delta Reign Booster Box \$299 In stock At Shop 1 ▼ 15% since last week /);
  deepEqual([find(main.children, x => /^h[1-6]$/.test(x.tag)).map(x => x.tag + ' ' + say(x)), document.title], [['h1 Your shelf', 'h2 Products you watch', 'h3 Flowing Fists Booster Box', 'h3 Delta Reign Booster Box'], 'Watchlist, PokePrice']);
  match(about((await watchlist([{...box, shop_id: 'shop-1'}], stock, {past})).bays[0]), /At Shop 1\. You only watch this shop\. \$8\.31 a pack Email me/, 'the history is for every shop, so it says nothing about one');
  match(about((await watchlist([box], stock, {past: {[DR]: [[on(-20), 299]]}})).bays[0]), /At Shop 1 \$8\.31 a pack Email me/, 'the same price as last week');
});
test('the watchlist keeps what no shop lists any more', async () => {
  for (const [term, label, words, art] of [['Japanese|Booster Box|Delta Reign', 'Delta Reign Booster Box', 'Delta Reign Booster Box Japanese', ['box', 'Delta Reign']], ['English|Booster Box|delta enhanced reign', 'Delta Reign Enhanced Booster Box', 'Delta Reign Enhanced Booster Box', ['box', '']], ['Klingon|Tin|Old', '<b>Old</b> Tin', '<b>Old</b> Tin', ['collection', '']]]) {
    const {bays: [b]} = await watchlist([{term, label}], []);
    equal(say(find(b, classed('bay-info'))), `${words} No shop we check lists it now Email me at ($) for ${label} More alert choices for ${label} Your general settings apply.`);
    deepEqual([find(b, x => x.tag === 'img')[0].attributes.src, find(b, x => x.tag === 'button').map(say)], [drawing(...art), ['', `More alert choices for ${label}`]], 'nothing to compare');
  }
});
test('the dashboard has what hit their price, what it would cost, and the last 30 days', async () => {
  const box = {term: DR, label: 'Delta Reign Booster Box'}, fists = {term: FF, label: 'Flowing Fists Booster Box'}, stock = [...sold('Booster Box', 'Delta Reign', [299, 310]), ...sold('Booster Box', 'Flowing Fists', [210])], past = {[DR]: [[on(-20), 350], [on(-3), 320]], [FF]: [[on(-20), 300], [on(-9), 210]]};
  for (const [rows, sparks, words] of [
    [[wants(300), fists], 2, '1 item hit your price Prices checked Add something to watch At your price Delta Reign Booster Box At Shop 1. Your target is $300. $299 Buy See all shops Your watchlist Open watchlist 2 items. $509 to buy them all today. ▼ $51 since last week. Delta Reign Booster Box At Shop 1 $299 ▼ 15% Flowing Fists Booster Box At Shop 1 $210 No change'],
    [[{...box, shop_id: 'shop-2'}, fists], 1, 'Hi, me@example.com Prices checked Add something to watch Your watchlist Open watchlist 2 items. $520 to buy them all today. Delta Reign Booster Box At Shop 2 $310 Flowing Fists Booster Box At Shop 1 $210 No change'],
    [[box, {...fists, shop_id: 'shop-9'}], 1, 'Delta Reign Booster Box is down 15% this week Prices checked Add something to watch Your watchlist Open watchlist 2 items. $299 to buy the 1 in stock today. ▼ $51 since last week. Delta Reign Booster Box At Shop 1 $299 ▼ 15% Flowing Fists Booster Box Not listed there now'],
    [[{...box, shop_id: 'gone'}, {term: 'English|Tin|Old', label: 'Old Tin'}], 0, 'Hi, me@example.com Prices checked Add something to watch Your watchlist Open watchlist 2 items. None are in stock today. Delta Reign Booster Box We no longer check this shop, so this watch is paused. Old Tin No shop we check lists it now'],
  ]) { const {main, page} = await watchlist(rows, stock, {past, page: 'dashboard', checks: id => id !== 'gone'}); deepEqual([page, find(main.children, x => x.tag === 'svg' && String(x.attributes.class).startsWith('spark')).length], [words, sparks]); }
});
test('the watchlist says how far each price has to go, and what we’d email about', async () => {
  const box = (prices, more) => sold('Booster Box', 'Delta Reign', prices, more), ask = 'Email me at ($) for Delta Reign Booster Box More alert choices for Delta Reign Booster Box ', pre = {count_preorders: true}, both = (now, later) => [...box([now]), listing({store: 'Shop 9', key: DR, status: 'preorder', price: later})];
  for (const [why, row, items, words] of [
    ['no alert', wants(null, {alert: null}), box([299]), 'Your general settings apply.'],
    ['on its way', wants(250), box([299.95]), '$49.95 to go'],
    ['there', wants(299), box([299]), 'At your price now'],
    ['only on pre-order', wants(300), box([299], {status: 'preorder'}), 'Waiting for stock'],
    ['pre-orders count', wants(300, pre), box([299], {status: 'preorder'}), 'At your price now Pre-orders count too.'],
    ['a cheaper pre-order is there', wants(300, pre), both(320, 290), 'At your price now $290 on pre-order at Shop 9 Pre-orders count too.'],
    ['a cheaper pre-order is nearer', wants(300, pre), both(320, 310), '$10 to go From $310 on pre-order at Shop 9 Pre-orders count too.'],
    ['none of either', wants(300, pre), box([299], {status: 'sold'}), 'Waiting for stock or a pre-order Pre-orders count too.'],
    ['sold out', wants(300), box([299], {status: 'sold'}), 'Waiting for stock'],
    ['the shop has to be asked', wants(300), box([299], {status: 'listed'}), 'Waiting for stock'],
    ['nobody lists it', wants(300), sold('Tin', 'Delta Reign', [30]), 'Waiting for stock'],
    ['the email has gone', wants(250, {alert: null, hit_at: '2026-12-30T12:00:00Z'}), box([299]), 'We told you on 30 December, when it reached $250, so this alert is off. Turn it on again for Delta Reign Booster Box'],
    ['the email has gone, and it’s still there', wants(299, {alert: null, hit_at: '2026-12-30T12:00:00Z'}), box([299]), 'At your price now We told you on 30 December, when it reached $299, so this alert is off. Turn it on again for Delta Reign Booster Box'],
  ]) { const {under, bays} = await watchlist([row], items), hit = classed('is-hit')(find(bays[0], classed('price-ask'))[0]); equal(under(0), ask + words, why); equal(hit, words.startsWith('At your price now'), why); }
  for (const [more, words] of [[{alert: 'percent', percent: 12.5}, 'Moves by 12.5%'], [{alert: 'stock'}, 'In stock or pre-order opens'], [{alert: 'any'}, 'Any change']]) equal((await watchlist([wants(null, more)], box([299]))).under(0), `Email me when ${words} Edit the alert for Delta Reign Booster Box`);
  for (const [target, shown, more] of [[250, '250'], [84.95, '84.95'], [1234.5, '1234.50'], [250, '', {alert: null, hit_at: '2026-12-30T12:00:00Z'}]]) equal(find((await watchlist([wants(target, more)], box([299]))).bays[0], x => x.attributes.name === 'target')[0].value, shown);
  const bar = async (row, items) => { const {bays: [b]} = await watchlist([row], items); for (const t of find(b, classed('target-bar'))) equal(t.attributes['aria-hidden'], 'true'); return find(b, x => x.tag === 'rect').map(r => r.attributes.width); };
  deepEqual([await bar(wants(250), box([500])), await bar(wants(600), box([500])), await bar(wants(250), box([500], {status: 'sold'})), await bar(wants(null, {alert: null}), box([500]))], [['50.0%'], ['100%'], [], []]);
});
test('the watchlist says what we email about, whatever the settings', async () => {
  const {hears} = await import('../docs/alert-pages.js'), usual = {email_on: true, drops: true, rises: false, targets: true, percent_on: true, percent: 10, back_in_stock: true, preorders: false}, says = more => say(hears({...usual, ...more}, true));
  await watchlist([wants(250)], []);
  equal(says(), 'We email you when a price drops or something is back in stock. Change this');
  equal(says({rises: true, preorders: true}), 'We email you when a price changes, something is back in stock or pre-orders open. Change this');
  equal(says({drops: false, rises: true, back_in_stock: false}), 'We email you when a price goes up. Change this');
  equal(says({drops: false, back_in_stock: false}), 'We email you when a price moves by 10%. Change this');
  equal(says({drops: false, back_in_stock: false, percent_on: false}), 'We only email you about the alerts you set here. Change this');
  equal(says({targets: false}), 'We email you when a price drops or something is back in stock. Target price alerts are off. Change this');
  equal(says({email_on: false}), 'Your email alerts are all off. Turn them on'); equal(say(hears(usual, false)), 'Alert emails aren’t switched on yet.'); equal(hears(null, true), null);
  await watchlist([wants(null, {alert: null})], []); equal(says({targets: false}), 'We email you when a price drops or something is back in stock. Change this', 'nothing is waiting for a price');
});
test('an empty watchlist, and one with only a search on it', async () => {
  const none = await watchlist([], []); match(none.page, /^Nothing on your watchlist yet Watch a product.* Browse products$/); equal(find(none.main.children, classed('is-unlit')).length, 6);
  const {bays, page} = await watchlist([{kind: 'search', term: 'q=box', label: '<b>“box”</b>'}], sold('Booster Box', 'Delta Reign', [299])); equal(bays.length, 0); match(page, /^Your shelf .*Watched searches <b>“box”<\/b> 1 product matches now View results/);
});

// ---------- phone notifications, and the site on a home screen ----------
const {runInNewContext} = await import('node:vm'), {spawnSync} = await import('node:child_process'), {fileURLToPath} = await import('node:url'), built = name => readFileSync(new URL('../.site/' + name, import.meta.url));
test('the site can go on a home screen: its name, its icons and where it opens', () => {
  const app = JSON.parse(built('app.webmanifest')), size = name => { const b = built(name); equal(b.toString('latin1', 1, 4), 'PNG', name); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  deepEqual([app.name, app.short_name, app.start_url, app.scope, app.display], ['PokePrice', 'PokePrice', '/', '/', 'standalone']); // an iPhone only allows notifications in a standalone one
  for (const i of app.icons) equal(size(i.src.slice(1)), i.sizes);
  deepEqual([size('icon-180.png'), size('icon-mark.png')], ['180x180', '96x96']);
  equal(built('icon-180.png')[25], 2, 'an iPhone puts black behind a see-through icon, so ours isn’t');
  equal(built('icon-mark.png')[25], 6, 'and Android’s status bar only uses the see-through parts');
  for (const part of ['<link rel="manifest" href="/app.webmanifest">', '<link rel="apple-touch-icon" href="/icon-180.png">', "manifest-src 'self'; worker-src 'self'"]) equal(shell.split(part).length, 2, part);
});
test('the build passes the public key on, and refuses the private one without showing it', () => {
  match(String(built('config.js')), new RegExp(`^export const PUSH_KEY = "${PUSH}";$`, 'm'));
  for (const wrong of ['p'.repeat(43), 'A' + 'x'.repeat(86), PUSH + 'x', 'BEGIN']) {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('build.mjs', import.meta.url))], {env: {...process.env, PUSH_KEY: wrong}, encoding: 'utf8'}); // it stops before it writes anything
    equal(r.status, 1, wrong);
    match(r.stderr, /PUSH_KEY must be the longer key/);
    ok(!(r.stdout + r.stderr).includes(wrong));
  }
});
// sw.js the way a browser runs it: by itself, with nothing of the page.
function notifier(agent = 'Mozilla/5.0 (Linux; Android 16) Chrome/143', open = []) {
  const on = {}, shown = [], went = [];
  const scope = {URL, location: {origin: 'https://pokeprice.org'}, navigator: {userAgent: agent}, addEventListener: (type, fn) => { on[type] = fn; }, skipWaiting() {}, registration: {showNotification: async (title, options) => { shown.push({title, ...options}); }},
    clients: {openWindow: async to => { went.push('new ' + to); }, matchAll: async () => open.map(n => ({focus: async () => { went.push('focus ' + n); }, postMessage: m => { went.push(`${n} ${m.to}`); }}))}};
  runInNewContext(String(built('sw.js')), scope);
  const fire = async (type, event) => { const jobs = []; on[type]({...event, waitUntil: p => jobs.push(p)}); ok(jobs.length, 'the browser is told to wait'); await Promise.all(jobs); };
  return {shown, went, on, push: data => fire('push', {data: data === undefined ? null : {json: () => JSON.parse(data)}}), tap: to => fire('notificationclick', {notification: {close() {}, data: to === undefined ? undefined : {to}}})};
}
test('a notification shows what it was sent, and something even when that can’t be read', async () => {
  const w = notifier();
  await w.push(JSON.stringify({title: 'X Tin', body: 'Down to $79', to: '/product/x', tag: 'n1', icon: 'https://cdn.shopify.com/a.jpg', at: 1700000000}));
  deepEqual(JSON.parse(JSON.stringify(w.shown[0])), {title: 'X Tin', body: 'Down to $79', tag: 'n1', lang: 'en-AU', icon: 'https://cdn.shopify.com/a.jpg', badge: '/icon-mark.png', timestamp: 1700000000000, data: {to: '/product/x'}});
  for (const odd of [undefined, 'not json', 'null', '{}', '{"title": 5, "body": {"a": 1}, "icon": "javascript:alert(1)", "at": "soon"}']) await w.push(odd);
  equal(w.shown.length, 6);
  for (const n of w.shown.slice(1)) deepEqual([n.title, n.body, n.icon, n.timestamp], ['Something you watch has changed', '', '/icon-192.png', undefined]); // Safari stops delivering to a site that shows nothing
  deepEqual(Object.keys(w.on).sort(), ['install', 'notificationclick', 'push'], 'it never comes between the site and the internet');
});
test('tapping a notification opens our own page and nothing else', async () => {
  const w = notifier(undefined, ['tab']);
  for (const to of ['/product/x?shop=y', 'https://example.com/', '//example.com', 'javascript:alert(1)', '', undefined]) await w.tap(to);
  deepEqual(w.went, ['new https://pokeprice.org/product/x?shop=y', ...Array(5).fill('new https://pokeprice.org/watchlist')]);
  const phone = notifier('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', ['app']);
  await phone.tap('/product/x');
  deepEqual(phone.went, ['focus app', 'app /product/x'], 'an iPhone’s home screen app is one window, so the page opens in it');
  const shut = notifier('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  await shut.tap('/product/x');
  deepEqual(shut.went, ['new https://pokeprice.org/product/x']);
});

// ---------- small files, and a page that needs nothing else ----------
const facts = p => [...p.head.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].map(m => JSON.parse(m[1])), firstOf = p => JSON.parse(/<script type="application\/json" id="first">([^<]*)<\/script>/.exec(p.body)?.[1] ?? 'null');
// answers with these files for as long as `look` takes
async function withFiles(made, look) { const was = new Map(files); for (const [k, v] of made) files.set(k, v); try { return await look(); } finally { files.clear(); for (const [k, v] of was) files.set(k, v); } }
test('Home’s own file says what every product together would, and is a small part of it', () => {
  const draw = d => { const page = homePage(); page.fill(d, {corner: () => null, checked: () => 'Prices checked just now'}); return html([page.box]); };
  const data = {...world(HOME), sets: ['Flowing Fists', 'Delta Reign', 'A'], releases: [release('Flowing Fists', 37), release('Delta Reign', -9)]}, past = Object.fromEntries(['Elite Trainer Box|A', 'Booster Pack|B', 'Booster Bundle|C', 'Blister|D'].map(k => ['English|' + k, [[on(-9), 125]]])), made = split({data, past}), all = JSON.parse(gunzipSync(made.get('search.json.gz'))), own = json(made, 'home.json');
  equal(draw(own), draw(homeFacts(all, fromIndex(all), past)));
  match(draw(own), /Popular products/); match(draw(own), /was \$125/); match(draw(own), /Newest sets/); match(draw(own), /Coming out soon/);
  ok([...own.popular, own.deal.g].every(g => g.items.length === 1), 'only the best price of each');
  ok(!/"(title|stores|moved)":/.test(made.get('home.json')));
  equal(json(run([]), 'home.json').popular.length, 0); match(draw(json(run([]), 'home.json')), /Who’s got it cheapest today/);
});
test('the packs page has its own list: only what can be opened, the same as in the full one', () => {
  const made = run([...sold('Booster Box', 'Delta Reign', same(3)), ...sold('Booster Pack', 'Delta Reign', same(2)), ...sold('Elite Trainer Box', 'Delta Reign', same(2), {status: 'sold'}), ...sold(ACCESSORIES, 'Delta Reign', same(3), {kind: 'accessory'})]);
  const some = fromIndex(json(made, 'open.json')), all = fromIndex(JSON.parse(gunzipSync(made.get('search.json.gz'))));
  deepEqual([...some.keys()], ['English|Booster Box|Delta Reign', 'English|Booster Pack|Delta Reign']);
  for (const [key, g] of some) deepEqual({...g, texts: 0}, {...all.get(key), texts: 0}, key); // the words people search for aren't needed there
});
test('the browser gets each price file from the site’s own address, once for each version', async () => {
  const path = '/prices/browse.json', plain = await open(path), sent = await open(path, {tag: 'W/"abc"'});
  deepEqual([plain.status, plain.body === files.get('browse.json'), plain.headers.get('etag'), sent.headers.get('etag')], [200, true, null, 'W/"abc"']);
  deepEqual(['content-type', 'cache-control', 'x-content-type-options'].map(h => sent.headers.get(h)), ['application/json', 'public, max-age=60', 'nosniff']);
  deepEqual(asked, ['https://raw.githubusercontent.com/v0ssss/pokeprice/data/browse.json']);
  for (const mark of ['W/"abc"', '"abc"']) { const same = await open(path, {tag: 'W/"abc"', headers: {'If-None-Match': mark}}); deepEqual([same.status, same.body, same.headers.get('etag')], [304, '', 'W/"abc"'], mark); }
  equal((await open(path, {tag: 'W/"new"', headers: {'If-None-Match': 'W/"abc"'}})).status, 200);
  equal((await open(path, {headers: {'If-None-Match': 'undefined'}})).status, 200, 'no mark to compare');
  const index = await open('/prices/search.json.gz'); equal(index.headers.get('content-type'), 'application/gzip'); equal(index.headers.get('content-encoding'), null, 'the browser opens it by itself');
  deepEqual([(await open('/prices/product/nothing.json')).status, (await open(path, {method: 'POST'})).status], [404, 405]);
  const kept = new Map(), caches = {default: {match: async k => kept.get(k)?.clone(), put: async (k, r) => { kept.set(k, r); }}};
  await open(path, {caches, tag: '"abc"'}); equal(asked.length, 1);
  deepEqual([(await open(path, {caches})).headers.get('etag'), asked.length], ['"abc"', 0], 'GitHub isn’t asked again for two minutes');
  const [[key, r]] = kept; kept.set(key, new Response(await r.text(), {headers: {'X-Saved': '1'}})); down = true;
  try { deepEqual([(await open(path, {caches})).status, (await open(path)).status], [200, 503], 'an older one will do, and with none the browser asks GitHub itself'); } finally { down = false; }
});
test('only files the site reads are passed on', async () => {
  for (const name of ['names.json', 'data.json', 'price-reports.json', 'sizes.json', '../main/check.py', '..%2fmain%2fcheck.py', 'product/../names.json', 'product/A.json', 'price-report/2027-1-1.json', 'browse.json/x', 'https://example.com/x.json']) {
    const r = await open('/prices/' + name); equal(r.status, 404, name); ok(!asked.some(url => !/\/data\/(product|set|type|shop)\//.test(url)), `${name}: ${asked}`);
  }
});
test('every file the browser asks for is on that list', async () => {
  const asks = [...['app', 'prices', 'places', 'browse', 'account-pages', 'alert-pages', 'open', 'wrong-match'].map(f => readFileSync(new URL(`../docs/${f}.js`, import.meta.url), 'utf8')).join('\n').matchAll(/(?:read|unzip|sheet)\('([^']+\.(?:json|gz))'/g)].map(m => m[1]);
  ok(asks.length > 3, asks.join());
  for (const name of asks) { await open('/prices/' + name); equal(asked.length, 1, name); }
});
test('search engines get a product’s real prices: the shops that have it, else the pre-orders, else nothing', async () => {
  const look = async items => withFiles(run(items), async () => { const p = await open('/product/delta-reign-booster-box-english'); equal(p.status, 200); return facts(p); }), at = (prices, more) => prices.map((price, n) => listing({store: 'Shop ' + 'ABCDE'[n], price, ...more})), offer = f => f.find(x => x['@type'] === 'Product')?.offers;
  const both = [...at([300, 310.5, 299]), listing({store: 'Shop D', price: 250, status: 'preorder'}), listing({store: 'Shop E', price: 200, status: 'sold'})], [product, trail] = await look(both);
  deepEqual(product, {'@context': 'https://schema.org', '@type': 'Product', name: 'Delta Reign Booster Box', url: 'https://pokeprice.org/product/delta-reign-booster-box-english', image: 'https://cdn.shopify.com/a.jpg?v=1', category: 'Booster Box', brand: {'@type': 'Brand', name: 'Pokémon'},
    offers: {'@type': 'AggregateOffer', priceCurrency: 'AUD', lowPrice: 300, highPrice: 310.5, offerCount: 2, availability: 'https://schema.org/InStock'}}, 'Shop C couldn’t be checked, so it isn’t one of them');
  deepEqual(trail.itemListElement.map(({position, name, item}) => [position, name, item]), [[1, 'PokePrice', 'https://pokeprice.org/'], [2, 'Booster boxes', 'https://pokeprice.org/type/booster-boxes'], [3, 'Delta Reign Booster Box', undefined]]);
  deepEqual(offer(await look(at([320, 330], {status: 'preorder'}))), {'@type': 'AggregateOffer', priceCurrency: 'AUD', lowPrice: 320, highPrice: 330, offerCount: 2, availability: 'https://schema.org/PreOrder'});
  deepEqual((await look(at([300, 310], {status: 'sold'}))).map(f => f['@type']), ['BreadcrumbList'], 'sold out everywhere');
  deepEqual((await look(at([null], {status: 'in'}))).map(f => f['@type']), ['BreadcrumbList'], 'no price');
});
test('each list says where it is, and Home says what the site is called', async () => {
  const names = async path => facts(await open(path)).map(f => [f['@type'], f.itemListElement?.map(i => i.name)]);
  deepEqual(await names('/type/booster-boxes'), [['BreadcrumbList', ['PokePrice', 'Browse', 'Booster boxes']]]); deepEqual(await names('/set/delta-reign'), [['BreadcrumbList', ['PokePrice', 'Browse', 'Delta Reign']]]);
  deepEqual(await names('/shop/shop-a'), [['BreadcrumbList', ['PokePrice', 'Shops', 'Shop A']]]); deepEqual(await names('/browse'), []);
  deepEqual(facts({head: shell}), [{'@context': 'https://schema.org', '@type': 'WebSite', name: 'PokePrice', alternateName: 'pokeprice.org', url: 'https://pokeprice.org/'}]);
});
test('the sitemap says when each page’s prices last changed, and only when that’s known', () => {
  const at = text => Date.parse(text + 'T05:00Z') / 1000, data = {...world(five.map((i, n) => ({...i, since: at(n === 2 ? '2026-12-20' : '2026-12-11')}))), checked: at('2026-12-30')}, when = past => Object.fromEntries([...split({data, past}).get('sitemap.xml').matchAll(/<loc>https:\/\/pokeprice\.org([^<]*)<\/loc>(?:<lastmod>([^<]*)<\/lastmod>)?/g)].map(m => [m[1], m[2]]));
  const plain = when({}), moved = when({'English|Booster Box|Delta Reign': [['2026-12-01', 310], ['2026-12-28', 300]]}), one = '/product/delta-reign-booster-box-english';
  deepEqual([plain[one], plain['/type/booster-boxes'], plain['/set/delta-reign'], plain['/'], plain['/browse'], plain['/shops'], plain['/about']], [...Array(5).fill('2026-12-20'), undefined, undefined], 'stock');
  deepEqual([moved[one], moved['/']], ['2026-12-28', '2026-12-28'], 'a price'); equal(when({'English|Booster Box|Delta Reign': [['2027-02-01', 300]]})[one], '2026-12-30', 'never after the check');
});
test('Browse arrives with its first products, the same ones the browser would find, and nothing else to ask for', async () => {
  const items = Array.from({length: 60}, (_, n) => sold('Tin', 'Set ' + n, same(1 + n % 4, 20 + n))).flat(), made = run(items), all = JSON.parse(gunzipSync(made.get('search.json.gz')));
  await withFiles(made, async () => {
    const p = await open('/browse'), names = [...p.main.matchAll(/<div class="bay-info"><a href="[^"]*"><h3>([^<]*)/g)].map(m => m[1]), {found} = firstLook(fromIndex(all), newFilters(), all.sets);
    deepEqual([asked.length, names.length, firstOf(p).count], [1, 48, 60]); deepEqual(names, found.slice(0, 48).map(x => x.g.name));
    match(p.main, /<strong>60 products<\/strong>/); match(p.main, /<h1 tabindex="-1">All products<\/h1>/); doesNotMatch(p.head, /rel="preload"[^>]*search\.json/);
    deepEqual(firstOf(p), json(made, 'browse.json'));
    const asks = await open('/browse?q=tin'); match(asks.head, /<link rel="preload" href="\/prices\/search\.json\.gz" as="fetch" crossorigin>/); equal(firstOf(asks), null, 'a search needs every product'); doesNotMatch(asks.main, /<h3>/);
    equal(firstOf(await open('/browse?utm_source=x')).count, 60, 'an address with something else after it is still Browse');
  });
  for (const path of ['/type/booster-boxes', '/set/delta-reign', '/shop/shop-a']) deepEqual(firstOf(await open(path)), json(files, path.slice(1) + '.json'), path);
});
test('a product’s main photo is described, and the small ones beside their names aren’t', async () => {
  const p = await open('/product/delta-reign-booster-box-english'); match(p.main, /<img class="photo"[^>]*? alt="Delta Reign Booster Box"[^>]*fetchpriority="high"/);
  equal(p.main.match(/alt="[^"]+"/g).length, 1); doesNotMatch((await open('/browse')).main, /alt="[^"]/);
});
test('every page has a title and a description of its own', async () => {
  const seen = new Map();
  for (const path of ['/', '/browse', '/type/booster-boxes', '/set/delta-reign', '/product/delta-reign-booster-box-english', '/shops', '/releases', '/open', '/about', '/privacy', '/terms']) {
    const head = path === '/' ? shell : (await open(path)).head, title = /<title>([^<]*)<\/title>/.exec(head)[1], says = /<meta name="description" content="([^"]*)">/.exec(head)[1];
    match(title, /PokePrice/, path); ok(says.length > 60 && says.length < 181, `${path}: ${says.length}`);
    for (const words of [title, says]) { equal(seen.get(words), undefined, `${path} says the same as ${seen.get(words)}`); seen.set(words, path); }
    equal(head.match(/<title>/g).length, 1); equal(head.match(/rel="canonical"/g).length, 1);
  }
  match((await open('/browse')).head, /<title>Compare sealed Pokémon TCG prices in Australia \| PokePrice<\/title>/);
});

// ---------- the code, joined ----------
const site = path => new URL('../.site/' + path.replace(/^\//, ''), import.meta.url), joined = existsSync(site('built/'));
test('each file a page asks for is there, and nothing comes from Google', async () => {
  for (const path of ['/', '/browse', '/open', '/product/delta-reign-booster-box-english']) {
    const page = path === '/' ? shell : (await open(path)).body, asks = [...page.matchAll(/(?:src|href)="(\/[^"?#]*\.(?:js|css|woff2|png|webmanifest))"/g)].map(m => m[1]);
    ok(asks.length >= 4, path); for (const file of asks) ok(existsSync(site(file)), `${path} asks for ${file}`);
    equal(new Set(asks).size, asks.length, path + ' asks for each once'); doesNotMatch(page, /googleapis|gstatic/);
    for (const [, l] of page.matchAll(/<link rel="preload"([^>]*)>/g)) match(l, / as="(font|fetch)".* crossorigin/, 'or the browser asks for it twice');
  }
  const css = readFileSync(site(joined ? 'built/' + readdirSync(site('built/')).find(f => /^style-.*css$/.test(f)) : 'style.css'), 'utf8'); doesNotMatch(css, /googleapis|gstatic/); match(css, /size-adjust/);
});
test('joined files are named after what’s in them, and a browser can keep them', {skip: !joined && 'esbuild isn’t here'}, async () => {
  const names = readdirSync(site('built/')), headers = readFileSync(site('_headers'), 'utf8'), {FILES, PRICES} = await import('../.site/config.js');
  for (const name of names) match(name, /-[0-9A-Za-z]{8}\.(js|css|woff2)$/);
  match(headers, /^\/built\/\*\n  Cache-Control: public, max-age=31536000, immutable$/m); equal(PRICES, '/prices/');
  deepEqual(Object.keys(FILES).sort(), ['archivo-more.woff2', 'archivo.woff2', 'open.css', 'open.js', 'style.css', 'theme.js', 'vendor/supabase.js']);
  for (const path of Object.values(FILES).flat()) ok(existsSync(site(path)), path);
  const code = names.filter(n => n.endsWith('.js')).map(n => readFileSync(site('built/' + n), 'utf8'));
  ok((shell.match(/modulepreload/g) || []).length < 5, 'a few files, not two dozen'); ok(!code.some(c => c.includes('import.meta.url')), 'the files the code asks for are asked for from the top of the site');
  for (const c of code) doesNotMatch(c, /innerHTML|outerHTML|insertAdjacentHTML/);
  ok(existsSync(site('app.js')), 'the separate ones stay, for a page that was open before the update');
});
