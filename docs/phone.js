// Phone notifications: alerts that pop up on this phone or computer, even when the site isn't open. They're off until someone turns them on here, and
// each browser is turned on by itself. sw.js shows them, and alerts/phone.mjs sends them.
import * as config from './config.js';
import * as account from './account.js';
import {h, day} from './ui.js';

export const on = Boolean(config.PUSH_KEY && account.on);
const agent = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(agent) || /Macintosh/.test(agent) && navigator.maxTouchPoints > 1; // an iPad says it's a Mac
// Opened from an iPhone's home screen. It keeps its own login, apart from the browser's, and links in emails open in the browser. So it logs in with a code.
export const app = on && navigator.standalone === true;
const thing = /iPhone|iPod/.test(agent) ? 'iPhone' : apple ? 'iPad' : /Android/.test(agent) ? /Mobile/.test(agent) ? 'Android phone' : 'Android tablet' : /Windows/.test(agent) ? 'Windows computer' : /Macintosh/.test(agent) ? 'Mac' : /CrOS/.test(agent) ? 'Chromebook' : 'Computer';
const browser = [[/Edg/, 'Edge'], [/OPR/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox/, 'Firefox'], [/Chrome/, 'Chrome'], [/Safari/, 'Safari']].find(([is]) => is.test(agent))?.[1];
const hand = apple || /Android/.test(agent), here = !hand ? 'this computer' : /iPad|tablet/.test(thing) ? 'this tablet' : 'this phone';
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

let site; // the parts of the site this uses: see the end of app.js
export const use = parts => {
  site = parts;
  if (app) navigator.serviceWorker?.addEventListener('message', e => { if (/^\/(?![/\\])/.test(e.data?.to)) site.go(e.data.to); }); // someone tapped a notification
};

// ---------- this browser's own address for them ----------
const bytes = key => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const current = async () => (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
const ours = sub => { const k = sub.options?.applicationServerKey; return !k || String(new Uint8Array(k)) === String(bytes(config.PUSH_KEY)); };
async function save() {
  const at = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
  let sub = await at.pushManager.getSubscription();
  if (sub && !ours(sub)) { await sub.unsubscribe(); sub = null; } // made for keys we no longer use
  sub ??= await at.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: bytes(config.PUSH_KEY)});
  const {endpoint, keys: {p256dh, auth}} = sub.toJSON(), was = account.phoneHere.get();
  account.phoneHere.set(endpoint); // before it's saved, because the page is drawn again as soon as it is
  try { await account.savePhone({endpoint, p256dh, auth, name: apple || !browser ? thing : `${thing}, ${browser}`}); } catch (e) { if (was) account.phoneHere.set(was); else account.phoneHere.clear(); throw e; }
  if (was && was !== endpoint) await account.removePhone(was);
  return at;
}
// Makes this browser forget them, whether or not our database can be reached. An address nobody listens to any more is deleted when the next one is sent.
async function forget() {
  account.phoneHere.clear();
  const sub = able() && await current();
  if (sub) await sub.unsubscribe();
}
async function turnOn() {
  if (await Notification.requestPermission() !== 'granted') return false; // first, because phones only ask straight after a tap
  const at = await save();
  at.showNotification('Notifications are on', {body: `This is how your alerts will look on ${here}.`, tag: 'pokeprice', icon: '/icon-192.png', badge: '/icon-mark.png', data: {to: '/alerts'}}).catch(() => { /* the alerts still come */ });
  return true;
}
async function turnOff() {
  const was = account.phoneHere.get();
  if (was) await account.removePhone(was);
  await forget();
}
account.when('leave', async () => { if (account.phoneHere.get()) await turnOff().catch(forget); });

// Once after each login: has anything changed since this browser was saved? Browsers can change their address, and someone may have removed this one
// from another device, or logged in here as someone else.
let looked;
export async function sync() {
  const was = account.phoneHere.get(), who = account.user?.id;
  if (!on || !was || !who || !account.phones || looked === who) return;
  looked = who;
  try {
    const sub = able() && Notification.permission === 'granted' && await current(), listed = account.phones.some(p => p.endpoint === was);
    if (!sub || !listed) { if (listed) await account.removePhone(was); await forget(); } else if (sub.endpoint !== was || !ours(sub)) await save();
  } catch { /* it's tried again next time */ }
}

