// The season's own page: /christmas-and-new-year/
//
// A real page, not a band: its own URL, its own hero photograph, and sections
// that hold up on a property news site. Every market claim here points at a
// story already published on this site, or at a named source given with the
// claim. Counts come from the build, so the figures cannot drift from the
// archive they describe.
//
// Like the rest of the seasonal layer it only exists while `seasonActive()` is
// true: build.mjs does not write the page once the window closes.

import { SEASON, seasonCountdown } from "./seasonal.mjs";
import { deskSlides } from "../src/content/desk-note.mjs";

const story = (slug, label) => ({ href: `/news/${slug}/`, label });

// Every story named below, by the desk's own slug.
export const SEASON_STORIES = {
  funnel: story("lead-to-booking-1-1-5-per-cent-developers-count-site-visits", "Lead to booking runs at 1-1.5%, and developers are counting site visits instead"),
  october: story("sales-by-value-up-7-in-october-while-new-launches-fall-24", "Sales by value rise 7% in October while new launches fall 24%"),
  bungalows: story("max-estates-sells-out-first-phase-of-the-bungalows", "Max Estates sells all 131 homes in the first phase of The Bungalows for Rs 2,319 crore"),
  heroHomes: story("hero-homes-sells-700-flats-in-mohali-and-greater-noida", "Hero Homes sells more than 700 flats in Mohali and Greater Noida for Rs 1,400 crore"),
  blubay: story("ora-land-sells-out-blubay-phase-1-in-karjat", "ORA Land sells out BluBay phase 1 in Karjat with Rs 145 crore of plot sales"),
  stock: story("housing-stock-on-sale-rises-to-8-7-lakh-units-across-six-cities", "Housing stock on sale rises to 8.7 lakh units across six cities"),
  signatureLaunches: story("signature-global-12000-crore-gurugram-launches-by-march", "Signature Global plans Rs 12,000 crore of Gurugram launches by March"),
  signatureLand: story("signature-global-wins-190-acres-in-west-delhi", "Signature Global wins 190 acres in west Delhi with a Rs 1,284 crore bid"),
  birla: story("birla-estates-central-noida-sector-43-5300-crore", "Birla Estates enters Central Noida with a Rs 5,300 crore Sector 43 project"),
  businessParks: story("noida-three-business-parks-sector-32-62-master-developers", "Noida invites master developers for three business parks across 24 hectares"),
  logistics: story("greater-noida-finalises-developer-for-174-acre-logistics-park", "Greater Noida finalises developer for 174-acre logistics park in Kappa-2"),
  fireSafety: story("haryana-fire-safety-checks-buildings-above-15-metres-gurugram-faridabad", "Haryana orders fire-safety checks on every building above 15 metres in Gurugram and Faridabad"),
  kamathipura: story("kamathipura-redevelopment-moves-to-consent-stage", "Kamathipura redevelopment moves to consent stage with February 2027 construction target"),
  bengaluruRera: story("35-bengaluru-projects-registered-with-k-rera-in-november", "35 Bengaluru projects registered with K-RERA in November, holding 4,650 homes"),
  bengaluruUnsold: story("bengaluru-unsold-flats-up-21-per-cent-as-launches-outrun-sales", "Bengaluru unsold flats up 21% as launches outrun sales"),
  repo: story("what-the-50-bps-repo-hike-means-for-a-home-loan-emi", "What the 50 bps repo hike means for a home loan EMI"),
  upRera: story("up-rera-homebuyer-dues-condition-for-new-project-approvals", "UP RERA makes clearing homebuyer dues a condition for the next approval"),
  telangana: story("telangana-reat-statewide-watch-pre-launch-sales", "Telangana tribunal orders a statewide watch on pre-launch sales")
};

const CHRISTMAS_INDIA_SOURCE = {
  label: "Wikipedia, Observance of Christmas by country: India",
  href: "https://en.wikipedia.org/wiki/Observance_of_Christmas_by_country#India"
};

const CITIES = [
  { name: "Gurgaon", slug: "gurgaon" },
  { name: "Noida", slug: "noida" },
  { name: "Delhi NCR", slug: "delhi-ncr" },
  { name: "Mumbai", slug: "mumbai" },
  { name: "Bengaluru", slug: "bengaluru" }
];

function link(S, item) {
  return `<a href="${S.escapeHtml(item.href)}">${S.escapeHtml(item.label)}</a>`;
}

function cite(S, items) {
  return `<div class="np-season-cite">
    <p class="np-season-cite-head">Filed on this site</p>
    <ul>${items.map((i) => `<li>${link(S, i)}</li>`).join("")}</ul>
  </div>`;
}

function photoCredit(S, photo) {
  return `Photo: <a href="${S.escapeHtml(photo.creditUrl)}" target="_blank" rel="noopener">${S.escapeHtml(photo.credit)}</a>, <a href="${S.escapeHtml(photo.licenceUrl)}" target="_blank" rel="noopener">${S.escapeHtml(photo.licence)}</a>`;
}

