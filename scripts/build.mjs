import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const SRC_DIR = path.join(ROOT_DIR, "src");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SEED_PATH = path.join(ROOT_DIR, "seed", "sample-releases.json");
const CONFIG_PATH = path.join(ROOT_DIR, "config.js");

const S = (() => {
  const code = fs.readFileSync(path.join(SRC_DIR, "assets", "js", "sanitize.js"), "utf8");
  const sandbox = { self: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.self.PPRSanitize;
})();

function loadClientConfig() {
  const fallback = {
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
    SITE_URL: "https://publicprrelease.github.io",
    SITE_NAME: "Public PR Release"
  };

  if (fs.existsSync(CONFIG_PATH)) {
    try {
      const code = fs.readFileSync(CONFIG_PATH, "utf8");
      const sandbox = { window: {} };
      vm.runInNewContext(code, sandbox);
      if (sandbox.window && sandbox.window.PPR_CONFIG) {
        Object.assign(fallback, sandbox.window.PPR_CONFIG);
      }
    } catch (err) {
      console.warn("Warning: Could not parse config.js:", err.message);
    }
  }

  if (process.env.SUPABASE_URL) {
    fallback.SUPABASE_URL = process.env.SUPABASE_URL.trim();
  }
  if (process.env.SUPABASE_ANON_KEY) {
    fallback.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY.trim();
  }
  if (process.env.SITE_URL) {
    fallback.SITE_URL = process.env.SITE_URL.trim();
  }

  fallback.SITE_URL = fallback.SITE_URL.replace(/\/+$/, "");
  fallback.SUPABASE_URL = fallback.SUPABASE_URL.replace(/\/+$/, "");
  return fallback;
}

async function fetchSupabaseData(cfg) {
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    return null;
  }
  const headers = {
    apikey: cfg.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json"
  };

  const relRes = await fetch(
    `${cfg.SUPABASE_URL}/rest/v1/releases?status=eq.approved&order=published_at.desc.nullslast`,
    { headers }
  );
  if (!relRes.ok) {
    throw new Error(`Supabase releases fetch failed: ${relRes.status} ${await relRes.text()}`);
  }
  const releases = await relRes.json();

  const promoRes = await fetch(
    `${cfg.SUPABASE_URL}/rest/v1/promotions?is_active=eq.true&order=created_at.desc`,
    { headers }
  );
  if (!promoRes.ok) {
    throw new Error(`Supabase promotions fetch failed: ${promoRes.status} ${await promoRes.text()}`);
  }
  const promotions = await promoRes.json();

  return { releases, promotions };
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function writeOut(relPath, content) {
  const fullPath = path.join(DIST_DIR, relPath);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, content, "utf8");
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toAbsoluteUrl(siteUrl, maybeRelative) {
  if (!maybeRelative) return "";
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  return `${siteUrl}${maybeRelative.startsWith("/") ? "" : "/"}${maybeRelative}`;
}

function isPromoCurrentlyActive(promo, nowMs = Date.now()) {
  if (!promo || !promo.is_active) return false;
  if (promo.start_date && new Date(promo.start_date).getTime() > nowMs) return false;
  if (promo.end_date && new Date(promo.end_date).getTime() < nowMs) return false;
  return true;
}

function renderPromoBlock(promo, placement) {
  if (!promo || !S.isSafeHttpUrl(promo.url)) return "";
  const imgHtml =
    promo.image_url && S.isSafeAssetOrHttpUrl(promo.image_url)
      ? `<img class="promo-img" src="${S.escapeHtml(promo.image_url)}" alt="${S.escapeHtml(promo.title)}" loading="lazy" width="600" height="260">`
      : "";

  if (placement === "in_article") {
    return `<aside class="promo-block promo-block-in-article${imgHtml ? " has-image" : ""}" aria-label="Sponsored promotion">
  ${imgHtml ? `<div>${imgHtml}</div>` : ""}
  <div>
    <div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>
    <h3 class="promo-title">${S.escapeHtml(promo.title)}</h3>
    <p class="promo-text">${S.escapeHtml(promo.text)}</p>
    <a class="btn btn-secondary btn-sm" href="${S.escapeHtml(promo.url)}" target="_blank" rel="sponsored noopener noreferrer">Learn More</a>
  </div>
</aside>`;
  }

  if (placement === "footer_banner") {
    return `<aside class="promo-block promo-block-footer" aria-label="Sponsored promotion">
  <div>
    <div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>
    <h3 class="promo-title">${S.escapeHtml(promo.title)}</h3>
    <p class="promo-text">${S.escapeHtml(promo.text)}</p>
  </div>
  <a class="btn btn-primary btn-sm" href="${S.escapeHtml(promo.url)}" target="_blank" rel="sponsored noopener noreferrer">Visit Partner</a>
</aside>`;
  }

  return `<aside class="promo-block" aria-label="Sponsored promotion">
  <div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>
  ${imgHtml}
  <h3 class="promo-title">${S.escapeHtml(promo.title)}</h3>
  <p class="promo-text">${S.escapeHtml(promo.text)}</p>
  <a class="btn btn-secondary btn-sm" href="${S.escapeHtml(promo.url)}" target="_blank" rel="sponsored noopener noreferrer">Explore</a>
</aside>`;
}

function renderBreadcrumbsHtml(items) {
  const list = items
    .map((item, idx) => {
      const isLast = idx === items.length - 1;
      return isLast
        ? `<li aria-current="page">${S.escapeHtml(item.name)}</li>`
        : `<li><a href="${S.escapeHtml(item.path)}">${S.escapeHtml(item.name)}</a></li>`;
    })
    .join("");
  return `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${list}</ol></nav>`;
}

function buildBreadcrumbJsonLd(siteUrl, items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: toAbsoluteUrl(siteUrl, item.path)
    }))
  };
}

function buildOrganizationJsonLd(cfg) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: cfg.SITE_NAME,
    url: cfg.SITE_URL,
    description:
      "Free, editor-reviewed press release distribution wire for technology, commerce, real estate, business, health, and finance announcements.",
    logo: {
      "@type": "ImageObject",
      url: `${cfg.SITE_URL}/assets/img/favicon.svg`
    }
  };
}

