// Seasonal motion and clock. The markup ships with the build-time values, so
// the page is right with scripts off; this file keeps the digits ticking, runs
// the light travelling over the band photograph, fires once at midnight, swaps the greeting
// for the New Year and takes the whole layer away after the season ends.
//
// Every effect here is decoration. With this file missing, or with reduced
// motion asked for, the page is the same page, just still.
(function () {
  var data = document.getElementById("season-data");
  if (!data) return;

  var cfg;
  try {
    cfg = JSON.parse(data.textContent || "{}");
  } catch (err) {
    return;
  }

  var target = Date.parse(cfg.newYearAt);
  var end = Date.parse(cfg.endsAt);
  if (isNaN(target) || isNaN(end)) return;

  var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduced = !!(mq && mq.matches);

  var clockNodes = document.querySelectorAll("[data-season-clock]");
  var roots = document.querySelectorAll("[data-season]");
  var labels = document.querySelectorAll("[data-season-clock-label]");
  var greets = document.querySelectorAll("[data-season-greet]");
  var units = ["days", "hours", "minutes", "seconds"];
  var done = false;
  var timer = null;

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  // One flash per second change, on the seconds field only, so the eye catches
  // the tick without anything on the page moving.
  function flash(el) {
    if (reduced) return;
    el.classList.remove("is-ticking");
    void el.offsetWidth;
    el.classList.add("is-ticking");
  }

  function paint(values) {
    for (var i = 0; i < clockNodes.length; i += 1) {
      for (var j = 0; j < units.length; j += 1) {
        var el = clockNodes[i].querySelector("[data-season-" + units[j] + "]");
        if (!el) continue;
        if (el.textContent !== values[j]) {
          el.textContent = values[j];
          if (j === 3) flash(el);
        }
      }
    }
  }

  function greetingFor(size) {
    if (size === "hero") return cfg.newYearGreetingHero || "";
    var next = cfg.newYearGreeting || {};
    return next[size] || next.full || "";
  }

  // Midnight: the greeting changes, the clock is replaced by the year, and one
  // burst goes off where the countdown was. Nothing repeats after that.
  function burst(el) {
    if (reduced || !el) return;
    var wrap = document.createElement("span");
    wrap.className = "np-season-burst";
    wrap.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 14; i += 1) {
      var dot = document.createElement("i");
      var angle = (Math.PI * 2 * i) / 14;
      dot.style.setProperty("--bx", Math.round(Math.cos(angle) * 52) + "px");
      dot.style.setProperty("--by", Math.round(Math.sin(angle) * 52) + "px");
      dot.style.animationDelay = (i % 5) * 45 + "ms";
      wrap.appendChild(dot);
    }
    el.appendChild(wrap);
    window.setTimeout(function () {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }, 1700);
  }

  function markNewYear() {
    done = true;
    for (var i = 0; i < greets.length; i += 1) {
      greets[i].textContent = greetingFor(greets[i].getAttribute("data-season-greet"));
    }
    for (var j = 0; j < labels.length; j += 1) {
      if (labels[j].hasAttribute("data-season-clock-label")) {
        labels[j].innerHTML = '<span class="np-season-clock-year">' + (cfg.newYearYear || "") + "</span> " + (cfg.newYearClockLabel || "");
      }
    }
    if (document.body) document.body.classList.add("season-newyear");
    if (clockNodes.length) burst(clockNodes[0].parentNode || clockNodes[0]);
    for (var k = 0; k < clockNodes.length; k += 1) {
      clockNodes[k].setAttribute("hidden", "");
      clockNodes[k].setAttribute("aria-hidden", "true");
    }
  }

  function tick() {
    var now = Date.now();
    if (now >= end) {
      for (var i = 0; i < roots.length; i += 1) {
        if (roots[i].parentNode) roots[i].parentNode.removeChild(roots[i]);
      }
      // The header's season dressing hangs off this class, so it comes off
      // with the rest of the layer even if the site is not rebuilt.
      if (document.body) {
        document.body.classList.remove("season-active");
        document.body.classList.remove("season-newyear");
      }
      if (timer) clearInterval(timer);
      return;
    }
    var left = target - now;
    if (left <= 0) {
      if (!done) markNewYear();
      if (timer) clearInterval(timer);
      return;
    }
    var s = Math.floor(left / 1000);
    var d = Math.floor(s / 86400);
    s -= d * 86400;
    var h = Math.floor(s / 3600);
    s -= h * 3600;
    var m = Math.floor(s / 60);
    s -= m * 60;
    paint([pad(d), pad(h), pad(m), pad(s)]);
  }


  // Treatment 2: points of light on the baubles and the tinsel. Each spark
  // has its own cycle, so the tree twinkles rather than pulsing as one.
  function twinkles() {
    var canvas = document.querySelector("[data-season-fx]");
    if (!canvas || reduced) return;
    var ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return;
    var host = canvas.parentNode;
    var pic = host.querySelector("img") || host;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 1, h = 1, sparks = [], raf = null, running = false, last = 0, t0 = 0;

    function make() {
      // Weighted low in the frame, where the baubles and the tinsel are.
      var y = 0.34 + Math.pow(Math.random(), 0.7) * 0.62;
      var x = 0.18 + Math.random() * 0.7;
      return {
        x: x, y: y,
        r: 3.0 + Math.random() * 5.2,
        period: 2.6 + Math.random() * 5.4,
        phase: Math.random() * Math.PI * 2,
        warm: Math.random()
      };
    }

    function size() {
      var rect = pic.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.max(16, Math.round((w * h) / 4200));
      sparks = [];
      for (var i = 0; i < count; i += 1) sparks.push(make());
    }

    function star(x, y, r, a, warm) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
      var core = warm > 0.35 ? "255, 244, 206" : "255, 250, 236";
      g.addColorStop(0, "rgba(" + core + "," + (a * 0.95).toFixed(2) + ")");
      g.addColorStop(0.45, "rgba(" + core + "," + (a * 0.35).toFixed(2) + ")");
      g.addColorStop(1, "rgba(" + core + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
      ctx.fill();
      // the two crossed rays that make it read as a sparkle rather than a dot
      ctx.strokeStyle = "rgba(255, 250, 236," + (a * 0.8).toFixed(2) + ")";
      ctx.lineWidth = Math.max(0.6, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(x - r * 1.5, y); ctx.lineTo(x + r * 1.5, y);
      ctx.moveTo(x, y - r * 1.5); ctx.lineTo(x, y + r * 1.5);
      ctx.stroke();
    }

    function frame(t) {
      if (!running) return;
      var dt = last ? Math.min(64, t - last) : 16;
      last = t;
      var time = (t - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < sparks.length; i += 1) {
        var s = sparks[i];
        var wave = Math.sin((time / s.period) * Math.PI * 2 + s.phase);
        var a = Math.max(0, wave);
        a = a * a * a;
        if (a < 0.02) continue;
        star(s.x * w, s.y * h, s.r, a, s.warm);
      }
      raf = window.requestAnimationFrame(frame);
    }

    function start() {
      if (running || reduced) return;
      running = true; last = 0;
      raf = window.requestAnimationFrame(function (t) { if (!t0) t0 = t; frame(t); });
    }
    function stop() { running = false; if (raf) window.cancelAnimationFrame(raf); raf = null; }

    size();
    var rt = null;
    window.addEventListener("resize", function () {
      if (rt) window.clearTimeout(rt);
      rt = window.setTimeout(size, 200);
    }, { passive: true });
    if ("IntersectionObserver" in window) {
      new window.IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i += 1) {
          if (entries[i].isIntersecting) start(); else stop();
        }
      }, { threshold: 0.01 }).observe(pic);
    } else { start(); }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });
    if (mq && mq.addEventListener) {
      mq.addEventListener("change", function (e) { if (e.matches) { reduced = true; stop(); ctx.clearRect(0, 0, w, h); } });
    }
  }
  twinkles();

  tick();
  timer = setInterval(tick, 1000);
})();

