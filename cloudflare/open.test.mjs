// The pack opening page: its odds, its prices and its words. Run with the others: node --test alerts/test.mjs cloudflare/test.mjs cloudflare/open.test.mjs
import './html.mjs'; // must come first: the site's display code needs it
import test from 'node:test';
import {deepEqual, equal, ok, match, doesNotMatch, rejects, throws} from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RATES} from '../docs/pull-rates.js';
import {packPhotos, cardPhotos} from '../docs/pack-photos.js';
import {slug} from '../docs/data.js';
import {ready, openable, openPack, isGod, average, godWorth, crowd, counted, total, kindOf, RARITY} from '../docs/pack-engine.js';
import {atShops, cardLists, firstPrices, readPrices, refresh} from '../card-prices.mjs';
import {SETS, readCard} from '../card-lists.mjs';
import {toOpen} from '../docs/packs.js';
import {SETS as PEGS} from '../docs/pack-parts.js';
import {band, STEP} from '../docs/pack-tune.js';
import {answer} from './pages.mjs';

const lists = cardLists('docs'), first = firstPrices('docs'), named = new Map(lists.map(l => [l.name, l]));
// the same numbers every time, so a test that passes keeps passing
const dice = (seed = 7) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// made-up prices, for the sets that have none until the first read
const made = l => ({rate: 1.5, prices: Object.fromEntries(l.cards.flatMap(c => [[c[4], [({C: .1, U: .2, R: .4, DR: 2, UR: 4, IR: 9, SIR: 60, HR: 20, ACE: 5, SHR: 3, SUR: 12, BWR: 400, MHR: 200, MAR: 8, FUR: 30, CC: 15, PIK: .5, RGB: 3000})[c[2]] * (1 + c[4] % 5 / 5), .6]], ...Object.values(c[5] || {}).map(id => [id, [1 + id % 7]])]))});