function renderLayout({
  cfg,
  title,
  description,
  canonicalPath,
  ogType = "website",
  ogImage = "/assets/img/favicon.svg",
  robots = "index, follow",
  pageAttr = "default",
  navActive = "",
  jsonLdBlocks = [],
  extraScripts = [],
  exitPromo = null,
  bodyHtml
}) {
  const canonicalUrl = toAbsoluteUrl(cfg.SITE_URL, canonicalPath);
  const absImage = toAbsoluteUrl(cfg.SITE_URL, ogImage);
  const fullTitle = title === cfg.SITE_NAME ? cfg.SITE_NAME : `${title} — ${cfg.SITE_NAME}`;

  const ldScripts = jsonLdBlocks
    .map((block) => `<script type="application/ld+json">${JSON.stringify(block)}</script>`)
    .join("\n  ");

  const exitDataScript = exitPromo
    ? `<script id="ppr-exit-promo-data" type="application/json">${JSON.stringify(exitPromo)}</script>`
    : "";

  const categoryLinks = S.CATEGORIES.map((cat) => {
    const slug = S.slugify(cat);
    const current = navActive === slug ? ' aria-current="page"' : "";
    return `<li><a href="/category/${slug}/"${current}>${S.escapeHtml(cat)}</a></li>`;
  }).join("");

  const extraScriptsHtml = extraScripts
    .map((src) => `<script defer src="${S.escapeHtml(src)}"></script>`)
    .join("\n  ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${S.escapeHtml(fullTitle)}</title>
  <meta name="description" content="${S.escapeHtml(description)}">
  <meta name="robots" content="${S.escapeHtml(robots)}">
  <link rel="canonical" href="${S.escapeHtml(canonicalUrl)}">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" title="${S.escapeHtml(cfg.SITE_NAME)} RSS Feed" href="/rss.xml">
  <meta property="og:site_name" content="${S.escapeHtml(cfg.SITE_NAME)}">
  <meta property="og:type" content="${S.escapeHtml(ogType)}">
  <meta property="og:title" content="${S.escapeHtml(fullTitle)}">
  <meta property="og:description" content="${S.escapeHtml(description)}">
  <meta property="og:url" content="${S.escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${S.escapeHtml(absImage)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${S.escapeHtml(fullTitle)}">
  <meta name="twitter:description" content="${S.escapeHtml(description)}">
  <link rel="stylesheet" href="/assets/css/main.css">
  ${ldScripts}
</head>
<body data-page="${S.escapeHtml(pageAttr)}">
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header class="site-header">
    <div class="top-utility">
      <div class="container top-utility-inner">
        <span>Open Press Dispatch • Free Submission, Human Review</span>
        <div class="utility-links">
          <a href="/about/">About</a>
          <a href="/guidelines/">Guidelines</a>
          <a href="/editorial-policy/">Editorial Policy</a>
          <a href="/archive/">Archive</a>
          <a href="/rss.xml">RSS</a>
          <a href="/admin/">Editor Desk</a>
        </div>
      </div>
    </div>
    <div class="container masthead">
      <a class="brand" href="/">
        <span class="brand-title">${S.escapeHtml(cfg.SITE_NAME)}</span>
        <span class="brand-tagline">Independent Open Press Release Wire</span>
      </a>
      <div class="masthead-actions">
        <a class="btn btn-secondary btn-sm" href="/guidelines/">Submission Rules</a>
        <a class="btn btn-primary" href="/submit/">Submit Press Release</a>
      </div>
    </div>
    <nav class="nav-bar" aria-label="Primary categories">
      <div class="container">
        <ul class="nav-list">
          <li><a href="/"${navActive === "home" ? ' aria-current="page"' : ""}>Latest Wire</a></li>
          ${categoryLinks}
          <li><a href="/companies/"${navActive === "companies" ? ' aria-current="page"' : ""}>Companies</a></li>
          <li><a href="/tags/"${navActive === "tags" ? ' aria-current="page"' : ""}>Tags</a></li>
        </ul>
      </div>
    </nav>
  </header>

  <main id="main-content" class="container">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <h3>${S.escapeHtml(cfg.SITE_NAME)}</h3>
          <p style="margin:0;color:#cfd4dc;">An independent, free press release distribution wire publishing verified corporate, product, and civic announcements with clear editorial labeling.</p>
        </div>
        <div>
          <h3>Newsroom</h3>
          <ul>
            <li><a href="/submit/">Submit a Release</a></li>
            <li><a href="/guidelines/">Submission Guidelines</a></li>
            <li><a href="/editorial-policy/">Editorial Policy</a></li>
            <li><a href="/archive/">Release Archive</a></li>
          </ul>
        </div>
        <div>
          <h3>Feeds &amp; Discovery</h3>
          <ul>
            <li><a href="/companies/">Company Directory</a></li>
            <li><a href="/tags/">Topic Tags</a></li>
            <li><a href="/rss.xml">RSS 2.0 Feed</a></li>
            <li><a href="/sitemap.xml">XML Sitemap</a></li>
            <li><a href="/llms.txt">llms.txt</a></li>
          </ul>
        </div>
        <div>
          <h3>Governance</h3>
          <ul>
            <li><a href="/about/">About Us</a></li>
            <li><a href="/contact/">Contact Desk</a></li>
            <li><a href="/privacy/">Privacy Policy</a></li>
            <li><a href="/terms/">Terms of Use</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; ${new Date().getUTCFullYear()} ${S.escapeHtml(cfg.SITE_NAME)}. All releases remain the responsibility of their issuing organizations.</span>
        <span>Sponsored notices are clearly labeled and use rel=&quot;sponsored&quot;.</span>
      </div>
    </div>
  </footer>

  ${exitDataScript}
  <script defer src="/config.js"></script>
  <script defer src="/assets/js/sanitize.js"></script>
  <script defer src="/assets/js/supabase-lite.js"></script>
  <script defer src="/assets/js/main.js"></script>
  ${extraScriptsHtml}
</body>
</html>`;
}

function renderReleaseCard(r, headingTag = "h2") {
  const catSlug = S.slugify(r.category);
  const compSlug = r.company_slug || S.slugify(r.company);
  const thumb =
    r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
      ? `<div class="release-card-thumb"><a href="/releases/${encodeURIComponent(r.slug)}/"><img src="${S.escapeHtml(r.image_url)}" alt="${S.escapeHtml(r.title)}" loading="lazy" width="380" height="238"></a></div>`
      : "";
  const dateIso = r.published_at || r.submitted_at || "";

  return `<article class="release-card${thumb ? " has-thumb" : ""}" data-release-slug="${S.escapeHtml(r.slug)}">
  <div>
    <div class="eyebrow">
      <a class="badge badge-accent" href="/category/${encodeURIComponent(catSlug)}/">${S.escapeHtml(r.category)}</a>
      ${r.is_featured ? '<span class="badge">Featured</span>' : ""}
    </div>
    <${headingTag}><a href="/releases/${encodeURIComponent(r.slug)}/">${S.escapeHtml(r.title)}</a></${headingTag}>
    <p class="release-summary">${S.escapeHtml(r.summary)}</p>
    <div class="release-meta">
      <span>By <a href="/company/${encodeURIComponent(compSlug)}/">${S.escapeHtml(r.company)}</a></span>
      ${r.dateline ? `<span>${S.escapeHtml(r.dateline)}</span>` : ""}
      <time datetime="${S.escapeHtml(dateIso)}">${S.escapeHtml(S.formatDate(dateIso))}</time>
    </div>
  </div>
  ${thumb}
</article>`;
}

function renderSidebar(categoryCounts, promos, attachedPromo = null) {
  const sidebarPromo =
    (attachedPromo && attachedPromo.placement === "sidebar" ? attachedPromo : null) ||
    promos.find((p) => p.placement === "sidebar") ||
    (attachedPromo && !promos.some((p) => p.placement === "sidebar") ? attachedPromo : null);

  const catItems = S.CATEGORIES.map((cat) => {
    const slug = S.slugify(cat);
    const count = categoryCounts[cat] || 0;
    return `<li><a href="/category/${slug}/"><span>${S.escapeHtml(cat)}</span><span class="category-count">${count}</span></a></li>`;
  }).join("");

  return `<aside class="sidebar" aria-label="Sidebar">
  <div class="sidebar-box">
    <h2>Browse Categories</h2>
    <ul class="category-list">${catItems}</ul>
  </div>
  <div data-promo-slot="sidebar">
    ${sidebarPromo ? renderPromoBlock(sidebarPromo, "sidebar") : ""}
  </div>
  <div class="sidebar-box">
    <h2>Publish on the Wire</h2>
    <p style="margin:0 0 0.85rem;font-size:0.92rem;color:var(--ink-secondary);">Submit announcements free of charge. Every dispatch undergoes editorial verification prior to publication.</p>
    <a class="btn btn-primary btn-sm" href="/submit/">Submit a Release</a>
  </div>
</aside>`;
}

function renderReleasePage(cfg, r, categoryCounts, activePromos) {
  const catSlug = S.slugify(r.category);
  const compSlug = r.company_slug || S.slugify(r.company);
  const attachedPromo = r.promo_id ? activePromos.find((p) => p.id === r.promo_id) || null : null;

  const inArticlePromo =
    (attachedPromo && attachedPromo.placement === "in_article" ? attachedPromo : null) ||
    activePromos.find((p) => p.placement === "in_article") ||
    null;

  const footerPromo =
    (attachedPromo && attachedPromo.placement === "footer_banner" ? attachedPromo : null) ||
    activePromos.find((p) => p.placement === "footer_banner") ||
    null;

  const exitPromo =
    (attachedPromo && attachedPromo.placement === "exit_intent" ? attachedPromo : null) ||
    activePromos.find((p) => p.placement === "exit_intent") ||
    null;

  const hasWebsite = S.isSafeHttpUrl(r.website);
  const allowDofollow = Boolean(r.allow_dofollow);
  const websiteRel = allowDofollow ? "noopener noreferrer" : "nofollow noopener noreferrer";

  let sanitizedBody = S.sanitizeRichHtml(r.body, {
    allowDofollow,
    primaryLinkAlreadyGranted: Boolean(allowDofollow && hasWebsite)
  });

  if (inArticlePromo) {
    sanitizedBody = S.injectInArticlePromo(sanitizedBody, renderPromoBlock(inArticlePromo, "in_article"));
  }

  const heroImg =
    r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
      ? `<figure class="article-hero"><img src="${S.escapeHtml(r.image_url)}" alt="${S.escapeHtml(r.title)}" width="800" height="420" fetchpriority="high"></figure>`
      : "";

  const tagsHtml = (r.tags || [])
    .map((t) => `<a class="tag-pill" href="/tag/${encodeURIComponent(S.slugify(t))}/">${S.escapeHtml(t)}</a>`)
    .join("");

  const crumbs = [
    { name: "Home", path: "/" },
    { name: r.category, path: `/category/${catSlug}/` },
    { name: r.title, path: `/releases/${r.slug}/` }
  ];

  const publishedIso = r.published_at || r.submitted_at || new Date().toISOString();
  const modifiedIso = r.updated_at || publishedIso;
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: r.title,
    description: r.summary,
    datePublished: publishedIso,
    dateModified: modifiedIso,
    articleSection: r.category,
    keywords: Array.isArray(r.tags) ? r.tags.join(", ") : "",
    image: r.image_url ? [toAbsoluteUrl(cfg.SITE_URL, r.image_url)] : [`${cfg.SITE_URL}/assets/img/favicon.svg`],
    author: {
      "@type": "Organization",
      name: r.company,
      url: hasWebsite ? r.website : toAbsoluteUrl(cfg.SITE_URL, `/company/${compSlug}/`)
    },
    publisher: {
      "@type": "Organization",
      name: cfg.SITE_NAME,
      url: cfg.SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${cfg.SITE_URL}/assets/img/favicon.svg`
      }
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": toAbsoluteUrl(cfg.SITE_URL, `/releases/${r.slug}/`)
    }
  };

  const bodyHtml = `${renderBreadcrumbsHtml(crumbs)}
<div class="layout-grid">
  <div>
    <article class="article-shell" data-attached-promo-id="${S.escapeHtml(r.promo_id || "")}">
      <header class="article-header">
        <div class="eyebrow">
          <a class="badge badge-accent" href="/category/${encodeURIComponent(catSlug)}/">${S.escapeHtml(r.category)}</a>
          ${r.is_featured ? '<span class="badge">Featured Dispatch</span>' : ""}
        </div>
        <h1 class="page-title">${S.escapeHtml(r.title)}</h1>
        <p class="article-deck">${S.escapeHtml(r.summary)}</p>
        <div class="release-meta">
          <span>Issued by <a href="/company/${encodeURIComponent(compSlug)}/"><strong>${S.escapeHtml(r.company)}</strong></a></span>
          ${r.dateline ? `<span>Dateline: ${S.escapeHtml(r.dateline)}</span>` : ""}
          <time datetime="${S.escapeHtml(publishedIso)}">${S.escapeHtml(S.formatDate(publishedIso))}</time>
        </div>
      </header>
      ${heroImg}
      <div data-promo-slot="in_article" hidden></div>
      <div id="release-article-body" class="article-body">
        ${sanitizedBody}
      </div>
      ${tagsHtml ? `<div class="tag-row" aria-label="Topics">${tagsHtml}</div>` : ""}
      <section class="contact-box" aria-label="Media contact details">
        <h2>Media Contact</h2>
        <div class="contact-grid">
          <div><strong>Organization:</strong> <a href="/company/${encodeURIComponent(compSlug)}/">${S.escapeHtml(r.company)}</a></div>
          ${r.contact_name ? `<div><strong>Contact:</strong> ${S.escapeHtml(r.contact_name)}</div>` : ""}
          <div><strong>Email:</strong> <a href="mailto:${S.escapeHtml(r.contact_email)}">${S.escapeHtml(r.contact_email)}</a></div>
          ${hasWebsite ? `<div><strong>Website:</strong> <a href="${S.escapeHtml(r.website)}" target="_blank" rel="${websiteRel}">${S.escapeHtml(r.website)}</a></div>` : ""}
        </div>
        <p class="policy-note">${
          allowDofollow
            ? "One editorial-approved dofollow link is enabled on this release; any additional outbound links carry rel=\"nofollow\"."
            : "One dofollow-free link policy: outbound links on this release carry rel=\"nofollow\" by default."
        }</p>
      </section>
    </article>
    <div data-promo-slot="footer_banner">
      ${footerPromo ? renderPromoBlock(footerPromo, "footer_banner") : ""}
    </div>
  </div>
  ${renderSidebar(categoryCounts, activePromos, attachedPromo)}
</div>`;

  return renderLayout({
    cfg,
    title: r.title,
    description: r.summary,
    canonicalPath: `/releases/${r.slug}/`,
    ogType: "article",
    ogImage: r.image_url || "/assets/img/favicon.svg",
    navActive: catSlug,
    jsonLdBlocks: [articleJsonLd, buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
    exitPromo,
    bodyHtml
  });
}

