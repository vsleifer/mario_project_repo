// Campus board scenery: the floating slab of earth, Science Hill, brick walkways,
// Route 34 with traffic, the Green and its church, row houses, autumn trees, leaves
// and clouds, plus every place's building from models.js.
import * as THREE from "three";
import { EDGES, NODES, PLACES, ROUTE34_Z, heightAt } from "./layout.js";
import {
  C, MAPLE, box, buildPlace, glow, makeCar, makeCloud, makeHouse, makeMaple, makePine, makePumpkin, mat, prism, textTexture,
} from "./models.js";

const GRASS = "#a5b45d", GRASS_HILL = "#b2bd66", LAWN = "#8fae4e", DIRT = "#8a5a3b", DIRT_DARK = "#6b4029", ROCK = "#8f897d";
const WALKWAY = "#b9774f", WALKWAY_WIDTH = 0.62, ROAD = "#575b66", ROAD_LINE = "#f1e4bf";
const HALF_WIDTH = 9.5; // the slab runs x -9.5..9.5, z -8.6..9.9
const TREE_BOX = [-9, 9, -8.2, 9.4];

function distToSegment(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / len2)) : 0;
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
}

// Is (x, z) clear of walkways (by `margin`), buildings, the Green, Route 34 and the hill's slope?
function isFree(x, z, margin) {
  for (const [a, b] of EDGES) if (distToSegment(x, z, NODES[a], NODES[b]) < margin) return false;
  for (const p of Object.values(PLACES)) {
    if (Math.abs(x - p.pos[0]) < p.footprint[0] / 2 + 0.3 && Math.abs(z - p.pos[1]) < p.footprint[1] / 2 + 0.3) return false;
  }
  if (x > 0.9 && x < 6.6 && z > -0.6 && z < 4.0) return false; // the Green
  if (Math.abs(z - ROUTE34_Z) < 0.85) return false;
  if (z > -4.05 && z < -2.95) return false; // Science Hill's slope
  return true;
}

