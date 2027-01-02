# How it works now, and where it's going

## Current code

- `stores.json`: 119 shops, each with an `id` that never changes. Shopify, WooCommerce, and some big retailers' category pages. Product feeds work too, but no shop uses one yet.
- `catalog.py`: works out set, type, language and a product `key` from each title, so shops can be matched. `norm()` is copied in `docs/data.js`; keep the two the same. `how_many()` tells several sold together from a number that counts what's in the box, and `LEFTOVER` lists what isn't new and sealed.
- `corrections.json`: the owner's corrections, applied by `classify()`. The README explains it.
- `check.py`: reads shops that are due, compares with the last result, writes `data.json`, `days.json.gz` and `history.json`.
- `.github/workflows/check.yml`: each run starts the next about 15 minutes later. It calls `prices.yml`, where one job reads the shops with no right to change this repository, and another saves the prices. Each shop is read about every 30 minutes, very large ones about every 90. It runs on `main`.
- `measure.py` and `photos.yml`: after the prices are saved, they look at new photos to see where the product is in each. See "Measuring photos" below.
- `split.mjs`: turns those files into the small ones the site reads. See "Addresses and small files" below.
- `price-report.mjs`: makes the weekly price report, for `split.mjs`. See "The weekly price report" below.
- `releases.json`: when things come out, from Pokémon's own announcements. See "The release calendar" below.
- `docs/`: the whole site. It reads the small files from the `data` branch through `pokeprice.org/prices/`, or through `raw.githubusercontent.com` when Cloudflare can't answer.
- `docs/data.json`, `docs/history.json`, `docs/days.json.gz`, `docs/names.json`, `docs/price-reports.json` and `docs/photos.json` exist only while a check runs. Don't commit them: everything in `docs/` is published.

Pushing changes to `check.py`, `catalog.py`, `split.mjs`, `price-report.mjs`, `corrections.json` or `stores.json` on `main` starts a check.

## Real data, 28 December 2026

16,815 listings from 99 shops, making 7,219 products. 1,621 products are sold by more than one shop, and the most-stocked by 53. 98 of 122 shops answered their last check.

One listing in `data.json`:

```json
{"url": "https://...", "store": "Backes TCG", "title": "Pokémon TCG 30th Celebration Booster Bundle",
 "price": 114.95, "image": "https://cdn.shopify.com/...", "status": "sold", "kind": "sealed",
 "type": "Booster Bundle", "set": "30th Celebration", "lang": "English",
 "key": "English|Booster Bundle|30th Celebration", "name": "30th Celebration Booster Bundle", "since": 1798468562}
```

