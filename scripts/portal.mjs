// NewsPRly portal: articles, authors, sections and the news homepage.
//
// The site is a static build. News articles live in content/articles/ (one JSON
// file each), authors in content/authors/, and the section list in
// content/categories.json. When Supabase is configured, published rows in the
// `articles` table are merged in the same way releases already are, so the
// admin desk can write news without touching the repository.
import fs from "node:fs";
import path from "node:path";
import { seasonActive, seasonYear, seasonArticleMark, SEASON_YEAR } from "./seasonal.mjs";

// Small inline arrow used after links. Drawn as SVG rather than the → glyph,
// which collapses into a dash at the small sizes the site uses.
export const ARROW = '<svg class="arrow" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.6 8h10.2M8.7 4.1 12.6 8l-3.9 3.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ARROW_BACK = '<svg class="arrow arrow-back" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M13.4 8H3.2M7.3 4.1 3.4 8l3.9 3.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function readJsonFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      try {
        return { ...JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), __file: f };
      } catch (err) {
        throw new Error(`content file ${path.join(dir, f)} is not valid JSON: ${err.message}`);
      }
    });
}

export function loadPortalContent(contentDir) {
  const categoriesPath = path.join(contentDir, "categories.json");
  const categories = fs.existsSync(categoriesPath)
    ? JSON.parse(fs.readFileSync(categoriesPath, "utf8"))
    : { sections: [], cities: [] };
  const authors = readJsonFiles(path.join(contentDir, "authors")).sort((a, b) => a.name.localeCompare(b.name));
  const articles = readJsonFiles(path.join(contentDir, "articles"));
  const creditsPath = path.join(contentDir, "image-credits.json");
  const credits = fs.existsSync(creditsPath) ? JSON.parse(fs.readFileSync(creditsPath, "utf8")) : {};
  return { categories, authors, articles, credits };
}

export function articleUrl(a) {
  return `/news/${encodeURIComponent(a.slug)}/`;
}
export function authorUrl(slug) {
  return `/author/${encodeURIComponent(slug)}/`;
}
export function categoryUrl(slug) {
  return `/category/${encodeURIComponent(slug)}/`;
}
// Four releases were indexed at /releases/<slug>/ before the wire moved to
// /press-release/ on 11 December 2026. Google still ranks those URLs (the
// market-value ranking sat at position 8 with 84 impressions in the 28 days to
// 26 December), so they keep the path they were indexed at and the newer path
// redirects to them instead.
export const LEGACY_RELEASE_SLUGS = new Set([
  "listed-developers-india-market-value-ranking",
  "blubay-project-overview",
  "blubay-about-karjat",
  "max-estate-360"
]);

// Stories and releases that mention RERA get a link to the regulator page for
// their city, or to the RERA index when the state is not one of the three we
// cover. Nothing is added to a page that does not mention it.
const RERA_STATE_PAGES = { gurgaon: "haryana-rera", noida: "up-rera", mumbai: "maharera" };
const RERA_STATE_NAMES = { maharera: "MahaRERA", "haryana-rera": "HARERA", "up-rera": "UP-RERA" };

export function reraLinkHtml({ city = "", text = "" } = {}) {
  const blob = String(text || "").toLowerCase();
  if (!/\brera\b|maharera|harera/.test(blob)) return "";
  let slug = RERA_STATE_PAGES[city] || "";
  if (!slug) {
    if (/maharera/.test(blob)) slug = "maharera";
    else if (/harera|haryana/.test(blob)) slug = "haryana-rera";
    else if (/up-rera|uttar pradesh/.test(blob)) slug = "up-rera";
  }
  const href = slug ? `/rera/${slug}/` : "/rera/";
  const label = slug ? `check a ${RERA_STATE_NAMES[slug]} registration` : "how to check a registration";
  return `<p class="np-meta area-link-row">RERA: <a href="${href}">${label}</a> &middot; <a href="/rera/">all three regulators</a></p>`;
}

export function releasePath(r) {
  const slug = String((r && r.slug) || "");
  return LEGACY_RELEASE_SLUGS.has(slug)
    ? `/releases/${encodeURIComponent(slug)}/`
    : `/press-release/${encodeURIComponent(slug)}/`;
}

export function releaseUrl(r) {
  return releasePath(r);
}

