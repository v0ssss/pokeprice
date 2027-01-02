// Parts of a page that are the same in the browser and in the page Cloudflare sends first. cloudflare/html.mjs runs them there,
// so nothing in here may look at the browser: no window, no location, no waiting. Shop titles only ever go in as text.
import {STOCK, curly, PLURAL, LANGS, GROUPS, groupOf, shops, slug, today, dayOf, isOut, weekChange, goodPrice, typical, listingNotes, priceLimits, shopsWithin, newFilters, maxPrice, filtered, DEFAULT_STOCK, sorts, browseLink, releaseMonths, SHOP_SORTS, sortShops, stockStep, showcase} from './data.js';
import {packsInside, perPack, toOpen} from './packs.js';
import {h, put, icon, svg, shape, slider, money, price, plural, day, productLink, status, disc, face, picture, shopLink, flag, cross, mark, send, letter} from './ui.js';
import {setColour} from './art.js';
import {historyPanel} from './chart.js';

// ---------- what a page is called, in the tab, in search results and in shared links ----------
export const named = g => curly(g.name) + (g.lang && g.lang !== LANGS[0] && !g.name.includes(g.lang) ? ` (${g.lang})` : '');
export function productHead(g) {
  const best = g.items[0], now = best.status === 'in' ? `${money(best.price)} at ${best.store} is the ${g.total > 1 ? 'cheapest in stock' : 'price in stock'}.` : best.status === 'preorder' ? `On pre-order at ${best.store} for ${money(best.price)}.`
    : best.status === 'listed' ? `Listed at ${best.store} for ${money(best.price)}.` : 'Sold out at every shop we check.';
  return {title: `${named(g)} price in Australia${g.total > 1 ? `: compare ${g.total} shops` : ''} | PokePrice`,
    description: `${now} ${g.total > 1 ? `Compare prices and stock for ${named(g)} at ${g.total} Australian shops.` : `See the price and stock for ${named(g)} in Australia.`}`};
}
// Where the best price is. If it's sold out everywhere, there isn't one.
const bestAt = ({total, items: [{status, store}]}) => ({in: `${total > 1 ? 'Cheapest in stock, at' : 'In stock at'} ${store}`, listed: `Check stock with ${store}`, preorder: `Pre-order at ${store}`})[status];
const every = g => g.total === 2 ? 'both' : `all ${g.total}`;
// What the picture that goes with a shared link says. cloudflare/picture.mjs draws it. `at` is the time of the last check.
export function pictureWords(g, at) {
  const {release, items: [best]} = g, sold = best.status === 'sold', usual = typical(g);
  return {name: named(g), price: sold ? 'Sold out' : money(best.price), where: bestAt(g) || (g.total > 1 ? `At ${every(g)} shops that list it` : `At ${best.store}`),
    more: best.late && !sold ? 'This price may be out of date' : release && !isOut(release) ? `Comes out on ${day(dayOf(release.date), true)}` : usual ? `Typical price ${money(usual.price)} across ${plural(usual.shops, 'shop')}` : '',
    small: sold ? '' : 'Postage not included', date: day(today(at * 1000), true), type: groupOf(g.type), pre: best.status === 'preorder'};
}
export const pictureAlt = ({name, price, where, more, small, date}) => [`${name}, ${price}`, where, more, small, date].filter(Boolean).join('. ');
// Its address changes when the words do, because the apps that show it keep each address's picture for a long time.
export function pictureLink(g, words) {
  let n = 0;
  for (const c of JSON.stringify(words)) n = Math.imul(n, 31) + c.codePointAt(0) | 0;
  return `/picture/${g.slug}.png?${(n >>> 0).toString(36)}`;
}
export const BROWSE = {title: 'Compare sealed Pokémon TCG prices in Australia | PokePrice', description: 'See which Australian shop is cheapest for each sealed Pokémon TCG product in stock. Search, or filter by language, product type, set, shop and price.'};
// `kind` is set, type or shop, and `name` is what the page is about
export function listHead(kind, name) {
  name = kind === 'type' ? PLURAL[name] || name : kind === 'set' ? curly(name) : name;
  return {name, title: kind === 'shop' ? `Pokémon TCG prices at ${name} | PokePrice` : `${name}: Pokémon TCG prices in Australia | PokePrice`,
    description: kind === 'shop' ? `Sealed Pokémon TCG products at ${name}, with prices and stock beside other Australian shops.`
      : kind === 'set' ? `Compare prices and stock for sealed ${name} Pokémon TCG products across Australian shops.` : `${name}: compare Pokémon TCG prices and stock across Australian shops.`};
}

// What's been chosen, in words: the search, each filter, and the availability if it isn't the usual. A saved search is called this, and so is the way back to one.
export function filterWords(f) {
  const usual = [...f.stock].sort().join() === [...DEFAULT_STOCK].sort().join(), q = f.q.trim(), top = maxPrice(f);
  return [q && `“${q}”`, ...f.lang, f.group && GROUPS[f.group].name, f.type, curly(f.set), f.store, top > 0 && `Up to ${money(top)}`,
    !usual && (new Intl.ListFormat('en-AU', {type: 'disjunction'}).format(f.stock.map(s => STOCK[s])) || 'Any availability')].filter(Boolean);
}
// a type's name inside a sentence: "booster boxes", but "Elite Trainer Boxes" and "Build & Battle boxes"
export const inWords = name => /^(Elite|Pokémon|Ultra|Build)/.test(name) ? name : name[0].toLowerCase() + name.slice(1);

// ---------- small parts ----------
// The bar over a product. `back` is the list they came from, which only the browser knows. Until then, and for someone who came from another site, it leads to more of the same type.
const wayOut = ({type}) => PLURAL[type] ? {href: '/type/' + slug(PLURAL[type]), text: `Browse ${inWords(PLURAL[type])}`, kept: ['From every set']} : {href: '/browse', text: 'Browse all products'};
const backBar = ({href, text, kept = []}) => h('a', {class: 'back', href}, h('span', null, h('span', {class: 'back-arrow'}, icon({d: 'M20 12H5M11 5l-7 7 7 7'})),
  h('span', {class: 'back-words'}, h('strong', null, text), kept.length > 0 && h('span', {class: 'back-kept'}, kept.map(k => h('span', null, h('span', {class: 'comma'}, ', '), k))))));
