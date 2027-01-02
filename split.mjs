// Splits the price file into the small files the website reads, and gives every product an address that lasts.
//     node split.mjs folder-with-the-prices folder-for-the-small-files [the price file from before this check]
// The products come from the website's own code, so these files always agree with the site. They are:
//     search.json.gz      every product, with what a list or a search needs
//     product/NAME.json   one product, with every shop's listing and its record of every day, or {"to": "NAME"} for an old address
//     home.json           everything on Home
//     set/, type/, shop/  the first products on those pages, and what their menus offer
//     browse.json         the same for Browse, and every set and type page
//     open.json           every product that can be opened as pretend packs, in the same form as search.json.gz
//     shops.json          every shop we check, for the page about them
//     releases.json       the release calendar, with who has pre-orders
//     sitemap.xml         the pages search engines are asked to read
//     price-report.json and price-report/, the weekly price report: see price-report.mjs
//     names.json          the record of addresses. The next check needs it, so never delete it, and the same goes for price-reports.json
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync, gzipSync} from 'node:zlib';
import {STOCK, LANGS, TYPES, PLURAL, group, faces, choices, alike, brief, coverDeal, dayOf, newFilters, usualSlug, plainWords, browseLink, firstLook, shopList, releaseOf, releaseList, newestSets, setFacts} from './docs/data.js';
import {homeFacts} from './docs/home.js';
import {toOpen} from './docs/packs.js';
import {measured} from './photo-sizes.mjs';
import {weekly} from './price-report.mjs';

export const SITE = 'https://pokeprice.org', MANY = 5; // search engines are asked to list a product once this many shops sell it
const FIRST = 48; // as many as the site shows before "Show more"
const own = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8')); // a file kept beside this one
// each shop's website, by its id. Some shops in stores.json have the address of one part of their site, and this is the front page
export const websites = () => Object.fromEntries(own('stores.json').map(s => [s.id, new URL(s.url).origin + '/']));
export const corrected = () => own('corrections.json').wrong; // the listings put right by hand, for the weekly price reports

// ---------- addresses ----------
// Every product keeps its first address for good. When better matching gives a product a new key, the old key points to the product
// most of its listings went to, and so does its address. `before` is the listings from the last check, `old` the record it left.
export function addresses(groups, before = [], old = {}) {
  const names = {...old.names}, moved = {...old.moved}, now = new Map(), went = {};
  for (const g of groups.values()) for (const i of g.items) now.set(i.url, g.key);
  for (const i of before) {
    const was = i.key || i.url, is = now.get(i.url);
    if (i.kind && is && is !== was && !groups.has(was)) { went[was] ??= {}; went[was][is] = (went[was][is] || 0) + 1; }
  }
  for (const [was, to] of Object.entries(went)) moved[was] = Object.entries(to).sort((a, b) => b[1] - a[1])[0][0];
  for (const key of Object.keys(moved)) if (groups.has(key)) delete moved[key]; // it's back
  const end = key => { for (const seen = new Set(); !groups.has(key) && moved[key] && !seen.has(key); key = moved[key]) seen.add(key); return key; };

  const owner = new Map(Object.entries(names).map(([key, name]) => [name, key]));
  for (const g of [...groups.values()].filter(g => !names[g.key]).sort((a, b) => b.total - a.total || (a.key < b.key ? -1 : 1))) {
    // An address belongs to one product for good. A new key can take over the address of the product it replaces, but nobody else's.
    const free = name => !owner.has(name) || !groups.has(owner.get(name)) && end(owner.get(name)) === g.key, base = usualSlug(g);
    let name = base;
    for (let n = 2; !free(name); n++) name = `${base}-${n}`;
    names[g.key] = name;
    owner.set(name, g.key);
  }
  return {names, moved, end};
}

