"""Tests for how the price checker treats shops. Nothing here touches the internet: python3 test_check.py"""
import json, os, pathlib, tempfile, threading, time, unittest
from urllib.parse import urlsplit
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock
import requests
import check


class Rules(unittest.TestCase):
    def test_longest_match_wins(self):
        for lines, url, want in [
            ([("/", False)], "https://a.au", False), ([("/a", False), ("/a/b", True)], "https://a.au/a/b/c", True),
            ([("/*?", False)], "https://a.au/x", True), ([("/*?", False)], "https://a.au/x?y=1", False),
            ([("/x$", False)], "https://a.au/x", False), ([("/x$", False)], "https://a.au/xy", True), ([("/p", False), ("/p", True)], "https://a.au/p", True),
            ([("/a*b*c", False)], "https://a.au/a1b2c3", False), ([("/a*b*c", False)], "https://a.au/a1c2b3", True),
            ([("/*b$", False)], "https://a.au/b/ab", False), ([("/*b$", False)], "https://a.au/b/a", True), ([("/a*a$", False)], "https://a.au/a", True), ([("/a*$", False)], "https://a.au/ab", False),
        ]:
            self.assertEqual(check.lets(lines, url), want, (lines, url))

    def test_reads_only_our_lines(self):
        self.assertEqual(check.rules("User-agent: a\nUser-agent: *\nDisallow: /x # why\nCrawl-delay: 5\n\nUser-agent: b\nDisallow: /"), ([("/x", False)], 5))
        self.assertEqual(check.rules("User-agent: *\nDisallow: /\nUser-agent: PokePrice\nDisallow:"), ([], 0))
        self.assertEqual(check.rules("<html>Not a rules file</html>"), ([], 0))
        self.assertEqual(check.rules("User-agent: *\nCrawl-delay: " + "9" * 400)[1], 86400)  # "infinity" can't go in the price file

    def test_a_nasty_file_is_still_quick(self):
        began = time.time()
        self.assertTrue(check.lets([("/" + "*a" * 100000 + "b", False)], "https://a.au/" + "a" * 200))
        check.rules("User-agent: a\n" * 50000 + "Disallow: /\n" * 50000)
        self.assertLess(time.time() - began, 2)


    def test_a_shops_words_stay_on_one_line_of_the_log(self):
        self.assertEqual(check.reason(ValueError("prices are in X\n::error::hi")), "prices are in X ::error::hi")


class ShopList(unittest.TestCase):
    """The real stores.json, so a slip in it is caught before it goes live."""
    shops = json.loads((pathlib.Path(__file__).parent / "stores.json").read_text(encoding="utf8"))

    def test_every_shop_has_its_own_id(self):
        for s in self.shops:
            self.assertRegex(s.get("id", ""), r"^[a-z0-9]+(-[a-z0-9]+)*$", s["name"])
        for part in ("id", "name"):
            self.assertEqual(len({s[part] for s in self.shops}), len(self.shops), part)

    def test_pasted_links_use_the_same_ids(self):
        names = {s["id"]: s["name"] for s in self.shops}
        for page in check.PAGES.values():
            self.assertEqual(names.get(page["id"], page["name"]), page["name"])
            self.assertEqual(page["id"] in names, page["name"] in names.values())

    def test_permissions_are_spelt_right(self):
        for s in [*self.shops, *check.PAGES.values()]:
            self.assertIn(s.get("permission", "unknown"), check.PERMISSIONS, s["name"])
        self.assertEqual([p for p in (*check.PERMISSIONS, None, "Permitted ") if check.allowed({"permission": p})], ["authorised", "permitted"])
        self.assertFalse(check.allowed({}))

    def test_shops_the_owner_took_out_stay_out(self):
        read = {urlsplit(s["url"]).netloc.removeprefix("www.") for s in self.shops} | set(check.PAGES)
        self.assertFalse(read & {"kollecter.com.au", "toysrus.com.au", "target.com.au"})


