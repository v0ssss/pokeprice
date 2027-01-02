"""Takes pictures of eight pages before and after a change, at three widths, light and dark, and marks what's different. So a change to one page
that moves something on another is seen before it's live. It never stops a change, because most are meant to look different.

pictures.yml runs it for every pull request to main, and it runs here too, with two copies of the project:
    python pictures.py before after prices out
`prices` has the files from the data branch. Both copies show the same prices at the same moment, and no shop is asked for its photos: one plain
picture stands in for all of them. Open out/index.html to see what changed.
"""
import html, io, json, os, pathlib, re, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from PIL import Image, ImageChops, ImageDraw
from preview import free_port, node

WIDTHS, THEMES = (390, 768, 1280), ("light", "dark")
SLIGHT, FEW = 24, 20  # a dot only counts when a colour changed by more than this, out of 255, and a page when more than this many did
TALLEST = 16000  # a picture file can't be taller than this


def start(folder, prices, port):
    """Starts a copy of the site, and waits until it answers."""
    program, env = node()
    running = subprocess.Popen([program, "cloudflare/preview.mjs", str(port), str(prices)], cwd=folder, env=env, stdout=subprocess.PIPE, text=True, encoding="utf8")
    if not any(line.startswith("Ready") for line in running.stdout):
        sys.exit(f"The site in {folder} didn't start. The reason is above.")
    return running


def pages(site):
    """The eight pages. The set and the product are ones the site itself puts first, so they're always there."""
    read = lambda path: urllib.request.urlopen(site + path, timeout=30).read().decode()
    boxes = "/type/booster-boxes"
    first = lambda kind, path: re.search(rf'href="(/{kind}/[a-z0-9-]+)"', read(path).split("<main")[1])[1]
    return {"Home": "/", "Browse": "/browse", "Booster boxes": boxes, "A set": first("set", "/browse"), "A product": first("product", boxes), "Shops": "/shops", "Releases": "/releases", "Open packs": "/open"}


def stand_in():
    """What's shown for every photo: a plain box on white."""
    im, out = Image.new("RGB", (400, 400), "white"), io.BytesIO()
    ImageDraw.Draw(im).rectangle((90, 40, 310, 360), fill="#8f9bf0")
    im.save(out, "PNG")
    return out.getvalue()


def take(sites, paths, width, now):
    """Pictures of every page in both copies at one width: {(page, theme): [before, after]}. One that doesn't load is None."""
    from playwright.sync_api import sync_playwright  # here, so the tests don't need it
    photo, got = stand_in(), {}

    def outside(route):  # photos are replaced, and a font can load. Nothing else outside this computer is asked for
        kind = route.request.resource_type
        route.fulfill(body=photo, content_type="image/png") if kind == "image" else route.continue_() if kind in ("font", "stylesheet") else route.abort()

    with sync_playwright() as play:
        browser = play.chromium.launch(channel="chrome")
        for site in sites:
            tab = browser.new_context(viewport={"width": width, "height": 900}, locale="en-AU", timezone_id="Australia/Sydney", reduced_motion="reduce").new_page()
            tab.route(lambda url: not url.startswith((site, "data:", "blob:")), outside)
            tab.clock.set_fixed_time(now)  # so "checked 5 minutes ago" says the same in both, and so does anything drawn at random
            tab.add_init_script("let n = 1; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647;")
            for name, path in paths.items():
                try:
                    answer = tab.goto(site + path, wait_until="networkidle", timeout=30000)
                    if not answer.ok:
                        raise RuntimeError(f"answered {answer.status}")
                    # every picture, not only the ones near the top
                    tab.evaluate("async () => { const all = [...document.images]; all.forEach(i => { i.loading = 'eager'; }); await Promise.race([Promise.all(all.map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 5000))]); await document.fonts.ready; }")
                    for theme in THEMES:
                        tab.evaluate("theme => window.ppTheme.set(theme)", theme)
                        tab.wait_for_timeout(150)
                        shot = Image.open(io.BytesIO(tab.screenshot(full_page=True, animations="disabled"))).convert("RGB")
                        got.setdefault((name, theme), []).append(shot.crop((0, 0, width, min(TALLEST, shot.height))))
                except Exception as error:
                    print(f"{name} at {width}: {str(error).splitlines()[0]}", file=sys.stderr)
                    for theme in THEMES:
                        got.setdefault((name, theme), []).append(None)
        browser.close()
    return got


