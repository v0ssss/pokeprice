// Decides what to tell people about, by email or on their phones. There is no network and no clock in here, so test.mjs can check every rule.
// Products come from the website's own code, so an email always gives the same price as the site.
import {CASES, inStock, preorder, meets, goodPrice, weekChange, atShops, shops, isOut, dayOf, today as dayAt} from '../docs/data.js';

const HOUR = 3600e3, GUARD = 3 * HOUR;
// The same as the defaults in supabase/migrations and docs/account.js: change all three together.
const DEFAULTS = {email_on: true, drops: true, rises: false, targets: true, percent_on: true, percent: 10, back_in_stock: true, preorders: false, frequency: 'daily'};
export const settingsOf = person => person.settings || {...DEFAULTS, summary: person.weekly ? 'weekly' : 'off', report: Boolean(person.report)};
const ORDER = ['target', 'stock', 'listed', 'pre', 'drop', 'percent', 'rise', 'sold'], STOCKS = ['stock', 'listed', 'pre', 'sold'], PRICES = ['drop', 'rise', 'percent'];

// Finds a watched product. If better title matching has changed its key, split.mjs has recorded the new one in `moved`. Failing that, look
// for one of the shop pages saved with the watch.
export function finder(groups, moved = {}) {
  let byLink;
  return w => {
    let key = w.term;
    for (const seen = new Set(); !groups.has(key) && moved[key] && !seen.has(key); key = moved[key]) seen.add(key);
    if (groups.has(key)) return groups.get(key);
    byLink ??= new Map([...groups.values()].flatMap(g => g.items.map(i => [i.url, g])));
    return w.links.map(u => byLink.get(u)).find(Boolean);
  };
}

// What one watch looks at: the product, and `view`, which has only that shop's listings when the watch is for one shop. A watch is paused
// when we no longer check its shop. Nothing is sent about it, and it carries on if the shop comes back.
export function sees(w, {find, stores}) {
  const shop = w.shop_id && Object.keys(stores).find(s => stores[s].id === w.shop_id);
  if (w.shop_id && !shop) return {paused: true};
  const g = find(w);
  return g ? {g, shop, view: w.shop_id ? atShops(g, [w.shop_id]) : g} : {shop};
}

