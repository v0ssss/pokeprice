"""Tests for how the price checker treats shops. Nothing here touches the internet: python3 test_check.py"""
import gzip, json, os, pathlib, tempfile, threading, time, unittest
from datetime import datetime, timezone
from urllib.parse import urlsplit
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock
import requests
import catalog, check, singles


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


class Matching(unittest.TestCase):
    """What catalog.py makes of real titles from shops."""
    CASE = "Case / multi-buy"

    def types(self, want, *titles):
        for title in titles:
            c = catalog.classify(title)
            self.assertEqual(c and c["type"], want, title)

    def test_the_two_products_that_went_wrong(self):
        etb, multi = "English|Elite Trainer Box|30th Celebration", self.CASE
        for title, key in [("Pok\u00e9mon TCG: 30th Celebration Elite Trainer Box", etb), ("Pok\u00e9mon TCG 30th Anniversary Celebrations ETB", etb), ("[LIMIT ONE PER PERSON | PREORDER 16 SEP] 30th Celebration Elite Trainer Box", etb),
                           ("30th Celebration Elite Trainer Box 5-Pack | Pokemon TCG (Mint (M) / Box / Anime)", f"English|{multi}|5 Elite Trainer Box|30th Celebration"),
                           ("30th Celebration Elite Trainer Box 10-Pack | Pokemon TCG (Mint (M) / Box / Anime)", f"English|{multi}|10 Elite Trainer Box|30th Celebration"),
                           ("Prismatic Evolutions Elite Trainer Box", "English|Elite Trainer Box|Prismatic Evolutions")]:
            self.assertEqual(catalog.classify(title)["key"], key, title)
        self.types(None, "Eevee Promo Card SVP-173 Prismatic Evolutions ETB Pokemon SEALED")

    def test_several_sold_together(self):
        self.types(self.CASE, "14x Crown Zenith Booster Packs", "Storm Emeralda Booster Pack x 10 - Japanese Pokemon TCG", "30th Celebration Booster Pack Bulk Lot x100", "Pok\u00e9mon TCG: 30th Celebration 20 Booster Packs",
                   "Black Bolt Booster Pack (10 Packs)", "151 36x Booster Pack Bundle", "[Special Deal] 2 x Scarlet & Violet Booster Bundle", "Evolving Skies Elite Trainer Box (Pair 2 Boxes)", "Temporal Forces - Elite Trainer Box (Twin Pack)",
                   "Mega Evolution ETB Trio", "Paradox Rift Checklane Blister Pair", "Shining Fates Tin Set (SET OF THREE)", "30th Celebration Mini Tin 5-Pack", "Prismatic Evolutions Mini Tin Display (8 Tins)", "Twilight Masquerade Booster Box Options (2x Booster Boxes)",
                   "Silver Tempest Build & Battle Box Display", "Stellar Crown Sleeved Booster Master Carton", "Pitch Black Booster Box Case (6 boxes)")

    def test_a_number_that_counts_whats_in_the_box(self):
        self.types("Booster Box", "Delta Reign Booster Box (36 Packs)", "Delta Reign 36-Pack Booster Box", "Surging Sparks Booster Display 36pk", "Lost Origin 36 Booster Packs Booster Box", "Inferno X Booster Box (30 Packs) Japanese", "Pokemon 151 Booster Box Japanese 20 packs")
        self.types("Booster Bundle", "Pokemon 151 Booster Bundle 6-Pack", "Delta Reign Booster Bundle (6 Packs)", "Pitch Black Booster Bundle Sealed (x6 Boosters)", "Stellar Crown Booster Bundle 6Pk")
        self.types("Blister", "Perfect Order 3-Pack Blister", "Prismatic Evolutions 2 Pack Blister", "Chaos Rising 3 Booster Packs & Charmeleon Promo Card", "Double Crisis Team Magma - 4-Pack Blister")
        self.types("Elite Trainer Box", "Pitch Black Elite Trainer Box - 2x PER PERSON LIMIT", "Obsidian Flames Elite Trainer Box Options (1x Elite Trainer Box)", "Crown Zenith Elite Trainer Box including 10 booster packs")
        self.types("Booster Pack", "Pokemon 151 Booster Pack", "Delta Reign Booster Pack (*Max 5 packs per customer)", "Gem Pack Vol.4 Booster Pack (Single Pack)", "General Mills 2019 Promo 3-Card Booster Pack", "Inferno X Booster Pack Japanese")
        self.types("Tin", "Paradox Clash Tin (5 Pack Tin) (Assorted)")
        self.types("Collection Box", "Mega Greninja Premium Collection Box (8x Boosters)")

    def test_the_same_number_of_the_same_thing_matches(self):
        key = lambda title: catalog.classify(title)["key"]
        self.assertEqual({key(t) for t in ("10x Ascended Heroes Booster Pack", "Ascended Heroes 10 Booster Packs", "Ascended Heroes Booster Pack (10 Packs)", "Ascended Heroes Booster Pack x10")}, {f"English|{self.CASE}|10 Booster Pack|Ascended Heroes"})
        self.assertNotEqual(key("10x Ascended Heroes Booster Pack"), key("10x Ascended Heroes Booster Bundle"))
        self.assertNotEqual(key("Mega Evolution Elite Trainer Box (Pair)"), key("Scarlet & Violet Elite Trainer Box (Pair)"))
        self.assertEqual(catalog.classify("Ascended Heroes 10 Booster Packs")["name"], "Ascended Heroes Booster Pack \u00d7 10")

    def test_leaves_out_what_isnt_new_and_sealed(self):
        self.types(None, "Greninja Celebrations ETB Promo SWSH144 Sealed", "Team Rocket's Wobbuffet (203) - Destined Rivals Elite Trainer Box Promo", "30th Celebration Day UPC Promo Set: Pikachu ex 107 & Espeon ex 108",
                   "Pikachu ex (Night) | 30th Celebration UPC Promo (English)", "Umbreon ex 110 MEP 30th Anniversary UPC Promo Sealed", "Mythical Collection Promo Keldeo XY118 LP",  # promo cards
                   "Pokemon - EMPTY Elite Trainer Box (Assorted)", "Empty Pokeball Tin - no packs", "Pokemon 151 Booster Bundle Code Card", "50x Prismatic Evolutions PTCGL Codes",  # empty boxes and code cards
                   "30th Celebration Elite Trainer Box (ETB) (Cosmetic damage)", "Destined Rivals Elite Trainer Box *Minor Defect*", "Prismatic Evolutions Super Premium Collection *Defected Box*", "Destined Rivals ETB (with flaws)", "Stellar Crown Booster Box - Dinged Corner",
                   "151 Booster Box [JP] [SMALL TEAR IN THE PLASTIC]", "151 Booster Bundle Display - Opened Box", "Pikachu World Collection 2000 (Unsealed)", "Meowth VMAX Special Collection (Box MP)",  # damaged or opened
                   "Vibrava Gem Pack Vol 5 10 07 NM", "Gengar #307 Pokemon Chinese Gem Pack 3", "Sylveon - 0915/15 - Chinese Gem Pack 2",  # single cards
                   "Applin #2005 Pokemon Chinese Gem Pack 5", "CGA Graded Pokemon McDonald's Collection #21 Oshawott - Graded 8", "Pok\u00e9mon Birthday Pikachu #24 Holo \u2013 Celebrations Classic Collection",
                   "Pokemon TCG Repack Booster", "2026 Guarded Cherry Pie Pokemon 1-Card Box", "Black Bolt White Flare Bundle Opening #32801 - Random Type",  # made up by a shop
                   "151 Alakazam ex Collection (MI)", "Delta Reign Elite Trainer Box (MI)")  # the shop sells the same thing as FS, MI and DMG

    def test_a_number_can_be_part_of_a_name(self):
        self.types("Deck", "Pok\u00e9mon TCG - 2023 Japanese CLL Trading Card Game Classic Deck Charizard & Ho-Oh ex #001 Charmander")
        self.types("Booster Box", "Chinese Gem Pack Vol #6 Booster Box")
        self.types("Accessories & merch", "Pokemon - Pikachu #553 Pop! Vinyl Figure", "Jolteon #135 - Pokemon Centre Fit Plush")

    def test_keeps_new_and_sealed(self):
        self.types("Elite Trainer Box", "Stellar Crown Elite Trainer Box (Unopened)", "Stellar Crown Elite Trainer Box un-opened", "Stellar Crown Elite Trainer Box (Mint (M) / Box / Anime)", "Stellar Crown Elite Trainer Box with code card", "Stellar Crown Elite Trainer Box (no damage)")
        self.types("Blister", "Ascended Heroes 2-Pack Blister - Erika / Larry Promo (Assorted)", "Fusion Strike 3-Pack Blister - Espeon Promo")
        self.types("Ultra / Super Premium", "Scarlet & Violet Promos Charizard ex Ultra-Premium Collection", "30th Celebration UPC")
        self.types("Booster Pack", "Pokemon TCG YU NAGABA Promo Pack Eevee's card Japanese")
        self.types("Booster Box", "Mega Symphonia Booster Box (no shrink) - Japanese")
        self.types("Collection Box", "Pokemon Trading Card Game Iono Premium Tournament Collection",  # "trading" has "ding" in it
                   "Pokemon TCG Ascended Heroes Mega ex Boxes (Meganium/Emboar/Feraligatr) (Mint (M) / Box / Anime)")

    def test_leaves_out_other_games(self):
        self.types(None, "Pokemon Marvel Super Heroes Commander Deck Avengers Assemble", "Pokemon Secrets of Strixhaven Lorehold Prerelease Pack", "Pokemon Teenage Mutant Ninja Turtles Play Booster Display", "Harry Potter & the Sorcerer's Stone Collectible Cards Booster Box", "TOMY Haikyu VOBACA BREAK Vol 2 English TCG - SINGLE Booster Pack")
        self.assertIsNone(catalog.classify("Pokemon Glorious Victors Booster Box [1st Edition]", "https://cardtradersaustralia.com.au/products/pokemon-glorious-victors-booster-box-1st-edition?variant=1"))
        self.types("Deck", "Pokemon Rival Battle Deck Marnie")
        self.types("Booster Box", "Pokemon Sword & Shield Base Set Booster Box", "Alter Genesis Booster Box (Sealed)")

    def test_accessories_arent_sealed_products(self):
        self.types("Accessories & merch", "Ultra Pro - First Partner Pack Accessory Bundle", "Desacne Premium Booster Box Collectible Hard Stack 2 Pack", "Ultra Pro Black Showcase Vault - Graded Slab Storage & Travel Case", "Pokemon - Panels Pencil Case",
                   "LPG Card Case 3200 Count (White)", "Pikachu Villain Figurines - Box (Set of 7)", "3DS Pok\u00e9mon Y in box Tested AUS PAL")
        self.types("Accessories & merch", "Pokemon - Pikachu Deluxe Collector Statue", "Pok\u00e9mon - Pikachu Bento Box 650ml", "Pokemon PLAMO COLLECTION 63 SELECT SERIES Dialga")
        self.types("Collection Box", "Mega Lucario ex Premium Figure Collection", "Ascended Heroes Deluxe Pin Collection Box", "Black Bolt Tech Sticker Blister")  # these come with packs
        self.types("Ultra / Super Premium", "Mega Charizard X ex Ultra-Premium Collection (UPC) with Acrylic Case")
        self.types("Collection Box", "Detective Pikachu - Charizard GX Case File", "Pokemon TCG Detective Pikachu On The Case Figure Collection")  # called a case, but one box
        self.types(self.CASE, "Lumiose City Mini Tin Case", "Chaos Rising Sleeved Booster Case (Sealed)")

    def test_one_page_can_sell_a_box_and_a_pack(self):
        self.types("Booster Pack", "Pokemon TCG Inferno X Booster Box M2 Japanese Booster Pack", "Cyber Judge Booster Box (Japanese SV5M) (Booster pack)", "Fusion Strike Booster Box or Single Booster Pack (Booster Pack)", "Japanese Super Electric Breaker sv8  Pack from a Booster Box")
        self.types("Booster Box", "Fusion Strike Booster Box or Single Booster Pack (Booster box)", "Mega Symphonia [M1S] Booster Packs/Box (Booster Box (30 Packs))")

    def test_products_that_only_sound_the_same(self):
        self.assertNotEqual(catalog.classify("Lost Origin Build & Battle Box")["key"], catalog.classify("Lost Origin Build & Battle Stadium")["key"])
        self.assertEqual(catalog.classify("Pokemon Gem Pack Vol.6 Booster Box (S-Chinese)")["key"], catalog.classify("Chinese Gem Vol 6 Booster Box CBB6C")["key"])

    def same(self, *titles):
        keys = {catalog.classify(t)["key"] for t in titles}
        self.assertEqual(len(keys), 1, keys)
        return keys.pop()

    def test_one_product_however_its_written(self):
        three = self.same("Delta Reign Three Booster Blister", "Delta Reign 3 Pack Blisters", "Delta Reign 3pk Booster Blister", "Delta Reign Triple Blister", "Pokemon TCG Mega Evolutions 6 Delta Reign Three Booster Blister",
                          "Delta Reign 3 Pack Blister (Random Promo)", "Delta Reign 3-Pack Blister | Pokemon TCG (Mint (M) / Blister pack / Anime)")
        one = self.same("Delta Reign Checklane Blister", "Delta Reign Single Pack Blister", "Delta Reign Blister Pack", "Delta Reign Blister Pack (Random Artwork)")
        self.assertNotEqual(one, three)
        self.assertNotEqual(three, self.same("Mega Evolution Three Booster Blister (Psyduck)", "Mega Evolution 3 Booster Packs & Psyduck Promo Card"))
        self.same("Team Rocket Tin (Mewtwo ex)", "Team Rocket Tin (Team Rocket's Mewtwo ex)", "Team Rocket's Mewtwo ex Collector Tin")
        self.same("Ascended Heroes Mini Tin (Single Tin (Random))", "Ascended Heroes Mini Tins (Assorted)", "Ascended Heroes Mini Tin (Random Design)")
        self.same("Black Bolt Tech Sticker Blister", "Black Bolt Tech Sticker Collection", "Black Bolt Tech Sticker/3-pack Blister")
        self.same("Gemstone 2 'Eevee' - Pokemon TCG Booster Box (Simplified Chinese)", "Pokemon Chinese Gem Pack Vol 2 Booster Box", "Gem Pack Vol. 2 [CBB2C] Booster Packs/Box (Booster Box (15 Packs)) Chinese")
        self.same("Munikis/Nihil Zero Booster Box - Japanese", "Pokemon TCG: Mega Nullifying Zero M3 Booster Box (Japanese)")
        self.assertNotEqual(catalog.classify("Hidden Fates Tin (02. Gyarados-GX)")["key"], catalog.classify("Hidden Fates Tin (03. Raichu-GX)")["key"])
        self.assertNotEqual(catalog.classify("Dragonite V or Hoopa V Box (01. Dragonite V)")["key"], catalog.classify("Dragonite V or Hoopa V Box (02. Hoopa V)")["key"])  # the number is all there is
        self.types(self.CASE, "Mega Charizard ex X and Y Tin (1 each)")

    def test_sets_and_bundles_keep_apart(self):
        key = lambda t: catalog.classify(t)["key"]
        for a, b in (("Scarlet & Violet Booster Pack Art Bundle [Set of 4]", "Sword and Shield Base Set Booster Pack Art Bundle [Set of 4]"),  # only the series says which one it is
                     ("Scarlet & Violet Booster Box x6 CASE", "Sword & Shield Booster Box x6 CASE"), ("Mega Evolution Half Booster Box", "Scarlet & Violet Half Booster Box"), ("Mega Evolution Fun Pack", "Scarlet & Violet Fun Pack"),
                     ("Chaos Rising ETB + Booster Bundle", "Chaos Rising - Bundle (Booster Box, Elite Trainer Box, Booster Bundle)"),
                     ("30th Celebration Ultra-Premium Collection Day + Night", "30th Celebration Ultra-Premium Collection Day / Night")):  # both, or one of them
            self.assertNotEqual(key(a), key(b), a)
        self.same("Unova Heavy Hitters Premium Collection", "Unova Heavy Hitters Premium Collection | 12 Booster Packs + Foil Promos + Oversize Card")
        self.same("Gem Pack Vol. 3 [CBB3C] Booster Packs/Box (Booster Box (18 Packs)) Chinese", "Pokemon Chinese Gem Pack Vol 3 Booster Box")
        self.same("CSV9.5C Grand Gathering Coin Box (Glaceon)", "Terastal Grand Gathering Coin Box (Glaceon) Chinese")
        self.assertNotEqual(key("S-Chinese Pokemon Csv10.5c Slim Booster Box"), key("S-Chinese Pokemon Csv10.6c Slim Booster Box"))
        self.assertEqual(catalog.classify("Prismatic Evolutions ETB | Surging Sparks Booster Box + 3 Booster Packs")["type"], "Case / multi-buy")

    def test_a_base_set_is_its_series(self):
        scarlet = self.same("Scarlet & Violet Booster Box", "SV01 Base Set Booster Box", "Scarlet & Violet Base Booster Box", "Scarlet & Violet Base Set Booster Box | Pokemon TCG (Mint (M) / Box / Anime)")
        sword = self.same("Sword & Shield 1 Base Set - Booster Box", "SWSH01 Base Set Booster Box")
        self.assertEqual(len({scarlet, sword, self.same("Sun & Moon Base Set Booster Box"), self.same("Mega Evolution Base Booster Box"), self.same("Pokemon Base Set Booster Box"), self.same("XY Base Set Booster Box")}), 6)

    def test_corrections(self):
        fixes = {"wrong": {"https://a.au/p/1": "151 Booster Bundle", "https://a.au/p/2?variant=7": "151 Booster Pack", "https://a.au/p/3": None},
                 "names": {"English|Booster Bundle|Pok\u00e9mon 151": "The 151 bundle"}, "same": {"English|Booster Pack|bar booster foo": "English|Booster Pack|Stellar Crown"}, "split": [{"product": "English|Tin|151 tin", "words": "Mew", "name": "Mew tin"}]}
        with mock.patch.object(catalog, "FIXES", fixes):
            self.assertEqual(catalog.classify("Mystery thing", "https://a.au/p/1?variant=5")["name"], "The 151 bundle")
            self.assertEqual(catalog.classify("151 Booster Box", "https://a.au/p/2?variant=7")["type"], "Booster Pack")
            self.assertEqual(catalog.classify("151 Booster Box", "https://a.au/p/2?variant=8")["type"], "Booster Box")
            self.assertIsNone(catalog.classify("151 Booster Box", "https://a.au/p/3"))
            self.assertEqual(catalog.classify("Foo Bar Booster Pack"), catalog.classify("Stellar Crown Booster Pack"))  # the same product, as another shop wrote it
            fixes["split"][0]["product"] = catalog.classify("151 Tin")["key"]
            fixes["split"][0]["words"] = "tin"
            self.assertEqual((catalog.classify("151 Tin")["key"], catalog.classify("151 Tin")["name"]), (fixes["split"][0]["product"] + "|tin", "Mew tin"))

    def test_the_corrections_file(self):
        fixes = catalog.FIXES
        self.assertEqual(set(fixes), {"wrong", "names", "same", "split"})
        for link, title in fixes["wrong"].items():
            self.assertRegex(link, r"^https://[\w.-]+/\S+$")
            c = title and catalog.work_out(title)
            self.assertTrue(title is None or c["key"] or c["kind"] == "accessory", title)  # what it's corrected to has to be a product
        kinds = {n for n, _ in catalog.TYPES}
        for key in [*fixes["names"], *fixes["same"], *fixes["same"].values(), *(s["product"] for s in fixes["split"])]:
            lang, kind, rest = key.split("|", 2)
            self.assertTrue(lang in ("English", "Japanese", "Chinese", "Korean") and kind in kinds and rest, key)
        for s in fixes["split"]:
            self.assertEqual(set(s), {"product", "words", "name"})
        for other, product in fixes["same"].items():
            self.assertNotIn(product, fixes["same"], f"{other} should go straight to the last one")
            self.assertNotIn(other, fixes["names"], "its name belongs with the product it's part of")


