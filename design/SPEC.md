# PokePrice design spec

What each page has, and how it behaves. The look is the owner's second design, built in January 2027. "Coming out soon" on Home is the reference for all of it: deep colours, white words, and each product on a white circle.

## Look

1. **Colour means the kind of product.** There are six kinds, each with a deep colour of its own. It's the same in both themes, always with white words on it.
2. **Tiles for picks, shelves for lists.** A few chosen products go on flat tiles. Any full list of products goes on shelves.
3. **The price is the biggest thing.** A small $, big dollars and raised cents. Cents are left out everywhere on the site when they're .00, so it's $299 and $299.95, and screen readers get the same.
4. **Flat and square.** No rounded corners, shadows, or borders around cards. The white circle behind each product is the one round thing.
5. **Every product sits in the middle of a white circle,** at about the same size as the others. See Photos below.

| Kind | Colour | Types in it |
|---|---|---|
| Booster box | `#3442b4` | Booster Box, Case / multi-buy |
| Elite Trainer Box | `#1d5f8a` | Elite Trainer Box, Pokémon Center ETB |
| Bundle | `#4b2f9e` | Booster Bundle, Build & Battle, Deck |
| Pack | `#7a2fa0` | Booster Pack, Sleeved Pack |
| Blister | `#14573a` | Blister |
| Collection | `#ad2b57` | Collection Box, Ultra / Super Premium, Tin, Mini Tin, Accessories & merch |

| | Dark | Light |
|---|---|---|
| Background | `#101122` | `#f5f6ff` |
| Panel | `#1c2047` | `#ffffff` |
| Lines between rows | `#2c3270` | `#c3caf6` |
| Text | `#ffffff` | `#101122` |
| Quiet text | `#b4bae0` | `#565b86` |
| Accent | `#b1bbfd` | `#4450c4` |
| Main button | `#ffffff` | `#4450c4` |
| Price tag | `#ffffff` | `#101122` |
| Pre-order price tag | `#b1bbfd` | `#4450c4` |
| Price down, in stock | `#6fd695` | `#0e7540` |
| Price up, check stock | `#ffb27a` | `#a8430d` |
| Notes on a listing | `#ffb8d6` | `#a3195b` |

All of them are at the top of `docs/style.css`.

- **Font:** Archivo, with its width axis. Headings are 72% wide and weight 900, prices 66% and 900, and product names 750 at 17 px or more. Body text is 16 px, and nothing is under 13 px. If headings look wide, the width axis isn't loading. It comes from our own address.
- Price down is green with ▼, price up is orange with ▲. Never rely on colour alone.
- Controls are at least 44 px tall.
- **Dates** in lists have the month in three letters, such as 6 Nov 2026. Headings and sentences have it in full.
- **Themes:** Auto, Light and Dark, switched at the foot of every page. Auto is light from 7 am to 7 pm. The choice is saved as `pp-theme`. Light uses the `.light` class.
- The logo was drawn for the design and isn't final.

**Photos**

- Use the shops' own photos of the real product, loaded from the shops. Never copy, edit or keep one.
- Every photo goes on a pure white circle, so its white background can't be seen and its colours are true. Never tint one.
- The product is in the middle of its circle, whatever blank space the shop left around it. A square one is 54% as wide as the circle, and a long one up to 68%. Its corners stay inside.
- On a tile the circle can go past the edges. The product never does, and there's always some space under it.
- A photo that hasn't been measured yet is shown whole, in the middle, at 70% of the circle.
- Some shops' photos have a dark or busy background, or a logo. Another shop's photo of the same product comes first. If there's no other, a dark one fills its whole circle.
- Our own drawing is only for a product no shop has a photo of, or when the photo won't load. Never put a drawing at the top of a page.

**Price per pack**

- The best price divided by the packs inside, to compare products of different sizes. Only for counts in `docs/packs.js`, which come from Pokémon's own pages. Never guess one: without a count, nothing is shown. That leaves out other languages, tins and collections.
- The owner checks the counts first. Until `CHECKED` in that file is `true`, everything about packs stays off: this figure, the sort, the budget tool and the strip on a set's page.

**Shelves**

