// The words and look of every email. Email apps need tables and inline styles.
// Product names come from shops, so they only go in through esc().
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plain = s => String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
export const money = n => '$' + Number(n).toLocaleString('en-AU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const named = i => i.name + (i.lang && i.lang !== 'English' && !i.name.includes(i.lang) ? ` (${i.lang})` : '');
const zone = {timeZone: 'Australia/Sydney'};
const time = s => new Date(s * 1000).toLocaleTimeString('en-AU', {...zone, hour: 'numeric', minute: '2-digit'}).replace(/\s/g, ' ') + ', ' + new Date(s * 1000).toLocaleDateString('en-AU', {...zone, day: 'numeric', month: 'long'}) + ' (Sydney time)';
const INK = '#14162d', MUT = '#555a80', ACC = '#4351c0', GOOD = '#12703b', UP = '#a34708', LINE = '#d3d7ef';
const SHOWN = 25;

// "▼ 21%", or dollars when the change is too small to round to a percent
function move(price, was) {
  if (!was || price === undefined || was === price) return null;
  const p = Math.round(Math.abs(price - was) / was * 100);
  return {text: `${price < was ? '▼' : '▲'} ${p ? p + '%' : money(Math.abs(price - was))}`, colour: price < was ? GOOD : UP, p};
}
const STATUS = {in: 'In stock', listed: 'Check with shop', preorder: 'Pre-order', sold: 'Sold out', gone: 'Not listed now', paused: 'Paused, we no longer check this shop'};
const and = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];

// one product's news: the heading when it's alone, the subject, and a short reason for lists. `one` means it's from a watch of one shop
const there = i => i.one ? ` at ${i.store}` : '', ahead = i => i.status === 'preorder' ? ' on pre-order' : '';
const NEWS = {
  target: i => ['It hit your price', `${i.name} is ${money(i.price)}${ahead(i)} at ${i.store}`, `Reached your ${money(i.target)}${ahead(i)}`],
  drop: i => ['The price dropped', `${i.name} is down to ${money(i.price)} at ${i.store}`, `Was ${money(i.was)}`],
  rise: i => ['The price went up', `${i.name} is up to ${money(i.price)}${there(i)}`, `Was ${money(i.was)}`],
  percent: i => [`The price moved ${move(i.price, i.was).p}%`, `${i.name} is ${i.price < i.was ? 'down' : 'up'} ${move(i.price, i.was).p}% to ${money(i.price)}${there(i)}`, `Was ${money(i.was)}`],
  stock: i => ['It’s in stock again', `${i.name} is in stock at ${i.store}`, 'In stock again'],
  listed: i => ['A shop lists it again', `${i.name} is listed again at ${i.store}`, 'Listed again, check stock'],
  pre: i => ['Pre-orders are open', `Pre-orders are open for ${i.name}${there(i)}`, 'Pre-orders open'],
  sold: i => [i.status === 'sold' ? 'It’s sold out' : 'It’s not in stock any more', `${i.name} is ${i.status === 'sold' ? 'sold out' : 'not in stock any more'}${there(i)}`, i.status === 'sold' ? 'Sold out' : 'Not in stock any more'],
  now: i => ['Your alerts are working', 'Test: your PokePrice alerts are working', STATUS[i.status]],
};
function sentence(i) {
  const at = `when we checked at ${time(i.at)}.`;
  if (i.why === 'sold' && i.one) return i.status === 'sold' ? `${i.store} had sold out ${at}` : `${i.store} didn’t have it in stock ${at}`;
  if (i.why === 'sold') return i.status === 'sold' ? `Every shop we check had sold out ${at}` : `No shop we check had it in stock ${at}`;
  const where = i.status === 'in' ? 'In stock' : i.status === 'preorder' ? 'On pre-order' : i.status === 'sold' ? 'Sold out' : 'Listed, so check the stock with the shop,';
  return `${where} at ${i.store} ${at}` + (i.target ? ` Your target was ${money(i.target)}${i.lowest ? `, and this is the lowest price in ${i.lowest} days` : ''}.` : i.lowest ? ` This is the lowest price in ${i.lowest} days.` : '');
}
// Everything else to say about it: the other reasons, which listing it is when the shop has several, and which watches it came from.
function reasons(i) {
  const listing = x => x.listing ? ` The listing is “${x.listing}”.` : '';
  const also = a => {
    const m = move(a.price, a.was), way = a.price < a.was ? 'down' : 'up', of = `at ${a.store}, for ${money(a.price)}`;
    if (a.why === 'target') return a.same ? `It also reached your target of ${money(a.target)}.` : `It also reached your target of ${money(a.target)}${ahead(a)} ${of}.`;
    if (PRICES.includes(a.why)) return a.same ? `That’s ${way}${m ? ` ${m.text.slice(2)}` : ''} from ${money(a.was)}.` : `It’s also ${way} to ${money(a.price)} at ${a.store}, from ${money(a.was)}.`;
    if (a.why === 'stock') return a.same ? 'It’s in stock again there.' : `It’s also in stock again ${of}.`;
    if (a.why === 'pre') return a.same ? 'Pre-orders have just opened there.' : `Pre-orders are also open ${of}.`;
    return a.why === 'listed' ? `It’s also listed again at ${a.store}, so check the stock with them.` : `It’s ${a.status === 'sold' ? 'sold out' : 'not in stock any more'} at ${a.store}.`;
  };
  return (listing(i) + (i.also || []).map(a => ` ${also(a)}${listing(a)}`).join('') + (i.watching ? ` You watch ${and(i.watching)}.` : '') + (i.release ? ` ${asked(i)}` : '')).trim();
}
// They tapped "Email me when pre-orders open" on a release. A set has many kinds of product, and an email about nothing else says there can be more.
const asked = i => i.release === i.name ? 'You asked to hear about its pre-orders.' : `You asked about ${i.release} pre-orders.`;
const again = i => i.release && i.release !== i.name ? ' We’ll email you again when other kinds of product open.' : '';
const PRICES = ['drop', 'rise', 'percent'];

