// Alerts: the "Email me when" choices, the Alerts and emails page, recent alerts and unsubscribing. Phone notifications have phone.js.
import * as account from './account.js';
import * as config from './config.js';
import {h, put, svg, shape, money, price, plural, day, productLink} from './ui.js';
import {inStock, preorder, atShops, meets, towards, isOut} from './data.js';
import {form, field, stop} from './forms.js';
import {section as phones} from './phone.js';

let site; // the parts of the site these pages use: see the end of app.js
export const use = parts => { site = parts; };
const title = t => { document.title = `${t}, PokePrice`; };
const sending = config.ALERTS === 'on'; // until then these pages say so, rather than promise an email that won't come
const me = () => account.rings() ? 'Notify me' : 'Email me', tell = () => account.rings() ? 'notify' : 'email'; // alerts go to their phones too, or only there
const silent = s => !s.email_on && !account.rings();
const number = v => Number(String(v).replace(/[$,%\s]/g, ''));
const dayOf = time => day(Math.floor((Date.parse(time) - new Date(time).getTimezoneOffset() * 60e3) / 864e5));

// ---------- one item's alert ----------
const KINDS = {target: 'Price reaches', percent: 'Price moves by', stock: 'In stock or pre-order opens', any: 'Any change'};
export const says = w => w.kind === 'release' ? 'Pre-orders open' : ({target: `${money(Number(w.target))} or less${w.count_preorders ? ', in stock or on pre-order' : ''}`, percent: `Moves by ${Number(w.percent)}%`, stock: KINDS.stock, any: KINDS.any})[w.alert]
  || (w.hit_at && w.target ? `${money(Number(w.target))} or less, sent ${dayOf(w.hit_at)}` : '');

// how a release someone asked about is going
export const going = r => !r ? 'It isn’t in the release calendar now' : isOut(r) ? 'Out now, so there are no more emails about it' : r.pre ? `Pre-orders at ${plural(r.pre, 'shop')}` : 'No pre-orders yet';

