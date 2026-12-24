// Seasonal clock. The markup ships with the build-time values, so the page is
// right with scripts off; this file only keeps the digits ticking, swaps the
// greeting once the new year arrives, and takes the whole layer away after the
// season ends. No other page code depends on it.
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

  function paint(values) {
    for (var i = 0; i < clockNodes.length; i += 1) {
      for (var j = 0; j < units.length; j += 1) {
        var el = clockNodes[i].querySelector("[data-season-" + units[j] + "]");
        if (el && el.textContent !== values[j]) el.textContent = values[j];
      }
    }
  }

  function greetingFor(size) {
    if (size === "hero") return cfg.newYearGreetingHero || "";
    var next = cfg.newYearGreeting || {};
    return next[size] || next.full || "";
  }

  function markNewYear() {
    done = true;
    for (var i = 0; i < greets.length; i += 1) {
      greets[i].textContent = greetingFor(greets[i].getAttribute("data-season-greet"));
    }
    for (var j = 0; j < labels.length; j += 1) labels[j].textContent = cfg.newYearClockLabel;
    for (var k = 0; k < clockNodes.length; k += 1) clockNodes[k].setAttribute("hidden", "");
  }

  function tick() {
    var now = Date.now();
    if (now >= end) {
      for (var i = 0; i < roots.length; i += 1) {
        if (roots[i].parentNode) roots[i].parentNode.removeChild(roots[i]);
      }
      // The header's season dressing hangs off this class, so it comes off
      // with the rest of the layer even if the site is not rebuilt.
      if (document.body) document.body.classList.remove("season-active");
      clearInterval(timer);
      return;
    }
    var left = target - now;
    if (left <= 0) {
      if (!done) markNewYear();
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
