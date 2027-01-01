// What's in a pack, and what it's worth. There's no page in here, so cloudflare/open.test.mjs can open millions of them.
import {RATES} from './pull-rates.js';

export const WORTH = 1; // a card under this counts as nothing, because nobody buys cards like that one at a time
// Each rarity: its name, and how much of a fuss it gets when it turns over. From 3 up, it comes up close. MB and PB aren't rarities: they're ordinary cards
// with a pattern in the foil, which have a price of their own.
export const RARITY = {C: ['Common', 0], U: ['Uncommon', 0], R: ['Rare', 0], PIK: ['Pikachu Rare', 1], DR: ['Double Rare', 1], PB: ['Poké Ball foil', 1], SHR: ['Shiny Rare', 1], ACE: ['ACE SPEC Rare', 2], UR: ['Ultra Rare', 2], MAR: ['Mega Attack Rare', 2],
  IR: ['Illustration Rare', 2], CC: ['Classic Collection', 2], SUR: ['Shiny Ultra Rare', 2], MB: ['Master Ball foil', 2], HR: ['Hyper Rare', 3], SIR: ['Special Illustration Rare', 3], FUR: ['Futuristic Rare', 3], MHR: ['Mega Hyper Rare', 4], BWR: ['Black White Rare', 4], RGB: ['RGB Rare', 4]};
const PLAIN = ['C', 'U', 'R'];
export const kindOf = c => c.as || c.r;
export const counted = card => card.worth >= WORTH ? card.worth : 0;
export const total = cards => cards.reduce((sum, c) => sum + counted(c), 0);

// A set that's ready to open. `list` is its file from cards/, and the rest is card-prices.json. A card is worth what the cheapest Australian shop
// asks, and `shops` is how many have it, or else what it sold for in the United States. One nobody has a price for has no `worth`.
// `dex` and `shop` are for its picture: see cardPhotos() in pack-photos.js. A patterned foil has one of its `own`.
export function ready(list, {rate, prices, au = {}}) {
  const cost = (key, usd) => au[key] ? {worth: au[key][0], shops: au[key][1]} : {worth: usd === undefined ? undefined : Math.round(usd * rate * 100) / 100}, all = {C: [], U: [], R: []}, balls = [], energy = [];
  for (const [no, name, r, type, id, foils = {}] of list.cards) {
    const [usual, reverse = usual] = prices[id] || [], about = {id: `${list.name} ${no}`, no: no.replace('+', ''), name, r, type, set: list.name, dex: list.missing?.includes(r) ? null : `${list.art}/${no}`, shop: id}, card = {...about, ...cost(id, usual)};
    (all[r] ||= []).push(card);
    if (PLAIN.includes(r)) card.reverse = {...about, ...cost(id + 'r', reverse), shiny: true};
    for (const [key, to, as] of [['m', all.MB ||= [], 'MB'], ['p', all.PB ||= [], 'PB'], ['e', energy]]) if (foils[key]) to.push({...about, id: `${about.id} ${key}`, shop: foils[key], own: true, ...cost(foils[key], prices[foils[key]]?.[0]), shiny: true, ...(as && !RATES[list.name].patterned ? {as} : {})});
  }
  if (RATES[list.name].patterned) { balls.push(...all.PB); delete all.PB; }
  for (const k of Object.keys(all)) if (!all[k].length) delete all[k];
  const rates = RATES[list.name], plain = PLAIN.flatMap(r => all[r] || []), reverse = plain.map(c => c.reverse);
  // Each place in the pack: what might turn up there, 1 in so many, and what's there otherwise
  const places = rates.five ? [{n: 2, rest: all.C}, {odds: rates.art, rest: all.C}, {odds: rates.rare, rest: all.R}, {rest: all.PIK}]
    : [{n: 4, rest: all.C}, {n: 3, rest: all.U}, {odds: rates.foil, rest: balls.length ? balls : reverse}, {odds: rates.art, rest: energy.length ? energy : reverse, art: true}, {odds: rates.rare, rest: all.R, rare: true}];
  const hits = Object.entries(all).filter(([r]) => !PLAIN.includes(r) && r !== 'PIK').flatMap(([, cards]) => cards);
  return {name: list.name, rates, all, places, size: list.cards.length, priced: hits.filter(c => c.worth !== undefined).length / hits.length};
}
export const openable = set => set.priced >= .9; // most of the good cards have a price

