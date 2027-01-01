// What each set's booster pack looks like: one of the shops' own photos, loaded from the shop like every other photo on the site. They're all Pokémon's
// picture of the front of a pack. After the address is how much to trim from the left, top, right and bottom, as a part of the whole, when a shop
// has put space around it. When a photo stops loading, the page draws a pack instead. Check them now and then, because shops change theirs.

// Set this to false to take every real picture off the pack opening page. Packs and cards are then drawn, and everything else stays the same.
export const REAL = true;

const SHOPS = 'https://cdn.shopify.com/s/files/';
const PHOTOS = {
  'Delta Reign': ['1/0010/3491/1809/files/10-10446-120-Delta-Reign-Boosters-7.jpg?v=1787310991'],
  '30th Celebration': ['1/0787/2269/5424/files/imgi_226_Pokemon_TCG_30th_Celebration_Booster_Wrap-768x1404.webp?v=1783008712'],
  'Pitch Black': ['1/0010/3491/1809/files/Pokemon_TCG_Mega_Evolution_Pitch_Black_Booster_Wrap_Mega_Chandelure.webp?v=1785936161'],
  'Chaos Rising': ['1/0417/6199/6962/files/Pokemon-TCG-Mega-Evolution_Chaos-Rising-Booster-Wrap-Mega-Greninja_EN-560x1024_7786829a-0281-43db-a33a-a3b49f0ac119.jpg?v=1778622723'],
  'Perfect Order': ['1/0557/5435/8984/files/Pokemon-TCG-Mega-Evolution-Perfect-Order-Booster-Wrap-Mega-Zygarde_EN.jpg?v=1774511727'],
  'Ascended Heroes': ['1/0882/5549/6491/files/Pokemon_TCG_Mega_Evolution_Ascended_Heroes_English_single_booster_pack.jpg?v=1793344947', .2525, .0475, .255, .0475],
  'Phantasmal Flames': ['1/0921/7330/files/pokemon_tcg_mega_evolution_phantasmal_flames_single_booster_pack_380dd.jpg?v=1784092749', .24, .025, .24, .025],
  'Mega Evolution': ['1/0263/9009/files/Pokemon-TCG-Mega-Evolution-Booster-Wrap-MVenasaur_EN-560x1024.jpg?v=1752626820'],
  'Black Bolt': ['1/0010/3491/1809/files/pokemon_tcg_scarlet_violet-black_bolt_booster_wrap_zekrom-high_57532d3b-34d3-458d-a1b7-7877ae26ff37.webp?v=1758903258', .09, 0, .0975, 0],
  'White Flare': ['1/0573/2951/6611/files/00-Pokemon_TCG_Scarlet_Violet__E2_80_94White_Flare_Booster_Wrap_Reshiram-normalized.jpg?v=1796199247', .2575, .06, .26, .06],
  'Destined Rivals': ['1/0263/9009/files/1066091-559x1024.jpg?v=1742947568'],
  'Journey Together': ['1/0010/3491/1809/files/SV9-Journey-Together-Boosters-4-559x1024_5c1ecfb2-0a86-41e4-a57d-41f65da5629c.jpg?v=1758889100', .09, 0, .0975, 0],
  'Prismatic Evolutions': ['1/0787/2269/5424/files/pokemontcg-scarlet_violet-prismaticevolutions-boosterpack1_1024x_2c4c84fc-eee4-4623-a2ba-765172e9a5b7.webp?v=1758086751', .2275, 0, .23, 0],
  'Surging Sparks': ['1/0787/2269/5424/files/Pokemon-TCG-Scarlet-Violet-Surging-Sparks-Booster-Wrap-Pikachu-Stellar_EN-559x1024_0d8905bb-7295-4b01-b686-eace0c5199c3.jpg?v=1758086712', .2275, 0, .23, 0],
  'Stellar Crown': ['1/0611/7169/5872/files/Pokemon-TCG-Scarlet-Violet-Stellar-Crown-Booster-Wrap-Lapras-Stellar_EN-559x1024.jpg?v=1748483397', .2275, 0, .23, 0],
  'Shrouded Fable': ['1/0611/7169/5872/files/Pokemon_TCG_Scarlet_Violet_Shrouded_Fable_Booster_Wrap_Pecharunt-copy.jpg?v=1732962775', .2275, 0, .23, 0],
  'Twilight Masquerade': ['1/0010/3491/1809/files/PokemonTCGScarletViolet--TwilightMasqueradeBoosterWrap-Ogerpon_EN-655x1200-32d5abf.png?v=1785988808'],
  'Temporal Forces': ['1/0010/3491/1809/files/PokemonTCGScarletViolet--TemporalForcesBoosterWrap-WalkingWake_EN-655x1200-32d5abf.png?v=1785973308'],
  'Paldean Fates': ['1/0787/2269/5424/files/Pokemon-TCG-Scarlet-Violet-Paldean-Fates-Booster-Wrap-Ceruledge_EN-559x1024_2d99c36f-a316-4ce1-8168-1e85bdce725d.jpg?v=1758086933', .2275, 0, .23, 0],
  'Paradox Rift': ['1/0753/8334/1366/files/Pokemon-TCG-Scarlet-Violet-Paradox-Rift-Booster-Roaring-Moon_EN-559x1024.jpg?v=1701335001'],
  'Pokémon 151': ['1/0010/3491/1809/files/Pokemon_TCG_Scarlet_Violet_151_Booster_Wrap_Mew_31018af5-bb65-45a2-964b-e203033920f0.png?v=1758902446', .09, 0, .0975, 0],
  'Obsidian Flames': ['1/0010/3491/1809/files/PokemonTCGScarletViolet--ObsidianFlamesBoosterWrap-Charizard_EN-655x1200-32d5abf.png?v=1785989446'],
  'Paldea Evolved': ['1/0010/3491/1809/products/PokemonTCGScarletViolet--PaldeaEvolvedBooster-Chien-Pao_EN-780x1429-fa3488c_5bf2f480-632e-43b2-8055-5e218088c2fc.png?v=1786003680'],
  'Scarlet & Violet': ['1/0440/6493/1998/products/Pokemon-TCG-Scarlet-Violet-Booster-Wrap-Starters_EN-559x1024.jpg?v=1674799860'],
};
// `size` is how many pixels wide it's needed
export function packPhoto(set, size) {
  if (!REAL || !Object.hasOwn(PHOTOS, set)) return null;
  const [file, left = 0, top = 0, right = 0, bottom = 0] = PHOTOS[set], wide = 1 - left - right, high = 1 - top - bottom, part = n => `${(n * 100).toFixed(2)}%`;
  return {src: `${SHOPS}${file}&width=${Math.ceil(size / wide / 100) * 100}`, place: {width: part(1 / wide), height: part(1 / high), left: part(-left / wide), top: part(-top / high)}};
}
// The front of a card, from TCGdex (https://tcgdex.dev). The small one is 245 pixels wide and the big one 600.
export const cardPhoto = (art, big) => REAL ? `${art}/${big ? 'high' : 'low'}.webp` : null;
