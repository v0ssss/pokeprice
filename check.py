"""Reads every shop in stores.json, saves prices for the website and sends Discord alerts.

It only reads public product lists and pages. It never logs in, adds to a cart or buys.
"""
import csv, html, json, os, pathlib, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from urllib.parse import urljoin, urlsplit
import requests
from catalog import RELEASES, SETS, classify, norm

ROOT = pathlib.Path(__file__).parent
SITE = os.environ.get("SITE", "")
CONTACT = os.environ.get("CHECKER_CONTACT", "").strip()  # where a shop can write to us
HEADERS = {"User-Agent": f"PokePrice price checker (+{CONTACT})" if CONTACT else "PokePrice personal checker"}
REFUSED = "asks not to be checked automatically"
# What we know about each shop's permission. It goes in stores.json, and a shop without one is unknown. Only the first two may be read once
# the owner sets PERMITTED_ONLY to on. The evidence and contacts are kept privately, never here.
PERMISSIONS = ("authorised", "permitted", "asked", "prohibited", "unknown")
PERMITTED_ONLY = os.environ.get("PERMITTED_ONLY", "").strip() == "on"
LABEL = {"in": "In stock", "listed": "Listed, check stock", "preorder": "Pre-order"}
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
    env = {k: v for k, v in os.environ.items() if k not in ("HOOK", "FEEDS")}  # reading a shop never needs these. Its own feed's address comes in args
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

def status_of(available, title, tags, set_):
    if not available:
        return "sold"
    if re.search(r"pre-?order", title, re.I):
        return "preorder"
    if set_ in RELEASES:
        return "preorder" if RELEASES[set_] > date.today() else "in"
    # shops often leave old "preorder" tags on, so ignore them for sets that are already out
    return "preorder" if not set_ and re.search(r"pre-?order", tags, re.I) else "in"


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
    c = classify(title)
    if not c or c["kind"] == "accessory" and not available:
        return None
    return {"url": url, "store": store["name"], "title": title, "price": price, "image": image if isinstance(image, str) else "",
            "status": status_of(available, title, tags, c["set"]), **c}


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
            c = classify(title)
            if not price or not c:
                continue
            fresh += 1
            status = "sold" if re.search(r"out of stock|sold out", words, re.I) else "preorder" if re.search(r"pre-?order", words, re.I) or RELEASES.get(c["set"], date.min) > date.today() else "listed"
            items[address] = {"url": address, "store": store["name"], "title": title, "image": "", "status": status,
                              "price": float(price[1].replace(",", "") + "." + (price[2] or "00")), **c}
        if not fresh:
            break
        time.sleep(max(3, store["wait"]))
    if not items:
        raise ValueError("its product list couldn't be read automatically")
    return items


# Other retailers' products are checked one pasted link at a time. If the shop is in stores.json too, its permission comes from there
PAGES = {"ebgames.com.au": {"id": "eb-games", "name": "EB Games"}, "bigw.com.au": {"id": "big-w", "name": "Big W"},
         "kmart.com.au": {"id": "kmart", "name": "Kmart"}, "woolworths.com.au": {"id": "woolworths", "name": "Woolworths"},
         "davidjones.com": {"id": "david-jones", "name": "David Jones"}, "officeworks.com.au": {"id": "officeworks", "name": "Officeworks"},
         "toymate.com.au": {"id": "toymate", "name": "Toymate"}, "jbhifi.com.au": {"id": "jb-hi-fi", "name": "JB Hi-Fi"}}
BLOCKED = {"David Jones"}  # these turn automatic visitors away, so they are left alone
STATES = {"instock": "in", "limitedavailability": "in", "onlineonly": "in", "available": "in", "preorder": "preorder",
          "presale": "preorder", "outofstock": "sold", "soldout": "sold", "oos": "sold", "discontinued": "sold", "backorder": "sold"}


def page_shop(url, shops):
    """The shop a pasted link belongs to, or None if we don't check it."""
    page = PAGES.get(urlsplit(url).netloc.removeprefix("www.")) if url.startswith("https://") else None
    return page and next((s for s in shops if s.get("id") == page["id"]), page)


def state(value):
    return STATES.get(re.sub(r"[^a-z]", "", str(value or "").rsplit("/", 1)[-1].lower()))


