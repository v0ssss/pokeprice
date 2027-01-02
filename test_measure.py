"""Tests for measuring photos. Nothing here touches the internet: python3 test_measure.py"""
import io, json, pathlib, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock
from PIL import Image
import measure


def picture(size, box, kind="PNG", back="white", colour="#3442b4", mode="RGB"):
    im = Image.new(mode, size, back)
    im.paste(colour, box)
    out = io.BytesIO()
    im.save(out, kind)
    return out.getvalue()


class Where(unittest.TestCase):
    def near(self, got, want):
        self.assertTrue(got and all(abs(a - b) <= 5 for a, b in zip(got, want)), (got, want))

    def test_finds_the_product(self):
        for body, want in [
            (picture((400, 400), (100, 40, 300, 360)), [250, 100, 500, 800]),
            (picture((1200, 1200), (300, 120, 900, 1080), "JPEG"), [250, 100, 500, 800]),
            (picture((800, 800), (200, 80, 600, 720), "WEBP"), [250, 100, 500, 800]),
            (picture((400, 200), (0, 0, 400, 200)), [0, 250, 1000, 500]),  # a wide photo sits in the middle of its square
            (picture((200, 400), (50, 0, 150, 400)), [375, 0, 250, 1000]),
            (picture((400, 400), (100, 100, 300, 300), back=(0, 0, 0, 0), mode="RGBA", colour=(200, 0, 0, 255)), [250, 250, 500, 500]),  # nothing behind it counts as white
            (picture((400, 400), (100, 100, 300, 300), back="#f6f6f6"), [250, 250, 500, 500]),  # nearly white
            (picture((400, 400), (0, 0, 400, 400)), [0, 0, 1000, 1000]),
        ]:
            self.near(measure.where(body), want)

    def test_a_few_specks_at_the_edge_dont_count(self):
        im = Image.new("RGB", (400, 400), "white")
        im.paste("#3442b4", (100, 100, 300, 300))
        for at in range(5):
            im.putpixel((at, at), (0, 0, 0)), im.putpixel((399 - at, 399), (0, 0, 0))
        out = io.BytesIO()
        im.save(out, "PNG")
        self.near(measure.where(out.getvalue()), [250, 250, 500, 500])

    def test_an_empty_one_is_nothing(self):
        self.assertEqual(measure.where(picture((400, 400), (0, 0, 2, 2), colour="white")), 0)


class Wanted(unittest.TestCase):
    def test_the_ones_most_shops_have_come_first(self):
        with tempfile.TemporaryDirectory() as folder:
            at = pathlib.Path(folder, "product")
            at.mkdir()
            for name, g in {"few": {"image": "https://a.au/few.jpg", "items": [1]}, "many": {"image": "https://a.au/many.jpg", "items": [1, 2, 3]}, "done": {"image": "https://a.au/done.jpg#145.2.-1", "items": [1]},
                            "dark": {"image": "https://a.au/dark.jpg", "dark": True, "items": [1]}, "none": {"items": [1]}, "moved": {"to": "few"}, "odd": {"image": "file:///etc/passwd", "items": [1]}}.items():
                (at / f"{name}.json").write_text(json.dumps(g), encoding="utf8")
            self.assertEqual(measure.wanted(folder), ["https://a.au/many.jpg", "https://a.au/few.jpg"])

    def test_asks_for_the_size_the_site_shows(self):
        for address, want in [("https://cdn.shopify.com/a.png?v=1&width=2000", "https://cdn.shopify.com/a.png?v=1&width=400"), ("https://a.au/cdn/shop/files/a.png", "https://a.au/cdn/shop/files/a.png?width=400"), ("https://a.au/a.png?x=1", "https://a.au/a.png?x=1")]:
            self.assertEqual(measure.small(address), want)


