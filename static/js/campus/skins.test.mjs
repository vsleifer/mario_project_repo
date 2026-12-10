// Run with: node --test "static/js/campus/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_SKIN, SKIN_ACCENTS, SKIN_SLUGS, graduateBoxes, shade, skinBoxes } from "./skins.js";

test("the skins match the avatar choices in core/schools.py, in order", () => {
  const py = readFileSync(new URL("../../../core/schools.py", import.meta.url), "utf8");
  const block = py.slice(py.indexOf("AVATARS = ["), py.indexOf("]", py.indexOf("AVATARS = [")));
  const slugs = [...block.matchAll(/\(\s*"([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(SKIN_SLUGS, slugs);
});

test("every skin builds a full bulldog of valid boxes", () => {
  for (const slug of SKIN_SLUGS) {
    const boxes = skinBoxes(slug);
    assert.ok(boxes.length > 20, slug);
    for (const b of boxes) {
      for (const k of ["w", "h", "d", "x", "y", "z"]) assert.ok(Number.isFinite(b[k]), `${slug} ${k}`);
      assert.match(b.c, /^#[0-9a-f]{6}$/, slug);
    }
  }
});

test("each skin has its school's chest mark on the wearer's left (+x)", () => {
  const marks = { som: "SOM", medicine: "MED", art: "ART", law: "LAW", environment: "YSE", drama: "DRAMA" };
  for (const slug of SKIN_SLUGS) {
    const labels = skinBoxes(slug).filter((b) => b.label);
    assert.equal(labels.length, 1, slug);
    assert.equal(labels[0].label, marks[slug]);
    assert.ok(labels[0].x > 0, slug);
  }
});

test("an unknown skin falls back to the default", () => {
  assert.deepEqual(skinBoxes("owl"), skinBoxes(DEFAULT_SKIN));
  assert.deepEqual(skinBoxes(undefined), skinBoxes(DEFAULT_SKIN));
});

test("shade lightens and darkens", () => {
  assert.equal(shade("#808080", 0.5), "#404040");
  assert.equal(shade("#000000", 2), "#ffffff");
});

test("every graduate wears a cap, gown and school stole, and keeps its fur markings", () => {
  for (const slug of SKIN_SLUGS) {
    const skin = skinBoxes(slug), grad = graduateBoxes(slug);
    assert.equal(grad.filter((b) => b.label).length, 0, `${slug}: no outfit chest mark on the gown`);
    assert.equal(grad.filter((b) => b.mark).length, skin.filter((b) => b.mark).length, slug);
    assert.ok(grad.some((b) => b.c === SKIN_ACCENTS[slug]), `${slug}: stole`);
    assert.ok(grad.some((b) => b.head && b.ry), `${slug}: mortarboard`);
    for (const s of [-1, 1]) assert.ok(grad.some((b) => b.arm === s), `${slug}: arm ${s}`);
  }
});
