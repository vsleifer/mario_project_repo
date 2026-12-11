// Sugarbush: the School of the Environment minigame. Sap drips from three
// tapped maples, and the bulldog's bucket stands under one of them: tap the
// left or right half of the game (or press ← →) to hop one tree over. Sap
// drops are worth 5 and the rarer golden drops 10. Acorns and pinecones knock
// a life off if you catch them, and so does letting a sap drop hit the snow.
// There is no clock:
// the round ends when the last of five lives is gone, and the drips come
// faster as you go.
(function () {
  "use strict";

  var SPOUTS = [60, 180, 300];
  var SPOUT_Y = 170;
  var BUCKET_Y = 436, BUCKET_W = 64, BUCKET_H = 42;
  var A = window.Art;
  var GROUND_Y = 500;
  var HOP_SPEED = 1500;                        // px/s: one tree over takes 0.08 s
  var MAX_LIVES = 5;
  var SAP_POINTS = 5, GOLD_POINTS = 10;
  var BATCH = 20;                             // sap drops per syrup batch bonus
  var EXTRA_LIFE_EVERY = 40;

  var bucket, lane, drops, pops, lives, combo, caught, spawnIn, shake, lastSpout;

  // Difficulty at t seconds: the gap between drips shrinks from 1.15 s to 0.3 s
  // at about 70 s, then on to 0.05 s by about 2 minutes, and drops fall faster.
  // By then two drips land too close together to hop between, so even a
  // perfect player's round ends.
  function spawnGap(t) { return Math.max(0.05, t < 70.8 ? 1.15 - t * 0.012 : 0.3 - (t - 70.8) * 0.004); }
  function fallSpeed(t) { return Math.min(150 + t * 3.4, 520); }
  function hazardChance(t) { return Math.min(0.32, 0.06 + t * 0.003); }

  function multiplier() { return Math.min(4, 1 + Math.floor(combo / 8)); }

  function hudStatus(g) {
    var hearts = "";
    for (var i = 0; i < MAX_LIVES; i++) hearts += i < lives ? "♥" : "♡";
    g.status(hearts + (multiplier() > 1 ? "  ×" + multiplier() : ""));
  }

  function pop(text, x, y, color) {
    pops.push({ text: text, x: x, y: y, life: 0.9, color: color });
  }

  function loseLife(g, text, x) {
    lives -= 1;
    combo = 0;
    shake = 0.25;
    pop(text, x, BUCKET_Y - 20, A.C.bad);
    hudStatus(g);
    if (lives <= 0) g.end();
  }

  function hop(dir) {
    lane = Math.max(0, Math.min(SPOUTS.length - 1, lane + dir));
  }

  function spawn(g) {
    // Usually a different spout from last time, so the bucket has to travel.
    var i = Math.floor(Math.random() * SPOUTS.length);
    if (i === lastSpout && Math.random() < 0.6) i = (i + 1 + Math.floor(Math.random() * 2)) % SPOUTS.length;
    lastSpout = i;
    var r = Math.random(), kind;
    var hazard = hazardChance(g.time);
    if (r < hazard) kind = Math.random() < 0.5 ? "acorn" : "cone";
    else if (r < hazard + 0.1) kind = "gold";
    else kind = "sap";
    drops.push({ x: SPOUTS[i] + (Math.random() - 0.5) * 10, y: SPOUT_Y, vy: fallSpeed(g.time), kind: kind });
  }

  function catchDrop(g, d) {
    if (d.kind === "acorn" || d.kind === "cone") {
      loseLife(g, d.kind === "acorn" ? "Acorn! −1 ♥" : "Pinecone! −1 ♥", d.x);
      return;
    }
    combo += 1;
    caught += 1;
    var points = (d.kind === "gold" ? GOLD_POINTS : SAP_POINTS) * multiplier();
    g.add(points);
    pop("+" + points, d.x, BUCKET_Y - 14, d.kind === "gold" ? A.C.bonus : A.C.good);
    if (combo % 8 === 0 && multiplier() > 1) pop("Combo ×" + multiplier() + "!", 180, 220, A.C.bonus);
    if (caught % BATCH === 0) {
      g.add(10);
      pop("Syrup batch boiled! +10", 180, 250, A.C.bonus);
    }
    if (caught % EXTRA_LIFE_EVERY === 0 && lives < MAX_LIVES) {
      lives += 1;
      pop("Extra life ♥", 180, 280, A.C.bad);
    }
    hudStatus(g);
  }

  MiniGame.create({
    seconds: null,

    reset: function (g) {
      lane = 1;
      bucket = { x: SPOUTS[lane] };
      drops = [];
      pops = [];
      lives = MAX_LIVES;
      combo = 0;
      caught = 0;
      spawnIn = 0.6;
      shake = 0;
      lastSpout = -1;
      hudStatus(g);
    },

    update: function (g, dt) {
      // Slide the bucket quickly to its tree.
      var gap = SPOUTS[lane] - bucket.x;
      bucket.x += Math.max(-HOP_SPEED * dt, Math.min(HOP_SPEED * dt, gap));

      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawn(g);
        spawnIn = spawnGap(g.time);
      }

      var kept = [];
      for (var i = 0; i < drops.length && g.state === "playing"; i++) {
        var d = drops[i];
        var prevY = d.y;
        d.y += d.vy * dt;
        if (prevY < BUCKET_Y && d.y >= BUCKET_Y && Math.abs(d.x - bucket.x) <= BUCKET_W / 2 + 6) {
          catchDrop(g, d);
          continue;
        }
        if (d.y >= GROUND_Y) {
          if (d.kind === "sap") loseLife(g, "Spilled! −1 ♥", d.x);
          else if (d.kind === "gold") { combo = 0; pop("Missed the gold", d.x, GROUND_Y - 30, A.C.bad); hudStatus(g); }
          continue;
        }
        kept.push(d);
      }
      drops = kept;

      shake = Math.max(0, shake - dt);
      pops.forEach(function (p) { p.life -= dt; p.y -= 30 * dt; });
      pops = pops.filter(function (p) { return p.life > 0; });
    },

    // Each tap hops one tree: the left half of the game goes left, the right half right.
    pointer: function (g, type, x) {
      if (type === "down") hop(x < g.W / 2 ? -1 : 1);
    },

    key: function (g, code, isDown) {
      var left = code === "ArrowLeft" || code === "KeyA", right = code === "ArrowRight" || code === "KeyD";
      if (!left && !right) return false;
      if (isDown) hop(left ? -1 : 1);
      return true;
    },

    draw: function (g, ctx) {
      var t = g.time, C = A.C;
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * 8 * shake / 0.25, 0);

      // Autumn afternoon in the Yale-Myers Forest
      A.sky(ctx, g, 0, 240);
      A.hills(ctx, g, 230, 70, "#9db07a", 2);
      A.pine(ctx, 30, 236, 0.8); A.pine(ctx, 335, 232, 0.9);
      A.ground(ctx, g, 226, C.grass);

      // Three sugar maples, each with a spout
      SPOUTS.forEach(function (x, i) {
        A.facetRect(ctx, x - 12, 96, 24, SPOUT_Y - 90, C.trunk, 0.5);
        A.maple(ctx, x, 128, 0.9, i * 2);
        A.facetRect(ctx, x - 4, SPOUT_Y - 12, 8, 8, C.stoneDark);
        A.poly(ctx, [[x - 9, SPOUT_Y - 30], [x + 9, SPOUT_Y - 30], [x + 7, SPOUT_Y - 16], [x - 7, SPOUT_Y - 16]], "#9aa3a8");
      });
      A.fallingLeaves(ctx, g, t, 5, 0.45);       // kept faint so they never look like sap

      // Drops
      drops.forEach(function (d) {
        if (d.kind === "acorn") {
          A.poly(ctx, [[d.x - 7, d.y - 4], [d.x + 7, d.y - 4], [d.x + 5, d.y + 6], [d.x, d.y + 10], [d.x - 5, d.y + 6]], "#b07a3e");
          A.poly(ctx, [[d.x, d.y - 4], [d.x + 7, d.y - 4], [d.x + 5, d.y + 6], [d.x, d.y + 10]], "#8a5a2b");
          A.poly(ctx, [[d.x - 9, d.y - 4], [d.x - 6, d.y - 11], [d.x + 6, d.y - 11], [d.x + 9, d.y - 4]], "#5e3f28");
        } else if (d.kind === "cone") {
          for (var k = 0; k < 4; k++) {
            var cy = d.y - 10 + k * 6, w = 8 - Math.abs(k - 1.5) * 2;
            A.poly(ctx, [[d.x - w, cy], [d.x, cy - 5], [d.x + w, cy], [d.x, cy + 5]], k % 2 ? "#7a4e2a" : "#5e3f28");
          }
        } else {
          var gold = d.kind === "gold", col = gold ? C.gold : "#c9892b";
          A.poly(ctx, [[d.x, d.y - 12], [d.x + 7, d.y], [d.x, d.y + 6], [d.x - 7, d.y]], col);
          A.poly(ctx, [[d.x, d.y - 12], [d.x + 7, d.y], [d.x, d.y + 6]], A.shade(col, -0.18));
          if (gold) {
            var tw = 13 + Math.sin(t * 10) * 2;
            ctx.fillStyle = C.white;
            ctx.fillRect(d.x - tw, d.y - 4, 4, 2); ctx.fillRect(d.x + tw - 4, d.y - 4, 4, 2);
            ctx.fillRect(d.x - 1, d.y - 4 - tw, 2, 4);
          }
        }
      });

      // The bulldog, holding the bucket overhead
      var bx = bucket.x - BUCKET_W / 2;
      A.bulldog(ctx, bucket.x, 530, { scale: 0.8, arms: "up", bob: shake > 0 ? 3 : 0 });
      A.poly(ctx, [[bx, BUCKET_Y], [bx + BUCKET_W, BUCKET_Y], [bx + BUCKET_W - 6, BUCKET_Y + BUCKET_H], [bx + 6, BUCKET_Y + BUCKET_H]], "#aab4ba");
      A.poly(ctx, [[bucket.x + 4, BUCKET_Y], [bx + BUCKET_W, BUCKET_Y], [bx + BUCKET_W - 6, BUCKET_Y + BUCKET_H], [bucket.x + 4, BUCKET_Y + BUCKET_H]], "#8f9aa1");
      var level = (BUCKET_H - 10) * ((caught % BATCH) / BATCH);
      ctx.fillStyle = "#b5651d";
      ctx.fillRect(bx + 8, BUCKET_Y + BUCKET_H - 4 - level, BUCKET_W - 16, level);
      ctx.fillStyle = C.navy;
      ctx.fillRect(bx - 3, BUCKET_Y - 3, BUCKET_W + 6, 5);
      ctx.fillStyle = C.gold;
      ctx.fillRect(bx - 3, BUCKET_Y + 14, BUCKET_W + 6, 3);
      ctx.restore();

      A.banner(ctx, g, "Sugarbush");
      A.hearts(ctx, g.W - 18 * MAX_LIVES, 14, lives, MAX_LIVES);
      if (multiplier() > 1) A.tag(ctx, g.W - 50, 246, "COMBO ×" + multiplier());

      pops.forEach(function (p) { MiniGame.popText(ctx, p.text, p.x, p.y, p.life / 0.9, p.color); });
    }
  });
})();
