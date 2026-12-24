// The seasonal layer: Christmas and the New Year countdown.
//
// Everything the season puts on the site lives in this file, plus
// src/assets/css/seasonal.css and src/assets/js/seasonal.js. Setting `enabled`
// to false removes all of it from the next build: no markup, no stylesheet
// link, no script tag, no data block. Letting `endsAt` pass does the same on
// its own, so the season cannot be left up by forgetting about it.
//
// Three pieces, one layer:
//   seasonHero     the home page masthead: greeting with presence, clock tiles
//   seasonYear     the home page block lower down: the year's figures, big clock
//   seasonBar      every other page: the same greeting and clock, at bar size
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
  // One line, three lengths: the bar has to stay on one row from 320px up.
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
  heroGreeting: "Merry Christmas, and a good new year",
  heroNewYearGreeting: "Happy new year from the NewsPRly desk",
  eyebrow: "Christmas &amp; New Year 2026",
  // The year the home page block counts up.
  year: 2026,
  clockLabel: "begins in",
  newYearClockLabel: "The new year is here",
  clockNote: "Midnight, 31 December, Indian Standard Time",
  yearBlock: {
    head: "The desk&rsquo;s year",
    meta: "January to December",
    line: "Merry Christmas, and thank you for reading.",
    sub: "A year of RERA filings, launch prices and five city markets, filed for readers who buy, sell and build.",
    links: [
      { label: "All news", href: "/news/" },
      { label: "Press releases", href: "/press-releases/" }
    ],
    // A real photograph, not an illustration: the lit lobby of a Kolkata hotel,
    // credited under the picture the way the article heroes are credited.
    // Any photo with a free licence can replace this block; drop the two files
    // in src/assets/img/seasonal/ and point src, srcSmall and the credit here.
    photo: {
      src: "/assets/img/seasonal/christmas-lobby-kolkata.webp",
      srcSmall: "/assets/img/seasonal/christmas-lobby-kolkata-600.webp",
      width: 1200,
      height: 800,
      alt: "A tall Christmas tree hung with red and gold baubles and lit by a ribbon of golden lights, standing in the marble lobby of a Kolkata hotel",
      srcWide: "/assets/img/seasonal/christmas-lobby-kolkata-wide.webp",
      srcWideSmall: "/assets/img/seasonal/christmas-lobby-kolkata-wide-800.webp",
      widthWide: 1600,
      heightWide: 900,
      altWide: "The same lobby in wide view: a Christmas tree hung with red and gold baubles and lit by a ribbon of golden lights, ringed by sofas and windows onto the hotel gardens",
      pageHref: "/christmas-and-new-year/",
      credit: "Rangan Datta Wiki / Wikimedia Commons",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Christmas_decorations_at_the_lobby_of_ITC_Sonar_3.jpg",
      licence: "CC BY-SA 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    }
  }
};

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
const TILE_LABELS = ["Days", "Hours", "Mins", "Secs"];
const SPARK_PATH = "M8 0l1.45 6.55L16 8l-6.55 1.45L8 16l-1.45-6.55L0 8l6.55-1.45z";

function spark(size, cls) {
  return `<svg class="${cls}" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path fill="currentColor" d="${SPARK_PATH}"/></svg>`;
}

function yearOf() {
  return SEASON.newYearAt.slice(0, 4);
}

// "2027 begins in", with the year in cream and the verb dropped on narrow
// screens so the label still fits beside the tiles.
function clockLabel(S, cls) {
  const [first, ...rest] = SEASON.clockLabel.split(" ");
  return `<p class="${cls}" data-season-clock-label><span class="np-season-clock-year">${S.escapeHtml(yearOf())}</span> <span class="np-season-clock-word">${S.escapeHtml(first)}</span> ${S.escapeHtml(rest.join(" "))}</p>`;
}

function tiles(S, parts, cls) {
  return `<div class="np-season-tiles ${cls}" data-season-clock aria-hidden="true">${TILE_LABELS.map(
    (label, i) =>
      `<span class="np-season-tile"><span class="np-season-tile-num" data-season-${UNITS[i]}>${S.escapeHtml(parts[i])}</span><span class="np-season-tile-label">${label}</span></span>`
  ).join("")}</div>`;
}

// The home page masthead. It fills the space between the wordmark and the
// submit button, so the greeting and the clock are the first thing a visitor
// reads, in the first band of the page. The greeting is the way into the
// season's page; the words and the size do not change.
export function seasonHero(S, now = new Date()) {
  const parts = seasonParts(now);
  return `<div class="np-season-hero" data-season>
        <div class="np-season-hero-copy">
          <p class="np-season-eyebrow">${spark(11, "np-season-spark")}<span>${SEASON.eyebrow}</span></p>
          <p class="np-season-hero-line" data-season-greet="hero">${S.escapeHtml(SEASON.heroGreeting)}</p>
          <p class="np-season-hero-more"><a href="${SEASON.yearBlock.photo.pageHref}">Christmas and New Year<br class="np-season-hero-break"> <span>in Indian real estate</span></a></p>
        </div>
        <div class="np-season-hero-clock">
          ${clockLabel(S, "np-season-hero-label")}
          ${tiles(S, parts, "np-season-tiles--hero")}
          <span class="np-season-hero-digits" data-season-clock aria-hidden="true">${parts
            .map(
              (value, i) =>
                `<span class="np-season-num" data-season-${UNITS[i]}>${S.escapeHtml(value)}</span><span class="np-season-unit">${UNITS[i][0]}</span>`
            )
            .join("")}</span>
        </div>
      </div>`;
}

