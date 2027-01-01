// The pack opening page: everything is pretend except the cards, the packs and the prices. app.js only loads this, open.css and the music when someone
// comes here. pack-engine.js decides what's in a pack, pull-rates.js has the odds, and card-prices.mjs reads what cards sell for.
import {slug, groupOf} from './data.js';
import {h, put, icon, shape, money, price, plural, day, photo, painted, svg} from './ui.js';
import {bay} from './views.js';
import {setColour, scrap} from './art.js';
import {toOpen} from './packs.js';
import {cardPhotos} from './pack-photos.js';
import {ready, openPack, isGod, average, godWorth, crowd, counted, total, kindOf, RARITY} from './pack-engine.js';
import {OPEN, SETS, packEl, pegs} from './pack-parts.js';
import {music} from './pack-music.js';

const less = matchMedia('(prefers-reduced-motion:reduce)'), WHOLE = new Intl.NumberFormat('en-AU');
const OUT = 'cubic-bezier(.2,.8,.2,1)', OVER = 'cubic-bezier(.3,1.5,.5,1)', STAR = 3; // from this much fuss up, a card comes up close
const wait = ms => new Promise(done => setTimeout(done, less.matches ? 0 : ms));
const go = (e, frames, duration, more) => less.matches ? Promise.resolve() : e.animate(frames, {duration, easing: OUT, fill: 'backwards', ...more}).finished.catch(() => { /* it was taken away */ });
const style = (e, more) => { for (const [k, v] of Object.entries(more)) e.style.setProperty(k, v); return e; };
const sorting = list => [...list].sort((a, b) => (b.worth || 0) - (a.worth || 0));
const fuss = c => RARITY[kindOf(c)][1], title = c => RARITY[kindOf(c)][0];

// ---------- what it needs ----------
let site, record, now = null, turn = 0; // what app.js shares, the card prices, what's on the table, and a number that changes when that does
const sets = new Map(); // each set that's been asked for, ready to open
const own = async name => { const r = await fetch(new URL(name, import.meta.url)); if (!r.ok) throw new Error(r.status); return r.json(); };
const load = name => { if (!sets.has(name)) sets.set(name, own(`cards/${slug(name)}.json`).then(list => ready(list, record)).catch(e => { sets.delete(name); throw e; })); return sets.get(name); };
// Today's prices come from the same place as the shops'. Until that has some, and when it can't be read, the ones that came with the site will do.
export async function prepare(shared) {
  site = shared;
  record ??= await site.read('card-prices.json').then(r => r.sets?.length ? r : Promise.reject(new Error('no sets'))).catch(() => own('cards/prices.json'));
}
const ours = () => SETS.filter(s => record.sets.includes(s));

// every product someone could open, the ones most shops have first
let kept = {};
function products() {
  if (kept.from !== site.groups) {
    const can = new Set(ours());
    const list = [...site.groups.values()].filter(g => g.items[0].status !== 'sold' && g.items[0].price < Infinity).map(g => ({g, best: g.items[0], ...toOpen(g)})).filter(p => p.sets?.every(s => can.has(s))).sort((a, b) => b.g.total - a.g.total);
    for (const p of list) if (!p.g.image) { const same = list.find(x => x.g.image && x.g.type === p.g.type && x.packs === p.packs && x.sets.join() === p.sets.join()); if (same) p.g = {...p.g, image: same.g.image, dark: same.g.dark}; } // no shop has a photo of this one, so borrow its twin's
    kept = {from: site.groups, list};
  }
  return kept.list;
}
const packOf = set => { const all = products().filter(p => p.sets[0] === set); return all.find(p => p.g.type === 'Booster Pack') || all.find(p => p.g.type === 'Sleeved Pack') || all.find(p => p.packs) || all[0]; };
const called = ({g: {name, type}}) => /\bcase\b/i.test(name) ? 'case' : type === 'Case / multi-buy' ? 'lot' : type.includes('Tin') ? 'tin' : {bundle: type === 'Booster Bundle' ? 'bundle' : 'box', pack: 'pack', blister: 'blister'}[groupOf(type)] || 'box';

// ---------- a card ----------
// The real picture, from the first place that has it. Until it's here the card is blank, and it's only drawn when nowhere has it.
const INKS = {G: ['#1f6b3c', '#57b66a', '#bfe58a', '#f1ffd9'], F: ['#8f2413', '#ee6a34', '#ffc15a', '#fff0cf'], W: ['#124a8c', '#3d9be6', '#a5dcff', '#eefaff'], L: ['#8a6200', '#f3bd25', '#ffe37a', '#fffbe0'], P: ['#4f2480', '#a25fd0', '#f0a6de', '#fdeaff'],
  I: ['#6f3a1c', '#c7753f', '#f1b680', '#fff0df'], D: ['#171a30', '#414a7d', '#8b7fd0', '#e5e2ff'], M: ['#414c5c', '#8495a9', '#c6d3df', '#ffffff'], N: ['#3d4a12', '#9a8b2d', '#e0c65a', '#fff8d2'], C: ['#55524b', '#a39d90', '#d9d3c4', '#ffffff'], T: ['#2b3170', '#6f7de0', '#b1bbfd', '#ffffff']};
