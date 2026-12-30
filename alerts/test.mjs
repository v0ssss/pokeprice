// Checks every rule about who gets emailed, with made-up prices. Run with: node --test alerts/test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {group, search, newFilters} from '../docs/data.js';
import {finder, plan, summary, summaryDue, sydney} from './plan.mjs';
import {render} from './email.mjs';
import {run, resend, database} from './send.mjs';

const {equal, deepEqual, ok, match, doesNotMatch, rejects} = assert;
const NOW = Date.parse('2027-01-13T02:00Z'), H = 3600e3, DAY = 24 * H;
const listing = (price, status = 'in', store = 'Shop A', more = {}) => ({url: `https://${store.replace(' ', '')}.example/${more.key || 'x'}`, store, title: 'X Tin', price, status, image: '', kind: 'sealed', type: 'Tin', set: 'X', lang: 'English', key: 'X', name: 'X Tin', since: 0, ...more});
const facts = (items, now = NOW, stores = {}) => {
  const data = {checked: now / 1000 - 60, items, sets: [], stores: Object.fromEntries(items.map(i => [i.store, {ok: true, last_ok: now / 1000 - 60, ...stores[i.store]}]))};
  return {find: finder(group(data)), stores: data.stores, past: {}, checked: data.checked, data};
};
const watch = (more = {}) => ({id: 1, term: 'X', label: 'X Tin', links: [], alert: null, target: null, percent: null, ...more});
const SET = {email_on: true, drops: true, rises: false, targets: true, percent_on: true, percent: 10, back_in_stock: true, preorders: false, summary: 'off', frequency: 'daily'};
// Goes through a series of price checks, 15 minutes apart unless told otherwise, and gives back what was emailed each time.
function story(steps, {settings, gap = 15 * 60e3, ...own} = {}) {
  let person = {id: 'p', settings: settings ? {...SET, ...settings} : null, seen: {}, price_at: null, watches: [watch(own)]}, now = NOW;
  return steps.map(step => {
    const {items, wait = gap, ...change} = Array.isArray(step) ? {items: step} : step;
    now += wait;
    Object.assign(person.watches[0], change);
    const r = plan(person, facts(items, now), now);
    person = JSON.parse(JSON.stringify({...person, seen: r.seen, price_at: r.prices ? new Date(now).toISOString() : person.price_at}));
    if (r.hits.length) person.watches[0].alert = null;
    return r.items.map(i => i.why + (i.was ? ` ${i.was}>${i.price}` : '')).join();
  });
}
const at = (...p) => p.map(x => typeof x === 'number' ? [listing(x)] : x);

test('the first look is only a starting point', () => deepEqual(story(at(100, 100)), ['', '']));
test('price drops', () => {
  deepEqual(story(at(100, 95)), ['', 'drop 100>95']);
  deepEqual(story(at(100, 95), {settings: {drops: false}}), ['', '']);
});
test('price increases are off unless turned on, but a big one still counts as a percentage change', () => {
  deepEqual(story(at(100, 105)), ['', '']);
  deepEqual(story(at(100, 105), {settings: {rises: true}}), ['', 'rise 100>105']);
  deepEqual(story(at(100, 110)), ['', 'percent 100>110']);
  deepEqual(story(at(100, 110), {settings: {percent_on: false}}), ['', '']);
});
test('percentages are measured from the last alert, so small moves add up', () => {
  deepEqual(story(at(100, 104, 108, 112, 113)), ['', '', '', 'percent 100>112', '']);
  deepEqual(story(at(100, 96, 92, 88), {settings: {drops: false, percent: 12}}), ['', '', '', 'percent 100>88']);
});
test('prices: one email a day, and it covers everything since the last one', () => {
  const day = {items: [listing(80)], wait: DAY};
  deepEqual(story([...at(100, 95, 90, 85), day]), ['', 'drop 100>95', '', '', 'drop 95>80']);
  deepEqual(story([...at(100, 95, 90, 95), {items: [listing(95)], wait: DAY}]), ['', 'drop 100>95', '', '', ''], 'back where it was, so nothing to say');
  deepEqual(story(at(100, 95, 90), {settings: {frequency: 'instant'}}), ['', 'drop 100>95', 'drop 95>90']);
});
test('a target alert sends once, straight away, then switches off', () => {
  deepEqual(story([...at(100, 85, 84), {items: [listing(80)], wait: DAY}], {alert: 'target', target: 85}), ['', 'target 100>85', '', 'drop 85>80'], 'the general settings apply again, from the next day');
  deepEqual(story(at(80), {alert: 'target', target: 85}), ['target'], 'already there');
  deepEqual(story(at(80, 80), {alert: 'target', target: 85, settings: {targets: false}}), ['', '']);
  deepEqual(story([[listing(80, 'sold')], [listing(80, 'listed')], [listing(80, 'preorder')], [listing(80)]], {alert: 'target', target: 85}), ['', '', '', 'target'], 'only when it can be bought');
  deepEqual(story([...at(100, 95), {items: [listing(84)], alert: 'target', target: 85}]), ['', 'drop 100>95', 'target 95>84'], 'even on a day that has had its price email');
});
test('an item’s own alert beats the general settings', () => {
  deepEqual(story(at(100, 95, 91), {alert: 'target', target: 85}), ['', '', '']);
  deepEqual(story(at(100, 96, 95), {alert: 'percent', percent: 5}), ['', '', 'percent 100>95']);
  deepEqual(story(at(100, 85), {alert: 'percent', percent: 20}), ['', ''], 'the general 10% doesn’t count');
  deepEqual(story(at(100, 85), {alert: 'stock'}), ['', '']);
  deepEqual(story(at(100, 101), {alert: 'any', settings: {drops: false, rises: false, percent_on: false}}), ['', 'rise 100>101']);
  deepEqual(story([[listing(9, 'sold')], [listing(9)]], {alert: 'stock', settings: {back_in_stock: false}}), ['', 'stock']);
});
test('changing the percentage starts again from today’s price', () =>
  deepEqual(story([...at(100, 104), {items: [listing(104)], alert: 'percent', percent: 3}, [listing(102)], [listing(100)]]), ['', '', '', '', 'percent 104>100']));