function renderStaticPages(cfg, categoryCounts, activePromos) {
  const exitPromo = activePromos.find((p) => p.placement === "exit_intent") || null;
  const sidebar = renderSidebar(categoryCounts, activePromos);

  // Submit page
  const submitCategories = S.CATEGORIES.map((c) => `<option value="${S.escapeHtml(c)}">${S.escapeHtml(c)}</option>`).join("");
  const submitCrumbs = [{ name: "Home", path: "/" }, { name: "Submit Press Release", path: "/submit/" }];
  writeOut(
    "submit/index.html",
    renderLayout({
      cfg,
      title: "Submit a Press Release",
      description: "Distribute your press release free of charge. Submit announcements for editorial review without creating an account.",
      canonicalPath: "/submit/",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, submitCrumbs)],
      extraScripts: ["/assets/js/submit.js"],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(submitCrumbs)}
<div class="layout-grid">
  <div>
    <div class="form-card">
      <h1 class="page-title">Submit a Press Release</h1>
      <p class="lead">Free distribution with human editorial review. No account required. Outbound links carry <code>rel="nofollow"</code> by default under our editorial policy.</p>
      <div id="config-missing-notice" class="alert alert-warn" hidden>Supabase configuration is not yet filled in inside <code>config.js</code>. Follow <code>SETUP.md</code> to connect your project before accepting live submissions.</div>
      <div id="submit-status" class="alert" hidden role="status" aria-live="polite"></div>
      <form id="press-submit-form" novalidate>
        <div class="honeypot-field" aria-hidden="true">
          <label for="hp-fax">Leave this field empty</label>
          <input id="hp-fax" name="fax_number" type="text" tabindex="-1" autocomplete="off">
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="field-title">Headline *</label>
            <input id="field-title" name="title" type="text" required minlength="8" maxlength="180" placeholder="Example: Acme Robotics Launches Warehouse Sensor Suite">
            <span class="hint">8–180 characters. Avoid ALL CAPS or promotional exaggeration.</span>
          </div>
          <div class="field">
            <label for="field-summary">Summary / Deck *</label>
            <textarea id="field-summary" name="summary" rows="3" required minlength="20" maxlength="450" placeholder="One or two factual sentences summarizing the announcement."></textarea>
          </div>
          <div class="field">
            <label for="rte-body">Release Body (Rich Text) *</label>
            <div id="rte-toolbar" class="rte-toolbar" role="toolbar" aria-label="Formatting tools">
              <button type="button" class="rte-btn" data-cmd="bold"><strong>B</strong></button>
              <button type="button" class="rte-btn" data-cmd="italic"><em>I</em></button>
              <button type="button" class="rte-btn" data-cmd="formatBlock" data-val="h2">H2</button>
              <button type="button" class="rte-btn" data-cmd="formatBlock" data-val="h3">H3</button>
              <button type="button" class="rte-btn" data-cmd="insertUnorderedList">&bull; List</button>
              <button type="button" class="rte-btn" data-cmd="insertOrderedList">1. List</button>
              <button type="button" class="rte-btn" data-cmd="formatBlock" data-val="blockquote">Quote</button>
              <button type="button" class="rte-btn" data-cmd="createLink">Link</button>
            </div>
            <div id="rte-body" class="rte-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Press release body"></div>
            <span class="hint">Minimum 80 characters. Include dateline, announcement details, quotes, and company background.</span>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-category">Category *</label>
              <select id="field-category" name="category" required>${submitCategories}</select>
            </div>
            <div class="field">
              <label for="field-tags">Tags (comma-separated)</label>
              <input id="field-tags" name="tags" type="text" placeholder="SaaS, AI, Product Launch">
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-company">Company / Organization *</label>
              <input id="field-company" name="company" type="text" required minlength="2" maxlength="120" placeholder="Acme Robotics Inc.">
            </div>
            <div class="field">
              <label for="field-website">Company Website</label>
              <input id="field-website" name="website" type="url" placeholder="https://example.com">
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-dateline">Dateline (City, State/Country)</label>
              <input id="field-dateline" name="dateline" type="text" maxlength="80" placeholder="AUSTIN, TX">
            </div>
            <div class="field">
              <label for="field-contact-name">Media Contact Name</label>
              <input id="field-contact-name" name="contact_name" type="text" maxlength="100" placeholder="Jane Doe">
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-contact-email">Media Contact Email *</label>
              <input id="field-contact-email" name="contact_email" type="email" required placeholder="press@company.com">
              <span class="hint">Displayed on the published press contact block for journalists.</span>
            </div>
            <div class="field">
              <label for="field-image">Company Logo or Press Image (optional, max 2 MB)</label>
              <input id="field-image" name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
              <div id="image-preview-wrap"></div>
            </div>
          </div>
          <div>
            <button id="submit-release-btn" type="submit" class="btn btn-primary">Submit Press Release</button>
          </div>
        </div>
      </form>
    </div>
  </div>
  ${sidebar}
</div>`
    })
  );

  // Admin page
  const adminCats = S.CATEGORIES.map((c) => `<option value="${S.escapeHtml(c)}">${S.escapeHtml(c)}</option>`).join("");
  writeOut(
    "admin/index.html",
    renderLayout({
      cfg,
      title: "Editor Desk",
      description: "Private editorial review queue and promotion manager.",
      canonicalPath: "/admin/",
      robots: "noindex, nofollow",
      extraScripts: ["/assets/js/admin.js"],
      bodyHtml: `<div class="form-card">
  <h1 class="page-title">Editor Desk</h1>
  <div id="admin-alert" class="alert" hidden role="alert"></div>

  <section id="admin-login-section">
    <p class="lead">Sign in with your authorized Supabase Admin account to review pending releases and manage sponsored placements.</p>
    <form id="admin-login-form" class="form-grid" style="max-width:420px;">
      <div class="field">
        <label for="login-email">Admin Email</label>
        <input id="login-email" type="email" required autocomplete="username">
      </div>
      <div class="field">
        <label for="login-password">Password</label>
        <input id="login-password" type="password" required autocomplete="current-password">
      </div>
      <div>
        <button id="admin-login-btn" type="submit" class="btn btn-primary">Sign In</button>
      </div>
    </form>
  </section>

  <section id="admin-dashboard-section" hidden>
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1.25rem;">
      <div>Signed in as <strong id="admin-user-email">Admin</strong></div>
      <button id="admin-logout-btn" type="button" class="btn btn-secondary btn-sm">Sign Out</button>
    </div>

    <div class="admin-tabs" role="tablist">
      <button type="button" class="tab-btn" role="tab" aria-selected="true" data-admin-tab="pending">Pending <span id="count-pending">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="approved">Approved <span id="count-approved">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="rejected">Rejected <span id="count-rejected">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="all">All Releases <span id="count-all">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="promos">Promotion Manager</button>
    </div>

    <div id="tab-panel-releases">
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Release</th>
              <th>Status</th>
              <th>Featured</th>
              <th>Link Policy</th>
              <th>Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="admin-releases-body">
            <tr><td colspan="6">Loading releases...</td></tr>
          </tbody>
        </table>
      </div>

      <div id="release-editor-panel" class="form-card" style="margin-top:1.75rem;" hidden>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h2 style="margin:0;">Edit Press Release</h2>
          <button id="close-edit-panel-btn" type="button" class="btn btn-secondary btn-sm">Close</button>
        </div>
        <form id="release-edit-form" class="form-grid">
          <input type="hidden" id="edit-release-id">
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-title">Headline</label><input id="edit-title" type="text" required></div>
            <div class="field"><label for="edit-slug">Slug</label><input id="edit-slug" type="text" required></div>
          </div>
          <div class="field"><label for="edit-summary">Summary</label><textarea id="edit-summary" rows="2" required></textarea></div>
          <div class="field"><label for="edit-body">Body (HTML)</label><textarea id="edit-body" rows="8" required></textarea></div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-category">Category</label><select id="edit-category">${adminCats}</select></div>
            <div class="field"><label for="edit-tags">Tags (comma-separated)</label><input id="edit-tags" type="text"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-company">Company</label><input id="edit-company" type="text" required></div>
            <div class="field"><label for="edit-website">Website</label><input id="edit-website" type="url"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-dateline">Dateline</label><input id="edit-dateline" type="text"></div>
            <div class="field"><label for="edit-contact-name">Contact Name</label><input id="edit-contact-name" type="text"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-contact-email">Contact Email</label><input id="edit-contact-email" type="email" required></div>
            <div class="field"><label for="edit-image-url">Image URL</label><input id="edit-image-url" type="url"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="edit-status">Status</label>
              <select id="edit-status">
                <option value="pending">pending</option>
                <option value="approved">approved</option>
                <option value="rejected">rejected</option>
              </select>
            </div>
            <div class="field">
              <label for="edit-promo-id">Attach Specific Promo Block</label>
              <select id="edit-promo-id"><option value="">-- Use Default Placement Rotation --</option></select>
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="edit-featured" type="checkbox"> Mark Featured</label>
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="edit-dofollow" type="checkbox"> Allow 1 Dofollow Link (otherwise rel="nofollow")</label>
          </div>
          <div class="field"><label for="edit-admin-notes">Internal Admin Notes</label><textarea id="edit-admin-notes" rows="2"></textarea></div>
          <div><button type="submit" class="btn btn-primary">Save Release Changes</button></div>
        </form>
      </div>
    </div>

    <div id="tab-panel-promos" hidden>
      <div class="form-card" style="margin-bottom:1.5rem;">
        <h2 id="promo-form-heading" style="margin-top:0;">Create Sponsored Promo Block</h2>
        <p class="hint" style="margin-bottom:1rem;">All promo blocks are automatically labeled <strong>Sponsored</strong> and use <code>rel="sponsored"</code>.</p>
        <form id="promo-form" class="form-grid">
          <input type="hidden" id="promo-id">
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-title">Promo Title *</label><input id="promo-title" type="text" required placeholder="Example: Meetanshi Magento Extensions"></div>
            <div class="field"><label for="promo-url">Destination URL *</label><input id="promo-url" type="url" required placeholder="https://meetanshi.com/"></div>
          </div>
          <div class="field"><label for="promo-text">Promo Text *</label><textarea id="promo-text" rows="2" required placeholder="Short factual promotion copy."></textarea></div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="promo-placement">Placement *</label>
              <select id="promo-placement" required>
                <option value="sidebar">Sidebar</option>
                <option value="in_article">In-Article (after paragraph 2)</option>
                <option value="footer_banner">Footer Banner</option>
                <option value="exit_intent">Exit-Intent Popup</option>
              </select>
            </div>
            <div class="field"><label for="promo-image-url">Image URL</label><input id="promo-image-url" type="url" placeholder="https://..."></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-start-date">Start Date (optional)</label><input id="promo-start-date" type="datetime-local"></div>
            <div class="field"><label for="promo-end-date">End Date (optional)</label><input id="promo-end-date" type="datetime-local"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-image-file">Or Upload Promo Image</label><input id="promo-image-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;margin-top:1.5rem;"><input id="promo-is-active" type="checkbox" checked> Active (ON)</label>
          </div>
          <div class="action-row">
            <button id="promo-save-btn" type="submit" class="btn btn-primary">Create Promo Block</button>
            <button id="promo-reset-btn" type="button" class="btn btn-secondary">Clear Form</button>
          </div>
        </form>
      </div>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Promo</th>
              <th>Placement</th>
              <th>Schedule</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="admin-promos-body">
            <tr><td colspan="5">Loading promotions...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</div>`
    })
  );

  // Live release fallback page (/release/index.html)
  writeOut(
    "release/index.html",
    renderLayout({
      cfg,
      title: "Press Release Dispatch",
      description: "Live press release viewer.",
      canonicalPath: "/release/",
      robots: "noindex, follow",
      exitPromo,
      bodyHtml: `<div class="layout-grid">
  <div id="live-release-viewer"><div class="prose-card"><h1 class="page-title">Press Release Dispatch</h1><p>Loading dispatch...</p></div></div>
  ${sidebar}
</div>`
    })
  );

  // Editorial & Policy Pages (real, plain content)
  const infoPages = [
    {
      path: "/about/",
      out: "about/index.html",
      title: "About Public PR Release",
      desc: "Learn how Public PR Release provides free, editor-reviewed press release distribution for organizations of every size.",
      body: `<h1 class="page-title">About Public PR Release</h1>
<p class="lead">Public PR Release is an independent, free press release distribution wire designed for journalists, analysts, and readers who want clear, verifiable announcements without paywalls or noisy syndication spam.</p>
<h2>Why We Built This Wire</h2>
<p>Traditional press release wires often charge hundreds of dollars per dispatch while burying announcements under aggressive upsells and unvetted link spam. Public PR Release flips that model: legitimate organizations can submit announcements at no cost, and an editor reviews every dispatch before publication.</p>
<h2>How Publishing Works</h2>
<p>Every submission enters a pending review queue. Once approved, each release is published as fast, clean static HTML with structured metadata (<code>NewsArticle</code> JSON-LD), RSS syndication, and direct attribution to the issuing organization and media contact.</p>
<h2>Editorial Independence &amp; Sponsorships</h2>
<p>Partner promotions shown across the site help keep press release submissions free. All promotional blocks are visually separated, explicitly labeled <strong>Sponsored</strong>, and carry <code>rel="sponsored"</code> attributes so readers and search engines can always distinguish editorial announcements from paid or house promotions.</p>`
    },
    {
      path: "/guidelines/",
      out: "guidelines/index.html",
      title: "Submission Guidelines",
      desc: "Formatting rules, factual standards, link policy, and prohibited topics for submitting a press release.",
      body: `<h1 class="page-title">Submission Guidelines</h1>
<p class="lead">Follow these straightforward standards so your announcement moves smoothly through editorial review.</p>
<h2>1. Core Requirements</h2>
<ul>
  <li><strong>Factual headline:</strong> Summarize the news plainly in 8–180 characters. Avoid ALL CAPS, exclamation marks, or clickbait phrasing.</li>
  <li><strong>Standard structure:</strong> Begin with a clear dateline (City, State/Country), state the core news in paragraph one, and provide verifiable context and a named media contact.</li>
  <li><strong>Plain-language summary:</strong> Write a 1–2 sentence deck describing who did what and why it matters.</li>
  <li><strong>Verified contact email:</strong> Use an official organization or PR agency email address.</li>
</ul>
<h2>2. Outbound Link Policy</h2>
<p>Public PR Release operates a strict <strong>one dofollow-free link policy</strong>: all outbound links default to <code>rel="nofollow"</code>. Editors may occasionally grant a single dofollow attribution link on verified primary source announcements at their discretion.</p>
<h2>3. Prohibited Content</h2>
<p>We reject submissions containing adult content, gambling or casino promotions, payday loans, unverified investment or cryptocurrency giveaways, defamatory claims, keyword-stuffed SEO text, or misleading medical promises.</p>`
    },
    {
      path: "/editorial-policy/",
      out: "editorial-policy/index.html",
      title: "Editorial Policy",
      desc: "How submissions are vetted, edited, corrected, and separated from sponsored promotions.",
      body: `<h1 class="page-title">Editorial Policy</h1>
<p class="lead">Trust in a newsroom starts with transparent review standards and clear accountability.</p>
<h2>Human Review Before Publication</h2>
<p>No unreviewed submission is published automatically. An editor inspects each pending press release for clarity, factual attribution, formatting quality, spam signals, and compliance with our submission guidelines.</p>
<h2>Edits &amp; Corrections</h2>
<p>Editors may correct typographical errors, normalize HTML formatting, adjust categories or tags, or trim excessive promotional claims prior to or after approval. Issuing organizations may request factual corrections by contacting the editorial desk with their release URL.</p>
<h2>Separation of Editorial &amp; Sponsored Content</h2>
<p>Approved press releases reflect the statements of their issuing companies and do not constitute newsroom endorsement. Any promotional placements on the site are independently managed, explicitly labeled <strong>Sponsored</strong>, and linked with <code>rel="sponsored"</code>.</p>`
    },
    {
      path: "/contact/",
      out: "contact/index.html",
      title: "Contact the Editorial Desk",
      desc: "How to reach Public PR Release for corrections, takedown requests, or technical inquiries.",
      body: `<h1 class="page-title">Contact the Editorial Desk</h1>
<p class="lead">Reach our team regarding published announcements, factual corrections, privacy requests, or sponsorship inquiries.</p>
<h2>Corrections &amp; Removals</h2>
<p>If you represent an organization named in a published dispatch and need to update contact details, correct a factual error, or request removal, please email our desk from a verifiable corporate domain and include the exact release URL.</p>
<h2>Editorial &amp; General Inquiries</h2>
<p>Email: <a href="mailto:desk@publicprrelease.github.io">desk@publicprrelease.github.io</a></p>
<p>Press submissions should always be sent through the <a href="/submit/">online submission form</a> rather than email so they enter the structured review queue.</p>`
    },
    {
      path: "/privacy/",
      out: "privacy/index.html",
      title: "Privacy Policy",
      desc: "How Public PR Release handles submitted contact details, uploaded images, and browser storage.",
      body: `<h1 class="page-title">Privacy Policy</h1>
<p class="lead">We collect only the information required to review, publish, and attribute press releases.</p>
<h2>Information You Submit</h2>
<p>When you submit a press release, we store the headline, summary, body, company name, website, dateline, optional logo or press image, and media contact name and email in our Supabase Postgres database and Storage bucket. Approved dispatches display the media contact details publicly as part of the press release record.</p>
<h2>Anti-Spam &amp; Browser Storage</h2>
<p>Our submission form uses minimal browser <code>localStorage</code> timestamps to enforce submission rate limits and <code>sessionStorage</code> to avoid repeating an exit-intent notice during a single browsing session. We do not sell personal data or run third-party behavioral ad trackers.</p>
<h2>Data Deletion</h2>
<p>To request removal of a pending submission or published media contact email, write to our <a href="/contact/">editorial desk</a> from the email address on record.</p>`
    },
    {
      path: "/terms/",
      out: "terms/index.html",
      title: "Terms of Use",
      desc: "Terms governing submission, publication license, accuracy responsibility, and moderation rights.",
      body: `<h1 class="page-title">Terms of Use</h1>
<p class="lead">By submitting or reading content on Public PR Release, you agree to these plain-language terms.</p>
<h2>Responsibility for Accuracy</h2>
<p>Issuing organizations and submitters warrant that every announcement, quote, trademark, and uploaded image is accurate, lawful, and authorized for public distribution.</p>
<h2>Publication License</h2>
<p>Submitting a release grants Public PR Release a non-exclusive, worldwide, royalty-free license to publish, index, syndicate via RSS, and archive the announcement and accompanying media.</p>
<h2>Editorial Discretion</h2>
<p>Public PR Release reserves the right to edit, decline, unpublish, or remove any release at any time without obligation. Links default to <code>rel="nofollow"</code> unless an editor explicitly enables one attribution link.</p>`
    }
  ];

  for (const page of infoPages) {
    const crumbs = [{ name: "Home", path: "/" }, { name: page.title, path: page.path }];
    writeOut(
      page.out,
      renderLayout({
        cfg,
        title: page.title,
        description: page.desc,
        canonicalPath: page.path,
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="layout-grid">
  <article class="prose-card">${page.body}</article>
  ${sidebar}
</div>`
      })
    );
  }
}

