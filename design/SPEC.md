# PokePrice design spec

Names, prices, dates and watcher counts in the screens are samples. Coloured shapes stand in for shop photos: use the real `image` when there is one, and the shape for that product type when there isn't.

## Look

All values are in `pages/pokeprice.css` and `screenshots/desktop/style-guide.png`.

| | Dark | Light |
|---|---|---|
| Background | `#101123` | `#f5f6fd` |
| Panel | `#1b1f3c` | `#ffffff` |
| Accent | `#b1bcfa` | `#4351c0` |
| Text | `#f0f1ff` | `#14162d` |
| Quiet text | `#adb1d6` | `#555a80` |
| Price down, in stock | `#6ad18a` | `#12703b` |
| Price up, check stock | `#ffb27a` | `#a34708` |

- Font: Figtree. Prices use tabular figures.
- Price down is green with ▼, price up is orange with ▲. Never rely on colour alone.
- Corners: 12 px controls, 20 px panels. Controls at least 44 px tall.
- Themes: Auto, Light, Dark, switched from the header on every page. Today Auto means light from 7 am to 7 pm, saved as `pp-theme`. Keep that. Light uses the `.light` class in the CSS.
- The logo was drawn for the design and isn't final.

## Site structure

| Page | Who | Phase |
|---|---|---|
| Home | Everyone | 1 |
| Browse | Everyone | 1 |
| Product | Everyone | 1 |
| Shops we check, and a page for each shop | Everyone | Growth 3a |
| Release calendar | Everyone | Growth 3c |
| Log in, Create account, Reset password | Logged out | 2 |
| Dashboard, Watchlist, Settings | Logged in | 2 |
| Alerts and emails | Logged in | 3 |
| Single cards | Not in version one | Later |

Header, desktop: logo, Browse, search, then Log in and Create account. Logged in: Dashboard, Watchlist, bell and account replace those. Browse has its own search box, so the header one is hidden there.

Phone tab bar: Home, Browse, Watchlist, Alerts, Account. In phase 1 show only Home and Browse.

Footer: "Prices don't include postage. Confirm the price and stock on the shop's own page before you pay.", a line saying the site isn't affiliated with The Pokémon Company or any shop, and links to the Release calendar, Shops we check, the privacy policy and the terms. Drop the words "Design concept: ... sample data".

## Browse: the most important page

Screens: `browse-logged-out`, `browse-compare-open`, `browse-filters-open` (phone), `browse-watch-prompt`.

**Search** covers product name, set, type and shop wording. "etb" means "elite trainer box". Filter as people type, after about 150 ms.

**Language** chips sit above the results at every width: All languages, English, Japanese, Chinese, Korean. Several can be on. On phones they wrap, so none is cut off.

**Filters:**

| Filter | Options |
|---|---|
| Availability | In stock, Check with shop, Pre-order, Sold out |
| Product type | The 15 types in the data. "Accessories & merch" shows only when chosen |
| Set | Sets in the data, newest first |
| Shop | Every shop, A to Z |
| Highest price | Dollars |

- The current site starts with In stock and Check with shop ticked. The design shows only In stock. Use the current site's default, so big-retailer listings aren't hidden.
- No availability ticked means any availability.
- Desktop: a column on the left. Phone: a Filters button with a count, which opens the panel above the results and ends in "Show 12 products".
- Active filters show as pills that can be tapped off. Clear all filters resets everything except search and sort.
- Search and filters live in the page address.

**Sort:** Most shops first (default), Just restocked, Cheapest first, Dearest first.

**Each result:** photo, name, language, "Best price, Target", price, availability, and "Compare 5 shops". With one shop, "At Target" and "See 1 shop".
- The price shown is the best one that fits the filters. In stock beats check with shop, then pre-order, then sold out; cheapest wins within each.
- "Compare 5 shops" counts every shop for that product.
- The name opens the product page.
- Show 48, then a Show more button.
- **Nothing in stock:** when someone is looking for stock and nothing that matches has any, pre-orders that match are shown too, with a line that says so. The filters stay as they were. When everything that matches is sold out, it says that and offers to show them.

