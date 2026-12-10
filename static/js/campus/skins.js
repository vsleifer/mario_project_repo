// The six school bulldog skins a player picks at signup. Every skin shares the same
// blocky bulldog build; only the fur, markings and clothes change.
//
// This module is plain data (no three.js), so it can be tested in Node. A skin is a
// list of boxes in the bulldog's own units, facing +z, each {w, h, d, c, x, y, z}
// with its bottom at y. Optional keys: rz (turn about z, radians), label/lc/fs (a text
// mark printed on the front face: text, colour, font size in units), ry (turn about y),
// arm (-1 or 1: part of that arm, so it can be raised), mark (a fur marking, kept
// when the bulldog changes into a cap and gown).
// models.js turns the list into meshes; the signup picker draws the same models.
//
// Chest marks are text placeholders, not the schools' real crests.

export const HEAD_Y = 0.46; // the head's offset above the body
const INK = "#1b1b22";

// Lighten (k > 1) or darken (k < 1) a #rrggbb colour.
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(k > 1 ? c + (255 - c) * (k - 1) : c * k)));
  return "#" + [16, 8, 0].map((s) => f((n >> s) & 255).toString(16).padStart(2, "0")).join("");
}

// The base bulldog in a palette: {fur, furShade, muzzle, top, sleeve?, legs?, shoes, shoeH?, pack?}.
// Returns the box list plus B (add a body box) and H (add a head box).
function base(p) {
  const boxes = [];
  boxes.palette = p;
  const B = (w, h, d, c, x, y, z, o) => { boxes.push({ w, h, d, c, x, y, z, ...o }); };
  const H = (w, h, d, c, x, y, z, o) => B(w, h, d, c, x, y + HEAD_Y, z, { ...o, head: true });
  const shoeH = p.shoeH || 0.06;
  for (const s of [-1, 1]) {
    B(0.13, shoeH, 0.17, p.shoes, s * 0.08, 0, 0.02);
    B(0.1, 0.14, 0.1, p.legs || p.fur, s * 0.08, 0.06, 0);
    B(0.08, 0.2, 0.1, p.sleeve || p.top, s * 0.21, 0.24, 0, { arm: s });
    B(0.07, 0.05, 0.08, p.fur, s * 0.21, 0.19, 0, { arm: s });
  }
  B(0.34, 0.27, 0.24, p.top, 0, 0.19, 0);
  if (p.pack) {
    B(0.28, 0.29, 0.12, p.pack, 0, 0.17, -0.18);
    B(0.2, 0.1, 0.04, shade(p.pack, 0.75), 0, 0.2, -0.25);
  }
  H(0.42, 0.38, 0.38, p.fur, 0, 0, 0);
  H(0.26, 0.12, 0.08, p.muzzle, 0, 0.05, 0.22);
  H(0.22, 0.05, 0.07, p.muzzle, 0, 0, 0.235);
  H(0.09, 0.05, 0.04, INK, 0, 0.14, 0.26);
  for (const s of [-1, 1]) {
    H(0.025, 0.035, 0.02, "#ffffff", s * 0.07, 0.045, 0.27);
    H(0.05, 0.07, 0.02, INK, s * 0.11, 0.2, 0.195);
    H(0.014, 0.014, 0.01, "#ffffff", s * 0.11 + 0.01, 0.245, 0.206);
    H(0.12, 0.11, 0.07, p.furShade, s * 0.18, 0.34, 0, { rz: -s * 0.55 });
  }
  return { boxes, B, H };
}

