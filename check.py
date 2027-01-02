"""Reads every shop in stores.json and saves the prices for the website.

It only reads public product lists and pages. It never logs in, adds to a cart or buys.
"""
import csv, gzip, html, json, os, pathlib, re, subprocess, sys, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from statistics import median
from urllib.parse import urljoin, urlsplit
import requests
import singles
from catalog import RELEASES, SETS, classify, covers, norm, release

ROOT = pathlib.Path(__file__).parent
CONTACT = os.environ.get("CHECKER_CONTACT", "").strip()  # where a shop can write to us
HEADERS = {"User-Agent": f"PokePrice price checker (+{CONTACT})" if CONTACT else "PokePrice personal checker"}
REFUSED = "asks not to be checked automatically"
# What we know about each shop's permission. It goes in stores.json, and a shop without one is unknown. Only the first two may be read once
# the owner sets PERMITTED_ONLY to on. The evidence and contacts are kept privately, never here.
PERMISSIONS = ("authorised", "permitted", "asked", "prohibited", "unknown")
PERMITTED_ONLY = os.environ.get("PERMITTED_ONLY", "").strip() == "on"
# limits for one shop. The biggest needs about 6 minutes and 0.5 MB of listings
LONGEST, MEMORY, MOST = 15 * 60, 2 ** 30, 5_000_000


def read(name, default):
    p = ROOT / name
    return json.loads(p.read_text(encoding="utf8")) if p.exists() else default


def get(url, **kw):
    r = requests.get(url, headers=HEADERS, timeout=30, **kw)
    if r.status_code == 429:  # asked to slow down: wait once, then leave the shop alone until next time
        time.sleep(min(int(r.headers.get("Retry-After") or 30) if (r.headers.get("Retry-After") or "30").isdigit() else 30, 90))
        r = requests.get(url, headers=HEADERS, timeout=30, **kw)
    return r


def alone(job, *args):
    """Runs job(*args) in a process of its own, which is stopped if it goes over the limits. Anything a shop sends could hang it or use up
    the memory, and this way only that shop misses out. Answers (what the job said, None) or (None, what went wrong)."""
    env = {k: v for k, v in os.environ.items() if k != "FEEDS"}  # one shop never needs the others' feed addresses. Its own comes in args
    try:
        p = subprocess.run([sys.executable, __file__, job.__name__], input=json.dumps(args), capture_output=True, text=True, env=env, timeout=LONGEST)
    except subprocess.TimeoutExpired:
        return None, "took too long to read"
    if p.returncode or len(p.stdout) > MOST:
        return None, "sent something that can't be read"
    return json.loads(p.stdout), None


# ---------- what each shop asks of automatic visitors ----------

def allowed(shop):
    return shop.get("permission") in PERMISSIONS[:2]


def rules(text):
    """The lines of a robots.txt meant for us, as (path, allowed), and how many seconds it asks for between pages."""
    groups, names = {}, set()
    fresh = True  # the next User-agent line starts a new group
    for line in text.splitlines():
        field, _, value = (x.strip() for x in line.split("#")[0].partition(":"))
        field = field.lower()
        if field == "user-agent":
            names = (set() if fresh else names) | {value.lower()} & {"pokeprice", "*"}
            fresh = False
        elif field in ("allow", "disallow", "crawl-delay"):
            fresh = True
            for name in names:
                groups.setdefault(name, []).append((field, value))
    ours = groups.get("pokeprice", groups.get("*", []))
    waits = [float(v) for f, v in ours if f == "crawl-delay" and re.fullmatch(r"\d+(\.\d+)?", v)]
    return [(v, f == "allow") for f, v in ours if f != "crawl-delay" and v], min(max(waits, default=0), 86400)


def lets(lines, url):
    """Whether those lines let us read this address. The longest matching path decides, and "allow" wins a tie."""
    address = "/" + (url.split("/", 3)[3] if url.count("/") > 2 else "")

    def fits(path):  # * stands for anything, and a $ at the end means the address has to stop there
        first, *rest = path.removesuffix("$").split("*")
        if not address.startswith(first):
            return False
        at = len(first)
        for part in rest:  # taking each part at the first place it appears is always right, and quick
            found = address.find(part, at)
            if found < 0:
                return False
            at = found + len(part)
        return not path.endswith("$") or at == len(address) or bool(rest) and address.endswith(rest[-1])

    return max(((len(path), ok) for path, ok in lines if fits(path)), default=(0, True))[1]