- Each product has a bay: its photo in a white circle on the kind's colour, the shelf's edge with a price tag hanging from it, then the name, the language if it isn't English, the stock, the shop, the price per pack and "Compare 5 shops". The bookmark in the corner watches it, clear of the product, and turns lilac once it's on. Pressing anywhere else opens the product.
- From 2 to 6 bays across, by width. Plain dark bays fill a short last row, and two rows of them stand in while prices load. Screen readers skip them.
- The shop reads "Best at Target", or "At Target" when only one shop has it.

## Site structure

| Page | Who | Phase |
|---|---|---|
| Home | Everyone | 1 |
| Browse, and a page for each product type | Everyone | 1 |
| Product | Everyone | 1 |
| A page for each set | Everyone | Growth 1 |
| Shops we check, and a page for each shop | Everyone | Growth 3a |
| Release calendar | Everyone | Growth 3c |
| Weekly price report | Everyone | Growth 3e |
| Opening pretend packs | Everyone | January 2027 |
| Log in, Create account, Reset password | Logged out | 2 |
| Dashboard, Watchlist, Settings | Logged in | 2 |
| Alerts and emails | Logged in | 3 |
| Single cards | Not in version one, except in pretend packs | Later |

**Header:** logo, Browse, Releases, Shops, Open packs and Watchlist, a search box, then Log in and Create account. Logged in, a Dashboard link, the bell and the account's letter replace those two, and Watchlist has a count. Home and Browse have their own search, so the header's is hidden there. On phones the four links are a second row, Create account is on Home and in the footer, and the search is on Home and Browse.

**Footer:** the theme switch, links to Browse, the weekly price report, the release calendar, the shops and opening pretend packs, the three newest sets, the account pages, the page about PokePrice, the privacy policy and the terms. Then "Prices don't include postage. Confirm the price and stock on the shop's own page before you pay.", and a line saying the site isn't affiliated with The Pokémon Company or any shop.

"Skip to content" comes first on every page.

## Browse: the most important page

**Search** covers product name, set, type and shop wording. "etb" means "elite trainer box". Filter as people type, after about 150 ms. With Most shops first, products with every word in their own name, set or type come before the ones that only match a shop's wording.

**While someone types** in the search on Home or in the header, the first five products show under it, with a photo, the name, how many shops and the price. Under those is "See all 31 products". They're the same products, in the same order, as the list they lead to. Tab and the arrow keys go through them, and Escape closes them. Browse doesn't need this, because its list changes as people type.

From the top: the heading, seven buttons for the kinds of product, the search and menus, then languages and availability, how many products there are, and the shelves.

- **Kinds:** Everything, then one button for each of the six, with a photo of a real product in a white circle on its colour. The chosen one has its name on white. Choosing one clears a type chosen from the menu, and the other way round.
- On a phone the kinds are in one row that moves sideways, with part of the next one showing. The chosen one is always in view.
- **Language** buttons are always in view: All languages, English, Japanese, Chinese, Korean. Several can be on. On a phone the first says All, so they fit in one row.

| Filter | Options |
|---|---|
| Availability | In stock, Check with shop, Pre-order, Sold out |
| Product type | The 15 types in the data. "Accessories & merch" shows only when chosen |
| Set | Sets in the data, newest first |
| Shop | Every shop, A to Z |
| Highest price | Dollars, above zero. Anything else is left out of the search, and a line under the box says so |

- In stock and Check with shop start on. With none of the four on, any availability counts.
- All of it is on the page at every width, phones too. Nothing is behind a button.
- A set, shop, type or highest price that's in use also shows as a chip that can be tapped off. Clear all filters goes back to how Browse starts, with the search and the sort kept. It only shows when a filter has been changed.
- Search and filters live in the page address.
- On a phone the shelves start below all of this, about 620 px down. Someone who comes with a search starts at the list, and so does someone who presses Search on the keyboard.

**Sort:** Most shops first (default), Just restocked, Cheapest first, Cheapest per pack, Dearest first.

**What the price means:** the best one that fits the filters. In stock beats check with shop, then pre-order, then sold out, and the cheapest wins within each. "Compare 5 shops" counts every shop for that product. With one shop it's "See 1 shop".

Show 48, then a Show more button.

**Nothing in stock:** when someone is looking for stock and nothing that matches has any, pre-orders that match are shown too, with a line that says so. The filters stay as they were. When everything that matches is sold out, it says that and offers to show them.

