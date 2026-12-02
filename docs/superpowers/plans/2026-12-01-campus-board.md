# Campus Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dashboard's flat SVG campus map with a 3D low-poly autumn campus board. The player's bulldog hops between schools on it, and Dean Dan stands on the Green. Phones get a grid of eight big buttons below the board.

**Architecture:**
- **Server side (Django).** It renders the board's HTML: the existing SVG map as a fallback, an 8-button grid of real links, and the Ask the Dean tip card. It also embeds the player's place data with `json_script`.
- **Browser side.** Four plain ES modules under `static/js/campus/` draw the board with a vendored copy of Three.js. There is no build step.
  - `layout.js`: the pure layout data plus path finding, unit-tested with `node --test`.
  - `models.js`: buildings and characters.
  - `world.js`: the scenery.
  - `board.js`: rendering, camera, movement, input and UI.
- **Two small server changes.** A new `Profile.board_spot` field remembers where the bulldog stands. `advisor_tip` learns to answer with JSON as well.

**Tech Stack:** Django 5 / Python 3.13, PostgreSQL, WhiteNoise, Three.js r160 (vendored ES module), Node 22 built-in test runner for the pure JS module.

**Spec:** `docs/superpowers/specs/2026-12-01-campus-board-design.md`

**Visual reference:** `docs/superpowers/specs/2026-12-01-campus-board-mockup.html`, the approved mockup. Its `<script type="module">` holds working code for every building, the bulldog, Dean Dan, the scenery, hopping and camera framing. Port from it: keep its shapes, colors and timings. Drop its test hooks (`window.__worlds`), its desktop "Pick this" and "Phone size" buttons, and its CDN import.

## Global Constraints

- No bundler or build step. Plain ES modules served by WhiteNoise (`CompressedStaticFilesStorage`).
- Three.js **0.160.0** is vendored at `static/js/vendor/three.module.min.js`, with its MIT license beside it. Never load it from a CDN.
- Flat-shaded low-poly only (`MeshLambertMaterial` with `flatShading: true`), with no outlines.
- The bulldog never stops on, or moves along, a road. The only road is Route 34, at z = 8.85 along the board's front edge. No walkway edge touches it.
- No dotted board spaces, pipes, star or coin tiles, dice, or recognizable characters from other games.
- The medical plus sign is teal (`#2a9d8f`), never red.
- Text and controls meet WCAG AA contrast. The canvas is `aria-hidden`; the button grid and the tip card carry all information and actions.
- The 3D board runs only where WebGL and import maps work. Everything else keeps the SVG map, with no error shown.
- Tags are one line (name, plus ★ for the home school or ✓ for passed). The details line shows only on hover or on arrival.
- Ruff must pass, `makemigrations --check` must pass, and the full Django test suite plus `node --test static/js/campus/` must pass.

## Review Focus

1. **A player with no Profile yet** (signed up, skipped setup) opens the dashboard. The board must still load, with the bulldog starting at Dean Dan, and choosing a spot must not crash. *Owned by Task 1 (`test_spot_without_profile_is_ignored`) and Task 4 (`test_board_data_start_is_dean_without_profile`).*
2. **A stale or tampered `board_spot`**, such as a slug renamed later or a value posted by hand. The board must start at the home school instead, and the endpoint must reject unknown slugs. *Owned by Task 1 (`test_start_spot_falls_back_when_saved_spot_is_unknown`, `test_rejects_unknown_spot`).*
3. **The Dean's daily limit or an AI outage during an in-page "Get a tip".** The card must show the friendly message and the right count, never a broken card or a raw error. *Owned by Task 2 (`test_json_limit_returns_429_with_message`, `test_json_outage_returns_503_with_message`).*
4. **A browser without WebGL or import maps.** The SVG map, the eight buttons and the tip card must all still work as plain links and forms. *Owned by Task 4 (`test_fallback_map_and_links_render_without_js`) and the Task 7 verification step.*
5. **Tapping a second place while the bulldog is still hopping.** It must finish its current trip, then go to the newest pick, never teleport or stall. *Owned by Task 3 (`test_hop_points_follow_walkways_only`) and the Task 7 verification step.*

---

### Task 1: Remember where the bulldog stands

