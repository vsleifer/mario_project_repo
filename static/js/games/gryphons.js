// Last Call at Gryphon's: the Gryphon's Pub minigame, a 60-second rush behind
// the bar. Classmates step up to three spots and order a pint, a cider or a
// soda. Hold the matching tap to pour, and let go when the glass reaches the
// order's line; the drink goes to whoever ordered it and is closest to giving
// up. A careful pour and a quick serve earn bigger tips, serving in a row
// builds a tip multiplier, and anyone left waiting too long walks out.
(function () {
  "use strict";

  var A = window.Art;
  var SECONDS = 60;
  var SPOTS = [70, 180, 290];
  var COUNTER_Y = 300;
  var DRINKS = [
    { key: "pint", label: "PINT", color: "#d99a2b", head: "#fff6e0", handle: "#22336b" },
    { key: "cider", label: "CIDER", color: "#a9c23f", head: null, handle: "#3d6b4a" },
    { key: "soda", label: "SODA", color: "#5a2a1a", head: "#c98a6a", handle: "#c0392b" }
  ];
  var TAPS = [{ x: 70 }, { x: 180 }, { x: 290 }];
  var TAP_Y = 470, TAP_W = 92, TAP_H = 54;
  var GLASS = { x: 150, y: 352, w: 60, h: 84 };
  var POUR_RATE = 0.85;                 // glass fills in about 1.2 s
  var OUTFITS = ["#c0392b", "#2a9d8f", "#e87b1e", "#3d6b4a", "#8e3f2e", "#6b4fa0", "#b8322a"];

  var spots, pour, spawnIn, served, combo, pops, walked;

  // The rush builds: by the last 20 seconds someone new arrives about every
  // second and waits under five, so slow service loses customers.
  function patienceFor(t) { return Math.max(4.5, 8 - t * 0.07); }      // seconds a customer waits
  function arrivalGap(t) { return Math.max(0.9, 2.6 - t * 0.035); }    // seconds between arrivals

  function multiplier() { return Math.min(3, 1 + Math.floor(combo / 4)); }

  function hudStatus(g) {
    g.status("Served " + served + (multiplier() > 1 ? "  tips ×" + multiplier() : ""));
  }

  function arrive(g) {
    var free = [];
    spots.forEach(function (s, i) { if (!s) free.push(i); });
    if (!free.length) return false;
    var i = free[Math.floor(Math.random() * free.length)];
    var patience = patienceFor(g.time);
    spots[i] = {
      drink: Math.floor(Math.random() * DRINKS.length),
      line: 0.62 + Math.random() * 0.28,
      patience: patience, left: patience,
      outfit: OUTFITS[Math.floor(Math.random() * OUTFITS.length)],
      enter: 0.3, happy: 0
    };
    return true;
  }

  function startPour(g, d) {
    if (pour.active || pour.cooldown > 0) return;
    pour = { active: true, drink: d, fill: 0, cooldown: 0, line: lineFor(d) };
  }

  // The fill line shown on the glass is the order of whoever would get it.
  function lineFor(d) {
    var who = target(d);
    return who ? who.line : 0.75;
  }

  function target(d) {
    var best = null;
    spots.forEach(function (s) {
      if (s && !s.happy && s.drink === d && (!best || s.left < best.left)) best = s;
    });
    return best;
  }

  function release(g) {
    if (!pour.active) return;
    var d = pour.drink, fill = pour.fill;
    pour.active = false;
    pour.cooldown = 0.35;
    if (fill < 0.08) { pour.fill = 0; return; }       // an accidental tap
    var who = target(d);
    if (!who) {
      combo = 0;
      g.add(-2);
      pops.push({ text: "Nobody ordered a " + DRINKS[d].label.toLowerCase() + "! −2", x: 180, y: 250, life: 1, color: A.C.bad });
      hudStatus(g);
      return;
    }
    var miss = Math.abs(fill - who.line);
    var quality = miss <= 0.04 ? 5 : miss <= 0.1 ? 3 : miss <= 0.18 ? 1 : 0;
    if (!quality) {
      combo = 0;
      pops.push({ text: fill < who.line ? "Short pour, sent back" : "Overflowing, sent back", x: 180, y: 250, life: 1, color: A.C.bad });
      hudStatus(g);
      return;
    }
    var speed = Math.round(3 * who.left / who.patience);
    combo += 1;
    served += 1;
    var points = (quality + speed) * multiplier();
    g.add(points);
    who.happy = 0.6;
    var x = SPOTS[spots.indexOf(who)];
    pops.push({ text: (quality === 5 ? "Perfect! " : "") + "+" + points, x: x, y: 150, life: 0.9, color: quality === 5 ? A.C.bonus : A.C.good });
    if (combo % 4 === 0 && multiplier() > 1) pops.push({ text: "Tips ×" + multiplier() + "!", x: 180, y: 220, life: 1, color: A.C.bonus });
    hudStatus(g);
  }

  function tapAt(x, y) {
    if (y < TAP_Y - TAP_H / 2 - 30 || y > TAP_Y + TAP_H / 2 + 20) return -1;
    for (var i = 0; i < TAPS.length; i++) if (Math.abs(x - TAPS[i].x) <= TAP_W / 2 + 6) return i;
    return -1;
  }

  MiniGame.create({
    seconds: SECONDS,
    deanLines: { social: "Tips all around! That's how you run a bar.", low: "Rough shift. The regulars will forgive you." },

    reset: function (g) {
      spots = [null, null, null];
      pour = { active: false, drink: 0, fill: 0, cooldown: 0, line: 0.75 };
      spawnIn = 0.4;
      served = 0;
      combo = 0;
      walked = 0;
      pops = [];
      arrive(g);
      hudStatus(g);
    },

    update: function (g, dt) {
      spawnIn -= dt;
      if (spawnIn <= 0) spawnIn = arrive(g) ? arrivalGap(g.time) : 0.3;

      spots.forEach(function (s, i) {
        if (!s) return;
        s.enter = Math.max(0, s.enter - dt);
        if (s.happy) {
          s.happy -= dt;
          if (s.happy <= 0) spots[i] = null;
          return;
        }
        s.left -= dt;
        if (s.left <= 0) {
          spots[i] = null;
          combo = 0;
          walked += 1;
          g.add(-3);
          pops.push({ text: "Walked out! −3", x: SPOTS[i], y: 160, life: 1, color: A.C.bad });
          hudStatus(g);
        }
      });

      pour.cooldown = Math.max(0, pour.cooldown - dt);
      if (pour.active) {
        pour.fill += POUR_RATE * dt;
        pour.line = lineFor(pour.drink);
        if (pour.fill >= 1.12) release(g);        // way over: the glass overflows
      } else if (pour.cooldown <= 0) {
        pour.fill = 0;
      }

      pops.forEach(function (p) { p.life -= dt; p.y -= 26 * dt; });
      pops = pops.filter(function (p) { return p.life > 0; });
    },

    pointer: function (g, type, x, y) {
      if (type === "down") {
        var i = tapAt(x, y);
        if (i >= 0) startPour(g, i);
      } else if (type === "up") {
        release(g);
      }
    },

    key: function (g, code, isDown) {
      var m = /^(Digit|Numpad)([1-3])$/.exec(code);
      if (!m) return false;
      if (isDown) startPour(g, Number(m[2]) - 1);
      else if (pour.active && pour.drink === Number(m[2]) - 1) release(g);
      return true;
    },

    draw: function (g, ctx) {
      var C = A.C;

      // Back wall: brick, a window onto the autumn quad, shelves of bottles
      ctx.fillStyle = C.brickDark;
      ctx.fillRect(0, 0, g.W, COUNTER_Y);
      for (var by = 30, row = 0; by < COUNTER_Y; by += 16, row++) {
        for (var bx = (row % 2) * -14; bx < g.W; bx += 28) {
          ctx.fillStyle = (row + Math.floor(bx / 28)) % 4 ? C.brick : A.shade(C.brick, 0.08);
          ctx.fillRect(bx, by, 26, 14);
        }
      }
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(126, 44, 108, 84);
      ctx.save();
      ctx.beginPath(); ctx.rect(132, 50, 96, 72); ctx.clip();
      A.sky(ctx, g, 50, 122);
      A.maple(ctx, 160, 124, 0.55, 1); A.maple(ctx, 205, 124, 0.5, 3);
      ctx.restore();
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(178, 50, 4, 72); ctx.fillRect(132, 84, 96, 4);
      [64, 296].forEach(function (sx) {
        ctx.fillStyle = C.wood;
        ctx.fillRect(sx - 50, 104, 100, 6);
        for (var k = 0; k < 5; k++) {
          var col = ["#3d6b4a", "#8e3f2e", "#d99a2b", "#22336b", "#2a9d8f"][(k + sx) % 5];
          A.facetRect(ctx, sx - 44 + k * 19, 76, 12, 28, col);
          ctx.fillStyle = col;
          ctx.fillRect(sx - 40 + k * 19, 66, 4, 10);
        }
      });
      ctx.fillStyle = C.gold;
      ctx.font = "15px " + A.VARSITY;
      ctx.textAlign = "center";
      ctx.fillText("GRYPHON'S", 180, 146);

      // Customers behind the counter, with their orders
      spots.forEach(function (s, i) {
        if (!s) return;
        var x = SPOTS[i], rise = s.enter * 60;
        A.bulldog(ctx, x, COUNTER_Y + 12 + rise, { scale: 0.9, outfit: s.outfit, arms: s.happy ? "up" : "down",
          bob: s.happy ? -Math.abs(Math.sin(s.happy * 14)) * 5 : 0 });
        if (s.happy) return;
        var d = DRINKS[s.drink], frac = s.left / s.patience;
        var bubbleY = 172 + rise;
        ctx.fillStyle = C.white;
        MiniGame.roundRect(ctx, x - 40, bubbleY, 80, 40, 9);
        ctx.fill();
        A.poly(ctx, [[x - 6, bubbleY + 40], [x + 6, bubbleY + 40], [x, bubbleY + 48]], C.white);
        A.facetRect(ctx, x - 32, bubbleY + 8, 14, 22, d.color);
        if (d.head) { ctx.fillStyle = d.head; ctx.fillRect(x - 32, bubbleY + 6, 14, 5); }
        ctx.fillStyle = C.ink;
        ctx.font = "700 13px " + A.BODY;
        ctx.textAlign = "left";
        ctx.fillText(d.label, x - 14, bubbleY + 19);
        A.meter(ctx, x - 14, bubbleY + 25, 46, 6, frac, frac > 0.5 ? C.green : frac > 0.25 ? C.gold : C.red, "#dcd6ca");
      });

      // The bar counter
      A.facetRect(ctx, 0, COUNTER_Y, g.W, 20, C.wood, 0.6);
      ctx.fillStyle = C.woodDark;
      ctx.fillRect(0, COUNTER_Y + 20, g.W, g.H - COUNTER_Y - 20);
      ctx.fillStyle = A.shade(C.woodDark, -0.15);
      for (var px = 0; px < g.W; px += 60) ctx.fillRect(px, COUNTER_Y + 20, 3, g.H);

      // The glass being poured, with the order's line
      var gl = GLASS;
      A.poly(ctx, [[gl.x, gl.y], [gl.x + gl.w, gl.y], [gl.x + gl.w - 6, gl.y + gl.h], [gl.x + 6, gl.y + gl.h]], "rgba(220,235,245,0.55)");
      if (pour.fill > 0) {
        var d2 = DRINKS[pour.drink], f = Math.min(1.05, pour.fill), top = gl.y + gl.h - gl.h * f;
        A.poly(ctx, [[gl.x + 6 * (1 - f) + 1, top], [gl.x + gl.w - 6 * (1 - f) - 1, top], [gl.x + gl.w - 7, gl.y + gl.h - 1], [gl.x + 7, gl.y + gl.h - 1]], d2.color);
        if (d2.head) { ctx.fillStyle = d2.head; ctx.fillRect(gl.x + 3, top - 5, gl.w - 6, 6); }
        if (pour.fill > 1) { ctx.fillStyle = d2.head || d2.color; ctx.fillRect(gl.x + gl.w - 4, gl.y, 5, gl.h); }
      }
      if (pour.active || pour.fill > 0) {
        var ly = gl.y + gl.h - gl.h * pour.line;
        ctx.fillStyle = C.gold;
        ctx.fillRect(gl.x - 10, ly - 1, gl.w + 20, 3);
        A.poly(ctx, [[gl.x - 18, ly - 6], [gl.x - 10, ly], [gl.x - 18, ly + 6]], C.gold);
      }

      // Taps
      TAPS.forEach(function (tp, i) {
        var d = DRINKS[i], on = pour.active && pour.drink === i;
        A.facetRect(ctx, tp.x - TAP_W / 2, TAP_Y - TAP_H / 2 + (on ? 3 : 0), TAP_W, TAP_H, on ? A.shade(d.handle, 0.2) : d.handle);
        ctx.fillStyle = C.gold;
        ctx.fillRect(tp.x - TAP_W / 2, TAP_Y + TAP_H / 2 - 4 + (on ? 3 : 0), TAP_W, 4);
        ctx.fillStyle = C.white;
        ctx.font = "15px " + A.VARSITY;
        ctx.textAlign = "center";
        ctx.fillText(d.label, tp.x, TAP_Y + 2 + (on ? 3 : 0));
        ctx.font = "700 11px " + A.BODY;
        ctx.fillStyle = C.goldSoft;
        ctx.fillText("hold · " + (i + 1), tp.x, TAP_Y + 18 + (on ? 3 : 0));
      });
      if (pour.active) {
        var tx = TAPS[pour.drink].x;
        ctx.fillStyle = DRINKS[pour.drink].color;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(gl.x + gl.w / 2 - 2, gl.y - 20, 4, 24);
        ctx.globalAlpha = 1;
        A.poly(ctx, [[tx, TAP_Y - TAP_H / 2], [gl.x + gl.w / 2, gl.y - 20], [gl.x + gl.w / 2 + 4, gl.y - 20]], "rgba(255,255,255,0.15)");
      }

      // The player, in an apron, behind the bar
      A.bulldog(ctx, 44, 440, { scale: 0.7, outfit: C.navy, hat: "apron", arms: pour.active ? "out" : "down" });

      A.banner(ctx, g, "Last Call at Gryphon's", "Hall of Graduate Studies");
      pops.forEach(function (p) { MiniGame.popText(ctx, p.text, p.x, p.y, p.life / 0.9, p.color); });
    }
  });
})();
