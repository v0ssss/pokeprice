"""Works out what a listing actually is: set, box type and language.

Two shops' listings get the same "key" when they are the same product, which is
what lets the site compare prices.
"""
import re, unicodedata
from datetime import date

# Set name: words that identify it in a title. First match wins.
SETS = {
    "Flowing Fists": "flowing fists?", "Delta Reign": "delta reign", "Pitch Black": "pitch black",
    "Chaos Rising": "chaos rising", "Perfect Order": "perfect order", "Ascended Heroes": "ascended heroes",
    "Phantasmal Flames": "phantasmal flames?", "30th Celebration": "30th (?:anniversary celebration|celebration|anniversary)s?",
    "Black Bolt": "black bolt", "White Flare": "white flare", "Destined Rivals": "destined rivals",
    "Journey Together": "journey together", "Prismatic Evolutions": "prismatic evolutions?",
    "Surging Sparks": "surging sparks", "Stellar Crown": "stellar crown", "Shrouded Fable": "shrouded fable",
    "Twilight Masquerade": "twilight masquerade", "Temporal Forces": "temporal forces", "Paldean Fates": "paldean fates",
    "Paradox Rift": "paradox rift", "Obsidian Flames": "obsidian flames", "Paldea Evolved": "paldea evolved",
    "Crown Zenith": "crown zenith", "Silver Tempest": "silver tempest", "Lost Origin": "lost origin",
    "Astral Radiance": "astral radiance", "Brilliant Stars": "brilliant stars", "Fusion Strike": "fusion strike",
    "Evolving Skies": "evolving skies", "Chilling Reign": "chilling reign", "Battle Styles": "battle styles",
    "Shining Fates": "shining fates", "Vivid Voltage": "vivid voltage", "Champion's Path": "champions? path",
    "Darkness Ablaze": "darkness ablaze", "Rebel Clash": "rebel clash", "Hidden Fates": "hidden fates",
    "Cosmic Eclipse": "cosmic eclipse", "Unified Minds": "unified minds", "Unbroken Bonds": "unbroken bonds",
    "Team Up": "team up", "Lost Thunder": "lost thunder", "Celestial Storm": "celestial storm",
    "Forbidden Light": "forbidden light", "Ultra Prism": "ultra prism", "Crimson Invasion": "crimson invasion",
    "Burning Shadows": "burning shadows", "Guardians Rising": "guardians rising",
    # Japanese and Chinese sets
    "Mega Dream ex": "mega dream|\\bm2a\\b", "Mega Brave": "mega brave|\\bm1l\\b", "Mega Symphonia": "mega symphonia|\\bm1s\\b",
    "Aura Seeker": "aura seekers?", "Inferno X": "inferno x", "Nullifying Zero": "nullifying zero|munikis zero", "Ninja Spinner": "ninja spinner",
    "Abyss Eye": "abyss eye", "Storm Emeralda": "storm emeralda",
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
    "XY Evolutions": "xy evolutions", "Pokémon 151": "\\b151\\b", "Pokémon GO": "pokemon go\\b", "Celebrations": "celebrations|25th anniversary",
}
SET_RE = {k: re.compile(v if v.startswith("\\b") else r"\b(?:" + v + ")") for k, v in SETS.items()}
# sets not out yet: anything buyable is really a pre-order
RELEASES = {"Flowing Fists": date(2027, 2, 5)}
JAPANESE = set(list(SETS)[list(SETS).index("Mega Dream ex"):list(SETS).index("XY Evolutions")]) - {"Terastal Gathering"}

GRADED = re.compile(r"\b(?:psa|bgs|cgc|ark|ace grading|tag)\b.{0,14}\b\d{1,2}\b|\bpsa ?\d{0,2}\b|^(?:19|20)\d\d pokemon .*\btcg \d", re.I)
SINGLE = re.compile(r"\b[a-z]{0,3}\d{1,3} ?/ ?[a-z]{0,3}\d{2,3}\b|\((?:nm|lp|mp|hp|dmg)\)|near mint|(?:lightly|moderately|heavily) played|damaged\b"
                    r"|\b(?:svp?|swsh|mep?|sm|xy)[ -]?\d{2,3}\b.*(?:promo|holo)|black star|\[ *(?:[a-z]+ )?\d{2,3} *\]|\[pr\]"
                    r"|\b(?:art|super|secret|hyper|double|ultra|illustration|attack|gold) rare\b|\breverse holo|\bholofoil\b|\bsingle cards?\b|\bsingles\b|^\d{1,3} ?/", re.I)
# not products at all
JUNK = re.compile(r"(?:box|pack|case) opening|one piece|yu-?gi-?oh|magic: ?the|lorcana|digimon|gundam|dragon ?ball|weiss|riftbound|star wars|\bbreak(?:s|er)?\b(?!point)(?!.*(?:booster|blister|elite))|event ticket|\bticket\b|tournament(?! collection)|pre-?release.*(?:event|entry)|\bentry\b"
                  r"|gift ?card|custom stickers?|grading (?:service|submission)|\bdeposit\b", re.I)