// ---------- parts ----------
const p = (html, style = '') => `<p style="margin:0 0 20px;${style}">${html}</p>`;
const link = (href, text, style = '') => `<a href="${esc(href)}" style="color:${ACC};${style}">${text}</a>`;
const button = (href, text) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td align="center" bgcolor="${ACC}" style="border-radius:12px"><a href="${esc(href)}" style="display:block;padding:14px 20px;color:#ffffff;font-weight:bold;text-decoration:none">${esc(text)}</a></td></tr></table>`;
function photo(i, size) {
  let u;
  try { u = new URL(i.image); } catch { return ''; }
  if (u.protocol !== 'https:') return '';
  if (u.pathname.includes('/cdn/shop/') || u.hostname === 'cdn.shopify.com') u.searchParams.set('width', String(size * 2));
  return `<img src="${esc(u.href)}" width="${size}" alt="" style="display:block;width:${size}px;height:auto;max-height:${size * 1.4}px;border-radius:10px">`;
}
const row = cells => `<tr>${cells.map(([html, style = '']) => `<td valign="middle" style="padding:12px 0;border-top:1px solid ${LINE};${style}">${html}</td>`).join('')}</tr>`;
const table = rows => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${rows.join('')}</table>`;
const RIGHT = 'text-align:right;font-weight:bold;white-space:nowrap;padding-left:12px;';

function page(heading, body, {site, contact, runBy, unsubscribe, asked = 'You get this because of what you watch on PokePrice.', why}) {
  return `<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#eef0fb">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef0fb"><tr><td align="center" style="padding:24px 12px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:560px;border-radius:16px;font:16px/1.5 Figtree,Arial,sans-serif;color:${INK};text-align:left"><tr><td style="padding:28px 24px 8px">
${p(link(site, 'PokePrice', 'font-size:20px;font-weight:bold;text-decoration:none'))}
<h1 style="margin:0 0 20px;font-size:28px;line-height:1.2">${esc(heading)}</h1>
${body}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font:13px/1.6 Figtree,Arial,sans-serif;color:${MUT}"><tr><td align="center" style="padding:20px 12px 0">
${why ? esc(why) : `${asked} ${link(site + 'alerts', 'Change alerts')} or ${link(unsubscribe, 'unsubscribe')}. Prices don’t include postage.`}${contact ? `<br>Sent by PokePrice${runBy ? `, run by ${esc(runBy)}` : ''}. Questions? ${link('mailto:' + contact, esc(contact))}` : ''}
</td></tr></table>
</td></tr></table>
</body></html>`;
}

