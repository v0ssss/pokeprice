# PokéPrice

Compares Pokémon TCG prices and stock across Australian shops, and sends Discord alerts for the watch list.

## How checks start
Each check starts the next one 15 minutes later, so no outside timer or key is needed. GitHub's own schedule is a backup that restarts the chain if it ever stops.

To pause everything: Actions > Check prices > "..." > Disable workflow, then cancel any run in progress. To start again: Enable workflow, then Run workflow.

Each shop is checked about every 30 minutes, very large shops about every 90.

## Files
- `stores.json`: shops to search. Shopify and WooCommerce shops work: `{"name": "Shop", "url": "https://shop.com.au"}`. Options:
  `"woo": true` for WooCommerce, `"all": true` if the address is a Pokémon-only collection, `"sealed": true` for shops with huge singles lists,
  `"every": 120` to check less often (minutes), `"link"` for big retailers' category pages, which show as "Listed, check stock".
- `catalog.py`: works out each listing's set, type and language, so the same product matches across shops. Add new sets and release dates here.
- `check.py`: reads the shops and sends alerts. Prices are saved to the `data` branch.
- `docs/index.html`: the website.
- `watches.json`: the watch list, edited from the website.

Alerts need a repository secret called `DISCORD_WEBHOOK`. Never commit the webhook address or a GitHub key.
