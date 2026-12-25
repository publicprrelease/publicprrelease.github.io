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
  // Christmas comes down at midnight on 1 January; the New Year treatment runs
  // on its own until 8 January, and then the layer goes entirely. Two dates
  // rather than one, so the tree cannot still be up in the second week.
  christmasEndsAt: "2027-01-01T00:00:00+05:30",
  endsAt: "2027-01-08T00:00:00+05:30",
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
    mini: "Happy new year",
    foot: "Happy new year from the NewsPRly desk"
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
  },
  // The New Year band, from 1 January: no photograph, no tree, a line-art
  // firework and the year. It has to stand on its own once Christmas is down.
  newYearBand: {
    eyebrow: "New year 2027",
    greeting: "Happy new year from the NewsPRly desk",
    line: "The desk is back on the wire. Reports, launches and city notes resume today.",
    linkLabel: "The year in Indian real estate"
  },
  // One quiet mark at the end of an article and on the 404, so the season is
  // not only a strip at the top of the page.
  articleMark: {
    christmas: "From the NewsPRly desk, a quiet Christmas and a good new year.",
    newyear: "From the NewsPRly desk, a happy new year."
  },
  notFoundMark: {
    christmas: "This page has gone quiet for the holidays.",
    newyear: "This page is still away. It will be back shortly."
  },
  // The home page band. A tall Christmas tree hung with red and gold baubles in
  // the marble lobby of a Kolkata hotel, shot in India and credited under the
  // picture. Any free-licence photograph can replace it: drop the two files in
  // src/assets/img/seasonal/ and point src, srcSmall and the credit here.
  bandPhoto: {
    src: "/assets/img/seasonal/christmas-tree-lobby.webp",
    srcSmall: "/assets/img/seasonal/christmas-tree-lobby-600.webp",
    width: 1200,
    height: 900,
    alt: "A tall Christmas tree hung with red and gold baubles, topped with a lit star and lit by a ribbon of golden lights, standing on a bed of baubles in a hotel lobby",
    credit: "Rangan Datta Wiki / Wikimedia Commons",
    creditUrl: "https://commons.wikimedia.org/wiki/File:Christmas_decorations_at_the_lobby_of_ITC_Sonar_3.jpg",
    licence: "CC BY-SA 4.0"
  }
};

export const SEASON_YEAR = SEASON.year;

// "christmas" until midnight on 1 January, "newyear" to 8 January, then "off".
export function seasonPhase(now = new Date()) {
  if (!SEASON.enabled) return "off";
  const t = now.getTime();
  if (t < Date.parse(SEASON.startsAt) || t >= Date.parse(SEASON.endsAt)) return "off";
  return t < Date.parse(SEASON.christmasEndsAt) ? "christmas" : "newyear";
}

export function seasonActive(now = new Date()) {
  return seasonPhase(now) !== "off";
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

// A line-art firework for the New Year band: eight spokes, a ring of small
// dots. Drawn in currentColor so it takes the band's own palette.
function firework(cls) {
  const spokes = Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 8 - Math.PI / 2;
    const x1 = (40 + Math.cos(a) * 12).toFixed(1);
    const y1 = (40 + Math.sin(a) * 12).toFixed(1);
    const x2 = (40 + Math.cos(a) * 34).toFixed(1);
    const y2 = (40 + Math.sin(a) * 34).toFixed(1);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }).join("");
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 12;
    return `<circle cx="${(40 + Math.cos(a) * 22).toFixed(1)}" cy="${(40 + Math.sin(a) * 22).toFixed(1)}" r="1.1"/>`;
  }).join("");
  return `<svg class="${cls}" viewBox="0 0 80 80" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">${spokes}</g><g fill="currentColor">${dots}</g></svg>`;
}

function spark(size, cls) {
  return `<svg class="${cls}" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path fill="currentColor" d="${SPARK_PATH}"/></svg>`;
}