// +x is the wearer's left, so chest marks sit at positive x.
const BUILDERS = {
  som() { // navy quarter-zip, khakis, loafers
    const navy = "#1f2d55", rib = "#18223f", zip = "#c9ccd3";
    const { boxes, B } = base({ fur: "#e9b66b", furShade: "#c98a3f", muzzle: "#f7e6c4", top: navy, legs: "#c8b48a", shoes: "#6b4226", pack: "#5b6270" });
    B(0.3, 0.07, 0.22, rib, 0, 0.42, 0.015);
    B(0.016, 0.15, 0.01, zip, 0, 0.33, 0.133);
    B(0.03, 0.035, 0.012, zip, 0, 0.35, 0.14);
    B(0.355, 0.035, 0.255, rib, 0, 0.19, 0);
    for (const s of [-1, 1]) B(0.088, 0.03, 0.108, rib, s * 0.21, 0.235, 0);
    B(0.1, 0.055, 0.01, navy, 0.09, 0.335, 0.125, { label: "SOM", lc: "#ffffff", fs: 0.038 });
    return boxes;
  },

  medicine() { // white coat over teal scrubs, stethoscope; dark fur with a white blaze
    const coat = "#f7f7f4", teal = "#2f8a84", tube = "#2b2f36", cream = "#efe6d6";
    const { boxes, B, H } = base({ fur: "#2e2925", furShade: "#1a1715", muzzle: "#e9dcc8", top: coat, legs: teal, shoes: "#eef1f3" });
    B(0.36, 0.12, 0.26, coat, 0, 0.1, 0);
    B(0.1, 0.13, 0.01, teal, 0, 0.33, 0.123);
    for (const s of [-1, 1]) B(0.035, 0.2, 0.01, "#e2e2dc", s * 0.075, 0.24, 0.125, { rz: s * 0.25 });
    B(0.2, 0.025, 0.03, tube, 0, 0.445, 0.11);
    B(0.02, 0.15, 0.012, tube, -0.08, 0.3, 0.132);
    B(0.055, 0.055, 0.02, "#c0c6cc", -0.08, 0.26, 0.138);
    B(0.095, 0.07, 0.01, "#ecece6", 0.1, 0.24, 0.13, { label: "MED", lc: "#00356b", fs: 0.03 });
    B(0.012, 0.045, 0.01, "#00356b", 0.125, 0.29, 0.137);
    H(0.06, 0.13, 0.012, cream, 0, 0.17, 0.194, { mark: true });
    for (const s of [-1, 1]) H(0.075, 0.095, 0.01, cream, s * 0.11, 0.185, 0.192, { mark: true });
    return boxes;
  },

  art() { // paint-splattered overalls, striped tee, red beret
    const denim = "#4b6fa8", tee = "#f4f1ea", stripe = "#22336b", red = "#c9412b";
    const { boxes, B, H } = base({ fur: "#ece0cc", furShade: "#3a322c", muzzle: "#fbf5ea", top: tee, legs: denim, shoes: red, pack: "#d8a52a" });
    for (const s of [-1, 1]) for (const y of [0.29, 0.35, 0.41]) B(0.084, 0.022, 0.104, stripe, s * 0.21, y, 0);
    for (const y of [0.3, 0.36, 0.42]) B(0.345, 0.02, 0.245, stripe, 0, y, 0);
    B(0.35, 0.1, 0.25, denim, 0, 0.19, 0);
    B(0.22, 0.13, 0.012, denim, 0, 0.27, 0.124);
    for (const s of [-1, 1]) {
      B(0.04, 0.12, 0.012, denim, s * 0.085, 0.34, 0.124);
      B(0.022, 0.022, 0.01, "#ffb81c", s * 0.085, 0.385, 0.132);
    }
    B(0.09, 0.05, 0.01, "#3d5f93", 0.04, 0.3, 0.132, { label: "ART", lc: "#ffffff", fs: 0.032 });
    const dabs = [["#e0569b", -0.07, 0.28], ["#f0c419", -0.03, 0.235], ["#2a9d8f", 0.07, 0.25],
      ["#e8742a", 0.1, 0.205], ["#e0569b", 0.085, 0.1], ["#f0c419", -0.075, 0.13]];
    for (const [c, x, y] of dabs) B(0.026, 0.022, 0.01, c, x, y, y > 0.2 ? 0.132 : 0.052);
    H(0.13, 0.13, 0.012, "#4a403a", 0.11, 0.17, 0.19, { mark: true });
    H(0.4, 0.06, 0.38, red, 0.03, 0.37, -0.01, { rz: -0.14 });
    H(0.03, 0.04, 0.03, red, 0.02, 0.43, -0.01);
    return boxes;
  },

  law() { // charcoal blazer, burgundy tie, tortoiseshell glasses, brindle stripes
    const blazer = "#3b3f4a", lapel = "#2c2f38", tie = "#7a1f2b", shell = "#5a3a22";
    const { boxes, B, H } = base({ fur: "#a9743f", furShade: "#6e4526", muzzle: "#e8cfa6", top: blazer, legs: "#555a66", shoes: "#1b1b22", pack: "#6b4226" });
    B(0.1, 0.15, 0.01, "#f4f1ea", 0, 0.31, 0.122);
    B(0.035, 0.13, 0.012, tie, 0, 0.3, 0.128);
    B(0.045, 0.03, 0.014, tie, 0, 0.425, 0.128);
    for (const s of [-1, 1]) B(0.045, 0.17, 0.012, lapel, s * 0.07, 0.29, 0.126, { rz: s * 0.32 });
    B(0.085, 0.06, 0.01, tie, 0.12, 0.24, 0.124, { label: "LAW", lc: "#ffb81c", fs: 0.028 });
    for (const s of [-1, 1]) {
      const x = s * 0.11;
      H(0.11, 0.016, 0.012, shell, x, 0.278, 0.21);
      H(0.11, 0.014, 0.012, shell, x, 0.19, 0.21);
      H(0.014, 0.1, 0.012, shell, x - 0.048, 0.19, 0.21);
      H(0.014, 0.1, 0.012, shell, x + 0.048, 0.19, 0.21);
    }
    H(0.04, 0.014, 0.012, shell, 0, 0.25, 0.21);
    for (const x of [-0.12, 0.02, 0.14]) H(0.03, 0.022, 0.2, "#8a5a2e", x, 0.375, -0.06, { mark: true });
    return boxes;
  },

  environment() { // fleece vest over flannel, knit beanie, hiking boots
    const vest = "#3f6b4a", flannel = "#b5452f", plaid = "#7e2c1e", beanie = "#c8962e";
    const { boxes, B, H } = base({ fur: "#c9813f", furShade: "#9a5a28", muzzle: "#f1dcb8", top: vest, sleeve: flannel, legs: "#8a8458", shoes: "#5a3a22", shoeH: 0.09, pack: "#d8742a" });
    for (const s of [-1, 1]) {
      B(0.084, 0.02, 0.104, plaid, s * 0.21, 0.3, 0);
      B(0.084, 0.02, 0.104, plaid, s * 0.21, 0.37, 0);
      B(0.02, 0.2, 0.104, plaid, s * 0.21, 0.24, 0);
    }
    B(0.36, 0.25, 0.26, vest, 0, 0.2, 0);
    B(0.14, 0.05, 0.01, flannel, 0, 0.41, 0.132);
    B(0.016, 0.23, 0.01, "#2b4a33", 0, 0.2, 0.134);
    B(0.09, 0.05, 0.01, "#2f5238", 0.09, 0.34, 0.134, { label: "YSE", lc: "#f5ecd7", fs: 0.03 });
    B(0.32, 0.08, 0.09, vest, 0, 0.09, -0.19);
    H(0.44, 0.1, 0.4, beanie, 0, 0.33, 0);
    H(0.45, 0.04, 0.41, shade(beanie, 0.8), 0, 0.31, 0);
    H(0.1, 0.08, 0.1, "#f5ecd7", 0, 0.43, 0);
    return boxes;
  },

  drama() { // crew blacks, turtleneck, stage manager's headset; white fur with tan spots
    const black = "#1f1f26", gear = "#3a3a44", red = "#e0473a", spot = "#c98a3f";
    const { boxes, B, H } = base({ fur: "#f3eee5", furShade: spot, muzzle: "#fbf8f1", top: black, legs: "#24242b", shoes: "#2a2a2a", pack: "#2b2b33" });
    B(0.27, 0.08, 0.21, "#2a2a33", 0, 0.42, 0.01);
    B(0.12, 0.045, 0.01, black, 0.085, 0.335, 0.125, { label: "DRAMA", lc: red, fs: 0.024 });
    H(0.14, 0.13, 0.012, spot, -0.11, 0.17, 0.19, { mark: true });
    H(0.16, 0.022, 0.12, spot, 0.07, 0.375, -0.11, { mark: true });
    H(0.022, 0.12, 0.1, spot, 0.205, 0.08, -0.11, { mark: true });
    for (const s of [-1, 1]) {
      H(0.025, 0.16, 0.06, gear, s * 0.222, 0.24, 0);
      H(0.04, 0.1, 0.1, gear, s * 0.228, 0.13, 0);
    }
    H(0.47, 0.025, 0.06, gear, 0, 0.385, 0);
    H(0.015, 0.015, 0.2, gear, -0.235, 0.11, 0.12);
    H(0.1, 0.015, 0.015, gear, -0.19, 0.11, 0.215);
    H(0.035, 0.035, 0.035, red, -0.135, 0.1, 0.215);
    return boxes;
  },
};