**Compare** is a dialog on desktop and a bottom sheet on phones. It lists every shop, sold out included, in the same order. Each availability has its own heading, such as "In stock, 36 shops, cheapest first", because prices start again from the cheapest in each part. The product page does the same. Mark the first one Cheapest if it's in stock and there is more than one shop. Show the shop's own listing title, since shops word things differently. Buttons: Buy, Check stock, Pre-order, View. Links open in a new tab. If a shop's last check failed, say its price may be out of date. The list scrolls inside the window, with the product's name above it and the way to the product page below it, both always in view. The photo, the name and a "View product page and price history" button all open the product page. Closing returns to the same place in the results. Each shop has the flag from "Report a wrong match" below.

**Nothing found:** name the filters in the way and offer Clear all filters.

**Below the results:** Watch this search (phase 2), then eBay and Facebook Marketplace links that carry the search over.

## Home

- Search box and shortcuts to booster boxes, Elite Trainer Boxes, tins and booster bundles. They must open Browse with that search or type already applied.
- "Current Popular Products": one real product at a time, changing every 5 seconds, with previous, pause and next. It mixes the products most shops have in stock with upcoming ones on pre-order. It waits while someone is using it, and starts paused for people who ask for less motion.
- Newest sets: the six newest with something in stock or on pre-order. Each opens Browse with that set.
- Coming out soon: the next four releases, each with its date, how many shops have pre-orders and the days left. Hide it when there are none.
- More pre-orders: four that aren't already in the panel above.
- Biggest price drops this week: needs a week of history. Hide it until at least four products qualify.
- Back in stock: from `since`, newest first, in stock only.
- Most watched: phase 2, once enough people use it.
- Account pitch: phase 2.

## Product

- **In one column** (phones and tablets, up to 1,040 px) the order is: a small photo with the name and cheapest price beside it, Buy and Watch, typical price, Compare shops, Email me when, price history, details. Wider screens have the photo on the left with buying, the alert and the details beside it, then the history and the shops across the page.
- Name, type, set, language, best in-stock price and its shop.
- **Release date**, if we know it, in the details. Until that day it's under the name too, with the days left.
- **Typical price:** the middle price across the shops with it in stock, each counted once at its cheapest. Only with 5 or more shops. It says how much less the cheapest is, and how many shops it comes from.
- Change since last week: only with at least 7 days of history.
- Good-price bar (90-day low to high): only with at least 30 days of history and more than one price. Label it with the real number of days until 90 exist.
- **Price history** starts the day after a product is first seen in stock. Until then it says when tracking started.
  - The cheapest price is a solid stepped line, since shop prices jump. The typical price is a dashed one in another colour, on days when 5 or more shops had stock. Both stay open on days without stock.
  - Ranges are 30 days, 90 days, 1 year and All. Offer only those the record covers, and start with 90 days, or everything if there's less.
  - Pointing, touching or the arrow keys show one day: the date, the cheapest price and its shop, the typical price, and how many shops had stock. A touch stays until they touch somewhere else, and the page still scrolls from the chart.
  - "Show as table" has the same numbers, newest first, with days that didn't change put together.
  - The first days only have a price, and the note under the chart says so. Never fill in what wasn't saved.
- Compare shops table. On phones each shop becomes a block. Leave out the "This week" column until per-shop history exists.
- **First five:** one column shows five shops, then "Show all 18 shops". Focus moves to the sixth. Sold-out shops are folded into "Show 16 sold-out shops" at every width, unless nobody has it. It says "listings" instead when a shop has more than one. What someone opened stays open when prices refresh and when they come back.
- **Email me when** is one line in one column until it's tapped, showing the alert that's on. Saving folds it away again.
- Email me when (phase 3): price reaches, price moves by %, back in stock, any change. Logged-out visitors can fill it in, then make an account to save it.
- Each shop's listing has a flag beside its stock. See "Report a wrong match".
- Watched by: phase 2.
- An address that can be shared, and a clear message if the product no longer exists.

## Report a wrong match