// ---------- the emails ----------
export const address = (i, site) => site + (i.slug ? `product/${i.slug}` : `product?${new URLSearchParams({id: i.key})}`);
function news({items}, site) {
  const at = i => address(i, site), [heading, subject] = NEWS[items[0].why](items[0]);
  const off = items.filter(i => i.why === 'target');
  if (items.length === 1) {
    const [i] = items, m = move(i.price, i.was), test = i.why === 'now', more = reasons(i) + again(i);
    const body = (test ? p('This is a test. An alert looks like this, with one of the products you watch:') : '')
      + `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr>${photo(i, 110) && `<td width="126" valign="middle">${photo(i, 110)}</td>`}<td valign="middle"><strong>${esc(i.name)}</strong>`
      + (i.why === 'sold' ? '' : `<div style="font-size:34px;font-weight:bold;line-height:1.2">${money(i.price)}</div>`)
      + (m ? `<div style="color:${m.colour};font-weight:bold;font-size:15px">${m.text}, was ${money(i.was)}</div>` : '') + '</td></tr></table>'
      + p(esc(sentence(i))) + (more ? p(esc(more)) : '') + button(at(i), i.shops > 1 ? `See all ${i.shops} shops` : 'See it on PokePrice')
      + (off.length ? p(`This alert is now off so you don’t get repeats. ${link(at(i), 'Set a new target')}`, `font-size:14px;color:${MUT};`) : '');
    return {heading, subject, body, text: [...(test ? ['This is a test.'] : []), i.name + (i.why === 'sold' ? '' : `: ${money(i.price)}${m ? ` (${m.text}, was ${money(i.was)})` : ''}`), sentence(i), ...(more ? [more] : []), at(i), ...(off.length ? ['This alert is now off so you don’t get repeats.'] : [])]};
  }
  const set = items.every(i => i.why === 'pre' && i.release === items[0].release) && items[0].release, title = set ? `Pre-orders are open for ${set}` : `${items.length} changes on your watchlist`;
  const shown = items.slice(0, SHOWN), left = items.length - shown.length, to = set ? 'releases' : 'watchlist';
  // "Was $110.00, at CardLabs. You watch all shops and CardLabs."
  const why = i => { const more = reasons(set ? {...i, release: ''} : i); return NEWS[i.why](i)[2] + (i.why === 'sold' && !i.one ? '' : `, at ${i.store}`) + (more ? `. ${more}` : ''); };
  const rows = shown.map(i => {
    const m = i.why === 'sold' ? null : move(i.price, i.was);
    return row([[`${link(at(i), esc(i.name), `color:${INK};font-weight:bold`)}<div style="font-size:14px;color:${MUT}">${esc(why(i))}</div>`],
      [i.why === 'sold' ? '' : money(i.price) + (m ? `<div style="font-size:14px;color:${m.colour}">${m.text}</div>` : ''), RIGHT]]);
  });
  return {heading: title, subject: off.length ? `${subject}, and ${plural(items.length - 1, 'more change')}` : title,
    body: table(rows) + (left ? p(`And ${left} more on your watchlist.`) : '') + (set ? p(esc(asked(items[0]) + again(items[0]))) : '') + button(site + to, set ? 'See who has pre-orders' : 'Open your watchlist')
      + p(`Checked at ${esc(time(Math.min(...items.map(i => i.at))))} or later.${off.length ? ' The target alerts above are now off so you don’t get repeats.' : ''}`, `font-size:14px;color:${MUT};`),
    text: [...shown.map(i => `${i.name}: ${i.why === 'sold' ? '' : `${money(i.price)}. `}${why(i)}`), ...(left ? [`And ${left} more.`] : []), ...(set ? [asked(items[0]) + again(items[0])] : []), site + to]};
}

