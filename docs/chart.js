// The price history on a product's page. Like views.js, it runs in the browser and on Cloudflare, so only what happens after a tap or a key may use the browser.
// `days` is what check.py keeps: [date, cheapest price, its shop, typical price, shops with stock], where a row holds until the next one, and a date on
// its own means nothing was in stock. The oldest rows are only [date, price].
import {dayOf, stretches} from './data.js';
import {h, put, svg, money, plural, day} from './ui.js';

const short = (d, year) => new Date(d * 864e5).toLocaleDateString('en-AU', {day: 'numeric', month: 'short', timeZone: 'UTC', ...(year ? {year: 'numeric'} : {})});

// A chart says little about a few days, so until there are two weeks a sentence says it all.
const ENOUGH = 14;
function soFar(days, seen, end) {
  const first = day(dayOf(days[0][0]), true), prices = seen.map(d => d[1]), low = Math.min(...prices), high = Math.max(...prices), gone = days.some(d => !d[1]);
  return (end <= dayOf(days[0][0]) ? `We started tracking this on ${first}, when the lowest price was ${money(low)}.`
    : low < high ? `The lowest price has been between ${money(low)} and ${money(high)} since ${first}${gone ? ', on the days it was in stock' : ''}.`
      : `The lowest price has been ${money(low)} every day ${gone ? 'it was in stock ' : ''}since ${first}.`) + ` The chart appears here once there are ${ENOUGH} days to draw.`;
}

// `end` is the day of the last check. `open` remembers the range and whether the table is open, so new prices don't change them.
export function historyPanel(g, days, end, {open = {}, still} = {}) {
  const box = h('section', {class: 'hist'}), title = h('h2', null, 'Price history'), seen = days.filter(d => d[1]), total = seen.length && end - dayOf(days[0][0]) + 1;
  if (total < ENOUGH) {
    put(box, title, h('p', {class: 'mut'}, seen.length ? soFar(days, seen, end)
      : !/^https?:/.test(g.key) ? 'We haven’t seen this in stock yet, so there’s no price history.' : 'We can’t track this product’s price history, because its title doesn’t say enough to match it with other shops.'));
    return box;
  }
  const ranges = [[30, '30 days'], [90, '90 days'], [365, '1 year']].filter(r => total >= r[0]);
  if (!ranges.length || ranges.at(-1)[0] < total) ranges.push([Infinity, 'All']);
  const low = seen.reduce((a, b) => b[1] < a[1] ? b : a), detailed = days.find(d => d.length === 1 || d.length > 2), plot = h('div', {class: 'col g20'});
  const buttons = ranges.map(([n, label]) => h('button', {type: 'button', onclick: () => draw(n)}, label));
  function draw(n) {
    open.range = n;
    buttons.forEach((b, at) => b.setAttribute('aria-pressed', ranges[at][0] === n));
    const from = end - Math.min(n, total) + 1, rows = stretches(days, from, end), old = detailed !== days[0] && (!detailed || from < dayOf(detailed[0]));
    put(plot, chart(rows, from, end, still), table(rows, open),
      h('p', {class: 'mut sm'}, `The cheapest in-stock price each day. Lowest seen: ${money(low[1])} on ${day(dayOf(low[0]), true)}.`, rows.some(r => r.typical) && ' Typical is the middle price on days when 5 or more shops had it in stock.',
        old && ` ${detailed ? `Before ${day(dayOf(detailed[0]), true)}` : 'So far'} we only saved the cheapest price, and not the days without stock.`));
  }
  draw((ranges.find(r => r[0] === open.range) || ranges.find(r => r[0] === 90) || ranges.at(-1))[0]);
  put(box, h('div', {class: 'row sp'}, title, ranges.length > 1 && !still && h('div', {class: 'seg', role: 'group', 'aria-label': 'Time range'}, buttons)), plot);
  return box;
}

