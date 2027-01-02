# PokePrice

**Compare sealed Pokémon TCG prices and stock across more than 100 Australian shops.**

[**Open PokePrice**](https://pokeprice.org/)

[![Check prices](https://github.com/v0ssss/pokeprice/actions/workflows/check.yml/badge.svg)](https://github.com/v0ssss/pokeprice/actions/workflows/check.yml)

The same booster box can be sold by dozens of shops, each with its own price, stock and way of writing the name. PokePrice checks those shops automatically, works out which listings are the same product, and puts them side by side so you can find the cheapest one in stock.

## What it does

- **One result per product.** Listings from different shops are matched, even when the titles are worded differently.
- **Compare shops.** See each shop's price and stock, from cheapest to dearest, with a link to buy from the shop. Shops with it in stock come first, and sold out ones have their own list below. From there you can open the product's own page for its price history and details.
- **Search.** Finds products by name, set, type or a shop's own wording, with matches in the product's own name first. "etb" finds Elite Trainer Boxes. As you type, the first five products show under the search box with their prices. If nothing that matches is in stock, it shows what's on pre-order and says so. If nothing matches at all, it suggests the nearest name, so "charzard" leads to Charizard.
- **Filters.** Language (English, Japanese, Chinese, Korean), availability, product type, set, shop and highest price. They all work on phones, and the page address keeps them, so a search can be shared as a link. Clear all filters goes back to how the page starts.
- **Sorting.** Most shops, just restocked, cheapest or dearest.
- **Homepage.** Today's best deal, popular products, the week's biggest price drops, what's just come into stock, the newest sets and the next releases. The deal is the product furthest under its typical price, leaving out listings that say they're pre-orders. Popular means the most shops have it.
- **Product pages.** The cheapest price, every shop, price history and more products like it. A bar at the top leads back to the list you came from, with your search, filters and place kept. Slide to the most you'd pay, and the list shows the shops at that price or less. Twelve show at first, with a button for the rest, and sold-out shops are folded away behind a count.
- **Set pages.** Photos from the set, when it came out or comes out, how many shops have it, and everything in it.
- **Share a product.** The Share button on a product's page copies its link or opens your phone's share window. Most chats and groups show the link with a picture that has the name, the cheapest price and who has it, the date and our address. You can save the picture too. It needs no account.
- **Report a wrong match.** Tap the flag beside a shop's listing to tell us it's a different product, amount or language, or that its price or stock is wrong. It needs no account, and nothing is kept about who sent it.
- **Typical price.** The middle price across the shops with a product in stock, beside the cheapest, so you can see how good the cheapest is. Each shop's price says how far under or over it is. It shows when 5 or more shops have it in stock.
- **Price history.** A chart of the cheapest and typical price each day, over 30 days, 90 days, 1 year or all of it, with gaps for days when nothing was in stock. Point, touch or use the arrow keys to read a day, or show it as a table. It appears once 14 days are saved. Tracking began on 28 December 2026, and about two years are kept.
- **Weekly price report.** Every Sunday morning, at [pokeprice.org/price-report](https://pokeprice.org/price-report): how many products got cheaper and dearer that week, the biggest price drops, what went up, and what booster boxes, Elite Trainer Boxes, booster bundles and packs cost. It only covers products that 5 or more shops have in stock. Each report keeps its prices from that morning, at an address of its own. With an account, you can have it emailed to you. The first one comes out on 10 January 2027.
- **Release calendar.** When new sets and boxes come out in Australia, on a calendar and in a list, with the days left and which shops have pre-orders. The dates come from Pokémon's own announcements. With an account, one tap gets you an email when a release's pre-orders open.
- **An address for every page.** Each product, set, product type and shop has its own, such as `/product/delta-reign-booster-box-english` or `/set/delta-reign`. They show prices without JavaScript, and older links still open the same page.
- **Shops we check.** One page has every shop, how much it has in stock and on pre-order, and why some have no prices right now. You can search it and sort it. Each shop's own page also says when it was last checked.
- **Open pretend packs.** At [pokeprice.org/open](https://pokeprice.org/open), anyone can open a booster pack, a booster box, a blister, a tin or a whole case without buying it. Tear the pack, flip the cards, and see what they'd have made or lost at today's prices. It covers every English set since Scarlet & Violet, with the real packs and cards, and odds counted by people who open packs. The foil makes a tearing sound, there's music, and both can be turned off. Nothing in it can be bought or won.
- **Accounts.** Optional, and only needed to keep a watchlist. You log in with a link we email you, or with a password if you set one. Searching and comparing never need one.
- **Watching.** Watch a product at every shop, or tap the bookmark beside one shop to follow only that one. Your watchlist is a shelf of your own. It has each product once, with its best price now and a box for the price you're waiting for.
- **Email alerts.** For price drops, target prices, restocks and pre-orders on what you watch, with a daily or weekly summary if you want one. A Sunday summary and the weekly price report come in one email. A target price only counts stock, unless you tick "Count pre-orders too". If something matches several of your watches, it's one line in one email, with every reason.
- **Phone notifications.** The same alerts can pop up on a phone or computer, with the emails or instead of them. Each device is turned on by itself, under Alerts and emails. Android phones and computers only need the browser. On an iPhone or iPad, add PokePrice to the home screen first and log in there with a code we email you.
- **Counts, not tracking.** The site keeps daily totals of pages opened, visits and clicks to each shop. It uses no cookies and keeps nothing about who made them.
- **About PokePrice.** What it does, how prices are checked, who runs it and how to write to us, at [pokeprice.org/about](https://pokeprice.org/about).
- **Second-hand links.** The same search on eBay and Facebook Marketplace.
- **Light and dark themes.** Auto is light from 7 am to 7 pm. The switch is at the foot of every page.

It covers sealed products such as booster boxes, Elite Trainer Boxes, tins and collection boxes, plus accessories. It doesn't compare single cards or cover other card games, and leaves out promo cards on their own, graded cards, code cards, packs a shop has put together itself, empty boxes, and stock a shop says is opened or damaged.

Several of the same thing sold together, such as a 5-pack of Elite Trainer Boxes, go under **Case / multi-buy**, so their price isn't compared with one. A 36-pack booster box and a 6-pack bundle are ordinary products.

## How it works

```mermaid
flowchart LR
  A[Shops in stores.json] --> B[check.py reads prices and stock]
  B --> C[catalog.py matches the same product]
  C --> S[split.mjs makes a small file for each product]
  S --> D[(data branch)]
  D --> E[Website]
```

1. GitHub Actions runs a check about every 15 minutes. Most shops are read about every 30 minutes, and very large ones about every 90. The checker follows each shop's `robots.txt`, reads it again once a day, and leaves out any shop that asks not to be read.
2. `catalog.py` works out each listing's set, product type and language from its title. `corrections.json` puts right the ones it gets wrong, and `releases.json` says when things come out.
3. `check.py` adds the day to each product's record: the cheapest price and its shop, the typical price, and how many shops have stock.
4. `split.mjs` gives each product an address that lasts and makes the small files the website reads: one for each product, a light index for searching, the list of shops and the release calendar. On Sunday mornings `price-report.mjs` adds the weekly price report. If better matching changes a product, its old address leads to the new one.
5. `card-prices.mjs` works out what single cards cost, only for the page that opens pretend packs: the cheapest Australian shop's price from the same check, or what a card sells for in the United States, read once a day. All of it is saved to the `data` branch.
6. Cloudflare sends each page with its prices already in it, and draws the picture that goes with a shared link. From then on the browser reads the small files itself, from the same address.

Built with Python, plain HTML, CSS and JavaScript, GitHub Actions and Cloudflare.

## Good to know

- Prices don't include postage.
- Prices and stock can be out of date. Confirm both on the shop's own page before you pay.
- "Check with shop" means the shop shows the product but not whether you can buy it right now.
- Products are matched by title, so mistakes can happen.
- "No price" means a sold-out listing's last price can't be right: $9,999 or more, under $1, less than a tenth of the usual price, or more than five times it when no shop with stock asks anything close. Anything still for sale at $9,999 or more is left out.

## Project files

| File | What it does |
|---|---|
| `check.py` | Reads the shops, saves the prices and keeps the record of every day |
| `catalog.py` | Works out set, type and language, and matches products |
| `singles.py` | Works out which single card a listing is, for the page that opens pretend packs |
| `split.mjs` | Splits the prices into small files, and keeps the record of product addresses |
| `photo-sizes.mjs` | Works out how big each photo should be and where it goes, so every product is about the same size in the middle of its circle |
| `price-report.mjs` | Makes the weekly price report, and keeps every one |
| `card-prices.mjs` | Works out what single cards cost for the page that opens pretend packs, from the Australian shops' prices and, once a day, [TCGCSV](https://tcgcsv.com) |
| `card-lists.mjs` | Makes the lists of cards in `docs/cards/` from [TCGdex](https://tcgdex.dev)'s card database. Run it by hand when a set comes out |
| `corrections.json` | Wrong matches, preferred names, and products to join or split, put right by hand |
| `releases.json` | When sets and products come out, each with the page on Pokémon's site that says so |
| `test_check.py` | Tests the matching and price rules, and that the checker follows each shop's rules and copes with shops that misbehave, without contacting any |
| `measure.py`, `test_measure.py` | Looks at each product's photo once to see where the product is in it, so the site can show them all at about the same size. It keeps four numbers and never the photo |
| `pictures.py`, `test_pictures.py` | Takes pictures of eight pages before and after a change, and marks what looks different |
| `requirements.txt`, `requirements-photos.txt`, `requirements-pictures.txt` | The exact versions of what the checker, `measure.py` and `pictures.py` need |
| `package.json`, `package-lock.json` | The exact version of [esbuild](https://esbuild.github.io), which joins the site's code into a few small files when it's published |
| `stores.json` | The shops to check, with an id and a permission for each |
| `docs/index.html` | The website's page |
| `docs/app.js`, `docs/now.js` | Moving between pages, the header, and what's on the page right now |
| `docs/prices.js` | Reads the prices |
| `docs/browse.js` | Browse, with its search box and filters |
| `docs/compare.js`, `docs/windows.js` | Compare, and the windows and short messages the pages share |
| `docs/watching.js` | The Watch button |
| `docs/places.js` | Opens Home, products, sets, shops, releases and the weekly report |
| `docs/home.js` | The homepage |
| `docs/suggest.js` | The products under a search box while someone types |
| `docs/about.js` | The page about PokePrice, for the browser and Cloudflare alike |
| `docs/views.js` | Product and set pages, shelves and tiles of products, the release calendar and the list of shops, for the browser and Cloudflare alike |
| `docs/price-report.js` | The weekly price report's page |
| `docs/data.js` | Matching, names, search, filters, addresses, price history, and which photo a product has |
| `docs/art.js` | Each set's colour, and drawings for products no shop has a photo of |
| `docs/packs.js` | How many packs are in each product. Only the page that opens pretend packs uses it until the numbers have been checked |
| `docs/open.js`, `docs/open.css`, `docs/pack-parts.js` | The page that opens pretend packs, and its look |
| `docs/pack-engine.js`, `docs/pull-rates.js` | What's in a pretend pack and what it's worth, and the odds in each set with who counted them |
| `docs/pack-photos.js` | The pictures of packs and cards. `REAL` in it switches every one to a drawing |
| `docs/pack-tune.js`, `docs/pack-music.js` | The tear, the music and the other sounds for opening packs, and what plays them |
| `docs/cards/` | The cards in each set that can be opened, and the prices it starts with |
| `docs/chart.js` | The price history chart and table |
| `docs/ui.js` | Small parts the pages share, such as buttons and pictures |
| `docs/account.js`, `docs/account-pages.js`, `docs/alert-pages.js`, `docs/forms.js` | Accounts, watchlists and alert settings |
| `docs/phone.js`, `docs/sw.js` | Turning on phone notifications, and showing them when they arrive |
| `docs/app.webmanifest`, `docs/icon-*.png` | PokePrice's name and icons on a phone's home screen |
| `docs/wrong-match.js` | The flag beside each listing, and the window for reporting a wrong match |
| `docs/pass-on.js` | The Share button on a product's page, and its window |
| `docs/count.js` | Sends each page view and shop click to be added to the day's totals, unless that browser has been left out |
| `docs/guard.js`, `docs/legal.js` | The bot check on account forms, and the privacy policy, the terms and the switch for not being counted |
| `alerts/` | Decides who to tell, writes the emails and phone notifications and sends them, and passes reports of wrong matches on to the owner |
| `docs/config.js` | Settings for accounts. It stays empty here, and Cloudflare fills it in when it publishes the site |
| `docs/vendor/supabase.js` | [Supabase's](https://github.com/supabase/supabase-js) login library, only loaded when someone uses an account |
| `supabase/` | The database for accounts, visitor counts and reports of wrong matches: its tables, access rules, tests and email wording |
| `preview.py` | Previews the site, with or without accounts |
| `wrangler.jsonc`, `cloudflare/` | Publishes the live site to Cloudflare, and makes the pages it sends first and the pictures for shared products |
| `docs/robots.txt`, `docs/share.png` | Where search engines find the list of pages, and the picture shown with a link to any other page |
| `docs/theme.js`, `docs/style.css` | Light and dark themes, and the look |
| `docs/archivo.woff2`, `docs/archivo-more.woff2` | The font, [Archivo](https://github.com/Omnibus-Type/Archivo). Its licence is beside it |
| `design/` | How the website should look and work, how the code fits together, and the page that makes the letters for the share pictures |
| `.github/workflows/check.yml`, `.github/workflows/prices.yml` | Start each check, then read the shops and save the prices |
| `.github/workflows/photos.yml` | Measures up to 100 new photos after each check |
| `.github/workflows/test.yml` | Runs the tests on the `development` and `redesign` branches |
| `.github/workflows/pictures.yml` | Runs `pictures.py` for each pull request to `main` |

## Run it yourself

**Preview the website.** It loads the latest live prices. This needs Python, and either Node or VS Code.

```bash
git clone https://github.com/v0ssss/pokeprice.git
cd pokeprice
python3 preview.py --simple
```

Then open <http://localhost:8000>. On Windows, type `python` instead of `python3`. As you use it, it prints what the visitor counts would add, and saves none of it. The live site joins its code into a few files. To see it that way too, run `npm ci` first.

**Preview it with accounts on.** This needs Docker and Node, and uses a test database on your own computer.

```bash
python3 preview.py
```

It prints the address to open. Emails aren't really sent: read them at `/_mail` on the same address. That page also has buttons that pretend prices or stock changed, or that it's Sunday morning, to see the alert emails and the weekly price report. Phone notifications do work, on that computer: turn them on under Alerts and emails, then use the same buttons.

**Run the tests.** The first checks how the price checker treats shops, titles and prices, and needs `pip install -r requirements.txt`. The second checks how photos are measured and the third how pictures of the site are compared, and both need `pip install pillow`. The fourth checks the rules for alerts, by email and by phone, and the weekly price report, the product addresses, the pages and pictures Cloudflare sends and the visitor counts. The fifth checks the database's access rules, and needs the preview's database running.

```bash
python3 test_check.py
python3 test_measure.py
python3 test_pictures.py
node --test alerts/test.mjs cloudflare/test.mjs cloudflare/open.test.mjs
npx supabase@3.8.0 test db
```

**Run a price check.** This contacts the real shops, so don't run it repeatedly.

```bash
pip install -r requirements.txt
python3 check.py
```

It writes `data.json`, `history.json` and `days.json.gz` in `docs/`. Don't commit them. `node split.mjs docs small` then makes the small files.

## Looking after it

<details>
<summary><b>Add a shop</b></summary>

Add it to `stores.json`. Shopify and WooCommerce shops work:

```json
{"id": "shop-name", "name": "Shop name", "url": "https://shop.com.au"}
```

The `id` is small letters and numbers, with hyphens between words. Never change it, even if the shop changes its name, because people's watches of that shop are saved under it. If you take a shop out, those watches are paused, and the watchlist says so.

| Option | Use it when |
|---|---|
| `"woo": true` | The shop uses WooCommerce |
| `"all": true` | The address is a Pokémon-only collection |
| `"sealed": true` | The shop has a huge list of single cards |
| `"every": 120` | It should be checked less often, in minutes |
| `"link"` | It's a big retailer's category page. Copy an existing entry, such as Big W |
| `"feed": true` | The shop, or its affiliate program, gives you a product feed to read instead of its pages. See below |
| `"permission"` | You know where the shop stands: `authorised` (it runs a feed or program that has accepted us), `permitted` (it said yes in writing), `asked`, `prohibited` (its terms say no) or `unknown`. Leaving it out means unknown |

This file is public. Keep the evidence, contacts and anything a shop wrote to you somewhere private.

**Product feeds.** Add the feed's address to the repository secret `FEEDS`, under **Settings > Secrets and variables > Actions**, on a line of its own: the shop's `id`, a space, then the address. Feeds are tables with commas or tabs between the columns, and need a title, a link and a price. Links have to go straight to the shop's own site.

</details>

<details>
<summary><b>Read only shops that have given permission</b></summary>

Every check prints how many shops would be left out. To leave them out, add a repository variable named `PERMITTED_ONLY` with the value `on`, under **Settings > Secrets and variables > Actions > Variables**. From the next check, only shops marked `authorised` or `permitted` are read, and the others' listings come off the site. If no shop is marked, the check stops instead of emptying the site.

</details>

<details>
<summary><b>See the visitor counts</b></summary>

In Supabase, open **Table Editor** and change the schema from `public` to `stats`. Days are in Sydney time.

| Table | What it shows |
|---|---|
| `by_day`, `by_month` | Visits, pages opened, clicks to shops and accounts made |
| `shops` | Clicks to each shop in the last 7 days, the last 30 days and altogether |
| `pages` | The same for each page |
| `counts` | The totals the others are made from |

They count visits, not people: someone who comes back three times is three visits. The real numbers are a little higher, because some ad blockers stop the counting. Deleted accounts drop out of `accounts made`.

**Leave out your own visits.** Open <https://pokeprice.org/my-visits> in each browser you use, and turn off **Count this browser**. In PokePrice on an iPhone's home screen, get there from the privacy policy, at the foot of every page. The browser remembers it until its data is cleared. Safari also forgets after about a week of use without opening PokePrice, so check it now and then. Visits from before you turned it off stay in the totals.

</details>

<details>
<summary><b>Add a set or a release date</b></summary>

Add a new set to `SETS` in `catalog.py`, with the words shops use for it. Give it a colour in `docs/art.js`, or the top of its page is plain blue. Its date goes in `releases.json`, with the newest date at the top:

```json
{"name": "Flowing Fists", "date": "2027-02-06", "from": "https://press.pokemon.com/en-AU/products/Pokemon-TCG-Mega-EvolutionFlowing-Fists"}
```

| Part | What goes in it |
|---|---|
| `name` | The set, spelled as in `catalog.py`. Or one product, written the way a shop would, such as `Valentine's Box`. That covers its designs and cases too, and its date beats its set's |
| `date` | The day it comes out: year, month, day |
| `from` | The page on Pokémon's own site that says so. The calendar links to it until the release is out |
| `prerelease` | Only for a set with prerelease events: the day they start. The calendar marks it with a dark square |
| `note` | Only if it needs one: a sentence to show with it |

Then run `python3 test_check.py`, which finds most slips. Only use dates Pokémon has announced, never a leak or a shop's guess.

Until that day, anything a shop sells early counts as a pre-order. Then the release moves to "Out now" by itself. If the date changes, change `date`. Never change a `name` once it's live, because people's pre-order emails are saved under it.

</details>

<details>
<summary><b>Correct a wrong match or a name</b></summary>

Edit `corrections.json`, then run `python3 test_check.py`, which finds most slips. It has four parts:

| Part | What goes in it |
|---|---|
| `wrong` | A listing's link, then what it really is, written like a shop title: `"https://shop.example/products/abc": "Pokemon 151 Booster Box"`. Use `null` to leave the listing out. Without `?variant=...` on the end, it covers every option on that page |
| `names` | A product, then the name to show: `"English|Mini Tin|151 mini tin": "Pokémon 151 Mini Tin"` |
| `same` | One product that ended up as two: `"English|Collection Box|greninja premium": "English|Collection Box|ex greninja premium"`. Everything under the first goes to the second |
| `split` | Two products that ended up as one: `{"product": "English|Tin|151 tin", "words": "mew", "name": "Pokémon 151 Mew Tin"}`. Listings with those words in the title become a product of their own |

To see how a product is written, open `https://raw.githubusercontent.com/v0ssss/pokeprice/data/product/NAME.json`, where `NAME` is the end of its page's address, and copy its `key`. Corrections apply to every shop at the next check.

**Reports from visitors** come in one email a day at most, from 7 am Sydney time, to the address in the secret `ALERTS_CONTACT`. It needs alert emails to be on. For each listing it has the shop's page, what the shop calls it, how it's matched now and what people said. Anyone can send a report, so open the shop's page and check before you correct anything.

</details>

<details>
<summary><b>The weekly price report</b></summary>

It makes itself at the first check from 7 am on a Sunday, Sydney time.

- **Never delete `price-reports.json`** from the `data` branch. It holds every report, and they can't be made again. The same goes for `days.json.gz` and `names.json`.
- **A wrong match** comes out of every report once its listing is put right in `corrections.json`. The counts at the top of the report stay as they were.
- **The email** goes to people who asked for it, and says so at the end. 60 people a day can get it in an email of its own, because Resend's free plan sends 100 a day, and alerts and logins need some of those. The rest get it on Monday and Tuesday. People who get it with their summary don't count towards the 60.
- **Before 180 people ask for it,** upgrade Resend, then raise `REPORTS` in `alerts/send.mjs`. Past that, some would miss out. To see how many have asked, run this in Supabase's SQL Editor:

```sql
select count(*) from auth.users u left join public.alert_settings s on s.user_id = u.id
where u.email_confirmed_at is not null and coalesce(s.report and s.email_on, u.raw_user_meta_data ->> 'report' = 'true');
```

</details>

<details>
<summary><b>Phone notifications</b></summary>

They need a pair of keys, which are already in place:

| Key | Where it is |
|---|---|
| The private one | The repository secret `PUSH_PRIVATE_KEY`. Nobody can read it back, and nobody should have a copy |
| The public one | `PUSH_KEY` in `wrangler.jsonc`. It's meant to be seen |

- **Don't change them** unless the private one gets out. With new keys, nobody gets a notification until they next open the site. To make a new pair, log in to GitHub's `gh` tool and run `node alerts/keys.mjs | gh secret set PUSH_PRIVATE_KEY`. That saves the private key without showing it, and prints the public one to put in `wrangler.jsonc`.
- **To stop them,** delete the secret, and take `PUSH_KEY` out of `wrangler.jsonc`. Emails carry on.
- **The log of each check** says how many were sent, and never to whom. "Problems" with the name of a service, such as `web.push.apple.com turned a notification away: 403`, mean the two keys don't match.

</details>

<details>
<summary><b>Pause or restart the checks</b></summary>

Each check starts the next one, and GitHub's schedule is a backup.

- **Pause:** Actions > Check prices > **...** > Disable workflow, then cancel any run in progress.
- **Restart:** Enable workflow, then Run workflow.

</details>

## Disclaimer

PokePrice is an independent project. It isn't affiliated with, endorsed by or sponsored by Nintendo, The Pokémon Company or any shop listed. Product names and images belong to their owners. The letters in the share pictures are [Archivo](https://github.com/Omnibus-Type/Archivo), under [its own licence](cloudflare/letters-licence.txt).
