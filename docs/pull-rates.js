// The odds in each set's packs, for the pack opening page, and where each came from. Pokémon doesn't publish any, so these were all counted by people
// opening packs, and every one is an estimate. This is the only place they're set.
//
// A number means "1 in this many packs". Each is for one place in the pack:
//     foil   the first reverse foil's place     art   the second one's, where illustrations go     rare   the rare's
// Otherwise a pack has four commons, three uncommons, two reverse foils and a rare. 30th Celebration has five cards: see pack-engine.js.
// `packs` is how many were opened, from the fewest for any one rarity to the most, and `few` is a rarity that has hardly ever been seen.
const PROJECT = {by: 'the PTCG Pack Simulator project', url: 'https://github.com/Pepper0ni/TTS-PTCG-Pack-Simulator/wiki/Pull-rate-and-card-order-Information'}; // read on 1 January 2027
const both = (...each) => 1 / each.reduce((sum, n) => sum + 1 / n, 0); // counted apart, for Pokémon and for trainers

export const RATES = {
  // Three openings on YouTube: 448 Double Rares, 171 Ultra Rares, 244 Illustration Rares and 26 Special Illustration Rares in 2,152 packs. Only 3 gold
  // cards turned up, which is too few to go by, so that one is the average of all six main Mega Evolution sets: about 64.5 in 74,391.
  'Delta Reign': {by: 'Poké Life', url: 'https://www.tcgsetprices.com/pokemon/sets/delta-reign/pull-rates/', packs: [2152, 2152], rare: {UR: 2152 / 171, DR: 2152 / 448}, art: {MHR: 74391 / 64.5, SIR: 2152 / 26, IR: 2152 / 244}, few: 'MHR'},
  // TCGplayer says 1 in 5 for Double Rares here. That looks copied from its Pitch Black article, and both larger counts found about 1 in 4.
  '30th Celebration': {...PROJECT, packs: [10671, 17686], five: true, rare: {RGB: 17686 / 2, FUR: 98.3, SIR: 18.95, DR: 4.25}, art: {CC: 9.76, IR: 5.11}, few: 'RGB'},
  'Pitch Black': {...PROJECT, packs: [9635, 13075], rare: {UR: 12.2, DR: 4.76}, art: {MHR: 1089.5, SIR: 79.24, IR: 9}},
  'Chaos Rising': {...PROJECT, packs: [14380, 17933], rare: {UR: 11.82, DR: 4.86}, art: {MHR: 1236.76, SIR: 85.05, IR: 9.08}},
  'Perfect Order': {...PROJECT, packs: [5846, 7885], rare: {UR: 11.5, DR: 4.78}, art: {MHR: 1971.25, SIR: 78.06, IR: 8.81}, few: 'MHR'},
  // Its reverse foils are always patterned: one has a kind of ball on it and the other has energy. 8 god packs turned up in 19,214.
  'Ascended Heroes': {...PROJECT, packs: [8100, 19214], rare: {MAR: 33.86, UR: 18.57, DR: 5.05}, art: {MHR: 1022.02, SIR: 86.22, IR: 8.82}, patterned: true, god: 2401.25, few: 'GOD'},
  'Phantasmal Flames': {...PROJECT, packs: [10692, 16502], rare: {UR: 12.06, DR: 4.75}, art: {MHR: 1269, SIR: 80.8, IR: 8.92}},
  'Mega Evolution': {...PROJECT, packs: [9329, 16844], rare: {UR: 12.2, DR: 4.82}, art: {MHR: 935.77, SIR: 84, IR: 8.99}},
  'Black Bolt': {...PROJECT, packs: [2691, 6113], rare: {UR: 15.35, DR: 4.65}, art: {BWR: 1222.6, SIR: 78.625, IR: 6}, foil: {MB: 21.3, PB: 3.13}, few: 'BWR'},
  'White Flare': {...PROJECT, packs: [2691, 6113], rare: {UR: 15.35, DR: 4.65}, art: {BWR: 1222.6, SIR: 78.625, IR: 6}, foil: {MB: 21.3, PB: 3.13}, few: 'BWR'},
  'Destined Rivals': {...PROJECT, packs: [15216, 18816], rare: {UR: 15.2, DR: 4.96}, art: {HR: 144.07, SIR: 86.7, IR: 11.64}},
  'Journey Together': {...PROJECT, packs: [16885, 16885], rare: {UR: 15.12, DR: 4.88}, art: {HR: 136.8, SIR: 84.5, IR: 11.6}},
  // It has god packs too, but nobody has counted how often, so the page leaves them out
  'Prismatic Evolutions': {...PROJECT, packs: [2465, 8329], rare: {UR: 14.47, DR: 6.01}, art: {HR: 161.04, SIR: 78.1, MB: 19.84}, foil: {ACE: 20.52, PB: 3.02}},
  'Surging Sparks': {...PROJECT, packs: [10734, 21076], rare: {UR: 14.99, DR: 5.89}, art: {HR: 161.62, SIR: 81.37, IR: 13.04}, foil: {ACE: 20.12}},
  'Stellar Crown': {...PROJECT, packs: [10088, 11088], rare: {UR: 14.72, DR: 5.92}, art: {HR: 139.65, SIR: 90.29, IR: 12.96}, foil: {ACE: 20.58}},
  'Shrouded Fable': {...PROJECT, packs: [1608, 4756], rare: {UR: both(25.43, 33.25), DR: 5.66}, art: {HR: 148.6, SIR: 73.1, IR: 12.58}, foil: {ACE: 21}},
  'Twilight Masquerade': {...PROJECT, packs: [10376, 17852], rare: {UR: 14.95, DR: 5.87}, art: {HR: 137.95, SIR: 78.78, IR: 12.79}, foil: {ACE: 19.53}},
  'Temporal Forces': {...PROJECT, packs: [3751, 11751], rare: {UR: both(21.31, 52.831), DR: 5.945}, art: {HR: 138.9, SIR: 81.83, IR: 13.14}, foil: {ACE: 19.62}},
  // `one`: a pack never has something good in both the rare's place and the illustration's
  'Paldean Fates': {...PROJECT, packs: [4196, 4196], rare: {UR: 14, DR: 6.7}, art: {HR: 72.15, SIR: 53.2, IR: 13.14}, foil: {SUR: 12.91, SHR: 3.97}, one: true},
  'Paradox Rift': {...PROJECT, packs: [7946, 15946], rare: {UR: both(23.9, 38.5), DR: 6.46}, art: {HR: 79, SIR: 47.9, IR: 12.92}, one: true},
  'Pokémon 151': {...PROJECT, packs: [2392, 5302], rare: {UR: both(20.8, 95.68), DR: 7.2}, art: {HR: 46.27, SIR: 31.73, IR: 12.57}}, // the same goes for its god packs
  'Obsidian Flames': {...PROJECT, packs: [8779, 16779], rare: {UR: both(22.68, 47.45), DR: 7.42}, art: {HR: 51.37, SIR: 32.12, IR: 13.15}},
  'Paldea Evolved': {...PROJECT, packs: [15811, 24456], rare: {UR: both(23.15, 43.44), DR: 7.365}, art: {HR: 52.84, SIR: 31.2, IR: 13.39}},
  'Scarlet & Violet': {...PROJECT, packs: [22019, 22019], rare: {UR: 15, DR: 7.35}, art: {HR: 53.5, SIR: 30.8, IR: 13}},
};
