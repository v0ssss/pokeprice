// How many booster packs are in a product, so prices can be compared by the pack. Never guess a count: a product that isn't covered here shows no price
// per pack.
import {RATES} from './pull-rates.js';

// Has the owner checked the numbers below? Until this is true the site leaves out everything to do with packs.
const CHECKED = false;

// The numbers are for the booster box, the Elite Trainer Box, Pokémon Center's own Elite Trainer Box and the booster bundle, in that order. They come
// from Pokémon's product pages. 0 means the set has none, or that its count hasn't been checked.
const TYPES = ['Booster Box', 'Elite Trainer Box', 'Pokémon Center ETB', 'Booster Bundle'];
const KINDS = Object.fromEntries(TYPES.map((type, n) => [type, n]));
export const TABLE = new Map([
  [[36, 9, 11, 6], 'Flowing Fists', 'Delta Reign', 'Pitch Black', 'Chaos Rising', 'Perfect Order', 'Phantasmal Flames', 'Destined Rivals', 'Journey Together', 'Surging Sparks',
    'Stellar Crown', 'Twilight Masquerade', 'Temporal Forces', 'Paradox Rift', 'Obsidian Flames'],
  [[36, 9, 11, 0], 'Paldea Evolved'],
  [[0, 9, 11, 6], 'Ascended Heroes', '30th Celebration', 'Black Bolt', 'White Flare', 'Prismatic Evolutions', 'Shrouded Fable', 'Paldean Fates', 'Pokémon 151'],
  [[36, 8, 10, 0], 'Silver Tempest', 'Lost Origin', 'Astral Radiance', 'Brilliant Stars', 'Fusion Strike', 'Evolving Skies', 'Chilling Reign'],
  [[36, 8, 0, 0], 'Battle Styles', 'Vivid Voltage', 'Darkness Ablaze', 'Rebel Clash', 'Unified Minds'],
  [[0, 10, 12, 6], 'Crown Zenith'],
  [[0, 10, 12, 0], 'Pokémon GO'],
  [[0, 10, 0, 0], 'Shining Fates', "Champion's Path", 'Hidden Fates'],
].flatMap(([counts, ...sets]) => sets.map(set => [set, counts])));
export const COUNTS = new Map(CHECKED ? TABLE : []);
// an unusual version of a product that has a count of its own, by its key
const ALSO = {'English|Booster Box|booster enhanced journey together': 36};

// 0 means we don't know. Only English products count, because boxes in other languages have other numbers of packs.
export function packsInside({key, name = '', lang, type, set}) {
  const counts = lang === 'English' && COUNTS.get(set);
  if (!counts) return 0;
  if (type === 'Blister') return {two: 2, 2: 2, three: 3, 3: 3}[/\b(two|three|2|3)[- ]?(pack|booster)/i.exec(name)?.[1].toLowerCase()] || 0; // its name says how many
  if (key !== [lang, type, set].join('|')) return ALSO[key] || 0;
  return ['Booster Pack', 'Sleeved Pack'].includes(type) ? 1 : counts[TYPES.indexOf(type)] || 0;
}
export const perPack = (price, packs) => packs ? price / packs : null;

// The most packs for the money, when someone can buy as many of one product as they can afford. A tie goes to the lower total, then to the lower price.
// Each product has its `price` and its `packs`. Gives null when they can't afford any.
export function bestBuy(products, budget) {
  const [best] = products.filter(p => p.packs && p.price <= budget).map(product => {
    const units = Math.floor((budget + .001) / product.price);
    return {product, units, packs: units * product.packs, total: units * product.price};
  }).sort((a, b) => b.packs - a.packs || a.total - b.total || a.product.price - b.product.price);
  return best || null;
}