- A flag beside each shop's stock, on the product page and in Compare. It's 44 px to press, doesn't make its row taller, and is named for screen readers, such as "Report a wrong match: TITLE, at SHOP". A line under the table on the product page says what the flags are for.
- It opens a small window with the shop's title for the item, the product we have it as, and one question: "What's wrong with it?" The answers are a different product, another language, a different amount, the wrong price or stock, or something else, which needs a note. Choosing the price says that prices change between checks.
- No account is needed, and it says that who sent it isn't kept.
- After sending, a short message says thanks, the flag is filled in, and the window closes to where they were. If it can't be sent, it says why and keeps what they typed.
- With accounts switched off there are no flags, because reports are kept in the same database.

## Share a product

- A Share button under the photo, on the product page only. It needs no account, and nothing tells us who shared what.
- Its window shows the picture people will see, then Share link (where the phone or browser has a share window), Copy link, Save picture (Share picture on phones, which can also save it) and Close. Copying closes the window and says "Link copied." A browser that won't copy shows the link, selected.
- **The picture** is 1200 by 630, always in the dark colours: our logo, the date of the check, the product's name, the cheapest price and who has it, one more line, "Postage not included", the site's drawn box and pokeprice.org. The extra line says the price may be out of date, or when it comes out, or the typical price if 5 or more shops have it, in that order. If it's sold out everywhere, it says so and shows no price.
- Name only the shop with the cheapest price, never a dearer one. Say what the price is, never whether to buy.
- Only our own artwork: no shop photos, official art or logos.
- The same words are in the picture's description, for people who can't see it.
- Links to every other page show one picture for the whole site, `docs/share.png`.

## Shops we check, and shop pages

- `/shops` lists every shop A to Z with how much it has in stock, to check and on pre-order. The whole block opens the shop's page.
- Shops without prices have a list of their own below, each with a plain reason, such as "It asks not to be checked automatically, so we don't". Never show error codes. Those names go to the shop's own site.
- A shop's page, `/shop/ID`, starts with the same counts, when that shop was last checked, See pre-orders if it has any, and Visit the shop. Choosing one shop in Browse shows the same.
- If the last check of a shop failed, both say so, with the time its prices are from.

## Release calendar

- `/releases` shows what's still to come, the next one first, then "Out now", newest first. The dates are Pokémon's own, and each release still to come links to the page its date is from. Never use a leak or a shop's guess. With nothing coming, it says so.
- Each release still to come has its name, which opens its set or product, the day, the days left, and how many shops have pre-orders. Below that are up to six products, the ones most shops have on pre-order first, with their lowest price. The shops with pre-orders are folded away, each opening its own pre-orders. Then come the kinds of product nobody has on pre-order.
- A set's page, and Browse with that set chosen, say when it comes out until it does.
- **Email me when pre-orders open** covers a whole release. It sends an email when a kind of product, such as the booster box, goes on pre-order anywhere, and another for each other kind. If some are open already, the button says "Email me when more open", and those aren't sent again. Cases don't count. Nothing is sent once the release is out.
- One product that already has pre-orders gets the usual Watch button instead.
- What someone asked for is on their watchlist under "Pre-order emails", and with their alerts on single items. Either place can remove it.
- The button needs accounts and alert emails to be on. Without them, the page has everything else.

## Phase 2 as built

Accounts are in the code but switched off until `docs/config.js` is filled in. What differs from the sections below:
- **Left for later:** Google login, two-step login and the list of devices (Settings has one button that logs out every other device), watcher counts and Most watched, and the weekly summary tick box, which comes with emails in phase 3. The terms and privacy links came with phase 4.
- **No promises about emails** anywhere until phase 3. The bell and Alerts stay hidden.
- **Target price** is set from the watchlist, the product page or the message after adding an item. "At my price" means in stock at the target or less.
- **Changing email** needs both the old and new address to confirm.
- **Email links** open a page with a button, because some email apps open links by themselves and would use them up.
- **Log in, Create account and Reset** keep the site's header, so the theme switch stays on every page.
- **Phones:** the Dashboard opens after logging in and from a link on Home.
- **Watched searches** show how many products match now.

## Phase 3 as built

