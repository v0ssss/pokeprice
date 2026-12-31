// How many booster packs are in a product, so prices can be compared by the pack. Never guess a count: a product that isn't covered here shows no price
// per pack.

// Has the owner checked the numbers below? Until this is true the site leaves out everything to do with packs.
const CHECKED = false;

// The numbers are for the booster box, the Elite Trainer Box, Pokémon Center's own Elite Trainer Box and the booster bundle, in that order. They come
// from Pokémon's product pages. 0 means the set has none, or that its count hasn't been checked.
const TYPES = ['Booster Box', 'Elite Trainer Box', 'Pokémon Center ETB', 'Booster Bundle'];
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