// why a list has pre-orders in it that weren't asked for: see results() in data.js
export const preNote = (pre, n, what = 'Nothing that matches') => pre > 0 && h('p', {class: 'note say'}, `${what} is in stock, so ${pre < n ? 'pre-orders are here too' : n === 1 ? 'here’s a pre-order' : 'here are the pre-orders'}.`);
export const lateNote = () => h('span', {class: 'own warn'}, 'We couldn’t check this shop last time, so its price may be out of date.');
function elsewhere(find, cls) {
  const q = encodeURIComponent(find), a = (label, href) => h('a', {class: cls, href, target: '_blank', rel: 'noopener'}, label, h('span', {class: 'hide'}, ' (opens in a new tab)'));
  return [a('Search eBay', 'https://www.ebay.com.au/sch/i.html?_nkw=' + q), a('Search Facebook Marketplace', 'https://www.facebook.com/marketplace/search/?query=' + q)];
}
export const secondHand = (text, find) => h('div', {class: 'note row sp'}, h('span', null, text), h('div', {class: 'row'}, elsewhere(find)));
// Shops you can buy from come first. Each part has its own heading, because the prices start again from the cheapest.
export const parts = g => Object.keys(STOCK).map(s => ({s, items: g.items.filter(i => i.status === s)})).filter(p => p.items.length);
// `near` is the ones under the slider, when there's a slider
const partWords = ({s, items}, near = items) => [near.length < items.length && h('span', {class: 'js'}, `${shops(near)} of `), [plural(shops(items), 'shop'), items.length > 1 && 'cheapest first', s === 'sold' && 'last known prices'].filter(Boolean).join(', ')];
export const partTitle = p => [h('span', {class: 'st s-' + p.s}, STOCK[p.s]), h('span', {class: 'mut sm'}, partWords(p))];
export const isCheapest = (g, i) => i === g.items[0] && i.status === 'in' && g.total > 1;

// ---------- the shops we check. Each `s` comes from shopList() in data.js ----------
// `checked` writes when prices were checked, and `when` only the time: "5 minutes ago" in the browser, the time of day in the page Cloudflare sends.
const some = (n, what) => n > 0 && `${n.toLocaleString('en-AU')} ${what}`;
const stock = s => [some(s.in, 'in stock'), some(s.listed, 'to check with the shop'), some(s.pre, 'on pre-order')].filter(Boolean).join(', ') || 'Everything is sold out';
const late = (s, when) => s.ok === false && h('p', {class: 'warn sm'}, 'We couldn’t check it last time. ', h('span', null, `Prices from ${when(s.read)}.`)); // the time has its own line, so nothing moves when app.js writes it another way
const toShop = (s, props, ...label) => h('a', {...props, href: s.site, target: '_blank', rel: 'noopener', 'data-shop': true}, ...label); // counted as a click to that shop
// Why a shop has no prices here, in plain words. check.py keeps the reason with its error codes: see reason() there.
// The first words are for one shop, and the second are the heading over all the shops with that reason. The headings go in this order.
const NONE = 'No Pokémon or sealed products found', NO_LIST = 'No product list we can find', NO_ANSWER = 'Website didn’t answer or gave an error';
const WHY = [[/40[13]/, 'Its website turns away automatic checks', 'Turn away automatic checks'], [/^asks not/, 'It asks not to be checked automatically, so we don’t', 'Ask not to be checked, so we don’t'], [/^no Pok/, 'We found no Pokémon products there', NONE],
  [/404|410|no public/, 'We can’t find a product list on its website', NO_LIST], [/is empty/, 'Its product list is empty', NO_LIST], [/reached/, 'Its website didn’t answer', NO_ANSWER], [/too long/, 'Its website took too long to answer', NO_ANSWER],
  [/429/, 'It asked us to slow down', 'Asked us to slow down'], [/^answered/, 'Its website answered with an error', NO_ANSWER], [/^prices are in/, 'Its prices aren’t in Australian dollars', 'Prices aren’t in Australian dollars'],
  [/./, 'We can’t read its product list', 'A product list we can’t read'], [null, 'We haven’t checked it yet', 'Not checked yet']];
const reason = s => s.error ? WHY.find(([words]) => words.test(s.error)) : s.ok ? [null, 'It has no sealed products right now', NONE] : WHY.at(-1);
export const whyNot = s => reason(s)[1];
const newTab = () => h('span', {class: 'hide'}, ' (opens in a new tab)');

