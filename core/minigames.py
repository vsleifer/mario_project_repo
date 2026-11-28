"""Playable minigames, keyed by location slug (see core/schools.py LOCATIONS).

A place with an entry here gets a real game at /play/<slug>/; the others show
the "under construction" page. `max_score` is the server-side range check: it
sits above the best score an honest round can reach, and anything higher is
rejected. Each comment shows how the ceiling was worked out.

`pass_score` is the bar for passing a school on the way to graduation: one
round (your best) at or above it. Games score on different scales, so each has
its own bar. Gryphon's is a social spot, so it has no bar. The bars are first
estimates from play-testing and simulated players; tune them as data comes in.

Games other than Law use the shared page `core/games/game.html` and the shared
engine `static/js/minigame.js`; `script` is the game's own file.
"""

MINIGAMES = {
    "law": {
        "title": "Library Stack",
        "template": "core/games/law_stack.html",
        "credits_label": "Law credits",
        "pass_score": 20,
        # 45 s round; 1 point per book, 2 for a perfect drop; at most ~1 drop/s.
        "max_score": 100,
    },
    "som": {
        "title": "SOMchella",
        "template": "core/games/game.html",
        "script": "js/games/somchella.js",
        "place": "School of Management · Evans Hall courtyard",
        "intro": "The SOMchella main stage is live. Hit each arrow as it reaches the line, using the arrow keys or by tapping its lane. Perfect timing scores more, and a 10-hit streak doubles your points. Pressing when there's no arrow costs a point.",
        "controls": "Use ← ↓ ↑ → or tap the lanes.",
        "over_title": "That's a wrap on the set",
        "credits_label": "SOM credits",
        "has_sound": True,
        "pass_score": 60,
        # 40 s of music at 120 bpm: at most 80 notes, at most 2 points x2 streak = 4 each.
        "max_score": 320,
    },
    "environment": {
        "title": "Sugarbush",
        "template": "core/games/game.html",
        "script": "js/games/sugarbush.js",
        "place": "School of the Environment · Yale-Myers Forest",
        "intro": "Sap is running in the sugar maples. Tap a bucket to collect it: fuller buckets earn more syrup, but a bucket that overflows spills everything. You have 45 seconds.",
        "controls": "Tap or click a bucket, or press keys 1–5.",
        "over_title": "Sap season's over",
        "credits_label": "Environment credits",
        "pass_score": 80,
        # 5 trees; fastest fill is ~1.9 s per bucket; 3 points per full bucket:
        # 45 / 1.9 x 3 x 5 ~ 355.
        "max_score": 400,
    },
    "gryphons": {
        "title": "Last Call at Gryphon's",
        "template": "core/games/game.html",
        "script": "js/games/gryphons.js",
        "place": "Gryphon's Pub · Hall of Graduate Studies",
        "intro": "Round 1 (20 seconds): hold to pour, and let go right at the line for a perfect pint. Round 2 (25 seconds): cups come sliding down the bar, so move to catch them before they fly off the end.",
        "controls": "Round 1: hold Space or press and hold. Round 2: ← → or tap a lane.",
        "over_title": "Last call!",
        "credits_label": "social credits",
        # Pour: >= ~1.8 s per pint, 5 points max -> ~55. Slide: <= ~1.6 cups/s
        # for 25 s, 1 point each -> ~40. Total ~95.
        "max_score": 150,
    },
    "medicine": {
        "title": "Suture Lab",
        "template": "core/games/game.html",
        "script": "js/games/suture.js",
        "place": "School of Medicine · Simulation Center",
        "intro": "Practice your stitches on a suture pad. Drag the needle through each dot in order. Landing close to the center scores double, and finishing an incision earns a bonus. You have 45 seconds.",
        "controls": "Drag with your mouse or finger.",
        "over_title": "Scrubbing out",
        "credits_label": "Medicine credits",
        "pass_score": 100,
        # Each incision: <= 9 stitches x 2 + 5 bonus = 23; a very fast hand
        # needs ~1.5 s plus the 0.8 s pause: 45 / 2.3 x 23 ~ 450.
        "max_score": 600,
    },
    "drama": {
        "title": "Quick Change",
        "template": "core/games/game.html",
        "script": "js/games/quick_change.js",
        "place": "School of Drama · University Theatre, backstage",
        "intro": "Your entrance is coming up and you're not in costume. The card shows who you're playing next: grab only those pieces as the costume rack slides past. A wrong piece costs 3 points and 1.5 seconds, and finishing an outfit fast earns a bonus. You have 45 seconds.",
        "controls": "Tap or click a piece, or press Space when it's in the light.",
        "over_title": "Curtain down!",
        "credits_label": "Drama credits",
        "pass_score": 40,
        # 45 s round; the rack never brings more than one piece per 0.6 s, so at
        # most 75 pieces. Even if every one were needed: 75 x 2 points, plus an
        # outfit (3+ pieces) at most every 3 pieces with a bonus of at most 11:
        # 150 + 25 x 11 = 425.
        "max_score": 450,
    },
    "art": {
        "title": "Spot the Forgery",
        "template": "core/games/game.html",
        "script": "js/games/spot_forgery.js",
        "place": "School of Art · Green Hall gallery",
        "intro": "Someone has swapped a masterpiece for a fake. Compare the original with the forgery and tap every difference: a changed color, a moved or resized shape, or a missing one. A wrong tap costs 2 points. Expose the forgery fast for a bonus, and each new painting is subtler. You have 50 seconds.",
        "controls": "Tap or click the differences in either painting.",
        "over_title": "The gallery is closing",
        "credits_label": "Art credits",
        "pass_score": 50,
        # Each painting: <= 5 differences x 3 + a speed bonus of <= 15 = 30, and
        # it needs the 1.5 s pause plus one tap per difference. A simulated
        # superhuman who finds a difference every 0.3 s scores ~530 in 50 s
        # (a very fast human, 1 s per find, ~230), so 600 leaves headroom.
        "max_score": 600,
    },
}