// The parts of the form for one item. `item` is what to save when it isn't on the watchlist yet, and `done` runs after saving. With a `shop`, it's
// only about that shop. `about` says what the chosen kind does, and how it stands now.
let forms = 0;
function choices(g, item, done) {
  const shop = item.shop, w = account.find('product', item.term, item.shop_id), view = g && (item.shop_id ? atShops(g, [item.shop_id]) : g), now = view && inStock(view), pre = view && preorder(view), s = account.settings;
  let kind = w?.alert || 'target';
  const about = h('p', {class: 'says', id: 'alert-' + ++forms}), note = h('p', {class: 'sm warn'}), part = (label, more) => field(label, {inputmode: 'decimal', autocomplete: 'off', class: 'in num', 'aria-describedby': about.id, ...more});
  const target = part('Your price ($)', {name: 'target', value: w?.target ? Number(w.target).toFixed(2) : null, placeholder: now && now.price >= 2 ? Math.floor(now.price * .9) : null});
  const percent = part('Change of at least (%)', {name: 'percent', value: w?.percent ? Number(w.percent) : 10});
  const stock = !g ? '' : now ? shop ? `It’s ${money(now.price)} there now.` : `The cheapest in stock now is ${money(now.price)} at ${now.store}.` : shop ? 'It isn’t in stock there right now.' : 'It isn’t in stock anywhere right now.';
  const too = h('input', {type: 'checkbox', autocomplete: 'off', checked: Boolean(w?.count_preorders), onchange: () => draw()}), count = h('label', {class: 'ck'}, too, 'Count pre-orders too');
  const chips = Object.entries(KINDS).map(([k, label]) => h('button', {class: 'chip', type: 'button', onclick: () => { kind = k; draw(); }}, label));
  function draw() {
    chips.forEach((c, n) => c.setAttribute('aria-pressed', Object.keys(KINDS)[n] === kind));
    for (const [k, f] of Object.entries({target, percent})) { f.box.hidden = k !== kind; f.input.required = k === kind; }
    count.hidden = kind !== 'target';
    const t = number(target.input.value), p = number(percent.input.value), met = t > 0 && view && meets(view, {target: t, count_preorders: too.checked});
    const ahead = pre && (too.checked || !now) ? shop ? ` It’s ${money(pre.price)} there on pre-order.` : ` The cheapest pre-order is ${money(pre.price)} at ${pre.store}.` : '';
    about.textContent = kind === 'target' ? met ? `It’s already ${money(met.price)}${met === pre ? ' on pre-order' : ''} at ${met.store}, so we’d ${tell()} you straight away.`
      : `We ${tell()} you once, when ${shop || 'a shop'} has it in stock${too.checked ? ' or on pre-order' : ''} at ${t > 0 ? money(t) : 'your price'} or less. ${stock}${ahead}`
      : kind === 'percent' ? `We ${tell()} you when the ${shop ? `price at ${shop}` : 'lowest price'} moves ${p > 0 ? p + '%' : 'that much'} or more, up or down, since your last alert.`
      : kind === 'stock' ? `We ${tell()} you when ${shop || 'a shop'} has it in stock or opens pre-orders. ${now ? `It’s in stock now, so we’d only ${tell()} you after it sells out.` : pre ? `Pre-orders are open now${shop ? '' : ` at ${pre.store}`}, so we’d ${tell()} you when it’s in stock.` : ''}` : `We ${tell()} you when the ${shop ? `price at ${shop}` : 'lowest price'} goes up or down, or it sells out, comes back or opens for pre-order${shop ? ' there' : ''}.`;
    const off = !s || !account.user ? '' : silent(s) ? 'Your email alerts are all off, so this won’t be sent. ' : kind === 'target' && !s.targets ? 'Target price alerts are off in your settings, so this won’t be sent. ' : '';
    note.hidden = !off;
    put(note, off, off && h('a', {href: '/alerts'}, 'Turn them on'));
  }
  target.input.addEventListener('input', draw);
  percent.input.addEventListener('input', draw);
  draw();
  const save = async change => {
    const row = account.find('product', item.term, item.shop_id);
    if (row) await account.edit(row, change); else await account.add({...item, ...change});
  };
  return {
    about, chips: h('div', {class: 'chips', role: 'group', 'aria-label': `${me()} when`}, chips),
    form: form('Save alert', async () => {
      const t = Math.round(number(target.input.value) * 100) / 100, p = Math.round(number(percent.input.value) * 10) / 10;
      if (kind === 'target' && !(t > 0 && t < 1e6)) throw stop('Type a price, such as 85 or 84.95.');
      if (kind === 'percent' && !(p >= 1 && p <= 90)) throw stop('Type a percentage from 1 to 90.');
      const change = {alert: kind, target: kind === 'target' ? t : null, percent: kind === 'percent' ? p : null, count_preorders: kind === 'target' && too.checked};
      if (!account.user) return site.watchPrompt({...item, ...change}, g);
      await save(change);
      done();
      site.toast(`Alert saved: ${says(change).toLowerCase()}${shop ? ` at ${shop}` : ''}.`);
    }, (save, problem) => [h('div', {class: 'alert-fields'}, target.box, percent.box, save), problem, count, note, !sending && h('p', {class: 'warn sm'}, 'Alert emails aren’t switched on yet. Save your alert now, and it starts when they are.')]),
    remove: w && (w.alert || w.target) && h('button', {class: 'b q', type: 'button', onclick: async () => {
      try { await save({alert: null, target: null, percent: null, count_preorders: false}); } catch (e) { return site.toast(account.explain(e)); }
      done();
      site.toast('Alert removed. Your general settings apply to this item now.');
    }}, 'Remove this alert')};
}
const state = w => !w ? null : w.alert ? `On now: ${says(w).toLowerCase()}.` : w.hit_at && w.target ? `We told you on ${dayOf(w.hit_at)}, when it reached ${money(Number(w.target))}, so this alert is off. Save it again to hear about the next time.`
  : ['Watching with your ', h('a', {href: '/alerts'}, 'general alert settings'), '. Choose something here to use that instead.'];

