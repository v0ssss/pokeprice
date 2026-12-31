// Parts of a page that are the same in the browser and in the page Cloudflare sends first. cloudflare/html.mjs runs them there,
// so nothing in here may look at the browser: no window, no location, no waiting. Shop titles only ever go in as text.
import {STOCK, PLURAL, LANGS, GROUPS, groupOf, shops, slug, today, dayOf, isOut, weekChange, goodPrice, typical, newFilters, browseLink} from './data.js';
import {h, money, amount, price, plural, day, productLink, status, photo, face, picture, look, shopLink, flag, cross} from './ui.js';
import {historyPanel} from './chart.js';

// ---------- what a page is called, in the tab, in search results and in shared links ----------
export const named = g => g.name + (g.lang && g.lang !== LANGS[0] && !g.name.includes(g.lang) ? ` (${g.lang})` : '');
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
    small: sold ? '' : 'Postage not included', date: day(today(at * 1000), true), ...look(g)};
}
export const pictureAlt = ({name, price, where, more, small, date}) => [`${name}, ${price}`, where, more, small, date].filter(Boolean).join('. ');
// Its address changes when the words do, because the apps that show it keep each address's picture for a long time.
export function pictureLink(g, words) {
  let n = 0;
  for (const c of JSON.stringify(words)) n = Math.imul(n, 31) + c.codePointAt(0) | 0;
  return `/picture/${g.slug}.png?${(n >>> 0).toString(36)}`;
}
// `kind` is set, type or shop, and `name` is what the page is about
export function listHead(kind, name) {
  if (kind === 'type') name = PLURAL[name] || name;
  return {name, title: kind === 'shop' ? `Pokémon TCG prices at ${name} | PokePrice` : `${name}: Pokémon TCG prices in Australia | PokePrice`,
    description: kind === 'shop' ? `Sealed Pokémon TCG products at ${name}, with prices and stock beside other Australian shops.`
      : kind === 'set' ? `Compare prices and stock for sealed ${name} Pokémon TCG products across Australian shops.` : `${name}: compare Pokémon TCG prices and stock across Australian shops.`};
}

// ---------- small parts ----------
// why a list has pre-orders in it that weren't asked for: see results() in data.js
export const preNote = (pre, n) => pre > 0 && h('p', {class: 'note say'}, `Nothing that matches is in stock, so ${pre < n ? 'pre-orders are here too' : n === 1 ? 'here’s a pre-order' : 'here are the pre-orders'}.`);
export const lateNote = () => h('span', {class: 'own warn'}, 'We couldn’t check this shop last time, so its price may be out of date.');
export function secondHand(text, find) {
  const q = encodeURIComponent(find), a = (label, href) => h('a', {href, target: '_blank', rel: 'noopener'}, label, h('span', {class: 'hide'}, ' (opens in a new tab)'));
  return h('div', {class: 'note row sp'}, h('span', null, text), h('div', {class: 'row'},
    a('Search eBay', 'https://www.ebay.com.au/sch/i.html?_nkw=' + q), a('Search Facebook Marketplace', 'https://www.facebook.com/marketplace/search/?query=' + q)));
}
// Shops you can buy from come first. Each part has its own heading, because the prices start again from the cheapest.
export const parts = g => Object.keys(STOCK).map(s => ({s, items: g.items.filter(i => i.status === s)})).filter(p => p.items.length);
export const partTitle = ({s, items}) => [h('span', {class: 'st s-' + s}, STOCK[s]), h('span', {class: 'mut sm'},
  [plural(shops(items), 'shop'), items.length > 1 && 'cheapest first', s === 'sold' && 'last known prices'].filter(Boolean).join(', '))];
export const isCheapest = (g, i) => i === g.items[0] && i.status === 'in' && g.total > 1;

