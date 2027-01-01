// What single cards sell for, for the pack opening page. Nothing else on the site uses these, and the site doesn't compare single cards.
// prices.yml runs this at every check, and it asks for new prices once a day at most: TCGCSV puts out TCGplayer's prices once a day, and asks people not
// to read them more often than that (https://tcgcsv.com/docs). The dollar rate is the European Central Bank's, from Frankfurter.
//     node card-prices.mjs docs small
// The first folder has the last record, card-prices.json, and cards/, the lists of cards. The new record goes in the second.
// `prices` has what each card last sold for in US dollars, and what its reverse foil did if that's another price. `sets` is the sets with enough prices to open. Trouble here never stops the shops' prices:
// whatever can't be read keeps its last price.
import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {ready, openable} from './docs/pack-engine.js';

const TCGCSV = 'https://tcgcsv.com/', RATE = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD', HEADERS = {'User-Agent': 'PokePrice/1.0 (+https://pokeprice.org)'};
const sound = n => typeof n === 'number' && n > 0 && n < 1e6;

// One set's prices: [usual, reverse foil]. TCGplayer has a row for each way a card is printed.
export function readPrices(answer, wanted) {
  if (answer?.success !== true || !Array.isArray(answer.results)) throw new Error('not a list of prices');
  const found = new Map();
  for (const {productId: id, marketPrice: now, subTypeName: kind} of answer.results) {
    if (!wanted.has(id) || !sound(now)) continue;
    const row = found.get(id) || found.set(id, []).get(id);
    if (kind === 'Reverse Holofoil') row[1] = now; else row[0] = now;
  }
  // A patterned foil only comes one way, so whichever row it has is its price
  return new Map([...found].map(([id, [usual, reverse]]) => [id, usual === undefined ? [reverse] : reverse === undefined || reverse === usual ? [usual] : [usual, reverse]]));
}

// `read` gets an address and gives text. `rest` waits a moment between sets, as TCGCSV asks.
export async function refresh(old, lists, read, rest = () => new Promise(done => setTimeout(done, 300)), now = Date.now()) {
  if (now - Date.parse(old.from) < 22 * 3600e3) return {record: old, said: 'today’s are here already'}; // they come out once a day, so there's nothing to ask
  const from = (await read(TCGCSV + 'last-updated.txt')).trim();
  if (!/^\d{4}-\d\d-\d\dT/.test(from)) throw new Error('no date on TCGCSV’s prices');
  if (from === old.from) return {record: old, said: 'nothing newer yet'};
  const wanted = new Set(lists.flatMap(l => l.cards.flatMap(c => [c[4], ...Object.values(c[5] || {})]))), prices = {}, missed = [];
  for (const id of wanted) if (old.prices[id]) prices[id] = old.prices[id];
  for (const group of new Set(lists.flatMap(l => l.groups))) {
    try { for (const [id, row] of readPrices(JSON.parse(await read(`${TCGCSV}tcgplayer/3/${group}/prices`)), wanted)) prices[id] = row; } catch (e) { missed.push(`${group}: ${e.message}`); }
    await rest();
  }
  if (missed.length === new Set(lists.flatMap(l => l.groups)).size) throw new Error('no set’s prices could be read');
  let {rate, rateOn} = old;
  try { const d = JSON.parse(await read(RATE)), now = d.rates.AUD; if (!(now > .9 && now < 3)) throw new Error('an odd dollar rate'); rate = now; rateOn = d.date; } catch (e) { missed.push(`dollar rate: ${e.message}`); }
  return {record: withSets({at: from.slice(0, 10), from, rate, rateOn, prices}, lists), said: `${Object.keys(prices).length} cards${missed.length ? `. Kept the last ones for ${missed.join(', ')}` : ''}`};
}

// A set can be opened on the page once nearly all its good cards have a price
export const withSets = (record, lists) => ({...record, sets: lists.filter(l => openable(ready(l, record))).map(l => l.name)});
// the lists of cards, and the prices the site started with
export const cardLists = folder => readdirSync(folder + '/cards').filter(f => f.endsWith('.json') && f !== 'prices.json').map(f => JSON.parse(readFileSync(`${folder}/cards/${f}`, 'utf8')));
export const firstPrices = folder => JSON.parse(readFileSync(folder + '/cards/prices.json', 'utf8'));
export async function ask(url) {
  const r = await fetch(url, {headers: HEADERS, signal: AbortSignal.timeout(30e3)});
  if (!r.ok) throw new Error(`${new URL(url).host} said ${r.status}`);
  return r.text();
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [, , folder = 'docs', to = 'docs'] = process.argv, last = folder + '/card-prices.json';
  let old;
  try { old = existsSync(last) ? JSON.parse(readFileSync(last, 'utf8')) : firstPrices(folder); if (!old.prices) throw new Error(); } catch { old = firstPrices(folder); }
  let out = old;
  try { const {record, said} = await refresh(old, cardLists(folder), ask); out = record; console.log('Card prices:', said); } catch (e) { console.log(`::warning::Card prices weren’t read: ${e.message}. The last ones stay.`); }
  writeFileSync(to + '/card-prices.json', JSON.stringify(out));
}
