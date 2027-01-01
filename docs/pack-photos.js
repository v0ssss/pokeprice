// What each set's booster packs look like: two of the shops' own photos, loaded from the shop like every other photo on the site. They're all Pokémon's
// picture of the front of a pack. After the address is how much to trim from the left, top, right and bottom, as a part of the whole, when a shop
// has put space around it. When one stops loading the page uses the other, and only draws a pack when both have. Check them now and then, because shops change theirs.

// Set this to false to take every real picture off the pack opening page. Packs and cards are then drawn, and everything else stays the same.
export const REAL = true;

const SHOPS = 'https://cdn.shopify.com/s/files/';
const PHOTOS = {
  'Delta Reign': [['1/0010/3491/1809/files/10-10446-120-Delta-Reign-Boosters-7.jpg?v=1787310991'],
    ['1/0921/7330/files/pokemon_tcg_mega_evolution_delta_reign_single_booster_pack_4a881.jpg?v=1787613026', .251, .028, .256, .033]],
  '30th Celebration': [['1/0787/2269/5424/files/imgi_226_Pokemon_TCG_30th_Celebration_Booster_Wrap-768x1404.webp?v=1783008712'],
    ['1/1542/8615/files/imgi_226_Pokemon_TCG_30th_Celebration_Booster_Wrap-768x1404.webp?v=1789286094']],
  'Pitch Black': [['1/0010/3491/1809/files/Pokemon_TCG_Mega_Evolution_Pitch_Black_Booster_Wrap_Mega_Chandelure.webp?v=1785936161'],
    ['1/0790/9035/2340/files/pokemon_tcg_mega_evolution_pitch_black_single_booster_pack_5e852_600x600_d053c157-2ba1-47c4-959a-593886166836.webp?v=1778548706', .252, .033, .252, .033]],
  'Chaos Rising': [['1/0417/6199/6962/files/Pokemon-TCG-Mega-Evolution_Chaos-Rising-Booster-Wrap-Mega-Greninja_EN-560x1024_7786829a-0281-43db-a33a-a3b49f0ac119.jpg?v=1778622723'],
    ['1/0696/5883/7247/files/chaosrisingsinglebooster.png?v=1779513518', .26, .042, .26, .047]],
  'Perfect Order': [['1/0557/5435/8984/files/Pokemon-TCG-Mega-Evolution-Perfect-Order-Booster-Wrap-Mega-Zygarde_EN.jpg?v=1774511727'],
    ['1/0786/1501/9821/files/2_1a372975-ec35-4649-b6dd-7965e901aaf2.png?v=1798286257', .131, 0, .131, 0]],
  'Ascended Heroes': [['1/0882/5549/6491/files/Pokemon_TCG_Mega_Evolution_Ascended_Heroes_English_single_booster_pack.jpg?v=1793344947', .2525, .0475, .255, .0475],
    ['1/0787/2269/5424/files/Ascended_Heroes_Booster_Pack_Pokemon_TCG.png?v=1768489456', .174, 0, .174, 0]],
  'Phantasmal Flames': [['1/0921/7330/files/pokemon_tcg_mega_evolution_phantasmal_flames_single_booster_pack_380dd.jpg?v=1784092749', .24, .025, .24, .025],
    ['1/0753/8334/1366/files/Pokemon-TCG-Mega-Evolution-Phantasmal-Flames-Booster-Mega-Gengar_EN-560x1024-1-1000x1000.webp?v=1763022944', .233, 0, .233, 0]],
  'Mega Evolution': [['1/0263/9009/files/Pokemon-TCG-Mega-Evolution-Booster-Wrap-MVenasaur_EN-560x1024.jpg?v=1752626820'],
    ['1/0790/9035/2340/files/PokemonTCGMegaEvolutionSingleBoosterPack_02_600x600_758aa258-3f0b-4694-bc35-23ef5ea3165b.webp?v=1774932818', .279, .075, .274, .075]],
  'Black Bolt': [['1/0010/3491/1809/files/pokemon_tcg_scarlet_violet-black_bolt_booster_wrap_zekrom-high_57532d3b-34d3-458d-a1b7-7877ae26ff37.webp?v=1758903258', .09, 0, .0975, 0],
    ['1/0786/1501/9821/files/black-bolt-booster-pack_2a31092b-00b0-4742-b539-f246958a7bd2.png?v=1798386009']],
  'White Flare': [['1/0573/2951/6611/files/00-Pokemon_TCG_Scarlet_Violet__E2_80_94White_Flare_Booster_Wrap_Reshiram-normalized.jpg?v=1796199247', .2575, .06, .26, .06],
    ['1/0882/5549/6491/files/Pokemon_TCG_Scarlet_and_Violet_White_Flare_English_booster_pack.jpg?v=1797071062', .256, .037, .256, .047]],
  'Destined Rivals': [['1/0263/9009/files/1066091-559x1024.jpg?v=1742947568'],
    ['1/0790/9035/2340/files/POKEMONTCGScarlet_VioletDestinedRivalsSingleBoosterPack_02_600x600_72d1a587-1839-454f-bf15-80f67b1eea80.webp?v=1774932759', .26, .037, .256, .042]],
  'Journey Together': [['1/0010/3491/1809/files/SV9-Journey-Together-Boosters-4-559x1024_5c1ecfb2-0a86-41e4-a57d-41f65da5629c.jpg?v=1758889100', .09, 0, .0975, 0],
    ['1/0790/9035/2340/files/POKEMONTCGScarlet_VioletJourneyTogetherSingleBoosterPack_02_600x600_fcf9d380-0e36-4e2d-9597-23513d654bd1.webp?v=1774932967', .262, .047, .262, .051]],
  'Prismatic Evolutions': [['1/0787/2269/5424/files/pokemontcg-scarlet_violet-prismaticevolutions-boosterpack1_1024x_2c4c84fc-eee4-4623-a2ba-765172e9a5b7.webp?v=1758086751', .2275, 0, .23, 0],
    ['1/0531/3124/7773/files/pokemon-tcg-scarlet-violet-85-prismatic-evolutions-booster-pack-9257315.webp?v=1764904574', .233, 0, .237, 0]],
  'Surging Sparks': [['1/0787/2269/5424/files/Pokemon-TCG-Scarlet-Violet-Surging-Sparks-Booster-Wrap-Pikachu-Stellar_EN-559x1024_0d8905bb-7295-4b01-b686-eace0c5199c3.jpg?v=1758086712', .2275, 0, .23, 0],
    ['1/0790/9035/2340/files/POKEMONTCGScarlet_VioletSurgingSparksSingleBoosterPack_04_600x600_d50dc0c9-7e6e-4f54-9e34-02fd8d47f56d.webp?v=1774932928', .242, .019, .247, .019]],
  'Stellar Crown': [['1/0611/7169/5872/files/Pokemon-TCG-Scarlet-Violet-Stellar-Crown-Booster-Wrap-Lapras-Stellar_EN-559x1024.jpg?v=1748483397', .2275, 0, .23, 0],
    ['1/0753/8334/1366/files/pokemon-tcg-scarlet-violet-stellar-crown-booster-wrap-cinderace-stellar_en-559x1024_2.webp?v=1738319121', .243, .019, .248, .019]],
  'Shrouded Fable': [['1/0611/7169/5872/files/Pokemon_TCG_Scarlet_Violet_Shrouded_Fable_Booster_Wrap_Pecharunt-copy.jpg?v=1732962775', .2275, 0, .23, 0],
    ['1/0567/7226/4086/files/pokemon-trading-card-game-scarlet-and-violet-6-5-shrouded-fable-booster-pack-1.webp?v=1790692032', .233, 0, .237, 0]],
  'Twilight Masquerade': [['1/0010/3491/1809/files/PokemonTCGScarletViolet--TwilightMasqueradeBoosterWrap-Ogerpon_EN-655x1200-32d5abf.png?v=1785988808'],
    ['1/0611/7169/5872/files/Pokemon-TCG-Scarlet-Violet-Twilight-Masquerade-Booster-Wrap-Ogerpon_EN-559x1024.jpg?v=1717376797', .233, 0, .233, 0]],
  'Temporal Forces': [['1/0010/3491/1809/files/PokemonTCGScarletViolet--TemporalForcesBoosterWrap-WalkingWake_EN-655x1200-32d5abf.png?v=1785973308'],
    ['1/0786/1501/9821/files/50.png?v=1798287910', .13, 0, .13, 0]],
  'Paldean Fates': [['1/0787/2269/5424/files/Pokemon-TCG-Scarlet-Violet-Paldean-Fates-Booster-Wrap-Ceruledge_EN-559x1024_2d99c36f-a316-4ce1-8168-1e85bdce725d.jpg?v=1758086933', .2275, 0, .23, 0],
    ['1/0981/5546/2978/files/s-l1600_40e4941a-16f9-4d17-a3d1-4f59139e81b2.webp?v=1774653432', .243, .015, .257, .03]],
  'Paradox Rift': [['1/0753/8334/1366/files/Pokemon-TCG-Scarlet-Violet-Paradox-Rift-Booster-Roaring-Moon_EN-559x1024.jpg?v=1701335001'],
    ['1/0010/3491/1809/files/PokemonTCGScarletViolet--ParadoxRiftBooster-Armarouge_EN-655x1200-32d5abf.png?v=1785981036']],
  'Pokémon 151': [['1/0010/3491/1809/files/Pokemon_TCG_Scarlet_Violet_151_Booster_Wrap_Mew_31018af5-bb65-45a2-964b-e203033920f0.png?v=1758902446', .09, 0, .0975, 0],
    ['1/0696/5883/7247/files/Pokemon-Scarlet-_-Violet-151-Booster-Pack-TCG-1.webp?v=1775492416', .257, .037, .252, .042]],
  'Obsidian Flames': [['1/0010/3491/1809/files/PokemonTCGScarletViolet--ObsidianFlamesBoosterWrap-Charizard_EN-655x1200-32d5abf.png?v=1785989446'],
    ['1/0567/7226/4086/files/pokemon-trading-card-game-scarlet-and-violet-3-obsidian-flames-booster-pack-1.png?v=1790688613', .233, 0, .237, 0]],
  'Paldea Evolved': [['1/0010/3491/1809/products/PokemonTCGScarletViolet--PaldeaEvolvedBooster-Chien-Pao_EN-780x1429-fa3488c_5bf2f480-632e-43b2-8055-5e218088c2fc.png?v=1786003680'],
    ['1/0567/7226/4086/products/pokemon-trading-card-game-scarlet-and-violet-2-paldea-evolved-booster-pack-1.png?v=1790688441', .237, 0, .233, 0]],
  'Scarlet & Violet': [['1/0440/6493/1998/products/Pokemon-TCG-Scarlet-Violet-Booster-Wrap-Starters_EN-559x1024.jpg?v=1674799860'],
    ['1/0010/3491/1809/products/PokemonTCGScarletViolet-BoosterWrap-Gyarados_EN-655x1200-32d5abf_fb878276-384a-447c-96a6-e535be6d3b2a.png?v=1758872533', .092, 0, .085, 0]],
};
// Every photo of a set's pack, with `first` in front: packs in a box come in a few designs. The others are for when that one doesn't load.
// `size` is how many pixels wide it's needed.
export function packPhotos(set, size, first = 0) {
  if (!REAL || !Object.hasOwn(PHOTOS, set)) return [];
  const all = PHOTOS[set], part = n => `${(n * 100).toFixed(2)}%`;
  return all.map((_, n) => all[(n + first) % all.length]).map(([file, left = 0, top = 0, right = 0, bottom = 0]) => {
    const wide = 1 - left - right, high = 1 - top - bottom;
    return {src: `${SHOPS}${file}&width=${Math.ceil(size / wide / 100) * 100}`, place: {width: part(1 / wide), height: part(1 / high), left: part(-left / wide), top: part(-top / high)}};
  });
}
// Where a card's picture is, the best first. TCGdex (https://tcgdex.dev) has nearly every card. TCGplayer has all of them by the number their price has, and is
// the only one with the secret Mews, the reprinted classics in 30th Celebration and the pattern in a Poké Ball or Master Ball foil.
export function cardPhotos({dex, shop, own}, big) {
  const one = dex && `${dex}/${big ? 'high' : 'low'}.webp`, two = `https://tcgplayer-cdn.tcgplayer.com/product/${shop}_${big ? 'in_1000x1000' : '400w'}.jpg`;
  return !REAL ? [] : own ? [two, one].filter(Boolean) : [one, two].filter(Boolean);
}
// the back of every English card, from Bulbagarden Archives: https://archives.bulbagarden.net/wiki/File:Cardback.jpg
export const cardBack = () => REAL ? 'https://archives.bulbagarden.net/media/upload/thumb/1/17/Cardback.jpg/429px-Cardback.jpg' : null;