// ---------- the shops we check. Each `s` comes from shopList() in data.js ----------
// `checked` writes when prices were checked, and `when` only the time: "5 minutes ago" in the browser, the time of day in the page Cloudflare sends.
const some = (n, what) => n > 0 && `${n.toLocaleString('en-AU')} ${what}`;
const stock = s => [some(s.in, 'in stock'), some(s.listed, 'to check with the shop'), some(s.pre, 'on pre-order')].filter(Boolean).join(', ') || 'Everything is sold out';
const late = (s, when) => s.ok === false && h('p', {class: 'warn sm'}, `We couldn’t check it last time. These prices are from ${when(s.read)}.`);
const toShop = (s, props, ...label) => h('a', {...props, href: s.site, target: '_blank', rel: 'noopener', 'data-shop': true}, ...label); // counted as a click to that shop
// Why a shop has no prices here, in plain words. check.py keeps the reason with its error codes: see reason() there.
const WHY = [[/^asks not/, 'It asks not to be checked automatically, so we don’t'], [/40[13]/, 'Its website turns away automatic checks'], [/429/, 'It asked us to slow down'], [/404|410|no public/, 'We can’t find a product list on its website'],
  [/reached/, 'Its website didn’t answer'], [/too long/, 'Its website took too long to answer'], [/^answered/, 'Its website answered with an error'], [/^no Pok/, 'We found no Pokémon products there'], [/is empty/, 'Its product list is empty'],
  [/^prices are in/, 'Its prices aren’t in Australian dollars'], [/./, 'We can’t read its product list']];
export const whyNot = s => s.error ? WHY.find(([words]) => words.test(s.error))[1] : s.ok ? 'It has no sealed products right now' : 'We haven’t checked it yet';

export const SHOPS = {title: 'Shops we check | PokePrice', description: 'Every Australian shop whose Pokémon TCG prices and stock we check, and how much each has now.'};
export function shopsView(list, {checked, when}) {
  const priced = list.filter(s => s.all), rest = list.filter(s => !s.all);
  return [h('div', {class: 'col g8'}, h('h1', {class: 'mid', tabindex: -1}, 'Shops we check'), h('p', {class: 'mut'}, `${plural(priced.length, 'shop')} with prices, `, checked())),
    h('ul', {class: 'shops'}, priced.map(s => h('li', null, h('a', {href: '/shop/' + s.id}, s.name), h('p', {class: 'mut sm'}, stock(s)), late(s, when)))),
    rest.length > 0 && h('section', {class: 'col g20'}, h('div', {class: 'col g8'}, h('h2', null, 'No prices right now'), h('p', {class: 'mut'}, 'We’d like to have these shops too, but can’t show their prices at the moment.')),
      h('ul', {class: 'shops'}, rest.map(s => h('li', null, s.site ? toShop(s, null, s.name, h('span', {class: 'hide'}, ' (opens in a new tab)')) : h('strong', null, s.name), h('p', {class: 'mut sm'}, whyNot(s)))))),
    h('p', {class: 'mut'}, 'Do you run a shop? Our ', h('a', {href: '/terms'}, 'terms of use'), ' say who to write to if something is wrong, or you’d like to be left out.')];
}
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
export const dateOf = (r, weekday) => h('time', {datetime: r.date}, `${weekday ? WEEK[(dayOf(r.date) + 4) % 7] + ' ' : ''}${day(dayOf(r.date), true)}`); // day 0 was a Thursday
export function countdown(r) { const n = dayOf(r.date) - today(); return n > 1 ? `In ${n} days` : n === 1 ? 'Tomorrow' : 'Today'; }
// its own page: the set's, or the product's
export const releaseLink = r => r.page || (r.first ? r.set ? browseLink({...newFilters(), set: r.set}) : productLink(r.first) : null);
const onOrder = (r, store = '') => browseLink({...newFilters(), set: r.set, lang: [r.lang], store, stock: ['preorder']});

