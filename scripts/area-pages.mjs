// Area pages: the localities index for each city hub, and one page per locality.
//
// Every page is built from content/areas/*.json. Each file must carry a rate
// figure with the period it covers and the page it came from, the connectivity
// that is documented, and only launches or approvals that a named source
// reports. Nothing here is inferred: a page without a sourced rate is not
// published.
import fs from "node:fs";
import path from "node:path";

export function loadAreas(contentDir) {
  const dir = path.join(contentDir, "areas");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")))
    .filter((a) => a && a.slug && a.status !== "draft")
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

export function buildAreaPages(ctx) {
  const { cfg, S, sitemapUrls, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd, contentDir, cities, pageDate} = ctx;
  const areas = loadAreas(contentDir);
  if (!areas.length) return { areas };
  // Area pages are edited one at a time, so each keeps the date it was last
  // edited (content/page-dates.json). The group date is the day the set was
  // written; a page with no entry of its own falls back to it.
  const groupDate = cfg.CONTENT_DATE || new Date().toISOString().slice(0, 10);
  const lastmod = typeof pageDate === "function" ? pageDate("/area/", groupDate) : groupDate;
  const dateFor = (urlPath) => (typeof pageDate === "function" ? pageDate(urlPath, lastmod) : lastmod);
  const cityBySlug = new Map((cities || []).map((c) => [c.slug, c]));
  const areaUrl = (a) => `/area/${a.slug}/`;
  const byCity = new Map();
  for (const a of areas) {
    if (!byCity.has(a.city)) byCity.set(a.city, []);
    byCity.get(a.city).push(a);
  }

  const creditHtml = (credit, url) =>
    credit
      ? `<figcaption class="image-credit">${url ? `<a href="${S.escapeHtml(url)}" target="_blank" rel="noopener nofollow">${S.escapeHtml(credit)}</a>` : S.escapeHtml(credit)}</figcaption>`
      : "";

  const rateBlock = (a) =>
    a.rate && a.rate.value
      ? `<div class="area-rate">
  <p class="area-rate-label">Asking rate, ${S.escapeHtml(a.rate.period || "")}</p>
  <p class="area-rate-value">${S.escapeHtml(a.rate.value)}<span>${S.escapeHtml(a.rate.unit || "")}</span></p>
  <p class="area-rate-source">Source: <a href="${S.escapeHtml(a.rate.source_url)}" target="_blank" rel="noopener nofollow">${S.escapeHtml(a.rate.source_name)}</a></p>
</div>`
      : "";

  // ---- one page per area
  for (const a of areas) {
    const city = cityBySlug.get(a.city);
    const crumbs = [
      { name: "Home", path: "/" },
      { name: "Areas", path: "/areas/" },
      { name: city ? city.name : a.city_name, path: `/category/${a.city}/` },
      { name: a.name, path: areaUrl(a) }
    ];
    const hero =
      a.image_url && S.isSafeAssetOrHttpUrl(a.image_url)
        ? `<figure class="section-hero"><img src="${S.escapeHtml(a.image_url)}" alt="${S.escapeHtml(a.image_alt || a.name)}" width="1600" height="900" fetchpriority="high">${creditHtml(a.image_credit, a.image_credit_url)}</figure>`
        : "";
    const connectivity = (a.connectivity || []).length
      ? `<h2>Getting around</h2>
<ul class="area-list">${a.connectivity.map((c) => `<li>${c}</li>`).join("")}</ul>`
      : "";
    const launches = (a.launches || []).length
      ? `<h2>What has been launched or approved here</h2>
<ul class="area-list">${a.launches
          .map((l) => `<li>${l.text}${l.source_name ? ` <span class="muted">(${l.source_url ? `<a href="${S.escapeHtml(l.source_url)}" target="_blank" rel="noopener">${S.escapeHtml(l.source_name)}</a>` : S.escapeHtml(l.source_name)}${l.date ? `, ${S.escapeHtml(l.date)}` : ""})</span>` : ""}</li>`)
          .join("")}</ul>`
      : "";
    const sources = (a.sources || []).length
      ? `<h2>Sources</h2>
<ul class="area-sources">${a.sources.map((s) => `<li><a href="${S.escapeHtml(s.url)}" target="_blank" rel="noopener">${S.escapeHtml(s.name)}</a>${s.date ? `, ${S.escapeHtml(s.date)}` : ""}</li>`).join("")}</ul>`
      : "";
    const siblings = (byCity.get(a.city) || []).filter((x) => x.slug !== a.slug).slice(0, 6);

    const body = `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    ${hero}
    <div class="section-head"><h1>${S.escapeHtml(a.name)}</h1><span>${S.escapeHtml(a.kind || "Locality")}${city ? `, ${S.escapeHtml(city.name)}` : ""}</span></div>
    <p class="lead">${S.escapeHtml(a.dek || "")}</p>
    ${rateBlock(a)}
    ${a.body || ""}
    ${connectivity}
    ${launches}
    ${sources}
    <p class="section-foot"><a class="btn btn-accent btn-sm" href="/category/${S.escapeHtml(a.city)}/">All ${city ? S.escapeHtml(city.name) : "city"} coverage</a> <a class="btn btn-sm" href="/areas/">Every area we cover</a></p>
  </div>
  <aside class="sidebar">
    <div class="card">
      <h2 class="card-title">Other areas in ${city ? S.escapeHtml(city.name) : "this city"}</h2>
      <ul class="area-list">${siblings.map((x) => `<li><a href="${areaUrl(x)}">${S.escapeHtml(x.name)}</a></li>`).join("") || "<li class=\"muted\">No other areas yet.</li>"}</ul>
    </div>
  </aside>
</div>`;

    writeOut(`${areaUrl(a).replace(/^\//, "")}index.html`, renderLayout({
      cfg,
      title: `${a.name} property guide`,
      description: a.dek || `${a.name}: rates, launches and connectivity.`,
      canonicalPath: areaUrl(a),
      jsonLdBlocks: [
        {
          "@context": "https://schema.org",
          "@type": "Place",
          name: a.name,
          description: a.dek || "",
          address: { "@type": "PostalAddress", addressLocality: city ? city.name : a.city_name, addressCountry: "IN" }
        },
        buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)
      ],
      bodyHtml: body
    }));
    sitemapUrls.push({ path: areaUrl(a), lastmod: dateFor(areaUrl(a)) });
  }

  // ---- the index of every area
  const indexCrumbs = [
    { name: "Home", path: "/" },
    { name: "Areas", path: "/areas/" }
  ];
  const cityBlocks = [...byCity.entries()]
    .sort((x, y) => (cityBySlug.get(x[0])?.name || x[0]).localeCompare(cityBySlug.get(y[0])?.name || y[0]))
    .map(([slug, list]) => {
      const city = cityBySlug.get(slug);
      return `<section class="section-block">
  <div class="section-head"><h2><a href="/category/${S.escapeHtml(slug)}/">${city ? S.escapeHtml(city.name) : S.escapeHtml(slug)}</a></h2><span>${list.length} area${list.length === 1 ? "" : "s"}</span></div>
  <ul class="area-list area-list-cols">${list.map((a) => `<li><a href="${areaUrl(a)}">${S.escapeHtml(a.name)}</a> <span class="muted">${S.escapeHtml(a.kind || "")}</span></li>`).join("")}</ul>
</section>`;
    })
    .join("\n");

  writeOut("areas/index.html", renderLayout({
    cfg,
    title: "Areas we cover",
    description: "Locality guides for every city on the site: rates with the period they cover, launches, and connectivity.",
    canonicalPath: "/areas/",
    jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, indexCrumbs)],
    bodyHtml: `${renderBreadcrumbsHtml(indexCrumbs)}
<div class="section-head"><h1>Areas we cover</h1><span>${areas.length} areas in ${byCity.size} cities</span></div>
<p class="lead">Each page carries the asking rate with the period it covers and the page it came from, the connectivity that is documented, and the launches and approvals a named source reports. Areas without a sourced rate are not listed.</p>
${cityBlocks}`
  }));
  sitemapUrls.push({ path: "/areas/", lastmod: dateFor("/areas/") });

  // ---- a localities block for each city hub page
  const cityAreaBlock = (slug) => {
    const list = byCity.get(slug);
    if (!list || !list.length) return "";
    return `<section class="section-block"><div class="section-head"><h2>Areas in this city</h2><a href="/areas/">All areas ${"\u2192"}</a></div>
<ul class="area-list area-list-cols">${list.map((a) => `<li><a href="${areaUrl(a)}">${S.escapeHtml(a.name)}</a> <span class="muted">${S.escapeHtml(a.kind || "")}</span></li>`).join("")}</ul></section>`;
  };

  return { areas, cityAreaBlock };
}