**Files:**
- Modify: `core/schools.py` (add board spots)
- Modify: `core/models.py` (`Profile.board_spot`)
- Create: `core/migrations/0006_profile_board_spot.py` (via `makemigrations`)
- Modify: `core/views.py` (add `board_spot` view and `start_spot` helper)
- Modify: `core/urls.py`
- Test: `core/tests.py` (new `BoardSpotTests` class)

**Interfaces:**
- Produces, in `core/schools.py`: `DEAN_SPOT = "dean"` and `BOARD_SPOTS = [slug for slug, _ in LOCATIONS] + [DEAN_SPOT]`.
- Produces, in `core/models.py`: `Profile.board_spot = models.CharField(max_length=20, blank=True, default="")`.
- Produces, in `core/views.py`: `start_spot(profile: Profile | None) -> str`. It returns `profile.board_spot` if that is in `BOARD_SPOTS`; otherwise `profile.home_school`; otherwise `DEAN_SPOT` when there is no profile.
- Produces: `POST /board/spot/` (name `board_spot`), with JSON body `{"spot": "<slug>"}`.
  - On success: `204`, with the spot saved on the user's profile.
  - Unknown or malformed spot: `400` with `{"error": ...}`.
  - No profile: `204`, nothing saved.
  - `GET` returns `405`; a logged-out request redirects to login.

- [ ] **Step 1: Write the failing tests** in a new `BoardSpotTests(TestCase)`. Its `setUp` creates a user with `Profile(home_school="law", avatar="owl")` and logs in.

```python
def test_saves_a_valid_spot(self):
    r = self.client.post(reverse("board_spot"), '{"spot": "drama"}', content_type="application/json")
    self.assertEqual(r.status_code, 204)
    self.assertEqual(Profile.objects.get(user=self.user).board_spot, "drama")

def test_dean_is_a_valid_spot(self):
    self.client.post(reverse("board_spot"), '{"spot": "dean"}', content_type="application/json")
    self.assertEqual(Profile.objects.get(user=self.user).board_spot, "dean")

def test_rejects_unknown_spot(self):
    for body in ['{"spot": "route34"}', '{"spot": 3}', "not json", "{}"]:
        r = self.client.post(reverse("board_spot"), body, content_type="application/json")
        self.assertEqual(r.status_code, 400, body)
    self.assertEqual(Profile.objects.get(user=self.user).board_spot, "")

def test_requires_login_and_post(self):
    self.assertEqual(self.client.get(reverse("board_spot")).status_code, 405)
    self.client.logout()
    r = self.client.post(reverse("board_spot"), '{"spot": "law"}', content_type="application/json")
    self.assertRedirects(r, f"{reverse('login')}?next={reverse('board_spot')}")

def test_spot_without_profile_is_ignored(self):
    Profile.objects.filter(user=self.user).delete()
    r = self.client.post(reverse("board_spot"), '{"spot": "law"}', content_type="application/json")
    self.assertEqual(r.status_code, 204)
    self.assertFalse(Profile.objects.exists())

def test_start_spot_falls_back_when_saved_spot_is_unknown(self):
    profile = Profile.objects.get(user=self.user)
    self.assertEqual(start_spot(profile), "law")          # nothing saved: home school
    profile.board_spot = "old-place"
    self.assertEqual(start_spot(profile), "law")          # stale value: home school
    profile.board_spot = "gryphons"
    self.assertEqual(start_spot(profile), "gryphons")
    self.assertEqual(start_spot(None), "dean")
```

- [ ] **Step 2: Run the tests to verify they fail.** Run `python manage.py test core.tests.BoardSpotTests -v 2`. Expected: errors, because `board_spot` and `start_spot` don't exist yet.
- [ ] **Step 3: Implement the changes:** add the constants, add the model field and run `python manage.py makemigrations core -n profile_board_spot`, write `start_spot` and the `board_spot` view (`@login_required`, `@require_POST`, parsing the JSON like `submit_score` does), and add the URL `path("board/spot/", views.board_spot, name="board_spot")`.
- [ ] **Step 4: Run the tests to verify they pass.** Run `python manage.py test core.tests.BoardSpotTests -v 2`. Expected: all pass. Then run `python manage.py makemigrations --check --dry-run`. Expected: "No changes detected".
- [ ] **Step 5: Commit**

