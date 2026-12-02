# Campus board: a 3D low-poly campus map

Date: 2026-12-01
Status: draft, awaiting approval
Mockup: [2026-12-01-campus-board-mockup.html](2026-12-01-campus-board-mockup.html) (open it in a browser; it loads Three.js from a CDN, the real build should not)

## Why

The campus map on the dashboard (`templates/core/includes/campus_map.html`) is a flat SVG street map with pins. It works, but it has no depth and no personality. The goal is a map that feels alive: schools with real distance between them, buildings you recognize from their shape alone, the player's character visibly standing on campus, and a cute hop when they pick a place. It should look fun and feel full of personality, in the spirit of a party board game but with our own original look.

## Goals

- A 3D board in a flat-shaded, 90s low-poly style, set in autumn New England.
- Each of the seven places (six schools plus Gryphon's Pub) gets a building with one exaggerated, recognizable trait.
- The player's bulldog student always stands somewhere on campus and hops along walkways to the place the player picks.
- Gentle ambient motion makes the board feel alive.
- Dean Dan becomes a place on the board, so "Ask the Dean" works like visiting a school.
- It works well on phones: all schools visible, with easy, finger-sized ways to pick one.

## Non-goals

- Choosing between bulldog skins. One default skin ships now; five skins come later. Build the model so a skin is just a color palette (see "Bulldog").
- Changing the minigames, scoring, graduation, leaderboard or the AI tip logic.
- Replacing the emoji avatar used in the top bar and profile. It stays as it is for now.
- Free camera control (orbit, pinch-zoom, drag-to-pan).

## Anti-goals (would make this a failure even if it works)

- **The bulldog standing in traffic.** It must never stop on, or walk along, a road. Every place it can stand is a brick walkway.
- **Looking like a copy of an existing game.** No dotted board spaces, pipes, star or coin tiles, dice blocks, or recognizable characters. The references were for mood only.
- **Name tags hiding the buildings.** The buildings' personalities must stay visible.
- **A board that's fiddly on a phone**, such as tap targets too small to hit with a finger.

## Approaches considered

1. **Three.js, with every shape built in code (chosen).** The board, buildings, trees and characters are assembled from boxes, cones and other simple shapes in JavaScript, exactly as in the mockup. Three.js is saved into the repo as a static file. Chosen because it ships what was approved in the mockup, needs no new tools or build step (the repo has none today), and art changes are one-line edits.
2. **Three.js with models made in Blender or MagicaVoxel, loaded as glTF.** Richer art, but someone has to model eight buildings and two characters, and every change goes through the tool. Too heavy for this team and timeline. Hand-made models could later replace a few hero pieces without changing the approach.
3. **A pre-rendered image with 2D sprites on top.** Lightest on phones, but the depth is painted on, the camera can't reframe for phones, and every board change means re-rendering.

## What was decided

### Look and mood

- Flat-shaded low-poly: faceted shapes, flat colors, no outlines. Soft modern rendering from the references was translated into this style.
- Autumn: maples in orange, red, gold and yellow; a few dark evergreens; fallen leaves scattered on the grass; pumpkins by building entrances; leaf piles.
- Warm, low golden-afternoon sun from the front left, casting long soft shadows. A sky gradient from pale blue to warm peach behind the board.
- Yale blue and gold stay as the accents (the bulldog's sweater, tags, buttons, Dean Dan's stole), so it still belongs to the "Bulldog Pep Rally" site style.

### The board

- **A tabletop diorama:** the whole campus sits on one thick slab of earth (grass on top, layered dirt and rock on the sides) floating in the sky, with chunky clouds drifting past, some below the slab.
- **Layout is loosely directional, not a faithful map.** North is up the screen. Rough real-world relationships are kept where they don't hurt the look:
  - Science Hill is a raised terrace at the back, with Environment and SOM on it. Environment sits between Gryphon's Pub and Law (left of center), so Law's tag doesn't cover it. SOM is on the right.
  - Law and Gryphon's Pub are in the middle band, on a cross walkway.
  - The New Haven Green is center-right: a lawn with crossing paths, maples, and a small white church.
  - Drama and Art are in the lower-left band.
  - Medicine is the southernmost school, just above Route 34.
- **One road only: Route 34**, running along the bottom edge of the board as its boundary, with small cars driving both ways. There are no other roads. The bulldog never crosses it.
- **Walkways:** brick-red paths connect every place. The walkway up Science Hill follows the slope.
- **Row houses** (small, muted-color, gabled) sit around the edges of the slab, borrowed from the "college town" direction.
- Lamp posts along the walkways; painted ground lettering ("THE GREEN", "ROUTE 34").
- The positions in the mockup (`N`, `EDGES` and `LOC` in its script) are the approved layout and can be used directly.

### Buildings (one exaggerated trait each)

| Place | Building | Ambient motion |
|---|---|---|
| Law | Grey stone gothic hall with a tall tower, pinnacles, pointed windows, gold scales | — |
| SOM | Glass-and-white modern block | A gold stock ticker scrolls across its front |
| Environment | Timber hall with a barrel-vaulted green roof and solar panels | A wind turbine turns beside it |
| Drama | Red-brick theater with a red curtain entrance and a cream "NOW PLAYING" marquee | Marquee bulbs chase |
| Art | Stacked concrete blocks with red, yellow and blue panels; a giant paintbrush leaning on the wall | — |
| Medicine | Tall white building with teal windows and an entrance canopy | A teal plus sign turns on the roof |
| Gryphon's Pub | Cozy stone pub with a red gable roof and glowing warm windows | Chimney smoke rises; the hanging sign swings |
| Dean Dan | Not a building: Dean Dan on a small stone platform with a wooden podium, on the Green in front of the church | His tassel sways; he slowly looks around |

The medical plus is teal, not red (a red cross is a protected emblem).

### Bulldog (the player's character)

- The user's own design: a blocky bulldog student with a cube head, light muzzle, small underbite teeth, a navy varsity sweater with a white "B", and a gold backpack with straps. It is roughly chibi-proportioned and clearly larger than "to scale".
- **Skins later:** build the model from a palette (fur, fur shade, muzzle, sweater, backpack, backpack shade) so each of the five future skins is a palette swap. Ship one default palette (the mockup's colors).
- **Movement:** picking a place makes the bulldog hop along the walkways by the shortest route, in small bouncy hops (about 0.2 s each, squash and stretch, a soft shadow that shrinks mid-air). It turns to face the direction of travel, and on arrival turns to face the camera. When idle it breathes and does a small happy hop every few seconds.
- If the player picks another place mid-trip, it finishes the current trip and then goes there.
- A small "You" tag floats above it while it's travelling or standing somewhere that isn't a place. It hides once it arrives, because the place's tag turns gold.

### Dean Dan on the board

- A low-poly version of Dean Dan that matches the student's style: older and blockier, with a grey-white muzzle, bushy white eyebrows, a dark gown with a gold stole, and a mortarboard with a gold tassel. The 2D Dean Dan drawing used elsewhere on the site stays.
- He is a place: the bulldog's stop is beside him (not in front, so he isn't hidden).
- Arriving at Dean Dan opens the **tip card**, which slides up from the bottom of the board. It shows the latest tip (the same `AdvisorTip` data as today), a "Get a tip" button, and "N tips left today". It closes with ×. Tapping Dean Dan's tag or button again reopens it.
- The tip card replaces today's "Ask the Dean" section below the map. The bottom tab bar's "Dean" tab should do the same thing as the button: send the bulldog to the Dean and open the card.

### Tags and picking a place

- Each place has a floating tag above its building: one line with the name plus a status mark (★ home school, ✓ passed, otherwise just the name). Tags are small so they don't cover buildings.
- Hovering a tag (desktop) or arriving at a place shows a second line with details (credits, "play", "Tap to play").
- **First tap** on a tag, building, or button sends the bulldog there. **Tapping again** once it has arrived opens that place's game (`/play/<slug>/`), or opens the tip card for Dean Dan.
- Every place the current tiles show must still be shown: home ★, passed ✓, social credits for Gryphon's, credits and best score versus pass score. Statuses come from the server, as today. (All seven places have minigames now; the mockup's "Coming soon" labels were placeholders.)