test('back in stock', () => {
  const sold = [listing(100, 'sold')], back = [listing(100)];
  deepEqual(story([sold, back]), ['', 'stock']);
  deepEqual(story([sold, back], {settings: {back_in_stock: false}}), ['', '']);
  deepEqual(story([[listing(100)], sold, [listing(90)]]), ['', '', 'stock 100>90'], 'with the change in price');
  deepEqual(story([sold, back, [listing(95)]]), ['', 'stock', ''], 'the same item isn’t in a price email too that day');
  deepEqual(story([[listing(100), listing(110, 'sold', 'Shop B')], [listing(100), listing(110, 'in', 'Shop B')]]), ['', ''], 'another shop already had it');
  deepEqual(story([sold, back, sold, back]), ['', 'stock', '', ''], 'flicking in and out');
  deepEqual(story([sold, back, sold, {items: back, wait: 3 * H}]), ['', 'stock', '', 'stock']);
  deepEqual(story([sold, [listing(100, 'listed')]]), ['', 'listed']);
  deepEqual(story([[listing(100)], [listing(100, 'listed')]]), ['', '']);
});
test('pre-orders and selling out', () => {
  const sold = [listing(100, 'sold')], pre = [listing(100, 'preorder')];
  deepEqual(story([sold, pre]), ['', '']);
  deepEqual(story([sold, pre, pre], {settings: {preorders: true}}), ['', 'pre', '']);
  deepEqual(story([pre, [listing(100)]]), ['', 'stock'], 'released');
  deepEqual(story([[listing(100)], sold]), ['', '']);
  deepEqual(story([[listing(100)], sold, [listing(100)]], {alert: 'any'}), ['', 'sold', 'stock']);
});
test('nothing goes out while emails are off, and nothing piles up', () => {
  const on = {...SET}, off = {...SET, email_on: false};
  const first = plan({settings: off, seen: {}, watches: [watch({alert: 'target', target: 90})]}, facts([listing(100)]), NOW);
  const second = plan({settings: off, seen: first.seen, watches: [watch({alert: 'target', target: 90})]}, facts([listing(80)]), NOW + H);
  deepEqual([second.items, second.hits], [[], []]);
  deepEqual(plan({settings: on, seen: second.seen, watches: [watch()]}, facts([listing(80)]), NOW + 2 * H).items, []);
});
test('a sold-out listing with no price comes last, and never gives a price', () => {
  const none = (store, more) => listing(null, 'sold', store, more), other = {key: 'Y', name: 'Y Tin'};
  const [g] = group({items: [none('Shop B'), listing(90, 'sold', 'Shop C'), listing(100)]}).values();
  deepEqual(g.items.map(i => i.store), ['Shop A', 'Shop C', 'Shop B']);
  equal(g.total, 3);
  const find = f => search(group({items: [none('Shop B', other), listing(50, 'sold')]}), {...newFilters(), stock: ['sold'], ...f}).map(x => x.g.key).join();
  equal(find({sort: 'high'}), 'X,Y');
  equal(find({sort: 'low'}), 'X,Y');
  equal(find({max: '60'}), 'X');
  deepEqual(story([[listing(100)], [none('Shop A')], [listing(100)]], {alert: 'any'}), ['', 'sold', 'stock']);
  const {items} = plan({id: 'p', settings: null, watches: [watch({alert: 'any'})], seen: {1: {stock: 'in', price: 100, told: 100, rule: 'any'}}}, facts([none('Shop A')]), NOW);
  doesNotMatch(JSON.stringify(render({kind: 'alert', detail: {items}}, {site: 'https://s.example/', token: 't'})), /Infinity|NaN|∞|null/);
});
test('old prices aren’t news', () => {
  const late = {'Shop A': {ok: false, last_ok: NOW / 1000 - 7 * 3600}}, go = (seen, w, items) => plan({settings: null, seen, watches: [watch(w)]}, facts(items, NOW, late), NOW);
  const seen = {1: {price: 100, told: 100, stock: 'in', pre: false, rule: ''}};
  deepEqual(go(seen, {}, [listing(80)]), {items: [], hits: [], seen, prices: false});
  deepEqual(go({}, {alert: 'target', target: 85}, [listing(80)]).items, []);
  equal(go({}, {alert: 'target', target: 85}, [listing(80), listing(84, 'in', 'Shop B')]).items[0].store, 'Shop B', 'another shop’s price still counts');
});
test('a product no shop lists keeps its place, and one whose key changed is found through its links', () => {
  const seen = {1: {price: 100, told: 100, stock: 'sold', pre: false, rule: ''}};
  deepEqual(plan({seen, watches: [watch({term: 'gone'})]}, facts([listing(5)]), NOW).seen, seen);
  equal(plan({seen, watches: [watch({term: 'old key', links: ['https://ShopA.example/x']})]}, facts([listing(90)]), NOW).items[0].why, 'stock');
  const groups = group({items: [listing(90)]}), find = finder(groups, {'older key': 'old key', 'old key': 'X', a: 'b', b: 'a'});
  equal(find(watch({term: 'older key'})).key, 'X', 'or through the record of changed keys');
  equal(find(watch({term: 'a'})), undefined);
});
test('several changes: the most useful first', () => {
  const items = ['a', 'b', 'c', 'd'].map((key, n) => listing([90, 50, 70, 10][n], 'in', 'Shop A', {key, name: key}));
  const seen = Object.fromEntries([100, 100, 100, 10].map((p, n) => [n + 1, {price: p, told: p, stock: n === 3 ? 'sold' : 'in', pre: false, rule: ''}]));
  const r = plan({seen, watches: ['a', 'b', 'c', 'd'].map((term, n) => watch({id: n + 1, term, ...(n === 2 ? {alert: 'target', target: 75} : {})}))}, facts(items), NOW);
  deepEqual(r.items.map(i => i.key), ['c', 'd', 'b', 'a']);
  deepEqual(r.hits, [3]);
});

