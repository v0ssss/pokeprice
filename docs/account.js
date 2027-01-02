// Logging in, and the watchlist saved to someone's account. No page code in here.
import {API, KEY, PUSH_KEY, FILES} from './config.js';

export const on = Boolean(API && KEY); // are accounts switched on?
export const MIN_PASSWORD = 12;

// ---------- where the login is remembered ----------
// "Stay logged in" keeps it in this browser. Without it, it goes when the tab closes.
const SAVED = 'pp-session';
const usable = name => { try { const s = window[name]; s.setItem('pp-test', '1'); s.removeItem('pp-test'); return s; } catch { return null; } };
function pretend() { const m = {}; return {getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; }}; } // storage is blocked: lasts until the page closes
const long = usable('localStorage') || pretend(), short = usable('sessionStorage') || pretend();
let stay = !short.getItem(SAVED);
const storage = {
  getItem: k => short.getItem(k) ?? long.getItem(k),
  setItem: (k, v) => { (stay ? short : long).removeItem(k); (stay ? long : short).setItem(k, v); },
  removeItem: k => { short.removeItem(k); long.removeItem(k); },
};

// ---------- who is logged in ----------
export let user = null;
export let watches = [];     // newest first
export let state = 'none';   // the watchlist: none, loading, ready or failed
export let settings = null;  // what to email about, once it has loaded
export let sent = [];        // the latest alerts
export let phones = null;    // the browsers they get phone notifications in, once that has loaded
export const rings = () => Boolean(phones?.length);
const tell = {user() {}, watches() {}, async leave() {}}; // leave: this browser is about to stop being theirs
export const when = (what, fn) => { tell[what] = fn; };
export const displayName = () => String(user?.user_metadata?.display_name || user?.email || '').trim();

let client;
function connect() {
  return client ??= new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = new URL(FILES['vendor/supabase.js'] || 'vendor/supabase.js', import.meta.url);
    s.onload = done;
    s.onerror = () => { s.remove(); client = null; fail(Object.assign(new Error('The login code didn’t load'), {name: 'offline'})); };
    document.head.append(s);
  }).then(() => {
    const c = window.supabase.createClient(API, KEY, {auth: {storage, storageKey: SAVED, flowType: 'implicit', detectSessionInUrl: false}});
    c.auth.onAuthStateChange((event, session) => {
      // couldn't check a saved login, probably because we're offline: that isn't the same as logged out
      if (event === 'INITIAL_SESSION' && !session && storage.getItem(SAVED)) { state = 'failed'; tell.watches(); return; }
      setTimeout(async () => { // the library must finish before we call it again
        // Another tab may have logged in. Firefox says so before the saved login can be read here, so wait for it.
        // If it never comes, that tab was told not to stay logged in, and this one stays as it is.
        const here = () => !session || storage.getItem(SAVED)?.includes(session.access_token);
        for (let n = 0; n < 40 && !here(); n++) await new Promise(r => setTimeout(r, 50));
        if (here()) changed(session?.user || null);
      });
    });
    return c;
  });
}
function changed(next) {
  const before = user?.id;
  user = next;
  if (!next) linkAt = 0;
  if (before === next?.id) { if (next && state !== 'ready' && state !== 'loading') refresh(); return; }
  watches = [];
  settings = null;
  sent = [];
  phones = null;
  state = 'none';
  if (next) refresh();
  tell.user();
}
// Reads the saved login straight away, so the page doesn't flash "Log in" first. Visitors without one never download the login code.
export function start() {
  if (!on) return;
  try { user = JSON.parse(storage.getItem(SAVED))?.user || null; } catch { /* nobody is logged in */ }
  if (user) { state = 'loading'; connect().then(() => refresh(), () => { state = 'failed'; tell.watches(); }); }
}

// every call gives its result or throws, so pages only have to catch
async function ask(call) {
  const {data, error} = await call(await connect());
  if (error) throw error;
  return data;
}
const home = () => location.origin + '/'; // the only address Supabase may send people back to

