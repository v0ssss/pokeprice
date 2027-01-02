// The small windows over the page, and the messages at the bottom of it. The one for comparing shops is in compare.js.
import {h, put} from './ui.js';
import {main} from './now.js';

export const dialog = document.getElementById('compare');
// Made here, not in index.html: for 10 minutes after an update a browser can pair this file with the page it kept from before.
export const asking = h('dialog', {id: 'ask', tabindex: -1, 'aria-labelledby': 'ask-title'});
const toastBox = h('div', {id: 'toast', role: 'status'});
document.body.append(asking, toastBox);
export const closeAsk = () => asking.close();
// the button in the message, for someone whose own button has gone
export const inToast = () => toastBox.querySelector('button');

export function open(d) {
  if (!document.querySelector('dialog[open]')) document.documentElement.style.setProperty('--bar', innerWidth - document.documentElement.clientWidth + 'px'); // the page behind must not jump sideways
  d.showModal();
  d.focus(); // not the first link: phones would draw a ring around it
}
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });


export function ask(title, ...parts) {
  put(asking, h('div', {class: 'col g20'}, h('h2', {id: 'ask-title'}, title), ...parts));
  open(asking);
}
asking.addEventListener('click', e => { if (e.target === asking) asking.close(); });
asking.addEventListener('close', () => { if (!asking.open) { settle(); asking.replaceChildren(); } }); // a typed password must not stay in the page
dialog.addEventListener('close', () => settle());
// While a window is open, nothing outside it can be seen clearly or pressed, so the message moves into it.
const settle = () => { const at = asking.open ? asking : dialog.open ? dialog : document.body; if (toastBox.parentNode !== at) at.append(toastBox); };
let toastEnds;
export function toast(text, ...actions) {
  clearTimeout(toastEnds);
  settle();
  actions = actions.filter(Boolean);
  const from = document.activeElement; // where the keyboard goes back to
  const end = () => {
    if (toastBox.matches(':hover') || toastBox.querySelector(':focus-visible')) { toastEnds = setTimeout(end, 2000); return; } // still being used
    const lost = toastBox.contains(document.activeElement);
    toastBox.replaceChildren();
    if (lost) back();
  };
  const back = () => (from?.isConnected && from !== document.body && !toastBox.contains(from) ? from : main.querySelector('h1') || main).focus({preventScroll: true});
  put(toastBox, h('span', null, text), actions.length > 0 && h('span', {class: 'row'}, actions.map(a => h('button', {class: 'link', type: 'button', onclick: () => { toastBox.replaceChildren(); back(); a.run(); }}, a.label))));
  toastEnds = setTimeout(end, actions.length ? 10e3 : 5e3);
}
