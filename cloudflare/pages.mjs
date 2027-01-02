// The page Cloudflare sends first for every address that isn't a file. Prices and shops are already in it, so it can be read without
// JavaScript, by search engines, and by the apps that show a preview of a link. Then docs/app.js takes over.
// `shell` is docs/index.html as build.mjs published it. `read` gives one of the small files split.mjs made, as text, or null if there's no such file.
import {html, esc} from './html.mjs'; // must come first: the site's display code needs it
import {h, money, plural, productLink} from '../docs/ui.js';
import {fromFile, typeOf, slug, newFilters, groupOf, GROUPS, PLURAL} from '../docs/data.js';
import {productView, productHead, listHead, pictureWords, pictureLink, pictureAlt, bay, shelf, darkShelf, kinds, filterSpace, compareWords, preNote, shopsView, shopPanel, SHOPS, setView, releasesView, RELEASES} from '../docs/views.js';
import {weeklyView, weeklyHead} from '../docs/price-report.js';
import {aboutView, ABOUT} from '../docs/about.js';
import {OPEN, SETS, pegs} from '../docs/pack-parts.js';

const SITE = 'https://pokeprice.org', MANY = 5; // the same as in split.mjs: search engines are asked to list a product once this many shops sell it
// the pages docs/app.js draws by itself. Search engines are asked to leave out the private ones
export const APP = {privacy: 'Privacy policy', terms: 'Terms of use'};
export const PRIVATE = {login: 'Log in', register: 'Create account', reset: 'Reset your password', 'new-password': 'Choose a new password', confirm: 'Confirm your email', unsubscribe: 'Unsubscribe',
  dashboard: 'Dashboard', watchlist: 'Watchlist', alerts: 'Alerts and emails', settings: 'Settings', product: 'Product', 'my-visits': 'Visitor counts'};
const WAITS = ['dashboard', 'watchlist', 'alerts', 'product']; // these need the prices as well