export const RELEASES = {title: 'Pokémon TCG release dates in Australia | PokePrice', description: 'When new Pokémon TCG sets and boxes come out in Australia, and which shops have pre-orders open now.'};
// `button` makes the way to hear about pre-orders. Only the browser has it.
export function releasesView(list, {checked, button}) {
  const soon = list.filter(r => !isOut(r)), out = list.filter(r => isOut(r));
  const has = r => r.in ? `in stock at ${plural(r.in, 'shop')}` : r.listed ? `listed at ${plural(r.listed, 'shop')}` : r.pre ? `on pre-order at ${plural(r.pre, 'shop')}` : r.total ? 'sold out' : 'not at any shop we check';
  return [h('div', {class: 'col g8'}, h('h1', {class: 'mid', tabindex: -1}, 'Release calendar'), h('p', {class: 'mut'}, 'When new Pokémon TCG sets and boxes come out, and which Australian shops have pre-orders.'), h('p', {class: 'mut sm'}, checked('Prices '))),
    h('div', {class: 'col g24'}, soon.length ? soon.map(r => comingOut(r, button)) : h('p', {class: 'panel mut'}, 'No new dates right now. They go here when Pokémon announces them.')),
    out.length > 0 && h('section', {class: 'col g20'}, h('h2', null, 'Out now'), h('ul', {class: 'shops'}, out.map(r => h('li', null, releaseLink(r) ? h('a', {href: releaseLink(r)}, named(r)) : h('strong', null, named(r)), h('p', {class: 'mut sm'}, dateOf(r), `, ${has(r)}`))))),
    h('p', {class: 'mut'}, 'The dates are Pokémon’s, and they can change. Some shops get their stock a little later.')];
}
function comingOut(r, button) {
  const link = releaseLink(r), more = button && button(r);
  return h('section', {class: 'panel col g20'},
    h('div', {class: 'row sp'}, h('div', {class: 'col g8'}, h('h2', null, link ? h('a', {class: 'plain', href: link}, named(r)) : named(r)), h('p', null, dateOf(r, true))), h('span', {class: 'badge soon'}, countdown(r))),
    h('p', {class: r.pre ? null : 'mut'}, r.pre ? `Pre-orders are open at ${plural(r.pre, 'shop')}.` : r.total ? `No pre-orders are open right now. ${plural(r.total, 'shop')} ${r.total === 1 ? 'lists' : 'list'} it.` : 'No shop we check lists it yet.'),
    r.open.length > 0 && h('ul', {class: 'news'}, r.open.map(o => h('li', null, h('a', {href: productLink(o)}, picture(o, 's'),
      h('span', null, h('span', {class: 'ttl'}, o.name), h('span', {class: 'sub mut sm'}, `At ${o.at.length > 3 ? plural(o.at.length, 'shop') : and(o.at)}`)), h('strong', {class: 'num'}, `${o.at.length > 1 ? 'from ' : ''}${money(o.price)}`))))),
    r.set && r.shops.length > 0 && h('details', null, h('summary', null, h('span', null, h('span', {class: 'shut'}, 'Show'), h('span', {class: 'opened'}, 'Hide'), ` the ${plural(r.shops.length, 'shop')} with pre-orders`)),
      h('ul', {class: 'shops'}, r.shops.map(([name, n]) => h('li', null, h('a', {href: onOrder(r, name)}, name, h('span', {class: 'hide'}, `, ${r.name} pre-orders`)), h('p', {class: 'mut sm'}, plural(n, 'product')))))),
    r.pre > 0 && r.closed.length > 0 && h('p', {class: 'mut'}, `No pre-orders right now for ${and(r.closed.map(t => PLURAL[t]))}.`),
    r.note && h('p', {class: 'mut'}, r.note),
    h('div', {class: 'row sp'}, h('div', {class: 'row'}, r.set && r.opens > 0 && h('a', {class: 'b q', href: onOrder(r)}, r.opens > 1 ? `See all ${r.opens} on pre-order` : 'See it on pre-order', h('span', {class: 'hide'}, ` for ${r.name}`)), more),
      h('p', {class: 'mut sm'}, 'Date from ', h('a', {class: 'see', href: r.from, target: '_blank', rel: 'noopener'}, r.from.includes('/en-AU/') ? 'Pokémon’s Australian site' : 'Pokémon’s US site', h('span', {class: 'hide'}, ` for ${r.name} (opens in a new tab)`)))));
}
// above the products on the page of a set that's still to come out
export const comingPanel = (r, button) => h('div', {class: 'panel row sp about'}, h('div', {class: 'col g8'}, h('p', null, h('strong', null, 'Comes out on ', dateOf(r, true))), h('p', {class: 'mut sm'}, countdown(r) + '. ', h('a', {class: 'see', href: '/releases'}, 'See the release calendar'))), button);

