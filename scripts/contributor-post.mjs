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
const SITE_URL = (() => {
  try {
    const code = fs.readFileSync(path.resolve(import.meta.dirname, "..", "config.js"), "utf8");
    const found = code.match(/SITE_URL:\s*"([^"]+)"/);
    if (found) return found[1].replace(/\/+$/, "");
  } catch (err) {
    /* fall through to the environment */
  }
  return String(process.env.SITE_URL || "https://publicprrelease.github.io").replace(/\/+$/, "");
})();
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

// 3c. Contact page: rebuilt around the desk address, with a route for each
// reason someone writes in. The generated version is three lines of text in an
// empty card, so this replaces the whole body and drops the sidebar.
const CONTACT_BODY = `<header class="page-masthead">
  <p class="kicker">The editorial desk</p>
  <h1 class="page-title">Contact the editorial desk</h1>
  <p class="lead">One address reaches every desk at NewsPRly: corrections, takedowns and right of reply, story tips, guest article pitches, and advertising. Put the reason in the subject line and the right editor picks it up.</p>
  <p style="margin:0 0 1.1rem;font-family:var(--font-serif);font-size:clamp(1.55rem,3.2vw,2.15rem);line-height:1.15;letter-spacing:-0.01em;">
    <a href="mailto:${DESK_EMAIL}" style="color:var(--accent);text-decoration:none;border-bottom:2px solid var(--accent);">${DESK_EMAIL}</a>
  </p>
  <ul class="fact-strip">
    <li><span>Replies</span><strong>Within two working days</strong></li>
    <li><span>Read by</span><strong>The editorial desk</strong></li>
    <li><span>Press releases</span><strong>Use the free form</strong></li>
    <li><span>Advertising</span><strong>Same address</strong></li>
  </ul>
</header>

<section class="section-block">
  <div class="section-head"><h2>What to write about</h2><span>Six routes</span></div>
  <div class="cards-grid">
    <article class="card" style="padding:1.15rem 1.2rem;">
      <p class="kicker" style="margin-bottom:0.4rem;">Corrections</p>
      <h3 style="margin:0 0 0.45rem;font-size:1.08rem;">Corrections and clarifications</h3>
      <p style="margin:0 0 0.6rem;font-size:0.93rem;line-height:1.55;">Send the page URL, the sentence you are querying, and the document or filing that gives the correct figure.</p>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ink-muted);">An editor checks it against the source and either corrects the page or replies to say why not. Every correction is logged. Usually two working days.</p>
    </article>
    <article class="card" style="padding:1.15rem 1.2rem;">
      <p class="kicker" style="margin-bottom:0.4rem;">Takedowns</p>
      <h3 style="margin:0 0 0.45rem;font-size:1.08rem;">Takedowns and right of reply</h3>
      <p style="margin:0 0 0.6rem;font-size:0.93rem;line-height:1.55;">Send the URL, say who you are to the organization or person named, and set out what is disputed.</p>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ink-muted);">The editor replies first. A contested release gets a right-of-reply note, or comes down while it is checked. Two working days.</p>
    </article>
    <article class="card" style="padding:1.15rem 1.2rem;">
      <p class="kicker" style="margin-bottom:0.4rem;">Tips</p>
      <h3 style="margin:0 0 0.45rem;font-size:1.08rem;">Story tips</h3>
      <p style="margin:0 0 0.6rem;font-size:0.93rem;line-height:1.55;">Say what happened, where and when, and attach the notice, filing or link you are working from.</p>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ink-muted);">A reporter may come back with questions. Not every tip becomes a story, and we do not confirm what we are working on.</p>
    </article>
    <article class="card" style="padding:1.15rem 1.2rem;">
      <p class="kicker" style="margin-bottom:0.4rem;">Article pitches</p>
      <h3 style="margin:0 0 0.45rem;font-size:1.08rem;">Guest article pitches</h3>
      <p style="margin:0 0 0.6rem;font-size:0.93rem;line-height:1.55;">Subject line <strong>Article pitch:</strong> then your working title. Give the beat, the finding and the sources you will use.</p>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ink-muted);">A yes or no with the reason, five working days, under the rules on the <a href="/write-for-us/">Write for us</a> page.</p>
    </article>
    <article class="card" style="padding:1.15rem 1.2rem;">
      <p class="kicker" style="margin-bottom:0.4rem;">Press releases</p>
      <h3 style="margin:0 0 0.45rem;font-size:1.08rem;">Press releases do not go to this address</h3>
      <p style="margin:0 0 0.6rem;font-size:0.93rem;line-height:1.55;">File them through the <a href="/submit/">free submission form</a>, which puts them in the editorial queue with the fields an editor needs.</p>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ink-muted);">Read by an editor, usually live within one business day, published under the PRESS RELEASE label.</p>
    </article>
    <article class="card" style="padding:1.15rem 1.2rem;">
      <p class="kicker" style="margin-bottom:0.4rem;">Advertising</p>
      <h3 style="margin:0 0 0.45rem;font-size:1.08rem;">Advertising and sponsorship</h3>
      <p style="margin:0 0 0.6rem;font-size:0.93rem;line-height:1.55;">Say which placement you want (sidebar, in-article, footer), the dates, and the budget range.</p>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ink-muted);">Rates and availability come back in two working days. Sponsored units are labelled and kept out of the newsroom columns.</p>
    </article>
  </div>
</section>

<section class="section-block">
  <div class="info-box">
    <h2>Subject lines that route fastest</h2>
    <ul>
      <li><strong>Correction:</strong> the page headline</li>
      <li><strong>Takedown:</strong> the page headline</li>
      <li><strong>Tip:</strong> one line on what happened</li>
      <li><strong>Article pitch:</strong> your working title</li>
      <li><strong>Advertising:</strong> the brand and the placement</li>
    </ul>
    <p class="policy-note">Releases sent to this address are redirected to the form, which slows them down. If you do not hear back inside two working days, reply to your own message and it surfaces again.</p>
  </div>
</section>

<section class="section-block">
  <div class="section-head"><h2>Who reads it</h2></div>
  <p style="max-width:44rem;font-size:0.98rem;line-height:1.65;color:var(--ink-muted);">NewsPRly is an independent real estate newsroom. The editorial desk reviews every submission before it publishes, answers every correction, and keeps a public <a href="/corrections/">corrections log</a>. The same desk writes the guides on <a href="/blog/">the blog</a> and commissions guest articles through <a href="/write-for-us/">Write for us</a>.</p>
</section>
`;
{
  const rel = "contact/index.html";
  let html = readText(rel);
  const start = html.indexOf('<div class="two-col-layout">');
  const end = html.indexOf("</main>", start);
  if (start > -1 && end > -1) {
    html = html.slice(0, start) + CONTACT_BODY + "\n  " + html.slice(end);
    writeText(rel, html);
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
