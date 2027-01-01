// The page with the weekly price report. price-report.mjs makes its numbers. Like views.js, this runs on Cloudflare and in the browser, so nothing in here
// may look at the browser. In the code it's `weekly`, because a report is also what someone sends about a wrong listing.
import {LANGS, PLURAL, groupOf, dayOf, newFilters, browseLink} from './data.js';
import {h, letter, money, price, plural, day, productLink} from './ui.js';
import {tile, named, dateOf, hold} from './views.js';

const long = date => day(dayOf(date), true), percent = (now, was) => Math.round(Math.abs(now - was) / was * 100);
const EMAIL = 'Email me this on Sundays';

// `own` is for a report at its own address. The newest one is also at /price-report.
export function weeklyHead({date, down, up}, own) {
  if (!date) return {title: 'Weekly Pokémon TCG price report for Australia | PokePrice', description: 'The biggest Pokémon TCG price drops and rises at Australian shops, every Sunday morning.'};
  return {title: `Pokémon TCG prices in Australia${own ? `, ${long(date)}` : ' this week'} | PokePrice`,
    description: `The week to ${long(date)} at Australian shops: ${plural(down, 'product')} cheaper and ${up} dearer, the biggest price drops, and what booster boxes, Elite Trainer Boxes and packs cost.`};
}

// `d` is one of the files price-report.mjs makes. `button` makes the way to get this by email, with the words to put on it, and `corner` the one to watch a
// product. The page Cloudflare sends, which is `still`, only keeps the first one's place.
export function weeklyView(d, {button, corner, still} = {}) {
  const email = cls => button ? button(cls, EMAIL) : still && hold(cls, letter(), EMAIL);
  if (!d.date) return [front([h('p', {class: 'about-it'}, 'The first one comes out on ', d.first ? dateOf({date: d.first}, true) : 'a Sunday soon', '.'),
    h('p', null, 'It has the biggest price drops of the week, what got dearer, and what booster boxes, Elite Trainer Boxes and packs cost at Australian shops.'), email('b')],
  'Popular products', (d.picks || []).map(g => cls => tile(g, g.items[0], {cls, corner: corner?.(g)})))];

  const {date, time, of, down, up, drops, rises, guide, newest, earlier} = d, old = newest && newest !== date;
  return [front([h('p', {class: 'about-it'}, 'Pokémon TCG prices at Australian shops in the week to ', dateOf({date}, true), '.'),
      h('p', {class: 'moves'}, h('span', null, h('b', {class: 'display'}, String(down)), h('span', {'aria-hidden': 'true'}, ' ▼'), ' cheaper'), h('span', null, h('b', {class: 'display'}, String(up)), h('span', {'aria-hidden': 'true'}, ' ▲'), ' dearer')),
      h('p', null, `Out of ${plural(of, 'product')} in stock at five shops or more. In-stock prices from ${time} Sydney time, postage not included.`),
      h('div', {class: 'row'}, old && h('a', {class: 'b', href: '/price-report'}, 'See the newest report'), email(old ? 'b q' : 'b'))],
    'Biggest price drops', drops.map(cheaper(corner))),
    rises.length > 0 && h('section', {class: 'wide edge'}, h('div', {class: 'band section-head'}, h('h2', null, 'Dearer this week'), h('p', {class: 'mut'}, 'These are the cheapest prices in stock. One can also go up because the cheapest shop sold out.')),
      h('ul', {class: 'restock long'}, rises.map(r => h('li', null, h(r.gone ? 'div' : 'a', {href: r.gone ? null : productLink(r)}, h('strong', null, named(r)), h('span', null, `▲ ${percent(r.price, r.was)}%, was ${money(r.was)}. ${since(r) || `In stock at ${plural(r.shops, 'shop')}`}`), price(r.price)))))),
    guide.length > 0 && h('section', {class: 'wide edge'}, h('div', {class: 'band section-head'}, h('h2', null, 'What should you pay?'), h('p', {class: 'mut'}, 'The cheapest price in stock that morning, and the typical one: the middle price across all the shops with stock.')),
      h('div', {class: 'guide'}, guide.map(kind))),
    h('section', {class: 'how'}, h('h2', null, 'How we work it out'), h('div', {class: 'col'},
      h('p', null, `This puts the cheapest price of each product on ${day(dayOf(date))} next to its cheapest price on ${day(dayOf(d.since))}. Only sealed products count, and only when five shops or more have them in stock. Cases don’t, and neither does a price that looks like a mistake.`),
      h('p', null, 'Prices can change within minutes, so open a product to see what it costs now. These are prices, not advice about what to buy or what it will be worth later.'),
      earlier.length > 0 && [h('h3', null, 'Earlier reports'), h('ul', {class: 'row g8'}, earlier.map(date => h('li', null, h('a', {class: 'chip', href: '/price-report/' + date}, long(date)))))])),
    (button || still) && h('section', {class: 'wide band pitch' + (still ? ' js' : '')}, h('div', null, h('h2', null, 'Get it by email'), h('p', null, 'Every Sunday from 7 am Sydney time. You need a free account, and one tap in any of the emails stops them.')), email('b ink'))];
}