def asks(*urls):
    """What a shop's robots.txt says about reading these addresses."""
    r = get("{0.scheme}://{0.netloc}/robots.txt".format(urlsplit(urls[0])))
    if r.status_code >= 500:
        r.raise_for_status()  # it can't tell us right now, so don't guess
    lines, wait = rules(r.text if r.ok else "")
    # nothing on this site is worth holding up every other shop for, so a very long wait counts as a no
    return {"ok": wait <= 60 and all(lets(lines, u) for u in urls), "wait": wait, "at": int(time.time())}


def addresses(store):
    """One of each kind of address we read at a shop."""
    base = store["url"].rstrip("/")
    origin = "{0.scheme}://{0.netloc}".format(urlsplit(base))
    if "link" in store:
        return [store["url"].replace("{page}", str(n)) for n in range(1, store.get("pages", 1) + 1)]
    if store.get("woo"):
        return [origin + "/wp-json/wc/store/v1/products?search=pokemon&per_page=100&page=1"]
    return [origin + "/meta.json", base + "/products.json?limit=250&page=1", origin + "/collections.json?limit=250&page=1",
            origin + "/collections/pokemon-sealed/products.json?limit=250&page=1"]


# ---------- reading shops ----------

def coming(c):
    """Is this still to come out? Goes by the date in Brisbane, because GitHub's computers run on UTC, 10 hours behind."""
    r = release(c)
    return bool(r) and r["date"] > local_day(time.time())


def status_of(available, title, tags, c):
    if not available:
        return "sold"
    if re.search(r"pre-?order", title, re.I) or coming(c):  # until it's out, anything buyable is really a pre-order
        return "preorder"
    # shops often leave old "preorder" tags on, so ignore them for sets, and for anything whose date has passed
    return "preorder" if not c["set"] and not release(c) and re.search(r"pre-?order", tags, re.I) else "in"


def reason(e):
    """A short explanation of a failed check, for the website."""
    code = getattr(getattr(e, "response", None), "status_code", None)
    if code:
        return "blocks automatic checks (403)" if code == 403 else "asked us to slow down (429)" if code == 429 else f"answered with error {code}"
    if isinstance(e, json.JSONDecodeError):
        return "has no public product list"
    if isinstance(e, requests.RequestException):
        return "couldn't be reached"
    if isinstance(e, MemoryError):
        return "sent too much to read"
    return " ".join(str(e).split())[:200] if isinstance(e, ValueError) else type(e).__name__  # one short line, as a shop's own words can be in it


def listing(store, url, title, price, available, tags, image):
    """One tidy listing, or None for single cards, services and other things to leave out."""
    if not isinstance(url, str) or not 0 < price < 1e6:  # also catches "infinity", which would break the website's price file
        return None
    title = html.unescape(title)[:300]
    c = classify(title, url)
    if not c and available and price < TOO_HIGH and "cards" in store:
        try:
            singles.note(store["cards"], title, price, tags)
        except Exception:  # trouble with a single card never costs a shop its sealed products
            pass
    if not c or c["kind"] == "accessory" and not available:
        return None
    return {"url": url, "store": store["name"], "title": title, "price": price, "image": re.sub("^http:", "https:", image) if isinstance(image, str) else "",  # the site only shows photos sent over https
            "status": status_of(available, title, tags, c), **c}


SEALED = re.compile(r"sealed|booster|box|etb|trainer|bundle|tins?\b|blister|collection|pre-?order|deck|new|evolution|japanese|chinese|tcg|trading")


