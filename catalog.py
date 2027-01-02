"""Works out what a listing actually is: set, box type and language.

Two shops' listings get the same "key" when they are the same product, which is
what lets the site compare prices.
"""
import json, re, unicodedata
from datetime import date
from pathlib import Path

# Set name: words that identify it in a title. First match wins.
SETS = {
    "Flowing Fists": "flowing fists?", "Delta Reign": "delta reign", "Pitch Black": "pitch black",
    "Chaos Rising": "chaos rising", "Perfect Order": "perfect order", "Ascended Heroes": "ascended heroes",
    "Phantasmal Flames": "phantasmal flames?", "30th Celebration": "30th (?:anniversary celebration|celebrations? anniversary|celebration|anniversary)s?",
    "Black Bolt": "black bolt", "White Flare": "white flare", "Destined Rivals": "destined rivals",
    "Journey Together": "journey together", "Prismatic Evolutions": "prismatic evolutions?",
    "Surging Sparks": "surging sparks", "Stellar Crown": "stellar crown", "Shrouded Fable": "shrouded fable",
    "Twilight Masquerade": "twilight masquerade", "Temporal Forces": "temporal forces", "Paldean Fates": "paldean fates",
    "Paradox Rift": "paradox rift", "Obsidian Flames": "obsidian flames", "Paldea Evolved": "paldea evolved",
    "Crown Zenith": "crown zenith", "Silver Tempest": "silver tempest", "Lost Origin": "lost origin",
    "Astral Radiance": "astral radiance", "Brilliant Stars": "brilliant stars", "Fusion Strike": "fusion strike",
    "Evolving Skies": "evolving skies", "Chilling Reign": "chilling reign", "Battle Styles": "battle styles?",
    "Shining Fates": "shining fates", "Vivid Voltage": "vivid voltage", "Champion's Path": "champions? path",
    "Darkness Ablaze": "darkness ablaze", "Rebel Clash": "rebel clash", "Hidden Fates": "hidden fates",
    "Cosmic Eclipse": "cosmic eclipse", "Unified Minds": "unified minds", "Unbroken Bonds": "unbroken bonds",
    "Team Up": "team up", "Lost Thunder": "lost thunder", "Celestial Storm": "celestial storm",
    "Forbidden Light": "forbidden light", "Ultra Prism": "ultra prism", "Crimson Invasion": "crimson invasion",
    "Burning Shadows": "burning shadows", "Guardians Rising": "guardians? rising",
    # Japanese and Chinese sets
    "Mega Dream ex": "mega dream|\\bm2a\\b", "Mega Brave": "mega brave|\\bm1l\\b", "Mega Symphonia": "mega symphonia|\\bm1s\\b",
    "Aura Seeker": "aura seekers?", "Inferno X": "inferno x", "Nullifying Zero": "nullifying zero|(?:munikis )?n[ai]hil zero|munikis zero", "Ninja Spinner": "ninja spinner",
    "Abyss Eye": "abyss eye", "Storm Emeralda": "storm (?:emeralda|emerelda|emarelda|esmeralda)",
    "Terastal Festival": "terastal (?:festival|fest)|\\bsv8a\\b", "Terastal Gathering": "terastal gathering|grand gathering|csv9 5",
    "Glory of Team Rocket": "glory of (?:the )?(?:team rocket|rocket gang)|rockets glory|\\bsv10\\b", "Battle Partners": "battle partners|\\bsv9\\b",
    "Heat Wave Arena": "heat wave arena|hot air arena|\\bsv9a\\b", "Super Electric Breaker": "super electric breaker|\\bsv8\\b",
    "Paradise Dragona": "paradise dragona|\\bsv7a\\b", "Stella Miracle": "stellar? miracle", "Night Wanderer": "night wanderer|\\bsv6a\\b",
    "Mask of Change": "mask of change|transformation mask", "Crimson Haze": "crimson haze", "Cyber Judge": "cyber judge", "Wild Force": "wild force",
    "Shiny Treasure ex": "shiny treasures?", "Ancient Roar": "ancient roar", "Future Flash": "future flash",
    "Raging Surf": "raging surf", "Ruler of the Black Flame": "ruler of the black flame", "Clay Burst": "clay burst",
    "Snow Hazard": "snow hazard", "Triplet Beat": "triplet beat", "Scarlet ex": "scarlet ex", "Violet ex": "violet ex",
    "VSTAR Universe": "vstar universe", "VMAX Climax": "vmax climax", "Blue Sky Stream": "blue sky stream",
    "Incandescent Arcana": "incandescent arcana", "Star Birth": "star birth", "Paradigm Trigger": "paradigm trigger",
    "Lost Abyss": "lost abyss", "Dark Phantasma": "dark phantasma", "Battle Region": "battle region", "Eevee Heroes": "eevee heroes",
    # names that also appear inside others, so they come last
    "XY Evolutions": "xy evolutions", "Pokémon 151": "\\b151\\b", "Pokémon GO": "pokemon go\\b", "Celebrations": "(?:25th )?celebrations(?: 25th)?(?: anniversary)?|25th anniversary(?: celebrations)?",
}
SET_RE = {k: re.compile(v if v.startswith("\\b") else r"\b(?:" + v + ")") for k, v in SETS.items()}
SERIES = ("Mega Evolution", "Scarlet & Violet", "Sword & Shield", "Sun & Moon")  # each one's first set has the same name
SAID = [(name, re.compile(rf"\b(?:{words})\b")) for name, words in zip((*SERIES, "XY"), ("mega evolutions?|me0?1", "scarlet|sv0?1", "sword|swsh0?1", "sun|sm0?1", "xy"))]  # how a title says which series it's in
JAPANESE = set(list(SETS)[list(SETS).index("Mega Dream ex"):list(SETS).index("XY Evolutions")]) - {"Terastal Gathering"}