def walk(node):
    if isinstance(node, list):
        for n in node:
            yield from walk(n)
    elif isinstance(node, dict):
        if "Product" in str(node.get("@type")):
            yield node
        for n in node.values():
            yield from walk(n)


def read_page(text, url):
    """(title, price, status, image) from the product details a shop publishes for search engines."""
    for block in re.findall(r"<script[^>]*application/ld\+json[^>]*>(.*?)</script>", text, re.S):
        try:
            found = list(walk(json.loads(block, strict=False)))
        except ValueError:
            continue
        for p in found:
            offers = p.get("offers") or []
            for o in offers if isinstance(offers, list) else [offers]:
                spec = o.get("priceSpecification") or {}
                spec = spec[0] if isinstance(spec, list) and spec else spec
                price = o.get("price") or o.get("lowPrice") or (spec.get("price") if isinstance(spec, dict) else None)
                if price and state(o.get("availability")):
                    image = p.get("image") or ""
                    image = image[0] if isinstance(image, list) and image else image
                    image = image.get("url", "") if isinstance(image, dict) else image
                    return html.unescape(p.get("name") or url), float(str(price).replace(",", "")), state(o["availability"]), image or ""
    meta = {}
    for tag in re.findall(r"<meta\b[^>]*>", text):
        a = dict(re.findall(r'([\w:-]+)\s*=\s*"([^"]*)"', tag))
        meta.setdefault((a.get("property") or a.get("name") or a.get("itemprop") or "").lower(), a.get("content", ""))
    price = meta.get("product:price:amount") or meta.get("og:price:amount") or meta.get("price")
    status = state(meta.get("product:availability") or meta.get("og:availability") or meta.get("availability"))
    if price and status:
        return html.unescape(meta.get("og:title") or url), float(price.replace(",", "")), status, meta.get("og:image", "")
    raise ValueError("the page doesn't say whether it's in stock")


def look(url):
    """[title, price, status, image] from one product page, or a short reason why not."""
    try:
        if not asks(url)["ok"]:
            raise ValueError(REFUSED)
        r = get(url)
        r.raise_for_status()
        title, price, status, image = read_page(r.text, url)
        if not 0 < price < 1e6:
            raise ValueError("the page doesn't show a real price")
        return [title[:300], price, status, image if isinstance(image, str) else ""]
    except Exception as e:
        return reason(e)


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


# ---------- watch list and alerts ----------

def plain(url):
    return url.split("?")[0].rstrip("/").replace("://www.", "://")


def matches(w, i):
    term = w["term"]
    if term.startswith("http"):
        return term == i["url"] or "variant=" not in term and plain(term) == plain(i["url"])
    if term.startswith("product:"):
        return bool(i.get("key")) and i["key"] == term[8:]
    title = norm(i["title"] + " " + (i.get("name") or ""))
    return i["kind"] == "sealed" and all(re.search(r"\b" + t, title) for t in re.findall(r"[a-z0-9]+", norm(term)))


def watching(watches, i):
    return any(matches(w, i) and (not w.get("max") or i["price"] <= w["max"]) for w in watches)


def change(old, new):
    """What to tell people about this listing, or None."""
    if new["status"] == "sold":
        return None
    if new["status"] == "listed" and (old is None or old["status"] == "sold"):
        return "Now listed, check stock"
    if old is None:
        return "New listing" if new["status"] == "in" else "New pre-order"
    if old["status"] != new["status"] and new["status"] != "listed":
        return "Back in stock" if new["status"] == "in" else "Pre-orders open"
    if new["price"] < old["price"]:
        return f"Price drop, was ${old['price']:.2f}"
    if new["price"] > old["price"]:
        return f"Price up, was ${old['price']:.2f}"
    return None


def send(hook, text, embeds=()):
    for _ in range(4):
        try:
            r = requests.post(hook, timeout=15, json={"content": text[:1900], "embeds": list(embeds),
                              "allowed_mentions": {"parse": []}})  # an @everyone in a shop's title pings nobody
        except requests.RequestException as e:
            print("Discord:", type(e).__name__)  # never print the address itself
            return False
        if r.status_code == 429:
            time.sleep(float(r.headers.get("Retry-After") or 2) + 0.5)
            continue
        if not r.ok:
            print("Discord said", r.status_code)
        return r.ok
    return False


