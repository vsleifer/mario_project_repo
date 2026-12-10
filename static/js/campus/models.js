// Campus board models: every building, the bulldog, Dean Dan and the small props,
// built from simple flat-shaded shapes. Each builder returns a THREE.Group at its own
// origin, facing +z (towards the camera). Ambient animation is added by pushing a
// function (t, dt) onto the `animators` array the caller passes in.
import * as THREE from "three";
import { DEFAULT_SKIN, HEAD_Y, graduateBoxes, skinBoxes } from "./skins.js";

export const C = {
  stone: "#c2b9a7", stoneDark: "#8f877a", window: "#3a3f55", wood: "#a8774a", woodDark: "#6e4a2d",
  glass: "#9fd0e6", roofGreen: "#5d8a4f", roofRed: "#8c3b30", white: "#f4f1ea", teal: "#2a9d8f",
  gold: "#ffb81c", navy: "#22336b", brick: "#b5543c", brickDark: "#8e3f2e", concrete: "#cfcac0",
  concrete2: "#bdb7ab", trunk: "#5e3f28", pine: "#3d6b4a", pumpkin: "#e87b1e", cream: "#f5ecd7",
};
export const MAPLE = ["#e0662d", "#c9412b", "#f0a32a", "#d8822b", "#b8322a", "#e8b730"];

const cache = new Map();
export function mat(color) {
  if (!cache.has(color)) cache.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  return cache.get(color);
}
export const glow = (color) => new THREE.MeshBasicMaterial({ color });

function mesh(geo, color, cast = true) {
  const m = new THREE.Mesh(geo, typeof color === "string" ? mat(color) : color);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
// A box whose bottom sits at y.
export function box(parent, w, h, d, color, x = 0, y = 0, z = 0, cast = true) {
  const m = mesh(new THREE.BoxGeometry(w, h, d), color, cast);
  m.position.set(x, y + h / 2, z);
  parent.add(m);
  return m;
}
// A triangular prism (a gable roof): `span` wide, `h` tall, `len` long along z (rotate to turn it).
export function prism(parent, span, h, len, color, x, y, z, rotY = 0) {
  const s = new THREE.Shape();
  s.moveTo(-span / 2, 0);
  s.lineTo(span / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  const m = mesh(g, color);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  parent.add(m);
  return m;
}
function cone(parent, r, h, seg, color, x, y, z) {
  const m = mesh(new THREE.ConeGeometry(r, h, seg), color);
  m.position.set(x, y + h / 2, z);
  parent.add(m);
  return m;
}

export function textTexture(text, { w = 512, h = 128, font = "64px Graduate, Georgia, serif", color = "#fff", bg = null } = {}) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const x = cv.getContext("2d");
  if (bg) {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
  }
  x.fillStyle = color;
  x.font = font;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------- Buildings: each exaggerates one trait ----------

function law() { // gothic stone hall with a tall tower
  const g = new THREE.Group();
  box(g, 2.2, 1.3, 1.3, C.stone); box(g, 2.3, 0.12, 1.4, C.stoneDark, 0, 1.3, 0);
  for (let i = -2; i <= 2; i++) box(g, 0.22, 0.18, 0.22, C.stone, i * 0.5, 1.42, 0.56);
  box(g, 0.8, 2.6, 0.8, C.stone, -0.55, 0, -0.2); box(g, 0.92, 0.12, 0.92, C.stoneDark, -0.55, 2.6, -0.2);
  for (const [dx, dz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) cone(g, 0.1, 0.45, 4, C.stoneDark, -0.55 + dx, 2.72, -0.2 + dz);
  cone(g, 0.3, 0.9, 4, C.stoneDark, -0.55, 2.72, -0.2).rotation.y = Math.PI / 4;
  for (const x of [0.15, 0.55, 0.9]) {
    box(g, 0.18, 0.5, 0.04, C.window, x, 0.55, 0.66);
    const t = cone(g, 0.13, 0.16, 4, C.window, x, 1.05, 0.66);
    t.rotation.y = Math.PI / 4;
    t.scale.z = 0.3;
  }
  box(g, 0.16, 0.5, 0.04, C.window, -0.55, 1.55, 0.21);
  box(g, 0.4, 0.62, 0.06, C.woodDark, -0.45, 0, 0.66);
  cone(g, 0.28, 0.2, 4, C.woodDark, -0.45, 0.62, 0.66).scale.z = 0.2;
  box(g, 0.5, 0.05, 0.05, C.gold, 0.55, 1.68, 0.5); box(g, 0.05, 0.3, 0.05, C.gold, 0.55, 1.42, 0.5); // scales of justice
  g.userData.top = 3.8;
  return g;
}

function som(animators) { // glass block with a scrolling stock ticker
  const g = new THREE.Group();
  box(g, 2.4, 1.1, 1.4, C.glass);
  for (const y of [0.36, 0.73]) box(g, 2.44, 0.05, 1.44, C.white, 0, y, 0);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) box(g, 0.05, 1.1, 1.44, C.white, x, 0, 0);
  box(g, 2.55, 0.1, 1.55, C.white, 0, 1.1, 0); box(g, 1.0, 0.55, 0.8, C.glass, 0.6, 1.2, -0.25); box(g, 1.08, 0.07, 0.88, C.white, 0.6, 1.75, -0.25);
  const tex = textTexture("SOM ▲ 2.4   ·   ENDOWMENT ▲   ·   COFFEE ▼ 0.3   ·   CASE STUDY ▲ 9   ·   ",
    { w: 1024, h: 64, font: 'bold 40px "Source Sans 3", sans-serif', color: "#ffd36b", bg: "#14213d" });
  tex.wrapS = THREE.RepeatWrapping;
  const band = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.16), new THREE.MeshBasicMaterial({ map: tex }));
  band.position.set(0, 0.9, 0.721);
  g.add(band);
  animators.push((t, dt) => { tex.offset.x = (tex.offset.x + dt * 0.06) % 1; });
  box(g, 0.5, 0.6, 0.06, "#6fa9c4", -0.7, 0, 0.72);
  g.userData.top = 2.4;
  return g;
}

