// Our own drawings of sets and products, for dark or patterned places and for when there's no photo we can use. They're abstract: no logos,
// characters or set artwork. Each one comes out as the address of a picture, so it goes in an <img> the way a photo does.

// A set, or a box with no set, has a pattern and four colours: background, main, second and highlight. Anything that isn't here gets PLAIN.
const PLAIN = ['rings', '#1c2047', '#4450c4', '#8f9bf0', '#e6e9ff'];
const LOOKS = {
  'Flowing Fists': ['waves', '#0d4a5c', '#18b3a7', '#f2604f', '#ffe08a'], 'Delta Reign': ['shards', '#14503a', '#43c463', '#f4c531', '#e9ffd1'],
  'Pitch Black': ['moon', '#1c1030', '#6c35b8', '#e0468f', '#f6d9ff'], 'Chaos Rising': ['bolts', '#10285f', '#2f7df0', '#ff5d8f', '#c9f0ff'],
  'Perfect Order': ['hex', '#7a1f3d', '#f0a52c', '#f7d774', '#fff6dc'], 'Ascended Heroes': ['rays', '#5a2a8a', '#13b5c4', '#ffc928', '#fff3b8'],
  'Phantasmal Flames': ['flames', '#161b45', '#3f74ff', '#ff8a2b', '#ffe6a3'], '30th Celebration': ['stars', '#a87512', '#f0c548', '#fff0b5', '#ffffff'],
  'Mega Evolution': ['shards', '#233a7a', '#7aa2ff', '#ff9d5c', '#ffffff'], 'Black Bolt': ['bolts', '#15151f', '#4b4f8e', '#9ad1ff', '#ffffff'],
  'White Flare': ['rays', '#a9b1d6', '#e8ebfb', '#ff9c6b', '#ffffff'], 'Destined Rivals': ['stripes', '#2a0f14', '#c62b32', '#f08a24', '#ffe0c2'],
  'Journey Together': ['swoosh', '#1f5a40', '#ffb84d', '#ff8f6b', '#ffffff'], 'Prismatic Evolutions': ['facets', '#8a6fd8', '#f7a8d0', '#9fe3f2', '#fff8c9'],
  'Surging Sparks': ['bolts', '#2b2270', '#4fc3ff', '#f7c81e', '#fffbd1'], 'Mega Dream ex': ['dots', '#8f2f7c', '#ff8fc4', '#ffd166', '#fff0fa'],
  'Ninja Spinner': ['pinwheel', '#0f2a4a', '#2c9be0', '#e8385d', '#d8f1ff'], 'Pokémon 151': ['rings', '#8a1f22', '#f04d3a', '#ffd24a', '#fff1d6'],
  'Valentine’s Box': ['hearts', '#b02a5b', '#ff7fa6', '#ffd0dc', '#ffffff'], 'Pokémon Day 2027 Collection': ['confetti', '#1c5fc4', '#ffd23d', '#ff6a5c', '#ffffff'],
  'Mega Rayquaza ex Premium Tournament Collection': ['swoosh', '#0c3b2e', '#19a05f', '#f2c230', '#e2ffe9'],
};
// what goes behind white words about a set: its own colour, or a darker one where that's too pale to read them on
const DARKER = {'White Flare': '#8a5a3c', 'Prismatic Evolutions': '#7c60cc', '30th Celebration': '#9b6b10'};
export const setLook = name => lookOf(name); // its pattern and four colours
export const setColour = name => DARKER[known(name)] || lookOf(name)[1];
const known = name => { const as = String(name || '').replace(/'/g, '’'); return Object.hasOwn(LOOKS, as) ? as : ''; }, lookOf = name => LOOKS[known(name)] || PLAIN;

// ---------- patterns, on a square of 100 ----------
const each = (n, draw) => Array.from({length: n}, (_, i) => draw(i)).join('');
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`, ring = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more}/>`;
const star = (x, y, r, fill) => path(`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`, fill);
const crystal = (x, y, w, h, right, left) => path(`M${x} ${y}l${w} ${h * .4}-${w} ${h * .6}Z`, right) + path(`M${x} ${y}l${-w} ${h * .4} ${w} ${h * .6}Z`, left);
const flame = (size, fill) => path('M54 2c4 24 32 32 32 60a36 34 0 0 1-72 0c0-20 14-24 15-42 10 6 13 14 12 22 8-10 14-22 13-40Z', fill, ` transform="translate(50 96) scale(${size}) translate(-50 -96)"`);
const PATTERNS = {
  waves: c => ring(68, 30, 19, c[3]) + ring(68, 30, 12, c[2]) + each(5, i => { const wave = `M${-10 - i * 7} ${38 + i * 13}q14-20 28 0t28 0 28 0 28 0 28 0`; return path(wave + 'V110H-60Z', c[[1, 0, 2, 1, 0][i]]) + path(wave, 'none', ` stroke="${c[3]}" stroke-width="1.6"`); }),
  shards: c => each(9, i => path(`M50 60L${i * 14 - 10} -5h9Z`, c[1], ' opacity=".35"')) + crystal(22, 34, 11, 62, c[2], c[1]) + crystal(80, 28, 12, 66, c[1], c[0]) + crystal(38, 18, 13, 80, c[3], c[1]) + crystal(64, 8, 16, 92, c[2], c[1]) + crystal(50, 42, 11, 60, c[3], c[2]),
  moon: c => ring(52, 46, 42, c[1], ' opacity=".4"') + ring(52, 46, 32, c[1]) + ring(52, 46, 24, c[3]) + ring(62, 40, 21, c[1]) + star(18, 18, 9, c[3]) + star(86, 72, 8, c[2]) + star(22, 74, 5, c[3]) + path('M0 84q24-18 52-4t48-6v26H0Z', c[2]) + path('M0 92q30-12 58-2t42-2v12H0Z', c[0]),
  bolts: c => each(7, i => path(`M${i * 22 - 40} 105L${i * 22 + 20} -5h9L${i * 22 - 31} 105Z`, c[1], ' opacity=".45"')) + path('M62-4L22 54h22L30 104 82 40H56L74-4Z', c[2]) + path('M58 4L30 50h20L40 88 72 44H50L66 4Z', c[3]),
  hex: c => each(25, i => path(`M${i % 5 * 25} ${(i / 5 | 0) * 25 - 12}l12 12-12 12-12-12Z`, c[1], ` opacity="${.25 + i % 3 * .2}"`)) + path('M50 6l42 44-42 44L8 50Z', c[1]) + path('M50 18l31 32-31 32-31-32Z', c[3]) + path('M50 30l20 20-20 20-20-20Z', c[0]) + path('M50 30l20 20H30Z', c[2]),
  rays: c => each(12, i => { const at = turn => `${46 + 130 * Math.cos(turn)} ${58 + 130 * Math.sin(turn)}`; return path(`M46 58L${at(i * Math.PI / 6)} ${at(i * Math.PI / 6 + .27)}Z`, c[1]); }) + ring(46, 58, 30, c[2]) + ring(46, 58, 21, c[3]) + ring(46, 58, 13, c[2]) + star(82, 20, 13, c[3]),
  flames: c => flame(1.2, c[1]) + flame(.86, c[2]) + flame(.5, c[3]) + star(16, 20, 7, c[3]) + star(86, 26, 5, c[2]),
  stars: c => ring(50, 50, 46, c[1], ' opacity=".5"') + star(50, 48, 42, c[2]) + star(50, 48, 22, c[3]) + star(16, 22, 11, c[3]) + star(84, 20, 9, c[2]) + star(82, 82, 12, c[3]) + star(18, 80, 8, c[2]),
  facets: c => each(18, i => { const x = i % 6 * 20 - 10, y = (i / 6 | 0) * 34; return path(`M${x} ${y}h20l-10 34Z`, c[1 + i % 3]) + path(`M${x + 20} ${y}l10 34H${x + 10}Z`, c[(i * 2 + 1) % 4], ' opacity=".8"'); }) + star(50, 50, 26, '#fff'),
  stripes: c => each(6, i => path(`M${i * 30 - 60} 105L${i * 30} -5h14L${i * 30 - 46} 105Z`, c[1])) + path('M50 14l36 62H14Z', c[3]) + path('M50 30l23 40H27Z', c[1]) + path('M50 44l11 20H39Z', c[2]),
  pinwheel: c => ring(50, 50, 46, c[1], ' opacity=".5"') + each(4, i => path('M50 50C44 26 62 4 88 8 74 18 76 38 50 50Z', c[i % 2 ? 2 : 3], ` transform="rotate(${i * 90} 50 50)"`)) + ring(50, 50, 8, c[0]),
  dots: c => each(49, i => ring(i % 7 * 16 + 2, (i / 7 | 0) * 16 + 2, 1.5 + (i / 7 | 0) * 1.1, c[1])) + ring(40, 42, 25, c[2]) + ring(62, 58, 21, c[3], ' opacity=".9"'),
  rings: c => each(7, i => ring(60, 42, 72 - i * 10, c[[1, 0, 2, 0, 1, 3, 2][i]])),
  hearts: c => [[50, 44, 2.5, 2], [18, 18, 1, 1], [84, 20, 1.2, 1], [16, 80, 1.2, 3], [84, 80, 1, 3]].map(([x, y, size, of]) => path('M0 13C-18 1-10-12 0-4 10-12 18 1 0 13Z', c[of], ` transform="translate(${x} ${y}) scale(${size})"`)).join(''),
  confetti: c => each(26, i => { const x = i * 37 % 98, y = i * 53 % 96; return `<rect x="${x}" y="${y}" width="11" height="6" rx="1" transform="rotate(${i * 41} ${x} ${y})" fill="${c[1 + i % 3]}"/>`; }) + ring(50, 50, 23, c[1]) + star(50, 50, 19, c[3]),
  swoosh: c => path('M-10 90C30 100 20 20 60 26s20 50 60 20', 'none', ` stroke="${c[1]}" stroke-width="30"`) + path('M-10 84C26 92 22 14 62 20s16 48 58 20', 'none', ` stroke="${c[2]}" stroke-width="7"`) + star(26, 24, 12, c[3]) + star(82, 78, 9, c[3]),
};
const cloth = ([name, ...c]) => `<rect width="100" height="100" fill="${c[0]}"/>${PATTERNS[name](c)}`;

// ---------- products, on 200 by 196. The pattern is in each drawing once, as #art, and every side of the box borrows it ----------
const art = (w, h, more = '') => `<use href="#art"${more} width="${w}" height="${h}"/>`;
const face = (skew, w, h, over = '') => `<g transform="matrix(${skew})">${art(w, h)}${over}</g>`;
const plate = (x, y, n) => { const w = String(n).length * 13 + 13; return n ? `<rect x="${x}" y="${y}" width="${w}" height="25" rx="4" fill="#fff"/><text x="${x + w / 2}" y="${y + 19}" text-anchor="middle" font-family="Archivo,Arial,sans-serif" font-weight="900" font-size="18" fill="#12142b">${n}</text>` : ''; };
function box(c, x, y, w, h, deep, over = '') {
  const lid = `M${x} ${y}l${w} ${-.07 * w} ${-deep} ${-.32 * deep} ${-w} ${.07 * w}Z`;
  return path(lid, c[2]) + path(lid, '#fff', ' opacity=".3"') + face(`1 .32 0 1 ${x - deep} ${y - .32 * deep}`, deep, h, `<rect width="${deep}" height="${h}" fill="#080a26" opacity=".52"/>`)
    + face(`1 -.07 0 1 ${x} ${y}`, w, h, `<rect width="${w}" height="${h}" fill="url(#lit)"/>${over}<path d="M.7 0V${h}" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"/>`);
}
function foil(c, x, y, w, h, turn, n) {
  const z = w / 10, shape = `M0 0${each(5, () => `l${z} -3 ${z} 3`)}V${h}${each(5, () => `l${-z} 3 ${-z} -3`)}Z`;
  return `<g transform="translate(${x} ${y}) rotate(${turn})">${path(shape, c[2])}${art(w, h - 18, ' y="9"')}${path(shape, 'url(#foil)')}<path d="M0 9H${w}M0 ${h - 9}H${w}" stroke="#fff" stroke-opacity=".5"/>${plate(w - 32, h - 42, n)}</g>`;
}
const SHAPES = {
  box: (c, n) => face('1 -.07 0 1 32 40', 118, 62, '<rect width="118" height="62" fill="#080a26" opacity=".22"/><rect width="118" height="62" fill="url(#lit)"/>') + each(6, i => foil(c, 38 + i * 19, 79 - i * 1.3, 17, 60, 0)) + box(c, 60, 112, 122, 74, 30, plate(8, 41, n)),
  etb: (c, n) => box(c, 58, 56, 126, 128, 38, `<rect y="110" width="126" height="18" fill="#0b0d24" opacity=".8"/>${plate(9, 76, n)}`),
  bundle: (c, n) => box(c, 72, 58, 86, 126, 28, plate(8, 92, n)),
  pack: (c, n) => foil(c, 48, 24, 92, 160, 3, n),
  blister: (c, n) => path('M26 14h148a6 6 0 0 1 6 6v160a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8V20a6 6 0 0 1 6-6Z', c[1]) + path('M20 60h160v66L20 150Z', c[2]) + '<rect x="84" y="21" width="32" height="10" rx="5" fill="#cdd4ff"/>' + foil(c, 30, 58, 50, 96, -5) + foil(c, 120, 54, 50, 96, 5) + foil(c, 72, 50, 56, 104, 0)
    + `<rect x="28" y="42" width="144" height="122" rx="10" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-opacity=".75" stroke-width="1.5"/>${path('M38 48h42L46 158h-8Z', '#fff', ' opacity=".18"')}${plate(130, 156, n)}`,
  collection: c => box(c, 40, 58, 146, 126, 24, '<rect x="10" y="12" width="126" height="78" rx="6" fill="#0b0d24" opacity=".55"/>' + [[16, 24, 54, 29, 39], [56, 20, 62, 34, 44], [96, 24, 54, 29, 39]].map(([x, y, h, top, line]) =>
    `<g transform="translate(${x} ${y})"><rect width="35" height="${h}" rx="3" fill="#fff6d8"/>${art(29, top, ' x="3" y="3"')}<path d="M4 ${line}h27M4 ${line + 6}h19" stroke="#8a8fb5" stroke-width="2"/></g>`).join('')
    + `${path('M10 12h50L24 90H10Z', '#fff', ' opacity=".13"')}<rect y="100" width="146" height="26" fill="${c[3]}"/><path d="M12 113h64" stroke="#0b0d24" stroke-opacity=".5" stroke-width="5"/>`),
};
const stop = (at, colour, opacity) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`;
const LIGHT = `<linearGradient id="lit" x1="0" y1="0" x2="1" y2="1">${stop(0, '#fff', .34)}${stop(.45, '#fff', 0)}${stop(1, '#0a0b2a', .3)}</linearGradient><linearGradient id="foil" x1="0" y1="0" x2="1" y2=".25">${stop(0, '#000', .28)}${stop(.22, '#fff', .42)}${stop(.4, '#fff', 0)}${stop(.78, '#fff', .16)}${stop(1, '#000', .34)}</linearGradient>`;

// ---------- the addresses ----------
const made = new Map(); // each is drawn once
function address(key, view, draw) {
  if (!made.has(key)) made.set(key, 'data:image/svg+xml,' + `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${view}>${draw()}</svg>`.replace(/-?\d+\.\d{3,}/g, n => String(+(+n).toFixed(2))).replace(/[%#<>"&]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()));
  return made.get(key);
}
// a set's pattern, which fills whatever it's put in
export const pattern = set => address(`pattern|${known(set)}`, '100 100" preserveAspectRatio="xMidYMid slice"', () => cloth(lookOf(set)));
// `kind` is one of the six in GROUPS in data.js. `packs` goes on the box, so only give it when we're sure.
export const drawing = (kind, set, packs = 0) => address(`${kind}|${known(set)}|${packs}`, '200 196"', () => `<defs><symbol id="art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">${cloth(lookOf(set))}</symbol>${LIGHT}</defs>${SHAPES[kind](lookOf(set), packs > 1 && packs)}`);
// a pattern in any four colours, for a card we have no picture of on the pack opening page. The same `key` always gets the same pattern
export const scrap = (key, colours) => address('scrap|' + key, '100 100" preserveAspectRatio="xMidYMid slice"', () => cloth([Object.keys(PATTERNS)[[...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % Object.keys(PATTERNS).length], ...colours]));