GRADED = re.compile(r"\b(?:psa|bgs|cgc|cga|ark|ace grading|tag)\b.{0,14}\b\d{1,2}\b|\bpsa ?\d{0,2}\b|^(?:19|20)\d\d pokemon .*\btcg \d|\bcgc auth|\bcga graded\b", re.I)
SINGLE = re.compile(r"\b[a-z]{0,3}\d{1,4} ?/ ?[a-z]{0,3}\d{2,3}\b(?!/)|\bpcg ?\d|\bholo rare\b|\((?:nm|lp|mp|hp|dmg)\)|near mint|(?:lightly|moderately|heavily) played|damaged\b"
                    r"|\b(?:svp?|swsh|mep?|sm|xy)[ -]?\d{2,3}\b.*(?:promo|holo)|black star|\[ *(?:[a-z]+ )?\d{2,3} *\]|\[pr\]"
                    r"|\b(?:art|super|secret|hyper|double|ultra|illustration|attack|gold) rare\b|\breverse holo|\bholofoil\b|\bsingle cards?\b|\bsingles\b|^\d{1,3} ?/", re.I)
# "Applin #2005": a card's name and number. Figures and plush have numbers too, and a deck can be named after the card on its front
CARD_NUMBER = re.compile(r"^(?!.*\bdecks?\b).*(?<!vol )(?<!vol\. )(?<!volume )(?<!series )(?<!set )#\d{1,4}\b", re.I)
# not products at all
JUNK = re.compile(r"(?:box|pack|case|bundle) opening|one piece|yu-?gi-?oh|magic: ?the|lorcana|digimon|gundam|dragon ?ball|weiss|riftbound|star wars|\bbreak(?:s|er)?\b(?!point)(?!.*(?:booster|blister|elite))|event ticket|\bticket\b|tournament(?! collection)|pre-?release.*(?:event|entry)|\bentry\b"
                  r"|gift ?card|custom stickers?|grading (?:service|submission)|\bdeposit\b"
                  # other games, which some shops list as "Pokemon ..."
                  r"|\bmarvel\b|strixhaven|ninja turtles|commander deck|jumpstart|\b(?:play|collector) booster\b|haikyu|harry potter|\btopps\b"
                  # packs a shop made up itself, from cards or packs that were opened or sorted
                  r"|\bre-?pack(?:s|ed)?\b|\b1-card box\b|energy capsule", re.I)