// on the product page
export function panel(g, item) {
  const single = () => account.watches.some(w => w.kind === 'product' && w.term === g.key && w.shop_id);
  const box = h('section', {class: 'alert-band band w8'}), key = () => { const w = account.find('product', g.key); return JSON.stringify([account.user?.id, single(), w?.id, w?.alert, w?.target, w?.percent, w?.count_preorders, w?.hit_at, account.settings, account.rings()]); };
  let drawn;
  box.sync = again => {
    if (!again && (drawn === key() || drawn && box.contains(document.activeElement))) return; // leave a half-filled form alone
    drawn = key();
    const now = state(account.find('product', g.key)), title = h('h2', {tabindex: -1}, `${me()} when it ${inStock(g) ? 'drops' : 'changes'}`);
    const {about, chips, form, remove} = choices(g, item, () => { box.sync(true); box.querySelector('h2').focus({preventScroll: true}); });
    put(box, h('div', null, title, about, now && h('p', {class: 'now-on'}, now), single() && h('p', {class: 'mut sm'}, 'This is for all shops. Change an alert for one shop on ', h('a', {href: '/watchlist'}, 'your watchlist'), '.')), h('div', null, chips, form, remove));
  };
  box.sync();
  return box;
}
// in a window, from the watchlist, the Alerts page and the message after watching something
export function edit(w, g = site.known(w.term)) {
  const now = state(w), shop = w.shop_id && site.shopName(w.shop_id), {about, chips, form, remove} = choices(g, {...w, shop}, () => { site.closeAsk(); document.querySelector(`[data-target="${w.id}"]`)?.focus({preventScroll: true}); });
  site.ask(shop ? `At ${shop}, ${tell()} me when` : `${me()} when`, h('p', {class: 'mut'}, w.label, now && h('span', {class: 'own'}, now)), chips, form, about, remove,
    h('button', {class: 'b q full bare', type: 'button', onclick: () => site.closeAsk()}, 'Cancel'),
    h('button', {class: 'b q full danger', type: 'button', onclick: () => { site.closeAsk(); site.unwatch(w); }}, 'Remove from watchlist'));
}