class Prices(unittest.TestCase):
    """Prices that can't be right. The numbers are made up."""

    def left(self, *listings, key="k"):
        items = {str(n): {"price": p, "status": s, "key": key} for n, (p, s) in enumerate(listings)}
        return [i["price"] for i in check.believable(items).values()]

    def test_nothing_costs_9999_or_more(self):
        self.assertEqual(self.left((9999, "sold"), (9998.99, "sold"), (120000, "in"), (9999, "preorder"), (12500, "listed"), (300, "in")), [None, 9998.99, 300])
        self.assertEqual(self.left((9999, "sold"), key=""), [None])  # also when we can't match it to anything

    def test_sold_out_and_far_outside_the_normal_range(self):
        normal = [(200, "in"), (220, "sold"), (240, "in")]
        for price, want in ((0.25, None), (9.99, None), (30, 30), (220, 220), (1000, 1000), (1200, None)):
            self.assertEqual(self.left(*normal, (price, "sold"))[3], want, price)
        self.assertEqual(self.left(*normal, (5, "in"), (2000, "preorder"))[3:], [5, 2000])  # only sold-out prices are hidden
        self.assertEqual(self.left((60, "sold"), (70, "sold"), (80, "sold"), (440, "in"), (420, "sold"))[4], 420)  # another shop is asking that now
        self.assertEqual(self.left((10, "sold"), (12, "sold"), (900, "sold")), [10, 12, 900])  # too few to say what's normal