// ---------- on the Alerts and emails page ----------
const SHOW = {
  home: () => [h('p', {class: 'mut'}, 'On an iPhone or iPad, your alerts can pop up once PokePrice is on your home screen:'),
    h('ol', {class: 'steps'}, h('li', null, 'Open pokeprice.org in Safari. Tap the Share button, then Add to Home Screen.'), h('li', null, 'Open PokePrice from its new icon and log in. We’ll email you a code to type in.'), h('li', null, 'Tap the bell at the top, then turn on phone notifications.'))],
  old: () => [h('p', {class: 'mut'}, 'These need iOS 16.4 or later. Update in the Settings app, under General, then Software Update.')],
  cannot: () => [h('p', {class: 'mut'}, 'This browser can’t show notifications. If PokePrice opened inside another app, such as Instagram or Facebook, open pokeprice.org in your phone’s own browser instead.')],
  blocked: () => [h('p', {class: 'mut'}, `Notifications from PokePrice are blocked on ${here}. `, app ? 'Allow them in the Settings app, under Notifications, then open this page again.' : 'Allow them for this site in your browser’s settings, then open this page again.')],
  ready: () => [h('p', {class: 'mut'}, hand ? `Your alerts can pop up on ${here}, even when PokePrice isn’t open. They come at the same time as the emails.`
    : 'Your alerts can pop up on this computer while your browser is running. To get them on your phone, log in to PokePrice there and open this page.')],
};
export function section() {
  if (!on || !account.phones) return null;
  const was = account.phoneHere.get(), mine = account.phones.find(p => p.endpoint === was), others = account.phones.filter(p => p !== mine);
  const way = apple && !app && !able() ? 'home' : !able() ? app ? 'old' : 'cannot' : Notification.permission === 'denied' ? 'blocked' : 'ready';
  const again = () => document.getElementById('phone-switch')?.focus({preventScroll: true}); // the page is drawn again when it's saved
  let busy = false;
  const flip = h('button', {class: 'tg', id: 'phone-switch', type: 'button', role: 'switch', 'aria-label': `Notifications on ${here}`, 'aria-checked': String(Boolean(mine)), onclick: async () => {
    if (busy) return;
    busy = true;
    const set = v => flip.setAttribute('aria-checked', String(v));
    set(!mine);
    const slow = setTimeout(() => site.toast('One moment. This can take a few seconds…'), 1500); // the browser has to ask its own service first
    try {
      if (mine) { await turnOff(); site.toast(`Notifications are off on ${here}.`); again(); } else if (await turnOn()) { site.toast(`Notifications are on for ${here}.`); again(); } else {
        set(false);
        if (Notification.permission === 'denied') site.relist();
        site.toast(`Not turned on. ${here[0].toUpperCase() + here.slice(1)} didn’t allow notifications.`);
      }
    } catch (e) {
      set(Boolean(mine));
      site.toast(e.code || e.status || e.name === 'offline' ? account.explain(e) : 'This browser wouldn’t turn them on. Try again, or use a different browser.');
    }
    clearTimeout(slow);
    busy = false;
  }});
  return h('section', {class: 'panel'}, h('div', {class: 'sw'}, h('div', null, h('h2', null, 'Phone notifications'), ...SHOW[way]()), (way === 'ready' || mine) && flip),
    others.length > 0 && h('ul', {class: 'lines', 'aria-label': 'Also turned on for'}, others.map(p => h('li', null, h('div', {class: 'grow'}, h('h3', null, p.name), h('p', {class: 'mut sm'}, `On since ${day(Math.floor(Date.parse(p.made_at) / 864e5))}`)),
      h('button', {class: 'b q', type: 'button', onclick: async () => { try { await account.removePhone(p.endpoint); again(); site.toast(`Notifications are off on ${p.name}.`); } catch (e) { site.toast(account.explain(e)); } }}, 'Turn off', h('span', {class: 'hide'}, ` on ${p.name}`))))));
}