function environment(animators) { // timber hall, green barrel roof, wind turbine
  const g = new THREE.Group();
  box(g, 2.4, 0.85, 1.3, C.wood);
  for (let i = -3; i <= 3; i++) box(g, 0.04, 0.85, 1.33, C.woodDark, i * 0.36, 0, 0);
  for (const x of [-0.75, 0, 0.75]) box(g, 0.5, 0.45, 0.04, C.glass, x, 0.18, 0.66);
  const rg = new THREE.CylinderGeometry(0.72, 0.72, 2.55, 7, 1, false, 0, Math.PI);
  rg.rotateZ(Math.PI / 2);
  const roof = mesh(rg, C.roofGreen);
  roof.scale.y = 0.55;
  roof.position.set(0, 0.85, 0);
  g.add(roof);
  for (const x of [-0.6, 0.3]) box(g, 0.5, 0.03, 0.32, "#2b3a67", x, 1.22, 0.05).rotation.x = -0.35;
  box(g, 0.06, 1.5, 0.06, C.white, 1.55, 0, 0.2);
  const hub = new THREE.Group();
  hub.position.set(1.55, 1.52, 0.28);
  g.add(hub);
  box(hub, 0.1, 0.1, 0.1, C.white, 0, -0.05, 0);
  const blades = new THREE.Group();
  hub.add(blades);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * 2 * Math.PI) / 3;
    blades.add(arm);
    box(arm, 0.07, 0.6, 0.02, C.white, 0, 0.02, 0.06);
  }
  animators.push((t, dt) => { blades.rotation.z -= dt * 2.2; });
  g.userData.top = 2.4;
  return g;
}

