// The page Cloudflare sends first for every address that isn't a file. Prices and shops are already in it, so it can be read without
// JavaScript, by search engines, and by the apps that show a preview of a link. Then docs/app.js takes over.
// `shell` is docs/index.html as build.mjs published it. `read` gives one of the small files split.mjs made, as text, or null if there's no such file.
import {html, esc} from './html.mjs'; // must come first: the site's display code needs it
import {h, money, plural, productLink} from '../docs/ui.js';
import {fromFile, typeOf, slug, newFilters, readFilters, writeFilters, groupOf, shops, GROUPS, PLURAL} from '../docs/data.js';
import {BROWSE, named, productView, productHead, listHead, pictureWords, pictureLink, pictureAlt, bay, shelf, darkShelf, kinds, filterSpace, compareWords, preNote, shopsView, shopPanel, SHOPS, setView, releasesView, RELEASES} from '../docs/views.js';
import {weeklyView, weeklyHead} from '../docs/price-report.js';
import {aboutView, ABOUT} from '../docs/about.js';
import {OPEN, SETS, pegs} from '../docs/pack-parts.js';

const SITE = 'https://pokeprice.org', MANY = 5; // the same as in split.mjs: search engines are asked to list a product once this many shops sell it
// the pages docs/app.js draws by itself. Search engines are asked to leave out the private ones
export const APP = {privacy: {title: 'Privacy policy | PokePrice', description: 'What PokePrice keeps about you, who else sees it, how long it stays, and how to see it or delete it.'},
  terms: {title: 'Terms of use | PokePrice', description: 'The rules for using PokePrice, where its prices come from, and what it can and can’t promise about prices, stock and alerts.'}};
export const PRIVATE = {login: 'Log in', register: 'Create account', reset: 'Reset your password', 'new-password': 'Choose a new password', confirm: 'Confirm your email', unsubscribe: 'Unsubscribe',
  dashboard: 'Dashboard', watchlist: 'Watchlist', alerts: 'Alerts and emails', settings: 'Settings', product: 'Product', 'my-visits': 'Visitor counts'};
const WAITS = ['dashboard', 'watchlist', 'alerts', 'product']; // these need the prices as well