// The heading on its own block, with the tiles around it. With one to eight of them, wide ones make every row full.
function front(words, about, tiles) {
  const n = tiles.length, wide = n === 1 ? 0 : (4 - n % 4) % 4;
  return h('section', {class: 'wide'}, h('div', {class: 'mosaic' + (n ? '' : ' of-1')}, h('div', {class: 'week'}, h('h1', {tabindex: -1}, 'Weekly price report'), words), n > 0 && h('h2', {class: 'hide'}, about), tiles.map((make, k) => make(n === 1 ? 'tile-xl' : k < wide ? 'tile-wide' : ''))));
}
const cheaper = corner => r => cls => { const [{store, price}] = r.items; return tile(r, r.items[0], {cls, corner: r.gone ? null : corner?.(r), where: [store && `At ${store}`, r.total > 1 && `${store ? 'best' : 'Best'} of ${r.total}`].filter(Boolean).join(', '),
  extra: [h('p', null, h('strong', null, `▼ ${percent(price, r.was)}%`), `, was ${money(r.was)}`), since(r) && h('p', null, since(r))]}); };
// what has happened to it since that morning
const since = r => r.gone ? 'No shop lists it now' : r.now === 0 ? 'Not in stock now' : r.now ? `Now ${money(r.now)}` : '';

// What one kind of product costs. The heading says the kind, so a name only has the rest, and screen readers get all of it.
function kind({type, lang, rows}) {
  const name = r => r.name.endsWith(' ' + type) ? [r.name.slice(0, -type.length - 1), h('span', {class: 'hide'}, ' ' + type)] : [r.name], shops = r => h('small', null, plural(r.shops, 'shop'));
  const moved = ({typical, before = typical}) => Math.abs(typical - before) >= .01 && h('small', null, `${typical < before ? '▼' : '▲'} ${money(Math.abs(typical - before))}`, h('span', {class: 'hide'}, typical < before ? ' less than a week before' : ' more than a week before'));
  return h('section', {class: 'type-' + groupOf(type)}, h('h3', null, h('a', {href: browseLink({...newFilters(), type, lang: [lang]})}, (lang === LANGS[0] ? '' : lang + ' ') + (lang === LANGS[0] ? PLURAL[type] : PLURAL[type].toLowerCase()))),
    h('table', null, h('thead', null, h('tr', null, h('th', {scope: 'col'}, 'Set'), h('th', {scope: 'col'}, 'Cheapest'), h('th', {scope: 'col'}, 'Typical'))),
      h('tbody', null, rows.map(r => h('tr', null, h('th', {scope: 'row'}, h(r.gone ? 'div' : 'a', {href: r.gone ? null : productLink(r)}, name(r), shops(r))), h('td', null, price(r.price)), h('td', null, money(r.typical), moved(r)))))));
}