class Reading(unittest.TestCase):
    """Against a pretend shop on this computer."""
    def setUp(self):
        self.seen, self.says, seen, says = [], {}, [], {}
        self.seen, self.says = seen, says

        class Shop(BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append(self.path)
                status, body = says.get(self.path, (404, b""))
                self.send_response(status)
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *_):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Shop)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.site = f"http://127.0.0.1:{self.server.server_port}"
        self.says["/good.png"] = (200, picture((400, 400), (100, 100, 300, 300)))
        self.rules = ([], 0)
        self.enter = mock.patch.object(measure, "asked", lambda host: self.rules)
        self.enter.start()

    def tearDown(self):
        self.enter.stop()
        self.server.shutdown()
        self.server.server_close()

    def run_it(self, names, sizes, **more):
        done = measure.measure([self.site + n for n in names], sizes, wait=0, **more)
        return done, {k.removeprefix(self.site): v for k, v in sizes.items()}

    def test_each_photo_is_read_once(self):
        sizes = {}
        self.assertEqual(self.run_it(["/good.png"], sizes), (1, {"/good.png": [250, 250, 500, 500]}))
        self.assertEqual(self.run_it(["/good.png"], sizes)[0], 0)
        self.assertEqual(self.seen, ["/good.png"])

    def test_only_so_many_in_one_run(self):
        self.says.update({f"/{n}.png": self.says["/good.png"] for n in range(5)})
        done, sizes = self.run_it([f"/{n}.png" for n in range(5)], {}, most=2)
        self.assertEqual((done, list(sizes)), (2, ["/0.png", "/1.png"]))

    def test_one_that_isnt_a_photo_is_never_asked_for_again(self):
        self.says.update({"/page.png": (200, b"<html>"), "/cut.png": (200, self.says["/good.png"][1][:90]), "/big.png": (200, b"x" * (measure.BIGGEST + 1)), "/huge.png": (200, picture((8000, 8000), (0, 0, 4000, 4000)))})
        names, sizes = ["/page.png", "/cut.png", "/big.png", "/huge.png", "/gone.png"], {}
        self.assertEqual(self.run_it(names, sizes), (5, dict.fromkeys(names, 0)))
        self.assertEqual(self.run_it(names, sizes)[0], 0)
        self.assertEqual(len(self.seen), 5)

    def test_one_that_doesnt_load_gets_three_tries(self):
        self.says["/slow.png"] = (500, b"")
        sizes = {}
        self.assertEqual([self.run_it(["/slow.png"], sizes)[1]["/slow.png"] for _ in range(4)], [-1, -2, 0, 0])
        self.assertEqual(len(self.seen), 3)
        self.says["/slow.png"] = self.says["/good.png"]
        self.assertEqual(self.run_it(["/slow.png"], {self.site + "/slow.png": -2})[1]["/slow.png"], [250, 250, 500, 500])

    def test_a_shop_that_says_no_is_left_alone(self):
        for status, want in [(403, {"/a.png": 0}), (429, {})]:
            self.seen.clear()
            self.says["/a.png"] = (status, b"")
            self.assertEqual(self.run_it(["/a.png", "/good.png"], {})[1], want)
            self.assertEqual(self.seen, ["/a.png"])  # and the next one isn't asked for

    def test_trouble_with_the_whole_host_doesnt_use_up_every_photos_tries(self):
        names = [f"/{n}.png" for n in range(9)]
        self.says.update(dict.fromkeys(names, (503, b"")))
        self.assertEqual(self.run_it(names, {})[1], {"/0.png": -1, "/1.png": -1, "/2.png": -1})
        self.assertEqual(len(self.seen), 3)

    def test_follows_robots_txt(self):
        self.rules = ([("/private", False)], 0)
        self.says["/private/a.png"] = self.says["/good.png"]
        self.assertEqual(self.run_it(["/private/a.png", "/good.png"], {})[1], {"/private/a.png": 0, "/good.png": [250, 250, 500, 500]})
        self.assertEqual(self.seen, ["/good.png"])
        self.rules = None  # it couldn't be read, so nothing is asked for and nothing is written down
        self.assertEqual(self.run_it(["/good.png"], {}), (0, {}))
        self.rules = ([], 60)
        self.assertEqual(self.run_it(["/good.png"], {})[1], {"/good.png": 0})


if __name__ == "__main__":
    unittest.main()