class Feed(unittest.TestCase):
    """A product feed instead of reading a shop's pages. The rows here are made up."""
    store = {"id": "toy-shop", "name": "Toy Shop", "url": "https://www.toys.au", "feed": "https://feeds.test/?key=private", "wait": 1}

    def read(self, text, status=200):
        r = requests.Response()
        r.status_code, r._content = status, text if isinstance(text, bytes) else text.encode()
        with mock.patch.object(check, "get", return_value=r):
            return check.attempt(self.store, None)

    def test_reads_a_feed(self):
        (items, pages), error, said = self.read(b"\xef\xbb\xbf" + """Title,Link,Price,Sale Price,Availability,Image Link,Brand
"Pok\u00e9mon TCG 151 Booster Bundle, 6 packs",https://www.toys.au/p/1,"1,059.95 AUD",,in stock,https://www.toys.au/1.jpg,Nintendo
151 Elite Trainer Box,https://toys.au/p/2,99.00,89.50,out of stock,,Pokemon
Pokemon 151 Booster Box,https://www.toys.au/p/3,$299,,ask us,,
Teddy bear,https://www.toys.au/p/4,20,,in stock,,Bears
Pokemon 151 Tin,https://track.test/?to=toys.au,30,,in stock,,
Pokemon 151 Mini Tin,javascript:alert(1),30,,in stock,,
Pokemon 151 Mini Tin,https://[broken,30,,in stock,,
Pokemon 151 Mini Tin,https://www.toys.au.fake.test/p/6,30,,in stock,,
Pokemon 151 Mini Tin,https://www.toys.au@fake.test/p/7,30,,in stock,,
Pokemon 151 Booster Pack,https://www.toys.au/p/5,call us,,in stock,,
Pokemon 151 Blister
""".encode())
        self.assertEqual((pages, error, said), (1, None, None))
        self.assertEqual({u[-1]: (i["price"], i["status"]) for u, i in items.items()}, {"1": (1059.95, "in"), "2": (89.5, "sold"), "3": (299.0, "listed")})
        self.assertEqual({i["store"] for i in items.values()}, {"Toy Shop"})

    def test_reads_tabs_and_googles_names(self):
        (items, _), _, _ = self.read("g:title\tg:link\tg:price\tg:availability\nPokemon 151 Booster Box\thttps://toys.au/p/1\t299.00 AUD\tpreorder\n")
        self.assertEqual(len(items), 1)

    def test_says_what_is_wrong(self):
        for text, want in [("a,b\n1,2\n", "no title column"), ("title,link\n", "no price column"), ("", "no title column"), ("title,link,price\n", "list is empty"),
                           ("title,link,price\nPokemon 151 Tin,https://toys.au/1,30 GBP\n", "prices are in GBP"), ("title,link,price\nTeddy,https://toys.au/1,30\n", "no Pok")]:
            found, error, _ = self.read(text)
            self.assertIsNone(found)
            self.assertIn(want, error)

    def test_the_address_stays_private(self):
        for trouble in (requests.ConnectionError(self.store["feed"]), requests.exceptions.MissingSchema(self.store["feed"])):
            with mock.patch.object(check, "get", side_effect=trouble):
                self.assertNotIn("private", check.attempt(self.store, None)[1])
        self.assertNotIn("private", self.read("", 403)[1])
        with mock.patch.dict(os.environ, {"FEEDS": "toy-shop " + self.store["feed"], "HOOK": "x"}), mock.patch.object(check.subprocess, "run") as run:
            run.return_value.returncode, run.return_value.stdout = 0, "[]"
            check.alone(check.attempt, self.store, None)
        self.assertFalse({"FEEDS", "HOOK"} & set(run.call_args.kwargs["env"]))
        self.assertNotIn("private", str(run.call_args.args))  # other programs can see these


class Discord(unittest.TestCase):
    def test_a_title_pings_nobody(self):
        with mock.patch.object(check.requests, "post") as post:
            check.send("hook", "@everyone")
        self.assertEqual(post.call_args.kwargs["json"]["allowed_mentions"], {"parse": []})


