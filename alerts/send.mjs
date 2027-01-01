// Tells people about the products they watch, by email and on their phones, and emails the owner about listings that visitors say are wrong. It runs
// after each price check, on its own, so it can't slow down or break the prices.
//
//     node alerts/send.mjs folder-with-data.json-history.json-names.json-and-price-report.json
//
// The settings come from the environment: see connect() below. Its output is public, so it only ever says how many, never who.
import {existsSync, readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {group, released} from '../docs/data.js';
import {finder, sees, plan, settingsOf, describe, summary, summaryDue, weeklyDue, weeklyNews, sydney} from './plan.mjs';
import {render, reported} from './email.mjs';
import {note, pusher} from './phone.mjs';

const sleep = ms => new Promise(done => setTimeout(done, ms));
// How many people a day get the weekly price report in an email of its own. Resend's free plan takes 100 emails a day, and price alerts and logins need some.
// The rest get it on Monday and Tuesday, so with more than 180 people some would miss out: upgrade before that, then make this bigger.
const REPORTS = 60;

export async function run({data, past, addresses = {}, weekly, db, mail, push, site, contact, runBy, now = Date.now(), hold = true, pause = 150}) {
  if (now / 1000 - data.checked > 3 * 3600) throw new Error('The prices are too old to send alerts about');
  const groups = group(data), facts = {find: finder(groups, addresses.moved), stores: data.stores, past, checked: data.checked, releases: released(data.releases, groups)}, count = {people: 0, sent: 0, later: 0, refused: 0, problems: 0, phones: 0};
  for (const g of groups.values()) g.slug = addresses.names?.[g.key]; // where its page is
  let closed = false, left; // closed: the email service won't take any more for now. left: how many more price reports can go today
  const room = async () => (left ??= await db.weekly(new Date(now - 12 * 3600e3).toISOString(), REPORTS).then(list => REPORTS - list.length, () => { count.problems++; return 0; })) > 0;

  async function deliver(person, token, email) {
    if (closed) { count.later++; return; }
    const result = await mail({to: person.email, id: email.id, ...render(email, {site, contact, runBy, token})});
    if (result === 'stop') closed = true;
    if (result === 'sent') await db.update(email.id, {sent_at: new Date().toISOString()});
    if (result === 'refused') await db.update(email.id, {refused: true});
    count[{sent: 'sent', refused: 'refused'}[result] || 'later']++;
    await sleep(pause);
  }
  // The same alert on each of their phones. One that reached a phone isn't sent again for the sake of another that didn't answer.
  async function ring(person, email) {
    const answers = [], message = note(email);
    for (const phone of person.phones) {
      const answer = await push(phone, message);
      answers.push(answer);
      if (answer === 'sent') count.phones++;
      if (answer === 'gone') await db.forget(phone.id); // they turned notifications off in that browser, or got a new phone
      if (answer === 'refused') count.problems++;
    }
    if (answers.includes('later') && !answers.includes('sent')) count.later++; else await db.update(email.id, {phoned_at: new Date().toISOString()});
  }
  async function pass(person, token, email) {
    if (email.by_phone && person.phones.length) await ring(person, email).catch(e => { count.problems++; console.error('A phone was skipped:', e.said || e.name); }); // the email still goes
    if (email.by_email) await deliver(person, token, email);
  }
  async function turn(all) {
    const person = {...all, phones: push && all.phones || []}, {email_on, report} = settingsOf(person), phones = person.phones.length > 0; // without our key, phones don't count
    // left over from a run that was cut short. Someone who has unsubscribed since then gets none of the emails.
    for (const email of person.unsent) await pass(person, person.token, {...email, by_email: email.by_email && (email.kind === 'test' || email_on && (report || email.kind !== 'report'))});

    const {items, hits, seen, prices} = plan(person, facts, now, {hold}), emails = [];
    const add = (kind, detail, by_email = true, by_phone = false) => emails.push({id: randomUUID(), kind, detail, by_email, by_phone});
    if (items.length) add('alert', {items}, email_on, phones);
    // Their summary, and the weekly price report. Both go in one email when they're due together, and then it doesn't count towards the limit.
    const week = weeklyDue(person, weekly, now), due = week !== 'wait' && summaryDue(person, now), sum = due ? summary(person, facts, now) : {prices: {}}, best = week === 'now' && weeklyNews(weekly);
    for (const [id, last] of Object.entries(sum.prices)) seen[id] = {...seen[id], last};
    if (person.seen.report) seen.report = person.seen.report; // the last one they were sent
    const goes = best && best.drops.length + best.rises.length > 0 && (sum.detail || await room());
    if (goes) {
      add('report', {...best, ...(sum.detail ? {summary: sum.detail} : {})});
      seen.report = best.date;
      if (!sum.detail) left--;
    } else if (sum.detail) add('summary', sum.detail);
    if (person.test_at) {
      const {g, view} = person.watches.map(w => sees(w, facts)).find(x => x.view?.items.length) || {}, i = view?.items[0];
      add('test', {items: g ? [describe(g, {why: 'now', from: i}, past[g.key], data.stores[i.store]?.last_ok || data.checked)] : []}, true, phones);
    }
    if (!emails.length && !due && same(seen, person.seen)) return;
    const token = await db.record({p_user: person.id, p_turn: person.turn, p_seen: seen, p_emails: emails, p_hits: hits, p_tested: Boolean(person.test_at),
      p_price_at: prices ? new Date(now).toISOString() : null, p_summary_at: due ? new Date(now).toISOString() : null});
    if (token) for (const email of emails) await pass(person, token, email); // no token: another run is already looking after this person
  }

  // Tells the owner which listings visitors say are wrong, from 7 am in Sydney and once a day at most. The product, shop and price come from
  // the price file, so a listing we don't have can't get into the email. The rest is what someone wrote: a claim to check, never an instruction.
  async function passOn() {
    const all = await db.reports(new Date(now - 24 * 3600e3).toISOString()), list = all.filter(r => !r.sent_at).slice(0, 200), {date, hour} = sydney(now);
    if (!list.length || hold && (hour < 7 || all.some(r => r.sent_at && sydney(Date.parse(r.sent_at)).date === date))) return;
    const listings = new Map();
    let gone = 0; // moved to another product since then, or not listed any more
    for (const r of list) {
      const g = facts.find({term: r.product, links: []}), i = g?.items.find(i => i.url === r.url);
      if (!i) { gone++; continue; }
      if (!listings.has(i.url)) listings.set(i.url, {name: g.name, lang: g.lang, key: g.key, slug: g.slug, url: i.url, store: i.store, title: i.title, price: i.price, status: i.status, says: []});
      listings.get(i.url).says.push({why: r.why, note: r.note});
    }
    if (listings.size) { // the email service won't send the same id twice, and new reports change it
      const result = await mail({to: contact, id: `reports-${list[0].id}-${list.at(-1).id}-${list.length}`, ...reported([...listings.values()], gone, {site, contact, runBy})});
      if (result !== 'sent') { count[result === 'refused' ? 'refused' : 'later']++; return; }
    }
    await db.passed(list.map(r => r.id), new Date(now).toISOString());
    count.reports = list.length;
  }

  for (let after, page; (page = await db.work(after)).length; after = page.at(-1).id) for (const person of page) {
    count.people++;
    try { await turn(person); } catch (e) { count.problems++; console.error('Skipped one person:', e.said || e.name); }
  }
  if (!closed) await passOn().catch(e => { count.problems++; console.error('The reports weren’t passed on:', e.said || e.name); });
  await db.tidy(new Date(now - 90 * 864e5).toISOString()).catch(() => { count.problems++; });
  return {...count, closed};
}
const order = v => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, order(v[k])])) : v;
const same = (a, b) => JSON.stringify(order(a)) === JSON.stringify(order(b)); // the database gives the parts back in its own order

