// Spot the Forgery: the School of Art minigame. At the Green Hall gallery an
// abstract painting hangs above its forgery. Tap the differences in either
// painting (a shape's color, position, or size, or a missing shape). A tap on a
// spot with no difference costs points, so tapping everywhere scores poorly.
// Finding every difference earns a speed bonus and brings a subtler painting.
// Paintings are generated in the browser, so every round is different.
(function () {
  "use strict";

  var SECONDS = 60;
  var PW = 300, PH = 190;                       // painting size in canvas units
  var TOP = { x: 30, y: 64 };                   // the original
  var BOTTOM = { x: 30, y: 304 };               // the forgery
  var FOUND_POINTS = 3, MISS_POINTS = -2;
  var PAUSE_SECONDS = 1.1;                      // after a painting is solved
  var UNVEIL_SECONDS = 0.4;                     // new painting fading in; taps ignored
  var MIN_HIT_RADIUS = 24;                      // generous targets for fingers

  var PALETTE = ["#d62828", "#f6bd18", "#1d3557", "#2a9d8f", "#f77f00", "#1b1b1b", "#7b2cbf", "#e9e3d5"];
  var GROUNDS = ["#f4efe3", "#e8eef2", "#f6e7d8", "#eef3e6"];

  var A = window.Art;
  var painting, forgery, diffs, marks, pops;
  var level, solvedAt, unveil, paintingStartedAt;

  // ---- colors -------------------------------------------------------------

  function hexToHsl(hex) {
    var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s, l: l };
  }

  function hslToCss(c) {
    return "hsl(" + Math.round(c.h) + ", " + Math.round(c.s * 100) + "%, " + Math.round(c.l * 100) + "%)";
  }

  // A color that differs from `hex` by an amount that shrinks as rounds go on.
  function shiftColor(hex, lvl) {
    if (lvl === 0) {
      var others = PALETTE.slice(0, -1).filter(function (c) { return c !== hex; });   // not the cream
      return others[Math.floor(Math.random() * others.length)];
    }
    var c = hexToHsl(hex);
    if (c.s < 0.15 || lvl >= 3) {               // greys and late rounds: change lightness
      var dl = [0, 0, 0.24, 0.18][lvl] || 0.18;
      c.l = c.l > 0.5 ? c.l - dl : c.l + dl;
      if (c.s < 0.15) { c.s = 0.55; c.h = Math.random() * 360; }
    } else {
      c.h = (c.h + (Math.random() < 0.5 ? -1 : 1) * [0, 55, 38][lvl] + 360) % 360;
    }
    return hslToCss(c);
  }

  // ---- painting generation -------------------------------------------------

  function rand(a, b) { return a + Math.random() * (b - a); }

  function extent(s) {                          // rough radius of a shape
    if (s.type === "circle") return s.size / 2;
    if (s.type === "rect") return Math.sqrt(s.size * s.size + s.size * s.aspect * s.size * s.aspect) / 2;
    return s.size * 0.58;                         // triangle
  }

  function makePainting() {
    var shapes = [];
    var tries = 0;
    while (shapes.length < 9 && tries++ < 500) {
      var x = rand(26, PW - 26), y = rand(24, PH - 24);
      var crowded = shapes.some(function (s) { return Math.hypot(s.x - x, s.y - y) < 50; });
      if (crowded) continue;
      shapes.push({
        type: ["circle", "rect", "triangle"][Math.floor(Math.random() * 3)],
        x: x, y: y,
        size: rand(26, 52),
        aspect: rand(0.5, 1.4),
        rot: rand(-0.6, 0.6),
        color: PALETTE[Math.floor(Math.random() * (PALETTE.length - 1))]
      });
    }
    return {
      ground: GROUNDS[Math.floor(Math.random() * GROUNDS.length)],
      band: { y: rand(30, PH - 60), h: rand(30, 60), color: PALETTE[Math.floor(Math.random() * PALETTE.length)] },
      shapes: shapes
    };
  }

  function makeForgery(original, count, lvl) {
    var copy = {
      ground: original.ground,
      band: original.band,
      shapes: original.shapes.map(function (s) { return Object.assign({}, s); })
    };
    var picks = copy.shapes.map(function (_, i) { return i; })
      .sort(function () { return Math.random() - 0.5; })
      .slice(0, count);
    var move = [40, 30, 22, 16][lvl];
    var scale = [1.7, 1.45, 1.32, 1.25][lvl];
    var found = [];
    picks.forEach(function (i) {
      var s = copy.shapes[i];
      var o = original.shapes[i];
      var kind = ["color", "move", "size", "missing"][Math.floor(Math.random() * 4)];
      var spots = [{ x: o.x, y: o.y, r: Math.max(MIN_HIT_RADIUS, extent(o) + 10) }];
      if (kind === "color") {
        s.color = shiftColor(o.color, lvl);
      } else if (kind === "move") {
        var angle = Math.random() * Math.PI * 2;
        s.x = Math.min(PW - 20, Math.max(20, o.x + Math.cos(angle) * move));
        s.y = Math.min(PH - 20, Math.max(20, o.y + Math.sin(angle) * move));
        spots.push({ x: s.x, y: s.y, r: Math.max(MIN_HIT_RADIUS, extent(s) + 10) });
      } else if (kind === "size") {
        s.size = o.size * (Math.random() < 0.5 || o.size * scale > 64 ? 1 / scale : scale);
      } else {
        s.hidden = true;
      }
      found.push({ kind: kind, spots: spots, found: false });
    });
    return { painting: copy, diffs: found };
  }

  function newPainting(g) {
    var count = 3 + Math.min(2, level);
    painting = makePainting();
    var f = makeForgery(painting, count, Math.min(3, level));
    forgery = f.painting;
    diffs = f.diffs;
    marks = [];
    solvedAt = null;
    unveil = UNVEIL_SECONDS;
    paintingStartedAt = g.time + UNVEIL_SECONDS;
    updateStatus(g);
  }

  function updateStatus(g) {
    var n = diffs.filter(function (d) { return d.found; }).length;
    g.status("Painting " + (level + 1) + ": " + n + "/" + diffs.length + " found");
  }

  // ---- input --------------------------------------------------------------

  function toPainting(x, y) {
    if (x >= TOP.x && x <= TOP.x + PW && y >= TOP.y && y <= TOP.y + PH) return { x: x - TOP.x, y: y - TOP.y };
    if (x >= BOTTOM.x && x <= BOTTOM.x + PW && y >= BOTTOM.y && y <= BOTTOM.y + PH) return { x: x - BOTTOM.x, y: y - BOTTOM.y };
    return null;
  }

  function tap(g, x, y) {
    if (solvedAt !== null || unveil > 0) return;
    var p = toPainting(x, y);
    if (!p) return;                               // taps on the wall are ignored

    var hit = null, best = Infinity;
    diffs.forEach(function (d) {
      d.spots.forEach(function (s) {
        var dist = Math.hypot(p.x - s.x, p.y - s.y);
        if (dist <= s.r && dist < best) { best = dist; hit = d; }
      });
    });

    if (hit && hit.found) return;                 // already circled: no penalty
    if (hit) {
      hit.found = true;
      g.add(FOUND_POINTS);
      pops.push({ text: "+" + FOUND_POINTS, x: x, y: y - 18, life: 0.7, color: A.C.great });
      updateStatus(g);
      if (diffs.every(function (d) { return d.found; })) solved(g);
    } else {
      g.add(MISS_POINTS);
      marks.push({ x: p.x, y: p.y, life: 0.8 });
      pops.push({ text: String(MISS_POINTS), x: x, y: y - 18, life: 0.7, color: A.C.bad });
    }
  }

  function solved(g) {
    var seconds = g.time - paintingStartedAt;
    var bonus = 5 + Math.max(0, 10 - Math.floor(seconds / 2));   // 5 to 15 points
    g.add(bonus);
    pops.push({ text: "Forgery exposed! +" + bonus, x: g.W / 2, y: 290, life: 1.2, color: A.C.bonus, big: true });
    solvedAt = g.time;
  }

  // ---- drawing ------------------------------------------------------------

  function drawShape(ctx, s, ox, oy) {
    if (s.hidden) return;
    ctx.save();
    ctx.translate(ox + s.x, oy + s.y);
    ctx.rotate(s.rot);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    if (s.type === "circle") {
      ctx.arc(0, 0, s.size / 2, 0, Math.PI * 2);
    } else if (s.type === "rect") {
      ctx.rect(-s.size / 2, -s.size * s.aspect / 2, s.size, s.size * s.aspect);
    } else {
      var h = s.size * 0.87;
      ctx.moveTo(0, -h * 0.6);
      ctx.lineTo(s.size / 2, h * 0.4);
      ctx.lineTo(-s.size / 2, h * 0.4);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  function drawPainting(ctx, p, at, alpha) {
    // Gilded frame, flat-shaded: lit top and left, shaded bottom and right
    var x0 = at.x - 10, y0 = at.y - 10, x1 = at.x + PW + 10, y1 = at.y + PH + 10;
    A.poly(ctx, [[x0, y0], [x1, y0], [at.x + PW, at.y], [at.x, at.y], [at.x, at.y + PH], [x0, y1]], "#f0c24a");
    A.poly(ctx, [[x1, y0], [x1, y1], [x0, y1], [at.x, at.y + PH], [at.x + PW, at.y + PH], [at.x + PW, at.y]], "#c99528");
    ctx.save();
    ctx.beginPath();
    ctx.rect(at.x, at.y, PW, PH);
    ctx.clip();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.ground;
    ctx.fillRect(at.x, at.y, PW, PH);
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = p.band.color;
    ctx.fillRect(at.x, at.y + p.band.y, PW, p.band.h);
    ctx.globalAlpha = alpha;
    p.shapes.forEach(function (s) { drawShape(ctx, s, at.x, at.y); });
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawFoundRings(ctx, at) {
    ctx.strokeStyle = "#ffd400";
    ctx.lineWidth = 4;
    diffs.forEach(function (d) {
      if (!d.found) return;
      d.spots.forEach(function (s) {
        ctx.beginPath();
        ctx.arc(at.x + s.x, at.y + s.y, Math.min(s.r, 34), 0, Math.PI * 2);
        ctx.stroke();
      });
    });
  }

  MiniGame.create({
    seconds: SECONDS,

    reset: function (g) {
      level = 0;
      pops = [];
      newPainting(g);
      unveil = 0;
    },

    update: function (g, dt) {
      unveil = Math.max(0, unveil - dt);
      if (solvedAt !== null && g.time - solvedAt >= PAUSE_SECONDS) {
        level += 1;
        newPainting(g);
      }
      marks.forEach(function (m) { m.life -= dt; });
      marks = marks.filter(function (m) { return m.life > 0; });
      pops.forEach(function (p) { p.life -= dt; p.y -= 24 * dt; });
      pops = pops.filter(function (p) { return p.life > 0; });
    },

    pointer: function (g, type, x, y) {
      if (type === "down") tap(g, x, y);
    },

    draw: function (g, ctx) {
      // Gallery: cream walls in flat panels, a wood floor (art kit palette)
      var C = A.C;
      ctx.fillStyle = C.cream;
      ctx.fillRect(0, 0, g.W, g.H);
      for (var x = 0; x < g.W; x += 60) {
        A.poly(ctx, [[x + 30, 30], [x + 60, 30], [x + 60, g.H - 30], [x + 44, g.H - 30]], A.shade(C.cream, -0.04));
      }
      A.facetRect(ctx, 0, g.H - 30, g.W, 30, C.wood, 0.5);
      ctx.textAlign = "center";

      var alpha = 1 - unveil / UNVEIL_SECONDS;
      drawPainting(ctx, painting, TOP, alpha);
      drawPainting(ctx, forgery, BOTTOM, alpha);
      drawFoundRings(ctx, TOP);
      drawFoundRings(ctx, BOTTOM);

      // Little museum labels
      A.tag(ctx, g.W / 2, TOP.y - 22, "THE ORIGINAL");
      A.tag(ctx, g.W / 2, BOTTOM.y - 22, "THE FORGERY: TAP WHAT'S DIFFERENT", "#8e1b26", C.white);

      // Wrong-tap marks (shown on the forgery)
      ctx.strokeStyle = "#b3261e";
      ctx.lineWidth = 4;
      marks.forEach(function (m) {
        ctx.globalAlpha = Math.min(1, m.life / 0.4);
        [TOP, BOTTOM].forEach(function (at) {
          var cx = at.x + m.x, cy = at.y + m.y;
          ctx.beginPath();
          ctx.moveTo(cx - 9, cy - 9); ctx.lineTo(cx + 9, cy + 9);
          ctx.moveTo(cx + 9, cy - 9); ctx.lineTo(cx - 9, cy + 9);
          ctx.stroke();
        });
      });
      ctx.globalAlpha = 1;

      ctx.fillStyle = C.cream;
      ctx.font = "700 12px " + A.BODY;
      ctx.textAlign = "center";
      ctx.fillText(diffs.length + " differences · wrong taps cost points", g.W / 2, g.H - 11);
      A.banner(ctx, g, "Spot the Forgery", "Green Hall gallery");

      pops.forEach(function (p) {
        if (p.big) {
          ctx.globalAlpha = Math.min(1, p.life);
          ctx.fillStyle = A.C.yaleDeep;
          MiniGame.roundRect(ctx, p.x - 120, p.y - 26, 240, 38, 10);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        MiniGame.popText(ctx, p.text, p.x, p.y, p.life / 0.7, p.color);
      });
    }
  });
})();