def compare(before, after, file):
    """What changed, in words, and whether it saved a picture with before, after and what's different in pink. Nothing changed is ("", False)."""
    if not before and not after:
        return "didn't load in either", False
    if not before or not after:
        return "didn't load " + ("before" if after else "**after the change**"), False
    width, tall = before.width, max(before.height, after.height)
    both = [Image.new("RGB", (width, tall), "white") for _ in range(2)]
    for page, im in zip(both, (before, after)):
        page.paste(im)
    apart = ImageChops.difference(*both).split()
    marks = ImageChops.lighter(ImageChops.lighter(apart[0], apart[1]), apart[2]).point(lambda v: 255 if v > SLIGHT else 0)
    many, more = marks.histogram()[255], after.height - before.height
    if many <= FEW and not more:
        return "", False
    faint = Image.blend(both[1].convert("L").convert("RGB"), Image.new("RGB", (width, tall), "white"), .6)
    faint.paste("#e0105e", mask=marks)
    shown = Image.new("RGB", (width * 3 + 40, tall), "#777777")
    for n, im in enumerate((*both, faint)):
        shown.paste(im, (n * (width + 20), 0))
    shown.save(file, quality=82)
    share = many / (width * tall) * 100
    return (f"{share:.1f}%" if share >= .05 else "under 0.1%") + (f", {abs(more)} px {'taller' if more > 0 else 'shorter'}" if more else ""), True


def main(before, after, prices, out):
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    now = datetime.fromtimestamp(json.loads((pathlib.Path(prices) / "data.json").read_text("utf8"))["checked"] + 300, timezone.utc)
    ports = [free_port(8100)]
    ports.append(free_port(ports[0] + 1))
    with ThreadPoolExecutor(len(WIDTHS)) as crew:
        running = list(crew.map(start, (before, after), [pathlib.Path(prices).resolve()] * 2, ports))
        try:
            sites = [f"http://localhost:{port}" for port in ports]
            paths, at = pages(sites[0]), time.time()
            taken = dict(zip(WIDTHS, crew.map(lambda width: take(sites, paths, width, now), WIDTHS)))
        finally:
            for one in running:
                one.terminate()
        print(f"Pictures taken in {time.time() - at:.0f} seconds")
        looks = [(width, theme) for width in WIDTHS for theme in THEMES]
        every = [(name, *look) for name in paths for look in looks]
        file = lambda name, width, theme: f"{re.sub('[^a-z]+', '-', name.lower())}-{width}-{theme}.webp"
        found = dict(zip(every, crew.map(lambda one: compare(*taken[one[1]][one[0], one[2]], out / file(*one)), every)))
    rows, shown, changed = [], [], 0
    for name, path in paths.items():
        cells = []
        for width, theme in looks:
            words, saved = found[name, width, theme]
            changed += bool(words)
            cells.append(words or "same")
            if saved:
                at = file(name, width, theme)
                shown.append(f'<h2>{html.escape(name)}, {width} px, {theme}: {html.escape(words)}</h2><a href="{at}"><img src="{at}" alt="Before, after and what changed" loading="lazy"></a>')
        rows.append(f"| {name}<br>`{path}` | " + " | ".join(cells) + " |")
    total = len(paths) * len(looks)
    says = f"{changed} of {total} pictures changed" if changed else f"All {total} pictures are the same"
    (out / "index.html").write_text(f'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{says}</title><style>body{{font:17px/1.5 system-ui;margin:24px}}img{{max-width:100%;border:1px solid #999}}</style><h1>{says}</h1><p>Each picture has the page before, after, and what changed in pink.</p>{"".join(shown)}', "utf8")
    table = "\n".join([f"## {says}", "", "How much of each page is different. To see it, download **pictures** at the bottom of this page and open index.html in it." if changed else "", "",
                       "| Page | " + " | ".join(f"{width} {theme}" for width, theme in looks) + " |", "|---" * (len(looks) + 1) + "|", *rows, ""])
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf8") as summary:
            summary.write(table)
        if changed:
            print(f"::warning title=Pictures::{says}. Look at the summary of this run.")
    print(table)


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf8")
    main(*sys.argv[1:])
