// Sugarbush: the School of the Environment minigame. Sap drips from three
// tapped maples; slide the bucket to catch it. Golden drops are worth more,
// and icicles and pinecones knock a life off if you catch them. Letting a sap
// drop hit the snow also costs a life. There is no clock: the round ends when
// the last of three lives is gone, and the drips come faster as you go.
(function () {
  "use strict";

  var SPOUTS = [60, 180, 300];
  var SPOUT_Y = 150;
  var BUCKET_Y = 466, BUCKET_W = 64, BUCKET_H = 42;
  var GROUND_Y = 520;
  var KEY_SPEED = 420, POINTER_SPEED = 650;   // px/s; the bucket can't teleport
  var MAX_LIVES = 3;
  var BATCH = 20;                             // sap drops per syrup batch bonus
  var EXTRA_LIFE_EVERY = 40;

  var bucket, drops, pops, flakes, lives, combo, caught, spawnIn, keys, targetX, shake, lastSpout;

  // Difficulty at t seconds: the gap between drips shrinks from 1.15 s to 0.3 s
  // (reached at about 70 s), and drops fall faster. Near the end the bucket
  // can't always cross from one side to the other in time, so rounds finish.
  function spawnGap(t) { return Math.max(0.3, 1.15 - t * 0.012); }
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
    pop(text, x, BUCKET_Y - 20, "#b03a2e");
    hudStatus(g);
    if (lives <= 0) g.end();
  }

  function spawn(g) {
    // Usually a different spout from last time, so the bucket has to travel.
    var i = Math.floor(Math.random() * SPOUTS.length);
    if (i === lastSpout && Math.random() < 0.6) i = (i + 1 + Math.floor(Math.random() * 2)) % SPOUTS.length;
    lastSpout = i;
    var r = Math.random(), kind;
    var hazard = hazardChance(g.time);
    if (r < hazard) kind = Math.random() < 0.5 ? "icicle" : "cone";
    else if (r < hazard + 0.1) kind = "gold";
    else kind = "sap";
    drops.push({ x: SPOUTS[i] + (Math.random() - 0.5) * 16, y: SPOUT_Y, vy: fallSpeed(g.time), kind: kind });
  }

  function catchDrop(g, d) {
    if (d.kind === "icicle" || d.kind === "cone") {
      loseLife(g, d.kind === "icicle" ? "Icicle! −1 ♥" : "Pinecone! −1 ♥", d.x);
      return;
    }
    combo += 1;
    caught += 1;
    var points = (d.kind === "gold" ? 3 : 1) * multiplier();
    g.add(points);
    pop("+" + points, d.x, BUCKET_Y - 14, d.kind === "gold" ? "#b8860b" : "#2f5d3a");
    if (combo % 8 === 0 && multiplier() > 1) pop("Combo ×" + multiplier() + "!", 180, 220, "#00356b");
    if (caught % BATCH === 0) {
      g.add(10);
      pop("Syrup batch boiled! +10", 180, 250, "#8a4b12");
    }
    if (caught % EXTRA_LIFE_EVERY === 0 && lives < MAX_LIVES) {
      lives += 1;
      pop("Extra life ♥", 180, 280, "#b03a2e");
    }
    hudStatus(g);
  }

  MiniGame.create({
    seconds: null,

    reset: function (g) {
      bucket = { x: 180 };
      targetX = null;
      keys = { left: false, right: false };
      drops = [];
      pops = [];
      lives = MAX_LIVES;
      combo = 0;
      caught = 0;
      spawnIn = 0.6;
      shake = 0;
      lastSpout = -1;
      flakes = flakes || Array.from({ length: 40 }, function () {
        return { x: Math.random() * 360, y: Math.random() * 540, s: 0.5 + Math.random() * 1.5 };
      });
      hudStatus(g);
    },

    update: function (g, dt) {
      // Move the bucket: held keys win; otherwise ease toward the pointer.
      var dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dir) {
        bucket.x += dir * KEY_SPEED * dt;
        targetX = null;
      } else if (targetX !== null) {
        var step = Math.max(-POINTER_SPEED * dt, Math.min(POINTER_SPEED * dt, targetX - bucket.x));
        bucket.x += step;
      }
      bucket.x = Math.max(BUCKET_W / 2, Math.min(g.W - BUCKET_W / 2, bucket.x));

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
          else if (d.kind === "gold") { combo = 0; pop("Missed the gold", d.x, GROUND_Y - 30, "#8a6a3f"); hudStatus(g); }
          continue;
        }
        kept.push(d);
      }
      drops = kept;

      shake = Math.max(0, shake - dt);
      pops.forEach(function (p) { p.life -= dt; p.y -= 30 * dt; });
      pops = pops.filter(function (p) { return p.life > 0; });
    },

    pointer: function (g, type, x) {
      if (type === "down" || type === "move") targetX = x;
    },

    key: function (g, code, isDown) {
      if (code === "ArrowLeft" || code === "KeyA") { keys.left = isDown; return true; }
      if (code === "ArrowRight" || code === "KeyD") { keys.right = isDown; return true; }
      return false;
    },

    draw: function (g, ctx) {
      var t = g.time;
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * 8 * shake / 0.25, 0);

      // Late-winter sky, distant hills, snow
      var sky = ctx.createLinearGradient(0, 0, 0, g.H);
      sky.addColorStop(0, "#cfe3ef");
      sky.addColorStop(1, "#eef4f2");
      ctx.fillStyle = sky;
      ctx.fillRect(-10, 0, g.W + 20, g.H);
      ctx.fillStyle = "#9db7a5";
      ctx.beginPath();
      ctx.moveTo(-10, 120);
      ctx.quadraticCurveTo(90, 70, 180, 110);
      ctx.quadraticCurveTo(270, 140, 370, 90);
      ctx.lineTo(370, 200);
      ctx.lineTo(-10, 200);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-10, GROUND_Y - 10, g.W + 20, g.H);

      ctx.fillStyle = "rgba(255,255,255,0.9)";
      flakes.forEach(function (f) {
        var fy = (f.y + t * 20 * f.s) % g.H;
        ctx.beginPath();
        ctx.arc((f.x + Math.sin(t + f.y) * 6 + g.W) % g.W, fy, f.s * 1.4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Three sugar maples with spouts
      SPOUTS.forEach(function (x) {
        ctx.fillStyle = "#6e5a4b";
        ctx.fillRect(x - 13, 40, 26, SPOUT_Y - 30);
        ctx.strokeStyle = "#6e5a4b";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, 90); ctx.lineTo(x - 36, 48);
        ctx.moveTo(x, 75); ctx.lineTo(x + 32, 36);
        ctx.moveTo(x, 60); ctx.lineTo(x - 10, 30);
        ctx.stroke();
        ctx.fillStyle = "#9aa3a8";
        ctx.fillRect(x - 3, SPOUT_Y - 12, 6, 12);
      });

      ctx.fillStyle = "#2f5d3a";
      ctx.font = "700 15px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("Yale-Myers Forest sugarbush", g.W / 2, 22);

      // Drops
      drops.forEach(function (d) {
        if (d.kind === "icicle") {
          ctx.fillStyle = "#a9d6f5";
          ctx.strokeStyle = "#5b8db8";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(d.x - 7, d.y - 18); ctx.lineTo(d.x + 7, d.y - 18); ctx.lineTo(d.x, d.y + 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (d.kind === "cone") {
          ctx.fillStyle = "#7a4e2a";
          ctx.beginPath();
          ctx.ellipse(d.x, d.y - 4, 7, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#4e301a";
          ctx.lineWidth = 1;
          for (var k = -6; k <= 6; k += 4) {
            ctx.beginPath(); ctx.moveTo(d.x - 6, d.y - 4 + k); ctx.lineTo(d.x + 6, d.y - 4 + k); ctx.stroke();
          }
        } else {
          var gold = d.kind === "gold";
          ctx.fillStyle = gold ? "#f2c230" : "#c9892b";
          ctx.beginPath();
          ctx.moveTo(d.x, d.y - 12);
          ctx.quadraticCurveTo(d.x + 8, d.y, d.x, d.y + 6);
          ctx.quadraticCurveTo(d.x - 8, d.y, d.x, d.y - 12);
          ctx.fill();
          if (gold) {
            ctx.strokeStyle = "rgba(255,255,255,0.8)";
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(d.x, d.y - 2, 11 + Math.sin(t * 10) * 2, 0, Math.PI * 2); ctx.stroke();
          }
        }
      });

      // Bucket
      var bx = bucket.x - BUCKET_W / 2;
      ctx.fillStyle = "#aab4ba";
      MiniGame.roundRect(ctx, bx, BUCKET_Y, BUCKET_W, BUCKET_H, 5);
      ctx.fill();
      ctx.fillStyle = "#e3e8ea";
      ctx.fillRect(bx + 5, BUCKET_Y + 5, BUCKET_W - 10, BUCKET_H - 10);
      var level = (BUCKET_H - 10) * ((caught % BATCH) / BATCH);
      ctx.fillStyle = "#b5651d";
      ctx.fillRect(bx + 5, BUCKET_Y + BUCKET_H - 5 - level, BUCKET_W - 10, level);
      ctx.fillStyle = "#6c757d";
      ctx.fillRect(bx - 3, BUCKET_Y - 3, BUCKET_W + 6, 5);

      // Lives and combo, on the board as well as in the HUD
      ctx.textAlign = "left";
      ctx.font = "700 18px sans-serif";
      for (var h = 0; h < MAX_LIVES; h++) {
        ctx.fillStyle = h < lives ? "#c0392b" : "rgba(192,57,43,0.25)";
        ctx.fillText("♥", 12 + h * 20, 52);
      }
      if (multiplier() > 1) {
        ctx.textAlign = "right";
        ctx.fillStyle = "#00356b";
        ctx.font = "700 16px Georgia, serif";
        ctx.fillText("Combo ×" + multiplier(), g.W - 12, 52);
      }
      ctx.restore();

      pops.forEach(function (p) { MiniGame.popText(ctx, p.text, p.x, p.y, p.life / 0.9, p.color); });
    }
  });
})();
