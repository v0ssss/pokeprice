// Parts of a page that are the same in the browser and in the page Cloudflare sends first. cloudflare/html.mjs runs them there,
// so nothing in here may look at the browser: no window, no location, no waiting. Shop titles only ever go in as text.
import {STOCK, PLURAL, LANGS, shops, slug, today, weekChange, goodPrice, typical, newFilters, browseLink} from './data.js';
import {h, money, amount, plural, productLink, status, picture, shopLink, flag} from './ui.js';
import {historyPanel} from './chart.js';

// ---------- what a page is called, in the tab, in search results and in shared links ----------
export const named = g => g.name + (g.lang && g.lang !== LANGS[0] && !g.name.includes(g.lang) ? ` (${g.lang})` : '');
export function productHead(g) {
  const best = g.items[0], now = best.status === 'in' ? `${money(best.price)} at ${best.store} is the ${g.total > 1 ? 'cheapest in stock' : 'price in stock'}.` : best.status === 'preorder' ? `On pre-order at ${best.store} for ${money(best.price)}.`
    : best.status === 'listed' ? `Listed at ${best.store} for ${money(best.price)}.` : 'Sold out at every shop we check.';
  return {title: `${named(g)} price in Australia${g.total > 1 ? `: compare ${g.total} shops` : ''} | PokePrice`,
    description: `${now} ${g.total > 1 ? `Compare prices and stock for ${named(g)} at ${g.total} Australian shops.` : `See the price and stock for ${named(g)} in Australia.`}`};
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

// ---------- a product in a list. `corner` is the watch button and `button` the way to compare ----------
export function tile(g, best, {level = 'h2', from, extra, corner, button} = {}) {
  return h('article', {class: 'tile'}, picture(g), corner,
    h('a', {class: 'nm', href: productLink(g)}, h(level, null, g.name), h('span', {class: 'mut sm'}, g.lang)),
    h('div', {class: 'end'}, h('div', {class: 'mut sm'}, from || (g.total > 1 ? 'Best price, ' : 'At ') + best.store),
      h('div', {class: 'pr'}, amount(best.price)), extra || status(best.status)), button);
}
export const compareWords = g => [g.total > 1 ? `Compare ${g.total} shops` : 'See 1 shop', h('span', {class: 'hide'}, ` for ${g.name}, ${g.lang}`)];

// ---------- the product page ----------
// `hist` is history.json's prices, `at` the time of the last check, and `checked` the words for it.
// `still` is the page Cloudflare sends: nothing in it needs a script. The rest is only in the browser:
// `watch` is the button for every shop, `watching` says when it's on, and `bookmark` and `report` make the buttons to watch and to report one
// shop's listing. `open` remembers which lists they've opened, so new prices don't close them. The parts are in the order one column shows them: arrange() in app.js has the other.
export function productView(g, {hist = [], at = Date.now() / 1000, checked, notice, watch, watching, bookmark, report, alert, open = {}, still}) {
  const best = g.items[0], change = weekChange(g, hist), good = !still && goodPrice(g, hist), usual = typical(g);
  const where = {in: `${g.total > 1 ? 'Cheapest in stock, at' : 'In stock at'} ${best.store}`, listed: `Check stock with ${best.store}`, preorder: `Pre-order at ${best.store}`,
    sold: g.total > 1 ? `Sold out at ${g.total === 2 ? 'both' : `all ${g.total}`} shops.` + (best.price < Infinity ? ` Lowest last price, at ${best.store}` : '')
      : best.price < Infinity ? `Sold out. Last price at ${best.store}` : `Sold out at ${best.store}`}[best.status];
  const fact = (k, v, href) => v && h('div', null, h('dt', {class: 'mut'}, k), h('dd', null, href ? h('a', {href}, v) : v));
  return [
    h('div', {class: 'item'},
      h('div', {class: 'pic'}, picture(g, 'l')),
      h('div', {class: 'info col g24'},
        h('div', {class: 'head col g24'}, h('div', {class: 'col g8'}, h('p', {class: 'mut'}, [g.type, g.set, g.lang].filter(Boolean).join(' · ')), h('h1', {tabindex: -1}, g.name)),
          h('div', {class: 'row sp'}, h('div', null, h('div', {class: 'pr big'}, amount(best.price)), h('p', {class: 'mut'}, where), best.late && lateNote()),
            change && h('div', {class: 'chg'}, change.percent ? h('div', {class: change.percent < 0 ? 'dn' : 'up'}, `${change.percent < 0 ? '▼' : '▲'} ${Math.abs(change.percent)}%`) : null,
              h('div', {class: 'mut sm'}, change.percent ? `since last week, was ${money(change.was)}` : 'About the same as last week')))),
        notice,
        watch ? h('div', {class: 'two'}, shopLink(best, true), watch) : shopLink(best, true),
        (usual || good) && h('div', {class: 'usual col'}, usual && typicalPrice(usual, best), good && goodBar(good))),
      compareShops(g, {checked, watching, bookmark, report, open, still}),
      alert,
      historyPanel(g, g.days || hist, today(at * 1000), {open, still}),
      h('div', {class: 'panel det'}, h('h2', null, 'Details'), h('dl', null, fact('Set', g.set, g.set && '/set/' + slug(g.set)), fact('Type', g.type, PLURAL[g.type] && '/type/' + slug(PLURAL[g.type])), fact('Language', g.lang), fact('Sold by', plural(g.total, 'shop'))))),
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
