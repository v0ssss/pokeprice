// Watching a product, a search or a release: the buttons, and what happens when one is pressed. The watchlist itself is in account.js.
import {h, put, mark, tick, letter, picture, productLink} from './ui.js';
import {named} from './views.js';
import * as config from './config.js';
import * as account from './account.js';
import * as alerts from './alert-pages.js';
import {here, now, WATCHED} from './now.js';
import {data, groups, files, moves, known, details, readAll} from './prices.js';
import {ask, closeAsk, inToast, toast} from './windows.js';

// The item to save, for every shop or for one. Its shop pages go with it, that shop's own first, so it can be found again if its key ever changes.
const linksOf = (g, shop) => [...new Set([...g.items.filter(i => shop && i.shop === shop).map(i => i.url), ...new Map(g.items.map(i => [i.store, i.url])).values()])].filter(u => u && u.length <= 500).slice(0, 5);
export const asItem = (g, i) => ({kind: 'product', term: g.key, label: g.name, links: linksOf(g, i?.shop), ...(i ? {shop_id: i.shop, shop: i.store} : {})});
// A shop's name from its id. For a shop we no longer check, the id is all that's left, so heaps-good-cards becomes Heaps Good Cards.
export const checks = id => Object.values(data?.stores || {}).some(s => s.id === id);
export const shopName = id => Object.keys(data?.stores || {}).find(s => data.stores[s].id === id) || [...files.values()].flatMap(g => g?.items || []).find(i => i.shop === id)?.store || id.replace(/-/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
async function toggleWatch(item, g) {
  const row = account.find(item.kind, item.term, item.shop_id);
  if (row) return unwatch(row);
  if (!account.user) return watchPrompt(item, g);
  try {
    if (g && !item.links.length) item.links = await linksFor(g);
    const added = await account.add(item);
    if (item.kind === 'release') return willTell(item, added);
    toast(item.shop_id ? `Watching at ${item.shop}.` : 'Added to your watchlist.', added && item.kind === 'product' && {label: 'Set an alert', run: () => setAlert(added, g)}, added && {label: 'Undo', run: () => unwatch(added)});
  } catch (e) { toast(account.explain(e)); }
}
// a product watched from "More like this" may not be here in full yet, and the form says who has it now
const setAlert = async (row, g) => alerts.edit(row, known(row.term) || g && await details(g).catch(() => g));
// after asking to hear about a release
export const willTell = (item, row) => account.settings?.email_on === false && !account.rings() ? toast('Saved, but your emails are all off, so this one won’t be sent.', {label: 'Turn them on', run: () => now.go('/alerts')})
  : toast(`We’ll ${account.rings() ? 'notify' : 'email'} you when ${item.more ? `another kind of ${item.label} product opens for pre-order` : `${item.label} pre-orders open`}.`, row && {label: 'Undo', run: () => unwatch(row)});
export async function unwatch(row) {
  try { await account.remove(row); } catch (e) { return toast(account.explain(e)); }
  const release = row.kind === 'release';
  // the other ways they watch this product stay, so say so
  const left = row.kind === 'product' ? account.watches.filter(w => w.kind === 'product' && w.term === row.term) : [], every = left.some(w => !w.shop_id);
  const still = row.shop_id ? every && 'all shops' : left.length === 1 ? `it at ${shopName(left[0].shop_id)}` : left.length > 1 && `it at ${left.length} shops`;
  // a release starts afresh when it's put back, or it would send news from before again
  toast(release ? `You won’t hear about ${row.label} pre-orders.` : `Removed ${row.label}${row.shop_id ? ` at ${shopName(row.shop_id)}` : ''}.${still ? ` You still watch ${still}.` : ''}`,
    {label: 'Undo', run: () => account.add(release ? {...row, created_at: null} : row).catch(e => toast(account.explain(e)))});
  if (['watchlist', 'alerts'].includes(now.view)) inToast()?.focus({preventScroll: true}); // the button they pressed has gone
}
// The weekly price report by email. Someone without an account logs in first, and then arrive() switches it on.
export async function weeklyEmail(on) {
  try { await account.saveSettings({report: on}); } catch (e) { return toast(account.explain(e)); }
  document.querySelectorAll('.w8').forEach(e => e.sync?.());
  if (on && !account.settings.email_on) return toast('Saved, but your emails are all off, so this one won’t be sent.', {label: 'Turn them on', run: () => now.go('/alerts')});
  toast(on ? 'We’ll email you the price report on Sundays.' : 'You won’t get the price report by email.', {label: 'Undo', run: () => weeklyEmail(!on)});
}
export function weeklyButton(cls, words) {
  const is = () => Boolean(account.user && account.settings?.email_on && account.settings.report);
  const b = h('button', {class: cls + ' w8 mail', type: 'button', onclick: () => account.user ? weeklyEmail(!is()) : watchPrompt({kind: 'report', term: 'weekly', label: 'Weekly price report', links: []})});
  b.sync = () => { b.setAttribute('aria-pressed', is()); put(b, is() ? tick() : letter(), is() ? 'We’ll email you on Sundays' : words); };
  b.sync();
  return b;
}
export function watchPrompt(item, g) {
  if (g && !item.links.length) linksFor(g).then(links => { item.links = links; }); // here long before anyone finishes logging in
  const wait = () => account.waiting.set({...item, path: item.shop_id ? productLink(g) : here()});
  const release = item.kind === 'release', weekly = item.kind === 'report';
  ask(release || weekly ? 'Log in to get this email' : item.alert ? 'Log in to save this alert' : 'Log in to watch this',
    h('div', {class: 'row item-wait'}, g && picture(g, 's'), h('div', {class: 'grow'}, h('strong', null, item.kind === 'search' ? `Search: ${item.label}` : item.label), h('p', {class: 'mut sm'}, [item.shop_id && `At ${item.shop}. `, weekly ? 'By email, every Sunday morning' : item.alert || release ? `Email me when: ${item.more ? 'more ' : ''}${alerts.says(item).toLowerCase()}` : 'Ready to add to your watchlist']))),
    h('p', {class: 'mut'}, 'A free account keeps your watchlist on every device and emails you about price drops and restocks.'),
    h('div', {class: 'col'}, h('a', {class: 'b full', href: '/register', onclick: wait}, 'Create free account'), h('a', {class: 'b q full', href: '/login', onclick: wait}, 'I have an account, log in'),
      h('button', {class: 'b q full bare', type: 'button', onclick: closeAsk}, 'Not now, keep browsing')));
}
// a button that shows whether the item is on the list, and flips it. It fills as soon as it's tapped, and sync() puts it right if saving fails
export function watchButton(item, g, big) {
  let busy = false;
  const release = item.kind === 'release', b = h('button', {class: release ? 'b q w8 mail' : big ? 'b q w8' : item.shop_id ? 'b q ic w8' : 'w8 corner', type: 'button', onclick: async () => {
    if (busy) return;
    busy = true;
    if (account.user) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    await toggleWatch(item, g);
    busy = false;
    b.sync();
  }});
  b.sync = () => {
    const is = Boolean(account.find(item.kind, item.term, item.shop_id));
    b.setAttribute('aria-pressed', is);
    if (release) return put(b, is ? tick() : letter(), h('span', null, is ? `We’ll ${account.rings() ? 'notify' : 'email'} you` : `${account.rings() ? 'Notify' : 'Email'} me when ${item.more ? 'more' : 'pre-orders'} open`, h('span', {class: 'hide'}, is ? ` about ${item.label} pre-orders` : ` for ${item.label}`)));
    const what = item.kind === 'search' ? 'this search' : item.shop_id ? `${named(g)} at ${item.shop}` : `${item.label}, ${g.lang}`;
    if (big) put(b, mark(), h('span', null, is ? 'Watching' : 'Watch', item.kind === 'search' ? ' this search' : h('span', {class: 'hide'}, ` ${what}`))); else { put(b, mark()); b.setAttribute('aria-label', `Watch ${what}`); }
  };
  b.sync();
  return b;
}
// The bookmark beside one shop's button. Price files from before shops had ids can't have one.
export const shopWatch = (g, i) => account.on && i.shop && watchButton(asItem(g, i), g);
// The way to hear when a release's pre-orders open. A box people can already pre-order gets the usual button instead.
export function tellMe(r) {
  if (!account.on || config.ALERTS !== 'on') return null;
  const g = !r.set && r.pre > 0 && (groups.get(r.first.key) || {...r.first, items: []}); // its links come from its own file
  return g ? watchButton(asItem(g), g, true) : watchButton({kind: 'release', term: r.name, label: r.name, links: [], more: r.pre > 0});
}
// Watching every shop doesn't fill the shops' own bookmarks, because each does something different. This says so beside their heading.
export function watchingAll(g) {
  const e = h('span', {class: 'w8 every'}, mark(), 'Watching all shops');
  e.sync = () => { e.hidden = !account.find('product', g.key); };
  e.sync();
  return e;
}
// The product's shop pages come from its own file. Without them it can still be watched, because split.mjs keeps track of changed keys.
const linksFor = g => details(g).then(full => linksOf(full), () => []);
// If better title matching changed a product's key, move the watch to the new one. split.mjs records most of these. For the rest, look for
// one of the shop pages saved with the watch in the full price file, once, and only on a page that shows the watchlist.
const mending = new Set();
let lookedUp = false;
export async function mend() {
  if (account.state !== 'ready') return;
  const list = account.watches.filter(w => w.kind === 'product' && !groups.has(w.term) && !mending.has(w.id));
  const move = async (w, g) => {
    mending.add(w.id);
    try {
      const {term, label, links} = asItem(await details(g), w.shop_id && {shop: w.shop_id});
      await (account.find('product', term, w.shop_id) ? account.remove(w) : account.edit(w, {term, label, links}));
    } catch { /* tried again next visit */ }
    mending.delete(w.id);
  };
  const lost = list.filter(w => { const g = known(moves.get(w.term)); if (g) move(w, g); return !g; });
  if (!data || !WATCHED.includes(now.view) || lookedUp || !lost.some(w => w.links.length)) return;
  lookedUp = true;
  const byLink = new Map([...(data.items ? groups : (await readAll().catch(() => ({groups: new Map()}))).groups).values()].flatMap(g => g.items.map(i => [i.url, g])));
  for (const w of lost) { const g = w.links.map(u => byLink.get(u)).find(Boolean); if (g) move(w, groups.get(g.key) || g); }
}