// ---------- on the watchlist ----------
// What we email them about, from their settings
export function hears(s = account.settings, on = sending) {
  if (!s) return null;
  if (!on) return 'Alert emails aren’t switched on yet.';
  if (silent(s)) return ['Your email alerts are all off. ', h('a', {href: '/alerts'}, 'Turn them on')];
  const about = [s.drops && s.rises ? 'a price changes' : s.drops ? 'a price drops' : s.rises ? 'a price goes up' : s.percent_on && `a price moves by ${Number(s.percent)}%`, s.back_in_stock && 'something is back in stock', s.preorders && 'pre-orders open'].filter(Boolean);
  return [about.length ? `We ${tell()} you when ${new Intl.ListFormat('en-AU', {type: 'disjunction'}).format(about)}. ` : `We only ${tell()} you about the alerts you set here. `,
    !s.targets && account.watches.some(w => w.alert === 'target') && 'Target price alerts are off. ', h('a', {href: '/alerts'}, 'Change this')];
}
// A price to wait for, under a product on their shelf. It's saved when they leave the field or press Enter. Any other kind of alert is in words in its
// place, and both lead to the window with every kind. `line` is one way they watch something: see items() in account-pages.js. sync() brings it up to
// date, and leaves a price they're still typing alone.
const NONE = {alert: null, target: null, percent: null, count_preorders: false};
const typedAs = w => w.alert !== 'target' ? '' : Number(w.target) % 1 ? Number(w.target).toFixed(2) : String(Number(w.target));
let saving = Promise.resolve(), drawing = false; // one save at a time, so two quick changes can't get mixed up
export function redrawn(draw) { drawing = true; draw(); drawing = false; } // a field that's only being drawn again mustn't save what's in it
export function priceAsk({w: {id}, shop}, name) {
  const about = ` for ${name}${shop ? ` at ${shop}` : ''}`, mine = () => account.watches.find(w => w.id === id);
  // someone looking at another app hasn't left the field: it still has the focus
  const q = h('input', {class: 'in num', id: 'price-' + id, name: 'target', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Not set', 'aria-describedby': 'goes-' + id, onblur: () => { if (!drawing && document.activeElement !== q) typed(); }});
  const save = change => saving = saving.then(async () => {
    const w = mine();
    if (!w || w.alert === change.alert && typedAs(w) === typedAs(change)) return;
    const {alert, target, percent, count_preorders} = w;
    try { await account.edit(w, change); } catch (e) { if (document.activeElement !== q) q.value = typedAs(w); return site.toast(account.explain(e)); }
    site.toast(change.alert ? `Alert saved: ${says(change).toLowerCase()}${shop ? ` at ${shop}` : ''}.` : 'Alert removed. Your general settings apply to this item now.', {label: 'Undo', run: () => save(alert ? {alert, target, percent, count_preorders} : NONE)});
  });
  function typed() {
    const w = mine(), asked = q.value.trim(), t = Math.round(number(asked) * 100) / 100;
    if (!w || !q.isConnected) return;
    if (asked && !(t > 0 && t < 1e6)) { q.value = typedAs(w); return site.toast('Type a price, such as 85 or 84.95.'); }
    const change = asked ? {alert: 'target', target: t, percent: null, count_preorders: w.count_preorders} : NONE;
    q.value = typedAs(change);
    save(change);
  }
  const open = (cls, ...inside) => h('button', {class: cls, type: 'button', 'aria-haspopup': 'dialog', 'data-target': id, onclick: async () => { typed(); await saving; if (mine()) edit(mine()); }}, ...inside);
  const more = open('b q', 'More', h('span', {class: 'hide'}, ` alert choices${about}`)), words = h('div', {class: 'goes', id: 'goes-' + id});
  const again = w => h('button', {class: 'link', type: 'button', onclick: async e => {
    const here = document.activeElement === e.currentTarget;
    await save({alert: 'target', target: Number(w.target), percent: null, count_preorders: w.count_preorders});
    if (here) more.focus({preventScroll: true}); // this button has gone
  }}, 'Turn it on again', h('span', {class: 'hide'}, about));
  const box = h('form', {class: 'price-ask', onsubmit: e => { e.preventDefault(); typed(); if (matchMedia('(pointer:coarse)').matches) q.blur(); }}); // a phone's keyboard is over what it says next
  let kind;
  box.sync = ({w, view, best, met}) => {
    const other = w.alert && w.alert !== 'target' ? says(w) : '', on = w.alert === 'target', way = on && view ? towards(view, w) : null;
    if (kind !== other) {
      kind = other;
      put(box, other ? [h('span', {class: 'fld'}, `${me()} when`), open('in', h('span', null, other), h('b', null, 'Edit', h('span', {class: 'hide'}, ` the alert${about}`)))] : [h('label', {for: q.id}, `${me()} at ($)`, h('span', {class: 'hide'}, about)), q, more, words]);
    }
    if (other) return;
    if (document.activeElement !== q || number(q.value) === number(typedAs(w))) q.value = typedAs(w);
    const from = i => i && i !== best && `${money(i.price)}${i.status === 'preorder' ? ' on pre-order' : ''} at ${i.store}`; // when the tag has another price on it
    box.setAttribute('class', met ? 'price-ask is-hit' : 'price-ask');
    put(words, (met || way) && h('div', {class: 'target-bar', 'aria-hidden': 'true'}, svg({}, shape('rect', {width: met ? '100%' : (way.share * 100).toFixed(1) + '%', height: '100%'}))),
      met ? h('p', {class: 'to-go'}, 'At your price now') : way ? h('p', {class: 'to-go'}, price(way.left), ' to go') : on && h('p', {class: 'to-go'}, `Waiting for stock${w.count_preorders ? ' or a pre-order' : ''}`),
      from(met || way?.best) && h('p', null, met ? '' : 'From ', from(met || way.best)),
      on ? w.count_preorders && h('p', null, 'Pre-orders count too.') : w.hit_at && w.target ? [h('p', null, `We told you on ${dayOf(w.hit_at)}, when it reached ${money(Number(w.target))}, so this alert is off.`), again(w)] : h('p', null, 'Your general settings apply.'));
  };
  return box;
}

// ---------- the Alerts and emails page ----------
export function menu(here) {
  const nav = h('nav', {class: 'sn', 'aria-label': 'Settings'}, [['profile', 'Profile', '/settings'], ['security', 'Security', '/settings?go=security'], ['alerts', 'Alerts and emails', '/alerts'], ['data', 'Your data', '/settings?go=data']]
    .map(([id, name, href]) => h('a', {href, 'aria-current': id === here ? 'page' : null}, name)));
  queueMicrotask(() => { const a = nav.querySelector('[aria-current]'); nav.scrollLeft = a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2; }); // on phones it's a row that scrolls
  return nav;
}

export function alerts() {
  title('Alerts and emails');
  const s = account.settings, head = h('h1', {tabindex: -1}, 'Alerts and emails');
  if (!s || account.state !== 'ready') {
    put(site.main, head, h('div', {class: 'set'}, menu('alerts'), account.state === 'failed' || account.state === 'ready'
      ? h('div', {class: 'col'}, h('p', {class: 'mut', role: 'alert'}, 'We couldn’t load your alerts. Check your connection, then try again.'), h('div', null, h('button', {class: 'b', type: 'button', onclick: () => account.refresh()}, 'Try again')))
      : h('p', {class: 'mut', role: 'status'}, 'Loading your alerts…')));
    return;
  }
  const save = async (change, undo) => { try { await account.saveSettings(change); return true; } catch (e) { undo(); site.toast(account.explain(e)); return false; } };
  const flip = (name, label, after = () => {}) => {
    const b = h('button', {class: 'tg', type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': String(account.settings[name]), onclick: () => {
      const on = b.getAttribute('aria-checked') !== 'true', set = v => { b.setAttribute('aria-checked', String(v)); after(v); };
      set(on);
      save({[name]: on}, () => set(!on));
    }});
    return b;
  };
  const row = (name, label, about, extra) => h('div', {class: 'sw'}, h('div', null, h('h3', null, label), h('p', {class: 'mut sm'}, about), extra), flip(name, label));

  const paused = h('p', {class: 'warn sm', role: 'status'}), pause = on => { paused.textContent = on ? '' : account.rings() ? 'All emails are off. Your alerts still come as phone notifications.' : 'All alerts, summaries and price reports are off. Nothing below is sent until you turn this back on.'; paused.hidden = on; };
  pause(s.email_on);
  const amount = h('input', {class: 'in num', name: 'percent', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Percentage', value: Number(s.percent), onchange: async () => {
    const n = Math.round(number(amount.value) * 10) / 10, back = () => { amount.value = Number(account.settings.percent); };
    if (!(n >= 1 && n <= 90)) { back(); return site.toast('Type a percentage from 1 to 90.'); }
    amount.value = n;
    if (await save({percent: n}, back)) site.toast(`Saved. We’ll ${tell()} you about changes of ${n}% or more.`);
  }});

  const WHEN = {off: 'No summary emails.', daily: 'Every day at 7 am Sydney time, only if something changed.', weekly: 'Sundays at 7 am Sydney time, only if something changed.'};
  const about = h('p', {class: 'mut sm', role: 'status'}), choose = v => { sums.forEach(b => b.setAttribute('aria-pressed', b.value === v)); about.textContent = WHEN[v]; };
  const sums = [['off', 'Off'], ['daily', 'Daily'], ['weekly', 'Weekly']].map(([v, t]) => h('button', {type: 'button', value: v, onclick: () => { const was = account.settings.summary; choose(v); save({summary: v}, () => choose(was)); }}, t));
  choose(s.summary);
  const often = h('select', {class: 'in', autocomplete: 'off', onchange: () => { const was = account.settings.frequency; save({frequency: often.value}, () => { often.value = was; }); }}, h('option', {value: 'daily'}, account.rings() ? 'At most once a day' : 'At most one email a day'), h('option', {value: 'instant'}, 'As soon as it changes'));
  often.value = s.frequency;

  const own = account.watches.filter(w => says(w)), dates = site.releases(own.filter(w => w.kind === 'release').map(w => w.term)), cell = (label, ...content) => h('td', {role: 'cell'}, h('span', {class: 'lab mut sm'}, label), ...content);
  const list = !own.length ? h('p', {class: 'mut'}, `None yet. Open a product and use “${me()} when” to ask for something different there.`)
    : h('table', {class: 'wl', role: 'table', 'aria-label': 'Alerts on single items'}, h('thead', {role: 'rowgroup'}, h('tr', {role: 'row'}, ['Item', `${me()} when`, 'Now'].map(t => h('th', {scope: 'col', role: 'columnheader'}, t)), h('th', {scope: 'col', role: 'columnheader', class: 'r'}, 'Alert'))),
      h('tbody', {role: 'rowgroup'}, own.map(w => {
        if (w.kind === 'release') return h('tr', {role: 'row'}, h('th', {scope: 'row', role: 'rowheader'}, h('a', {class: 'nm', href: '/releases'}, h('span', {class: 'ttl'}, w.label)), h('span', {class: 'own'}, 'Everything in this release')),
          cell(`${me()} when`, says(w)), cell('Now', going(dates.find(r => r.name === w.term))),
          h('td', {role: 'cell', class: 'r'}, h('button', {class: 'b q', type: 'button', onclick: () => site.unwatch(w)}, 'Remove', h('span', {class: 'hide'}, ` the alert for ${w.label} pre-orders`))));
        const g = site.groups.get(w.term), shop = w.shop_id && site.shopName(w.shop_id), off = shop && !site.checks(w.shop_id), view = g && !off && (shop ? atShops(g, [w.shop_id]) : g), hit = view && meets(view, w), now = hit || view && inStock(view);
        return h('tr', {role: 'row'}, h('th', {scope: 'row', role: 'rowheader'}, g ? h('a', {class: 'nm', href: productLink(g)}, h('span', {class: 'ttl'}, g.name)) : h('span', {class: 'ttl'}, w.label), shop && h('span', {class: 'own'}, `At ${shop}`)),
          cell(`${me()} when`, says(w)), cell('Now', now ? h('span', {class: hit ? 'dn' : 'num'}, money(now.price), now.status === 'preorder' && ' on pre-order', hit && ', reached') : h('span', {class: 'mut'}, off ? 'Paused. We no longer check this shop' : 'Not in stock')),
          h('td', {role: 'cell', class: 'r'}, h('button', {class: 'b q', type: 'button', 'data-target': w.id, onclick: () => edit(w)}, 'Edit', h('span', {class: 'hide'}, ` the alert for ${w.label}${shop ? ` at ${shop}` : ''}`))));
      })));
  const test = h('button', {class: 'b q', type: 'button', onclick: async () => {
    test.disabled = true;
    try { await account.askForTest(); said.textContent = `Asked for. It goes to ${account.user.email}${account.rings() ? ' and your phone notifications' : ''} after the next price check, usually within 20 minutes. If you can’t see ${account.rings() ? 'the email' : 'it'} by then, check your spam or junk folder.`; } catch (e) { said.textContent = e.code === 'PT429' ? 'You’ve had a test in the last hour. Try again later.' : account.explain(e); test.disabled = false; }
  }}, account.rings() ? 'Send me a test alert' : 'Send me a test email'), said = h('p', {class: 'mut sm', role: 'status'});

  put(site.main, head, h('div', {class: 'set'}, menu('alerts'), h('div', {class: 'col g24'},
    !sending && h('p', {class: 'note bad'}, 'Alert emails aren’t switched on yet. Choose your settings now, and they’ll apply when emails start.'),
    h('section', {class: 'panel'}, h('div', {class: 'sw'}, h('div', null, h('h2', null, 'Email alerts'), h('p', {class: 'mut'}, `Sent to ${account.user.email}, confirmed`), paused), flip('email_on', 'All email alerts', pause))),
    phones(),
    h('section', {class: 'panel'}, h('h2', null, `What to ${tell()} you about`), h('p', {class: 'mut gap'}, 'These apply to every product you watch. An alert set on one item or shop overrides them there. When you watch one shop, only that shop’s price and stock count. Watched searches don’t send alerts, and a release only sends them about its pre-orders.'),
      row('drops', 'Price drops', 'The lowest price goes down.'), row('rises', 'Price increases', 'The lowest price goes up.'), row('targets', 'Target price reached', 'The price hits the number you set on an item.'),
      row('percent_on', 'Percentage changes', 'A bigger move, up or down, since the last alert.', h('label', {class: 'row sm g8 pc'}, 'Change of at least', amount, '%')),
      row('back_in_stock', 'Back in stock', 'A sold out item can be bought again.'), row('preorders', 'Pre-orders open', 'A shop starts taking pre-orders for something you watch.')),
    h('div', {class: 'g2'},
      h('section', {class: 'panel col'}, h('h2', {class: 'sub2'}, 'Watchlist summary'), h('div', null, h('div', {class: 'seg', role: 'group', 'aria-label': 'Summary emails'}, sums)), about),
      h('section', {class: 'panel col'}, h('h2', {class: 'sub2'}, 'How often'), h('label', {class: 'fld'}, 'Price and percentage alerts', often), h('p', {class: 'mut sm'}, 'Target price and stock alerts always go straight away.'))),
    h('section', {class: 'panel'}, h('div', {class: 'sw'}, h('div', null, h('h2', {class: 'sub2'}, 'Weekly price report'), h('p', {class: 'mut gap'}, 'What got cheaper and dearer at Australian shops, by email every Sunday from 7 am Sydney time. If you get a summary of your watchlist that morning too, they come in one email.'),
      h('a', {class: 'see', href: '/price-report'}, 'See the newest one')), flip('report', 'Weekly price report by email'))),
    h('section', {class: 'panel'}, h('h2', {class: 'below'}, 'Alerts on single items'), list),
    sending && h('div', {class: 'col g8'}, h('div', null, test), said))));
}

