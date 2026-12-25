// Extra site pages: blog index, author page, AI info, entity map (HTML + JSON), HTML sitemap.
import { TRAFFIC_GUIDES } from "../src/content/guides.mjs";
import { CONTRIBUTOR, contributorAiInfoSection, contributorEntityRecord, contributorEntityHtml, renderContributorDesk } from "../src/content/contributor.mjs";
import { DESK_NOTE } from "../src/content/desk-note.mjs";
import { seasonActive } from "./seasonal.mjs";

const PAGE_LABELS = {
  "/": "Latest releases",
  "/newswire/": "Newswire",
  "/categories/": "Categories",
  "/submit/": "Submit a release",
  "/about/": "About",
  "/guidelines/": "Submission guidelines",
  "/editorial-policy/": "Editorial policy",
  "/contact/": "Contact",
  "/privacy/": "Privacy policy",
  "/terms/": "Terms and conditions",
  "/archive/": "Release archive",
  "/tags/": "Tags",
  "/blog/": "Blog",
  "/author/editorial-desk/": "Editorial desk (author)",
  "/write-for-us/": "Write for us",
  "/ai-info/": "AI info",
  "/entitymap/": "Entity map",
  "/sitemap/": "Sitemap"
};

export function buildExtraPages(ctx) {
  const { cfg, releases, sitemapUrls, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd, escapeXml, S } = ctx;
  const esc = S.escapeHtml;
  const site = cfg.SITE_URL;
  const real = releases.filter((r) => !r.is_demo);
  const today = new Date().toISOString().split("T")[0];

  // Companies derived from releases
  const companies = new Map();
  for (const r of real) {
    if (!r.company_slug) continue;
    if (!companies.has(r.company_slug)) {
      companies.set(r.company_slug, { slug: r.company_slug, name: r.company, website: r.website || null, about: r.company_about || "", releases: [] });
    }
    companies.get(r.company_slug).releases.push(r);
  }
  const cats = new Map();
  for (const r of real) cats.set(r.category, (cats.get(r.category) || 0) + 1);

  // ---------- A note from the desk (season only) ----------
  if (seasonActive()) {
    const noteCrumbs = [{ name: "Home", path: "/" }, { name: "A note from the desk", path: DESK_NOTE.path }];
    writeOut(
      "from-the-desk/index.html",
      renderLayout({
        cfg,
        title: DESK_NOTE.title,
        description: DESK_NOTE.description,
        canonicalPath: DESK_NOTE.path,
        jsonLdBlocks: [buildBreadcrumbJsonLd(site, noteCrumbs)],
        bodyHtml: `${renderBreadcrumbsHtml(noteCrumbs)}
<section class="section-block">
  <div class="section-head"><p class="cat-label">From the desk</p><h1 class="page-title">${esc(DESK_NOTE.title)}</h1></div>
  <p class="lead">${esc(DESK_NOTE.description)}</p>
  <figure class="article-hero"><img src="${DESK_NOTE.image}" alt="${esc(DESK_NOTE.imageAlt)}" width="1200" height="675" fetchpriority="high"><figcaption class="image-credit">${esc(DESK_NOTE.credit)}</figcaption></figure>
  ${DESK_NOTE.body.map((p) => `<p>${p}</p>`).join("\n  ")}
  <p class="source-line">${esc(DESK_NOTE.signoff)} <a href="/christmas-and-new-year/">Christmas and New Year in Indian real estate</a></p>
</section>`
      })
    );
    if (!sitemapUrls.some((u) => u.path === DESK_NOTE.path)) sitemapUrls.push({ path: DESK_NOTE.path, lastmod: today });
  }

  // ---------- Blog index and author ----------
  const blogCrumbs = [{ name: "Home", path: "/" }, { name: "Blog", path: "/blog/" }];
  const postRows = TRAFFIC_GUIDES.map(
    (g) => `<article class="feed-row" style="padding:1.1rem 0;border-bottom:1px solid var(--line, #d9dee6);">
  <div class="release-card-meta"><span class="cat-label">Guide</span></div>
  <h2 class="release-card-title"><a href="${g.path}">${esc(g.title)}</a></h2>
  <p class="release-card-summary">${esc(g.description)}</p>
  <p class="release-card-byline"><a href="/author/editorial-desk/">${esc(cfg.EDITOR_NAME)}</a> &middot; <time datetime="${g.publishedAt}">${esc(S.formatDate(g.publishedAt))}</time></p>
</article>`
  ).join("\n");
  writeOut(
    "blog/index.html",
    renderLayout({
      cfg,
      title: "Blog",
      description: "Guides from the editorial desk on writing, formatting and distributing press releases.",
      canonicalPath: "/blog/",
      jsonLdBlocks: [buildBreadcrumbJsonLd(site, blogCrumbs)],
      bodyHtml: `${renderBreadcrumbsHtml(blogCrumbs)}
<section class="section-block">
  <div class="section-head"><h1 class="page-title">Blog</h1></div>
  <p class="lead">Working notes and guides from the editorial desk, for people who write and send press releases.</p>
  ${postRows}
</section>`
    })
  );

  const authorCrumbs = [{ name: "Home", path: "/" }, { name: "Blog", path: "/blog/" }, { name: "Editorial desk", path: "/author/editorial-desk/" }];
  writeOut(
    "author/editorial-desk/index.html",
    renderLayout({
      cfg,
      title: "Editorial desk",
      description: `Posts by the ${cfg.SITE_NAME} editorial desk.`,
      canonicalPath: "/author/editorial-desk/",
      jsonLdBlocks: [
        buildBreadcrumbJsonLd(site, authorCrumbs),
        { "@context": "https://schema.org", "@type": "Person", name: cfg.EDITOR_NAME, url: `${site}/author/editorial-desk/`, worksFor: { "@type": "Organization", name: cfg.SITE_NAME, url: site } }
      ],
      bodyHtml: `${renderBreadcrumbsHtml(authorCrumbs)}
<section class="section-block">
  <div class="section-head"><h1 class="page-title">${esc(cfg.EDITOR_NAME)}</h1></div>
  <p class="lead">The editorial desk of ${esc(cfg.SITE_NAME)} reviews submitted releases and writes the guides below. Questions go to <a href="mailto:deskpr@zohomail.in">deskpr@zohomail.in</a>.</p>
  <h2>Posts</h2>
  ${postRows}
</section>`
    })
  );

  // ---------- AI info ----------
  const aiCrumbs = [{ name: "Home", path: "/" }, { name: "AI info", path: "/ai-info/" }];
  const catList = [...cats.entries()].map(([c, n]) => `<li>${esc(c)} (${n})</li>`).join("");
  writeOut(
    "ai-info/index.html",
    renderLayout({
      cfg,
      title: "AI info",
      description: `What ${cfg.SITE_NAME} is, what it publishes, and where machine-readable versions of the site live.`,
      canonicalPath: "/ai-info/",
      jsonLdBlocks: [
        buildBreadcrumbJsonLd(site, aiCrumbs),
        { "@context": "https://schema.org", "@type": "WebPage", name: "AI info", url: `${site}/ai-info/`, isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: site } }
      ],
      bodyHtml: `${renderBreadcrumbsHtml(aiCrumbs)}
<article class="card prose-card">
  <h1 class="page-title">AI info</h1>
  <p class="lead">A plain description of ${esc(cfg.SITE_NAME)} for search engines, assistants and anyone building on top of public web data.</p>
  <h2>What this site is</h2>
  <p>${esc(cfg.SITE_NAME)} is a newsroom for company announcements. Organizations submit press releases, an editor reviews each one, and approved releases are published as static pages with a company page, category and tags.</p>
  <h2>How to read the content</h2>
  <ul>
    <li>Every release is a statement from the organization named on the page. It is not the site's own reporting.</li>
    <li>Release pages show the dateline, issuer, publication date and the editor who reviewed them.</li>
    <li>Every release names the organization that issued it and links that organization's website. Where the issuer supplied a media contact, the page shows the name and the number or address; where none was supplied, the page says so rather than inventing one.</li>
    <li>Where an external source or original announcement exists, the release links it under Attribution.</li>
    <li>Figures, quotes and images are the responsibility of the issuing organization. Editorial review checks publication standards, not the truth of every claim.</li>
    <li>Paid placements are labelled "Sponsored" and carry rel="sponsored".</li>
  </ul>
${contributorAiInfoSection(esc, cfg.SITE_NAME)}  <h2>Current sections</h2>
  <ul>${catList || "<li>Releases are added as they are approved.</li>"}</ul>
  <h2>Machine-readable files</h2>
  <ul>
    <li><a href="/entitymap/">Entity map</a> and its JSON version, <a href="/entitymap.json">/entitymap.json</a>: organizations, categories and page types on this site.</li>
    <li><a href="/llms.txt">llms.txt</a>: short index of the main pages.</li>
    <li><a href="/llms-full.txt">llms-full.txt</a>: every release in full, in one plain-text file, newest first.</li>
    <li><a href="/rss.xml">RSS feed</a> of published releases.</li>
    <li><a href="/sitemap.xml">Sitemap XML</a> and <a href="/sitemap/">Sitemap HTML</a>.</li>
  </ul>
  <h2>Citing and reuse</h2>
  <p>When you quote a release, name the issuing organization and link to the release page. For corrections or removal requests, email <a href="mailto:deskpr@zohomail.in">deskpr@zohomail.in</a>.</p>
</article>`
    })
  );

  // ---------- Entity map ----------
  const entities = {
    "@context": "https://schema.org",
    generated: today,
    site: { name: cfg.SITE_NAME, url: site, type: "NewsMediaOrganization" },
    pages: Object.entries(PAGE_LABELS).map(([path, name]) => ({ name, url: `${site}${path}` })),
    categories: [...cats.entries()].map(([name, count]) => ({ name, releases: count })),
    organizations: [...companies.values()].map((c) => ({
      name: c.name,
      newsroomPage: `${site}/company/${c.slug}/`,
      website: c.website,
      description: c.about,
      releases: c.releases.map((r) => ({ title: r.title, url: `${site}/releases/${r.slug}/`, published: (r.published_at || "").slice(0, 10), category: r.category }))
    })),
    guides: TRAFFIC_GUIDES.map((g) => ({ title: g.title, url: `${site}${g.path}`, updated: g.updatedAt })),
    contributorDesk: contributorEntityRecord(site)
  };
  writeOut("entitymap.json", JSON.stringify(entities, null, 2) + "\n");

  const emCrumbs = [{ name: "Home", path: "/" }, { name: "Entity map", path: "/entitymap/" }];
  const orgHtml = [...companies.values()]
    .map(
      (c) => `<section style="padding:1rem 0;border-bottom:1px solid var(--line, #d9dee6);">
  <h3><a href="/company/${esc(c.slug)}/">${esc(c.name)}</a></h3>
  <p>${esc(c.about)}${c.website ? ` Website: <a href="${esc(c.website)}" rel="noopener">${esc(c.website.replace(/^https?:\/\//, ""))}</a>` : ""}</p>
  <ul>${c.releases.map((r) => `<li><a href="/releases/${esc(r.slug)}/">${esc(r.title)}</a></li>`).join("")}</ul>
</section>`
    )
    .join("\n");
  writeOut(
    "entitymap/index.html",
    renderLayout({
      cfg,
      title: "Entity map",
      description: `Organizations, categories and page types published on ${cfg.SITE_NAME}.`,
      canonicalPath: "/entitymap/",
      jsonLdBlocks: [buildBreadcrumbJsonLd(site, emCrumbs)],
      bodyHtml: `${renderBreadcrumbsHtml(emCrumbs)}
<article class="card prose-card">
  <h1 class="page-title">Entity map</h1>
  <p class="lead">Who and what appears on this site, with links to each newsroom page. The same data is available as <a href="/entitymap.json">JSON</a>.</p>
  <h2>Organizations</h2>
  ${orgHtml || "<p>No organizations yet.</p>"}
  <h2>Categories</h2>
  <ul>${[...cats.keys()].map((c) => `<li><a href="/category/${esc(S.slugify ? S.slugify(c) : c.toLowerCase().replace(/[^a-z0-9]+/g, "-"))}/">${esc(c)}</a></li>`).join("")}</ul>
${contributorEntityHtml(esc)}  <h2>Page types</h2>
  <ul>${Object.entries(PAGE_LABELS).map(([p, n]) => `<li><a href="${p}">${esc(n)}</a></li>`).join("")}</ul>
</article>`
    })
  );

  // ---------- Contributor desk page (/write-for-us/) ----------
  // The page and its entity data are rendered here, inside the normal build, so
  // no shared template has to change. The references that live in shared
  // templates (footer link, About paragraph, guidelines link, sitemap.xml and
  // the llms files) are added by scripts/contributor-post.mjs after the build.
  renderContributorDesk({ cfg, S, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd });
  if (!sitemapUrls.some((u) => u.path === CONTRIBUTOR.path)) sitemapUrls.push({ path: CONTRIBUTOR.path, lastmod: today });

  // ---------- Register new URLs, then HTML sitemap ----------
  for (const p of ["/blog/", "/author/editorial-desk/", "/ai-info/", "/entitymap/", "/sitemap/"]) {
    if (!sitemapUrls.some((u) => u.path === p)) sitemapUrls.push({ path: p, lastmod: today });
  }
  // /entitymap.json stays linked from the entity map page but is not a sitemap URL: Google does not index JSON files.

  const titleByPath = new Map(Object.entries(PAGE_LABELS));
  for (const g of TRAFFIC_GUIDES) titleByPath.set(g.path, g.title);
  for (const r of releases) titleByPath.set(`/releases/${r.slug}/`, r.title);
  for (const c of companies.values()) titleByPath.set(`/company/${c.slug}/`, `${c.name} newsroom`);
  const groups = [
    ["Main pages", (p) => Object.prototype.hasOwnProperty.call(PAGE_LABELS, p)],
    ["Guides", (p) => TRAFFIC_GUIDES.some((g) => g.path === p)],
    ["Releases", (p) => p.startsWith("/releases/")],
    ["Company newsrooms", (p) => p.startsWith("/company/")],
    ["Categories", (p) => p.startsWith("/category/")],
    ["Tags", (p) => p.startsWith("/tag/")],
    ["Archive", (p) => p.startsWith("/archive/") && p !== "/archive/"]
  ];
  const smCrumbs = [{ name: "Home", path: "/" }, { name: "Sitemap", path: "/sitemap/" }];
  const seen = new Set();
  const smHtml = groups
    .map(([label, test]) => {
      const rows = sitemapUrls.filter((u) => test(u.path) && !seen.has(u.path));
      rows.forEach((u) => seen.add(u.path));
      if (!rows.length) return "";
      return `<h2>${esc(label)}</h2><ul>${rows
        .map((u) => `<li><a href="${esc(u.path)}">${esc(titleByPath.get(u.path) || u.path.replace(/\//g, " ").trim() || u.path)}</a></li>`)
        .join("")}</ul>`;
    })
    .join("\n");
  writeOut(
    "sitemap/index.html",
    renderLayout({
      cfg,
      title: "Sitemap",
      description: `Every indexed page on ${cfg.SITE_NAME}.`,
      canonicalPath: "/sitemap/",
      jsonLdBlocks: [buildBreadcrumbJsonLd(site, smCrumbs)],
      bodyHtml: `${renderBreadcrumbsHtml(smCrumbs)}
<article class="card prose-card">
  <h1 class="page-title">Sitemap</h1>
  <p class="lead">All indexed pages. The XML version for crawlers is at <a href="/sitemap.xml">/sitemap.xml</a>.</p>
  ${smHtml}
</article>`
    })
  );
}
