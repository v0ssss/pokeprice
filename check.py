import html, json, re, time
from urllib.parse import urlsplit
import requests
from app import ROOT, SINGLE, fetch, matches, notify

read = lambda f: json.loads((ROOT / f).read_text())
data, watches = read("docs/data.json"), read("watches.json")

for store in read("stores.json"):
    name = store["name"]
    old = {i["url"]: i for i in data["items"] if i["store"] == name}
    try:
        rows = fetch(store)
    except Exception as e:
        data["stores"][name] = {"ok": False, "error": str(e)[:120], "at": time.time()}
        continue
    new = [dict(zip(("url", "store", "title", "price", "status", "image"), r)) for r in rows.values()]
    for i in new:
        if not old or not any(matches(w["term"], i["url"], i["title"]) for w in watches):
            continue
        o, what = old.get(i["url"]), None
        if o is None:
            what = "New listing"
        elif o["status"] != i["status"]:
            what = {"in": "Back in stock", "preorder": "Pre-orders open", "sold": "Sold out"}[i["status"]]
        elif o["price"] != i["price"]:
            what = f"Price changed (was ${o['price']:.2f})"
        if what:
            notify(f"**{what}**: {i['title']} at {name}, ${i['price']:.2f}\n<{i['url']}>")
            time.sleep(1)
    data["items"] = [i for i in data["items"] if i["store"] != name] + new
    data["stores"][name] = {"ok": True, "at": time.time()}

# Big retailers: track individual product pages that are on the watch list
PAGES = {"ebgames.com.au": "EB Games", "bigw.com.au": "Big W", "kmart.com.au": "Kmart",
         "target.com.au": "Target", "woolworths.com.au": "Woolworths",
         "davidjones.com": "David Jones", "officeworks.com.au": "Officeworks", "toymate.com.au": "Toymate", "jbhifi.com.au": "JB Hi-Fi"}
STATES = {"InStock": "in", "LimitedAvailability": "in", "OnlineOnly": "in",
          "PreOrder": "preorder", "OutOfStock": "sold", "SoldOut": "sold"}

def products(node):
    if isinstance(node, list):
        for n in node:
            yield from products(n)
    elif isinstance(node, dict):
        if "Product" in str(node.get("@type")):
            yield node
        yield from products(node.get("@graph", []))

def check_page(url):
    r = requests.get(url, headers={"User-Agent": "PokePrice personal checker"}, timeout=20)
    r.raise_for_status()
    for block in re.findall(r"<script[^>]*application/ld\+json[^>]*>(.*?)</script>", r.text, re.S):
        try:
            found = list(products(json.loads(block)))
        except ValueError:
            continue
        for p in found:
            offers = p.get("offers") or []
            for o in offers if isinstance(offers, list) else [offers]:
                price = o.get("price") or o.get("lowPrice")
                status = STATES.get(str(o.get("availability", "")).rsplit("/", 1)[-1])
                if price and status:
                    image = p.get("image") or ""
                    image = image[0] if isinstance(image, list) else image
                    image = image.get("url", "") if isinstance(image, dict) else image
                    return html.unescape(p.get("name", url)), float(price), status, image
    raise ValueError("no stock info found on the page")

old = {i["url"]: i for i in data["items"] if i["store"] in PAGES.values()}
data["items"] = [i for i in data["items"] if i["store"] not in PAGES.values()]
for name in PAGES.values():
    data["stores"].pop(name, None)

for w in watches:
    url = w["term"]
    name = PAGES.get(urlsplit(url).netloc.removeprefix("www."))
    if not url.startswith("https://") or not name:
        continue
    o = old.get(url)
    try:
        title, price, status, image = check_page(url)
    except Exception as e:
        data["stores"][name] = {"ok": False, "error": str(e)[:120], "at": time.time()}
        if o:
            data["items"].append({**o, "stale": True})
        continue
    data["items"].append({"url": url, "store": name, "title": title, "price": price, "status": status, "image": image})
    data["stores"].setdefault(name, {"ok": True, "at": time.time()})
    if not o or (o["status"], o["price"]) != (status, price):
        label = {"in": "In stock", "preorder": "Pre-order", "sold": "Sold out"}[status]
        notify(f"**{label}**: {title} at {name}, ${price:.2f}\n<{url}>")
        time.sleep(1)
    time.sleep(10)

data["items"] = [i for i in data["items"] if not SINGLE.search(i["title"])]
# forget error messages for shops that have been removed
keep = {s["name"] for s in read("stores.json")} | set(PAGES.values())
data["stores"] = {k: v for k, v in data["stores"].items() if k in keep}
(ROOT / "docs/data.json").write_text(json.dumps(data, indent=0))
