// Log in, Create account, Reset, Dashboard, Watchlist and Settings.
import * as account from './account.js';
import {h, put, svg, tick, cross, letter, money, plural, picture, productLink, shopLink, status} from './ui.js';
import {inStock, weekChange, line, readFilters, search, STOCK} from './data.js';

let site; // the parts of the site these pages use: see the end of app.js
export const use = parts => { site = parts; };
const title = t => { document.title = `${t}, PokePrice`; };
const h1 = (text, small) => h('h1', {class: small ? 'mid' : null, tabindex: -1}, text);

// ---------- forms ----------
// `run` does the work. If it throws, the reason shows above the button and nothing typed is lost.
function form(label, run, ...fields) {
  const problem = h('div', {class: 'note bad', role: 'alert'}), b = h('button', {class: 'b full', type: 'submit'}, label);
  let busy = false;
  return h('form', {class: 'col g20', onsubmit: async e => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    put(problem);
    b.setAttribute('aria-disabled', true);
    b.textContent = 'One moment…';
    try { await run(); } catch (err) { put(problem, err.parts || account.explain(err)); }
    busy = false;
    b.removeAttribute('aria-disabled');
    b.textContent = label;
  }}, ...fields, problem, b);
}
const stop = (...parts) => Object.assign(new Error('shown in the form'), {parts});
function field(label, attrs, hint) {
  const input = h('input', {class: 'in', required: true, ...attrs}), id = hint && 'hint-' + attrs.name;
  if (hint) input.setAttribute('aria-describedby', id);
  const box = h('div', {class: 'col g8'}, h('label', {class: 'fld'}, label, input), hint && h('p', {class: 'mut sm', id}, hint));
  return {box, input};
}
const emailField = (label = 'Email') => field(label, {name: 'email', type: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', maxlength: 254});
function password(label, now, hint, side) {
  const p = field(label, {name: now ? 'password' : 'new-password', type: 'password', autocomplete: now ? 'current-password' : 'new-password', ...(now ? {} : {minlength: account.MIN_PASSWORD, maxlength: 72})}, hint);
  p.box.append(h('div', {class: 'row sp sm'}, h('label', {class: 'ck'}, h('input', {type: 'checkbox', onchange: e => { p.input.type = e.target.checked ? 'text' : 'password'; }}), 'Show password'), side || ''));
  return p;
}
const LONG = 'At least 12 characters. A few random words work well.';

const waitingItem = text => {
  const w = account.waiting.get(), g = w && w.kind === 'product' && site.groups.get(w.term);
  return w && h('div', {class: 'note item-wait'}, g && picture(g, 's'), h('div', null, h('strong', null, w.kind === 'search' ? `Search: ${w.label}` : w.label), h('p', {class: 'mut sm'}, text)));
};
const why = (heading, points) => h('aside', {class: 'panel why col g20'}, h('h2', null, heading),
  h('ul', {class: 'col g20'}, points.map(([t, d]) => h('li', null, tick(), h('div', null, h('h3', null, t), h('p', {class: 'mut sm'}, d))))));
const narrow = (...parts) => put(site.main, h('div', {class: 'auth one'}, h('div', {class: 'col g20'}, ...parts)));

// ---------- log in, create account, reset ----------
export function login({asked} = {}) {
  title('Log in');
  const email = emailField(), pass = password('Password', true, '', h('a', {class: 'see', href: '#/reset'}, 'Forgot password?'));
  const keep = h('input', {type: 'checkbox', checked: true});
  put(site.main, h('div', {class: 'auth'},
    h('div', {class: 'col g20'},
      h('div', {class: 'col g8'}, h1(asked ? `Log in to see your ${asked}` : 'Log in'), h('p', {class: 'mut'}, 'New here? ', h('a', {href: '#/register'}, 'Create a free account'))),
      waitingItem('Added to your watchlist when you log in'),
      form('Log in', async () => {
        const address = email.input.value.trim();
        try { await account.logIn(address, pass.input.value, keep.checked); } catch (e) {
          if (e.code !== 'email_not_confirmed') throw e;
          throw stop('Confirm your email first. ', h('button', {class: 'link', type: 'button', onclick: () => sendAgain(address)}, 'Send the link again'));
        }
      }, email.box, pass.box, h('label', {class: 'ck'}, keep, 'Stay logged in on this device'))),
    why('Pick up where you left off', [['Your watchlist, on every device', 'Saved to your account, not this browser.'], ['Back to the page you came from', 'Log in from an item and you return to that item.']])));
}

export function register() {
  title('Create account');
  const name = field('Display name', {name: 'nickname', autocomplete: 'nickname', maxlength: 40, pattern: '.*\\S.*', title: 'Type a name'}, 'Only you see this.'), email = emailField(), pass = password('Password', false, LONG);
  put(site.main, h('div', {class: 'auth'},
    h('div', {class: 'col g20'},
      h('div', {class: 'col g8'}, h1('Create your account'), h('p', {class: 'mut'}, 'Have one already? ', h('a', {href: '#/login'}, 'Log in'))),
      waitingItem('Added to your watchlist when you finish'),
      form('Create account', async () => {
        const address = email.input.value.trim();
        await account.register(name.input.value.trim(), address, pass.input.value);
        checkEmail(address, 'confirm');
      }, name.box, email.box, pass.box)),
    why('What your free account does', [['Watch any product', 'See every price you care about in one list.'], ['Name your price', 'Set a target and see at a glance when a shop reaches it.'], ['Use it anywhere', 'Your list is the same on your phone and computer.']])));
}

// The same message whether or not the address has an account, so nobody can use it to find out who does.
function checkEmail(address, kind) {
  const again = h('button', {class: 'b q full', type: 'button'}), note = h('p', {class: 'mut sm', role: 'status'});
  let left = 0;
  const wait = () => {
    left = 60;
    const step = () => { again.disabled = left > 0; again.textContent = left > 0 ? `Send it again in ${left} s` : 'Send it again'; if (left-- > 0 && again.isConnected) setTimeout(step, 1000); };
    step();
  };
  again.addEventListener('click', async () => {
    again.disabled = true;
    try { await (kind === 'confirm' ? account.sendConfirmation(address) : account.sendReset(address)); note.textContent = 'Sent. It can take a minute to arrive.'; wait(); } catch (e) { note.textContent = account.explain(e); again.disabled = false; }
  });
  title('Check your email');
  const head = h1('Check your email');
  narrow(head, h('p', null, kind === 'confirm' ? ['We sent a link to ', h('strong', null, address), '. Open it to finish creating your account.'] : ['If ', h('strong', null, address), ' has an account, a reset link is on its way.']),
    h('div', {class: 'note waits'}, h('span', {class: 'post'}, letter()), h('div', null, h('strong', null, 'Waiting for you to open the link', h('span', {class: 'dots', 'aria-hidden': 'true'}, h('i'), h('i'), h('i'))),
      h('p', {class: 'mut sm'}, 'Open it in this browser and this page moves on by itself.'))),
    h('p', {class: 'mut'}, 'The link works once and expires in 30 minutes. If you can’t see it, check your spam folder.', kind === 'confirm' && ' If you already have an account, log in instead.'),
    again, note, h('p', null, h('a', {class: 'see', href: '#/login'}, 'Back to log in')));
  wait();
  scrollTo(0, 0);
  head.focus({preventScroll: true});
}
async function sendAgain(address) {
  try { await account.sendConfirmation(address); checkEmail(address, 'confirm'); } catch (e) { site.toast(account.explain(e)); }
}

export function reset() {
  title('Reset your password');
  const email = emailField();
  narrow(h('div', {class: 'col g8'}, h1('Reset your password'), h('p', {class: 'mut'}, 'We’ll email you a link to choose a new one.')),
    form('Send the link', async () => { const address = email.input.value.trim(); await account.sendReset(address); checkEmail(address, 'reset'); }, email.box),
    h('p', null, h('a', {class: 'see', href: '#/login'}, 'Back to log in')));
}

const badLink = () => { narrow(h1('This link doesn’t work'), h('p', {class: 'mut'}, 'It may be incomplete. Open the newest email from us and tap its button again.'), h('p', null, h('a', {class: 'see', href: '#/login'}, 'Go to log in'))); };
const expiredLink = () => narrow(h1('This link has expired or was already used'),
  h('p', null, h('strong', null, 'Confirming your email? '), h('a', {href: '#/login'}, 'Log in'), '. If you still need to confirm, we’ll offer to send a new link.'),
  h('p', null, h('strong', null, 'Forgotten your password? '), h('a', {href: '#/reset'}, 'Get a new reset link'), '.'),
  h('p', null, h('strong', null, 'Changing your email? '), h('a', {href: '#/settings'}, 'Start again in Settings'), '.'));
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
      try { await account.useLink('recovery', token); } catch (e) { throw e.code === 'otp_expired' ? stop('That link has expired or was already used. ', h('a', {href: '#/reset'}, 'Get a new one')) : e; }
      checked = true;
    }
    await account.setPassword(pass.input.value);
    site.toast('Password saved. You’re logged in.');
    await site.arrive();
  }, pass.box));
}
export function confirm(params) {
  title('Confirm your email');
  const type = params.get('type'), token = params.get('token_hash'), change = type === 'email_change', link = account.finishedLink(change ? 'email_change' : 'email');
  if (type === 'expired') return expiredLink();
  if (type === 'half') return halfDone(h1('One more to go'));
  if (!token && !link) return badLink();
  narrow(h('div', {class: 'col g8'}, h1(change ? 'Confirm your new email' : 'Confirm your email'), h('p', {class: 'mut'}, change ? 'Your email changes once both addresses are confirmed.' : 'One tap and your account is ready.'), link && forWhom(link)),
    form('Confirm', async () => {
      let done;
      try { done = await account.useLink(change ? 'email_change' : 'email', token); } catch (e) {
        throw e.code === 'otp_expired' ? stop('That link has expired or was already used. ', h('a', {href: change ? '#/settings' : '#/login'}, change ? 'Open settings to try again' : 'Log in to get a new one')) : e;
      }
      if (!change) return site.arrive();
      const head = h1(done.session ? 'Your email is changed' : 'One more to go');
      if (!done.session) halfDone(head);
      else narrow(head, h('p', {class: 'mut'}, 'Log in with ', h('strong', null, done.user.email), ' from now on.'), h('div', null, h('a', {class: 'b', href: '#/settings'}, 'Open settings')));
      head.focus({preventScroll: true});
    }));
}