// Goes through one person's watched products. Gives back what to tell them, one item for each product, and what to remember for next time.
export function plan(person, facts, now, {hold = true} = {}) {
  const {stores, past, checked} = facts, s = settingsOf(person), on = s.email_on || person.phones?.length > 0, items = [], hits = [], seen = {}; // on: there's some way to tell them
  const checkedAt = i => stores[i.store]?.last_ok || checked;
  const recent = i => now / 1000 - checkedAt(i) < 6 * 3600; // a shop that hasn't answered for hours isn't news
  // "At most one email a day" about prices. Until then price news is held, so the next email covers the whole day.
  const daily = hold && s.frequency === 'daily', today = ms => ms && now - ms < 24 * HOUR;
  let prices = false;

  // First each watch on its own: what it would say, and what to remember if that is sent (`sent`) or not (`next`).
  function look(w) {
    const {g, view} = sees(w, facts), was = person.seen[w.id];
    if (!view?.items.length) return {w, g, next: was}; // no shop lists it, or not this one: remember how it was
    const best = view.items[0], buy = inStock(view), price = buy ? buy.price : null, pre = preorder(view);
    const rule = [w.alert, w.alert === 'percent' && Number(w.percent)].filter(Boolean).join(' ');
    const want = w.alert === 'any' ? {drops: true, rises: true, stock: true, pre: true, sold: true} : w.alert === 'percent' ? {percent: Number(w.percent)} : w.alert === 'stock' ? {stock: true, pre: true}
      : w.alert === 'target' ? {} : {drops: s.drops, rises: s.rises, percent: s.percent_on && Number(s.percent), stock: s.back_in_stock, pre: s.preorders};
    const wait = daily && (today(Date.parse(person.price_at)) || today(was?.at)); // was.at: this item's last email, about anything
    let event = null, held = false;

    const met = w.alert === 'target' && s.targets && on && meets(view, w, recent); // the remembered price is of stock, so a pre-order isn't compared with it
    if (met) event = {why: 'target', from: met, target: Number(w.target), ...(met.status === 'in' && was?.price > met.price ? {was: was.price} : {})};
    if (!recent(best) && !event) return {w, g, next: was};

    if (!event && was && on) {
      // the same kind of stock news at most once every 3 hours, because some shops flick in and out of stock
      const news = (why, from) => { if (!hold || now - Math.max(was.told_at?.[why] || 0, was.told_at?.[`${why} ${from.store}`] || 0) >= GUARD) event = {why, from}; };
      if (want.stock && buy && was.stock !== 'in') news('stock', buy);
      else if (want.stock && best.status === 'listed' && was.stock === 'sold') news('listed', best);
      else if (want.pre && pre && !was.pre && !buy) news('pre', pre);
      else if (want.sold && was.stock === 'in' && !buy) news('sold', best);
      if (event?.why === 'stock' && was.price && was.price !== price) event.was = was.price;
      if (!event && price !== null && was.price) {
        const off = Math.abs(price - was.told) / was.told * 100;
        if (want.drops && price < was.price) event = {why: 'drop', from: buy, was: was.price};
        else if (want.rises && price > was.price) event = {why: 'rise', from: buy, was: was.price};
        else if (want.percent && was.rule === rule && Math.round(off * 100) / 100 >= want.percent) event = {why: 'percent', from: buy, was: was.told};
        held = Boolean(event && wait);
      }
    }
    const kept = {...was, stock: best.status, pre: Boolean(pre), rule}, afresh = !was?.told || was.rule !== rule; // told: what percentages are measured from
    return {w, g, event, held, sent: {...kept, ...(price === null ? {} : {price, told: price})}, next: {...kept, ...(price === null ? {} : {...(!wait || !was ? {price} : {}), ...(afresh ? {told: price} : {})})}};
  }

  // Someone who asked to hear when a release's pre-orders open. The news is a kind of product, such as the booster box, that a shop takes
  // pre-orders for when none did at the last look. `open` remembers which kinds those are. The first look only knows when each shop's listing
  // last changed. Anything that opened up to half an hour before they asked counts, because the page they asked on can be that old.
  function opened(w) {
    const was = person.seen[w.id], [r, groups] = [...facts.releases].find(([r]) => r.name === w.term) || [], kinds = {}, open = [], news = [];
    if (was) seen[w.id] = was;
    if (!r || isOut(r, dayAt(now))) return news;
    for (const g of groups) {
      const pre = g.type === CASES ? [] : g.items.filter(i => i.status === 'preorder');
      if (pre.length) (kinds[g.type] ??= []).push({g, sure: pre.filter(recent), old: pre.some(i => !(i.changed > w.since - 1800))});
    }
    const told = Object.fromEntries(Object.entries(was?.told_at || {}).filter(([, at]) => now - at < GUARD));
    for (const [type, list] of Object.entries(kinds)) {
      const known = was ? was.open.includes(type) : list.some(x => x.old), [most] = list.filter(x => x.sure.length).sort((a, b) => shops(b.sure) - shops(a.sure) || a.sure[0].price - b.sure[0].price);
      if (!known && !most) continue; // only at shops that haven't answered for hours, so wait until one does
      open.push(type);
      if (known || !on || hold && told[type]) continue;
      told[type] = now;
      news.push({w, g: most.g, event: {why: 'pre', from: most.sure[0], release: r.name}, held: false});
    }
    seen[w.id] = {open: open.sort(), ...(Object.keys(told).length ? {told_at: told} : {})};
    return news;
  }

  // Then by product, so one thing that happened is one line in one email, however many of someone's watches it matches.
  const products = new Map();
  for (const l of person.watches.flatMap(w => w.kind === 'release' ? opened(w) : look(w))) products.set(l.g?.key ?? l.w.id, [...products.get(l.g?.key ?? l.w.id) || [], l]);
  for (const looks of products.values()) {
    const ready = looks.filter(l => l.event && !l.held);
    // Held news about the very same listing goes along now. Otherwise it would be sent again tomorrow.
    const going = ready.length ? looks.filter(l => l.event && (!l.held || ready.some(r => r.event.from === l.event.from))) : [];
    for (const l of looks) {
      const keep = going.includes(l) ? l.sent : l.next;
      if (!keep) continue; // nothing to remember, or a release, which has seen to that itself
      if (!going.length) { seen[l.w.id] = keep; continue; }
      // every watch of this product remembers that someone was told about it just now, and at which shop
      const told = Object.entries(keep.told_at || {}).filter(([, at]) => now - at < GUARD);
      for (const {w, event: {why, from}} of going) if (STOCKS.includes(why) && (w === l.w || !l.w.shop_id || l.w.shop_id === from.shop)) told.push([w === l.w ? why : `${why} ${from.store}`, now]);
      seen[l.w.id] = {...keep, at: now, told_at: told.length ? Object.fromEntries(told) : undefined};
    }
    if (!going.length) continue;
    hits.push(...going.filter(l => l.event.why === 'target').map(l => l.w.id));
    prices ||= ready.some(l => PRICES.includes(l.event.why));
    items.push(merge(going, past, checkedAt));
  }

  items.sort((a, b) => ORDER.indexOf(a.why) - ORDER.indexOf(b.why) || (b.was ? (b.was - b.price) / b.was : 0) - (a.was ? (a.was - a.price) / a.was : 0));
  return {items, hits, seen, prices};
}

