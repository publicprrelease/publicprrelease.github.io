// Post-build step for the contributor desk (/write-for-us/).
//
// The page itself, its JSON-LD and its entity records are produced by the normal
// build (scripts/extra-pages.mjs calls renderContributorDesk). What is left are
// the references that sit inside shared templates: the footer link on every
// page, the About paragraph, the guidelines cross-link, the sitemap.xml entry
// and the two llms files. This step adds them to the generated output so no
// shared template has to change. It is idempotent: run it twice and nothing
// doubles.

import fs from "node:fs";
import path from "node:path";
import { CONTRIBUTOR, DESK_EMAIL, contributorLlmsText } from "../src/content/contributor.mjs";

const DIST = path.resolve(import.meta.dirname, "..", "dist");
const SITE_URL = "https://publicprrelease.github.io";
const TODAY = new Date().toISOString().split("T")[0];

const readText = (rel) => fs.readFileSync(path.join(DIST, rel), "utf8");
const writeText = (rel, text) => fs.writeFileSync(path.join(DIST, rel), text, "utf8");

function walkHtml(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, out);
    else if (entry.name.endsWith(".html")) out.push(full);
  }
  return out;
}

// 1. Footer link, on every page that carries the desk column.
const FOOTER_ANCHOR = '<li><a href="/authors/">Authors</a></li>';
const FOOTER_ADD = '\n            <li><a href="/write-for-us/">Write for us</a></li>';
let footerCount = 0;
for (const file of walkHtml(DIST)) {
  const html = fs.readFileSync(file, "utf8");
  if (!html.includes(FOOTER_ANCHOR)) continue;
  if (html.includes(FOOTER_ANCHOR + FOOTER_ADD)) continue;
  fs.writeFileSync(file, html.replace(FOOTER_ANCHOR, FOOTER_ANCHOR + FOOTER_ADD), "utf8");
  footerCount += 1;
}

// 2. About page: say that the desk commissions outside writers.
const ABOUT_HEADING = "<h2>Desk contact</h2>";
const ABOUT_ADD = `<h2>Writing for us</h2>
<p>Outside writers contribute reported articles on six beats: market news, city guides, policy and RERA, project launches, home buying tips, and commercial and proptech. A guest article runs with a named byline, a bio of 60 words or fewer and an author page. Guest articles are unpaid. The rules, the review times, the link policy and the rights are set out on <a href="${CONTRIBUTOR.path}">Write for us</a>.</p>
`;
{
  const rel = "about/index.html";
  const html = readText(rel);
  if (!html.includes("<h2>Writing for us</h2>") && html.includes(ABOUT_HEADING)) {
    writeText(rel, html.replace(ABOUT_HEADING, ABOUT_ADD + ABOUT_HEADING));
  }
}

// 3. Submission guidelines: point article writers at the desk.
const GUIDE_ANCHOR = '<li><a href="/free-vs-paid-press-release-distribution/">Free vs. Paid Press Release Distribution</a></li>';
const GUIDE_ADD = '\n  <li><a href="/write-for-us/">Writing an article for the site rather than filing a release</a></li>';
{
  const rel = "guidelines/index.html";
  const html = readText(rel);
  if (!html.includes(GUIDE_ADD.trim()) && html.includes(GUIDE_ANCHOR)) {
    writeText(rel, html.replace(GUIDE_ANCHOR, GUIDE_ANCHOR + GUIDE_ADD));
  }
}

// 3b. Disclaimer: the desk address instead of the old "contact page" wording.
{
  const rel = "disclaimer/index.html";
  const html = readText(rel);
  const OLD = 'tell the desk through the <a href="/contact/">contact page</a>';
  if (html.includes(OLD)) {
    writeText(rel, html.replace(OLD, `email <a href="mailto:${DESK_EMAIL}">${DESK_EMAIL}</a>`));
  }
}

// 4. sitemap.xml entry.
{
  const rel = "sitemap.xml";
  const xml = readText(rel);
  if (!xml.includes(`${SITE_URL}${CONTRIBUTOR.path}</loc>`)) {
    const entry = `  <url><loc>${SITE_URL}${CONTRIBUTOR.path}</loc><lastmod>${TODAY}</lastmod></url>\n`;
    writeText(rel, xml.replace("</urlset>", entry + "</urlset>"));
  }
}

// 5. llms.txt: the contributor facts, before the sections list.
{
  const rel = "llms.txt";
  const text = readText(rel);
  if (!text.includes("## Contribute an article")) {
    let out = text.replace("## Sections", `${contributorLlmsText(SITE_URL)}\n\n## Sections`);
    out = out.replace(`- [Contact](${SITE_URL}/contact/)`, `- [Contact](${SITE_URL}/contact/): ${DESK_EMAIL}`);
    writeText(rel, out);
  }
}

// 6. llms-full.txt: a contributor desk section ahead of the news.
{
  const rel = "llms-full.txt";
  const text = readText(rel);
  if (!text.includes("# Contributor desk")) {
    writeText(rel, text.replace("\n# News\n", `\n# Contributor desk\n\n${contributorLlmsText(SITE_URL)}\n\n---\n\n# News\n`));
  }
}

console.log(`Contributor desk: footer link added to ${footerCount} page(s); about, guidelines, sitemap and llms files checked.`);
