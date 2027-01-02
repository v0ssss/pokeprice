// The privacy policy and terms. Who runs the site and where to write come from config.js, because this code is public.
// Until both are filled in, the pages say they're a draft. If what the site keeps or who handles it changes, change these too.
import * as config from './config.js';
import {h, put} from './ui.js';

const main = document.getElementById('main');
const draft = !config.CONTACT || !config.RUN_BY;
const contact = () => config.CONTACT ? h('a', {href: 'mailto:' + config.CONTACT}, config.CONTACT) : '[contact address to come]';
const away = (label, href) => h('a', {href, target: '_blank', rel: 'noopener'}, label, h('span', {class: 'hide'}, ' (opens in a new tab)'));
const p = (...parts) => h('p', null, ...parts);
const list = (...items) => h('ul', null, items.filter(Boolean).map(i => h('li', null, i)));
const part = (heading, ...parts) => h('section', null, h('h2', null, heading), ...parts);

function page(title, updated, ...parts) {
  document.title = `${title} | PokePrice`;
  put(main, h('article', {class: 'read'}, h('div', null, h('h1', {tabindex: -1}, title), h('p', {class: 'mut'}, `Updated ${updated}`)),
    draft && h('p', {class: 'note bad'}, 'This is a draft. It isn’t in force yet.'), ...parts));
}