**Compare** is a window, and fills the screen on phones. It lists every shop, sold out included, in the same order. Each availability has its own heading, such as "In stock, 36 shops, cheapest first", because prices start again from the cheapest in each part. The product page does the same. Mark the first one Cheapest if it's in stock and there is more than one shop. Show the shop's own listing title, since shops word things differently, with any note from it, such as "Pre-owned". Buttons: Buy, Check stock, Pre-order, View. Links open in a new tab. If a shop's last check failed, say its price may be out of date. The list scrolls inside the window, with the product's name above it and the way to the product page below it, both always in view. Closing returns to the same place in the results. Each shop has the bookmark to watch it there, and the flag from "Report a wrong match" below.

**Nothing found:** name the filters in the way and offer Clear all filters. When no product matches the words at all, suggest the nearest name ("Did you mean Charizard?") with a button to search for it, and show six popular products.

**Below the results:** Watch this search (phase 2), then eBay and Facebook Marketplace links that carry the search over.

A type's page and a shop's page are this page with one filter chosen. A set has a page of its own: see "Set pages".

## Home

- **Top:** "Who's got it cheapest today?", the search box, and links to booster boxes, Elite Trainer Boxes, tins and booster bundles. Beside it is today's best deal, with a photo in the middle of a white circle, the price, how far under the typical price it is, and a button to the shop.
- **The deal** is the biggest percentage under the typical price, for something in stock at 10 or more shops. Over 40% is more likely a wrong match, so it doesn't count. Neither does a listing with a note, such as pre-owned or no shrink wrap, one whose title or address says pre-order, or one we couldn't check last time. With no deal it's the product at the most shops, and nothing is said about a saving.
- **Eight tiles:** the newest set's booster box, twice as big, then the kinds of product most shops have in stock, each from a different set.
- **What does your money get?** A slider from $20 to $600, starting at $300. For each kind of product, the English set that gives the most packs for that much, with a block for every pack. If it isn't enough for any, it says what they start at. A price counts when three or more shops have the product, and it isn't over 40% under the middle one.
- **Biggest price drops this week:** the top four, by the same rules as the weekly price report, which it links to. It needs a week of history. Hide it until at least four products qualify.
- **Just in stock:** the last six from `since`, newest first, in stock only.
- **Newest sets:** the six newest with something in stock or on pre-order, each with how many shops have it, then when it came out or comes out. Each opens its set.
- **Coming out soon:** the next four releases, each with the days left, its date and how many shops have pre-orders. Hide it when there are none.
- **Create an account,** for people who aren't logged in.

The top is in the page as sent, before any prices arrive, and it can be used straight away.

## Product

- **The way back:** a bar under the header, from edge to edge, that stays at the top of the screen as the page scrolls. All of it is one link.
  - From Browse it says "Back to 28 products", with the search and filters that were on beside it. With nothing chosen it says "Back to all products".
  - From a page with a name it says that name: "Back to Delta Reign", "Back to Elite Trainer Boxes", "Back to Gameology", "Back to home", "Back to your watchlist".
  - It brings the list back as they left it: filters, sort, how many were showing and how far down they were. The product they came from has an outline and says "Just viewed" until the list changes.
  - Someone who opens another product from "More like this", reloads, or logs in on the way still goes back to the same list.
  - Someone who came from another site or a shared link has no list, so it says "Browse Elite Trainer Boxes, from every set". The page Cloudflare sends says that too, so the bar is always there and nothing moves.