def fetch_shopify(store):
    """Every Pokémon TCG listing in a Shopify shop, using its public product list."""
    base = store["url"].rstrip("/")
    origin = "{0.scheme}://{0.netloc}".format(urlsplit(base))
    items, seen, pages = {}, 0, 0

    def scan(address, everything, most):
        nonlocal seen, pages
        for page in range(1, most + 1):
            r = get(f"{address}/products.json", params={"limit": 250, "page": page})
            if r.status_code == 400 and page > 1:
                return True  # Shopify won't page any deeper
            r.raise_for_status()
            products = r.json()["products"]
            pages += 1
            if not products:
                return False
            seen += len(products)
            for p in products:
                tags = p.get("tags") or ""
                tags = " ".join(tags) if isinstance(tags, list) else tags
                blob = norm(f"{p['title']} {p.get('vendor') or ''} {p.get('product_type') or ''} {tags}")
                if "pokemon" not in blob and not everything:
                    continue
                for v in p["variants"]:
                    title = p["title"] + ("" if v["title"] == "Default Title" else f" ({v['title']})")
                    url = f"{origin}/products/{p['handle']}?variant={v['id']}"
                    image = (v.get("featured_image") or (p.get("images") or [{}])[0]).get("src", "")
                    i = listing(store, url, title, float(v["price"]), v.get("available"), tags, image)
                    if i:
                        items[url] = i
            time.sleep(store["wait"])
        return True

    try:  # shops in other countries list prices in their own money
        currency = get(origin + "/meta.json").json().get("currency", "AUD")
    except (ValueError, AttributeError, requests.RequestException):
        currency = "AUD"
    time.sleep(store["wait"])
    if currency != "AUD":
        raise ValueError(f"prices are in {currency}, not Australian dollars")

    too_big = store.get("sealed") or scan(base, store.get("all"), 100)
    if too_big and "/collections/" not in base:
        # shops with tens of thousands of single cards: read their Pokémon sealed sections instead
        found = []
        for page in range(1, 9):
            r = get(origin + "/collections.json", params={"limit": 250, "page": page})
            batch = r.json().get("collections", []) if r.ok else []
            found += [x["handle"] for x in batch if "pok" in x["handle"] and SEALED.search(x["handle"])
                      and not re.search(r"single|graded|slab|plush|bulk|reverse|holo|common", x["handle"]) and x.get("products_count", 1)]
            if len(batch) < 250:
                break
            time.sleep(store["wait"])
        found.sort(key=lambda h: ("sealed" not in h, len(h)))
        for handle in found[:15]:
            scan(f"{origin}/collections/{handle}", True, 6)
        if store.get("sealed") and not found:
            scan(base, False, 100)
    if not items:
        raise ValueError("no Pokémon products found" if seen else "its product list is empty")
    return items, pages


def fetch_woo(store):
    """Pokémon TCG listings in a WooCommerce shop, using its public store list."""
    origin = "{0.scheme}://{0.netloc}".format(urlsplit(store["url"]))
    items, page = {}, 0
    for page in range(1, 31):
        r = get(origin + "/wp-json/wc/store/v1/products", params={"search": "pokemon", "per_page": 100, "page": page})
        if r.status_code == 400 and page > 1:
            break
        r.raise_for_status()
        products = r.json()
        for p in products:
            money = p["prices"]
            if money.get("currency_code", "AUD") != "AUD":
                raise ValueError(f"prices are in {money['currency_code']}, not Australian dollars")
            price = int(money.get("price") or 0) / 10 ** int(money.get("currency_minor_unit", 2))
            available = p.get("is_in_stock") and p.get("is_purchasable", True)
            tags = " ".join(t.get("name", "") for t in (p.get("tags") or []) + (p.get("categories") or [])) + (" preorder" if p.get("is_on_backorder") else "")
            i = listing(store, p["permalink"], p["name"], price, available, tags, ((p.get("images") or [{}])[0]).get("src"))
            if i:
                items[i["url"]] = i
        if len(products) < 100:
            break
        time.sleep(store["wait"])
    if not items:
        raise ValueError("no Pokémon products found")
    return items, page


FEED = {"title": ("title", "name", "productname", "producttitle"), "url": ("link", "url", "producturl", "productlink"), "price": ("saleprice", "price", "currentprice"),
        "stock": ("availability", "stockstatus", "stock"), "image": ("imagelink", "imageurl", "image"), "currency": ("currency", "currencycode"),
        "about": ("brand", "producttype", "category", "googleproductcategory")}  # the column names feeds use, in small letters without spaces or signs