// ---------- recent alerts, on the dashboard ----------
const there = i => i.one ? ` at ${i.store}` : ''; // from a watch of one shop
const DID = {target: i => ['dn', '●', `reached ${money(i.price)}${i.status === 'preorder' ? ' on pre-order' : ''}${there(i)}`, 'Target reached'], drop: i => ['dn', '▼', `down to ${money(i.price)}${there(i)}`, 'Price drop'], rise: i => ['up', '▲', `up to ${money(i.price)}${there(i)}`, 'Price increase'],
  percent: i => [i.price < i.was ? 'dn' : 'up', i.price < i.was ? '▼' : '▲', `${i.price < i.was ? 'down' : 'up'} to ${money(i.price)}${there(i)}`, 'Percentage change'], stock: i => ['dn', '●', `in stock at ${i.store}`, 'Back in stock'],
  listed: i => ['mut', '●', `listed again at ${i.store}`, 'Check stock with the shop'], pre: i => ['mut', '●', `open for pre-order${there(i)}`, 'Pre-orders open'], sold: i => ['mut', '●', (i.status === 'sold' ? 'sold out' : 'not in stock') + there(i), 'Stock change']};
export function recent() {
  const list = account.sent.flatMap(e => (e.detail?.items || []).filter(i => Object.hasOwn(DID, i.why)).map(i => ({...i, sent_at: e.sent_at || e.phoned_at}))).slice(0, 5);
  return list.length > 0 && h('section', {class: 'panel recent'}, h('div', {class: 'row sp'}, h('h2', {class: 'sub2'}, 'Recent alerts'), h('a', {class: 'see', href: '/alerts'}, 'Settings')), h('ul', {class: 'lines'}, list.map(i => {
    const [cls, sign, text, why] = DID[i.why](i), when = dayOf(i.sent_at) === dayOf(new Date().toISOString()) ? `today, ${new Date(i.sent_at).toLocaleTimeString('en-AU', {hour: 'numeric', minute: '2-digit'})}` : dayOf(i.sent_at);
    return h('li', null, h('span', {class: cls, 'aria-hidden': 'true'}, sign), h('div', {class: 'grow'}, h('a', {class: 'nm', href: productLink(site.groups.get(i.key) || {key: i.key})}, h('span', {class: 'ttl'}, `${i.name} ${text}`)), h('p', {class: 'mut sm'}, `${why}, ${when}`)));
  })));
}

