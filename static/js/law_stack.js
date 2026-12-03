// Library Stack: the Law School minigame. Drop books onto a growing pile;
// overhang falls off, and missing the pile ends the round. There is no clock:
// the round lasts until you miss, and each book slides in faster than the last.
(function () {
  "use strict";

  var root = document.getElementById("law-stack");
  if (!root) return;

  var canvas = root.querySelector("canvas");
  var ctx = canvas.getContext("2d");
  var W = 360, H = 540;
  var dpr = window.devicePixelRatio || 1;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  var BOOK_H = 24;
  var DESK_Y = H - 90;          // top of the reading-room desk, in world space
  var START_W = 190;
  var PERFECT_PX = 5;
  // Spine colors from the campus board palette.
  var SPINES = ["#b5543c", "#22336b", "#3d6b4a", "#c9412b", "#a8774a", "#2a9d8f", "#8e3f2e", "#00356b"];

  var hud = {
    score: root.querySelector('[data-hud="score"]'),
    books: root.querySelector('[data-hud="books"]'),
    best: root.querySelector('[data-hud="best"]')
  };
  var startPanel = root.querySelector('[data-panel="start"]');
  var overPanel = root.querySelector('[data-panel="over"]');
  var resultScore = root.querySelector('[data-result="score"]');
  var resultSave = root.querySelector('[data-result="save"]');
  var csrfToken = root.querySelector("input[name=csrfmiddlewaretoken]").value;

  var state = "ready";          // ready | playing | over
  var stack, moving, falling, score, camera, lastTs, flash;

  function bookAt(level, x, w, color) {
    return { x: x, w: w, level: level, color: color, title: Math.random() };
  }

  function reset() {
    stack = [bookAt(0, (W - START_W) / 2, START_W, "#5b3b24")];   // level 0 is the desk
    falling = [];
    score = 0;
    camera = 0;
    flash = 0;
    spawn();
    updateHud();
  }

  function spawn() {
    var top = stack[stack.length - 1];
    var fromLeft = stack.length % 2 === 1;
    // Speeds up with every book, so a round can't go on forever.
    // A gentle ramp keeps most rounds between about 30 and 65 seconds.
    var speed = Math.min(110 + stack.length * 5, 900);
    moving = bookAt(stack.length, fromLeft ? -top.w * 0.5 : W - top.w * 0.5, top.w,
      SPINES[stack.length % SPINES.length]);
    moving.dir = fromLeft ? 1 : -1;
    moving.speed = speed;
  }

  function levelY(level) {
    return DESK_Y - level * BOOK_H;
  }

  function drop() {
    if (state !== "playing") return;
    var top = stack[stack.length - 1];
    var left = Math.max(moving.x, top.x);
    var right = Math.min(moving.x + moving.w, top.x + top.w);
    var overlap = right - left;

    if (overlap <= 0) {
      falling.push(fallingPiece(moving, moving.x, moving.w));
      moving = null;
      end();
      return;
    }

    if (Math.abs(moving.x - top.x) <= PERFECT_PX) {
      left = top.x;
      overlap = top.w;
      score += 2;
      flash = 1;
    } else {
      score += 1;
      if (moving.x < top.x) falling.push(fallingPiece(moving, moving.x, top.x - moving.x));
      if (moving.x + moving.w > top.x + top.w) {
        falling.push(fallingPiece(moving, top.x + top.w, moving.x + moving.w - (top.x + top.w)));
      }
    }
    stack.push(bookAt(moving.level, left, overlap, moving.color));
    updateHud();
    spawn();
  }

  function fallingPiece(book, x, w) {
    return { x: x, w: w, y: levelY(book.level), vy: 0, spin: 0, dir: x < W / 2 ? -1 : 1, color: book.color };
  }

  function start() {
    reset();
    state = "playing";
    startPanel.hidden = true;
    overPanel.hidden = true;
    canvas.focus();
  }

  function end() {
    state = "over";
    resultScore.textContent = score;
    resultSave.textContent = "Saving your score…";
    MiniGame.deanSays(root, score, Number(hud.best.textContent), {
      low: "Even the best casebook piles start small. Try again!"
    });
    overPanel.hidden = false;
    saveScore(score);
  }

  function saveScore(value) {
    fetch(root.dataset.scoreUrl, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken },
      body: JSON.stringify({ score: value })
    })
      .then(function (response) {
        return response.json().then(function (data) { return { ok: response.ok, data: data }; });
      })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.error || "Could not save");
        resultSave.textContent = "Saved! You now have " + result.data.school_credits + " Law credits.";
        if (value > Number(hud.best.textContent)) hud.best.textContent = value;
      })
      .catch(function () {
        resultSave.textContent = "We couldn't save that score. Check your connection and play again.";
      });
  }

  function updateHud() {
    hud.score.textContent = score;
    hud.books.textContent = stack.length - 1;
  }

  function update(dt) {
    if (moving && state === "playing") {
      moving.x += moving.dir * moving.speed * dt;
      var minX = -moving.w * 0.6, maxX = W - moving.w * 0.4;
      if (moving.x < minX) { moving.x = minX; moving.dir = 1; }
      if (moving.x > maxX) { moving.x = maxX; moving.dir = -1; }
    }
    falling.forEach(function (p) {
      p.vy += 1400 * dt;
      p.y += p.vy * dt;
      p.spin += p.dir * 3 * dt;
    });
    falling = falling.filter(function (p) { return p.y - camera < H + 80; });

    // Keep the top of the pile about a third of the way down the screen.
    var target = Math.max(0, (stack.length - 11) * BOOK_H);
    camera += (target - camera) * Math.min(1, dt * 6);
    flash = Math.max(0, flash - dt * 2.5);
  }

  // Drawn with the shared art kit (static/js/games/art.js) so the library
  // matches the campus board: flat-shaded stone, autumn maples in the windows.
  var A = window.Art;

  function drawBackground() {
    var C = A.C;
    ctx.fillStyle = C.stone;
    ctx.fillRect(0, 0, W, H);
    // Stone courses scroll slower than the pile, for depth.
    var course = 46, offset = (camera * 0.4) % course;
    for (var y = -course + offset, row = 0; y < H; y += course, row++) {
      for (var x = (row % 2) * -40; x < W; x += 80) {
        ctx.fillStyle = A.shade(C.stone, -0.07);             // mortar line, bottom and right
        ctx.fillRect(x, y, 80, course);
        ctx.fillStyle = (row + Math.floor(x / 80)) % 3 === 0 ? A.shade(C.stone, 0.06) : C.stone;
        ctx.fillRect(x, y, 77, course - 3);
      }
    }
    // Gothic reading-room windows with maples outside.
    [70, 290].forEach(function (cx, i) {
      var top = 70 + (camera * 0.2) % 600;
      A.poly(ctx, [[cx - 34, top + 150], [cx - 34, top + 40], [cx, top - 6], [cx + 34, top + 40], [cx + 34, top + 150]], C.stoneDark);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 26, top + 144); ctx.lineTo(cx - 26, top + 42); ctx.lineTo(cx, top + 6);
      ctx.lineTo(cx + 26, top + 42); ctx.lineTo(cx + 26, top + 144); ctx.closePath();
      ctx.clip();
      A.sky(ctx, { W: W }, top, top + 150);
      A.maple(ctx, cx - 4, top + 150, 0.75, i * 2);
      ctx.restore();
      ctx.fillStyle = C.stoneDark;
      ctx.fillRect(cx - 2, top + 20, 4, 126);
      ctx.fillRect(cx - 26, top + 90, 52, 4);
    });
  }

  function drawBook(x, y, w, color) {
    var h = BOOK_H - 2;
    A.facetRect(ctx, x, y, w, h, color, 0.6);
    ctx.fillStyle = A.shade(color, 0.18);
    ctx.fillRect(x, y, w, 3);
    if (w > 24) {
      ctx.fillStyle = A.C.gold;               // gilt bands near each end
      ctx.fillRect(x + 6, y + 3, 3, h - 6);
      ctx.fillRect(x + w - 9, y + 3, 3, h - 6);
    }
    if (w > 70) {
      ctx.fillStyle = A.C.cream;              // title label
      ctx.fillRect(x + w / 2 - 18, y + 7, 36, 8);
    }
  }

  function draw() {
    var C = A.C;
    drawBackground();
    ctx.save();
    ctx.translate(0, camera);

    // Reading-room floor, desk and the bulldog
    ctx.fillStyle = C.woodDark;
    ctx.fillRect(0, DESK_Y + 60, W, 400);
    var desk = stack[0];
    A.facetRect(ctx, desk.x - 30, DESK_Y, desk.w + 60, 18, C.wood, 0.6);
    A.facetRect(ctx, desk.x - 10, DESK_Y + 18, 14, 60, C.woodDark);
    A.facetRect(ctx, desk.x + desk.w - 4, DESK_Y + 18, 14, 60, C.woodDark);
    A.poly(ctx, [[desk.x + desk.w + 2, DESK_Y - 12], [desk.x + desk.w + 8, DESK_Y - 24],
      [desk.x + desk.w + 22, DESK_Y - 24], [desk.x + desk.w + 28, DESK_Y - 12]], C.pine);  // banker's lamp
    ctx.fillStyle = C.gold;
    ctx.fillRect(desk.x + desk.w + 13, DESK_Y - 12, 4, 12);
    A.bulldog(ctx, desk.x - 50, DESK_Y + 60, {
      scale: 0.8, arms: flash > 0.3 || state === "ready" ? "up" : "down", bob: flash > 0 ? -flash * 6 : 0
    });

    for (var i = 1; i < stack.length; i++) {
      drawBook(stack[i].x, levelY(stack[i].level), stack[i].w, stack[i].color);
    }
    if (moving) drawBook(moving.x, levelY(moving.level), moving.w, moving.color);
    falling.forEach(function (p) {
      ctx.save();
      ctx.translate(p.x + p.w / 2, p.y + BOOK_H / 2);
      ctx.rotate(p.spin);
      drawBook(-p.w / 2, -BOOK_H / 2, p.w, p.color);
      ctx.restore();
    });
    ctx.restore();

    A.fallingLeaves(ctx, { W: W, H: H }, (lastTs || 0) / 1000, 6, 0.5);
    A.banner(ctx, { W: W }, "Library Stack", "Lillian Goldman Law Library");
    if (flash > 0) MiniGame.popText(ctx, "Perfect! +2", W / 2, 64, flash, C.goldSoft);
  }

  function frame(ts) {
    var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
    lastTs = ts;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  root.querySelectorAll('[data-action="start"]').forEach(function (button) {
    button.addEventListener("click", start);
  });
  canvas.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    drop();
  });
  document.addEventListener("keydown", function (event) {
    if (event.code === "Space" || event.code === "Enter" || event.code === "ArrowDown") {
      if (state === "playing") {
        event.preventDefault();
        drop();
      } else if (event.code === "Space" && document.activeElement === document.body) {
        event.preventDefault();
        start();
      }
    }
  });

  canvas.tabIndex = 0;
  reset();
  requestAnimationFrame(frame);
})();
