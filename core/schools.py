"""The six Yale schools in the game, and the bulldog skins a player can pick.

Keep these lists as the single source of truth: profile choices, the campus
map, and minigame routes all read from here.
"""

# (slug, display name). The slug is stored in the database and used in URLs.
SCHOOLS = [
    ("som", "SOM"),
    ("medicine", "Medicine"),
    ("art", "Art"),
    ("law", "Law"),
    ("environment", "Environment"),
    ("drama", "Drama"),
]

SCHOOL_NAMES = dict(SCHOOLS)

# Places on the map that have minigames but aren't schools (so they can't be a
# home school). Their credits are "social" credits.
SOCIAL_SPOTS = [
    ("gryphons", "Gryphon's Pub"),
]

# Every place a player can visit and earn credits: the six schools, then the rest.
LOCATIONS = SCHOOLS + SOCIAL_SPOTS
LOCATION_NAMES = dict(LOCATIONS)

# Where the bulldog can stand on the dashboard's campus board: every place, plus
# Dean Dan's podium on the Green.
DEAN_SPOT = "dean"
BOARD_SPOTS = [slug for slug, _ in LOCATIONS] + [DEAN_SPOT]

# One emoji per place, shown on its campus-board stop button.
LOCATION_ICONS = {
    "som": "💼",
    "medicine": "🩺",
    "art": "🎨",
    "law": "⚖️",
    "environment": "🌲",
    "drama": "🎭",
    "gryphons": "🍻",
}
SOCIAL_SLUGS = {slug for slug, _ in SOCIAL_SPOTS}

# The bulldog skins a player can pick: one per school, same build, different fur
# and clothes. (slug, label, emoji, outfit). The 3D models live in
# static/js/campus/skins.js under the same slugs, in the same order; the emoji
# stands in for the bulldog where a 3D model would be too big (nav, leaderboard).
AVATARS = [
    ("som", "SOM bulldog", "💼", "Navy quarter-zip, khakis and loafers"),
    ("medicine", "Medicine bulldog", "🩺", "White coat over teal scrubs and a stethoscope"),
    ("art", "Art bulldog", "🎨", "Paint-splattered overalls and a red beret"),
    ("law", "Law bulldog", "⚖️", "Charcoal blazer, burgundy tie and glasses"),
    ("environment", "Environment bulldog", "🌲", "Fleece vest, flannel and a knit beanie"),
    ("drama", "Drama bulldog", "🎭", "Crew blacks and a stage manager's headset"),
]

AVATAR_CHOICES = [(slug, label) for slug, label, _, _ in AVATARS]
AVATAR_EMOJI = {slug: emoji for slug, _, emoji, _ in AVATARS}
AVATAR_OUTFITS = {slug: outfit for slug, _, _, outfit in AVATARS}

# Where each school sits on the dashboard's illustrated New Haven map
# (SVG viewBox 0 0 800 560, north up). Positions follow the real buildings:
#   SOM: Evans Hall, 165 Whitney Ave      Environment: Kroon Hall, 195 Prospect St
#   Law: 127 Wall St                      Drama: University Theatre, 222 York St
#   Art: Green Hall, 1156 Chapel St       Medicine: 333 Cedar St
#   Gryphon's Pub: Hall of Graduate Studies, 320 York St
# `label` is where the name tag sits relative to the pin: "left" or "right".
MAP_PINS = {
    "som": {"x": 600, "y": 128, "label": "right"},
    "environment": {"x": 470, "y": 86, "label": "left"},
    "law": {"x": 352, "y": 222, "label": "right"},
    "gryphons": {"x": 236, "y": 196, "label": "left"},
    "drama": {"x": 228, "y": 344, "label": "left"},
    "art": {"x": 262, "y": 418, "label": "right"},
    "medicine": {"x": 170, "y": 506, "label": "right"},
}
