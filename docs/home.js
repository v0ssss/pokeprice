// Home. build.mjs puts homePage() in the page as sent, so its top shows before any prices arrive, and nothing in this file may look at the browser.
import {PLURAL, groupOf, shops, slug, dayOf, today, isOut, typical, inStock, newFilters, browseLink, releaseOf, releaseList, picks, packBuys, newestSets, justIn, drops} from './data.js';
import {bestBuy} from './packs.js';
import {h, put, slider, money, price, plural, day, ago, productLink, photo, picture, shopLink} from './ui.js';
import {tile, named, dateOf, releaseLink} from './views.js';

const FIND = ['Booster Box', 'Elite Trainer Box', 'Tin', 'Booster Bundle']; // links under the search box
const head = (title, ...more) => h('div', {class: 'band section-head'}, h('h2', null, title), ...more);
const month = d => new Date(d * 864e5).toLocaleDateString('en-AU', {month: 'short', year: 'numeric', timeZone: 'UTC'});

// `search` is the search box. The page as sent only keeps its place. `fill` adds the prices, and can be used again when there are new ones. The search box
// and the budget slider stay where they are the whole time, because someone may be using them.
export function homePage(search) {
  const many = h('span'), more = h('div'), tiles = h('div', null, blank()), plan = search && budget(), rest = h('div');
  const deal = h('div', {class: 'cover-deal'}, h('p', {class: 'js', role: 'status'}, 'Loading prices…')), links = h('ul', {class: 'short'});
  const box = h('div', {class: 'wide home'}, h('section', {class: 'cover band'},
    h('div', {class: 'cover-text'}, h('h1', {tabindex: -1}, 'Who’s got it cheapest today?'), h('p', null, 'Compare Pokémon TCG prices across ', many, 'Australian shops.'), more,
      search || [h('div', {class: 'find hold', 'aria-hidden': 'true'}), h('noscript', null, h('p', null, 'Searching needs JavaScript. Without it, you can still open ', h('a', {href: '/browse'}, 'every product type and set'), '.'))], links), deal), tiles, plan?.box, rest);
  const link = (label, href, cls) => h('li', {class: cls}, h('a', {href}, label)), find = FIND.map(type => link(PLURAL[type], browseLink({...newFilters(), type})));
  put(links, find);
  return {box, fill(d, {dashboard, notice, ...tools}) {
    const count = shops([...d.groups.values()].filter(g => g.kind === 'sealed').flatMap(g => g.items));
    put(many, `${count.toLocaleString('en-AU')} `);
    put(more, notice);
    put(links, find, dashboard && link('Your dashboard', '/dashboard', 'only')); // the header has it when there's room
    put(deal, d.deal && dealView(d.deal));
    put(tiles, popular(d, tools));
    plan?.fill(packBuys(d.groups));
    put(rest, sections(d, tools));
  }};
}
// Today's deal. The photo and the name open the product, and the button goes to the shop.
function dealView({g, under, url}) {
  const best = g.items[0], less = under && typical(g)?.price - best.price;
  return [h('div', {class: 'cover-pic'}, photo(g, 'l')), h('div', {class: 'cover-words'}, h('h2', null, h('a', {href: productLink(g)}, named(g))), h('p', {class: 'cover-price' + (best.price >= 1000 ? ' long' : '')}, price(best.price)),
    h('p', null, `In stock at ${best.store}. ${less > 0 ? `That’s ${money(less)} under the typical price.` : `The cheapest of ${plural(shops(g.items.filter(i => i.status === 'in')), 'shop')} with it in stock.`}`)), url && shopLink({...best, url}, true)];
}
// the shape of the tiles, until they're here
const blank = () => h('div', {class: 'mosaic js', 'aria-hidden': 'true'}, ['tile-xl deep', 'type-box', 'type-bundle', 'type-pack', 'type-etb', 'type-collection tile-wide', 'type-etb', 'type-box'].map(c => h('div', {class: 'tile ' + c})));

// `corner` makes the button to watch a product
function popular({data, groups}, {corner}) {
  const best = picks(groups, data.sets);
  return best.length > 0 && h('section', null, h('h2', {class: 'hide'}, 'Popular products'), h('div', {class: 'mosaic'}, mosaic(best, data.releases, corner)));
}
// `checked` says when prices were checked, and `pitch` is for people without an account
function sections({data, groups, past}, {corner, checked, pitch}) {
  const sets = newestSets(data, groups), soon = releaseList(data, groups, r => !isOut(r)).slice(0, 4), fresh = justIn(groups), down = drops(groups, past);
  return [down.length > 0 && h('section', {class: 'edge'}, head('Biggest price drops this week'), h('div', {class: 'mosaic'}, down.map(({g, change}) => tile(g, inStock(g), {corner: corner(g), extra: h('p', null, h('strong', null, `▼ ${-change.percent}%`), `, was ${money(change.was)}`)})))),
    fresh.length > 2 && h('section', {class: 'edge'}, head('Just in stock', h('p', {class: 'mut'}, checked('Prices '))),
      h('ul', {class: 'restock'}, fresh.map(({g, i}) => h('li', null, h('a', {href: productLink(g)}, h('strong', null, named(g)), h('span', null, `${i.store}, ${ago(i.changed)}`), price(i.price)))))),
    sets.length > 2 && h('section', {class: 'edge'}, head('Newest sets', h('a', {class: 'see', href: '/browse'}, 'Browse all products')), h('ul', {class: 'band set-index'}, sets.map(setRow))),
    soon.length > 0 && h('section', {class: 'edge soon'}, head('Coming out soon', h('div', {class: 'row'}, h('a', {class: 'see', href: '/browse?stock=preorder'}, 'See all pre-orders'), h('a', {class: 'see', href: '/releases'}, 'Release calendar'))),
      h('div', {class: `mosaic of-${soon.length}`}, soon.map(comingTile))),
    pitch && h('section', {class: 'band pitch'}, h('div', null, h('h2', null, 'Get an email when it drops'), h('p', null, 'A free account saves your watchlist and emails you when a price drops or something is back in stock.')),
      h('div', {class: 'row'}, h('a', {class: 'b ink', href: '/register'}, 'Create free account'), h('a', {class: 'b q', href: '/login'}, 'Log in')))];
}
// Eight fill three rows of four, or five rows of two on a phone: the newest set's is twice as big, and a wide one starts the last row. Collections come
// in the widest boxes, so it's one of those if it can be.
function mosaic(list, releases, corner) {
  const one = (g, cls, extra) => tile(g, g.items[0], {corner: corner(g), cls, extra}), [first, ...others] = list;
  if (list.length < 8) return list.map(g => one(g));
  const wide = others.find(g => groupOf(g.type) === 'collection') || others[4], small = others.filter(g => g !== wide).map(g => one(g)), out = releaseOf(releases, first);
  return [one(first, 'tile-xl deep', out && !isOut(out) && h('span', {class: 'tab'}, `Comes out ${day(dayOf(out.date))}`)), ...small.slice(0, 4), one(wide, 'tile-wide'), ...small.slice(4)];
}