// ---------- shelves. Any full list of products goes on one ----------
// A product in its bay, lit in the colour of its kind. `corner` is the watch button, `button` the way to compare, and `from` who has this price, if
// that's one shop. The name comes before the price in here, because that's the order to hear them in.
const bestShop = (g, {status, price, store}) => `${g.total < 2 || price === Infinity ? 'At' : status === 'sold' ? 'Last price at' : 'Best at'} ${store}`;
export function bay(g, best, {level = 'h3', from, extra, corner, button} = {}) {
  return h('article', {class: `bay type-${groupOf(g.type)}`}, h('div', {class: 'bay-light'}, photo(g)), corner, h('div', {class: 'shelf-edge'}),
    h('div', {class: 'bay-info'}, h('a', {href: productLink(g)}, h(level, null, g.name), g.lang && g.lang !== LANGS[0] && h('span', null, g.lang)),
      h('div', {class: 'price-tag' + (best.status === 'preorder' ? ' pre' : '')}, price(best.price)), extra || status(best.status), h('span', null, from || bestShop(g, best)), button));
}
// Unlit bays fill the last row when it's short. How many that takes depends on how many fit across, so each is marked with where it shows: n4 is
// for when there are four columns. style.css has the widths. This way it's right before any script runs, and when the window changes.
const COLUMNS = [2, 3, 4, 5, 6];
const unlit = (many, shows) => Array.from({length: many}, (_, k) => COLUMNS.filter(n => shows(k, n)).map(n => 'n' + n).join(' ')).filter(Boolean)
  .map(where => h('div', {class: 'bay is-unlit ' + where, 'aria-hidden': 'true'}, h('div', {class: 'bay-light'}), h('div', {class: 'shelf-edge'}), h('div', {class: 'bay-info'})));
export const shelf = bays => h('div', {class: 'shelf'}, h('div', {class: 'bays'}, bays, unlit(5, (k, n) => k < (n - bays.length % n) % n)));
// two dark rows while the prices load
export const darkShelf = () => [h('p', {class: 'count mut', role: 'status'}, 'Loading prices…'), h('div', {class: 'shelf'}, h('div', {class: 'bays'}, unlit(12, (k, n) => k < 2 * n)))];
export const compareWords = g => [g.total > 1 ? `Compare ${g.total} shops` : 'See 1 shop', h('span', {class: 'hide'}, ` for ${g.name}, ${g.lang}`)];

// ---------- above a shelf ----------
// One button for everything and one for each kind, with a real product over its name. `make` makes them: buttons in the browser, and links in the page
// Cloudflare sends. The photos come from faces() in data.js.
export const kinds = (photos, make) => h('div', {class: 'types', role: 'group', 'aria-label': 'Kind of product'}, ['', ...Object.keys(GROUPS)].map(k => make(k, face(photos?.[k]), h('span', null, k ? GROUPS[k].label : 'Everything'))));
export const field = (label, control, wide) => h('label', {class: wide && 'wide'}, h('span', null, label), control);
export const SORTS = [['shops', 'Most shops first'], ['new', 'Just restocked'], ['low', 'Cheapest first'], ['high', 'Dearest first']];
// The filters need a script. The page Cloudflare sends only keeps their place, so nothing moves when they arrive. `f` is what the page is about.
export function filterSpace(f) {
  const cell = (label, value, cls = 'pick') => field(label, h('span', {class: 'in ' + cls}, value), cls === 'wide'), chip = (label, on) => h('span', {class: 'chip', 'aria-pressed': String(on)}, label), about = [f.type, f.set, f.store].filter(Boolean);
  return h('div', {class: 'space', 'aria-hidden': 'true'}, h('div', {class: 'strip'}, cell('Search', 'Product, set or type', 'wide'), cell('Product type', f.type || 'All product types'), cell('Set', f.set || 'All sets'), cell('Shop', f.store || 'All shops'), cell('Sort', SORTS[0][1]), cell('Highest price', 'Max $', '')),
    h('div', {class: 'pills'}, h('div', null, ['All languages', ...LANGS].map((l, n) => chip(l, !n))), h('div', null, Object.entries(STOCK).map(([s, label]) => chip(label, f.stock.includes(s)))), h('span', {class: 'link'}, 'Clear all filters'),
      about.length > 0 && h('div', null, about.map(label => h('span', {class: 'chip act'}, label, cross())))));
}

// ---------- shops in a list, on the product's page and in Compare ----------
// `bookmark` and `report` make the buttons to watch and to report one shop's listing
function shopRow(g, i, {bookmark, report}) {
  const last = i.title.lastIndexOf(' ') + 1, keep = report && i.title.length - last < 16; // the flag stays beside the last word, never alone on a line
  return h('li', null, h('div', null, h('h4', null, i.store), h('span', {class: 'own'}, keep ? [i.title.slice(0, last), h('span', {class: 'stk'}, i.title.slice(last), report(i))] : [i.title, report && report(i)]),
      i.late && lateNote(), isCheapest(g, i) && h('span', {class: 'dn'}, 'Cheapest')),
    price(i.price), h('div', {class: 'acts'}, bookmark && bookmark(i), shopLink(i)));
}
export const shopRows = (g, {s, items}, tools = {}) => [h('h3', {class: 'part'}, partTitle({s, items})), h('ul', {class: 'shop-list'}, items.map(i => shopRow(g, i, tools)))];