def fetch_feed(store):
    """Pokémon TCG listings in a product feed that the shop or its affiliate program gave us: a table with commas or tabs between the columns."""
    if not store["feed"]:
        raise ValueError("its feed address isn't set")
    r = get(store["feed"])
    r.raise_for_status()
    text = r.content.decode("utf-8-sig", "replace")
    rows = csv.DictReader(text.splitlines(keepends=True), delimiter="\t" if "\t" in text.split("\n", 1)[0] else ",")
    column = {re.sub(r"^g:|[^a-z]", "", (name or "").lower()): name for name in rows.fieldnames or []}
    for need in ("title", "url", "price"):
        if not any(c in column for c in FEED[need]):
            raise ValueError(f"its feed has no {need} column")
    # only plain links to the shop's own site: ones that earn a commission have to be labelled on the website first
    ours = re.compile(r"https://(www\.)?" + re.escape(urlsplit(store["url"]).netloc.removeprefix("www.")) + r"/\S+")
    items, seen = {}, 0
    for row in rows:
        seen += 1
        cell = {k: next((row[column[c]] for c in names if c in column and row[column[c]]), "") for k, names in FEED.items()}
        money = re.search(r"\d[\d,]*(?:\.\d+)?", cell["price"])
        if "pokemon" not in norm(f"{cell['title']} {cell['about']}") or not cell["title"] or not money or not ours.fullmatch(cell["url"]):
            continue
        unit = re.search(r"\b[A-Z]{3}\b", f"{cell['price']} {cell['currency']}")
        if unit and unit[0] != "AUD":
            raise ValueError(f"prices are in {unit[0]}, not Australian dollars")
        can = state(cell["stock"])
        i = listing(store, cell["url"], cell["title"], float(money[0].replace(",", "")), can != "sold", "preorder" if can == "preorder" else "", cell["image"])
        if i:
            if not can and i["status"] == "in":
                i["status"] = "listed"  # the feed doesn't say whether it can be bought right now
            items[i["url"]] = i
    if not items:
        raise ValueError("no Pokémon products found" if seen else "its product list is empty")
    return items, 1


def fetch(store):
    if "feed" in store:
        return fetch_feed(store)
    if "link" in store:
        return fetch_category(store), store.get("pages", 1)
    if store.get("woo"):
        return fetch_woo(store)
    try:
        return fetch_shopify(store)
    except (requests.HTTPError, json.JSONDecodeError, KeyError) as e:
        code = getattr(getattr(e, "response", None), "status_code", None)
        if code not in (None, 404):  # only a missing list means "maybe it's not a Shopify shop"
            raise
        try:
            if not asks(*addresses({**store, "woo": True}))["ok"]:
                raise ValueError(REFUSED)
            return fetch_woo(store)
        except (requests.HTTPError, ValueError, KeyError, TypeError):
            raise e


def fetch_category(store):
    """Pokémon TCG products on a big retailer's own category page.

    These pages show what's listed and the price, but not whether it can be bought right now,
    so items are "listed" unless the page says pre-order or out of stock.
    """
    items, link = {}, re.compile(store["link"])
    for page in range(1, store.get("pages", 1) + 1):
        url = store["url"].replace("{page}", str(page))
        r = get(url)
        r.raise_for_status()
        text = re.sub(r"<(script|style|noscript)\b.*?</\1>|<!--.*?-->", "", r.text, flags=re.S | re.I)
        found = []  # where each product's card starts
        for m in re.finditer(r"""<a\b[^>]*?href=["']([^"']+)""", text):
            product = link.search(m[1])
            if product and (not found or found[-1][2] != product["slug"]):
                found.append((m.start(), urljoin(url, html.unescape(m[1])).split("?")[0].split("#")[0], product["slug"]))
        fresh = 0
        for n, (start, address, slug) in enumerate(found):
            if address in items or "pok" not in slug:
                continue
            end = found[n + 1][0] if n + 1 < len(found) else len(text)
            words = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", text[start:end])))[:600]
            price = next((m for m in re.finditer(r"\$ ?([\d,]+)(?: ?\. ?(\d\d))?", words)
                          if not re.search(r"(?:was|save|retail|rrp|deposit)\W*$", words[:m.start()], re.I)), None)
            title = re.sub(r"\bpok mon\b", "pokemon", slug.replace("-", " ").strip())
            title = re.sub(r"\b(\w+) s\b", r"\1s", title).title()
            title = re.sub(r"\b(?:Tcg|Upc|Etb|Vmax|Vstar|Gx)\b", lambda m: m[0].upper(), title).replace(" Ex ", " ex ")
            c = classify(title, address)
            if not price or not c:
                continue
            fresh += 1
            status = "sold" if re.search(r"out of stock|sold out", words, re.I) else "preorder" if re.search(r"pre-?order", words, re.I) or coming(c) else "listed"
            items[address] = {"url": address, "store": store["name"], "title": title, "image": "", "status": status,
                              "price": float(price[1].replace(",", "") + "." + (price[2] or "00")), **c}
        if not fresh:
            break
        time.sleep(max(3, store["wait"]))
    if not items:
        raise ValueError("its product list couldn't be read automatically")
    return items


