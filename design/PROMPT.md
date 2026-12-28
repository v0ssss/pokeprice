# Start here: build the PokePrice redesign

You are taking over PokePrice in this repository. The design is finished and the owner has picked its direction. Your job is to build it in phases, starting with phase 1 only.

## What has happened so far

1. **The current site was built and is live.** A Python checker runs in GitHub Actions, reads about 120 Australian shops, and saves prices to the `data` branch. A single page, `docs/index.html`, shows them on GitHub Pages. Discord alerts go to one shared watch list.
2. **A full redesign was made** for desktop and phone, in light and dark. Nothing from it has been built yet.
3. **The owner reviewed it and asked for changes**, all now in the design:
   - Anyone can search without an account. Tapping Watch prompts them to sign up or log in, and the item is saved for them afterwards.
   - An early version hid the filters on phones and made results look like separate shop listings. **The owner rejected that.** One result per product, a Compare button and every filter are core features.
4. **Decisions made:** the site will be public, version one covers sealed products only, and accounts plus email alerts come after the new design. The spare-PC home server idea was dropped.

## Files

| File | Use |
|---|---|
| `CLAUDE.md` | Rules that always apply |
| `README.md` | Public introduction to the project, describing the site as it is today |
| `design/SPEC.md` | Every page: contents, behaviour, states |
| `design/ARCHITECTURE.md` | Current code, real data, target backend, database draft, risks |
| `design/screenshots/desktop`, `design/screenshots/phone` | What each screen should look like |
| `design/pages/*.html` | The same screens as plain HTML. Use their markup and `pokeprice.css` as the base |
| `design/source/` | Original prototype source. `Browse.dc.html` holds the filter, sort and Compare logic. Don't ship these files: they need a separate tool to run |
| `design/ORIGINAL-BRIEF.md` | The owner's first brief, for background only. `SPEC.md` wins where they differ |

## Before you write code

1. Read the files above, then `docs/index.html`, `check.py`, `catalog.py` and `.github/workflows/check.yml`.
2. Look at the screenshots, phone ones included.
3. Run `git status` and `git log --oneline -5`. Later updates (an admin page, visit counts) were prepared in another chat and weren't on `main` when this was written. If you find any of that work here, keep it and ask about it.
4. Work on the `redesign` branch. Create it if it doesn't exist.
5. Reply with a short plan for phase 1 and any question that blocks you. Wait for a yes.

## Phase 1: new design on the current data

Keep it a static site with plain HTML, CSS and JavaScript, no framework and no build step. If you think that's wrong, say why before changing it.

Build:
- Shared styles, header, footer and phone tab bar
- Homepage
- Browse, with working search, all filters, sorting, Compare and "show more"
- Product page, with shops, price history and second-hand search links
- Auto, light and dark themes

Rules for this phase:
- Reuse the working logic in `docs/index.html`: `norm`, `group`, `matches`, `picture`, the shareable filter link, and loading from the `data` branch.
- Remove the feature that asks for a GitHub key and stores it in the browser. A public site must not have it. Delete any saved `pp-key` when the page loads. `watches.json` and its Discord alerts keep running; the owner edits that file directly for now.
- Accounts don't exist yet, so leave out Log in, Create account, Watch, alerts, dashboard and settings. Don't show buttons that do nothing.
- Price history began on 28 December 2026. Show the chart and the good-price bar only when there is enough history (see `SPEC.md`).

Done when:
- [ ] Searching "etb" finds Elite Trainer Boxes, with one result per product
- [ ] Each filter works alone and together, on desktop and at 390 px
- [ ] Choosing Japanese shows only Japanese products
- [ ] Compare lists every shop, in stock first and then cheapest, with working links
- [ ] Filters survive a refresh and can be shared as a link
- [ ] Keyboard works throughout, and Compare closes with Escape and returns focus
- [ ] No sideways scrolling at 390 px and no errors in the console
- [ ] No sample data, and the live site is unchanged
- [ ] `README.md` is updated for the new design

Show the owner how to preview it, then stop.

## Later phases, each needs a yes first

2. **Accounts and watchlists:** hosting, sign up, log in, password reset, the Watch prompt, watchlist, dashboard, settings.
3. **Email alerts:** alert settings, target prices, percentage changes, stock alerts, daily or weekly summary, unsubscribe.
4. **Public launch:** domain, privacy policy, terms, shop permissions, a test group of 10 to 20 people, then everyone.

`ARCHITECTURE.md` covers how. The owner creates every outside account and enters every key. Never ask for a key in chat.