const swap = (page, name, text) => { // the parts between <!-- name --> and <!-- /name --> in docs/index.html
  const from = page.indexOf(`<!-- ${name} -->`), to = page.indexOf(`<!-- /${name} -->`);
  if (from < 0 || to < from) throw new Error(`docs/index.html has no ${name} part`);
  return page.slice(0, from) + text + page.slice(to + name.length + 10);
};
const PICTURE = {src: '/share.png', alt: 'PokePrice: compare Pokémon TCG prices across Australian shops'}; // what a shared link shows, unless it's for a product
const head = ({title, description = 'Compare sealed Pokémon TCG prices and stock across Australian shops.', path, index, picture = PICTURE, facts = []}) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${esc(path)}">
<meta property="og:title" content="${esc(title.replace(' | PokePrice', ''))}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${esc(path)}">
<meta property="og:image" content="${SITE}${esc(picture.src)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(picture.alt)}">${index ? '' : '\n<meta name="robots" content="noindex">'}${facts.filter(Boolean).map(f => `\n<script type="application/ld+json">${safe({'@context': 'https://schema.org', ...f})}</script>`).join('')}`;
// Text for a script that holds facts and never runs. Nothing a shop wrote can end it early.
const safe = what => (typeof what === 'string' ? what : JSON.stringify(what)).replace(/</g, '\\u003c');
// What search engines are told about a product: its prices, from the shops that have it in stock, or on pre-order if none do. A shop we couldn't check last
// time doesn't count. With no price anyone can pay, it says nothing.
function productFacts(g) {
  const now = status => g.items.filter(i => i.status === status && i.price < Infinity && !i.late), stock = now('in'), list = stock.length ? stock : now('preorder'), prices = list.map(i => i.price), photo = g.image?.replace(/#.*/, '');
  return list.length > 0 && {'@type': 'Product', name: named(g), url: SITE + productLink(g), ...(photo ? {image: photo} : {}), category: g.type, brand: {'@type': 'Brand', name: 'Pokémon'},
    offers: {'@type': 'AggregateOffer', priceCurrency: 'AUD', lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: shops(list), availability: `https://schema.org/${stock.length ? 'InStock' : 'PreOrder'}`}};
}
// the way to a page from Home. The last one is the page itself
const trail = (...steps) => ({'@type': 'BreadcrumbList', itemListElement: [['PokePrice', '/'], ...steps].map(([name, path], n) => ({'@type': 'ListItem', position: n + 1, name, ...(path ? {item: SITE + path} : {})}))});
// Someone reading without JavaScript sees when the prices were read. app.js changes it to "checked 5 minutes ago".
const sydney = (seconds, how) => new Date(seconds * 1000).toLocaleString('en-AU', {timeZone: 'Australia/Sydney', ...how});
const clock = seconds => `${sydney(seconds, {hour: 'numeric', minute: '2-digit'})} on ${sydney(seconds, {day: 'numeric', month: 'long', year: 'numeric'})} (Sydney time)`;
// when the older prices of a shop we couldn't check are from: the time, or the day if that was another one
const lately = at => { const date = s => sydney(s, {day: 'numeric', month: 'long'}), today = date(at); return seconds => date(seconds) === today ? sydney(seconds, {hour: 'numeric', minute: '2-digit'}) : date(seconds); };
const checked = usual => (before = '', seconds = usual) => h('time', {datetime: new Date(seconds * 1000).toISOString()}, `${before}checked at ${clock(seconds)}`);
// The first price and date take far longer to write than the rest. Write one of each while starting up, before anyone is waiting.
money(1); plural(1, 'shop'); checked(0)();

// `links` are for files only this page has, or needs early. They go after the site's own. Most photos come from one place, so a page with any meets it early.
function build(shell, about, parts, data = '') {
  const inside = html(parts), links = [...(about.links || []), inside.includes('https://cdn.shopify.com/') && '<link rel="preconnect" href="https://cdn.shopify.com">'].filter(Boolean);
  return swap(swap(shell.replace('</head>', () => links.map(l => l + '\n').join('') + '</head>'), 'head', head(about)), 'main', `<main class="w" id="main" tabindex="-1" data-first="${esc(about.path)}">${inside}</main>${data}`);
}
const early = name => `<link rel="preload" href="/prices/${name}" as="fetch" crossorigin>`;
const loading = () => h('div', null, darkShelf());
// app.js reads the same file from the page, so it doesn't have to ask for it again. Text in a script like this never runs.
const kept = text => `<script type="application/json" id="first">${safe(text)}</script>`;
// The top of Browse, laid out like the finished page. The buttons for each kind are links here, to the page about its main type.
const top = (title, f, faces, ...more) => [h('h1', {tabindex: -1}, title), ...more, kinds(faces, (k, ...inside) => h('a', {class: [k && 'type-' + k, k === (f.type ? groupOf(f.type) : '') && 'on'].filter(Boolean).join(' '), href: k ? '/type/' + slug(PLURAL[GROUPS[k].types[0]]) : '/browse'}, inside)), filterSpace(f), h('h2', {class: 'hide'}, 'Products')];
const missing = (heading, text) => [h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, heading), h('p', {class: 'mut'}, text), h('div', null, h('a', {class: 'b', href: '/browse'}, 'Browse all products')))];

// the first products of a list. In the browser each has a button to compare shops, and here that's a link
const firstOnes = (products, count, here) => [shelf(products.map(g => bay(g, {...g.best, price: g.best.price ?? Infinity}, {from: here ? 'At ' + g.best.store : '', button: h('a', {class: 'b q', href: productLink(g)}, compareWords(g))}))), count > products.length && h('p', {class: 'mut'}, `These are the first ${products.length}.`)];

