// Suture Lab: the School of Medicine minigame. Drag the needle through each
// stitch dot in order while the patient's vitals drain. Every stitch tops the
// vitals up (a near-perfect one more), and closing an incision gives a big
// boost. Each new incision has more, smaller dots and drains faster. There is
// no clock: the round ends when the vitals flatline. Perfect stitches in a row
// build a combo multiplier; stitching the wrong dot costs vitals.
(function () {
  "use strict";

  var PAD = { x: 24, y: 112, w: 312, h: 372 };
  var A = window.Art;
  var MAX_VITALS = 100;

  var incision, done, dragging, needle, pops, nextIn, vitals, streak, beat, flashRed;

  // Targets shrink and the drain speeds up with every incision closed, so a
  // round always ends: by the 25th incision no human hand can keep up.
  function hitR() { return Math.max(11, 18 - done * 0.7); }
  function perfectR() { return Math.max(4, 7 - done * 0.3); }
  function drainRate() { return 6 + done * 2; }            // vitals per second
  function multiplier() { return Math.min(3, 1 + Math.floor(streak / 5)); }

  function hudStatus(g) {
    g.status("Vitals " + Math.ceil(vitals) + "%" + (multiplier() > 1 ? "  ×" + multiplier() : ""));
  }

  function bezier(p0, p1, p2, t) {
    var u = 1 - t;
    return { x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y };
  }

  function makeIncision() {
    var vertical = Math.random() < 0.5;
    var a, b;
    if (vertical) {
      a = { x: 110 + Math.random() * 140, y: PAD.y + 50 };
      b = { x: 110 + Math.random() * 140, y: PAD.y + PAD.h - 50 };
    } else {
      a = { x: PAD.x + 45, y: 150 + Math.random() * 240 };
      b = { x: PAD.x + PAD.w - 45, y: 150 + Math.random() * 240 };
    }
    var c = { x: (a.x + b.x) / 2 + (Math.random() - 0.5) * 140, y: (a.y + b.y) / 2 + (Math.random() - 0.5) * 140 };
    var count = Math.min(6 + done, 12);
    var stitches = [];
    for (var i = 0; i < count; i++) {
      var t = (i + 0.5) / count;
      var p = bezier(a, c, b, t);
      var q = bezier(a, c, b, Math.min(1, t + 0.01));
      var len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      var side = i % 2 === 0 ? 1 : -1;            // zig-zag across the cut
      stitches.push({ x: p.x - (q.y - p.y) / len * 13 * side, y: p.y + (q.x - p.x) / len * 13 * side, minD: Infinity, hit: false });
    }
    return { a: a, b: b, c: c, stitches: stitches, next: 0 };
  }

  function award(g, s) {
    s.hit = true;
    var perfect = s.minD <= perfectR();
    streak = perfect ? streak + 1 : 0;
    var points = (perfect ? 2 : 1) * multiplier();
    g.add(points);
    vitals = Math.min(MAX_VITALS, vitals + (perfect ? 9 : 5));
    pops.push({ text: "+" + points, x: s.x, y: s.y - 16, life: 0.6, color: perfect ? A.C.great : A.C.good });
    if (perfect && streak % 5 === 0 && multiplier() > 1) {
      pops.push({ text: "Steady hands ×" + multiplier() + "!", x: 180, y: 140, life: 1, color: A.C.bonus });
    }
    incision.next += 1;
    if (incision.next === incision.stitches.length) {
      done += 1;
      var bonus = 5 + done;
      g.add(bonus);
      vitals = Math.min(MAX_VITALS, vitals + 25);
      pops.push({ text: "Incision closed! +" + bonus, x: 180, y: 120, life: 1.1, color: A.C.bonus });
      nextIn = 0.8;
    }
    hudStatus(g);
  }

  function wrongStitch(g, s) {
    s.wrongCool = 0.6;
    streak = 0;
    vitals -= 10;
    flashRed = 0.3;
    pops.push({ text: "Wrong spot! −10 vitals", x: s.x, y: s.y - 16, life: 0.8, color: A.C.bad });
    hudStatus(g);
    if (vitals <= 0) { vitals = 0; g.end(); }
  }

  function track(g, x, y) {
    if (!incision || nextIn > 0 || g.state !== "playing") return;
    var s = incision.stitches[incision.next];
    if (!s) return;
    var d = Math.hypot(x - s.x, y - s.y);
    if (d <= hitR()) {
      s.minD = Math.min(s.minD, d);
    } else if (s.minD <= hitR()) {
      award(g, s);                                 // scored on the way out, by closest pass
      return;
    }
    // Pushing through a later dot, out of order, is a wrong stitch.
    for (var i = incision.next + 1; i < incision.stitches.length; i++) {
      var o = incision.stitches[i];
      if (!(o.wrongCool > 0) && Math.hypot(x - o.x, y - o.y) <= perfectR() + 2) {
        wrongStitch(g, o);
        return;
      }
    }
  }

  MiniGame.create({
    seconds: null,

    reset: function (g) {
      done = 0;
      vitals = MAX_VITALS;
      streak = 0;
      beat = 0;
      flashRed = 0;
      dragging = false;
      needle = { x: 300, y: 500 };
      pops = [];
      nextIn = 0;
      incision = makeIncision();
      hudStatus(g);
    },

    update: function (g, dt) {
      if (nextIn > 0) {
        nextIn -= dt;                              // the patient holds steady between incisions
        if (nextIn <= 0) incision = makeIncision();
      } else {
        vitals -= drainRate() * dt;
        if (vitals <= 0) {
          vitals = 0;
          hudStatus(g);
          g.end();
          return;
        }
      }
      // Heart rate climbs as the vitals fall: 70 bpm when stable, 150 near the end.
      beat += dt * (70 + (1 - vitals / MAX_VITALS) * 80) / 60;
      flashRed = Math.max(0, flashRed - dt);
      if (incision) incision.stitches.forEach(function (s) { if (s.wrongCool > 0) s.wrongCool -= dt; });
      if (Math.floor(g.time * 4) !== Math.floor((g.time - dt) * 4)) hudStatus(g);
      pops.forEach(function (p) { p.life -= dt; p.y -= 25 * dt; });
      pops = pops.filter(function (p) { return p.life > 0; });
    },

    pointer: function (g, type, x, y) {
      if (type === "down") {
        dragging = true;
        needle = { x: x, y: y };
        track(g, x, y);
      } else if (type === "move" && dragging) {
        // Sample along the movement so fast drags can't skip over a dot.
        var steps = Math.ceil(Math.hypot(x - needle.x, y - needle.y) / 4) || 1;
        for (var i = 1; i <= steps; i++) {
          track(g, needle.x + (x - needle.x) * i / steps, needle.y + (y - needle.y) * i / steps);
        }
        needle = { x: x, y: y };
      } else if (type === "up") {
        if (dragging && incision && nextIn <= 0) {
          var s = incision.stitches[incision.next];
          if (s && s.minD <= hitR()) award(g, s);
        }
        dragging = false;
      }
    },

    draw: function (g, ctx) {
      // Simulation Center: tiled wall, a window onto the autumn campus, a
      // teal drape, and the practice pad, all flat-shaded like the board.
      var C = A.C;
      ctx.fillStyle = C.white;
      ctx.fillRect(0, 0, g.W, g.H);
      for (var ty = 30; ty < g.H; ty += 30) {
        for (var tx = 0; tx < g.W; tx += 30) {
          ctx.fillStyle = (tx + ty) % 60 ? C.white : A.shade(C.white, -0.04);
          ctx.fillRect(tx, ty, 29, 29);
        }
      }
      ctx.fillStyle = C.teal;
      ctx.fillRect(10, 104, g.W - 20, g.H - 104);
      A.poly(ctx, [[g.W / 2, 104], [g.W - 10, 104], [g.W - 10, g.H], [g.W / 2 + 30, g.H]], A.shade(C.teal, -0.12));
      drawMonitor(g, ctx);

      var padTone = "#f2c4ae";
      A.poly(ctx, [[PAD.x, PAD.y], [PAD.x + PAD.w, PAD.y], [PAD.x + PAD.w, PAD.y + PAD.h], [PAD.x, PAD.y + PAD.h]], padTone);
      A.poly(ctx, [[PAD.x + PAD.w * 0.62, PAD.y], [PAD.x + PAD.w, PAD.y], [PAD.x + PAD.w, PAD.y + PAD.h], [PAD.x + PAD.w * 0.48, PAD.y + PAD.h]], A.shade(padTone, -0.06));
      ctx.fillStyle = "rgba(120,60,40,0.35)";
      ctx.font = "700 10px " + A.BODY;
      ctx.textAlign = "center";
      ctx.fillText("SUTURE PRACTICE PAD", g.W / 2, PAD.y + PAD.h - 10);
      A.bulldog(ctx, 44, g.H + 4, { scale: 0.62, outfit: C.teal, trim: C.white, hat: "scrubs",
        arms: nextIn > 0 ? "up" : "down", bob: nextIn > 0 ? -Math.abs(Math.sin(nextIn * 12)) * 4 : 0 });

      if (incision && nextIn <= 0) {
        // The cut
        ctx.strokeStyle = "#a23b3b";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(incision.a.x, incision.a.y);
        ctx.quadraticCurveTo(incision.c.x, incision.c.y, incision.b.x, incision.b.y);
        ctx.stroke();

        // Thread through the stitches made so far
        var made = incision.stitches.slice(0, incision.next);
        if (made.length) {
          ctx.strokeStyle = "#1d3557";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(made[0].x, made[0].y);
          made.forEach(function (s) { ctx.lineTo(s.x, s.y); });
          if (dragging) ctx.lineTo(needle.x, needle.y);
          ctx.stroke();
        }

        incision.stitches.forEach(function (s, i) {
          var isNext = i === incision.next;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.hit ? 4 : isNext ? 7 : 5, 0, Math.PI * 2);
          ctx.fillStyle = s.hit ? "#1d3557" : isNext ? "#ffffff" : "rgba(255,255,255,0.6)";
          ctx.fill();
          if (isNext) {
            ctx.strokeStyle = "#1d3557";
            ctx.lineWidth = 2;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(s.x, s.y, hitR(), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        });
      }

      // Curved needle
      if (g.state === "playing") {
        ctx.strokeStyle = "#8d99a6";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(needle.x + 10, needle.y - 10, 12, Math.PI * 0.6, Math.PI * 1.6);
        ctx.stroke();
        ctx.fillStyle = "#5c6773";
        ctx.beginPath();
        ctx.arc(needle.x, needle.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (flashRed > 0) {
        ctx.fillStyle = "rgba(176,58,46," + (flashRed * 0.8) + ")";
        ctx.fillRect(0, 0, g.W, g.H);
      }
      pops.forEach(function (p) { MiniGame.popText(ctx, p.text, p.x, p.y, p.life / 0.6, p.color); });
    }
  });

  // Heart monitor across the top: an ECG trace and a vitals bar that turns
  // amber, then red, as the patient fades.
  function drawMonitor(g, ctx) {
    A.banner(ctx, g, "Suture Lab", "Yale Simulation Center");
    ctx.save();
    ctx.translate(0, 30);
    ctx.fillStyle = A.C.yaleDeep;
    ctx.fillRect(10, 4, g.W - 20, 70);
    var frac = vitals / MAX_VITALS;
    var color = frac > 0.5 ? "#3ddc84" : frac > 0.25 ? "#f4b942" : "#ff5a4f";

    ctx.save();
    ctx.beginPath();
    ctx.rect(16, 10, 200, 46);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x = 16; x <= 216; x += 2) {
      var phase = ((x - 16) / 70 + beat) % 1;     // one beat per 70 px, scrolling
      var y = 36;
      if (g.state === "over" && vitals <= 0) y = 36;
      else if (phase > 0.30 && phase < 0.34) y = 36 - (phase - 0.30) * 600;
      else if (phase >= 0.34 && phase < 0.38) y = 12 + (phase - 0.34) * 900;
      else if (phase >= 0.38 && phase < 0.42) y = 48 - (phase - 0.38) * 300;
      else if (phase > 0.55 && phase < 0.65) y = 36 - Math.sin((phase - 0.55) * Math.PI / 0.1) * 5;
      if (x === 16) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = color;
    ctx.font = "700 20px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(Math.ceil(vitals) + "%", g.W - 20, 34);
    ctx.font = "10px sans-serif";
    ctx.fillStyle = "#9fb3c8";
    ctx.fillText("VITALS · INCISION " + (done + 1), g.W - 20, 50);

    ctx.fillStyle = "#24364a";
    ctx.fillRect(16, 62, g.W - 32, 8);
    ctx.fillStyle = color;
    ctx.fillRect(16, 62, (g.W - 32) * frac, 8);

    if (multiplier() > 1) {
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 12px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Combo ×" + multiplier(), 228, 34);
    }
    ctx.restore();
  }
})();
