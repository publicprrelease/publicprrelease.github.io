// Data pages: RERA registrations by regulator, project fact sheets and the
// corrections log. Everything here is either the regulator's own guidance or a
// number the issuer published on this wire; nothing is inferred.
import fs from "node:fs";
import path from "node:path";
import { MAX_FACT_SHEET } from "../src/content/max-fact-sheet.mjs";

const REGULATORS = [
  {
    slug: "maharera",
    name: "MahaRERA",
    authority: "Maharashtra Real Estate Regulatory Authority",
    portal: "https://maharera.maharashtra.gov.in/",
    match: /MahaRERA/i,
    note: "MahaRERA publishes registered projects and agents on its own portal, searchable by registration number, promoter name or project name. It does not publish a machine-readable monthly list of new registrations, so this page lists the registrations we can source and says so rather than estimating a monthly count."
  },
  {
    slug: "haryana-rera",
    name: "HARERA",
    authority: "Haryana Real Estate Regulatory Authority",
    portal: "https://haryanarera.gov.in/",
    match: /Haryana/i,
    note: "HARERA publishes registered projects on its portal, and its Gurugram bench issues orders that are published separately. There is no open monthly feed of new registrations, so the numbers below are the ones named in issuers' releases on this wire, each with the release it came from."
  },
  {
    slug: "up-rera",
    name: "UP-RERA",
    authority: "Uttar Pradesh Real Estate Regulatory Authority",
    portal: "https://up-rera.in/",
    match: /Uttar Pradesh/i,
    note: "UP-RERA publishes project registrations and its quarterly and annual reports on its portal. A project can carry both a project number and a promoter number, which is why some projects list two."
  }
];

const verifySteps = (r) => [
  `Open the ${r.name} portal at <a href="${r.portal}" target="_blank" rel="noopener">${r.portal.replace("https://", "")}</a>.`,
  "Search by the registration number exactly as it is printed, including the slashes and the year.",
  "Check that the project name, the promoter's legal name and the location on the portal match the page you are reading.",
  "Check the status and the completion date the regulator holds, not the one in a brochure."
];