// ---------- the database ----------
export function database(url, key, get = fetch) {
  async function call(method, path, body) {
    const said = words => Object.assign(new Error(words), {said: words}); // the real message could name someone
    const r = await get(`${url}/rest/v1/${path}`, {method, signal: AbortSignal.timeout(30e3), headers: {apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal'}, ...(body ? {body: JSON.stringify(body)} : {})})
      .catch(() => { throw said('the database didn’t answer'); });
    if (!r.ok) throw said(`the database answered ${r.status}`);
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    work: after => call('POST', 'rpc/alert_work', after ? {p_after: after} : {}),
    record: args => call('POST', 'rpc/record_alerts', args),
    update: (id, change) => call('PATCH', `emails?id=eq.${id}`, change),
    forget: id => call('DELETE', `phones?id=eq.${id}`),
    // the weekly price reports made since then, without the ones that went with a summary
    weekly: (since, limit) => call('GET', `emails?select=id&kind=eq.report&detail-%3Esummary=is.null&made_at=gt.%22${since}%22&limit=${limit}`),
    // the reports from visitors that haven't been passed on, and any that were since then
    reports: since => call('GET', `reports?select=id,product,url,why,note,sent_at&or=(sent_at.is.null,sent_at.gt.%22${since}%22)&order=id&limit=1000`),
    passed: (ids, sent_at) => call('PATCH', `reports?id=in.(${ids})`, {sent_at}),
    tidy: before => Promise.all(['emails', 'reports'].map(table => call('DELETE', `${table}?made_at=lt.${before}`))),
  };
}

// ---------- the email service. Each answers sent, refused (never will be), later (try again next time) or stop (no more for now) ----------
export function resend(key, from, contact, get = fetch) {
  return async ({to, id, subject, html, text, headers}) => {
    for (let tries = 0; tries < 3; tries++) {
      let r;
      try {
        r = await get('https://api.resend.com/emails', {method: 'POST', signal: AbortSignal.timeout(20e3),
          headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': id}, // with the same key, a second try can't send twice
          body: JSON.stringify({from, to: [to], reply_to: contact, subject, html, text, headers})});
      } catch { await sleep(1000); continue; }
      if (r.ok) return 'sent';
      const why = (await r.json().catch(() => ({}))).name || '';
      if (r.status === 409) return why === 'concurrent_idempotent_requests' ? 'later' : 'sent'; // already accepted under this key
      if (/quota/.test(why)) { console.error('The email service’s limit is used up for now'); return 'stop'; }
      if (r.status === 401 || r.status === 403) { console.error('The email service turned us away:', r.status); process.exitCode = 1; return 'stop'; }
      if (r.status === 429 || r.status >= 500) { await sleep(Math.min(Number(r.headers.get('retry-after')) || 1, 10) * 1000); continue; }
      return 'refused';
    }
    return 'later';
  };
}
// the test mailbox that preview.py shows at /_mail
export const mailbox = url => async ({to, subject, html, text, headers}) => {
  const r = await fetch(url + '/api/v1/send', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({From: {Email: 'alerts@example.com', Name: 'PokePrice'}, To: [{Email: to}], Subject: subject, HTML: html, Text: text, Headers: headers})});
  return r.ok ? 'sent' : 'later';
};

export function connect(env) {
  const need = name => env[name]?.trim() || (console.error(`${name} isn’t set`), process.exit(1));
  const site = need('ALERTS_SITE').replace(/\/*$/, '/'), test = env.TEST_MAILBOX;
  const contact = test ? 'support@example.com' : need('ALERTS_CONTACT'), runBy = test ? 'Test Person' : need('ALERTS_RUN_BY'); // Australian law: say who sent it and how to reach them
  const key = env.PUSH_PRIVATE_KEY?.trim(); // without it, nothing goes to phones and the emails carry on
  return {site, contact, runBy, push: key ? pusher(key, test ? 'https://pokeprice.org/' : site) : undefined, db: database(need('SUPABASE_URL').replace(/\/+$/, ''), need('SUPABASE_SECRET_KEY')), mail: test ? mailbox(test) : resend(need('RESEND_API_KEY'), need('ALERTS_FROM'), contact)};
}
export function prices(folder) {
  const read = name => JSON.parse(readFileSync(`${folder}/${name}.json`, 'utf8')), maybe = name => existsSync(`${folder}/${name}.json`) ? read(name) : undefined;
  return {data: read('data'), past: read('history'), addresses: maybe('names'), weekly: maybe('price-report')};
}
export function report({people, sent, later, refused, problems, phones, reports}) {
  console.log(`${people} people checked, ${sent} emails sent, ${later} waiting, ${refused} refused, ${problems} problems${phones ? `, ${phones} phone notifications sent` : ''}${reports ? `, ${reports} reports passed on` : ''}`);
  if (problems) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { report(await run({...prices(process.argv[2]), ...connect(process.env)})); } catch (e) { console.error('Stopped:', e.message); process.exitCode = 1; }
}