// The home page block: the year's own figures, and the clock at a size worth
// looking at. A module like any other, so it reads as part of the page.
export function seasonYear(S, { reports = 0, releases = 0, cities = 0, now = new Date() } = {}) {
  const parts = seasonParts(now);
  const figures = [
    { value: reports, label: "reports filed" },
    { value: releases, label: "client releases" },
    { value: cities, label: "city hubs" }
  ].filter((f) => f.value > 0);
  const photo = SEASON.yearBlock.photo;
  return `<div class="np-season-year-wrap" data-season>
  <div class="np-module-head"><h2>${SEASON.yearBlock.head}</h2><span class="np-meta">${SEASON.yearBlock.meta} ${SEASON.year}</span></div>
  <section class="np-season-year" aria-label="Season's greeting">
    <div class="np-season-year-inner">
      <figure class="np-season-photo">
        <a class="np-season-photo-link" href="${SEASON.yearBlock.photo.pageHref}">
        <img src="${S.escapeHtml(photo.src)}" srcset="${S.escapeHtml(photo.srcSmall)} 600w, ${S.escapeHtml(photo.src)} 1200w" sizes="(max-width: 900px) 100vw, 520px" width="${photo.width}" height="${photo.height}" alt="${S.escapeHtml(photo.alt)}" loading="lazy" decoding="async">
        </a>
        <figcaption class="np-season-photo-credit">Photo: <a href="${S.escapeHtml(photo.creditUrl)}" target="_blank" rel="noopener">${S.escapeHtml(photo.credit)}</a>, <a href="${S.escapeHtml(photo.licenceUrl)}" target="_blank" rel="noopener">${S.escapeHtml(photo.licence)}</a></figcaption>
      </figure>
      <div class="np-season-year-copy">
        <p class="np-season-year-line">${spark(14, "np-season-spark np-season-spark--cream")}${S.escapeHtml(SEASON.yearBlock.line)}</p>
        <p class="np-season-year-sub">${S.escapeHtml(SEASON.yearBlock.sub)}</p>
        <ul class="np-season-figures">${figures
          .map(
            (f) =>
              `<li><strong>${f.value}</strong><span>${S.escapeHtml(f.label)}</span></li>`
          )
          .join("")}</ul>
        <p class="np-season-year-links"><a class="np-season-year-more" href="${SEASON.yearBlock.photo.pageHref}">Christmas and New Year in Indian property</a><span aria-hidden="true">&middot;</span>${SEASON.yearBlock.links
          .map((l) => `<a href="${S.escapeHtml(l.href)}">${S.escapeHtml(l.label)}</a>`)
          .join('<span aria-hidden="true">&middot;</span>')}</p>
      </div>
    </div>
    <div class="np-season-year-clockrow">
      <div class="np-season-year-clock">
        ${clockLabel(S, "np-season-year-label")}
        <p class="np-season-year-note">${S.escapeHtml(SEASON.clockNote)}</p>
      </div>
      ${tiles(S, parts, "np-season-tiles--big")}
    </div>
  </section>
  </div>`;
}

// Every other page: the same greeting and clock, kept to a bar so the story
// still starts where it did.
export function seasonBar(S, now = new Date()) {
  const parts = seasonParts(now);
  const greetings = Object.entries(SEASON.greeting)
    .map(
      ([size, text]) =>
        `<span class="np-season-greet np-season-greet--${size}" data-season-greet="${size}">${S.escapeHtml(text)}</span>`
    )
    .join("");
  return `<div class="np-season-bar" data-season>
      <div class="np-wrap np-season-bar-inner">
        <p class="np-season-bar-note">${spark(12, "np-season-spark")}${greetings}</p>
        <div class="np-season-bar-clock">
          ${clockLabel(S, "np-season-bar-label")}
          ${tiles(S, parts, "np-season-tiles--bar")}
        </div>
      </div>
    </div>`;
}

// The season page's own countdown, at the size the year block uses.
export function seasonCountdown(S, now = new Date()) {
  const parts = seasonParts(now);
  return `<div class="np-season-page-clock" data-season>
      <div class="np-season-page-clock-copy">
        ${clockLabel(S, "np-season-page-clock-label")}
        <p class="np-season-page-clock-note">${S.escapeHtml(SEASON.clockNote)}</p>
      </div>
      ${tiles(S, parts, "np-season-tiles--page")}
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
    newYearGreetingHero: SEASON.heroNewYearGreeting,
    newYearClockLabel: SEASON.newYearClockLabel
  };
  return `<script id="season-data" type="application/json">${JSON.stringify(data)}</script>
  <script defer src="/assets/js/seasonal.js"></script>`;
}