function drama(animators) { // brick theater, red curtains, marquee with chasing bulbs
  const g = new THREE.Group();
  box(g, 2.0, 1.6, 1.3, C.brick); box(g, 2.1, 0.12, 1.4, C.brickDark, 0, 1.6, 0); box(g, 0.9, 0.3, 0.25, C.brick, 0, 1.72, 0.5);
  box(g, 0.9, 0.78, 0.04, "#a3172b", 0, 0, 0.66); box(g, 0.04, 0.78, 0.06, "#7a0f1f", 0, 0, 0.67); box(g, 1.0, 0.12, 0.07, C.gold, 0, 0.76, 0.67);
  box(g, 1.6, 0.34, 0.42, C.cream, 0, 0.95, 0.86); box(g, 1.64, 0.05, 0.46, C.gold, 0, 1.29, 0.86); box(g, 1.64, 0.05, 0.46, C.gold, 0, 0.93, 0.86);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.26), new THREE.MeshBasicMaterial({
    map: textTexture("NOW PLAYING", { w: 512, h: 96, font: "58px Graduate, Georgia, serif", color: "#8e1b26", bg: "#f8eed6" }),
  }));
  sign.position.set(0, 1.12, 1.075);
  g.add(sign);
  const on = glow("#ffe7a0"), off = glow("#a8873f"), bulbs = [];
  for (let i = 0; i < 11; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), on);
    b.position.set(-0.75 + i * 0.15, 0.92, 1.09);
    g.add(b);
    bulbs.push(b);
  }
  animators.push((t) => { const k = Math.floor(t * 4); bulbs.forEach((b, i) => { b.material = (i + k) % 3 === 0 ? off : on; }); });
  for (const x of [-0.6, 0.6]) box(g, 0.28, 0.22, 0.04, C.window, x, 1.33, 0.66);
  box(g, 0.1, 1.0, 0.36, C.navy, 1.05, 0.55, 0.45);
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 0), on);
    l.position.set(1.11, 0.65 + i * 0.18, 0.45);
    g.add(l);
  }
  g.userData.top = 2.4;
  return g;
}

function art() { // stacked concrete, primary-colour panels, a giant paintbrush
  const g = new THREE.Group();
  box(g, 1.9, 1.0, 1.3, C.concrete); box(g, 1.4, 0.7, 1.1, C.concrete2, -0.2, 1.0, -0.15); box(g, 0.8, 0.4, 0.8, C.concrete, 0.45, 1.7, -0.25);
  ["#d6452f", "#f2c230", "#2f6fd6"].forEach((c, i) => box(g, 0.4, 0.62, 0.05, c, -0.6 + i * 0.5, 0.2, 0.66));
  box(g, 0.4, 0.4, 0.05, "#2f6fd6", -0.5, 1.15, 0.41); box(g, 0.3, 0.3, 0.05, "#d6452f", 0.45, 1.75, 0.16);
  const brush = new THREE.Group();
  brush.position.set(1.15, 0, 0.35);
  brush.rotation.z = 0.32;
  g.add(brush);
  const handle = mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 6), "#c0392b"); handle.position.y = 0.75; brush.add(handle);
  const ferrule = mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.25, 6), "#c9c9c9"); ferrule.position.y = 1.62; brush.add(ferrule);
  const tip = mesh(new THREE.ConeGeometry(0.12, 0.35, 6), "#2f6fd6"); tip.position.y = 1.92; brush.add(tip);
  for (const [x, z, c] of [[0.3, 0.95, "#f2c230"], [-0.5, 1.0, "#d6452f"]]) {
    const splat = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 7), c, false);
    splat.position.set(x, 0.01, z);
    g.add(splat);
  }
  g.userData.top = 2.5;
  return g;
}

function medicine(animators) { // white tower, teal windows, a turning teal plus (never red)
  const g = new THREE.Group();
  box(g, 2.2, 1.9, 1.2, C.white); box(g, 2.28, 0.08, 1.28, "#d9dfe3", 0, 1.9, 0);
  for (let r = 0; r < 3; r++) for (let c = -3; c <= 3; c++) {
    if (r === 0 && Math.abs(c) <= 1) continue;
    box(g, 0.18, 0.24, 0.03, "#6fb7c9", c * 0.29, 0.3 + r * 0.52, 0.61);
  }
  box(g, 0.9, 0.06, 0.45, C.teal, 0, 0.62, 0.8); box(g, 0.05, 0.62, 0.05, C.teal, -0.4, 0, 0.98); box(g, 0.05, 0.62, 0.05, C.teal, 0.4, 0, 0.98);
  box(g, 0.55, 0.55, 0.04, "#9fd8e3", 0, 0, 0.61);
  const plus = new THREE.Group();
  plus.position.set(0, 2.0, 0);
  g.add(plus);
  box(plus, 0.04, 0.7, 0.04, C.white, 0, 0, 0); box(plus, 0.16, 0.5, 0.1, C.teal, 0, 0.55, 0); box(plus, 0.5, 0.16, 0.1, C.teal, 0, 0.72, 0);
  animators.push((t, dt) => { plus.rotation.y += dt * 0.8; });
  g.userData.top = 3.0;
  return g;
}

