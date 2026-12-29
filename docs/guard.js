// The check that keeps bots from making accounts or guessing passwords: Cloudflare Turnstile.
// Off until config.js has its site key. It loads only on pages with a form that needs it, most people never see it,
// and the database refuses the form without it once it's switched on there too.
import * as config from './config.js';
import {h} from './ui.js';

export const on = Boolean(config.BOT_KEY);
const blocked = () => Object.assign(new Error('The bot check didn’t finish'), {code: 'bot_check'});
let script;
const load = () => script ??= new Promise((done, fail) => {
  const s = h('script', {src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'}); // Cloudflare doesn't allow a copy of this
  s.onload = () => window.turnstile ? done(window.turnstile) : s.onerror();
  s.onerror = () => { s.remove(); script = null; fail(blocked()); };
  document.head.append(s);
});

// One for each form. `box` goes above the form's button, and is empty unless someone has to tick something.
// token() runs the check and gives a pass that works once.
export function guard() {
  if (!on) return {box: null, token: async () => undefined};
  const box = h('div', {class: 'guard'});
  load().catch(() => { /* token() tries again and says so */ });
  return {box, async token() {
    const t = await load();
    return new Promise((done, fail) => {
      const end = () => { clearTimeout(late); box.classList.remove('ask'); setTimeout(() => { if (id) t.remove(id); }); };
      const stop = () => { end(); fail(blocked()); return true; }; // true: we've dealt with it, so nothing goes to the console
      const late = setTimeout(stop, 30e3);
      const id = t.render(box, {
        sitekey: config.BOT_KEY, appearance: 'interaction-only', size: box.clientWidth < 300 ? 'compact' : 'flexible', retry: 'never',
        theme: document.documentElement.classList.contains('light') ? 'light' : 'dark', language: 'en', 'response-field': false,
        callback: pass => { end(); done(pass); },
        'before-interactive-callback': () => { clearTimeout(late); box.classList.add('ask'); }, // take as long as you like
        'error-callback': stop, 'unsupported-callback': stop,
      });
      if (!id) stop();
    });
  }};
}