```bash
git add core/schools.py core/models.py core/migrations/0006_profile_board_spot.py core/views.py core/urls.py core/tests.py
git commit -m "Remember where the bulldog stands on the campus board"
```

### Task 2: Ask the Dean answers in JSON and returns to the card

**Files:**
- Modify: `core/views.py` (`advisor_tip`)
- Test: `core/tests.py` (`AdvisorTipTests`)

**Interfaces:**
- Consumes: the existing `_tips_left_today`, `ai.advisor_tip` and `AdvisorTip`.
- Produces two kinds of answer from `POST /advisor/tip/`:
  - **JSON requests** (the `Accept` header contains `application/json`):
    - success: `200 {"tip": str, "tipsLeft": int}`;
    - daily limit reached: `429 {"error": str, "tipsLeft": 0}`;
    - AI unavailable: `503 {"error": str, "tipsLeft": int}`.
    - The error strings are exactly today's messages: "The Dean has given you all of today's tips. Come back tomorrow." and "The Dean is out of the office right now. Please try again later."
  - **Form posts** keep using `messages`, but redirect to `reverse("dashboard") + "#dean"`.

- [ ] **Step 1: Write the failing tests** in `AdvisorTipTests`. Reuse the class's existing `@override_settings` and `@patch("core.ai.request_completion", ...)` patterns.

```python
def test_json_tip_returns_text_and_count(self):        # patched completion returns "A tip."; limit 2
    r = self.client.post(reverse("advisor_tip"), HTTP_ACCEPT="application/json")
    self.assertEqual(r.status_code, 200)
    self.assertEqual(r.json(), {"tip": "A tip.", "tipsLeft": 1})

def test_json_limit_returns_429_with_message(self):    # limit 1, one tip already used
    r = self.client.post(reverse("advisor_tip"), HTTP_ACCEPT="application/json")
    self.assertEqual(r.status_code, 429)
    self.assertEqual(r.json()["tipsLeft"], 0)
    self.assertIn("all of today's tips", r.json()["error"])

def test_json_outage_returns_503_with_message(self):   # side_effect=AdvisorUnavailable; expect core.ai WARNING log
    r = self.client.post(reverse("advisor_tip"), HTTP_ACCEPT="application/json")
    self.assertEqual(r.status_code, 503)
    self.assertIn("out of the office", r.json()["error"])
    self.assertFalse(AdvisorTip.objects.exists())

def test_form_post_returns_to_the_dean_card(self):
    r = self.client.post(reverse("advisor_tip"))
    self.assertEqual(r["Location"], reverse("dashboard") + "#dean")
```

- [ ] **Step 2: Run the tests to verify they fail.** Run `python manage.py test core.tests.AdvisorTipTests -v 2`. Expected: the 4 new tests fail; the existing tests still pass.
- [ ] **Step 3: Implement both kinds of answer in `advisor_tip`.** Use a small helper `_wants_json(request) -> bool` (checks the `Accept` header).
- [ ] **Step 4: Run the tests to verify they pass.** Run `python manage.py test core -v 2`. Expected: everything passes, including the old advisor tests that use `follow=True`.
- [ ] **Step 5: Commit**

```bash
git add core/views.py core/tests.py
git commit -m "Let the Ask the Dean card fetch tips without a page reload"
```

### Task 3: Board layout and path finding (pure JS)

**Files:**
- Create: `static/js/campus/layout.js`
- Create: `static/js/campus/layout.test.mjs`
- Modify: `.github/workflows/ci.yml` (or the workflow file under `.github/workflows/` that defines `lint-and-test`)

**Interfaces:**
- Produces ES exports from `layout.js`, with no Three.js import:
  - `NODES`: `{[id: string]: [x: number, z: number]}`.
  - `EDGES`: `Array<[string, string]>`.
  - `PLACES`: `{[slug: string]: {node: string, pos: [x, z], footprint: [w, d]}}`, covering the seven `LOCATIONS` slugs plus `"dean"`.
  - `ROUTE34_Z = 8.85`.
  - `heightAt(x: number, z: number) -> number`.
  - `shortestPath(fromNode: string, toNode: string) -> string[]`: node ids, both ends included.
  - `hopPoints(path: string[], step = 0.55) -> Array<[x, z]>`.