// ---------- what a budget buys ----------
const COMPARED = [['Booster Pack', 'Sleeved Pack'], ['Booster Box'], ['Blister'], ['Booster Bundle'], ['Elite Trainer Box']];
// For each kind of product, the one that gives the most packs for this much money, or the cheapest one when it isn't enough for any. `buys` comes from
// packBuys() in data.js. The most packs come first.
export const budgetRows = (buys, amount) => COMPARED.map(types => buys.filter(b => types.includes(b.g.type))).filter(all => all.length).map(all => {
  const [least] = [...all].sort((a, b) => a.price - b.price);
  return bestBuy(all, amount) || {product: least, units: 0, packs: 0, total: least.price};
}).sort((a, b) => b.packs - a.packs || a.total - b.total);
function called({g, packs}, n) {
  const one = {'Booster Pack': 'single pack', 'Sleeved Pack': 'sleeved pack', 'Booster Box': 'booster box', 'Booster Bundle': 'booster bundle', 'Blister': `${packs > 2 ? 'three' : 'two'}-pack blister`}[g.type] || g.type;
  return n === 1 ? one : one + (one.endsWith('x') ? 'es' : 's');
}
export function buyRow({product, units, packs, total}) {
  const {g, pre} = product, many = called(product, units), which = g.set + (pre ? ' on pre-order' : '');
  return h('li', {class: 'type-' + groupOf(g.type)}, h('a', {href: productLink(g)}, h('strong', {class: 'display'}, packs, h('small', null, packs === 1 ? ' pack' : ' packs')),
    h('span', null, units ? `${units} ${many} of ${which}, ${money(total)} all up` : `${many[0].toUpperCase()}${many.slice(1)} start at ${money(total)}, for ${which}`),
    units > 0 && h('span', {class: 'pack-blocks', 'aria-hidden': 'true'}, Array.from({length: packs}, () => h('i')))));
}
function budget() {
  let buys = [], amount = 300;
  const sum = h('p', {class: 'sum', 'aria-hidden': 'true'}), list = h('ul'), bar = slider({id: 'budget', min: 20, max: 600, step: 10, value: amount}, to => { amount = to; show(); });
  const show = () => {
    const rows = budgetRows(buys, amount), most = rows[0]?.packs;
    put(sum, price(amount));
    put(list, rows.map(buyRow));
    bar.value = amount;
    bar.style.setProperty('--fill', `${(amount - 20) / 5.8}%`);
    bar.setAttribute('aria-valuetext', `$${amount}, ${most ? 'up to ' + plural(most, 'pack') : 'not enough for a pack'}`);
  };
  const box = h('section', {class: 'band budget', hidden: true}, h('div', {class: 'section-head'}, h('h2', null, 'What does your money get?'),
    h('p', null, 'The best English set for each kind of product, if the shop lets you buy that many. Postage is extra.')),
  h('div', {class: 'budget-grid'}, h('div', null, h('label', {for: 'budget'}, 'Your budget'), sum, bar), list));
  return {box, fill(now) { buys = now; box.hidden = !now.length; show(); }};
}

function setRow({set, shops: n, pre, face, release}) {
  const days = release && dayOf(release.date) - today(), has = [plural(n, 'shop'), h('span', {class: 'hide'}, pre ? ' with pre-orders' : ' with it in stock')];
  return h('li', null, h('a', {href: '/set/' + slug(set)}, picture(face), h('strong', {class: 'display'}, set), h('span', null, days > 0 ? [h('b', null, days === 1 ? 'tomorrow' : `in ${days} days`), ...has] : [h('b', null, has), release && month(dayOf(release.date))])));
}
// one of the next things to come out, with how many days are left
function comingTile(r, n) {
  const days = dayOf(r.date) - today();
  return h('article', {class: `tile deep tone-${n + 1}`}, h('h3', null, h('a', {href: releaseLink(r) || '/releases'}, named(r))), h('p', {class: 'days display'}, h('span', {class: 'hide'}, 'In '), days, h('small', null, days === 1 ? ' day' : ' days')),
    h('p', null, dateOf(r, true, true), r.pre ? ', ' : ', no ', h('span', {class: 'nb'}, 'pre-orders'), r.pre ? ` at ${plural(r.pre, 'shop')}` : ' yet'), h('div', {class: 'tile-pic'}, photo(r.first || r)));
}
