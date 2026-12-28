import json, pathlib, re, sqlite3, threading, time, unicodedata
from urllib.parse import urlsplit
import requests
from flask import Flask, jsonify, request

ROOT = pathlib.Path(__file__).parent
EVERY = 15 * 60  # seconds between checks
app = Flask(__name__, static_folder="static")
lock = threading.Lock()
# single and graded cards: card numbers, grading scores, condition codes
SINGLE = re.compile(r"\b[a-z]{0,3}\d{1,3}/[a-z]{0,3}\d{1,3}\b|\b(psa|bgs|cgc) ?\d|\((nm|lp|mp|hp|dmg)\)|near mint", re.I)
health = {}

def db():
    c = sqlite3.connect(ROOT / "prices.db", timeout=30)
    c.row_factory = sqlite3.Row
    c.execute("CREATE TABLE IF NOT EXISTS items(url TEXT PRIMARY KEY, store, title, price REAL, status)")
    c.execute("CREATE TABLE IF NOT EXISTS watches(term TEXT PRIMARY KEY, label)")
    return c

def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\betb\b", "elite trainer box", s)

def matches(term, url, title):
    if term.startswith("http"):
        return term == url
    return all(re.search(r"\b" + w, norm(title)) for w in re.findall(r"[a-z0-9]+", norm(term)))

def notify(text):
    hook = ROOT / "webhook.txt"
    if not hook.exists():
        return
    try:
        requests.post(hook.read_text().strip(), json={"content": text[:1900]}, timeout=10).raise_for_status()
    except requests.RequestException as e:
        print("Alert failed:", type(e).__name__)

def fetch(store):
    base = store["url"].rstrip("/")
    origin = "{0.scheme}://{0.netloc}".format(urlsplit(base))
    rows = {}
    for page in range(1, 101):
        r = requests.get(f"{base}/products.json", params={"limit": 250, "page": page},
                         headers={"User-Agent": "PokePrice personal checker"}, timeout=20)
        r.raise_for_status()
        products = r.json()["products"]
        if not products:
            break
        for p in products:
            tags = p.get("tags") or ""
            tags = " ".join(tags) if isinstance(tags, list) else tags
            blob = norm(f"{p['title']} {p.get('vendor', '')} {p.get('product_type', '')} {tags}")
            if "pokemon" not in blob:
                continue
            for v in p["variants"]:
                title = p["title"] + ("" if v["title"] == "Default Title" else f" ({v['title']})")
                if SINGLE.search(title):
                    continue
                url = f"{origin}/products/{p['handle']}?variant={v['id']}"
                status = "sold" if not v.get("available") else "preorder" if re.search(r"pre-?order", blob) else "in"
                image = (v.get("featured_image") or (p.get("images") or [{}])[0]).get("src", "")
                rows[url] = (url, store["name"], title, float(v["price"]), status, image)
        time.sleep(1)
    if not rows:
        raise ValueError("no Pokemon products returned")
    return rows

def sync():
    if not lock.acquire(blocking=False):
        return
    try:
        for store in json.loads((ROOT / "stores.json").read_text()):
            name = store["name"]
            try:
                rows = fetch(store)
            except Exception as e:
                health[name] = {"ok": False, "error": str(e)[:120], "at": time.time()}
                continue
            c = db()
            old = {r["url"]: r for r in c.execute("SELECT * FROM items WHERE store=?", (name,))}
            watches = [w["term"] for w in c.execute("SELECT term FROM watches")]
            alerts = []
            for url, (_, _, title, price, status, _) in rows.items():
                if not old or not any(matches(t, url, title) for t in watches):
                    continue
                o = old.get(url)
                what = None
                if o is None:
                    what = "New listing"
                elif o["status"] != status:
                    what = {"in": "Back in stock", "preorder": "Pre-orders open", "sold": "Sold out"}[status]
                elif o["price"] != price:
                    what = f"Price {'drop' if price < o['price'] else 'rise'} (was ${o['price']:.2f})"
                if what:
                    alerts.append(f"**{what}**: {title} at {name}, ${price:.2f}\n<{url}>")
            with c:
                c.execute("DELETE FROM items WHERE store=?", (name,))
                c.executemany("INSERT OR REPLACE INTO items VALUES(?,?,?,?,?)", [r[:5] for r in rows.values()])
            c.close()
            health[name] = {"ok": True, "at": time.time()}
            for a in alerts:
                notify(a)
                time.sleep(1)
    finally:
        lock.release()

def loop():
    while True:
        sync()
        time.sleep(EVERY)

@app.get("/")
def home():
    return app.send_static_file("index.html")

@app.get("/api/data")
def data():
    c = db()
    return jsonify(items=[dict(r) for r in c.execute("SELECT * FROM items")],
                   watches=[dict(r) for r in c.execute("SELECT * FROM watches")],
                   stores=health, busy=lock.locked())

@app.post("/api/watch")
def watch():
    d = request.get_json()
    term = d["term"].strip()
    if term:
        with db() as c:
            if d.get("remove"):
                c.execute("DELETE FROM watches WHERE term=?", (term,))
            else:
                c.execute("INSERT OR REPLACE INTO watches VALUES(?,?)", (term, d.get("label") or term))
                notify(f"Now watching: {d.get('label') or term}")
    return jsonify(ok=True)

@app.post("/api/refresh")
def refresh():
    request.get_json()
    threading.Thread(target=sync, daemon=True).start()
    return jsonify(ok=True)

if __name__ == "__main__":
    threading.Thread(target=loop, daemon=True).start()
    app.run(host="0.0.0.0", port=5000)