- On wide screens the photo is on the left, in a whole white circle on the kind's colour, with everything else beside it. On phones the photo comes first. After that every width has the same order: the slider, the shops, the alert, price history with second-hand links, then "More like this".
- Name, type, set, language, the best in-stock price and its shop. How far under the typical price it is comes just under the price. Then Buy, Watch and Share.
- **Release date**, if we know it, in the details. Until that day it's under the name too, with the days left.
- **Typical price:** the middle price across the shops with it in stock, each counted once at its cheapest. Only with 5 or more shops.
- Change since last week: only with at least 7 days of history.
- Good-price bar (90-day low to high): only with at least 30 days of history and more than one price. Label it with the real number of days until 90 exist.
- **The slider:** "37 shops at $230 or less", over a bar for each price, taller when more shops charge it. The list under it always shows what it says. It starts just under the typical price, or higher if that shows fewer than five shops. Prices over 1.4 times the typical one would squash the rest, so they aren't drawn, and the far end stands for every price. Hide it with fewer than five prices, or when they're all about the same. A finger that's only scrolling past mustn't move it.
- **The shops:** the first twelve within the limit, then "Show all 37 shops", and "Show 15 dearer shops" for the ones over it. Sold-out shops are folded into "Show 16 sold-out shops", unless nobody has it. It says "listings" instead when a shop has more than one. What someone opened, and where they left the slider, stays when prices refresh and when they come back.
- Each shop has its own title for the listing with a flag beside it, any note from that title, how far under or over the typical price it is, the price, a bookmark and Buy. See "Report a wrong match".
- **Email me when** (phase 3): price reaches, in stock or pre-order opens, price moves by %, any change. Logged-out visitors can fill it in, then make an account to save it.
- **Price history** starts once 14 days are saved. Until then one sentence says when tracking started.
  - The cheapest price is a solid stepped line, since shop prices jump. The typical price is a dashed one in another colour, on days when 5 or more shops had stock. Both stay open on days without stock.
  - Ranges are 30 days, 90 days, 1 year and All. Offer only those the record covers, and start with 90 days, or everything if there's less.
  - Pointing, touching or the arrow keys show one day: the date, the cheapest price and its shop, the typical price, and how many shops had stock. A touch stays until they touch somewhere else, and the page still scrolls from the chart.
  - "Show as table" has the same numbers, newest first, with days that didn't change put together.
  - The first days only have a price, and the note under the chart says so. Never fill in what wasn't saved.
- **More like this:** four in-stock products, two from the same set and two of the same kind from other sets.
- Watched by: phase 2.
- An address that can be shared, and a clear message if the product no longer exists.

## Report a wrong match

- A flag beside each shop's title for a listing, on the product page and in Compare. It's 44 px to press, doesn't make its row taller, and is named for screen readers, such as "Report a wrong match: TITLE, at SHOP". A line under the list on the product page says what the flags are for.
- It opens a small window with the shop's title for the item, the product we have it as, and one question: "What's wrong with it?" The answers are a different product, another language, a different amount, the wrong price or stock, or something else, which needs a note. Choosing the price says that prices change between checks.
- No account is needed, and it says that who sent it isn't kept.
- After sending, a short message says thanks, the flag is filled in, and the window closes to where they were. If it can't be sent, it says why and keeps what they typed.
- With accounts switched off there are no flags, because reports are kept in the same database.

## Share a product

- A Share button beside Buy and Watch, on the product page only. It needs no account, and nothing tells us who shared what.
- Its window shows the picture people will see, then Share link (where the phone or browser has a share window), Copy link, Save picture (Share picture on phones, which can also save it) and Close. Copying closes the window and says "Link copied." A browser that won't copy shows the link, selected.
- **The picture** is 1200 by 630 and looks like a shelf on the site, always in the light theme's colours. The product's name is in white on the colour for its kind, with our logo and the date of the check above it. Under the shelf's edge are the cheapest price on a big tag, who has it, one more line, "Postage not included" and pokeprice.org. A pre-order's tag is blue.
- The extra line says the price may be out of date, or when it comes out, or the typical price if 5 or more shops have it, in that order. If it's sold out everywhere, the tag says so and there's no price.
- A long name uses smaller letters, on up to four lines. Two lines are split as evenly as they can be.
- Name only the shop with the cheapest price, never a dearer one. Say what the price is, never whether to buy.
- Only our own artwork: no shop photos, official art or logos.
- The same words are in the picture's description, for people who can't see it.
- Links to every other page show one picture for the whole site, `docs/share.png`.

## Set pages

- `/set/NAME` starts with up to three photos of real products from the set, each of a different kind, in a white circle on its kind's colour. On the set's own colour are its name, when it came out or comes out, and how many shops have any of it. On phones the photos come first.
- Then the lowest price for a pack in each kind of product, cheapest first, when at least two kinds have a count we know. Each one opens its product.
- The shelves have what can be bought or pre-ordered, or everything if nothing can. "Filter all 42 products" opens Browse with the set chosen and nothing left out.
- Below are Watch this search, second-hand links and three more sets.
- A set that's still to come out has the way to hear when its pre-orders open.

## Shops we check, and shop pages