export function seasonPageMeta() {
  return {
    path: "/christmas-and-new-year/",
    out: "christmas-and-new-year/index.html",
    title: "Christmas and New Year in Indian real estate",
    description:
      "What the festive week does to Indian property: launches, site visits, the year in figures, and 2027 in Gurgaon, Noida, Delhi NCR, Mumbai and Bengaluru.",
    ogImage: SEASON.yearBlock.photo.srcWide
  };
}

export function seasonPageBody(S, { reports = 0, releases = 0, cities = CITIES.length, sections = 0, now = new Date() } = {}) {
  const p = SEASON.yearBlock.photo;
  const st = SEASON_STORIES;
  return `<div class="np-wrap np-season-page">
  <header class="np-season-page-head">
    <p class="np-kicker">${SEASON.eyebrow}</p>
    <h1 class="np-season-page-title">Christmas and New Year 2026 in Indian real estate</h1>
    <p class="np-season-page-dek">The holiday week, what the season does to launches and site visits, the desk&rsquo;s year in figures, and what the five cities we cover are carrying into 2027.</p>
    <figure class="np-season-page-hero">
      <img src="${S.escapeHtml(p.srcWide)}" srcset="${S.escapeHtml(p.srcWideSmall)} 800w, ${S.escapeHtml(p.srcWide)} 1600w" sizes="(max-width: 900px) 100vw, 1100px" width="${p.widthWide}" height="${p.heightWide}" alt="${S.escapeHtml(p.altWide)}" fetchpriority="high" decoding="async">
      <figcaption class="image-credit">${photoCredit(S, p)}</figcaption>
    </figure>
    ${seasonCountdown(S, now)}
  </header>

  <div class="np-season-page-grid">
    <article class="np-season-page-main">
      <section>
        <h2>The dates</h2>
        <ul class="np-season-dates">
          <li><strong>Christmas Day</strong><span>Friday, 25 December 2026</span></li>
          <li><strong>The working week</strong><span>Monday 28 to Thursday 31 December</span></li>
          <li><strong>New Year&rsquo;s Day</strong><span>Friday, 1 January 2027</span></li>
        </ul>
        <p>Both dates land on a Friday this year, so the season runs as two long weekends with four working days between them. Christmas Day is a public holiday across India, and the days around it are when a year&rsquo;s last site visits, registrations and handovers crowd into a short window.</p>
        <p>Everything the desk has put up for the season comes down on 2 January 2027, this page included.</p>
      </section>

      <section>
        <h2>What the festive season does to launches and site visits</h2>
        <p>The funnel into a booking is thin at the best of times. Six developer marketing heads told exchange4media that 70-80% of raw digital leads can fall away before a site visit, that no-shows run at 30-40%, and that lead to booking runs at 1-1.5%, even as digital spend grows 20-30% a year.</p>
        <p>Fresh supply slowed while value held. Nuvama Research found sales value in the top seven cities up 7% year on year in October, with new launches down nearly a quarter.</p>
        <p>What moved was what was priced and timed right. Max Estates sold all 131 homes in the first phase of The Bungalows in Sector 59, Gurugram, for Rs 2,319 crore, from a development that will hold 243 residences worth about Rs 4,000 crore. Hero Homes sold more than 700 flats across Mohali and Greater Noida for Rs 1,400 crore, out of 1,248 units. ORA Land sold out the first phase of BluBay in Karjat, 150 plots for Rs 145 crore.</p>
        <p>Against that, the stock on the market keeps growing: NoBroker&rsquo;s 2026 report counts 8.7 lakh homes available across six cities, up from 7.5 lakh in 2025, with resale at 63% of what is on offer. A festive sell-out and a buyer&rsquo;s market are running in the same quarter, and which one a project meets depends on its price and its paperwork.</p>
        ${cite(S, [st.funnel, st.october, st.bungalows, st.heroHomes, st.blubay, st.stock])}
      </section>

      <section>
        <h2>The desk&rsquo;s year in figures</h2>
        <p>Everything on this page can be counted from the archive it sits in. Since January, the desk has filed ${reports} reports and published ${releases} client releases, across ${cities} city hubs and ${sections} sections, from RERA orders and launch prices to the rate decisions that set what a home loan costs.</p>
        <p>None of it is a forecast. The figures below the countdown on the home page are read from the same archive at build time, so the two cannot disagree.</p>
        <p>The desk has also written a short note for the end of the year, on what it read for you and why. <a href="/from-the-desk/">A note from the desk, at the end of 2026</a>.</p>
        ${deskSlides(S.escapeHtml, { size: "compact", heading: "Christmas 2026 at the desk" })}
        ${cite(S, [
          { href: "/news/", label: `All ${reports} reports` },
          { href: "/press-releases/", label: `All ${releases} press releases` },
          { href: "/from-the-desk/", label: "A note from the desk" }
        ])}
      </section>

      <section>
        <h2>The year ahead in the five cities</h2>
        <h3>Gurgaon</h3>
        <p>Signature Global says three luxury projects in the March quarter will carry it to a Rs 10,000 crore pre-sales target for the year, after Rs 3,800 crore in the first half, with Rs 12,000 crore of launches planned by March. It has also won 190 acres in west Delhi with a Rs 1,284 crore bid, more than ten times the reserve price, and puts the development value at Rs 20,000-22,000 crore.</p>
        ${cite(S, [st.signatureLaunches, st.signatureLand])}
        <h3>Noida</h3>
        <p>Birla Estates entered Central Noida with a Rs 5,300 crore project in Sector 43: about 2.2 million sq ft of 3 and 4 BHK homes on 10.17 acres with Shipra Group, a kilometre from Golf Course metro. The authority has separately invited master developers for three business parks across 24 hectares in Sectors 32 and 62, on 45-year concessions, with at least half the built area reserved for Grade A offices, GCCs, and AI and robotics firms.</p>
        ${cite(S, [st.birla, st.businessParks])}
        <h3>Delhi NCR</h3>
        <p>Greater Noida has finalised DP World Multimodal Logistics for a 174-acre logistics park in Kappa-2, expecting nearly 5,000 jobs and completion in seven years. The year closes with a safety test for the region&rsquo;s high-rises: Haryana has given inspectors 15 days and the power to seal buildings above 15 metres in Gurugram and Faridabad, after fire department data showed 622 of Gurugram&rsquo;s 2,184 high-rises without a fire NOC.</p>
        ${cite(S, [st.logistics, st.fireSafety])}
        <h3>Mumbai</h3>
        <p>MHADA has opened a project office, a consent registration centre and a sample flat for the Kamathipura cluster scheme, which covers more than 1,200 buildings, with construction targeted for February 2027. It is the clearest test yet of whether consent-based redevelopment can move at scale in the island city.</p>
        ${cite(S, [st.kamathipura])}
        <h3>Bengaluru</h3>
        <p>35 projects registered with K-RERA in November, holding 4,650 homes, down from 51 registrations in October, with one Brigade project in Bengaluru East accounting for nearly two in five of the month&rsquo;s homes. Knight Frank&rsquo;s September-quarter data shows the pressure behind that: 18,393 launches against 15,172 sales, unsold flats up 21%, and a clearance time of 5.5 quarters.</p>
        ${cite(S, [st.bengaluruRera, st.bengaluruUnsold])}
      </section>

      <section>
        <h2>Rates and rules to carry into 2027</h2>
        <p>The RBI raised the repo rate to 6% on 4 December. On a 20-year loan, the EMI rises by roughly Rs 31 a month for every lakh borrowed if the full increase is passed on. Two regulators moved the same month: UP RERA now makes clearing homebuyer dues a condition for a promoter&rsquo;s next project approval, and Telangana&rsquo;s appellate tribunal has told TG RERA to watch pre-launch sales across the state and act on its own.</p>
        ${cite(S, [st.repo, st.upRera, st.telangana])}
      </section>

      <section>
        <h2>Christmas in India</h2>
        <p>Christmas is a public holiday in India, though Christians are about 2.3% of the population, and millions of others keep the day as a secular one. Christian households put up cribs and trees and hang lit stars outside; Catholics attend Midnight Mass; sweets and cakes go round to neighbours. In north and north-west India the day is Bada Din, the big day.</p>
        <p>For property the day matters less than the week around it. It is the last stretch before the year closes, when a developer&rsquo;s launches and a buyer&rsquo;s site visits get counted, and when the numbers in the section above are made.</p>
        <p class="np-season-source">Source: <a href="${S.escapeHtml(CHRISTMAS_INDIA_SOURCE.href)}" target="_blank" rel="noopener">${S.escapeHtml(CHRISTMAS_INDIA_SOURCE.label)}</a></p>
      </section>

      <section>
        <h2>What comes down, and when</h2>
        <p>The greeting in the masthead, the countdown and this page are one layer, kept in one place in the code. On 2 January 2027 the whole lot comes down in a single change, and the news goes back to being the first thing on every page. Until then, the countdown above runs to midnight on 31 December, Indian Standard Time.</p>
      </section>
    </article>

    <aside class="np-season-page-aside">
      <div class="np-season-page-figures">
        <p class="np-season-page-figures-head">The year on this site</p>
        <ul class="np-season-figures np-season-figures--stack">
          <li><strong>${reports}</strong><span>reports filed</span></li>
          <li><strong>${releases}</strong><span>client releases</span></li>
          <li><strong>${cities}</strong><span>city hubs</span></li>
          <li><strong>${sections}</strong><span>sections</span></li>
        </ul>
        <p class="np-season-page-figures-note">Counted from the archive on ${S.escapeHtml(now.toISOString().slice(0, 10))}.</p>
      </div>
      <nav class="np-season-page-nav" aria-label="Sections of this site">
        <p class="np-season-page-nav-head">Where to go next</p>
        <ul>
          <li><a href="/news/">All news</a></li>
          <li><a href="/press-releases/">Press releases</a></li>
          ${CITIES.map((c) => `<li><a href="/category/${c.slug}/">${c.name} hub</a></li>`).join("\n          ")}
          <li><a href="/submit/">Submit a press release</a></li>
        </ul>
      </nav>
    </aside>
  </div>
</div>`;
}