// ---------- the product page ----------
// `hist` is history.json's prices, `at` the time of the last check, and `checked` the words for it.
// `still` is the page Cloudflare sends: nothing in it needs a script. The rest is only in the browser:
// `share` is the Share button, `watch` the one for every shop, `watching` says when it's on, and `bookmark` and `report` make the buttons to watch
// and to report one shop's listing. `open` remembers which lists they've opened, so new prices don't close them. `release` is when it comes out, if we know.
// The parts are in the order one column shows them: arrange() in app.js has the other.
export function productView(g, {hist = [], at = Date.now() / 1000, checked, notice, share, watch, watching, bookmark, report, alert, open = {}, release = g.release, still}) {
  const best = g.items[0], change = weekChange(g, hist), good = !still && goodPrice(g, hist), usual = typical(g);
  const where = bestAt(g) || (g.total > 1 ? `Sold out at ${every(g)} shops.` + (best.price < Infinity ? ` Lowest last price, at ${best.store}` : '')
    : best.price < Infinity ? `Sold out. Last price at ${best.store}` : `Sold out at ${best.store}`);
  const fact = (k, v, href) => v && h('div', null, h('dt', {class: 'mut'}, k), h('dd', null, href ? h('a', {href}, v) : v));
  return [
    h('div', {class: 'item'},
      h('div', {class: 'pic'}, picture(g, 'l'), share),
      h('div', {class: 'info col g24'},
        h('div', {class: 'head col g24'}, h('div', {class: 'col g8'}, h('p', {class: 'mut'}, [g.type, g.set, g.lang].filter(Boolean).join(' · ')), h('h1', {tabindex: -1}, g.name),
            release && !isOut(release) && h('p', null, 'Comes out on ', dateOf(release), `. ${countdown(release)}.`)),
          h('div', {class: 'row sp'}, h('div', null, h('div', {class: 'pr big'}, amount(best.price)), h('p', {class: 'mut'}, where), best.late && lateNote()),
            change && h('div', {class: 'chg'}, change.percent ? h('div', {class: change.percent < 0 ? 'dn' : 'up'}, `${change.percent < 0 ? '▼' : '▲'} ${Math.abs(change.percent)}%`) : null,
              h('div', {class: 'mut sm'}, change.percent ? `since last week, was ${money(change.was)}` : 'About the same as last week')))),
        notice,
        watch ? h('div', {class: 'two'}, shopLink(best, true), watch) : shopLink(best, true),
        (usual || good) && h('div', {class: 'usual col'}, usual && typicalPrice(usual, best), good && goodBar(good))),
      compareShops(g, {checked, watching, bookmark, report, open, still}),
      alert,
      historyPanel(g, g.days || hist, today(at * 1000), {open, still}),
      h('div', {class: 'panel det'}, h('h2', null, 'Details'), h('dl', null, fact('Set', g.set, g.set && '/set/' + slug(g.set)), fact('Type', g.type, PLURAL[g.type] && '/type/' + slug(PLURAL[g.type])), fact('Language', g.lang), fact('Release date', release && dateOf(release), '/releases'), fact('Sold by', plural(g.total, 'shop'))))),
    secondHand('Compare second-hand listings for this item.', ['pokemon', g.lang !== 'English' && !g.name.includes(g.lang) && g.lang, g.name].filter(Boolean).join(' ')),
  ];
}