- Exact values (copied from the approved mockup):
  - `NODES = {a:[-3.6,-4.4], b:[0.2,-4.4], c:[3.2,-4.4], d:[0.2,-1.0], L:[-1.6,-1.0], n:[-3.6,-1.0], e:[-5.4,-1.0], o:[-3.6,4.3], f:[-5.6,4.3], g:[-1.6,4.3], h:[0.2,4.3], k:[0.2,7.55], m:[3.5,7.55], p:[7.6,-1.0], q:[7.6,-4.4], w:[0.2,1.4], v:[2.0,1.4]}`
  - `EDGES = [a-b, b-c, b-d, d-L, L-n, n-e, n-o, f-o, o-g, g-h, d-w, w-h, w-v, h-k, k-m, d-p, c-q, q-p]`
  - `PLACES`: environment `a` (-3.6,-6.2) [3.6,1.6]; som `c` (3.2,-5.9) [2.7,1.7]; law `L` (-1.6,-2.3) [2.4,1.6]; gryphons `e` (-5.4,-2.3) [2.4,1.4]; drama `f` (-5.6,2.9) [2.3,2.0]; art `g` (-1.6,2.9) [2.8,1.6]; medicine `m` (3.5,6.2) [2.4,1.4]; dean `v` (3.1,1.1) [1.4,0.9].
  - `heightAt`: 0.5 where z ≤ -3.9, 0 where z ≥ -3.1, linear in between (Science Hill's slope).

- [ ] **Step 1: Write the failing tests** in `layout.test.mjs`, using `node:test` and `node:assert/strict`.

```js
test("every place sits on a walkway node", () => { for (const p of Object.values(PLACES)) assert.ok(NODES[p.node]); });
test("all nodes are connected", () => { for (const id in NODES) assert.equal(shortestPath("c", id).at(-1), id); });
test("shortest path SOM to Gryphon's", () => assert.deepEqual(shortestPath("c", "e"), ["c","b","d","L","n","e"]));
test("shortest path Law to Dean Dan", () => assert.deepEqual(shortestPath("L", "v"), ["L","d","w","v"]));
test("path to self is one node", () => assert.deepEqual(shortestPath("v", "v"), ["v"]));
test("hop points start and end on the nodes, at most `step` apart", () => {
  const pts = hopPoints(shortestPath("c", "m"));
  assert.deepEqual(pts[0], NODES.c); assert.deepEqual(pts.at(-1), NODES.m);
  for (let i = 1; i < pts.length; i++) assert.ok(Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]) <= 0.55 + 1e-9);
});
test("test_hop_points_follow_walkways_only: no hop point within 0.9 of Route 34", () => {
  for (const a in PLACES) for (const b in PLACES)
    for (const [, z] of hopPoints(shortestPath(PLACES[a].node, PLACES[b].node))) assert.ok(Math.abs(z - ROUTE34_Z) > 0.9);
});
test("Science Hill height", () => { assert.equal(heightAt(0,-5), .5); assert.equal(heightAt(0,0), 0); assert.equal(heightAt(0,-3.5), .25); });
```

- [ ] **Step 2: Run the tests to verify they fail.** Run `node --test static/js/campus/`. Expected: FAIL, because `layout.js` is missing.
- [ ] **Step 3: Implement `layout.js`.** `shortestPath` is Dijkstra over `EDGES`, weighted by Euclidean length. Port `hopPoints` from the mockup's `go()`: split each edge into `max(1, round(len/step))` equal hops, and don't repeat shared nodes.
- [ ] **Step 4: Run the tests to verify they pass.** Run `node --test static/js/campus/`. Expected: all pass.
- [ ] **Step 5: Add a CI step** after "Run tests": first `actions/setup-node@v4` with `node-version: "22"`, then `node --test static/js/campus/`.
- [ ] **Step 6: Commit**

```bash
git add static/js/campus/layout.js static/js/campus/layout.test.mjs .github/workflows/
git commit -m "Add the campus board layout and walkway path finding"
```

### Task 4: Dashboard markup: fallback map, button grid, tip card, board data

**Files:**
- Create: `templates/core/includes/campus_board.html`
- Modify: `templates/core/dashboard.html`. Replace the "Campus map" include, the `<section class="dean">` block and the "Every stop" `<ul class="campus-map">` with one include of `campus_board.html`. Keep the header, the graduation banner and the progress strip.
- Modify: `core/views.py` (`dashboard` context)
- Modify: `static/css/site.css` (board, button grid, tip card and fallback styles; remove `.campus-map` and `.school-tile` rules once unused)
- Create: `static/js/vendor/three.module.min.js` and `static/js/vendor/THREE-LICENSE.txt`
- Test: `core/tests.py`

**Interfaces:**
- Consumes: `start_spot` and `DEAN_SPOT` (Task 1); the `#dean` redirect (Task 2).
- Produces: the DOM contract that `board.js` (Task 7) relies on:
  - `<figure class="campus-board" data-spot-url="{% url 'board_spot' %}" data-tip-url="{% url 'advisor_tip' %}">` containing:
    - `<div class="board-stage" aria-hidden="true"><canvas></canvas><div class="board-tags"></div></div>`, hidden by CSS until the figure has the class `is-3d`;
    - `<div class="board-fallback">{% include "core/includes/campus_map.html" %}</div>`, hidden once `is-3d` is set;
    - `<p class="board-live visually-hidden" aria-live="polite"></p>`.
  - `<nav class="board-stops" aria-label="Campus stops">` with 8 children:
    - for each tile, `<a class="board-stop{% if tile.is_home %} is-home{% endif %}{% if tile.is_passed %} is-passed{% endif %}{% if tile.is_social %} is-social{% endif %}" href="{% url 'play_school' tile.slug %}" data-spot="{{ tile.slug }}">`, holding an icon, the name, and a status line (credits, ★ Home, ✓ Passed, best vs. pass score);
    - then `<a class="board-stop is-dean" href="#dean" data-spot="dean">` labelled "Ask the Dean", with "N tips left today".
  - `<section class="tip-card" id="dean" aria-labelledby="dean-title">`, holding the existing advisor content (latest tip, form posting to `advisor_tip`, quota). It is visible as a normal section without JS; `board.js` turns it into a slide-up sheet with a close button.
  - `{{ board|json_script:"board-data" }}`, where `board = {"start": start_spot(profile), "places": {slug: {"name", "icon", "credits", "isHome", "isPassed", "isSocial", "best", "passScore", "playUrl"}}, "tipsLeft": int}`.
  - `<script type="importmap">{"imports": {"three": "{% static 'js/vendor/three.module.min.js' %}"}}</script>` and `<script type="module" src="{% static 'js/campus/board.js' %}"></script>`.

- [ ] **Step 1: Vendor Three.js.** Run `npm pack three@0.160.0`, then extract `package/build/three.module.min.js` and `package/LICENSE` into `static/js/vendor/` (the license as `THREE-LICENSE.txt`). Delete the tarball. Then check: `head -c 200 static/js/vendor/three.module.min.js` shows a `@license` header naming three.js.
- [ ] **Step 2: Write the failing tests.** Update `test_dashboard_shows_a_tile_for_each_school_and_gryphons`: count `class="board-stop` as 8 (7 places + Dean), and check each place's name and play URL. Then add:

```python
def test_board_data_lists_places_and_start(self):
    r = self.client.get(reverse("dashboard"))
    board = r.context["board"]
    self.assertEqual(set(board["places"]), {slug for slug, _ in LOCATIONS})
    self.assertEqual(board["start"], "law")
    self.assertTrue(board["places"]["law"]["isHome"])
    self.assertEqual(board["places"]["law"]["playUrl"], reverse("play_school", args=["law"]))
    self.assertContains(r, 'id="board-data"')

def test_board_data_start_is_dean_without_profile(self):
    Profile.objects.filter(user=self.user).delete()
    self.assertEqual(self.client.get(reverse("dashboard")).context["board"]["start"], "dean")

def test_fallback_map_and_links_render_without_js(self):
    r = self.client.get(reverse("dashboard"))
    self.assertContains(r, 'class="nh-map"')                       # SVG fallback still rendered
    self.assertContains(r, 'class="board-stop', count=8)
    self.assertContains(r, 'id="dean"')
    self.assertContains(r, f'action="{reverse("advisor_tip")}"')
    self.assertContains(r, "js/vendor/three.module.min.js")
```

  Use `response.context["board"]` for the data assertions. For `test_map_shows_passed_schools_and_how_many_are_left`, also assert `"board-stop is-passed"` with count 2.
- [ ] **Step 3: Run the tests to verify they fail.** Run `python manage.py test core -v 2`. Expected: the new and updated dashboard tests fail.
- [ ] **Step 4: Implement it:** the include, the dashboard change, the `board` context (built from the existing `tiles` loop), and the CSS.
  - Button grid: 2 columns under 700px wide, 4 columns above; at least 48px tall.
  - Tip card: styled like the mockup's `.sheet`.
  - Gold `.is-active` state for the selected button.
  - Make sure `visually-hidden` exists (it's already used by the progress strip).
- [ ] **Step 5: Run the tests to verify they pass.** Run `python manage.py test core -v 2` and `ruff check .`. Expected: all pass.
- [ ] **Step 6: Check it in the browser without the board script.** Start the dev server (`.claude/launch.json` → `django`), log in as a test player, and open `/`. Expected: the SVG map shows, the 8 buttons are links that open games, and "Get a tip" posts and comes back to `/#dean`.
- [ ] **Step 7: Commit**

```bash
git add templates/ core/views.py core/tests.py static/css/site.css static/js/vendor/
git commit -m "Dashboard: campus board shell, eight stop buttons and the Dean's tip card"
```

### Task 5: Buildings and characters (models.js)

**Files:**
- Create: `static/js/campus/models.js`

**Interfaces:**
- Consumes: `import * as THREE from "three"`.
- Produces:
  - `mat(color: string) -> THREE.MeshLambertMaterial`: cached, `flatShading: true`.
  - `textTexture(text, {w, h, font, color, bg}) -> THREE.CanvasTexture`.
  - `buildPlace(slug: string, animators: Array<(t, dt) => void>) -> THREE.Group`, for the seven location slugs plus `"dean"`. Each group sets `userData.top` (the height at which its tag hangs) and faces +z.
  - `makeBulldog(palette = BULLDOG_DEFAULT) -> {group, body, head, shadow}`.
  - `BULLDOG_DEFAULT = {fur:"#e9b66b", furShade:"#c98a3f", muzzle:"#f7e6c4", sweater:"#22336b", backpack:"#e0a526", backpackShade:"#a8740f", shoes:"#f4f1ea"}`. Every bulldog color is read from the palette, so a future skin is a new palette object.
  - Scenery helpers: `makeMaple(rnd, crowns)`, `makePine(rnd)`, `makePumpkin(scale)`, `makeCloud(rnd)`, `makeHouse(rnd)`, `makeCar(color)`. Each returns a `THREE.Group` positioned at its own origin.

- [ ] **Step 1: Port the mockup's builders.** These are `law`, `som`, `environment`, `drama`, `art`, `medicine`, `gryphons`, `dean`, `makeDog` (as `makeBulldog`, with palette lookups instead of literals), `maple`, `pine`, `pumpkin`, `cloud`, the house block from the town branch, and the car block. Keep each one's ambient animation by pushing onto `animators`: SOM's ticker, Drama's bulbs, Environment's turbine, Medicine's turning plus, Gryphon's smoke and sign, and Dean Dan's tassel and head.
- [ ] **Step 2: Add a throwaway preview page** at `static/js/campus/preview.html`. It imports `models.js` through the same import map and lays out one of each builder in a row under a sun light. Run the dev server, open `/static/js/campus/preview.html`, and compare with the mockup. Expected: each building matches its row in the spec's buildings table, and the browser console shows no errors.
- [ ] **Step 3: Delete `preview.html`.**
- [ ] **Step 4: Commit**

```bash
git add static/js/campus/models.js
git commit -m "Add low-poly campus buildings, the bulldog and Dean Dan"
```

### Task 6: The scenery (world.js)

**Files:**
- Create: `static/js/campus/world.js`

**Interfaces:**
- Consumes: `NODES`, `EDGES`, `PLACES`, `ROUTE34_Z`, `heightAt` (Task 3); every `models.js` export (Task 5).
- Produces: `buildWorld(scene: THREE.Scene, {rnd: () => number, cheap: boolean, reducedMotion: boolean}) -> {animators: Array<(t, dt) => void>, placeGroups: {[slug]: THREE.Group}, clickables: THREE.Group[]}`.
  - It adds: lights (hemisphere `#fff1dc`/`#7a6a4a`, plus a sun `#ffd29a` from (-10, 13, 7) with shadows; the shadow map is 2048, or 1024 when `cheap`); the layered slab; Science Hill; brick walkways (`#b9774f`, 0.62 wide, along `EDGES`, following `heightAt`); Route 34 with lane dashes, curbs and 3 cars; the Green with paths, the church and maples; lamp posts (never within 0.75 of Route 34); row houses around the edges; random trees, leaf litter and leaf piles; falling leaves (70, or 35 when `cheap`); clouds; and every place from `PLACES` via `buildPlace`, with two pumpkins at each entrance.
  - It uses a fixed seed (`11`) so the board looks the same on every visit.
  - With `reducedMotion`, it doesn't push the falling-leaf, cloud-drift or car animators.
- [ ] **Step 1: Port the mockup's style-A ground, paths, road, houses (`variant` = "bottom"), trees, leaves and clouds into `buildWorld`.** Drop the B/C style branches and the footbridge.
- [ ] **Step 2: Check it in the browser through Task 7's page** (or a temporary `world-preview.html` like Task 5's, then deleted). Expected: the board matches the mockup's desktop view, with no road anywhere except along the front edge.
- [ ] **Step 3: Commit**

```bash
git add static/js/campus/world.js
git commit -m "Build the autumn campus diorama scenery"
```

### Task 7: The board (board.js): camera, hopping, tags, buttons, tip card

**Files:**
- Create: `static/js/campus/board.js`
- Modify: `static/css/site.css` (tag styles from the mockup's `.tag`, `.tag.here`, `.tag.you`)

**Interfaces:**
- Consumes:
  - the DOM contract and `#board-data` (Task 4);
  - `POST board_spot` (Task 1);
  - the JSON `advisor_tip` (Task 2);
  - `shortestPath`, `hopPoints`, `PLACES`, `heightAt` (Task 3);
  - `makeBulldog` (Task 5);
  - `buildWorld` (Task 6).
- Produces: no exports. It's the page's entry module.

The behavior to build (port from the mockup's `buildWorld` input, label, camera and tick code):

- **Boot.** Create a `WebGLRenderer` inside `try`. On failure, return and leave the fallback showing. On success, add `is-3d` to `.campus-board`.
  - `cheap` is true when `matchMedia("(pointer: coarse)")` matches or the board is under 700px wide.
  - The pixel ratio is capped at 1.5 when `cheap`, otherwise at 2.
  - `reducedMotion` comes from `matchMedia("(prefers-reduced-motion: reduce)")`.
- **Camera.** FOV 32, view direction (0, 0.78, 0.63) normalized, target (0.4, 0, 1.0). Set the distance so that both a half-width of 10.0 and a half-height of 9.5 fit the canvas (the mockup's `place()` with `camMode = "board"` limits), times 0.93.
  - On canvases narrower than 700px, use the tighter limits (half-width 7.1, half-height 9.0) with target (-0.6, 0, 1.2). All seven schools, Dean Dan and Route 34 must stay in view.
  - Refit on `ResizeObserver`.
- **Tags.** One `.tag` per place in `.board-tags`, positioned each frame by projecting `group.position + userData.top`.
  - Text: the name, plus " ★" if `isHome` or " ✓" if `isPassed`; Dean Dan's tag reads "Dean Dan".
  - Second line, shown only on hover or `.here`: the credits text, or "▶ Tap to play" / "▶ Tap to ask" when the bulldog is there.
- **Picking.** A pointer tap on a building (raycast against `clickables`), a tag click, or a click or Enter on a `.board-stop` link all call `choose(slug)`; `preventDefault` the link only when it isn't the second activation.
  - `choose` when the bulldog is already at `slug` and still: play. That means `location.href = playUrl`, or opening the tip card for `"dean"`.
  - `choose` while it's moving: remember only the newest pick, and go there after arriving.
  - Otherwise: hop along `hopPoints(shortestPath(...))`.
- **Hopping.** 0.2 s per hop, arc height 0.26, squash and stretch, the shadow shrinking mid-air, turning toward the travel direction, and facing the camera (yaw 0) on arrival. When idle: breathing, plus a small hop every 4.5 s.
  - With `reducedMotion`: no arc, no idle hop, and the bulldog jumps straight to the destination.
- **On arrival:**
  - mark the tag and the `.board-stop` as `.here` / `.is-active`;
  - set `.board-live` to "At {name}. Press again to play." (or "At Dean Dan. Press again to ask." for the Dean); on departure it said "Heading to {name}…";
  - `fetch(spotUrl, {method:"POST", body: JSON.stringify({spot}), headers: {"Content-Type":"application/json","X-CSRFToken": <csrftoken cookie>}})`, fire-and-forget;
  - for `"dean"`, open the tip card.
- **"You" tag.** Above the bulldog, hidden once it has arrived.
- **Start.** Place the bulldog at `PLACES[data.start].node`. If `location.hash === "#dean"`, `choose("dean")` straight after boot, so the tab bar's Dean link and the form's redirect both land on the open card.
- **Tip card.** When `is-3d`: the sheet slides up over the bottom of the board, with a × close button. Submitting "Get a tip" is intercepted to `fetch` with `Accept: application/json`, then shows `tip` or `error` and updates both quota labels from `tipsLeft`. If the fetch fails, it falls back to a normal form submit.
- **Loop.** Use `requestAnimationFrame`, with `dt` capped at 0.05. Skip rendering when the board is off-screen (`IntersectionObserver`) or `document.hidden`.

- [ ] **Step 1: Implement `board.js` and the tag CSS.**
- [ ] **Step 2: Check it in the browser, desktop size.** Run the dev server and open `/`. Expected:
  - the board looks like the mockup's desktop view;
  - tapping Law's tag makes the bulldog hop there and its tag turns gold, and tapping it again opens `/play/law/`;
  - choosing Drama, then Medicine mid-hop, finishes at Drama and then goes on to Medicine;
  - "Ask the Dean" hops to the Green and the card slides up, and "Get a tip" updates in place;
  - after reloading, the bulldog starts where it last stopped;
  - the console shows no errors.
- [ ] **Step 3: Check it in the browser at phone size.** Use the 375×812 mobile preset, then reload. Expected:
  - all seven schools, Dean Dan and Route 34 are visible above the 2×4 button grid;
  - tapping a button lights it gold and sends the bulldog;
  - the bottom tab bar's "Dean" opens the card.
- [ ] **Step 4: Check the fallbacks.**
  - Turn on reduced motion (emulate `prefers-reduced-motion` in the browser's dev tools). Expected: no hop arcs and no drifting clouds or falling leaves; the bulldog moves at once.
  - Make WebGL unavailable (for example, temporarily throw at the top of the renderer `try`). Expected: the SVG map and the buttons work as plain links.
  - Revert the temporary throw.
- [ ] **Step 5: Run every check.** Run `python manage.py test core -v 2`, `node --test static/js/campus/`, `ruff check .` and `python manage.py makemigrations --check --dry-run`. Expected: all pass.
- [ ] **Step 6: Commit**

```bash
git add static/js/campus/board.js static/css/site.css
git commit -m "Campus board: hop between schools, tags, phone layout and the Dean's card"
```

### Task 8: README and cleanup

**Files:**
- Modify: `README.md` (the project description and a short "Campus board" note: where the code lives, the vendored Three.js version and license, and `node --test static/js/campus/`)
- Modify: `static/css/site.css` (delete the leftover `.dean`, `.advisor-card` and `.campus-map` rules if nothing uses them; keep the `.nh-map` rules for the fallback)

- [ ] **Step 1: Make the edits.** Then run `grep -rn "school-tile\|campus-map\|advisor-card" templates static/css`. Expected: no matches, or only ones still in use.
- [ ] **Step 2: Run every check from Task 7 Step 5.** Expected: all pass.
- [ ] **Step 3: Commit**

```bash
git add README.md static/css/site.css
git commit -m "Document the campus board and remove the old map styles"
```
