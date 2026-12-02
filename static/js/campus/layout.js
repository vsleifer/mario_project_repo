// Campus board layout: where every walkway, place and road sits, and how the
// bulldog finds its way between places. Pure data and math, with no Three.js,
// so it can be unit-tested with `node --test "static/js/campus/*.test.mjs"`.
//
// Units are board units; x runs left to right, z runs from the back of the board
// (north, Science Hill) to the front (south, Route 34). The layout is loosely
// directional, not a faithful map of New Haven.

// Walkway junctions and stops.
export const NODES = {
  a: [-3.6, -4.4], b: [0.2, -4.4], c: [3.2, -4.4], d: [0.2, -1.0], L: [-1.6, -1.0],
  n: [-3.6, -1.0], e: [-5.4, -1.0], o: [-3.6, 4.3], f: [-5.6, 4.3], g: [-1.6, 4.3],
  h: [0.2, 4.3], k: [0.2, 7.55], m: [3.5, 7.55], p: [7.6, -1.0], q: [7.6, -4.4],
  w: [0.2, 1.4], v: [2.0, 1.4],
};

// Brick walkways between nodes. None of them touches Route 34.
export const EDGES = [
  ["a", "b"], ["b", "c"], ["b", "d"], ["d", "L"], ["L", "n"], ["n", "e"], ["n", "o"], ["f", "o"],
  ["o", "g"], ["g", "h"], ["d", "w"], ["w", "h"], ["w", "v"], ["h", "k"], ["k", "m"], ["d", "p"],
  ["c", "q"], ["q", "p"],
];

// Each place: the node where the bulldog stops, the building's centre, and its footprint [w, d].
export const PLACES = {
  environment: { node: "a", pos: [-3.6, -6.2], footprint: [3.6, 1.6] },
  som: { node: "c", pos: [3.2, -5.9], footprint: [2.7, 1.7] },
  law: { node: "L", pos: [-1.6, -2.3], footprint: [2.4, 1.6] },
  gryphons: { node: "e", pos: [-5.4, -2.3], footprint: [2.4, 1.4] },
  drama: { node: "f", pos: [-5.6, 2.9], footprint: [2.3, 2.0] },
  art: { node: "g", pos: [-1.6, 2.9], footprint: [2.8, 1.6] },
  medicine: { node: "m", pos: [3.5, 6.2], footprint: [2.4, 1.4] },
  dean: { node: "v", pos: [3.1, 1.1], footprint: [1.4, 0.9] },
};

// Route 34, the board's only road, runs along the front edge at this z.
export const ROUTE34_Z = 8.85;

// Ground height: Science Hill is a 0.5-high terrace behind z = -3.9, sloping down to 0 at z = -3.1.
export function heightAt(x, z) {
  if (z <= -3.9) return 0.5;
  if (z >= -3.1) return 0;
  return (0.5 * (-3.1 - z)) / 0.8;
}

function edgeLength(a, b) {
  return Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
}

const NEIGHBOURS = {};
for (const [a, b] of EDGES) {
  (NEIGHBOURS[a] ??= []).push(b);
  (NEIGHBOURS[b] ??= []).push(a);
}

// Shortest walkway route between two nodes (Dijkstra), as node ids including both ends.
export function shortestPath(fromNode, toNode) {
  const dist = { [fromNode]: 0 };
  const prev = {};
  const done = new Set();
  while (true) {
    let u = null;
    for (const k in dist) if (!done.has(k) && (u === null || dist[k] < dist[u])) u = k;
    if (u === null || u === toNode) break;
    done.add(u);
    for (const v of NEIGHBOURS[u] ?? []) {
      const alt = dist[u] + edgeLength(u, v);
      if (dist[v] === undefined || alt < dist[v]) {
        dist[v] = alt;
        prev[v] = u;
      }
    }
  }
  if (dist[toNode] === undefined) return [];
  const path = [toNode];
  while (path[0] !== fromNode) path.unshift(prev[path[0]]);
  return path;
}

// The [x, z] points the bulldog lands on, one per hop, along a node path. Each edge is
// split into equal hops no longer than `step`; shared nodes appear once.
export function hopPoints(path, step = 0.55) {
  if (path.length === 0) return [];
  const pts = [NODES[path[0]]];
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = NODES[path[i]];
    const [bx, bz] = NODES[path[i + 1]];
    const n = Math.max(1, Math.ceil(edgeLength(path[i], path[i + 1]) / step - 1e-9));
    for (let j = 1; j <= n; j++) pts.push(j === n ? NODES[path[i + 1]] : [ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n]);
  }
  return pts;
}
