// The bulldog picker on the signup and profile pages: draws each school skin as a
// slowly turning 3D bulldog in its card (see core/includes/profile_pickers.html).
//
// Without WebGL a card keeps its emoji, and the radio buttons work either way.
import * as THREE from "three";
import { makeBulldog } from "./models.js";

const TURN_SECONDS = 14; // one full turn
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function startStage(stage, index) {
  const canvas = document.createElement("canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null; // no WebGL: keep the emoji
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.append(canvas);
  stage.classList.add("is-3d");

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#fff6e8", "#8a7a5a", 1.7));
  const sun = new THREE.DirectionalLight("#ffe2b8", 2.1);
  sun.position.set(-1.5, 2.5, 2.5);
  scene.add(sun);
  const { group: dog } = makeBulldog(stage.dataset.skin);
  scene.add(dog);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  camera.position.set(0, 0.75, 2.4);
  camera.lookAt(0, 0.42, 0);

  // Stagger the dogs so the row shows several sides at once.
  const phase = -0.6 + index * ((Math.PI * 2) / 6);
  let hovered = false, angle = phase;
  const card = stage.closest(".skin-card");
  card?.addEventListener("pointerenter", () => { hovered = true; });
  card?.addEventListener("pointerleave", () => { hovered = false; });

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  return (dt) => {
    if (!reducedMotion && !hovered) angle += (dt * Math.PI * 2) / TURN_SECONDS;
    dog.rotation.y = angle;
    renderer.render(scene, camera);
  };
}

// On signup nobody has picked a bulldog yet: until they do, picking a home school
// also picks that school's bulldog.
function followHomeSchool(form) {
  const skins = [...form.querySelectorAll('input[name="avatar"]')];
  if (!skins.length || skins.some((r) => r.checked)) return;
  let chosenByHand = false;
  for (const r of skins) r.addEventListener("change", () => { chosenByHand = true; });
  form.addEventListener("change", (e) => {
    if (chosenByHand || e.target.name !== "home_school") return;
    const match = skins.find((r) => r.value === e.target.value);
    if (match) match.checked = true;
  });
}

const frames = [...document.querySelectorAll(".skin-stage[data-skin]")]
  .map(startStage)
  .filter(Boolean);

if (frames.length) {
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const frame of frames) frame(dt);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const pickerForm = document.querySelector(".skin-picker")?.closest("form");
if (pickerForm) followHomeSchool(pickerForm);