// One line about one product. The most useful news leads it, `also` has the rest, and `watching` and `release` say what they asked for.
function merge(looks, past, checkedAt) {
  const g = looks[0].g, events = looks.map(l => ({...l.event, one: Boolean(l.w.shop_id)}));
  // for the same news at the same listing, the shop's own watch knows that shop's last price. Sold out everywhere says more than sold out at one shop
  events.sort((a, b) => ORDER.indexOf(a.why) - ORDER.indexOf(b.why) || (a.why === 'sold' ? a.one - b.one : a.from.price - b.from.price || b.one - a.one));
  const said = [];
  for (const e of events) if (!said.some(x => x.why === e.why && (x.from === e.from && x.target === e.target || x.why === 'sold' && !x.one))) said.push(e);
  const [lead, ...rest] = said, many = e => e.one && g.items.filter(i => i.shop === e.from.shop).length > 1;
  const also = rest.map(e => ({why: e.why, store: e.from.store, price: e.from.price, status: e.from.status, ...(e.was ? {was: e.was} : {}), ...(e.target ? {target: e.target} : {}), ...(e.from === lead.from ? {same: true} : many(e) ? {listing: e.from.title} : {})}));
  const at = events.filter(e => e.one).map(e => e.from.store).sort((a, b) => a.localeCompare(b)), {release} = events.find(e => e.release) || {};
  return {...describe(g, lead, past[g.key] || [], checkedAt(lead.from)), ...(lead.one ? {one: true} : {}), ...(many(lead) ? {listing: lead.from.title} : {}), ...(also.length ? {also} : {}),
    ...(at.length ? {watching: [...(events.some(e => !e.one && !e.release) ? ['all shops'] : []), ...at]} : {}), ...(release ? {release} : {})};
}

// everything an email says about one product
export function describe(g, {why, from, was, target}, past = [], at) {
  const good = from.status === 'in' && goodPrice(g, past);
  return {why, key: g.key, ...(g.slug ? {slug: g.slug} : {}), name: g.name, lang: g.lang, image: from.image || g.image || '', price: from.price, store: from.store, status: from.status, shops: g.total, at,
    ...(was ? {was} : {}), ...(target ? {target} : {}), ...(good && from.price <= good.low ? {lowest: good.days} : {})};
}