test('summaries go out from 7 am in Sydney, once', () => {
  const sunday = Date.parse('2027-01-16T20:05Z'), who = (summary, more) => ({settings: {...SET, summary}, summary_at: null, ...more}); // 7:05 am on Sunday 17 January
  deepEqual(sydney(sunday), {date: '2027-01-17', day: 'Sun', hour: 7});
  ok(summaryDue(who('weekly'), sunday) && summaryDue(who('daily'), sunday) && summaryDue(who('daily'), sunday + DAY));
  ok(!summaryDue(who('off'), sunday) && !summaryDue(who('weekly'), sunday + DAY) && !summaryDue(who('daily'), sunday - H) && !summaryDue(who('daily'), sunday + 6 * H));
  ok(!summaryDue(who('daily', {summary_at: new Date(sunday).toISOString()}), sunday + H), 'already done today');
  ok(summaryDue(who('daily', {summary_at: new Date(sunday).toISOString()}), sunday + DAY - H / 12));
  ok(summaryDue({settings: null, weekly: true}, sunday) && !summaryDue({settings: null, weekly: false}, sunday), 'the tick box when signing up');
  equal(sydney(Date.parse('2027-07-03T21:05Z')).hour, 7, 'winter time too');
});
const ago = n => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
test('a summary only goes out when something changed', () => {
  const f = {...facts([listing(90), listing(50, 'sold', 'Shop A', {key: 'Y', name: 'Y'})]), past: {X: [[ago(9), 100], [ago(2), 90]]}}, who = {settings: {...SET, summary: 'weekly'}, seen: {}, watches: [watch(), watch({id: 2, term: 'Y'}), watch({id: 3, term: 'Z', label: 'Z'})]};
  deepEqual(summary(who, f, NOW).detail.items.map(i => [i.key, i.was, i.price, i.status]), [['X', 100, 90, 'in'], ['Y', undefined, undefined, 'sold'], ['Z', undefined, undefined, 'gone']]);
  equal(summary({...who, settings: {...SET, summary: 'daily'}}, f, NOW).detail, null, 'no change since yesterday');
  equal(summary(who, {...f, past: {X: [[ago(3), 100], [ago(2), 90]]}}, NOW).detail, null, 'not a week of prices yet');
  const daily = {...who, settings: {...SET, summary: 'daily'}}, kept = (price, hours) => summary({...daily, seen: {1: {last: {price, at: NOW - hours * H}}}}, f, NOW).detail?.items[0].was;
  deepEqual([kept(120, 24), kept(90, 24), kept(120, 60)], [120, undefined, undefined], 'measured from yesterday’s summary, unless one was missed');
  deepEqual(summary(who, f, NOW).prices, {1: {price: 90, at: NOW}});
  const e = render({kind: 'summary', detail: summary(who, f, NOW).detail}, {site: 'https://s.example/', token: 't'});
  equal(e.subject, 'Your watchlist is $10.00 cheaper this week');
  match(e.html, /1 of your 3 items is in stock, for \$90\.00 today\. 1 went down\./);
});