// Three wrapped presents, drawn rather than pasted: crimson, gold and navy
// boxes with ribbon and bow. Decoration only, so it is hidden from readers.
function giftSet(cls) {
  return `<svg class="__CLS__" viewBox="0 0 140 86" role="img" aria-label="Three wrapped presents">
  <g>
    <ellipse cx="34" cy="79" rx="30" ry="4" fill="rgba(18,38,67,0.10)"/>
    <rect x="10" y="26" width="46" height="52" fill="#9B1C1C"/>
    <rect x="7" y="18" width="52" height="14" fill="#7F1717"/>
    <rect x="29" y="18" width="9" height="60" fill="#B08D57"/>
    <path d="M33 18c-6-9-16-9-16-2 0 5 7 6 16 2z" fill="#B08D57"/>
    <path d="M33 18c6-9 16-9 16-2 0 5-7 6-16 2z" fill="#B08D57"/>
  </g>
  <g>
    <ellipse cx="101" cy="80" rx="34" ry="4" fill="rgba(18,38,67,0.10)"/>
    <rect x="70" y="40" width="62" height="40" fill="#B08D57"/>
    <rect x="66" y="32" width="70" height="13" fill="#C9A063"/>
    <rect x="97" y="32" width="10" height="48" fill="#9B1C1C"/>
    <path d="M102 32c-7-9-17-8-17-1 0 5 8 6 17 1z" fill="#9B1C1C"/>
    <path d="M102 32c7-9 17-8 17-1 0 5-8 6-17 1z" fill="#9B1C1C"/>
  </g>
  <g>
    <ellipse cx="63" cy="74" rx="18" ry="3" fill="rgba(18,38,67,0.10)"/>
    <rect x="50" y="52" width="26" height="22" fill="#122643"/>
    <rect x="48" y="47" width="30" height="8" fill="#122643"/>
    <rect x="61" y="47" width="6" height="27" fill="#F7F2E6"/>
  </g>
</svg>`.replace("__CLS__", cls);
}

