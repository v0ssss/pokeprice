// Runs the sender on the test database with made-up price changes. The buttons on preview.py's /_mail page use it, and nothing else does.
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {group, inStock} from '../docs/data.js';
import {sydney} from './plan.mjs';
import {connect, prices, report, run} from './send.mjs';
import {weekly} from '../price-report.mjs';

const what = process.argv[2], FILE = tmpdir() + '/pokeprice-pretend.json';
const env = process.env, {db, ...rest} = connect(env);
if (!env.TEST_MAILBOX || !/^http:\/\/127\.0\.0\.1:/.test(env.SUPABASE_URL)) throw new Error('Only for the test database');
const live = async name => (await fetch(`https://raw.githubusercontent.com/v0ssss/pokeprice/data/${name}.json`)).json();
let {data, past, addresses = {}} = env.PRICES ? prices(env.PRICES) : {data: await live('data'), past: await live('history'), addresses: await live('names').catch(() => ({}))}, sunday;

// each press carries on from the last one
const world = what !== 'real' && existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {times: 1, stock: null};
if (what === 'fell') world.times *= .85;
if (what === 'rose') world.times *= 1.15;
if (what === 'sold') world.stock = 'sold';
if (what === 'back') world.stock = 'in';
writeFileSync(FILE, JSON.stringify(world));

let now = Date.now();
if (what === 'summary') while (sydney(now).day !== 'Sun' || sydney(now).hour !== 7) now += 3600e3;
data = {...data, checked: now / 1000, stores: Object.fromEntries(Object.entries(data.stores).map(([k, s]) => [k, {...s, ok: true, last_ok: now / 1000}])),
  items: data.items.filter(i => i.price).map(i => ({...i, price: Math.round(i.price * world.times * 100) / 100, status: world.stock || i.status}))};
if (what === 'summary') {
  const start = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
  past = {};
  const groups = group(structuredClone(data));
  for (const [key, g] of groups) { g.slug = addresses.names?.[key]; if (inStock(g)) past[key] = [[start, Math.round(inStock(g).price * (key.length % 3 ? 1.12 : .94) * 100) / 100]]; }
  sunday = JSON.parse(JSON.stringify(weekly({data, groups, days: past, end: key => key}).files.get('price-report.json'))); // a weekly price report made from the same pretend prices
}
// "at most one email a day" is left out, so every press can be seen
report(await run({...rest, data, past, addresses, weekly: sunday, now, hold: false, pause: 0, db: {...db, work: async after => (await db.work(after)).map(({seen: {report, ...seen}, ...p}) => ({...p, seen, summary_at: null}))}}));