- `/shops` starts with a bar for each of the ten shops with the most in stock.
- Then every shop with prices, each in a block that opens its page: its letters on a square, its name, and how much it has in stock, to check and on pre-order. The square's colour is how much it has in stock: 100 or more, 20 to 99, fewer than 20, or none.
- The list starts with the most in stock, and can be sorted A to Z or by pre-orders. The search finds a shop by any part of its name, including the ones without prices, and says why those have none.
- Shops without prices have a part of their own below, grouped by a plain reason, such as "Ask not to be checked, so we don't". Never show error codes. Those names go to the shop's own site.
- A shop's page, `/shop/ID`, starts with the same counts, when that shop was last checked, See pre-orders if it has any, and Visit the shop. Choosing one shop in Browse shows the same. Its prices are that shop's own.
- If the last check of a shop failed, both say so, with the time its prices are from.

## Release calendar

- `/releases` starts with a grid for each month that still has something coming, three at most, with weeks that start on a Monday. The day something comes out has a photo of it under the number, and opens its page. A dark square is the day a set's prerelease events start, with a line underneath that says so.
- Then come the releases still to come, the next one first, and "Out now", newest first, with how many shops have each in stock. The dates are Pokémon's own, and each release still to come links to the page its date is from. Never use a leak or a shop's guess. With nothing coming, it says so.
- Each release still to come has a photo in a square that stays one size, the day, its name, which opens its set or product, the days left, and how many shops have pre-orders. Below that are up to six products, the ones most shops have on pre-order first, with their lowest price. The shops with pre-orders are folded away when there are more than three, each opening its own pre-orders. Then come the kinds of product nobody has on pre-order.
- A set's page, and Browse with that set chosen, say when it comes out until it does.
- **Email me when pre-orders open** covers a whole release. It sends an email when a kind of product, such as the booster box, goes on pre-order anywhere, and another for each other kind. If some are open already, the button says "Email me when more open", and those aren't sent again. Cases don't count. Nothing is sent once the release is out.
- One product that already has pre-orders gets the usual Watch button instead.
- What someone asked for is on their watchlist under "Pre-order emails", and with their alerts on single items. Either place can remove it.
- The button needs accounts and alert emails to be on. Without them, the page has everything else.

## Opening pretend packs

A game at `/open`, in the menu as "Open packs". It's the one place with single cards. They aren't in the search, have no pages and can't be watched.

- **On the pegs:** every set's booster pack, newest first, in a row that slides sideways. Pressing one puts a pack on the table.
- **The table** is the set's own colour, with the pack or box on a white circle. On the pegs, the chosen pack stays in full colour with an outline around it. Drag across the top of the pack or press "Tear it open". The cards come out face down, and turn over one at a time or with "Flip them all". A rare one comes up close while everything else goes dark. Once a card is face up, pressing it shows it bigger.
- **Anything we can open:** English products in stock, listed or on pre-order, from a set with cards here. Boxes, blisters and cases have all their packs, which can be opened one at a time or all at once. When we aren't sure how many packs something has, the page says so and asks.
- **The till** has what they're up or down, from the cheapest price today. A receipt lists each card worth something, and its first line says nothing was really bought.
- **A card's price** is the cheapest at the Australian shops we check. If none has it in stock, or only at a price that can't be right, it's what the card sold for in the United States, in Australian dollars. Its close-up says which, and how many shops have it.
- **A card under $1 counts as nothing,** because nobody buys those one at a time. So do sleeves, dice and promo cards. A card with no price yet says so and counts as nothing.
- **Afterwards:** what they'd have made or lost, their best cards, and how many people in 100 would have done worse.
- **Everything you pulled** has every card, with the dearest first, and how much of the set that is.
- **Luck and odds:** how 1,000 people would go with the same product, and the odds of each rarity with who counted them and in how many packs. Always say Pokémon doesn't publish its odds, and say when a number comes from only a few.
- **Real pictures of everything:** the packs are shops' photos, in two designs for each set, and every card has its own picture on the front, including the secret Mews, the reprinted classics and the pattern in Poké Ball and Master Ball foils. A card is blank until its picture can be painted, and waits for it before turning over. Something is only drawn when every place that has its picture is down. The backs of the cards are PokePrice's own design.
- **Cards printed sideways** are turned to fit beside the others, and the right way up when they're pressed.
- **The tear** makes the sound of foil ripping. It follows their finger: drag slowly and it tears slowly, stop and it stops. Then the top snaps off, and the music waits for it. Opening a whole box makes a short rip for each pack.
- **Music** starts once the pack is torn, builds as the cards turn over and ends when they see how they went. It's ours, not Pokémon's. It stops when they leave the page or the tab.
- **"Sound"** on the table turns off the tear and the music together, and that's remembered.
- **"Just for fun"** is a lilac sign in the bottom right corner of the table: "It's all pretend. No real money, packs or cards." On a computer it stays in the corner of the screen while any of the table is showing. At 860px and under it goes the full width, under the buttons and above the receipt. On a short screen it can sit over the receipt until they scroll, but it never covers a button.
- **Never make it look like a shop or a way to win something.** No coins, prizes, streaks or countdowns, and nothing that asks them to come back. The average result is on the page because most people lose.
- **From a product's page,** "Open a pretend one" opens that product here, and the bar at the top of a product leads back.