// Santa in one colour, for the foot of every page: hat, beard, coat, belt,
// mittens and boots, cut out of the panel behind him.
function santaMark(cls) {
  return `<svg class="__CLS__" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
  <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" stroke-width="2.2"/>
  <g fill="currentColor">
    <path d="M34 58c-2 16 6 30 16 30s18-14 16-30z"/>
    <circle cx="50" cy="58" r="13"/>
    <circle cx="37" cy="56" r="5"/>
    <rect x="22" y="36" width="56" height="8" rx="4"/>
    <path d="M28 38C28 20 42 10 58 12c12 2 18 12 18 26z"/>
    <circle cx="80" cy="19" r="6"/>
  </g>
</svg>`.replace("__CLS__", cls);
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

// The home page band, under the navigation and above the latest line: the
// photograph on the left, the greeting, the way into the season's page and the
// clock on the right. The masthead above it stays exactly as it always is, so
// the logo, the strapline and Submit Free PR keep their places and the news
// still leads the page.
export function seasonBand(S, now = new Date()) {
  if (seasonPhase(now) === "newyear") return seasonNewYearBand(S, now);
  const parts = seasonParts(now);
  const photo = SEASON.bandPhoto;
  return `<section class="np-season-band" data-season aria-labelledby="np-season-band-greet">
      <div class="np-wrap np-season-band-inner">
        <figure class="np-season-band-figure">
          <span class="np-season-shot"><canvas class="np-season-fx" data-season-fx aria-hidden="true"></canvas><img class="np-season-band-img" src="${S.escapeHtml(photo.srcSmall)}" srcset="${S.escapeHtml(photo.srcSmall)} 800w, ${S.escapeHtml(photo.src)} 1200w" sizes="(max-width: 900px) 92vw, 44vw" width="${photo.width}" height="${photo.height}" alt="${S.escapeHtml(photo.alt)}" loading="lazy" decoding="async"><span class="np-season-sheen" aria-hidden="true"></span></span>
          <figcaption class="image-credit">Photo: <a href="${S.escapeHtml(photo.creditUrl)}" rel="noopener">${S.escapeHtml(photo.credit)}</a>, ${S.escapeHtml(photo.licence)}</figcaption>
        </figure>
        <div class="np-season-band-copy">
          <p class="np-season-band-eyebrow">${spark(10, "np-season-spark np-season-spark--crimson")}<span>${SEASON.eyebrow}</span></p>
          <p class="np-season-band-greet" id="np-season-band-greet" data-season-greet="band">${S.escapeHtml(SEASON.heroGreeting)}</p>
          <div class="np-season-band-foot">
            <a class="np-season-band-link" href="${photo.pageHref || SEASON.yearBlock.photo.pageHref}">Christmas and New Year in Indian real estate</a>
            <p class="np-season-band-clock">
              <span class="np-season-band-clock-label" data-season-clock-label><span class="np-season-clock-year">${S.escapeHtml(yearOf())}</span> begins in</span>
              <span class="np-season-band-digits" data-season-clock aria-hidden="true">${parts
                .map(
                  (value, i) =>
                    `<span class="np-season-num" data-season-${UNITS[i]}>${S.escapeHtml(value)}</span><span class="np-season-unit">${UNITS[i][0]}</span>`
                )
                .join("")}</span>
            </p>
            ${giftSet("np-season-gifts")}
          </div>
        </div>
      </div>
    </section>`;
}

// From 1 January: the tree is gone, the photograph is gone, and what is left is
// type and one drawn firework. It has to read as the new year on its own.
export function seasonNewYearBand(S, now = new Date()) {
  const ny = SEASON.newYearBand;
  return `<section class="np-season-band np-season-band--ny" data-season aria-labelledby="np-season-band-greet">
      <div class="np-wrap np-season-band-inner">
        <div class="np-season-band-copy">
          <p class="np-season-band-eyebrow">${spark(10, "np-season-spark np-season-spark--crimson")}<span>${S.escapeHtml(ny.eyebrow)}</span></p>
          <p class="np-season-band-greet" id="np-season-band-greet" data-season-greet="band">${S.escapeHtml(ny.greeting)}</p>
          <p class="np-season-band-line">${S.escapeHtml(ny.line)}</p>
          <div class="np-season-band-foot">
            <a class="np-season-band-link" href="${SEASON.yearBlock.photo.pageHref}">${S.escapeHtml(ny.linkLabel)}</a>
          </div>
        </div>
        <div class="np-season-ny-figure">${firework("np-season-firework")}</div>
      </div>
    </section>`;
}

export function seasonYear(S, { reports = 0, releases = 0, cities = 0, now = new Date() } = {}) {
  // The block is built around the Christmas photograph, so it leaves with
  // Christmas; the New Year band and the footer panel carry January.
  if (seasonPhase(now) === "newyear") return "";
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
// The site-wide foot of every page: the greeting on the left, the New Year
// countdown as figures on the right. Typographic, no photograph, so the New
// Year side reads as its own thing rather than another Christmas picture.
export function seasonFooter(S, { reports = 0, releases = 0, cities = 0, now = new Date() } = {}) {
  const phase = seasonPhase(now);
  const parts = seasonParts(now);
  const figures = [
    { value: reports, label: "reports" },
    { value: releases, label: "releases" },
    { value: cities, label: "city hubs" }
  ].filter((f) => f.value > 0);
  return `<div class="np-season-foot" data-season>
      <div class="np-wrap np-season-foot-inner">
        <div class="np-season-foot-copy">
          <p class="np-season-foot-eyebrow">${spark(10, "np-season-spark np-season-spark--cream")}<span>${SEASON.eyebrow}</span></p>
          <p class="np-season-foot-greet" data-season-greet="foot">${S.escapeHtml(phase === "newyear" ? SEASON.newYearGreeting.foot : SEASON.greeting.full)}</p>
          ${figures.length ? `<p class="np-season-foot-figures">${figures
            .map((f) => `<span><strong>${f.value}</strong> ${S.escapeHtml(f.label)}</span>`)
            .join("")}<span class="np-season-foot-year">in ${SEASON.year}</span></p>` : ""}
          <p class="np-season-foot-links"><a href="${SEASON.yearBlock.photo.pageHref}">Christmas and New Year in Indian real estate</a><span aria-hidden="true">&middot;</span><a href="/news/">All news</a></p>
        </div>
        ${phase === "newyear" ? "" : santaMark("np-season-santa")}
        <div class="np-season-foot-clock">
          ${phase === "newyear" ? `<p class="np-season-foot-label np-season-ny-label">${S.escapeHtml(SEASON.newYearClockLabel)}</p>` : `${clockLabel(S, "np-season-foot-label")}
          ${tiles(S, parts, "np-season-tiles--foot")}`}
        </div>
      </div>
    </div>`;
}

export function seasonBar(S, now = new Date()) {
  const phase = seasonPhase(now);
  const parts = seasonParts(now);
  const source = phase === "newyear" ? SEASON.newYearGreeting : SEASON.greeting;
  const greetings = ["full", "short", "mini"]
    .filter((size) => source[size])
    .map((size) => [size, source[size]])
    .map(
      ([size, text]) =>
        `<span class="np-season-greet np-season-greet--${size}" data-season-greet="${size}">${S.escapeHtml(text)}</span>`
    )
    .join("");
  return `<div class="np-season-bar" data-season>
      <div class="np-wrap np-season-bar-inner">
        <p class="np-season-bar-note">${spark(12, "np-season-spark")}${greetings}</p>
        <div class="np-season-bar-clock">
          <a class="np-season-bar-link" href="${SEASON.yearBlock.photo.pageHref}">The season page</a>
          ${phase === "newyear" ? `<p class="np-season-bar-label np-season-ny-label">${S.escapeHtml(SEASON.newYearClockLabel)}</p>` : `${clockLabel(S, "np-season-bar-label")}
          ${tiles(S, parts, "np-season-tiles--bar")}`}
        </div>
      </div>
    </div>`;
}

// The season page's own countdown, at the size the year block uses.
export function seasonCountdown(S, now = new Date()) {
  const phase = seasonPhase(now);
  const parts = seasonParts(now);
  return `<div class="np-season-page-clock" data-season>
      <div class="np-season-page-clock-copy">
        ${phase === "newyear" ? `<p class="np-season-page-clock-label np-season-ny-label">${S.escapeHtml(SEASON.newYearClockLabel)}</p>` : clockLabel(S, "np-season-page-clock-label")}
        <p class="np-season-page-clock-note">${S.escapeHtml(SEASON.clockNote)}</p>
      </div>
      ${phase === "newyear" ? "" : tiles(S, parts, "np-season-tiles--page")}
    </div>`;
}

// A quiet mark at the end of an article: a hairline with a star in it and one
// line. It sits in the flow, so nothing about it animates the page around.
export function seasonArticleMark(S, now = new Date()) {
  const phase = seasonPhase(now);
  if (phase === "off") return "";
  return `<div class="np-season-end" data-season>
        <span class="np-season-end-rule" aria-hidden="true"></span>
        <p class="np-season-end-text">${S.escapeHtml(SEASON.articleMark[phase])}</p>
        <a class="np-season-end-link" href="${SEASON.yearBlock.photo.pageHref}">Christmas and New Year in Indian real estate</a>
      </div>`;
}

export function seasonNotFoundMark(S, now = new Date()) {
  const phase = seasonPhase(now);
  if (phase === "off") return "";
  return `<p class="np-season-end-text np-season-end-text--404" data-season>${spark(11, "np-season-spark")}<span>${S.escapeHtml(SEASON.notFoundMark[phase])}</span></p>`;
}

// A small gold mark in the top bar, on every page, pointing at the season page.
export function seasonNavMark(S, now = new Date()) {
  if (seasonPhase(now) === "off") return "";
  return `<a class="np-season-navmark" href="${SEASON.yearBlock.photo.pageHref}">${spark(9, "np-season-spark np-season-spark--cream")}<span>Christmas &amp; New Year ${SEASON_YEAR}</span></a>`;
}

export function seasonHeadTags() {
  return '<link rel="stylesheet" href="/assets/css/seasonal.css">';
}

export function seasonScriptTags() {
  const data = {
    newYearAt: SEASON.newYearAt,
    christmasEndsAt: SEASON.christmasEndsAt,
    endsAt: SEASON.endsAt,
    newYearGreeting: SEASON.newYearGreeting,
    newYearGreetingHero: SEASON.heroNewYearGreeting,
    newYearClockLabel: SEASON.newYearClockLabel,
    newYearYear: SEASON.newYearAt.slice(0, 4),
    phase: seasonPhase()
  };
  return `<script id="season-data" type="application/json">${JSON.stringify(data)}</script>
  <script defer src="/assets/js/seasonal.js"></script>`;
}
