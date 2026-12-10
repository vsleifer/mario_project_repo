// The graduation ceremony: a ~10 second 3D scene shown over the diploma page when a
// player clicks through to graduate (the page is opened with ?ceremony=1).
//
// The player's bulldog walks across an outdoor autumn stage past Dean Dan, spins in
// a burst of light, comes out in cap and gown, and holds its diploma up while the
// crowd cheers. Then the scene fades away and the diploma page is underneath.
//
// Without WebGL, or with reduced motion, nothing plays and the diploma shows at once.
// Skip with the button or Escape.
import * as THREE from "three";
import { MAPLE, box, buildPlace, makeBulldog, makeDeanDan, makeGraduate, makeMaple, makePine, textTexture } from "./models.js";
import { SKIN_ACCENTS } from "./skins.js";

// The timeline, in seconds.
const T = {
  walkEnd: 3.2,      // the bulldog reaches centre stage
  turnEnd: 3.6,      // ...and turns to the crowd
  morphStart: 3.7,   // spin and light
  swap: 4.6,         // hidden by the light: the outfit changes
  morphEnd: 5.5,
  raiseEnd: 6.0,     // diploma up
  holdEnd: 9.0,      // three seconds of glory
  fade: 0.7,
};
const STAGE_Y = 0.7, DOG_SCALE = 1.9, WALK_FROM = -2.5;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const span = (t, a, b) => clamp01((t - a) / (b - a));
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOutBack = (u) => 1 + 2.70158 * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);

function seededRandom(seed) { // mulberry32: the same crowd every time
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gradientTexture(stops, w, h, radial = false) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const x = cv.getContext("2d");
  const g = radial ? x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2) : x.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- The set ----------

function buildSet(scene, rnd, animators, crowns) {
  scene.background = gradientTexture([[0, "#7fb4dc"], [0.55, "#bcd6e6"], [1, "#f6d6a2"]], 4, 256);
  scene.fog = new THREE.Fog("#f2d9ae", 14, 30);
  scene.add(new THREE.HemisphereLight("#fff1dc", "#7a6a4a", 1.6));
  const sun = new THREE.DirectionalLight("#ffd29a", 2.4);
  sun.position.set(-4, 7, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -3, near: 1, far: 25 });
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: "#8f9a55" }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  for (let i = 0; i < 70; i++) { // fallen leaves on the lawn
    const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.1), new THREE.MeshLambertMaterial({ color: MAPLE[i % MAPLE.length] }));
    leaf.rotation.set(-Math.PI / 2, 0, rnd() * 6);
    leaf.position.set((rnd() - 0.5) * 14, 0.03, -2 + rnd() * 6);
    scene.add(leaf);
  }

  // A gothic hall and autumn trees behind the stage.
  const hall = buildPlace("law", animators);
  hall.scale.setScalar(1.5);
  hall.position.set(-2.2, 0, -6.5);
  scene.add(hall);
  for (const [x, z] of [[-5.2, -2.5], [-4.2, -4.4], [4.6, -3], [5.6, -1.4], [0.8, -5], [-6.4, -0.4], [6.8, 0.6], [3.2, -6], [4.6, -5.2]]) {
    const tree = makeMaple(rnd, crowns);
    tree.scale.multiplyScalar(1.7);
    tree.position.set(x, 0, z);
    scene.add(tree);
  }
  for (const [x, z] of [[-3.4, -5.6], [2.2, -5.8]]) {
    const pine = makePine(rnd);
    pine.scale.multiplyScalar(1.8);
    pine.position.set(x, 0, z);
    scene.add(pine);
  }

  // The stage: a wooden platform with a Yale-blue skirt and a banner overhead.
  const stage = new THREE.Group();
  scene.add(stage);
  box(stage, 6, STAGE_Y, 2.8, "#a8774a", 0, 0, 0);
  // The trim's top stays below the floor's: two faces at one height flicker (z-fighting).
  box(stage, 6.06, 0.05, 2.86, "#6e4a2d", 0, STAGE_Y - 0.07, 0);
  box(stage, 6.04, 0.5, 0.02, "#00356b", 0, 0.08, 1.41);
  for (let i = -5; i <= 5; i++) box(stage, 0.24, 0.12, 0.03, "#ffb81c", i * 0.55, 0.46, 1.42);
  for (const x of [-2.75, 2.75]) {
    box(stage, 0.16, 2.9, 0.16, "#6e4a2d", x, STAGE_Y, -1.1);
    box(stage, 0.24, 0.24, 0.24, "#ffb81c", x, STAGE_Y + 2.9, -1.1);
  }
  box(stage, 5.7, 0.1, 0.1, "#6e4a2d", 0, STAGE_Y + 2.62, -1.1);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.62), new THREE.MeshLambertMaterial({
    map: textTexture("COMMENCEMENT", { w: 1024, h: 152, font: "96px Graduate, Georgia, serif", color: "#ffd36b", bg: "#00356b" }),
    side: THREE.DoubleSide,
  }));
  banner.position.set(0, STAGE_Y + 2.25, -1.08);
  stage.add(banner);
  for (const x of [-2.1, 2.1]) box(stage, 0.04, 0.4, 0.02, "#ffb81c", x, STAGE_Y + 2.32, -1.07);
  return stage;
}

