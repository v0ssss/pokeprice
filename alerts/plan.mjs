// Decides what to email about. There is no network and no clock in here, so test.mjs can check every rule.
// Products come from the website's own code, so an email always gives the same price as the site.
import {inStock, goodPrice, weekChange} from '../docs/data.js';

const HOUR = 3600e3;
// The same as the defaults in supabase/migrations and docs/account.js: change all three together.
const DEFAULTS = {email_on: true, drops: true, rises: false, targets: true, percent_on: true, percent: 10, back_in_stock: true, preorders: false, frequency: 'daily'};
export const settingsOf = person => person.settings || {...DEFAULTS, summary: person.weekly ? 'weekly' : 'off'};
const ORDER = ['target', 'stock', 'listed', 'pre', 'drop', 'percent', 'rise', 'sold'];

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

// Goes through one person's watched products. Gives back what to tell them and what to remember for next time.
export function plan(person, {find, stores, past, checked}, now, {hold = true} = {}) {
  const s = settingsOf(person), items = [], hits = [], seen = {};
  const checkedAt = i => stores[i.store]?.last_ok || checked;
  const recent = i => now / 1000 - checkedAt(i) < 6 * 3600; // a shop that hasn't answered for hours isn't news
  // "At most one email a day" about prices. Until then prices aren't looked at, so the next email covers the whole day.
  const daily = hold && s.frequency === 'daily', today = ms => ms && now - ms < 24 * HOUR;
  let prices = false;

  for (const w of person.watches) {
    const g = find(w), was = person.seen[w.id];
    if (!g) { if (was) seen[w.id] = was; continue; } // no shop lists it: remember how it was
    const best = g.items[0], buy = inStock(g), price = buy ? buy.price : null, pre = g.items.find(i => i.status === 'preorder');
    const rule = [w.alert, w.alert === 'percent' && Number(w.percent)].filter(Boolean).join(' ');
    const want = w.alert === 'any' ? {drops: true, rises: true, stock: true, pre: true, sold: true} : w.alert === 'percent' ? {percent: Number(w.percent)} : w.alert === 'stock' ? {stock: true}
      : w.alert === 'target' ? {} : {drops: s.drops, rises: s.rises, percent: s.percent_on && Number(s.percent), stock: s.back_in_stock, pre: s.preorders};
    const wait = daily && (today(Date.parse(person.price_at)) || today(was?.at)); // was.at: this item's last email, about anything
    let event = null;

    const cheap = w.alert === 'target' && s.targets && g.items.find(i => i.status === 'in' && recent(i));
    if (s.email_on && cheap && cheap.price <= Number(w.target)) {
      event = {why: 'target', from: cheap, target: Number(w.target), ...(was?.price > cheap.price ? {was: was.price} : {})};
      hits.push(w.id);
    }
    if (!recent(best) && !event) { if (was) seen[w.id] = was; continue; }

    const next = {...was, stock: best.status, pre: Boolean(pre), rule};
    if (!event && was && s.email_on) {
      // the same kind of stock news at most once every 3 hours, because some shops flick in and out of stock
      const news = (why, from) => { if (!hold || now - (was.told_at?.[why] || 0) >= 3 * HOUR) { event = {why, from}; next.told_at = {...was.told_at, [why]: now}; } };
      if (want.stock && buy && was.stock !== 'in') news('stock', buy);
      else if (want.stock && best.status === 'listed' && was.stock === 'sold') news('listed', best);
      else if (want.pre && pre && !was.pre && !buy) news('pre', pre);
      else if (want.sold && was.stock === 'in' && !buy) news('sold', best);
      if (event?.why === 'stock' && was.price && was.price !== price) event.was = was.price;
      if (!event && !wait && price !== null && was.price) {
        const off = Math.abs(price - was.told) / was.told * 100;
        if (want.drops && price < was.price) event = {why: 'drop', from: buy, was: was.price};
        else if (want.rises && price > was.price) event = {why: 'rise', from: buy, was: was.price};
        else if (want.percent && was.rule === rule && Math.round(off * 100) / 100 >= want.percent) event = {why: 'percent', from: buy, was: was.told};
        prices ||= Boolean(event);
      }
    }
    if (price !== null && (event || !wait || !was)) next.price = price;
    if (event) next.at = now;
    if (price !== null && (event || !was?.told || was.rule !== rule)) next.told = price; // what percentages are measured from
    seen[w.id] = next;
    if (event) items.push(describe(g, event, past[g.key] || [], checkedAt(event.from)));
  }

  items.sort((a, b) => ORDER.indexOf(a.why) - ORDER.indexOf(b.why) || (b.was ? (b.was - b.price) / b.was : 0) - (a.was ? (a.was - a.price) / a.was : 0));
  return {items, hits, seen, prices};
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
// `detail` is empty when no price has changed, so no email goes out. `prices` are what the next summary compares with.
// The first one uses the price history, which only knows days in UTC.
export function summary(person, {find, past, checked}, now) {
  const period = settingsOf(person).summary, days = period === 'daily' ? 1 : 7, prices = {};
  const items = person.watches.map(w => {
    const g = find(w);
    if (!g) return {key: w.term, name: w.label, status: 'gone'};
    const buy = inStock(g), last = person.seen[w.id]?.last, usable = last && Math.abs((now - last.at) / (24 * HOUR) - days) < days * .3;
    const was = usable ? last.price : weekChange(g, past[g.key] || [], days)?.was;
    if (buy) prices[w.id] = {price: buy.price, at: now};
    return {key: g.key, name: g.name, status: g.items[0].status, ...(buy ? {price: buy.price} : {}), ...(buy && was ? {was} : {})};
  });
  const by = i => i.price && i.was ? (i.price - i.was) / i.was : 0;
  items.sort((a, b) => by(a) - by(b) || !a.price - !b.price);
  return {detail: items.some(by) ? {period, at: checked, items} : null, prices};
}