// Gives {status, page} or {to: another address}. `about` says who runs the site, and where to write.
export async function answer(path, search, {shell, read, about: {RUN_BY: by, CONTACT: contact, FILES = {}} = {}}) {
  const [first, name, ...more] = path.slice(1).split('/'), tidy = /^[a-z0-9-]{1,120}$/.test(name || '');
  const nothing = (heading = 'We can’t find that page', text = 'The link may be incomplete.') => ({status: 404, page: build(shell, {title: 'Page not found | PokePrice', path: '/browse'}, missing(heading, text))});
  if (more.length) return nothing();

  if (first === 'product' && name) {
    const text = tidy && await read(`product/${name}.json`);
    if (!text) return nothing('We can’t find that product', 'No shop we check lists it any more, or the link is incomplete.');
    const g = JSON.parse(text);
    if (g.to) return {to: '/product/' + g.to};
    const words = pictureWords(fromFile(g), g.checked);
    return {status: 200, page: build(shell, {...productHead(g), path: productLink(g), index: g.total >= MANY, picture: {src: pictureLink(g, words), alt: pictureAlt(words)}, facts: [productFacts(g), trail(PLURAL[g.type] ? [PLURAL[g.type], '/type/' + slug(PLURAL[g.type])] : ['Browse', '/browse'], [named(g)])]}, productView(g, {hist: g.history, at: g.checked, checked: checked(g.checked), still: true}), kept(text))};
  }

  if (['set', 'type', 'shop'].includes(first) && name) {
    const text = tidy && await read(`${first}/${name}.json`);
    if (!text) return nothing();
    const {name: about, checked: at, count, pre, products, shop, release, facts, faces} = JSON.parse(text), info = listHead(first, first === 'type' ? typeOf[name] : about), words = {...info, path, index: first !== 'shop', facts: [trail(first === 'shop' ? ['Shops', '/shops'] : ['Browse', '/browse'], [info.name])]};
    const list = firstOnes(products, count, first === 'shop');
    if (first === 'set') return {status: 200, page: build(shell, words, setView({set: about, release, list: products, count, pre, facts}, {checked: checked(at), shelf: list, still: true}), kept(text))};
    const f = {...newFilters(), [first === 'shop' ? 'store' : first]: first === 'type' ? typeOf[name] : about}, panel = shop && shopPanel(shop, {checked: checked(at), when: lately(at)});
    return {status: 200, page: build(shell, words, h('div', {class: 'browse'}, top(info.name, f, faces, panel && h('div', null, panel)),
      h('p', {class: 'count'}, h('strong', null, plural(count, 'product')), ' ', h('span', {class: 'mut'}, checked(at)())), pre > 0 && h('div', {class: 'instead'}, preNote(pre, count)), list), kept(text))};
  }

  if (first === 'shops' && !name) { // app.js makes this list for itself while there's no file, before the first check with a new split.mjs
    const text = await read('shops.json'), {checked: at, shops} = text ? JSON.parse(text) : {};
    return {status: 200, page: build(shell, {...SHOPS, path: '/shops', index: true}, shops ? shopsView(shops, {checked: checked(at), when: lately(at)}) : [loading()], text ? kept(text) : '')};
  }

  if (first === 'releases' && !name) { // the same goes for this one
    const text = await read('releases.json'), {checked: at, releases} = text ? JSON.parse(text) : {};
    return {status: 200, page: build(shell, {...RELEASES, path: '/releases', index: true}, releases ? releasesView(releases, {checked: checked(at)}) : [loading()], text ? kept(text) : '')};
  }

  if (first === 'open' && !name) { // the top of it. Opening anything needs a script, so until then each pack leads to its set. The first set of a series has no page of its own
    const prices = set => ['Mega Evolution', 'Scarlet & Violet'].includes(set) ? '/browse?' + new URLSearchParams({q: set}) : '/set/' + slug(set);
    return {status: 200, page: build(shell, {...OPEN, path: '/open', index: true, links: [`<link rel="stylesheet" href="${FILES['open.css'] || '/open.css'}">`, ...(FILES['open.js'] || []).map(path => `<link rel="modulepreload" href="${path}">`), early('open.json')]}, h('div', {class: 'wide open'}, pegs(SETS, (s, inside) => h('a', {class: 'peg', href: prices(s)}, inside)).box,
      h('section', {class: 'table'}, h('div', {class: 'table-in'}, h('div', {class: 'mat'}, h('div', {class: 'stage'}, h('p', {role: 'status', class: 'js'}, 'Getting the packs…'), h('noscript', null, h('p', null, 'Opening packs needs JavaScript. Each set’s name leads to its prices.'))))))))};
  }

  if (first === 'price-report') { // the newest one, or the one from a Sunday
    const text = !name || /^\d{4}-\d\d-\d\d$/.test(name) ? await read(name ? `price-report/${name}.json` : 'price-report.json') : null, d = JSON.parse(text || '{}');
    if (name && !text) return nothing('We can’t find that report', 'There wasn’t one that day, or the link is incomplete.');
    return {status: 200, page: build(shell, {...weeklyHead(d, name), path, index: Boolean(d.date)}, weeklyView(d, {still: true}), text ? kept(text) : '')};
  }

  if (first === 'browse' && !name) {
    const text = await read('browse.json'), {types = [], sets = [], checked: at, faces, count, pre, products} = text ? JSON.parse(text) : {}, asked = writeFilters(readFilters(new URLSearchParams(search)));
    const links = (title, list) => list.length > 0 && h('section', {class: 'col'}, h('h2', null, title), h('div', {class: 'row g8'}, list.map(([label, href, n]) => h('a', {class: 'chip', href}, `${label} (${n})`))));
    // Without JavaScript, these links lead to every set and type. A search or a filter needs every product, so app.js draws that list.
    const whole = !asked && products, more = h('noscript', null, h('div', {class: 'col g24'}, !whole && at && h('p', {class: 'mut'}, checked(at)('Prices ')), links('Product types', types), links('Sets', sets)));
    return {status: 200, page: build(shell, {...BROWSE, path: '/browse', index: !search, links: [!whole && early('search.json.gz')]}, h('div', {class: 'browse'}, top('All products', newFilters(), faces),
      whole ? [h('p', {class: 'count'}, h('strong', null, plural(count, 'product')), ' ', h('span', {class: 'mut'}, checked(at)())), pre > 0 && h('div', {class: 'instead'}, preNote(pre, count)), firstOnes(products, count), more] : [more, h('div', {class: 'dark'}, darkShelf())]), whole ? kept(text) : '')};
  }

  if (first === 'about' && !name) return {status: 200, page: build(shell, {...ABOUT, path: '/about', index: true}, aboutView({by, contact, still: true}))};

  if (!name && Object.hasOwn({...APP, ...PRIVATE}, first)) {
    return {status: 200, page: build(shell, {...(APP[first] || {title: `${PRIVATE[first]}, PokePrice`}), path: '/' + first, index: first in APP}, [WAITS.includes(first) ? loading() : h('p', {class: 'mut', role: 'status'}, 'Loading…'), h('noscript', null, h('p', null, 'This page needs JavaScript.'))])};
  }
  return nothing();
}

// What a product's picture says and its address, {to: another product's}, or null if there's no such product.
export async function pictured(name, read) {
  const g = JSON.parse(await read(`product/${name}.json`));
  if (!g || g.to) return g && {to: `/picture/${g.to}.png`};
  const words = pictureWords(fromFile(g), g.checked);
  return {words, link: pictureLink(g, words)};
}

// If the prices can't be read, the page still opens and app.js tries for itself. The status asks search engines to come back.
export const unavailable = (shell, path) => ({status: 503, page: build(shell, {title: 'PokePrice', path}, [loading()])});
