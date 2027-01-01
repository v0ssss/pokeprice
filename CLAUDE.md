# PokePrice: rules for Claude Code

PokePrice compares sealed Pokémon TCG prices and stock across Australian shops. It is being redesigned and opened to the public.

Read `design/SPEC.md` and `design/ARCHITECTURE.md` first. The live site, https://pokeprice.org, shows how the screens look.

## Never break these
1. **One result per product.** Never one result per shop. Every shop's listing sits inside the product, and **Compare** opens them side by side.
2. **All filters stay and work on phones**: language (always visible), availability, product type, set, shop, highest price, and the four sort options.
3. **Searching, filtering, comparing and opening products need no account.** Ask for an account only when someone taps Watch or saves an alert.
4. **Sealed products only** in version one. No single cards.
5. **No invented data.** Never ship the sample prices, watcher counts or history from the design. If real data doesn't exist yet, hide that part or show its empty state.

## Safety
- This repository is public. Never commit keys, webhooks, tokens or personal data, and never print them in logs.
- Two working branches: `redesign` for how the site looks (layout, colours, wording on screen), `development` for everything else, such as new features, emails, the database and price checks. Don't push to `main`, change repository settings, or touch the `data` branch until the owner says so. `main` is the live site.
- `docs/` is the live website folder. Design files stay in `design/`.
- Don't raise how often shops are checked, and don't work around a shop that blocks checks.
- Escape shop titles: build elements with `textContent`, never `innerHTML`.

## Working style
- One phase at a time. Stop at the end of each phase, say how to view it, and wait for approval.
- At the end of each phase, update `README.md`. Describe only features that are live.
- Australian English, plain wording, prices as `$1,234.50`.
- Every control at least 44 px tall. Check at 390, 768 and 1280 px wide, in light and dark.
- Preview: `python3 preview.py --simple` (`python` on Windows), then open http://localhost:8000, or port 8000 from the Ports tab in a codespace. Leave out `--simple` to try accounts too, which needs Docker.
