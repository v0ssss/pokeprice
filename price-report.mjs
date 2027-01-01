// Makes the weekly price report: what got cheaper and dearer in a week, and what the products most shops have cost. split.mjs asks for it at every check.
// A report is made once, at the first check from 7 am on a Sunday in Sydney, and its prices stay as they were that morning. The record of them all is
// price-reports.json. It goes from check to check and can't be made again, so never delete it. What the website reads is made from it each time:
//     price-report.json       the newest report, or the day the first one comes out
//     price-report/DATE.json  every report, by its Sunday
import {dayOf, trusted, weekMoves, bigMoves, picks, brief} from './docs/data.js';
import {sydney} from './alerts/plan.mjs';

const ROWS = 12, SHOWN = 8, IN_GUIDE = 5, EARLIER = 12; // the record has more rows than the page, because one that turns out to be a wrong match comes out
const GUIDES = [['Booster Box', 'English'], ['Booster Box', 'Japanese'], ['Elite Trainer Box', 'English'], ['Booster Bundle', 'English'], ['Booster Pack', 'English']];
const iso = day => new Date(day * 864e5).toISOString().slice(0, 10), clock = at => new Date(at * 1000).toLocaleTimeString('en-AU', {timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit'}).replace(/\s/g, ' ');

// One report. `days` is check.py's record of every day: its row for `since` has what a product cost then, or says that nobody had it in stock.
export function makeReport({checked}, groups, days, date, since = iso(dayOf(date) - 7)) {
  const before = g => { const [, price, , typical] = (days[g.key] || []).findLast(([on]) => on <= since) || []; return price ? {price, typical} : null; };
  const moves = weekMoves(groups, before), moved = way => moves.filter(m => (m.now - m.was) / m.was * way >= .01).length, list = way => bigMoves(moves, way).slice(0, ROWS);
  const about = (g, usual) => ({key: g.key, name: g.name, type: g.type, lang: g.lang, price: g.items[0].price, shops: usual.shops, url: g.items[0].url});
  const guide = GUIDES.map(([type, lang]) => ({type, lang, rows: [...groups.values()].filter(g => g.type === type && g.lang === lang).map(g => ({g, usual: trusted(g)})).filter(x => x.usual)
    .sort((a, b) => b.usual.shops - a.usual.shops || b.g.total - a.g.total).slice(0, IN_GUIDE + 2).map(({g, usual}) => ({...about(g, usual), typical: usual.price, before: before(g)?.typical ?? undefined}))}));
  return {date, since, at: checked, time: clock(checked), of: moves.length, down: moved(-1), up: moved(1), drops: list(-1).map(({g, was}) => ({...brief(g), was, url: g.items[0].url})), rises: list(1).map(({g, usual, was}) => ({...about(g, usual), was})), guide};
}

// The record, with this Sunday's report when it's time for it, and the files made from it. `end` leads an old key to the product it belongs to now, the
// same as in split.mjs, and `wrong` is the part of corrections.json about listings.
export function weekly({data, groups, days = {}, reports = {}, wrong = {}, end}) {
  const {date, day, hour} = sydney(data.checked * 1000), began = Object.values(days).flatMap(rows => rows[0]?.[0] || []).sort()[0] || date, full = iso(dayOf(began) + 7);
  const record = {...reports}, files = new Map();
  if (day === 'Sun' && hour >= 7 && !record[date] && date >= full) record[date] = makeReport(data, groups, days, date);

  // A row whose listing was matched to the wrong product comes out for good. The listing belongs to another product now, or was left out by hand.
  const product = new Map([...groups.values()].flatMap(g => g.items.map(i => [i.url, g.key]))), said = url => url in wrong ? wrong[url] : wrong[url.split('?')[0]];
  const right = r => said(r.url) !== null && (!product.has(r.url) || product.get(r.url) === end(r.key));
  for (const [date, r] of Object.entries(record)) record[date] = {...r, drops: r.drops.filter(right), rises: r.rises.filter(right), guide: r.guide.map(x => ({...x, rows: x.rows.filter(right)}))};

  // Each product has its name, photo and address of today. `now` is the cheapest price in stock, when that has changed since, and 0 when nobody has it.
  // A shop that has come off the site isn't named in old reports either.
  const today = ({url, ...r}, price) => {
    const g = groups.get(end(r.key)), best = g?.items[0], now = best?.status === 'in' ? best.price : 0;
    return g ? {...r, key: g.key, slug: g.slug, name: g.name, ...(r.image && g.image ? {image: g.image, dark: g.dark} : {}), ...(price && now !== price ? {now} : {})} : {...r, gone: true};
  };
  const dates = Object.keys(record).sort().reverse(), listed = new Set(data.items.map(i => i.store)), named = ({items: [i], ...r}) => ({...r, items: [listed.has(i.store) ? i : {status: i.status, price: i.price}]});
  for (const [date, r] of Object.entries(record)) files.set(`price-report/${date}.json`, {...r, drops: r.drops.slice(0, SHOWN).map(x => named(today(x, x.items[0].price))), rises: r.rises.slice(0, SHOWN).map(x => today(x, x.price)),
    guide: r.guide.map(x => ({...x, rows: x.rows.slice(0, IN_GUIDE).map(x => today(x))})).filter(x => x.rows.length), newest: dates[0], earlier: dates.filter(d => d < date).slice(0, EARLIER)});

  // Until there's one, the page has some of what most shops sell, and the day the first one comes out: a Sunday with a full week behind it.
  let first = dayOf(date > full ? date : full);
  while ((first + 4) % 7) first++; // day 0 was a Thursday
  files.set('price-report.json', files.get(`price-report/${dates[0]}.json`) || {first: iso(first), at: data.checked, picks: picks(groups, data.sets, 4).map(brief)});
  return {record, files, dates};
}