export const SHOPS = {title: 'Shops we check | PokePrice', description: 'Every Australian shop whose Pokémon TCG prices and stock we check, and how much each has now.'};
// The browser's `find` is the search box and the buttons to sort by, and `wall` is where it keeps every shop. The page Cloudflare sends only has the
// look of the search, so nothing moves when the real one arrives.
export function shopsView(list, {checked, when, find, wall}) {
  const priced = list.filter(s => s.all), rest = list.filter(s => !s.all), all = sortShops(priced), top = all.filter(s => s.in).slice(0, 10), listings = priced.reduce((n, s) => n + s.in, 0);
  const why = [...new Set(WHY.map(w => w[2]))].map(title => [title, rest.filter(s => reason(s)[2] === title)]).filter(([, shops]) => shops.length);
  return [h('section', {class: 'wide band top-shops'}, h('div', {class: 'section-head'}, h('h1', {tabindex: -1}, 'Shops we check'),
      h('div', {class: 'mut'}, h('p', null, `${plural(priced.length, 'shop')} with prices, and ${plural(listings, 'listing')} in stock between them.${top.length > 2 ? ` These ${top.length === 10 ? 'ten ' : ''}have the fullest shelves.` : ''}`), h('p', {class: 'sm'}, checked('Prices ')))),
      top.length > 2 && h('ol', null, top.map(s => fullness(s, top[0].in)))),
    h('section', null, h('h2', {class: 'hide'}, 'Every shop with prices'), find || h('div', {class: 'space shop-find', 'aria-hidden': 'true'}, h('span', {class: 'in'}, 'Find a shop'), h('div', null, Object.values(SHOP_SORTS).map((label, n) => h('span', {class: 'chip', 'aria-pressed': String(!n)}, label)))),
      h('ul', {class: 'key'}, Object.entries({high: '100 or more in stock', mid: '20 to 99', low: 'Fewer than 20', none: 'None in stock'}).map(([step, label]) => h('li', null, h('i', {class: 'stock-' + step}), label))), wall || shopWall(all, when)),
    rest.length > 0 && h('section', {class: 'wide band without'}, h('div', {class: 'section-head'}, h('h2', null, `${plural(rest.length, 'shop')} without prices`), h('p', null, 'We’d like to have these too, but can’t show their prices at the moment.')),
      h('div', null, why.map(([title, shops]) => h('div', null, h('h3', null, title), h('ul', null, shops.map(s => h('li', null, s.site ? toShop(s, null, s.name, newTab()) : s.name))))))),
    h('p', {class: 'mut'}, 'Do you run a shop? Our ', h('a', {href: '/terms'}, 'terms of use'), ' say who to write to if something is wrong, or you’d like to be left out.')];
}
// One of the shops with the most in stock: a bar as long as its share of the first one's, with the number after it
function fullness(s, most) {
  const share = (s.in / most * 100).toFixed(1) + '%';
  return h('li', null, h('span', null, s.name), h('div', null, svg({'aria-hidden': 'true'}, shape('rect', {width: share, height: '100%'}), shape('text', {x: share, y: '50%', dx: 12, dy: '.36em'}, s.in)), h('span', {class: 'hide'}, ` ${s.in} in stock`)));
}
// Shops in blocks, each after a square with its letters. The square's colour is how much it has in stock. One without prices says why, and leads to its own website.
const letters = name => { const [a = name, b] = name.replace(/^the /i, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean); return (b ? a[0] + b[0] : a.slice(0, 2)).toUpperCase(); };
export const shopWall = (list, when) => h('ul', {class: 'shop-wall'}, list.map(s => {
  const inside = [h('b', {class: 'display stock-' + stockStep(s.in), 'aria-hidden': 'true'}, letters(s.name)), h('div', null, h('strong', null, s.name), h('p', {class: 'mut sm'}, s.all ? stock(s) : whyNot(s) + '.'), s.all > 0 && late(s, when), !s.all && s.site && newTab())];
  return h('li', {class: !s.in && 'bare'}, s.all ? h('a', {href: '/shop/' + s.id}, inside) : s.site ? toShop(s, null, inside) : h('div', null, inside));
}));
// what a shop's own page says about it, above its products
export function shopPanel(s, {checked, when}) {
  return h('div', {class: 'panel row sp about'}, h('div', {class: 'col g8'},
    h('p', null, s.all ? h('strong', null, stock(s)) : `No prices from this shop right now. ${whyNot(s)}.`), s.all > 0 && (late(s, when) || h('p', {class: 'mut sm'}, checked('This shop was last ', s.read)))),
    h('div', {class: 'row g8'}, s.pre > 0 && h('a', {class: 'b q', href: browseLink({...newFilters(), store: s.name, stock: ['preorder']})}, 'See pre-orders', h('span', {class: 'hide'}, ` at ${s.name}`)),
      s.site && toShop(s, {class: 'b q'}, 'Visit the shop', h('span', {class: 'hide'}, `, ${s.name} (opens in a new tab)`))));
}

// ---------- the release calendar. Each `r` comes from releaseList() in data.js, or is only its name and date ----------
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const and = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];
export const dateOf = (r, weekday, short) => h('time', {datetime: r.date}, `${weekday ? WEEK[(dayOf(r.date) + 4) % 7] + ' ' : ''}${day(dayOf(r.date), !short)}`); // day 0 was a Thursday. A short one has no year
export function countdown(r) { const n = dayOf(r.date) - today(); return n > 1 ? `In ${n} days` : n === 1 ? 'Tomorrow' : 'Today'; }
// its own page: the set's, or the product's
export const releaseLink = r => r.page || (r.first ? r.set ? browseLink({...newFilters(), set: r.set}) : productLink(r.first) : null);
const onOrder = (r, store = '') => browseLink({...newFilters(), set: r.set, lang: [r.lang], store, stock: ['preorder']});

export const RELEASES = {title: 'Pokémon TCG release dates in Australia | PokePrice', description: 'When new Pokémon TCG sets and boxes come out in Australia, and which shops have pre-orders open now.'};
// `button` makes the way to hear about pre-orders. Only the browser has it.
export function releasesView(list, {checked, button}) {
  const soon = list.filter(r => !isOut(r)), out = list.filter(r => isOut(r)), months = releaseMonths(list);
  return [h('div', {class: 'wide'}, h('section', {class: 'calendar band'},
      h('div', {class: 'section-head'}, h('h1', {tabindex: -1}, 'Release calendar'), h('div', null, h('p', null, 'When new Pokémon TCG sets and boxes come out, and which Australian shops have pre-orders.'), h('p', {class: 'sm'}, checked('Prices ')))),
      soon.length ? h('div', {class: 'months'}, months.map(monthView)) : h('p', null, 'No new dates right now. They go here when Pokémon announces them.'),
      months.flatMap(m => m.days).filter(isEarly).map(d => h('p', {class: 'dark-day'}, `The dark square on ${day(d.day)} is when ${and(d.early.map(named))} prerelease events ${d.day < today() ? 'started' : 'start'}.`)))),
    soon.length > 0 && h('div', null, soon.map(r => comingOut(r, button))),
    out.length > 0 && h('section', null, h('div', {class: 'section-head'}, h('h2', null, 'Out now'), h('p', {class: 'mut'}, 'The number is how many shops have it in stock.')), h('ul', {class: 'out-now'}, out.map(outNow))),
    h('p', {class: 'mut'}, 'The dates are Pokémon’s, and they can change. Some shops get their stock a little later.')];
}
const isEarly = d => d.early.length > 0 && !d.out.length;
// One month. The days with nothing on them aren't read out.
const monthView = ({first, skip, days}) => h('section', null, h('h2', null, day(first, true).slice(2)),
  h('div', {class: 'month-grid'}, WEEK.map((_, n) => h('b', {'aria-hidden': 'true'}, WEEK[(n + 1) % 7].slice(0, 3))), Array.from({length: skip}, () => h('i')), days.map(dayView)));