export function privacy() {
  page('Privacy policy', '2 January 2027',
    p('You can search, compare and open products without telling us who you are. If you make an account, we keep your email address, your watchlist and your alert settings, so the site can do its job. We count page views and clicks to shops, but never who made them. We don’t sell your details, and there are no ads or tracking cookies.'),
    part('Who we are', p('PokePrice is run by ', config.RUN_BY || '[name to come]', '. For questions, requests and complaints about your details, write to ', contact(), '.')),
    part('If you don’t have an account',
      p('We don’t ask for your details. Other companies send parts of the site to your browser. As with any website, each one sees your IP address and which browser you use:'),
      list('Cloudflare sends the site and the prices.', 'GitHub sends the prices when Cloudflare can’t.', 'The shops, and the companies that host their sites, send the product photos.', 'TCGdex and TCGplayer send the pictures of cards, only on the page for opening pretend packs.'),
      p('When you follow a link to a shop, that shop’s own privacy policy applies.'),
      p('The Share button copies a product’s link or hands it to an app you choose. We don’t find out who you send it to.')),
    part('What we count',
      p('We keep totals for each day, so we know which pages are useful and how often people go on to a shop:'),
      list('How many times each page was opened. A search counts as Browse, without the words you typed or the filters you chose.', 'How many visits there were. A visit starts when someone comes from another site or opens ours directly.',
        'How many times people followed a link to each shop.', 'How many accounts were made.'),
      p('A total looks like “Delta Reign Booster Box, 31 December, 12 views”. We don’t keep who opened a page, what else they opened, or their IP address, browser or location, and we don’t connect any of it to an account. Counting uses no cookies and keeps nothing in your browser. The totals aren’t about any one person, so we keep them.'),
      p('To stop anyone sending thousands at once, Cloudflare keeps a tally for each IP address for about a minute. We don’t see or keep that tally.'),
      p('If you’d rather not be counted, you can ', h('a', {href: '/my-visits'}, 'leave your browser out of the totals'), '. It then remembers that you asked.')),
    part('If you report a wrong match',
      p('Using the flag beside a shop’s listing sends us that listing, what you said was wrong with it, any note you added and the time. We don’t keep who sent it, their IP address or their browser, and we don’t connect it to an account. Cloudflare’s one-minute tally, described above, applies here too. Please leave names and contact details out of the note.'),
      p('Reports are emailed to whoever runs PokePrice, and deleted from our database after 90 days.')),
    part('If you make an account',
      p('We collect these from you as you use the site:'),
      list('Your email address, the display name you choose and, if you set a password, a scrambled version of it that nobody can read.', 'What you watch and at which shops, the releases you want pre-order emails about, your target prices, your alert settings and when you added each item.', 'Whether you asked for the weekly price report by email, and when.',
        'The alerts, summaries and price reports we made for you in the last 90 days.', 'When you logged in, with the IP address and browser you used.'),
      p('We use them to run your account, send the emails you’ve asked for and keep the site secure. Nothing else.'),
      config.BOT_KEY && p('Forms that need your password or send you an email are protected by Cloudflare Turnstile, which looks at your IP address and technical details about your browser to tell people from bots. ', away('Read Cloudflare’s Turnstile notice', 'https://www.cloudflare.com/turnstile-privacy-policy/'), '.')),
    part('Emails',
      p('We email you to confirm your address, log you in, set or reset your password and tell you about changes to your account. We also send price and stock alerts, which are on when you make an account. Only if you ask, we send a summary of your watchlist, the weekly price report on Sundays, and an email when a release’s pre-orders open. Each of these has an unsubscribe link, and you can switch them off under Alerts and emails.')),
    config.PUSH_KEY && part('Phone notifications',
      p('These are off until you turn them on, and each phone or computer is turned on by itself. For each one we keep the address and keys its browser gives us, what it is, such as “iPhone” or “Windows computer, Edge”, and when you turned it on. We only use them to send the alerts you’ve asked for.'),
      p('The company behind your browser’s notifications delivers them: Google, Apple, Mozilla or Microsoft. It can tell that we sent one and when, but not what it says. If one has a product’s photo, your device gets that from the shop.'),
      p('We delete a device’s details when you turn notifications off for it, log out on it or delete your account.')),
    part('Who handles your details for us',
      list('Supabase, a company in Singapore and the United States, stores accounts, watchlists, the daily totals and reports of wrong matches in Sydney. Some of its support staff work in other countries.',
        'Resend sends our emails and keeps copies in the United States for 30 days.', 'GitHub, in the United States, runs the program that works out who to tell. Your email address and watchlist pass through it, and so do reports of wrong matches' + (config.PUSH_KEY ? ' and the addresses for phone notifications.' : '.'), 'Cloudflare delivers the site from computers around the world, adds each page view and shop click to the totals, and passes on reports of wrong matches.'),
      p('We don’t give your details to shops or anyone else, unless the law makes us.')),
    part('Kept in your browser',
      p('Your browser remembers your login, whether you chose light or dark, whether you asked not to be counted, and for up to a day what you were about to watch, or the email you were about to ask for, before you logged in. ' + (config.PUSH_KEY ? 'If you turned on phone notifications, it also remembers that, with the small program that shows them. ' : '') + 'If you turn the sound off while opening pretend packs, it remembers that too. If the site doesn’t start, it also counts how many times it has tried again, until it starts or you close the tab. We don’t set cookies.')),
    part('Seeing, changing and deleting your details',
      p('In Settings you can change your name, email and password, and download your watchlist. To see or correct anything else, write to us. We’ll answer within 30 days.'),
      p('We keep your details until you delete your account. Delete account, in Settings, removes your login, watchlist, settings, alert history and phone notifications from our database straight away. Copies of emails already sent, and any security logs and backups kept by the companies above, are cleared on their own schedules.')),
    part('Children', p('You need to be 16 or older to make an account.')),
    part('Complaints', p('Write to us first and we’ll answer within 30 days. If you’re not happy with the answer, you can contact the ', away('Office of the Australian Information Commissioner', 'https://www.oaic.gov.au/privacy/privacy-complaints'), '.')),
    part('Changes to this policy', p('The date at the top shows when it last changed. If we want to use your details in a new way, we’ll say so on the site before we start.')));
}