# what a product feed can say about stock
STATES = {"instock": "in", "limitedavailability": "in", "onlineonly": "in", "available": "in", "preorder": "preorder",
          "presale": "preorder", "outofstock": "sold", "soldout": "sold", "oos": "sold", "discontinued": "sold", "backorder": "sold"}


def state(value):
    return STATES.get(re.sub(r"[^a-z]", "", str(value or "").rsplit("/", 1)[-1].lower()))


def attempt(store, said):
    """One try at a whole shop: [[listings, pages] or None, what went wrong, what its robots.txt says]."""
    try:
        if "feed" in store:  # the shop gave us this file to read, so there is nothing to ask first
            return fetch(store), None, None
        if not said:
            said = asks(*addresses(store))
            time.sleep(max(1, said["wait"]) if said["ok"] else 0)
        if not said["ok"]:
            raise ValueError(REFUSED)
        return fetch({**store, "wait": max(1, said["wait"])}), None, said
    except Exception as e:
        return None, reason(e), said


def visit(store, said):
    """attempt(), and the single cards the shop had in stock. They come with everything else it sells, so nothing more is asked of it."""
    cards = {"prices": {}, "missed": []}
    return [*attempt({**store, "cards": cards}, said), cards]


# ---------- the record of every day ----------
# days.json.gz has each product's days: [date, cheapest price, its shop, typical price, shops with stock]. A row is only added when something
# changes, so it holds until the next one. A date on its own means no shop had it in stock. The first rows are [date, price], because that's
# all that was kept until then.

KEEP = 800  # days, a bit over two years


def local_day(now):
    """The date in Brisbane, so a day starts close to midnight for all of Australia. today() in docs/data.js does the same: change both together."""
    return datetime.fromtimestamp(now, timezone(timedelta(hours=10))).date().isoformat()


def typical(prices):
    """The middle price, or None under 5 shops, because that says too little. typical() in docs/data.js does the same: change both together."""
    return int(median(prices) * 100 + .5) / 100 if len(prices) >= 5 else None


def note(days, items, today):
    """Adds today's prices to the record. The cheapest is the day's lowest. The rest is from the last check of the day that found stock."""
    cheapest, shops = {}, {}
    for i in sorted((i for i in items if i.get("key") and i["status"] == "in"), key=lambda i: (i["price"], i["url"])):  # the order the site uses
        cheapest.setdefault(i["key"], i)
        shops.setdefault(i["key"], {}).setdefault(i["store"], i["price"])  # each shop once, at its cheapest
    oldest = (date.fromisoformat(today) - timedelta(days=KEEP)).isoformat()
    for key in days.keys() | cheapest.keys():
        rows, new = days.setdefault(key, []), [today]
        if key in cheapest:
            new += [cheapest[key]["price"], cheapest[key]["store"], typical(shops[key].values()), len(shops[key])]
        if rows and rows[-1][0] == today:
            seen = rows[-1][1:3]
            if seen and len(new) == 1:
                continue  # it sold out during the day
            if seen and seen[0] < new[1]:
                new[1:3] = seen[0], seen[1] if len(seen) > 1 else None
            rows[-1] = new
        elif not rows or rows[-1][1:] != new[1:]:
            rows.append(new)
        while len(rows) > 1 and rows[1][0] <= oldest:
            del rows[0]
        if not any(len(r) > 1 for r in rows):
            del days[key]