# only new, sealed products: not a card that came out of one, an empty box, or stock the shop says is opened or damaged
LEFTOVER = [re.compile(p, f) for p, f in (
    (r"\bempty\b|\bno (?:booster )?packs\b|\bwithout (?:booster )?packs\b", re.I),
    (r"(?<!un)(?<!un-)\bopened\b|\bunsealed\b", re.I),
    (r"(?<!no )(?<!without )\bdamaged?\b(?!-?free| counter)|(?<!no )\bdefect(?:s|ed|ive)?\b|\bflaws\b|\b(?:small|minor|slight) (?:tear|rip|dent)s?\b|\btear (?:in|on)\b|\b(?:dented|dinged|torn|ripped|crushed)\b", re.I),
    # a code card on its own, not a box that comes with one
    (r"^(?!.*(?:with|includ\w*|incl\.?|plus|and|&|\+)[^()]*\bcodes?\b).*(?:\bcode cards?\b|\b(?:ptcg[ol]|tcg (?:live|online)) codes?\b)", re.I),
    # a promo card with its own number, or named after the box it came in: "ETB Promo", "UPC Night Promo Set"
    (r"\bpromo\b.*\b(?:svp|mep|swsh(?=[ -]?\d{3})|sm(?=[ -]?\d{3})|xy|bw)[ -]?\d{2,3}\b|\b\d{3} mep\b", re.I),
    (r"(?:\b(?:etb|upc|elite trainer box|ultra[ -]premium collection)\b\)?)(?: day| night| &| and)* promos?\b(?! packs?\b)", re.I),
    # how worn something is, always in capitals. Mayhem Collectables lists the same thing with the condition FS, MI or DMG, and MI costs less than FS
    (r"\b(?:NM|LP|MP|HP|DMG)\b|\(MI\)", 0),
)]
ACCESSORY = re.compile(r"binder(?! collection)|portfolio|\bsleeves?\b|play ?mats?\b|deck box|deck protector|\bplush|squishmallow|funko|pop! |vinyl|\bmug\b|acrylic|protectors?\b|semi rigid|top ?loader|\bglass\b|candle"
                       r"|nanoblock|model kit|figures?\b(?! (?:premium |ex )?(?:collection|box|set))|re-?ment|langbowang|4d build|artfx|magnetic|key ?(?:chain|ring)|\bcharm\b|backpack|\bbag\b|\bcups?\b|\bdice\b"
                       r"|mystery|card holder|\bcase only|display case|go plus|t-?shirt|hoodie|\bcap\b|\bsocks\b|lamp|clock|puzzle|\btoy\b|stationery|\bpen\b|notebook|sunny & sandy|mascot|pin badge|blind box|karuta|old maid|jigsaw|\bbook\b|nintendo|steelbook|\bswitch\b|game ?boy|\(n64|storage box|\bpouch\b(?!.*tcg)|hair ?band|album|display frame"
                       r"|\bstatues?\b|\bbento\b|\bplamo\b|\bmini pokemon box\b|\bz ring\b|\bmanga\b|crossbody|\bcollection files?\b|\bultra ?pro\b|desacne|palms off|(?:pencil|carry|travel|storage) case|(?:graded|\blpg|hinged) card case|figurines\b|\bdvd\b|\b3ds\b", re.I)

BOX = r"booster (?:display )?box|booster display|display box|booster (?:36|30|20) ?packs"
TYPES = [  # order matters
    ("Case / multi-buy", r"(?<!on the )\bcase\b(?! file)|sealed display|booster bundle display|\bset of \d|\bart ?set\b|artwork pack set|\bset of \d|both (?:versions|decks)|complete set|box bundle|loose pack|pack bundle set|display of (?:6|10)|\bday \+ night\b|\bset day & night\b"),
    ("Pokémon Center ETB", r"(?:pokemon cent(?:er|re)|\bpc\b).*elite trainer box|elite trainer box.*pokemon cent(?:er|re)"),
    ("Elite Trainer Box", r"elite trainer box"),
    ("Booster Bundle", r"booster bundle"),
    ("Ultra / Super Premium", r"(?:ultra|super)[ -]premium|\b[us]pc\b"),
    ("Build & Battle", r"build (?:and |& )?battle"),
    ("Booster Box", BOX),
    ("Mini Tin", r"mini tins?\b"),
    ("Tin", r"\btins?\b"),
    ("Blister", r"blister|check ?lane|\b3 (?:booster )?packs? (?:&|and|with) .*\bpromo\b"),
    ("Sleeved Pack", r"sleeved booster"),
    ("Deck", r"\bdecks?\b(?! box)|trainers? toolkit"),
    ("Collection Box", r"collection|\bchest\b|\bex box(?:es)?\b|\bv(?:max|star)? box\b|gift box|surprise box|special (?:box|set)|hanger box|deluxe|briefcase|case file|calendar|\bstacking\b"),
    ("Booster Box", r"slim (?:pack )?box"),
    ("Booster Pack", r"booster|\bpacks?\b"),
    ("Collection Box", r"\bbox(?:es)?\b"),
]
TYPES = [(n, re.compile(p)) for n, p in TYPES]
# one of these per set, so set + type + language is enough to match shops
PER_SET = {"Booster Box", "Elite Trainer Box", "Pokémon Center ETB", "Booster Bundle", "Build & Battle", "Booster Pack", "Sleeved Pack"}
FILLER = set("""pokemon tcg trading card cards game the a an of and with for in to english eng japanese japan jpn jp jap simplified traditional chinese chn s korean kor
    scarlet violet sword shield sun moon sv sv1 swsh me mega evolution evolutions series era new sealed factory box boxes one single each 1x 1pc per customer limit 1 pack packs
    preorder pre order due release assorted random chosen at pack art selected tins collection collections""".split())