function front(c, big) {
  const inks = INKS[c.type] || INKS.T, from = cardPhotos(c, big), e = h('span', {class: 'front' + (c.shiny || fuss(c) || c.r === 'R' ? ' sheen' : '')}, h('span', {class: 'pic'}, h('img', {src: scrap(c.id, inks), alt: ''})), h('strong', null, c.name), h('small', null, `${title(c)}, ${c.no}`));
  const done = cls => { e.classList.add(cls); e.here?.(); }, next = () => { const src = from.shift(); if (src) i.src = src; else { i.remove(); done('drawn'); } };
  // three old cards were printed sideways, so their pictures are turned to fit
  const i = h('img', {class: 'real-card', alt: '', draggable: 'false', ...painted(() => { i.classList.toggle('sideways', i.naturalWidth > i.naturalHeight); done('real'); }, next)});
  e.append(i); next();
  return style(e, {'--k': inks[0]});
}
// The back is our own design, because the picture we found of the real one is on a site that asks others not to show it from there
function rear() {
  return h('span', {class: 'rear'}, svg({viewBox: '0 0 24 24'}, {d: 'M2 3.6A1.6 1.6 0 0 1 3.6 2h8.1c.5 0 .9.2 1.2.5l8.6 8.6a1.8 1.8 0 0 1 0 2.5l-7.9 7.9a1.8 1.8 0 0 1-2.5 0L2.5 12.9A1.7 1.7 0 0 1 2 11.7ZM7 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z', 'fill-rule': 'evenodd'}));
}
const seen = new Map(); // pictures asked for early, so they're here when their card turns over
const early = src => { if (!src || seen.has(src)) return; const i = new Image(); i.src = src; seen.set(src, i); if (seen.size > 60) seen.delete(seen.keys().next().value); };
const fetchEarly = cards => cards.forEach(c => early(cardPhotos(c, fuss(c) >= STAR)[0]));
const worth = c => c.worth === undefined ? 'no price yet' : counted(c) ? 'worth ' + money(c.worth) : 'worth less than $1';
const says = c => `${c.name}, ${title(c)}, ${worth(c)}`;
const tagFor = c => counted(c) ? h('span', {class: 'price-tag', 'aria-hidden': 'true'}, price(c.worth)) : null;
// a card that's already face up, for the lists. Press it to look closer
const shown = (c, times = 1) => style(h('button', {class: 'cd face-up', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': says(c) + (times > 1 ? `, ${times} of them` : ''), onclick: () => closer(c)}, h('span', {class: 'cd-in'}, front(c)), tagFor(c), times > 1 && h('span', {class: 'times', 'aria-hidden': 'true'}, `×${times}`)), {'--hole': setColour(c.set)});
function closer(c) {
  const on = day(Date.parse(record.at) / 864e5, true);
  site.ask(c.name, h('div', {class: 'closer'}, h('div', {class: 'cd face-up', role: 'img', 'aria-label': `The ${c.name} card`}, h('span', {class: 'cd-in'}, front(c, true))),
    h('div', {class: 'col'}, h('p', null, h('strong', null, title(c)), h('br'), `${c.set}, number ${c.no}`, c.shiny && !c.as && h('span', null, h('br'), 'Reverse foil')),
      c.worth === undefined ? h('p', null, 'No price yet.') : h('p', null, price(c.worth), h('span', {class: 'mut sm'}, `${c.shops ? `The ${c.shops > 1 ? `cheapest price at ${c.shops} Australian shops` : 'price at an Australian shop'} with it in stock` : `What it sold for in the United States, in Australian dollars, on ${on}. No Australian shop we check has it in stock near that price`}${counted(c) ? '' : '. Under $1, so it counts as nothing'}.`)))),
    h('button', {class: 'b', type: 'button', onclick: site.closeAsk}, 'Close'));
}
function glint(e) { const c = e.target.closest?.('.cd.face-up'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--at', `${110 - (e.clientX - r.left) / r.width * 120}%`); }

// ---------- the page. It's made once, and kept while they look at something else ----------
let root, rail, name, blocks, which, stage, acts, label, paid, sum, pulledSum, paper, news, table, shelfHead, bays, more, find, pullsHead, chips, wall, moreCards, luck, tune;
let set = '', all = false, query = '', show = 'all', whole = false;
const today = {opened: 0, sum: 0};
const signed = n => { const e = price(Math.abs(n)); if (n < 0) { e.firstChild.textContent = 'minus ' + e.firstChild.textContent; e.lastChild.prepend('−'); } return e; };
const speaker = () => icon({d: 'M4 9v6h4l5 4V5L8 9Z'}, music.on ? {d: 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12'} : {d: 'm17 9.5 5 5m0-5-5 5'});
function build() {
  rail = pegs(ours(), (s, inside) => h('button', {class: 'peg', type: 'button', 'data-set': s, onclick: e => choose(packOf(s), e.currentTarget.querySelector('.pk'))}, inside), by => rail.rail.scrollBy({left: by * rail.rail.clientWidth * .8, behavior: less.matches ? 'auto' : 'smooth'}));
  name = h('h2', {id: 'on-table', tabindex: '-1'}); blocks = h('div', {class: 'pack-blocks', 'aria-hidden': 'true'}); which = h('p'); stage = h('div', {class: 'stage'}); acts = h('div', {class: 'choices'});
  label = h('span'); paid = h('span'); sum = h('span', {class: 'tally'}); pulledSum = h('span'); paper = h('ul', {class: 'paper'}); news = h('p', {class: 'hide', role: 'status'});
  tune = h('button', {class: 'b q tune', type: 'button', role: 'switch', onclick: () => { music.set(!music.on); sing(); }});
  const sing = () => { tune.setAttribute('aria-checked', music.on); put(tune, speaker(), h('span', null, 'Sound', h('span', {'aria-hidden': 'true'}, music.on ? ' on' : ' off'))); };
  sing();
  table = h('section', {class: 'table', 'aria-labelledby': 'on-table'}, h('div', {class: 'table-in'},
    h('div', {class: 'mat'}, h('div', {class: 'mat-top'}, h('div', null, name, blocks), h('div', {class: 'mat-side'}, which, tune)), stage, acts, news),
    h('div', {class: 'till'}, h('div', {class: 'till-top'}, h('p', null, label, paid), sum, h('p', null, pulledSum)), h('div', {class: 'roll', tabindex: '0', role: 'region', 'aria-label': 'Pretend receipt'}, paper)),
    h('p', {class: 'for-fun'}, h('strong', null, 'Just for fun'), ' It’s all pretend. No real money, packs or cards.')));
  for (const e of ['pointerenter', 'focusin']) table.addEventListener(e, deal);
  shelfHead = h('h2'); bays = h('div'); more = h('button', {class: 'b q after', type: 'button', onclick: () => { const n = bays.querySelectorAll('.bay-info>a').length; all = true; stock(); bays.querySelectorAll('.bay-info>a')[n]?.focus({preventScroll: true}); }});
  find = h('input', {class: 'in', type: 'search', placeholder: 'Find any product', 'aria-label': 'Find any product to open', autocomplete: 'off', enterkeyhint: 'search', oninput: () => { query = find.value.trim().toLowerCase(); all = false; stock(); }});
  pullsHead = h('p', {class: 'mut'}); chips = h('div', {class: 'chips', role: 'group', 'aria-label': 'Which cards'}); wall = h('div', {class: 'wall'}); moreCards = h('button', {class: 'b q after', type: 'button', onclick: () => { const n = wall.children.length; whole = true; pulls(); wall.children[n]?.focus({preventScroll: true}); }}); luck = h('section', {class: 'band luck', 'aria-label': 'Luck and odds'});
  root = h('div', {class: 'wide open'}, rail.box, table,
    h('section', {class: 'mid-part to-open'}, h('div', {class: 'section-head'}, shelfHead, h('form', {role: 'search', onsubmit: e => { e.preventDefault(); find.blur(); }}, find)), bays, more),
    h('section', {class: 'mid-part pulls', id: 'pulls'}, h('div', {class: 'section-head'}, h('h2', {tabindex: -1}, 'Everything you pulled'), pullsHead), chips, wall, moreCards),
    luck);
  root.addEventListener('pointermove', glint);
}
// `p` in the address is the product to put on the table
export function open(params) {
  document.title = OPEN.title;
  if (!root) build();
  if (root.parentNode !== site.main) put(site.main, root);
  const asked = params.get('p'), found = asked && products().find(p => p.g.slug === asked);
  if (now && !now.stale && (!asked || now.p.g.slug === asked)) return;
  start(found || (!asked && now?.p) || packOf(ours()[0]));
  if (asked && !found) put(news, 'We can’t open that one, so here’s a booster pack.');
}
export function leave() { music.stop(); if (now?.busy || now?.loading) { turn++; now.stale = true; } }
// they picked something on this page
function choose(p, from) {
  history.replaceState(history.state, '', '/open?' + new URLSearchParams({p: p.g.slug}));
  start(p, from);
  if (innerWidth <= 860 || innerHeight < 500) look(); // a phone, upright or on its side
}

// ---------- the shelf ----------
const inside = p => p.packs ? `${p.sure ? '' : 'About '}${plural(p.packs, 'pack')}` : 'You say how many packs';
function stock() {
  const found = query ? products().filter(p => query.split(/\s+/).every(w => `${p.g.name} ${p.g.type} ${p.sets}`.toLowerCase().replace(/é/g, 'e').includes(w.replace(/é/g, 'e')))) : products().filter(p => p.sets.includes(set));
  const most = innerWidth < 760 ? 6 : 12, list = all ? found : found.slice(0, most);
  put(shelfHead, query ? `${plural(found.length, 'product')} to open` : `Open any ${set} product`);
  put(bays, list.length ? h('div', {class: 'shelf'}, h('div', {class: 'bays'}, list.map(p => {
    const e = bay(p.g, p.best, {extra: h('span', {class: 'in-it'}, inside(p)), corner: site.corner(p.g), button: h('button', {class: 'b', type: 'button', onclick: () => { choose(p); table.scrollIntoView({behavior: less.matches ? 'auto' : 'smooth', block: 'start'}); name.focus({preventScroll: true}); }}, 'Open it', h('span', {class: 'hide'}, `: ${p.g.name}`))});
    if (now?.p.g.key === p.g.key) e.setAttribute('aria-current', 'true');
    return e;
  }))) : h('p', {class: 'empty'}, 'Nothing here matches. Try the name of a set, or a word like “tin”. Japanese products and sets from before 2023 aren’t here yet.'));
  more.hidden = list.length === found.length;
  put(more, `Show all ${found.length}`);
}

// ---------- the till ----------
let counting = 0;
const cost = () => now.p.best.price;
function ring(to, from) { // the big number runs to its new value, and is right after that whatever happens
  const id = ++counting, began = performance.now(), fresh = !now.open;
  const say = n => { put(sum, fresh ? price(n) : signed(n)); sum.className = 'tally' + (fresh || Math.abs(n) < .005 ? '' : n < 0 ? ' down' : ' ahead') + (Math.abs(n) >= 1000 ? ' long' : ''); };
  put(label, fresh ? {in: 'Cheapest today', listed: 'Listed for', preorder: 'On pre-order'}[now.p.best.status] : to < 0 ? 'Down so far' : 'Up so far');
  put(paid, fresh ? now.p.best.store : `Paid ${money(cost())}`);
  put(pulledSum, fresh ? 'You haven’t opened it yet' : `Pulled ${money(now.got)}`);
  if (from === undefined || less.matches || Math.abs(to - from) < .005) return say(to);
  const tick = t => { if (id !== counting) return; const left = Math.max(0, 1 - (t - began) / 450); say(to + (from - to) * left ** 3); if (left) requestAnimationFrame(tick); };
  tick(began);
  setTimeout(() => id === counting && say(to), 520);
}
function print(cls, ...words) { // the newest line comes out at the top and pushes the rest down
  const li = h('li', {class: cls}, ...words.map(w => typeof w === 'string' ? h('span', null, w) : w));
  paper.prepend(li);
  if (!less.matches) paper.animate({translate: [`0 ${-li.offsetHeight}px`, '0 0']}, {duration: 260, easing: 'steps(5)'});
}
function won(cards) { const was = now.got - cost(); now.got += total(cards); ring(now.got - cost(), was); }

// ---------- opening ----------
// Brings all of the table into view, if some of it's off the screen. On a phone the price stays along the top, over the cards.
function look() {
  const top = stage.getBoundingClientRect().top - (innerWidth > 860 ? 0 : 66), low = acts.getBoundingClientRect().bottom;
  if (top < 0 || low > innerHeight) table.scrollIntoView({behavior: less.matches ? 'auto' : 'smooth', block: 'start'});
}
const button = (words, act, quiet) => h('button', {class: 'b' + (quiet ? ' q' : ''), type: 'button', onclick: act}, words);
const again = () => button('Start again', () => start(now.p), true);
function heads() {
  const n = now.packs.length, done = now.at;
  put(name, now.p.g.name);
  name.className = now.p.g.name.length > 42 ? 'long' : '';
  put(which, n > 1 && done < n && !now.asking ? `Pack ${done + 1} of ${WHOLE.format(n)}` : '');
  blocks.className = 'pack-blocks' + (n > 40 ? ' many' : '');
  put(blocks, n > 1 && !now.asking && Array.from({length: n}, (_, i) => h('i', {class: i < done ? 'gone' : i === done && now.open ? 'next-up' : ''})));
}
const fill = n => now.p.sets.length > 1 ? now.p.sets : Array(n).fill(now.p.sets[0]);
async function start(p, from) {
  const t = ++turn;
  music.stop();
  if (!query || !now) set = p.sets[0];
  whole = false;
  now = {p, packs: p.sure ? p.sets.length > 1 ? p.sets : Array(p.packs).fill(p.sets[0]) : [], at: 0, got: 0, pulled: [], gods: 0, open: false, loading: true};
  style(table, {'--set': setColour(p.sets[0])});
  stage.className = 'stage';
  for (const peg of rail.rail.querySelectorAll('.peg')) peg.setAttribute('aria-pressed', peg.dataset.set === p.sets[0]);
  put(paper, h('li', {class: 'foot'}, 'Your pretend receipt prints here as you open.'));
  put(acts);
  heads(); ring(cost()); stock(); pulls();
  const slow = setTimeout(() => t === turn && put(stage, h('p', {role: 'status'}, 'Getting the cards…')), 400);
  try { now.sets = new Map(await Promise.all(p.sets.map(async s => [s, await load(s)]))); } catch {
    if (t !== turn) return;
    put(stage, h('div', {class: 'howmany', role: 'alert'}, h('h3', null, 'The cards didn’t load'), h('p', {class: 'sm'}, 'Check your connection, then try again.')));
    put(acts, button('Try again', () => start(p)));
    luck.hidden = true; now.loading = false;
    return;
  } finally { clearTimeout(slow); }
  if (t !== turn) return;
  now.loading = false;
  odds();
  if (!p.sure) return ask();
  if (now.packs.length > 1) return box();
  sealed(from);
}
// for something whose packs haven't been checked, like a tin or a collection
const MOST = 240;
function ask() {
  now.asking = true; heads();
  const count = h('input', {class: 'in num', type: 'text', inputmode: 'numeric', maxlength: 3, value: now.p.packs || 4, 'aria-label': 'How many packs', autocomplete: 'off', enterkeyhint: 'done'}), read = () => Math.min(MOST, Math.max(1, Math.round(Number(count.value)) || 1)), step = by => () => { count.value = Math.min(MOST, Math.max(1, read() + by)); };
  const done = () => { now.asking = false; now.packs = fill(read()); heads(); odds(); now.packs.length > 1 ? box() : sealed(); };
  put(stage, h('form', {class: 'howmany', onsubmit: e => { e.preventDefault(); done(); }}, h('h3', null, `How many packs are in this ${called(now.p)}?`), h('p', {class: 'sm'}, now.p.packs ? 'This is the usual number, but we haven’t checked it. The packaging says.' : 'We haven’t checked this one yet. The packaging says.'),
    h('div', null, h('button', {class: 'b ic', type: 'button', 'aria-label': 'One less', onclick: step(-1)}, '−'), count, h('button', {class: 'b ic', type: 'button', 'aria-label': 'One more', onclick: step(1)}, '+'))));
  put(acts, button('Put it on the table', done));
}
function pay() { if (now.open) return; now.open = true; put(paper); print('foot', 'Nothing was really bought.'); print('', now.p.g.name, `−${money(cost())}`); ring(-cost()); }

// What's in the next pack is settled when it's put down, so its pictures can be on their way. Nobody has come for the first one yet, so that waits for a sign of life.
function deal() {
  if (!now?.sets || now.asking || now.dealt || now.at >= now.packs.length) return;
  now.dealt = openPack(now.sets.get(now.packs[now.at]));
  fetchEarly(now.dealt);
}
const take = () => { deal(); const cards = now.dealt; now.dealt = null; return cards; };

function box() {
  const what = called(now.p), b = h('button', {class: `box type-${groupOf(now.p.g.type)}`, type: 'button', 'aria-label': `Open the ${what}`, onclick: () => unbox(b)}, photo(now.p.g, 'l'));
  stage.className = 'stage white';
  put(stage, b);
  put(acts, button(`Open the ${what}`, () => unbox(b)), button('Skip to the end', () => { pay(); rest(); }, true));
  go(b, [{scale: .3, opacity: 0}, {scale: 1.06, opacity: 1, offset: .55}, {scale: .98, offset: .78}, {scale: 1}], 560, {easing: 'ease-out'});
}
async function unbox(b) { // it jumps, the packs fly out of it, and it's gone. It never leaves the white circle, or its photo's white corners would show
  if (now.busy) return;
  const t = turn;
  now.busy = true; pay(); put(acts); heads(); deal(); music.box(); look();
  const n = Math.min(now.packs.length, innerWidth < 760 ? 8 : 12), flying = Array.from({length: n}, (_, i) => { const k = style(packEl(now.packs[i], 200, {design: i}), {'--w': '82px'}); k.classList.add('flying'); stage.prepend(k); return k; }), wide = Math.min(62, stage.clientWidth / (n + 1));
  go(b, [{translate: '0 0', scale: '1 1'}, {scale: '1.08 .9', offset: .14}, {translate: '0 -5%', scale: '.97 1.04', offset: .3}, {translate: '0 0', scale: '1.05 .95', offset: .46}, {translate: '0 0', scale: '1 1', opacity: 1, offset: .6}, {scale: .5, opacity: 0, offset: .84}, {scale: .5, opacity: 0}], 1350, {fill: 'forwards', easing: 'ease-in-out'});
  const up = flying.map((k, i) => { const x = (i - (n - 1) / 2) * wide, high = -96 - (i % 3) * 24; return go(k, [{translate: '0 30px', scale: .4, opacity: 0}, {translate: `${x * .8}px ${high}px`, scale: 1, opacity: 1, rotate: `${x / 14}deg`, offset: .46}, {translate: `${x}px ${high + 12}px`, scale: 1, opacity: 1, rotate: `${x / 12}deg`, offset: .66}, {translate: '0 0', scale: 1.5, rotate: '0deg', opacity: i ? 0 : 1}], 1500, {delay: 190 + i * 24, fill: 'both', easing: 'ease-in-out'}); });
  await Promise.all(up);
  if (t !== turn) return;
  now.busy = false; stage.className = 'stage'; sealed(flying[0]);
}

// a pack on the table. Drag across the top to tear it, or press the button
function sealed(from) {
  const k = packEl(now.packs[now.at], 500, {design: now.at}), pull = h('div', {class: 'pull'}, k, h('div', {class: 'tear-line', 'aria-hidden': 'true'})), left = now.packs.length - now.at - 1;
  const was = from?.getBoundingClientRect();
  put(stage, pull); heads();
  if (now.open) deal();
  put(acts, button('Tear it open', () => tear(pull, k, 0)), left > 0 && button(now.at ? `Open the last ${left + 1} at once` : `Open all ${left + 1} at once`, () => { pay(); rest(); }, true));
  if (was?.width) { const r = k.getBoundingClientRect(); go(pull, [{translate: `${was.left + was.width / 2 - r.left - r.width / 2}px ${was.top + was.height / 2 - r.top - r.height / 2}px`, scale: was.width / r.width}, {translate: '0 0', scale: 1}], 620, {easing: OVER}); }
  else go(pull, [{translate: '0 -60%', rotate: '-7deg', opacity: 0}, {translate: '0 0', rotate: '0deg', opacity: 1}], 520, {easing: OVER});
  let began = null, most = 0; // where they took hold of it, and the furthest they've torn
  const far = e => Math.abs(e.clientX - began) / (k.offsetWidth * .85);
  pull.onpointerdown = e => { if (now.busy || e.button) return; music.wake(); began = e.clientX; most = 0; pull.setPointerCapture(e.pointerId); };
  pull.onpointermove = e => { if (began === null || now.busy) return; const p = far(e), back = e.clientX < began; if (p > .03) { pull.classList.add('ripping'); rip(k, Math.min(1, p), back); if (p > most + .012) { music.rip(most, Math.min(1, p)); most = p; } } if (p >= 1) { began = null; tear(pull, k, 1, back); } };
  pull.ontouchend = () => music.wake();
  pull.onpointerup = e => { music.wake(); if (began === null) return; const p = far(e), back = e.clientX < began; began = null; if (p > .4) tear(pull, k, p, back); else { rip(k, 0); pull.classList.remove('ripping'); } };
  pull.onpointercancel = () => { if (began !== null) { began = null; rip(k, 0); pull.classList.remove('ripping'); } };
}
function rip(k, p, back) { // how far across the tear is
  const [l, r] = k.querySelector('.pk-strip').children, at = back ? 100 - p * 100 : p * 100, cut = (a, b) => `polygon(${a}% 0,${b}% 0,${b}% 100%,${a}% 100%)`;
  l.style.clipPath = back ? cut(at, 100) : cut(0, at); r.style.clipPath = back ? cut(0, at) : cut(at, 100);
  l.style.setProperty('--tear', at + '%'); l.style.transform = `rotate(${(back ? 1 : -1) * p * 15}deg) translateY(${-p * 24}%)`;
  k.classList.toggle('torn', p > 0);
}
async function tear(pull, k, p, back) {
  if (now.busy) return;
  const t = turn;
  now.busy = true; pay(); heads(); put(acts); pull.classList.add('ripping'); look();
  const ms = 560 * (1 - p);
  music.tear(p, less.matches ? 450 : ms);
  const cards = take();
  if (!less.matches) await new Promise(done => { const began = performance.now(); const tick = x => { const f = ms ? Math.min(1, (x - began) / ms) : 1; rip(k, p + (1 - p) * Math.max(0, f), back); f < 1 ? requestAnimationFrame(tick) : done(); }; requestAnimationFrame(tick); setTimeout(done, ms + 200); });
  if (t !== turn) return;
  go(k.querySelector('.pk-strip'), [{translate: '0 0'}, {translate: `${back ? -70 : 70}% -900%`, rotate: `${back ? -60 : 60}deg`, opacity: 0}], 620, {fill: 'forwards', easing: 'cubic-bezier(.2,.5,.5,1)'});
  const grid = h('div', {class: 'cards' + (cards.length < 6 ? ' five' : ''), role: 'group', 'aria-label': 'Cards from this pack'}, cards.map(turned));
  now.cards = cards; now.left = cards.length; now.god = isGod(cards) && sorting(cards)[0];
  stage.prepend(grid);
  const from = k.getBoundingClientRect();
  [...grid.children].forEach((c, i) => { // up out of the pack together, then each to its own place
    const r = c.getBoundingClientRect(), x = from.left + from.width / 2 - r.left - r.width / 2, y = from.top + from.height / 2 - r.top - r.height / 2, s = from.width * .86 / r.width;
    go(c, [{translate: `${x}px ${y + 14}px`, scale: s}, {translate: `${x}px ${y - from.height * .3 - i * 1.5}px`, scale: s, offset: .42, easing: 'cubic-bezier(.5,0,.2,1)'}, {translate: '0 0', scale: 1}], 1000, {delay: 120 + i * 24, easing: 'cubic-bezier(.3,0,.3,1)'});
  });
  await go(k, [{translate: '0 0'}, {translate: '0 0', offset: .45}, {translate: '0 120%', rotate: '5deg', opacity: 0}], 820, {fill: 'forwards', easing: 'ease-in'});
  pull.remove();
  await wait(560);
  if (t !== turn) return;
  now.busy = false;
  put(acts, button('Flip them all', flipAll), again());
  grid.firstChild.focus({preventScroll: true});
}
function turned(c, i) { // face down. Once it's turned over, pressing it looks closer
  const e = h('button', {class: 'cd', type: 'button', 'aria-label': `Card ${i + 1}, face down`, onclick: () => e.up ? closer(c) : flip(e)}, h('span', {class: 'cd-in'}, front(c, fuss(c) >= STAR), rear()));
  e.card = c;
  return style(e, {'--hole': setColour(c.set)});
}
// A card waits for its picture, so it turns over as itself. It pulses if that takes a while, and after 8 seconds it turns over anyway
async function here(e) {
  const f = e.querySelector('.front');
  if (f.matches('.real,.drawn')) return;
  const slow = setTimeout(() => e.classList.add('waiting'), 250);
  await Promise.race([new Promise(done => { f.here = done; }), new Promise(done => setTimeout(done, 8000))]);
  clearTimeout(slow); e.classList.remove('waiting');
}
const RAYS = ['', '#ffffff', '#ffe27d', '#ffb8d6', '#ffd23d'];
async function flip(e) {
  if (e.turning || e.classList.contains('face-up') || now.busy === 'all' && !e.due) return;
  const c = e.card, big = fuss(c), t = turn;
  e.turning = true;
  await here(e);
  if (t !== turn) return;
  e.classList.add('face-up'); e.setAttribute('aria-label', says(c));
  music.card(now.god && c !== now.god ? Math.min(big, 2) : big, counted(c));
  await wait(260);
  if (t !== turn) return;
  if (counted(c)) { const tag = tagFor(c); e.append(tag); go(tag, [{rotate: '-30deg', opacity: 0}, {opacity: 1, offset: .2}, {rotate: '15deg', offset: .42}, {rotate: '-8deg', offset: .64}, {rotate: '3deg', offset: .84}, {rotate: '0deg'}], 800, {easing: 'ease-in-out'}); print('', c.name, `+${money(c.worth)}`); won([c]); }
  if (big > 1) { const rays = style(h('span', {class: 'rays'}), {'--ray': RAYS[big]}); e.prepend(rays); go(rays, [{opacity: 0, scale: .2, rotate: '0deg'}, {opacity: .8, scale: 1, offset: .3}, {opacity: 0, scale: 1.25, rotate: '50deg'}], big >= STAR ? 2100 : 950, {easing: 'linear'}).then(() => rays.remove()); }
  if (big >= STAR && (!now.god || c === now.god)) await hold(e, t); // in a god pack only the best one comes up close
  if (t !== turn) return;
  e.up = true; e.setAttribute('aria-haspopup', 'dialog');
  if (--now.left === 0) packDone();
}
async function hold(e, t) { // the rare ones come up close, and the room goes dark
  const r = e.getBoundingClientRect(), s = stage.getBoundingClientRect(), big = Math.min(2.5, s.height * .92 / r.height, s.width * .8 / r.width), at = `${s.left + s.width / 2 - r.left - r.width / 2}px ${s.top + s.height / 2 - r.top - r.height / 2}px`;
  e.style.zIndex = 5; e.classList.add('star'); stage.classList.add('dim'); e.parentElement.style.zIndex = 4;
  setTimeout(() => t === turn && stage.classList.remove('dim'), less.matches ? 0 : 1750);
  await go(e, [{translate: '0 0', scale: 1, easing: 'cubic-bezier(.2,.9,.2,1)'}, {translate: at, scale: big, offset: .24}, {translate: at, scale: big * 1.04, offset: .8, easing: 'cubic-bezier(.4,0,.2,1)'}, {translate: '0 0', scale: 1}], 2200, {easing: 'linear'});
  e.classList.remove('star'); e.style.zIndex = ''; if (e.parentElement) e.parentElement.style.zIndex = '';
}
async function flipAll() { // the ordinary ones in a ripple, then the good ones one at a time
  const t = turn, down = [...stage.querySelectorAll('.cd')].filter(e => !e.turning), good = e => fuss(e.card) > 1;
  now.busy = 'all'; put(acts); name.focus({preventScroll: true});
  for (const e of [...down.filter(e => !good(e)), ...down.filter(good)]) { if (t !== turn) return; e.due = true; if (good(e)) { await wait(260); await flip(e); await wait(160); } else { flip(e); await wait(85); } }
}
function packDone() {
  const n = now.packs.length, mine = now.cards, sumOf = total(mine);
  now.pulled.push(...mine); now.at++; now.busy = false;
  if (now.god) { now.gods++; print('line', 'A god pack, every card a hit'); }
  if (n > 1) print('line', `Pack ${now.at} of ${n}`, sumOf ? money(sumOf) : 'Nothing');
  put(news, `${now.god ? 'A god pack. ' : ''}${mine.filter(counted).map(says).join('. ') || 'Nothing worth a dollar'}. You’re ${money(Math.abs(now.got - cost()))} ${now.got < cost() ? 'down' : 'up'}.`);
  heads(); pulls(); music.between();
  if (now.god) put(which, 'It’s a god pack!');
  if (now.at === n) { put(acts, button('See how you went', end), again()); return; }
  const left = n - now.at;
  put(acts, button('Next pack', next), button(left > 1 ? `Open the last ${left} at once` : 'Open the last one', rest, true));
}
async function next() {
  if (now.busy) return;
  const t = turn;
  now.busy = true; put(acts);
  await Promise.all([...stage.querySelectorAll('.cd')].map((c, i) => go(c, [{translate: '0 0', opacity: 1}, {translate: '0 60px', opacity: 0}], 240, {delay: i * 14, fill: 'forwards', easing: 'ease-in'})));
  if (t !== turn) return;
  now.busy = false; sealed();
}
async function rest() { // everything that's left, quickly. Only cards worth something are shown
  if (now.busy) return;
  const t = turn, pile = h('div', {class: 'fast'}), n = now.packs.length, left = n - now.at, gap = Math.min(240, Math.max(22, 4200 / left)), many = left > 12, most = innerWidth < 860 ? 15 : 21;
  let small = 0, smallSum = 0;
  now.busy = true; stage.className = 'stage'; put(acts); put(stage, pile); heads(); music.rush(); look();
  while (now.at < n) {
    const cards = take(), good = cards.filter(counted);
    now.pulled.push(...cards);
    if (isGod(cards)) { now.gods++; print('line', 'A god pack, every card a hit'); }
    if (blocks.children[now.at]) blocks.children[now.at].className = 'gone';
    now.at++; put(which, now.at < n ? `Pack ${now.at + 1} of ${n}` : '');
    for (const c of good) {
      if (many && c.worth < 10) { small++; smallSum += c.worth; } else print('', c.name, `+${money(c.worth)}`);
      const least = pile.children.length >= most && [...pile.children].reduce((a, b) => b.worth < a.worth ? b : a);
      if (least && least.worth >= c.worth) continue;
      if (least) least.remove();
      const e = shown(c); e.worth = c.worth; pile.append(e); go(e, [{scale: .3, opacity: 0, rotate: '-12deg'}, {scale: 1, opacity: 1, rotate: '0deg'}], 300, {easing: OVER});
    }
    won(good); music.quick(Math.max(0, ...good.map(c => c.worth)), gap);
    await wait(gap);
    if (t !== turn) return;
  }
  if (small) print('', `${small} more worth $1 to $10`, `+${money(smallSum)}`);
  pulls(); heads();
  await wait(700);
  if (t !== turn) return;
  now.busy = false; end();
}

// ---------- how it went ----------
function end() {
  const {p, got} = now, by = got - cost(), people = crowdOf(), under = people.filter(v => v < got - .005).length, same = people.filter(v => Math.abs(v - got) <= .005).length, beat = Math.min(99, Math.floor((under + same / 2) / 10)), best = sorting(now.pulled).filter(counted).slice(0, 5);
  today.opened++; today.sum += by;
  print('line', `${plural(now.packs.length, 'pack')}, ${plural(now.pulled.length, 'card')}`, `Pulled ${money(got)}`);
  print('big', by < 0 ? 'You’d be down' : 'You’d be up', price(Math.abs(by)));
  if (today.opened > 1) print('foot', `${today.opened} opened today, ${money(Math.abs(today.sum))} ${today.sum < 0 ? 'down' : 'up'} in all`);
  const e = h('div', {class: 'end'}, h('h3', null, by < 0 ? 'You’d have lost' : 'You’d have made', price(Math.abs(by))),
    best.length ? h('div', {class: 'best'}, best.map(c => shown(c))) : null,
    h('p', null, best.length ? '' : 'Not one card worth a dollar. ', same > 500 ? 'Most people who open one get just that.' : !beat ? `Nearly everyone would do better with the same ${called(p)}.` : `That’s better than ${beat} in 100 people would do with the same ${called(p)}.`));
  put(stage, e); put(which, ''); look();
  put(acts, button('Open another one', () => start(p)), button('See every card', () => { const part = root.querySelector('.pulls'); part.scrollIntoView({behavior: less.matches ? 'auto' : 'smooth'}); part.querySelector('h2').focus({preventScroll: true}); }, true));
  [...e.children].forEach((x, i) => go(x, [{translate: '0 26px', opacity: 0}, {translate: '0 0', opacity: 1}], 480, {delay: i * 110}));
  put(news, `You’d have ${by < 0 ? 'lost' : 'made'} ${money(Math.abs(by))}.`);
  music.end(by >= 0);
  now.done = true; odds();
}

// ---------- everything you pulled ----------
function pulls() {
  const piles = new Map(); for (const c of now.pulled) { const key = c.id + (c.shiny && !c.as ? ' reverse' : ''); piles.set(key, {c, n: (piles.get(key)?.n || 0) + 1}); }
  const list = [...piles.values()].sort((a, b) => (b.c.worth || 0) - (a.c.worth || 0) || fuss(b.c) - fuss(a.c)), only = now.sets?.size === 1 && [...now.sets.values()][0], numbers = new Set(now.pulled.map(c => c.no)).size;
  const KEEP = {all: ['All of them', () => true], good: ['Worth $1 or more', x => counted(x.c)], two: ['Doubles', x => x.n > 1]};
  put(pullsHead, list.length ? `${plural(now.pulled.length, 'card')}${only ? `. You have ${numbers} of the ${only.size} in the set` : ''}` : '');
  chips.hidden = !list.length;
  put(chips, Object.entries(KEEP).map(([k, [words, keep]]) => h('button', {class: 'chip', type: 'button', 'aria-pressed': String(k === show), onclick: () => { show = k; whole = false; pulls(); chips.querySelector('[aria-pressed=true]').focus({preventScroll: true}); }}, `${words} (${list.filter(keep).length})`)));
  const some = list.filter(KEEP[show][1]), most = innerWidth < 760 ? 12 : 24, few = whole ? some : some.slice(0, most);
  wall.className = some.length ? 'wall' : '';
  moreCards.hidden = few.length === some.length; put(moreCards, `Show all ${some.length} cards`);
  put(wall, some.length ? few.map(x => shown(x.c, x.n)) : h('p', {class: 'empty'}, list.length ? 'None yet.' : 'Your cards land here once you open a pack.'));
  wall.querySelectorAll('.real-card').forEach(i => { i.loading = 'lazy'; });
}

// ---------- luck and odds ----------
const about = (n, rough) => WHOLE.format(rough ? Number(n.toPrecision(2)) : Math.round(n)), oneIn = (n, rough) => n < 1.01 ? 'Every pack' : `${rough ? 'About 1' : '1'} in ${n < 2.5 ? n.toFixed(1) : about(n, rough)}`;
function crowdOf() { const key = now.packs.join(); return now.people?.for === key ? now.people : now.people = Object.assign(crowd(now.packs.map(s => now.sets.get(s))), {for: key}); }
// one set's odds, the rarest first
function oddsOf(s) {
  const {rates} = s, chance = {}, few = rates.few;
  for (const place of [rates.rare, rates.art, rates.foil]) for (const [r, n] of Object.entries(place || {})) chance[r] = (chance[r] || 0) + 1 / n;
  const rows = Object.entries({...chance, ...(rates.god ? {GOD: 1 / rates.god} : {}), ...(s.all.PIK ? {PIK: 1} : {})}).sort((a, b) => a[1] - b[1]), name = r => r === 'GOD' ? 'God pack' : RARITY[r][0];
  return [h('table', {class: 'odds'}, h('thead', null, h('tr', null, h('th', {scope: 'col'}, `${s.name} rarity`), h('th', {scope: 'col'}, 'Packs'), h('th', {scope: 'col'}, 'Usually worth'), h('th', {scope: 'col'}, 'You got'))),
      h('tbody', null, rows.map(([r, c]) => {
        const list = (s.all[r] || []).map(c => c.worth).filter(w => w !== undefined).sort((a, b) => a - b), mine = r === 'GOD' ? now.gods : now.pulled.filter(x => x.set === s.name && kindOf(x) === r).length;
        return h('tr', {class: mine && 'got'}, h('th', {scope: 'row'}, name(r)), h('td', null, oneIn(1 / c, r === few)), h('td', null, r === 'GOD' ? money(godWorth(s)) : list.length ? money(list[list.length >> 1]) : 'No price yet'), h('td', null, mine || '–'));
      }))),
    h('p', {class: 'fine-print'}, `Pokémon doesn’t publish its odds. These come from ${rates.packs[0] === rates.packs[1] ? '' : 'up to '}${WHOLE.format(rates.packs[1])} packs counted by `, h('a', {href: rates.url, target: '_blank', rel: 'noopener'}, rates.by, h('span', {class: 'hide'}, ' (opens in a new tab)')), '.',
      few && ` Only a few ${few === 'GOD' ? 'god pack' : name(few)}s have been counted, so ${s.name === 'Delta Reign' ? 'that one is the average of six sets' : 'that one is a rough guess'}.`)];
}
function odds() {
  const n = now.packs.length, {p, done, got} = now, paid = cost();
  luck.hidden = !n || !now.sets;
  if (luck.hidden) return;
  const people = crowdOf(), middle = people[500] - paid, ahead = people.filter(v => v > paid).length, mean = now.packs.reduce((a, s) => a + average(now.sets.get(s)), 0) - paid, way = v => `${money(Math.abs(v))} ${v < 0 ? 'down' : 'up'}`;
  // a bar for each slice of results, as wide as it takes to fit breaking even
  const top = Math.max(people[984], paid * 1.15, done ? Math.min(got, paid * 4) * 1.03 : 0), bins = innerWidth < 760 ? 22 : 36, of = v => Math.min(bins - 1, Math.floor(v / top * bins)), tall = Array(bins).fill(0);
  people.forEach(v => tall[of(v)]++);
  const most = Math.max(...tall), x = v => `${Math.min(1, v / top) * 100}%`, mine = done ? of(got) : -1, right = paid / top > .8;
  const chart = shape('svg', {role: 'img', 'aria-label': `How 1,000 openings turn out. ${Math.round(ahead / 10)} in 100 come out ahead.`}), text = (at, y, words, anchor) => shape('text', {x: at, y, 'text-anchor': anchor}, words);
  tall.forEach((t, i) => { const high = Math.max(t ? 1.2 : 0, t / most * 82); chart.append(shape('rect', {x: `${i / bins * 100}%`, width: `${100 / bins * .84}%`, y: `${88 - high}%`, height: `${high}%`, class: i === mine ? 'you' : i * top / bins >= paid ? 'ahead' : ''}, shape('title', {}, `${t} of 1,000 people: ${way(i * top / bins - paid)} to ${way((i + 1) * top / bins - paid)}`))); });
  chart.append(shape('line', {class: 'axis', x1: 0, x2: '100%', y1: '88%', y2: '88%'}), shape('line', {x1: x(paid), x2: x(paid), y1: '-3%', y2: '88%'}), text(x(paid), '-6%', 'Break even', right ? 'end' : 'middle'), text('0%', '97%', `Lose ${money(paid).replace('.00', '')}`, 'start'));
  if (done) chart.append(text(`${(mine + .5) / bins * 100}%`, `${Math.max(3, 84 - Math.max(1.2, tall[mine] / most * 82))}%`, 'You', mine < 2 ? 'start' : 'middle'));
  const out = (href, words) => h('a', {href, target: '_blank', rel: 'noopener'}, words, h('span', {class: 'hide'}, ' (opens in a new tab)'));
  put(luck, h('div', {class: 'luck-grid'},
    h('div', null, h('h2', null, `If 1,000 people opened ${n > 1 ? 'the same ' + called(p) : 'a pack'}`), h('p', null, `${ahead < 10 ? 'Almost nobody comes' : `About ${Math.round(ahead / 10)} in 100 come`} out ahead. The person in the middle ends up ${way(middle)}, and the average is ${way(mean)}.`), chart),
    h('div', null, h('h2', null, 'The odds'), [...now.sets.values()].flatMap(oddsOf),
      h('p', {class: 'fine-print'}, 'A card’s price is the cheapest at the Australian shops we check, when they have it in stock, new or nearly new. That’s what shops ask, and selling it to one would get less. If none has it, or only at under half or over 3 times what it sells for overseas, it has what it sold for on ', out('https://www.tcgplayer.com/', 'TCGplayer'), ` in the United States, read on ${day(Date.parse(record.at) / 864e5, true)} through `, out('https://tcgcsv.com/', 'TCGCSV'), `, at $${record.rate.toFixed(2)} for each US dollar. A card under $1 counts as nothing, and so do sleeves, dice and promo cards.`),
      h('p', {class: 'fine-print'}, 'This is pretend: nothing here is bought, sold or won. Card pictures come from ', out('https://tcgdex.dev/', 'TCGdex'), ' and TCGplayer, and the cards and packs in them belong to The Pokémon Company.'))));
}