function digest({period, at, items}, site) {
  const span = period === 'daily' ? 'since yesterday' : 'this week', buy = items.filter(i => i.price), known = buy.filter(i => i.was);
  const saved = Math.round(known.reduce((sum, i) => sum + i.price - i.was, 0) * 100) / 100, way = x => x.price && x.was ? x.price - x.was : 0, ways = items.map(i => way(i) || (i.shops || []).map(way).find(Boolean) || 0), down = ways.filter(n => n < 0).length, up = ways.filter(n => n > 0).length;
  const heading = saved ? `Your watchlist is ${money(Math.abs(saved))} ${saved < 0 ? 'cheaper' : 'dearer'} ${span}` : `What changed on your watchlist ${span}`;
  const total = money(buy.reduce((sum, i) => sum + i.price, 0));
  const cost = (buy.length === items.length ? items.length === 1 ? `It would cost ${total} today.` : `All ${items.length} items would cost ${total} today.` : `${buy.length} of your ${items.length} items ${buy.length === 1 ? 'is' : 'are'} in stock, for ${total} today.`)
    + ' ' + [down && `${down} went down`, up && `${up} went up`].filter(Boolean).join(' and ') + '.';
  const shown = items.slice(0, SHOWN), left = items.length - shown.length;
  // someone who watches one shop gets that shop's price. With several watches of a product, the shops go under its name
  const each = i => (i.shops || []).map(x => { const m = move(x.price, x.was); return `${x.store}: ${x.price ? money(x.price) : STATUS[x.status]}${m ? ` (${m.text})` : ''}`; });
  const rows = shown.map(i => { const m = move(i.price, i.was); return row([[esc(i.name) + [...(i.store ? [`At ${i.store}`] : []), ...each(i)].map(x => `<div style="font-size:14px;color:${MUT}">${esc(x)}</div>`).join('')], [i.price ? money(i.price) : `<span style="color:${MUT};font-weight:normal">${STATUS[i.status]}</span>`, RIGHT], [m ? m.text : '', RIGHT + (m ? `color:${m.colour};` : '')]]); });
  return {heading, subject: heading, body: p(cost) + table(rows) + (left ? p(`And ${left} more on your watchlist.`) : '') + button(site + 'watchlist', 'Open your watchlist') + p(`Prices checked at ${esc(time(at))}.`, `font-size:14px;color:${MUT};`),
    text: [cost, ...shown.map(i => { const m = move(i.price, i.was); return [`${i.name}${i.store ? ` at ${i.store}` : ''}: ${i.price ? money(i.price) : STATUS[i.status]}${m ? ` (${m.text})` : ''}`, ...each(i)].join('. '); }), ...(left ? [`And ${left} more.`] : []), site + 'watchlist']};
}

