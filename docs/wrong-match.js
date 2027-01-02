// "Report a wrong match": the flag beside each shop's listing, and the window it opens. It needs no account, and what it sends says nothing
// about who sent it: docs/legal.js tells people so.
import {WRONG} from './data.js';
import {h, put, flag, picture} from './ui.js';
import {form, stop} from './forms.js';
import {named} from './views.js';

const told = new Set(); // the listings they've reported since the site opened

// `ask` opens a small window, `close` shuts it, and `toast` shows a message: they come from app.js
export function reportButton(g, i, tools) {
  const b = h('button', {class: 'flag', type: 'button', onclick: () => open(g, i, tools, show)}, flag());
  const show = () => {
    b.classList.toggle('on', told.has(i.url));
    b.setAttribute('aria-label', `${told.has(i.url) ? 'Reported' : 'Report a wrong match'}: ${i.title}, at ${i.store}`);
    b.title = told.has(i.url) ? 'Reported' : 'Report a wrong match';
  };
  show();
  return b;
}

function open(g, i, {ask, close, toast}, done) {
  const note = h('textarea', {class: 'in', rows: 2, maxlength: 300, 'aria-describedby': 'note-hint'}), about = h('span'), hint = h('p', {class: 'mut sm', role: 'status'});
  let why = '';
  const choose = to => {
    why = to;
    note.required = why === 'other';
    about.textContent = note.required ? 'What’s wrong?' : 'Anything to add? (optional)';
    put(hint, why === 'price' && 'Shops change prices between our checks. We read most of them about every 30 minutes, so this may fix itself soon.');
  };
  choose('');
  ask('Report a wrong match',
    h('div', {class: 'row item-wait'}, picture(g, 's'), h('div', {class: 'grow col g8'}, h('p', null, h('strong', null, i.store), ` calls it “${i.title}”.`), h('p', {class: 'mut'}, `We have it as ${named(g)}.`))),
    form('Send report', async () => {
      let r;
      try { r = await fetch('/wrong-match', {method: 'POST', body: JSON.stringify({product: g.key, url: i.url, why, note: note.value})}); } catch { throw stop('It didn’t send. Check your connection, then try again.'); }
      if (!r.ok) throw stop(r.status === 429 ? r.headers.get('Retry-After') ? 'That’s a few at once. Wait a minute, then try again.' : 'We’ve had a lot of reports today. Please try again tomorrow.' : 'It didn’t send. Try again in a minute.');
      told.add(i.url);
      done();
      close();
      toast('Thanks for telling us. We’ll take a look.');
    }, h('fieldset', null, h('legend', null, 'What’s wrong with it?'), Object.entries(WRONG).map(([to, words]) => h('label', {class: 'ck'}, h('input', {type: 'radio', name: 'why', required: true, autocomplete: 'off', onchange: () => choose(to)}), words)), hint),
      h('div', {class: 'col g8'}, h('label', {class: 'fld'}, about, note), h('p', {class: 'mut sm', id: 'note-hint'}, 'We don’t keep who sent it, so please leave out names and contact details.'))),
    h('button', {class: 'b q full bare', type: 'button', onclick: close}, 'Cancel'));
}
