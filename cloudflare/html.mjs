// Just enough of a web page for the site's own display code (docs/ui.js and docs/views.js) to run on Cloudflare and come out as HTML text.
// Everything that goes in is escaped on the way out, so a shop's title can't add anything to the page.
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const EMPTY = new Set(['img', 'input', 'br']); // these have no end tag

class Element {
  constructor(tag) { this.tag = tag; this.attributes = {}; this.children = []; this.style = {setProperty() { /* styles are for the browser */ }}; }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener() { /* nothing here can be pressed until the site's own code takes over */ }
  get classList() {
    const list = new Set((this.attributes.class || '').split(' ').filter(Boolean)), set = () => { this.attributes.class = [...list].join(' '); };
    return {add: c => { list.add(c); set(); }, remove: c => { list.delete(c); set(); }};
  }
  toString() {
    const open = `<${this.tag}${Object.entries(this.attributes).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>`;
    return EMPTY.has(this.tag) ? open : `${open}${html(this.children)}</${this.tag}>`;
  }
}
export const html = parts => [parts].flat(2).filter(c => c !== null && c !== undefined && c !== false).map(c => c instanceof Element ? c.toString() : esc(c)).join('');

globalThis.document ??= {createElement: tag => new Element(tag), createElementNS: (space, tag) => new Element(tag)};