// The weekly price report. Someone's summary comes first when they get one that morning. The shops with the drops are named, and the rises have none.
function weekly({date, at, of, down, up, drops, rises, summary}, site) {
  const own = summary && digest(summary, site), whole = `${site}price-report/${date}`, week = new Date(date).toLocaleDateString('en-AU', {timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long'}).replace(',', '');
  const count = `In the week to ${week}, ${plural(down, 'product')} got cheaper at Australian shops and ${up} got dearer, out of ${of} that five shops or more have in stock.`;
  const from = `In-stock prices from ${time(at)}, postage not included.`, about = r => (r.store ? `At ${r.store}, was` : 'Was') + ` ${money(r.was)}`;
  const parts = [['Biggest price drops', drops], ['Dearer this week', rises]].filter(([, list]) => list.length), h2 = (words, size) => `<h2 style="margin:28px 0 12px;font-size:${size}px;line-height:1.25">${words}</h2>`;
  const rows = list => list.map(r => { const m = move(r.price, r.was); return row([...(r.store ? [[photo(r, 56), 'width:72px;']] : []), [`${link(address(r, site), esc(named(r)), `color:${INK};font-weight:bold`)}<div style="font-size:14px;color:${MUT}">${esc(about(r))}</div>`], [`${money(r.price)}<div style="font-size:14px;color:${m.colour}">${m.text}</div>`, RIGHT]]); });
  return {heading: own ? own.heading : 'Weekly price report', subject: own ? `${own.subject}, plus the price report` : `Pokémon TCG prices this week: ${down} cheaper, ${up} dearer`,
    body: (own ? own.body + h2('Weekly price report', 24) : '') + p(count) + parts.map(([words, list]) => h2(words, 19) + table(rows(list))).join('') + button(whole, 'See the whole report') + p(esc(from), `font-size:14px;color:${MUT};`),
    text: [...(own ? [...own.text, 'Weekly price report'] : []), count, ...parts.flatMap(([words, list]) => [words, ...list.map(r => `${named(r)}: ${money(r.price)} (${move(r.price, r.was).text}). ${about(r)}`)]), `See the whole report: ${whole}`, from],
    asked: 'You get this on Sundays because you asked for our price report.'};
}

export function render({kind, detail}, {site, contact, runBy, token}) {
  // After the #, so opening the link doesn't send the code anywhere. The one in the price report only stops that email.
  const code = token + (kind === 'report' ? '&only=report' : ''), unsubscribe = `${site}unsubscribe#token=${code}`;
  const e = kind === 'report' ? weekly(detail, site) : kind === 'summary' ? digest(detail, site) : detail.items?.length ? news(detail, site)
    : {heading: 'Your alerts are working', subject: 'Test: your PokePrice alerts are working', body: p('This is a test. Watch a product and we’ll email you about its price and stock.') + button(site + 'browse', 'Browse products'), text: ['This is a test. Watch a product and we’ll email you about its price and stock.', site + 'browse']};
  return {subject: plain(e.subject).slice(0, 200), html: page(e.heading, e.body, {site, contact, runBy, unsubscribe, asked: e.asked}),
    text: [e.heading, ...e.text, `Change alerts: ${site}alerts`, `Unsubscribe: ${unsubscribe}`, 'Prices don’t include postage.', ...(contact ? [`Sent by PokePrice${runBy ? `, run by ${runBy}` : ''}. Questions? ${contact}`] : [])].map(plain).join('\n\n'),
    headers: {'List-Unsubscribe': `<${site}unsubscribe?token=${code}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'}};
}

// ---------- for the owner: the listings visitors say are wrong ----------
const SAID = {product: 'A different product', language: 'Another language', amount: 'A different amount', price: 'Wrong price or stock', other: 'Something else'}, HOW = 'https://github.com/v0ssss/pokeprice#looking-after-it';
// Anyone can send a report, so web and email addresses in one are left out. The database keeps the whole note.
const quote = note => note ? `: “${plain(note).replace(/\S*\.\p{L}{2,}\S*/gu, '[link]')}”` : '';
export function reported(listings, gone, {site, contact, runBy}) {
  const heading = `${plural(listings.length, 'listing')} reported as wrong`, left = Math.max(0, listings.length - 50);
  const shown = listings.slice(0, 50).map(i => {
    const times = {};
    for (const {why, note} of i.says) { const line = SAID[why] + quote(note); times[line] = (times[line] || 0) + 1; }
    return {...i, name: named(i), at: address(i, site),
      now: `${i.price < Infinity ? money(i.price) : 'No price'}, ${STATUS[i.status].toLowerCase()}`, says: Object.entries(times).map(([line, n]) => line + (n > 1 ? ` (${n} times)` : ''))};
  });
  const rows = shown.map(i => row([[`${link(i.at, esc(i.name), `color:${INK};font-weight:bold`)}<div style="font-size:14px;color:${MUT}">${esc(i.store)} calls it ${link(i.url, `“${esc(i.title)}”`)}. ${esc(i.now)}</div>${i.says.map(s => `<div>${esc(s)}</div>`).join('')}`]]));
  const more = [left && `And ${left} more, in the reports table in Supabase.`, gone && `${plural(gone, 'other report')} ${gone === 1 ? 'was' : 'were'} about listings that have moved or gone since then.`].filter(Boolean);
  return {subject: heading, html: page(heading, table(rows) + more.map(m => p(m)).join('') + button(HOW, 'How to put one right'),
    {site, contact, runBy, why: 'You get this because you run PokePrice. It comes once a day at most, when someone has reported a listing. Reports are deleted after 90 days.'}),
    text: [heading, ...shown.map(i => [`${i.name}: ${i.at}`, `${i.store} calls it “${i.title}”. ${i.now}. ${i.url}`, ...i.says].map(plain).join('\n')), ...more, `How to put one right: ${HOW}`].join('\n\n')};
}