class NotOutYet(unittest.TestCase):
    """What a shop can sell before it comes out is a pre-order, whatever the shop calls it. The dates are made up."""

    def setUp(self):
        entry = lambda name, day, **more: {"name": name, "date": day, "from": "https://press.pokemon.com/x", **more}
        self.dates = catalog.dates([entry("Flowing Fists", "2027-02-06", prerelease="2027-01-23", note="Early at some shops."), entry("Valentine's Box", "2027-01-15"), entry("Pitch Black", "2026-07-17"), entry("151 Mini Tin", "2027-01-15")])
        for module in (catalog, check):
            patch = mock.patch.object(module, "RELEASES", self.dates)
            patch.start()
            self.addCleanup(patch.stop)

    def status(self, title, *day, can=True, tags=""):
        with mock.patch.object(check.time, "time", return_value=datetime(*day, tzinfo=timezone.utc).timestamp()):
            return check.listing({"name": "Toy Shop"}, "https://toys.au/p/1", title, 200.0, can, tags, "")["status"]

    def test_photos_are_only_asked_for_over_https(self):
        photo = lambda image: check.listing({"name": "Toy Shop"}, "https://toys.au/p/1", "Flowing Fists Booster Box", 200.0, True, "", image)["image"]
        self.assertEqual([photo(i) for i in ("http://toys.au/a.jpg?b=http://c", "https://toys.au/a.jpg", "", None)], ["https://toys.au/a.jpg?b=http://c", "https://toys.au/a.jpg", "", ""])

    def test_a_set_comes_out_at_midnight_in_brisbane(self):  # 2 pm the day before in UTC
        before, after = (2027, 2, 5, 13, 59), (2027, 2, 5, 14, 0)
        for title in ("Flowing Fists Booster Box", "Flowing Fists Tin", "Flowing Fists Card Sleeves"):
            self.assertEqual((self.status(title, *before), self.status(title, *after)), ("preorder", "in"), title)
        self.assertEqual(self.status("Flowing Fists Booster Box", *before, can=False), "sold")
        self.assertEqual(self.status("PRE-ORDER Flowing Fists Booster Box", *after), "preorder")  # the shop still says so
        self.assertEqual(self.status("Pitch Black Booster Box", *before, tags="preorder"), "in")  # old tags are ignored once it's out
        self.assertEqual(self.status("Flowing Fists Booster Box Japanese", *before), "in")  # the date is for the English one

    def test_one_product_has_a_date_too(self):
        before, after = (2027, 1, 14, 13, 59), (2027, 1, 14, 14, 0)
        for title in ("Pok\u00e9mon TCG: Valentine\u2019s Day Box", "Pokemon TCG Valentines Box", "Valentine\u2019s Day Box Case (Unopened)", "Pokemon Valentine's Box (Lugia)", "Pokemon 151 Mini Tin"):
            self.assertEqual((self.status(title, *before), self.status(title, *after, tags="Pre-Order")), ("preorder", "in"), title)
        for title in ("Pokemon Kangaskhan ex Box", "Pokemon 151 Booster Bundle", "Pokemon 151 Tin", "Pokemon Kanto Mini Tin"):  # not those
            self.assertEqual(self.status(title, *before), "in", title)
        self.assertEqual([self.status("Pokemon Kangaskhan ex Box", *before, tags=t) for t in ("preorder", "")], ["preorder", "in"])  # with no set or date, the tags are all there is

    def test_a_products_own_date_beats_its_sets(self):
        own = catalog.dates([{"name": "Pitch Black Ultra-Premium Collection", "date": "2027-03-01"}, {"name": "Flowing Fists Build & Battle Box", "date": "2027-01-23"}])
        for dates in (own + self.dates, self.dates + own):  # wherever it is in the file
            with mock.patch.object(catalog, "RELEASES", dates):
                self.assertEqual([self.status(t, 2027, 2, 1) for t in ("Pitch Black Ultra Premium Collection", "Pitch Black Booster Box", "Flowing Fists Build and Battle Box", "Flowing Fists Booster Box")], ["preorder", "in", "in", "preorder"])

    def test_a_big_shops_page(self):
        page = requests.Response()
        page.status_code, page._content = 200, b'<a href="/p/pokemon-valentines-box"></a> $30.00 <a href="/p/pokemon-kangaskhan-ex-box"></a> $40.00'
        for day, want in ((13, "preorder"), (15, "listed")):
            with mock.patch.multiple(check, get=lambda *_: page), mock.patch.multiple(check.time, sleep=lambda _: None, time=lambda: datetime(2027, 1, day, tzinfo=timezone.utc).timestamp()):
                found = check.fetch_category({"name": "Big", "url": "https://big.au/c?p={page}", "link": "/p/(?P<slug>[a-z-]+)", "wait": 1})
            self.assertEqual([i["status"] for i in found.values()], [want, "listed"])

    def test_what_the_website_gets(self):
        items = [{**catalog.classify(t), "title": t} for t in ("Valentine's Day Box", "Valentine's Box Case", "Pokemon 151 Mini Tin", "Pokemon 151 Booster Bundle", "Pitch Black Booster Box", "Mystery Pokemon Things Box")]
        fists, valentines, pitch, tin = check.calendar(items)
        self.assertEqual(fists, {"name": "Flowing Fists", "date": "2027-02-06", "from": "https://press.pokemon.com/x", "prerelease": "2027-01-23", "note": "Early at some shops.", "lang": "English", "set": "Flowing Fists"})
        self.assertEqual(valentines, {"name": "Valentine's Box", "date": "2027-01-15", "from": "https://press.pokemon.com/x", "lang": "English", "keys": ["English|Case / multi-buy|case valentines", "English|Collection Box|valentines"]})
        self.assertEqual((pitch["set"], tin["keys"]), ("Pitch Black", ["English|Mini Tin|151 mini tin"]))

    def test_a_mistake_is_found(self):
        for name, day in (("Booster Box", "2027-01-15"), ("One Piece Booster Box", "2027-01-15"), ("Flowing Fists", "6 February"), ("Flowing Fists", "2027-02-30")):
            with self.assertRaises(ValueError, msg=name):
                catalog.dates([{"name": name, "date": day}])
        for early in ("2027-02-06", "2027-02-07", "23 January"):
            with self.assertRaises(ValueError, msg=early):
                catalog.dates([{"name": "Flowing Fists", "date": "2027-02-06", "prerelease": early}])