export function readingTime(html, S) {
  const words = S.stripHtml(String(html || "")).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export function createPortal(ctx) {
  const { cfg, S, content, areaBlock, areas = [] } = ctx;
  const sections = content.categories.sections || [];
  const cities = content.categories.cities || [];
  const authors = content.authors || [];
  const sectionBySlug = new Map(sections.map((s) => [s.slug, s]));
  const cityBySlug = new Map(cities.map((c) => [c.slug, c]));
  const authorBySlug = new Map(authors.map((a) => [a.slug, a]));

  // The publisher's own clients and projects. Editorial weight on the home page
  // follows this list: the lead story, the side column and Editor's picks open
  // with these, then fall back to the newest work. It changes nothing about how
  // a story is written or labelled.
  const priorityBrands = (() => {
    const raw = (ctx.priorityBrands || []).map((b) => String(b || "").trim().toLowerCase()).filter(Boolean);
    const terms = new Set();
    for (const brand of raw) {
      terms.add(brand);
      // "BluBay by ORA Land" is also written as plain "BluBay" in a headline.
      const short = brand.split(" by ")[0].trim();
      if (short.length > 3) terms.add(short);
    }
    return [...terms];
  })();

  const brandScore = (a) => {
    if (!priorityBrands.length) return 0;
    const title = String(a.title || "").toLowerCase();
    const dek = String(a.dek || "").toLowerCase();
    const body = String(a.body || "").toLowerCase();
    let score = 0;
    for (const brand of priorityBrands) {
      if (title.includes(brand)) score += 6;
      if (dek.includes(brand)) score += 3;
      score += Math.min(body.split(brand).length - 1, 5);
    }
    return score;
  };

  const isBrandStory = (a) => {
    const head = `${String(a.title || "")} ${String(a.dek || "")}`.toLowerCase();
    return priorityBrands.some((brand) => head.includes(brand));
  };

  const rankBrandFirst = (list) =>
    [...list].sort((x, y) => {
      const byBrand = brandScore(y) - brandScore(x);
      if (byBrand !== 0) return byBrand;
      return new Date(y.published_at || 0) - new Date(x.published_at || 0);
    });

  // Lead, side column and picks, weighted towards the publisher's own projects.
  function homeFeatureSet() {
    const usable = ctx.articles.filter((a) => !a.is_sample);
    const brandStories = rankBrandFirst(usable.filter((a) => isBrandStory(a)));
    const brandSlugs = new Set(brandStories.map((a) => a.slug));
    const rest = usable.filter((a) => !brandSlugs.has(a.slug));
    const lead = brandStories[0] || usable.find((a) => a.is_featured) || usable[0] || null;
    const side = [...brandStories.slice(1, 4), ...rest.slice(0, 1)]
      .filter(Boolean)
      .filter((a) => !lead || a.slug !== lead.slug)
      .slice(0, 4);
    return { lead, side, brandStories, rest };
  }

  function creditHtml(text, url) {
    if (!text) return "";
    return url
      ? `<a href="${S.escapeHtml(url)}" target="_blank" rel="noopener">${S.escapeHtml(text)}</a>`
      : S.escapeHtml(text);
  }

  function categoryLabel(slug) {
    return (sectionBySlug.get(slug) || cityBySlug.get(slug) || { name: slug }).name;
  }

  // Breaking flag for list rows: the same flag as the story page, smaller.
  function breakingFlag(a) {
    return a && a.is_breaking ? '<span class="np-flag-breaking">Breaking</span>' : "";
  }

  // An article may name one client URL that is rendered without rel="nofollow",
  // so a paid placement the publisher has agreed to can carry a followed link.
  // Everything else keeps the sitewide nofollow sponsored policy.
  function articleBodyHtml(a) {
    const html = S.sanitizeRichHtml(a.body, { allowDofollow: false, primaryLinkAlreadyGranted: false, editorialSources: true, siteUrl: cfg.SITE_URL });
    // A story may carry one followed client link (dofollow_url) or several
    // (dofollow_urls). Each named URL loses its nofollow; every other link,
    // sources included, keeps it.
    const targets = [];
    const single = String(a.dofollow_url || "").trim();
    if (single) targets.push(single);
    if (Array.isArray(a.dofollow_urls)) {
      for (const item of a.dofollow_urls) {
        const url = String(item || "").trim();
        if (url) targets.push(url);
      }
    }
    let out = html;
    for (const target of targets) {
      const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp('(<a href="' + escaped + '"[^>]*?)rel="[^"]*"', "gi");
      out = out.replace(re, '$1rel="noopener"');
    }
    return out;
  }

  function articleCard(a, headingTag = "h3") {
    const author = authorBySlug.get(a.author) || authors[0] || { name: "NewsPRly Desk", slug: "newsprly-desk" };
    const img = a.image_url && S.isSafeAssetOrHttpUrl(a.image_url);
    return `<article class="card release-card" data-article-slug="${S.escapeHtml(a.slug)}">
  ${img ? `<a class="release-card-img" href="${articleUrl(a)}"><img src="${S.escapeHtml(a.image_url)}" alt="${S.escapeHtml(a.image_alt || a.title)}" loading="lazy" width="800" height="420"></a>` : ""}
  <div class="release-card-body">
    <div class="badge-row">
      ${a.is_breaking ? '<span class="badge badge-breaking">Breaking</span>' : ""}
      <a class="badge badge-cat" href="${categoryUrl(a.category)}">${S.escapeHtml(categoryLabel(a.category))}</a>
      ${a.is_sample ? '<span class="badge badge-sample">Sample</span>' : ""}
      ${a.is_sponsored ? '<span class="badge badge-sponsored">Sponsored</span>' : ""}
    </div>
    <${headingTag} class="release-card-title"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></${headingTag}>
    <p class="release-summary-clamp">${S.escapeHtml(a.dek)}</p>
    <div class="release-meta">
      <span>${S.escapeHtml(author.name)}</span>
      <time datetime="${S.escapeHtml(a.published_at)}">${S.escapeHtml(S.formatDate(a.published_at))}</time>
    </div>
  </div>
</article>`;
  }

  function articleRow(a, index = null) {
    const img = a.image_url && S.isSafeAssetOrHttpUrl(a.image_url);
    return `<article class="news-row">
  ${index !== null ? `<span class="trending-rank" aria-hidden="true">${index}</span>` : ""}
  <div class="news-row-text">
    <p class="kicker"><a href="${categoryUrl(a.category)}">${S.escapeHtml(categoryLabel(a.category))}</a>${a.is_sample ? '<span class="kicker-sep">&middot;</span><span class="kicker-label">Sample</span>' : ""}</p>
    <h3 class="news-row-title"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></h3>
    <p class="news-row-meta">${S.escapeHtml((authorBySlug.get(a.author) || {}).name || "")} &middot; <time datetime="${S.escapeHtml(a.published_at)}">${S.escapeHtml(S.formatDate(a.published_at))}</time></p>
  </div>
  ${img ? `<a class="news-row-img" href="${articleUrl(a)}"><img src="${S.escapeHtml(a.image_url)}" alt="${S.escapeHtml(a.image_alt || a.title)}" loading="lazy" width="160" height="104"></a>` : ""}
</article>`;
  }

  function releaseRow(r) {
    return `<article class="news-row">
  <div class="news-row-text">
    <p class="kicker"><span class="kicker-label pr-label">Press Release</span><span class="kicker-sep">&middot;</span>${S.escapeHtml(r.company)}</p>
    <h3 class="news-row-title"><a href="${releaseUrl(r)}">${S.escapeHtml(r.title)}</a></h3>
    <p class="news-row-meta"><time datetime="${S.escapeHtml(r.published_at || r.submitted_at)}">${S.escapeHtml(S.formatDate(r.published_at || r.submitted_at))}</time></p>
  </div>
</article>`;
  }

  function newsletterBlock() {
    const configured = Boolean(cfg.NEWSLETTER_ENDPOINT);
    return `<div class="card sidebar-card newsletter-card">
    <h2>Morning property brief</h2>
    <p class="sidebar-note">One email each weekday with the market, policy and city stories that moved. No sponsor copy.</p>
    ${
      configured
        ? `<form class="newsletter-form" action="${S.escapeHtml(cfg.NEWSLETTER_ENDPOINT)}" method="post">
      <label class="sr-only" for="newsletter-email">Email address</label>
      <input id="newsletter-email" name="email" type="email" required placeholder="you@example.com">
      <button class="btn btn-navy btn-sm" type="submit">Subscribe</button>
    </form>`
        : `<p class="sidebar-note" style="margin-bottom:0;"><a href="/contact/">Email the desk</a> to be added to the list.</p>`
    }
  </div>`;
  }

  function sidebar(ctx2 = {}) {
    const promo = ctx.pickPromo(ctx.activePromos, "sidebar_card");
    const topCities = cities.slice(0, 5);
    return `<aside class="sidebar" aria-label="Sidebar">
  <div class="card sidebar-card submit-cta">
    <h2>Submit a press release</h2>
    <p class="sidebar-note">Free distribution to readers, journalists and search. Every submission is read by an editor before it publishes.</p>
    <a class="btn btn-accent btn-sm" href="/submit/">Submit free PR</a>
  </div>
  ${newsletterBlock()}
  <div data-promo-slot="sidebar_card" class="sponsored-slot">
    ${promo ? ctx.renderPromoBlock(promo, "sidebar_card") : ""}
  </div>
  <div class="card sidebar-card">
    <h2>City guides</h2>
    <ul class="cat-list">
      ${topCities.map((c) => `<li><a href="${categoryUrl(c.slug)}"><span>${S.escapeHtml(c.name)}</span><span>${ARROW}</span></a></li>`).join("\n      ")}
    </ul>
  </div>
  <div class="card sidebar-card">
    <h2>Sections</h2>
    <ul class="cat-list">
      ${sections.filter((s) => s.type !== "releases").map((s) => `<li><a href="${categoryUrl(s.slug)}"><span>${S.escapeHtml(s.name)}</span><span>${(ctx.articleCounts[s.slug] || 0) || ""}</span></a></li>`).join("\n      ")}
      <li><a href="/press-releases/"><span>Press Releases</span><span>${ctx.releases.length}</span></a></li>
    </ul>
  </div>
</aside>`;
  }

  function heroBlock() {
    const { lead: featured, side } = homeFeatureSet();
    if (!featured) {
      return `<section class="portal-hero portal-hero-empty"><div class="hero-lead"><p class="kicker">Market News</p><h2 class="hero-title">No news articles published yet</h2><p class="hero-dek">The desk is preparing the first reports. Press releases are already live.</p><a class="btn btn-navy btn-sm" href="/press-releases/">Read the press releases</a></div></section>`;
    }
    const img = featured.image_url && S.isSafeAssetOrHttpUrl(featured.image_url);
    return `<section class="portal-hero" aria-label="Top stories">
  <article class="hero-lead">
    ${img ? `<a class="hero-lead-img" href="${articleUrl(featured)}"><img src="${S.escapeHtml(featured.image_url)}" alt="${S.escapeHtml(featured.image_alt || featured.title)}" width="800" height="450" fetchpriority="high"></a>` : ""}
    <p class="kicker"><a href="${categoryUrl(featured.category)}">${S.escapeHtml(categoryLabel(featured.category))}</a>${featured.is_sample ? '<span class="kicker-sep">&middot;</span><span class="kicker-label">Sample</span>' : ""}</p>
    <h1 class="hero-title"><a href="${articleUrl(featured)}">${S.escapeHtml(featured.title)}</a></h1>
    <p class="hero-dek">${S.escapeHtml(featured.dek)}</p>
    <p class="byline-line">${S.escapeHtml((authorBySlug.get(featured.author) || {}).name || "")} &middot; <time datetime="${S.escapeHtml(featured.published_at)}">${S.escapeHtml(S.formatDate(featured.published_at))}</time> &middot; ${readingTime(featured.body, S)} min read</p>
  </article>
  <div class="hero-side">
    ${side
      .map(
        (a) => `<article class="hero-side-item">
      ${a.image_url && S.isSafeAssetOrHttpUrl(a.image_url) ? `<a class="hero-side-thumb" href="${articleUrl(a)}" tabindex="-1" aria-hidden="true"><img src="${S.escapeHtml(a.image_url)}" alt="" loading="lazy" width="160" height="107"></a>` : ""}
      <div class="hero-side-text">
        <p class="kicker"><a href="${categoryUrl(a.category)}">${S.escapeHtml(categoryLabel(a.category))}</a></p>
        <h3 class="hero-side-title"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></h3>
        <p class="hero-side-meta"><time datetime="${S.escapeHtml(a.published_at)}">${S.escapeHtml(S.formatDate(a.published_at))}</time></p>
      </div>
    </article>`
      )
      .join("\n    ")}
  </div>
</section>`;
  }

  function headlineRow(a) {
    return `<article class="headline-row">
      <a class="headline-cat" href="${categoryUrl(a.category)}">${S.escapeHtml(categoryLabel(a.category))}</a>
      <h3 class="headline-row-title"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></h3>
      <time class="headline-row-date" datetime="${S.escapeHtml(a.published_at)}">${S.escapeHtml(S.formatDate(a.published_at))}</time>
    </article>`;
  }

  // "18 Dec 2026, 11:15 IST", the one timestamp format the design system allows.
  function fmtStamp(iso) {
    // A bare date means only the day is established: print no time rather than invent one.
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) {
      const dp = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).formatToParts(new Date(`${iso}T00:00:00+05:30`));
      const gp = (t) => (dp.find((x) => x.type === t) || {}).value || "";
      return `${gp("day")} ${gp("month")} ${gp("year")}`;
    }
    const d = new Date(iso || Date.now());
    if (Number.isNaN(d.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      hour12: false, timeZone: "Asia/Kolkata"
    }).formatToParts(d);
    const get = (t) => (parts.find((x) => x.type === t) || {}).value || "";
    return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")} IST`;
  }

  function dispatchRow(a) {
    const img = a.image_url && S.isSafeAssetOrHttpUrl(a.image_url);
    return `<li class="np-dispatch">
      <div>
        ${breakingFlag(a)}<a class="np-kicker" href="${categoryUrl(a.category)}">${S.escapeHtml(categoryLabel(a.category))}</a>
        <p class="np-meta">${S.escapeHtml(fmtStamp(a.published_at))}</p>
      </div>
      <div class="np-dispatch-body">
        <h3 class="np-dispatch-title"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></h3>
        <p class="np-dispatch-dek">${S.escapeHtml(a.dek || "")}</p>
        ${""}
      </div>
    </li>`;
  }

  function renderHomePage() {
    const { articles, releases } = ctx;
    const bySection = (slug) => articles.filter((a) => a.category === slug);
    const { lead, side, brandStories, rest } = homeFeatureSet();
    const heroSlugs = new Set([lead, ...side].filter(Boolean).map((a) => a.slug));
    const latest = articles.filter((a) => !heroSlugs.has(a.slug)).slice(0, 8);
    const launches = bySection("project-launches").slice(0, 3);
    // Editor's picks open with the publisher's own projects, then the rest of
    // the desk's choices, so the page still reads as a newsroom.
    const pickBrand = brandStories.filter((a) => !heroSlugs.has(a.slug)).slice(0, 3);
    const pickRest = (articles.filter((a) => a.is_trending && !heroSlugs.has(a.slug)).length
      ? articles.filter((a) => a.is_trending && !heroSlugs.has(a.slug))
      : rest.filter((a) => !heroSlugs.has(a.slug))
    ).filter((a) => !pickBrand.some((b) => b.slug === a.slug));
    const editorsPicks = [...pickBrand, ...pickRest].slice(0, 5);
    const latestReleases = releases.slice(0, 5);
    const todayLabel = new Intl.DateTimeFormat("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Kolkata"
    }).format(new Date());

    const cityColumns = cities
      .map((c) => {
        const items = articles.filter((a) => a.category === c.slug).slice(0, 2);
        return `<div class="city-col">
      <h3 class="city-col-head"><a href="${categoryUrl(c.slug)}">${S.escapeHtml(c.name)}</a></h3>
      ${items.length ? items.map((a) => `<p class="city-col-item"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></p>`).join("\n      ") : `<p class="city-col-item muted">No reports filed yet.</p>`}
    </div>`;
      })
      .join("\n    ");

    const brief = articles.filter((a) => !heroSlugs.has(a.slug)).slice(0, 3);
    const stampOf = (a) => fmtStamp(a.published_at);
    const leadArticle = articles.find((a) => lead && a.slug === lead.slug) || articles[0];
    const leadImg = leadArticle && leadArticle.image_url && S.isSafeAssetOrHttpUrl(leadArticle.image_url) ? leadArticle.image_url : "";
    const dispatchItems = articles
      .filter((a) => a.slug !== leadArticle.slug)
      .slice(0, 6);
    const cityRows = cities
      .map((c) => {
        const latest = articles.filter((a) => a.category === c.slug)[0];
        return `<tr>
        <td><a href="${categoryUrl(c.slug)}"><strong>${S.escapeHtml(c.name)}</strong></a></td>
        <td>${latest ? `<a href="${articleUrl(latest)}">${S.escapeHtml(latest.title)}</a>` : '<span class="np-meta">No report filed yet</span>'}</td>
        <td class="num">${latest ? S.escapeHtml(fmtStamp(latest.published_at)) : ""}</td>
      </tr>`;
      })
      .join("\n      ");
    const watchFor = (re) =>
      articles
        .filter((a) => re.test(`${a.title} ${(a.tags || []).join(" ")}`))
        .slice(0, 3)
        .map((a) => `<li><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a> <span class="np-meta">${S.escapeHtml(S.formatDate(a.published_at))}</span></li>`)
        .join("\n        ");
    const watchMax = watchFor(/max estates|max towers|max square|max one|estate 1\d\d|the bungalows/i);
    const watchOra = watchFor(/ora land|blubay|karjat/i);
    const prItems = releases.slice(0, 3)
      .map((r) => `<li class="np-dispatch">
      <div>
        <span class="np-kicker">Press Release</span>
        <p class="np-meta">${S.escapeHtml(fmtStamp(r.published_at || r.submitted_at))}</p>
      </div>
      <div class="np-dispatch-body">
        <h3 class="np-dispatch-title"><a href="${releaseUrl(r)}">${S.escapeHtml(r.title)}</a></h3>
        <p class="np-dispatch-dek">Issuer: ${S.escapeHtml(r.company || "the issuing organisation")}</p>
      </div>
    </li>`)
      .join("\n    ");

    // The season band is a module of its own and disappears with the layer.
    const seasonBlock = seasonActive()
      ? seasonYear(S, {
          reports: articles.filter((a) => String(a.published_at || "").startsWith(String(SEASON_YEAR))).length,
          releases: releases.filter((r) => String(r.published_at || r.submitted_at || "").startsWith(String(SEASON_YEAR))).length,
          cities: cities.length
        })
      : "";

    const body = `<div class="np-wrap">
  <section class="np-lead" aria-label="Lead story">
    <div>
      ${breakingFlag(leadArticle)}<a class="np-kicker" href="${categoryUrl(leadArticle.category)}">${S.escapeHtml(categoryLabel(leadArticle.category))}</a>
      <p class="np-meta">${S.escapeHtml(stampOf(leadArticle))}</p>
      <h1 class="np-lead-title"><a href="${articleUrl(leadArticle)}">${S.escapeHtml(leadArticle.title)}</a></h1>
      <p class="np-lead-dek">${S.escapeHtml(leadArticle.dek || "")}</p>
    </div>
    ${leadImg
      ? `<figure class="np-lead-figure">
      <img src="${S.escapeHtml(leadImg)}" alt="${S.escapeHtml(leadArticle.image_alt || leadArticle.title)}" width="760" height="428" fetchpriority="high">
    </figure>`
      : ""}
  </section>
  <hr class="np-rule np-rule--major" style="margin-top:24px;">

  <div class="np-module-head"><h2>Latest Dispatches</h2><span class="np-meta">Updated ${S.escapeHtml(stampOf(articles[0]))}</span></div>
  <ul class="np-dispatches">
    ${dispatchItems.map(dispatchRow).join("\n    ")}
  </ul>
  ${seasonBlock}

  <div class="np-module-head"><h2>City Hubs</h2><a class="np-module-link" href="${categoryUrl("city-guides")}">All city hubs ${ARROW}</a></div>
  <table class="np-index">
    <thead><tr><th scope="col">City</th><th scope="col">Latest report</th><th scope="col" class="num">Filed</th></tr></thead>
    <tbody>
      ${cityRows}
    </tbody>
  </table>

  ${
    areas.length
      ? `<div class="np-module-head"><h2>Area Guides</h2><a class="np-module-link" href="/areas/">All ${areas.length} areas ${ARROW}</a></div>
  <p class="np-meta" style="margin:0 0 10px;">One page per locality: the asking rate with the period it covers, the launches a named source reports, and what to check before you buy.</p>
  <table class="np-index">
    <thead><tr><th scope="col">City</th><th scope="col">Area guides</th></tr></thead>
    <tbody>${(() => {
      const byCity = new Map();
      for (const a of areas) {
        const list = byCity.get(a.city) || [];
        list.push(a);
        byCity.set(a.city, list);
      }
      return cities
        .filter((c) => byCity.has(c.slug))
        .map((c) => {
          const list = byCity.get(c.slug).slice().sort((x, y) => String(x.name).localeCompare(String(y.name)));
          return `<tr><td><a href="${categoryUrl(c.slug)}">${S.escapeHtml(c.name)}</a></td><td>${list
            .map((a) => `<a href="/area/${a.slug}/">${S.escapeHtml(a.name)}</a>`)
            .join(", ")}</td></tr>`;
        })
        .join("\n      ");
    })()}</tbody>
  </table>`
      : ""
  }

  <div class="np-module-head"><h2>RERA registrations</h2><a class="np-module-link" href="/rera/">How to verify a registration ${ARROW}</a></div>
  <p class="np-meta" style="margin:0 0 10px;">A project has to be registered with its state regulator before it can be advertised. How to check a number at the source, and the registrations we can trace to a release:</p>
  <p class="np-meta" style="margin:0 0 1.25rem;"><a href="/rera/maharera/">MahaRERA</a> (Maharashtra) &middot; <a href="/rera/haryana-rera/">HARERA</a> (Haryana) &middot; <a href="/rera/up-rera/">UP-RERA</a> (Uttar Pradesh)</p>

  <div class="np-module-head"><h2>Developer Watch</h2><span class="np-meta">Reporting on developers we cover, not advertising</span></div>
  <div class="np-watch-grid">
    <div class="np-watch-item">
      <h3 class="np-watch-name">Max Estates</h3>
      <ul class="np-watch-list">${watchMax || '<li class="np-meta">No reports filed yet.</li>'}</ul>
    </div>
    <div class="np-watch-item">
      <h3 class="np-watch-name">ORA Land</h3>
      <ul class="np-watch-list">${watchOra || '<li class="np-meta">No reports filed yet.</li>'}</ul>
    </div>
  </div>

  <div class="np-module-head"><h2>Press Releases</h2><a class="np-module-link" href="/press-releases/">All ${releases.length} releases ${ARROW}</a></div>
  <ul class="np-dispatches">
    ${prItems}
  </ul>
  <p class="np-meta" style="margin:12px 0 0;">Client releases are published as filed and labelled PRESS RELEASE. <a href="/submit/">Submit one free</a>.</p>

  <div class="np-module-head"><h2>Newsletter</h2></div>
  <p class="np-meta" style="margin:8px 0 24px;">One email each weekday with the market, policy and city stories that moved. No sponsor copy. Email the desk to be added to the list.</p>
</div>`;

    const crumbs = [{ name: "Home", path: "/" }];
    const orgJsonLd = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: cfg.SITE_NAME,
      alternateName: "NewsPRly",
      url: cfg.SITE_URL,
      description: cfg.SITE_TAGLINE,
      logo: { "@type": "ImageObject", url: `${cfg.SITE_URL}/assets/img/logo-512.png`, width: 512, height: 512 },
      ...(cfg.CONTACT_EMAIL ? { email: cfg.CONTACT_EMAIL } : {}),
      ...(cfg.OFFICE_ADDRESS
        ? { address: { "@type": "PostalAddress", streetAddress: cfg.OFFICE_ADDRESS } }
        : {})
    };
    const webSiteJsonLd = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: cfg.SITE_NAME,
      url: cfg.SITE_URL,
      potentialAction: {
        "@type": "SearchAction",
        target: `${cfg.SITE_URL}/?q={search_term_string}`,
        "query-input": "required name=search_term_string"
      }
    };

    // The homepage carries the queries it actually ranks for: in the 28 days to
    // 26 December it sat at positions 5 to 20 for free-press-release and
    // public-release searches, and at 5.1 overall. The title leads with that
    // intent; the description keeps the newsroom and the city coverage, so the
    // page still says what the site is. The publisher's name stays in the
    // Organization node: a brand is an identity, not a page title.
    const homeTitle = "Free press release submission, editor reviewed";
    const homeDescription = "Free press release submission, read by an editor before it publishes. Property news and city guides for Indian real estate, across eight city hubs.";
    const webPageJsonLd = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: homeTitle,
      description: homeDescription,
      url: `${cfg.SITE_URL}/`,
      isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL },
      about: { "@type": "Organization", name: cfg.SITE_NAME, url: cfg.SITE_URL }
    };

    return ctx.renderLayout({
      cfg,
      title: homeTitle,
      description: homeDescription,
      canonicalPath: "/",
      pageAttr: "home",
      navActive: "home",
      jsonLdBlocks: [orgJsonLd, webSiteJsonLd, webPageJsonLd, ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
      exitPromo: ctx.pickPromo(ctx.activePromos, "exit_intent"),
      popupPromo: ctx.pickPromo(ctx.activePromos, "exit_intent") || ctx.pickPromo(ctx.activePromos, "sidebar_card"),
      bodyHtml: body
    });
  }

  function renderArticlePage(a) {
    const author = authorBySlug.get(a.author) || authors[0] || { name: "NewsPRly Desk", slug: "newsprly-desk", role: "Editorial Desk", bio: "" };
    const isPress = false;
    const catSlug = a.category;
    const catName = categoryLabel(catSlug);
    const crumbs = [
      { name: "Home", path: "/" },
      { name: catName, path: categoryUrl(catSlug) },
      { name: a.title, path: articleUrl(a) }
    ];
    const img = a.image_url && S.isSafeAssetOrHttpUrl(a.image_url);
    const published = a.published_at;
    const modified = a.updated_at || published;
    const related = ctx.articles
      .filter((o) => o.slug !== a.slug)
      .map((o) => ({ o, score: (o.category === a.category ? 2 : 0) + (o.tags || []).filter((t) => (a.tags || []).includes(t)).length }))
      .filter((x) => x.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, 3)
      .map((x) => x.o);
    // The locality this story is filed from: the area named in its tags, or the
    // areas in its city. Only areas that exist on the wire are linked.
    const tagSet = new Set((a.tags || []).map((t) => String(t).toLowerCase()));
    const namedAnywhere = (areas || []).filter((x) => tagSet.has(String(x.name || "").toLowerCase()));
    const cityAreas = (areas || []).filter((x) => x.city === a.category);
    const areaPicks = (namedAnywhere.length ? namedAnywhere : cityAreas).slice(0, 3);
    const areaLinks = areaPicks.length
      ? `<p class="np-meta area-link-row">Locality guide${areaPicks.length > 1 ? "s" : ""}: ${areaPicks
          .map((x) => `<a href="/area/${x.slug}/">${S.escapeHtml(x.name)}</a>`)
          .join(" &middot; ")} &middot; <a href="/areas/">All areas we cover</a></p>`
      : "";
    const canonicalUrl = ctx.toAbsoluteUrl(cfg.SITE_URL, articleUrl(a));
    const encodedUrl = encodeURIComponent(canonicalUrl);
    const encodedTitle = encodeURIComponent(a.title);

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: a.title,
      description: a.dek,
      datePublished: published,
      dateModified: modified,
      articleSection: catName,
      keywords: (a.tags || []).join(", "),
      image: a.image_url ? [ctx.toAbsoluteUrl(cfg.SITE_URL, a.image_url)] : [`${cfg.SITE_URL}/assets/img/og-default.png`],
      author: {
        "@type": "Person",
        name: author.name,
        url: ctx.toAbsoluteUrl(cfg.SITE_URL, authorUrl(author.slug))
      },
      publisher: {
        "@type": "Organization",
        name: cfg.SITE_NAME,
        url: cfg.SITE_URL,
        logo: { "@type": "ImageObject", url: `${cfg.SITE_URL}/assets/img/logo-512.png`, width: 512, height: 512 }
      },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
      isAccessibleForFree: true
    };

    // Breaking flag: shown only on a story flagged is_breaking. The band carries the
    // time of the latest update and, when the desk supplies one, a line saying what
    // changed. Clearing is_breaking removes it from the page and every card.
    const breakingAt = a.breaking_updated_at || modified;
    const breakingBand = a.is_breaking
      ? `<div class="breaking-band" role="status" aria-label="Breaking news">
        <span class="breaking-flag">Breaking</span>
        <div class="breaking-body">
          ${a.breaking_note ? `<p class="breaking-note">${S.escapeHtml(a.breaking_note)}</p>` : ""}
          <p class="breaking-time">${a.breaking_updated_at ? "Updated" : "Posted"} <time datetime="${S.escapeHtml(breakingAt)}">${S.escapeHtml(fmtStamp(breakingAt))}</time></p>
        </div>
      </div>`
      : "";

    const sampleBanner = a.is_sample
      ? `<div class="sample-banner" role="note"><strong>Sample article.</strong> This is placeholder copy supplied with the redesign, not a report. Replace it before the site is announced.</div>`
      : "";

    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="release-layout">
  <div>
    ${sampleBanner}
    <article class="card article-card">
      ${breakingBand}
      <header class="article-header">
        <a class="np-kicker" href="${categoryUrl(catSlug)}">${S.escapeHtml(catName)}</a>
        ${a.is_sponsored ? '<span class="np-meta"> &middot; Sponsored</span>' : ""}
        <h1 class="page-title article-title np-article-title">${S.escapeHtml(a.title)}</h1>
        <p class="article-deck">${S.escapeHtml(a.dek)}</p>
        <p class="np-byline">By <a href="${authorUrl(author.slug)}">${S.escapeHtml(author.name)}</a>${/desk/i.test(author.name) ? "" : ` &middot; ${S.escapeHtml(cfg.SITE_NAME)} Desk`}</p>
        <p class="np-meta"><time datetime="${S.escapeHtml(published)}">${S.escapeHtml(fmtStamp(published))}</time>${fmtStamp(modified) !== fmtStamp(published) ? ` &middot; Updated <time datetime="${S.escapeHtml(modified)}">${S.escapeHtml(fmtStamp(modified))}</time>` : ""} &middot; ${readingTime(a.body, S)} min read</p>
      </header>
      ${img ? `<figure class="article-hero"><img src="${S.escapeHtml(a.image_url)}" alt="${S.escapeHtml(a.image_alt || a.title)}" width="1200" height="630" fetchpriority="high">${a.image_credit_under_picture && a.image_credit ? `<figcaption class="image-credit">${a.image_caption ? S.escapeHtml(a.image_caption) + " " : ""}${creditHtml(a.image_credit, a.image_credit_url)}</figcaption>` : ""}</figure>` : ""}
      <div data-promo-slot="in_article" hidden></div>
      <div id="release-article-body" class="article-body">${articleBodyHtml(a)}</div>
      ${(a.tags || []).length ? `<div class="tag-row" aria-label="Topics">${a.tags.map((t) => `<a class="tag-pill" href="/tag/${encodeURIComponent(S.slugify(t))}/">${S.escapeHtml(t)}</a>`).join("")}</div>` : ""}
      ${areaLinks}
      ${reraLinkHtml({ city: a.category, text: `${a.title} ${a.dek || ""} ${(a.tags || []).join(" ")}` })}
      <div class="share-bar" aria-label="Share this article">
        <span class="share-label">Share:</span>
        <button id="share-copy-btn" type="button" class="btn btn-outline btn-sm">Copy link</button>
        <a class="btn btn-outline btn-sm" href="https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}" target="_blank" rel="noopener noreferrer">X</a>
        <a class="btn btn-outline btn-sm" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a class="btn btn-outline btn-sm" href="https://wa.me/?text=${encodedTitle}%20${encodedUrl}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a class="btn btn-outline btn-sm" href="mailto:?subject=${encodedTitle}&body=${encodedUrl}">Email</a>
      </div>
      <section class="info-box author-box" aria-label="About the author">
        <div class="author-box-inner">
          ${author.photo ? `<img class="author-avatar author-avatar-lg" src="${S.escapeHtml(author.photo)}" alt="${S.escapeHtml(author.name)}" width="64" height="64" loading="lazy">` : ""}
          <div>
            <h2>${S.escapeHtml(author.name)}</h2>
            <p>${S.escapeHtml(author.bio || "")}</p>
            <p class="author-links">
              <a href="${authorUrl(author.slug)}">More from ${S.escapeHtml(author.name)}</a>
              ${author.linkedin ? ` &middot; <a href="${S.escapeHtml(author.linkedin)}" target="_blank" rel="noopener">LinkedIn</a>` : ""}
              <span> &middot; <a href="/editorial-policy/">Editorial policy</a></span>
            </p>
          </div>
        </div>
      </section>
    </article>
    <div data-promo-slot="footer_strip">
      ${(() => { const p = ctx.pickPromo(ctx.activePromos, "footer_strip"); return p ? ctx.renderPromoBlock(p, "footer_strip") : ""; })()}
    </div>
    ${
      related.length
        ? `<section class="section-block" style="margin-top:2rem;">
      <div class="section-head"><h2>Related</h2><a href="${categoryUrl(catSlug)}">More in ${S.escapeHtml(catName)} ${ARROW}</a></div>
      <div class="cards-grid related-feed">${related.map((o) => articleCard(o, "h3")).join("\n")}</div>
    </section>`
        : ""
    }
  </div>
  ${sidebar()}
