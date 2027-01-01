// Checks every rule about who gets emailed, with made-up prices. Run with: node --test alerts/test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CASES, group, released, search, newFilters} from '../docs/data.js';
import {finder, plan, summary, summaryDue, weeklyDue, weeklyNews, sydney} from './plan.mjs';
import {render} from './email.mjs';
import {run, resend, database} from './send.mjs';
import {note, scramble, pusher, keys} from './phone.mjs';
import {createDecipheriv, createECDH, createHmac, createPublicKey, randomBytes, verify} from 'node:crypto';
import {readFileSync} from 'node:fs';

const {equal, deepEqual, ok, match, doesNotMatch, rejects} = assert;
const NOW = Date.parse('2027-01-13T02:00Z'), H = 3600e3, DAY = 24 * H;
const listing = (price, status = 'in', store = 'Shop A', more = {}) => ({url: `https://${store.replace(' ', '')}.example/${more.key || 'x'}`, store, title: 'X Tin', price, status, image: '', kind: 'sealed', type: 'Tin', set: 'X', lang: 'English', key: 'X', name: 'X Tin', since: 0, ...more});
const id = store => store.toLowerCase().replace(' ', '-');
const FISTS = {name: 'Flowing Fists', date: '2027-02-06', from: '', lang: 'English', set: 'Flowing Fists'};
const facts = (items, now = NOW, stores = {}, releases = [FISTS]) => {
  const data = {checked: now / 1000 - 60, items, sets: [], releases, stores: Object.fromEntries(items.map(i => [i.store, {ok: true, last_ok: now / 1000 - 60, id: id(i.store), ...stores[i.store]}]))}, groups = group(data);
  return {find: finder(groups), stores: data.stores, past: {}, checked: data.checked, releases: released(releases, groups), data};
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
test('“In stock or pre-order opens” on one item covers both, whatever the general settings say', () => {
  const sold = [listing(100, 'sold')], pre = [listing(100, 'preorder')], only = {alert: 'stock', settings: {preorders: false, back_in_stock: false}};
  deepEqual(story([sold, pre, pre, [listing(100)], [listing(100)]], only), ['', 'pre', '', 'stock', ''], 'each once');
  deepEqual(story([pre, pre, [listing(100)]], only), ['', '', 'stock'], 'pre-orders that were open already aren’t news');
  deepEqual(story([[listing(100)], [listing(100), listing(90, 'preorder', 'Shop B')], sold], only), ['', '', ''], 'nor is one while it’s in stock');
  deepEqual(story([sold, pre, sold, pre, sold, pre], only).filter(Boolean).length, 1, 'opening and closing sends one email in 3 hours');
  deepEqual(several([{...ONE, alert: 'stock'}], [[A(9, 'sold'), B(9)], [A(9, 'preorder'), B(9)]]), ['', 'pre 9 Shop A (Shop A)'], 'one shop’s pre-orders count while another has it in stock');
});
test('a target only counts pre-orders when it’s told to', () => {
  const T = {alert: 'target', target: 85}, both = {...T, count_preorders: true}, pre = (price, store) => listing(price, 'preorder', store);
  deepEqual(story([[pre(100)], [pre(80)], [pre(80)]], T), ['', '', '']);
  deepEqual(story([[pre(100)], [pre(80)], [pre(79)]], both), ['', 'target', ''], 'once, then it’s off');
  deepEqual(story([[pre(80)]], both), ['target'], 'already there');
  deepEqual(story([[listing(80, 'sold')], [listing(80, 'listed')]], both), ['', ''], 'sold out and “check with shop” never count');
  deepEqual(story([[listing(80)]], both), ['target'], 'stock still counts');
  deepEqual(story([[pre(80)]], {...both, settings: {targets: false}}), ['']);
  deepEqual(story([[pre(80)]], {...both, settings: {email_on: false}}), ['']);
  const first = (items, w = both) => plan({id: 'p', settings: null, seen: {1: {price: 120, told: 120, stock: 'in', rule: 'target'}}, watches: [watch(w)]}, facts(items), NOW).items[0];
  const [a, b] = [first([listing(84), pre(70, 'Shop B')]), first([listing(99), pre(70, 'Shop B')])];
  deepEqual([a.store, a.status, a.was], ['Shop A', 'in', 120], 'stock at the price beats a cheaper pre-order');
  deepEqual([b.store, b.status, b.price, b.was], ['Shop B', 'preorder', 70, undefined], 'a pre-order isn’t compared with the last price in stock');
  equal(first([pre(70, 'Shop B')], {...both, shop_id: 'shop-a'}), undefined, 'only at the watched shop');
  deepEqual(several([{...ALL, ...both}, {...ONE, alert: 'stock'}], [[A(80, 'sold')], [A(80, 'preorder')]]), ['', 'target 80 Shop A + pre 80 Shop A (all shops, Shop A)'], 'one line, both reasons');
  const old = {...facts([pre(80)]), checked: NOW / 1000 - 7 * 3600, stores: {'Shop A': {id: 'shop-a', last_ok: NOW / 1000 - 7 * 3600}}};
  equal(plan({id: 'p', settings: null, seen: {}, watches: [watch(both)]}, old, NOW).items.length, 0, 'a price from hours ago isn’t news');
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

// ---------- watching one shop ----------
// Someone with several watches of the same product. Gives back each email's lines, with everything that matters in them.
function several(watches, steps, {settings, gap = 15 * 60e3, stores, releases} = {}) {
  let person = {id: 'p', settings: settings ? {...SET, ...settings} : null, seen: {}, price_at: null, watches: watches.map((w, n) => watch({id: n + 1, ...w}))}, now = NOW;
  return steps.map(step => {
    const {items, wait = gap} = Array.isArray(step) ? {items: step} : step;
    now += wait;
    const r = plan(person, facts(items, now, stores?.(now), releases), now);
    person = JSON.parse(JSON.stringify({...person, seen: r.seen, price_at: r.prices ? new Date(now).toISOString() : person.price_at}));
    for (const w of person.watches) if (r.hits.includes(w.id)) w.alert = null;
    return r.items.map(i => [i, ...(i.also || [])].map(x => `${x.why} ${x.price} ${x.store}`).join(' + ') + (i.watching ? ` (${i.watching.join(', ')})` : '') + (i.release ? `, ${i.release}` : '')).join('; ');
  });
}
const A = (price, status, more) => listing(price, status, 'Shop A', more), B = (price, status, more) => listing(price, status, 'Shop B', more), ALL = {}, ONE = {shop_id: 'shop-a'}, TWO = {shop_id: 'shop-b'};

test('a watch of one shop follows the same rules, for that shop only', () => {
  deepEqual(several([TWO], [[A(90), B(100)], [A(80), B(100)], [A(80), B(95)]]), ['', '', 'drop 95 Shop B (Shop B)'], 'another shop’s price says nothing, and its own does even when it isn’t the cheapest');
  deepEqual(several([{...TWO, alert: 'target', target: 95}], [[A(90), B(100)], [A(90), B(95)]]), ['', 'target 95 Shop B (Shop B)'], 'the target is for that shop');
  deepEqual(several([TWO], [[A(90), B(100, 'sold')], [A(90), B(100)]]), ['', 'stock 100 Shop B (Shop B)'], 'back in stock there, though another shop had it all along');
  deepEqual(several([TWO], [[A(90), B(100, 'sold')], [A(90), B(100, 'preorder')]], {settings: {preorders: true}}), ['', 'pre 100 Shop B (Shop B)']);
  deepEqual(several([TWO], [[A(90), B(100)], [A(90), B(100, 'sold')]]), ['', ''], 'selling out is only for Any change');
  deepEqual(several([{...TWO, alert: 'any'}], [[A(90), B(100)], [A(90), B(100, 'sold')]]), ['', 'sold 100 Shop B (Shop B)']);
  deepEqual(several([TWO], [[A(90), B(100)], [A(80), B(100)], [A(90), B(5, 'in', {key: 'Y'})], [A(90), B(70)]]), ['', '', '', 'drop 70 Shop B (Shop B)'], 'if the shop stops listing it, the watch remembers how it was');
});
test('one event that matches two watches is one line', () => {
  deepEqual(several([ALL, ONE], [[A(110), B(120)], [A(99.9), B(120)]]), ['', 'drop 99.9 Shop A (all shops, Shop A)']);
  deepEqual(several([ALL, ONE, TWO], [[A(110), B(120)], [A(99.9), B(120)]]), ['', 'drop 99.9 Shop A (all shops, Shop A)'], 'a watch it doesn’t match isn’t named');
  deepEqual(several([ALL, ONE], [[A(9, 'sold'), B(9, 'sold')], [A(9), B(9, 'sold')]]), ['', 'stock 9 Shop A (all shops, Shop A)']);
  deepEqual(several([{...ALL, alert: 'any'}, {...ONE, alert: 'any'}], [[A(9)], [A(9, 'sold')]]), ['', 'sold 9 Shop A (all shops, Shop A)']);
  deepEqual(several([{...ALL, alert: 'target', target: 95}, {...ONE, alert: 'target', target: 100}], [[A(110)], [A(90)]]), ['', 'target 90 Shop A + target 90 Shop A (all shops, Shop A)'], 'two targets are two reasons');
});
test('different news about one product is still one line, with every reason', () => {
  deepEqual(several([ALL, TWO], [[A(110), B(120, 'sold')], [A(100), B(120)]]), ['', 'stock 120 Shop B + drop 100 Shop A (all shops, Shop B)']);
  deepEqual(several([{...ALL, alert: 'target', target: 90}, ONE], [[A(100)], [A(85)]]), ['', 'target 85 Shop A + drop 85 Shop A (all shops, Shop A)']);
  const X = {key: 'Y', name: 'Y'};
  deepEqual(several([ALL, ONE, {term: 'Y'}], [[A(110), A(50, 'in', X)], [A(100), A(40, 'in', X)]]), ['', 'drop 40 Shop A; drop 100 Shop A (all shops, Shop A)'], 'and another product has its own line');
});
test('the same news never comes twice through two watches', () => {
  const day = items => ({items, wait: DAY});
  // Shop A's price can't be emailed about yet for one watch, but the other's target goes straight away
  deepEqual(several([ALL, {...ONE, alert: 'target', target: 90}, {term: 'Y'}], [[A(100), B(8, 'in', {key: 'Y'})], [A(100), B(7, 'in', {key: 'Y'})], [A(85), B(7, 'in', {key: 'Y'})], day([A(85), B(7, 'in', {key: 'Y'})])]),
    ['', 'drop 7 Shop B', 'target 85 Shop A + drop 85 Shop A (all shops, Shop A)', '']);
  deepEqual(several([ALL, TWO], [[A(100), B(110, 'sold')], [A(100), B(110)], [A(95), B(110)], day([A(95), B(110)])]), ['', 'stock 110 Shop B (Shop B)', '', 'drop 95 Shop A'], 'other news waits for the next day, and isn’t lost');
});
test('a shop flicking in and out of stock sends one email in 3 hours, however it’s watched', () => {
  const out = [A(100, 'sold'), B(100, 'sold')], back = [A(100), B(100, 'sold')], both = [A(100, 'sold'), B(100)];
  for (const watches of [[ALL], [ONE], [ALL, ONE], [ONE, ALL, TWO]]) equal(several(watches, [out, back, out, back, out, back]).filter(Boolean).length, 1, JSON.stringify(watches));
  deepEqual(several([ALL, ONE], [out, back, out, {items: back, wait: 3 * H}]).filter(Boolean).length, 2);
  deepEqual(several([ALL, ONE], [both, [A(100), B(100)], out, back]), ['', 'stock 100 Shop A (Shop A)', '', ''], 'the all-shops watch knows Shop A’s news was just sent');
  deepEqual(several([ALL, ONE], [both, [A(100), B(100)], out, both]), ['', 'stock 100 Shop A (Shop A)', '', 'stock 100 Shop B'], 'but another shop is other news');
});
test('a shop we no longer check pauses its watch, and it carries on if the shop comes back', () => {
  const gone = {...TWO, alert: 'any'};
  deepEqual(several([gone], [[A(90), B(100)], [A(90)], [A(80)], [A(80), B(70)]]), ['', '', '', 'drop 70 Shop B (Shop B)']);
  deepEqual(several([{...ALL, alert: 'target', target: 85}, gone], [[A(90), B(100)], [A(80)]]), ['', 'target 80 Shop A'], 'watching every shop isn’t paused');
});
test('unsubscribed people get nothing, however many watches match', () =>
  deepEqual(several([{...ALL, alert: 'target', target: 95}, {...ONE, alert: 'any'}, TWO], [[A(100), B(100)], [A(90), B(90)], [A(90, 'sold'), B(90, 'sold')], {items: [A(80), B(80)], wait: DAY}], {settings: {email_on: false}}), ['', '', '', '']));
test('a shop with several listings: its cheapest, by name', () => {
  const two = price => [B(50), A(price, 'in', {key: 'X', title: 'X Tin (Pikachu)', url: 'https://a.example/1'}), A(100, 'in', {title: 'X Tin (Eevee)', url: 'https://a.example/2'})];
  const person = {id: 'p', settings: null, seen: {}, watches: [watch(ONE)]}, first = plan(person, facts(two(100)), NOW);
  const [i] = plan({...person, seen: first.seen}, facts(two(90)), NOW + H).items;
  deepEqual([i.why, i.price, i.listing, i.shops], ['drop', 90, 'X Tin (Pikachu)', 2]);
  match(render({kind: 'alert', detail: {items: [i]}}, {site: 'https://s.example/', token: 't'}).text, /In stock at Shop A when we checked at .*\n\nThe listing is “X Tin \(Pikachu\)”\. You watch Shop A\./);
});
test('one shop’s price is only called the lowest in 90 days when no shop was cheaper', () => {
  const past = {X: [[ago(95), 100], [ago(40), 80], [ago(39), 100]]}, lowest = (w, items) => plan({settings: null, seen: {1: {price: 200, told: 200, stock: 'in', rule: ''}}, watches: [watch(w)]}, {...facts(items), past}, NOW).items[0].lowest;
  equal(lowest(TWO, [A(80), B(95)]), undefined);
  equal(lowest(TWO, [A(80), B(79)]), 90);
});

// ---------- asking about a release ----------
// One of the set's products at a shop, on pre-order unless told otherwise. `ago` is how many minutes before they asked it last changed.
const fists = (type, price, shop = 'Shop A', {ago = 9999, key = type, ...more} = {}) => listing(price, 'preorder', shop, {key, name: 'Flowing Fists ' + key, type, set: 'Flowing Fists', since: NOW / 1000 - ago * 60, ...more});
const ASKED = {kind: 'release', term: 'Flowing Fists', since: NOW / 1000}, known = ['Shop A', 'Shop B', 'Shop C'].map(s => listing(1, 'sold', s, {key: 'old', since: 1})); // these shops have been read for years
const asks = (steps, more) => several([ASKED], steps.map(s => Array.isArray(s) ? [...known, ...s] : {...s, items: [...known, ...s.items]}), more);
test('a release: an email when its pre-orders open, and one for each other kind of product', () => {
  const box = fists('Booster Box', 250), etb = fists('Elite Trainer Box', 90, 'Shop B');
  deepEqual(asks([[], [box], [box], [box, fists('Booster Box', 240, 'Shop B')], [box, etb], [box, etb]]), ['', 'pre 250 Shop A, Flowing Fists', '', '', 'pre 90 Shop B, Flowing Fists', ''], 'not for another shop, or twice');
  deepEqual(asks([[], [box, etb]]), ['', 'pre 250 Shop A, Flowing Fists; pre 90 Shop B, Flowing Fists'], 'two kinds at once are one email');
  const silent = {case: fists(CASES, 2500), 'sold out': fists('Booster Box', 250, 'Shop B', {status: 'sold'}), 'another set': listing(5, 'preorder', 'Shop C', {key: 'Y'}), 'another language': fists('Booster Box', 99, 'Shop C', {lang: 'Japanese'})};
  for (const [what, one] of Object.entries(silent)) deepEqual(asks([[], [one]]), ['', ''], what);
  deepEqual(asks([[], [fists('Blister', 20, 'Shop A', {key: 'one'}), fists('Blister', 26, 'Shop B', {key: 'two'}), fists('Blister', 27, 'Shop C', {key: 'two'})]]), ['', 'pre 26 Shop B, Flowing Fists'], 'of several designs, the one most shops have');
});
test('a release: what was open before they asked isn’t news, and what opened since is', () => {
  const first = more => asks([[fists('Booster Box', 250, 'Shop A', more)]])[0];
  equal(first({}), '');
  equal(first({since: 0}), '', 'nor is one we can’t date');
  equal(first({ago: 40}), '');
  equal(first({ago: 20}), 'pre 250 Shop A, Flowing Fists', 'the page they asked on can be a little old');
  equal(first({ago: -5}), 'pre 250 Shop A, Flowing Fists');
  equal(asks([[fists('Booster Box', 250), fists('Booster Box', 240, 'Shop B', {ago: -5})]])[0], '', 'another shop had it open all along');
  equal(asks([[fists('Blister', 20, 'Shop A', {key: 'one'}), fists('Blister', 26, 'Shop B', {key: 'two', ago: -5})]])[0], '', 'and so had another design of the same kind');
  deepEqual(asks([[fists('Booster Box', 250)], [fists('Booster Box', 250), fists('Tin', 30)]]), ['', 'pre 30 Shop A, Flowing Fists'], 'and other kinds are still news');
  equal(several([{...ASKED, since: undefined}], [[...known, fists('Booster Box', 250, 'Shop A', {ago: -5})]])[0], '', 'without the time they asked, nothing on the first look is');
});
test('a release: opening and closing sends one email in 3 hours', () => {
  const box = [fists('Booster Box', 250)];
  equal(asks([[], box, [], box, [], box]).filter(Boolean).length, 1);
  equal(asks([[], box, [], {items: box, wait: 3 * H}]).filter(Boolean).length, 2);
});
test('a release: only shops that answered lately count', () => {
  const box = fists('Booster Box', 250), late = now => ({'Shop A': {last_ok: (now - 7 * H) / 1000}}), then = now => now < NOW + H ? late(now) : {};
  deepEqual(asks([[], [box], {items: [box], wait: H}], {stores: then}), ['', '', 'pre 250 Shop A, Flowing Fists'], 'it’s news once the shop answers');
  deepEqual(asks([[], [box, fists('Booster Box', 260, 'Shop B')]], {stores: late}), ['', 'pre 260 Shop B, Flowing Fists']);
  deepEqual(asks([[box], {items: [box], wait: H}], {stores: then}), ['', ''], 'but not if it was open before they asked');
});
test('a release: nothing once it’s out, off the calendar, or while emails are off', () => {
  const box = [fists('Booster Box', 250)], tomorrow = [{...FISTS, date: '2027-01-14'}];
  deepEqual(asks([[], {items: box, wait: 11 * H}], {releases: tomorrow}), ['', 'pre 250 Shop A, Flowing Fists'], '11:30 pm in Brisbane');
  deepEqual(asks([[], {items: box, wait: 12 * H}], {releases: tomorrow}), ['', ''], 'midnight');
  deepEqual(asks([[], box], {releases: []}), ['', '']);
  deepEqual(plan({seen: {1: {open: ['Tin']}}, watches: [watch(ASKED)]}, facts(box, NOW, {}, []), NOW).seen, {1: {open: ['Tin']}}, 'it carries on if the date comes back');
  deepEqual(asks([[], box], {settings: {email_on: false}}), ['', '']);
  deepEqual(plan({seen: {}, settings: {...SET, email_on: false}, watches: [watch(ASKED)]}, facts(box), NOW).seen, {1: {open: ['Booster Box']}}, 'and it doesn’t pile up');
  deepEqual(asks([[], box], {settings: {preorders: false}}), ['', 'pre 250 Shop A, Flowing Fists'], 'the general setting is for watched products');
});
test('a release and a watched product: one event is one line, sent once', () => {
  const box = [...known, fists('Booster Box', 250)], own = {term: 'Booster Box', alert: 'stock'}, none = [...known, fists('Booster Box', 250, 'Shop A', {status: 'sold'})];
  deepEqual(several([ASKED, own], [none, box, box]), ['', 'pre 250 Shop A, Flowing Fists', '']);
  deepEqual(several([own, ASKED, {...own, shop_id: 'shop-a'}], [none, box, box]), ['', 'pre 250 Shop A (all shops, Shop A), Flowing Fists', '']);
  deepEqual(several([ASKED, {...own, shop_id: 'shop-a'}], [none, box, box]), ['', 'pre 250 Shop A (Shop A), Flowing Fists', ''], 'a release isn’t a watch of every shop');
  deepEqual(several([ASKED, {...own, alert: 'target', target: 260, count_preorders: true}], [none, box]), ['', 'target 250 Shop A + pre 250 Shop A, Flowing Fists']);
});
test('a product with a date of its own isn’t part of its set’s release', () => {
  const early = {name: 'Flowing Fists Build & Battle', date: '2027-01-23', from: '', lang: 'English', keys: ['Build & Battle']}, releases = [FISTS, early], open = [...known, fists('Build & Battle', 45)];
  deepEqual(several([ASKED], [known, open], {releases}), ['', '']);
  deepEqual(several([{...ASKED, term: early.name}], [known, open], {releases}), ['', 'pre 45 Shop A, Flowing Fists Build & Battle']);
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
test('the weekly price report is due on the Sunday morning it’s from, for people who asked for it', () => {
  const report = {date: '2027-01-10', at: Date.parse('2027-01-09T20:10Z') / 1000}, asked = {settings: {...SET, report: true, report_at: '2027-01-05T00:00Z'}, seen: {}}; // 7:10 am on Sunday 10 January in Sydney
  const due = (time, person = {}, r = report) => weeklyDue({...asked, ...person}, r, Date.parse(time));
  deepEqual(['2027-01-09T20:15Z', '2027-01-10T00:59Z', '2027-01-10T01:00Z'].map(t => due(t)), ['now', 'now', ''], 'from 7 am until noon');
  deepEqual([due('2027-01-09T20:15Z', {settings: SET}), due('2027-01-09T20:15Z', {settings: null}), due('2027-01-09T20:15Z', {settings: {...asked.settings, email_on: false}}), due('2027-01-09T20:15Z', {seen: {report: '2027-01-10'}})], ['', '', '', ''], 'not asked, emails off, or had it already');
  deepEqual([due('2027-01-09T20:15Z', {settings: null, report: true, joined: '2027-01-01T00:00Z'}), due('2027-01-09T20:15Z', {seen: {report: '2027-01-03'}})], ['now', 'now'], 'they ticked the box when they signed up, or had last week’s');
  deepEqual(['2027-01-10T20:15Z', '2027-01-11T20:15Z', '2027-01-12T20:15Z', '2027-01-10T04:00Z'].map(t => due(t)), ['now', 'now', '', ''], 'whoever is left over gets it on Monday or Tuesday morning');
  const late = {settings: {...asked.settings, report_at: '2027-01-10T00:30Z'}};
  deepEqual([due('2027-01-10T00:45Z', late), due('2027-01-10T20:15Z', late), due('2027-01-10T20:15Z', {settings: null, report: true, joined: '2027-01-10T05:00Z'})], ['now', '', ''], 'asking on Sunday morning gets it then, and asking later gets the next one');
  deepEqual(['2027-01-16T19:59Z', '2027-01-16T20:01Z', '2027-01-16T21:59Z', '2027-01-16T22:00Z', '2027-01-15T20:01Z'].map(t => due(t, {seen: {report: '2027-01-10'}})), ['', 'wait', 'wait', '', ''], 'the next Sunday, before that one is made');
  deepEqual([due('2027-01-09T20:01Z', {}, {first: '2027-01-10'}), due('2027-01-09T20:01Z', {}, {first: '2027-01-17'}), due('2027-01-09T20:01Z', {}, null)], ['wait', '', ''], 'the very first one');
});
test('a release has no place in a summary', () => {
  const about = (watches, seen = {}) => summary({settings: {...SET, summary: 'weekly'}, seen, watches}, facts([listing(30), fists('Tin', 30)]), NOW);
  deepEqual(about([watch(ASKED)]), {detail: null, prices: {}});
  const both = about([watch(ASKED), watch({id: 2})], {2: {last: {price: 40, at: NOW - 7 * 24 * H}}});
  deepEqual([both.detail.items.map(i => i.name), Object.keys(both.prices)], [['X Tin'], ['2']], 'nor beside a watched product');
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

test('a summary has each product once, whatever the number of watches', () => {
  const who = {settings: {...SET, summary: 'daily'}, watches: [watch(), watch({id: 2, ...TWO}), watch({id: 3, ...ONE}), watch({id: 4, term: 'Y', label: 'Y', shop_id: 'shop-b'}), watch({id: 5, term: 'X', shop_id: 'closed-shop'}), watch({id: 6, term: 'Z', label: 'Z Tin', shop_id: 'closed-shop'})]};
  const f = facts([A(90), B(100), A(5, 'in', {key: 'Y', name: 'Y'}), B(8, 'in', {key: 'Y', name: 'Y'})]), last = price => ({last: {price, at: NOW - DAY}});
  const {detail, prices} = summary({...who, seen: {1: last(90), 2: last(110), 3: last(90), 4: last(10)}}, f, NOW);
  deepEqual(detail.items, [{key: 'Y', name: 'Y', status: 'in', price: 8, was: 10, store: 'Shop B'},
    {key: 'X', name: 'X Tin', status: 'in', price: 90, was: 90, shops: [{status: 'in', price: 90, was: 90, store: 'Shop A'}, {status: 'in', price: 100, was: 110, store: 'Shop B'}]}, {key: 'Z', name: 'Z Tin', status: 'paused'}]);
  deepEqual(Object.keys(prices), ['1', '2', '3', '4']);
  const e = render({kind: 'summary', detail}, {site: 'https://s.example/', token: 't'});
  equal(e.subject, 'Your watchlist is $2.00 cheaper since yesterday');
  for (const words of [/2 of your 3 items are in stock, for \$98\.00 today\. 2 went down\./, /Y at Shop B: \$8\.00 \(▼ 20%\)/, /X Tin: \$90\.00\. Shop A: \$90\.00\. Shop B: \$100\.00 \(▼ 9%\)/, /Z Tin: Paused, we no longer check this shop/]) match(e.text, words);
  const shopOnly = summary({...who, watches: who.watches.slice(0, 2), seen: {1: last(90), 2: last(110)}}, f, NOW);
  equal(render({kind: 'summary', detail: shopOnly.detail}, {site: 'https://s.example/', token: 't'}).subject, 'What changed on your watchlist since yesterday', 'the total hasn’t moved, but a watched shop has');
  equal(summary({...who, watches: [watch(TWO)], seen: {}}, {...f, past: {X: [[ago(9), 200], [ago(5), 90]]}}, NOW).detail, null, 'the price history is about every shop, so it says nothing about one');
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
test('emails about one shop name it and give every reason', () => {
  const drop = item({why: 'drop', target: undefined, was: 110, price: 99.9, store: 'CardLabs', one: true, watching: ['all shops', 'CardLabs']});
  equal(mail([drop]).subject, 'X & Y Tin is down to $99.90 at CardLabs');
  match(mail([drop]).text, /In stock at CardLabs when we checked at .*\n\nYou watch all shops and CardLabs\./);
  match(mail([drop, item({why: 'stock'})]).text, /X & Y Tin: \$99\.90\. Was \$110\.00, at CardLabs\. You watch all shops and CardLabs\./);
  match(mail([item({one: true, watching: ['Shop A'], also: [{why: 'drop', store: 'Shop A', price: 79, was: 100, status: 'in', same: true}, {why: 'stock', store: 'Shop B', price: 95, status: 'in', listing: 'X (new)'}]})]).text,
    /That’s down 21% from \$100\.00\. It’s also in stock again at Shop B, for \$95\.00\. The listing is “X \(new\)”\. You watch Shop A\./);
  equal(mail([item({why: 'sold', status: 'sold', one: true})]).subject, 'X & Y Tin is sold out at Shop A');
  match(mail([item({why: 'sold', status: 'sold', one: true})]).text, /Shop A had sold out when we checked/);
  equal(mail([item({why: 'pre', status: 'preorder', one: true})]).subject, 'Pre-orders are open for X & Y Tin at Shop A');
  doesNotMatch(mail([item({watching: ['<b>x'], also: [{why: 'stock', store: '<b>y', price: 1, status: 'in', listing: '<b>z'}]}), item()]).html, /<b>/);
});
test('a target met by a pre-order says it’s a pre-order', () => {
  const pre = item({status: 'preorder'}), e = mail([pre]);
  equal(e.subject, 'X & Y Tin is $79.00 on pre-order at Shop A');
  match(e.text, /On pre-order at Shop A when we checked at .* Your target was \$85\.00\./);
  match(mail([pre, item({why: 'drop', was: 90})]).text, /Reached your \$85\.00 on pre-order, at Shop A/);
  match(mail([item({why: 'stock', watching: ['Shop B'], also: [{why: 'target', target: 85, store: 'Shop B', price: 80, status: 'preorder'}]})]).text, /It also reached your target of \$85\.00 on pre-order at Shop B, for \$80\.00\./);
  match(mail([item({status: 'preorder', watching: ['Shop A'], also: [{why: 'pre', same: true, store: 'Shop A', price: 79, status: 'preorder'}]})]).text, /Pre-orders have just opened there\. You watch Shop A\./);
});
test('emails about a release', () => {
  const box = item({why: 'pre', status: 'preorder', target: undefined, name: 'Flowing Fists Booster Box', slug: 'box', release: 'Flowing Fists'}), etb = {...box, name: 'Flowing Fists Elite Trainer Box', slug: 'etb', price: 109}, asked = 'You asked about Flowing Fists pre-orders.', again = ' We’ll email you again when other kinds of product open.';
  const one = mail([box]), two = mail([box, etb]), mixed = mail([etb, item({why: 'drop', was: 90}), {...box, release: '30th <b>Party'}]), times = (e, words) => e.text.split(words).length - 1;
  equal(one.subject, 'Pre-orders are open for Flowing Fists Booster Box');
  match(one.text, /On pre-order at Shop A when we checked/);
  equal(times(one, asked + again), 1);
  equal(two.subject, 'Pre-orders are open for Flowing Fists');
  equal(times(two, asked + again), 1);
  equal(times(two, asked), 1, 'once, not on every line');
  match(two.html, /<h1[^>]*>Pre-orders are open for Flowing Fists<\/h1>[^]*product\/box[^]*product\/etb[^]*href="https:\/\/s\.example\/releases"[^>]*>See who has pre-orders/);
  match(two.text, /https:\/\/s\.example\/releases\n/);
  equal(mixed.subject, '3 changes on your watchlist');
  deepEqual([times(mixed, asked), times(mixed, again)], [1, 0], 'and briefly beside other news');
  match(mixed.html, /You asked about 30th &#60;b&#62;Party pre-orders/);
  match(mail([{...box, name: 'Valentine’s Box', release: 'Valentine’s Box'}]).text, /You asked to hear about its pre-orders\.\n/, 'one box has no other kinds');
  equal(mail([{...box, release: undefined}, {...etb, release: undefined}]).subject, '2 changes on your watchlist', 'two watched products aren’t a release');
});
const dropped = (name, price, was, more) => ({key: name, slug: name.toLowerCase().replace(/ /g, '-'), name, type: 'Tin', lang: 'English', image: `https://cdn.shopify.com/${name[0]}.jpg`, total: 9, items: [{store: 'Shop ' + name[0], status: 'in', price}], was, ...more});
const dearer = (name, price, was, more) => ({key: name, slug: name.toLowerCase().replace(/ /g, '-'), name, type: 'Tin', lang: 'English', price, was, shops: 6, ...more});
const REPORT = {date: '2027-01-10', since: '2027-01-03', at: Date.parse('2027-01-09T20:10Z') / 1000, time: '7:10 am', of: 201, down: 28, up: 32, guide: [], newest: '2027-01-10', earlier: [],
  drops: [dropped('A Tin', 70, 100), dropped('B Tin', 80, 100, {lang: 'Japanese'}), dropped('C Tin', 82, 100, {now: 90}), dropped('D Tin', 83, 100, {gone: true}), dropped('E Tin', 84, 100, {now: 0}), dropped('F Tin', 85, 100), dropped('G Tin', 86, 100), dropped('H Tin', 87, 100), dropped('I Tin', 88, 100)],
  rises: [dearer('W Tin', 140, 100), dearer('X Tin', 130, 100, {now: 120}), dearer('Y Tin', 120, 100), dearer('Z Tin', 110, 100), dearer('V Tin', 109, 100)]};
test('the weekly price report email: five drops and three rises, with the date, and no shop named as dear', () => {
  const best = weeklyNews(REPORT), send = {site: 'https://s.example/', contact: 'c@s.example', runBy: 'R', token: 'code'}, e = render({kind: 'report', detail: best}, send);
  deepEqual([best.drops.map(d => d.name[0]).join(''), best.rises.map(d => d.name[0]).join('')], ['ABFGH', 'WYZ'], 'without what has another price by now');
  equal(JSON.stringify(best).length < 2500, true, 'one is kept for each person, so it’s small');
  equal(e.subject, 'Pokémon TCG prices this week: 28 cheaper, 32 dearer');
  for (const [what, part] of [['html', e.html.replace(/<[^>]*>/g, ' ').replace(/ +/g, ' ')], ['text', e.text]]) {
    for (const words of ['Weekly price report', 'In the week to Sunday 10 January, 28 products got cheaper at Australian shops and 32 got dearer, out of 201 that five shops or more have in stock.', 'Biggest price drops', 'At Shop A, was $100.00', 'B Tin (Japanese)', '▼ 30%', 'Dearer this week', '▲ 40%',
      'In-stock prices from 7:10 am, 10 January (Sydney time), postage not included.', 'Sent by PokePrice, run by R', 'c@s.example']) ok(part.includes(words), `${what}: ${words}`);
    doesNotMatch(part, /Shop [WYZ]|undefined|NaN|null|\[object/);
  }
  match(e.html, /You get this on Sundays because you asked for our price report\./);
  for (const link of ['https://s.example/price-report/2027-01-10', 'https://s.example/product/a-tin', 'https://s.example/alerts', 'https://s.example/unsubscribe#token=code&#38;only=report']) ok(e.html.includes(`href="${link}"`), link);
  match(e.text, /See the whole report: https:\/\/s\.example\/price-report\/2027-01-10/);
  match(e.text, /Unsubscribe: https:\/\/s\.example\/unsubscribe#token=code&only=report/);
  equal(e.headers['List-Unsubscribe'], '<https://s.example/unsubscribe?token=code&only=report>');
  equal(e.html.match(/<img/g).length, 5, 'a photo of each drop');
  equal(e.html.match(/<h1/g).length, 1);
  const quiet = render({kind: 'report', detail: {...best, rises: [], down: 1}}, send);
  match(quiet.text, /1 product got cheaper/);
  doesNotMatch(quiet.html, /Dearer this week/);
  const nasty = render({kind: 'report', detail: weeklyNews({...REPORT, drops: [dropped('<img src=x onerror=1>', 70, 100, {image: 'javascript:1', items: [{store: '<b>Shop</b>', price: 70}]})]})}, send);
  doesNotMatch(nasty.html, /<img src=x|<b>Shop|javascript/);
});
test('someone’s summary and the price report are one email, with theirs first', () => {
  const items = [{key: 'X', name: 'My Tin', all: true, status: 'in', price: 90, was: 100}], detail = {...weeklyNews(REPORT), summary: {period: 'weekly', at: REPORT.at, items}}, e = render({kind: 'report', detail}, {site: 'https://s.example/', token: 'code'});
  equal(e.subject, 'Your watchlist is $10.00 cheaper this week, plus the price report');
  match(e.html, /<h1[^>]*>Your watchlist is \$10\.00 cheaper this week<\/h1>.*My Tin.*Open your watchlist.*<h2[^>]*>Weekly price report<\/h2>.*Biggest price drops.*See the whole report/s);
  match(e.text, /My Tin: \$90\.00.*Weekly price report.*A Tin: \$70\.00 \(▼ 30%\)\. At Shop A, was \$100\.00/s);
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
  for (const why of ['target', 'drop', 'rise', 'percent', 'stock', 'listed', 'pre', 'sold']) for (const same of [true, undefined]) for (const status of ['in', 'sold', 'listed', 'preorder']) {
    const {text, html} = mail([item({one: true, watching: ['Shop A', 'Shop B', 'Shop C'], also: [{why, same, status, store: 'Shop B', price: 80, was: 90, target: 85}]})]);
    for (const part of [text, html]) { doesNotMatch(part, /undefined|NaN|null|\[object/, why); match(part, /You watch Shop A, Shop B and Shop C\./); }
  }
  equal(mail([item(), item({why: 'drop', was: 90}), item({why: 'stock'})]).subject, 'X & Y Tin is $79.00 at Shop A, and 2 more changes');
  match(mail(Array.from({length: 40}, () => item({why: 'drop', was: 90}))).html, /And 15 more/);
  match(mail([item({why: 'drop', was: 79.05})]).html, /▼ \$0\.05, was \$79\.05/);
  match(render({kind: 'test', detail: {items: []}}, {site: 'https://s.example/', token: 't'}).html, /This is a test/);
});

// ---------- the sender, with a pretend database and email service ----------
function pretend(people, answer = () => 'sent', reports = []) {
  const log = {mail: [], records: [], updates: [], weekly: [], forgot: []}, saved = new Map(people.map(p => [p.id, {email: p.id + '@example.com', settings: null, weekly: false, token: 'code-' + p.id, turn: 0, seen: {}, price_at: null, summary_at: null, test_at: null, phones: [], unsent: [], watches: [watch()], ...p}]));
  const world = {log, saved, reports, clock: NOW, mail: async m => { log.mail.push(m); return answer(m, log.mail.length); }, db: {
    work: async after => JSON.parse(JSON.stringify([...saved.values()].filter(p => !after || p.id > after).slice(0, 2))),
    record: async a => {
      const p = saved.get(a.p_user);
      if (p.turn !== a.p_turn) return null;
      log.records.push(a);
      log.weekly.push(...a.p_emails.filter(e => e.kind === 'report' && !e.detail.summary).map(e => ({id: e.id, at: world.clock})));
      Object.assign(p, {turn: p.turn + 1, seen: a.p_seen, unsent: [...p.unsent, ...a.p_emails], price_at: a.p_price_at || p.price_at, summary_at: a.p_summary_at || p.summary_at, test_at: a.p_tested ? null : p.test_at});
      p.watches.forEach(w => { if (a.p_hits.includes(w.id)) w.alert = null; });
      return p.token;
    },
    // like alert_work: an alert stays in the list while it still has to go one way or the other
    update: async (id, change) => {
      log.updates.push(change);
      for (const p of saved.values()) p.unsent = p.unsent.map(e => e.id !== id ? e : {...e, ...('phoned_at' in change ? {by_phone: false} : {by_email: false})}).filter(e => e.by_email || e.by_phone);
    },
    forget: async id => { log.forgot.push(id); for (const p of saved.values()) p.phones = p.phones.filter(x => x.id !== id); },
    weekly: async (since, limit) => log.weekly.filter(e => e.at > Date.parse(since)).slice(0, limit),
    tidy: async () => {},
    reports: async since => JSON.parse(JSON.stringify(reports.filter(r => !r.sent_at || r.sent_at > since))),
    passed: async (ids, sent_at) => reports.forEach(r => { if (ids.includes(r.id)) r.sent_at = sent_at; }),
  }};
  return world;
}
const go = (world, price, more = {}) => { world.clock = more.now || NOW; return run({...facts([listing(price)], world.clock), site: 'https://s.example/', contact: 'c@s.example', now: NOW, pause: 0, ...world, ...more}); };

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
test('a release’s pre-orders reach the people who asked, once', async () => {
  const w = pretend([{id: 'a', watches: [watch(ASKED)]}, {id: 'b'}, {id: 'c', watches: [watch(ASKED)], settings: {...SET, email_on: false}}]), box = fists('Booster Box', 250), at = (items, now) => run({...facts([...known, ...items], now), site: 'https://s.example/', contact: 'c@s.example', pause: 0, ...w, now});
  await at([], NOW);
  await at([box], NOW + H);
  deepEqual(w.log.mail.map(m => [m.to, m.subject]), [['a@example.com', 'Pre-orders are open for Flowing Fists Booster Box']]);
  const saved = w.log.records.length;
  await at([box], NOW + 2 * H);
  equal(w.log.mail.length, 1);
  equal(w.log.records.length, saved, 'nothing changed, so nothing is saved');
});
test('two watches and one drop: one email with one line, and nothing the next day', async () => {
  const w = pretend([{id: 'a', watches: [watch(), watch({id: 2, shop_id: 'shop-a'})]}, {id: 'b', watches: [watch({shop_id: 'shop-a'})], settings: {...SET, email_on: false}}]);
  for (const [price, now] of [[100, NOW], [90, NOW + H], [90, NOW + 2 * H], [90, NOW + 26 * H]]) await go(w, price, {now});
  deepEqual(w.log.mail.map(m => [m.to, m.subject]), [['a@example.com', 'X Tin is down to $90.00 at Shop A']]);
  match(w.log.mail[0].text, /You watch all shops and Shop A\./);
  deepEqual(w.log.records.flatMap(r => r.p_emails).map(e => e.detail.items.length), [1]);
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
const SUNDAY = Date.parse('2027-01-09T20:15Z'), ASKS = {...SET, drops: false, percent_on: false, report: true, report_at: '2027-01-05T00:00Z'}, week = more => ({weekly: REPORT, now: SUNDAY, ...more}); // 7:15 am on Sunday 10 January in Sydney
test('the weekly price report goes to the people who asked, once, in one email with their summary', async () => {
  const w = pretend([{id: 'a', settings: ASKS, watches: []}, {id: 'b', settings: {...ASKS, summary: 'weekly'}}, {id: 'c', settings: {...ASKS, summary: 'weekly', report: false}}, {id: 'd'}, {id: 'e', report: true, joined: '2027-01-02T00:00Z', watches: []}]);
  await go(w, 100, {now: SUNDAY - 7 * DAY});
  w.log.mail.length = 0;
  for (const p of w.saved.values()) if (p.seen[1]) p.seen[1].last = {price: 100, at: SUNDAY - 7 * DAY};
  const r = await go(w, 90, week());
  deepEqual(w.log.mail.map(m => [m.to[0], m.subject]), [['a', 'Pokémon TCG prices this week: 28 cheaper, 32 dearer'], ['b', 'Your watchlist is $10.00 cheaper this week, plus the price report'], ['c', 'Your watchlist is $10.00 cheaper this week'], ['d', 'X Tin is down to $90.00 at Shop A'], ['e', 'Pokémon TCG prices this week: 28 cheaper, 32 dearer']]);
  equal(r.sent, 5);
  ok(['a', 'b', 'e'].every(id => w.saved.get(id).seen.report === '2027-01-10'));
  for (const now of [SUNDAY + H, SUNDAY + DAY, SUNDAY + 2 * DAY]) await go(w, 90, week({now}));
  equal(w.log.mail.length, 5, 'never twice');
  const saved = w.log.records.length;
  await go(w, 90, week({now: SUNDAY + 3 * H}));
  equal(w.log.records.length, saved, 'and nothing is saved when nothing changed');
  equal(w.saved.get('b').seen.report, '2027-01-10', 'it stays remembered');
  await go(w, 90, week({now: SUNDAY + 7 * DAY, weekly: {...REPORT, date: '2027-01-17', at: REPORT.at + 7 * 86400}}));
  deepEqual(w.log.mail.slice(5).map(m => m.to[0]), ['a', 'b', 'e'], 'the next week, the next one. Nothing changed on b’s watchlist, so theirs has no summary');
});
test('a summary waits for that morning’s report until 9 am, so there’s one email', async () => {
  const person = (last = 100) => ({settings: {...ASKS, summary: 'weekly'}, seen: {report: '2027-01-03', 1: {stock: 'in', price: 90, told: 90, pre: false, rule: '', last: {price: last, at: SUNDAY - 7 * DAY}}}}), old = {...REPORT, date: '2027-01-03', at: REPORT.at - 7 * 86400}, w = pretend([{id: 'a', ...person()}]);
  await go(w, 90, {weekly: old, now: SUNDAY - 10 * 60e3});
  equal(w.log.mail.length, 0, '7:05 am, before it’s made');
  await go(w, 90, week());
  deepEqual(w.log.mail.map(m => m.subject), ['Your watchlist is $10.00 cheaper this week, plus the price report']);
  const without = pretend([{id: 'a', ...person()}]);
  await go(without, 90, {weekly: old, now: SUNDAY + 2 * H});
  deepEqual(without.log.mail.map(m => m.subject), ['Your watchlist is $10.00 cheaper this week'], 'no report that week');
  const early = pretend([{id: 'a', ...person()}]);
  await go(early, 90, {weekly: {first: '2027-01-17'}, now: SUNDAY - 10 * 60e3});
  equal(early.log.mail.length, 1, 'nothing to wait for until the week of the first one');
});
test('60 people a day get the report, and the rest the next mornings. Going with a summary doesn’t count', async () => {
  const id = n => 'p' + String(n).padStart(3, '0'), w = pretend([...Array.from({length: 5}, (_, n) => ({id: 'a' + n, settings: {...ASKS, summary: 'weekly'}, seen: {1: {stock: 'in', price: 90, told: 90, pre: false, rule: '', last: {price: 100, at: SUNDAY - 7 * DAY}}}})), ...Array.from({length: 150}, (_, n) => ({id: id(n), settings: ASKS, watches: []}))]);
  const counts = [];
  for (const now of [SUNDAY, SUNDAY + H, SUNDAY + 5 * H, SUNDAY + DAY, SUNDAY + DAY + H, SUNDAY + 2 * DAY, SUNDAY + 3 * DAY]) counts.push((await go(w, 90, week({now}))).sent);
  deepEqual(counts, [65, 0, 0, 60, 0, 30, 0]);
  equal(new Set(w.log.mail.map(m => m.to)).size, 155, 'everyone, once each');
});
test('a week with nothing worth a place in the report sends no email', async () => {
  const w = pretend([{id: 'a', settings: ASKS, watches: []}]);
  equal((await go(w, 100, week({weekly: {...REPORT, drops: [dropped('A Tin', 70, 100, {gone: true})], rises: []}}))).sent, 0);
  equal((await go(w, 100, week())).sent, 1);
});
test('switching the report off stops one that was still waiting, and alerts carry on', async () => {
  let up = false;
  const w = pretend([{id: 'a', settings: {...ASKS, drops: true, frequency: 'instant'}}], () => up ? 'sent' : 'later');
  await go(w, 100, {now: SUNDAY - H});
  await go(w, 100, week());
  equal(w.saved.get('a').unsent.map(e => e.kind).join(), 'report');
  w.saved.get('a').settings.report = false;
  up = true;
  w.log.mail.length = 0;
  await go(w, 90, week({now: SUNDAY + H}));
  deepEqual(w.log.mail.map(m => m.subject), ['X Tin is down to $90.00 at Shop A']);
});
test('when today’s count can’t be read, no report goes out and everything else does', async () => {
  const w = pretend([{id: 'a', settings: {...ASKS, drops: true, frequency: 'instant'}}, {id: 'b', settings: ASKS, watches: []}]);
  await go(w, 100, {now: SUNDAY - H});
  w.db.weekly = async () => { throw new Error('no'); };
  const r = await go(w, 90, week());
  deepEqual([w.log.mail.map(m => m.subject), r.problems], [['X Tin is down to $90.00 at Shop A'], 1]);
});
test('the database is asked for today’s reports, without the ones that went with a summary', async () => {
  let asked;
  const list = await database('https://abc.supabase.co', 'key', async (url, o) => { asked = [o.method, decodeURIComponent(url)]; return new Response('[{"id":"1"}]'); }).weekly('2027-01-09T08:15:00.000Z', 60);
  deepEqual([asked, list.length], [['GET', 'https://abc.supabase.co/rest/v1/emails?select=id&kind=eq.report&detail->summary=is.null&made_at=gt."2027-01-09T08:15:00.000Z"&limit=60'], 1]);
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
  const one = pretend([{id: 'a', test_at: 'x', watches: [watch({shop_id: 'closed-shop'}), watch({id: 2, shop_id: 'shop-a'})]}]);
  await go(one, 100);
  match(one.log.mail[0].html, /In stock at Shop A/);
  equal((await go(w, 100)).sent, 0);
});

// ---------- what visitors report, for the owner ----------
const said = (id, more = {}) => ({id, product: 'X', url: 'https://ShopA.example/x', why: 'product', note: '', sent_at: null, ...more});
const heard = async (reports, {now = NOW, answer, ...more} = {}) => { const w = Array.isArray(reports) ? pretend([], answer, reports) : reports, r = await go(w, 100, {now, addresses: {names: {X: 'x-tin-english'}}, ...more}); return {w, r, mail: w.log.mail}; };
test('reports reach the owner once a day, from 7 am in Sydney', async () => {
  const six = Date.parse('2027-01-12T19:59Z'), {w, mail, r} = await heard([said(1)], {now: six});
  deepEqual([mail.length, r.reports], [0, undefined], 'not at 6:59');
  equal((await heard(w, {now: six + 60e3})).r.reports, 1);
  deepEqual([mail[0].to, mail[0].subject, mail[0].headers], ['c@s.example', '1 listing reported as wrong', undefined]);
  w.reports.push(said(2, {why: 'price'}));
  await heard(w, {now: six + 5 * H});
  await heard(w, {now: six + 17 * H - 60e3});
  equal(mail.length, 1, 'the next ones wait');
  await heard(w, {now: six + 24 * H});
  equal(mail.length, 1, 'until 7 the next morning');
  await heard(w, {now: six + 24 * H + 60e3});
  equal(mail.length, 2);
  match(mail[1].html, /Wrong price or stock/);
  doesNotMatch(mail[1].html, /A different product/);
  await heard(w, {now: six + 3 * DAY});
  equal(mail.length, 2, 'and nothing new sends nothing');
  equal((await heard([said(1)], {now: six, hold: false})).mail.length, 1, 'the preview doesn’t wait');
});
test('the email gives our own facts, and each person’s words once, as text without links', async () => {
  const note = '<b>It’s a case</b> see https://bad.example/x or bad.example, me@bad.example or $12.50', {mail, r} = await heard([said(1, {why: 'amount', note}), said(2), said(3), said(4, {url: 'https://ShopA.example/gone'}), said(5, {product: 'never heard of it', url: 'https://bad.example/'})]);
  equal(r.reports, 5);
  const {html, text} = mail[0];
  for (const words of ['1 listing reported as wrong', 'href="https&#58;//s.example/product/x-tin-english"', 'Shop A calls it', '$100.00, in stock', 'A different product (2 times)', '2 other reports were about listings that have moved or gone since then.', 'run PokePrice']) ok(html.includes(words) || html.includes(words.replace('&#58;', ':')), words);
  match(html, /A different amount: “&#60;b&#62;It’s a case&#60;\/b&#62; see \[link\] or \[link\] \[link\] or \$12\.50”/);
  for (const part of [html.replaceAll('<b>', '!!!'), text]) doesNotMatch(part, /bad\.example|!!!|unsubscribe|watch products/i);
  match(text, /X Tin: https:\/\/s\.example\/product\/x-tin-english\nShop A calls it “X Tin”\. \$100\.00, in stock\. https:\/\/ShopA\.example\/x\nA different amount/);
});
test('a listing that has moved since isn’t in the email, and a product with a new name still is', async () => {
  const gone = await heard([said(1, {url: 'https://ShopA.example/gone'})]);
  deepEqual([gone.mail.length, gone.w.reports[0].sent_at], [0, new Date(NOW).toISOString()], 'nothing to say, and it isn’t looked at again');
  equal((await heard([said(1, {product: 'Old X'})], {addresses: {moved: {'Old X': 'X'}}})).mail.length, 1);
});
test('a report that didn’t go is tried again, never twice under one id', async () => {
  let up = false;
  const {w, mail, r} = await heard([said(1)], {answer: () => up ? 'sent' : 'later'});
  deepEqual([r.later, r.problems, r.reports, w.reports[0].sent_at], [1, 0, undefined, null]);
  up = true;
  await heard(w, {now: NOW + H});
  equal(mail[0].id, mail[1].id, 'the email service would refuse the second');
  const more = pretend([], () => 'later', [said(1)]);
  await heard(more); more.reports.push(said(2)); await heard(more);
  ok(more.log.mail[0].id !== more.log.mail[1].id, 'a new report changes it, or it would be marked as sent without being in the email');
  const lots = await heard(Array.from({length: 230}, (_, n) => said(n + 1)));
  deepEqual([lots.r.reports, lots.w.reports.filter(r => !r.sent_at).length], [200, 30], 'at most 200 at a time');
});
test('trouble with the reports doesn’t touch anyone’s alerts', async () => {
  const w = pretend([{id: 'a'}], undefined, [said(1)]), lines = [], error = console.error;
  w.db.reports = async () => { throw new Error('it was a@example.com'); };
  console.error = (...a) => lines.push(a.join(' '));
  try {
    await go(w, 100);
    const r = await go(w, 90);
    deepEqual([r.sent, r.problems], [1, 1]);
  } finally { console.error = error; }
  doesNotMatch(lines.join(), /@/);
  const full = pretend([{id: 'a'}], () => 'stop', [said(1)]);
  await go(full, 100); await go(full, 90);
  equal(full.log.mail.length, 1 + 1, 'and once the email service says stop, it’s left for next time');
});
test('the database is asked for the new reports, and told which ones went', async () => {
  const calls = [], db = database('https://abc.supabase.co', 'key', async (url, o) => { calls.push([o.method, decodeURIComponent(url.split('/rest/v1/')[1]), o.body]); return new Response('[]'); });
  await db.reports('2027-01-12T02:00:00.000Z');
  await db.passed([3, 5], '2027-01-13T02:00:00.000Z');
  await db.tidy('2026-10-15T02:00:00.000Z');
  deepEqual(calls, [['GET', 'reports?select=id,product,url,why,note,sent_at&or=(sent_at.is.null,sent_at.gt."2027-01-12T02:00:00.000Z")&order=id&limit=1000', undefined],
    ['PATCH', 'reports?id=in.(3,5)', '{"sent_at":"2027-01-13T02:00:00.000Z"}'], ['DELETE', 'emails?made_at=lt.2026-10-15T02:00:00.000Z', undefined], ['DELETE', 'reports?made_at=lt.2026-10-15T02:00:00.000Z', undefined]]);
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

// ---------- phone notifications ----------
const KEY = randomBytes(32).toString('base64url'), FCM = 'https://fcm.googleapis.com/fcm/send/abc:def', APPLE = 'https://web.push.apple.com/QGp';
// A browser with keys of its own. read() unscrambles what it was sent, the way a browser does (RFC 8291 and RFC 8188).
function browser(endpoint = FCM) {
  const own = createECDH('prime256v1'), auth = randomBytes(16), hmac = (key, ...parts) => { const h = createHmac('sha256', key); parts.forEach(p => h.update(p)); return h.digest(); };
  own.generateKeys();
  return {id: 'phone-' + endpoint.slice(8, 11), endpoint, p256dh: own.getPublicKey('base64url'), auth: auth.toString('base64url'), read(box) {
    const salt = box.subarray(0, 16), theirs = box.subarray(21, 21 + box[20]), rest = box.subarray(21 + box[20]);
    const mixed = hmac(salt, hmac(hmac(auth, own.computeSecret(theirs)), 'WebPush: info\0', own.getPublicKey(), theirs, '\x01'));
    const open = createDecipheriv('aes-128-gcm', hmac(mixed, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16), hmac(mixed, 'Content-Encoding: nonce\0\x01').subarray(0, 12));
    open.setAuthTag(rest.subarray(-16));
    const text = Buffer.concat([open.update(rest.subarray(0, -16)), open.final()]);
    equal(text.at(-1), 2, 'the last part is marked as the last');
    return text.subarray(0, -1).toString();
  }};
}
test('a notification is scrambled the way the standard’s own example is', () => {
  const b = s => Buffer.from(s, 'base64url'); // RFC 8291, section 5 and appendix A
  equal(scramble('When I grow up, I want to be a watermelon', {p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg'},
    {own: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: b('DGv6ra1nlYgDCS1FRnbzlw')}).toString('base64url'),
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('only the browser it’s for can read it, and it’s different every time', () => {
  const a = browser(), b = browser(), words = 'X Tin · Pokémon ＆ ポケモン', box = scramble(words, a);
  equal(a.read(box), words);
  let read; try { read = b.read(box); } catch { /* as it should be */ }
  equal(read, undefined);
  ok(!scramble(words, a).equals(box));
});
test('each is signed with our key, says what the service needs, and uses one pass for each service', async () => {
  const calls = [], push = pusher(KEY, 'https://s.example/', async (url, o) => { calls.push([url, o]); return new Response('', {status: 201}); }), a = browser(), b = browser(APPLE);
  for (const p of [a, a, b]) equal(await push(p, {title: 'Hi'}), 'sent');
  const [[url, o], [, again], [there, other]] = calls, h = o.headers, [, t, k] = /^vapid t=([\w.-]+), k=([\w-]+)$/.exec(h.Authorization), [head, claim, mark] = t.split('.'), said = JSON.parse(Buffer.from(claim, 'base64url')), key = Buffer.from(k, 'base64url');
  deepEqual([url, there, o.method, o.redirect, h['Content-Encoding'], h.TTL, h.Urgency], [FCM, APPLE, 'POST', 'error', 'aes128gcm', '43200', 'high']);
  deepEqual(JSON.parse(a.read(o.body)), {title: 'Hi'});
  deepEqual(JSON.parse(Buffer.from(head, 'base64url')), {typ: 'JWT', alg: 'ES256'});
  deepEqual([said.aud, said.sub], ['https://fcm.googleapis.com', 'https://s.example/']);
  ok(said.exp * 1000 > Date.now() + H && said.exp * 1000 < Date.now() + DAY, 'for less than a day');
  equal(k, keys(KEY).open, 'the public key, never the private one');
  ok(verify('sha256', Buffer.from(`${head}.${claim}`), {key: createPublicKey({format: 'jwk', key: {kty: 'EC', crv: 'P-256', x: key.subarray(1, 33).toString('base64url'), y: key.subarray(33).toString('base64url')}}), dsaEncoding: 'ieee-p1363'}, Buffer.from(mark, 'base64url')));
  equal(again.headers.Authorization, h.Authorization);
  equal(JSON.parse(Buffer.from(other.headers.Authorization.split('.')[1], 'base64url')).aud, 'https://web.push.apple.com');
  ok(!JSON.stringify(calls.map(([u, c]) => [u, c.headers])).includes(KEY));
  for (const wrong of ['', 'abc', keys(KEY).open]) assert.throws(() => pusher(wrong, 'https://s.example/'), /PUSH_PRIVATE_KEY/);
});
test('nothing is sent anywhere but the services browsers use, and the database has the same list', async () => {
  let calls = 0;
  const push = pusher(KEY, 'https://s.example/', async () => { calls++; return new Response(''); }), good = browser();
  for (const endpoint of ['https://example.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.example.com/x', 'https://fcm.googleapis.com:8443/x', 'https://me@fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://notify.windows.com/x', 'https://a.b.push.apple.com/x', 'nonsense', '', null])
    equal(await push({...good, endpoint}, {}), 'gone', String(endpoint));
  for (const bad of [{p256dh: 'abc'}, {p256dh: 'B' + 'A'.repeat(86)}, {p256dh: null}]) equal(await push({...good, ...bad}, {}), 'gone', JSON.stringify(bad));
  equal(calls, 0);
  const all = ['https://fcm.googleapis.com/fcm/send/a', 'https://jmt17.google.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://wns2-sg2p.notify.windows.com/w/?token=a', 'https://web.push.apple.com/a'];
  for (const endpoint of all) equal(await push({...good, endpoint}, {}), 'sent', endpoint);
  const list = text => /\((fcm\\\.googleapis.*?apple\\\.com)\)/.exec(text)[1];
  equal(list(readFileSync(new URL('phone.mjs', import.meta.url), 'utf8')), list(readFileSync(new URL('../supabase/migrations/20270101010000_phones.sql', import.meta.url), 'utf8')));
});
test('the notification services’ answers', async () => {
  const quiet = console.error, said = []; console.error = (...x) => said.push(x.join(' '));
  try {
    for (const [list, answer, times] of [[[201], 'sent', 1], [[200], 'sent', 1], [[404], 'gone', 1], [[410], 'gone', 1], [[403], 'refused', 1], [[400], 'refused', 1], [[413], 'refused', 1], [[429, 201], 'sent', 2], [[0, 201], 'sent', 2], [[500, 503, 502], 'later', 3]]) {
      let n = 0;
      const push = pusher(KEY, 'https://s.example/', async () => { const status = list[n++]; if (!status) throw new Error('offline'); return new Response('', {status, headers: {'retry-after': '0.01'}}); });
      equal(await push(browser(), {title: 'Hi'}), answer, String(list));
      equal(n, times);
    }
  } finally { console.error = quiet; }
  equal(said.length, 3);
  doesNotMatch(said.join(), /abc|def|fcm\/send/, 'the log never has anyone’s address');
});

const PRICED = ['drop', 'rise', 'percent']; // these always come with the earlier price
const told = (items, id = 'n1') => note({id, detail: {items}});
test('what a notification says, for every kind of news', () => {
  const says = more => told([item(more)]).body;
  deepEqual([says({price: 79, target: 80}), says({price: 79, target: 80, status: 'preorder'}), says({why: 'drop', was: 90}), says({why: 'rise', was: 70}), says({why: 'rise', was: 70, one: true}), says({why: 'percent', was: 158}), says({why: 'percent', was: 50}), says({why: 'percent', was: 50, one: true}),
    says({why: 'stock'}), says({why: 'listed', status: 'listed'}), says({why: 'pre', status: 'preorder'}), says({why: 'sold', status: 'sold'}), says({why: 'sold', status: 'listed', one: true}), says({why: 'now'})],
  ['At your price: $79.00 at Shop A', 'At your price: $79.00 on pre-order at Shop A', 'Down to $79.00 at Shop A, was $90.00', 'Up to $79.00, was $70.00', 'Up to $79.00 at Shop A, was $70.00', 'Down 50% to $79.00 at Shop A, was $158.00', 'Up 58% to $79.00, was $50.00', 'Up 58% to $79.00 at Shop A, was $50.00',
    'In stock again at Shop A for $79.00', 'Listed again at Shop A. Check the stock with them', 'Pre-orders are open at Shop A for $79.00', 'Sold out', 'Not in stock any more at Shop A', 'Your alerts are working. It’s $79.00 at Shop A']);
  for (const why of ['target', 'drop', 'rise', 'percent', 'stock', 'listed', 'pre', 'sold', 'now']) for (const more of [{}, ...(PRICED.includes(why) ? [] : [{was: undefined}]), {one: true}, {image: undefined, slug: undefined, lang: ''}])
    for (const n of [told([item({why, was: 100, ...more})]), told([item({why, was: 100, ...more}), item({why: 'stock'})])]) doesNotMatch(JSON.stringify(n), /undefined|NaN|null|\[object/, why);
});
test('one product names it and opens its page, several open the watchlist, and a set’s pre-orders open the calendar', () => {
  const one = told([item({slug: 'x-tin-english', at: 1700000000})]);
  deepEqual([one.to, one.tag, one.at], ['/product/x-tin-english', 'n1', 1700000000]);
  match(one.title, /X & Y Tin/);
  const two = told([item({why: 'drop', was: 90, at: 5}), item({why: 'stock', at: 3})]);
  deepEqual([two.title, two.body, two.to, two.at], ['2 changes on your watchlist', 'X & Y Tin: down to $79.00 at Shop A, was $90.00\nX & Y Tin: in stock again at Shop A for $79.00', '/watchlist', 3]);
  const many = told(Array.from({length: 9}, () => item({why: 'stock'})));
  deepEqual([many.body.split('\n').length, many.body.split('\n').at(-1)], [4, 'And 6 more']);
  equal(told(Array.from({length: 4}, () => item({why: 'stock'}))).body.split('\n').length, 4, 'four fit, so none are left off');
  const set = told([1, 2].map(() => item({why: 'pre', status: 'preorder', release: 'Flowing Fists'})));
  deepEqual([set.title, set.to], ['Pre-orders are open for Flowing Fists', '/releases']);
  deepEqual(told([]).to, '/browse');
});
test('a notification stays small, uses a shop’s own small photo, and a shop’s wording can’t send people elsewhere', () => {
  const long = item({name: '<b>ポケモン</b>\n'.repeat(80), store: 'S'.repeat(300), slug: 'x'.repeat(900), image: 'https://cdn.shopify.com/' + 'a'.repeat(900)}), big = told(Array.from({length: 25}, () => long));
  ok(Buffer.byteLength(JSON.stringify(big)) < 3000, 'services take 4,096 bytes at most');
  const one = told([long]);
  ok(Buffer.byteLength(JSON.stringify(one)) < 3000);
  equal(one.to, '/watchlist');
  doesNotMatch(one.title, /\n/);
  const icon = image => told([item({image})]).icon;
  equal(icon('https://cdn.shopify.com/a.jpg?v=1'), 'https://cdn.shopify.com/a.jpg?v=1&width=192');
  equal(icon('https://shop.example/cdn/shop/files/a.jpg'), 'https://shop.example/cdn/shop/files/a.jpg?width=192');
  for (const image of ['', undefined, 'http://cdn.shopify.com/a.jpg', 'https://shop.example/a.jpg', 'javascript:alert(1)']) equal(icon(image), undefined, String(image));
});

// A pretend notification service. `answer` says what it does with each.
const ringer = (answer = () => 'sent') => { const calls = []; return {calls, push: async (phone, message) => { calls.push([phone.id, message]); return answer(phone, calls.length); }}; };
const phones = (...ids) => ids.map(id => ({id}));
test('an alert goes to someone’s email and their phones, or to just one of them', async () => {
  const off = {...SET, email_on: false}, r = ringer(), w = pretend([{id: 'a', phones: phones('a1', 'a2')}, {id: 'b', phones: phones('b1'), settings: off}, {id: 'c'}, {id: 'd', settings: off}]);
  await go(w, 100, r);
  deepEqual([r.calls.length, w.log.mail.length], [0, 0]);
  const done = await go(w, 90, r);
  deepEqual([done.sent, done.phones, done.problems], [2, 3, 0]);
  deepEqual(w.log.mail.map(m => m.to), ['a@example.com', 'c@example.com']);
  deepEqual(r.calls.map(([id]) => id), ['a1', 'a2', 'b1']);
  match(r.calls[0][1].body, /^Down to \$90\.00 at Shop A, was \$100\.00$/);
  equal(r.calls[0][1].tag, w.log.mail[0].id, 'the alert’s own id, so sending it again replaces it');
  await go(w, 90, r);
  deepEqual([r.calls.length, w.log.mail.length], [3, 2], 'once');
});
test('without our key, phones don’t count: nobody is told that way and nothing waits for them', async () => {
  const w = pretend([{id: 'a', phones: phones('a1')}, {id: 'b', phones: phones('b1'), settings: {...SET, email_on: false}}]);
  await go(w, 100);
  const done = await go(w, 90);
  deepEqual([done.sent, done.phones], [1, 0]);
  deepEqual(w.log.records.flatMap(x => x.p_emails).map(e => e.by_phone), [false]);
});
test('an alert that matches two watches is one line on the phone, and a shop flicking in and out sends one in 3 hours', async () => {
  const r = ringer(), w = pretend([{id: 'a', phones: phones('a1'), settings: {...SET, email_on: false}, watches: [watch(), watch({id: 2, shop_id: 'shop-a'})]}]);
  const at = (status, now) => run({...facts([listing(100, status)], now), site: 'https://s.example/', contact: 'c@s.example', pause: 0, ...w, ...r, now});
  for (const [n, status] of ['sold', 'in', 'sold', 'in', 'sold', 'in'].entries()) await at(status, NOW + n * 15 * 60e3);
  deepEqual(r.calls.map(([, m]) => m.body), ['In stock again at Shop A for $100.00']);
  equal(w.log.mail.length, 0);
});
test('a browser that has turned them off is forgotten, and the rest still get theirs', async () => {
  const r = ringer(p => p.id === 'a1' ? 'gone' : 'sent'), w = pretend([{id: 'a', phones: phones('a1', 'a2')}]);
  await go(w, 100, r);
  const done = await go(w, 90, r);
  deepEqual([w.log.forgot, done.phones, done.sent, done.problems], [['a1'], 1, 1, 0]);
  await go(w, 80, {...r, now: NOW + 25 * H});
  deepEqual(r.calls.map(([id]) => id), ['a1', 'a2', 'a2']);
});
test('a phone that couldn’t be reached is tried again with the same alert, and the email isn’t sent twice', async () => {
  let up = false;
  const r = ringer(() => up ? 'sent' : 'later'), w = pretend([{id: 'a', phones: phones('a1')}]);
  await go(w, 100, r);
  const first = await go(w, 90, r);
  deepEqual([first.sent, first.later, first.phones], [1, 1, 0]);
  up = true;
  const second = await go(w, 90, r);
  deepEqual([second.sent, second.phones, w.log.mail.length], [0, 1, 1]);
  deepEqual(r.calls[0], r.calls[1]);
  await go(w, 90, r);
  equal(r.calls.length, 2);
});
test('an email that’s waiting doesn’t ring the phone again', async () => {
  let up = false;
  const r = ringer(), w = pretend([{id: 'a', phones: phones('a1')}], () => up ? 'sent' : 'later');
  await go(w, 100, r); await go(w, 90, r);
  up = true;
  await go(w, 90, r);
  deepEqual([r.calls.length, w.log.mail.length], [1, 2]);
});
test('one phone that got it is enough: another that didn’t answer doesn’t make it ring twice', async () => {
  const r = ringer(p => p.id === 'a1' ? 'later' : 'sent'), w = pretend([{id: 'a', phones: phones('a1', 'a2')}]);
  await go(w, 100, r); await go(w, 90, r); await go(w, 90, r);
  deepEqual(r.calls.map(([id]) => id), ['a1', 'a2']);
});
test('trouble with a phone never stops the email or the next person', async () => {
  const quiet = console.error, said = []; console.error = (...x) => said.push(x.join(' '));
  const r = ringer(p => { if (p.id === 'a1') throw new Error(`${FCM} a@example.com`); return 'refused'; }), w = pretend([{id: 'a', phones: phones('a1')}, {id: 'b', phones: phones('b1')}]);
  let done; try { await go(w, 100, r); done = await go(w, 90, r); } finally { console.error = quiet; }
  deepEqual([done.sent, done.phones, done.problems], [2, 0, 2]);
  doesNotMatch(said.join(), /@|abc/);
});
test('unsubscribing stops the emails and not the phone, and turning off the phone stops that', async () => {
  const r = ringer(() => 'later'), w = pretend([{id: 'a', phones: phones('a1')}], () => 'later'), a = w.saved.get('a');
  await go(w, 100, r); await go(w, 90, r);
  deepEqual([r.calls.length, w.log.mail.length], [1, 1]);
  a.settings = {...SET, email_on: false};
  await go(w, 90, r);
  deepEqual([r.calls.length, w.log.mail.length], [2, 1], 'the phone is tried again, and the email isn’t');
  a.phones = [];
  await go(w, 80, {...r, now: NOW + 25 * H});
  deepEqual([r.calls.length, w.log.mail.length], [2, 1], 'neither');
  deepEqual(w.log.records.at(-1).p_emails, []);
});
test('a test alert reaches both, and summaries and the weekly report stay as emails', async () => {
  const r = ringer(), w = pretend([{id: 'a', test_at: 'x', phones: phones('a1'), settings: {...SET, email_on: false}}]);
  await go(w, 100, r);
  deepEqual([w.log.mail.length, r.calls.length, r.calls[0][1].body], [1, 1, 'Your alerts are working. It’s $100.00 at Shop A']);
  const s = ringer(), v = pretend([{id: 'a', phones: phones('a1'), settings: {...ASKS, summary: 'weekly'}}]);
  await go(v, 100, {...s, now: SUNDAY - 7 * DAY});
  await go(v, 90, {...s, ...week()});
  deepEqual(v.log.records.flatMap(x => x.p_emails).map(e => [e.kind, e.by_email, e.by_phone]), [['report', true, false]]);
  equal(s.calls.length, 0);
});
test('the database is asked to forget one phone at a time', async () => {
  const calls = [], db = database('https://abc.supabase.co', 'key', async (url, o) => { calls.push([o.method, url.split('/rest/v1/')[1]]); return new Response(''); });
  await db.forget('00000000-0000-0000-0000-0000000000d1');
  deepEqual(calls, [['DELETE', 'phones?id=eq.00000000-0000-0000-0000-0000000000d1']]);
});