// `captchaToken` is the pass from guard.js. Everything that takes a password or sends an email to someone who isn't logged in needs one.
export function logIn(email, password, keep, captchaToken) {
  stay = keep;
  return ask(c => c.auth.signInWithPassword({email, password, options: {captchaToken}}));
}
// Emails a link that logs them in. It never makes an account, and it's silent when there isn't one, because the page mustn't say who has one.
export const sendLogin = (email, captchaToken, next = '') => ask(c => c.auth.signInWithOtp({email, options: {shouldCreateUser: false, emailRedirectTo: home() + next, captchaToken}})).catch(e => { if (e.code !== 'otp_disabled') throw e; });
// Emails a link that makes the account. Don't ask for a password here: it can only be trusted once the address is confirmed, so it's added later in Settings.
// `sundays` is the tick box for the weekly price report with a summary of their watchlist. Accounts from before the report can have `weekly` on its own.
export const register = (name, email, sundays, captchaToken) => ask(c => c.auth.signInWithOtp({email, options: {data: {display_name: name, ...(sundays ? {weekly: true, report: true} : {})}, emailRedirectTo: home(), captchaToken}}));
export const sendReset = (email, captchaToken) => ask(c => c.auth.resetPasswordForEmail(email, {redirectTo: home(), captchaToken}));
// Links in our own emails carry a code (token_hash). Supabase's standard emails, used until we have an email service, check the link
// first and then open the site with a finished login, a message or an error in the address. openLink reads that and says which page to show.
let finished = null; // that login. Nobody is logged in with it until they press the button
const claims = token => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
export function openLink(hash) {
  const p = new URLSearchParams(hash.slice(1)), access_token = p.get('access_token'), refresh_token = p.get('refresh_token');
  if (access_token && refresh_token) {
    const sent = p.get('type'), type = ['recovery', 'email_change'].includes(sent) ? sent : sent === 'magiclink' ? 'login' : 'email';
    let email = '';
    try { email = claims(access_token).email; } catch { /* the button will say it doesn't work */ }
    finished = {type, email: String(email || ''), access_token, refresh_token};
    return type === 'recovery' ? '/new-password' : `/confirm#type=${type}`;
  }
  if (p.has('error') || p.has('error_code')) return '/confirm#type=expired';
  return p.has('message') ? '/confirm#type=half' : null; // a new email address, confirmed from one of the two so far
}
export const finishedLink = type => finished?.type === type ? finished : null;
export async function useLink(type, token_hash, keep = true) {
  stay = keep;
  const done = await (token_hash ? ask(c => c.auth.verifyOtp({type: type === 'login' ? 'email' : type, token_hash})) : useFinished());
  if (done.session) linkAt = Date.now(); // a new email address needs two links, and the first one logs nobody in
  return done;
}
async function useFinished() {
  const {access_token, refresh_token} = finished;
  let done;
  try { done = await ask(c => c.auth.setSession({access_token, refresh_token})); } catch (e) { throw offline(e) ? e : Object.assign(new Error('The link is no good'), {code: 'otp_expired'}); }
  finished = null;
  return done;
}
// The code from that email, for an iPhone's home screen app, because the link opens in the browser instead
export async function useCode(email, token) {
  stay = true;
  await ask(c => c.auth.verifyOtp({email, token, type: 'email'}));
  linkAt = Date.now();
}
// Someone who opened a link from their email here a moment ago has just shown the account is theirs. The database allows 5 minutes.
let linkAt = 0;
export const fresh = () => Date.now() - linkAt < 4 * 60e3;
// Did they log in here with a password? If not, they may not have one, so offer them the emailed link first.
export const usedPassword = () => { try { return claims(JSON.parse(storage.getItem(SAVED)).access_token).amr.some(a => a.method === 'password'); } catch { return false; } };
export const setPassword = password => ask(c => c.auth.updateUser({password})).then(onlyHere); // straight after an emailed link
export async function changePassword(password, current_password, captchaToken) {
  // The database doesn't check the current password of someone who came in through an emailed link, so log in with it first.
  await ask(c => c.auth.signInWithPassword({email: user.email, password: current_password, options: {captchaToken}}));
  await ask(c => c.auth.updateUser({password, current_password}));
  await onlyHere();
}
const saved = data => { user = data.user; };
export const setName = display_name => ask(c => c.auth.updateUser({data: {display_name}})).then(saved);
export const setEmail = email => ask(c => c.auth.updateUser({email}, {emailRedirectTo: home()})).then(saved);
const leave = () => Promise.race([tell.leave(), new Promise(r => setTimeout(r, 4000))]); // being offline mustn't stop anyone logging out
export async function logOut() { await leave(); await ask(c => c.auth.signOut({scope: 'local'})); }
export const logOutOthers = () => ask(c => c.auth.signOut({scope: 'others'})).then(onlyHere);
export async function deleteAccount(password, captchaToken) { // no password: straight after an emailed link
  if (password) await ask(c => c.auth.signInWithPassword({email: user.email, password, options: {captchaToken}})); // the database checks that this, or an emailed link, just happened
  await ask(c => c.rpc('delete_my_account'));
  await logOut().catch(() => changed(null)); // the login is already gone, so only this browser needs clearing
}