// ---------- the link in every email ----------
// It works as soon as it opens, without logging in, so one tap in the email is enough.
export async function unsubscribe(params) {
  title('Unsubscribe');
  const head = h('h1', {class: 'mid', tabindex: -1}, 'One moment…'), box = h('div', {class: 'col g20', role: 'status'});
  put(site.main, h('div', {class: 'auth one'}, h('div', {class: 'col g20'}, head, box)));
  const code = params.get('token') || '', whole = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(code);
  let only = params.get('only') === 'report' ? 'report' : ''; // from the Sunday email, which can stop on its own
  const go = async () => {
    let worked;
    try { worked = whole && await account.unsubscribe(code, only); } catch (e) {
      head.textContent = 'That didn’t work';
      put(box, h('p', {class: 'mut'}, account.explain(e)), h('div', null, h('button', {class: 'b', type: 'button', onclick: go}, 'Try again')));
      return;
    }
    head.textContent = worked ? 'You’re unsubscribed' : 'This link doesn’t work';
    put(box, !worked ? h('p', {class: 'mut'}, 'It may be incomplete, or the account may be gone. You can turn emails off after logging in.')
        : only ? h('p', null, 'We won’t send you the Sunday email any more. We still email you about the prices you watch.') : h('p', null, 'We won’t send you any more emails about prices. Your watchlist is still saved.'),
      worked && only && h('div', null, h('button', {class: 'b q', type: 'button', onclick: () => { only = ''; head.focus({preventScroll: true}); go(); }}, 'Stop all of them')),
      h('p', null, worked && 'Changed your mind? ', h('a', {class: worked ? null : 'see', href: '/alerts'}, !worked ? 'Open Alerts and emails' : only ? 'Turn it back on' : 'Turn them back on')));
    if (worked && account.user) account.refresh();
  };
  await go();
}