</div>`;

    return ctx.renderLayout({
      cfg,
      title: a.seo_title || a.title,
      description: a.seo_description || a.dek,
      canonicalPath: articleUrl(a),
      ogType: "article",
      ogImage: a.image_url || "/assets/img/og-default.png",
      robots: a.is_sample ? "noindex, follow" : "index, follow",
      categoryAttr: catName,
      jsonLdBlocks: [jsonLd, ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
      exitPromo: ctx.pickPromo(ctx.activePromos, "exit_intent", { category: catName }),
      bodyHtml: body
    });
  }

  function renderAuthorPage(author) {
    const mine = ctx.articles.filter((a) => a.author === author.slug);
    const crumbs = [
      { name: "Home", path: "/" },
      { name: "Authors", path: "/authors/" },
      { name: author.name, path: authorUrl(author.slug) }
    ];
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Person",
      name: author.name,
      url: ctx.toAbsoluteUrl(cfg.SITE_URL, authorUrl(author.slug)),
      jobTitle: author.role || "Reporter",
      description: author.bio || "",
      ...(author.photo ? { image: ctx.toAbsoluteUrl(cfg.SITE_URL, author.photo) } : {}),
      ...(author.linkedin ? { sameAs: [author.linkedin] } : {}),
      worksFor: { "@type": "Organization", name: cfg.SITE_NAME, url: cfg.SITE_URL }
    };
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    <header class="author-header card">
      ${author.photo ? `<img class="author-avatar author-avatar-xl" src="${S.escapeHtml(author.photo)}" alt="${S.escapeHtml(author.name)}" width="96" height="96">` : ""}
      <div>
        <h1 class="page-title">${S.escapeHtml(author.name)}</h1>
        <p class="author-role-line">${S.escapeHtml(author.role || "Reporter")}, ${S.escapeHtml(cfg.SITE_NAME)}</p>
        <p>${S.escapeHtml(author.bio || "")}</p>
        ${author.linkedin ? `<p><a href="${S.escapeHtml(author.linkedin)}" target="_blank" rel="noopener">LinkedIn profile ${ARROW}</a></p>` : ""}
        <p class="muted">${mine.length} article${mine.length === 1 ? "" : "s"} published</p>
      </div>
    </header>
    <section class="section-block" style="margin-top:1.5rem;">
      <div class="section-head"><h2>Articles</h2></div>
      <div class="cards-grid">${mine.length ? mine.map((a) => articleCard(a, "h3")).join("\n") : '<div class="card prose-card"><p>No articles from this byline yet.</p></div>'}</div>
    </section>
  </div>
  ${sidebar()}
</div>`;
    return ctx.renderLayout({
      cfg,
      title: author.name,
      description: `${author.name} writes for ${cfg.SITE_NAME}. ${author.bio || ""}`.trim(),
      canonicalPath: authorUrl(author.slug),
      jsonLdBlocks: [jsonLd, ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
      bodyHtml: body
    });
  }

  function collectionJsonLd({ path, name, description, items }) {
    return {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name,
      description,
      url: cfg.SITE_URL + path,
      isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" },
      publisher: { "@type": "Organization", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: items.length,
        itemListElement: items.slice(0, 25).map((a, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: cfg.SITE_URL + articleUrl(a),
          name: a.title
        }))
      }
    };
  }

  // Section and index pages get a real page title at display size, not a 12px
  // uppercase label. The kicker carries the section name, the H1 is the page.
  function pageHead(kicker, title, meta) {
    return `<div class="np-pagehead">
    ${kicker ? `<a class="np-kicker" href="/categories/">${S.escapeHtml(kicker)}</a>` : ""}
    <h1 class="np-page-title">${S.escapeHtml(title)}</h1>
    ${meta ? `<p class="np-meta">${S.escapeHtml(meta)}</p>` : ""}
  </div>
  <hr class="np-rule np-rule--major" style="margin:0 0 16px;">`;
  }

  function renderCategoryPage(cat) {
    const isCity = Boolean(cityBySlug.get(cat.slug));
    const isHub = cat.type === "hub";
    const isReleases = cat.type === "releases";
    const crumbs = [
      { name: "Home", path: "/" },
      { name: "Sections", path: "/categories/" },
      { name: cat.name, path: categoryUrl(cat.slug) }
    ];
    const items = isReleases ? [] : ctx.articles.filter((a) => a.category === cat.slug);
    const rels = isReleases ? ctx.releases : ctx.releases.filter((r) => S.slugify(r.category) === cat.slug);

    let main = "";
    if (isHub) {
      main = `<div class="cat-grid">${cities
        .map((c) => `<a class="cat-tile" href="${categoryUrl(c.slug)}"><strong>${S.escapeHtml(c.name)}</strong><span>${ctx.articles.filter((a) => a.category === c.slug).length || ""}</span></a>`)
        .join("")}</div>
      <div class="cards-grid" style="margin-top:1.5rem;">${items.map((a) => articleCard(a, "h3")).join("\n")}</div>`;
    } else if (isReleases) {
      main = `<div class="news-list">${rels.slice(0, 40).map((r) => releaseRow(r)).join("\n") || "<p>No releases yet.</p>"}</div>
      <p class="section-foot"><a class="btn btn-accent btn-sm" href="/submit/">Submit a press release</a></p>`;
    } else {
      main = `<ul class="np-dispatches">${items.length ? items.map((a) => `<li class="np-dispatch">
        <div>
          ${breakingFlag(a)}<a class="np-kicker" href="${categoryUrl(a.category)}">${S.escapeHtml(categoryLabel(a.category))}</a>
          <p class="np-meta">${S.escapeHtml(fmtStamp(a.published_at))}</p>
        </div>
        <div class="np-dispatch-body">
          <h2 class="np-dispatch-title"><a href="${articleUrl(a)}">${S.escapeHtml(a.title)}</a></h2>
          <p class="np-dispatch-dek">${S.escapeHtml(a.dek || "")}</p>
        </div>
      </li>`).join("\n") : '<li class="np-dispatch"><p class="np-meta">No reports filed in this section yet. <a href="/press-releases/">Read the press releases</a>.</p></li>'}</ul>
      ${rels.length ? `<section class="section-block"><div class="section-head"><h2>Press releases</h2><a href="/press-releases/">All releases ${ARROW}</a></div><div class="news-list">${rels.slice(0, 5).map((r) => releaseRow(r)).join("\n")}</div></section>` : ""}`;
    }

    const switchCity = isCity
      ? `<div class="np-switchcity">
      <span class="np-meta">Switch city:</span>
      ${cities.map((c) => `<a class="np-switchcity-link${c.slug === cat.slug ? " is-current" : ""}" href="${categoryUrl(c.slug)}"${c.slug === cat.slug ? ' aria-current="page"' : ""}>${S.escapeHtml(c.name)}</a>`).join("")}
    </div>`
      : "";
    const hero = cat.image && S.isSafeAssetOrHttpUrl(cat.image)
      ? `<figure class="section-hero"><img src="${S.escapeHtml(cat.image)}" alt="${S.escapeHtml(cat.image_alt || cat.name)}" width="1600" height="900" fetchpriority="high"></figure>`
      : "";
    // Policy and RERA is where a reader looks for the regulator, so the three
    // state pages are linked from the section itself, not only from /rera/.
    const reraBlock =
      cat.slug === "policy-rera"
        ? `<section class="section-block"><div class="section-head"><h2>RERA registrations</h2><a href="/rera/">All registrations ${ARROW}</a></div>
<p class="np-meta">How to check a registration at the regulator, and the numbers we can trace to a release on this wire:</p>
<p class="np-meta"><a href="/rera/maharera/">MahaRERA</a> (Maharashtra) &middot; <a href="/rera/haryana-rera/">HARERA</a> (Haryana) &middot; <a href="/rera/up-rera/">UP-RERA</a> (Uttar Pradesh)</p></section>`
        : "";
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    ${hero}
    ${pageHead(isCity ? "City Hub" : "Section", cat.name, isReleases ? `${ctx.releases.length} client releases` : `${items.length} report${items.length === 1 ? "" : "s"}`)}
    ${switchCity}
    <p class="lead">${S.escapeHtml(cat.description || "")}</p>
    ${main}
    ${reraBlock}
    ${isCity && typeof areaBlock === "function" ? areaBlock(cat.slug) : ""}
  </div>
  ${sidebar()}
</div>`;

    // A section or city page is indexable as soon as it carries one story. The
    // five-story floor kept thin sections out of the index, but it also kept out
    // the Bengaluru and Mumbai city hubs and the sections that now have real
    // reporting in them, while the sitemap listed those pages anyway. What the
    // sitemap lists is now exactly what is indexable.
    const indexable = isReleases || items.length > 0;
    return ctx.renderLayout({
      cfg,
      title: cat.name,
      description: cat.description || `${cat.name} coverage on ${cfg.SITE_NAME}.`,
      canonicalPath: categoryUrl(cat.slug),
      robots: indexable ? "index, follow" : "noindex, follow",
      categoryAttr: cat.name,
      jsonLdBlocks: [
        collectionJsonLd({
          path: categoryUrl(cat.slug),
          name: `${cat.name} news`,
          description: cat.description || `${cat.name} coverage on ${cfg.SITE_NAME}.`,
          items: isReleases ? ctx.releases : items
        }),
        ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)
      ],
      exitPromo: ctx.pickPromo(ctx.activePromos, "exit_intent", { category: cat.name }),
      bodyHtml: body
    });
  }

  // One hub for the business desks, so the main navigation can stay on one row.
  const BUSINESS_DESKS = ["technology", "crypto", "business", "corporate", "banking", "markets"];

  function renderDesksPage() {
    const desks = sections.filter((s) => BUSINESS_DESKS.includes(s.slug));
    const crumbs = [{ name: "Home", path: "/" }, { name: "Business & markets", path: "/desks/" }];
    const blocks = desks
      .map((s) => {
        const items = ctx.articles.filter((a) => a.category === s.slug).slice(0, 4);
        return `<section class="section-block" aria-label="${S.escapeHtml(s.name)}">
      <div class="section-head"><h2><a href="${categoryUrl(s.slug)}">${S.escapeHtml(s.name)}</a></h2><a href="${categoryUrl(s.slug)}">All ${S.escapeHtml(s.name)} ${ARROW}</a></div>
      <div class="news-list">${items.length ? items.map((a) => articleRow(a)).join("\n") : '<p class="muted">No reports filed in this section yet.</p>'}</div>
    </section>`;
      })
      .join("\n");
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    ${pageHead("Newsroom", "Business and markets", `${desks.length} desks`)}
    <p class="lead">The business side of Indian property: technology, crypto, corporate action, banking and the markets. Each desk files under its own section, and every report names its source with a link and a date.</p>
    ${blocks}
  </div>
  ${sidebar()}
</div>`;
    return ctx.renderLayout({
      cfg,
      title: "Business & markets",
      description: `Business, markets, technology, banking and crypto coverage from ${cfg.SITE_NAME}, with every report sourced and dated.`,
      canonicalPath: "/desks/",
      navActive: "desks",
      jsonLdBlocks: [
        collectionJsonLd({
          path: "/desks/",
          name: `Business & markets on ${cfg.SITE_NAME}`,
          description: `Business, markets, technology, banking and crypto coverage from ${cfg.SITE_NAME}.`,
          items: ctx.articles.filter((a) => BUSINESS_DESKS.includes(a.category))
        }),
        ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)
      ],
      bodyHtml: body
    });
  }

  function renderNewsIndex() {
    const crumbs = [{ name: "Home", path: "/" }, { name: "News", path: "/news/" }];
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    ${pageHead("Archive", "All news", `${ctx.articles.length} report${ctx.articles.length === 1 ? "" : "s"}`)}
    <div class="cards-grid">${ctx.articles.length ? ctx.articles.map((a) => articleCard(a, "h2")).join("\n") : '<div class="card prose-card"><p>No news articles yet.</p></div>'}</div>
  </div>
  ${sidebar()}
</div>`;
    return ctx.renderLayout({
      cfg,
      title: "All News",
      description: `Every news report on ${cfg.SITE_NAME}: market, launches, policy, city guides and buying advice.`,
      canonicalPath: "/news/",
      jsonLdBlocks: [
        collectionJsonLd({
          path: "/news/",
          name: `All news on ${cfg.SITE_NAME}`,
          description: `Every news report on ${cfg.SITE_NAME}: market, launches, policy, city guides and buying advice.`,
          items: ctx.articles
        }),
        ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)
      ],
      bodyHtml: body
    });
  }

  function renderPressReleaseIndex() {
    const crumbs = [{ name: "Home", path: "/" }, { name: "Press Releases", path: "/press-releases/" }];
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    ${pageHead("Wire", "Press Releases", `${ctx.releases.length} client release${ctx.releases.length === 1 ? "" : "s"}, published as filed and labelled`)}
    <p class="lead">Company announcements, published as filed and labelled. Every release names the organization that issued it. <a href="/submit/">Submit one free.</a></p>
    <div class="news-list">${ctx.releases.map((r) => releaseRow(r)).join("\n")}</div>
  </div>
  ${sidebar()}
</div>`;
    return ctx.renderLayout({
      cfg,
      title: "Press Releases",
      description: `Free press release distribution from ${cfg.SITE_NAME}: company announcements across Indian real estate, reviewed by an editor before publication.`,
      canonicalPath: "/press-releases/",
      jsonLdBlocks: [ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
      bodyHtml: body
    });
  }

  function renderAuthorsIndex() {
    const crumbs = [{ name: "Home", path: "/" }, { name: "Authors", path: "/authors/" }];
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<div class="section-head"><h1>Authors</h1><span>${authors.length} byline${authors.length === 1 ? "" : "s"}</span></div>
<div class="cards-grid">${authors
      .map(
        (a) => `<article class="card release-card"><div class="release-card-body">
  <div class="author-box-inner">
    ${a.photo ? `<img class="author-avatar author-avatar-lg" src="${S.escapeHtml(a.photo)}" alt="${S.escapeHtml(a.name)}" width="64" height="64" loading="lazy">` : ""}
    <div><h2 class="release-card-title"><a href="${authorUrl(a.slug)}">${S.escapeHtml(a.name)}</a></h2>
    <p class="release-summary-clamp">${S.escapeHtml(a.role || "")}</p></div>
  </div>
  <p class="release-summary-clamp">${S.escapeHtml(a.bio || "")}</p>
</div></article>`
      )
      .join("\n")}</div>`;
    return ctx.renderLayout({
      cfg,
      title: "Authors",
      description: `The reporting and editorial team at ${cfg.SITE_NAME}.`,
      canonicalPath: "/authors/",
      jsonLdBlocks: [ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
      bodyHtml: body
    });
  }

  function renderPhotoCreditsPage() {
    const credits = Object.entries(content.credits || {});
    const crumbs = [{ name: "Home", path: "/" }, { name: "Photo credits", path: "/photo-credits/" }];
    const rows = credits
      .map(
        ([slug, c]) => `<tr>
      <td><a href="${S.escapeHtml(c.source)}" target="_blank" rel="noopener">${S.escapeHtml((c.title || slug).replace(/^File:/, ""))}</a></td>
      <td>${S.escapeHtml(c.author || "")}</td>
      <td>${c.license_url ? `<a href="${S.escapeHtml(c.license_url)}" target="_blank" rel="noopener">${S.escapeHtml(c.license || "")}</a>` : S.escapeHtml(c.license || "")}</td>
      <td><a href="${S.escapeHtml(c.file)}">${S.escapeHtml(c.file.split("/").pop())}</a></td>
    </tr>`
      )
      .join("\n");
    const body = `${ctx.renderBreadcrumbsHtml(crumbs)}
<article class="card prose-card">
  <h1 class="page-title">Photo credits</h1>
  <p class="lead">Every image used on ${S.escapeHtml(cfg.SITE_NAME)} is listed here with its source, and with its author and licence where a licence applies. Credits are published on this page rather than under each picture. Photographs from Wikimedia Commons are reused under the licence shown, cropped to 16:9 and converted to WebP. Project images are published by the developer named in the credit and are used as supplied.</p>
  <table class="credit-table">
    <thead><tr><th>Photograph</th><th>Author</th><th>Licence</th><th>File</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p style="font-size:0.9rem;color:var(--ink-muted);">Photographs are hosted from Wikimedia Commons under the licence shown. Project images are the developer's own published images and are credited to the developer; several are artist's impressions rather than photographs. If you hold rights to an image used here and want it credited differently, contact the desk and we will correct or remove it.</p>
</article>`;
    return ctx.renderLayout({
      cfg,
      title: "Photo credits",
      description: `Photograph authors and licences for every image used on ${cfg.SITE_NAME}.`,
      canonicalPath: "/photo-credits/",
      jsonLdBlocks: [
        {
          "@context": "https://schema.org",
          "@type": "ImageGallery",
          name: `Photo credits on ${cfg.SITE_NAME}`,
          description: `Photograph authors and licences for every image used on ${cfg.SITE_NAME}.`,
          url: cfg.SITE_URL + "/photo-credits/",
          isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" },
          image: credits.slice(0, 30).map(([slug, c]) => ({
            "@type": "ImageObject",
            contentUrl: cfg.SITE_URL + c.file,
            name: (c.title || slug).replace(/^File:/, ""),
            creator: /^(Company image|Courtesy of)/i.test(c.license || "")
              ? { "@type": "Organization", name: c.author || "Unknown" }
              : { "@type": "Person", name: c.author || "Unknown" },
            creditText: c.author
              ? (/^(Company image|Courtesy of)/i.test(c.license || "") ? c.author : (c.license_url ? `${c.author} / Wikimedia Commons` : c.author))
              : "Wikimedia Commons",
            license: c.license_url || c.license || ""
          }))
        },
        ctx.buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)
      ],
      bodyHtml: body
    });
  }

  return {
    sections,
    renderPhotoCreditsPage,
    cities,
    authors,
    authorBySlug,
    sectionBySlug,
    cityBySlug,
    categoryLabel,
    articleCard,
    articleRow,
    releaseRow,
    sidebar,
    renderHomePage,
    homeLead: () => homeFeatureSet().lead,
    renderArticlePage,
    renderAuthorPage,
    renderCategoryPage,
    renderNewsIndex,
    renderDesksPage,
    renderPressReleaseIndex,
    renderAuthorsIndex
  };
}
