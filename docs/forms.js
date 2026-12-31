// Forms that show what went wrong without losing what was typed.
import * as account from './account.js';
import {h, put} from './ui.js';

// `run` does the work. If it throws, the reason shows above the button. To put the button somewhere else, give a function in place of the fields:
// it gets the button and the reason, and gives back everything in the form.
export function form(label, run, ...fields) {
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
  }}, ...(typeof fields[0] === 'function' ? fields[0](b, problem) : [...fields, problem, b]));
}
export const stop = (...parts) => Object.assign(new Error('shown in the form'), {parts});
export function field(label, attrs, hint) {
  const input = h('input', {class: 'in', required: true, ...attrs}), id = hint && 'hint-' + attrs.name;
  if (hint) input.setAttribute('aria-describedby', id);
  const box = h('div', {class: 'col g8'}, h('label', {class: 'fld'}, label, input), hint && h('p', {class: 'mut sm', id}, hint));
  return {box, input};
}