class WholeCheck(unittest.TestCase):
    """One run of the checker against pretend shops, then another."""

    def setUp(self):
        self.root = pathlib.Path(tempfile.mkdtemp())
        (self.root / "docs").mkdir()
        self.shops = {"open.au": "User-agent: *\nDisallow: /cart", "slow.au": "User-agent: *\nCrawl-delay: 7", "shut.au": "User-agent: *\nDisallow: /", "broken.au": 503}
        self.save("stores.json", [{"id": h.replace(".", "-"), "name": h, "url": f"https://{h}"} for h in self.shops])
        old = {"status": "in", "title": "Pokemon 151 Booster Bundle", "price": 50.0, "image": "", "since": 1}
        self.save("docs/data.json", {"items": [{**old, "store": h, "url": f"https://{h}/products/old?variant=1"} for h in self.shops],
                                     "stores": {h: {"ok": True, "at": 1, "last_ok": 1, "pages": 1} for h in self.shops}})
        self.asked, self.slept = [], []

    def save(self, name, data):
        (self.root / name).write_text(json.dumps(data), encoding="utf8")

    def get(self, url, **more):
        self.asked.append(url)
        host, path = url.split("/", 3)[2:]
        r = requests.Response()
        r.status_code, said = 200, self.shops[host]
        if path == "robots.txt":
            body = said if isinstance(said, str) else ""
            r.status_code = said if isinstance(said, int) else 200
        elif path == "meta.json":
            body = '{"currency": "AUD"}'
        else:
            page = more["params"]["page"]
            body = json.dumps({"products": [{"title": "Pokemon 151 Elite Trainer Box", "handle": "etb", "variants": [{"id": 1, "title": "Default Title", "price": "89.95", "available": True}]}] if page == 1 else []})
        r._content = body.encode()
        return r

    def run_once(self, **settings):
        self.asked.clear()
        self.slept.clear()
        with mock.patch.multiple(check, ROOT=self.root, get=self.get, alone=lambda job, *args: (job(*args), None), **settings), mock.patch.object(check.time, "sleep", self.slept.append), mock.patch("builtins.print") as said:
            try:
                check.main()
            finally:
                self.log = "\n".join(" ".join(map(str, c.args)) for c in said.call_args_list)
        return json.loads((self.root / "docs/data.json").read_text(encoding="utf8"))

    def allow(self, **permissions):
        self.save("stores.json", [{"id": h[:-3], "name": h, "url": f"https://{h}", **({"permission": permissions[h[:-3]]} if h[:-3] in permissions else {})} for h in self.shops])
        self.save("watches.json", [{"term": "https://www.kmart.com.au/product/pokemon-151-tin", "label": "Tin"}])

    def test_the_permission_switch(self):
        self.allow(open="permitted", slow="asked", broken="authorised")
        data = self.run_once()
        self.assertIn("3 of 5 shops would be left out", self.log)  # slow, shut and the pasted link's shop
        self.assertEqual({n: s["id"] for n, s in data["stores"].items()}, {h: h[:-3] for h in self.shops})
        self.assertTrue([u for u in self.asked if "slow.au" in u] and [u for u in self.asked if "kmart" in u])  # off: everything is read as before

        for h in data["stores"].values():
            h["at"] = 1  # everything is due again
        self.save("docs/data.json", data)
        data = self.run_once(PERMITTED_ONLY=True)
        self.assertIn("3 of 5 shops are left out", self.log)
        self.assertEqual({urlsplit(u).netloc for u in self.asked}, {"open.au", "broken.au"})  # not even robots.txt anywhere else
        self.assertEqual({i["store"] for i in data["items"]}, {"open.au", "broken.au"})
        self.assertEqual(set(data["stores"]), {"open.au", "broken.au"})

    def test_the_switch_never_empties_the_site(self):
        self.allow(open="asked")
        before = (self.root / "docs/data.json").read_bytes()
        with self.assertRaises(SystemExit):
            self.run_once(PERMITTED_ONLY=True)
        self.assertEqual((self.asked, (self.root / "docs/data.json").read_bytes()), ([], before))

    def test_a_feed_address_goes_only_to_its_shop(self):
        self.save("stores.json", [{"id": "open", "name": "open.au", "url": "https://open.au"}, {"id": "fed", "name": "Fed", "url": "https://fed.au", "feed": True}, {"id": "lost", "name": "Lost", "url": "https://lost.au", "feed": True}])
        given = {}

        def alone(job, store, said):
            given[store["name"]] = store.get("feed")
            return [None, "nothing", None], None
        with mock.patch.dict(os.environ, {"FEEDS": "fed  https://feeds.test/?key=private \n\nbad line here\nopen"}):
            with mock.patch.multiple(check, ROOT=self.root, alone=alone), mock.patch("builtins.print") as said:
                check.main()
        self.assertEqual(given, {"open.au": None, "Fed": "https://feeds.test/?key=private", "Lost": ""})
        self.assertNotIn("private", str(said.call_args_list) + (self.root / "docs/data.json").read_text(encoding="utf8"))

    def test_follows_what_each_shop_asks(self):
        data = self.run_once()
        health, listed = data["stores"], {i["store"]: i["title"] for i in data["items"]}
        self.assertTrue(health["open.au"]["ok"] and health["slow.au"]["ok"])
        self.assertEqual(health["shut.au"]["error"], check.REFUSED)
        self.assertEqual([u for u in self.asked if "shut.au" in u], ["https://shut.au/robots.txt"])  # nothing else was read there
        self.assertEqual([u for u in self.asked if "broken.au" in u], ["https://broken.au/robots.txt"])
        self.assertNotIn("shut.au", listed)  # its prices come off the site
        self.assertEqual(listed["broken.au"], "Pokemon 151 Booster Bundle")  # this one keeps its last known price
        self.assertIn(7, self.slept)

        for h in health.values():
            h["at"] = 1  # everything is due again
        self.save("docs/data.json", data)
        again = self.run_once()
        self.assertEqual([u for u in self.asked if "robots.txt" in u], ["https://broken.au/robots.txt"])  # the others were asked today
        self.assertFalse([u for u in self.asked if "shut.au" in u])
        self.assertIn(7, self.slept)
        self.assertNotIn("shut.au", {i["store"] for i in again["items"]})

        for h in again["stores"].values():
            h["at"] = 1
            if h.get("asks"):
                h["asks"]["at"] = time.time() - 90000  # yesterday
        self.save("docs/data.json", again)
        self.shops["shut.au"] = "User-agent: *\nDisallow:"  # it changed its mind
        self.assertIn("shut.au", {i["store"] for i in self.run_once()["items"]})


