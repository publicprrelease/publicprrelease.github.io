// The seasonal layer: the New Year, and the Christmas week behind it.
//
// Everything the season puts on the site lives in this file, plus
// src/assets/css/seasonal.css and src/assets/js/seasonal.js. Setting `enabled`
// to false removes all of it from the next build: no markup, no stylesheet
// link, no script tag, no data block. Letting `endsAt` pass does the same on
// its own, so the season cannot be left up by forgetting about it.
//
// Three phases, one layer:
//   christmas   18 to 28 December: the tree, the presents, the Santa mark
//   newyear     28 December to 1 January: type only, the countdown to 2027
//   after       1 to 8 January: the year has turned, the desk is back
//
// Times are Indian Standard Time, the desk's own clock, written with an offset
// so the build never has to guess a timezone.

export const SEASON = {
  // Switched off on 1 January 2027, the day after the season ended. The
  // band, the top-bar link, the stylesheet, the script and the season page
  // all come out of the build together. Its two addresses now redirect to
  // the home page from build.mjs. Set this back to true and restore the two
  // asset files from git history to bring the layer back.
  enabled: false,
  // Build-time window. Before startsAt and after endsAt nothing is rendered.
  startsAt: "2026-12-18T00:00:00+05:30",
  // Christmas comes down at midnight on Monday 28 December, the first working
  // day after the holiday weekend. The New Year treatment runs on its own from
  // there to 8 January, and then the layer goes entirely.
  christmasEndsAt: "2026-12-28T00:00:00+05:30",
  endsAt: "2027-01-08T00:00:00+05:30",
  // What the countdown counts to: midnight at the end of 31 December, IST.
  newYearAt: "2027-01-01T00:00:00+05:30",
  // The season's own page. One URL for the whole layer, so the New Year
  // treatment is not filed under Christmas.
  pageHref: "/new-year-2027/",
  pageLabel: "New Year 2027 in Indian real estate",
  // One line, three lengths: the bar has to stay on one row from 320px up.
  greeting: {
    full: "Merry Christmas, and a good new year from the desk",
    short: "Merry Christmas from the desk",
    mini: "Merry Christmas"
  },
  // 28 December to 1 January: the year has not turned yet, so the wish is for
  // the year coming, and the countdown still has something to count.
  newYearGreeting: {
    full: "A good new year from the NewsPRly desk",
    short: "A good new year from the desk",
    mini: "A good new year",
    foot: "A good new year from the NewsPRly desk"
  },
  // From 1 January: the year has turned and the desk says so.
  afterGreeting: {
    full: "Happy new year from the NewsPRly desk",
    short: "Happy new year from the desk",
    mini: "Happy new year",
    foot: "Happy new year from the NewsPRly desk"
  },
  heroGreeting: "Merry Christmas, and a good new year",
  heroNewYearGreeting: "A good new year from the NewsPRly desk",
  heroAfterGreeting: "Happy new year from the NewsPRly desk",
  eyebrow: "Christmas &amp; New Year 2026",
  newYearEyebrow: "New year 2027",
  afterEyebrow: "New year 2027",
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
      credit: "Rangan Datta Wiki / Wikimedia Commons",
      creditUrl: "https://commons.wikimedia.org/wiki/File:Christmas_decorations_at_the_lobby_of_ITC_Sonar_3.jpg",
      licence: "CC BY-SA 4.0",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
    }
  },
  // The band from 28 December: no photograph, no tree, no presents. Type, the
  // countdown and one drawn firework.
  runUpBand: {
    line: "The desk is filing through the last working days of the year: the orders, the launch prices and the city notes that carry into January.",
    linkLabel: "New Year 2027 in Indian real estate"
  },
  // The band from 1 January: the countdown has nothing left to count, so the
  // year itself is the line.
  newYearBand: {
    greeting: "Happy new year from the NewsPRly desk",
    line: "The desk is back on the wire. Reports, launches and city notes resume today.",
    linkLabel: "The year in Indian real estate"
  },
  // One quiet mark at the end of an article and on the 404, so the season is
  // not only a strip at the top of the page.
  articleMark: {
    christmas: "From the NewsPRly desk, a quiet Christmas and a good new year.",
    newyear: "From the NewsPRly desk, a good new year.",
    after: "From the NewsPRly desk, a happy new year."
  },
  notFoundMark: {
    christmas: "This page has gone quiet for the holidays.",
    newyear: "This page is away for the holidays. It will be back in January.",
    after: "This page is still away. It will be back shortly."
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

// "christmas" to 28 December, "newyear" to midnight on 1 January, "after" to
// 8 January, then "off".
export function seasonPhase(now = new Date()) {
  if (!SEASON.enabled) return "off";
  const t = now.getTime();
  if (t < Date.parse(SEASON.startsAt) || t >= Date.parse(SEASON.endsAt)) return "off";
  if (t < Date.parse(SEASON.christmasEndsAt)) return "christmas";
  return t < Date.parse(SEASON.newYearAt) ? "newyear" : "after";
}

export function seasonActive(now = new Date()) {
  return seasonPhase(now) !== "off";
}

// The class the layout puts on <body>, so the stylesheet can tell one phase
// from another. The script adds "season-newyear" at midnight on top of this.
export function seasonBodyClass(now = new Date()) {
  const phase = seasonPhase(now);
  return phase === "off" ? "" : `season-active season-${phase}`;
}

function eyebrowFor(phase) {
  if (phase === "christmas") return SEASON.eyebrow;
  if (phase === "newyear") return SEASON.newYearEyebrow;
  return SEASON.afterEyebrow;
}

function heroGreetingFor(phase) {
  if (phase === "christmas") return SEASON.heroGreeting;
  if (phase === "newyear") return SEASON.heroNewYearGreeting;
  return SEASON.heroAfterGreeting;
}

function barGreetingFor(phase) {
  if (phase === "christmas") return SEASON.greeting;
  if (phase === "newyear") return SEASON.newYearGreeting;
  return SEASON.afterGreeting;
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

// Three wrapped presents, drawn rather than pasted: a tall crimson box, a wide
// gold one and a small cream one in front, all standing on one baseline. Each
// carries a ribbon that crosses both faces and a bow with two loops and two
// tails, so the shape still reads when the set is only a hundred pixels wide.
// Decoration only, so it is hidden from readers. Christmas phase only.
function giftSet(cls) {
  return `<svg class="__CLS__" viewBox="0 0 200 132" aria-hidden="true" focusable="false">
  <ellipse cx="40" cy="128" rx="38" ry="4" fill="rgba(18,38,67,0.1)"/>
  <ellipse cx="147" cy="128" rx="46" ry="4" fill="rgba(18,38,67,0.1)"/>
  <ellipse cx="94" cy="128" rx="34" ry="3.5" fill="rgba(18,38,67,0.1)"/>

  <rect x="4" y="40" width="68" height="86" fill="#9B1C1C"/>
  <rect x="0" y="28" width="76" height="16" fill="#7F1717"/>
  <rect x="32" y="28" width="13" height="98" fill="#B08D57"/>
  <rect x="4" y="78" width="68" height="12" fill="#B08D57"/>
  <path d="M35.9,27.5 L26,43.7 L31.4,41.3 L37.7,29.9 Z" fill="#B08D57"/>
  <path d="M40.1,27.5 L50,43.7 L44.6,41.3 L38.3,29.9 Z" fill="#B08D57"/>
  <path d="M38,26 C33.5,12.2 24.8,11.8 23,18.2 C25.1,25.7 32.9,27.5 38,26 Z" fill="#B08D57"/>
  <path d="M38,26 C42.5,12.2 51.2,11.8 53,18.2 C50.9,25.7 43.1,27.5 38,26 Z" fill="#B08D57"/>
  <circle cx="38" cy="26" r="3.9" fill="#B08D57"/>

  <rect x="104" y="68" width="86" height="58" fill="#B08D57"/>
  <rect x="100" y="56" width="94" height="16" fill="#C9A063"/>
  <rect x="140" y="56" width="13" height="70" fill="#9B1C1C"/>
  <rect x="104" y="92" width="86" height="12" fill="#9B1C1C"/>
  <path d="M143.9,55.5 L134,71.7 L139.4,69.3 L145.7,57.9 Z" fill="#7F1717"/>
  <path d="M148.1,55.5 L158,71.7 L152.6,69.3 L146.3,57.9 Z" fill="#7F1717"/>
  <path d="M146,54 C141.5,40.2 132.8,39.8 131,46.2 C133.1,53.7 140.9,55.5 146,54 Z" fill="#9B1C1C"/>
  <path d="M146,54 C150.5,40.2 159.2,39.8 161,46.2 C158.9,53.7 151.1,55.5 146,54 Z" fill="#9B1C1C"/>
  <circle cx="146" cy="54" r="3.9" fill="#7F1717"/>

  <rect x="62" y="86" width="64" height="40" fill="#F7F2E6" stroke="#B08D57" stroke-width="2.5"/>
  <rect x="58" y="74" width="72" height="15" fill="#C9A063"/>
  <rect x="88" y="74" width="11" height="52" fill="#9B1C1C"/>
  <rect x="62" y="100" width="64" height="11" fill="#9B1C1C"/>
  <path d="M91.5,73.1 L84.2,85 L88.2,83.2 L92.8,74.9 Z" fill="#7F1717"/>
  <path d="M94.5,73.1 L101.8,85 L97.8,83.2 L93.2,74.9 Z" fill="#7F1717"/>
  <path d="M93,72 C89.7,61.9 83.3,61.5 82,66.3 C83.5,71.8 89.3,73.1 93,72 Z" fill="#9B1C1C"/>
  <path d="M93,72 C96.3,61.9 102.7,61.5 104,66.3 C102.5,71.8 96.7,73.1 93,72 Z" fill="#9B1C1C"/>
  <circle cx="93" cy="72" r="2.9" fill="#7F1717"/>
</svg>`.replace("__CLS__", cls);
}

// Santa in one colour for the foot of every page: a clear hat, a pom-pom that
// reads as a circle at the tip, and a beard with the moustache and the eyes cut
// clean out of it, so they show the panel behind him at any size. Christmas
// phase only.
function santaMark(cls) {
  return `<svg class="__CLS__" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
  <path d="M24,34 L46,34 L74,12 L64,7 Z" fill="currentColor"/>
  <circle cx="78" cy="12" r="10" fill="currentColor"/>
  <rect x="12" y="30" width="76" height="13" rx="5" fill="currentColor"/>
  <path fill-rule="evenodd" d="M19,41 h62 v13 c0,25 -14,42 -31,42 S19,79 19,54 Z M27,60 C33,53 44,53 50,59 C56,53 67,53 73,60 C67,71 57,71 50,64 C43,71 33,71 27,60 Z M37,49 m-3.5,0 a3.5,2.7 0 1,0 7,0 a3.5,2.7 0 1,0 -9.2,0 M63,49 m-3.5,0 a3.5,2.7 0 1,0 7,0 a3.5,2.7 0 1,0 -9.2,0" fill="currentColor"/>
  <path d="M50,48 c5,0 8,5 8,8 c0,4 -4,6 -8,6 c-4,0 -8,-2 -8,-6 c0,-3 3,-8 8,-8 Z" fill="currentColor"/>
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

// The home page band, under the navigation and above the latest line. In the
// Christmas phase: the photograph on the left, the greeting, the way into the
// season's page and the clock on the right. The masthead above it stays exactly
// as it always is, so the logo, the strapline and Submit Free PR keep their
// places and the news still leads the page.
export function seasonBand(S, now = new Date()) {
  const phase = seasonPhase(now);
  if (phase !== "christmas") return seasonNewYearBand(S, now);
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
            <a class="np-season-band-link" href="${SEASON.pageHref}">${S.escapeHtml(SEASON.pageLabel)}</a>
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

// From 28 December: the tree is gone, the photograph is gone, and what is left
// is type, one drawn firework and, until midnight on 31 December, the clock.
// After the year turns the clock has nothing to count and is left out.
export function seasonNewYearBand(S, now = new Date()) {
  const phase = seasonPhase(now);
  const parts = seasonParts(now);
  const ny = SEASON.newYearBand;
  const runUp = SEASON.runUpBand;
  const greeting = heroGreetingFor(phase);
  const line = phase === "newyear" ? runUp.line : ny.line;
  const linkLabel = phase === "newyear" ? runUp.linkLabel : ny.linkLabel;
  return `<section class="np-season-band np-season-band--ny" data-season aria-labelledby="np-season-band-greet">
      <div class="np-wrap np-season-band-inner">
        <div class="np-season-band-copy">
          <p class="np-season-band-eyebrow">${spark(10, "np-season-spark np-season-spark--crimson")}<span>${eyebrowFor(phase)}</span></p>
          <p class="np-season-band-greet" id="np-season-band-greet" data-season-greet="band">${S.escapeHtml(greeting)}</p>
          <p class="np-season-band-line">${S.escapeHtml(line)}</p>
          <div class="np-season-band-foot">
            <a class="np-season-band-link" href="${SEASON.pageHref}">${S.escapeHtml(linkLabel)}</a>
            ${
              phase === "newyear"
                ? `<p class="np-season-band-clock np-season-band-clock--ny">
              <span class="np-season-band-clock-label" data-season-clock-label><span class="np-season-clock-year">${S.escapeHtml(yearOf())}</span> begins in</span>
              <span class="np-season-band-digits" data-season-clock aria-hidden="true">${parts
                .map(
                  (value, i) =>
                    `<span class="np-season-num" data-season-${UNITS[i]}>${S.escapeHtml(value)}</span><span class="np-season-unit">${UNITS[i][0]}</span>`
                )
                .join("")}</span>
            </p>`
                : ""
            }
          </div>
        </div>
        <div class="np-season-ny-figure">${firework("np-season-firework")}</div>
      </div>
    </section>`;
}

export function seasonYear(S, { reports = 0, releases = 0, cities = 0, now = new Date() } = {}) {
  // The block is built around the Christmas photograph, so it leaves with
  // Christmas; the New Year band and the footer panel carry January.
  if (seasonPhase(now) !== "christmas") return "";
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
        <a class="np-season-photo-link" href="${SEASON.pageHref}">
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
        <p class="np-season-year-links"><a class="np-season-year-more" href="${SEASON.pageHref}">${S.escapeHtml(SEASON.pageLabel)}</a><span aria-hidden="true">&middot;</span>${SEASON.yearBlock.links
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

// The site-wide foot of every page: the greeting on the left, the countdown as
// figures on the right until the year turns, and after that the year itself.
// Typographic, no photograph.
export function seasonFooter(S, { reports = 0, releases = 0, cities = 0, now = new Date() } = {}) {
  const phase = seasonPhase(now);
  const parts = seasonParts(now);
  const figures = [
    { value: reports, label: "reports" },
    { value: releases, label: "releases" },
    { value: cities, label: "city hubs" }
  ].filter((f) => f.value > 0);
  const greet =
    phase === "christmas"
      ? SEASON.greeting.full
      : phase === "newyear"
        ? SEASON.newYearGreeting.foot
        : SEASON.afterGreeting.foot;
  return `<div class="np-season-foot" data-season>
      <div class="np-wrap np-season-foot-inner">
        <div class="np-season-foot-copy">
          <p class="np-season-foot-eyebrow">${spark(10, "np-season-spark np-season-spark--cream")}<span>${eyebrowFor(phase)}</span></p>
          <p class="np-season-foot-greet" data-season-greet="foot">${S.escapeHtml(greet)}</p>
          ${figures.length ? `<p class="np-season-foot-figures">${figures
            .map((f) => `<span><strong>${f.value}</strong> ${S.escapeHtml(f.label)}</span>`)
            .join("")}<span class="np-season-foot-year">in ${SEASON.year}</span></p>` : ""}
          <p class="np-season-foot-links"><a href="${SEASON.pageHref}">${S.escapeHtml(SEASON.pageLabel)}</a><span aria-hidden="true">&middot;</span><a href="/from-the-desk/">A note from the desk</a><span aria-hidden="true">&middot;</span><a href="/news/">All news</a></p>
        </div>
        ${phase === "christmas" ? santaMark("np-season-santa") : ""}
        <div class="np-season-foot-clock">
          ${
            phase === "after"
              ? `<p class="np-season-foot-label np-season-ny-label">${S.escapeHtml(SEASON.newYearClockLabel)}</p>`
              : `${clockLabel(S, "np-season-foot-label")}
          ${tiles(S, parts, "np-season-tiles--foot")}`
          }
        </div>
      </div>
    </div>`;
}

// Every other page: the same greeting and clock, kept to a bar so the story
// still starts where it did.
export function seasonBar(S, now = new Date()) {
  const phase = seasonPhase(now);
  const parts = seasonParts(now);
  const source = barGreetingFor(phase);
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
          <a class="np-season-bar-link" href="${SEASON.pageHref}">New year 2027</a>
          ${
            phase === "after"
              ? `<p class="np-season-bar-label np-season-ny-label">${S.escapeHtml(SEASON.newYearClockLabel)}</p>`
              : `${clockLabel(S, "np-season-bar-label")}
          ${tiles(S, parts, "np-season-tiles--bar")}`
          }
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
        ${
          phase === "after"
            ? `<p class="np-season-page-clock-label np-season-ny-label">${S.escapeHtml(SEASON.newYearClockLabel)}</p>`
            : clockLabel(S, "np-season-page-clock-label")
        }
        <p class="np-season-page-clock-note">${S.escapeHtml(SEASON.clockNote)}</p>
      </div>
      ${phase === "after" ? "" : tiles(S, parts, "np-season-tiles--page")}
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
        <a class="np-season-end-link" href="${SEASON.pageHref}">${S.escapeHtml(SEASON.pageLabel)}</a>
      </div>`;
}

export function seasonNotFoundMark(S, now = new Date()) {
  const phase = seasonPhase(now);
  if (phase === "off") return "";
  return `<p class="np-season-end-text np-season-end-text--404" data-season>${spark(11, "np-season-spark")}<span>${S.escapeHtml(SEASON.notFoundMark[phase])}</span></p>`;
}

// A small gold mark in the top bar, on every page, pointing at the season page.
export function seasonNavMark(S, now = new Date()) {
  const phase = seasonPhase(now);
  if (phase === "off") return "";
  const label = phase === "christmas" ? `Christmas &amp; New Year ${SEASON_YEAR}` : "New Year 2027";
  return `<a class="np-season-navmark" href="${SEASON.pageHref}">${spark(9, "np-season-spark np-season-spark--cream")}<span>${label}</span></a>`;
}

export function seasonHeadTags() {
  return '<link rel="stylesheet" href="/assets/css/seasonal.css">';
}

export function seasonScriptTags(now = new Date()) {
  const data = {
    newYearAt: SEASON.newYearAt,
    endsAt: SEASON.endsAt,
    newYearGreeting: SEASON.afterGreeting,
    newYearGreetingHero: SEASON.heroAfterGreeting,
    newYearClockLabel: SEASON.newYearClockLabel,
    newYearYear: SEASON.newYearAt.slice(0, 4),
    phase: seasonPhase(now)
  };
  return `<script id="season-data" type="application/json">${JSON.stringify(data)}</script>
  <script defer src="/assets/js/seasonal.js"></script>`;
}
