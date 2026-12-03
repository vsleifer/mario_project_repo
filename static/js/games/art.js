// Shared art kit for the minigames, so every game looks like part of the
// campus board: flat-shaded low-poly shapes (each form split into a lit face
// and a shaded face, no outlines), the board's autumn palette, Yale blue and
// gold accents, and the player's bulldog. Colors come from
// static/js/campus/models.js and world.js.
(function () {
  "use strict";

  var C = {
    navy: "#22336b", yale: "#00356b", yaleDeep: "#001f40", gold: "#ffb81c", goldSoft: "#ffd36b",
    cream: "#f5ecd7", white: "#f4f1ea", stone: "#c2b9a7", stoneDark: "#8f877a",
    wood: "#a8774a", woodDark: "#6e4a2d", brick: "#b5543c", brickDark: "#8e3f2e",
    trunk: "#5e3f28", pine: "#3d6b4a", pumpkin: "#e87b1e", teal: "#2a9d8f",
    grass: "#a5b45d", grassHill: "#b2bd66", lawn: "#8fae4e", dirt: "#8a5a3b", walkway: "#b9774f",
    sky: "#cfe0f5", haze: "#f7dcb6", ink: "#1b1b22", red: "#c0392b", green: "#3e8e4f",
    // Pop-up text colors; MiniGame.popText outlines them in navy.
    good: "#ffffff", great: "#b8f2a0", bonus: "#ffd36b", bad: "#ff8f80"
  };
  var MAPLE = ["#e0662d", "#c9412b", "#f0a32a", "#d8822b", "#b8322a", "#e8b730"];
  var DOG = { fur: "#e9b66b", furShade: "#c98a3f", muzzle: "#f7e6c4", ear: "#8a5a35", nose: "#2b2024" };
  var VARSITY = "Graduate, Rockwell, 'Roboto Slab', Georgia, serif";
  var BODY = "'Source Sans 3', 'Source Sans Pro', -apple-system, 'Segoe UI', sans-serif";

  // Lighten (amt > 0) or darken (amt < 0) a #rrggbb color.
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(c) { return Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt))); }
    return "#" + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
  }

  function poly(ctx, pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  // A box seen from the front with a lit left face and a shaded right face.
  function facetRect(ctx, x, y, w, h, color, split) {
    var sx = x + w * (split || 0.55);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, sx - x, h);
    ctx.fillStyle = shade(color, -0.14);
    ctx.fillRect(sx, y, x + w - sx, h);
  }

  // Sky in flat bands (no smooth gradient), cool at the top, warm at the horizon.
  function sky(ctx, g, y0, y1, top, bottom) {
    top = top || C.sky;
    bottom = bottom || C.haze;
    var bands = 5, h = (y1 - y0) / bands;
    for (var i = 0; i < bands; i++) {
      ctx.fillStyle = mix(top, bottom, i / (bands - 1));
      ctx.fillRect(0, y0 + i * h, g.W, h + 1);
    }
  }

  function mix(a, b, t) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    function ch(s) { return Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t); }
    return "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }

  // A faceted ridge of hills: alternating lit and shaded triangles.
  function hills(ctx, g, baseY, height, color, seed) {
    var pts = [], step = 60, s = seed || 1;
    for (var x = -step, i = 0; x <= g.W + step; x += step, i++) {
      pts.push([x, baseY - height * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + s)))]);
    }
    for (var k = 0; k < pts.length - 1; k++) {
      var a = pts[k], b = pts[k + 1];
      poly(ctx, [a, b, [b[0], baseY + 2], [a[0], baseY + 2]], k % 2 ? color : shade(color, -0.08));
    }
  }

  // Grass with a scatter of fallen leaves.
  function ground(ctx, g, y, color) {
    ctx.fillStyle = color || C.grass;
    ctx.fillRect(0, y, g.W, g.H - y);
    ctx.fillStyle = shade(color || C.grass, -0.1);
    ctx.fillRect(0, y, g.W, 4);
    for (var i = 0; i < 26; i++) {
      var lx = (i * 97 + 13) % g.W, ly = y + 10 + ((i * 53) % Math.max(10, g.H - y - 14));
      leaf(ctx, lx, ly, 4, MAPLE[i % MAPLE.length], i);
    }
  }

  function leaf(ctx, x, y, r, color, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    poly(ctx, [[0, -r], [r * 0.8, 0], [0, r], [-r * 0.8, 0]], color);
    poly(ctx, [[0, -r], [r * 0.8, 0], [0, r]], shade(color, -0.15));
    ctx.restore();
  }

  // Falling leaves, computed from time alone so they need no state.
  function fallingLeaves(ctx, g, t, count, alpha) {
    ctx.globalAlpha = alpha == null ? 0.9 : alpha;
    for (var i = 0; i < (count || 14); i++) {
      var speed = 18 + (i * 7) % 22;
      var x = ((i * 71) % g.W + Math.sin(t * 0.9 + i) * 18 + t * 8) % g.W;
      var y = ((i * 113) % g.H + t * speed) % g.H;
      leaf(ctx, x, y, 4 + (i % 3), MAPLE[i % MAPLE.length], t * (1 + i % 3) + i);
    }
    ctx.globalAlpha = 1;
  }

  // A low-poly sugar maple: faceted trunk and a crown of lit/shaded clusters.
  function maple(ctx, x, baseY, s, colorIndex) {
    s = s || 1;
    var c = MAPLE[(colorIndex || 0) % MAPLE.length];
    poly(ctx, [[x - 6 * s, baseY], [x - 4 * s, baseY - 50 * s], [x + 4 * s, baseY - 50 * s], [x + 6 * s, baseY]], C.trunk);
    poly(ctx, [[x, baseY], [x, baseY - 50 * s], [x + 4 * s, baseY - 50 * s], [x + 6 * s, baseY]], shade(C.trunk, -0.2));
    [[-16, -58, 24], [16, -60, 22], [0, -80, 26]].forEach(function (b, i) {
      var cx = x + b[0] * s, cy = baseY + b[1] * s, r = b[2] * s;
      var col = i === 2 ? c : MAPLE[((colorIndex || 0) + i + 1) % MAPLE.length];
      var hex = [];
      for (var k = 0; k < 6; k++) hex.push([cx + Math.cos(k * Math.PI / 3 + 0.5) * r, cy + Math.sin(k * Math.PI / 3 + 0.5) * r * 0.85]);
      poly(ctx, hex, col);
      poly(ctx, [[cx, cy], hex[5], hex[0], hex[1], hex[2]], shade(col, -0.14));
    });
  }

  function pine(ctx, x, baseY, s) {
    s = s || 1;
    ctx.fillStyle = C.trunk;
    ctx.fillRect(x - 3 * s, baseY - 10 * s, 6 * s, 10 * s);
    for (var i = 0; i < 3; i++) {
      var y = baseY - 10 * s - i * 16 * s, w = (22 - i * 5) * s;
      poly(ctx, [[x - w, y], [x, y - 26 * s], [x, y]], C.pine);
      poly(ctx, [[x, y], [x, y - 26 * s], [x + w, y]], shade(C.pine, -0.2));
    }
  }

  // The player's bulldog, front view, standing with its feet at (x, y).
  // opts: outfit (sweater color), trim, hat ("scrubs" | "apron" | null),
  // arms ("down" | "up" | "out"), bob (vertical offset), scale.
  function bulldog(ctx, x, y, opts) {
    opts = opts || {};
    var s = opts.scale || 1, outfit = opts.outfit || C.navy, trim = opts.trim || C.gold;
    ctx.save();
    ctx.translate(x, y + (opts.bob || 0));
    ctx.scale(s, s);
    // legs
    facetRect(ctx, -14, -10, 10, 10, DOG.furShade);
    facetRect(ctx, 4, -10, 10, 10, DOG.furShade);
    // arms behind the body when raised
    var arms = opts.arms || "down";
    function arm(side) {
      var hx = arms === "up" ? side * 26 : arms === "out" ? side * 30 : side * 22;
      var hy = arms === "up" ? -56 : arms === "out" ? -34 : -16;
      poly(ctx, [[side * 12, -36], [side * 18, -34], [hx + side * 4, hy + 4], [hx - side * 4, hy - 2]], shade(outfit, -0.1));
      poly(ctx, [[hx - 5, hy - 5], [hx + 5, hy - 5], [hx + 6, hy + 4], [hx - 6, hy + 4]], DOG.fur);
    }
    arm(-1); arm(1);
    // body: sweater or outfit
    poly(ctx, [[-15, -40], [15, -40], [19, -8], [-19, -8]], outfit);
    poly(ctx, [[1, -40], [15, -40], [19, -8], [1, -8]], shade(outfit, -0.16));
    ctx.fillStyle = trim;
    ctx.fillRect(-19, -12, 38, 4);
    if (opts.hat === "apron") {
      poly(ctx, [[-11, -36], [11, -36], [13, -8], [-13, -8]], C.white);
      poly(ctx, [[1, -36], [11, -36], [13, -8], [1, -8]], shade(C.white, -0.1));
    } else {
      ctx.fillStyle = trim;
      ctx.font = "16px " + VARSITY;
      ctx.textAlign = "center";
      ctx.fillText("Y", 0, -18);
    }
    // head
    var head = [[-21, -60], [-13, -76], [13, -76], [21, -60], [17, -42], [-17, -42]];
    poly(ctx, head, DOG.fur);
    poly(ctx, [[0, -76], [13, -76], [21, -60], [17, -42], [0, -42]], DOG.furShade);
    poly(ctx, [[-21, -62], [-27, -74], [-14, -72]], DOG.ear);
    poly(ctx, [[21, -62], [27, -74], [14, -72]], shade(DOG.ear, -0.2));
    poly(ctx, [[-12, -54], [12, -54], [14, -45], [0, -40], [-14, -45]], DOG.muzzle);
    poly(ctx, [[0, -54], [12, -54], [14, -45], [0, -40]], shade(DOG.muzzle, -0.08));
    poly(ctx, [[-5, -54], [5, -54], [3, -49], [-3, -49]], DOG.nose);
    ctx.fillStyle = DOG.nose;
    ctx.fillRect(-9, -63, 5, 5);
    ctx.fillRect(4, -63, 5, 5);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-8, -63, 2, 2);
    ctx.fillRect(5, -63, 2, 2);
    if (opts.hat === "scrubs") {
      poly(ctx, [[-19, -70], [-12, -82], [12, -82], [19, -70]], C.teal);
      poly(ctx, [[0, -82], [12, -82], [19, -70], [0, -70]], shade(C.teal, -0.15));
    }
    ctx.restore();
  }

  // The navy-and-gold banner across the top of every game.
  var BANNER_H = 30;
  function banner(ctx, g, title, right) {
    ctx.fillStyle = C.yaleDeep;
    ctx.fillRect(0, 0, g.W, BANNER_H);
    ctx.fillStyle = C.gold;
    ctx.fillRect(0, BANNER_H - 3, g.W, 3);
    ctx.font = "15px " + VARSITY;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = C.gold;
    ctx.fillText(title.toUpperCase(), 10, BANNER_H / 2);
    if (right) {
      ctx.textAlign = "right";
      ctx.fillStyle = C.white;
      ctx.font = "700 13px " + BODY;
      ctx.fillText(right, g.W - 10, BANNER_H / 2);
    }
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
  }

  // Hearts drawn as small faceted shapes, for games with lives.
  function hearts(ctx, x, y, have, total) {
    for (var i = 0; i < total; i++) {
      var cx = x + i * 18, col = i < have ? C.red : "rgba(255,255,255,0.35)";
      poly(ctx, [[cx, y + 6], [cx - 7, y - 1], [cx - 4, y - 5], [cx, y - 2], [cx + 4, y - 5], [cx + 7, y - 1]], col);
    }
  }

  // A rounded tag like the board's place labels: navy with gold text.
  function tag(ctx, x, y, text, bg, fg) {
    ctx.font = "700 12px " + BODY;
    var w = ctx.measureText(text).width + 16;
    ctx.fillStyle = bg || C.navy;
    MiniGame.roundRect(ctx, x - w / 2, y - 11, w, 22, 11);
    ctx.fill();
    ctx.fillStyle = fg || C.goldSoft;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 1);
    ctx.textBaseline = "alphabetic";
  }

  // A meter bar: track plus fill, in flat colors.
  function meter(ctx, x, y, w, h, frac, color, track) {
    ctx.fillStyle = track || "rgba(0,31,64,0.35)";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  }

  window.Art = {
    C: C, MAPLE: MAPLE, DOG: DOG, VARSITY: VARSITY, BODY: BODY, BANNER_H: BANNER_H,
    shade: shade, mix: mix, poly: poly, facetRect: facetRect, sky: sky, hills: hills, ground: ground,
    leaf: leaf, fallingLeaves: fallingLeaves, maple: maple, pine: pine, bulldog: bulldog,
    banner: banner, hearts: hearts, tag: tag, meter: meter
  };
})();