class Singles(unittest.TestCase):
    """Which single card a listing is, for the page that opens pretend packs."""

    def test_a_listing_counts_when_its_number_total_and_name_agree(self):
        for title, want in [
            ("Pikachu ex - 238/191 - Surging Sparks", "590027"), ("Charizard ex (199/165) [Scarlet & Violet: 151] (Near Mint Holofoil)", "517045"), ("Iono SIR PAL 269/193 NM", "497689"),
            ("Bulbasaur 001/165 (Near Mint Reverse Holofoil)", "502552r"), ("Bulbasaur - 1/165 [Scarlet & Violet 151]", "502552"),
            ("Exeggcute 001/131 Master Ball Pattern", "610637"), ("Exeggcute 001/131 Pok\u00e9 Ball Foil", "610536"), ("Exeggcute 001/131 (Near Mint Reverse Holofoil)", singles.CARDS[1, 131][0]["id"] + "r"),
        ]:
            self.assertEqual(singles.find("Pokemon " + title)[0], want, title)

    def test_anything_else_is_left_out(self):
        for title in [
            "Charizard ex (199/165) [Scarlet & Violet: 151] (Lightly Played Holofoil)", "Umbreon ex 161/131 HP", "PSA 10 Umbreon ex 161/131", "Umbreon ex 161/131 CGC 9.5", "Pikachu 025/165 Japanese sv2a",
            "Pikachu ex 238/191 x2", "4x Pikachu 025/165", "Umbreon ex 161/131 Jumbo", "Umbreon ex 161/131 Proxy", "Pikachu ex 239/191", "Pikachu ex SSP 238", "Charizard ex 161/131", "Blaziken VMAX 201/198 Chilling Reign",
            "Pikachu ex 238/191 [Chilling Reign]", "Bulbasaur 001/165 Cosmos Holo", "Bulbasaur 001/165 (Near Mint Holofoil)", "Exeggcute 001/131 Friend Ball", "Bulbasaur 001/165 Master Ball", "Surging Sparks Booster Box",
        ]:
            self.assertIsNone(singles.find(title)[0], title)
        self.assertIsNone(singles.find("Pikachu 025/165", "Singles Japanese")[0], "the shop's own tags say so")

    def test_every_card_finds_itself(self):
        for (number, total), cards in singles.CARDS.items():
            for c in cards:
                name = " ".join(sorted(c["words"]))
                self.assertEqual(singles.find(f"{name} {number:03}/{total} {'' if c['set'] == 'Scarlet & Violet' else c['set']}")[0], c["id"], (c, number, total))

    def test_what_a_shop_charges(self):
        seen, shop = {"prices": {}, "missed": []}, {"name": "Card Shop"}
        for title, price, can in [("Pikachu ex 238/191", 900.0, True), ("Pikachu ex 238/191 (NM)", 850.0, True), ("Pikachu ex 238/191 (Damaged)", 10.0, True), ("Pikachu ex 238/191 ", 1.0, False), ("Pikachu ex 238/191", 9999.0, True),
                                  ("Zoroark ex 185/159", 200.0, True), ("Surging Sparks Booster Pack", 7.0, True)]:
            check.listing({**shop, "cards": seen}, "https://cards.au/p/1", "Pokemon " + title, price, can, "", "")
        self.assertEqual(seen, {"prices": {"590027": 850.0}, "missed": ["Pokemon Zoroark ex 185/159"]})
        with mock.patch.object(singles, "find", side_effect=ValueError):  # trouble here costs nothing else
            self.assertIsNone(check.listing({**shop, "cards": seen}, "https://cards.au/p/1", "Pokemon Pikachu ex 238/191", 5.0, True, "", ""))

    def test_a_nasty_title_is_still_quick(self):
        began = time.time()
        for nasty in ("1/" * 150, "0" * 300, "1 " * 150, "238/191 " + "play " * 50, "238/191" + " ball" * 50):
            singles.find("Pikachu ex " + nasty)
        self.assertLess(time.time() - began, 1)