// An amorphous crowd: rows of heads and shoulders in the foreground, facing the stage.
function buildCrowd(scene, rnd) {
  const hair = ["#2b2118", "#3d2b1f", "#5a3b22", "#1b1b22", "#8a5a2e", "#c9a06a", "#6b4a3a", "#2a2a33"];
  const tops = ["#22336b", "#00356b", "#4a4f5c", "#7a1f2b", "#3f6b4a", "#5b6270", "#2f2f3a", "#8a6a4a"];
  const people = [];
  // Low enough that the heads only fill the bottom of the picture, below the stage floor.
  const rows = [{ z: 5.2, y: -0.2, r: 0.36, n: 13 }, { z: 4.4, y: -0.12, r: 0.31, n: 14 }, { z: 3.7, y: -0.05, r: 0.28, n: 15 }];
  for (const row of rows) {
    const width = row.n * row.r * 2.05;
    for (let i = 0; i < row.n; i++) {
      const p = new THREE.Group();
      p.position.set(-width / 2 + (i + 0.5) * (width / row.n) + (rnd() - 0.5) * 0.25, 0, row.z + (rnd() - 0.5) * 0.3);
      const shoulders = new THREE.Mesh(new THREE.SphereGeometry(row.r * 1.35, 7, 5),
        new THREE.MeshLambertMaterial({ color: tops[Math.floor(rnd() * tops.length)], flatShading: true }));
      shoulders.scale.set(1.25, 0.75, 0.8);
      shoulders.position.y = row.y;
      p.add(shoulders);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(row.r, 1),
        new THREE.MeshLambertMaterial({ color: hair[Math.floor(rnd() * hair.length)], flatShading: true }));
      head.scale.set(0.95 + rnd() * 0.15, 1.05 + rnd() * 0.2, 0.95);
      head.position.y = row.y + row.r * 1.55;
      p.add(head);
      scene.add(p);
      people.push({ p, phase: rnd() * 6, rate: 1.4 + rnd() * 1.2, cheer: 0.5 + rnd() * 0.7 });
    }
  }
  return people;
}

// Bits of paper (confetti) or leaves that fall and drift.
function buildFlakes(scene, rnd, count, colors, size, area) {
  const flakes = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.7),
      new THREE.MeshLambertMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
    m.position.set(area.x0 + rnd() * (area.x1 - area.x0), area.y0 + rnd() * (area.y1 - area.y0), area.z0 + rnd() * (area.z1 - area.z0));
    m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    scene.add(m);
    flakes.push({ m, fall: 0.35 + rnd() * 0.5, sway: rnd() * 6, spin: 1 + rnd() * 3 });
  }
  return flakes;
}