export function buildWorld(scene, { rnd, cheap, reducedMotion }) {
  const animators = [], placeGroups = {}, clickables = [], crowns = [];
  const world = new THREE.Group();
  scene.add(world);
  const randomIn = ([x0, x1, z0, z1]) => [x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0)];

  // Lights: warm, low golden-afternoon sun from the front left.
  scene.add(new THREE.HemisphereLight("#fff1dc", "#7a6a4a", 1.5));
  const sun = new THREE.DirectionalLight("#ffd29a", 2.5);
  sun.position.set(-10, 13, 7);
  sun.castShadow = true;
  const size = cheap ? 1024 : 2048;
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // The slab: grass on top, then dirt, darker dirt and rock, with a few rocks sticking out.
  box(world, 19, 0.3, 18.6, GRASS, 0, -0.3, 0.65);
  box(world, 18.7, 0.9, 18.3, DIRT, 0, -1.2, 0.65);
  box(world, 18.2, 0.55, 17.8, DIRT_DARK, 0, -1.75, 0.65);
  box(world, 17.4, 0.45, 17, ROCK, 0, -2.2, 0.65);
  for (let i = 0; i < 26; i++) {
    const side = Math.floor(rnd() * 3), s = 0.3 + rnd() * 0.5, y = -2.1 + rnd() * 1.6, colour = rnd() < 0.5 ? ROCK : DIRT_DARK;
    if (side === 0) box(world, s, s, s, colour, -8.6 + rnd() * 17.2, y, 9.8 + rnd() * 0.15);
    else box(world, s, s, s, colour, side === 1 ? -9.35 : 9.35, y, -8 + rnd() * 17.5);
  }

  // Science Hill: a terrace at the back whose front face slopes down (matches heightAt).
  {
    const zBack = -8.6, zFront = -3.1, g = new THREE.BoxGeometry(19, 0.5, zFront - zBack), pos = g.attributes.position;
    const topFront = -3.9 - (zBack + zFront) / 2;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0 && pos.getZ(i) > 0) pos.setZ(i, topFront);
    g.computeVertexNormals();
    const hill = new THREE.Mesh(g, mat(GRASS_HILL));
    hill.receiveShadow = true;
    hill.position.set(0, 0.25, (zBack + zFront) / 2);
    world.add(hill);
  }

  // The Green: lawn, crossing paths and a small white church.
  box(world, 5.6, 0.03, 4.4, LAWN, 3.7, 0, 1.7, false);
  for (const s of [1, -1]) box(world, 6.6, 0.035, 0.22, "#d8c49a", 3.7, 0, 1.7, false).rotation.y = s * Math.atan2(4.0, 5.2);
  {
    const church = new THREE.Group();
    church.position.set(5.0, 0, 1.1);
    world.add(church);
    box(church, 0.9, 0.7, 1.3, C.white); prism(church, 0.95, 0.45, 1.35, "#5b6470", 0, 0.7, 0);
    box(church, 0.4, 0.75, 0.4, C.white, 0, 0, 0.75); box(church, 0.3, 0.35, 0.3, C.white, 0, 0.75, 0.75);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 4), mat("#5b6470"));
    spire.castShadow = true;
    spire.position.set(0, 1.45, 0.75);
    spire.rotation.y = Math.PI / 4;
    church.add(spire);
    box(church, 0.2, 0.36, 0.04, C.window, 0, 0.05, 0.96);
  }

  // Painted ground lettering.
  const word = (text, x, y, z, w) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshLambertMaterial({
      map: textTexture(text, { color: "rgba(255,255,255,.75)" }), transparent: true, depthWrite: false,
    }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    world.add(m);
  };
  word("THE GREEN", 2.7, 0.05, 3.3, 2.6);
  word("ROUTE 34", -5.5, 0.06, ROUTE34_Z, 2.2);

  // Brick walkways, laid in short tilted pieces so they follow Science Hill's slope.
  for (const [a, b] of EDGES) {
    const [ax, az] = NODES[a], [bx, bz] = NODES[b], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
    for (let i = 0; i < n; i++) {
      const x0 = ax + ((bx - ax) * i) / n, z0 = az + ((bz - az) * i) / n, x1 = ax + ((bx - ax) * (i + 1)) / n, z1 = az + ((bz - az) * (i + 1)) / n;
      const y0 = heightAt(x0, z0) + 0.02, y1 = heightAt(x1, z1) + 0.02, len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      const piece = new THREE.Mesh(new THREE.BoxGeometry(WALKWAY_WIDTH, 0.03, len + 0.03), mat(WALKWAY));
      piece.receiveShadow = true;
      piece.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      piece.lookAt(x1, y1, z1);
      world.add(piece);
    }
  }
  for (const [x, z] of Object.values(NODES)) box(world, WALKWAY_WIDTH, 0.03, WALKWAY_WIDTH, WALKWAY, x, heightAt(x, z) + 0.005, z, false);

  // Route 34: the only road, along the front edge, with curbs, lane dashes and cars.
  box(world, HALF_WIDTH * 2, 0.035, 1.0, ROAD, 0, 0, ROUTE34_Z, false);
  for (let x = -HALF_WIDTH + 0.5; x < HALF_WIDTH; x += 0.9) box(world, 0.45, 0.04, 0.06, ROAD_LINE, x, 0, ROUTE34_Z, false);
  for (const dz of [-0.56, 0.56]) box(world, HALF_WIDTH * 2, 0.05, 0.12, "#cfc6b4", 0, 0, ROUTE34_Z + dz, false);
  const cars = [[-0.22, 1, "#d9534f"], [0.22, -1, "#3f7fbf"], [-0.22, 1, "#f2c230"]].map(([lane, dir, colour]) => {
    const car = makeCar(colour);
    car.rotation.y = dir > 0 ? 0 : Math.PI;
    world.add(car);
    return { car, z: ROUTE34_Z + lane, dir, x: (rnd() * 2 - 1) * HALF_WIDTH };
  });
  const placeCars = () => { for (const c of cars) c.car.position.set(c.x, 0, c.z); };
  placeCars();
  if (!reducedMotion) {
    animators.push((t, dt) => {
      for (const c of cars) {
        c.x += c.dir * dt * 1.6;
        if (c.x > HALF_WIDTH - 0.4) c.x = -HALF_WIDTH + 0.4;
        if (c.x < -HALF_WIDTH + 0.4) c.x = HALF_WIDTH - 0.4;
      }
      placeCars();
    });
  }

  // Lamp posts beside the walkways, never by the road or on the slope.
  for (const [a, b] of EDGES) {
    const [ax, az] = NODES[a], [bx, bz] = NODES[b], len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 2.6);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), px = ax + (bx - ax) * t + ((bz - az) / len) * 0.62, pz = az + (bz - az) * t - ((bx - ax) / len) * 0.62;
      if ((pz > -3.95 && pz < -3.05) || Math.abs(pz - ROUTE34_Z) < 0.75) continue;
      const y = heightAt(px, pz);
      box(world, 0.05, 0.65, 0.05, "#2f3440", px, y, pz);
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), glow("#ffe2a1"));
      light.position.set(px, y + 0.7, pz);
      world.add(light);
    }
  }

  // Every place's building, with two pumpkins by its entrance.
  for (const [slug, p] of Object.entries(PLACES)) {
    const g = buildPlace(slug, animators);
    g.position.set(p.pos[0], heightAt(p.pos[0], p.pos[1]), p.pos[1]);
    g.userData.slug = slug;
    world.add(g);
    placeGroups[slug] = g;
    clickables.push(g);
    if (slug === "dean") continue;
    const y = heightAt(0, p.pos[1]), fx = p.pos[0] - p.footprint[0] / 2, fz = p.pos[1] + p.footprint[1] / 2;
    for (const [dx, dz, s] of [[0.25, 0.05, 1], [0.45, 0.15, 0.7]]) {
      const pumpkin = makePumpkin(s);
      pumpkin.position.set(fx + dx, y, fz + dz);
      world.add(pumpkin);
    }
  }

  // Row houses around the edges of the slab.
  const houses = [];
  for (let i = 0; i < 2500 && houses.length < 18; i++) {
    const [x, z] = randomIn([-8.9, 8.9, -8.1, 9.4]);
    if (!(Math.abs(x) > 6.9 || z > 6.7 || z < -7.0)) continue;
    if (!isFree(x, z, 0.8) || houses.some(([hx, hz]) => Math.hypot(hx - x, hz - z) < 1.35)) continue;
    houses.push([x, z]);
    const house = makeHouse(rnd), y = heightAt(x, z);
    house.position.set(x, y, z);
    world.add(house);
    if (rnd() < 0.5) {
      const tree = makeMaple(rnd, crowns);
      tree.position.set(x + (rnd() < 0.5 ? -1 : 1) * (house.userData.width / 2 + 0.35), y, z + 0.3);
      world.add(tree);
    }
  }

  // Trees: maples ring the Green, then mostly maples with a few pines wherever there's room.
  const addTree = (tree, x, z) => { tree.position.set(x, heightAt(x, z), z); world.add(tree); };
  for (const [x, z] of [[1.4, -0.2], [6.1, -0.2], [1.4, 3.6], [6.1, 3.6], [3.3, 3.2]]) addTree(makeMaple(rnd, crowns), x, z);
  for (let i = 0, placed = 0; i < 900 && placed < 32; i++) {
    const [x, z] = randomIn(TREE_BOX);
    if (!isFree(x, z, 0.6)) continue;
    addTree(rnd() < 0.8 ? makeMaple(rnd, crowns) : makePine(rnd), x, z);
    placed++;
  }
  if (!reducedMotion) animators.push((t) => { for (const c of crowns) c.crown.rotation.z = Math.sin(t * 1.3 + c.phase) * 0.035; });

  // Fallen leaves on the grass, and a few leaf piles.
  {
    const count = cheap ? 250 : 420, geo = new THREE.PlaneGeometry(0.1, 0.07);
    geo.rotateX(-Math.PI / 2);
    const leaves = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), count);
    const d = new THREE.Object3D(), colour = new THREE.Color();
    let i = 0;
    for (let tries = 0; tries < count * 8 && i < count; tries++) {
      const [x, z] = randomIn(TREE_BOX);
      if (z > -4.0 && z < -3.0) continue;
      d.position.set(x, heightAt(x, z) + 0.045, z);
      d.rotation.set(0, rnd() * Math.PI * 2, 0);
      d.updateMatrix();
      leaves.setMatrixAt(i, d.matrix);
      leaves.setColorAt(i, colour.set(MAPLE[Math.floor(rnd() * MAPLE.length)]));
      i++;
    }
    leaves.count = i;
    leaves.receiveShadow = true;
    world.add(leaves);
    for (let j = 0; j < 9; j++) {
      const [x, z] = randomIn(TREE_BOX);
      if (!isFree(x, z, 0.5)) continue;
      const pile = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mat(MAPLE[j % MAPLE.length]));
      pile.scale.y = 0.35;
      pile.position.set(x, heightAt(x, z) + 0.03, z);
      pile.castShadow = pile.receiveShadow = true;
      world.add(pile);
    }
  }

  if (!reducedMotion) {
    // Falling leaves.
    const n = cheap ? 35 : 70, falling = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.07),
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), n);
    const d = new THREE.Object3D(), colour = new THREE.Color(), state = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = randomIn(TREE_BOX);
      state.push({ x, z, y: rnd() * 5, speed: 0.35 + rnd() * 0.35, phase: rnd() * 6, spin: rnd() * 6 });
      falling.setColorAt(i, colour.set(MAPLE[i % MAPLE.length]));
    }
    world.add(falling);
    animators.push((t, dt) => {
      state.forEach((l, i) => {
        l.y -= l.speed * dt;
        l.x += Math.sin(t * 1.2 + l.phase) * dt * 0.5 + dt * 0.15;
        if (l.y < heightAt(l.x, l.z) + 0.05) {
          l.y = 4 + rnd() * 2;
          [l.x, l.z] = randomIn(TREE_BOX);
        }
        d.position.set(l.x, l.y, l.z);
        d.rotation.set(t * 2 + l.spin, t * 1.3 + l.phase, Math.sin(t * 2 + l.phase));
        d.updateMatrix();
        falling.setMatrixAt(i, d.matrix);
      });
      falling.instanceMatrix.needsUpdate = true;
    });
  }

  // Clouds: a couple above the board at the back and front, more drifting below the slab.
  {
    const clouds = [], above = cheap ? 1 : 2, below = cheap ? 3 : 6;
    for (let i = 0; i < above + below; i++) {
      const isAbove = i < above, c = makeCloud(rnd);
      const z = isAbove ? (rnd() < 0.5 ? -10.5 - rnd() * 2 : 10 + rnd() * 2) : (rnd() < 0.5 ? -9 - rnd() * 3 : 12 + rnd() * 3);
      c.position.set(-16 + rnd() * 32, (isAbove ? 5.5 : z > 0 ? -3.6 : -2.6) + rnd() * 0.8, z);
      c.scale.setScalar(isAbove ? 0.8 + rnd() * 0.3 : 1.6);
      world.add(c);
      clouds.push({ c, speed: 0.25 + rnd() * 0.25 });
    }
    if (!reducedMotion) {
      animators.push((t, dt) => {
        for (const k of clouds) {
          k.c.position.x += k.speed * dt;
          if (k.c.position.x > 17) k.c.position.x = -17;
        }
      });
    }
  }

  return { animators, placeGroups, clickables };
}