test('every set has odds, cards, two real packs and the same name everywhere', () => {
  deepEqual([...named.keys()].sort(), Object.keys(RATES).sort());
  deepEqual(Object.keys(SETS).sort(), Object.keys(RATES).sort());
  for (const [name, r] of Object.entries(RATES)) {
    const l = named.get(name), kinds = new Set(l.cards.map(c => c[2]));
    ok(readFileSync(`docs/cards/${slug(name)}.json`), name);
    const packs = packPhotos(name, 400), [one, two] = packs.map(p => p.src);
    for (const p of packs) { match(p.src, /^https:\/\/cdn\.shopify\.com\/s\/files\/[\w./%-]+\?v=\d+&width=\d+$/, name); ok(Object.values(p.place).every(v => /^-?\d+\.\d\d%$/.test(v)), name); }
    ok(packs.length === 2 && one !== two, name); deepEqual(packPhotos(name, 400, 1).map(p => p.src), [two, one], 'the other design goes first, and this one is its spare'); deepEqual(packPhotos(name, 400, 4).map(p => p.src), [one, two]);
    for (const k of Object.keys({...r.rare, ...r.art, ...r.foil})) ok(kinds.has(k) || k === 'MB' && l.cards.some(c => c[5]?.m) || k === 'PB' && l.cards.some(c => c[5]?.p), `${name} has no ${k}`);
    for (const k of kinds) ok('CUR'.includes(k) || k === 'PIK' || [r.rare, r.art, r.foil].some(o => o?.[k]), `nobody can pull a ${RARITY[k][0]} from ${name}`);
    for (const c of l.cards) ok(RARITY[c[2]] && c[1] && Number.isInteger(c[4]) && c[4] > 0, `${name} ${c[0]}`);
    ok(/^https:\/\//.test(r.url) && r.by && r.packs[0] <= r.packs[1], name);
    equal(new Set(l.cards.map(c => c[0])).size, l.cards.length, `${name} has a number twice`);
  }
});
test('opening a lot of packs gives the odds on the page, and the average worked out from them', () => {
  const N = 60000;
  for (const l of lists) {
    const set = ready(l, made(l)), {rates} = set, rnd = dice(), seen = {}, odds = {...rates.rare, ...rates.art}, foils = rates.foil || {}; let sum = 0, gods = 0;
    for (let i = 0; i < N; i++) {
      const p = openPack(set, rnd), god = isGod(p);
      equal(p.length, rates.five ? 5 : 10); ok(p.every(Boolean), l.name);
      if (!god) equal(new Set(p.slice(0, rates.five ? 2 : 4).map(c => c.id)).size, rates.five ? 2 : 4, 'no two commons the same');
      sum += total(p); gods += god;
      if (!god) for (const c of p) seen[kindOf(c)] = (seen[kindOf(c)] || 0) + 1;
    }
    for (const r of new Set([...Object.keys(odds), ...Object.keys(foils)])) {
      const want = (rates.rare[r] ? 1 / rates.rare[r] : 0) + (rates.art[r] ? 1 / rates.art[r] : 0) + (foils[r] ? 1 / foils[r] : 0), got = (seen[r] || 0) / N;
      ok(Math.abs(got - want) < 4.5 * Math.sqrt(want / N) + 1e-4, `${l.name} ${r}: 1 in ${1 / got}, not ${1 / want}`);
    }
    ok(rates.god ? gods > 5 && gods < 60 : gods === 0, `${l.name}: ${gods} god packs`);
    const a = average(set), many = crowd(Array(36).fill(set), 1500, rnd), each = many.reduce((x, y) => x + y) / 1500 / 36;
    ok(Math.abs(sum / N - a) / a < .09, `${l.name}: opened ${sum / N}, worked out ${a}`);
    ok(Math.abs(each - a) / a < .09, `${l.name}: a crowd got ${each}, worked out ${a}`);
  }
});
test('two sets never have something good in both places', () => {
  const both = name => { const set = ready(named.get(name), made(named.get(name))), rnd = dice(3); let n = 0; for (let i = 0; i < 20000; i++) { const p = openPack(set, rnd); n += p.some(c => c.r in set.rates.rare) && p.some(c => c.r in set.rates.art); } return n; };
  deepEqual([both('Paradox Rift'), both('Paldean Fates')], [0, 0]);
  ok(both('Surging Sparks') > 50);
});
test('a god pack is three Mega Attack Rares and seven Special Illustration Rares, no two the same', () => {
  const set = ready(named.get('Ascended Heroes'), first), p = openPack({...set, rates: {...set.rates, god: 1}}, dice());
  deepEqual([p.filter(c => c.r === 'MAR').length, p.filter(c => c.r === 'SIR').length, new Set(p.map(c => c.id)).size, isGod(p)], [3, 7, 10, true]);
  ok(godWorth(set) > 500);
});
test('a card is worth what it sells for, in Australian dollars, and one under a dollar counts as nothing', () => {
  const l = {name: 'Surging Sparks', art: 'https://x', cards: [['001', 'A', 'C', 'G', 1], ['002', 'B', 'U', 'G', 2], ['003', 'C', 'R', 'G', 3], ['004', 'D', 'DR', 'G', 4], ['005', 'E', 'SIR', 'G', 5]]};
  const set = ready(l, {rate: 1.5, prices: {1: [.1, 2], 3: [.66], 4: [10]}}), [a] = set.all.C;
  deepEqual([a.worth, a.reverse.worth, counted(a), counted(a.reverse), set.all.U[0].worth, counted(set.all.U[0]), counted(set.all.R[0]), counted(set.all.DR[0])], [.15, 3, 0, 3, undefined, 0, 0, 15]);
  equal(openable(set), false, 'half of its good cards have no price');
  deepEqual([a.dex, a.shop], ['https://x/001', 1]);
});
test('a card costs what the cheapest Australian shop asks, and a price that can’t be right doesn’t count', () => {
  const shop = prices => ({at: 1, prices, missed: []}), record = {rate: 1.5, prices: {1: [10, 20], 2: [10], 4: [.1]}}; // $15, $30 reverse, $15 and 15 cents
  const au = atShops({A: shop({1: 12, '1r': 31, 2: 14, 3: 5, 4: .5}), B: shop({1: 18, '1r': 29, 2: 16, 3: 6, 4: .8}), C: shop({1: 14, '1r': 33, 2: 1500, 3: 9, 4: .9}), D: shop({1: 17, 2: 'x'}), E: {}}, record);
  deepEqual(au, {1: [12, 4], '1r': [29, 3], 2: [14, 2], 4: [.5, 3]}, 'card 2 has one price that can’t be right, and card 3 has nothing to check it against');
  deepEqual([atShops(undefined, record), atShops({}, record)], [{}, {}]);
  const l = {name: 'Surging Sparks', art: 'https://x', cards: [['001', 'A', 'C', 'G', 1], ['002', 'B', 'SIR', 'G', 2]]}, set = ready(l, {...record, au});
  deepEqual([set.all.C[0], set.all.C[0].reverse, set.all.SIR[0]].map(c => [c.worth, c.shops]), [[12, 4], [29, 3], [14, 2]]);
});
test('a patterned foil has its own price, and its own line in the odds only where it’s a prize', () => {
  const l = named.get('Prismatic Evolutions'), set = ready(l, made(l));
  ok(set.all.MB.length === 67 && set.all.PB.length === 100 && set.all.MB.every(c => c.as === 'MB' && c.shiny));
  const asc = ready(named.get('Ascended Heroes'), first);
  ok(!asc.all.PB && asc.places[2].rest.length === 140 && asc.places[3].rest.length === 140, 'every reverse foil is patterned there');
});
test('every card has a real picture of its own, and somewhere else to get one', () => {
  const at = id => `https://tcgplayer-cdn.tcgplayer.com/product/${id}_400w.jpg`;
  for (const l of lists) for (const [r, cards] of Object.entries(ready(l, first).all)) for (const c of cards) {
    const from = cardPhotos(c), only = l.name === '30th Celebration' && ['CC', 'RGB'].includes(r);
    equal(from.length, only ? 1 : 2, c.id); ok(from.includes(at(c.shop)) && c.shop > 0, c.id);
    equal(from[0].includes('tcgplayer'), only || r === 'MB' || r === 'PB', `${c.id}: TCGdex has neither the reprints, the secret Mews nor the patterns`);
  }
  const mews = ready(named.get('30th Celebration'), first).all.RGB, big = c => cardPhotos(c, true)[0];
  deepEqual(mews.map(c => [c.no, big(c)]), [['B', 717609], ['G', 717608], ['R', 717607]].map(([no, id]) => [no, `https://tcgplayer-cdn.tcgplayer.com/product/${id}_in_1000x1000.jpg`]));
  const pattern = ready(named.get('Ascended Heroes'), first).places[2].rest[0]; equal(cardPhotos(pattern)[0], at(pattern.shop)); match(cardPhotos(pattern)[1], /tcgdex/);
});
test('the page starts with real prices for the newest sets', () => {
  deepEqual(lists.filter(l => openable(ready(l, first))).map(l => l.name).sort(), ['30th Celebration', 'Ascended Heroes', 'Chaos Rising', 'Delta Reign', 'Mega Evolution', 'Perfect Order', 'Phantasmal Flames', 'Pitch Black']);
  deepEqual([...first.sets].sort(), lists.filter(l => openable(ready(l, first))).map(l => l.name).sort());
  ok(first.rate > 1 && /^\d{4}-\d\d-\d\d$/.test(first.at));
});

// ---------- the daily prices ----------
const row = (productId, marketPrice, subTypeName = 'Holofoil') => ({productId, lowPrice: 1, midPrice: 2, highPrice: 9999, marketPrice, directLowPrice: null, subTypeName});
test('prices are what cards sold for, with a reverse foil’s beside it', () => {
  const got = readPrices({success: true, errors: [], results: [row(1, .1, 'Normal'), row(1, .5, 'Reverse Holofoil'), row(2, 3), row(3, 7, 'Reverse Holofoil'), row(4, null), row(5, 9), row(6, .2, 'Normal'), row(6, .2, 'Reverse Holofoil')]}, new Set([1, 2, 3, 4, 6]));
  deepEqual([...got], [[1, [.1, .5]], [2, [3]], [3, [7]], [6, [.2]]]);
  for (const odd of [null, {}, {success: false, results: []}, {success: true}]) throws(() => readPrices(odd, new Set()));
});
const two = [{name: 'Pitch Black', groups: [10], cards: [['001', 'A', 'C', 'G', 1], ['002', 'B', 'SIR', 'G', 2]]}, {name: 'Prismatic Evolutions', groups: [20, 30], cards: [['001', 'C', 'C', 'G', 3, {m: 4}]]}], old = {at: '2026-12-30', from: '2026-12-30T20:00:00+0000', rate: 1.5, rateOn: '2026-12-30', prices: {1: [1], 2: [2], 3: [3], 99: [5]}};
const web = (over = {}) => { const asked = []; return {asked, read: async url => { asked.push(url); const at = Object.keys(over).find(k => url.includes(k)); if (at) { if (over[at] instanceof Error) throw over[at]; return over[at]; }
  if (url.endsWith('last-updated.txt')) return '2026-12-31T20:06:16+0000\n'; if (url.includes('frankfurter')) return '{"amount":1.0,"base":"USD","date":"2026-12-31","rates":{"AUD":1.5427}}';
  return JSON.stringify({success: true, errors: [], results: url.includes('/10/') ? [row(1, 1.1), row(2, 2.2)] : url.includes('/20/') ? [row(3, 3.3, 'Normal')] : [row(4, 4.4), row(77, 1)]}); }}; };
const now = () => {};
test('a new day’s prices replace the old ones, one address for each set', async () => {
  const w = web(), {record} = await refresh(old, two, w.read, now);
  deepEqual(record, {at: '2026-12-31', from: '2026-12-31T20:06:16+0000', rate: 1.5427, rateOn: '2026-12-31', prices: {1: [1.1], 2: [2.2], 3: [3.3], 4: [4.4]}, sets: ['Pitch Black', 'Prismatic Evolutions']});
  deepEqual(w.asked.map(u => u.split('/').slice(-3).join('/')), ['/tcgcsv.com/last-updated.txt', '3/10/prices', '3/20/prices', '3/30/prices', 'api.frankfurter.dev/v1/latest?base=USD&symbols=AUD']);
});
test('when nothing is newer it asks for nothing else', async () => {
  const w = web({'last-updated': old.from}), {record} = await refresh(old, two, w.read, now);
  equal(record, old); equal(w.asked.length, 1);
  const soon = web(); equal((await refresh(old, two, soon.read, now, Date.parse(old.from) + 20 * 3600e3)).record, old); equal(soon.asked.length, 0, 'it came out less than a day ago');
});
test('whatever can’t be read keeps its last price', async () => {
  const some = (await refresh(old, two, web({'/10/': new Error('down'), frankfurter: '{"rates":{"AUD":0}}'}).read, now));
  deepEqual([some.record.prices, some.record.rate, some.record.rateOn], [{1: [1], 2: [2], 3: [3.3], 4: [4.4]}, 1.5, '2026-12-30']);
  match(some.said, /Kept the last ones for 10: down, dollar rate: an odd dollar rate/);
  await rejects(refresh(old, two, web({'last-updated': '<html>'}).read, now), /no date/);
  await rejects(refresh(old, two, web({'/prices': 'not json'}).read, now), /no set/);
});
test('a card’s file gives its name, rarity and the price numbers of each foil', () => {
  const card = more => `const card: Card = {\n\tset: Set,\n\n\tname: {\n\t\tfr: 'Évoli',\n\t\ten: "Eevee \\"x\\"",\n\t},\n\n\trarity: "Common",\n\ttypes: ["Colorless"],\n\tattacks: [{\n\t\tname: {\n\t\t\ten: "Bite",\n\t\t},\n\t}],\n\tweaknesses: [{\n\t\ttype: "Fighting",\n\t}],\n\tvariants: [\n${more}\n\t],\n}`;
  const v = (type, id, more = '') => `\t\t{\n\t\t\ttype: '${type}',\n${more}\t\t\tthirdParty: {\n\t\t\t\tcardmarket: 9,\n\t\t\t\ttcgplayer: ${id},\n\t\t\t}\n\t\t},\n`;
  deepEqual(readCard(card(v('normal', 5, '\t\t\tstamp: ["league"],\n') + v('reverse', 6) + v('normal', 6) + v('reverse', 7, '\t\t\tfoil: "pokeball",\n') + v('reverse', 8, '\t\t\tfoil: "masterball",\n') + v('holo', 9, '\t\t\tfoil: "cosmos",\n'))), {name: 'Eevee "x"', rarity: 'Common', type: 'C', id: 6, foils: {p: 7, m: 8}});
  throws(() => readCard('nothing'), /no name/);
});

// ---------- the page ----------
const g = (name, type, set = '', more) => ({name, type, set, lang: 'English', kind: 'sealed', ...more}), says = (...about) => { const o = toOpen(g(...about)); return o && `${o.sure ? '' : 'about '}${o.packs} ${o.sets.join(' + ')}`; };
test('it knows what’s in a product, asks when it isn’t sure, and leaves out what has no packs', () => {
  const P = 'Pitch Black', C = 'Case / multi-buy', A = 'Ascended Heroes', T = '30th Celebration';
  for (const [want, ...about] of [
    ['36 Pitch Black', 'Pitch Black Booster Box', 'Booster Box', P], ['9 Pitch Black', 'Pitch Black Elite Trainer Box', 'Elite Trainer Box', P], ['11 Pitch Black', 'Pitch Black Pokémon Center ETB', 'Pokémon Center ETB', P], ['6 Pitch Black', 'Pitch Black Booster Bundle', 'Booster Bundle', P],
    ['1 Pitch Black', 'Pitch Black Booster Pack', 'Booster Pack', P], ['3 Pitch Black', 'Mega Evolution—Pitch Black 3pk Booster Blister', 'Blister', P], ['1 Pitch Black', 'Pitch Black Checklane Blister', 'Blister', P], ['about 0 Pitch Black', 'Pitch Black – Blister Pack', 'Blister', P],
    ['2 Pitch Black + Chaos Rising', 'Mega Evolution Zarude 2-Pack Blister (Pitch Black + Chaos Rising)', 'Blister', P], ['216 Pitch Black', 'Pitch Black Booster Box Case', C, P], ['90 Pitch Black', 'Mega Evolution Pitch Black Elite Trainer Box Case (10 ETBs)', C, P],
    ['18 Paradox Rift', 'Paradox Rift Elite Trainer Box × 2', C, 'Paradox Rift'], ['about 0 Paradox Rift', 'Paradox Rift Pokémon Center ETB × 2', C, 'Paradox Rift'], ['100 Ascended Heroes', 'Ascended Heroes Booster Pack × 100', C, A], ['about 60 Ascended Heroes', 'Ascended Heroes Booster Bundle Display', C, A],
    ['about 0 30th Celebration', '30th Celebration 5 Booster Tin Case (6 Tins)', C, T], ['5 30th Celebration', '30th Celebration 5 Booster Tin Greninja ex', 'Tin', T], ['about 2 Ascended Heroes', 'Ascended Heroes Mini Tin', 'Mini Tin', A], ['about 0 30th Celebration', '30th Celebration ETB + Booster Bundle (2-Pack)', C, T],
    // the first set of each series has no set of its own in the price file
    ['36 Mega Evolution', 'Mega Evolution Enhanced Booster Box', 'Booster Box'], ['9 Mega Evolution', 'Mega Evolution Elite Trainer Box [Mega Lucario]', 'Elite Trainer Box'], ['36 Scarlet & Violet', 'Scarlet & Violet 1 Base Booster Box', 'Booster Box'], ['6 Mega Evolution', 'Mega Evolution: Base Set - Booster Bundle', 'Booster Bundle'],
    [null, 'Scarlet & Violet 7 Stellar Elite Trainer Box', 'Elite Trainer Box'], [null, 'Scarlet & Violet - Stella Crown booster box', 'Booster Box'], [null, 'Charizard ex Premium Collection', 'Collection Box'],
    [null, 'Evolving Skies Booster Box', 'Booster Box', 'Evolving Skies'], [null, 'Pitch Black Battle Deck', 'Deck', P], [null, 'Booster Box', 'Booster Box', P, {lang: 'Japanese'}], [null, 'Pitch Black Sleeves', 'Accessory', P, {kind: 'accessory'}]]) equal(says(...about), want, about[0]);
  equal(Object.keys(RATES).join(), PEGS.join());
  for (const s of PEGS) equal(toOpen(g(s + ' Booster Pack', 'Booster Pack', s)).packs, 1);
});
const shell = readFileSync('docs/index.html', 'utf8');
test('the page Cloudflare sends has every set, its own words and its own look, and no prices it might get wrong', async () => {
  const {status, page} = await answer('/open', '', {shell, read: async () => null});
  equal(status, 200);
  match(page, /<title>Pokémon pack opening simulator, in Australian dollars \| PokePrice<\/title>[^]*<link rel="canonical" href="https:\/\/pokeprice\.org\/open">/);
  ok(page.indexOf('href="/open.css"') > page.indexOf('href="style.css"'), 'its look goes on top of the site’s');
  doesNotMatch(page, /noindex/); equal(page.match(/class="peg"/g).length, PEGS.length);
  match(page, /href="\/set\/delta-reign"[^]*href="\/browse\?q=Scarlet\+%26\+Violet"|href="\/set\/delta-reign"[^]*href="\/browse\?q=Scarlet\+&#38;/);
  equal((await answer('/open/x', '', {shell, read: async () => null})).status, 404);
  doesNotMatch((await answer('/shops', '', {shell, read: async () => null})).page, /open\.css/);
});
test('a product we can open has a link to open it, in the page Cloudflare sends too', async () => {
  const item = {url: 'https://a.example/1', store: 'A', shop: 'a', title: 'x', price: 9, status: 'in'}, file = {...g('Pitch Black Booster Pack', 'Booster Pack', 'Pitch Black'), slug: 'pb', key: 'k', checked: 1, history: [], like: []};
  const sent = async more => (await answer('/product/pb', '', {shell, read: async () => JSON.stringify({...file, items: [item], ...more})})).page;
  match(await sent(), /href="\/open\?p=pb"/);
  for (const more of [{items: [{...item, status: 'sold'}]}, {lang: 'Japanese'}, {set: 'Evolving Skies'}, {type: 'Deck'}]) doesNotMatch(await sent(more), /\/open\?p=/);
});
test('the page’s look only reaches its own page, because it stays loaded on the next one', () => {
  const css = readFileSync('docs/open.css', 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '').replace(/@media[^{]*\{/g, '');
  const rules = [...css.matchAll(/([^{}]+)\{[^}]*\}/g)].map(m => m[1].trim());
  ok(rules.length > 150);
  for (const r of rules) for (const one of r.split(/,(?![^(]*\))/)) match(one.trim(), /^(\.open[ >]|\.open$|\.closer\b|:is\(\.open,\.closer\) |:root:not\(\.light\) \.open )/, r);
});
test('nothing in it can turn a shop’s words into part of the page', () => {
  for (const f of ['open', 'pack-parts', 'pack-engine', 'pack-music', 'pack-tune', 'pack-photos', 'pull-rates']) doesNotMatch(readFileSync(`docs/${f}.js`, 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, f);
});
// a pretend sound output that only writes down what it's asked to play
test('the music keeps time, starts softly and adds the beat and then the tune', () => {
  const played = [], param = () => ({value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime(v) { ok(v > 0, 'a ramp like this can’t reach 0'); }, setTargetAtTime() {}, cancelScheduledValues() {}});
  const node = kind => ({gain: param(), frequency: param(), detune: param(), Q: param(), threshold: param(), ratio: param(), attack: param(), release: param(), delayTime: param(), playbackRate: param(), connect: to => to, start: at => played.push([kind, at]), stop(at) { ok(at > played.at(-1)[1]); }});
  const ctx = {sampleRate: 8000, createBuffer: (c, n) => ({getChannelData: () => new Float32Array(n)}), createGain: () => node('gain'), createOscillator: () => node('tone'), createBufferSource: () => node('noise'), createBiquadFilter: () => node('filter'), createDynamicsCompressor: () => node('limit'), createDelay: () => node('echo'), createConvolver: () => node('room')};
  const b = band(ctx, {}), bars = level => { played.length = 0; for (let n = 0; n < 128; n++) b.step(n, n * STEP, level); ok(played.every(([, at]) => at >= 0 && at < 129 * STEP)); return played.length; }, [soft, beat, full] = [1, 2, 3].map(bars);
  ok(soft > 100 && beat > soft * 1.5 && full > beat, [soft, beat, full].join());
  for (const play of [() => b.rip(1, 0, 1, .56), () => b.rip(1, .2, .23, .075, .6), () => b.off(1), () => b.thump(1), () => b.card(0, false, 1), () => b.card(99, true, 1), () => b.coin(1), () => b.star(1, 4), () => b.close(1, true), () => b.close(1, false)]) { played.length = 0; play(); ok(played.length && played.every(([, at]) => at >= 1)); }
});