// A day something comes out has a photo of it, and leads to its own page. With two on one day there's a photo of each, and their links are in the list.
function dayView(d) {
  const [date, month] = day(d.day).split(' '), says = words => h('span', {class: 'hide'}, ` ${month}, ${words}`), [r, another] = d.out, link = r && !another && releaseLink(r);
  return r ? h(link ? 'a' : 'div', {class: 'comes', href: link}, h('span', null, date, says(and(d.out.map(named)))), d.out.filter(r => r.first).slice(0, 2).map(r => disc(r.first, 's')))
    : isEarly(d) ? h('div', {class: 'early'}, date, says(`${and(d.early.map(named))} prerelease events ${d.day < today() ? 'started' : 'start'}`)) : h('div', {'aria-hidden': 'true'}, date);
}
// A set that's out, after a square with how many shops have it. The square has the set's own colour, or the same dark blue as the rest without one.
function outNow(r) {
  const link = releaseLink(r), not = r.in ? '' : r.listed ? `, listed at ${plural(r.listed, 'shop')}` : r.pre ? `, on pre-order at ${plural(r.pre, 'shop')}` : r.total ? ', sold out' : ', not at any shop we check';
  return h('li', null, h(link ? 'a' : 'div', {href: link}, h('span', null, h('strong', null, named(r)), h('small', null, h('time', {datetime: r.date}, day(dayOf(r.date), true, true)), not)),
    h('span', {class: 'display'}, svg({'aria-hidden': 'true'}, shape('rect', {width: '100%', height: '100%', fill: setColour(r.name)})), h('b', null, r.in), h('span', {class: 'hide'}, ` ${r.in === 1 ? 'shop has' : 'shops have'} it in stock`))));
}
// One release that's still to come. Its name is first in here, because that's the order to hear it in, and the big number goes beside it.
// The page Cloudflare sends keeps the button's place.
function comingOut(r, button) {
  const link = releaseLink(r), [only] = !r.set && r.open.length === 1 ? r.open : [], at = only ? only.at : r.shops.map(([name]) => name);
  const more = button ? button(r) : !r.set && r.pre > 0 ? hold('b q', mark(), 'Watch') : hold('b q', letter(), `Email me when ${r.pre ? 'more' : 'pre-orders'} open`);
  const about = r.pre ? `Pre-orders at ${at.length > 3 ? plural(r.pre, 'shop') : and(at)}` : r.total ? `No pre-orders are open right now. ${plural(r.total, 'shop')} ${r.total === 1 ? 'lists' : 'list'} it.` : 'No shop we check lists it yet.';
  const [date, month, year] = day(dayOf(r.date), true).split(' '), left = countdown(r).toLowerCase();
  return h('article', {class: 'release-row'}, h('h2', null, link ? h('a', {href: link}, named(r)) : named(r)),
    h('div', {class: 'release-day'}, h('time', {datetime: r.date}, h('span', {class: 'display'}, date), ` ${month} ${year}`), h('p', null, `${WEEK[(dayOf(r.date) + 4) % 7]}, ${left}`)),
    h('div', {class: 'release-body'}, h('p', {class: 'mut'}, about),
      only && h('p', {class: 'from'}, only.at.length > 1 && 'from ', price(only.price)),
      !only && r.open.length > 0 && h('ul', {class: 'open-list'}, r.open.map(o => h('li', null, h('a', {href: productLink(o)}, r.set && o.name.startsWith(r.set + ' ') ? h('span', null, h('span', {class: 'hide'}, r.set), o.name.slice(r.set.length)) : h('span', null, o.name),
        h('span', {class: 'mut sm'}, o.at.length > 1 ? plural(o.at.length, 'shop') : o.at[0]), h('strong', {class: 'num'}, o.at.length > 1 && h('small', null, 'from '), money(o.price)))))),
      r.set && r.shops.length > 3 && h('details', null, h('summary', null, h('span', null, h('span', {class: 'shut'}, 'Show'), h('span', {class: 'opened'}, 'Hide'), ` the ${plural(r.shops.length, 'shop')} with pre-orders`)), shopsWith(r)),
      r.set && r.shops.length > 0 && r.shops.length < 4 && shopsWith(r),
      r.pre > 0 && r.closed.length > 0 && h('p', {class: 'mut'}, `No pre-orders right now for ${and(r.closed.map(t => PLURAL[t]))}.`), r.note && h('p', {class: 'mut'}, r.note),
      h('div', {class: 'row'}, r.set && r.opens > 0 && h('a', {class: 'b q', href: onOrder(r)}, r.opens > 1 ? `See all ${r.opens} on pre-order` : 'See it on pre-order', h('span', {class: 'hide'}, ` for ${r.name}`)), more),
      h('p', {class: 'mut sm'}, 'Date from ', h('a', {class: 'see', href: r.from, target: '_blank', rel: 'noopener'}, r.from.includes('/en-AU/') ? 'Pokémon’s Australian site' : 'Pokémon’s US site', h('span', {class: 'hide'}, ` for ${r.name} (opens in a new tab)`)))),
    r.first && h('a', {class: `release-pic type-${groupOf(r.first.type)}`, href: link, tabindex: -1, 'aria-hidden': 'true'}, disc(r.first)));
}
const shopsWith = r => h('ul', {class: 'shops'}, r.shops.map(([name, n]) => h('li', null, h('a', {href: onOrder(r, name)}, name, h('span', {class: 'hide'}, `, ${r.name} pre-orders`)), h('p', {class: 'mut sm'}, plural(n, 'product')))));
// above the products in Browse, when a set that's still to come out is chosen
export const comingPanel = (r, button) => h('div', {class: 'panel row sp about'}, h('div', {class: 'col g8'}, h('p', null, h('strong', null, 'Comes out on ', dateOf(r, true))), h('p', {class: 'mut sm'}, countdown(r) + '. ', h('a', {class: 'see', href: '/releases'}, 'See the release calendar'))), button);