// ---------- the watchlist's numbers ----------
function items() {
  return account.watches.filter(w => w.kind === 'product').map(w => {
    const g = site.groups.get(w.term), past = site.past[w.term] || [], now = g && inStock(g);
    return {w, g, past, now, best: g && g.items[0], change: g ? weekChange(g, past) : null, hit: Boolean(w.target && now && now.price <= Number(w.target))};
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
const where = ({g, best}) => !g ? 'No shop we check lists it now' : best.status === 'in' ? `At ${best.store}` : [status(best.status), ` at ${best.store}`];

// true when the list can be shown. Otherwise says what's happening.
function ready(heading) {
  if (account.state === 'ready') return true;
  title(heading);
  put(site.main, h('div', {class: 'col'}, h1(heading), account.state === 'failed'
    ? [h('p', {class: 'mut', role: 'alert'}, 'We couldn’t load your watchlist. Check your connection, then try again.'), h('div', null, h('button', {class: 'b', type: 'button', onclick: () => account.refresh()}, 'Try again'))]
    : h('p', {class: 'mut', role: 'status'}, 'Loading your watchlist…')));
  return false;
}

// ---------- target price ----------
export function setTarget(w) {
  const g = site.groups.get(w.term), now = g && inStock(g);
  const t = field('Your price ($)', {name: 'target', inputmode: 'decimal', autocomplete: 'off', value: w.target ? Number(w.target).toFixed(2) : null}, now ? `The cheapest in stock now is ${money(now.price)} at ${now.store}.` : 'It isn’t in stock anywhere right now.');
  t.input.classList.add('num');
  const save = async target => { await account.edit(w, {target}); site.closeAsk(); document.querySelector(`[data-target="${w.id}"]`)?.focus({preventScroll: true}); site.toast(target ? `Target set to ${money(target)}.` : 'Target removed.'); };
  site.ask('Set your target price', h('p', {class: 'mut'}, `${w.label}. We’ll mark it on your watchlist when a shop has it in stock at this price or less.`),
    form('Save target', async () => {
      const n = Math.round(Number(t.input.value.replace(/[$,\s]/g, '')) * 100) / 100;
      if (!(n > 0 && n < 1e6)) throw stop('Type a price, such as 85 or 84.95.');
      await save(n);
    }, t.box),
    w.target && h('button', {class: 'b q full', type: 'button', onclick: () => save(null).catch(e => site.toast(account.explain(e)))}, 'Remove target'),
    h('button', {class: 'b q full', type: 'button', onclick: () => site.closeAsk()}, 'Cancel'));
}

// ---------- watchlist ----------
const TABS = [['all', 'All', () => true], ['hit', 'At my price', i => i.hit], ['down', 'Price down', i => i.change?.percent < 0], ['up', 'Price up', i => i.change?.percent > 0]];
const pct = i => i.change ? i.change.percent : 0, price = i => i.best ? i.best.price : Infinity;
const SORTS = {drop: ['Biggest drop', (a, b) => pct(a) - pct(b)], rise: ['Biggest rise', (a, b) => pct(b) - pct(a)], low: ['Cheapest first', (a, b) => price(a) - price(b)],
  name: ['Name', (a, b) => a.w.label.localeCompare(b.w.label)], added: ['Date added', () => 0]}; // the list already comes newest first
let tab = 'all', sort = 'drop';

export function watchlist() {
  if (!ready('Watchlist')) return;
  title('Watchlist');
  const list = items(), searches = account.watches.filter(w => w.kind === 'search');
  if (!list.length && !searches.length) {
    put(site.main, h('div', {class: 'panel col empty'}, h1('Nothing on your watchlist yet', true), h('p', {class: 'mut'}, 'Watch a product and its price and history show up here.'), h('a', {class: 'b', href: '#/browse'}, 'Browse products')));
    return;
  }
  const [, , keep] = TABS.find(t => t[0] === tab), shown = list.filter(keep).sort(SORTS[sort][1]);
  const again = id => { watchlist(); document.getElementById(id)?.focus({preventScroll: true}); };
  const order = h('select', {class: 'in', id: 'wl-sort', 'aria-label': 'Sort', autocomplete: 'off', onchange: e => { sort = e.target.value; again('wl-sort'); }}, Object.entries(SORTS).map(([v, [t]]) => h('option', {value: v}, t)));
  order.value = sort;
  // each cell carries its own label for phones, where a row becomes a card. Cells with nothing to say are left out there.
  const cell = (label, content, cls = '') => h('td', {role: 'cell', class: `${cls}${content ? '' : ' none'}`}, h('span', {class: 'lab mut sm'}, label), content || h('span', {class: 'mut'}, '–', h('span', {class: 'hide'}, ' not known yet')));
  put(site.main,
    h('div', {class: 'row sp'}, h('div', null, h1('Watchlist'), list.length > 0 && h('p', {class: 'mut'}, `${plural(list.length, 'item')}. `, cost(list))), h('a', {class: 'b', href: '#/browse'}, 'Add an item')),
    list.length > 0 && h('section', {class: 'col g20'},
      h('div', {class: 'row sp'}, h('div', {class: 'row g8', role: 'group', 'aria-label': 'Show'}, TABS.map(([id, name, fits]) => h('button', {class: 'chip', type: 'button', id: 'wl-' + id, 'aria-pressed': String(id === tab), onclick: () => { tab = id; again('wl-' + id); }}, `${name} (${list.filter(fits).length})`))),
        h('label', {class: 'sort'}, h('span', {class: 'mut sm'}, 'Sort'), order)),
      !shown.length ? h('p', {class: 'panel mut'}, {hit: 'Nothing is at your price right now.', down: 'No prices are down since last week.', up: 'No prices are up since last week.'}[tab])
        : h('div', {class: 'panel'}, h('table', {class: 'wl', role: 'table', 'aria-label': 'Watchlist'},
          h('thead', {role: 'rowgroup'}, h('tr', {role: 'row'}, ['Item', 'Now', 'Last week', 'Change', '30 days', 'Target', 'Added'].map((t, n) => h('th', {scope: 'col', role: 'columnheader', class: n && n < 4 || n === 5 ? 'r' : n === 4 ? 'c30' : null}, t)), h('th', {scope: 'col', role: 'columnheader'}, h('span', {class: 'hide'}, 'Remove')))),
          h('tbody', {role: 'rowgroup'}, shown.map(i => h('tr', {role: 'row'},
            h('th', {scope: 'row', role: 'rowheader'}, h('div', {class: 'who'}, i.g && picture(i.g, 's'), h('div', null, i.g ? h('a', {class: 'nm', href: productLink(i.g)}, h('span', {class: 'ttl'}, i.g.name)) : h('span', {class: 'ttl'}, i.w.label), h('div', {class: 'mut sm'}, where(i))))),
            cell('Now', i.best && h('strong', {class: 'num' + (i.now ? '' : ' mut')}, money(i.best.price)), 'r'),
            cell('Last week', i.change && h('span', {class: 'mut num'}, money(i.change.was)), 'r'),
            cell('Change', moved(i.change), 'r'),
            cell('30 days', spark(i), 'c30'),
            cell('Target', h('button', {class: 'b q tgt num' + (i.hit ? ' hit' : ''), type: 'button', 'data-target': i.w.id, 'aria-label': `${i.w.target ? `Target ${money(Number(i.w.target))}${i.hit ? ', reached' : ''}. Change it` : 'Set a target price'} for ${i.w.label}`, onclick: () => setTarget(i.w)}, i.w.target ? [i.hit && tick(), money(Number(i.w.target))] : 'Set'), 'r'),
            cell('Added', h('span', {class: 'mut'}, new Date(i.w.created_at).toLocaleDateString('en-AU', {day: 'numeric', month: 'short'}))),
            h('td', {role: 'cell', class: 'r x'}, h('button', {class: 'b q ic', type: 'button', 'aria-label': `Remove ${i.w.label}`, onclick: () => site.unwatch(i.w)}, cross())))))))),
    searches.length > 0 && h('section', {class: 'panel'}, h('h2', null, 'Watched searches'), h('ul', {class: 'lines'}, searches.map(w => {
      const n = search(site.groups, readFilters(new URLSearchParams(w.term)), site.data.sets).length;
      return h('li', null, h('div', {class: 'grow'}, h('h3', null, w.label), h('p', {class: 'mut sm'}, n ? `${plural(n, 'product')} ${n === 1 ? 'matches' : 'match'} now` : 'Nothing matches now')),
        h('div', {class: 'row'}, h('a', {class: 'b q', href: '#/browse?' + w.term}, 'View results', h('span', {class: 'hide'}, ` for ${w.label}`)), h('button', {class: 'b q ic', type: 'button', 'aria-label': `Remove the search ${w.label}`, onclick: () => site.unwatch(w)}, cross())));
    }))));
}

// ---------- dashboard ----------
export function dashboard() {
  if (!ready('Dashboard')) return;
  title('Dashboard');
  const list = items(), hits = list.filter(i => i.hit).sort((a, b) => a.now.price / a.w.target - b.now.price / b.w.target);
  const mover = list.filter(i => i.change?.percent).sort((a, b) => Math.abs(b.change.percent) - Math.abs(a.change.percent))[0];
  const news = hits.length ? `${plural(hits.length, 'item')} hit your price` : mover ? `${mover.g.name} is ${mover.change.percent < 0 ? 'down' : 'up'} ${Math.abs(mover.change.percent)}% this week` : `Hi, ${account.displayName()}`;
  const head = h('div', {class: 'row sp'}, h('div', null, h1(news), h('p', {class: 'mut'}, site.checked('Prices '))), list.length > 0 && h('a', {class: 'b q', href: '#/browse'}, 'Add something to watch'));
  if (!list.length) {
    const q = h('input', {class: 'in', type: 'search', 'aria-label': 'Search products', placeholder: 'Try “elite trainer box”', autocomplete: 'off', enterkeyhint: 'search'});
    put(site.main, head, h('section', {class: 'panel col'}, h('h2', null, 'Find something to watch'), h('p', {class: 'mut'}, 'Tap the bookmark on any product and its price shows up here.'),
      h('form', {class: 'find', role: 'search', 'aria-label': 'Find something to watch', onsubmit: e => { e.preventDefault(); location.hash = '#/browse?' + new URLSearchParams({q: q.value}); }}, h('div', {class: 'srch'}, site.lens(), q), h('button', {class: 'b', type: 'submit'}, 'Search'))),
    h('section', {class: 'col g20'}, h('h2', null, 'In stock at the most shops'), h('div', {class: 'g4'}, site.suggestions())));
    return;
  }
  const known = list.filter(i => i.change), saved = known.reduce((sum, i) => sum + i.change.now - i.change.was, 0);
  put(site.main, head,
    hits.length > 0 && h('section', {class: 'g2'}, h('h2', {class: 'hide'}, 'At your price'), hits.map(i => h('div', {class: 'panel col hit'},
      h('div', {class: 'row'}, picture(i.g, 's'), h('div', {class: 'grow'}, h('a', {class: 'nm', href: productLink(i.g)}, h('h3', null, i.g.name)), h('p', {class: 'mut sm'}, `At ${i.now.store}. Your target is ${money(Number(i.w.target))}.`)), h('span', {class: 'pr'}, money(i.now.price))),
      h('div', {class: 'two'}, shopLink(i.now), h('button', {class: 'b q', type: 'button', 'aria-haspopup': 'dialog', onclick: () => site.compare(i.g)}, 'See all shops'))))),
    h('section', {class: 'panel'}, h('div', {class: 'row sp'}, h('h2', null, 'Your watchlist'), h('a', {class: 'see', href: '#/watchlist'}, 'Open watchlist')),
      h('p', {class: 'mut'}, `${plural(list.length, 'item')}. `, cost(list), Math.abs(saved) >= .01 && [' ', h('span', {class: saved < 0 ? 'dn' : 'up'}, `${saved < 0 ? '▼' : '▲'} ${money(Math.abs(saved))}`), ' since last week.']),
      h('ul', {class: 'lines'}, [...list].sort((a, b) => b.hit - a.hit || pct(a) - pct(b)).slice(0, 8).map(i => h('li', null, i.g && picture(i.g, 's'),
        h('div', {class: 'grow'}, i.g ? h('a', {class: 'nm', href: productLink(i.g)}, h('span', {class: 'ttl'}, i.g.name)) : h('span', {class: 'ttl'}, i.w.label), h('div', {class: 'mut sm'}, where(i))),
        spark(i), i.best && h('div', {class: 'rt'}, h('strong', {class: 'num' + (i.now ? '' : ' mut')}, money(i.best.price)), h('div', null, moved(i.change)))))),
      list.length > 8 && h('p', null, h('a', {class: 'see', href: '#/watchlist'}, `See all ${list.length}`))));
}

// ---------- settings ----------
export function settings() {
  title('Settings');
  const u = account.user, name = field('Display name', {name: 'nickname', autocomplete: 'nickname', maxlength: 40, pattern: '.*\\S.*', title: 'Type a name', value: account.displayName()}), email = emailField('New email');
  const line = (t, d, ...actions) => h('li', null, h('div', {class: 'grow'}, h('h3', null, t), h('p', {class: 'mut sm'}, d)), ...actions);
  const go = (label, fn, cls = 'b q') => h('button', {class: cls, type: 'button', onclick: fn}, label);
  put(site.main, h1('Settings'),
    h('div', {class: 'settings'},
      h('section', {class: 'panel col g20'}, h('h2', null, 'Profile'),
        form('Save name', async () => { await account.setName(name.input.value.trim()); site.header(); site.toast('Name saved.'); }, name.box)),
      h('section', {class: 'panel'}, h('h2', null, 'Email and password'), h('ul', {class: 'lines'},
        line('Email', [u.email, u.new_email && `. Waiting for you to confirm ${u.new_email}`], go('Change', () => site.ask('Change your email', h('p', {class: 'mut'}, `We’ll email ${u.email} and your new address. Open the link in both to finish.`),
          form('Send the links', async () => {
            const to = email.input.value.trim();
            if (to.toLowerCase() === u.email.toLowerCase()) throw stop('That’s already your email.');
            await account.setEmail(to);
            site.closeAsk();
            settings();
            site.toast('Sent. Open the link in both emails to finish.');
          }, email.box), go('Cancel', () => site.closeAsk(), 'b q full')))),
        line('Password', 'Changing it logs you out on your other devices.', go('Change', changePassword)),
        line('Other devices', 'Log out everywhere except here.', go('Log them out', async () => { try { await account.logOutOthers(); site.toast('Your other devices are logged out.'); } catch (e) { site.toast(account.explain(e)); } })))),
      h('section', {class: 'panel'}, h('h2', null, 'Your data'), h('ul', {class: 'lines'},
        line('Download your watchlist', 'A CSV file with every item, target and date added.', go('Download', download)),
        line('Delete account', 'Removes your watchlist and login for good. You confirm with your password.', go('Delete account', remove, 'b q danger')))),
      h('div', null, go('Log out', async () => { try { await account.logOut(); } catch (e) { site.toast(account.explain(e)); } }))));
}
function changePassword() {
  const old = password('Current password', true), next = password('New password', false, LONG);
  const user = h('input', {type: 'text', autocomplete: 'username', value: account.user.email, hidden: true}); // tells password managers whose password this is
  site.ask('Change your password', form('Save password', async () => {
    try { await account.changePassword(next.input.value, old.input.value); } catch (e) { throw e.code === 'invalid_credentials' ? stop('Your current password isn’t right.') : e; }
    site.closeAsk();
    site.toast('Password changed. Your other devices are logged out.');
  }, user, old.box, next.box), h('button', {class: 'b q full', type: 'button', onclick: () => site.closeAsk()}, 'Cancel'));
}
function remove() {
  const pass = password('Password', true);
  site.ask('Delete your account?', h('p', {class: 'mut'}, 'This removes your login and everything on your watchlist. It can’t be undone.'), form('Delete my account', async () => {
    try { await account.deleteAccount(pass.input.value); } catch (e) { throw e.code === 'invalid_credentials' ? stop('That password isn’t right.') : e; }
    site.closeAsk();
    location.hash = '#/';
    site.toast('Your account is deleted.');
  }, pass.box), h('button', {class: 'b q full', type: 'button', onclick: () => site.closeAsk()}, 'Keep my account'));
}
async function download() {
  await site.loaded;
  if (account.state !== 'ready') await account.refresh();
  if (account.state !== 'ready') return site.toast('We couldn’t load your watchlist. Try again in a minute.');
  // a cell starting with = + - or @ could run as a formula in a spreadsheet, and these names come from shops
  const safe = v => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const all = new Map(items().map(i => [i.w.id, i])), at = location.origin + location.pathname;
  const rows = account.watches.map(w => {
    const i = all.get(w.id), b = i?.best;
    return [w.kind === 'search' ? 'Search' : 'Product', w.label, b && b.price.toFixed(2), b && b.store, b && STOCK[b.status], w.target && Number(w.target).toFixed(2), new Date(w.created_at).toLocaleDateString('en-AU'),
      at + (w.kind === 'search' ? '#/browse?' + w.term : productLink({key: w.term}))];
  });
  const csv = [['Kind', 'Name', 'Best price', 'Shop', 'Stock', 'Target', 'Added', 'Link'], ...rows].map(r => r.map(safe).join(',')).join('\r\n');
  const a = h('a', {href: URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})), download: 'pokeprice-watchlist.csv'});
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