const swap = (page, name, text) => { // the parts between <!-- name --> and <!-- /name --> in docs/index.html
  const from = page.indexOf(`<!-- ${name} -->`), to = page.indexOf(`<!-- /${name} -->`);
  if (from < 0 || to < from) throw new Error(`docs/index.html has no ${name} part`);
  return page.slice(0, from) + text + page.slice(to + name.length + 10);
};
const PICTURE = {src: '/share.png', alt: 'PokePrice: compare Pokémon TCG prices across Australian shops'}; // what a shared link shows, unless it's for a product
const head = ({title, description = 'Compare sealed Pokémon TCG prices and stock across Australian shops.', path, index, picture = PICTURE}) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${esc(path)}">
<meta property="og:title" content="${esc(title.replace(' | PokePrice', ''))}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${esc(path)}">
<meta property="og:image" content="${SITE}${esc(picture.src)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(picture.alt)}">${index ? '' : '\n<meta name="robots" content="noindex">'}`;
// Someone reading without JavaScript sees when the prices were read. app.js changes it to "checked 5 minutes ago".
const sydney = (seconds, how) => new Date(seconds * 1000).toLocaleString('en-AU', {timeZone: 'Australia/Sydney', ...how});
const clock = seconds => `${sydney(seconds, {hour: 'numeric', minute: '2-digit'})} on ${sydney(seconds, {day: 'numeric', month: 'long', year: 'numeric'})} (Sydney time)`;
// when the older prices of a shop we couldn't check are from: the time, or the day if that was another one
const lately = at => { const date = s => sydney(s, {day: 'numeric', month: 'long'}), today = date(at); return seconds => date(seconds) === today ? sydney(seconds, {hour: 'numeric', minute: '2-digit'}) : date(seconds); };
const checked = usual => (before = '', seconds = usual) => h('time', {datetime: new Date(seconds * 1000).toISOString()}, `${before}checked at ${clock(seconds)}`);
// The first price and date take far longer to write than the rest. Write one of each while starting up, before anyone is waiting.
money(1); plural(1, 'shop'); checked(0)();

// `look` is a stylesheet that only this page has. It goes after the site's own
const build = (shell, about, parts, data = '') => swap(swap(about.look ? shell.replace('</head>', `<link rel="stylesheet" href="${about.look}">\n</head>`) : shell, 'head', head(about)), 'main', `<main class="w" id="main" tabindex="-1" data-first="${esc(about.path)}">${html(parts)}</main>${data}`);
const loading = () => h('div', null, darkShelf());
// app.js reads the same file from the page, so it doesn't have to ask for it again. Text in a script like this never runs.
const kept = text => `<script type="application/json" id="first">${text.replace(/</g, '\\u003c')}</script>`;
// The top of Browse, laid out like the finished page. The buttons for each kind are links here, to the page about its main type.
const top = (title, f, faces, ...more) => [h('h1', {tabindex: -1}, title), ...more, kinds(faces, (k, ...inside) => h('a', {class: [k && 'type-' + k, k === (f.type ? groupOf(f.type) : '') && 'on'].filter(Boolean).join(' '), href: k ? '/type/' + slug(PLURAL[GROUPS[k].types[0]]) : '/browse'}, inside)), filterSpace(f), h('h2', {class: 'hide'}, 'Products')];
const missing = (heading, text) => [h('div', {class: 'col'}, h('h1', {class: 'mid', tabindex: -1}, heading), h('p', {class: 'mut'}, text), h('div', null, h('a', {class: 'b', href: '/browse'}, 'Browse all products')))];

// Gives {status, page} or {to: another address}. `about` says who runs the site, and where to write.
export async function answer(path, search, {shell, read, about: {RUN_BY: by, CONTACT: contact} = {}}) {
  const [first, name, ...more] = path.slice(1).split('/'), tidy = /^[a-z0-9-]{1,120}$/.test(name || '');
  const nothing = (heading = 'We can’t find that page', text = 'The link may be incomplete.') => ({status: 404, page: build(shell, {title: 'Page not found | PokePrice', path: '/browse'}, missing(heading, text))});
  if (more.length) return nothing();

  if (first === 'product' && name) {
    const text = tidy && await read(`product/${name}.json`);
    if (!text) return nothing('We can’t find that product', 'No shop we check lists it any more, or the link is incomplete.');
    const g = JSON.parse(text);
    if (g.to) return {to: '/product/' + g.to};
    const words = pictureWords(fromFile(g), g.checked);
    return {status: 200, page: build(shell, {...productHead(g), path: productLink(g), index: g.total >= MANY, picture: {src: pictureLink(g, words), alt: pictureAlt(words)}}, productView(g, {hist: g.history, at: g.checked, checked: checked(g.checked), still: true}), kept(text))};
  }

  if (['set', 'type', 'shop'].includes(first) && name) {
    const text = tidy && await read(`${first}/${name}.json`);
    if (!text) return nothing();
    const {name: about, checked: at, count, pre, products, shop, release, facts, faces} = JSON.parse(text), info = listHead(first, first === 'type' ? typeOf[name] : about);
    const list = [shelf(products.map(g => bay(g, {...g.best, price: g.best.price ?? Infinity}, {from: first === 'shop' ? 'At ' + g.best.store : '', button: h('a', {class: 'b q', href: productLink(g)}, compareWords(g))}))), count > products.length && h('p', {class: 'mut'}, `These are the first ${products.length}.`)];
    if (first === 'set') return {status: 200, page: build(shell, {...info, path, index: true}, setView({set: about, release, list: products, count, pre, facts}, {checked: checked(at), shelf: list, still: true}))};
    const f = {...newFilters(), [first === 'shop' ? 'store' : first]: first === 'type' ? typeOf[name] : about}, panel = shop && shopPanel(shop, {checked: checked(at), when: lately(at)});
    return {status: 200, page: build(shell, {...info, path, index: first === 'type'}, h('div', {class: 'browse'}, top(info.name, f, faces, panel && h('div', null, panel)),
      h('p', {class: 'count'}, h('strong', null, plural(count, 'product')), ' ', h('span', {class: 'mut'}, checked(at)())), pre > 0 && h('div', {class: 'instead'}, preNote(pre, count)), list))};
  }

  if (first === 'shops' && !name) { // app.js makes this list for itself while there's no file, before the first check with a new split.mjs
    const text = await read('shops.json'), {checked: at, shops} = text ? JSON.parse(text) : {};
    return {status: 200, page: build(shell, {...SHOPS, path: '/shops', index: true}, shops ? shopsView(shops, {checked: checked(at), when: lately(at)}) : [loading()])};
  }

  if (first === 'releases' && !name) { // the same goes for this one
    const text = await read('releases.json'), {checked: at, releases} = text ? JSON.parse(text) : {};
    return {status: 200, page: build(shell, {...RELEASES, path: '/releases', index: true}, releases ? releasesView(releases, {checked: checked(at)}) : [loading()])};
  }

  if (first === 'open' && !name) { // the top of it. Opening anything needs a script, so until then each pack leads to its set. The first set of a series has no page of its own
    const prices = set => ['Mega Evolution', 'Scarlet & Violet'].includes(set) ? '/browse?' + new URLSearchParams({q: set}) : '/set/' + slug(set);
    return {status: 200, page: build(shell, {...OPEN, path: '/open', index: true, look: '/open.css'}, h('div', {class: 'wide open'}, pegs(SETS, (s, inside) => h('a', {class: 'peg', href: prices(s)}, inside)).box,
      h('section', {class: 'table'}, h('div', {class: 'table-in'}, h('div', {class: 'mat'}, h('div', {class: 'stage'}, h('p', {role: 'status', class: 'js'}, 'Getting the packs…'), h('noscript', null, h('p', null, 'Opening packs needs JavaScript. Each set’s name leads to its prices.'))))))))};
  }

  if (first === 'price-report') { // the newest one, or the one from a Sunday
    const text = !name || /^\d{4}-\d\d-\d\d$/.test(name) ? await read(name ? `price-report/${name}.json` : 'price-report.json') : null, d = JSON.parse(text || '{}');
    if (name && !text) return nothing('We can’t find that report', 'There wasn’t one that day, or the link is incomplete.');
    return {status: 200, page: build(shell, {...weeklyHead(d, name), path, index: Boolean(d.date)}, weeklyView(d, {still: true}), text ? kept(text) : '')};
  }

  if (first === 'browse' && !name) {
    const text = await read('browse.json'), {types = [], sets = [], checked: at, faces} = text ? JSON.parse(text) : {};
    const links = (title, list) => list.length > 0 && h('section', {class: 'col'}, h('h2', null, title), h('div', {class: 'row g8'}, list.map(([label, href, n]) => h('a', {class: 'chip', href}, `${label} (${n})`))));
    // The list needs the search index, so app.js draws it. Without JavaScript, these links lead to every set and type.
    return {status: 200, page: build(shell, {title: 'Browse Pokémon TCG prices in Australia | PokePrice', path: '/browse', index: !search}, h('div', {class: 'browse'}, top('All products', newFilters(), faces),
      h('noscript', null, h('div', {class: 'col g24'}, at && h('p', {class: 'mut'}, checked(at)('Prices ')), links('Product types', types), links('Sets', sets))), h('div', {class: 'dark'}, darkShelf())))};
  }

  if (first === 'about' && !name) return {status: 200, page: build(shell, {...ABOUT, path: '/about', index: true}, aboutView({by, contact, still: true}))};

  if (!name && Object.hasOwn({...APP, ...PRIVATE}, first)) {
    return {status: 200, page: build(shell, {title: `${APP[first] || PRIVATE[first]}, PokePrice`, path: '/' + first, index: first in APP}, [WAITS.includes(first) ? loading() : h('p', {class: 'mut', role: 'status'}, 'Loading…'), h('noscript', null, h('p', null, 'This page needs JavaScript.'))])};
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
