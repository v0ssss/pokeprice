// Makes the list of cards in each set for the pack opening page, from TCGdex's open card database (MIT licence). Run it by hand when a set comes out:
//     git clone --depth 1 https://github.com/tcgdex/cards-database ../cards-database
//     node card-lists.mjs ../cards-database
// Then add the set to docs/pull-rates.js and docs/pack-photos.js. Each set gets docs/cards/NAME.json:
//     art      where TCGdex keeps its pictures. Add a card's number and /low.webp or /high.webp. `instead` has the ones that are kept somewhere else
//     groups   TCGplayer's numbers for the set, which card-prices.mjs reads prices by
//     cards    [number, name, rarity, type, TCGplayer's number, and the numbers of its patterned foils]
import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {slug} from './docs/data.js';

// The set's name on PokePrice, and where TCGdex has it. A second place is part of the same packs.
export const SETS = {
  'Delta Reign': ['Mega Evolution/Delta Reign'], '30th Celebration': ['Mega Evolution/30th Celebration', 'Mega Evolution/30th Classic Collection'], 'Pitch Black': ['Mega Evolution/Pitch Black'],
  'Chaos Rising': ['Mega Evolution/Chaos Rising'], 'Perfect Order': ['Mega Evolution/Perfect Order'], 'Ascended Heroes': ['Mega Evolution/Ascended Heroes'],
  'Phantasmal Flames': ['Mega Evolution/Phantasmal Flames'], 'Mega Evolution': ['Mega Evolution/Mega Evolution'],
  'Black Bolt': ['Scarlet & Violet/Black Bolt'], 'White Flare': ['Scarlet & Violet/White Flare'], 'Destined Rivals': ['Scarlet & Violet/Destined Rivals'], 'Journey Together': ['Scarlet & Violet/Journey Together'],
  'Prismatic Evolutions': ['Scarlet & Violet/Prismatic Evolutions'], 'Surging Sparks': ['Scarlet & Violet/Surging Sparks'], 'Stellar Crown': ['Scarlet & Violet/Stellar Crown'], 'Shrouded Fable': ['Scarlet & Violet/Shrouded Fable'],
  'Twilight Masquerade': ['Scarlet & Violet/Twilight Masquerade'], 'Temporal Forces': ['Scarlet & Violet/Temporal Forces'], 'Paldean Fates': ['Scarlet & Violet/Paldean Fates'], 'Paradox Rift': ['Scarlet & Violet/Paradox Rift'],
  'Pokémon 151': ['Scarlet & Violet/151'], 'Obsidian Flames': ['Scarlet & Violet/Obsidian Flames'], 'Paldea Evolved': ['Scarlet & Violet/Paldea Evolved'], 'Scarlet & Violet': ['Scarlet & Violet/Scarlet & Violet'],
};
// TCGdex has no pictures of 30th Celebration's reprinted classics. Each one has the same art as the card it copies, so these are those cards, matched by number, name and artist.
const ORIGINALS = ['base/base1/4', 'ex/ex1/5', 'ex/ex11/11', 'bw/bw10/11', 'gym/gym1/18', 'ex/ex7/19', 'neo/neo1/25', 'sm/sm9/33', 'xy/xy9/41', 'dp/dp6/43', 'pl/pl1/47', 'swsh/swsh4/50', 'sm/sm4/57', 'base/base1/58', 'gym/gym2/69', 'bw/bw6/85', 'sm/sm1/89',
  'hgss/hgss4/94', 'hgss/hgss4/99', 'hgss/hgss4/100', 'bw/bw3/101', 'dp/dp4/106', 'xy/xy5/106', 'neo/neo4/106', 'ex/ex10/108', 'swsh/swsh8/114', 'swsh/swsh9/123', 'swsh/swsh1/138', 'ecard/ecard2/149', 'sv/sv02/203'];
const RARITY = {'Common': 'C', 'Uncommon': 'U', 'Rare': 'R', 'Double rare': 'DR', 'Ultra Rare': 'UR', 'Illustration rare': 'IR', 'Special illustration rare': 'SIR', 'Mega Hyper Rare': 'MHR', 'Mega Attack Rare': 'MAR', 'Hyper rare': 'HR',
  'ACE SPEC Rare': 'ACE', 'Shiny rare': 'SHR', 'Shiny Ultra Rare': 'SUR', 'Black White Rare': 'BWR', 'Pikachu Rare': 'PIK', 'Futuristic Rare': 'FUR', 'RGB Rare': 'RGB'};
