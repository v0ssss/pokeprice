// Log in, Create account, Reset, Dashboard, Watchlist and Settings.
import * as account from './account.js';
import {h, put, svg, tick, cross, letter, mark, money, amount, plural, picture, productLink, status} from './ui.js';
import {inStock, atShops, meets, shops, weekChange, line, readFilters, results, isOut, STOCK, LANGS} from './data.js';
import {bay, bestShop, compareWords, darkShelf, emptyShelf, dateOf, named, releaseLink, shelf} from './views.js';
import {form, field, stop} from './forms.js';
import {edit, going, hears, menu, priceAsk, recent, redrawn, says} from './alert-pages.js';
import {guard} from './guard.js';
import {app} from './phone.js';

let site; // the parts of the site these pages use: see the end of app.js
export const use = parts => { site = parts; };
const title = t => { document.title = `${t}, PokePrice`; };
const h1 = (text, small) => h('h1', {class: small ? 'mid' : null, tabindex: -1}, text);

// ---------- forms ----------
const emailField = (label = 'Email') => field(label, {name: 'email', type: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', maxlength: 254});
function password(label, now, hint, side) {
  const p = field(label, {name: now ? 'password' : 'new-password', type: 'password', autocomplete: now ? 'current-password' : 'new-password', ...(now ? {} : {minlength: account.MIN_PASSWORD, maxlength: 72})}, hint);
  p.box.append(h('div', {class: 'row sp sm'}, h('label', {class: 'ck'}, h('input', {type: 'checkbox', onchange: e => { p.input.type = e.target.checked ? 'text' : 'password'; }}), 'Show password'), side || ''));
  return p;
}
const LONG = 'At least 12 characters. A few random words work well.';

const waitingItem = when => { // when it's saved: "you log in"
  const w = account.waiting.get(), g = w && w.kind === 'product' && site.known(w.term);
  return w && h('div', {class: 'note item-wait'}, g && picture(g, 's'), h('div', null, h('strong', null, {search: `Search: ${w.label}`, release: `${w.label} pre-orders`}[w.kind] || w.label), h('p', {class: 'mut sm'}, w.shop_id && `At ${w.shop}. `, w.kind === 'report' ? `Every Sunday by email, once ${when}` : `Added to your watchlist when ${when}`)));
};
const why = (heading, points) => h('aside', {class: 'panel why col g20'}, h('h2', null, heading),
  h('ul', {class: 'col g20'}, points.map(([t, d]) => h('li', null, tick(), h('div', null, h('h3', null, t), h('p', {class: 'mut sm'}, d))))));
const narrow = (...parts) => put(site.main, h('div', {class: 'auth one'}, h('div', {class: 'col g20'}, ...parts)));

// ---------- log in, create account, reset ----------
// With an emailed link, unless they say they'd rather type a password.
let byPassword = false;
const keepBox = () => h('input', {type: 'checkbox', checked: true}), keepLine = keep => h('label', {class: 'ck'}, keep, 'Stay logged in on this device');
export function login({asked, typed = ''} = {}) {
  title('Log in');
  const email = emailField(), pass = password('Password', true, '', h('a', {class: 'see', href: '/reset'}, 'Forgot password?')), bot = guard(), keep = keepBox();
  email.input.value = typed;
  const other = () => {
    byPassword = !byPassword;
    login({asked, typed: email.input.value});
    site.main.querySelector(byPassword && email.input.value ? '[name=password]' : '[name=email]').focus();
  };
  put(site.main, h('div', {class: 'auth'},
    h('div', {class: 'col g20'},
      h('div', {class: 'col g8'}, h1(asked ? `Log in to see your ${asked}` : 'Log in'), h('p', {class: 'mut'}, 'New here? ', h('a', {href: '/register'}, 'Create a free account'))),
      waitingItem('you log in'),
      byPassword ? form('Log in', async () => {
        try { await account.logIn(email.input.value.trim(), pass.input.value, keep.checked, await bot.token()); } catch (e) {
          throw e.code === 'email_not_confirmed' ? stop('Confirm your email first. ', h('button', {class: 'link', type: 'button', onclick: other}, `Email me a ${app ? 'code' : 'link'}`)) : e;
        }
      }, email.box, pass.box, keepLine(keep), bot.box) : form(app ? 'Email me a code' : 'Email me a login link', async () => {
        const address = email.input.value.trim(), send = pass => account.sendLogin(address, pass);
        await send(await bot.token());
        checkEmail(address, 'login', send);
      }, h('p', {class: 'mut'}, `We’ll email you a ${app ? 'code' : 'link'} that logs you in. You don’t need a password.`), email.box, bot.box),
      h('button', {class: 'b q full', type: 'button', onclick: other}, byPassword ? app ? 'Email me a code instead' : 'Email me a link instead' : 'Use a password instead')),
    why('Pick up where you left off', [['Your watchlist, on every device', 'Saved to your account, not this browser.'], ['Back to the page you came from', 'Log in from an item and you return to that item.']])));
}

export function register() {
  title('Create account');
  const name = field('Display name', {name: 'nickname', autocomplete: 'nickname', maxlength: 40, pattern: '.*\\S.*', title: 'Type a name'}, 'Only you see this.'), email = emailField();
  const sundays = h('input', {type: 'checkbox', name: 'weekly'}), bot = guard(), read = (label, href) => h('a', {href, target: '_blank'}, label, h('span', {class: 'hide'}, ' (opens in a new tab)'));
  put(site.main, h('div', {class: 'auth'},
    h('div', {class: 'col g20'},
      h('div', {class: 'col g8'}, h1('Create your account'), h('p', {class: 'mut'}, 'Have one already? ', h('a', {href: '/login'}, 'Log in'))),
      waitingItem('you finish'),
      form('Create account', async () => {
        const address = email.input.value.trim(), send = pass => account.register(name.input.value.trim(), address, sundays.checked, pass);
        await send(await bot.token());
        checkEmail(address, 'confirm', send);
      }, name.box, email.box, h('p', {class: 'mut sm'}, `You don’t need a password. We’ll email you a ${app ? 'code' : 'link'} each time you log in. If you’d rather have one, add it later in Settings.`), h('div', {class: 'col g8'}, h('p', {class: 'mut sm'}, 'We email you when something you watch drops in price or comes back in stock. You can change that or unsubscribe at any time.'),
        h('label', {class: 'ck'}, sundays, 'Also send me the weekly price report on Sundays, with a summary of my watchlist')),
      h('p', {class: 'mut sm'}, 'By creating an account you agree to the ', read('terms', '/terms'), ' and confirm you’re 16 or older. The ', read('privacy policy', '/privacy'), ' says what we keep.'), bot.box)),
    why('What your free account does', [['Watch any product', 'See every price you care about in one list.'], ['Name your price', 'Set a target and we’ll email you when a shop reaches it.'], ['Use it anywhere', 'Your list is the same on your phone and computer.']])));
}

// The same message whether or not the address has an account, so nobody can use it to find out who does.
// `send` sends the same email again. An iPhone's home screen app takes the code from it, because its link opens in the browser.
const SENT = {confirm: to => ['We sent a link to ', to, '. Open it to finish creating your account.'], login: to => ['If ', to, ' has an account, a login link is on its way.'], reset: to => ['If ', to, ' has an account, a reset link is on its way.']};
const MORE = {confirm: () => ` If you already have an account, the ${app ? 'code' : 'link'} logs you in.`, login: () => [' New here? ', h('a', {href: '/register'}, 'Create a free account'), '.']};
const CODE = {confirm: to => ['We sent a code to ', to, '. Type it here to finish creating your account.'], login: to => ['If ', to, ' has an account, a code is on its way.']};
function codeForm(address) {
  const code = field('Code from the email', {name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]{6,12}', maxlength: 12, title: 'The numbers in our email'});
  return form('Log in', async () => {
    try { await account.useCode(address, code.input.value.replace(/\D/g, '')); } catch (e) { throw e.code === 'otp_expired' ? stop('That code isn’t right, or it has expired. Check it, or send a new one below.') : e; }
  }, code.box);
}
function checkEmail(address, kind, send) {
  const again = h('button', {class: 'b q full', type: 'button'}), note = h('p', {class: 'mut sm', role: 'status'}), bot = guard();
  let left = 0;
  const wait = () => {
    left = 60;
    const step = () => { again.disabled = left > 0; again.textContent = left > 0 ? `Send it again in ${left} s` : 'Send it again'; if (left-- > 0 && again.isConnected) setTimeout(step, 1000); };
    step();
  };
  again.addEventListener('click', async () => {
    again.disabled = true;
    try { await send(await bot.token()); note.textContent = 'Sent. It can take a minute to arrive.'; wait(); } catch (e) { note.textContent = account.explain(e); again.disabled = false; }
  });
  title('Check your email');
  const head = h1('Check your email');
  const typed = app && CODE[kind];
  narrow(head, h('p', null, (typed || SENT[kind])(h('strong', null, address))),
    typed ? codeForm(address) : h('div', {class: 'note waits'}, h('span', {class: 'post'}, letter()), h('div', null, h('strong', null, 'Waiting for you to open the link', h('span', {class: 'dots', 'aria-hidden': 'true'}, h('i'), h('i'), h('i'))),
      h('p', {class: 'mut sm'}, 'Open it in this browser and this page moves on by itself.', kind !== 'reset' && ' On another device, it logs in that device instead.'))),
    h('p', {class: 'mut'}, `The ${typed ? 'code' : 'link'} works once and expires in 30 minutes.`, ' If you can’t see it, check your spam folder.', MORE[kind]?.()),
    bot.box, again, note, h('p', null, h('a', {class: 'see', href: '/login'}, 'Back to log in')));
  wait();
  scrollTo(0, 0);
  head.focus({preventScroll: true});
}

export function reset() {
  title('Reset your password');
  const email = emailField(), bot = guard();
  narrow(h('div', {class: 'col g8'}, h1('Reset your password'), h('p', {class: 'mut'}, 'We’ll email you a link to choose a new one.')),
    form('Send the link', async () => { const address = email.input.value.trim(), send = pass => account.sendReset(address, pass); await send(await bot.token()); checkEmail(address, 'reset', send); }, email.box, bot.box),
    h('p', null, h('a', {class: 'see', href: '/login'}, 'Back to log in')));
}

const badLink = () => { narrow(h1('This link doesn’t work'), h('p', {class: 'mut'}, 'It may be incomplete. Open the newest email from us and tap its button again.'), h('p', null, h('a', {class: 'see', href: '/login'}, 'Go to log in'))); };
const expiredLink = () => narrow(h1('This link has expired or was already used'),
  h('p', null, h('strong', null, 'Logging in, or confirming your email? '), h('a', {href: '/login'}, 'Get a new link'), '.'),
  h('p', null, h('strong', null, 'Forgotten your password? '), h('a', {href: '/reset'}, 'Get a new reset link'), '.'),
  h('p', null, h('strong', null, 'Changing your email? '), h('a', {href: '/settings'}, 'Start again in Settings'), '.'));
const halfDone = head => narrow(head, h('p', {class: 'mut'}, 'Now open the email we sent to your other address and confirm it there too.'));
// Anyone can send someone a link, so say whose account it opens before they press the button.
const forWhom = link => h('p', {class: 'mut'}, 'This is for ', h('strong', null, link.email || 'an unknown account'), '. If that isn’t you, close this page.');
// The link is only used up when the button is pressed, because some email apps open links by themselves to check them.
export function newPassword(params) {
  title('Choose a new password');
  const token = params.get('token_hash'), link = account.finishedLink('recovery');
  if (!token && !link) return badLink();
  const pass = password('New password', false, 'At least 12 characters. Saving logs you out on your other devices.');
  let checked = false;
  narrow(h('div', {class: 'col g8'}, h1('Choose a new password'), link && forWhom(link)), form('Save and log in', async () => {
    if (!checked) {
      try { await account.useLink('recovery', token); } catch (e) { throw e.code === 'otp_expired' ? stop('That link has expired or was already used. ', h('a', {href: '/reset'}, 'Get a new one')) : e; }
      checked = true;
    }
    await account.setPassword(pass.input.value);
    site.toast('Password saved. You’re logged in.');
    await site.arrive();
  }, pass.box));
}
export function confirm(params) {
  const type = params.get('type'), token = params.get('token_hash'), change = type === 'email_change', login = type === 'login', link = account.finishedLink(change || login ? type : 'email');
  const toDelete = params.get('go') === 'delete', keep = keepBox(); // they asked for the link to delete their account
  title(login ? 'Log in' : 'Confirm your email');
  if (type === 'expired') return expiredLink();
  if (type === 'half') return halfDone(h1('One more to go'));
  if (!token && !link) return badLink();
  narrow(h('div', {class: 'col g8'}, h1(change ? 'Confirm your new email' : login ? 'Log in to PokePrice' : 'Confirm your email'),
      h('p', {class: 'mut'}, change ? 'Your email changes once both addresses are confirmed.' : toDelete ? 'Next, you can delete your account.' : login ? 'One tap and you’re in.' : 'One tap and your account is ready.'), link && forWhom(link)),
    form(login ? 'Log in' : 'Confirm', async () => {
      let done;
      try { done = await account.useLink(change || login ? type : 'email', token, !login || keep.checked); } catch (e) {
        const again = change || toDelete || account.user;
        throw e.code === 'otp_expired' ? stop('That link has expired or was already used. ', h('a', {href: again ? '/settings' : '/login'}, again ? 'Open settings' : 'Get a new one')) : e;
      }
      if (toDelete) return site.go('/settings?go=delete', true);
      if (!change) return site.arrive();
      const head = h1(done.session ? 'Your email is changed' : 'One more to go');
      if (!done.session) halfDone(head);
      else narrow(head, h('p', {class: 'mut'}, 'Log in with ', h('strong', null, done.user.email), ' from now on.'), h('div', null, h('a', {class: 'b', href: '/settings'}, 'Open settings')));
      head.focus({preventScroll: true});
    }, login && keepLine(keep)));
}

// ---------- the watchlist's numbers ----------
// Each product once, however many ways it's watched. `lines` has a line for every shop, if they watch that, then one for each single shop.
// `main` is the one its price comes from. A line's `met` is the listing at its target price, and a product's `hit` is the line with the cheapest one.
function items() {
  const all = new Map();
  for (const w of account.watches) {
    if (w.kind !== 'product') continue;
    const g = site.groups.get(w.term), shop = w.shop_id && site.shopName(w.shop_id), paused = Boolean(shop) && !site.checks(w.shop_id);
    const view = !g || paused ? null : shop ? atShops(g, [w.shop_id]) : g, best = view?.items[0], now = view && inStock(view);
    if (!all.has(w.term)) all.set(w.term, {g, label: g?.name || w.label, lines: []});
    all.get(w.term).lines.push({w, shop, paused, view, best, now, met: view ? meets(view, w) : undefined});
  }
  return [...all.values()].map(i => {
    i.lines.sort((a, b) => Boolean(a.shop) - Boolean(b.shop) || a.shop.localeCompare(b.shop));
    const [first] = i.lines, every = !first.shop, cost = l => l.best ? l.best.price : Infinity, past = i.g && every && site.past[i.g.key] || [];
    // Its price is the cheapest anywhere for someone watching every shop, or else at the shops they watch. The price history is for every shop, so it says nothing about one.
    const main = every ? first : [...i.lines].sort((a, b) => !a.now - !b.now || (cost(a) === cost(b) ? 0 : cost(a) - cost(b)))[0];
    return {...i, every, main, best: main.best, now: main.now, past, change: i.g ? weekChange(i.g, past) : null, hit: i.lines.filter(l => l.met).sort((a, b) => a.met.price - b.met.price)[0]};
  });
}
const total = list => list.reduce((sum, i) => sum + (i.now ? i.now.price : 0), 0);
function cost(list) {
  const buy = list.filter(i => i.now).length;
  return !buy ? 'None are in stock today.' : buy === list.length ? [h('strong', {class: 'num'}, money(total(list))), list.length > 1 ? ' to buy them all today.' : ' to buy today.'] : [h('strong', {class: 'num'}, money(total(list))), ` to buy the ${buy} in stock today.`];
}
const moved = (c, zero = 'No change') => !c ? null : c.percent ? h('span', {class: c.percent < 0 ? 'dn' : 'up'}, `${c.percent < 0 ? '▼' : '▲'} ${Math.abs(c.percent)}%`) : h('span', {class: 'mut sm'}, zero);
// the last 30 days in miniature. The numbers beside it say the same, so screen readers skip it.
function spark({g, past, change}) {
  if (!g || past.length < 2) return null;
  const p = line(g, past, 30), low = Math.min(...p.map(x => x[1])), high = Math.max(...p.map(x => x[1])), from = p[0][0], to = Math.max(p.at(-1)[0], from + 1);
  const x = d => ((d - from) / (to - from) * 100).toFixed(1), y = n => (high > low ? 28 - (n - low) / (high - low) * 24 : 16).toFixed(1);
  return svg({viewBox: '0 0 100 32', class: 'spark ' + (!change || !change.percent ? '' : change.percent < 0 ? 'dn' : 'up'), 'aria-hidden': 'true', preserveAspectRatio: 'none'},
    {fill: 'none', 'vector-effect': 'non-scaling-stroke', d: p.map(([d, n], i) => i ? `H${x(d)}V${y(n)}` : `M${x(d)} ${y(n)}`).join('')});
}
const PAUSED = 'We no longer check this shop, so this watch is paused.';
const where = ({g, best, lines}) => !g ? 'No shop we check lists it now' : !best ? lines.every(l => l.paused) ? PAUSED : 'Not listed there now' : best.status === 'in' ? `At ${best.store}` : [status(best.status), ` at ${best.store}`];

// true when the list can be shown. Otherwise says what's happening.
function ready(name, heading = name) {
  if (account.state === 'ready') return true;
  title(name);
  put(site.main, h('div', {class: 'col'}, h1(heading), account.state === 'failed'
    ? [h('p', {class: 'mut', role: 'alert'}, 'We couldn’t load your watchlist. Check your connection, then try again.'), h('div', null, h('button', {class: 'b', type: 'button', onclick: () => account.refresh()}, 'Try again'))]
    : darkShelf('Loading your watchlist…')));
  return false;
}

// ---------- watchlist ----------
// A shelf of their own, with a bay for each product. When only an alert has changed, the page is changed where it stands, so the keyboard and a price
// they're still typing stay where they are.
const TABS = [['all', 'All', () => true], ['every', 'All shops', i => i.every], ['one', 'One shop', i => i.lines.some(l => l.shop)], ['hit', 'Target reached', i => i.hit]];
const NONE = {every: 'You don’t watch any product at all shops.', one: 'You don’t watch any single shops yet. Open a product and tap the bookmark beside a shop.', hit: 'Nothing is at your price right now.'};
const pct = i => i.change ? i.change.percent : 0, price = i => i.best ? i.best.price : Infinity;
const SORTS = {drop: ['Biggest drop', (a, b) => pct(a) - pct(b)], rise: ['Biggest rise', (a, b) => pct(b) - pct(a)], low: ['Cheapest first', (a, b) => price(a) === price(b) ? 0 : price(a) - price(b)],
  name: ['Name', (a, b) => a.label.localeCompare(b.label)], added: ['Date added', () => 0]}; // the list already comes newest first
let tab = 'all', sort = 'drop', drawn; // the list as it was last drawn

const AT = {in: 'in stock at', listed: 'listed by', preorder: 'on pre-order at', sold: 'sold out at'};
// who has the price on the tag, such as "Best at Heaps Good Cards, in stock at 14 shops"
function whose({g, lines, main: {shop, paused, best}}) {
  if (paused) return `We no longer check ${shop}, so this watch is paused.`;
  if (!g) return 'No shop we check lists it now';
  if (shop) return `${!best ? 'Not listed now at' : best.status === 'sold' && best.price < Infinity ? 'Last price at' : 'At'} ${shop}${lines.length > 1 ? `, the cheapest of the ${lines.length} shops you watch` : '. You only watch this shop.'}`;
  const n = shops(g.items.filter(i => i.status === best.status));
  return bestShop(g, best) + (n > 1 ? `, ${AT[best.status]} ${n} shops` : '');
}
const takeOff = ({w, shop}, name) => h('button', {class: 'b q', type: 'button', onclick: () => site.unwatch(w)}, 'Remove', h('span', {class: 'hide'}, ` ${name} at ${shop}`));
// One more shop they watch it at: the price there, and when we'd email. The button opens that shop's own alert.
function also(l, name) {
  if (l.paused) return h('li', null, h('strong', null, l.shop), h('span', null, PAUSED), takeOff(l, name));
  const cost = h('span'), when = h('span'), row = h('li', null, h('button', {type: 'button', 'aria-haspopup': 'dialog', 'data-target': l.w.id, onclick: () => edit(l.w)}, h('strong', null, l.shop), cost, when, h('b', null, 'Edit', h('span', {class: 'hide'}, ` ${name} at ${l.shop}`))));
  row.sync = ({w, best, met}) => {
    const {price: n, status: s} = met || best || {}, price = h('strong', {class: 'num'}, amount(n));
    put(cost, !s ? 'Not listed there now' : s === 'in' ? price : s === 'sold' ? n < Infinity ? ['Sold out, was ', price] : 'Sold out' : [price, `, ${STOCK[s].toLowerCase()}`]);
    put(when, says(w) || 'Your general settings', met && w.alert && [', ', h('span', {class: 'dn'}, 'reached')]);
  };
  return row;
}
// `alive` collects what changes with an alert, with the watch it's about
function card(i, alive) {
  const {g, label, main, lines} = i, [lang, type, set] = main.w.term.split('|'), name = g ? named(g) : label, live = (l, e) => { if (e.sync) alive.push([l.w.id, e]); return e; };
  const rest = lines.filter(l => l !== main).map(l => live(l, also(l, name))), first = rest.length > 3 ? 2 : 3;
  return bay(g || {name: label, type, set, lang: LANGS.includes(lang) ? lang : ''}, main.best, {from: whose(i),
    extra: i.change?.percent ? h('span', null, moved(i.change), ' since last week') : null,
    corner: h('button', {class: 'w8 corner', type: 'button', 'aria-pressed': 'true', 'aria-label': `Watch ${name}${main.shop ? ` at ${main.shop}` : ''}`, onclick: () => site.unwatch(main.w)}, mark()),
    button: [main.paused ? takeOff(main, name) : live(main, priceAsk(main, name)),
      rest.length > 0 && h('div', {class: 'also'}, h('p', null, 'Also at'), h('ul', null, rest.slice(0, first)), rest.length > first && h('details', null, h('summary', null, `${rest.length - first} more shops`), h('ul', null, rest.slice(first)))),
      g && h('button', {class: 'b q', type: 'button', 'aria-haspopup': 'dialog', onclick: () => site.compare(g)}, compareWords(g))]});
}

export function watchlist() {
  if (!ready('Watchlist', 'Your shelf')) return;
  title('Watchlist');
  const list = items(), made = JSON.stringify([tab, sort, site.data.checked, account.watches.map(w => [w.id, w.term, w.label])]);
  if (drawn?.made === made && drawn.top.isConnected) return drawn.sync(list);
  const searches = account.watches.filter(w => w.kind === 'search'), releases = account.watches.filter(w => w.kind === 'release'), dates = site.releases(releases.map(w => w.term));
  if (!list.length && !searches.length && !releases.length) {
    put(site.main, h('section', {class: 'col g20'}, h('div', {class: 'col g8'}, h1('Nothing on your watchlist yet'), h('p', {class: 'mut'}, 'Watch a product, at every shop or just one, and its price shows up here.')), h('div', null, h('a', {class: 'b', href: '/browse'}, 'Browse products')), emptyShelf(1)));
    return;
  }
  const [, , keep] = TABS.find(t => t[0] === tab), shown = list.filter(keep).sort(SORTS[sort][1]), alive = [];
  const again = id => { watchlist(); document.getElementById(id)?.focus({preventScroll: true}); };
  const order = h('select', {class: 'in', id: 'wl-sort', 'aria-label': 'Sort', autocomplete: 'off', onchange: e => { sort = e.target.value; again('wl-sort'); }}, Object.entries(SORTS).map(([v, [t]]) => h('option', {value: v}, t)));
  order.value = sort;
  const tabs = TABS.map(([id]) => h('button', {class: 'chip', type: 'button', id: 'wl-' + id, 'aria-pressed': String(id === tab), onclick: () => { tab = id; drawn = null; again('wl-' + id); }})), about = h('p', {class: 'mut'}); // even the same one again, because an alert may have changed what's in it
  const top = h('section', {class: 'your-shelf'}, h('div', {class: 'section-head'}, h1('Your shelf'), about),
    list.length > 0 && [h('p', null, `${plural(list.length, 'item')}. `, cost(list)),
      h('div', {class: 'tools'}, h('div', {role: 'group', 'aria-label': 'Show'}, tabs), h('div', null, h('label', {class: 'sort'}, h('span', null, 'Sort'), order), h('a', {class: 'b q', href: '/browse'}, 'Add an item'))),
      h('h2', {class: 'hide'}, 'Products you watch'), shown.length ? shelf(shown.map(i => card(i, alive))) : h('p', {class: 'panel mut'}, NONE[tab])]);
  drawn = {made, top, sync(list) {
    const now = new Map(list.flatMap(i => i.lines.map(l => [l.w.id, l])));
    alive.forEach(([id, e]) => e.sync(now.get(id)));
    tabs.forEach((b, n) => put(b, `${TABS[n][1]} (${list.filter(TABS[n][2]).length})`));
    put(about, hears());
  }};
  drawn.sync(list);
  // if the keyboard was on something that's still here, it stays there, with what they had typed
  const held = site.main.contains(document.activeElement) ? document.activeElement : null, at = held?.id ? '#' + held.id : held?.dataset.target && `[data-target="${held.dataset.target}"]`;
  redrawn(() => put(site.main, top,
    releases.length > 0 && h('section', {class: 'panel'}, h('h2', null, 'Pre-order emails'), h('ul', {class: 'lines'}, releases.map(w => {
      const r = dates.find(r => r.name === w.term);
      return h('li', null, h('div', {class: 'grow'}, h('h3', null, w.label), h('p', {class: 'mut sm'}, r && [isOut(r) ? 'Came out on ' : 'Comes out on ', dateOf(r), '. '], `${going(r)}.`)),
        h('div', {class: 'row'}, h('a', {class: 'b q', href: r && releaseLink(r) || '/releases'}, 'View', h('span', {class: 'hide'}, ` ${w.label}`)), h('button', {class: 'b q ic', type: 'button', 'aria-label': `Remove ${w.label} pre-orders`, onclick: () => site.unwatch(w)}, cross())));
    }))),
    searches.length > 0 && h('section', {class: 'panel'}, h('h2', null, 'Watched searches'), h('ul', {class: 'lines'}, searches.map(w => {
      const {found: {length: n}, pre} = results(site.groups, readFilters(new URLSearchParams(w.term)), site.data.sets);
      return h('li', null, h('div', {class: 'grow'}, h('h3', null, w.label), h('p', {class: 'mut sm'}, n ? pre === n ? `${plural(n, 'product')} on pre-order, none in stock` : `${plural(n, 'product')} ${n === 1 ? 'matches' : 'match'} now${pre ? ', none in stock' : ''}` : 'Nothing matches now')),
        h('div', {class: 'row'}, h('a', {class: 'b q', href: '/browse?' + w.term}, 'View results', h('span', {class: 'hide'}, ` for ${w.label}`)), h('button', {class: 'b q ic', type: 'button', 'aria-label': `Remove the search ${w.label}`, onclick: () => site.unwatch(w)}, cross())));
    })))));
  const same = at && site.main.querySelector(at);
  if (same) { if (same.name === 'target') same.value = held.value; same.focus({preventScroll: true}); }
}

// ---------- dashboard ----------
export function dashboard() {
  if (!ready('Dashboard')) return;
  title('Dashboard');
  const list = items(), near = ({met, w}) => met.price / w.target, hits = list.filter(i => i.hit).sort((a, b) => near(a.hit) - near(b.hit));
  const mover = list.filter(i => i.change?.percent).sort((a, b) => Math.abs(b.change.percent) - Math.abs(a.change.percent))[0];
  const news = hits.length ? `${plural(hits.length, 'item')} hit your price` : mover ? `${mover.g.name} is ${mover.change.percent < 0 ? 'down' : 'up'} ${Math.abs(mover.change.percent)}% this week` : `Hi, ${account.displayName()}`;
  const head = h('div', {class: 'row sp'}, h('div', null, h1(news), h('p', {class: 'mut'}, site.checked('Prices '))), list.length > 0 && h('a', {class: 'b q', href: '/browse'}, 'Add something to watch'));
  if (!list.length) {
    const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Search products', placeholder: 'Try “elite trainer box”', autocomplete: 'off', enterkeyhint: 'search'});
    put(site.main, head, h('section', {class: 'panel col'}, h('h2', null, 'Find something to watch'), h('p', {class: 'mut'}, 'Tap the bookmark on any product and its price shows up here.'),
      h('form', {class: 'find', role: 'search', 'aria-label': 'Find something to watch', onsubmit: e => { e.preventDefault(); site.go('/browse?' + new URLSearchParams({q: q.value})); }}, h('div', {class: 'srch'}, site.lens(), q), h('button', {class: 'b', type: 'submit'}, 'Search'))),
    h('section', {class: 'col g20'}, h('h2', null, 'In stock at the most shops'), shelf(site.suggestions())));
    return;
  }
  const news5 = recent(), known = list.filter(i => i.change), saved = known.reduce((sum, i) => sum + i.change.now - i.change.was, 0);
  put(site.main, head,
    hits.length > 0 && h('section', {class: 'g2'}, h('h2', {class: 'hide'}, 'At your price'), hits.map(i => h('div', {class: 'panel col hit'},
      h('div', {class: 'row'}, picture(i.g, 's'), h('div', {class: 'grow'}, h('a', {class: 'nm', href: productLink(i.g)}, h('h3', null, i.g.name)), h('p', {class: 'mut sm'}, `${i.hit.met.status === 'preorder' ? 'On pre-order at' : 'At'} ${i.hit.met.store}. Your target is ${money(Number(i.hit.w.target))}.`)), h('span', {class: 'pr'}, money(i.hit.met.price))),
      h('div', {class: 'two'}, site.shopLink(i.g, full => meets(i.hit.w.shop_id ? atShops(full, [i.hit.w.shop_id]) : full, i.hit.w)), h('button', {class: 'b q', type: 'button', 'aria-haspopup': 'dialog', onclick: () => site.compare(i.g)}, 'See all shops'))))),
    h('div', {class: news5 ? 'dash' : null}, h('section', {class: 'panel'}, h('div', {class: 'row sp'}, h('h2', null, 'Your watchlist'), h('a', {class: 'see', href: '/watchlist'}, 'Open watchlist')),
      h('p', {class: 'mut'}, `${plural(list.length, 'item')}. `, cost(list), Math.abs(saved) >= .01 && [' ', h('span', {class: saved < 0 ? 'dn' : 'up'}, `${saved < 0 ? '▼' : '▲'} ${money(Math.abs(saved))}`), ' since last week.']),
      h('ul', {class: 'lines'}, [...list].sort((a, b) => !a.hit - !b.hit || pct(a) - pct(b)).slice(0, 8).map(i => h('li', null, i.g && picture(i.g, 's'),
        h('div', {class: 'grow'}, i.g ? h('a', {class: 'nm', href: productLink(i.g)}, h('span', {class: 'ttl'}, i.g.name)) : h('span', {class: 'ttl'}, i.label), h('div', {class: 'mut sm'}, where(i))),
        spark(i), i.best && h('div', {class: 'rt'}, h('strong', {class: 'num' + (i.now ? '' : ' mut')}, amount(i.best.price)), h('div', null, moved(i.change)))))),
      list.length > 8 && h('p', null, h('a', {class: 'see', href: '/watchlist'}, `See all ${list.length}`))), news5));
}

// ---------- settings ----------
export function settings(params) {
  title('Settings');
  const u = account.user, name = field('Display name', {name: 'nickname', autocomplete: 'nickname', maxlength: 40, pattern: '.*\\S.*', title: 'Type a name', value: account.displayName()}), email = emailField('New email');
  const line = (t, d, ...actions) => h('li', null, h('div', {class: 'grow'}, h('h3', null, t), h('p', {class: 'mut sm'}, d)), ...actions);
  const go = (label, fn, cls = 'b q') => h('button', {class: cls, type: 'button', onclick: fn}, label);
  const part = params?.get('go');
  put(site.main, h1('Settings'),
    h('div', {class: 'set'}, menu(part === 'delete' ? 'data' : ['security', 'data'].includes(part) ? part : 'profile'), h('div', {class: 'col g24'},
      h('section', {class: 'panel col g20'}, h('h2', null, 'Profile'),
        form('Save name', async () => { await account.setName(name.input.value.trim()); site.header(); site.toast('Name saved.'); }, name.box)),
      h('section', {class: 'panel', id: 'security'}, h('h2', {tabindex: -1}, 'Security'), h('ul', {class: 'lines'},
        line('Email', [u.email, u.new_email && `. Waiting for you to confirm ${u.new_email}`], go('Change', () => site.ask('Change your email', h('p', {class: 'mut'}, `We’ll email ${u.email} and your new address. Open the link in both to finish.`),
          form('Send the links', async () => {
            const to = email.input.value.trim();
            if (to.toLowerCase() === u.email.toLowerCase()) throw stop('That’s already your email.');
            await account.setEmail(to);
            site.closeAsk();
            settings();
            site.toast('Sent. Open the link in both emails to finish.');
          }, email.box), go('Cancel', () => site.closeAsk(), 'b q full')))),
        line('Password', 'You don’t need one, because you can always log in with an emailed link. Changing it logs you out on your other devices.', go('Set or change', () => changePassword())),
        line('Other devices', 'Log out everywhere except here.', go('Log them out', async () => { try { await account.logOutOthers(); site.toast('Your other devices are logged out.'); } catch (e) { site.toast(account.explain(e)); } })))),
      h('section', {class: 'panel', id: 'data'}, h('h2', {tabindex: -1}, 'Your data'), h('ul', {class: 'lines'},
        line('Download your watchlist', 'A CSV file with every item, shop, alert and date added.', go('Download', download)),
        line('Delete account', 'Removes your watchlist and login for good. We check it’s you first.', go('Delete account', () => remove(), 'b q danger')))),
      h('div', null, go('Log out', async () => { try { await account.logOut(); } catch (e) { site.toast(account.explain(e)); } })))));
  if (part === 'delete') remove(); // from the emailed link
}
// Both of these check who's asking: with a link we email them, or their password if they have one. Someone who opened a link here
// a moment ago has already shown it. `byEmail` says which way to offer first.
const close = label => h('button', {class: 'b q full', type: 'button', onclick: () => site.closeAsk()}, label);
const other = (label, fn) => h('button', {class: 'b q full bare', type: 'button', onclick: () => { site.closeAsk(); fn(); }}, label);
function linkSent(then) {
  site.closeAsk();
  site.ask('Check your email', h('p', null, 'We sent a link to ', h('strong', null, account.user.email), `. ${then}`),
    h('p', {class: 'mut'}, 'It works once and expires in 30 minutes. If you can’t see it, check your spam folder.'), close('Close'));
}
function changePassword(byEmail = !account.usedPassword()) {
  const old = password('Current password', true), next = password('New password', false, LONG), bot = guard(), fresh = account.fresh();
  const user = h('input', {type: 'text', autocomplete: 'username', value: account.user.email, hidden: true}); // tells password managers whose password this is
  if (byEmail && !fresh) return site.ask('Set or change your password', h('p', {class: 'mut'}, 'We’ll email you a link to choose one.'),
    form('Email me a link', async () => { await account.sendReset(account.user.email, await bot.token()); linkSent('Open it to choose your password.'); }, bot.box),
    other('Use my current password instead', () => changePassword(false)), close('Cancel'));
  site.ask(fresh ? 'Choose a password' : 'Change your password', form('Save password', async () => {
    if (fresh) await account.setPassword(next.input.value);
    else try { await account.changePassword(next.input.value, old.input.value, await bot.token()); } catch (e) { throw e.code === 'invalid_credentials' ? stop('Your current password isn’t right.') : e; }
    site.closeAsk();
    site.toast('Password saved. Your other devices are logged out.');
  }, user, !fresh && old.box, next.box, bot.box), !fresh && other('Email me a link instead', () => changePassword(true)), close('Cancel'));
}
function remove(byEmail = !account.usedPassword()) {
  const pass = password('Password', true), bot = guard(), fresh = account.fresh();
  const ask = (...parts) => site.ask('Delete your account?', h('p', {class: 'mut'}, 'This removes your login and everything on your watchlist. It can’t be undone.'), ...parts, close('Keep my account'));
  if (byEmail && !fresh) return ask(h('p', {class: 'mut'}, 'To check it’s you, we’ll email you a link that brings you back here.'),
    form('Email me a link', async () => { await account.sendLogin(account.user.email, await bot.token(), '?go=delete'); linkSent('Open it to finish deleting your account.'); }, bot.box),
    other('Use my password instead', () => remove(false)));
  ask(form('Delete my account', async () => {
    try { await account.deleteAccount(fresh ? '' : pass.input.value, fresh ? undefined : await bot.token()); } catch (e) {
      throw e.code === 'invalid_credentials' ? stop('That password isn’t right.') : e.code === 'PT403' ? stop('It’s been a while since you opened that link. ', h('button', {class: 'link', type: 'button', onclick: () => { site.closeAsk(); remove(true); }}, 'Get a new one')) : e;
    }
    site.closeAsk();
    site.go('/');
    site.toast('Your account is deleted.');
  }, !fresh && pass.box, bot.box), !fresh && other('Email me a link instead', () => remove(true)));
}
async function download() {
  await site.load();
  if (account.state !== 'ready') await account.refresh();
  if (account.state !== 'ready') return site.toast('We couldn’t load your watchlist. Try again in a minute.');
  // a cell starting with = + - or @ could run as a formula in a spreadsheet, and these names come from shops
  const safe = v => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const all = new Map(items().flatMap(i => i.lines.map(l => [l.w.id, {...l, g: i.g}]))), at = location.origin;
  const rows = account.watches.map(w => {
    const i = all.get(w.id), b = i?.best;
    return [{search: 'Search', release: 'Release'}[w.kind] || 'Product', w.label, w.kind === 'product' ? i.shop || 'All shops' : '', b && (b.price < Infinity ? b.price.toFixed(2) : ''), b && b.store, i?.paused ? 'Paused, we no longer check this shop' : b && STOCK[b.status], w.target && Number(w.target).toFixed(2), says(w), new Date(w.created_at).toLocaleDateString('en-AU'),
      at + (w.kind === 'search' ? '/browse?' + w.term : w.kind === 'release' ? '/releases' : productLink(i.g || {key: w.term}))];
  });
  const csv = [['Kind', 'Name', 'Watching', 'Best price', 'Shop', 'Stock', 'Target', 'Email me when', 'Added', 'Link'], ...rows].map(r => r.map(safe).join(',')).join('\r\n');
  const a = h('a', {href: URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})), download: 'pokeprice-watchlist.csv'});
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
