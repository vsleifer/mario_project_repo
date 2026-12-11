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
        "intro": "The SOMchella main stage is live for one minute. Hit each arrow as it reaches the line, using the arrow keys or by tapping its lane. Perfect timing scores more, and a 10-hit streak doubles your points. Pressing when there's no arrow costs a point.",
        "controls": "Use ← ↓ ↑ → or tap the lanes.",
        "over_title": "That's a wrap on the set",
        "credits_label": "SOM credits",
        "has_sound": True,
        "pass_score": 90,          # was 60 for a 40 s round; scaled to 60 s
        # 60 s of music at 120 bpm: at most 120 notes, at most 2 points x2 streak = 4 each.
        "max_score": 480,
    },
    "environment": {
        "title": "Sugarbush",
        "template": "core/games/game.html",
        "script": "js/games/sugarbush.js",
        "place": "School of the Environment · Yale-Myers Forest",
        "intro": "Sap is dripping from three sugar maples. Hop your bucket from tree to tree to catch every drop: sap is worth 5 points and the rarer golden drops 10, and catching drops in a row builds a combo up to ×4. Dodge the acorns and pinecones. A drop that hits the snow, or a hazard in your bucket, costs one of your five lives. The drips come faster and faster until you run out.",
        "controls": "Tap the left or right side to hop one tree over, or use ← → (A / D).",
        "over_title": "Out of buckets",
        "credits_label": "Environment credits",
        "pass_score": 80,
        # No clock; five lives; the bucket hops between three trees. Drips speed
        # up to one every 0.3 s at ~70 s and one every 0.05 s by ~2 min, when two
        # drips land too close together to hop between, so every round ends.
        # Sap is worth 5 and gold 10, so a pass is about 16 drops. Simulated
        # players, 1,000 rounds each (median / best): 0.6 s reaction 1,530 /
        # 1,990, 0.45 s 3,200 / 4,480, 0.3 s 3,835 / 5,655, an instant bot
        # 5,245 / 6,135 (longest round 126 s). 10,000 leaves headroom.
        "max_score": 10000,
    },
    "gryphons": {
        "title": "Last Call at Gryphon's",
        "template": "core/games/game.html",
        "script": "js/games/gryphons.js",
        "place": "Gryphon's Pub · Hall of Graduate Studies",
        "intro": "It's a one-minute rush behind the bar. Classmates step up and order a pint, a cider or a soda. Hold the matching tap and let go when the glass reaches the gold line; the drink goes to whoever ordered it. Careful pours and quick service earn bigger tips, and serving in a row multiplies them. Pour something nobody ordered, or leave someone waiting too long, and it costs you.",
        "controls": "Hold a tap (or keys 1–3) to pour; let go at the line.",
        "over_title": "Last call!",
        "credits_label": "social credits",
        # 60 s, no pass mark (a social stop). Simulated bartenders, 150 rounds
        # each (median / best): slow 166 / 282, average 491 / 543, good
        # 656 / 717, an exact bot 747 / 789. 1,000 leaves headroom.
        "max_score": 1000,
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
        "intro": "Your entrance is coming up and you're not in costume. The card shows who you're playing next: grab only those pieces as the costume rack slides past. A wrong piece costs 3 points and 1.5 seconds, and finishing an outfit fast earns a bonus. You have one minute.",
        "controls": "Tap or click a piece, or press Space when it's in the light.",
        "over_title": "Curtain down!",
        "credits_label": "Drama credits",
        "pass_score": 55,          # was 40 for a 45 s round; scaled to 60 s
        # 60 s round; the rack never brings more than one piece per 0.6 s, so at
        # most 100 pieces. Even if every one were needed: 100 x 2 points, plus an
        # outfit (3+ pieces) at most every 3 pieces with a bonus of at most 11:
        # 200 + 34 x 11 = 574.
        "max_score": 600,
    },
    "art": {
        "title": "Spot the Forgery",
        "template": "core/games/game.html",
        "script": "js/games/spot_forgery.js",
        "place": "School of Art · Green Hall gallery",
        "intro": "Someone has swapped a masterpiece for a fake. Compare the original with the forgery and tap every difference: a changed color, a moved or resized shape, or a missing one. A wrong tap costs 2 points. Expose the forgery fast for a bonus, and each new painting is subtler. You have one minute.",
        "controls": "Tap or click the differences in either painting.",
        "over_title": "The gallery is closing",
        "credits_label": "Art credits",
        "pass_score": 60,          # was 50 for a 50 s round; scaled to 60 s
        # Each painting: <= 5 differences x 3 + a speed bonus of <= 15 = 30, and
        # it needs the 1.5 s pause plus one tap per difference. A simulated
        # superhuman who finds a difference every 0.3 s scores ~530 in 50 s, so
        # ~640 in 60 s (a very fast human, 1 s per find, ~280); 750 leaves headroom.
        "max_score": 750,
    },
}