def norm(s):
    s = re.sub(r"[\u2010-\u2015\u2022|]", " ", s)  # long dashes separate words, they don't join them
    s = re.sub(r"\bpok(?:\?|\ufffd| )mon\b", "pokemon", s, flags=re.I)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("'", "")
    s = re.sub(r"\betbs?\b", "elite trainer box", s)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9&/+]+", " ", s)).strip()


# How a title says it's a few of the same thing: "x100", "10x", "5-Pack", "20 Booster Packs", "10 boxes". A number of packs inside one box doesn't count.
PACKS = r"(?: (?:sealed|loose|sleeved|booster))* (?:packs?|boosters?(?! (?:box|bundle|blister|display|tin)))\b|(?: (?:foil|promo))* cards?\b"
QUANTITY = re.compile(r"\b(?P<a>\d{1,3}) ?x\b(?P<inside>" + PACKS + r")?|(?<!inferno )(?<!charizard )(?<!mewtwo )\bx ?(?P<b>\d{1,3})\b(?P<inside2>" + PACKS + r")?"
                      r"|(?<!\b\d )(?<!vol )(?<!volume )(?<!series )\b(?P<c>\d{1,3}) ?(?:(?P<pack>(?:pack|pk)\b(?! hanger))|(?P<packs>(?:(?:sealed|loose|sleeved|booster) )*(?:packs|boosters)\b)"
                      r"|(?:(?:mini|booster|trainer|elite trainer) )*(?:tins|boxes|bundles|blisters)\b)")
PER_BUYER = re.compile(r"\b(?:max(?:imum)?|limit(?:ed)?)(?: of| to)? \d+(?: \w+)?\b|\b\d+ ?x? (?:\w+ )?per (?:person|customer|household)\b")
SEVERAL = re.compile(r"\b(?:bulk|job) lot\b|\bcarton\b|\b(?:set|bundle|lot) of (?:\d+|two|three|four|five|six)\b|\bpair\b|\btwin pack\b|\b(?:tin|box|pack|blister|bundle) (?:duo|trio)\b|(?<!limit )\b(?:1|one) each\b")
NUMBER = {"pair": 2, "twin": 2, "duo": 2, "two": 2, "trio": 3, "three": 3, "four": 4, "five": 5, "six": 6}
# a "36-pack" booster box is one box and a "6-pack" bundle is one bundle, but a "5-pack" of Elite Trainer Boxes is five of them
INSIDE = {"Booster Box": range(7, 61), "Booster Bundle": (6,), "Elite Trainer Box": (8, 9, 11), "Pokémon Center ETB": (8, 9, 11), "Mini Tin": (2,), "Tin": range(4, 20), "Collection Box": range(3, 61)}


def how_many(title, t, kind):
    """1 for an ordinary product, more for several sold together, or 0 for several when the title doesn't give one clear number."""
    t = PER_BUYER.sub(" ", t)
    found = {int(n) for n in re.findall(r"\b(\d+) ?x? ?etb'?s\b", title, re.I)}
    for q in QUANTITY.finditer(t):
        n = int(q["a"] or q["b"] or q["c"])
        inside = q["inside"] or q["inside2"] or q["packs"] or n in INSIDE.get(kind, (n,)) and q["pack"] or ""  # it's counting what's in the box
        if n != 151 and not (inside and (kind not in ("Booster Pack", "Sleeved Pack") or "card" in inside)):  # 151 is a set
            found.add(n)
    said = SEVERAL.search(t)
    if said:
        found |= {int(w) if w.isdigit() else NUMBER[w] for w in said[0].split() if w.isdigit() or w in NUMBER}
    found.discard(1)
    if len(found) == 1:
        return found.pop()
    # shops call the counter box these come in a display
    return 0 if found or said or "display" in t and kind in ("Mini Tin", "Tin", "Build & Battle", "Blister", "Booster Bundle", "Sleeved Pack") else 1


MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
ABOUT_IT = r"\((?=[^|]*\banime\b)(?:[^()]|\(\w+\))*\)"  # (Mint (M) / Box / Anime): the box here is only what it comes in
# things shops add to a title that don't change what the product is
NOISE = [re.compile(p, re.I) for p in (
    ABOUT_IT,
    r"\bwww\.\S+",
    r"\(fs\)",
    r"\b(?:random(?:ly)?|assorted|hanging)\b(?: (?:chosen|selected?|designs?|styles?|promos?|types?))*|\bart ?works?\b",  # one of a few designs, and the shop picks
    r"(?<=violet|shield|lution|utions) promos?\b",
    r"\(\d only\)",
    r"\((?:ballarat|bendigo|geelong|werribee|greenacre|gameology)\)",
    r"\b(?:limit(?:ed)? (?:to )?)?(?:\d+|one|two) per (?:person|customer|household)(?: limit)?\b",
    r"\b(?:local |in[- ]store )?pick[- ]?up(?: only)?\b",
    r"\bincluding \d+ booster packs?\b",
    r"\b(?:rele?ases?d?|shipping|ships|eta|due)\b(?: date)?:? *(?=\d|" + MONTH + r"\b)",
    r"\b\d{1,2}(?:st|nd|rd|th)? " + MONTH + r"\b(?:,? 20\d\d)?",  # 15 Jan 2027
    r"\b" + MONTH + r" \d{1,2}(?:st|nd|rd|th)?\b(?:,? 20\d\d)?",  # Jan 15, 2027
    r"\b\d{1,2}/\d{1,2}/(?:20)?\d\d\b",
    r"\b" + MONTH + r"(?= 20\d\d\b)",  # Nov 2024 Collectors Chest: keep the year
    r"(?<=violet|shield|lution|utions) \d{1,2}(?:\.\d)?\b(?![- ]*(?:x\b|pack|booster|card|tin|box))",  # Scarlet & Violet 8.5
    r"\bs ?& ?v\b",
    r"\b(?:sv|swsh|sm|me) ?\d{1,2}\.\d\b",
    r"(?:\||– (?=\d+ booster packs \+ \d+ promo cards$))(?=[^|()]*\bbooster packs\b)[^|()]*\+[^|()]*$",  # what's in the box: "Premium Collection | 12 Booster Packs + Foil Promos"
    r"\(save \$\d+\)",
    r"\bin[- ]stock\b|\bx ?1\b",
    r"\b(?:extended )?(?:cyber monday|black friday)(?: (?:fire )?(?:deal|sale))?(?: extended)?\b|\((?:in[- ]store )?sale only[^)]*\)|\(in[- ]store sale[^)]*\)",
)]
# different ways of writing the same thing
SAME = [(re.compile(r"\b(?:" + a + r")\b"), b) for a, b in (
    ("valentines?(?: day)?", "valentines"), ("blisters", "blister"), (r"(?:triple|3 ?pk) (?=(?:booster )?(?:pack )?blister)", "3 "), (r"2 ?pk", "2"), (r"3 ?pk", "3"), ("upc", "ultra premium"), ("spc", "super premium"), ("check lane", "checklane"),
    ("centre", "center"), ("poke ball", "pokeball"), ("partners", "partner"), ("collectors", "collector"), ("knock ?out", "knockout"),
    ("holiday advent calendar", "holiday calendar"), ("two", "2"), ("three", "3"), ("four", "4"), ("five", "5"), ("six", "6"), ("volume", "vol"),
    ("team rockets", "team rocket"), ("collector tin", "tin"), ("gemstone", "gem"), (r"gem (?:pack )?(?=\d\b)", "gem vol "), ("v ?unions?", "v union"),
    # what shops call the same Chinese set
    ("starry crystal", "stellar crystal"), ("(?:chasing )?glory together", "chasing glory"), ("black crystal blazing", "dark crystal blaze"),
    # slips of the keyboard
    ("gyrados", "gyarados"), ("evee", "eevee"), ("parchirisu", "pachirisu"), ("gastly", "ghastly"), ("motres", "moltres"), ("dragapault", "dragapult"), ("reshriam", "reshiram"), ("venasaur", "venusaur"), ("embroar", "emboar"),
    ("clafable", "clefable"), ("tyrainitar", "tyranitar"), ("mir(?:iad|ad)on", "miraidon"), ("diance", "diancie"), ("articune", "articuno"), ("luminose", "lumiose"), ("heavy hitter", "heavy hitters"),
)]
GENERIC = set("booster blister checklane sleeved elite trainer tin mini deck case display bundle build battle premium ultra super theme enhanced collector chest pair twin bulk lot".split())
# words that say how many, or what kind of pack, and not which series it's from
COUNTED = set("set complete fun".split())
EXTRA = set("collectible unopened default asst assortment select or choose option options games standard edition".split())
# words that only repeat what the product's type says, so some shops leave them out. The first are always in, and the second never are
WITH = {"Tin": {"tin"}, "Mini Tin": {"mini", "tin"}, "Blister": {"blister"}, "Booster Box": {"booster"}, "Booster Pack": {"booster"}}
WITHOUT = {"Blister": {"booster", "checklane", "promo", "promos"}, "Tin": {"booster"}, "Mini Tin": {"booster"}, "Collection Box": {"booster"}}