// Stepped lines, because shop prices jump rather than slide. Each day has its own width, and days without stock leave the line open.
function chart(rows, from, end, still) {
  const prices = rows.flatMap(r => [r.price, r.typical]).filter(Boolean), typical = rows.some(r => r.typical);
  if (!prices.length) return h('p', {class: 'mut'}, `Nothing was in stock ${end - from > 1 ? `in these ${end - from + 1} days` : 'then'}.`);
  const min = Math.min(...prices), max = Math.max(...prices), rough = Math.max((max - min) / 2, max * .02, .5), size = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(n => n * size).find(n => n >= rough);
  const bottom = Math.floor(min / step) * step, gaps = Math.max(2, Math.ceil((max - bottom) / step)), marks = [...Array(gaps + 1).keys()].map(n => bottom + (gaps - n) * step), top = marks[0], count = end - from + 1, across = d => (d - from) / count, down = p => (top - p) / (top - bottom);
  const path = what => {
    let d = '', last = null;
    for (const r of rows) {
      const p = r[what] || null;
      if (p) d += `${last === null ? `M${(across(r.from) * 600).toFixed(1)} ${(down(p) * 240).toFixed(1)}` : last !== p ? `V${(down(p) * 240).toFixed(1)}` : ''}H${(across(r.to + 1) * 600).toFixed(1)}`;
      last = p;
    }
    return d;
  };
  const label = n => Number.isInteger(step) && Number.isInteger(bottom) ? '$' + n.toLocaleString('en-AU') : money(n), middle = Math.floor((from + end) / 2);
  const sum = (what, name) => { const with_ = rows.filter(r => r[what]), all = with_.map(r => r[what]); return `${name} ${money(all[0])} on ${day(with_[0].from)} and ${money(all.at(-1))} on ${day(with_.at(-1).to)}, between ${money(Math.min(...all))} and ${money(Math.max(...all))}.`; };
  const line = {fill: 'none', 'vector-effect': 'non-scaling-stroke'};
  const drawing = svg({viewBox: '0 0 600 240', preserveAspectRatio: 'none', role: 'img', 'aria-label': [sum('price', 'Cheapest price:'), typical && sum('typical', 'Typical price:'), rows.some(r => !r.price) && 'There are days without stock.'].filter(Boolean).join(' ')},
    {...line, class: 'grid', d: marks.map(n => `M0 ${(down(n) * 240).toFixed(1)}H600`).join('')}, ...(typical ? [{...line, class: 'usually', d: path('typical')}] : []), {...line, class: 'trend', d: path('price')});
  return h('div', {class: 'col g8'},
    typical && h('ul', {class: 'keys sm', 'aria-hidden': 'true'}, h('li', null, h('i', {class: 'k-price'}), 'Cheapest price'), h('li', null, h('i', {class: 'k-typical'}), 'Typical price')),
    h('div', {class: 'plot'}, h('div', {class: 'y', 'aria-hidden': 'true'}, marks.map(n => h('span', null, label(n)))),
      h('div', {class: 'area'}, still ? drawing : reader(rows, from, end, across, down, drawing)),
      h('div', {class: 'x', 'aria-hidden': 'true'}, h('span', null, short(from)), count > 4 && h('span', null, short(middle)), h('span', null, short(end)))));
}