// Christmas 2026 slides. The strip scrolls on its own; this only wires the
// arrows and keeps the counter honest. Nothing here is needed to read it.
(function () {
  var strips = document.querySelectorAll("[data-slides]");
  if (!strips.length) return;
  Array.prototype.forEach.call(strips, function (strip) {
    var track = strip.querySelector("[data-slides-track]");
    var count = strip.querySelector("[data-slides-count]");
    var prev = strip.querySelector("[data-slides-prev]");
    var next = strip.querySelector("[data-slides-next]");
    if (!track) return;
    var slides = track.querySelectorAll(".np-slide");
    function step(dir) {
      var w = track.clientWidth + 12;
      track.scrollBy({ left: dir * w, behavior: "smooth" });
    }
    function update() {
      if (!count || !slides.length) return;
      var w = track.clientWidth + 12;
      var i = Math.min(slides.length, Math.max(1, Math.round(track.scrollLeft / w) + 1));
      count.textContent = i + " / " + slides.length;
    }
    if (prev) prev.addEventListener("click", function () { step(-1); });
    if (next) next.addEventListener("click", function () { step(1); });
    track.addEventListener("scroll", function () {
      window.clearTimeout(track._slideTimer);
      track._slideTimer = window.setTimeout(update, 120);
    });
    update();
  });
})();