OPTION = re.compile(r"\(\d{1,2}\. ?([^)]+)\)")


def without_noise(title):
    # an option's own number, as in "Hidden Fates Tin (02. Gyarados-GX)". It stays when it's all that tells two apart: "Dragonite V or Hoopa V Box (02. Hoopa V)"
    title = OPTION.sub(lambda m: m[0] if set(norm(m[1]).split()) <= set(norm(title[:m.start()]).split()) else f"({m[1]})", title)
    for r in NOISE:
        title = r.sub(" ", title)
    return title


def wording(title, set_, kind):
    """The words that tell this product apart from others of its type, however the shop wrote the title."""
    title = without_noise(title)
    t = norm(title)
    for r, same in SAME:
        t = r.sub(same, t)
    t = plain_base(t) if not set_ else t
    t = re.sub(r"\bcsv(\d+) (\d)c\b", r"csv\1\2c", t)  # CSV10.5C
    if re.search(r"\bvol \d", t):  # "Gem Pack Vol 6" and "Gem Pack Vol 6 CBB6C" are the same thing
        t = re.sub(r"\bcbb\d+c?\b", " ", t)
    if re.search(r"first partner (?:illustration|pack)", t):
        t, set_ = SET_RE["Celebrations"].sub(" ", SET_RE["30th Celebration"].sub(" ", t)), ""
    elif re.search(r"\bunova\b", t):  # these only came out for the one pair of sets, which shops may or may not mention
        t, set_ = re.sub(r"\b(?:black bolt|white flare)\b", " ", t), ""
    elif set_ in SET_RE:
        t = SET_RE[set_].sub(" ", t) + " " + norm(set_)
    if kind == "Booster Box":
        t = re.sub(r"\b\d\d (?:booster )?packs\b", " ", t)  # how many packs are in one
    if kind in ("Booster Box", "Booster Pack"):
        if re.search(r"\bgem (?:pack )?vol\b", t):  # some shops add the Pokemon on the front, or that it's a slim box. They all are
            t = re.sub(r"\b(?:eevee|gengar|horizons?|psyduck|applin|slim|20\d\d)\b", " ", t)
        if not re.search(r"\bbase\b|\bxy (?:booster|\d)", t):  # "XY Steam Siege" is "Steam Siege"
            t = re.sub(r"\bxy\b", " ", t)
    drop = FILLER | EXTRA | WITHOUT.get(kind, set())
    words = {w for w in re.findall(r"[a-z0-9]+", t) if w not in drop and not re.fullmatch(r"0\d\d|m\d[a-z]?|me\d+|sv\d+[a-z]?|swsh\d+|sm\d{1,2}[a-z]?|s\d+[a-z]?", w)}
    codes = {w for w in words if re.fullmatch(r"csv\d+c?", w)}  # a Chinese set's code says nothing more, unless it's all there is
    if words - GENERIC - codes - {"slim", "jumbo"}:
        words = words - codes | WITH.get(kind, set())
    if not set_ and all(w in GENERIC | COUNTED or re.fullmatch(r"x?\d+", w) for w in words):  # "3 Pack Blister": only the series says which one it is
        series = series_of(norm(title)).lower()
        return words | set(series.split(" &")[0].split()) if series else set()  # too vague to match with anything
    return words