Built on the `redesign` branch and not switched on. What differs from the sections below, or wasn't decided there:
- **Email me when** has one choice per item. It's on the product page, and opens in a window from the watchlist and the Alerts page. Choosing something other than a price clears the target.
- **After a target email** that alert is off and the general settings apply to the item again. The "Target price reached" switch turns off all target emails.
- **Products and releases only.** Watched searches don't send emails, and the page says so. Releases came with growth phase 3c.
- **Every product counts once.** Alerts are about the lowest in-stock price and whether any shop has it, not about each shop.
- **One email a day** covers prices. It holds everything that changed since the last one, and an item that was just in a target or stock email waits its own day.
- **Shops that flick in and out of stock** cause at most one of each stock email per item every 3 hours. Prices from a shop that hasn't answered for 6 hours cause none.
- **In stock or pre-order opens** replaced Back in stock as an item's own alert in phase 2b. The general settings keep the two apart, with pre-orders off at first.
- **Count pre-orders too** is a tick box beside an item's target price, off at first. Without it, only stock counts.
- **Back in stock** also covers an item going from pre-order to in stock, and a sold out item a big retailer lists again, worded "check stock".
- **Summaries** go out at 7 am Sydney time. The weekly one needs a week of price history.
- **Send me a test email** goes out after the next price check, at most one an hour. "See what the emails look like" is left out, because a sample would need made-up prices.
- **The Alerts page** has its own heading instead of "Settings", and shares the settings menu.
- **Unsubscribe** in an email works as soon as it opens. Turning emails back on needs a login.

## Watch prompt (phase 2)

Opens only when a logged-out visitor taps Watch or Watch this search. Shows the item, "Log in to watch this", Create free account, I have an account, and "Not now, keep browsing". After signing up or logging in, add the item and return to where they were. Carry only an internal item reference and path, and reject outside addresses.

## Log in, Create account, Reset (phase 2)

- Log in: an emailed link comes first. "Use a password instead" swaps to email, password, show password, stay logged in and forgot password, and keeps the address already typed. Errors never reveal which half was wrong. Google is left for later.
- Create account: display name, email, optional weekly summary, unticked at first. No password: it can be added in Settings, at least 12 characters.
- The link opens "Log in to PokePrice", with "Stay logged in on this device" and a Log in button. If the first page is still open in the same browser, it moves on by itself.
- The waiting item shows above the form when there is one.
- Reset: ask, check your email, choose a new password. Same message whether or not the account exists.
- With nowhere to return to, land on the Dashboard.
- The design says a watchlist saved in this browser is copied over. The current site has none, so leave that line out.

## Dashboard (phase 2)

- Headline is the news, such as "2 items hit your price". With none, the biggest mover.
- Items at target, watchlist with total cost and weekly change, recent alerts (phase 3), trending (later).
- New user: suggested products and a search box.

## Watchlist (phase 2)

- Columns: item, now, last week, change, 30 days, target, date added, actions. Show a dash where history is missing.
- Tabs: All, At my price, Price down, Price up, with counts. Sort by biggest drop, biggest rise, cheapest, name, date added.
- Removing offers Undo. Watched searches sit underneath.
- Phone: each row becomes a card. Empty state in `watchlist-empty`.
- Sold out items stay on the list and say so.

## Settings (phase 2 and 3)

- Profile: display name, email (new address must be confirmed), theme.
- Security: password, two-step login, devices, log out.
- Your data: download watchlist as CSV, delete account.
- Setting a password and deleting the account both check who's asking, with an emailed link or the current password. The link comes first for someone who logged in with one, and the password for someone who used that. Straight after opening a link, neither is asked for.
- Alerts and emails: one main switch, then price drops, price increases, target reached, percentage changes (with amount), back in stock, pre-orders open. Summary off, daily or weekly. How often. Alerts on single items. Send a test email.

## Emails (phase 3)

Screens: `email-target-reached`, `email-weekly-summary`. Light background, one main button, time checked, link to alert settings, one-tap unsubscribe that works without logging in. Real emails need table layout and inline styles; the page here is only a picture of the result.

Rules:
- A target alert sends once, then switches off.
- An alert on one item beats the general setting.
- Several changes at once go in one email. When they're all pre-orders for one release, its name is the heading.
- Price and percentage alerts: at most one email a day unless changed. Target and stock alerts go straight away.
- Nothing is sent to an unconfirmed address.
