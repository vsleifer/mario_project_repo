// Run with: node --test "static/js/campus/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { NODES, PLACES, ROUTE34_Z, heightAt, hopPoints, shortestPath } from "./layout.js";

const SPOTS = ["som", "medicine", "art", "law", "environment", "drama", "gryphons", "dean"];

test("every place, including the Dean, sits on a walkway node", () => {
  assert.deepEqual(Object.keys(PLACES).sort(), [...SPOTS].sort());
  for (const p of Object.values(PLACES)) assert.ok(NODES[p.node], p.node);
});

test("all nodes are connected", () => {
  for (const id in NODES) assert.equal(shortestPath("c", id).at(-1), id);
});

test("shortest path SOM to Gryphon's", () => {
  assert.deepEqual(shortestPath("c", "e"), ["c", "b", "d", "L", "n", "e"]);
});

test("shortest path Law to Dean Dan", () => {
  assert.deepEqual(shortestPath("L", "v"), ["L", "d", "w", "v"]);
});

test("path to self is one node", () => {
  assert.deepEqual(shortestPath("v", "v"), ["v"]);
});

test("hop points start and end on the nodes, at most `step` apart", () => {
  const pts = hopPoints(shortestPath("c", "m"));
  assert.deepEqual(pts[0], NODES.c);
  assert.deepEqual(pts.at(-1), NODES.m);
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    assert.ok(d > 0 && d <= 0.55 + 1e-9, `hop ${i} is ${d}`);
  }
});

test("test_hop_points_follow_walkways_only: no hop point within 0.9 of Route 34", () => {
  for (const a of SPOTS) for (const b of SPOTS) {
    for (const [, z] of hopPoints(shortestPath(PLACES[a].node, PLACES[b].node))) {
      assert.ok(Math.abs(z - ROUTE34_Z) > 0.9, `${a}->${b} reaches z=${z}`);
    }
  }
});

test("Science Hill height", () => {
  assert.equal(heightAt(0, -5), 0.5);
  assert.equal(heightAt(0, 0), 0);
  assert.ok(Math.abs(heightAt(0, -3.5) - 0.25) < 1e-9);
});