## Weekly price report

- `/price-report` has the newest one. Each also has an address of its own, such as `/price-report/2027-01-10`, by the Sunday it came out.
- A new one comes out every Sunday, at the first check from 7 am Sydney time. It puts each product's cheapest price in stock next to its cheapest a week before.
- **What counts:** sealed products that 5 or more shops have in stock. Cases don't. Neither does a price over 40% under the typical one, a listing with a note, such as pre-owned, or one we couldn't check last time. Those would win every week.
- **Top:** how many products got cheaper and dearer, by 1% or more, out of how many, and when the prices are from, with "postage not included". Beside it are up to eight of the biggest drops as tiles, each with a photo of the real product, its price, how far it fell and the shop. On phones the tiles come after the words.
- **Dearer this week:** up to eight, with how many shops have each one in stock. Never name a shop here. It says a price can also go up because the cheapest shop sold out.
- Both lists need a change of 5% and $2 or more.
- **What should you pay?** A table each for English booster boxes, Japanese booster boxes, Elite Trainer Boxes, booster bundles and booster packs, with the five products that most shops have. Each row has the cheapest price, the typical one, and how far the typical one moved in the week.
- **How we work it out** gives both dates and what counts. It says these are prices, not advice. Never say what to buy, or what something will be worth.
- **The prices never change after that morning.** In the two lists, a product that costs something else by now says so underneath: "Now $219.00", "Not in stock now" or "No shop lists it now".
- An older report has a button to the newest one. Every report links to the ones before it.
- **Before the first one,** the page says what it will have and the day it comes out, with four popular products as the tiles.
- **Email me this on Sundays** is a button at the top and again at the foot. Someone who isn't logged in does that first, and it's switched on when they arrive. Then the button says "We'll email you on Sundays", and pressing it again switches it off. It needs accounts and alert emails to be on.
- The same choice is a switch in Alerts and emails, off at first, and in the tick box on Create account.
- **The email** has five drops, three rises, how many products moved and a button to the whole report. It goes out from 7 am on the Sunday. If they get a summary of their watchlist that morning, both come in one email, with the summary first.
- **Unsubscribing** from that email stops the report and the weekly summary. Price alerts carry on, and the page says so, with a button that stops everything.

## Watchlist (phase 2)

- **A shelf of their own,** with one bay for each product, however many ways it's watched. The price is the cheapest anywhere for someone watching every shop, or else at the shops they watch. It says who has it, how many shops do, and the change since last week if there is one.
- **A price to wait for** is a field in each bay. It's saved when they leave the field or press Enter, with Undo. Under it is how far there is to go, or "At your price now". Once a target email has gone out, it says so and offers to turn the alert on again.
- **More** opens the other kinds of alert, "Count pre-orders too" and removing the item.
- Single shops they watch as well are under "Also at", each with its own price and alert.
- Tabs: All, All shops, One shop, Target reached, with counts. Sort by biggest drop, biggest rise, cheapest, name, date added.
- One line says what we'd email them about, from their settings.
- Removing offers Undo. Pre-order emails and watched searches sit underneath.
- Sold-out items stay on the list and say so. Something no shop lists any more stays too, without a link.
- With nothing on it, there's a dark shelf and the way to Browse.
- The page's title in the tab is still "Watchlist". Its heading is "Your shelf".

## Phase 2 as built

