// The words and look of every email. Email apps need tables and inline styles.
// Product names come from shops, so they only go in through esc().
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plain = s => String(s ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
export const money = n => '$' + Number(n).toLocaleString('en-AU', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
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
const STATUS = {in: 'In stock', listed: 'Check with shop', preorder: 'Pre-order', sold: 'Sold out', gone: 'Not listed now'};

// one product's news: the heading when it's alone, the subject, and a short reason for lists
const NEWS = {
  target: i => ['It hit your price', `${i.name} is ${money(i.price)} at ${i.store}`, `Reached your ${money(i.target)}`],
  drop: i => ['The price dropped', `${i.name} is down to ${money(i.price)} at ${i.store}`, `Was ${money(i.was)}`],
  rise: i => ['The price went up', `${i.name} is up to ${money(i.price)}`, `Was ${money(i.was)}`],
  percent: i => [`The price moved ${move(i.price, i.was).p}%`, `${i.name} is ${i.price < i.was ? 'down' : 'up'} ${move(i.price, i.was).p}% to ${money(i.price)}`, `Was ${money(i.was)}`],
  stock: i => ['It’s in stock again', `${i.name} is in stock at ${i.store}`, 'In stock again'],
  listed: i => ['A shop lists it again', `${i.name} is listed again at ${i.store}`, 'Listed again, check stock'],
  pre: i => ['Pre-orders are open', `Pre-orders are open for ${i.name}`, 'Pre-orders open'],
  sold: i => [i.status === 'sold' ? 'It’s sold out' : 'It’s not in stock any more', `${i.name} is ${i.status === 'sold' ? 'sold out' : 'not in stock any more'}`, i.status === 'sold' ? 'Sold out' : 'Not in stock any more'],
  now: i => ['Your alerts are working', 'Test: your PokePrice alerts are working', STATUS[i.status]],
};
function sentence(i) {
  const at = `when we checked at ${time(i.at)}.`;
  if (i.why === 'sold') return i.status === 'sold' ? `Every shop we check had sold out ${at}` : `No shop we check had it in stock ${at}`;
  const where = i.status === 'in' ? 'In stock' : i.status === 'preorder' ? 'On pre-order' : i.status === 'sold' ? 'Sold out' : 'Listed, so check the stock with the shop,';
  return `${where} at ${i.store} ${at}` + (i.target ? ` Your target was ${money(i.target)}${i.lowest ? `, and this is the lowest price in ${i.lowest} days` : ''}.` : i.lowest ? ` This is the lowest price in ${i.lowest} days.` : '');
}

// ---------- parts ----------
const p = (html, style = '') => `<p style="margin:0 0 20px;${style}">${html}</p>`;
const link = (href, text, style = '') => `<a href="${esc(href)}" style="color:${ACC};${style}">${text}</a>`;
const button = (href, text) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td align="center" bgcolor="${ACC}" style="border-radius:12px"><a href="${esc(href)}" style="display:block;padding:14px 20px;color:#ffffff;font-weight:bold;text-decoration:none">${esc(text)}</a></td></tr></table>`;
function photo(i, size) {
  let u;
  try { u = new URL(i.image); } catch { return ''; }
  if (u.protocol !== 'https:') return '';
  if (u.pathname.includes('/cdn/shop/') || u.hostname === 'cdn.shopify.com') u.searchParams.set('width', String(size * 2));
  return `<td width="${size + 16}" valign="middle"><img src="${esc(u.href)}" width="${size}" alt="" style="display:block;width:${size}px;height:auto;max-height:${size * 1.4}px;border-radius:10px"></td>`;
}
const row = cells => `<tr>${cells.map(([html, style = '']) => `<td valign="middle" style="padding:12px 0;border-top:1px solid ${LINE};${style}">${html}</td>`).join('')}</tr>`;
const table = rows => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${rows.join('')}</table>`;
const RIGHT = 'text-align:right;font-weight:bold;white-space:nowrap;padding-left:12px;';

function page(heading, body, {site, contact, runBy, unsubscribe}) {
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
You get this because you watch products on PokePrice. ${link(site + 'alerts', 'Change alerts')} or ${link(unsubscribe, 'unsubscribe')}. Prices don’t include postage.${contact ? `<br>Sent by PokePrice${runBy ? `, run by ${esc(runBy)}` : ''}. Questions? ${link('mailto:' + contact, esc(contact))}` : ''}
</td></tr></table>
</td></tr></table>
</body></html>`;
}

// ---------- the emails ----------
function news({items}, site) {
  const at = i => i.slug ? `${site}product/${i.slug}` : `${site}product?${new URLSearchParams({id: i.key})}`, [heading, subject] = NEWS[items[0].why](items[0]);
  const off = items.filter(i => i.why === 'target');
  if (items.length === 1) {
    const [i] = items, m = move(i.price, i.was), test = i.why === 'now';
    const body = (test ? p('This is a test. An alert looks like this, with one of the products you watch:') : '')
      + `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr>${photo(i, 110)}<td valign="middle"><strong>${esc(i.name)}</strong>`
      + (i.why === 'sold' ? '' : `<div style="font-size:34px;font-weight:bold;line-height:1.2">${money(i.price)}</div>`)
      + (m ? `<div style="color:${m.colour};font-weight:bold;font-size:15px">${m.text}, was ${money(i.was)}</div>` : '') + '</td></tr></table>'
      + p(esc(sentence(i))) + button(at(i), i.shops > 1 ? `See all ${i.shops} shops` : 'See it on PokePrice')
      + (off.length ? p(`This alert is now off so you don’t get repeats. ${link(at(i), 'Set a new target')}`, `font-size:14px;color:${MUT};`) : '');
    return {heading, subject, body, text: [...(test ? ['This is a test.'] : []), i.name + (i.why === 'sold' ? '' : `: ${money(i.price)}${m ? ` (${m.text}, was ${money(i.was)})` : ''}`), sentence(i), at(i), ...(off.length ? ['This alert is now off so you don’t get repeats.'] : [])]};
  }
  const title = `${items.length} changes on your watchlist`, shown = items.slice(0, SHOWN), left = items.length - shown.length;
  const rows = shown.map(i => {
    const m = i.why === 'sold' ? null : move(i.price, i.was), [, , why] = NEWS[i.why](i);
    return row([[`${link(at(i), esc(i.name), `color:${INK};font-weight:bold`)}<div style="font-size:14px;color:${MUT}">${esc(why)}${i.why === 'sold' ? '' : `, at ${esc(i.store)}`}</div>`],
      [i.why === 'sold' ? '' : money(i.price) + (m ? `<div style="font-size:14px;color:${m.colour}">${m.text}</div>` : ''), RIGHT]]);
  });
  return {heading: title, subject: off.length ? `${subject}, and ${plural(items.length - 1, 'more change')}` : title,
    body: table(rows) + (left ? p(`And ${left} more on your watchlist.`) : '') + button(site + 'watchlist', 'Open your watchlist')
      + p(`Checked at ${esc(time(Math.min(...items.map(i => i.at))))} or later.${off.length ? ' The target alerts above are now off so you don’t get repeats.' : ''}`, `font-size:14px;color:${MUT};`),
    text: [...shown.map(i => `${i.name}: ${i.why === 'sold' ? '' : `${money(i.price)} at ${i.store}. `}${NEWS[i.why](i)[2]}`), ...(left ? [`And ${left} more.`] : []), site + 'watchlist']};
}

function digest({period, at, items}, site) {
  const span = period === 'daily' ? 'since yesterday' : 'this week', buy = items.filter(i => i.price), known = buy.filter(i => i.was);
  const saved = Math.round(known.reduce((sum, i) => sum + i.price - i.was, 0) * 100) / 100, down = known.filter(i => i.price < i.was).length, up = known.filter(i => i.price > i.was).length;
  const heading = saved ? `Your watchlist is ${money(Math.abs(saved))} ${saved < 0 ? 'cheaper' : 'dearer'} ${span}` : `What changed on your watchlist ${span}`;
  const total = money(buy.reduce((sum, i) => sum + i.price, 0));
  const cost = (buy.length === items.length ? items.length === 1 ? `It would cost ${total} today.` : `All ${items.length} items would cost ${total} today.` : `${buy.length} of your ${items.length} items ${buy.length === 1 ? 'is' : 'are'} in stock, for ${total} today.`)
    + ' ' + [down && `${down} went down`, up && `${up} went up`].filter(Boolean).join(' and ') + '.';
  const shown = items.slice(0, SHOWN), left = items.length - shown.length;
  const rows = shown.map(i => { const m = move(i.price, i.was); return row([[esc(i.name)], [i.price ? money(i.price) : `<span style="color:${MUT};font-weight:normal">${STATUS[i.status]}</span>`, RIGHT], [m ? m.text : '', RIGHT + (m ? `color:${m.colour};` : '')]]); });
  return {heading, subject: heading, body: p(cost) + table(rows) + (left ? p(`And ${left} more on your watchlist.`) : '') + button(site + 'watchlist', 'Open your watchlist') + p(`Prices checked at ${esc(time(at))}.`, `font-size:14px;color:${MUT};`),
    text: [cost, ...shown.map(i => { const m = move(i.price, i.was); return `${i.name}: ${i.price ? money(i.price) : STATUS[i.status]}${m ? ` (${m.text})` : ''}`; }), ...(left ? [`And ${left} more.`] : []), site + 'watchlist']};
}

export function render({kind, detail}, {site, contact, runBy, token}) {
  const unsubscribe = `${site}unsubscribe#token=${token}`; // after the #, so opening the link doesn't send the code anywhere
  const e = kind === 'summary' ? digest(detail, site) : detail.items?.length ? news(detail, site)
    : {heading: 'Your alerts are working', subject: 'Test: your PokePrice alerts are working', body: p('This is a test. Watch a product and we’ll email you about its price and stock.') + button(site + 'browse', 'Browse products'), text: ['This is a test. Watch a product and we’ll email you about its price and stock.', site + 'browse']};
  return {subject: plain(e.subject).slice(0, 200), html: page(e.heading, e.body, {site, contact, runBy, unsubscribe}),
    text: [e.heading, ...e.text, `Change alerts: ${site}alerts`, `Unsubscribe: ${unsubscribe}`, 'Prices don’t include postage.', ...(contact ? [`Sent by PokePrice${runBy ? `, run by ${runBy}` : ''}. Questions? ${contact}`] : [])].map(plain).join('\n\n'),
    headers: {'List-Unsubscribe': `<${site}unsubscribe?token=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'}};
}