function gryphons(animators) { // cozy pub: glowing windows, chimney smoke, swinging sign
  const g = new THREE.Group();
  box(g, 1.6, 1.0, 1.1, "#a89c86"); prism(g, 1.25, 0.62, 1.75, C.roofRed, 0, 1.0, 0, Math.PI / 2);
  const warm = glow("#ffcf6b");
  for (const x of [-0.48, 0.48]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.04), warm);
    w.position.set(x, 0.5, 0.56);
    g.add(w);
    box(g, 0.36, 0.04, 0.06, C.woodDark, x, 0.33, 0.57);
  }
  box(g, 0.34, 0.6, 0.06, C.woodDark, 0, 0, 0.56);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), warm);
  lamp.position.set(0.26, 0.72, 0.62);
  g.add(lamp);
  box(g, 0.22, 0.6, 0.22, C.brick, -0.5, 1.1, -0.2);
  box(g, 0.45, 0.04, 0.04, "#2b2b2b", 0.98, 0.92, 0.4);
  const pivot = new THREE.Group();
  pivot.position.set(1.12, 0.92, 0.4);
  g.add(pivot);
  box(pivot, 0.36, 0.3, 0.05, C.gold, 0, -0.34, 0); box(pivot, 0.3, 0.24, 0.06, C.navy, 0, -0.31, 0);
  animators.push((t) => { pivot.rotation.x = Math.sin(t * 1.7) * 0.18; });
  const puffs = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0),
      new THREE.MeshLambertMaterial({ color: "#e9e4dc", transparent: true, flatShading: true }));
    g.add(m);
    puffs.push({ m, phase: i / 6 });
  }
  animators.push((t) => {
    for (const p of puffs) {
      const k = (t * 0.25 + p.phase) % 1;
      p.m.position.set(-0.5 + k * 0.35, 1.75 + k * 1.3, -0.2);
      p.m.scale.setScalar(0.6 + k * 2.2);
      p.m.material.opacity = 0.85 * (1 - k);
    }
  });
  g.userData.top = 2.4;
  return g;
}

// Dean Dan himself: an older, blockier bulldog in a purple doctoral gown and tam, so
// he never looks like the graduates in their black gowns. `group` stands at its own
// origin facing +z; call `animate(t)` each frame for his idle sway.
export function makeDeanDan() {
  const fur = "#dcc9a3", furShade = "#a88a63", muzzle = "#f1e8d6", ink = "#1b1b22";
  const robe = "#4b2a7a", velvet = "#35195c";
  const d = new THREE.Group();
  d.scale.setScalar(1.55);
  box(d, 0.14, 0.06, 0.18, ink, -0.09, 0, 0.03); box(d, 0.14, 0.06, 0.18, ink, 0.09, 0, 0.03);
  box(d, 0.4, 0.5, 0.3, robe, 0, 0.04, 0); box(d, 0.46, 0.12, 0.34, robe, 0, 0.4, 0);
  box(d, 0.05, 0.44, 0.012, velvet, -0.1, 0.08, 0.152); box(d, 0.05, 0.44, 0.012, velvet, 0.1, 0.08, 0.152);
  box(d, 0.012, 0.44, 0.014, C.gold, -0.075, 0.08, 0.158); box(d, 0.012, 0.44, 0.014, C.gold, 0.075, 0.08, 0.158);
  box(d, 0.1, 0.26, 0.12, robe, -0.26, 0.24, 0); box(d, 0.1, 0.26, 0.12, robe, 0.26, 0.24, 0.04).rotation.x = -0.5;
  for (const y of [0.3, 0.36, 0.42]) box(d, 0.104, 0.025, 0.124, velvet, -0.26, y, 0); // doctoral sleeve bars
  const head = new THREE.Group();
  head.position.set(0, 0.52, 0);
  d.add(head);
  box(head, 0.46, 0.4, 0.4, fur); box(head, 0.34, 0.16, 0.1, muzzle, 0, 0.02, 0.23); box(head, 0.3, 0.06, 0.08, muzzle, 0, -0.03, 0.25);
  box(head, 0.028, 0.04, 0.02, "#fff", -0.09, 0.03, 0.29); box(head, 0.028, 0.04, 0.02, "#fff", 0.09, 0.03, 0.29);
  box(head, 0.1, 0.06, 0.04, ink, 0, 0.14, 0.28);
  box(head, 0.05, 0.06, 0.02, ink, -0.12, 0.21, 0.205); box(head, 0.05, 0.06, 0.02, ink, 0.12, 0.21, 0.205);
  box(head, 0.12, 0.035, 0.03, "#e9e2d3", -0.12, 0.27, 0.21).rotation.z = 0.15;
  box(head, 0.12, 0.035, 0.03, "#e9e2d3", 0.12, 0.27, 0.21).rotation.z = -0.15;
  box(head, 0.12, 0.14, 0.07, furShade, -0.24, 0.2, 0).rotation.z = 0.4;
  box(head, 0.12, 0.14, 0.07, furShade, 0.24, 0.2, 0).rotation.z = -0.4;
  box(head, 0.4, 0.1, 0.4, velvet, 0, 0.38, 0); box(head, 0.5, 0.07, 0.5, robe, 0, 0.47, 0).rotation.y = Math.PI / 8; // velvet tam
  const tassel = new THREE.Group();
  tassel.position.set(0.22, 0.52, 0.1);
  head.add(tassel);
  box(tassel, 0.025, 0.22, 0.025, C.gold, 0, -0.22, 0); box(tassel, 0.05, 0.06, 0.05, C.gold, 0, -0.28, 0);
  const animate = (t) => {
    tassel.rotation.z = Math.sin(t * 2.2) * 0.25;
    head.rotation.x = Math.sin(t * 0.8) * 0.05;
    head.rotation.y = Math.sin(t * 0.5) * 0.15;
  };
  return { group: d, head, animate };
}