const TYPE = {Grass: 'G', Fire: 'F', Water: 'W', Lightning: 'L', Psychic: 'P', Fighting: 'I', Darkness: 'D', Metal: 'M', Dragon: 'N', Colorless: 'C'};
const BALLS = ['pokeball', 'friendball', 'duskball', 'loveball', 'quickball', 'team-rocket']; // Ascended Heroes has a kind of ball for each Pokémon

// One card's file. They're small TypeScript files, all laid out the same way.
export function readCard(text) {
  const one = (re, what) => { const m = re.exec(text); if (!m && what) throw new Error(`no ${what}`); return m?.[1]; };
  const from = text.search(/\n\t*variants: \[/), kinds = (from < 0 ? '' : text.slice(from)).split(/\btype: (?=["'])/).slice(1).map(t => ({type: /^["']([^"']+)/.exec(t)[1], foil: /\bfoil: ["']([^"']+)/.exec(t)?.[1], stamp: /\bstamp: /.test(t), id: Number(/tcgplayer: (\d+)/.exec(t)?.[1] || 0)})).filter(k => k.id);
  const usual = k => !k.foil && !k.stamp, plain = kinds.find(k => usual(k) && k.type !== 'reverse') || kinds.find(usual) || kinds.find(k => k.type !== 'reverse') || kinds[0], foils = {}; // a stamped one came from somewhere else, such as a league
  for (const k of kinds) { const key = k.foil === 'masterball' ? 'm' : k.foil === 'energy' ? 'e' : BALLS.includes(k.foil) && k.type === 'reverse' ? 'p' : ''; if (key) foils[key] = k.id; }
  return {name: one(/\n\tname: \{[^}]*?\ben: (?:"((?:[^"\\]|\\.)*)"|')/, 'name').replace(/\\(.)/g, '$1'), rarity: one(/\n\trarity: ["']([^"']+)/, 'rarity'), type: TYPE[one(/\n\ttypes: \[\s*["']([^"']+)/)] || 'T', id: plain?.id || 0, foils};
}

export function readSet(root, name) {
  const cards = [], groups = [], art = [];
  for (const [part, place] of SETS[name].entries()) {
    const about = readFileSync(`${root}/data/${place}.ts`, 'utf8'), id = /\n\tid: "([^"]+)"/.exec(about)[1], series = /id: "([^"]+)"/.exec(readFileSync(`${root}/data/${place.split('/')[0]}.ts`, 'utf8'))[1];
    groups.push(Number(/tcgplayer: (\d+)/.exec(about)[1]));
    art.push(`https://assets.tcgdex.net/en/${series}/${id}`);
    for (const f of readdirSync(`${root}/data/${place}`).filter(f => f.endsWith('.ts')).sort()) {
      let c; try { c = readCard(readFileSync(`${root}/data/${place}/${f}`, 'utf8')); } catch (e) { throw new Error(`${place}/${f}: ${e.message}`); }
      const r = part ? 'CC' : RARITY[c.rarity]; // the second part of 30th Celebration is its old cards printed again
      if (!r) throw new Error(`${place}/${f}: a rarity this doesn't know, ${c.rarity}`);
      cards.push([(part ? '+' : '') + f.slice(0, -3), c.name, r, c.type, c.id, ...(Object.keys(c.foils).length ? [c.foils] : [])]);
    }
  }
  return {name, art: art[0], ...(SETS[name][1] ? {instead: Object.fromEntries(cards.filter(c => c[2] === 'CC').map((c, i) => [c[0], ORIGINALS[i]]))} : {}), groups, cards};
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const root = process.argv[2];
  if (!root || !existsSync(root + '/data')) { console.error('Say where the copy of tcgdex/cards-database is: node card-lists.mjs ../cards-database'); process.exit(1); }
  mkdirSync('docs/cards', {recursive: true});
  for (const name of Object.keys(SETS)) {
    const set = readSet(root, name), rows = set.cards.map(c => JSON.stringify(c)).join(',\n');
    writeFileSync(`docs/cards/${slug(name)}.json`, JSON.stringify({...set, cards: undefined}).slice(0, -1) + `,"cards":[\n${rows}\n]}\n`);
    const without = set.cards.filter(c => !c[4]).map(c => c[0]);
    console.log(name.padEnd(22), set.cards.length, 'cards', without.length ? 'without a price number: ' + without.join(' ') : '');
  }
}