// Reads out one day: point at it, touch it, or use the arrow keys. A real slider sits over the chart for the keyboard and screen readers.
function reader(rows, from, end, across, down, drawing) {
  const tip = h('div', {class: 'tip sm', hidden: true}), hair = h('i', {class: 'hair', hidden: true}), dots = {price: h('i', {class: 'dot k-price', hidden: true}), typical: h('i', {class: 'dot k-typical', hidden: true})};
  const slider = h('input', {type: 'range', min: from, max: end, value: end, 'aria-label': 'Price on each day', onfocus: () => show(Number(slider.value)), oninput: () => show(Number(slider.value)), onblur: rest, onkeydown: e => { if (e.key === 'Escape') hide(); }});
  const at = d => rows.find(r => d <= r.to), stock = r => r.shops && `${plural(r.shops, 'shop')} had it in stock`;
  const say = d => { const r = at(d); slider.setAttribute('aria-valuetext', `${day(d, true)}: ${r.price ? [`cheapest ${money(r.price)}${r.shop ? ` at ${r.shop}` : ''}`, r.typical && `typical ${money(r.typical)}`, stock(r)].filter(Boolean).join(', ') : 'nothing in stock'}`); };
  function show(d) {
    const r = at(d), left = `${across(d + .5) * 100}%`;
    slider.value = d;
    say(d);
    put(tip, h('strong', null, day(d, true)), r.price ? h('div', null, h('i', {class: 'k-price'}), h('strong', null, money(r.price)), r.shop ? ` at ${r.shop}` : ' cheapest') : h('div', {class: 'mut'}, 'Nothing in stock'),
      r.typical && h('div', null, h('i', {class: 'k-typical'}), h('strong', null, money(r.typical)), ' typical'), r.shops && h('div', {class: 'mut'}, stock(r)));
    tip.style.left = `clamp(0px, calc(${left} - 105px), calc(100% - 210px))`;
    hair.style.left = left;
    for (const [what, dot] of Object.entries(dots)) { dot.hidden = !r[what]; dot.style.left = left; if (r[what]) dot.style.top = `${down(r[what]) * 100}%`; }
    tip.hidden = hair.hidden = false;
  }
  function hide() { for (const e of [tip, hair, ...Object.values(dots)]) e.hidden = true; }
  function rest() { hide(); slider.value = end; say(end); } // the keyboard starts from the latest day
  const point = e => { const box = e.currentTarget.getBoundingClientRect(); show(Math.min(end, Math.max(from, from + Math.floor((e.clientX - box.left) / box.width * (end - from + 1))))); };
  // a mouse shows the day it's over. A finger leaves it showing until they touch somewhere else
  const away = e => { if (!tip.isConnected || !cover.contains(e.target)) { rest(); e.currentTarget.removeEventListener('pointerdown', away); } };
  const cover = h('div', {class: 'glass', onpointermove: point, onpointerdown: e => { point(e); e.currentTarget.ownerDocument.addEventListener('pointerdown', away); }, onpointerleave: e => { if (e.pointerType === 'mouse' && !slider.matches(':focus')) rest(); }});
  rest();
  return [slider, drawing, hair, dots.typical, dots.price, cover, tip];
}

// the same numbers as text, newest first
function table(rows, open) {
  const typical = rows.some(r => r.typical), dates = r => r.from === r.to ? short(r.to, true) : `${short(r.from).split(' ')[1] === short(r.to).split(' ')[1] && r.to - r.from < 31 ? short(r.from).split(' ')[0] : short(r.from)} to ${short(r.to, true)}`, mut = words => h('span', {class: 'mut'}, words);
  return h('details', {class: 'days', open: open.table ? '' : null, ontoggle: e => { open.table = e.target.open; }},
    h('summary', null, h('span', null, h('span', {class: 'shut'}, 'Show as table'), h('span', {class: 'opened'}, 'Hide table'))),
    h('div', {class: 'scroll', role: 'region', 'aria-label': 'Price history table', tabindex: rows.length > 8 ? 0 : null}, h('table', {class: 'dt sm'},
      h('thead', null, h('tr', null, ['Dates', 'Cheapest', typical && 'Typical', ['Shops', h('span', {class: 'hide'}, ' with stock')]].filter(Boolean).map(t => h('th', {scope: 'col'}, t)))),
      h('tbody', null, [...rows].reverse().map(r => h('tr', null, h('th', {scope: 'row'}, dates(r)), h('td', null, r.price ? [h('strong', null, money(r.price)), r.shop && h('span', {class: 'own'}, r.shop)] : 'Nothing in stock'),
        typical && h('td', null, r.typical ? money(r.typical) : mut(r.price && !r.shops ? 'Not saved' : 'None')), h('td', null, r.price ? r.shops || mut('Not saved') : 0)))))));
}