// ---------- a set's own page ----------
// `list` is the products it shows first and `count` how many there are. `facts` come from setFacts() in data.js, and a file from before those has none.
// `shelf` is the list itself. `button` makes the way to hear about pre-orders and `save` is the one that keeps this search: the page Cloudflare sends,
// which is `still`, only keeps their places.
export function setView({set, release, list, count, pre, facts}, {checked, shelf, button, save, notice, still}) {
  const coming = release && !isOut(release), pics = showcase(list);
  return [h('div', {class: 'wide'}, h('section', {class: 'set-banner'}, svg({'aria-hidden': 'true'}, shape('rect', {width: '100%', height: '100%', fill: setColour(set)})),
      pics.length > 0 && h('div', {class: 'set-pics', 'aria-hidden': 'true'}, pics.map((g, n) => h('a', {class: `type-${groupOf(g.type)}`, href: productLink(g), tabindex: -1}, disc(g, n ? '' : 'l')))),
      h('div', {class: 'set-name'}, h('h1', {tabindex: -1}, set), h('p', null, coming ? ['Comes out on ', dateOf(release, true), `, ${countdown(release).toLowerCase()}. `] : release && (dayOf(release.date) === today() ? 'Out today. ' : ['Out since ', dateOf(release), '. ']), facts && whereNow(facts, coming)),
        coming && h('div', {class: 'row'}, h('a', {class: 'see', href: '/releases'}, 'See the release calendar'), button ? button({...release, set, pre: facts?.pre}) : still && hold('b q', letter(), `Email me when ${facts?.pre ? 'more' : 'pre-orders'} open`)))),
      facts?.packs.length > 1 && h('section', null, h('h2', {class: 'hide'}, 'What each pack comes to'), h('ul', {class: 'pack-prices'}, facts.packs.map(p => h('li', {class: `type-${groupOf(p.type)}`}, h('a', {href: productLink(p)}, price(perPack(p.price, p.packs)), h('span', null, packWords(p, facts.in > 0)))))))),
    count > 0 && h('section', {class: 'in-set'}, h('div', {class: 'section-head'}, h('h2', null, 'In this set'), h('a', {class: 'see', href: browseLink({...newFilters(), set, stock: []})}, facts ? `Filter ${facts.all > 2 ? 'all ' : ''}${plural(facts.all, 'product')}` : 'Filter these products')),
      notice, h('p', {class: 'count'}, h('strong', null, plural(count, 'product')), ' ', h('span', {class: 'mut'}, checked())), pre > 0 && h('div', {class: 'instead'}, preNote(pre, count, 'Nothing from this set')), shelf),
    h('div', {class: 'col'}, (save || still) && saveRow(save || hold('b q', mark(), 'Watch this search')), secondHand('Check second-hand listings too.', 'pokemon ' + set)),
    facts?.more.length > 0 && h('section', null, h('div', {class: 'section-head'}, h('h2', null, 'More sets'), h('a', {class: 'see', href: '/browse'}, 'Browse all products')), h('ul', {class: 'set-index'}, facts.more.map(setRow)))];
}
// who has anything from the set
const whereNow = ({in: now, listed, pre, all}, coming) => coming ? pre ? `Pre-orders at ${plural(pre, 'shop')}.` : 'No pre-orders are open right now.' : now ? `In stock at ${plural(now, 'shop')}.` : listed ? `Listed at ${plural(listed, 'shop')}, so check the stock with ${listed > 1 ? 'them' : 'it'}.`
  : pre ? `On pre-order at ${plural(pre, 'shop')}.` : all ? 'Sold out at every shop we check.' : 'No shop we check lists it right now.';
// what a price per pack is for. When some of the set is in stock, it says which prices are pre-orders
const IN = {'Booster Box': 'a booster box', 'Blister': 'a blister', 'Booster Bundle': 'a booster bundle', 'Elite Trainer Box': 'an Elite Trainer Box'};
const packWords = ({type, packs, pre}, mixed) => (packs > 1 ? `a pack, in ${IN[type]} of ${packs}` : `for a ${type === 'Sleeved Pack' ? 'sleeved' : 'single'} pack`) + (pre && mixed ? ', on pre-order' : '');
// One of the newest sets, from newestSets() in data.js: how many shops have it, then how many days are left or when it came out
export function setRow({set, shops: n, pre, face, release}) {
  const days = release && dayOf(release.date) - today(), has = [plural(n, 'shop'), h('span', {class: 'hide'}, pre ? ' with pre-orders' : ' with it in stock')];
  return h('li', null, h('a', {href: '/set/' + slug(set)}, picture(face), h('strong', {class: 'display'}, set), h('span', null, h('b', null, has), release && (days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : monthOf(release.date)))));
}
const monthOf = date => day(dayOf(date), true, true).replace(/^\d+ /, ''); // Nov 2026
// under a list: the way to keep its search
export const saveRow = button => h('div', {class: 'panel row sp'}, h('div', {class: 'grow'}, h('h3', null, 'Come back to this search'), h('p', {class: 'mut sm'}, 'Save it to your watchlist to see what matches later.')), button);

// What each pack comes to, when there's more than one and we know how many. A last price at a shop that's sold out doesn't count.
const eachPack = (g, {price, status}) => packsInside(g) > 1 && price < Infinity && status !== 'sold' && money(perPack(price, packsInside(g)));

// ---------- shelves. Any full list of products goes on one ----------
// A product in its bay, on the colour of its kind. `corner` is the watch button, `button` the way to compare, and `from` who has this price, if
// that's one shop. The name comes before the price in here, because that's the order to hear them in. The watchlist has more to say under the shop,
// and can hold something without a price now (no `best`) or that no shop lists any more (no `key`, so no page of its own).
export const bestShop = (g, {status, price, store}) => `${g.total < 2 || price === Infinity ? 'At' : status === 'sold' ? 'Last price at' : 'Best at'} ${store}`;
export function bay(g, best, {level = 'h3', from, extra, corner, button} = {}) {
  const each = best && eachPack(g, best), page = g.key && productLink(g);
  return h('article', {class: `bay type-${groupOf(g.type)}`}, h('div', {class: 'bay-light'}, disc(g)), corner, h('div', {class: 'shelf-edge'}),
    h('div', {class: 'bay-info'}, h(page ? 'a' : 'div', {href: page}, h(level, null, g.name), g.lang && g.lang !== LANGS[0] && h('span', null, g.lang)),
      best && [h('div', {class: 'price-tag' + (best.status === 'preorder' ? ' pre' : '')}, price(best.price)), status(best.status)], h('span', null, from || bestShop(g, best)), extra, each && h('span', {class: 'per-pack'}, `${each} a pack`), button));
}
// Unlit bays fill the last row when it's short. How many that takes depends on how many fit across, so each is marked with where it shows: n4 is
// for when there are four columns. style.css has the widths. This way it's right before any script runs, and when the window changes.
const COLUMNS = [2, 3, 4, 5, 6];
const unlit = (many, shows) => Array.from({length: many}, (_, k) => COLUMNS.filter(n => shows(k, n)).map(n => 'n' + n).join(' ')).filter(Boolean)
  .map(where => h('div', {class: 'bay is-unlit ' + where, 'aria-hidden': 'true'}, h('div', {class: 'bay-light'}), h('div', {class: 'shelf-edge'}), h('div', {class: 'bay-info'})));
