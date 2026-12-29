"""Tests for how the price checker treats shops. Nothing here touches the internet: python3 test_check.py"""
import json, pathlib, tempfile, time, unittest
from unittest import mock
import requests
import check


class Rules(unittest.TestCase):
    def test_longest_match_wins(self):
        for lines, url, want in [
            ([("/", False)], "https://a.au", False), ([("/a", False), ("/a/b", True)], "https://a.au/a/b/c", True),
            ([("/*?", False)], "https://a.au/x", True), ([("/*?", False)], "https://a.au/x?y=1", False),
            ([("/x$", False)], "https://a.au/x", False), ([("/x$", False)], "https://a.au/xy", True), ([("/p", False), ("/p", True)], "https://a.au/p", True),
        ]:
            self.assertEqual(check.lets(lines, url), want, (lines, url))

    def test_reads_only_our_lines(self):
        self.assertEqual(check.rules("User-agent: a\nUser-agent: *\nDisallow: /x # why\nCrawl-delay: 5\n\nUser-agent: b\nDisallow: /"), ([("/x", False)], 5))
        self.assertEqual(check.rules("User-agent: *\nDisallow: /\nUser-agent: PokePrice\nDisallow:"), ([], 0))
        self.assertEqual(check.rules("<html>Not a rules file</html>"), ([], 0))


class WholeCheck(unittest.TestCase):
    """One run of the checker against pretend shops, then another."""

    def setUp(self):
        self.root = pathlib.Path(tempfile.mkdtemp())
        (self.root / "docs").mkdir()
        self.shops = {"open.au": "User-agent: *\nDisallow: /cart", "slow.au": "User-agent: *\nCrawl-delay: 7", "shut.au": "User-agent: *\nDisallow: /", "broken.au": 503}
        self.save("stores.json", [{"name": h, "url": f"https://{h}"} for h in self.shops])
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

    def run_once(self):
        self.asked.clear()
        self.slept.clear()
        with mock.patch.multiple(check, ROOT=self.root, get=self.get), mock.patch.object(check.time, "sleep", self.slept.append), mock.patch("builtins.print"):
            check.main()
        return json.loads((self.root / "docs/data.json").read_text(encoding="utf8"))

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


if __name__ == "__main__":
    unittest.main()