// ---------- the watchlist ----------
// A watch with no shop_id is for every shop.
const FIELDS = 'id,kind,term,shop_id,label,links,alert,target,percent,count_preorders,hit_at,created_at';
export async function refresh() {
  const who = user?.id;
  if (!who) return;
  if (state !== 'ready') state = 'loading';
  const [list, own, mails, rung] = await Promise.all([ // null: it didn't load
    c => c.from('watches').select(FIELDS).order('created_at', {ascending: false}),
    c => c.from('alert_settings').select(Object.keys(DEFAULTS).join()),
    c => c.from('emails').select('detail,sent_at,phoned_at').eq('kind', 'alert').or('sent_at.not.is.null,phoned_at.not.is.null').order('made_at', {ascending: false}).limit(5),
    PUSH_KEY && PHONES,
  ].map(call => call ? ask(call).catch(() => null) : null));
  if (user?.id !== who) return; // someone logged out or switched account meanwhile
  const before = JSON.stringify([watches, settings, sent, phones]);
  if (own) settings = own[0] || {...DEFAULTS, summary: user.user_metadata?.weekly ? 'weekly' : 'off', report: user.user_metadata?.report === true};
  if (mails) sent = mails;
  if (rung) phones = rung;
  if (list) watches = list;
  if (list && state === 'ready' && before === JSON.stringify([watches, settings, sent, phones])) return; // nothing new, so don't redraw
  state = list || state === 'ready' ? 'ready' : 'failed';
  tell.watches();
}
export const find = (kind, term, shop = null) => watches.find(w => w.kind === kind && w.term === term && w.shop_id === shop);

export async function add({kind, term, shop_id = null, label, links = [], alert, target, percent, count_preorders, created_at}) {
  const row = {kind, term, label: label.slice(0, 200), links, ...(shop_id ? {shop_id} : {}), ...(alert ? {alert} : {}), ...(target ? {target} : {}), ...(percent ? {percent} : {}), ...(count_preorders ? {count_preorders} : {}), ...(created_at ? {created_at} : {})};
  await ask(c => c.from('watches').upsert(row, {onConflict: 'user_id,kind,term,shop_id', ignoreDuplicates: true}));
  await refresh();
  return find(kind, term, shop_id);
}
export async function remove(row) {
  await ask(c => c.from('watches').delete().eq('id', row.id));
  watches = watches.filter(w => w.id !== row.id);
  tell.watches();
}
export async function edit(row, change) {
  await ask(c => c.from('watches').update(change).eq('id', row.id));
  Object.assign(row, change, change.alert ? {hit_at: null} : {}); // the database starts a saved alert afresh too
  tell.watches();
}

// ---------- email alerts ----------
// What applies until someone changes it. The same as in supabase/migrations and alerts/plan.mjs: change all three together.
const DEFAULTS = {email_on: true, drops: true, rises: false, targets: true, percent_on: true, percent: 10, back_in_stock: true, preorders: false, summary: 'off', report: false, frequency: 'daily'};
// Straight after logging in, what they have now can still be on its way
async function loadSettings() {
  for (let n = 0; n < 200 && !settings && (!user || state === 'loading'); n++) await new Promise(r => setTimeout(r, 50));
  if (!settings) await refresh();
  if (!settings) throw new Error('Their settings didn’t load');
}
let saving = Promise.resolve();
export function saveSettings(change) { // one at a time, so two quick changes can't undo each other
  const done = saving.then(async () => {
    if (!settings) await loadSettings();
    const next = {...settings, ...change};
    await ask(c => c.from('alert_settings').upsert(next, {onConflict: 'user_id'}));
    settings = next;
  });
  saving = done.catch(() => { /* whoever asked hears about it */ });
  return done;
}
export const askForTest = () => ask(c => c.rpc('ask_for_test_email'));
export const unsubscribe = (token, only) => ask(c => c.rpc('unsubscribe', {p_token: token, ...(only ? {p_only: only} : {})}));