export const shelf = bays => h('div', {class: 'shelf'}, h('div', {class: 'bays'}, bays, unlit(5, (k, n) => k < (n - bays.length % n) % n)));
export const emptyShelf = rows => h('div', {class: 'shelf'}, h('div', {class: 'bays'}, unlit(6 * rows, (k, n) => k < n * rows)));
// two dark rows while the prices load
export const darkShelf = (doing = 'Loading prices…') => [h('p', {class: 'count mut', role: 'status'}, doing), emptyShelf(2)];
export const compareWords = g => [g.total > 1 ? `Compare ${g.total} shops` : 'See 1 shop', h('span', {class: 'hide'}, ` for ${g.name}, ${g.lang}`)];

// ---------- above a shelf ----------
// One button for everything and one for each kind, with a real product over its name. `make` makes them: buttons in the browser, and links in the page
// Cloudflare sends. The photos come from faces() in data.js.
export const kinds = (photos, make) => h('div', {class: 'types', role: 'group', 'aria-label': 'Kind of product'}, ['', ...Object.keys(GROUPS)].map(k => make(k, face(photos?.[k]), h('span', null, k ? GROUPS[k].label : 'Everything'))));
export const everyLanguage = () => [h('span', null, 'All', h('span', {class: 'rest'}, ' languages'))]; // phones only show the first word
export const field = (label, control, cls) => h('label', {class: cls}, h('span', null, label), control);
// The filters need a script. The page Cloudflare sends only keeps their place, so nothing moves when they arrive. `f` is what the page is about.
export function filterSpace(f) {
  const cell = (label, value, cls) => field(label, h('span', {class: cls ? 'in' : 'in pick'}, value), cls), chip = (label, on) => h('span', {class: 'chip', 'aria-pressed': String(on)}, label), about = [f.type, curly(f.set), f.store].filter(Boolean);
  return h('div', {class: 'space', 'aria-hidden': 'true'}, h('div', {class: 'strip'}, cell('Search', 'Product, set or type', 'wide'), cell('Highest price', 'Max $', 'max'), cell('Product type', f.type || 'All product types'), cell('Set', curly(f.set) || 'All sets'), cell('Shop', f.store || 'All shops'), cell('Sort', sorts()[0][1])),
    h('div', {class: 'pills'}, h('div', null, [everyLanguage(), ...LANGS].map((l, n) => chip(l, !n))), h('div', null, Object.entries(STOCK).map(([s, label]) => chip(label, f.stock.includes(s)))), filtered(f) && h('span', {class: 'link'}, 'Clear all filters'),
      about.length > 0 && h('div', null, about.map(label => h('span', {class: 'chip act'}, label, cross())))));
}

// ---------- shops in a list, on the product's page and in Compare ----------
// Keeps the place of a button that needs a script, in the page Cloudflare sends, so nothing moves when the real one arrives
export const hold = (cls, ...inside) => h('span', {class: cls + ' hold', 'aria-hidden': 'true'}, inside);
const notes = i => listingNotes(i.title || '').map((note, n) => n ? note.toLowerCase() : note).join(', ');
const gap = (i, usual) => { const less = Math.round((usual.price - i.price) * 100) / 100; return less ? `${money(Math.abs(less))} ${less > 0 ? 'under' : 'over'} typical` : 'The typical price'; };
// `bookmark` and `report` make the buttons to watch and to report one shop's listing. With `usual`, it says how far the price is from the typical one.
function shopRow(g, i, {bookmark, report, usual, still}) {
  const {title = ''} = i, sign = report ? report(i) : still && hold('flag'), last = title.lastIndexOf(' ') + 1, keep = sign && title.length - last < 16; // the flag stays beside the last word, never alone on a line
  const note = notes(i), cheapest = isCheapest(g, i) && h('strong', {class: 'dn'}, 'Cheapest');
  return h('li', null, h('div', null, h('h4', null, i.store), h('span', {class: 'own'}, keep ? [title.slice(0, last), h('span', {class: 'stk'}, title.slice(last), sign)] : [title, sign]),
      i.late && lateNote(), note && h('span', {class: 'own listing-note'}, note), usual ? h('span', {class: 'own'}, cheapest, cheapest && ', ', gap(i, usual)) : cheapest),
    price(i.price), h('div', {class: 'acts'}, bookmark ? bookmark(i) : still && hold('b q ic'), shopLink(i)));
}
export const shopRows = (g, {s, items}, tools = {}) => [h('h3', {class: 'part'}, partTitle({s, items})), h('ul', {class: 'shop-list'}, items.map(i => shopRow(g, i, tools)))];

// ---------- price tiles ----------
// One product on a block in the colour of its kind, with its price first. `corner` is the watch button. As in a bay, the name is first in here.
// `cls` is for a bigger one, and `extra` goes under the shop. The weekly price report has other words about the shop, in `where`, and can have a product
// that no shop lists any more, which is `gone`.
export function tile(g, best, {corner, cls = '', extra, where} = {}) {
  const at = {in: 'In stock at', listed: 'Check stock with', preorder: 'Pre-order at', sold: 'Last price at'}[best.status], each = eachPack(g, best);
  return h('article', {class: ['tile type-' + groupOf(g.type), cls, best.price >= 1000 && best.price < Infinity && 'long'].filter(Boolean).join(' ')}, h('h3', null, g.gone ? named(g) : h('a', {href: productLink(g)}, named(g))), price(best.price), h('p', null, where ?? `${at} ${best.store}${g.total > 1 ? `, best of ${g.total}` : ''}`), extra,
    each && h('p', {class: 'tile-per-pack'}, `${each} a pack`), disc(g, cls.includes('tile-xl') ? 'l' : '', 'tile-pic'), corner);
}