def send_alerts(hook, alerts):
    first = {"Back in stock": 0, "New listing": 1, "Now listed, check stock": 2, "Pre-orders open": 3, "New pre-order": 3}
    alerts.sort(key=lambda a: (first.get(a[0], 4), a[1]["price"]))
    ok = True
    for n in range(0, min(len(alerts), 30), 10):
        batch = alerts[n:n + 10]
        embeds = [{"title": i["title"][:250], "url": i["url"], "description": f"**{what}**\n${i['price']:.2f} at {i['store']}",
                   "color": 0x127A48 if i["status"] == "in" else 0xE0A100,
                   **({"thumbnail": {"url": i["image"]}} if str(i.get("image")).startswith("https://") else {})} for what, i in batch]
        # the first line is what shows in the phone notification
        what, i = batch[0]
        text = f"**{what}**: {i['name'] or i['title']}, ${i['price']:.2f} at {i['store']}" + (f" (+{len(batch) - 1} more)" if len(batch) > 1 else "")
        ok = send(hook, text, embeds) and ok
        time.sleep(1)
    if len(alerts) > 30:
        send(hook, f"…and {len(alerts) - 30} more changes. See {SITE or 'the site'}")
    return ok


# ---------- one full check ----------

def main():
    hook = os.environ.get("HOOK", "").strip()
    force = os.environ.get("FULL") == "yes"  # "Run workflow" checks everything
    data = read("docs/data.json", {"items": [], "stores": {}})
    history, watches, shops = read("docs/history.json", {}), read("watches.json", []), read("stores.json", [])
    health, now = data.get("stores", {}), int(time.time())
    feeds = dict(line.split(None, 1) for line in os.environ.get("FEEDS", "").splitlines() if len(line.split(None, 1)) == 2)

    # the shops we read, and the ones behind pasted links. The log is public, so it only says how many
    pasted = [page_shop(w["term"], shops) for w in watches]
    everyone = {s["name"]: s for s in [*pasted, *shops] if s and s["name"] not in BLOCKED}.values()
    print(sum(not allowed(s) for s in everyone), "of", len(everyone), "shops", "are" if PERMITTED_ONLY else "would be", "left out, because no permission is recorded")
    if PERMITTED_ONLY:
        shops = [s for s in shops if allowed(s)]
        if not shops:
            raise SystemExit("Stopped: PERMITTED_ONLY is on but no shop has permission recorded, so the site would be empty")
    before = {}
    for i in data["items"]:
        c = classify(i["title"])  # again each time, so better matching rules reach every shop straight away
        if c is None and i.get("page"):
            c = {}
        if c is not None:
            before[i["url"]] = {**i, **c}

    def due(s):
        h = health.get(s["name"], {})
        # about every half hour; very large shops less often, and failing shops back off
        wait = max(s.get("every", 25), 85 if h.get("pages", 0) > 60 else 0) if h.get("ok") else 25 if h.get("last_ok") else 170
        return force or "last_ok" not in h and "error" not in h or now - h.get("at", 0) > wait * 60

    def visit(s):
        said = health.get(s["name"], {}).get("asks")
        fresh = said and not force and now - said["at"] <= 86400  # robots.txt rarely changes, so once a day is enough
        answer, trouble = alone(attempt, {**s, "feed": feeds.get(s.get("id"), "").strip()} if "feed" in s else s, said if fresh else None)
        return s, *(answer or (None, trouble, said))

    items, alerts = {}, []

    def compare(new, baseline):
        for url, i in new.items():
            o = before.get(url)
            i["since"] = o["since"] if o and o.get("since") and o["status"] == i["status"] else (now if not baseline else 0)
            what = None if baseline else change(o, i)
            if what and watching(watches, i):
                alerts.append((what, i))
        items.update(new)

    todo = [s for s in shops if due(s)]
    with ThreadPoolExecutor(24) as pool:  # different shops at once, one gentle request at a time to each
        for s, new, error, said in pool.map(visit, todo):
            name, h = s["name"], health.get(s["name"], {})
            if error:
                health[name] = {**h, "ok": False, "error": error, "at": now, "asks": said}
                print("FAILED", name, "-", error)
            else:
                # the first successful look at a shop sets a starting point, without alerts
                new, pages = new
                compare(new, "last_ok" not in h)
                health[name] = {"ok": True, "at": now, "last_ok": now, "pages": pages, "asks": said}
                print("ok", name, len(new))
    names = {s["name"]: s.get("id", "") for s in shops}
    done = {s["name"] for s in todo if health[s["name"]]["ok"]}
    refused = {n for n in names if health.get(n, {}).get("error") == REFUSED}
    # shops that failed or weren't due keep their last known prices. Ones that ask to be left alone are taken off the site.
    items.update({u: i for u, i in before.items() if i["store"] in names.keys() - done - refused and not i.get("page")})

    links, known = {}, {plain(u) for u in items}
    for w in watches:
        url = w["term"]
        shop = page_shop(url, shops)
        if not shop or plain(url) in known:
            continue
        if PERMITTED_ONLY and not allowed(shop):
            links[url] = f"{shop['name']} isn't checked at the moment"
            continue
        shop = shop["name"]
        if shop in BLOCKED:
            links[url] = f"{shop} blocks automatic checks"
            continue
        page, trouble = alone(look, url)
        if isinstance(page, list):
            title, price, status, image = page
            c = classify(title) or dict(kind="sealed", type="Other", set="", lang="English", key="", name="")
            if status == "in":
                status = status_of(True, title, "", c["set"])
            compare({url: {"url": url, "store": shop, "title": title, "price": price, "image": image, "status": status, "page": True, **c}}, False)
            links[url] = "ok"
        else:
            links[url] = page or trouble
            if url in before:
                items[url] = {**before[url], "stale": True}
        time.sleep(5)

    # cheapest price each product has been in stock for, kept only when it changes
    best = {}
    for i in items.values():
        if i.get("key") and i["status"] == "in":
            best[i["key"]] = min(i["price"], best.get(i["key"], 1e9))
    for key, price in best.items():
        h = history.setdefault(key, [])
        today = date.today().isoformat()
        if h and h[-1][0] == today:
            h[-1][1] = min(price, h[-1][1])
        elif not h or h[-1][1] != price:
            h.append([today, price])
        del h[:-90]

    # tell people a new watch is working, and what's already available
    told = data.get("told", [])
    discord = data.get("discord", "")
    if not hook:
        discord = "missing"
    else:
        lines = []
        for w in watches:
            if w["term"] in told:
                continue
            have = sorted((i for i in items.values() if i["status"] != "sold" and watching([w], i)), key=lambda i: i["price"])
            lines.append(f"👀 **{w['label']}**: " + (f"{LABEL[have[0]['status']].lower()} from ${have[0]['price']:.2f} at {have[0]['store']} <{have[0]['url']}>" if have else "nothing available yet" if links.get(w["term"], "ok") == "ok" else f"can't be tracked, {links[w['term']]}"))
        results = [send(hook, "**Now watching**\n" + "\n".join(lines[n:n + 8])) for n in range(0, len(lines), 8)]
        if all(results):
            told = [w["term"] for w in watches]
        if alerts:
            results.append(send_alerts(hook, alerts))
        if results:
            discord = "ok" if all(results) else "failed"

    out = {"checked": now, "discord": discord, "told": told, "links": links, "sets": list(SETS), "stores": {k: {**v, "id": names[k]} for k, v in health.items() if k in names}}
    body = ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in sorted(items.values(), key=lambda i: i["url"]))
    (ROOT / "docs/data.json").write_text(json.dumps(out, ensure_ascii=False)[:-1] + ', "items": [\n' + body + "\n]}\n", encoding="utf8", errors="replace")
    (ROOT / "docs/history.json").write_text("{" + ",\n".join(f"{json.dumps(k, ensure_ascii=False)}:{json.dumps(v)}" for k, v in sorted(history.items())) + "}\n", encoding="utf8", errors="replace")
    print(len(items), "listings,", len(alerts), "alerts, Discord", discord)


if __name__ == "__main__":
    if len(sys.argv) > 1:  # started by alone(), to do one job and print the answer
        if sys.platform == "linux":  # where GitHub runs this. Other systems don't all have this limit
            import resource
            resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))
        print(json.dumps({"attempt": attempt, "look": look}[sys.argv[1]](*json.load(sys.stdin)), allow_nan=False))
    else:
        main()
