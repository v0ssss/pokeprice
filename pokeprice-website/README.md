# Put PokéPrice online (about 15 minutes, on a computer)

1. On github.com, create a **public** repository called `pokeprice`.
2. Choose "uploading an existing file" and drag in `app.py`, `check.py`, `stores.json`, `watches.json`, `requirements.txt` and the `docs` folder. Commit.
3. Choose Add file > Create new file, name it exactly `.github/workflows/check.yml`, paste in the contents of that file from the zip (the `.github` folder may be hidden on your computer), and commit.
4. Alerts: in Discord, Channel settings > Integrations > Webhooks, create one and copy its URL. In the repo, Settings > Secrets and variables > Actions > New repository secret, named `DISCORD_WEBHOOK`.
5. Actions tab > Check prices > Run workflow. Wait for the green tick.
6. Settings > Pages > Deploy from a branch > `main`, folder `/docs`. Save.
7. Your site: `https://YOUR-USERNAME.github.io/pokeprice/` (give it a few minutes).

## Watch list key (once per phone or computer)
GitHub > your Settings > Developer settings > Fine-grained tokens. Give access to **only** the `pokeprice` repo, with Contents: Read and write. Paste it when the site asks. Treat it like a password.

## Good to know
- Prices are checked about every 30 minutes, sometimes later.
- The repo is public, so anyone who finds it can see your watch list.
- If checks stop after a couple of months, re-enable the workflow in the Actions tab.