// ---------- the product page ----------
// `hist` is history.json's prices, `at` the time of the last check, and `checked` the words for it.
// `still` is the page Cloudflare sends: nothing in it needs a script. The rest is only in the browser: `share` is the Share button, `watch` the one
// for every shop, `watching` says when it's on, `bookmark` and `report` make the buttons to watch and to report one shop's listing, and `corner` the
// one to watch another product. `open` remembers what they've opened and where they left the slider, so new prices don't change it. `release` is when
// it comes out, if we know, and `like` has more products like it, from alike() in data.js.
export function productView(g, {hist = [], at = Date.now() / 1000, checked, notice, share, watch, watching, bookmark, report, alert, corner, open = {}, release = g.release, like = g.like, back, still}) {
  const best = g.items[0], sold = best.status === 'sold', change = weekChange(g, hist), good = goodPrice(g, hist), usual = typical(g), note = notes(best), set = g.set && '/set/' + slug(g.set), type = PLURAL[g.type] && '/type/' + slug(PLURAL[g.type]);
  const where = bestAt(g) || (g.total > 1 ? `Sold out at ${every(g)} shops` + (best.price < Infinity ? `. Lowest last price, at ${best.store}` : '')
    : best.price < Infinity ? `Sold out. Last price at ${best.store}` : `Sold out at ${best.store}`);
  const fact = (k, v, href) => v && h('div', null, h('dt', null, k), h('dd', null, href ? h('a', {href}, v) : v));
  return [h('div', {class: 'wide item' + (still ? ' still' : '')},
    backBar(back || wayOut(g)),
    h('section', {class: 'product-hero'},
      h('div', {class: `media type-${groupOf(g.type)}`}, disc(g, 'l', '', named(g))),
      h('div', {class: 'copy'},
        h('p', {class: 'mut kind'}, type ? h('a', {href: type}, g.type) : g.type, set && ' from ', set && h('a', {href: set}, curly(g.set)), g.lang && `, ${g.lang}`),
        h('h1', {class: g.name.length > 60 && 'long', tabindex: -1}, g.name),
        release && !isOut(release) && h('p', null, 'Comes out on ', dateOf(release), `. ${countdown(release)}.`),
        h('p', {class: 'now' + (best.price >= 1000 ? ' long' : '') + (sold ? ' was' : '')}, price(best.price)),
        best.status !== 'in' ? h('p', {class: 'saving plain'}, status(best.status)) : usual?.price > best.price && h('p', {class: 'saving'}, gap(best, usual)),
        h('p', null, where + '.', note && h('span', {class: 'listing-note'}, ` ${note}.`)),
        usual && h('p', {class: 'mut sm'}, typicalWords(usual, best)),
        change && h('p', {class: 'mut sm'}, change.percent ? [h('span', {class: change.percent < 0 ? 'dn' : 'up'}, `${change.percent < 0 ? '▼' : '▲'} ${Math.abs(change.percent)}%`), ` since last week, was ${money(change.was)}.`] : 'About the same as last week.'),
        best.late && lateNote(), notice,
        h('div', {class: 'buy'}, shopLink(best, true), watch || still && hold('b q', mark(), 'Watch'), share || still && hold('b q', send(), 'Share')),
        !sold && best.price < Infinity && toOpen(g) && h('a', {class: 'see', href: '/open?' + new URLSearchParams({p: g.slug})}, 'Open a pretend one'),
        h('dl', {class: 'facts'}, fact(`Each of ${packsInside(g)} packs`, eachPack(g, best)), fact(g.total > 1 ? 'Compared at' : 'Sold by', plural(g.total, 'shop')), fact('Release date', release && dateOf(release), '/releases')),
        good && goodBar(good))),
    compareShops(g, {checked, watching, bookmark, report, open, still, usual}),
    alert || still && h('div', {class: 'alert-band hold', 'aria-hidden': 'true'}),
    h('div', {class: 'band more-facts'}, historyPanel(g, g.days || hist, today(at * 1000), {open, still}),
      h('section', null, h('h2', null, 'Second-hand'), h('p', {class: 'mut'}, 'Compare second-hand listings for this item.'),
        h('div', {class: 'row'}, elsewhere(['pokemon', g.lang !== LANGS[0] && !g.name.includes(g.lang) && g.lang, g.name].filter(Boolean).join(' '), 'b q')))),
    like?.length > 0 && h('section', {class: 'edge like'}, h('div', {class: 'band section-head'}, h('h2', null, 'More like this'), set && h('a', {class: 'see', href: set}, 'See the set')),
      h('div', {class: 'mosaic'}, like.map(x => tile(x, x.items[0], {corner: corner && corner(x)})))))];
}
// how the cheapest compares with what most shops charge
function typicalWords({price, shops: n}, best) {
  const percent = Math.round((price - best.price) / price * 100);
  return `${percent ? `That’s ${percent}% under the typical price of ${money(price)}` : `The typical price is ${money(price)}`}, the middle one at the ${n} shops with it in stock.`;
}
// where the price sits between the lowest and the highest of the last few weeks
function goodBar({days, low, high, now}) {
  const at = (now - low) / (high - low), x = (at * 100).toFixed(1) + '%', verdict = at === 0 ? `Lowest in ${days} days` : at < 1 / 3 ? 'Near the low' : at > 2 / 3 ? 'Near the high' : 'In the middle';
  return h('div', {class: 'good'}, svg({class: 'track', 'aria-hidden': 'true'}, shape('line', {x1: 0, x2: '100%', y1: 14, y2: 14}), shape('line', {class: 'here', x1: x, x2: x, y1: 0, y2: 28})),
    h('div', {class: 'row sp sm num ends'}, h('span', {class: 'mut'}, `${days}-day low ${money(low)}`), h('strong', null, verdict), h('span', {class: 'mut'}, `High ${money(high)}`)));
}

