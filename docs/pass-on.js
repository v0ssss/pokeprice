// The Share button on a product's page, and the window it opens. The picture is the one people see with the link in chats and groups:
// cloudflare/picture.mjs draws it. Nothing here needs an account or tells us who shared what.
// Blockers of ads and social buttons stop files and hide parts with names like share.js, and the site can't start without this file. So it and
// its styles are called something else.
import {h, put, send, productLink} from './ui.js';
import {named, pictureWords, pictureLink, pictureAlt} from './views.js';

// `at` is when the prices were checked. `ask` opens a small window, `close` shuts it, and `toast` shows a message: they come from app.js
export const shareButton = (g, tools) => h('button', {class: 'b q pass-on', type: 'button', 'aria-haspopup': 'dialog', onclick: () => open(g, tools)}, send(), h('span', null, 'Share', h('span', {class: 'hide'}, ` ${named(g)}`)));

function open(g, {at, ask, close, toast}) {
  const words = pictureWords(g, at), src = g.slug && pictureLink(g, words), file = `${g.slug}.png`, link = location.origin + productLink(g);
  const share = async (what, sorry) => {
    try { await navigator.share(await what()); close(); } catch (e) { if (e.name !== 'AbortError') toast(sorry); } // AbortError: they changed their mind
  };
  const byHand = h('div', {hidden: true}), copy = async () => {
    try { await navigator.clipboard.writeText(link); close(); toast('Link copied.'); } catch {
      const box = h('input', {class: 'in', readonly: true, value: link});
      put(byHand, h('label', {class: 'fld'}, 'Copy this link', box));
      byHand.hidden = false;
      box.select();
    }
  };
  // Phones send the picture itself to another app, or save it with their photos. Anywhere else it's downloaded.
  const canSend = matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [new File([''], file, {type: 'image/png'})]});
  const image = async () => ({files: [new File([await (await fetch(src)).blob()], file, {type: 'image/png'})]});
  const save = src && (canSend ? h('button', {class: 'b q full', type: 'button', onclick: () => share(image, 'That didn’t work. Press and hold the picture instead.')}, 'Share picture')
    : h('a', {class: 'b q full', href: src, download: file}, 'Save picture'));
  const pic = src && h('img', {class: 'card-pic', src, alt: pictureAlt(words), width: 1200, height: 630}), seen = src && h('div', {class: 'col g8'}, pic, h('p', {class: 'mut sm'}, 'Most chats and groups show this picture with the link.'));
  if (src) pic.onerror = () => { seen.remove(); save.remove(); }; // the link still works without it
  ask('Share this product', seen, h('div', {class: 'col'},
    navigator.share && h('button', {class: 'b full', type: 'button', onclick: () => share(() => ({title: words.name, text: `${words.name}: ${words.price}`, url: link}), 'That didn’t work. Copy the link instead.')}, 'Share link'),
    h('button', {class: navigator.share ? 'b q full' : 'b full', type: 'button', onclick: copy}, 'Copy link'), byHand, save),
    h('button', {class: 'b q full bare', type: 'button', onclick: close}, 'Close'));
}