- `status`: `in`, `listed` (check with shop), `preorder`, `sold`. The prototype uses `in`, `chk`, `pre`, `out`.
- `kind`: `sealed` or `accessory`.
- `since`: when the status last changed. 0 means unknown.
- `price`: `null` on a sold-out listing whose last price can't be right. `believable()` in `check.py` has the rules. `group()` in `docs/data.js` turns it into `Infinity`, so it sorts last, and the site shows "No price".
- Top level also has `checked` (seconds), `sets` (newest first), `stores` (each shop's health).

**The record of every day** is `days.json.gz` on the `data` branch. It can't be made again, so **never delete it**.
- Each product key has rows of `[date, cheapest price, its shop, typical price, shops with stock]`. `note()` adds one only when something changes, so a row holds until the next. A date on its own means nothing was in stock. The typical price is `null` under 5 shops.
- When the cheapest price changes more than once in a day, the lowest is kept. The rest is from the day's last check that found stock. When a check can't read a shop, its last known price counts, the same as on the site.
- The first rows are only `[date, price]`, from the shorter history kept before. The site says so instead of guessing.
- Days start at midnight in Brisbane (UTC+10). `local_day()` in `check.py` and `today()` in `docs/data.js` have to agree, and so do the two `typical()` rules.
- About two years are kept (`KEEP`). When better matching gives a product a new key, `rematch()` moves its record there. When a listing was never that product, its price comes out.
- A shop whose listings have come off the site isn't named on old days either: `split.mjs` leaves its name out of the product files. Its prices stay.
- `data.json` says when the record began, in `days`. If it's there and the record isn't, the check stops, and nothing is saved over what's there.
- Older code doesn't know about the record and would drop it. Before going back to a version from before phase 2d, keep a copy of the file.

`history.json` is made from it: `[date, cheapest in-stock price]`, only when the price changes, up to 90 entries. Lists, the watchlist and alert emails use it, because it's small.

**Things the design's sample data hides:**
- 2,254 listings have no `key`. Group those by `url`.
- 7,138 have no set, and 626 have no photo.
- Prices go back to 28 December 2026, so long ranges and price drops fill in over time.
- The record has the cheapest shop each day, and nothing about the others.
- Matching works on titles, so mistakes happen. Showing each shop's title in Compare lets people spot them.
- `data.json` is 8.8 MB, and GitHub sends it uncompressed. That's why the site reads the small files instead.

## Target

| Job | Suggested | Note |
|---|---|---|
| Website | Cloudflare | GitHub doesn't allow Pages for online businesses, and warns against sending passwords through it |
| Accounts and database | Supabase | Free plan: 50,000 monthly users, 500 MB, pauses after a week unused. Paid from US$25 a month |
| Email | Resend | Free plan: 100 a day, 3,000 a month. Supabase's own email is for testing only |
| Price checks | GitHub Actions, as now | Prices can stay as files at first |

Prices and limits were checked on 29 December 2026. Check them again before signing up.

Three sending addresses: `account@` for confirmations and resets, `alerts@` for alerts, `support@` forwarded to the owner.

### Phase 2 as built

- `supabase/migrations/` is the real database. It has one table, `watches`, with a `target` price. The display name is kept with the login, so there's no `profiles` table. `alert_settings` and `sent_alerts` wait for phase 3.
- **Product keys that change:** each watch keeps up to five of the product's shop links. If its key is gone, the site finds the product through those links and saves the new key.
- **Limits:** 300 watches per person, and 10 shops for each product, enforced in the database.
- **Deleting an account** calls `delete_my_account()`, which only works within 5 minutes of typing the password or opening an emailed link.
- **Changing a password** asks for the current one. Supabase skips its own check for people who came in through an emailed link, so the site logs in with the current password first. People without a password get an emailed link to choose one.
- **Logging in with an emailed link** came with phase 2e. Creating an account no longer asks for a password; people can add one in Settings.
  - **Why the password comes later:** a password can only be trusted once the address is confirmed. Don't put a password field back on Create account.
  - **Nobody finds out who has an account.** Asking for a login link never makes one, and the page says the same thing either way.
  - **The link opens a page with a button,** like the others, so an email app that looks at links can't use it up. "Stay logged in" is on that page, because it's about the device that opens the link.
  - **Deleting an account** by link uses `/?go=delete` as the address to come back to. `route()` in `docs/app.js` passes it on, and Settings opens at the last step.
  - **Every login by link is one email.** They count towards Resend's 100 a day, which alerts use too, and the hourly limit under Authentication > Rate Limits in Supabase. Passwords use none.
- `supabase/config.jsonc` is for the test database only. Set the same options by hand in Supabase's dashboard: 12-character passwords, confirm email, confirm email changes from both addresses, require the current password, links that last 30 minutes, the five email templates (`login.html` is the one Supabase calls Magic link), and the site's address as the only allowed redirect.

- **Supabase's standard emails:** since June 2026, new free projects can't change the email wording until they have their own email service. Their standard links check themselves, then open the site with a finished login, a message or an error in the address. `openLink()` in `docs/account.js` reads it, clears the address, and shows whose account it is. Nobody is logged in until they press the button. Our own templates still work, and are better once there's an email service, because an email app that opens links by itself can't use them up. Until then, Supabase sends 2 emails an hour, only to the project's own team.
- **Cloudflare:** `wrangler.jsonc` and `cloudflare/build.mjs` copy `docs/` to `.site/` and publish that. The build variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` switch accounts on there and narrow `connect-src` to that one project. The build refuses any other kind of key. `docs/config.js` stays empty, so merging to `main` doesn't switch accounts on at GitHub Pages. The live site is https://pokeprice.org/, which Cloudflare builds from `main`. GitHub Pages still publishes `docs/`, but only so that old links work: `docs/theme.js` sends them to the same page on `pokeprice.org`. In Cloudflare, build only the one branch: the `data` branch changes every few minutes, and building it each time would use up the free build allowance.

### Phase 3 as built

- **`alerts/`** runs in GitHub Actions as its own job after each price check, so trouble there can't touch the prices. `plan.mjs` has the rules, `email.mjs` the wording and look, `send.mjs` talks to the database and the email service, and `test.mjs` checks them. It has no packages to install.
- **It uses the site's own `docs/data.js`** to match products, so emails and the site always agree.
- **No repeats.** The sender keeps what it last saw for each item in `alert_people.seen`. `record_alerts()` saves that, switches off used target alerts and stores the emails in one step, before anything is sent. An email that couldn't go out is tried again for 23 hours with the same id, which Resend uses to refuse doubles. `turn` stops two runs handling one person at the same time.
- **Tables:** `alert_settings` (one row per person, none means the defaults), `emails` (what was sent, kept 90 days, also feeds Recent alerts) and `alert_people` (private to the sender). `watches` gained `alert`, `percent` and `hit_at`.
- **Defaults** are written in three places: the migration, `docs/account.js` and `alerts/plan.mjs`. Change them together.
- **Unsubscribing** uses a code in each email's link and `unsubscribe()`, which visitors may call. `cloudflare/worker.mjs` accepts the press of an email app's own Unsubscribe button. GitHub Pages can't, so alerts need the Cloudflare site.
- **Logs are public,** so the sender prints only how many, never who. Everything it needs is a secret, even the site's address.

**To switch it on,** after the owner says so:
1. Verify `mail.pokeprice.org` in Resend, connect Resend to Supabase as custom SMTP, and make `https://pokeprice.org/` the site address and only allowed redirect in Supabase. The website itself is at `pokeprice.org`, set by `routes` in `wrangler.jsonc`, and `docs/theme.js` sends `www.pokeprice.org` there.
2. Apply the `alerts` migration to the real project, before publishing the new site to Cloudflare. The site asks for the new columns.
3. Merge to `main`, because the price check runs from there.
4. Add these secrets under Settings > Secrets and variables > Actions: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `ALERTS_FROM` (`PokePrice <alerts@mail.pokeprice.org>`), `ALERTS_CONTACT` (an address people can write to), `ALERTS_RUN_BY` (the person or business that runs the site, named in every email) and `ALERTS_SITE` (`https://pokeprice.org/`).
5. Add the variable `ALERTS` with the value `on` in the same place. Removing it stops every alert email.
6. Once a real test email arrives, put `ALERTS=on` in front of the build command in `wrangler.jsonc`. Without it the alert pages say emails aren't switched on, and hide the test email button. If you ever switch alerts off in step 5, take it out again.

Resend's free plan sends 100 emails a day. Past that, emails wait for the next day and are dropped after 23 hours.

**Check on the private preview, because the test database can't show it:** real emails arrive and their links work. Login limits are checked: on 29 December 2026 the real project started refusing wrong passwords after about 30 in a row.

**Before others sign up:** a proper email service, the bot check switched on, and the privacy policy and terms finished.

### Phone notifications

- **How one gets there:** the browser gives the site an address at its maker's own service (Google, Apple, Mozilla or Microsoft) and two keys. `save_phone()` keeps them in `phones`. After each check, `alerts/send.mjs` sends the alert to that address, and the browser wakes `docs/sw.js` to show it. There's no app, no phone number, no cost and no account with any of those companies.
- **`alerts/phone.mjs`** writes what they say, scrambles each one for its browser (RFC 8291) and signs it with our key (RFC 8292), using only Node's own library. A test checks it against the standard's own example.
- **The services' names are a fixed list,** because the sender contacts whatever address is in the table. It's in the migration and in `alerts/phone.mjs`: change both together. A browser with a service that isn't listed can't turn them on.
- **Email and phone are two ways for one alert.** `emails.by_email` and `by_phone` say which ways it should go, `sent_at` and `phoned_at` when it went. `alert_work()` gives back what still has to go, either way, for 23 hours. `plan()` runs when emails are on or a phone is.
- **Trouble with one way can't stop the other.** An alert that reached one of someone's phones isn't sent again for another that didn't answer. If it's sent twice after all, the second replaces the first, because both have the alert's id as their `tag`.
- **Phones that are gone:** the service answers 404 or 410, and the sender deletes the row. One that's switched off gets it later, for up to 12 hours.
- **Every one that arrives must show something.** Safari stops delivering to a site that doesn't. That's why `sw.js` has words of its own for one it can't read.
- **`sw.js` does nothing else.** It keeps no copies of pages, so it can't show old prices or hold back a new version of the site.
- **Which row is this browser?** Its address is kept in the browser as `pp-phone`. `sync()` in `docs/phone.js` runs once after each login, and puts things right if the address changed, another device turned it off, or our key is new.
- **The iPhone's home screen app** logs in with the code from the login email, through `useCode()` in `docs/account.js`. The email templates have that code as well as the link, and either one uses up both.
- **Limits:** the newest 10 devices for each person.
- **To go live,** in this order:
  1. In Supabase, under Authentication > Emails, replace the Magic link and Confirm sign up templates with `supabase/templates/login.html` and `confirm.html`.
  2. Apply `20270101010000_phones.sql`. The site and the alerts before it aren't affected, and the new site can't load recent alerts without it.
  3. Run `node alerts/keys.mjs | gh secret set PUSH_PRIVATE_KEY`, and put the public key it prints in the build command in `wrangler.jsonc`, as `PUSH_KEY=...` after `ALERTS=on`.
  4. Merge.
- **Without the keys** nothing about them shows, and the sender leaves them out.

### Public launch so far (phase 4 of the first plan)

Built before there was a domain. Nothing here shows on the live site while accounts are off, except the change to the price checker.

- **The price checker follows every shop's `robots.txt`,** not only the category pages'. It reads the file once a day, waits as long between pages as the shop asks, and keeps the answer in that shop's `asks` in `data.json`. A shop that says no is not read, and its listings come off the site. `asks()` and `addresses()` in `check.py` do this: a new kind of address to read belongs in `addresses()` too. `test_check.py` tests it without contacting anyone.
- **One shop can't hold up the rest.** `alone()` in `check.py` reads each shop in a process of its own with limits on time, memory and how much it may hand back. Whatever a shop sends is only trusted after `listing()` has tidied it, because the main program and the website read it next. Code that reads a shop belongs inside `attempt()`, never in `main()`.
- **Checking the real settings:** every push to `development` or `redesign` says which GitHub settings exist and look right, never their values. A commit message with `[try email]` also runs `alerts/try.mjs`, which sends one email to an address Resend keeps for testing.
- **Fixed versions:** `requirements.txt` holds exact versions with fingerprints, and the workflows name outside actions by commit. They don't update themselves, so check them for security fixes now and then. `test.yml` tries them on `redesign` before they reach `main`.
- **A contact address for shops:** set the repository variable `CHECKER_CONTACT` to an email or web address, and the checker gives it to every shop it reads. Until then it keeps its old name.
- **Bot check:** Cloudflare Turnstile, in `docs/guard.js`. It covers creating an account, logging in, resetting, sending an email again, changing the password and deleting the account, because Supabase asks for it wherever a password is typed or an email goes to someone who isn't logged in. Most people never see it. It loads only on those pages, and Cloudflare doesn't allow keeping a copy of its script, so the build adds `challenges.cloudflare.com` to the page's security policy when the key is set.
- **Privacy policy and terms:** `docs/legal.js`, linked in the footer and when creating an account, wherever accounts are on. They say "draft" until `RUN_BY` and `CONTACT_EMAIL` are set. They describe what the code does today, so change them with it: what is stored, who handles it, and how long it's kept. Get them checked by someone qualified before launch.

**To switch on the bot check,** in this order, or nobody can log in:
1. In Cloudflare, make a Turnstile widget for the site's address, in Managed mode. It gives a site key and a secret key.
2. Add the site key as the Cloudflare build variable `TURNSTILE_SITE_KEY`, build again, and check that you can still log in.
3. In Supabase, under Authentication > Bot and Abuse Protection, turn on CAPTCHA protection, choose Turnstile and enter the secret key.

To switch it off, turn it off in Supabase first.

**To finish the privacy policy and terms,** add the build variables `RUN_BY` (the person or business that runs the site) and `CONTACT_EMAIL`.

### Shop permissions

- **Ids:** `stores.json` gives every shop an `id`. `data.json` repeats the id beside each shop's health, so the site and alerts can use it. Listings still carry the shop's name.
- **Permission:** `permission` is one of `PERMISSIONS` in `check.py`, and leaving it out means unknown. It is public, so it only says where things stand. The evidence is kept privately.
- **The switch:** while the repository variable `PERMITTED_ONLY` is `on`, a shop that isn't authorised or permitted isn't contacted at all, not even for its `robots.txt`, and its listings come off the site. When it's added back, its first read is a starting point, so nothing counts as just restocked.
- **Feeds:** `fetch_feed()` reads them. Addresses often hold a private key, so they live in the `FEEDS` secret, go only to the process that reads that one shop, and never appear in an error. Links that don't go to the shop's own site are skipped, because links that earn a commission need a label first.
- `test_check.py` checks the real `stores.json` for ids, permissions and shops the owner has taken out.

### Addresses and small files

- **Pages:** `/`, `/browse?…`, `/product/NAME`, `/set/NAME`, `/type/NAME`, `/shop/ID`, `/shops`, `/releases`, `/open`, `/price-report`, `/about` and the account pages. `/picture/NAME.png` is a product's share picture. `browseLink()` and `pageFilters()` in `docs/data.js` turn filters into addresses and back. One set, type or shop with nothing else chosen has a page of its own; anything more is a `/browse` address.
- **Names:** `split.mjs` names a product from its words and language, and adds a number if another product has that name. `names.json` on the `data` branch is the record. **Never delete it.** A name is never given to a different product. When better matching gives a product a new key, the old key points to wherever most of its listings went. Its old address then redirects, and watches and older emails follow it too.
- **Files on the `data` branch:** `product/NAME.json` (one product, or `{"to": NAME}` for an old address), `home.json` (everything on Home), `browse.json` and `set/`, `type/` and `shop/` (the first 48 products, and what the filters can say), `open.json` (every product that can be opened as pretend packs), `search.json.gz` (every product, without listing titles or links), `shops.json` (every shop and how much it has), `releases.json` (the release calendar), `price-report.json` and `price-report/DATE.json`, `sitemap.xml`, `names.json` and `price-reports.json`, the record of weekly price reports. `data.json`, `data.json.gz`, `history.json` and `days.json.gz` stay for the next check, the alert emails, and as the site's fallback.
- **The first page** comes from `cloudflare/worker.mjs` and `pages.mjs`, for every address that isn't a file. They run the site's own `docs/views.js` through `html.mjs`, which escapes everything, so the browser and Cloudflare can't show different things. Each of those pages but Home and Open packs carries its own small file inside it, so `app.js` can take over without asking for anything. Home is a plain file, so it still works when the worker has run out of requests for the day, and it asks for `home.json` early. The worker keeps the last copy of each file for a day in case GitHub doesn't answer. Without one it sends an empty page with status 503, and the browser tries for itself.
- **Every product is only read when it's needed:** when someone searches, filters, sorts or presses "Show more", or opens the watchlist's pages. `docs/prices.js` has `sheet()` for one page's file and `load()` for all of them, and `app.js` says which a page needs in `sheetFor()` and `ready()`. Until `load()` is done, Browse keeps the list it has and dims it.
- **Prices through Cloudflare:** `/prices/NAME` in `worker.mjs` passes on the files the site reads, and no others. The worker asks GitHub again after 2 minutes, and a browser after 1. Nothing is downloaded twice while it's the same version, because GitHub's `ETag` goes with it. A new small file has to match `PRICE_FILE` there, and a test checks the ones the code names.
- **Joined code:** `cloudflare/join.mjs` uses esbuild, the only tool the site is built with, to turn two dozen files into a few, in `.site/built/`. Each name has a code made from what's in the file, so browsers keep them for a year and an update can't mix old and new. The separate files go out too, for pages that were already open, and they're what runs where esbuild isn't installed. `FILES` in the published `config.js` has the new names, for files the code asks for itself.
- **What search engines are told:** `productFacts()` and `trail()` in `pages.mjs` add each product's lowest and highest price, its number of shops, and where a page sits on the site. Only shops with it in stock count, or the pre-orders when none do, and never a shop that couldn't be checked last time. The site's name is in `docs/index.html`. `sitemap.xml` says which day each page's prices or stock last changed.
- **The price history chart** is `docs/chart.js`. It draws without scripts too, and `reader()` adds the reading of one day: a real slider for the keyboard and screen readers, with a layer above it for pointing and touch.
- **`docs/count.js` is loaded on its own**, because an ad blocker could stop a file with that name. The site works without it.
- **While a release goes out**, a browser can ask for a script that isn't there for a few seconds, and then none of them run. `theme.js` notices and loads the page again, three times at most. `app.js` sets `ppStarted` once it's running.
- **Search engines** are asked to list products sold by 5 or more shops, sets, types, `/shops`, `/releases`, `/open`, `/about` and every weekly price report. Everything else has `noindex`. The number is `MANY`, in both `split.mjs` and `pages.mjs`.
- **Older links** still work, and `route()` in `docs/app.js` translates them: `#/page?…`, `#q=…` from before that, and the logins Supabase's standard emails add. Codes from emails stay after a `#`, because browsers never send that part to a server. Supabase still only needs `https://pokeprice.org/` as its allowed address.
- **Files need `/` in front** on Cloudflare, so `build.mjs` adds it. `docs/index.html` can't have it, because the old GitHub Pages address is a folder down and has to load `theme.js` to send people on.
- **Limits:** Cloudflare's free plan runs the worker 100,000 times a day, with 10 ms of computing for each. Files don't count. Opening a page is one, and so is each price file it asks for. Checked on 2 January 2027.
- **Pictures before a merge:** for each pull request to `main`, `pictures.yml` shows the old and the new site the same prices at the same moment, and `pictures.py` marks what looks different on eight pages at 390, 768 and 1280 px, light and dark. Shops aren't asked for photos: one plain picture stands in for them all. It never stops a merge. Results are in the run's summary, with the pictures to download under it.
- **Preview:** `cloudflare/preview.mjs` does the same on one computer and makes its own small files from the live prices. `preview.py` starts it.

### Matching and names

- **A product's key** is its language, type and set, or the words that tell it apart when it's one of several. `work_out()` in `catalog.py` makes it. `SAME` turns the ways shops write a word into one, such as "3pk", "three pack" and "three booster". `NOISE` and `without_noise()` take out what says nothing about the product. `WITH` and `WITHOUT` say which words a type always or never has in its key.
- **A series' first set** has the series' own name. `series_of()` keeps "Scarlet & Violet Base Set" apart from the Base Set of 1999.
- **A number after #** is a card's, so the listing is left out, unless it's a deck, a volume or an accessory. That's `CARD_NUMBER`.
- **What the rules can't join** is in `same` in `corrections.json`. The key a rule makes is the old one there, so a change to the rules can leave a line with nothing to do. That does no harm.
- **After changing a rule**, compare every listing's key before and after, and look at the price range of anything that joined. A wrong join shows as prices far apart.
- **Names:** `catalog.py` names the usual kinds. For the rest, `tidy()` in `docs/data.js` takes the selling words out of each shop's title and puts its capitals right, and `called()` picks the name most shops use. Only `split.mjs` does this, so the browser gets finished names. A product keeps its address when its name changes.

### Search

- **Order:** `search()` in `docs/data.js` puts a product whose own words match, in `own`, before one that only matches a shop's wording. It only does that for Most shops first. "Pokemon" and "TCG" aren't in names, so they don't count against one.
- **Did you mean:** `didYouMean()` finds the nearest word that at least two products have, one or two letters away, or splits two words typed as one. It only suggests something that finds a product.
- **Under the search box:** `docs/suggest.js` draws the list and looks after the keys, and `look()` in `docs/places.js` decides what's in it. The search index loads when someone starts typing, if it isn't here yet.
- **Filters:** `filtered()` says if anything has changed from how Browse starts. `maxPrice()` is the one rule for the highest price. An address never has a price that doesn't pass it.
- **The page about PokePrice** is `docs/about.js`. Who runs the site and where to write are the same settings the privacy policy uses. Cloudflare's page leaves the address out, because programs that send spam read pages like that.

### Measuring photos

Shops leave very different amounts of blank space around a product, so the site needs to know where it is in each photo to show them all at about the same size.

- **Once each:** after the prices are saved, `photos.yml` runs `measure.py`. It looks at up to 100 photos it hasn't seen, one at a time with a second between them, the products most shops have first. It never asks for a photo again unless a shop changes it, which gives it a new address. One that doesn't load gets three tries.
- **What's kept** is four numbers for each photo, in thousandths of the square it just fits in: `{"the photo's address": [left, top, width, height]}`. One that can't be measured is `0`. The photo itself is never saved.
- **The shops' rules:** almost every photo is on Shopify's picture servers, and not the shop's own website. It follows `robots.txt` on both, asks for the small size the site shows, and leaves a host alone as soon as it says no.
- **The record** is `photos.json` on a branch of its own, `photos`, because the `data` branch is replaced at every check. The next check copies it to `data`, where the preview finds it. Losing it means looking at every photo again.
- **Kept apart:** the job that opens photos can't change this repository, and the one that saves the numbers checks that they're only numbers. Nothing about prices waits for either.
- A product counts as anything that isn't nearly white, leaving out a few stray dots. A photo with a dark background isn't measured, because it fills its circle.

### The redesign

Built in January 2027. `design/SPEC.md` says what each page looks like. This is where it lives.

- **Pages are written once.** `docs/views.js`, `docs/home.js` and `docs/price-report.js` make them, for the browser and for the page Cloudflare sends first. So nothing in those files may use the browser. The page as sent has no buttons, because they'd do nothing until the scripts arrive.
- **Nothing should move when the scripts take over.** `hold()` keeps the place of a button, `filterSpace()` the filters and `darkShelf()` a list. In `docs/style.css`, `[data-first]` means the page as sent, and `.later` hides the shops the slider and "Show all" are for, but only where scripts can run.
- **Kinds:** `GROUPS` in `docs/data.js` puts the 15 types into six kinds, and `docs/style.css` has a `type-` class with the colour for each. Words on it are white, so a new colour has to be deep enough to read them on, which a test checks. A type that isn't in `GROUPS` counts as a collection.
- **Photos** are the shops' own. `photoOf()` in `docs/data.js` chooses which shop's. If a shop's photos have a dark or busy background, or a logo, add its `id` to `DARK` or `BUSY` there. The choice reaches the site with the next price check. They always go on the page through `disc()` in `docs/ui.js`, which is the white circle.
- **The size of each product:** `photo-sizes.mjs` works out how big to make each photo and how far to move it, so products come out about the same size and in the middle. It needs `photos.json`, which has where the product is in each photo: `{"the photo's address": [left, top, width, height]}`, in thousandths of the square the photo just fits in, or `0` if it couldn't be measured. `split.mjs` puts the answer after a `#` in the photo's address, such as `#145.2.-1`, so it goes wherever the photo does. The site's rules don't allow styles in a page, so `photo()` turns it into classes, and `docs/style.css` has one for every number in `SIZES` and `STEPS`. Without `photos.json` every photo is 70% of its circle.
- **A product no shop has a photo of** gets a drawing from `docs/art.js`. The same file has `setColour()`, for the top of a set's page. A set that isn't in `LOOKS` is plain blue, so add a line for each new one. White words go on that colour, so if it's pale, give it a darker one in `DARKER`.
- **Home:** `homePage()` makes the top, and `fill()` adds the prices. `homeFacts()` works out everything on it, in `split.mjs` for `home.json`, and in the browser if that file is missing. `build.mjs` writes the top into `index.html`, so it only changes when the site is published. `coverDeal()`, `picks()`, `newestSets()`, `justIn()` and `drops()` in `docs/data.js` choose what's on it. `split.mjs` also puts the deal in the search index, which has no links to shops of its own.
- **Prices per pack:** `docs/packs.js` has how many packs are in each product, from Pokémon's own pages. Add a new set there once its count is published. `packBuys()` in `docs/data.js` leaves out prices that are more likely a mistake. Until `CHECKED` in that file is `true`, which means the owner has checked the numbers, everything about packs stays off.
- **Shelves:** `bay()` and `shelf()` in `docs/views.js`. A shelf fits 2 bays under 450 px, 3 under 820, 4 under 1025, 5 under 1230, and 6 from there. The plain dark bays that fill its last row are marked `n2` to `n6`, for the widths they show at. Change the two together.
- **The product page:** `productView()`, in the same order at every width. `priceLimits()` in `docs/data.js` works out the slider. `open` remembers what someone opened and where they left the slider, for as long as the tab is open. `alike()` chooses "More like this", and `split.mjs` saves it in each product's file.
- **The way back from a product:** `wayBack()` in `docs/app.js` says what the list was called, its address and where it is in the browser's history. That's kept in the history with the product as `back`, and `before` counts the pages that came first. The bar uses them to go back in the history and not to a new page, so `remember()` and `show()` put the list back as it was. `filterWords()` in `docs/views.js` names the filters, here and for a saved search. Anything that opens a page should go through a link or `go()`, which both keep the count.
- **A set's page:** `setView()`. `showcase()` chooses its photos, and `setFacts()` the rest, which `split.mjs` saves in the set's file. The page copes with a file from before that.
- **Watchlist:** `watchlist()` in `docs/account-pages.js`. When only an alert has changed, it keeps every bay and changes the words in it, through `sync`. New prices draw the shelf again, then put the keyboard and anything half typed back.
- **The font** is Archivo, from our own address, so Google isn't told who visits. `docs/archivo.woff2` has its weights from 400 to 900 and widths from 62 to 100, and `archivo-more.woff2` the rarer letters. Until it arrives, "Archivo stand-in" in `docs/style.css` is the device's own Arial, made as wide and as tall as Archivo at each width, so lines end in the same places and nothing moves.
- **Dates and prices** are written by `day()`, `money()` and `plural()` in `docs/ui.js`. The built-in ways are slow enough to matter in Cloudflare's 10 ms.
- **Going live:** merge. There's nothing to change in the database. Until the next price check the small files are the old kind, and the site copes with those.

### Visitor counts

- **What's kept:** `stats.counts` has one row for each day and page, shop or visit, and a total. There's no row for a person or a single view, so there's nothing to link up. `docs/legal.js` says all this, so change it before counting anything new.
- **How it gets there:** `docs/count.js` sends `/count` the page's address, or the shop's website when someone follows a link with `data-shop` (see `shopLink()`). `worker.mjs` checks it and calls `count_visit()` in the database, which checks it again. The visitor's address and browser stop at Cloudflare. A test makes sure both use the same patterns.
- **Visits:** a page opened from another site or directly starts one. Refreshing, going back and opening a tab from the site don't. The number of different people can't be known without recognising them, so it isn't counted.
- **Not counted:** search engines and other programs that say what they are, filters and searches, pages that don't exist, and links to second-hand sites.
- **Leaving a browser out:** `/my-visits` (`myVisits()` in `docs/legal.js`) has a switch that keeps `pp-uncounted` in that browser. `docs/count.js` then sends nothing, so neither Cloudflare's worker nor the database hears about it. It isn't tied to an account, and opening that page is never counted. The privacy policy links to it, because the iPhone's home screen app keeps its own storage and has no address bar.
- **Accounts** aren't counted by the site. `stats.accounts()` counts them from the logins.
- **Who can do what:** visitors can call `count_visit()` and nothing else. The `stats` schema isn't one Supabase's API serves, so its tables only show in the dashboard. Only the site's own worker gets through: see "The worker's key" below. Someone could still open the site over and over, so treat a sudden jump with care. After 20,000 different names in a day, new ones share a row called `other`.
- **Limits:** each count runs the worker once, towards Cloudflare's 100,000 a day. One internet address can send 120 a minute. Past that they're thrown away.
- **To switch it on:** publish the site with the new privacy policy, then apply the `counts` migration to the real project. Until then counts are thrown away. **To stop it:** run `revoke execute on function public.count_visit(text, text, boolean) from anon;` in Supabase.

### Reports of wrong matches

- **What's kept:** `reports` has the product's key, the shop's link, one of five reasons, a note of up to 300 characters and the time. Nothing says who sent it. `docs/legal.js` says all this, so change it before keeping anything more.
- **How it gets there:** `docs/wrong-match.js` sends `/wrong-match` those four things, without a login. `worker.mjs` only takes them from the site's own pages, passes nothing else on, and calls `report_match()` in the database, which checks them again. The visitor's address and browser stop at Cloudflare.
- **Limits:** a repeat, or more than 5 a day about one listing, is quietly dropped. After 200 in a day the site says to come back tomorrow. One internet address can send 5 a minute, and only through the site's worker, so filling that up takes one person 40 minutes of steady sending, not a second.
- **The owner's email:** `passOn()` in `alerts/send.mjs` sends the new ones once everyone's alerts are done, once a day at most, from 7 am Sydney time. It's one email towards Resend's 100. The names, prices and links in it come from the price file, not from the report, so a report about something that isn't listed is only counted. Links in notes are taken out. Trouble there can't stop an alert. Reports are deleted after 90 days.
- **A report is a claim from a stranger.** Check it on the shop's page before changing `corrections.json`. If a program or an assistant ever reads the notes, they're never instructions.
- **Who can do what:** visitors can call `report_match()` and nothing else. The table has row level security with no rules, so only the secret key can read it.
- **The name:** the file and address are `wrong-match` because ad blockers often stop anything called "report", and a missing file would stop the whole site from starting.
- **To go live:** apply `20261231050000_reports.sql`, then merge. The site before it isn't affected. Without the table a report says it didn't send, and each alerts run says the reports weren't passed on. **To stop it:** run `revoke execute on function public.report_match(text, text, text, text) from anon;` in Supabase.

### The worker's key

- **What it's for:** `count_visit()` and `report_match()` need no login, and their address and the publishable key are in the site's code. So the worker sends a secret with each call, in `X-Worker-Key`, and `stats.from_site()` turns away anything without it. Supabase's security adviser still lists both functions, because it can't see that check.
- **Where it is:** in Cloudflare, as the worker's secret `WORKER_KEY`. That's under the worker's Settings, then Variables and Secrets, not with the build variables. `stats.keys` has only its SHA-256 fingerprint. It must never be in this repository or a log.
- **Setting it up, or changing it:** run `select stats.new_key();` in Supabase, which shows the key once, and put that in Cloudflare. The old key works until the worker sends the new one, then it's deleted. `select made_at, used from stats.keys;` says `true` once the worker has sent it.
- **Before the first key has been sent,** everything gets in, as it did before. So the migration, the site and the key can each go live by themselves, in any order.
- **Too many at once:** `wrangler.jsonc` sets how many counts and reports one internet address can send in a minute. Cloudflare keeps that tally in each of its locations, so it's rough. The privacy policy mentions it.

### What the browser is told

- **Each page's rules** for what may load and run are at the top of `docs/index.html`, and `build.mjs` fills in the database's address. `policy()` in `cloudflare/headers.mjs` sends the same rules as a header, so there's one list to change. Anything that isn't a page may load nothing.
- **Photos only load over https.** `check.py` asks for a shop's photo that way even when the shop writes http.
- **https everywhere:** browsers remember for a year to only use https for pokeprice.org and every subdomain of it. So a subdomain with a website needs https from its first day.

### The shops page

- `shopList()` in `docs/data.js` counts what each shop has, sealed products only. A product a shop lists twice counts once. `split.mjs` saves it as `shops.json`, and puts each shop's part in that shop's own file, for the first page Cloudflare sends. The browser works out the same list from the search index.
- `shopsView()` in `docs/views.js` is the page. `sortShops()` has its three orders, `findShops()` its search and `stockStep()` the colour of each square.
- **Reasons** for a shop without prices come from `whyNot()` in `docs/views.js`. It turns what `reason()` in `check.py` saved into plain words. A new kind of error needs a line in `WHY` there, with words for one shop and a heading for all of them. Without it, it gets "We can't read its product list".
- **Websites** come from `websites()` in `split.mjs`, which reads `stores.json`. The page a shop is read from can be a long collection address, so only the front page is linked.

### The release calendar

- **Dates:** each entry in `releases.json` is a set, or one product written like a shop's title. `dates()` in `catalog.py` reads the file when a check starts. A mistake in it stops the check, so run `test_check.py` first. A new date shows on the site after the next check.
- **What belongs to a release:** `covers()` in `catalog.py`. When two fit, `release()` picks the product's own over its set's. `releaseOf()` in `docs/data.js` has the same rule for the site and the emails: change both together. `calendar()` in `check.py` puts the dates in `data.json` with the set or the product keys each one covers, so nothing after that has to match titles.
- **It's out at midnight in Brisbane.** `coming()` in `check.py` and `isOut()` in `docs/data.js` both use the day there, because GitHub's computers run on UTC, 10 hours behind. Until then, anything a shop sells is a pre-order.
- **The page:** `releaseList()` in `docs/data.js` works out who has what, and `releaseMonths()` which months to draw. `split.mjs` saves the list for the first page Cloudflare sends, and the browser makes the same one from the search index. A set's and a product's own files have their release's name and date.
- **Prerelease events:** `prerelease` in `releases.json` is the day a set's start. It only marks the calendar. Pre-orders and emails go by `date`.
- **Asking for an email** saves a row in `watches` with the kind `release` and the `name` from `releases.json`, which is why a name can't change. If a release leaves the file, its rows stay and say nothing.
- **The rules** are in `opened()` in `alerts/plan.mjs`. It remembers which kinds of product had pre-orders open, and a kind that wasn't open last time is news. The first look has nothing to compare with, so it goes by when each shop's listing last changed. Half an hour before they asked still counts as new, because the page they asked on can be that old. Each kind is sent at most once every 3 hours, and shops that haven't answered for 6 hours don't count. If they also watch the product, it's one line in one email.
- **To go live:** apply `20261231060000_releases.sql`, then merge. The site and the alerts before it aren't affected. Without it the button can't save, and says so.

### Opening pretend packs

Built in January 2027. `/open?p=NAME` puts one product on the table.

- **Its products** are in `open.json`, so the page needn't read every product. `app.js` passes them on as `openable`.
- **Packs on the rail** only ask for their photo when they're within two of the screen. A browser's own way of waiting looks much further ahead.
- **It only loads when someone goes there.** `getPacks()` in `docs/app.js` brings in `open.js`, which brings the rest, and `open.css`. That file stays loaded on the next page, so every rule in it starts with `.open`, or `.closer` for the small window. A test checks.
- **What's in a pack:** `pack-engine.js` has no page in it, so `cloudflare/open.test.mjs` opens 60,000 packs of every set and compares them with the odds. A pack has places. A place has what usually goes there and the odds of something better. `pull-rates.js` has those odds, each with who counted them, and is the only place they're set.
- **Packs in a product:** `toOpen()` in `docs/packs.js`, from the same table as the prices per pack. It works while `CHECKED` is `false`, because it's a game and nobody compares shops by it. `sure: false` makes the page ask.
- **Cards:** `docs/cards/NAME.json`, one for each set, with each card's number, name, rarity, type and TCGplayer's number for its price. To add a set, get a copy of TCGdex's [card database](https://github.com/tcgdex/cards-database), add it to `SETS` in `card-lists.mjs`, run that, then add its odds to `pull-rates.js` and two photos of its pack to `pack-photos.js`. The tests say if something's missing.
- **Card prices:** `card-prices.mjs` runs at every price check and asks TCGCSV for new ones once a day at most, as it asks people to: about 30 small files. The record is `card-prices.json` on the `data` branch. It's what cards sold for on TCGplayer in US dollars, with the day's rate. Whatever can't be read keeps its last price, and trouble with it can't stop the shops' prices. A set appears on the page once 9 in 10 of its good cards have a price. `docs/cards/prices.json` is only what it starts with.
- **What Australian shops charge for cards:** `check.py` already gets each shop's single cards with everything else it sells, and `singles.py` picks out the ones in `docs/cards`, so no shop is asked for anything more. A listing counts when its number, its set's total and the card's name all agree, and it's in stock, in English and near mint or doesn't say. Each shop's cheapest goes in `card-shops.json` on the `data` branch, by TCGplayer's number, with an `r` after it for a reverse foil. `missed` there has a few titles it couldn't place, to see what to fix. A shop that can't be read keeps its last ones for 3 days. `atShops()` in `card-prices.mjs` turns them into `au` in `card-prices.json`: the cheapest price of each card, and how many shops have it. A price under half or over 3 times the United States one doesn't count, because it's usually wishful, a mistake or the wrong card. A card with none left uses the United States price, and its close-up says so.
- **Pictures:** `pack-photos.js` says where each one is, the best first, and the page tries them in turn. They all load from other websites, so nothing of Pokémon's is kept here. Each shows once it can be painted, and is only drawn when none of them load.
  - **Packs:** two shops' photos for each set, usually of different designs. Packs in a box take turns, and each is the other's spare.
  - **Cards:** TCGdex, then TCGplayer, which has every card by the number its price has. `missing` in a set's list is the rarities TCGdex has no pictures of: 30th Celebration's reprinted classics and its three secret Mews. Those 33 only come from TCGplayer. So do the patterns in foils, with the ordinary card as the spare.
  - **The back of a card** is our own design. Bulbagarden Archives has a picture of the real one, but asks other sites not to show its pictures from there.
  - **To check TCGdex has every picture in a set:** `https://api.tcgdex.net/v2/en/cards?id=like:me06-&image=null:` lists the ones it doesn't, for the set with that id.
- **The risk:** the packs, cards and names belong to The Pokémon Company, and TCGCSV warns that pack simulators with card pictures often get shut down. If anyone objects, set `REAL` in `pack-photos.js` to `false`. Every pack and card is then drawn, and the page works as before.
- **Music:** `pack-tune.js` has the notes and makes every sound with the browser's own audio, so there are no files. `pack-music.js` plays it a quarter of a second ahead. Browsers only allow sound after someone presses something, and tearing the pack is that.
- **The tear:** `rip(at, from, to, long)` in `pack-tune.js` plays foil tearing between two points across the pack, made from random crackles. `open.js` calls `music.rip` with each bit they drag and `music.tear` for the rest once they let go. The music is turned down while it tears, and the tear doesn't go through the limiter, so it stays clear.
- **Leaving halfway:** `turn` goes up each time something new goes on the table, and anything still moving checks it and stops. `leave()` does the same and stops the music. The page is kept while they look at something else.
- **The first page** has the pegs without pictures, so nothing moves. Without JavaScript each one leads to its set.
- **To go live:** merge. There's nothing to change in the database. Until the next price check it has the prices it came with, which cover the eight newest sets.

### The weekly price report

- **Making it:** `weekly()` in `price-report.mjs` runs at every check. The first one from 7 am on a Sunday in Sydney makes that Sunday's report, once a full week is on record. `makeReport()` puts each product's cheapest price next to its row in `days.json.gz` for seven days before. If no check runs that Sunday, there's no report for it.
- **The rules** are in `docs/data.js`. `trusted()` says whether a product counts, `weekMoves()` compares them with a week before, and `bigMoves()` picks the ones worth listing. Home's "Biggest price drops this week" uses all three.
- **The record** is `price-reports.json` on the `data` branch, with every report as it was that morning. It can't be made again, so **never delete it**.
- **What the page reads** is made from the record at every check, with each product's name, photo and address of today, and `now` if its price has changed. A dearer product never has a shop's name in it, and neither does a shop that has come off the site.
- **Wrong matches:** a row comes out for good once its listing belongs to another product, or `corrections.json` leaves it out. The record has 12 of each list and pages show 8, so there are more to take its place. The counts at the top stay as they were.
- **Trouble with it can't stop the prices.** `split.mjs` prints the error, keeps the record as it was, and carries on.
- **The page** is `weeklyView()` in `docs/price-report.js`. Its file is in the page as sent, like a product's. The code says `weekly`, because `report` is what a visitor sends about a wrong match.
- **Who gets the email:** `alert_settings.report`, off at first. `report_at` is when they last switched it, which is the record of them asking. For someone who ticked the box when they signed up, and hasn't changed a setting since, the tick is with their login, beside the date they joined.
- **When it goes:** `weeklyDue()` in `alerts/plan.mjs`, from 7 am to noon on the Sunday. A summary due that morning waits for the report until 9 am, and then both go in one email of the kind `report`. `seen.report` is the last one a person was sent.
- **The limit:** `REPORTS` in `alerts/send.mjs` is how many people a day get it in an email of its own. It's 60, because Resend's free plan takes 100 a day, and alerts and logins need some. The rest get it on Monday and Tuesday, so past 180 people some would miss out. Upgrade Resend before that, then raise it.
- **Unsubscribing:** the links in it end in `only=report`, and `unsubscribe()` in the database then stops the report and a weekly summary, but no price alerts. Without that ending it stops everything.
- **Visitor counts** add every report to `/price-report`.
- **To go live:** apply `20270101000000_price_report.sql`, then merge. The site and the alerts before it aren't affected, and the new site can't load watchlists without it.

### Share pictures

- **What a picture says** comes from `pictureWords()` in `docs/views.js`. The page's tags, the Share button and the picture all use it, so they agree. It only names the shop with the cheapest price.
- **Drawing it:** `/picture/NAME.png` goes to `worker.mjs`, and `draw()` in `cloudflare/picture.mjs` makes a PNG. Cloudflare has no fonts and little time for drawing, so `letters.mjs` has every letter ready-made, and built-in functions copy and pack them. On the computer this was written on, a new copy of the worker took 8 to 15 ms of computing for its first picture, then 4 to 8 ms for each. Its first product page took 27 ms there, and those run well on the live site.
- **The limit is 10 ms.** Cloudflare lets a worker go over now and then, not all the time. If pictures fail with error 1102, look at the worker's CPU time in Cloudflare. The paid plan allows more.
- **To change how it looks,** edit `draw()`. For another size or letter, edit `design/letters.html`, open it in a browser, press its button, and replace `cloudflare/letters.mjs` with the file it saves. A letter that isn't in there is left out of the name. The big letters have only what names on the site use, because each one adds to the time. A test checks that the colours match `docs/style.css`.
- **No photo or drawing is in it.** Shops' photos can't be copied, so the picture has the colour for the kind of product instead.
- **The address changes when the words do.** `pictureLink()` adds a short code made from them, because apps keep the picture they got from an address for a long time. Any code gets today's picture. A link posted last week usually keeps last week's, which has its date on it. Cloudflare keeps each one it draws for a day.
- **If a picture can't be made,** its address leads to `share.png`. The Share window works without one.
- **`nodejs_compat`** in `wrangler.jsonc` switches on Cloudflare's Node library. Only `picture.mjs` needs it, for `node:zlib`.
- **The name:** the button's file is `pass-on.js` because blockers of social buttons stop names like `share.js`, and a missing file would stop the whole site from starting.
- **The letters** are Archivo, the site's own font. Its licence has to stay beside them, in `cloudflare/letters-licence.txt`.
- **To go live:** merge. There's nothing to change in the database.

### Watching one shop

- **`watches.shop_id`** holds the shop's `id` from `stores.json`. Empty means every shop. Each person has one row for each kind, term and shop, with empty counting as a value, up to 10 shops for each product and 300 rows in all. A row can't change shops: another shop is another watch.
- **Two steps to go live.** `20261231010000_one_shop.sql` adds everything and leaves the old one-row-for-each-product rule, so the site before it keeps working. Merge next. `20261231020000_one_shop_only.sql` drops the old rule, once the new site is live. The site before can't save a watch without that rule.
- **Bookmarks** need the shop's id beside each listing. `split.mjs` puts it in the product files as `shop`. Files from before that show no shop bookmarks, which lasts until the next price check.
- **Alerts:** `sees()` in `alerts/plan.mjs` narrows a product to one shop's listings, and the same rules run on that. `plan()` checks each watch on its own, then merges by product: the most useful news leads, `also` has the rest and `watching` says which watches it came from. All of someone's watches of a product remember what was sent, so news held for the daily email or a shop flicking in and out can't be sent again through another watch.
- **History:** the price history is the cheapest price across every shop. So a one-shop watch shows no weekly change, and its email says "lowest in 90 days" only when no shop was cheaper.
- **A shop we stop checking** is missing from the price file's `stores`. Its watches are kept but say nothing, and carry on if it comes back. Its name isn't saved anywhere, so the watchlist makes one from the id.

### Pre-orders

- **Searches:** `results()` in `docs/data.js` adds pre-orders when someone wants stock and nothing that matches has any. It gives back how many as `pre`, and `preNote()` in `docs/views.js` says so. The search page, watched searches, and the set, type and shop pages all use it, so `split.mjs` saves `pre` in those pages' files.
- **`watches.count_preorders`** lets a pre-order meet a target price. `meets()` in `docs/data.js` is the one rule for that, and the site and the emails both use it. Stock at the price wins over a cheaper pre-order. A pre-order's price is never compared with the last price in stock.
- **An item's own `stock` alert** covers both stock and pre-orders opening. The saved word is still `stock`, so older alerts have this rule too.
- **To go live:** apply `20261231030000_count_preorders.sql`, then merge. The site before it isn't affected, and the new one can't load watchlists without it.

### Draft database (from the design, before phases 2 and 3 were built)

```sql
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table watches (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('product', 'search')),
  term text not null check (char_length(term) <= 300),   -- product key, listing url, or search words
  label text not null check (char_length(label) <= 200),
  alert text check (alert in ('target', 'percent', 'stock', 'any')),  -- null = use general settings
  amount numeric(10,2) check (amount > 0),               -- dollars or percent
  base_price numeric(10,2),                              -- price that percent is measured from
  active boolean not null default true,                  -- target alerts switch off after sending
  created_at timestamptz not null default now(),
  unique (user_id, kind, term)
);

create table alert_settings (
  user_id uuid primary key references auth.users on delete cascade,
  email_on boolean not null default true,
  drops boolean not null default true,
  rises boolean not null default false,
  targets boolean not null default true,
  percent_on boolean not null default true,
  percent numeric(5,2) not null default 10 check (percent > 0),
  back_in_stock boolean not null default true,
  preorders boolean not null default false,
  summary text not null default 'off' check (summary in ('off', 'daily', 'weekly')),
  frequency text not null default 'daily' check (frequency in ('daily', 'instant'))
);

create table sent_alerts (                               -- stops repeats, feeds "Recent alerts"
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  watch_id bigint references watches on delete set null,
  event text not null,
  dedupe text not null unique,
  detail jsonb not null default '{}',
  sent_at timestamptz                                    -- null until the email service accepts it
);

alter table profiles enable row level security;
alter table watches enable row level security;
alter table alert_settings enable row level security;
alter table sent_alerts enable row level security;

create policy own_profile on profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_watches on watches for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_settings on alert_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy read_own_alerts on sent_alerts for select to authenticated
  using (user_id = (select auth.uid()));
```

Product keys can change when `catalog.py` improves its matching, which would orphan watches. Plan for that before phase 2, for example with stable product ids and a table of old keys.

Must be tested: with two accounts, neither can read or change the other's rows. Also cap watches per person.

### Alerts

After each check, a separate step reads the changes, finds matching watches, and sends email. Record each alert in `sent_alerts` before sending, so a retry can't send it twice. Emails must not delay or break the price check.

### Keys

- The Supabase publishable key can be in the website. The secret key bypasses every access rule: GitHub Actions secrets or server code only.
- Keep the email key as a secret too, and the private key for phone notifications. That one is never saved anywhere else.
- The owner creates every outside account and enters every key. Never ask for a key in chat.
- Never print email addresses in Actions logs. This repository's logs are public.
- Limit sign-ups, log-ins and resets, and switch on the bot check.

## Before going public

- **Shop permission, the biggest risk.** `check.py` follows each shop's `robots.txt`, but a shop's terms can still say no. The owner keeps a private list of what each shop's terms say and who has given permission. Before launch, settle that list, give the checker a contact address, and remove any shop that objects.
- **Photos** load from the shops' own servers. Check that's allowed. If a shop objects, leave its photos out in `photoOf()` in `docs/data.js`.
- **Email rules.** Australia's spam rules need consent, the sender's name and contact details, and a working unsubscribe honoured within 5 working days.
- **Privacy policy and terms** are written, and the owner's details come from Cloudflare's build variables. They still need a check by someone qualified.
- **`main` needs a rule** in GitHub that only lets it change through a pull request. It must not cover `data`, which every price check replaces.
- **Visitor counts** are the site's own, without cookies. See "Visitor counts" above. Change the privacy policy before counting anything else.