function glowSprite(color, size) {
  const map = gradientTexture([[0, "rgba(255,255,255,1)"], [0.25, color], [1, "rgba(255,255,255,0)"]], 128, 128, true);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

// ---------- The show ----------

function play(overlay, data) {
  // A fresh canvas each time: one whose WebGL context was released can't be reused.
  const canvas = overlay.querySelector("canvas").cloneNode();
  overlay.querySelector("canvas").replaceWith(canvas);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    return false; // no WebGL: just show the diploma
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  overlay.hidden = false;
  overlay.classList.remove("is-done");
  document.body.classList.add("ceremony-open");
  const caption = overlay.querySelector(".ceremony-caption");
  const flash = overlay.querySelector(".ceremony-flash");
  const skip = overlay.querySelector(".ceremony-skip");

  const scene = new THREE.Scene();
  const rnd = seededRandom(1701);
  const animators = [], crowns = [];
  buildSet(scene, rnd, animators, crowns);
  const crowd = buildCrowd(scene, rnd);
  const leaves = buildFlakes(scene, rnd, 40, MAPLE, 0.13, { x0: -7, x1: 7, y0: 0, y1: 6, z0: -3, z1: 3 });
  const accent = SKIN_ACCENTS[data.skin] || "#00356b";
  const confetti = buildFlakes(scene, rnd, 140, ["#ffb81c", "#ffffff", "#00356b", accent, "#ffd36b"], 0.08,
    { x0: -3, x1: 3, y0: 5, y1: 9, z0: -0.5, z1: 2.5 });
  for (const c of confetti) c.m.visible = false;

  const dean = makeDeanDan();
  dean.group.position.set(1.55, STAGE_Y, -0.3);
  dean.group.rotation.y = -0.45;
  scene.add(dean.group);
  animators.push(dean.animate);

  // The performer: the bulldog in its school outfit, and the same bulldog as a graduate.
  const performer = new THREE.Group();
  performer.position.set(WALK_FROM, STAGE_Y, 0.5);
  scene.add(performer);
  const student = makeBulldog(data.skin);
  const graduate = makeGraduate(data.skin);
  for (const d of [student, graduate]) {
    d.group.scale.setScalar(DOG_SCALE);
    performer.add(d.group);
  }
  graduate.group.visible = false;

  const glow = glowSprite("rgba(255,236,170,0.9)", 0.1);
  glow.position.set(0, 0.9, 0.3);
  performer.add(glow);
  const sparkles = [];
  for (let i = 0; i < 14; i++) {
    const s = glowSprite("rgba(255,214,107,0.9)", 0.22);
    s.visible = false;
    performer.add(s);
    sparkles.push({ s, a: (i / 14) * Math.PI * 2, h: rnd() });
  }
  const spot = new THREE.PointLight("#fff3c8", 0, 6);
  spot.position.set(0, 1.4, 1.2);
  performer.add(spot);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  function resize() {
    const w = overlay.clientWidth, h = overlay.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow (portrait) screens: pull back so the whole stage fits.
    camera.userData.pull = camera.aspect < 1 ? 1.6 / camera.aspect : 1;
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  resize();

  let say = "";
  function setCaption(text) {
    if (text !== say) caption.textContent = say = text;
  }

  let frame = 0, finished = false, start = performance.now(), last = start;
  function finish() {
    if (finished) return;
    finished = true;
    overlay.classList.add("is-done");
    setTimeout(() => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
      removeEventListener("keydown", onKey);
      overlay.hidden = true;
      document.body.classList.remove("ceremony-open");
      renderer.dispose();
      renderer.forceContextLoss();
      document.getElementById("graduation-title")?.focus({ preventScroll: true });
    }, T.fade * 1000);
  }
  function onKey(e) {
    if (e.key === "Escape") finish();
  }
  skip.addEventListener("click", finish);
  addEventListener("keydown", onKey);
  skip.focus({ preventScroll: true });

  function update(t, dt) {
    // Camera: a slow push in towards the stage.
    const push = easeInOut(clamp01(t / T.holdEnd));
    const pull = camera.userData.pull;
    camera.position.set(Math.sin(t * 0.15) * 0.25, 2.5 - push * 0.2, (9.4 - push * 1.4) * pull);
    camera.lookAt(0, 1.5, 0);

    // 1. Walk to centre stage, then turn to the crowd.
    const walk = easeInOut(span(t, 0, T.walkEnd));
    performer.position.x = WALK_FROM * (1 - walk);
    const stepping = t < T.walkEnd ? 1 : 0;
    const step = Math.sin(t * Math.PI * 3.4);
    student.body.position.y = stepping * Math.abs(step) * 0.04;
    student.body.rotation.z = stepping * step * 0.07;
    let yaw = Math.PI / 2 * (1 - easeInOut(span(t, T.walkEnd, T.turnEnd)));

    // 2. Spin faster and faster inside a growing light, change, and slow to a stop.
    const morph = span(t, T.morphStart, T.morphEnd);
    yaw += easeInOut(morph) * Math.PI * 2 * 4;
    performer.rotation.y = yaw;
    performer.position.y = STAGE_Y + Math.sin(Math.PI * morph) * 0.45;
    if (t >= T.swap && !graduate.group.visible) {
      student.group.visible = false;
      graduate.group.visible = true;
      setCaption("Doctor of Partying!");
    }
    const light = Math.max(0, 1 - Math.abs(t - T.swap) / 0.85);
    glow.scale.setScalar(0.1 + light * 4.2);
    glow.material.opacity = light;
    glow.rotation.y = -yaw;
    spot.intensity = light * 25;
    flash.style.opacity = (Math.pow(light, 3) * 0.85).toFixed(3);
    for (const sp of sparkles) {
      sp.s.visible = morph > 0 && morph < 1;
      const a = sp.a + t * 5;
      sp.s.position.set(Math.cos(a) * 0.85, 0.2 + ((sp.h + morph * 1.6) % 1) * 1.7, Math.sin(a) * 0.85);
    }

    // 3. Diploma up, a little hop, and hold.
    const raise = span(t, T.morphEnd, T.raiseEnd);
    graduate.arms[-1].rotation.z = -2.45 * easeOutBack(raise);
    graduate.arms[1].rotation.z = 0.25 * raise;
    const hold = t - T.raiseEnd;
    graduate.body.position.y = hold > 0 && hold < 0.5 ? Math.sin((hold / 0.5) * Math.PI) * 0.06 : 0;
    graduate.head.rotation.z = hold > 0 ? Math.sin(hold * 2.4) * 0.06 : 0;
    graduate.diploma.rotation.x = hold > 0 ? Math.sin(hold * 5) * 0.15 : 0;
    if (t >= T.morphEnd && !confetti[0].m.visible) for (const c of confetti) c.m.visible = true;
    if (t < T.swap) setCaption(data.name ? `Presenting ${data.name}${data.school ? ` of ${data.school}` : ""}` : "Presenting the graduate");

    // The world around them.
    const cheer = t > T.morphEnd ? 1 : t > T.morphStart ? 0.3 : 0;
    for (const c of crowd) {
      const bob = Math.sin(t * c.rate + c.phase);
      c.p.position.y = cheer ? Math.max(0, bob) * 0.18 * c.cheer * cheer : bob * 0.015;
      c.p.rotation.z = Math.sin(t * c.rate * 0.7 + c.phase) * 0.04;
    }
    for (const l of leaves) {
      l.m.position.y -= dt * l.fall * 0.6;
      l.m.position.x += Math.sin(t + l.sway) * dt * 0.3;
      l.m.rotation.x += dt * l.spin;
      if (l.m.position.y < 0.05) l.m.position.y = 6;
    }
    if (confetti[0].m.visible) {
      for (const c of confetti) {
        c.m.position.y -= dt * c.fall * 1.6;
        c.m.position.x += Math.sin(t * 2 + c.sway) * dt * 0.4;
        c.m.rotation.x += dt * c.spin * 2;
        c.m.rotation.y += dt * c.spin;
        if (c.m.position.y < STAGE_Y) c.m.position.y += 6;
      }
    }
    for (const a of animators) a(t, dt);
    for (const { crown, phase } of crowns) crown.rotation.z = Math.sin(t * 0.9 + phase) * 0.04;
  }

  const tick = (now) => {
    const t = (now - start) / 1000, dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    update(t, dt);
    renderer.render(scene, camera);
    if (t >= T.holdEnd) finish();
    frame = requestAnimationFrame(tick); // keeps drawing through the fade; finish() cancels it
  };
  frame = requestAnimationFrame(tick);
  return true;
}

const overlay = document.querySelector(".ceremony");
const dataElement = document.getElementById("ceremony-data");
const url = new URL(location.href);
if (overlay && dataElement && url.searchParams.has("ceremony")) {
  // Once per click: a reload or a shared link shows the diploma straight away.
  url.searchParams.delete("ceremony");
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    play(overlay, JSON.parse(dataElement.textContent));
  }
}