const item = (more = {}) => ({why: 'target', key: 'English|Tin|X & Y', name: 'X & Y Tin', lang: 'English', image: 'https://cdn.shopify.com/a.jpg?v=1', price: 79, store: 'Shop A', status: 'in', shops: 5, at: NOW / 1000, target: 85, ...more});
const mail = (items, more) => render({kind: 'alert', detail: {items}}, {site: 'https://s.example/', token: 'abc', contact: 'help@s.example', runBy: 'Pat <Example>', ...more});
test('the target email', () => {
  const e = mail([item({lowest: 90})]);
  equal(e.subject, 'X & Y Tin is $79.00 at Shop A');
  for (const words of ['It hit your price', 'X &#38; Y Tin', 'In stock at Shop A when we checked at 1:00 pm, 13 January (Sydney time). Your target was $85.00, and this is the lowest price in 90 days.', 'See all 5 shops', 'This alert is now off', 'https://s.example/product?id=English%7CTin%7CX+%26+Y', 'https://s.example/unsubscribe#token=abc', 'https://s.example/alerts', 'help@s.example', 'width=220']) ok(e.html.includes(words), words);
  equal(e.headers['List-Unsubscribe'], '<https://s.example/unsubscribe?token=abc>');
  match(e.text, /Unsubscribe: https:\/\/s\.example\/unsubscribe#token=abc/);
  match(mail([item({slug: 'x-and-y-tin-english'})]).html, /href="https:\/\/s\.example\/product\/x-and-y-tin-english"/); // its own page, once split.mjs has named it
  match(e.html, /Sent by PokePrice, run by Pat &#60;Example&#62;\. Questions\? <a href="mailto:help@s\.example"/);
  match(e.text, /Sent by PokePrice, run by Pat <Example>\. Questions\? help@s\.example/);
});
test('shop wording can’t break out of an email', () => {
  const bad = '<img src=x onerror=alert(1)>"\'&\r\nBcc: x', e = mail([item({name: bad, store: bad, image: 'javascript:alert(1)'})]), many = mail([item({name: bad, store: bad}), item({why: 'drop', name: bad, was: 90})]);
  for (const m of [e, many]) { doesNotMatch(m.html, /<img src=x|javascript:/); doesNotMatch(m.subject, /[\r\n]/); }
  doesNotMatch(e.html, /<img/);
});
test('every kind of news reads properly', () => {
  for (const why of ['target', 'drop', 'rise', 'percent', 'stock', 'listed', 'pre', 'sold', 'now'])
    for (const list of [[item({why, was: 100, target: undefined, status: {listed: 'listed', pre: 'preorder', sold: 'sold'}[why] || 'in'})], [item({why, was: 100}), item({why: 'stock'})]]) {
      const e = mail(list);
      for (const part of [e.subject, e.html, e.text]) doesNotMatch(part, /undefined|NaN|null|\[object/, why);
    }
  equal(mail([item(), item({why: 'drop', was: 90}), item({why: 'stock'})]).subject, 'X & Y Tin is $79.00 at Shop A, and 2 more changes');
  match(mail(Array.from({length: 40}, () => item({why: 'drop', was: 90}))).html, /And 15 more/);
  match(mail([item({why: 'drop', was: 79.05})]).html, /▼ \$0\.05, was \$79\.05/);
  match(render({kind: 'test', detail: {items: []}}, {site: 'https://s.example/', token: 't'}).html, /This is a test/);
});

// ---------- the sender, with a pretend database and email service ----------
function pretend(people, answer = () => 'sent') {
  const log = {mail: [], records: [], updates: []}, saved = new Map(people.map(p => [p.id, {email: p.id + '@example.com', settings: null, weekly: false, token: 'code-' + p.id, turn: 0, seen: {}, price_at: null, summary_at: null, test_at: null, unsent: [], watches: [watch()], ...p}]));
  return {log, saved, mail: async m => { log.mail.push(m); return answer(m, log.mail.length); }, db: {
    work: async after => JSON.parse(JSON.stringify([...saved.values()].filter(p => !after || p.id > after).slice(0, 2))),
    record: async a => {
      const p = saved.get(a.p_user);
      if (p.turn !== a.p_turn) return null;
      log.records.push(a);
      Object.assign(p, {turn: p.turn + 1, seen: a.p_seen, unsent: [...p.unsent, ...a.p_emails], price_at: a.p_price_at || p.price_at, summary_at: a.p_summary_at || p.summary_at, test_at: a.p_tested ? null : p.test_at});
      p.watches.forEach(w => { if (a.p_hits.includes(w.id)) w.alert = null; });
      return p.token;
    },
    update: async (id, change) => { log.updates.push(change); for (const p of saved.values()) p.unsent = p.unsent.filter(e => e.id !== id); },
    tidy: async () => {},
  }};
}
const go = (world, price, more = {}) => run({...facts([listing(price)], more.now || NOW), site: 'https://s.example/', contact: 'c@s.example', now: NOW, pause: 0, ...world, ...more});

test('everyone gets their own email, a page of people at a time', async () => {
  const w = pretend(['a', 'b', 'c', 'd', 'e'].map(id => ({id})));
  await go(w, 100);
  equal(w.log.mail.length, 0);
  const n = w.log.records.length;
  equal(n, 5);
  await go(w, 100);
  equal(w.log.records.length, n, 'nothing changed, so nothing is saved');
  equal((await go(w, 90)).sent, 5);
  deepEqual(w.log.mail.map(m => m.to), ['a', 'b', 'c', 'd', 'e'].map(x => x + '@example.com'));
  ok(w.log.mail.every(m => m.html.includes('code-' + m.to[0])), 'each with their own unsubscribe link');
  await go(w, 90);
  equal(w.log.mail.length, 5, 'and only once');
  await go(w, 80, {addresses: {names: {X: 'x-tin-english'}}, now: NOW + 25 * H});
  match(w.log.mail.at(-1).html, /https:\/\/s\.example\/product\/x-tin-english"/, 'with a link to the product’s own page');
});
test('an email that couldn’t go out is tried again with the same id, and isn’t made twice', async () => {
  let up = false;
  const w = pretend([{id: 'a'}], () => up ? 'sent' : 'later');
  await go(w, 100);
  equal((await go(w, 90)).later, 1);
  up = true;
  equal((await go(w, 90)).sent, 1);
  equal(w.log.mail.length, 2);
  equal(w.log.mail[0].id, w.log.mail[1].id);
  equal(w.log.mail[0].html, w.log.mail[1].html);
});
test('unsubscribing stops emails that were still waiting', async () => {
  const w = pretend([{id: 'a'}], () => 'later');
  await go(w, 100); await go(w, 90);
  w.saved.get('a').settings = {...SET, email_on: false};
  await go(w, 80);
  equal(w.log.mail.length, 1);
});
test('two runs at once can’t both email someone', async () => {
  const w = pretend([{id: 'a'}]);
  await go(w, 100);
  await Promise.all([go(w, 90), go(w, 90)]);
  equal(w.log.mail.length, 1);
});
test('when the day’s emails are used up, the rest wait', async () => {
  const w = pretend(['a', 'b', 'c'].map(id => ({id})), (m, n) => n === 2 ? 'stop' : 'sent');
  await go(w, 100);
  const r = await go(w, 90);
  deepEqual([r.sent, r.later, w.log.mail.length], [1, 2, 2]);
  equal((await go(w, 90)).sent, 2);
});
test('trouble with one person doesn’t stop the others, and says nothing about who', async () => {
  const w = pretend(['a', 'b'].map(id => ({id}))), record = w.db.record, said = [], error = console.error;
  w.db.record = a => { if (a.p_user === 'a') throw Object.assign(new Error('a@example.com is broken'), {said: 'the database answered 500'}); return record(a); };
  console.error = (...x) => said.push(x.join(' '));
  let r; try { r = await go(w, 100); } finally { console.error = error; }
  equal(r.problems, 1);
  equal(w.log.records.length, 1);
  doesNotMatch(said.join(), /@/);
});
test('daily summaries: each covers what changed since the last, and quiet days send nothing', async () => {
  const w = pretend([{id: 'a', settings: {...SET, summary: 'daily', drops: false, percent_on: false}}]), seven = Date.parse('2027-01-13T20:05Z');
  const said = [];
  for (const [n, price] of [100, 95, 95, 105].entries()) { await go(w, price, {now: seven + n * DAY}); await go(w, price, {now: seven + n * DAY + H}); said.push(w.log.mail.map(m => m.subject)); }
  deepEqual(said, [[], ['Your watchlist is $5.00 cheaper since yesterday'], ['Your watchlist is $5.00 cheaper since yesterday'], ['Your watchlist is $5.00 cheaper since yesterday', 'Your watchlist is $10.00 dearer since yesterday']]);
});
test('trouble reaching the database says nothing about where it is', async () => {
  for (const get of [async () => { throw new Error('getaddrinfo ENOTFOUND abc.supabase.co'); }, async () => new Response('{"message":"a@example.com"}', {status: 500})])
    await rejects(database('https://abc.supabase.co', 'key', get).work(), e => !/abc|@|key/.test(e.message + e.said));
});
test('old prices stop the whole run', () => rejects(run({...facts([listing(1)]), ...pretend([{id: 'a'}]), now: NOW + 4 * H}), /too old/));
test('a test email goes out even with alerts off, once', async () => {
  const w = pretend([{id: 'a', test_at: 'x', settings: {...SET, email_on: false}}, {id: 'b', test_at: 'x', watches: []}]);
  equal((await go(w, 100)).sent, 2);
  match(w.log.mail[0].html, /This is a test.*\$100\.00/s);
  match(w.log.mail[1].html, /This is a test\. Watch a product/);
  equal((await go(w, 100)).sent, 0);
});

test('the email service’s answers', async () => {
  const answers = list => { const calls = []; return {calls, send: resend('key', 'PokePrice <a@s.example>', 'c@s.example', async (url, o) => { calls.push(o); const [status, name] = list.shift(); if (!status) throw new Error('offline'); return new Response(JSON.stringify({name}), {status, headers: {'retry-after': '0.01'}}); })}; };
  const quiet = console.error; console.error = () => {};
  const code = process.exitCode;
  try {
    const m = {to: 'x@example.com', id: 'one', ...mail([item()])};
    for (const [list, said, times] of [[[[200]], 'sent', 1], [[[429, 'rate_limit_exceeded'], [200]], 'sent', 2], [[[0], [200]], 'sent', 2], [[[500], [502], [503]], 'later', 3], [[[429, 'daily_quota_exceeded']], 'stop', 1],
      [[[403, 'validation_error']], 'stop', 1], [[[422, 'validation_error']], 'refused', 1], [[[409, 'invalid_idempotent_request']], 'sent', 1], [[[409, 'concurrent_idempotent_requests']], 'later', 1]]) {
      const a = answers([...list]);
      equal(await a.send(m), said, JSON.stringify(list));
      equal(a.calls.length, times);
      ok(a.calls.every(o => o.headers['Idempotency-Key'] === 'one'));
      deepEqual(JSON.parse(a.calls[0].body).to, ['x@example.com']);
    }
  } finally { console.error = quiet; process.exitCode = code; }
});