def series_of(t):
    return next((name for name, r in SAID if r.search(t)), "")


def plain_base(t):
    """Some shops call a series' first set its base set: "Scarlet & Violet Base Set". Without a series, Base Set is the one from 1999."""
    return re.sub(r"\bbase(?: set)?\b", " ", t) if series_of(t) in SERIES else t


def language(title):
    t = norm(title)
    if re.search(r"chinese|\bchn\b|\bdream painting\b|\bcsv\d|\bcbb\d|\bslim\b|\bgem (?:pack|vol)|terastal gathering|grand gathering|\bm\d+a?f\b", t):
        return "Chinese"
    if re.search(r"korean|\bkor\b", t):
        return "Korean"
    if re.search(r"japan|\bcent(?:er|re) (?:tohoku|hiroshima|fukuoka)\b|\bhiroshima pokemon centre\b|\bjpn?\b|\bjap\b|\b(?:sv|sm|s)\d+[a-z]\b|\bm\d[a-z]?\b", t):
        return "Japanese"
    return "Japanese" if find_set(t) in JAPANESE else "English"


def find_set(t):
    return next((name for name, r in SET_RE.items() if r.search(t)), "")


# what the owner has put right by hand. README.md says how to add to it
FIXES = json.loads((Path(__file__).parent / "corrections.json").read_text(encoding="utf8"))


def classify(title, link=""):
    """-> dict(kind, type, set, lang, key, name) after the owner's corrections, or None for things to leave out."""
    wrong = FIXES["wrong"]
    title = wrong.get(link, wrong.get(link.split("?")[0], title))
    c = title and work_out(title)
    if not c:
        return None
    for s in FIXES["split"]:
        if c["key"] == s["product"] and set(norm(s["words"]).split()) <= set(norm(title).split()):
            c.update(key=f"{c['key']}|{norm(s['words'])}", name=s["name"])
            break
    same = FIXES["same"].get(c["key"])
    if same:
        lang, kind, rest = same.split("|", 2)
        c.update(key=same, type=kind, lang=lang, set=c["set"] or next((s for s in SETS if set(norm(s).split()) <= set(norm(rest).split())), ""), name=f"{rest} {kind}" if kind in PER_SET and rest in (*SETS, *SERIES) else "")
    c["name"] = FIXES["names"].get(c["key"], c["name"])
    return c


SLIPS = [(re.compile(rf"\b{a}\b", re.I), b) for a, b in (("booste", "Booster"), ("trianer", "Trainer"), ("evoltions?", "Evolution"), ("terestal", "Terastal"), ("masqueade", "Masquerade"), ("enhance(?= booster)", "Enhanced"))]  # ones that change what it is