function dean(animators) { // Dean Dan at his podium on the Green
  const g = new THREE.Group();
  box(g, 1.5, 0.12, 1.0, "#b3a998", 0.2, 0, 0.05);
  const podium = new THREE.Group();
  podium.position.set(0.7, 0.12, 0.12);
  podium.scale.setScalar(1.3);
  g.add(podium);
  box(podium, 0.42, 0.5, 0.32, C.wood); box(podium, 0.5, 0.06, 0.4, C.woodDark, 0, 0.5, 0); box(podium, 0.18, 0.18, 0.01, C.gold, 0, 0.22, 0.161);
  const dan = makeDeanDan();
  dan.group.position.y = 0.12;
  g.add(dan.group);
  animators.push(dan.animate);
  g.userData.top = 2.2;
  return g;
}

const BUILDERS = { law, som, environment, drama, art, medicine, gryphons, dean };

export function buildPlace(slug, animators) {
  return BUILDERS[slug](animators);
}

// ---------- The player's bulldog ----------

// A text mark (a school's chest mark) printed on the front of a plate w x h units.
const labelCache = new Map();
function labelMaterial(text, color, bg, w, h, fs) {
  const key = [text, color, bg, w, h, fs].join("|");
  if (!labelCache.has(key)) {
    const pxPerUnit = 2048;
    const cw = Math.round(w * pxPerUnit), ch = Math.round(h * pxPerUnit);
    const map = textTexture(text, { w: cw, h: ch, color, bg, font: `800 ${Math.round(fs * pxPerUnit)}px "Source Sans 3", Inter, sans-serif` });
    labelCache.set(key, new THREE.MeshLambertMaterial({ map }));
  }
  return labelCache.get(key);
}

const SHOULDER_Y = 0.44, SHOULDER_X = 0.21;

// Build a bulldog from a skins.js box list. `body` squashes and stretches on hops;
// `head` sits inside it and sways; `arms[-1]` and `arms[1]` pivot at the shoulders.
function bulldogFromBoxes(boxes) {
  const group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  group.add(body);
  head.position.set(0, HEAD_Y, 0);
  body.add(head);
  const arms = {};
  for (const s of [-1, 1]) {
    arms[s] = new THREE.Group();
    arms[s].position.set(s * SHOULDER_X, SHOULDER_Y, 0);
    body.add(arms[s]);
  }
  for (const b of boxes) {
    let parent = body, x = b.x, y = b.y;
    if (b.head) { parent = head; y -= HEAD_Y; }
    else if (b.arm) { parent = arms[b.arm]; x -= b.arm * SHOULDER_X; y -= SHOULDER_Y; }
    const m = box(parent, b.w, b.h, b.d, b.c, x, y, b.z);
    if (b.rz) m.rotation.z = b.rz;
    if (b.ry) m.rotation.y = b.ry;
    if (b.label) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), labelMaterial(b.label, b.lc, b.c, b.w, b.h, b.fs));
      plate.position.set(0, 0, b.d / 2 + 0.001);
      m.add(plate);
    }
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10),
    new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);
  group.scale.setScalar(0.95);
  return { group, body, head, arms, shadow };
}