def rematch(days, moves):
    """Puts the record right after better matching. `moves` has each product's listings from last time, as (the product it is now, the listing)."""
    for was, listings in moves.items():
        now, home = Counter(key for key, _ in listings if key), was
        if was not in days:
            continue
        if now and was not in now and now.most_common(1)[0][0] not in days:  # the same product under a new key
            home = now.most_common(1)[0][0]
            days[home] = days.pop(was)
        for key, i in listings:
            if key != home and i["status"] == "in":  # it was never this product, so its price comes out
                days[home] = [r for r in days[home] if r[1:2] != [i["price"]] or r[2:3] not in ([], [None], [i["store"]])]
        if not any(len(r) > 1 for r in days[home]):
            del days[home]


def changes(rows):
    """What history.json has: [date, cheapest price], only when it changes, and nothing about days without stock."""
    found = []
    for r in rows:
        if len(r) > 1 and (not found or found[-1][1] != r[1]):
            found.append(r[:2])
    return found[-90:]


# ---------- one full check ----------

TOO_HIGH = 9999  # shops type this in for things they aren't selling


def believable(items):
    """Leaves out anything still for sale at TOO_HIGH or more. A sold-out listing stays, but loses its price (None) if that can't be right:
    TOO_HIGH or more, under $1, or far outside what the other listings of the same product cost."""
    kept, same = {}, {}
    for url, i in items.items():
        if i["price"] is not None and i["price"] >= TOO_HIGH and i["status"] != "sold":
            continue
        if i["price"] is not None and i["status"] == "sold" and not 1 <= i["price"] < TOO_HIGH:
            i = {**i, "price": None}
        kept[url] = i
        if i.get("key") and i["price"] is not None:
            same.setdefault(i["key"], []).append((url, i["price"], i["status"]))
    for listings in same.values():
        if len(listings) < 4:  # too few to say what's normal
            continue
        for url, price, status in listings:
            others = [(p, s) for u, p, s in listings if u != url]
            usual, now = median(p for p, _ in others), max((p for p, s in others if s == "in"), default=0)
            # old stock can go for many times its first price, so a high one is fine if a shop is asking something like it now
            if status == "sold" and (price < usual / 10 or price > max(usual * 5, now * 2)):
                kept[url] = {**kept[url], "price": None}
    return kept


def calendar(items):
    """The dates in releases.json, each with the set or the products it covers, so the website and the alerts don't have to match any titles."""
    listed = [i for i in items if i.get("key")]
    return [r if "set" in r else {**{k: r[k] for k in ("name", "date", "from", "prerelease", "note", "lang") if k in r}, "keys": sorted({i["key"] for i in listed if covers(r, i)})} for r in RELEASES]


