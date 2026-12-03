// Quick Change: the School of Drama minigame. Backstage at the University
// Theatre, the card shows who you're playing next. Costume pieces slide past on
// a rack: grab only the pieces on the card (tap a piece, or press Space when it
// is in the spotlight). A wrong piece costs points and time; finishing an outfit
// quickly earns a bonus. Later characters need more pieces and the rack speeds up.
(function () {
  "use strict";

  var SECONDS = 60;
  var RAIL_Y = 402, ITEM_Y = 448, ITEM_R = 28;
  var SPOT_X = 180, SPOT_HALF = 36;            // the spotlight "grab window" for Space
  var WRONG_POINTS = -3, WRONG_SECONDS = 1.5;
  var PIECE_POINTS = 2;
  var ENTRANCE_SECONDS = 0.9;                  // "Places!" pause between characters
  var EMOJI_FONT = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";

  // Each character lists five pieces; early cards use the first three, later cards more.
  var CAST = [
    { name: "Pirate Queen", pieces: ["👑", "🗡️", "🥾", "🦜", "🧭"] },
    { name: "Hamlet", pieces: ["💀", "🪶", "🧥", "📜", "🕯️"] },
    { name: "Mad Scientist", pieces: ["🥼", "🧪", "🥽", "🧤", "📋"] },
    { name: "Prima Ballerina", pieces: ["🩰", "👗", "🌹", "🎀", "💎"] },
    { name: "Detective", pieces: ["🔍", "🎩", "🕶️", "📰", "🧣"] },
    { name: "Wizard", pieces: ["🪄", "🔮", "📖", "⭐", "🦉"] },
    { name: "Rock Star", pieces: ["🎸", "🎤", "👢", "⚡", "🎧"] },
    { name: "Rain Dancer", pieces: ["☂️", "👞", "🧥", "🌧️", "💃"] }
  ];
  // Decoys: every costume piece in the show, plus some things that should never go on stage.
  var JUNK = ["🧢", "👟", "🍌", "🦆", "🧀", "🎈", "🪣", "🧸", "🥄", "🧦", "🍕", "🪥"];
  var ALL_PIECES = CAST.reduce(function (all, c) { return all.concat(c.pieces); }, []).concat(JUNK);

  var A = window.Art;
  var order, castIndex, completed, card, rack, flyers, pops;
  var spawnTimer, sinceNeeded, entrance, shake;

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function nextCard(g) {
    if (castIndex >= order.length) { order = shuffle(CAST); castIndex = 0; }
    var who = order[castIndex++];
    var count = Math.min(5, 3 + Math.floor(completed / 2));
    card = {
      name: who.name,
      needed: who.pieces.slice(0, count),
      got: who.pieces.slice(0, count).map(function () { return false; }),
      startedAt: g.time
    };
    sinceNeeded = 1;                           // make the first needed piece show up quickly
    updateStatus(g);
  }

  function updateStatus(g) {
    var have = card.got.filter(Boolean).length;
    g.status(card.name + " " + have + "/" + card.needed.length);
  }

  function progress(g) {
    return Math.min(1, g.time / SECONDS);
  }

  function rackSpeed(g) {
    return 80 + 60 * progress(g);              // px per second
  }

  function spawnInterval(g) {
    return 0.95 - 0.35 * progress(g);          // never faster than one piece per 0.6 s
  }

  function spawn(g) {
    var missing = card.needed.filter(function (emoji, i) {
      return !card.got[i] && !rack.some(function (item) { return item.emoji === emoji; });
    });
    var wantNeeded = missing.length && (sinceNeeded >= 2 || Math.random() < 0.4);
    var emoji;
    if (wantNeeded) {
      emoji = pick(missing);
      sinceNeeded = 0;
    } else {
      var decoys = ALL_PIECES.filter(function (e) { return card.needed.indexOf(e) === -1; });
      emoji = pick(decoys);
      sinceNeeded += 1;
    }
    rack.push({ emoji: emoji, x: g.W + ITEM_R + 6, wobble: Math.random() * 6 });
  }

  function slotPosition(i, count) {
    var gap = 56;
    var x0 = SPOT_X - (gap * (count - 1)) / 2;
    return { x: x0 + gap * i, y: 158 };
  }

  function grab(g, item) {
    if (entrance > 0) return;
    rack.splice(rack.indexOf(item), 1);
    var idx = card.needed.indexOf(item.emoji);

    if (idx >= 0 && !card.got[idx]) {
      card.got[idx] = true;
      g.add(PIECE_POINTS);
      var to = slotPosition(idx, card.needed.length);
      flyers.push({ emoji: item.emoji, fx: item.x, fy: ITEM_Y, tx: to.x, ty: to.y, t: 0 });
      pops.push({ text: "+" + PIECE_POINTS, x: item.x, y: ITEM_Y - 36, life: 0.7, color: A.C.great });
      updateStatus(g);
      if (card.got.every(Boolean)) finishOutfit(g);
    } else if (idx >= 0) {
      g.add(-1);
      pops.push({ text: "Already wearing it −1", x: SPOT_X, y: ITEM_Y - 40, life: 0.9, color: A.C.bad });
    } else {
      g.add(WRONG_POINTS);
      g.time += WRONG_SECONDS;                 // the engine's clock: wrong pieces cost time
      shake = 0.35;
      pops.push({ text: "Wrong piece! −3, −1.5s", x: SPOT_X, y: ITEM_Y - 40, life: 1, color: A.C.bad });
    }
  }

  function finishOutfit(g) {
    var seconds = g.time - card.startedAt;
    var bonus = 5 + Math.max(0, Math.ceil(6 - seconds));   // 5 to 11 points
    g.add(bonus);
    pops.push({ text: "Places! +" + bonus, x: SPOT_X, y: 300, life: 1.1, color: A.C.bonus, big: true });
    completed += 1;
    entrance = ENTRANCE_SECONDS;
    nextCard(g);
  }

  MiniGame.create({
    seconds: SECONDS,

    reset: function (g) {
      order = shuffle(CAST);
      castIndex = 0;
      completed = 0;
      rack = [];
      flyers = [];
      pops = [];
      entrance = 0;
      shake = 0;
      spawnTimer = 0;
      nextCard(g);
      // Fill the rack so the stage isn't empty at the start.
      for (var x = 40; x < g.W + 20; x += 80) {
        spawn(g);
        rack[rack.length - 1].x = x;
      }
    },

    update: function (g, dt) {
      var speed = rackSpeed(g);
      rack.forEach(function (item) { item.x -= speed * dt; });
      rack = rack.filter(function (item) { return item.x > -ITEM_R - 6; });

      spawnTimer += dt;
      if (spawnTimer >= spawnInterval(g)) {
        spawnTimer = 0;
        spawn(g);
      }

      entrance = Math.max(0, entrance - dt);
      shake = Math.max(0, shake - dt);
      flyers.forEach(function (f) { f.t += dt / 0.35; });
      flyers = flyers.filter(function (f) { return f.t < 1; });
      pops.forEach(function (p) { p.life -= dt; p.y -= 24 * dt; });
      pops = pops.filter(function (p) { return p.life > 0; });
    },

    pointer: function (g, type, x, y) {
      if (type !== "down" || Math.abs(y - ITEM_Y) > ITEM_R + 16) return;
      var best = null;
      rack.forEach(function (item) {
        var d = Math.abs(item.x - x);
        if (d <= ITEM_R + 6 && (!best || d < Math.abs(best.x - x))) best = item;
      });
      if (best) grab(g, best);
    },

    key: function (g, code, isDown) {
      if (code !== "Space" && code !== "Enter") return false;
      if (!isDown) return true;
      var best = null;
      rack.forEach(function (item) {
        var d = Math.abs(item.x - SPOT_X);
        if (d <= SPOT_HALF && (!best || d < Math.abs(best.x - SPOT_X))) best = item;
      });
      if (best) grab(g, best);
      return true;
    },

    draw: function (g, ctx) {
      var t = g.time;
      var jolt = shake > 0 ? Math.sin(t * 90) * 5 * (shake / 0.35) : 0;

      // Backstage: brick wall, plank floor, faceted red curtains (art kit)
      var C = A.C;
      ctx.fillStyle = "#3b2a2a";
      ctx.fillRect(0, 0, g.W, g.H);
      for (var by = 30, row = 0; by < 380; by += 18, row++) {
        for (var bx = (row % 2) * -16; bx < g.W; bx += 32) {
          ctx.fillStyle = (row + Math.floor(bx / 32)) % 3 ? "#4a3434" : "#553c3a";
          ctx.fillRect(bx, by, 30, 16);
        }
      }
      A.facetRect(ctx, 0, 380, g.W, g.H - 380, C.wood, 0.5);
      ctx.fillStyle = C.woodDark;
      for (var fy = 392; fy < g.H; fy += 22) ctx.fillRect(0, fy, g.W, 2);
      [[0, 1], [g.W, -1]].forEach(function (side) {
        for (var k = 0; k < 3; k++) {
          var x0 = side[0] + side[1] * k * 9;
          A.poly(ctx, [[x0, 30], [x0 + side[1] * 12, 30], [x0 + side[1] * 8, 380], [x0, 380]], k % 2 ? "#8e1b26" : "#a3172b");
        }
      });
      for (var vx = 0; vx < g.W; vx += 30) {
        A.poly(ctx, [[vx, 30], [vx + 30, 30], [vx + 15, 46]], vx % 60 ? "#a3172b" : "#8e1b26");
      }
      ctx.fillStyle = C.gold;
      ctx.fillRect(0, 30, g.W, 3);

      // Character card
      ctx.save();
      ctx.translate(jolt, 0);
      ctx.fillStyle = C.navy;
      MiniGame.roundRect(ctx, 26, 52, 308, 148, 12);
      ctx.fill();
      ctx.fillStyle = C.cream;
      MiniGame.roundRect(ctx, 31, 57, 298, 138, 9);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = "#8e1b26";
      ctx.font = "700 12px " + A.BODY;
      ctx.fillText("YOUR NEXT ENTRANCE", SPOT_X, 80);
      ctx.fillStyle = C.navy;
      ctx.font = "24px " + A.VARSITY;
      ctx.fillText(card.name.toUpperCase(), SPOT_X, 112);

      card.needed.forEach(function (emoji, i) {
        var s = slotPosition(i, card.needed.length);
        var flying = flyers.some(function (f) { return f.emoji === emoji; });
        ctx.strokeStyle = card.got[i] ? "#1f7a3a" : "#b8a37a";
        ctx.lineWidth = 2.5;
        ctx.setLineDash(card.got[i] ? [] : [5, 4]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, 23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = card.got[i] && !flying ? 1 : 0.4;
        ctx.font = "28px " + EMOJI_FONT;
        ctx.textBaseline = "middle";
        ctx.fillText(emoji, s.x, s.y + 1);
        ctx.textBaseline = "alphabetic";
        ctx.globalAlpha = 1;
        if (card.got[i] && !flying) {
          ctx.fillStyle = "#1f7a3a";
          ctx.beginPath();
          ctx.arc(s.x + 17, s.y - 17, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = "700 11px sans-serif";
          ctx.fillText("✓", s.x + 17, s.y - 13);
        }
      });
      ctx.restore();

      // Speed-bonus meter: drains over 6 seconds
      if (g.state === "playing") {
        var left = Math.max(0, 1 - (t - card.startedAt) / 6);
        ctx.fillStyle = "#4a3a50";
        MiniGame.roundRect(ctx, 60, 206, 240, 10, 5);
        ctx.fill();
        if (left > 0) {
          ctx.fillStyle = "#ffd46b";
          MiniGame.roundRect(ctx, 60, 206, 240 * left, 10, 5);
          ctx.fill();
        }
        ctx.fillStyle = "#d9c7e0";
        ctx.font = "700 11px sans-serif";
        ctx.fillText("SPEED BONUS", SPOT_X, 234);
      }

      // Dressing mirror with the actor: the player's bulldog
      ctx.fillStyle = C.gold;
      MiniGame.roundRect(ctx, 110, 246, 140, 130, 60);
      ctx.fill();
      ctx.fillStyle = "#dbe9ff";
      MiniGame.roundRect(ctx, 118, 254, 124, 122, 54);
      ctx.fill();
      A.poly(ctx, [[180, 254], [242, 254], [242, 376], [200, 376]], "rgba(255,255,255,0.25)");
      var have = card.got.filter(Boolean).length;
      A.bulldog(ctx, SPOT_X, 376, { scale: 1.15, outfit: have ? "#8e1b26" : C.navy,
        arms: entrance > 0 ? "up" : have ? "out" : "down" });
      if (entrance > 0) {                        // "Places!" spotlight on the actor
        ctx.globalAlpha = entrance / ENTRANCE_SECONDS * 0.6;
        ctx.fillStyle = "#fff3b0";
        ctx.beginPath();
        ctx.moveTo(SPOT_X - 20, 0);
        ctx.lineTo(SPOT_X + 20, 0);
        ctx.lineTo(SPOT_X + 90, 380);
        ctx.lineTo(SPOT_X - 90, 380);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Spotlight on the rack: Space grabs the piece inside it
      var glow = ctx.createLinearGradient(0, RAIL_Y - 20, 0, ITEM_Y + ITEM_R + 14);
      glow.addColorStop(0, "rgba(255, 243, 176, 0)");
      glow.addColorStop(1, "rgba(255, 243, 176, 0.35)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.moveTo(SPOT_X - 18, RAIL_Y - 20);
      ctx.lineTo(SPOT_X + 18, RAIL_Y - 20);
      ctx.lineTo(SPOT_X + SPOT_HALF + 4, ITEM_Y + ITEM_R + 14);
      ctx.lineTo(SPOT_X - SPOT_HALF - 4, ITEM_Y + ITEM_R + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255, 243, 176, 0.5)";
      ctx.beginPath();
      ctx.ellipse(SPOT_X, ITEM_Y + ITEM_R + 14, SPOT_HALF + 4, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // The costume rack
      ctx.fillStyle = "#b0b7bf";
      ctx.fillRect(0, RAIL_Y - 3, g.W, 6);
      rack.forEach(function (item) {
        var sway = Math.sin(t * 3 + item.wobble) * 2;
        ctx.strokeStyle = "#b0b7bf";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(item.x, RAIL_Y);
        ctx.lineTo(item.x + sway, ITEM_Y - ITEM_R);
        ctx.stroke();
        ctx.fillStyle = "#fff7e3";
        ctx.beginPath();
        ctx.arc(item.x + sway, ITEM_Y, ITEM_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#c9a227";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "#000000";
        ctx.font = "32px " + EMOJI_FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(item.emoji, item.x + sway, ITEM_Y + 2);
        ctx.textBaseline = "alphabetic";
      });

      // Pieces flying up to the card
      flyers.forEach(function (f) {
        var e = 1 - Math.pow(1 - f.t, 3);
        ctx.font = "30px " + EMOJI_FONT;
        ctx.textBaseline = "middle";
        ctx.fillText(f.emoji, f.fx + (f.tx - f.fx) * e, f.fy + (f.ty - f.fy) * e);
        ctx.textBaseline = "alphabetic";
      });

      // Wrong-piece flash
      if (shake > 0) {
        ctx.globalAlpha = shake / 0.35 * 0.25;
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(0, 0, g.W, g.H);
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = C.cream;
      ctx.font = "700 13px " + A.BODY;
      ctx.textAlign = "center";
      ctx.fillText("Tap a piece, or press Space when it's in the light", g.W / 2, g.H - 14);
      A.banner(ctx, g, "Quick Change", "University Theatre");

      pops.forEach(function (p) {
        if (p.big) {
          ctx.globalAlpha = Math.min(1, p.life);
          ctx.fillStyle = A.C.yaleDeep;
          MiniGame.roundRect(ctx, p.x - 80, p.y - 26, 160, 38, 10);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        MiniGame.popText(ctx, p.text, p.x, p.y, p.life / 0.7, p.color);
      });
    }
  });
})();