class Dates(unittest.TestCase):
    """The real releases.json, so a slip in it is caught before it goes live."""

    def test_the_file(self):
        entries = json.loads((pathlib.Path(catalog.__file__).parent / "releases.json").read_text(encoding="utf8"))
        self.assertEqual(len({r["name"] for r in entries}), len(entries), "something is in there twice")
        self.assertEqual([r["date"] for r in entries], sorted((r["date"] for r in entries), reverse=True), "newest first")
        for r in entries:
            self.assertLessEqual({"name", "date", "from"}, set(r), r)
            self.assertLessEqual(set(r), {"name", "date", "from", "note", "prerelease"}, r)
            for day in (r["date"], r.get("prerelease", r["date"])):
                self.assertRegex(day, r"^\d{4}-\d\d-\d\d$")
            self.assertRegex(r["from"], r"^https://(press|www)\.pokemon\.com/\S+$", "dates come from Pok\u00e9mon's own pages")
            self.assertTrue("note" not in r or r["note"].endswith("."), r)


class ShopList(unittest.TestCase):
    """The real stores.json, so a slip in it is caught before it goes live."""
    shops = json.loads((pathlib.Path(__file__).parent / "stores.json").read_text(encoding="utf8"))

    def test_every_shop_has_its_own_id(self):
        for s in self.shops:
            self.assertRegex(s.get("id", ""), r"^[a-z0-9]+(-[a-z0-9]+)*$", s["name"])
            self.assertLessEqual(len(s["id"]), 60, s["name"])  # the longest the database takes in watches.shop_id
        for part in ("id", "name"):
            self.assertEqual(len({s[part] for s in self.shops}), len(self.shops), part)

    def test_permissions_are_spelt_right(self):
        for s in self.shops:
            self.assertIn(s.get("permission", "unknown"), check.PERMISSIONS, s["name"])
        self.assertEqual([p for p in (*check.PERMISSIONS, None, "Permitted ") if check.allowed({"permission": p})], ["authorised", "permitted"])
        self.assertFalse(check.allowed({}))

    def test_shops_the_owner_took_out_stay_out(self):
        read = {urlsplit(s["url"]).netloc.removeprefix("www.") for s in self.shops}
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
        with mock.patch.dict(os.environ, {"FEEDS": "toy-shop " + self.store["feed"]}), mock.patch.object(check.subprocess, "run") as run:
            run.return_value.returncode, run.return_value.stdout = 0, "[]"
            check.alone(check.attempt, self.store, None)
        self.assertNotIn("FEEDS", run.call_args.kwargs["env"])
        self.assertNotIn("private", str(run.call_args.args))  # other programs can see these


