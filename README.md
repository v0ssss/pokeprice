# PokéPrice

Compares Pokémon TCG prices and stock across Australian shops, and sends Discord alerts for the watch list.

## Start checks on time
GitHub's own schedule is often late, so let a free timer start the checks:

1. On GitHub, make a **separate** key at https://github.com/settings/personal-access-tokens/new. Only select repositories: this one. Permissions: **Actions**, Read and write. Nothing else.
2. Make a free account at https://cron-job.org and create a cronjob:
   - URL: `https://api.github.com/repos/v0ssss/pokeprice/actions/workflows/check.yml/dispatches`
   - Schedule: every 15 minutes
   - Advanced: request method `POST`
   - Headers: `Authorization` = `Bearer YOUR_KEY`, and `Accept` = `application/vnd.github+json`
   - Request body: `{"ref":"main","inputs":{"full":"no"}}`
3. Press Test run. `204 No Content` means it worked. Turn on failure emails, because the key stops working when it expires.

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