Accounts are on at pokeprice.org. `docs/config.js` stays empty here, so any other copy of the site has them off. What differs from the sections below:
- **Left for later:** Google login, two-step login and the list of devices (Settings has one button that logs out every other device), watcher counts and Most watched, and the weekly summary tick box, which comes with emails in phase 3. The terms and privacy links came with phase 4.
- **Target price** is set from the watchlist, the product page or the message after adding an item. "At my price" means in stock at the target or less.
- **Changing email** needs both the old and new address to confirm.
- **Email links** open a page with a button, because some email apps open links by themselves and would use them up.
- **Log in, Create account and Reset** keep the site's header and footer.
- **Phones:** the Dashboard opens after logging in and from a link on Home.
- **Watched searches** show how many products match now.

## Phase 3 as built

What differs from the sections below, or wasn't decided there:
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

## Phone notifications

The same alerts as the emails, as pop-ups on a phone or computer. Summaries and the weekly price report stay as emails.
- **Where:** a "Phone notifications" panel in Alerts and emails, under the main email switch. Nothing about them shows anywhere else until someone turns them on.
- **Each device by itself.** The switch is for the phone or computer they're on. Other devices are listed under it, each with a Turn off button.
- **Email and phone are separate.** People can have either or both. With emails off and a phone on, alerts only go to the phone.
- **Wording:** once any device is on, "Email me when" becomes "Notify me when" wherever an alert is set.
- **iPhone and iPad:** Apple only allows them from the home screen, so Safari shows three steps instead of the switch. The home screen app has its own login, and links in emails open in Safari. So in that app the login page asks for the code in the email instead.
- **When they can't work,** the panel says why: blocked in the phone's settings, iOS older than 16.4, or a browser inside another app.
- **The first one** shows as soon as they're turned on, so people see what they look like.
- **One notification for each alert.** For one product, the heading is its name and the line under it is the news, such as "Down to $190.00 at Shop A, was $210.00". Tapping it opens the product. For several, the heading is how many changed, with up to four lines, and it opens the watchlist.
- **Logging out** turns them off on that device. "Log out other devices" and a new password turn off all the others.

## Watch prompt (phase 2)

Opens only when a logged-out visitor taps Watch or Watch this search. Shows the item, "Log in to watch this", Create free account, I have an account, and "Not now, keep browsing". After signing up or logging in, add the item and return to where they were. Carry only an internal item reference and path, and reject outside addresses.

## Log in, Create account, Reset (phase 2)

- Log in: an emailed link comes first. "Use a password instead" swaps to email, password, show password, stay logged in and forgot password, and keeps the address already typed. Errors never reveal which half was wrong. Google is left for later.
- Create account: display name, email, and a tick box for the weekly price report with a summary of their watchlist, unticked at first. No password: it can be added in Settings, at least 12 characters.
- The link opens "Log in to PokePrice", with "Stay logged in on this device" and a Log in button. If the first page is still open in the same browser, it moves on by itself.
- The waiting item shows above the form when there is one.
- Reset: ask, check your email, choose a new password. Same message whether or not the account exists.
- With nowhere to return to, land on the Dashboard.
- The design says a watchlist saved in this browser is copied over. The current site has none, so leave that line out.

## Dashboard (phase 2)

- Headline is the news, such as "2 items hit your price". With none, the biggest mover.
- Items at target, watchlist with total cost and weekly change, recent alerts (phase 3), trending (later).
- New user: suggested products and a search box.

## Settings (phase 2 and 3)

- Profile: display name.
- Security: email (a new address must be confirmed), password, logging out other devices.
- Your data: download watchlist as CSV, delete account.
- Setting a password and deleting the account both check who's asking, with an emailed link or the current password. The link comes first for someone who logged in with one, and the password for someone who used that. Straight after opening a link, neither is asked for.
- Alerts and emails: one main switch, then price drops, price increases, target reached, percentage changes (with amount), back in stock, pre-orders open. Summary off, daily or weekly. How often. The weekly price report. Alerts on single items. Send a test email.

## Emails (phase 3)

Screens: `email-target-reached`, `email-weekly-summary`. Light background, one main button, time checked, link to alert settings, one-tap unsubscribe that works without logging in. Real emails need table layout and inline styles; the page here is only a picture of the result.

Rules:
- A target alert sends once, then switches off.
- An alert on one item beats the general setting.
- Several changes at once go in one email. When they're all pre-orders for one release, its name is the heading.
- Price and percentage alerts: at most one email a day unless changed. Target and stock alerts go straight away.
- Nothing is sent to an unconfirmed address.
