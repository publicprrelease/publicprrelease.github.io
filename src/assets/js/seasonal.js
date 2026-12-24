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

  tick();
  timer = setInterval(tick, 1000);
})();