ACCESSORY = re.compile(r"binder(?! collection)|portfolio|\bsleeves?\b|play ?mats?\b|deck box|deck protector|\bplush|squishmallow|funko|pop! |vinyl|\bmug\b|acrylic|protectors?\b|semi rigid|toploader"
                       r"|nanoblock|model kit|figures?\b(?! (?:premium |ex )?(?:collection|box|set))|re-?ment|langbowang|4d build|artfx|magnetic|key ?(?:chain|ring)|\bcharm\b|backpack|\bbag\b|\bcups?\b|\bdice\b"
                       r"|mystery|card holder|\bcase only|display case|go plus|t-?shirt|hoodie|\bcap\b|\bsocks\b|lamp|clock|puzzle|\btoy\b|stationery|\bpen\b|notebook|sunny & sandy|mascot|blind box|karuta|old maid|jigsaw|\bbook\b|nintendo|game ?boy|\(n64|storage box|\bpouch\b(?!.*tcg)|hair ?band|album|display frame", re.I)

BOX = r"booster (?:display )?box|booster display|display box|booster (?:36|30|20) ?packs"
TYPES = [  # order matters
    ("Case / multi-buy", r"\bcase\b|sealed display|booster bundle display|\bset of \d|\bart ?set\b|artwork pack set|\bx ?[2-9]\b|\b[2-9]\d?x\b|both (?:versions|decks)|complete set|box bundle|loose pack|pack bundle set|display of (?:6|10)"),
    ("Pokémon Center ETB", r"(?:pokemon cent(?:er|re)|\bpc\b).*elite trainer box|elite trainer box.*pokemon cent(?:er|re)"),
    ("Elite Trainer Box", r"elite trainer box"),
    ("Booster Bundle", r"booster bundle"),
    ("Ultra / Super Premium", r"(?:ultra|super)[ -]premium|\b[us]pc\b"),
    ("Build & Battle", r"build (?:and |& )?battle"),
    ("Booster Box", BOX),
    ("Mini Tin", r"mini tins?\b"),
    ("Tin", r"\btins?\b"),
    ("Blister", r"blister|check ?lane"),
    ("Sleeved Pack", r"sleeved booster"),
    ("Deck", r"\bdecks?\b(?! box)|trainers? toolkit"),
    ("Collection Box", r"collection|\bchest\b|\bex box\b|\bv(?:max|star)? box\b|gift box|surprise box|special box|deluxe|briefcase|calendar|\bstacking\b"),
    ("Booster Box", r"slim (?:pack )?box"),
    ("Booster Pack", r"booster|\bpacks?\b"),
    ("Collection Box", r"\bbox\b"),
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


MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
# things shops add to a title that don't change what the product is
NOISE = [re.compile(p, re.I) for p in (
    r"\((?=[^|]*\banime\b)(?:[^()]|\(\w+\))*\)",  # (Mint (M) / Box / Anime)
    r"\bwww\.\S+",
    r"\(fs\)",
    r"\((?:ballarat|bendigo|geelong|werribee|greenacre)\)",
    r"\b(?:limit(?:ed)? (?:to )?)?(?:\d+|one|two) per (?:person|customer|household)(?: limit)?\b",
    r"\b(?:local |in[- ]store )?pick[- ]?up(?: only)?\b",
    r"\bincluding \d+ booster packs?\b",
    r"\b(?:rele?ases?d?|shipping|ships|eta|due)\b(?: date)?:? *(?=\d|" + MONTH + r"\b)",
    r"\b\d{1,2}(?:st|nd|rd|th)? " + MONTH + r"\b(?:,? 20\d\d)?",  # 15 Jan 2027
    r"\b" + MONTH + r" \d{1,2}(?:st|nd|rd|th)?\b(?:,? 20\d\d)?",  # Jan 15, 2027
    r"\b\d{1,2}/\d{1,2}/(?:20)?\d\d\b",
    r"\b" + MONTH + r"(?= 20\d\d\b)",  # Nov 2024 Collectors Chest: keep the year
    r"(?<=violet|shield|lution) \d{1,2}(?:\.\d)?\b(?![- ]*(?:x\b|pack|booster|card|tin|box))",  # Scarlet & Violet 8.5
    r"\bs ?& ?v\b",
    r"\b(?:cyber monday|black friday)(?: (?:deal|sale))?(?: extended)?\b",
)]
# different ways of writing the same thing
SAME = [(re.compile(r"\b(?:" + a + r")\b"), b) for a, b in (
    ("valentines?(?: day)?", "valentines"), ("upc", "ultra premium"), ("spc", "super premium"), ("check lane", "checklane"),
    ("centre", "center"), ("poke ball", "pokeball"), ("partners", "partner"), ("collectors", "collector"), ("knock ?out", "knockout"),
    ("holiday advent calendar", "holiday calendar"), ("three", "3"), ("two", "2"),
)]
GENERIC = set("booster blister checklane sleeved elite trainer tin mini deck case display bundle build battle premium ultra super theme enhanced collector chest".split())
EXTRA = set("unopened default asst assortment select or choose games standard edition".split())


def wording(title, set_, kind):
    """The words that tell this product apart from others of its type, however the shop wrote the title."""
    for r in NOISE:
        title = r.sub(" ", title)
    t = norm(title)
    for r, same in SAME:
        t = r.sub(same, t)
    if re.search(r"first partner illustration", t):
        t, set_ = SET_RE["30th Celebration"].sub(" ", t), ""
    elif re.search(r"\bunova\b", t):  # these only came out for the one pair of sets, which shops may or may not mention
        t, set_ = re.sub(r"\b(?:black bolt|white flare)\b", " ", t), ""
    elif set_ in SET_RE:
        t = SET_RE[set_].sub(" ", t) + " " + norm(set_)
    drop = FILLER | EXTRA | ({"booster"} if kind == "Blister" else set())
    words = {w for w in re.findall(r"[a-z0-9]+", t) if w not in drop and not re.fullmatch(r"0\d\d|m\d[a-z]?|me\d+|sv\d+[a-z]?|swsh\d+|s\d+[a-z]?", w)}
    if not set_ and all(w in GENERIC or w.isdigit() for w in words):  # "3 Pack Blister": only the series says which one it is
        series = next((x for x in ("mega evolution", "scarlet", "sword", "sun", "xy") if re.search(rf"\b{x}\b", norm(title))), "")
        return words | set(series.split()) if series else set()  # too vague to match with anything
    return words


def language(title):
    t = norm(title)
    if re.search(r"chinese|\bchn\b|\bcsv\d|\bcbb\d|\bslim\b|\bgem (?:pack|vol)|terastal gathering|grand gathering|\bm\d+a?f\b", t):
        return "Chinese"
    if re.search(r"korean|\bkor\b", t):
        return "Korean"
    if re.search(r"japan|\bjpn?\b|\bjap\b|\b(?:sv|sm|s)\d+[a-z]\b|\bm\d[a-z]?\b", t):
        return "Japanese"
    return "Japanese" if find_set(t) in JAPANESE else "English"


def find_set(t):
    return next((name for name, r in SET_RE.items() if r.search(t)), "")


def classify(title):
    """-> dict(kind, type, set, lang, key, name); kind is sealed, accessory, or None for things to leave out."""
    # "booster box incl. acrylic case" is still a booster box
    title = re.sub(r"[(\[]?\b(?:incl\w*\.?|with|\+)\s+(?:an? |free )*(?:[\w-]+ ){0,2}(?:acrylic|protector)\b[^)\]]*[)\]]?", "", title, flags=re.I)
    title = re.sub(r"\(mini booster box\)", "", title, flags=re.I)
    t = norm(title)
    if JUNK.search(title) or GRADED.search(title):
        return None
    kind = next((n for n, r in TYPES if r.search(t)), "")
    if SINGLE.search(title) or not kind and not ACCESSORY.search(title):
        return None
    lang, set_ = language(title), find_set(t)
    if ACCESSORY.search(title):
        return dict(kind="accessory", type="Accessories & merch", set=set_, lang=lang, key="", name="")
    # "ETB + booster box" combos are not either product
    forms = [r"elite trainer box", BOX, r"booster bundle"]
    if kind != "Case / multi-buy" and (sum(bool(re.search(f, t)) for f in forms) > 1 or "+" in t and kind in PER_SET):
        kind = "Case / multi-buy"
    promo = re.search(r"first partner|mcdonald|bonus|fun pack|enhance", t)
    if kind in PER_SET and "black bolt" in t and "white flare" in t:
        kind = "Case / multi-buy"
    words = [w for w in re.findall(r"[a-z0-9]+", t) if w not in FILLER]
    if kind in PER_SET and not promo:
        left = [w for w in words if w not in set("booster elite trainer bundle build battle display sleeved 36 30 center centre tcg".split())]
        if not set_ and not [w for w in left if not re.fullmatch(r"\d{1,2}|me\d+|sv\d+|swsh\d+", w)]:
            set_ = ("Mega Evolution" if "mega evolution" in t else "Scarlet & Violet" if "scarlet" in t
                    else "Sword & Shield" if "sword" in t else "Sun & Moon" if "sun " in t else "")
        # half-size boxes are a different product
        if kind == "Booster Box" and re.search(r"\bhalf\b|enhanced|\b18 (?:pack|booster)|18 packs", t):
            return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{set_}|half", name=f"{set_} Half Booster Box")
        if set_:
            return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{set_}", name=f"{set_} {kind}")
    ident = " ".join(sorted(wording(title, set_, kind)))
    return dict(kind="sealed", type=kind, set=set_, lang=lang, key=f"{lang}|{kind}|{ident}" if ident else "", name="")