// ---------- phone notifications ----------
// This browser's own address for them, kept so it can tell which of `phones` it is. See phone.js
const HERE = 'pp-phone', PHONES = c => c.from('phones').select('endpoint,name,made_at').order('made_at', {ascending: false});
export const phoneHere = {get: () => long.getItem(HERE), set: endpoint => long.setItem(HERE, endpoint), clear: () => long.removeItem(HERE)};
const reload = async () => { phones = await ask(PHONES); tell.watches(); };
export const savePhone = ({endpoint, p256dh, auth, name}) => ask(c => c.rpc('save_phone', {p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_name: name})).then(reload);
export const removePhone = endpoint => ask(c => c.from('phones').delete().eq('endpoint', endpoint)).then(reload);
// The other devices have just been logged out, so their notifications stop too
const onlyHere = () => PUSH_KEY && ask(c => c.from('phones').delete().neq('endpoint', phoneHere.get() || '')).then(reload).catch(() => { /* Alerts and emails still lists them */ });

// ---------- the item someone wanted to watch before logging in ----------
// Kept for a day, because the link in the confirmation email opens a new tab. Only a product, search, release or the weekly price report, a shop we know by its id and name, and a page of this site.
const WAIT = 'pp-wait';
export const waiting = {
  set: item => long.setItem(WAIT, JSON.stringify({...item, at: Date.now()})),
  clear: () => long.removeItem(WAIT),
  get() {
    try {
      const w = JSON.parse(long.getItem(WAIT));
      const good = w && Date.now() - w.at < 864e5 && ['product', 'search', 'release', 'report'].includes(w.kind) && [w.term, w.label, w.path].every(v => typeof v === 'string') && /^(#\/|\/(?![/\\]))/.test(w.path);
      const alert = good && w.kind === 'product' && (w.alert === 'target' && w.target > 0 || w.alert === 'percent' && w.percent > 0 || ['stock', 'any'].includes(w.alert));
      const shop = good && w.kind === 'product' && /^[a-z0-9-]{1,60}$/.test(w.shop_id) && typeof w.shop === 'string';
      if (good) return {...w, ...(shop ? {} : {shop_id: null, shop: null}), ...(alert ? {} : {alert: null, target: null, percent: null}), count_preorders: Boolean(alert) && w.alert === 'target' && w.count_preorders === true};
    } catch { /* not ours */ }
    return null;
  },
};

// ---------- plain words for what went wrong ----------
const WORDS = {
  invalid_credentials: 'That email and password don’t match. Check both, or reset your password.',
  signup_disabled: 'New accounts aren’t open yet. You can still search and compare prices without one.',
  otp_disabled: 'New accounts aren’t open yet. You can still search and compare prices without one.',
  weak_password: `Choose a longer password, at least ${MIN_PASSWORD} characters.`,
  same_password: 'That’s already your password. Choose a different one.',
  otp_expired: 'That link has expired or was already used.',
  email_exists: 'That email can’t be used. Try a different one.',
  email_address_invalid: 'That email address doesn’t look right.',
  captcha_failed: 'We couldn’t check that you’re not a bot. Try again.',
  bot_check: 'The check that keeps bots out didn’t finish. Pause any ad blocker for this page, then try again.',
  23505: 'That’s already on your watchlist.',
  PT409: 'Your watchlist is full at 300 items. Remove something first.',
  PT422: 'You watch 10 shops for this product, which is the most. Remove one first, or watch all shops.',
};
const offline = e => e.name === 'offline' || e.name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed/i.test(e.message);
export function explain(e) {
  if (offline(e)) return 'We couldn’t reach your account. Check your connection, then try again.';
  if (e.status === 429 || /rate_limit/.test(e.code)) return 'Too many tries. Wait a few minutes, then try again.';
  return WORDS[e.code] || 'Something went wrong. Try again in a minute.';
}