// Every shop's listing. Sold out ones fold away when others can be bought, and one column shows the first five until someone asks for the rest.
const FIRST = 5;
function compareShops(g, {checked, watching, bookmark, report, open, still}) {
  const all = parts(g), sold = all.length > 1 && all.at(-1).s === 'sold' && all.pop();
  let n = 0;
  const row = (i, rest) => h('tr', {role: 'row', class: rest && 'rest'},
    h('th', {scope: 'row', role: 'rowheader'}, i.store, h('span', {class: 'own'}, i.title), i.late && lateNote()),
    h('td', {role: 'cell', class: 'stk'}, status(i.status), report && report(i)),
    h('td', {role: 'cell', class: 'r cost'}, h('strong', {class: 'pr'}, amount(i.price)), isCheapest(g, i) && h('div', {class: 'dn'}, 'Cheapest')),
    h('td', {role: 'cell', class: 'r go'}, h('div', {class: 'acts'}, bookmark && bookmark(i), shopLink(i))));
  // roles are spelled out because phones show each row as a block, which makes browsers drop the table meaning
  const table = (label, cls, bodies) => h('table', {class: 'tb ' + cls, role: 'table', 'aria-label': label},
    h('thead', {role: 'rowgroup'}, h('tr', {role: 'row'}, ['Shop', 'Stock', 'Price', 'Shop link'].map((t, n) => h('th', {scope: 'col', role: 'columnheader', class: n > 1 ? 'r' : null}, t)))), bodies);
  const lines = all.flatMap(p => p.items), count = shops(lines), more = lines.length > FIRST;
  const list = table('Compare shops', !more || open.all ? '' : still ? 'still' : 'five', all.map(p => h('tbody', {role: 'rowgroup', class: n >= FIRST && 'rest'},
    h('tr', {role: 'row', class: 'part'}, h('th', {scope: 'rowgroup', role: 'rowheader', colspan: 4}, h('div', null, partTitle(p)))), p.items.map(i => row(i, ++n > FIRST)))));
  const button = more && !open.all && !still && h('button', {class: 'b q more', type: 'button', onclick: () => {
    open.all = true;
    list.classList.remove('five');
    button.remove();
    list.querySelector('tr.rest .acts>*').focus({preventScroll: true}); // the button they pressed has gone, so go on from the first new shop
  }}, `Show all ${count === lines.length ? `${count} shops` : `${lines.length} listings`}`);
  return h('section', {class: 'panel comp'}, h('div', {class: 'row sp'}, h('div', {class: 'row'}, h('h2', null, 'Compare shops'), watching), h('p', {class: 'mut sm'}, checked('Prices '))), list, button,
    // a shop can have one listing sold out and another in stock, and then it isn't a sold-out shop
    sold && h('details', {class: 'sold', open: open.sold ? '' : null, ontoggle: e => { open.sold = e.target.open; }},
      h('summary', null, h('span', null, h('span', {class: 'shut'}, 'Show'), h('span', {class: 'opened'}, 'Hide'),
        ` ${sold.items.some(i => lines.some(l => l.store === i.store)) ? plural(sold.items.length, 'sold-out listing') : plural(shops(sold.items), 'sold-out shop')}`)),
      h('p', {class: 'mut sm'}, 'These are the last prices we saw.'), table('Sold-out shops', '', h('tbody', {role: 'rowgroup'}, sold.items.map(i => row(i))))),
    report && h('p', {class: 'mut sm tell'}, flag(), 'Is one of these a different product? Tap its flag to tell us.'));
}

// how the cheapest compares with what most shops charge
function typicalPrice({price, shops: n}, best) {
  const less = Math.round((price - best.price) * 100) / 100, percent = Math.round(less / price * 100);
  return h('div', {class: 'col g8'}, h('div', {class: 'row sp'}, h('span', null, 'Typical price'), h('strong', {class: 'pr'}, money(price))),
    h('p', {class: 'mut sm'}, less > 0 ? ['The cheapest is ', h('span', {class: 'dn'}, `${money(less)}${percent ? ` (${percent}%)` : ''} less`), '. '] : 'The cheapest is the same. ', `Typical is the middle price at the ${n} shops with it in stock.`));
}

function goodBar({days, low, high, now}) {
  const dot = h('span'), at = (now - low) / (high - low);
  dot.style.left = at * 100 + '%';
  const verdict = at === 0 ? `Lowest in ${days} days` : at < 1 / 3 ? 'Near the low' : at > 2 / 3 ? 'Near the high' : 'In the middle';
  return h('div', {class: 'col g8'}, h('div', {class: 'track', 'aria-hidden': 'true'}, dot),
    h('div', {class: 'row sp sm num ends'}, h('span', {class: 'mut'}, `${days}-day low ${money(low)}`), h('strong', null, verdict), h('span', {class: 'mut'}, `High ${money(high)}`)));
}