def main():
    force = os.environ.get("FULL") == "yes"  # "Run workflow" checks everything
    data = read("docs/data.json", {"items": [], "stores": {}})
    shops, record = read("stores.json", []), ROOT / "docs/days.json.gz"
    if record.exists():
        days = json.loads(gzip.decompress(record.read_bytes()))
    elif data.get("days"):
        raise SystemExit("Stopped: the record of daily prices is missing, and starting again would lose it")
    else:  # the first time
        days = read("docs/history.json", {})
    health, now = data.get("stores", {}), int(time.time())
    feeds = dict(line.split(None, 1) for line in os.environ.get("FEEDS", "").splitlines() if len(line.split(None, 1)) == 2)

    # the log is public, so it only says how many
    print(sum(not allowed(s) for s in shops), "of", len(shops), "shops", "are" if PERMITTED_ONLY else "would be", "left out, because no permission is recorded")
    if PERMITTED_ONLY:
        shops = [s for s in shops if allowed(s)]
        if not shops:
            raise SystemExit("Stopped: PERMITTED_ONLY is on but no shop has permission recorded, so the site would be empty")
    before, moves = {}, {}
    for i in data["items"]:
        c = classify(i["title"], i["url"])  # again each time, so better matching rules reach every shop straight away
        if c is not None:
            before[i["url"]] = {**i, **c}
        if i.get("key"):
            moves.setdefault(i["key"], []).append((c and c["key"], i))
    rematch(days, moves)

    def due(s):
        h = health.get(s["name"], {})
        # about every half hour; very large shops less often, and failing shops back off
        wait = max(s.get("every", 25), 85 if h.get("pages", 0) > 60 else 0) if h.get("ok") else 25 if h.get("last_ok") else 170
        return force or "last_ok" not in h and "error" not in h or now - h.get("at", 0) > wait * 60

    def look(s):
        said = health.get(s["name"], {}).get("asks")
        fresh = said and not force and now - said["at"] <= 86400  # robots.txt rarely changes, so once a day is enough
        answer, trouble = alone(visit, {**s, "feed": feeds.get(s.get("id"), "").strip()} if "feed" in s else s, said if fresh else None)
        return s, *(answer or (None, trouble, said))

    items, cards = {}, read("docs/card-shops.json", {})  # what each shop charges for single cards, for the page that opens pretend packs
    todo = [s for s in shops if due(s)]
    with ThreadPoolExecutor(24) as pool:  # different shops at once, one gentle request at a time to each
        for s, new, error, said, *more in pool.map(look, todo):
            name, h = s["name"], health.get(s["name"], {})
            if error:
                health[name] = {**h, "ok": False, "error": error, "at": now, "asks": said}
                print("FAILED", name, "-", error)
            else:
                new, pages = new
                for url, i in new.items():  # when its status last changed. The first look at a shop is only a starting point
                    o = before.get(url)
                    i["since"] = o["since"] if o and o.get("since") and o["status"] == i["status"] else now if "last_ok" in h else 0
                items.update(new)
                health[name] = {"ok": True, "at": now, "last_ok": now, "pages": pages, "asks": said}
                cards[name] = {"at": now, **(more[0] if more else {"prices": {}, "missed": []})}
                print("ok", name, len(new))
    names = {s["name"]: s.get("id", "") for s in shops}
    done = {s["name"] for s in todo if health[s["name"]]["ok"]}
    refused = {n for n in names if health.get(n, {}).get("error") == REFUSED}
    # shops that failed or weren't due keep their last known prices. Ones that ask to be left alone are taken off the site.
    items.update({u: i for u, i in before.items() if i["store"] in names.keys() - done - refused})

    # like the rest, a shop that couldn't be read keeps its last prices, but only for a few days, and ones that ask to be left alone go
    cards = {n: c for n, c in sorted(cards.items()) if n in names.keys() - refused and now - c["at"] < 3 * 86400 and (c["prices"] or c["missed"])}
    (ROOT / "docs/card-shops.json").write_text(json.dumps(cards, separators=(",", ":")), encoding="utf8")

    items = believable(items)

    today = local_day(now)
    note(days, items.values(), today)

    out = {"checked": now, "days": data.get("days") or today, "sets": list(SETS), "releases": calendar(items.values()), "stores": {k: {**v, "id": names[k]} for k, v in health.items() if k in names}}
    body = ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in sorted(items.values(), key=lambda i: i["url"]))
    (ROOT / "docs/data.json").write_text(json.dumps(out, ensure_ascii=False)[:-1] + ', "items": [\n' + body + "\n]}\n", encoding="utf8", errors="replace")
    listed = lambda rows: "{" + ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:{json.dumps(v, ensure_ascii=False)}" for k, v in sorted(rows.items())) + "}\n"
    record.write_bytes(gzip.compress(listed(days).encode("utf8", "replace"), mtime=0))
    (ROOT / "docs/history.json").write_text(listed({k: h for k, rows in days.items() if (h := changes(rows))}), encoding="utf8", errors="replace")
    print(len(items), "listings, and single cards at", sum(bool(c["prices"]) for c in cards.values()), "shops")


if __name__ == "__main__":
    if len(sys.argv) > 1:  # started by alone(), to do one job and print the answer
        if sys.platform == "linux":  # where GitHub runs this. Other systems don't all have this limit
            import resource
            resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))
        print(json.dumps({"visit": visit}[sys.argv[1]](*json.load(sys.stdin)), allow_nan=False))
    else:
        main()