async function build() {
  const cfg = loadClientConfig();
  let source = null;

  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
    try {
      source = await fetchSupabaseData(cfg);
      console.log(`Loaded ${source.releases.length} approved releases and ${source.promotions.length} active promotions from Supabase.`);
    } catch (err) {
      console.warn("Supabase fetch failed during build, falling back to local seed:", err.message);
    }
  }

  if (!source) {
    source = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
    console.log(`Loaded ${source.releases.length} sample releases from seed/sample-releases.json.`);
  }

  const nowMs = Date.now();
  const releases = (source.releases || [])
    .filter((r) => !r.status || r.status === "approved")
    .sort((a, b) => new Date(b.published_at || b.submitted_at || 0) - new Date(a.published_at || a.submitted_at || 0));

  const activePromos = (source.promotions || []).filter((p) => isPromoCurrentlyActive(p, nowMs));

  // Clean dist
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);

  // Copy static assets
  copyDir(path.join(SRC_DIR, "assets"), path.join(DIST_DIR, "assets"));

  // Write dist/config.js (preserving user's keys or env keys; NEVER writing service key)
  const clientConfigJs = `// Public runtime configuration (never place service_role keys here)
window.PPR_CONFIG = ${JSON.stringify(
    {
      SUPABASE_URL: cfg.SUPABASE_URL,
      SUPABASE_ANON_KEY: cfg.SUPABASE_ANON_KEY,
      SITE_URL: cfg.SITE_URL,
      SITE_NAME: cfg.SITE_NAME
    },
    null,
    2
  )};
`;
  writeOut("config.js", clientConfigJs);

  // Category counts
  const categoryCounts = {};
  for (const cat of S.CATEGORIES) categoryCounts[cat] = 0;
  for (const r of releases) {
    categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
  }

  const exitPromo = activePromos.find((p) => p.placement === "exit_intent") || null;
  const footerPromo = activePromos.find((p) => p.placement === "footer_banner") || null;
  const sidebar = renderSidebar(categoryCounts, activePromos);

  // 1. Homepage
  const featured = releases.find((r) => r.is_featured) || releases[0] || null;
  const feedReleases = featured ? releases.filter((r) => r.slug !== featured.slug) : releases;
  const featuredHtml = featured
    ? `<section aria-label="Featured announcement">
  <article class="featured-card${featured.image_url ? " has-thumb" : ""}" data-release-slug="${S.escapeHtml(featured.slug)}">
    <div>
      <div class="eyebrow">
        <span class="badge badge-accent">Featured Release</span>
        <a class="badge" href="/category/${encodeURIComponent(S.slugify(featured.category))}/">${S.escapeHtml(featured.category)}</a>
      </div>
      <h2><a href="/releases/${encodeURIComponent(featured.slug)}/">${S.escapeHtml(featured.title)}</a></h2>
      <p class="release-summary">${S.escapeHtml(featured.summary)}</p>
      <div class="release-meta">
        <span>By <a href="/company/${encodeURIComponent(featured.company_slug || S.slugify(featured.company))}/">${S.escapeHtml(featured.company)}</a></span>
        ${featured.dateline ? `<span>${S.escapeHtml(featured.dateline)}</span>` : ""}
        <time datetime="${S.escapeHtml(featured.published_at || featured.submitted_at)}">${S.escapeHtml(S.formatDate(featured.published_at || featured.submitted_at))}</time>
      </div>
    </div>
    ${
      featured.image_url && S.isSafeAssetOrHttpUrl(featured.image_url)
        ? `<div class="featured-thumb"><a href="/releases/${encodeURIComponent(featured.slug)}/"><img src="${S.escapeHtml(featured.image_url)}" alt="${S.escapeHtml(featured.title)}" width="800" height="420" fetchpriority="high"></a></div>`
        : ""
    }
  </article>
</section>`
    : "";

  const homeHtml = `<div class="layout-grid">
  <div>
    <div class="section-header">
      <h1>Latest Press Releases</h1>
      <a href="/submit/" style="font-size:0.9rem;">Submit free &rarr;</a>
    </div>
    <form id="wire-search-form" class="search-box" role="search" aria-label="Search press releases">
      <div class="search-row">
        <label class="sr-only" for="wire-search-input">Search press releases</label>
        <input id="wire-search-input" type="search" placeholder="Search releases by headline, company, topic, or city...">
        <button type="submit" class="btn btn-primary">Search</button>
      </div>
      <div id="wire-search-meta" class="search-meta" aria-live="polite"></div>
    </form>
    ${featuredHtml}
    <div id="wire-release-list" class="release-list">
      ${
        feedReleases.length > 0
          ? feedReleases.map((r) => renderReleaseCard(r, "h2")).join("\n")
          : featured
          ? ""
          : '<div class="prose-card"><p>No press releases have been published yet. <a href="/submit/">Be the first to submit one.</a></p></div>'
      }
    </div>
    <div data-promo-slot="footer_banner">
      ${footerPromo ? renderPromoBlock(footerPromo, "footer_banner") : ""}
    </div>
  </div>
  ${sidebar}
</div>`;

  writeOut(
    "index.html",
    renderLayout({
      cfg,
      title: cfg.SITE_NAME,
      description:
        "Free, editor-reviewed press release distribution wire covering Technology, eCommerce, Real Estate, Business, Health, and Finance.",
      canonicalPath: "/",
      pageAttr: "home",
      navActive: "home",
      jsonLdBlocks: [buildOrganizationJsonLd(cfg)],
      exitPromo,
      bodyHtml: homeHtml
    })
  );

  // 2. Individual Release Pages
  const allUrls = ["/", "/submit/", "/about/", "/guidelines/", "/editorial-policy/", "/contact/", "/privacy/", "/terms/", "/archive/", "/companies/", "/tags/"];
  for (const r of releases) {
    writeOut(`releases/${r.slug}/index.html`, renderReleasePage(cfg, r, categoryCounts, activePromos));
    allUrls.push({ path: `/releases/${r.slug}/`, lastmod: r.updated_at || r.published_at || r.submitted_at });
  }

  // 3. Category Pages
  for (const cat of S.CATEGORIES) {
    const slug = S.slugify(cat);
    const items = releases.filter((r) => r.category === cat);
    const crumbs = [{ name: "Home", path: "/" }, { name: cat, path: `/category/${slug}/` }];
    writeOut(
      `category/${slug}/index.html`,
      renderLayout({
        cfg,
        title: `${cat} Press Releases`,
        description: `Latest verified ${cat} announcements, product launches, and corporate news on ${cfg.SITE_NAME}.`,
        canonicalPath: `/category/${slug}/`,
        navActive: slug,
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header">
      <h1>${S.escapeHtml(cat)} Press Releases</h1>
      <span>${items.length} release${items.length === 1 ? "" : "s"}</span>
    </div>
    <div class="release-list">
      ${items.length ? items.map((r) => renderReleaseCard(r, "h2")).join("\n") : `<div class="prose-card"><p>No approved releases in ${S.escapeHtml(cat)} yet. <a href="/submit/">Submit an announcement.</a></p></div>`}
    </div>
  </div>
  ${sidebar}
</div>`
      })
    );
    allUrls.push(`/category/${slug}/`);
  }

  // 4. Tag Pages & Tags Directory
  const tagMap = new Map();
  for (const r of releases) {
    for (const tag of r.tags || []) {
      const tSlug = S.slugify(tag);
      if (!tSlug) continue;
      if (!tagMap.has(tSlug)) tagMap.set(tSlug, { name: tag, slug: tSlug, items: [] });
      tagMap.get(tSlug).items.push(r);
    }
  }
  const tagsList = Array.from(tagMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const tagsDirCrumbs = [{ name: "Home", path: "/" }, { name: "Tags", path: "/tags/" }];
  writeOut(
    "tags/index.html",
    renderLayout({
      cfg,
      title: "Topic Tags",
      description: "Browse press releases by industry topic and tag.",
      canonicalPath: "/tags/",
      navActive: "tags",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, tagsDirCrumbs)],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(tagsDirCrumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header"><h1>Topic Tags</h1><span>${tagsList.length} topics</span></div>
    <div class="directory-grid">
      ${
        tagsList.length
          ? tagsList
              .map(
                (t) =>
                  `<a class="directory-item" href="/tag/${encodeURIComponent(t.slug)}/"><strong>${S.escapeHtml(t.name)}</strong><span>${t.items.length} release${t.items.length === 1 ? "" : "s"}</span></a>`
              )
              .join("")
          : '<div class="prose-card"><p>No tags published yet.</p></div>'
      }
    </div>
  </div>
  ${sidebar}
</div>`
    })
  );

  for (const t of tagsList) {
    const crumbs = [{ name: "Home", path: "/" }, { name: "Tags", path: "/tags/" }, { name: t.name, path: `/tag/${t.slug}/` }];
    writeOut(
      `tag/${t.slug}/index.html`,
      renderLayout({
        cfg,
        title: `Tag: ${t.name}`,
        description: `Press releases tagged with ${t.name} on ${cfg.SITE_NAME}.`,
        canonicalPath: `/tag/${t.slug}/`,
        navActive: "tags",
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header"><h1>Topic: ${S.escapeHtml(t.name)}</h1><span>${t.items.length} release${t.items.length === 1 ? "" : "s"}</span></div>
    <div class="release-list">${t.items.map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>
  </div>
  ${sidebar}
</div>`
      })
    );
    allUrls.push(`/tag/${t.slug}/`);
  }

  // 5. Company Pages & Company Directory
  const companyMap = new Map();
  for (const r of releases) {
    const cSlug = r.company_slug || S.slugify(r.company);
    if (!cSlug) continue;
    if (!companyMap.has(cSlug)) {
      companyMap.set(cSlug, { name: r.company, slug: cSlug, website: r.website, items: [] });
    }
    companyMap.get(cSlug).items.push(r);
  }
  const companiesList = Array.from(companyMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const compDirCrumbs = [{ name: "Home", path: "/" }, { name: "Companies", path: "/companies/" }];
  writeOut(
    "companies/index.html",
    renderLayout({
      cfg,
      title: "Issuing Companies",
      description: "Directory of organizations publishing announcements on Public PR Release.",
      canonicalPath: "/companies/",
      navActive: "companies",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, compDirCrumbs)],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(compDirCrumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header"><h1>Issuing Companies</h1><span>${companiesList.length} organizations</span></div>
    <div class="directory-grid">
      ${
        companiesList.length
          ? companiesList
              .map(
                (c) =>
                  `<a class="directory-item" href="/company/${encodeURIComponent(c.slug)}/"><strong>${S.escapeHtml(c.name)}</strong><span>${c.items.length} release${c.items.length === 1 ? "" : "s"}</span></a>`
              )
              .join("")
          : '<div class="prose-card"><p>No companies listed yet.</p></div>'
      }
    </div>
  </div>
  ${sidebar}
</div>`
    })
  );

  for (const c of companiesList) {
    const crumbs = [{ name: "Home", path: "/" }, { name: "Companies", path: "/companies/" }, { name: c.name, path: `/company/${c.slug}/` }];
    writeOut(
      `company/${c.slug}/index.html`,
      renderLayout({
        cfg,
        title: `${c.name} Press Releases`,
        description: `Official press releases and newsroom dispatches issued by ${c.name}.`,
        canonicalPath: `/company/${c.slug}/`,
        navActive: "companies",
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header"><h1>${S.escapeHtml(c.name)}</h1><span>${c.items.length} release${c.items.length === 1 ? "" : "s"}</span></div>
    <div class="release-list">${c.items.map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>
  </div>
  ${sidebar}
</div>`
      })
    );
    allUrls.push(`/company/${c.slug}/`);
  }

  // 6. Archive Pages (main + monthly)
  const monthMap = new Map();
  for (const r of releases) {
    const d = new Date(r.published_at || r.submitted_at || Date.now());
    const yyyy = String(d.getUTCFullYear());
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const key = `${yyyy}/${mm}`;
    const label = d.toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: "UTC" });
    if (!monthMap.has(key)) monthMap.set(key, { key, label, items: [] });
    monthMap.get(key).items.push(r);
  }
  const monthGroups = Array.from(monthMap.values());
  const archCrumbs = [{ name: "Home", path: "/" }, { name: "Archive", path: "/archive/" }];
  writeOut(
    "archive/index.html",
    renderLayout({
      cfg,
      title: "Press Release Archive",
      description: "Chronological archive of all published press releases.",
      canonicalPath: "/archive/",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, archCrumbs)],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(archCrumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header"><h1>Press Release Archive</h1><span>${releases.length} total</span></div>
    ${
      monthGroups.length
        ? monthGroups
            .map(
              (g) => `<section style="margin-bottom:2rem;">
  <h2 style="margin-bottom:0.85rem;"><a href="/archive/${g.key}/">${S.escapeHtml(g.label)}</a> (${g.items.length})</h2>
  <div class="release-list">${g.items.map((r) => renderReleaseCard(r, "h3")).join("\n")}</div>
</section>`
            )
            .join("")
        : '<div class="prose-card"><p>No archived releases yet.</p></div>'
    }
  </div>
  ${sidebar}
</div>`
    })
  );

  for (const g of monthGroups) {
    const crumbs = [{ name: "Home", path: "/" }, { name: "Archive", path: "/archive/" }, { name: g.label, path: `/archive/${g.key}/` }];
    writeOut(
      `archive/${g.key}/index.html`,
      renderLayout({
        cfg,
        title: `Archive: ${g.label}`,
        description: `Press releases published in ${g.label} on ${cfg.SITE_NAME}.`,
        canonicalPath: `/archive/${g.key}/`,
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="layout-grid">
  <div>
    <div class="section-header"><h1>Archive: ${S.escapeHtml(g.label)}</h1><span>${g.items.length} release${g.items.length === 1 ? "" : "s"}</span></div>
    <div class="release-list">${g.items.map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>
  </div>
  ${sidebar}
</div>`
      })
    );
    allUrls.push(`/archive/${g.key}/`);
  }

  // 7. Editorial, Submit, Admin, Fallback pages
  renderStaticPages(cfg, categoryCounts, activePromos);

  // 8. search-index.json
  const searchIndex = releases.map((r) => ({
    slug: r.slug,
    title: r.title,
    summary: r.summary,
    category: r.category,
    tags: r.tags || [],
    company: r.company,
    company_slug: r.company_slug || S.slugify(r.company),
    dateline: r.dateline || "",
    image_url: r.image_url || "",
    is_featured: Boolean(r.is_featured),
    published_at: r.published_at || r.submitted_at,
    excerpt: S.stripHtml(r.body).slice(0, 320)
  }));
  writeOut("search-index.json", JSON.stringify(searchIndex));

  // 9. sitemap.xml
  const sitemapEntries = allUrls
    .map((item) => {
      const p = typeof item === "string" ? item : item.path;
      const lastmod = typeof item === "object" && item.lastmod ? `<lastmod>${new Date(item.lastmod).toISOString().split("T")[0]}</lastmod>` : "";
      return `  <url><loc>${escapeXml(toAbsoluteUrl(cfg.SITE_URL, p))}</loc>${lastmod}</url>`;
    })
    .join("\n");
  writeOut(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`
  );

  // 10. robots.txt
  writeOut(
    "robots.txt",
    `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /release/

Sitemap: ${cfg.SITE_URL}/sitemap.xml
`
  );

  // 11. rss.xml
  const rssItems = releases
    .slice(0, 50)
    .map((r) => {
      const link = toAbsoluteUrl(cfg.SITE_URL, `/releases/${r.slug}/`);
      const pubDate = new Date(r.published_at || r.submitted_at || Date.now()).toUTCString();
      return `  <item>
    <title>${escapeXml(r.title)}</title>
    <link>${escapeXml(link)}</link>
    <guid isPermaLink="true">${escapeXml(link)}</guid>
    <pubDate>${escapeXml(pubDate)}</pubDate>
    <category>${escapeXml(r.category)}</category>
    <description>${escapeXml(r.summary)}</description>
  </item>`;
    })
    .join("\n");

  writeOut(
    "rss.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(cfg.SITE_NAME)}</title>
  <link>${escapeXml(cfg.SITE_URL)}</link>
  <description>Latest approved press releases distributed via ${escapeXml(cfg.SITE_NAME)}.</description>
  <language>en-us</language>
  <atom:link href="${escapeXml(cfg.SITE_URL)}/rss.xml" rel="self" type="application/rss+xml" />
${rssItems}
</channel>
</rss>
`
  );

  // 12. llms.txt
  const llmsReleases = releases
    .slice(0, 20)
    .map((r) => `- [${r.title}](${cfg.SITE_URL}/releases/${r.slug}/): ${r.summary} (${r.company}, ${r.category})`)
    .join("\n");

  writeOut(
    "llms.txt",
    `# ${cfg.SITE_NAME}

> Independent, free press release distribution wire hosted on GitHub Pages. All published dispatches undergo human editorial verification prior to publication and include structured NewsArticle metadata.

## Key Sections
- [Latest Wire](${cfg.SITE_URL}/): Most recent approved press releases and live search.
- [Submit a Press Release](${cfg.SITE_URL}/submit/): Free public submission form (no login required).
- [Submission Guidelines](${cfg.SITE_URL}/guidelines/): Formatting standards, link policy (rel="nofollow" by default), and prohibited content.
- [Editorial Policy](${cfg.SITE_URL}/editorial-policy/): Review workflow, corrections, and sponsored content labeling.
- [Archive](${cfg.SITE_URL}/archive/): Chronological archive of all published releases.
- [RSS Feed](${cfg.SITE_URL}/rss.xml): RSS 2.0 feed of latest announcements.

## Categories
${S.CATEGORIES.map((c) => `- [${c}](${cfg.SITE_URL}/category/${S.slugify(c)}/)`).join("\n")}

## Recent Approved Releases
${llmsReleases}
`
  );

  // 13. .nojekyll for GitHub Pages
  writeOut(".nojekyll", "");

  console.log(`Built ${releases.length} release page(s) and static assets into ${DIST_DIR}`);
}

build().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
