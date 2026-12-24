// The seasonal layer: Christmas greeting and the New Year countdown.
//
// Everything the season puts on the site lives in this file, plus
// src/assets/css/seasonal.css and src/assets/js/seasonal.js. Setting `enabled`
// to false removes all of it from the next build: no markup, no stylesheet
// link, no script tag, no data block. Letting `endsAt` pass does the same on
// its own, so the season cannot be left up by forgetting about it.
//
// Times are Indian Standard Time, the desk's own clock, written with an offset
// so the build never has to guess a timezone.

export const SEASON = {
  enabled: true,
  // Build-time window. Before startsAt and after endsAt nothing is rendered.
  startsAt: "2026-12-18T00:00:00+05:30",
  endsAt: "2027-01-02T00:00:00+05:30",
  // What the countdown counts to: midnight at the end of 31 December, IST.
  newYearAt: "2027-01-01T00:00:00+05:30",
  // One line, three lengths: the band has to stay on one row from 320px up.
  greeting: {
    full: "Merry Christmas, and a good new year from the desk",
    short: "Merry Christmas from the desk",
    mini: "Merry Christmas"
  },
  newYearGreeting: {
    full: "Happy new year from the NewsPRly desk",
    short: "Happy new year from the desk",
    mini: "Happy new year"
  },
  // The year the home page band counts up.
  year: 2026,
  clockLabel: "begins in",
  newYearClockLabel: "The new year is here",
  clockNote: "Midnight, 31 December, Indian Standard Time",
  panel: {
    head: "Season&rsquo;s greeting",
    meta: "The desk, December",
    line: "Merry Christmas, and thank you for reading.",
    links: [
      { label: "All news", href: "/news/" },
      { label: "Press releases", href: "/press-releases/" }
    ]
  }
};

// The year the band reports on, kept in one place for the page copy.
export const SEASON_YEAR = SEASON.year;

export function seasonActive(now = new Date()) {
  if (!SEASON.enabled) return false;
  const t = now.getTime();
  return t >= Date.parse(SEASON.startsAt) && t < Date.parse(SEASON.endsAt);
}

// Digits are worked out at build time so the page is right before any script
// runs, and so nothing on the page changes size when the clock starts ticking.
export function seasonParts(now = new Date()) {
  const left = Math.max(0, Date.parse(SEASON.newYearAt) - now.getTime());
  let s = Math.floor(left / 1000);
  const days = Math.floor(s / 86400);
  s -= days * 86400;
  const hours = Math.floor(s / 3600);
  s -= hours * 3600;
  const minutes = Math.floor(s / 60);
  s -= minutes * 60;
  const pad = (n) => String(n).padStart(2, "0");
  return [pad(days), pad(hours), pad(minutes), pad(s)];
}

const UNITS = ["days", "hours", "minutes", "seconds"];

const SPARK =
  '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0l1.45 6.55L16 8l-6.55 1.45L8 16l-1.45-6.55L0 8l6.55-1.45z"/></svg>';

// The slim band under the LATEST line: one seasonal line and the live clock.
// It sits in the masthead chrome, so it takes nothing from the news column.
export function seasonRibbon(S, now = new Date()) {
  const parts = seasonParts(now);
  const year = S.escapeHtml(SEASON.newYearAt.slice(0, 4));
  const [firstWord, ...restWords] = SEASON.clockLabel.split(" ");
  const greetings = Object.entries(SEASON.greeting)
    .map(
      ([size, text]) =>
        `<span class="np-season-greet np-season-greet--${size}" data-season-greet="${size}">${S.escapeHtml(text)}</span>`
    )
    .join("");
  const digits = parts
    .map(
      (value, i) =>
        `<span class="np-season-num" data-season-${UNITS[i]}>${S.escapeHtml(value)}</span><span class="np-season-unit">${UNITS[i][0]}</span>`
    )
    .join("");
  return `<div class="np-season" data-season>
      <div class="np-wrap np-season-inner">
        <p class="np-season-note">
          <span class="np-season-spark" aria-hidden="true">${SPARK}</span>
          ${greetings}
        </p>
        <p class="np-season-clock" role="timer" aria-live="off">
          <span class="np-season-clock-label" data-season-clock-label><span class="np-season-clock-year">${year}</span> <span class="np-season-clock-word">${S.escapeHtml(firstWord)}</span> ${S.escapeHtml(restWords.join(" "))}</span>
          <span class="np-season-digits" data-season-clock aria-hidden="true">${digits}</span>
          <span class="sr-only">Counts down to midnight on 31 December, Indian Standard Time.</span>
        </p>
      </div>
    </div>`;
}

// The home page band: the desk's own note for the year, and the countdown at a
// size worth looking at. It is a module like any other, so it reads as part of
// the page rather than an advertisement laid over it.
export function seasonPanel(S, { reports = 0, releases = 0, now = new Date() } = {}) {
  const parts = seasonParts(now);
  const year = S.escapeHtml(SEASON.newYearAt.slice(0, 4));
  const [firstWord, ...restWords] = SEASON.clockLabel.split(" ");
  const tiles = ["Days", "Hours", "Mins", "Secs"]
    .map(
      (label, i) =>
        `<span class="np-season-tile"><span class="np-season-tile-num" data-season-${UNITS[i]}>${S.escapeHtml(parts[i])}</span><span class="np-season-tile-label">${label}</span></span>`
    )
    .join("");
  const figures = [
    reports ? `<strong>${reports}</strong> reports` : "",
    releases ? `<strong>${releases}</strong> client press releases` : ""
  ]
    .filter(Boolean)
    .join(" and ");
  return `<div class="np-season-block" data-season>
  <div class="np-module-head"><h2>${SEASON.panel.head}</h2><span class="np-meta">${SEASON.panel.meta} ${SEASON.year}</span></div>
  <section class="np-season-panel" aria-label="Season's greeting">
    <div class="np-season-panel-inner">
      <div class="np-season-panel-copy">
        <p class="np-season-panel-line"><span class="np-season-panel-spark" aria-hidden="true">${SPARK}</span>${S.escapeHtml(SEASON.panel.line)}</p>
        ${figures ? `<p class="np-season-panel-sub">In ${SEASON.year} the desk filed ${figures}.</p>` : ""}
        <p class="np-season-panel-links">${SEASON.panel.links
          .map((l) => `<a href="${S.escapeHtml(l.href)}">${S.escapeHtml(l.label)}</a>`)
          .join('<span aria-hidden="true">&middot;</span>')}</p>
      </div>
      <div class="np-season-panel-clock">
        <p class="np-season-panel-label" data-season-clock-label><span class="np-season-clock-year">${year}</span> <span class="np-season-clock-word">${S.escapeHtml(firstWord)}</span> ${S.escapeHtml(restWords.join(" "))}</p>
        <div class="np-season-tiles" data-season-clock aria-hidden="true">${tiles}</div>
        <p class="np-season-panel-note">${S.escapeHtml(SEASON.clockNote)}</p>
      </div>
    </div>
  </section>
  </div>`;
}

export function seasonHeadTags() {
  return '<link rel="stylesheet" href="/assets/css/seasonal.css">';
}

export function seasonScriptTags() {
  const data = {
    newYearAt: SEASON.newYearAt,
    endsAt: SEASON.endsAt,
    newYearGreeting: SEASON.newYearGreeting,
    newYearClockLabel: SEASON.newYearClockLabel
  };
  return `<script id="season-data" type="application/json">${JSON.stringify(data)}</script>
  <script defer src="/assets/js/seasonal.js"></script>`;
}