// ---------- what the pack opening page can open ----------
// Anything English from a set we have cards for. Gives the sets its packs are from, how many packs, and whether that's sure. When it isn't, the page says
// so and asks. This one works before the numbers above are checked, because nobody compares shops by it.
const BASE = {'Mega Evolution': [36, 9, 0, 6], 'Scarlet & Violet': [36, 9, 0, 6]}; // the first set of each series has the series' own name, and catalog.py leaves its set empty
const NO_PACKS = /accessor|promo pack|classic collection (pack|booster)|battle deck|\bditto\b(?!.*premium)/i, NUMBERS = {two: 2, three: 3, four: 4, five: 5, six: 6};
// Is this a product from a series' first set? Only when its name has nothing else in it: "Scarlet & Violet 7 Stellar Elite Trainer Box" is another set
const PLAIN_WORDS = /\b(enhanced?|base|set|1|me0?1|sv0?1|booster|box|packs?|bundle|elite|trainer|sleeved|display|of 36|pokemon|center|tcg|english|assorted|artwork|random|mega (gardevoir|lucario)|koraidon|miraidon)\b/g;
const firstSet = name => Object.keys(BASE).find(s => name.startsWith(s) && !name.slice(s.length).replaceAll(s, '').toLowerCase().replace(/é/g, 'e').replace(PLAIN_WORDS, '').replace(/[^a-z0-9]+/g, ''));
export function toOpen(g) {
  const {name, type, lang, kind} = g, set = Object.hasOwn(RATES, g.set || '') ? g.set : g.set ? '' : firstSet(name);
  if (!set || lang !== 'English' || kind !== 'sealed' || type === 'Deck' || NO_PACKS.test(name)) return null;
  const [box, etb, center, bundle] = BASE[set] || TABLE.get(set), n = name.toLowerCase(), sure = packs => packs ? {sets: [set], packs, sure: true} : {sets: [set], packs: 0, sure: false}, usual = packs => ({sets: [set], packs, sure: false});
  const times = Number(/(?:×|\bx) ?(\d{1,3})\b/.exec(n)?.[1]) || 1, cases = type === 'Case / multi-buy';
  if (type in KINDS) return sure([box, etb, center, bundle][KINDS[type]]);
  if (type === 'Booster Pack' || type === 'Sleeved Pack') return sure(1);
  if (type === 'Blister') {
    const many = /\b(two|three|2|3)[- ]?(?:pack|pk|booster)/.exec(n)?.[1], two = Object.keys(RATES).filter(s => name.includes(s) && !Object.hasOwn(BASE, s));
    if (many && two.length === Number(NUMBERS[many] || many) && two.length === 2) return {sets: two, packs: 2, sure: true}; // one pack from each
    return many ? sure(NUMBERS[many] || Number(many)) : /checklane|single pack/.test(n) ? sure(1) : usual(0);
  }
  if (type === 'Build & Battle') return usual(4);
  if (type === 'Mini Tin') return usual(2);
  if (set === '30th Celebration' && /ultra.premium|\bupc\b/.test(n) && !/case|bundle/.test(n)) return usual(29);
  const counted = !cases && /\b(\d{1,2}|two|three|four|five|six) booster(?: packs?)? tin/.exec(n) || /^(\d{1,2}) packs? /.exec(n) || /booster pack.*\((\d{1,2}) packs\)/.exec(n);
  if (counted) return sure(NUMBERS[counted[1]] || Number(counted[1]));
  if (cases && !/\+/.test(n)) { // a case of booster boxes has 6, and a case of Elite Trainer Boxes has 10
    if (/booster pack/.test(n) && times > 1) return sure(times);
    if (/booster box/.test(n)) return sure(box * (times > 1 ? times : /case/.test(n) ? 6 : 0));
    if (/elite trainer box|\betb\b/.test(n) && !/cent(er|re)/.test(n)) return sure(etb * (times > 1 ? times : /case/.test(n) ? 10 : 0));
    if (/booster bundle/.test(n) && /display|case|^.*\b10 ?x/.test(n)) return usual(bundle * 10);
  }
  return usual(0);
}
