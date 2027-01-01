// The parts of the pack opening page that are the same in the browser and in the page Cloudflare sends first, like views.js.
import {RATES} from './pull-rates.js';
import {packPhoto} from './pack-photos.js';
import {h, icon, painted} from './ui.js';
import {pattern, setLook} from './art.js';

export const OPEN = {title: 'Pokémon pack opening simulator, with Australian prices | PokePrice', description: 'Open pretend Pokémon TCG packs, booster boxes, tins and Elite Trainer Boxes. Flip every card and see what you’d have made or lost at today’s Australian prices.'};

// ---------- a booster pack ----------
// The shop's photo, in the parts that come apart: the body, and the strip along the top in two halves. While it loads the pack is its set's colour, and if
// it doesn't load it's drawn. `size` is how many pixels wide the photo needs to be.
const teeth = (n, deep, foot) => { const at = []; for (let i = 0; i <= n * 2; i++) at.push(`${(i * 50 / n).toFixed(2)}% ${i % 2 ? (foot ? 100 - deep : deep) : foot ? 100 : 0}%`); return foot ? `polygon(0 0,100% 0,${at.reverse().join()})` : `polygon(${at.join()},100% 100%,0 100%)`; };
const TEETH = [teeth(15, 14, false), teeth(15, 2, true)];
export function packEl(set, size, lazy) {
  if (!size) return h('div', {class: 'pk', 'aria-hidden': 'true'}); // only its place, in the page Cloudflare sends
  const real = packPhoto(set, size), [, back, mid] = setLook(set), e = h('div', {class: real ? 'pk' : 'pk drawn', 'aria-hidden': 'true'});
  let parts = 3; // it changes over once all three are here
  const wrap = () => { if (!real) return null; const i = h('img', {alt: '', loading: lazy && 'lazy', ...painted(() => { if (!--parts) e.classList.add('real'); }, () => e.classList.add('drawn')), src: real.src}); for (const [k, v] of Object.entries(real.place)) i.style.setProperty(k, v); return h('span', {class: 'wrap'}, i); };
  e.append(h('div', {class: 'pk-body'}, h('img', {class: 'cloth', src: pattern(set), alt: ''}), h('b', null, set), h('div', {class: 'pk-foot'}), wrap()), h('div', {class: 'pk-strip'}, h('i', {class: 'left'}, wrap()), h('i', {class: 'right'}, wrap())));
  for (const [k, v] of [['--c0', back], ['--c1', mid], ['--teeth-top', TEETH[0]], ['--teeth-foot', TEETH[1]]]) e.style.setProperty(k, v);
  return e;
}

// ---------- the top of the page: every set's pack on a peg ----------
// `make` makes each peg. In the browser it's a button. Without JavaScript there's nothing to open, so it's a link to the set's own page.
const arrow = (d, label, act) => h('button', {class: 'b ic', type: 'button', 'aria-label': label, onclick: act}, icon({d}));
export function pegs(sets, make, move) {
  const rail = h('div', {class: 'peg-rail', role: 'group', 'aria-label': 'Choose a set', tabindex: -1}, h('div', {class: 'peg-row'}, sets.map(s => make(s, [packEl(s, move ? 200 : 0, sets.indexOf(s) > 9), h('span', null, s)]))));
  return {rail, box: h('section', {class: 'band pegs'}, h('div', {class: 'pegs-say'}, h('h1', {tabindex: -1}, 'Open it before you buy it'), h('p', null, 'Tear the packs, flip the cards and see what you’d have made or lost. Real cards, odds counted by people who open packs, and not a cent spent.'),
    h('div', {class: 'peg-ways' + (move ? '' : ' hold')}, arrow('M15 5l-7 7 7 7', 'Newer sets', move && (() => move(-1))), arrow('m9 5 7 7-7 7', 'Older sets', move && (() => move(1))))), rail)};
}
export const SETS = Object.keys(RATES); // the newest first