### Phones

- **The whole campus stays visible.** The camera is framed to fit all seven schools, Dean Dan, and Route 34, fitting both width and height, and cropping only decorative edges.
- **Below the board, a 2×4 grid of big school buttons** (at least 48px tall): icon, name and a status line for each of the seven places, plus "Ask the Dean" as the eighth. Tapping a button works like tapping a tag. The button for where the bulldog is lights up gold.
- These buttons replace today's "Every stop" list.

## Calls made without explicit sign-off (please check)

- **The bulldog remembers where it was.** It starts each visit where the player last sent it, defaulting to their home school (or the Green if they have no profile yet).
- **Reduced motion.** When the device asks for reduced motion, the bulldog moves without hopping (a short glide or instant move), and drifting clouds, falling leaves and other ambient loops stop or slow right down.
- **The same 8-button grid on desktop**, laid out wider (for example 4×2) below the board. This gives keyboard and screen-reader users a plain way to use the map.
- **The tip card on desktop** slides up over the bottom of the board, the same as on phones.
- **Fallback:** if WebGL isn't available or the script fails, show today's SVG map. The button grid works either way, since it's ordinary links and buttons.
- **Keyboard and screen readers.** Each place button is a real link to its game (`/play/<slug>/`), and the Dean button opens the tip card. With the board running, the first activation by any input (click, tap, Enter) sends the bulldog, and the second opens the game, the same two steps for everyone.
  - A polite live region announces each step: "Heading to Law…", then "At Law. Press again to play."
  - With reduced motion on, the bulldog arrives instantly, so the second press works right away.
  - Without JavaScript, or in the fallback, the links simply go straight to the game.
- **Supported devices.** The 3D board runs where WebGL and JavaScript modules with import maps work: roughly iOS/Safari 16.4+ and current Chrome, Edge and Firefox. Everything else gets the SVG fallback (a feature check, not a device list).
  - On small screens, use a cheaper mode: pixel ratio capped at 1.5, a smaller shadow map, and fewer clouds and falling leaves.
  - Target a smooth 30+ fps on a phone about three years old.

## Constraints

- Django templates plus plain static JavaScript; no bundler or build step. Static files are served by WhiteNoise.
- Ship Three.js from the repo's static files rather than a CDN.
- Pin a Three.js version and note its license.
- Text and controls keep meeting WCAG AA contrast, like the rest of the site.
- The canvas is decorative for assistive technology. The button grid and tags carry the real, accessible information and actions.
- Existing tests reference the SVG map (`class="nh-map"`, `class="map-pin"` counts, "Every stop" tiles). They will need updating to match the new markup. Keep equivalent coverage: one entry per place, passed and home states, social credits.
- Keep it light on phones: stop rendering when the board is off-screen or the tab is hidden, cap the pixel ratio, and consider cheaper shadows on small screens.

## Left to the builder

- File and module structure. One module for the board is fine.
- How the server passes tile data to the script (for example `json_script`).
- How the bulldog's last position is saved (for example a field on `Profile` plus a small POST when the bulldog arrives) and whether the dashboard reads it directly.
- Whether "Get a tip" posts the form as today (full page reload, card reopened afterwards) or fetches the tip without a reload.
- Exact colors, sizes and timing, using the mockup as the reference.
- How the map test suite is restructured.