// Same order and slugs as AVATARS in core/schools.py.
export const SKIN_SLUGS = ["som", "medicine", "art", "law", "environment", "drama"];
export const DEFAULT_SKIN = "som";

// The box list for a skin slug; an unknown slug gets the default skin.
export function skinBoxes(slug) {
  return (BUILDERS[slug] || BUILDERS[DEFAULT_SKIN])();
}

// Each school's colour, used for the graduate's stole.
export const SKIN_ACCENTS = {
  som: "#1f2d55", medicine: "#2f7f7a", art: "#c9412b",
  law: "#7a1f2b", environment: "#3f6b4a", drama: "#b8322a",
};

// The same bulldog (fur and markings from its skin) in a black cap and gown, with a
// stole in its school's colour. Used by the graduation ceremony.
export function graduateBoxes(slug) {
  const key = BUILDERS[slug] ? slug : DEFAULT_SKIN;
  const skin = BUILDERS[key]();
  const p = skin.palette, gown = "#17171d", trim = "#26262f", accent = SKIN_ACCENTS[key], gold = "#ffb81c";
  const { boxes, B, H } = base({ fur: p.fur, furShade: p.furShade, muzzle: p.muzzle, top: gown, legs: gown, shoes: INK });
  boxes.push(...skin.filter((b) => b.mark));
  B(0.37, 0.17, 0.27, gown, 0, 0.06, 0); // the gown falls over the legs
  for (const s of [-1, 1]) {
    B(0.11, 0.05, 0.13, trim, s * 0.21, 0.235, 0, { arm: s }); // wide sleeve cuffs
    B(0.05, 0.3, 0.012, accent, s * 0.075, 0.15, 0.126); // stole
  }
  B(0.24, 0.035, 0.25, accent, 0, 0.43, 0);
  H(0.36, 0.08, 0.36, gown, 0, 0.36, 0); // mortarboard
  H(0.56, 0.03, 0.56, gown, 0, 0.44, 0, { ry: Math.PI / 8 });
  H(0.04, 0.02, 0.04, gold, 0, 0.47, 0);
  H(0.018, 0.15, 0.018, gold, 0.21, 0.3, 0.1);
  H(0.04, 0.05, 0.04, gold, 0.21, 0.26, 0.1);
  return boxes;
}