// The player's bulldog in one of the school skins (static/js/campus/skins.js).
export function makeBulldog(skin = DEFAULT_SKIN) {
  return bulldogFromBoxes(skinBoxes(skin));
}

// The same bulldog in cap and gown, with a rolled diploma in its right paw (arms[-1]).
export function makeGraduate(skin = DEFAULT_SKIN) {
  const dog = bulldogFromBoxes(graduateBoxes(skin));
  const diploma = new THREE.Group();
  diploma.position.set(0, -0.34, 0.04); // held along the arm, so raised it points at the sky
  dog.arms[-1].add(diploma);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.3, 10), mat("#f4f1ea"));
  roll.castShadow = true;
  diploma.add(roll);
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 10), mat("#b8322a"));
  diploma.add(ribbon);
  return { ...dog, diploma };
}

// ---------- Props ----------

export function makeMaple(rnd, crowns) {
  const g = new THREE.Group();
  g.scale.setScalar(0.8 + rnd() * 0.5);
  box(g, 0.1, 0.4, 0.1, C.trunk);
  const crown = new THREE.Group();
  crown.position.y = 0.4;
  g.add(crown);
  const a = mesh(new THREE.IcosahedronGeometry(0.42, 0), MAPLE[Math.floor(rnd() * MAPLE.length)]);
  a.position.y = 0.32;
  a.scale.y = 1.1;
  a.rotation.set(rnd(), rnd(), rnd());
  crown.add(a);
  const b = mesh(new THREE.IcosahedronGeometry(0.28, 0), MAPLE[Math.floor(rnd() * MAPLE.length)]);
  b.position.set(0.22, 0.55, 0.05);
  crown.add(b);
  crowns.push({ crown, phase: rnd() * 6 });
  return g;
}

export function makePine(rnd) {
  const g = new THREE.Group();
  g.scale.setScalar(0.8 + rnd() * 0.4);
  box(g, 0.1, 0.25, 0.1, C.trunk);
  cone(g, 0.4, 0.6, 6, C.pine, 0, 0.22, 0); cone(g, 0.3, 0.5, 6, "#4a7a55", 0, 0.55, 0); cone(g, 0.2, 0.4, 6, C.pine, 0, 0.85, 0);
  return g;
}

export function makePumpkin(scale = 1) {
  const g = new THREE.Group();
  const m = mesh(new THREE.IcosahedronGeometry(0.1 * scale, 0), C.pumpkin);
  m.scale.y = 0.75;
  m.position.y = 0.07 * scale;
  g.add(m);
  box(g, 0.025, 0.05, 0.025, "#4f6b2a", 0, 0.14 * scale, 0);
  return g;
}

export function makeCloud(rnd) {
  const g = new THREE.Group();
  const n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + rnd() * 0.6, 0), mat("#fffaf2"));
    m.castShadow = true;
    m.position.set((i - n / 2) * 0.75 + rnd() * 0.3, rnd() * 0.35, rnd() * 0.6 - 0.3);
    m.scale.y = 0.72;
    g.add(m);
  }
  return g;
}

const HOUSE_COLOURS = ["#c9b79c", "#8fa3b5", "#b86f52", "#d9cfae", "#7f9c8a", "#a6634f"];
export function makeHouse(rnd) { // a small gabled row house; userData.width for spacing
  const g = new THREE.Group();
  const w = 0.75 + rnd() * 0.35, h = 0.65 + rnd() * 0.45;
  box(g, w, h, 0.9, HOUSE_COLOURS[Math.floor(rnd() * HOUSE_COLOURS.length)]);
  prism(g, 0.95, 0.45, w + 0.08, "#5b4a44", 0, h, 0, Math.PI / 2);
  box(g, 0.18, 0.3, 0.03, C.window, -w / 4, h * 0.45, 0.46); box(g, 0.18, 0.3, 0.03, C.window, w / 4, h * 0.45, 0.46);
  box(g, 0.2, 0.36, 0.03, C.woodDark, 0, 0, 0.46);
  g.userData.width = w;
  return g;
}

export function makeCar(color) { // faces +x
  const g = new THREE.Group();
  box(g, 0.6, 0.17, 0.3, color, 0, 0.05, 0); box(g, 0.32, 0.14, 0.27, "#dfe8ee", -0.03, 0.22, 0);
  for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) box(g, 0.13, 0.1, 0.05, "#222", x, 0, z);
  return g;
}