class BadShops(unittest.TestCase):
    """The real checker, reading pretend shops on this computer that try to hold it up."""

    def test_only_the_bad_shop_misses_out(self):
        product = {"title": "Pokemon 151 Elite Trainer Box", "handle": "etb", "variants": [{"id": 1, "title": "Default Title", "price": "89.95", "available": True}]}

        def odd(**more):  # one product as it should be, and one that isn't
            return json.dumps({"products": [product, {**product, "handle": "odd", **more}]})
        shops = {"Good": None, "Stars": None, "Slow": "slow", "Huge": "huge", "Free money": odd(variants=[{**product["variants"][0], "price": "Infinity"}]),
                 "Odd letters": odd(title="Pokemon 151 Booster Box \ud800"), "Long title": odd(title="Pokemon 151 Booster Box " + "x" * 10 ** 6)}

        class Shop(BaseHTTPRequestHandler):
            def do_GET(self):
                name, page = self.server.shop, self.path[1:]
                if self.path == "/robots.txt":
                    return self.say("User-agent: *\nDisallow: /" + "*a" * 40 + "$")
                if page.startswith("products.json") and shops[name] == "slow":
                    self.send_response(200)
                    self.end_headers()
                    while True:  # always sending something, so it never counts as "no answer"
                        self.wfile.write(b" ")
                        time.sleep(0.2)
                if page.startswith("products.json") and shops[name] == "huge":
                    self.send_response(200)
                    self.end_headers()
                    while True:
                        self.wfile.write(b" " * 10 ** 6)
                if page.startswith("products.json"):
                    return self.say((shops[name] or json.dumps({"products": [product]})) if page.endswith("page=1") else '{"products": []}')
                self.say("{}")

            def say(self, text):
                self.send_response(200)
                self.end_headers()
                self.wfile.write(text.encode())

            def handle(self):
                try:
                    super().handle()
                except OSError:
                    pass  # the checker gave up on us

            def log_message(self, *_):
                pass

        stores = []
        for name in shops:
            server = ThreadingHTTPServer(("127.0.0.1", 0), Shop)
            server.shop, server.daemon_threads = name, True
            threading.Thread(target=server.serve_forever, daemon=True).start()
            self.addCleanup(server.server_close)
            self.addCleanup(server.shutdown)
            stores.append({"name": name, "url": f"http://127.0.0.1:{server.server_port}"})
        root = pathlib.Path(tempfile.mkdtemp())
        (root / "docs").mkdir()
        (root / "stores.json").write_text(json.dumps(stores))
        with mock.patch.multiple(check, ROOT=root, LONGEST=15), mock.patch("builtins.print"):
            check.main()
        data = json.loads((root / "docs/data.json").read_text(encoding="utf8"), parse_constant=self.fail)  # a browser can't read "Infinity"
        self.assertEqual({n for n, s in data["stores"].items() if not s["ok"]}, {"Slow", "Huge"})
        self.assertEqual(data["stores"]["Slow"]["error"], "took too long to read")
        listed = [i["store"] for i in data["items"]]
        self.assertEqual({n: listed.count(n) for n in sorted(set(listed))}, {"Free money": 1, "Good": 1, "Long title": 2, "Odd letters": 2, "Stars": 1})
        self.assertLessEqual(max(len(i["title"]) for i in data["items"]), 300)


if __name__ == "__main__":
    unittest.main()
