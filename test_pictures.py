"""Tests for the pictures taken before a change goes live. Nothing here opens a browser or touches the internet: python3 test_pictures.py"""
import pathlib, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image, ImageDraw
import pictures


def page(tall=400, box=None, colour="#3442b4"):
    im = Image.new("RGB", (200, tall), "white")
    if box:
        ImageDraw.Draw(im).rectangle(box, fill=colour)
    return im


class Compare(unittest.TestCase):
    def look(self, before, after):
        with tempfile.TemporaryDirectory() as folder:
            file = pathlib.Path(folder) / "a.webp"
            words, saved = pictures.compare(before, after, file)
            self.assertEqual(saved, file.exists())
            if saved:
                with Image.open(file) as im:
                    self.shown = im.convert("RGB")
            return words, saved

    def test_the_same_page_isnt_flagged(self):
        self.assertEqual(self.look(page(box=(10, 10, 50, 50)), page(box=(10, 10, 50, 50))), ("", False))
        self.assertEqual(self.look(page(), page(box=(0, 0, 199, 399), colour="#f0f0f0")), ("", False), "too slight to see")
        self.assertEqual(self.look(page(), page(box=(10, 10, 13, 13))), ("", False), "a few dots")

    def test_a_change_is_measured_and_marked(self):
        self.assertEqual(self.look(page(), page(box=(0, 0, 99, 99))), ("12.5%", True))
        self.assertEqual(self.shown.size, (640, 400))
        red, green, _ = self.shown.getpixel((440 + 50, 50))
        self.assertTrue(red > 180 and green < 60, "pink where it changed")
        self.assertTrue(min(self.shown.getpixel((440 + 150, 300))) > 230, "and plain where it didn't")
        self.assertEqual(self.look(page(), page(box=(10, 10, 14, 14)))[0], "under 0.1%")

    def test_a_page_that_grew_or_shrank_says_so(self):
        self.assertEqual(self.look(page(400), page(450)), ("under 0.1%, 50 px taller", True))
        self.assertEqual(self.look(page(400), page(390))[0], "under 0.1%, 10 px shorter")

    def test_a_page_that_didnt_load(self):
        self.assertEqual([self.look(*both)[0] for both in [(page(), None), (None, page()), (None, None)]], ["didn't load **after the change**", "didn't load before", "didn't load in either"])


class Pages(unittest.TestCase):
    def test_the_set_and_the_product_are_the_first_ones_on_the_site(self):
        class Site(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.end_headers()
                self.wfile.write({"/browse": b'<a href="/set/in-the-footer"><main><a href="/set/delta-reign"><a href="/set/other">', "/type/booster-boxes": b'<main><a href="/product/a-box-english"><a href="/product/b">'}[self.path])

            def log_message(self, *args):
                pass
        with ThreadingHTTPServer(("127.0.0.1", 0), Site) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            got = pictures.pages(f"http://127.0.0.1:{server.server_port}")
            server.shutdown()
        self.assertEqual((len(got), got["A set"], got["A product"]), (8, "/set/delta-reign", "/product/a-box-english"))


if __name__ == "__main__":
    unittest.main()