// ---------- the files ----------
export function split({data, past = {}, days = {}, before = [], old = {}, sites = {}, reports = {}, wrong = {}, sizes = {}}) {
  const groups = group(data), {names, moved, end} = addresses(groups, before, old), files = new Map(), add = (path, what) => files.set(path, JSON.stringify(what));
  const health = Object.fromEntries(Object.entries(data.stores).map(([name, {asks, pages, ...s}]) => [name, {...s, site: sites[s.id]}])), shops = shopList(health, groups); // the site has no use for what a shop's robots.txt says
  const stores = Object.keys(data.stores), status = Object.keys(STOCK), types = Object.keys(TYPES), sets = data.sets || [], setNames = [...new Set([...groups.values()].map(g => g.set || ''))].sort();
  for (const g of groups.values()) { g.slug = names[g.key]; if (!g.dark) g.image = measured(g.image, sizes); }
  const same = {faces: faces(groups), choices: choices(data, groups)}; // on every page with a shelf and filters
  const dated = r => r ? {release: {name: r.name, date: r.date}} : {}, more = alike(groups); // more products like one, for the foot of its page

  const was = {}; // old keys, by the product they lead to now
  for (const key of new Set([...Object.keys(names), ...Object.keys(moved)])) {
    const to = groups.has(key) ? null : groups.get(end(key));
    if (!to) continue;
    (was[to.key] ??= []).push(key);
    if (names[key] && names[key] !== to.slug) add(`product/${names[key]}.json`, {to: to.slug});
  }

  // a shop that has come off the site isn't named on old days either
  const listed = new Set(data.items.map(i => i.store)), named = rows => rows.map(([day, price, shop, ...more]) => shop && !listed.has(shop) ? [day, price, null, ...more] : [day, price, shop, ...more].filter(v => v !== undefined));
  for (const g of groups.values()) add(`product/${g.slug}.json`, {
    slug: g.slug, key: g.key, name: g.name, type: g.type, set: g.set, lang: g.lang, kind: g.kind, image: g.image, dark: g.dark, ...dated(releaseOf(data.releases, g)), checked: data.checked,
    items: g.items.map(i => ({url: i.url, store: i.store, ...(i.shop ? {shop: i.shop} : {}), title: i.title, price: i.price < Infinity ? i.price : null, status: i.status, ...(i.late ? {late: true} : {})})),
    history: past[g.key] || [], ...(days[g.key] ? {days: named(days[g.key])} : {}), ...(was[g.key] ? {was: was[g.key]} : {}),
    like: more(g).map(brief)});

  const deal = coverDeal(groups); // for the top of Home. The index has no links to shops, so this one goes with it
  const index = (list, words) => JSON.stringify({checked: data.checked, ...(deal ? {deal: {key: deal.g.key, under: deal.under, url: deal.g.items[0].url}} : {}), sets, releases: data.releases, stores: health, types, setNames, moved: Object.fromEntries(Object.entries(was).flatMap(([to, keys]) => keys.map(k => [k, to]))),
    products: list.map(g => [g.slug === usualSlug(g) ? 0 : g.slug, g.key === [g.lang, g.type, g.set].join('|') ? 0 : g.key, g.name, types.indexOf(g.type), setNames.indexOf(g.set || ''), LANGS.indexOf(g.lang), g.image || '', words ? extras(g) : [],
      g.items.flatMap(i => [stores.indexOf(i.store), status.indexOf(i.status), i.price < Infinity ? i.price : null, i.changed]), ...(g.dark ? [1] : [])])});
  files.set('search.json.gz', gzipSync(index([...groups.values()], true), {level: 9}));
  files.set('open.json', index([...groups.values()].filter(g => g.items[0].status !== 'sold' && toOpen(g))));
  add('home.json', homeFacts({...data, ...(deal ? {deal: {key: deal.g.key, under: deal.under, url: deal.g.items[0].url}} : {})}, groups, past));

  const newest = newestSets(data, groups, 4).map(({face: {name, type, set, image, dark}, release, ...n}) => ({...n, face: {name, type, set, image, dark}, ...(release ? {release: {date: release.date}} : {})})); // the way on from each set to three more
  // the day a product's stock or lowest price last changed, and the newest of those for a list. Pages without prices of their own have no day
  const upTo = Math.floor(data.checked / 86400), changedOn = g => Math.min(upTo, Math.max(0, ...g.items.map(i => Math.floor((i.since || 0) / 86400)), dayOf(past[g.key]?.at(-1)?.[0] || '1970-01-01')));
  const latest = list => list.reduce((newest, g) => Math.max(newest, changedOn(g)), 0), date = n => n ? new Date(n * 864e5).toISOString().slice(0, 10) : '';
  // the first products of a list. `any` means nothing in it can be bought or pre-ordered, so it's everything
  const start = f => {
    const {found, pre, f: {stock}} = firstLook(groups, f, sets);
    return {found: found.map(x => x.g), d: {checked: data.checked, count: found.length, ...(pre ? {pre} : {}), ...(stock.length ? {} : {any: true}), ...same, products: found.slice(0, FIRST).map(({g, best}) => ({key: g.key, slug: g.slug, name: g.name, type: g.type, set: g.set, lang: g.lang, image: g.image, dark: g.dark, total: g.total,
      best: {store: best.store, status: best.status, price: best.price < Infinity ? best.price : null}}))}};
  };
  const changed = new Map(), list = (path, f, name) => {
    const {found, d} = start(f), shop = f.store && shops.find(s => s.name === f.store);
    if (found.length) add(path + '.json', {name, ...d, ...(shop ? {shop} : {}), ...(f.set ? {...dated((data.releases || []).find(r => r.set === f.set)), facts: setFacts(f.set, groups, newest)} : {})});
    changed.set('/' + path, latest(found));
    return found.length;
  };
  const page = (f, name) => { const link = browseLink({...newFilters(), ...f}, data), n = list(link.slice(1), {...newFilters(), ...f}, name); return n && [name, link, n]; };
  const pages = {sets: sets.map(set => page({set}, set)).filter(Boolean), types: types.map(type => page({type}, PLURAL[type])).filter(Boolean)};
  for (const store of stores) if (data.stores[store].id) page({store}, store);
  add('browse.json', {...pages, ...start(newFilters()).d});
  add('shops.json', {checked: data.checked, shops});
  add('releases.json', {checked: data.checked, releases: releaseList(data, groups)});

  let report = {record: reports, files: [], dates: []};
  try { report = weekly({data, groups, days, reports, wrong, end}); } catch (e) { console.error('The weekly price report has a problem, and the prices go on without it:', e); }
  for (const [path, what] of report.files) add(path, what);
  add('price-reports.json', report.record);

  const all = latest([...groups.values()].filter(g => g.kind === 'sealed')), day = path => date(changed.get(path)), [newestReport] = report.dates;
  const links = [['/', date(all)], ['/browse', date(all)], ['/releases'], ['/shops'], ['/open'], ['/about'], ...(newestReport ? [['/price-report', newestReport]] : []), ...report.dates.map(d => ['/price-report/' + d, d]), ...[...pages.types, ...pages.sets].map(([, path]) => [path, day(path)]),
    ...[...groups.values()].filter(g => g.total >= MANY).map(g => ['/product/' + g.slug, date(changedOn(g))]).sort(([a], [b]) => a < b ? -1 : 1)];
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${links.map(([path, on]) => `<url><loc>${SITE}${path}</loc>${on ? `<lastmod>${on}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`);
  add('names.json', {names, moved});
  return files;
}

// What a search can find beyond the product's own name, set, type and language: one entry for each different title, without the ones another covers.
function extras(g) {
  const base = new Set(plainWords([g.name, g.set, g.type, g.lang].join(' ')).split(' '));
  const all = [...new Set(g.texts.map(t => [...new Set(t.trim().split(' '))].filter(w => !base.has(w)).sort().join(' ')))].map(t => ({t, words: new Set(t.split(' '))}));
  return all.filter(a => !all.some(b => b !== a && b.words.size > a.words.size && [...a.words].every(w => !w || b.words.has(w)))).map(a => a.t);
}

export function save(files, folder) {
  for (const path of new Set([...files.keys()].map(f => dirname(`${folder}/${f}`)))) mkdirSync(path, {recursive: true});
  for (const [path, what] of files) writeFileSync(`${folder}/${path}`, what);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , from, to, last] = process.argv, read = (path, none) => existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : none;
  const files = split({data: read(from + '/data.json'), past: read(from + '/history.json', {}), days: existsSync(from + '/days.json.gz') ? JSON.parse(gunzipSync(readFileSync(from + '/days.json.gz'))) : {}, before: last ? read(last, {}).items : [], old: read(from + '/names.json', {}), sites: websites(),
    reports: read(from + '/price-reports.json', {}), wrong: corrected(), sizes: read(from + '/photos.json', {})});
  save(files, to);
  console.log(files.size, 'small files');
}