// ---------- summaries, from 7 am in Sydney ----------
export function sydney(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', {timeZone: 'Australia/Sydney', hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit'}).formatToParts(ms).map(x => [x.type, x.value]));
  return {date: `${p.year}-${p.month}-${p.day}`, day: p.weekday, hour: Number(p.hour)};
}
export function summaryDue(person, now) {
  const s = settingsOf(person), t = sydney(now);
  return s.email_on && s.summary !== 'off' && t.hour >= 7 && t.hour < 12 && (s.summary === 'daily' || t.day === 'Sun')
    && !(person.summary_at && sydney(Date.parse(person.summary_at)).date === t.date);
}
// The weekly price report, for people who asked for it: `now` when it's time to send this one, on the Sunday morning it's from. When that day's limit is
// reached, the people left over get it on Monday or Tuesday, but not anyone who has only asked since. `wait` is for the minutes before this Sunday's is made,
// until 9 am, because a summary goes in the same email.
export function weeklyDue(person, report, now) {
  const s = settingsOf(person), {date, day, hour} = sydney(now), ago = report?.date && dayOf(date) - dayOf(report.date);
  if (!report || !s.email_on || !s.report || hour < 7 || hour > 11) return '';
  if (ago === 0 || ago < 3 && !(Date.parse(person.settings?.report_at || person.joined) > report.at * 1000)) return person.seen.report === report.date ? '' : 'now';
  return day === 'Sun' && hour < 9 && (report.date || report.first <= date) ? 'wait' : '';
}
// What the email has from it. On a later morning, anything with another price by then is left out.
export function weeklyNews({date, at, of, down, up, drops, rises}) {
  const still = r => !r.gone && r.now === undefined;
  return {date, at, of, down, up, drops: drops.filter(still).slice(0, 5).map(({key, slug, name, lang, image, items: [i], was}) => ({key, slug, name, lang, image, store: i.store, price: i.price, was})),
    rises: rises.filter(still).slice(0, 3).map(({key, slug, name, lang, price, was}) => ({key, slug, name, lang, price, was}))};
}
// `detail` is empty when no price has changed, so no email goes out. `prices` are what the next summary compares with.
// The first one uses the price history, which only knows days in UTC, and only the cheapest price across every shop. So a watch of one
// shop has nothing to compare with until its second summary.
export function summary(person, facts, now) {
  const {past, checked} = facts, period = settingsOf(person).summary, days = period === 'daily' ? 1 : 7, prices = {}, products = new Map();
  for (const w of person.watches) {
    if (w.kind === 'release') continue; // it has no price
    const {g, view, shop, paused} = sees(w, facts), key = g?.key || w.term, buy = view && inStock(view);
    const last = person.seen[w.id]?.last, usable = last && Math.abs((now - last.at) / (24 * HOUR) - days) < days * .3;
    const was = !buy ? null : usable ? last.price : w.shop_id ? null : weekChange(g, past[g.key] || [], days)?.was;
    if (buy) prices[w.id] = {price: buy.price, at: now};
    const p = products.get(key) || {name: g ? g.name : w.label, watches: []};
    p.watches.push({all: !w.shop_id, status: paused ? 'paused' : view?.items[0]?.status || 'gone', ...(buy ? {price: buy.price} : {}), ...(was ? {was} : {}), ...(shop ? {store: shop} : {})});
    products.set(key, p);
  }
  // Each product once. Its price is the cheapest anywhere for someone watching every shop, or else the cheapest of the shops they watch.
  const items = [...products].map(([key, {name, watches}]) => {
    watches.sort((a, b) => b.all - a.all || (a.status === 'paused') - (b.status === 'paused') || (a.price ?? Infinity) - (b.price ?? Infinity) || 0);
    const [{all, ...main}, ...rest] = watches, shops = rest.filter(x => x.status !== 'paused').map(({all, ...x}) => x);
    return {key, name, ...main, ...(shops.length ? {shops} : {})};
  });
  const by = i => i.price && i.was ? (i.price - i.was) / i.was : 0, any = i => by(i) || (i.shops || []).map(by).find(Boolean) || 0;
  items.sort((a, b) => any(a) - any(b) || !a.price - !b.price);
  return {detail: items.some(any) ? {period, at: checked, items} : null, prices};
}