export function buildDataPages(ctx) {
  const { cfg, S, sitemapUrls, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd, contentDir, pageDate } = ctx;

  const readJson = (name, fallback) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(contentDir, name), "utf8"));
    } catch (err) {
      return fallback;
    }
  };
  const factsheets = readJson("factsheets.json", []);
  const clients = readJson("clients.json", { brands: [] });
  const clientBrands = (clients.brands || []).map((b) => b.toLowerCase());
  const lastmod = cfg.CONTENT_DATE || new Date().toISOString().slice(0, 10);

  const write = (urlPath, title, description, crumbs, body, extraLd = []) => {
    const html = renderLayout({
      cfg,
      title,
      description,
      canonicalPath: urlPath,
      jsonLdBlocks: [...extraLd, buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
      bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<article class="card prose-card">
${body}
</article>`
    });
    writeOut(`${urlPath.replace(/^\//, "")}index.html`, html);
    sitemapUrls.push({ path: urlPath, lastmod: typeof pageDate === "function" ? pageDate(urlPath, lastmod) : lastmod });
  };

  const sheetRows = factsheets
    .map(
      (f) => `<tr>
      <td><strong>${S.escapeHtml(f.project)}</strong></td>
      <td>${S.escapeHtml(f.developer)}</td>
      <td><code>${S.escapeHtml(f.rera_number)}</code></td>
      <td>${S.escapeHtml(f.location)}</td>
      <td>${S.escapeHtml(f.sizes)}</td>
      <td>${S.escapeHtml(f.status)}</td>
      <td><a href="${S.escapeHtml(f.source_url)}" rel="nofollow">Issuer release</a><br><span class="muted">${S.escapeHtml(f.source_note)}</span></td>
    </tr>`
    )
    .join("\n");

  const reraRows = (r) =>
    factsheets
      .filter((f) => r.match.test(f.rera_authority || ""))
      .map(
        (f) => `<tr>
      <td><strong>${S.escapeHtml(f.project)}</strong><br><span class="muted">${S.escapeHtml(f.developer)}</span></td>
      <td><code>${S.escapeHtml(f.rera_number)}</code></td>
      <td>${S.escapeHtml(f.location)}</td>
      <td>${S.escapeHtml(f.status)}</td>
      <td><a href="${S.escapeHtml(f.source_url)}" rel="nofollow">Release</a><br><span class="muted">${S.escapeHtml(f.source_note)}</span></td>
    </tr>`
      )
      .join("\n");

  const indexRows = REGULATORS.map((r) => {
    const n = factsheets.filter((f) => r.match.test(f.rera_authority || "")).length;
    return `<li><a href="/rera/${r.slug}/">${S.escapeHtml(r.name)}</a>, ${S.escapeHtml(r.authority)}: ${n} registration${n === 1 ? "" : "s"} listed.</li>`;
  }).join("\n");

  write(
    "/rera/",
    "RERA registrations by regulator",
    "How to verify a RERA registration with MahaRERA, HARERA and UP-RERA, and the registration numbers we can source.",
    [{ name: "Home", path: "/" }, { name: "RERA registrations", path: "/rera/" }],
    `<h1 class="page-title">RERA registrations</h1>
<p class="lead">Every project sold in India has to be registered with its state regulator before it can be advertised. This section explains how to check a registration yourself, and lists the registrations named in releases on this wire.</p>
<h2>By regulator</h2>
<ul>${indexRows}</ul>
<h2>What we do not publish</h2>
<p>No monthly count of new registrations. None of these three regulators publishes a machine-readable feed of new registrations, and a figure built out of press coverage would be a guess dressed up as data. What we publish is the registration number for each project we have a sourced record of, so a buyer can check it at the source.</p>
<h2>Fact sheets</h2>
<p>Developer, RERA number, location, sizes and status for each project, in one format, on <a href="/fact-sheets/">the fact sheets page</a>. Every row is marked issuer-supplied.</p>`,
    [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "RERA registrations", url: cfg.SITE_URL + "/rera/", isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" } }]
  );

  for (const r of REGULATORS) {
    const rows = reraRows(r);
    const count = factsheets.filter((f) => r.match.test(f.rera_authority || "")).length;
    write(
      `/rera/${r.slug}/`,
      `${r.name} registrations`,
      `How to verify a ${r.name} registration, with the registration numbers sourced from releases on this wire.`,
      [{ name: "Home", path: "/" }, { name: "RERA registrations", path: "/rera/" }, { name: r.name, path: `/rera/${r.slug}/` }],
      `<h1 class="page-title">${S.escapeHtml(r.name)} registrations</h1>
<p class="lead">${S.escapeHtml(r.authority)}. This page explains how to check a registration at the regulator, then lists the numbers we can source.</p>
<h2>How to verify a registration</h2>
<ol>${verifySteps(r).map((step) => `<li>${step}</li>`).join("\n")}</ol>
<h2>What the regulator publishes</h2>
<p>${S.escapeHtml(r.note)}</p>
<h2>Registrations we can source (${count})</h2>
${
  rows
    ? `<table class="credit-table"><thead><tr><th>Project</th><th>Registration number</th><th>Location</th><th>Status as stated</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>
<p class="muted" style="font-size:0.9rem;">These numbers come from the issuer's own release on this wire, with the release and its date in the last column. ${S.escapeHtml(cfg.SITE_NAME)} has not checked them against the regulator's portal. Treat the portal as the authority.</p>`
    : `<p>No registration number for this regulator has been published in a release on this wire yet. That is a gap in our record, not a statement that no projects are registered.</p>`
}`,
      [{ "@context": "https://schema.org", "@type": "WebPage", name: `${r.name} registrations`, url: cfg.SITE_URL + `/rera/${r.slug}/`, isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" } }]
    );
  }

  write(
    "/fact-sheets/",
    "Project fact sheets",
    "Developer, RERA number, location, sizes and status for the projects covered on NewsPRly, in one format.",
    [{ name: "Home", path: "/" }, { name: "Fact sheets", path: "/fact-sheets/" }],
    `<h1 class="page-title">Project fact sheets</h1>
<p class="lead">One row per project, the same facts in the same order every time: developer, RERA number, location, sizes, status, and the release the facts came from.</p>
<p><span class="badge badge-sponsored">Issuer-supplied</span> Every row is taken from a release the developer published on this wire. We have not independently verified the figures, and where a release does not state a fact we say so rather than filling it in. The link in the last column is not a followed link.</p>
<table class="credit-table">
  <thead><tr><th>Project</th><th>Developer</th><th>RERA number</th><th>Location</th><th>Sizes</th><th>Status as stated</th><th>Source</th></tr></thead>
  <tbody>${sheetRows}</tbody>
</table>
<p class="muted" style="font-size:0.9rem;">Check any number on the regulator's own portal: <a href="/rera/">RERA registrations by regulator</a>.</p>
<p>All the Max Estates projects in Delhi NCR are on one page: <a href="/max-estates-delhi-ncr-fact-sheet/">Max Estates projects in Delhi NCR: fact sheet</a>.</p>`,
    [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Project fact sheets", url: cfg.SITE_URL + "/fact-sheets/", isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" } }]
  );

  // Max Estates projects in Delhi NCR, on one page, in the client's own words.
  // Facts only: no prices, no possession dates, no awards, no claims.
  const sheet = MAX_FACT_SHEET;
  const outbound = (href, label) =>
    `<a href="${S.escapeHtml(href)}" target="_blank" rel="nofollow sponsored noopener">${S.escapeHtml(label)}</a>`;
  const residentialRows = sheet.residential
    .map(
      (p) => `<tr>
      <td><strong>${S.escapeHtml(p.project)}</strong></td>
      <td>${S.escapeHtml(p.location)}</td>
      <td><code>${S.escapeHtml(p.rera)}</code></td>
      <td>${outbound(p.page, `${p.project} on maxestates.in`)}</td>
    </tr>`
    )
    .join("\n");
  const officeRows = sheet.offices
    .map(
      (p) => `<tr>
      <td><strong>${S.escapeHtml(p.project)}</strong></td>
      <td>${S.escapeHtml(p.location)}</td>
      <td>${outbound(p.page, `${p.project} on maxestates.in`)}</td>
    </tr>`
    )
    .join("\n");
  const stepRows = sheet.reraSteps
    .map((step) =>
      step.href
        ? `<li>${S.escapeHtml(step.text)} ${outbound(step.href, step.label)}${step.tail || ""}</li>`
        : `<li>${S.escapeHtml(step.text)}</li>`
    )
    .join("\n");
  const faqHtml = sheet.faqs
    .map((f) => `<h3>${S.escapeHtml(f.q)}</h3>
<p>${S.escapeHtml(f.a)}</p>`)
    .join("\n");

  write(
    sheet.path,
    sheet.title,
    sheet.description,
    [{ name: "Home", path: "/" }, { name: "Fact sheets", path: "/fact-sheets/" }, { name: "Max Estates in Delhi NCR", path: sheet.path }],
    `<h1 class="page-title">${S.escapeHtml(sheet.title)}</h1>
<p class="lead">${sheet.intro.map((sentence) => S.escapeHtml(sentence)).join(" ")}</p>
<h2>Residential projects</h2>
<div class="table-scroll">
<table class="credit-table">
  <thead><tr><th>Project</th><th>Location</th><th>RERA number</th><th>Official page</th></tr></thead>
  <tbody>${residentialRows}</tbody>
</table>
</div>
<h2>Office projects</h2>
<div class="table-scroll">
<table class="credit-table">
  <thead><tr><th>Project</th><th>Location</th><th>Official page</th></tr></thead>
  <tbody>${officeRows}</tbody>
</table>
</div>
<h2>How to check a RERA number</h2>
<ol>${stepRows}</ol>
<h2>FAQs</h2>
${faqHtml}`,
    [
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: sheet.title,
        url: cfg.SITE_URL + sheet.path,
        isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: cfg.SITE_URL + "/" }
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: sheet.faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a }
        }))
      }
    ]
  );

  write(
    "/corrections/",    "Corrections",
    "Every correction NewsPRly has made, what changed and when, and how to ask for one.",
    [{ name: "Home", path: "/" }, { name: "Corrections", path: "/corrections/" }],
    `<h1 class="page-title">Corrections</h1>
<p class="lead">When we get something wrong we fix it and record it here, with the date and what changed. The corrected page keeps its address and carries the change, so a reader who saw the earlier version can see what moved.</p>
<h2>How to ask for a correction</h2>
<ol>
  <li>Email <a href="mailto:deskpr@zohomail.in">deskpr@zohomail.in</a> with the page address and the sentence you are querying.</li>
  <li>Say what the correct fact is, and link the source that shows it where you can.</li>
  <li>We reply once we have checked it. If the correction holds, the page is updated and the change is logged below.</li>
</ol>
<h2>What we will not do</h2>
<p>We do not remove a story because its subject dislikes it, and we do not quietly rewrite an issuer's claims. A release that is wrong is corrected on the release page with a note, because the issuer is the author of it.</p>
<h2>Log</h2>
<p>No corrections have been issued to date. This page will be updated the first time a correction is made.</p>`
  );

  return { clientBrands };
}