class Record(unittest.TestCase):
    """What days.json.gz keeps about each product, day by day."""

    def day(self, days, today, *listings):
        """Each listing is (shop, price) in stock, or (shop, price, status)."""
        check.note(days, [{"key": "K", "url": f"https://{shop}/{n}", "store": shop, "price": price, "status": status[0] if status else "in"} for n, (shop, price, *status) in enumerate(listings)], today)
        return days.get("K")

    def test_a_row_only_when_something_changes(self):
        days = {}
        self.assertIsNone(self.day(days, "2027-01-01", ("A", 10.0, "sold"), ("B", 10.0, "preorder")))  # never in stock, so there's nothing to keep
        self.day(days, "2027-01-02", ("A", 10.0), ("A", 12.0), ("B", 9.0))
        self.day(days, "2027-01-03", ("A", 10.0), ("B", 9.0))
        self.day(days, "2027-01-04", ("A", 10.0), ("B", 9.0), ("C", 9.0))
        self.day(days, "2027-01-05", ("A", 10.0, "sold"))
        self.day(days, "2027-01-06")  # nobody lists it any more
        self.assertEqual(self.day(days, "2027-01-07", ("A", 11.0)), [["2027-01-02", 9.0, "B", None, 2], ["2027-01-04", 9.0, "B", None, 3], ["2027-01-05"], ["2027-01-07", 11.0, "A", None, 1]])

    def test_one_day_has_one_row(self):
        days = {"K": [["2027-01-01"]]}
        self.day(days, "2027-01-02", ("A", 10.0))
        self.day(days, "2027-01-02", ("B", 8.0))
        self.day(days, "2027-01-02", ("A", 10.0), ("C", 11.0))
        self.assertEqual(self.day(days, "2027-01-02", ("A", 10.0, "sold")), [["2027-01-01"], ["2027-01-02", 8.0, "B", None, 2]])  # the day's lowest, and it did have stock
        self.assertEqual(self.day(days, "2027-01-03", ("A", 10.0, "sold"))[-1], ["2027-01-03"])
        self.assertEqual(self.day(days, "2027-01-03", ("A", 10.0))[-1], ["2027-01-03", 10.0, "A", None, 1])

    def test_the_typical_price(self):  # the same cases as in cloudflare/test.mjs
        four = [("A", 10.0), ("B", 20.0), ("C", 30.0), ("D", 40.0)]
        for more, want in [([], None), ([("D", 45.0), ("E", 50.0, "sold"), ("F", 50.0, "preorder"), ("G", 50.0, "listed")], None), ([("E", 90.0)], 30.0), ([("E", 90.0), ("F", 95.55)], 35.0), ([("E", 90.0), ("A", 95.0), ("A", 96.0), ("A", 97.0)], 30.0)]:
            self.assertEqual(self.day({}, "2027-01-01", *four, *more)[0][3], want, more)
        self.assertEqual(check.typical([10, 20, 30.05, 40.1, 90, 95]), 35.08)

    def test_two_years_are_kept(self):
        days = {"K": [["2024-01-01", 5.0], ["2024-06-01", 6.0], ["2024-12-01"]], "GONE": [["2024-01-01", 5.0], ["2024-02-01"]]}
        self.assertEqual(self.day(days, "2026-12-31", ("A", 7.0)), [["2024-06-01", 6.0], ["2024-12-01"], ["2026-12-31", 7.0, "A", None, 1]])  # the first still holds at the start
        self.assertNotIn("GONE", days)

    def test_better_matching(self):
        now = lambda key, price, store="A", status="in": (key, {"price": price, "store": store, "status": status})
        first = lambda: {"K": [["2027-01-01", 9.0], ["2027-01-02", 4.0], ["2027-01-03", 4.0, "A", None, 1], ["2027-01-04", 4.0, "B", None, 1]], "OLD": [["2027-01-01", 3.0, "A", None, 1]]}
        for moves, want in [
            ({"K": [now("K", 9.0), now("NEW", 4.0)]}, {"K": [["2027-01-01", 9.0], ["2027-01-04", 4.0, "B", None, 1]], "OLD": first()["OLD"]}),  # only that shop's price
            ({"K": [now("K", 9.0), now(None, 4.0, status="sold")]}, first()),  # a sold out price was never in the record
            ({"K": [now("NEW", 9.0), now("NEW", 4.0), now("OTHER", 5.0)]}, {"NEW": first()["K"], "OLD": first()["OLD"]}),  # a new name for the same product
            ({"K": [now("OLD", 9.0)]}, {"K": first()["K"][1:], "OLD": first()["OLD"]}),  # that product has a record of its own
            ({"OLD": [now(None, 3.0)], "NEVER": [now("K", 1.0)]}, {"K": first()["K"]}),
        ]:
            days = first()
            check.rematch(days, moves)
            self.assertEqual(days, want, moves)

    def test_the_short_history(self):
        self.assertEqual(check.changes([["2027-01-01", 9.0], ["2027-01-02", 9.0, "A", None, 1], ["2027-01-03"], ["2027-01-04", 9.0, "B", None, 1], ["2027-01-05", 8.0, "B", None, 1]]), [["2027-01-01", 9.0], ["2027-01-05", 8.0]])
        self.assertEqual(len(check.changes([[f"day {n}", n] for n in range(1, 200)])), 90)

    def test_days_start_at_midnight_in_brisbane(self):
        self.assertEqual([check.local_day(t) for t in (1798639199, 1798639200)], ["2026-12-30", "2026-12-31"])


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

    def test_the_permission_switch(self):
        self.allow(open="permitted", slow="asked", broken="authorised")
        data = self.run_once()
        self.assertEqual({r["name"] for r in data["releases"]}, {r["name"] for r in catalog.RELEASES})  # the site gets the dates with the prices
        self.assertIn("2 of 4 shops would be left out", self.log)  # slow and shut
        self.assertEqual({n: s["id"] for n, s in data["stores"].items()}, {h: h[:-3] for h in self.shops})
        self.assertTrue([u for u in self.asked if "slow.au" in u])  # off: everything is read as before

        for h in data["stores"].values():
            h["at"] = 1  # everything is due again
        self.save("docs/data.json", data)
        data = self.run_once(PERMITTED_ONLY=True)
        self.assertIn("2 of 4 shops are left out", self.log)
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

    def test_single_cards_are_kept_for_a_few_days(self):
        now = int(time.time())
        had = lambda ago: {"at": now - ago * 86400, "prices": {"590027": 850.0}, "missed": []}
        self.save("docs/card-shops.json", {"open.au": had(0), "broken.au": had(1), "slow.au": had(0), "shut.au": had(0), "gone.au": had(0)})
        self.run_once()
        kept = json.loads((self.root / "docs/card-shops.json").read_text(encoding="utf8"))
        # read again without any, can't be read right now, and asks to be left alone or isn't on the list
        self.assertEqual(set(kept), {"broken.au"})
        self.save("docs/card-shops.json", {"broken.au": had(4)})
        self.run_once()
        self.assertEqual(json.loads((self.root / "docs/card-shops.json").read_text(encoding="utf8")), {})

    def test_a_wrong_match_takes_its_price_with_it(self):
        key = "English|Booster Bundle|Pok\u00e9mon 151"
        old = lambda title, price, n, **more: {"status": "in", "title": title, "price": price, "image": "", "since": 1, "store": "broken.au", "url": f"https://broken.au/{n}", "kind": "sealed", "key": key, **more}
        self.save("docs/data.json", {"items": [old("Pokemon 151 Booster Bundle", 90.0, 1), old("Pokemon 151 Booster Bundle *Minor Defect*", 40.0, 2), old("Pokemon 151 Booster Bundle", 12000.0, 3), old("Pokemon 151 Booster Bundle", 9999.0, 4, status="sold")], "stores": {}})
        self.save("docs/history.json", {key: [["2026-12-01", 95.0], ["2026-12-02", 40.0]]})
        data = self.run_once()
        self.assertEqual({i["url"][-1]: i["price"] for i in data["items"] if i["store"] == "broken.au"}, {"1": 90.0, "4": None})
        history = json.loads((self.root / "docs/history.json").read_text(encoding="utf8"))[key]
        self.assertEqual([p for _, p in history], [95.0, 90.0])  # never 40, and no 9,999 or 12,000

    def test_the_daily_record(self):
        key, record, days = "English|Booster Bundle|Pok\u00e9mon 151", self.root / "docs/days.json.gz", lambda: json.loads(gzip.decompress(record.read_bytes()))
        old = {"status": "in", "title": "Pokemon 151 Booster Bundle", "price": 50.0, "image": "", "since": 1, "store": "broken.au", "url": "https://broken.au/1", "key": key}
        self.save("docs/data.json", {"items": [old], "stores": {}})
        self.save("docs/history.json", {key: [["2026-12-01", 55.0]], "Gone": [["2026-12-01", 5.0]]})
        data, today = self.run_once(), check.local_day(time.time())
        self.assertEqual(data["days"], today)
        self.assertEqual({k: days()[k] for k in (key, "Gone")}, {key: [["2026-12-01", 55.0], [today, 50.0, "broken.au", None, 1]], "Gone": [["2026-12-01", 5.0], [today]]})  # it starts from the short history
        self.assertEqual(json.loads((self.root / "docs/history.json").read_text(encoding="utf8"))["Gone"], [["2026-12-01", 5.0]])

        self.save("docs/history.json", {})
        before = days()
        self.assertEqual(self.run_once()["days"], today)
        self.assertEqual(days(), before)  # and from then on it only follows its own
        record.unlink()
        with self.assertRaises(SystemExit):  # never quietly starts again
            self.run_once()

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
