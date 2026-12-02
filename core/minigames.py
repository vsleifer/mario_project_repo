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
        # No clock: the round ends on the first miss. 1 point per book, 2 for a
        # perfect drop. Books speed up to 900 px/s by the 86th, where the 5 px
        # perfect window lasts ~11 ms, so the pile shrinks to nothing soon
        # after. 200 perfect drops (400) is far past any human round.
        "max_score": 400,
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
        "intro": "Sap is dripping from the sugar maples. Slide your bucket to catch every drop: golden drops are worth 3, and catching drops in a row builds a combo up to ×4. Dodge the icicles and pinecones. A drop that hits the snow, or a hazard in your bucket, costs one of your three lives. The drips come faster and faster until you run out.",
        "controls": "Move with your mouse or finger, or use ← → (A / D).",
        "over_title": "Out of buckets",
        "credits_label": "Environment credits",
        "pass_score": 80,
        # No clock; three lives. Drips speed up to one every 0.3 s at ~70 s, and
        # then the bucket can't always cross the forest in time, so rounds end.
        # Simulated players, 200 rounds each (median / best): 0.45 s reaction
        # 63 / 199, 0.3 s 205 / 390, 0.2 s 251 / 461, an instant and exact bot
        # 350 / 866 (its longest round, 123 s). 1,500 leaves headroom.
        "max_score": 1500,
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
        "intro": "Your patient's vitals are slipping. Drag the needle through each dot in order: every stitch tops the vitals up, a stitch close to the center scores double, and closing an incision gives a big boost. Five perfect stitches in a row build a combo. Each incision has more, smaller dots and drains faster, and the round ends if the vitals flatline. Hitting the wrong dot costs vitals.",
        "controls": "Drag with your mouse or finger.",
        "over_title": "Flatline: scrubbing out",
        "credits_label": "Medicine credits",
        "pass_score": 100,
        # No clock; ends when vitals hit 0. The drain grows by 1.6/s per
        # incision while dots shrink, so rounds end. Simulated players, 200
        # rounds each (median / best): 1 stitch/s within 8 px 100 / 136,
        # 1.5/s 6 px 186 / 222, 2/s 4 px 365 / 430, 3/s 3 px 764 / 966. A bot
        # stitching 8 times a second dead-center scores ~6,500, so 3,000 sits
        # well above any human and still rejects that.
        "max_score": 3000,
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
