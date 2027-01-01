"""Works out which single card a listing is, for the page that opens pretend packs. Nothing else on the site uses these.

check.py gets every shop's single cards with everything else, so this asks no shop for anything more. A listing only counts when its number, its
set's total and the card's name all agree, like "Pikachu ex 238/191". Anything that isn't clear is left out: graded, played, in another language,
a promo, or a few cards together.
"""
import json, re
from pathlib import Path
from catalog import GRADED, JUNK, find_set, language, norm

LISTS = Path(__file__).parent / "docs/cards"
PLAIN = ("C", "U", "R")
NUMBER = re.compile(r"(?<![a-z0-9/])0*(\d{1,3}) ?/ ?0*(\d{2,3})(?![a-z0-9/])")
WORN = re.compile(r"\b(?:lp|mp|hp|dmg|pl|damaged?|(?:light|moderate|heav)\w* play\w*|played|poor|creased?|scratch\w*|whitening)\b")
ABROAD = re.compile(r"\b(?:japan\w*|jpn?|jap|korean?|chinese|chn|french|german|italian|spanish|portuguese|thai|indonesian)\b")
OTHER = re.compile(r"\b(?:jumbo|over ?sized?|proxy|proxies|custom|metal|plated|codes?|stamp(?:ed)?|staff|pre ?release|promos?|league|play ?sets?|bundle|lot|bulk|choose|pick|random|mystery|sealed|packs?|box|tin"
                   r"|binder|sleeves?|cosmos|cracked ice|errors?|misprint|miscut|signed|autograph\w*|acrylic|magnet\w*|stickers?|coin|deck|slab\w*|graded|complete|master set|x ?\d{1,2}|\d{1,2} ?x|set of)\b")
MOST = 8  # how many listings it couldn't place are kept from each shop, to see what to fix


def load():
    """Every card by its number and its set's total: {(238, 191): [card, ...]}. Three sets have 86, so a number can be more than one card."""
    found = {}
    for file in sorted(LISTS.glob("*.json")):
        if file.name == "prices.json":
            continue
        cards = json.loads(file.read_text(encoding="utf8"))
        # the number after the stroke is the last ordinary card's. The special ones are numbered past it
        total = max(int(c[0]) for c in cards["cards"] if c[2] in (*PLAIN, "DR", "ACE") and c[0].isdigit())
        for number, name, rarity, _, product, *foils in cards["cards"]:
            if number.isdigit():
                found.setdefault((int(number), total), []).append({"id": str(product), "set": cards["name"], "words": set(norm(name).split()) - {"ex", "&", "and", "basic"}, "rarity": rarity, "foils": foils[0] if foils else {}})
    return found


CARDS = load()
TOTALS, NAMES = {total for _, total in CARDS}, {c["set"] for cards in CARDS.values() for c in cards}


def finish(card, rest):
    """The part of our price record a listing is about: the card's own number, that and an r for a reverse foil, or a patterned foil's number."""
    ball = re.search(r"\b(\w+) ?balls?\b", rest)
    if ball:
        kind = "m" if re.search(r"\bmaster ?ball", rest) else "p" if re.search(r"\bpoke ?ball", rest) else None
        return str(card["foils"][kind]) if kind in card["foils"] else None
    if re.search(r"\b(?:pattern\w*|energy)\b", rest):
        return None
    if card["rarity"] not in PLAIN:
        return card["id"]
    if "reverse" in rest:
        return card["id"] + "r"
    return None if card["rarity"] != "R" and re.search(r"\b(?:holo|foil)", rest) else card["id"]  # no ordinary common is shiny


def find(title, tags=""):
    """(which card, or None, and whether it looks like one we should have known)."""
    t = norm(title)
    number = NUMBER.search(t)
    if not number or int(number[2]) not in TOTALS:
        return None, not number and find_set(t) in NAMES and bool(re.search(r"\b\d{3}\b", t))
    if GRADED.search(title) or language(title) != "English" or ABROAD.search(norm(f"{title} {tags}")):
        return None, False
    without = norm(t[:number.start()] + " " + t[number.end():])
    have, named = set(without.split()), find_set(without)
    cards = [c for c in CARDS.get((int(number[1]), int(number[2])), []) if c["words"] <= have and (not named or named == c["set"])]
    if len(cards) != 1:
        return None, True
    # the card's own name doesn't count against it: there's a Redeemable Ticket, and a Poké Ball
    own = cards[0]["words"]
    rest = " ".join(w for w in without.split() if w not in own)
    if JUNK.search(" ".join(w for w in title.split() if norm(w) not in own)):
        return None, False
    return None if WORN.search(rest) or OTHER.search(rest) else finish(cards[0], rest), False


def note(seen, title, price, tags=""):
    """Adds a listing that's in stock to what this shop charges: {"prices": {card: its cheapest}, "missed": [titles]}."""
    card, strange = find(title, tags)
    if card:
        seen["prices"][card] = min(price, seen["prices"].get(card, price))
    elif strange and len(seen["missed"]) < MOST:
        seen["missed"].append(title[:120])