// The slider, and every shop's listing under it. The slider starts just under the typical price, and the list always shows what it says: rows over it
// are hidden, and so is anything past the first dozen until someone asks. The page Cloudflare sends has every row, for people without JavaScript.
// The ones that will be hidden are marked, so style.css can hide them for everyone else and nothing jumps when the browser takes over.
const FIRST = 12;
const count = items => shops(items) === items.length ? plural(items.length, 'shop') : plural(items.length, 'listing'); // a shop can list a product twice
function compareShops(g, {checked, watching, bookmark, report, open, still, usual}) {
  const all = parts(g), sold = all.length > 1 && all.at(-1).s === 'sold' && all.pop(), lines = all.flatMap(p => p.items), r = priceLimits(g), tools = {bookmark, report, usual, still};
  const limit = () => r ? Math.min(Math.max(open.limit ?? r.start, r.min), r.max) : Infinity, within = () => limit() < (r?.max ?? 0) ? shopsWithin(lines, limit()) : lines;
  const band = r && limitBand(r, usual, {still, value: limit(), set: to => { open.limit = to; update(); }}), rest = h('div', {class: 'row'});
  const lists = all.map(p => ({p, say: h('span', {class: 'mut sm'}), rows: p.items.map(i => [i, shopRow(g, i, tools)])}));
  for (const l of lists) l.box = h('section', null, h('h3', {class: 'part'}, h('span', {class: 'st s-' + l.p.s}, STOCK[l.p.s]), l.say), h('ul', {class: 'shop-list across'}, l.rows.map(([, row]) => row)));
  const away = (e, is) => { if (!still) e.hidden = is; else if (is) e.classList.add('later'); };
  const more = (label, run) => still ? hold('b q', label) : h('button', {class: 'b q', type: 'button', onclick: () => {
    const before = lists.flatMap(l => l.rows).filter(([, row]) => row.hidden);
    open.all = true;
    run?.();
    update();
    before.find(([, row]) => !row.hidden && !row.closest('[hidden]'))?.[1].querySelector('.acts>*').focus({preventScroll: true}); // the button they pressed has gone, so go on from the first new shop
  }}, label);
  function update() {
    const near = within(), fits = new Set(near), far = lines.filter(i => !fits.has(i)), here = new Set(near.map(i => i.store));
    let n = 0;
    for (const {p, say, rows, box} of lists) {
      let seen = 0;
      for (const [i, row] of rows) { const show = fits.has(i) && (++n <= FIRST || open.all); away(row, !show); if (show) seen++; }
      away(box, !seen);
      put(say, partWords(p, p.items.filter(i => fits.has(i))));
    }
    band?.show(limit(), shops(near), lines);
    put(rest, near.length > FIRST && !open.all && more(`Show all ${count(near)}`), far.length > 0 && more(`Show ${far.length} dearer ${far.some(i => here.has(i.store)) || shops(far) < far.length ? 'listing' : 'shop'}${far.length > 1 ? 's' : ''}`, () => { open.limit = r.max; }));
  }
  update();
  return [band?.box, h('section', {class: 'band comp'}, h('div', {class: 'section-head'}, h('div', {class: 'row'}, h('h2', null, 'Compare shops'), watching), h('p', {class: 'mut'}, checked('Prices '))), lists.map(l => l.box), rest,
    // a shop can have one listing sold out and another in stock, and then it isn't a sold-out shop
    sold && h('details', {class: 'sold', open: open.sold ? '' : null, ontoggle: e => { open.sold = e.target.open; }},
      h('summary', null, h('span', null, h('span', {class: 'shut'}, 'Show'), h('span', {class: 'opened'}, 'Hide'),
        ` ${sold.items.some(i => lines.some(l => l.store === i.store)) ? plural(sold.items.length, 'sold-out listing') : plural(shops(sold.items), 'sold-out shop')}`)),
      h('p', {class: 'mut sm'}, 'These are the last prices we saw.'), h('ul', {class: 'shop-list across'}, sold.items.map(i => shopRow(g, i, {bookmark, report, still})))),
    (report || still) && h('p', {class: 'mut sm tell' + (report ? '' : ' hold')}, flag(), 'Is one of these a different product? Tap its flag to tell us.'))];
}

// The band over the shops. `r` comes from priceLimits() in data.js. Everything is drawn in percentages, so it fits any width without a script. The slider
// itself is the browser's own, so it works with a finger, a mouse, a keyboard and a screen reader. `.js` is for words that are only true with a script.
const BASE = 128, NUMBER = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
function limitBand(r, usual, {still, value, set}) {
  const x = p => ((p - r.min) / (r.max - r.min) * 100).toFixed(2) + '%', most = Math.max(...r.bars.map(b => b.shops)), tall = n => most > 3 ? 44 + 40 * (n - 1) / (most - 1) : 24 + 20 * n;
  const bars = r.bars.map(b => [b.at, shape('line', {x1: x(b.at), x2: x(b.at), y1: BASE - tall(b.shops), y2: BASE})]), fill = shape('line', {class: 'fill', x1: 0, y1: 150, y2: 150});
  const at = usual && x(usual.price), left = parseFloat(at) > 70, words = {x: at, dx: left ? -9 : 9, ...(left ? {'text-anchor': 'end'} : {})};
  const title = h('h2'), bar = slider({min: r.min, max: r.max, step: r.step, value, disabled: still, 'aria-label': 'Highest price'}, set);
  return {box: h('section', {class: 'limit-band band'}, h('div', {class: 'section-head'}, title, h('p', null, h('span', {class: 'js'}, 'Drag to your limit and the list below follows. '), 'Each bar is a price, and taller means more shops charge it.')),
      h('div', {class: 'ruler'}, svg({'aria-hidden': 'true'}, ...bars.map(b => b[1]), ...(usual ? [shape('line', {class: 'usually', x1: at, x2: at, y1: 0, y2: BASE}), shape('text', {...words, y: 13}, 'Typical'), shape('text', {...words, y: 30}, money(usual.price))] : []),
        shape('line', {class: 'rail', x1: 0, x2: '100%', y1: 150, y2: 150}), fill), bar),
      h('p', {class: 'sm'}, `${money(r.low)} to ${money(r.high)}.`, r.far > 0 && ` ${NUMBER[r.far] || r.far} dearer ${r.far > 1 ? 'shops aren’t' : 'shop isn’t'} drawn.`)),
    show(limit, n, lines) {
      const any = limit >= r.max, says = any ? 'any price' : `${money(limit)} or less`;
      put(title, h('span', {class: 'js'}, `${plural(n, 'shop')} at ${says}`), still && h('noscript', null, `${plural(shops(lines), 'shop')} from ${money(r.low)}`));
      bars.forEach(([to, line]) => line.setAttribute('class', !any && to > limit ? 'over' : 'near'));
      fill.setAttribute('x2', x(limit));
      bar.value = limit;
      bar.setAttribute('aria-valuetext', `${says}, ${plural(n, 'shop')}`);
    }};
}