const any = (list, rnd) => list[Math.floor(rnd() * list.length)];
function some(list, n, rnd) { const left = [...list]; return Array.from({length: n}, () => left.splice(Math.floor(rnd() * left.length), 1)[0]); } // no two the same
const chance = odds => Object.values(odds || {}).reduce((sum, n) => sum + 1 / n, 0);
const godPack = ({all}, rnd) => [...some(all.MAR, 3, rnd), ...some(all.SIR, 7, rnd)]; // what's been in every one so far
export const isGod = cards => cards.length === 10 && cards.every(c => c.r === 'MAR' || c.r === 'SIR');

// which of a place's rarities turns up, if any. `more` makes up for the times it can't
function turnsUp(odds, rnd, more = 1) { let at = rnd(); for (const [r, n] of Object.entries(odds || {})) { if (at < more / n) return r; at -= more / n; } }
// In two sets a pack never has something good in both places, so the illustration is a little likelier when there's nothing else
function goodOnes(set, rnd) {
  const rare = turnsUp(set.places.at(-1).odds, rnd);
  return {rare, art: odds => set.rates.one ? rare ? undefined : turnsUp(odds, rnd, 1 / (1 - chance(set.rates.rare))) : turnsUp(odds, rnd)};
}
export function openPack(set, rnd = Math.random) {
  if (set.rates.god && rnd() * set.rates.god < 1) return godPack(set, rnd);
  const good = set.rates.five ? null : goodOnes(set, rnd);
  return set.places.flatMap(({n = 1, odds, rest, art, rare}) => {
    const r = rare ? good.rare : art ? good.art(odds) : turnsUp(odds, rnd);
    return r ? [any(set.all[r], rnd)] : n > 1 ? some(rest, n, rnd) : [any(rest, rnd)];
  }).map(c => set.rates.five ? {...c, shiny: true} : c);
}

const mean = list => list.reduce((sum, c) => sum + counted(c), 0) / list.length;
export const godWorth = ({all}) => 3 * mean(all.MAR) + 7 * mean(all.SIR);
// What one pack is worth on average, added up from the odds and not by opening any
export function average(set) {
  const usual = set.places.reduce((sum, {n = 1, odds, rest}) => sum + Object.entries(odds || {}).reduce((s, [r, k]) => s + mean(set.all[r]) / k, (1 - chance(odds)) * n * mean(rest)), 0), {god} = set.rates;
  return god ? (1 - 1 / god) * usual + godWorth(set) / god : usual;
}
// A thousand people open the same packs. It gives what each of them pulled, the least first. Only the places that can be worth anything are drawn, so
// a case of 216 packs is quick too.
export function crowd(sets, people = 1000, rnd = Math.random) {
  const ready = new Map([...new Set(sets)].map(set => [set, set.places.map(p => ({...p, n: p.n || 1, rest: p.rest.map(counted)})).filter(p => p.odds || p.rest.some(Boolean)).map(p => ({...p, rest: p.rest.some(Boolean) ? p.rest : null, values: Object.fromEntries(Object.keys(p.odds || {}).map(r => [r, set.all[r].map(counted)]))}))]));
  return Array.from({length: people}, () => {
    let sum = 0;
    for (const set of sets) {
      if (set.rates.god && rnd() * set.rates.god < 1) { sum += total(godPack(set, rnd)); continue; }
      const good = set.rates.five ? null : goodOnes(set, rnd);
      for (const {n, odds, rest, values, art, rare} of ready.get(set)) {
        const r = rare ? good.rare : art ? good.art(odds) : odds && turnsUp(odds, rnd);
        if (r) sum += any(values[r], rnd); else if (rest) for (let i = 0; i < n; i++) sum += any(rest, rnd);
      }
    }
    return sum;
  }).sort((a, b) => a - b);
}
