// Shared engine for the canvas minigames on core/games/game.html.
//
// A game calls MiniGame.create(spec) with:
//   seconds            round length, or null for a round that runs until the
//                      game calls g.end() (the player runs out of lives, etc.)
//   reset(g, starting) set up a fresh round (g.score is already 0); starting is
//                      false for the preview drawn behind the Start button
//   update(g, dt)      advance the game by dt seconds while playing
//   draw(g, ctx)       draw a frame (also called before start and after the end)
//   pointer(g, type, x, y)   optional; type is "down" | "move" | "up"; x, y in canvas units
//   key(g, code, isDown)     optional; return true if the key was used
//
// The engine handles the timer, HUD, start/end overlays, HiDPI scaling, input,
// and POSTing the final score to the server. Games call g.add(points) to score,
// g.status(text) to show a short HUD message, and g.end() to finish early.
(function () {
  "use strict";

  function create(spec) {
    var root = document.getElementById("minigame");
    if (!root) return null;

    var canvas = root.querySelector("canvas");
    var ctx = canvas.getContext("2d");
    var W = 360, H = 540;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    var hud = {
      score: root.querySelector('[data-hud="score"]'),
      time: root.querySelector('[data-hud="time"]'),
      best: root.querySelector('[data-hud="best"]'),
      status: root.querySelector('[data-hud="status"]')
    };
    var startPanel = root.querySelector('[data-panel="start"]');
    var overPanel = root.querySelector('[data-panel="over"]');
    var resultScore = root.querySelector('[data-result="score"]');
    var resultSave = root.querySelector('[data-result="save"]');
    var csrfToken = root.querySelector("input[name=csrfmiddlewaretoken]").value;
    var muteBox = root.querySelector('[data-option="mute"]');

    var g = {
      W: W, H: H, ctx: ctx, canvas: canvas,
      state: "ready",          // ready | playing | over
      score: 0,
      time: 0,                 // seconds since the round started
      timeLeft: spec.seconds || Infinity,
      muted: function () { return !!(muteBox && muteBox.checked); },
      add: function (points) {
        g.score = Math.max(0, g.score + points);
        hud.score.textContent = g.score;
      },
      status: function (text) {
        if (hud.status) hud.status.textContent = text || "";
      },
      end: end
    };

    var timed = !!spec.seconds;
    if (timed) {
      hud.time.textContent = spec.seconds;
    } else {
      // Untimed games hide the clock; they show lives or vitals in the status slot.
      var timeWrap = root.querySelector('[data-hud="time-wrap"]');
      if (timeWrap) timeWrap.hidden = true;
    }

    function start() {
      g.score = 0;
      g.time = 0;
      g.timeLeft = timed ? spec.seconds : Infinity;
      g.status("");
      hud.score.textContent = "0";
      spec.reset(g, true);
      g.state = "playing";
      startPanel.hidden = true;
      overPanel.hidden = true;
      canvas.focus();
    }

    function end() {
      if (g.state !== "playing") return;
      g.state = "over";
      if (spec.onEnd) spec.onEnd(g);
      resultScore.textContent = g.score;
      resultSave.textContent = "Saving your score…";
      deanSays(root, g.score, Number(hud.best.textContent), spec.deanLines);
      overPanel.hidden = false;
      save(g.score);
    }

    function save(value) {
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
          resultSave.textContent = "Saved! You now have " + result.data.school_credits + " " +
            root.dataset.creditsLabel + ".";
          if (value > Number(hud.best.textContent)) hud.best.textContent = value;
        })
        .catch(function () {
          resultSave.textContent = "We couldn't save that score. Check your connection and play again.";
        });
    }

    var lastTs = 0;
    function frame(ts) {
      var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
      lastTs = ts;
      if (g.state === "playing") {
        g.time += dt;
        if (timed) {
          g.timeLeft = Math.max(0, spec.seconds - g.time);
          hud.time.textContent = Math.ceil(g.timeLeft);
        }
        spec.update(g, dt);
        if (timed && g.timeLeft <= 0) end();
      }
      spec.draw(g, ctx);
      requestAnimationFrame(frame);
    }

    function toCanvas(event) {
      var rect = canvas.getBoundingClientRect();
      return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
    }

    if (spec.pointer) {
      ["down", "move", "up"].forEach(function (type) {
        var target = type === "down" ? canvas : window;
        target.addEventListener("pointer" + type, function (event) {
          if (g.state !== "playing") return;
          if (type === "down") {
            event.preventDefault();
            if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
          }
          var p = toCanvas(event);
          spec.pointer(g, type, p.x, p.y);
        });
      });
      window.addEventListener("pointercancel", function () {
        if (g.state === "playing") spec.pointer(g, "up", -1, -1);
      });
    }

    function onKey(event, isDown) {
      if (g.state === "playing") {
        if (spec.key && spec.key(g, event.code, isDown)) event.preventDefault();
      } else if (isDown && event.code === "Space" && document.activeElement === document.body) {
        event.preventDefault();
        start();
      }
    }
    document.addEventListener("keydown", function (event) { if (!event.repeat) onKey(event, true); });
    document.addEventListener("keyup", function (event) { onKey(event, false); });

    root.querySelectorAll('[data-action="start"]').forEach(function (button) {
      button.addEventListener("click", start);
    });

    spec.reset(g, false);
    requestAnimationFrame(frame);
    return g;
  }

  // Dean Dan's reaction on the end screen, from the score, the pass mark and
  // the player's previous best. Shared by every game, including Library Stack.
  function deanSays(root, score, best, custom) {
    var line = root.querySelector('[data-result="dean"]');
    if (!line) return;
    var pass = Number(root.dataset.passScore || 0);
    var lines = custom || {};
    var text;
    if (score > best && pass && score >= pass && best < pass) text = lines.firstPass || "A new best, and that's a pass! Bark-tastic.";
    else if (score > best && best > 0) text = lines.best || "New personal best! The whole campus heard about it.";
    else if (pass && score >= pass) text = lines.pass || "That clears the pass mark. Nicely done.";
    else if (pass && score >= pass * 0.7) text = lines.close || "So close to the pass mark. One more round?";
    else if (!pass && score > 0) text = lines.social || "Good times. That's what Gryphon's is for.";
    else text = lines.low || "Every great bulldog starts somewhere. Shake it off and go again!";
    line.textContent = text;
  }

  // Small drawing helpers shared by the games.
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Floating score text in the site's varsity lettering, with a navy outline
  // so it reads on any background.
  function popText(ctx, text, x, y, alpha, color) {
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = "17px Graduate, Rockwell, 'Roboto Slab', Georgia, serif";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#001f40";
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color || "#ffffff";
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
  }

  window.MiniGame = { create: create, roundRect: roundRect, popText: popText, deanSays: deanSays };
})();
