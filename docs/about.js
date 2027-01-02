// The page about PokePrice, for the browser and for the page Cloudflare sends first. Who runs the site and where to write come from config.js.
import {h} from './ui.js';

export const ABOUT = {title: 'About PokePrice: what it does and who runs it', description: 'What PokePrice does, how it checks Pokémon TCG prices at Australian shops, who runs it and how to write to us.'};
const part = (heading, ...parts) => h('section', null, h('h2', null, heading), ...parts), p = (...words) => h('p', null, ...words), to = (href, label) => h('a', {href}, label);

// Cloudflare's page keeps the place of the address and doesn't say it, because programs that send spam read pages like that.
export function aboutView({by, contact, still}) {
  return h('article', {class: 'read'}, h('div', null, h('h1', {tabindex: -1}, 'About PokePrice'),
    p('PokePrice shows what Australian shops charge for sealed Pokémon TCG products, such as booster boxes, Elite Trainer Boxes and tins, and who has them in stock.')),
  part('What it does',
    p('The same box can be at dozens of shops, each with its own price and its own way of writing the name. PokePrice puts them together as one product, cheapest first, with a link to each shop. We don’t sell anything. When you buy, you buy from the shop.'),
    p('Searching and comparing need no account. A free account lets you watch products and get an email when a price drops or something is back in stock.')),
  part('How prices are checked',
    p('A computer reads the shops’ websites, most of them about every half hour. It follows the rules each website sets for automatic visits, and leaves out any shop that asks not to be checked. ', to('/shops', 'See every shop we check'), '.'),
    p('It matches products by the names shops give them, so it can get some wrong. If you see a listing in the wrong place, tap the flag beside it to tell us. Prices don’t include postage and can change between checks, so look at the shop’s own page before you pay.')),
  part('Who runs it', p(by && `PokePrice is run by ${by}. `, 'It isn’t affiliated with The Pokémon Company or any shop listed.')),
  contact && part('Write to us', h('p', {class: still && 'hold'}, 'Send questions, mistakes and ideas to ', still ? 'an address that shows here' : to('mailto:' + contact, contact), '. If you run a shop and want something fixed or your shop left out, use the same address.')),
  p('The ', to('/privacy', 'privacy policy'), ' says what we keep about you, and the ', to('/terms', 'terms of use'), ' cover the rest.'));
}
