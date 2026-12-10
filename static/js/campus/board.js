// The dashboard's 3D campus board. Draws the campus (world.js), puts the player's
// bulldog on it, and lets them pick a place: the first pick hops the bulldog there,
// picking it again opens that place's game (or the Dean's tip card).
//
// If WebGL or import maps aren't available this module never runs or returns early,
// and the page keeps its flat SVG map and plain links (see campus_board.html).
import * as THREE from "three";
import { NODES, PLACES, heightAt, hopPoints, shortestPath } from "./layout.js";
import { makeBulldog } from "./models.js";
import { buildWorld } from "./world.js";

const HOP_SECONDS = 0.2, HOP_HEIGHT = 0.26, IDLE_HOP_EVERY = 4.5;
const DEAN = "dean";

function seededRandom(seed) { // mulberry32: the board looks the same on every visit
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Start the 3D board. Any failure, now or later (including a lost WebGL context),
// drops back to the SVG map and plain links: every handler below checks `active()`.
function startBoard(root, data) {
  const stage = root.querySelector(".board-stage");
  const canvas = stage.querySelector("canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return; // no WebGL: keep the SVG map
  }
  const fallBack = (error) => {
    root.classList.remove("is-3d", "is-ready");
    if (error) console.error("Campus board stopped; showing the flat map instead.", error);
  };
  canvas.addEventListener("webglcontextlost", () => fallBack(new Error("WebGL context lost")));
  root.classList.add("is-3d");
  try {
    runBoard(root, data, stage, canvas, renderer, fallBack);
  } catch (error) {
    fallBack(error);
  }
}

function runBoard(root, data, stage, canvas, renderer, fallBack) {
  const active = () => root.classList.contains("is-3d");

  const cheap = matchMedia("(pointer: coarse)").matches || root.clientWidth < 700;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, cheap ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const { animators, placeGroups, clickables } = buildWorld(scene, { rnd: seededRandom(11), cheap, reducedMotion });

  const nameOf = (slug) => (slug === DEAN ? "Dean Dan" : data.places[slug].name);
  const live = root.querySelector(".board-live");
  const announce = (text) => { live.textContent = text; };

  // ---------- Tags and stop buttons ----------
  const tagLayer = stage.querySelector(".board-tags");
  const tags = {};
  for (const slug of Object.keys(PLACES)) {
    const place = data.places[slug];
    const el = document.createElement("div");
    el.className = "tag" + (slug === DEAN ? " is-dean" : "") + (place?.isPassed ? " is-passed" : "");
    const mark = place?.isHome ? " ★" : place?.isPassed ? " ✓" : "";
    let detail = "Ask for a tip";
    if (place) {
      const unit = `${place.isSocial ? "social " : ""}credit${place.credits === 1 ? "" : "s"}`;
      detail = `${place.isHome ? "Home · " : ""}${place.isPassed ? "Passed · " : ""}${place.credits} ${unit}`;
    }
    el.innerHTML = `<span class="tag-name"></span><small></small>`;
    el.querySelector(".tag-name").textContent = nameOf(slug) + mark;
    el.dataset.detail = detail;
    el.querySelector("small").textContent = detail;
    el.addEventListener("click", (e) => { e.stopPropagation(); if (active()) choose(slug); });
    tagLayer.appendChild(el);
    tags[slug] = el;
  }
  const youTag = document.createElement("div");
  youTag.className = "tag tag-you";
  youTag.textContent = "You";
  tagLayer.appendChild(youTag);
  const stops = [...root.querySelectorAll(".board-stop")];

  function markHere(slug) {
    for (const [s, el] of Object.entries(tags)) {
      el.classList.toggle("here", s === slug);
      el.querySelector("small").textContent = s === slug ? (s === DEAN ? "▶ Tap to ask" : "▶ Tap to play") : el.dataset.detail;
    }
    for (const a of stops) {
      const isHere = a.dataset.spot === slug;
      a.classList.toggle("is-active", isHere);
      if (isHere) a.setAttribute("aria-current", "location"); // tells screen readers a press here plays
      else a.removeAttribute("aria-current");
    }
  }

  // ---------- The Dean's tip card ----------
  const card = root.querySelector(".tip-card");
  const closeButton = card.querySelector(".tip-close");
  closeButton.hidden = false;
  card.tabIndex = -1;
  const deanStop = root.querySelector('.board-stop[data-spot="dean"]');
  let opener = null;
  function openCard() {
    if (!card.contains(document.activeElement)) opener = document.activeElement;
    card.classList.add("is-open");
    card.focus({ preventScroll: true });
  }
  function closeCard() {
    const hadFocus = card.contains(document.activeElement);
    card.classList.remove("is-open");
    if (hadFocus) ((opener?.isConnected && opener !== document.body) ? opener : deanStop).focus({ preventScroll: true });
  }
  closeButton.addEventListener("click", closeCard);
  card.addEventListener("keydown", (e) => { if (e.key === "Escape" && card.classList.contains("is-open")) closeCard(); });

  const form = card.querySelector("form");
  const csrf = form.querySelector("input[name=csrfmiddlewaretoken]").value;
  form.addEventListener("submit", async (e) => {
    if (!active()) return; // plain form post
    e.preventDefault();
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const response = await fetch(root.dataset.tipUrl, {
        method: "POST", headers: { Accept: "application/json" }, body: new FormData(form),
      });
      const result = await response.json();
      if (!("tip" in result) && !("error" in result)) throw new Error("unexpected reply");
      const tipText = card.querySelector(".advisor-tip");
      tipText.textContent = result.tip ?? result.error;
      tipText.classList.toggle("advisor-empty", !result.tip);
      const left = result.tipsLeft, label = `${left} tip${left === 1 ? "" : "s"} left today`;
      for (const el of root.querySelectorAll(".advisor-quota, .dean-quota")) el.textContent = label;
      button.disabled = left === 0;
    } catch {
      form.submit(); // fall back to the plain form post
    }
  });

  // ---------- The bulldog ----------
  const { group: dog, body, head, shadow } = makeBulldog(data.skin);
  scene.add(dog);
  const startSpot = PLACES[data.start] ? data.start : DEAN;
  let currentNode = PLACES[startSpot].node;
  let here = startSpot, moving = null, pending = null;
  let yawTarget = 0, idleTime = 0, landTime = 1;
  dog.position.set(NODES[currentNode][0], heightAt(...NODES[currentNode]), NODES[currentNode][1]);
  markHere(here);

  function saveSpot(spot) {
    fetch(root.dataset.spotUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
      body: JSON.stringify({ spot }),
    }).catch(() => {});
  }

  function play(slug) {
    if (slug === DEAN) openCard();
    else window.location.href = data.places[slug].playUrl;
  }

  function arrive(slug, { openTheCard = true } = {}) {
    const [x, z] = NODES[PLACES[slug].node];
    currentNode = PLACES[slug].node;
    dog.position.set(x, heightAt(x, z), z);
    here = slug;
    yawTarget = 0;
    landTime = 0;
    markHere(slug);
    announce(slug === DEAN ? "At Dean Dan. Press again to ask." : `At ${nameOf(slug)}. Press again to play.`);
    saveSpot(slug);
    if (slug === DEAN && openTheCard) openCard();
  }

  function choose(slug) {
    if (moving) {
      pending = slug; // finish this trip first, then go to the newest pick
      return;
    }
    if (slug === here) {
      play(slug);
      return;
    }
    here = null;
    markHere(null);
    closeCard();
    announce(`Heading to ${nameOf(slug)}…`);
    const points = hopPoints(shortestPath(currentNode, PLACES[slug].node));
    if (reducedMotion || points.length < 2) {
      arrive(slug);
      return;
    }
    moving = { slug, points, i: 0, t: 0 };
  }

  for (const a of stops) {
    a.addEventListener("click", (e) => {
      const slug = a.dataset.spot;
      if (!active()) return; // plain link
      if (slug === here && !moving && slug !== DEAN) return; // second press: follow the link to the game
      e.preventDefault();
      if (stage.getBoundingClientRect().bottom < 0) stage.scrollIntoView({ block: "nearest", behavior: "smooth" });
      choose(slug);
    });
  }
  // The tab bar's "Dean" link and the form's redirect both land on #dean.
  for (const a of document.querySelectorAll('a[href$="#dean"]:not(.board-stop)')) {
    a.addEventListener("click", (e) => {
      if (!active() || new URL(a.href).pathname !== window.location.pathname) return;
      e.preventDefault();
      stage.scrollIntoView({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
      choose(DEAN);
    });
  }

  // Tap a building on the board.
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!active() || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    let o = raycaster.intersectObjects(clickables, true)[0]?.object;
    while (o && !o.userData.slug) o = o.parent;
    if (o) choose(o.userData.slug);
  });

  // ---------- Camera: fit the board's width and height ----------
  const viewDir = new THREE.Vector3(0, 0.78, 0.63).normalize();
  let width = 1, height = 1;
  function fitCamera() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const narrow = width < 700;
    const [halfW, halfH] = narrow ? [7.1, 9.0] : [10.0, 9.5];
    const target = narrow ? new THREE.Vector3(-0.6, 0, 1.2) : new THREE.Vector3(0.4, 0, 1.0);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tanH = tanV * camera.aspect;
    camera.position.copy(target).addScaledVector(viewDir, Math.max(halfW / tanH, halfH / tanV) * 0.93);
    camera.lookAt(target);
  }
  new ResizeObserver(fitCamera).observe(stage);
  fitCamera();

  const projected = new THREE.Vector3();
  function placeTag(el, x, y, z) {
    projected.set(x, y, z).project(camera);
    const hidden = projected.z > 1 || Math.abs(projected.x) > 1.1 || Math.abs(projected.y) > 1.1;
    el.style.display = hidden ? "none" : "";
    if (!hidden) el.style.transform = `translate(${((projected.x + 1) / 2) * width}px, ${((1 - projected.y) / 2) * height}px) translate(-50%, -100%)`;
  }

  // ---------- Animation loop ----------
  function updateDog(t, dt) {
    if (moving) {
      moving.t += dt / HOP_SECONDS;
      while (moving && moving.t >= 1) {
        moving.t -= 1;
        moving.i++;
        if (moving.i >= moving.points.length - 1) {
          const slug = moving.slug;
          moving = null;
          arrive(slug, { openTheCard: !pending || pending === slug });
          if (pending && pending !== slug) {
            const next = pending;
            pending = null;
            choose(next);
          }
          pending = null;
        }
      }
    }
    if (moving) {
      const [ax, az] = moving.points[moving.i], [bx, bz] = moving.points[moving.i + 1], k = moving.t;
      const x = ax + (bx - ax) * k, z = az + (bz - az) * k, ground = heightAt(x, z), lift = 4 * HOP_HEIGHT * k * (1 - k);
      dog.position.set(x, ground + lift, z);
      yawTarget = Math.atan2(bx - ax, bz - az);
      const stretch = 1 + 0.14 * Math.sin(Math.PI * k);
      body.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
      shadow.position.y = -lift / dog.scale.y + 0.012;
      shadow.scale.setScalar(1 - 0.3 * Math.sin(Math.PI * k));
    } else {
      landTime += dt;
      idleTime += dt;
      const { x, z } = dog.position;
      let lift = 0;
      const cycle = idleTime % IDLE_HOP_EVERY;
      if (!reducedMotion && cycle > IDLE_HOP_EVERY - 0.4) {
        const k = (cycle - (IDLE_HOP_EVERY - 0.4)) / 0.4;
        lift = 0.16 * 4 * k * (1 - k);
      }
      dog.position.y = heightAt(x, z) + lift;
      shadow.position.y = -lift / dog.scale.y + 0.012;
      shadow.scale.setScalar(1 - lift);
      const squash = reducedMotion ? 0 : Math.exp(-landTime * 14) * 0.2;
      const breath = reducedMotion ? 1 : 1 + 0.02 * Math.sin(t * 3);
      body.scale.set(1 + squash * 0.5, breath - squash, 1 + squash * 0.5);
      head.rotation.z = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.06;
    }
    let turn = yawTarget - dog.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    dog.rotation.y += reducedMotion ? turn : turn * (1 - Math.exp(-dt * 14));
  }

  let visible = true;
  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; }).observe(stage);
  for (const f of animators) f(0, 0); // set every animated part's starting pose
  let last = performance.now();
  function frame(now) {
    if (!active()) return; // the board fell back to the flat map: stop drawing
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
    last = now;
    if (!visible || document.hidden) return;
    try {
      if (!reducedMotion) for (const f of animators) f(t, dt);
      updateDog(t, dt);
      renderer.render(scene, camera);
    } catch (error) {
      fallBack(error);
      return;
    }
    for (const [slug, el] of Object.entries(tags)) {
      const g = placeGroups[slug];
      placeTag(el, g.position.x, g.position.y + g.userData.top, g.position.z);
    }
    youTag.style.visibility = here && !moving ? "hidden" : "visible";
    placeTag(youTag, dog.position.x, dog.position.y + 1.15, dog.position.z);
  }
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("is-ready")));

  if (window.location.hash === "#dean") choose(DEAN);
}

const root = document.querySelector(".campus-board");
const dataElement = document.getElementById("board-data");
if (root && dataElement) startBoard(root, JSON.parse(dataElement.textContent));