export function terms() {
  page('Terms of use', '1 January 2027',
    part('What PokePrice does', p('PokePrice lists prices and stock for sealed Pokémon TCG products from Australian shops, so you can compare them. We don’t sell anything. When you buy, you buy from the shop, and its terms, delivery and refunds apply.')),
    part('Prices and stock can be wrong', p('A computer reads the shops’ websites, about every half hour at best. Prices and stock can change between checks, and products can be matched to the wrong listing. If you see one, tap the flag beside it to tell us. Prices don’t include postage. A shared picture and a weekly price report keep the prices from the date written on them. Check the shop’s own page before you pay.'),
      p('We try to leave out other card games, loose cards, empty boxes, and stock a shop says is opened or damaged. When a sold-out item’s last price can’t be right, we show “No price”. A computer does this too, so it can miss things or leave out something it shouldn’t.')),
    part('Release dates', p('The dates in the release calendar come from Pokémon’s own announcements, and they can change. Shops can get their stock later, and can cancel or cut back pre-orders. Check with the shop before you count on one.')),
    part('Opening pretend packs', p('That page is a game. Nothing is bought, sold or won there. What’s in each pack is chosen at random, using odds that people who open packs have counted, because Pokémon doesn’t publish any. Card prices are the cheapest at the Australian shops we check, or what a card sold for in the United States, in Australian dollars, when none of them have it. Selling a card usually gets you less. Real packs can turn out very differently, so don’t decide what to spend by it.')),
    part('Alerts', p(`Alerts rely on those checks and on email${config.PUSH_KEY ? ', or on your phone’s notifications' : ''}. They can arrive late, or not at all, so don’t rely on them for something you can’t afford to miss.`)),
    part('Your account',
      list('You need to be 16 or older.', 'Use an email address that belongs to you, and keep your login links and password to yourself.', 'You can delete your account at any time in Settings.', 'We can limit or close an account that’s used to harm the site or other people. If we do, we’ll email you.')),
    part('Fair use', p('Don’t try to break the site or get into someone else’s account, and don’t send so much automatic traffic that it slows down for others.')),
    part('Shops, photos and names',
      p('Shop names, product photos and trade marks belong to their owners. PokePrice isn’t affiliated with The Pokémon Company or any shop listed.'),
      p('If you run a shop and want something fixed or your shop left out, write to ', contact(), '. We’ll take out any shop that asks.')),
    part('If something goes wrong', p('PokePrice is free, and we can’t promise it will always be right or always be available. As far as the law allows, we aren’t responsible for losses from relying on a price, a stock level or an alert. Nothing here takes away your rights under the Australian Consumer Law.')),
    part('Changes', p('The site and these terms can change. The date at the top shows when the terms last did. If you don’t agree with a change, you can delete your account. Australian law applies to these terms.')),
    part('Your details', p('The ', h('a', {href: '/privacy'}, 'privacy policy'), ' says what we keep and how to delete it.')));
}

// ---------- leaving this browser out of the counts ----------
// Mostly for whoever runs the site, so their own visits don't look like other people's. The privacy policy links here, because PokePrice on an
// iPhone's home screen remembers things apart from Safari and has nowhere to type an address.
export async function myVisits() {
  document.title = 'Visitor counts, PokePrice';
  const says = h('p', {class: 'mut', role: 'status'}), row = h('div', {class: 'sw'}, h('div', null, h('h2', null, 'Count this browser'), says));
  put(main, h('article', {class: 'read'}, h('div', null, h('h1', {tabindex: -1}, 'Visitor counts'), p('We keep daily totals of how often pages are opened, never who opened them. You can leave this browser out of them.')),
    h('section', {class: 'panel'}, row),
    h('div', null, p('This only changes the browser you’re using now, so do the same in any others. PokePrice on an iPhone’s home screen is separate from Safari.'),
      p('Counting starts again if you clear your browsing data, and it’s always on at first in a private window.'), p(h('a', {href: '/privacy'}, 'Read what we count')))));
  const counts = await import('./count.js').catch(() => null);
  if (!counts) { says.textContent = 'The counting didn’t load, most likely because of an ad blocker. Nothing you open here is counted.'; return; }
  const flip = h('button', {class: 'tg', type: 'button', role: 'switch', 'aria-label': 'Count this browser', onclick: () => {
    try { counts.setCounted(!counts.counted()); } catch { says.textContent = 'This browser won’t remember that, so it’s still counted. Check that it lets websites save data.'; return; }
    show();
  }});
  const show = () => { const on = counts.counted(); flip.setAttribute('aria-checked', String(on)); says.textContent = on ? 'On. What you open here is added to the totals.' : 'Off. Nothing you open here is counted.'; };
  show();
  row.append(flip);
}
