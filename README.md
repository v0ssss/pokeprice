# PokePrice

**Compare sealed Pokémon TCG prices and stock across more than 100 Australian shops.**

[**Open PokePrice**](https://v0ssss.github.io/pokeprice/)

[![Check prices](https://github.com/v0ssss/pokeprice/actions/workflows/check.yml/badge.svg)](https://github.com/v0ssss/pokeprice/actions/workflows/check.yml)

The same booster box can be sold by dozens of shops, each with its own price, stock and way of writing the name. PokePrice checks those shops automatically, works out which listings are the same product, and puts them side by side so you can find the cheapest one in stock.

## What it does

- **One result per product.** Listings from different shops are matched, even when the titles are worded differently.
- **Compare shops.** See each shop's price and stock, from cheapest to dearest, with a link to buy from the shop. Shops with it in stock come first, and sold out ones have their own list below. From there you can open the product's own page for its price history and details.
- **Search.** Finds products by name, set, type or a shop's own wording. "etb" finds Elite Trainer Boxes.
- **Filters.** Language (English, Japanese, Chinese, Korean), availability, product type, set, shop and highest price. They all work on phones, and the page address keeps them, so a search can be shared as a link.
- **Sorting.** Most shops, just restocked, cheapest or dearest.
- **Homepage.** Popular and upcoming products take turns, with the newest sets and open pre-orders below. Popular means the most shops have it.
- **Product pages.** Details, every shop, and the price history once a price has changed. Tracking began on 28 December 2026.
- **Second-hand links.** The same search on eBay and Facebook Marketplace.
- **Discord alerts.** The site's owner keeps one shared watch list, and Discord gets a message when a product on it is restocked, opens for pre-order or changes price.
- **Light and dark themes.** Auto is light from 7 am to 7 pm. The switch is at the top of every page.

It covers sealed products such as booster boxes, Elite Trainer Boxes, tins and collection boxes, plus accessories. It doesn't cover single cards.

## How it works

```mermaid
flowchart LR
  A[Shops in stores.json] --> B[check.py reads prices and stock]
  B --> C[catalog.py matches the same product]
  C --> D[(data branch)]
  D --> E[Website]
  C --> F[Discord alerts]
```

1. GitHub Actions runs a check about every 15 minutes. Most shops are read about every 30 minutes, and very large ones about every 90. The checker follows each shop's `robots.txt`, reads it again once a day, and leaves out any shop that asks not to be read.
2. `catalog.py` works out each listing's set, product type and language from its title.
3. Prices and history are saved to the `data` branch.
4. The website loads a compressed copy of that data in the browser. There is no server to run.

Built with Python, plain HTML, CSS and JavaScript, GitHub Actions and GitHub Pages.

## Good to know

- Prices don't include postage.
- Prices and stock can be out of date. Confirm both on the shop's own page before you pay.
- "Check with shop" means the shop shows the product but not whether you can buy it right now.
- Products are matched by title, so mistakes can happen.

## Project files

| File | What it does |
|---|---|
| `check.py` | Reads the shops, saves prices and sends alerts |
| `catalog.py` | Works out set, type and language, and matches products |
| `test_check.py` | Tests that the checker follows each shop's rules and copes with shops that misbehave, without contacting any |
| `requirements.txt` | The exact versions of what the checker needs |
| `stores.json` | The shops to check |
| `watches.json` | The watch list |
| `docs/index.html` | The website's page |
| `docs/app.js` | Home, Browse, Compare and the product pages |
| `docs/data.js` | Matching, search, filters and price history |
| `docs/ui.js` | Small parts the pages share, such as buttons and pictures |
| `docs/account.js`, `docs/account-pages.js`, `docs/alert-pages.js`, `docs/forms.js` | Accounts, watchlists and alert settings. Built and being tested, not switched on yet |
| `docs/guard.js`, `docs/legal.js` | The bot check on account forms, and the draft privacy policy and terms. Not switched on yet |
| `alerts/` | Decides who to email, writes the emails and sends them. Not switched on yet |
| `docs/config.js` | Settings for accounts. It stays empty here, which keeps accounts off |
| `docs/vendor/supabase.js` | [Supabase's](https://github.com/supabase/supabase-js) login library, only loaded when someone uses an account |
| `supabase/` | The accounts database: its tables, access rules, tests and email wording |
| `preview.py` | Previews the site with accounts on |
| `wrangler.jsonc`, `cloudflare/` | Publishes a test copy to Cloudflare, where accounts are being tried out |
| `docs/theme.js`, `docs/style.css` | Light and dark themes, and the look |
| `design/` | The design the website is built from |
| `.github/workflows/check.yml`, `.github/workflows/prices.yml` | Start each check, then read the shops and save the prices |
| `.github/workflows/test.yml` | Runs the tests on the `redesign` branch |

## Run it yourself

**Preview the website.** It loads the latest live prices.

```bash
git clone https://github.com/v0ssss/pokeprice.git
cd pokeprice
python3 -m http.server 8000 -d docs
```

Then open <http://localhost:8000>.

**Preview it with accounts on.** This needs Docker and Node, and uses a test database on your own computer.

```bash
python3 preview.py
```

It prints the address to open. Emails aren't really sent: read them at `/_mail` on the same address. That page also has buttons that pretend prices or stock changed, to see the alert emails.

**Run the tests.** The first checks how the price checker treats shops, and needs `pip install -r requirements.txt`. The second checks the rules for alert emails. The third checks the database's access rules, and needs the preview's database running.

```bash
python3 test_check.py
node --test alerts/test.mjs
npx supabase@3.8.0 test db
```

**Run a price check.** This contacts the real shops, so don't run it repeatedly.

```bash
pip install -r requirements.txt
python3 check.py
```

It updates the files in `docs/`. No Discord messages are sent unless you set a webhook.

## Looking after it

<details>
<summary><b>Add a shop</b></summary>

Add it to `stores.json`. Shopify and WooCommerce shops work:

```json
{"name": "Shop name", "url": "https://shop.com.au"}
```

| Option | Use it when |
|---|---|
| `"woo": true` | The shop uses WooCommerce |
| `"all": true` | The address is a Pokémon-only collection |
| `"sealed": true` | The shop has a huge list of single cards |
| `"every": 120` | It should be checked less often, in minutes |
| `"link"` | It's a big retailer's category page. Copy an existing entry, such as Target |

</details>

<details>
<summary><b>Add a set</b></summary>

Add new sets and their release dates to `catalog.py`.

</details>

<details>
<summary><b>Change the watch list</b></summary>

Edit `watches.json`. The `term` can be a product link or search words, and `max` is an optional price limit:

```json
{"term": "chaos rising booster bundle", "label": "Chaos Rising Booster Bundle", "max": 45}
```

This file is public, like the rest of the repository.

</details>

<details>
<summary><b>Turn on Discord alerts</b></summary>

Add your webhook address as a repository secret named `DISCORD_WEBHOOK`, under **Settings > Secrets and variables > Actions**. Never commit the address itself.

</details>

<details>
<summary><b>Pause or restart the checks</b></summary>

Each check starts the next one, and GitHub's schedule is a backup.

- **Pause:** Actions > Check prices > **...** > Disable workflow, then cancel any run in progress.
- **Restart:** Enable workflow, then Run workflow.

</details>

## What's next

- [ ] Accounts with a personal watch list (built, being tested)
- [ ] Email alerts for price drops, target prices and restocks (built, being tested)

Searching and comparing will stay free to use without an account.

## Disclaimer

PokePrice is an independent project. It isn't affiliated with, endorsed by or sponsored by Nintendo, The Pokémon Company or any shop listed. Product names and images belong to their owners.
