"""Looks at each product's photo once, to see where the product is in it. The site uses that to show every product at about the same size,
in the middle of its circle. Shops leave very different amounts of blank space around theirs.

It keeps four numbers for each photo and never the photo. It runs on its own after the prices are saved, a few photos at a time, so trouble
here can't hold them up or change them:
    python measure.py small photos.json
`small` has the files split.mjs makes. photos.json is the record, {"the photo's address": [left, top, width, height]}, in thousandths of the
square the photo just fits in. A photo that can't be measured is 0, and one that didn't load is -1, then -2, and 0 after that. Only those
two are ever asked for again. A shop that changes a photo gives it a new address, so the new one is measured too.
"""
import io, json, pathlib, re, sys, time
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
import requests
from PIL import Image, ImageChops
from check import HEADERS, lets, rules

MOST, WAIT, TRIES = 100, 1, 3  # photos in one run, seconds between them, and how often to try one that doesn't load
BIGGEST, DOTS, KINDS = 8_000_000, 50_000_000, ("JPEG", "PNG", "WEBP", "GIF")  # bytes and dots in one photo, and what it can be
SHOP = requests.Session()  # one connection for all of them, and not a new one each time
WHITE, STRAY = 242, .002  # a dot at least this light in all three colours is background. This share of the others can be specks at the edges


def ends(counts):
    """Where the product starts and ends, from how many of its dots are in each column or row. A few stray dots don't count."""
    spare, seen, first = sum(counts) * STRAY, 0, None
    for at, n in enumerate(counts):
        seen += n
        if first is None and seen > spare:
            first = at
        if seen >= sum(counts) - spare:
            return first, at + 1


def where(body):
    """[left, top, width, height] of the product in a photo, or 0 if there's nothing to see."""
    photo = Image.open(io.BytesIO(body), formats=KINDS)  # this only reads how big it is
    if photo.width * photo.height > DOTS:
        raise ValueError("too big")
    photo.draft("RGB", (400, 400))
    photo = photo.convert("RGBA")
    photo.thumbnail((400, 400))
    sheet = Image.new("RGBA", photo.size, "white")
    sheet.alpha_composite(photo)
    red, green, blue = sheet.convert("RGB").split()
    dots = ImageChops.darker(ImageChops.darker(red, green), blue).point([1] * WHITE + [0] * (256 - WHITE)).tobytes()
    if sum(dots) < 20:
        return 0
    wide, high = photo.size
    side, (left, right), (top, bottom) = max(wide, high), ends([sum(dots[x::wide]) for x in range(wide)]), ends([sum(dots[y * wide:(y + 1) * wide]) for y in range(high)])
    return [round(n / side * 1000) for n in (left + (side - wide) / 2, top + (side - high) / 2, right - left, bottom - top)]


def small(address):
    """The photo's address at the size the site shows, where the shop's pictures can be asked for in sizes. The same as source() in docs/ui.js."""
    at = urlsplit(address)
    if at.hostname != "cdn.shopify.com" and "/cdn/shop/" not in at.path:
        return address
    return urlunsplit((at.scheme, at.netloc, at.path, urlencode([p for p in parse_qsl(at.query, keep_blank_values=True) if p[0] != "width"] + [("width", "400")]), ""))


def wanted(folder):
    """Each product's photo that hasn't been measured, the ones most shops have first. A dark photo fills its circle, so it isn't needed."""
    found = {}
    for file in pathlib.Path(folder, "product").glob("*.json"):
        g = json.loads(file.read_text(encoding="utf8"))
        photo = g.get("image") or ""
        if re.match(r"https?://", photo) and not g.get("dark") and not re.search(r"#\d+\.-?\d+\.-?\d+$", photo):  # those are what split.mjs adds to one that has been
            found[photo] = max(found.get(photo, 0), len(g["items"]))
    return sorted(found, key=lambda photo: (-found[photo], photo))


def load(address):
    with SHOP.get(address, headers=HEADERS, timeout=20, stream=True) as r:
        r.raise_for_status()
        body = b""
        for part in r.iter_content(65536):
            body += part
            if len(body) > BIGGEST:
                raise ValueError("too big")
    return body


def asked(host):
    """What the computer with the photos on it asks of automatic visitors, as in check.py: its rules, and how long to wait. None if it can't be read."""
    try:
        r = requests.get(f"https://{host}/robots.txt", headers=HEADERS, timeout=20)
    except requests.RequestException:
        return None
    return None if r.status_code == 429 or r.status_code >= 500 else rules(r.text if r.ok else "")


def measure(photos, sizes, most=MOST, wait=WAIT):
    """Adds up to `most` photos to `sizes` and answers how many. One at a time, with a wait after each. A host that says no is left alone, and so
    is one that doesn't answer three times in a row, until the next run."""
    hosts, rough, done = {}, {}, 0
    for photo in photos:
        if done >= most:
            break
        if photo in sizes and (sizes[photo] == 0 or isinstance(sizes[photo], list)):
            continue
        address = small(photo)
        host = urlsplit(address).netloc
        if host not in hosts:
            hosts[host] = asked(host)
            time.sleep(wait)
        if hosts[host] is None:
            continue
        lines, pause = hosts[host]
        if pause > 10 or not lets(lines, address):  # the site looks fine without it, so a long wait isn't worth it
            sizes[photo] = 0
            continue
        try:
            body = load(address)
            rough[host] = 0
            sizes[photo] = where(body)
        except requests.RequestException as e:
            answer = e.response.status_code if e.response is not None else None
            rough[host] = 0 if answer and answer < 500 else rough.get(host, 0) + 1
            if answer in (403, 429) or rough[host] == 3:
                hosts[host] = None
            if answer == 429:
                continue
            tries = -sizes.get(photo, 0) + 1
            sizes[photo] = 0 if tries >= TRIES or answer in (403, 404, 410) else -tries
        except Exception:  # not a picture, or a broken or huge one
            sizes[photo] = 0
        done += 1
        time.sleep(max(wait, pause))
    return done


if __name__ == "__main__":
    folder, record = sys.argv[1:3]
    record = pathlib.Path(record)
    sizes = json.loads(record.read_text(encoding="utf8")) if record.exists() else {}
    photos = wanted(folder)
    done = measure(photos, sizes)
    record.write_text(json.dumps(sizes, separators=(",", ":")), encoding="utf8")
    print(f"{done} photos read. {sum(isinstance(s, list) for s in sizes.values())} measured in all, and {sum(p not in sizes or isinstance(sizes[p], int) and sizes[p] < 0 for p in photos)} still to do.")
