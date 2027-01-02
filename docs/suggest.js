// The first few products under a search box while someone types. They're ordinary links, so they can be opened in a new tab, and the Tab and arrow keys go
// through them. `look` gives what there is for some words, or null when the prices won't load.
import {STOCK} from './data.js';
import {h, put, picture, price, plural, productLink} from './ui.js';
import {named} from './views.js';

export function suggest(form, input, look) {
  const box = h('div', {class: 'found', hidden: true}), says = h('p', {class: 'hide', role: 'status'});
  let wait;
  const close = () => { clearTimeout(wait); box.hidden = true; put(box); put(says); };
  const show = async () => {
    const q = input.value.trim(), d = q.length > 1 ? await look(q).catch(() => null) : null;
    if (q !== input.value.trim() || !form.contains(document.activeElement)) return; // they've typed more, or gone somewhere else
    if (!d?.found.length && !d?.meant) return close();
    const row = ({g, best, n}) => h('li', null, h('a', {href: productLink(g)}, picture(g, 's'), h('span', null, h('strong', null, named(g)), h('span', {class: 'mut sm'}, best.status === 'in' ? plural(n, 'shop') : STOCK[best.status])), price(best.price)));
    put(box, d.found.length > 0 && h('ul', null, d.found.map(row)), d.all > d.found.length && h('a', {class: 'found-all', href: d.href}, `See all ${plural(d.all, 'product')}`), d.meant && h('a', {class: 'found-all', href: d.meant.href}, `Did you mean ${d.meant.q}?`));
    box.hidden = false;
    put(says, d.meant ? `Nothing found. Did you mean ${d.meant.q}?` : `${plural(d.all, 'product')}, with the first ${d.found.length} under the search box.`);
  };
  const soon = () => { clearTimeout(wait); wait = setTimeout(show, 100); };
  input.addEventListener('input', soon);
  input.addEventListener('focus', () => { if (input.value.trim()) soon(); });
  form.addEventListener('submit', close);
  box.addEventListener('click', e => { if (e.target.closest('a') && !e.ctrlKey && !e.metaKey && !e.shiftKey) setTimeout(close); }); // after the page has read the link
  form.addEventListener('keydown', e => {
    if (box.hidden || !['ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Escape') { input.focus(); return close(); }
    const stops = [input, ...box.querySelectorAll('a')], at = stops.indexOf(document.activeElement);
    stops[(at + (e.key === 'ArrowDown' ? 1 : stops.length - 1)) % stops.length]?.focus();
  });
  form.addEventListener('focusout', e => { if (e.relatedTarget && !form.contains(e.relatedTarget)) close(); });
  document.addEventListener('pointerdown', e => { if (!box.hidden && !form.contains(e.target)) close(); }); // Safari doesn't move the focus to a link or a button
  form.append(box, says);
  return form;
}