def work_out(title):
    """What the title alone says. kind is sealed or accessory."""
    for slip, right in SLIPS:
        title = slip.sub(right, title)
    # "booster box incl. acrylic case" is still a booster box
    title = re.sub(r"[(\[]?\b(?:incl\w*\.?|with|\+)\s+(?:an? |free )*(?:[\w-]+ ){0,2}(?:acrylic|protector)\b[^)\]]*[)\]]?", "", title, flags=re.I)
    title = re.sub(r"\(mini booster box\)|" + ABOUT_IT, "", title, flags=re.I)
    title = re.sub(r"\bsleeved blister\b", "Sleeved Booster", title, flags=re.I)
    title = re.sub(r"\btech stickers?(?: collection)?[ /]*(?:\d[ -]?pack |booster )?blisters?\b", "Tech Sticker Collection", title, flags=re.I)  # the same thing, and it's both
    # one page can sell a box and a single pack: "Booster Box (Booster Pack)" is the pack
    if re.search(r"booster box", title, re.I) and re.search(r"\b(?:single|booster) pack\)?\s*$|\bpack from\b", title, re.I):
        title = re.sub(r"\b(?:slim |standard )*booster box\b", " ", title, flags=re.I) + " booster pack"
    t = norm(title)
    if JUNK.search(title) or GRADED.search(title) or any(r.search(title) for r in LEFTOVER):
        return None
    kind = next((n for n, r in TYPES if r.search(t)), "")
    many = how_many(title, t, kind) if kind and kind != "Case / multi-buy" else 1
    accessory = ACCESSORY.search(title)
    if SINGLE.search(title) or not accessory and (not kind or CARD_NUMBER.search(title)):
        return None
    lang, set_ = language(title), find_set(t)
    if accessory:
        return dict(kind="accessory", type="Accessories & merch", set=set_, lang=lang, key="", name="")
    # "ETB + booster box" combos are not either product
    forms = [r"elite trainer box", BOX, r"booster bundle"]
    if kind != "Case / multi-buy" and (sum(bool(re.search(f, t)) for f in forms) > 1 or "+" in t and kind in PER_SET):
        kind = "Case / multi-buy"
    promo = re.search(r"first partner|mcdonald|bonus|fun pack|enhance", t)
    if kind in PER_SET and "black bolt" in t and "white flare" in t:
        kind = "Case / multi-buy"
    if many != 1 and kind != "Case / multi-buy":
        each, kind = kind, "Case / multi-buy"
        # "10x Booster Pack" and "10 Booster Packs" are the same thing. Only when the title says what there are 10 of
        if many and set_ and not promo and "display" not in t and "stadium" not in t and re.search({"Booster Pack": r"booster packs?\b", "Booster Box": r"booster box"}.get(each, "."), t) and each in PER_SET:
            return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{many} {each}|{set_}", name=f"{set_} {each} × {many}")
    if kind in PER_SET and not promo:
        left = [w for w in re.findall(r"[a-z0-9]+", plain_base(norm(without_noise(title)))) if w not in FILLER | EXTRA and w not in set("booster elite trainer bundle build battle display sleeved half 36 30 center centre tcg".split())]
        if not set_ and not [w for w in left if not re.fullmatch(r"\d{1,2}|me\d+|sv\d+|swsh\d+", w)]:
            set_ = series_of(t) if series_of(t) in SERIES else ""
        # half-size boxes are a different product. Chinese boxes often hold 18 packs, so there it says nothing
        if set_ and kind == "Booster Box" and re.search(r"\bhalf\b|enhanced" + ("" if lang == "Chinese" else r"|\b18 (?:pack|booster)|18 packs"), t):
            return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{set_}|half", name=f"{set_} Half Booster Box")
        # a Stadium holds more than the Build & Battle Box, and costs about three times as much
        if kind == "Build & Battle" and "stadium" in t and set_:
            return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{set_}|stadium", name=f"{set_} Build & Battle Stadium")
        if set_:
            return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{set_}", name=f"{set_} {kind}")
    words = wording(title, set_, kind)
    if words and kind == "Case / multi-buy" and all(re.search(f, t) for f in forms):  # all three together, not just the two smaller ones
        words.add("box")
    ident = " ".join(sorted(words))
    return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{ident}" if ident else "", name="")


# ---------- when things come out ----------
# releases.json has the dates, from Pokémon's own announcements. README.md says how to add one. An entry is a set, or a product written the way
# a shop would. A product's entry covers its designs and cases too: everything of its type, or a case, whose key has all of its words.

def key_words(key):
    return set(re.findall(r"[a-z0-9]+", key.split("|", 2)[-1].lower()))


def dates(entries):
    """The entries in releases.json, each with its language, and its `set` or its `type` and `words`. A mistake stops here, so a test finds it."""
    found = []
    for r in entries:
        day = date.fromisoformat(r["date"])
        if "prerelease" in r and date.fromisoformat(r["prerelease"]) >= day:
            raise ValueError(f"releases.json: {r['name']} has its prerelease events after it comes out")
        if r["name"] in SETS or r["name"] in SERIES:
            about = {"set": r["name"]}
        else:
            c = work_out(r["name"])
            if not c or not c["key"]:
                raise ValueError(f"releases.json: {r['name']} isn't a set, and no product would match it")
            about = {"type": c["type"], "words": key_words(c["key"])}
        found.append({**r, "lang": language(r["name"]), **about})
    return found


RELEASES = dates(json.loads((Path(__file__).parent / "releases.json").read_text(encoding="utf8")))


def covers(r, c):
    """Is this listing part of that release?"""
    if c["lang"] != r["lang"]:
        return False
    return c["set"] == r["set"] if "set" in r else c["type"] in (r["type"], "Case / multi-buy") and r["words"] <= key_words(c["key"])


def release(c):
    """The release this listing is part of, if we know its date. A product's own date beats its set's. releaseOf() in docs/data.js does the same."""
    found = [r for r in RELEASES if covers(r, c)]
    return min(found, key=lambda r: "set" in r, default=None)
