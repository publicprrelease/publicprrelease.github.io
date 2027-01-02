import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { TRAFFIC_GUIDES } from "../src/content/guides.mjs";
import { buildExtraPages } from "./extra-pages.mjs";
import { INDEXNOW_KEY } from "./indexnow-key.mjs";
import { buildDataPages } from "./data-pages.mjs";
import { buildAreaPages, loadAreas } from "./area-pages.mjs";
import { loadPortalContent, createPortal, articleUrl, authorUrl, categoryUrl, releaseUrl, releasePath, reraLinkHtml, LEGACY_RELEASE_SLUGS, ARROW, ARROW_BACK } from "./portal.mjs";
import { seasonActive, seasonBodyClass, seasonBand, seasonBar, seasonFooter, seasonHeadTags, seasonScriptTags, seasonNotFoundMark, seasonNavMark, SEASON_YEAR } from "./seasonal.mjs";
import { seasonPageMeta, seasonPageBody } from "./season-page.mjs";

// Release bodies arrive from submitters. Strip the SEO furniture they paste in
// (keyword lines, hashtag lines), point legacy /releases/ links at the live
// path, and mark every outbound issuer or client link nofollow sponsored.
function cleanReleaseBody(html, siteHost) {
  let out = String(html || "");
  out = out.replace(/<p[^>]*>\s*<em>\s*Keywords?\s*:[\s\S]*?<\/em>\s*<\/p>/gi, "");
  out = out.replace(/<p[^>]*>\s*(?:<em>)?\s*Keywords?\s*:[\s\S]*?<\/p>/gi, "");
  out = out.replace(/<p[^>]*>\s*(?:#[^\s<#]+\s*)+<\/p>/gi, "");
  out = out.replace(/href="(?:https?:\/\/(?:www\.)?[^"/]+)?\/releases\//g, 'href="/press-release/');
  for (const slug of LEGACY_RELEASE_SLUGS) {
    out = out.split(`href="/press-release/${slug}/"`).join(`href="/releases/${slug}/"`);
  }
  out = out.replace(/<a\b([^>]*)>/gi, (tag, attrs) => {
    const hrefMatch = attrs.match(/href="([^"]+)"/i);
    if (!hrefMatch) return tag;
    const href = hrefMatch[1];
    if (!/^https?:\/\//i.test(href)) return tag;
    try {
      if (new URL(href).host.replace(/^www\./, "") === siteHost) return tag;
    } catch (err) {
      return tag;
    }
    const cleaned = attrs.replace(/\srel="[^"]*"/gi, "").replace(/\starget="[^"]*"/gi, "");
    return `<a${cleaned} target="_blank" rel="nofollow sponsored noopener">`;
  });
  return out;
}

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const SRC_DIR = path.join(ROOT_DIR, "src");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SEED_PATH = path.join(ROOT_DIR, "seed", "sample-releases.json");
const CONTENT_DIR = path.join(ROOT_DIR, "content");
const CLIENT_BRANDS = (() => {
  try {
    return (JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, "clients.json"), "utf8")).brands || []).map((b) => String(b).toLowerCase());
  } catch (err) {
    return [];
  }
})();
// The Client label is built but switched off: it would tell readers the issuer
// is a client of the publisher, and that statement waits on the owner's
// confirmed wording. Flip CLIENT_LABELS_ON once he has approved it.
const CLIENT_LABELS_ON = false;
const isClientIssuer = (company) =>
  CLIENT_LABELS_ON && CLIENT_BRANDS.includes(String(company || "").trim().toLowerCase());

// The newest date anything on the site actually changed. Used for the lastmod
// of pages that are not a single article or release, so the sitemap stops
// claiming every page changed on the day of the build.
// Filled once the archive is loaded, so the site-wide season panel can quote
// the same figures the season page does without threading counts through
// every template.
let SEASON_FIGURES = { reports: 0, releases: 0, cities: 0 };

const contentStamp = (() => {
  let newest = "";
  for (const dir of ["articles", "releases"]) {
    const full = path.join(CONTENT_DIR, dir);
    if (!fs.existsSync(full)) continue;
    for (const file of fs.readdirSync(full)) {
      if (!file.endsWith(".json")) continue;
      try {
        const data = JSON.parse(fs.readFileSync(path.join(full, file), "utf8"));
        const value = String(data.updated_at || data.published_at || "").slice(0, 10);
        if (value > newest) newest = value;
      } catch (err) {
        /* a malformed content file is caught later with a clearer message */
      }
    }
  }
  return newest || new Date().toISOString().slice(0, 10);
})();
const siteLastmod = contentStamp;
const newestArticleDate = contentStamp;
const newestReleaseDate = contentStamp;

// The public address of the site, used only when config.js is missing or blank.
// config.js SITE_URL is the single value everything reads; SITE_URL in the build
// environment overrides it, so a host change is one line and one deploy.
const DEFAULT_SITE_URL = "https://publicprrelease.github.io";

// Real "last changed" dates for pages that are not a single article or release.
// A page that has not been edited keeps the date it was last edited, so the
// sitemap never tells Google that the whole site changed on the day it was
// rebuilt. Editing one of these pages means updating its date in the same commit.
const PAGE_DATES = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, "page-dates.json"), "utf8"));
  } catch (err) {
    return {};
  }
})();
const pageDate = (urlPath, fallback) => {
  const value = PAGE_DATES[urlPath];
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? value : fallback;
};
const siteHostName = (url) => {
  try {
    return new URL(url).host;
  } catch (err) {
    return String(url || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  }
};
const CONFIG_PATH = path.join(ROOT_DIR, "config.js");

// The single newest report, used by the LATEST line under the nav on every page.
let LATEST_LINE = null;

const S = (() => {
  const code = fs.readFileSync(path.join(SRC_DIR, "assets", "js", "sanitize.js"), "utf8");
  const sandbox = { self: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.self.PPRSanitize;
})();

// Controlled tag vocabulary: two groups only, the industry a release is about
// and the feature it is about. Both are closed lists so a tag page always has a
// stable name and slug. Free keywords stay separate and never feed these rows.
const TAXONOMY = (() => {
  const file = path.join(ROOT_DIR, "content", "tags.json");
  const empty = { industry: [], feature: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      industry: Array.isArray(raw.industry) ? raw.industry.map(String) : [],
      feature: Array.isArray(raw.feature) ? raw.feature.map(String) : []
    };
  } catch (err) {
    return empty;
  }
})();
const TAXONOMY_SLUGS = new Set([...TAXONOMY.industry, ...TAXONOMY.feature].map((t) => S.slugify(t)));

// Project filings keyed by the release they came in on, so a release page can
// show the issuer's own disclosed figures without inventing any.
const FACTSHEETS = (() => {
  try {
    const rows = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "content", "factsheets.json"), "utf8"));
    const map = new Map();
    for (const f of rows) {
      const m = String(f.source_url || "").match(/\/press-release\/([^/]+)\/?$/);
      if (m) map.set(m[1], f);
    }
    return map;
  } catch (err) {
    return new Map();
  }
})();

// A release that came in before the two lists existed still carries plain tags.
// Anything in its tags that is in the vocabulary is shown in its group, so an
// older release reads the same way as a new one.
function splitTags(release) {
  const tags = Array.isArray(release.tags) ? release.tags : [];
  const explicitIndustry = Array.isArray(release.industry) ? release.industry : [];
  const explicitFeatures = Array.isArray(release.features) ? release.features : [];
  const industry = explicitIndustry.length ? explicitIndustry : tags.filter((t) => TAXONOMY.industry.includes(t));
  const features = explicitFeatures.length ? explicitFeatures : tags.filter((t) => TAXONOMY.feature.includes(t));
  const claimed = new Set([...industry, ...features]);
  return { industry, features, keywords: tags.filter((t) => !claimed.has(t)) };
}

// Treat obvious setup placeholders as "not configured yet".
function cleanPublicText(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (/^todo\b/i.test(text) || /^todo[-:\s]/i.test(text)) return "";
  if (/yourdomain\.com$/i.test(text)) return "";
  return text;
}

// Renders whichever newsroom contact details actually exist in config.js.
function renderDeskContact(cfg) {
  const rows = [];
  if (cfg.CONTACT_EMAIL) {
    rows.push(`<strong>Email:</strong> <a href="mailto:${S.escapeHtml(cfg.CONTACT_EMAIL)}">${S.escapeHtml(cfg.CONTACT_EMAIL)}</a>`);
  }
  if (cfg.OFFICE_ADDRESS) {
    rows.push(`<strong>Address:</strong> ${S.escapeHtml(cfg.OFFICE_ADDRESS)}`);
  }
  if (!rows.length) {
    return `<p>Corrections, queries and takedown requests go through the <a href="/contact/">contact page</a>.</p>`;
  }
  return `<p>${rows.join("<br>\n")}</p>`;
}

function loadClientConfig() {
  const fallback = {
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
    TURNSTILE_SITE_KEY: "",
    SUBMIT_ENDPOINT: "",
    SITE_URL: DEFAULT_SITE_URL,
    SITE_NAME: "NewsPRly",
    SITE_TAGLINE: "Real Estate News & Free Press Release Distribution",
    SITE_DESCRIPTION: "Real estate news, city guides and free press release distribution for Indian property markets.",
    SITE_LOGO_URL: "",
    EDITOR_NAME: "",
    CONTACT_EMAIL: "",
    OFFICE_ADDRESS: "",
    NEWSLETTER_ENDPOINT: ""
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

  if (process.env.SITE_URL) fallback.SITE_URL = String(process.env.SITE_URL).trim();
  fallback.SITE_URL = String(fallback.SITE_URL || DEFAULT_SITE_URL).trim().replace(/\/+$/, "");
  if (process.env.SUPABASE_URL) fallback.SUPABASE_URL = process.env.SUPABASE_URL.trim();
  if (process.env.SUPABASE_ANON_KEY) fallback.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY.trim();
  if (process.env.TURNSTILE_SITE_KEY) fallback.TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY.trim();
  if (process.env.SUBMIT_ENDPOINT) fallback.SUBMIT_ENDPOINT = process.env.SUBMIT_ENDPOINT.trim();
  if (process.env.SITE_URL) fallback.SITE_URL = process.env.SITE_URL.trim();

  fallback.SITE_URL = fallback.SITE_URL.replace(/\/+$/, "");
  fallback.SUPABASE_URL = fallback.SUPABASE_URL.replace(/\/+$/, "");
  fallback.SUBMIT_ENDPOINT = String(fallback.SUBMIT_ENDPOINT || "").trim().replace(/\/+$/, "");

  // Setup placeholders must never reach a published page: blank them and let the
  // templates render honest, shorter copy instead.
  fallback.SITE_LOGO_URL = cleanPublicText(fallback.SITE_LOGO_URL);
  fallback.CONTACT_EMAIL = cleanPublicText(fallback.CONTACT_EMAIL);
  fallback.OFFICE_ADDRESS = cleanPublicText(fallback.OFFICE_ADDRESS);
  fallback.EDITOR_NAME = cleanPublicText(fallback.EDITOR_NAME) || "Editorial Desk";
  fallback.NEWSLETTER_ENDPOINT = cleanPublicText(fallback.NEWSLETTER_ENDPOINT);
  if (!fallback.SITE_TAGLINE) fallback.SITE_TAGLINE = "Real Estate News & Free Press Release Distribution";
  if (!fallback.SITE_DESCRIPTION) {
    fallback.SITE_DESCRIPTION = `${fallback.SITE_NAME}: real estate news, city guides and free press release distribution.`;
  }
  return fallback;
}

// Releases and promotions edited through the git-based CMS (Pages CMS) are one
// JSON file per entry under content/. Everything the site publishes can be
// edited there, so no database or object storage is needed.
function readContentEntry(filePath) {
  const label = path.relative(ROOT_DIR, filePath);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`${label} is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} must contain a single JSON object.`);
  }
  // Keep the source path for validation messages, then drop it before publishing.
  parsed.__file = label;
  return parsed;
}

function loadContentCollection(dirName) {
  const dir = path.join(CONTENT_DIR, dirName);
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  if (!files.length) return null;
  return files.map((name) => readContentEntry(path.join(dir, name)));
}

function loadRepoContent() {
  const releases = loadContentCollection("releases");
  if (!releases) return null;
  return { releases, promotions: loadContentCollection("promotions") || [] };
}

// The site keeps one clock: Asia/Kolkata. A date field saved without a zone
// ("2026-12-02T09:30:00") is wall-clock time in IST, which is what the desk
// writes, so it is pinned to +05:30 rather than read as UTC. Reading it as UTC
// pushed every such time 5h30m into the future on the page.
const IST_ZONE = "Asia/Kolkata";
const IST_OFFSET = "+05:30";

function normalizeTimestamp(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return `${text}:00${IST_OFFSET}`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(text)) return `${text}${IST_OFFSET}`;
  return text;
}

function parseStamp(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const d = new Date(normalizeTimestamp(text));
  return Number.isNaN(d.getTime()) ? null : d;
}

// When a story actually went out is the moment its file entered the repository.
// git is the only record that cannot be set ahead, so it repairs any published_at
// that is missing or dated after the clock. A file with no history at all keeps
// its date and loses the time.
function gitAddedTimes(dirs) {
  const map = new Map();
  try {
    const out = execFileSync(
      "git",
      ["log", "--diff-filter=A", "--name-only", "--format=@@%cI", "--", ...dirs],
      { cwd: ROOT_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
    );
    let stamp = null;
    for (const line of out.split("\n")) {
      const text = line.trim();
      if (!text) continue;
      if (text.startsWith("@@")) { stamp = text.slice(2); continue; }
      if (stamp && !map.has(text)) map.set(text, stamp);
    }
  } catch (err) {
    console.warn("git history unavailable, keeping recorded publish times:", err.message);
  }
  return map;
}

const GIT_ADDED = gitAddedTimes([path.join("content", "articles"), path.join("content", "releases")]);
const FUTURE_TOLERANCE_MS = 0;

// Returns a full ISO timestamp, or a bare "YYYY-MM-DD" when only the date is real.
function resolvePublishedStamp(record, label) {
  const recordedRaw = record.published_at || record.submitted_at || record.updated_at || "";
  const recorded = parseStamp(recordedRaw);
  const gitIso = label ? GIT_ADDED.get(label) : null;
  const gitTime = gitIso ? parseStamp(gitIso) : null;
  const now = Date.now();
  const past = (d) => d && d.getTime() <= now + FUTURE_TOLERANCE_MS;
  if (past(recorded)) return recorded.toISOString();
  if (past(gitTime)) {
    console.log(`Publish time repaired from git: ${label || "record"} was ${recordedRaw || "(none)"}, now ${gitTime.toISOString()}`);
    return gitTime.toISOString();
  }
  const day = recordedRaw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    console.log(`Publish time dropped, date kept: ${label || "record"} carried ${recordedRaw}`);
    return day;
  }
  return "";
}

// A modified time has the same rule as a published one: it may not be ahead of
// the clock. When it is, the story's own publish time stands in for it.
function clampStamp(value, fallback) {
  const normalized = normalizeTimestamp(value);
  const parsed = parseStamp(normalized);
  if (parsed && parsed.getTime() <= Date.now() + FUTURE_TOLERANCE_MS) return normalized;
  const fb = parseStamp(fallback);
  if (fb && fb.getTime() <= Date.now() + FUTURE_TOLERANCE_MS) return normalizeTimestamp(fallback);
  const day = String(normalized || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : "";
}

// content/ entries carry a repo-relative path; portal entries carry only the
// file name, so both resolve to the key git reports.
function contentLabel(file, collection) {
  if (!file) return null;
  return file.includes("/") ? file : path.join("content", collection, file);
}

// Belt and braces: no page may ship a timestamp, or a datePublished, that is
// still in the future when the build finishes.
function assertNoFutureStamps(dir) {
  const stampPattern = /\b(\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}), (\d{2}):(\d{2}) IST\b/g;
  const isoPattern = /"datePublished":"([^"]+)"/g;
  const months = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const limit = Date.now() + FUTURE_TOLERANCE_MS;
  const offenders = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (!entry.name.endsWith(".html")) continue;
      const html = fs.readFileSync(full, "utf8");
      for (const m of html.matchAll(stampPattern)) {
        const t = Date.UTC(+m[3], months[m[2]], +m[1], +m[4] - 5, +m[5] - 30);
        if (t > limit) offenders.push(`${path.relative(dir, full)}: ${m[0]}`);
      }
      for (const m of html.matchAll(isoPattern)) {
        const d2 = parseStamp(m[1]);
        if (d2 && d2.getTime() > limit) offenders.push(`${path.relative(dir, full)}: datePublished ${m[1]}`);
      }
    }
  };
  walk(dir);
  if (offenders.length) {
    throw new Error(`Future timestamps reached the output:\n  ${[...new Set(offenders)].slice(0, 12).join("\n  ")}`);
  }
}

function validateReleases(releases) {
  const seen = new Set();
  releases.forEach((release, index) => {
    const label = release.__file || `release #${index + 1}`;
    if (!String(release.title || "").trim()) throw new Error(`${label}: title is empty.`);
    if (!/^[a-z0-9-]+$/.test(String(release.slug || ""))) {
      throw new Error(`${label}: slug must use lowercase letters, numbers and dashes.`);
    }
    if (!String(release.summary || "").trim()) throw new Error(`${label}: summary is empty.`);
    if (!String(release.body || "").trim()) throw new Error(`${label}: body is empty.`);
    if (!String(release.category || "").trim()) throw new Error(`${label}: category is empty.`);
    if (seen.has(release.slug)) throw new Error(`${label}: duplicate slug "${release.slug}".`);
    seen.add(release.slug);
  });
}

async function fetchSupabaseData(cfg) {
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return null;
  const headers = {
    apikey: cfg.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json"
  };

  const relRes = await fetch(
    `${cfg.SUPABASE_URL}/rest/v1/releases?status=eq.approved&order=published_at.desc.nullslast`,
    { headers, signal: AbortSignal.timeout(10000) }
  );
  if (!relRes.ok) throw new Error(`Supabase releases fetch failed: ${relRes.status}`);
  const releases = await relRes.json();

  const promoRes = await fetch(
    `${cfg.SUPABASE_URL}/rest/v1/promotions?is_active=eq.true&order=created_at.desc`,
    { headers, signal: AbortSignal.timeout(10000) }
  );
  if (!promoRes.ok) throw new Error(`Supabase promotions fetch failed: ${promoRes.status}`);
  const promotions = await promoRes.json();

  // News articles are optional: the table only exists once the portal schema is
  // applied, so a site still running the wire-only schema builds unchanged.
  let articles = [];
  try {
    const artRes = await fetch(
      `${cfg.SUPABASE_URL}/rest/v1/articles?status=eq.published&order=published_at.desc`,
      { headers, signal: AbortSignal.timeout(10000) }
    );
    if (artRes.ok) articles = await artRes.json();
  } catch (err) {
    console.warn("Supabase articles fetch skipped:", err.message);
  }

  return { releases, promotions, articles };
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
}

function copyAssets() {
  const srcAssets = path.join(SRC_DIR, "assets");
  const destAssets = path.join(DIST_DIR, "assets");
  const walk = (src, dest) => {
    ensureDir(dest);
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      const s = path.join(src, entry.name);
      const d = path.join(dest, entry.name);
      if (entry.isDirectory()) walk(s, d);
      else if (entry.name.endsWith(".css")) {
        fs.writeFileSync(d, minifyCss(fs.readFileSync(s, "utf8")), "utf8");
      } else {
        fs.copyFileSync(s, d);
      }
    }
  };
  walk(srcAssets, destAssets);
}

// Cutting a headline or a summary: at a word boundary, never inside a figure,
// and never leaving a preposition dangling. "at a Rs 1,200" with "crore" cut
// off reads as an amount a hundred times smaller than the one written.
const stripTail = (text) => String(text).replace(/[\s,;:.|/\\\-\u2013\u2014]+$/, "");
const DANGLING = /\s+(?:at|of|to|with|worth|above|below|from|for|and|a|an|the|its|is|are|in|on|by|as|per|via|than|outside|inside|across|after|before|during|despite|without|within|upon|over|under|between|among|against|about|into|onto|through|throughout|since|until|towards|toward|that|which|who|whom|whose|when|where|while|but|or|nor|so|yet|then|it|they|we|you|he|she|this|these|those|his|her|their|our|your|what|how|why|whether|if|because|although|though|unless|whereas)$/i;
const FIGURE_AT_END = /(?:^|\s)(?:Rs\.?|INR|US\$|\$|\u20ac|\u00a3)?\s?[\d,]+(?:\.\d+)?%?$/;
const CURRENCY_FIGURE_AT_END = /(?:^|\s)(?:Rs\.?|INR|US\$|\$|\u20ac|\u00a3)\s?[\d,]+(?:\.\d+)?$/;
const PCT_AT_END = /\s(?:with|at|to|of|by|from|for|about|around|near|over|under|above|below|into|on|in|and|or)\s+[\d,.]+\s?%$/i;
const UNIT_NEXT = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|crores?|lakhs?|billions?|millions?|trillions?|thousands?|sq\.?\s?(?:ft|yd|m)\b|square\s+(?:feet|foot|metres?|meters?|yards?)|metres?|meters?|km\b|kilometres?|kilometers?|acres?|hectares?|per\s?cent|percent|bhk|storeys?|floors?|units?|homes?|plots?|flats?|guests?|stars?|points?|extensions?|plugins?|modules?|projects?|sites?|cities|city|developers?|keywords?|pages?|listings?|features?|apps?|themes?|stores?|merchants?|reports?|awards?|partners?|templates?|articles?|stories|stories|days?|months?|years?|weeks?|hours?|minutes?)/i;
const RANGE_NEXT = /^(?:to|and|or|\u2013|-)\s*[\d$\u20ac\u00a3]/i;
function clampAtWord(value, max) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  let out = stripTail(space > max * 0.6 ? cut.slice(0, space) : cut);
  // A figure whose unit, or the other end of its range, was cut off goes too.
  // Loop, because removing a dangling "to" or "From" can expose one.
  for (let pass = 0; pass < 4; pass += 1) {
    const before = out;
    while (DANGLING.test(out)) out = stripTail(out.replace(DANGLING, ""));
    if (FIGURE_AT_END.test(out)) {
      const after = text.slice(out.length).replace(/^[\s,;:.\-\u2013\u2014]+/, "");
      // A decimal at the end is a value whose unit rarely made it into the
      // headline: "Behind 4.5" is a rating with nothing to say what of.
      const decimal = /\d\.\d/.test(out.slice(-8));
      if (CURRENCY_FIGURE_AT_END.test(out) || UNIT_NEXT.test(after) || RANGE_NEXT.test(after) || (decimal && /^[a-z]/i.test(after)) || (PCT_AT_END.test(out) && /^[a-z]/i.test(after))) {
        out = stripTail(out.replace(FIGURE_AT_END, ""));
      }
    }
    if (out === before) break;
  }
  return out;
}

// A moved URL keeps working: canonical to the new address, an instant
// client-side redirect, and a plain link for anyone with scripts off.
// No meta refresh: Bing reports it as a warning on every page that carries it,
// and the script already moves every browser that runs JS.
function renderRedirectPage(cfg, targetPath, label) {
  const url = toAbsoluteUrl(cfg.SITE_URL, targetPath);
  const heading = "This page has moved";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${url}">
  <meta name="description" content="${S.escapeHtml(`${heading}. The page now lives at ${url}`)}">
  <title>Moved: ${S.escapeHtml(clampAtWord(String(label || ""), 48))}</title>
  <script>location.replace(${JSON.stringify(targetPath)} + location.search + location.hash);</script>
</head>
<body><h1>${heading}</h1>
<p>The page you asked for now lives at <a href="${targetPath}">${url}</a>.</p></body>
</html>`;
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

function normalizePlacement(p) {
  if (p === "sidebar") return "sidebar_card";
  if (p === "footer_banner") return "footer_strip";
  return p;
}

function isPromoActive(promo, nowMs = Date.now()) {
  if (!promo || !promo.is_active) return false;
  if (promo.start_date && new Date(promo.start_date).getTime() > nowMs) return false;
  if (promo.end_date && new Date(promo.end_date).getTime() < nowMs) return false;
  return true;
}

function initials(name) {
  return (
    String(name || "PR")
      .replace(/\(demo\)/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => (w[0] ? w[0].toUpperCase() : ""))
      .join("") || "PR"
  );
}

function renderIssuerBadge(r) {
  if (r.logo_url && S.isSafeAssetOrHttpUrl(r.logo_url)) {
    return `<img class="issuer-logo" src="${S.escapeHtml(r.logo_url)}" alt="${S.escapeHtml(r.company)} logo" loading="lazy" width="24" height="24">`;
  }
  return `<span class="issuer-monogram" aria-hidden="true">${S.escapeHtml(initials(r.company))}</span>`;
}

function pickPromo(activePromos, placement, { release = null, category = "" } = {}) {
  const matching = activePromos.filter((p) => normalizePlacement(p.placement) === placement);
  if (release) {
    const pinnedRel = matching.find((p) => p.id === release.promo_id || p.pinned_release_id === release.id);
    if (pinnedRel) return pinnedRel;
  }
  const effectiveCat = category || (release ? release.category : "");
  if (effectiveCat) {
    const pinnedCat = matching.find((p) => p.pinned_category && p.pinned_category === effectiveCat);
    if (pinnedCat) return pinnedCat;
  }
  return matching.find((p) => !p.pinned_release_id && !p.pinned_category) || matching[0] || null;
}

function renderPromoBlock(promo, placement) {
  if (!promo || !S.isSafeHttpUrl(promo.url)) return "";
  const norm = normalizePlacement(placement);
  const btnLabel = S.escapeHtml(promo.button_label || "Learn More");
  const imgHtml =
    promo.image_url && S.isSafeAssetOrHttpUrl(promo.image_url)
      ? `<img class="promo-img" src="${S.escapeHtml(promo.image_url)}" alt="${S.escapeHtml(promo.title)} sponsored image" loading="lazy" width="600" height="260">`
      : "";

  if (norm === "in_article") {
    return `<aside class="promo-block promo-block-in-article${imgHtml ? " has-image" : ""}" aria-label="Sponsored promotion">
  ${imgHtml ? `<div>${imgHtml}</div>` : ""}
  <div>
    <span class="badge badge-sponsored">Sponsored</span>
    <h3 class="promo-title">${S.escapeHtml(promo.title)}</h3>
    <p class="promo-text">${S.escapeHtml(promo.text)}</p>
    <a class="btn btn-outline btn-sm" href="${S.escapeHtml(promo.url)}" target="_blank" rel="sponsored noopener">${btnLabel}</a>
  </div>
</aside>`;
  }

  if (norm === "homepage_banner" || norm === "footer_strip") {
    const cls = norm === "homepage_banner" ? "promo-block promo-block-banner" : "promo-block promo-block-footer";
    return `<aside class="${cls}" aria-label="Sponsored promotion">
  <div>
    <span class="badge badge-sponsored">Sponsored</span>
    <h3 class="promo-title">${S.escapeHtml(promo.title)}</h3>
    <p class="promo-text">${S.escapeHtml(promo.text)}</p>
  </div>
  <a class="btn btn-navy btn-sm" href="${S.escapeHtml(promo.url)}" target="_blank" rel="sponsored noopener">${btnLabel}</a>
</aside>`;
  }

  return `<aside class="promo-block" aria-label="Sponsored promotion">
  <div style="margin-bottom:0.5rem;"><span class="badge badge-sponsored">Sponsored</span></div>
  ${imgHtml}
  <h3 class="promo-title">${S.escapeHtml(promo.title)}</h3>
  <p class="promo-text">${S.escapeHtml(promo.text)}</p>
  <a class="btn btn-outline btn-sm" href="${S.escapeHtml(promo.url)}" target="_blank" rel="sponsored noopener">${btnLabel}</a>
</aside>`;
}

function renderBreadcrumbsHtml(items) {
  const list = items
    .map((item, idx) =>
      idx === items.length - 1
        ? `<li aria-current="page">${S.escapeHtml(item.name)}</li>`
        : `<li><a href="${S.escapeHtml(item.path)}">${S.escapeHtml(item.name)}</a></li>`
    )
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

function renderLayout({
  cfg,
  title,
  description,
  canonicalPath,
  ogType = "website",
  ogImage = "/assets/img/og-default.png",
  robots = "index, follow",
  pageAttr = "default",
  categoryAttr = "",
  navActive = "",
  jsonLdBlocks = [],
  extraScripts = [],
  exitPromo = null,
  popupPromo = null,
  heroHtml = "",
  bodyHtml
}) {
  const canonicalUrl = toAbsoluteUrl(cfg.SITE_URL, canonicalPath);
  const absImage = toAbsoluteUrl(cfg.SITE_URL, ogImage);
  const isDefaultOgImage = ogImage === "/assets/img/og-default.png";
  // The brand goes on the end only when the whole thing fits. A title that needs
  // the room keeps it: a bare "|" or a cut brand is worse than no brand, and
  // Google shows the site name above the title anyway.
  const brandSuffix = ` | ${cfg.SITE_NAME}`;
  const titleText = String(title || "").trim();
  const titleWithBrand =
    titleText === cfg.SITE_NAME
      ? `${cfg.SITE_NAME} | Real Estate News & Press Releases`
      : titleText.includes(cfg.SITE_NAME)
        ? titleText
        : `${titleText}${brandSuffix}`;
  const fullTitle = titleWithBrand.length <= 60 ? titleWithBrand : clampAtWord(titleText, 60);
  const metaDescription = clampAtWord(description, 155);

  const ldScripts = jsonLdBlocks
    .map((block) => `<script type="application/ld+json">${JSON.stringify(block)}</script>`)
    .join("\n  ");

  const exitDataScript = exitPromo
    ? `<script id="ppr-exit-promo-data" type="application/json">${JSON.stringify(exitPromo)}</script>`
    : "";
  const popupDataScript = popupPromo
    ? `<script id="ppr-popup-promo-data" type="application/json">${JSON.stringify(popupPromo)}</script>`
    : "";

  const extraScriptsHtml = extraScripts
    .map((src) => `<script defer src="${S.escapeHtml(src)}"></script>`)
    .join("\n  ");

  // Eight items, one row. The six business desks sit behind the single
  // Business & markets link at /desks/, which lists all of them.
  const navItems = [
    { key: "home", label: "Home", href: "/" },
    { key: "market-news", label: "Market News", href: "/category/market-news/" },
    { key: "project-launches", label: "Project Launches", href: "/category/project-launches/" },
    { key: "policy-rera", label: "Policy & RERA", href: "/category/policy-rera/" },
    { key: "desks", label: "Business &amp; Markets", href: "/desks/" },
    { key: "city-guides", label: "City Guides", href: "/category/city-guides/" },
    { key: "home-buying-tips", label: "Buying Tips", href: "/category/home-buying-tips/" },
    { key: "press", label: "Press Releases", href: "/press-releases/" }
  ];
  const sectionNav = [
    { label: "Market News", href: "/category/market-news/" },
    { label: "Project Launches", href: "/category/project-launches/" },
    { label: "Policy & RERA", href: "/category/policy-rera/" },
    { label: "Gurgaon", href: "/category/gurgaon/" },
    { label: "Noida", href: "/category/noida/" },
    { label: "Delhi NCR", href: "/category/delhi-ncr/" },
    { label: "Mumbai", href: "/category/mumbai/" },
    { label: "Bengaluru", href: "/category/bengaluru/" },
    { label: "Ahmedabad", href: "/category/ahmedabad/" },
    { label: "Pune", href: "/category/pune/" },
    { label: "Jaipur", href: "/category/jaipur/" },
    { label: "Buying Tips", href: "/category/home-buying-tips/" }
  ];
  // One timestamp format across the site: 18 Dec 2026, 11:15 IST
  const topbarStamp = (() => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      hour12: false, timeZone: "Asia/Kolkata"
    }).formatToParts(new Date());
    const get = (t) => (parts.find((x) => x.type === t) || {}).value || "";
    return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")} IST`;
  })();
  const todayTopbar = topbarStamp;

  const latestLineHtml = LATEST_LINE
    ? `<div class="np-latest">
      <div class="np-wrap np-latest-inner">
        <span class="np-latest-mark">Latest</span>
        <a class="np-latest-headline" href="${LATEST_LINE.href}">${S.escapeHtml(LATEST_LINE.title)}</a>
        <span class="np-latest-time">${S.escapeHtml(LATEST_LINE.stamp)}</span>
      </div>
    </div>`
    : "";
  const desktopNavHtml = navItems
    .map((n) => `<a href="${n.href}"${navActive === n.key ? ' aria-current="page"' : ""}>${n.label}</a>`)
    .join("");
  const mobileNavHtml = navItems
    .map((n) => `<a href="${n.href}">${n.label}</a>`)
    .join("");
  // City hubs belong in the drawer at every width, not only in the desktop top bar.
  const cityNav = [
    { label: "Gurgaon", href: "/category/gurgaon/" },
    { label: "Noida", href: "/category/noida/" },
    { label: "Delhi NCR", href: "/category/delhi-ncr/" },
    { label: "Mumbai", href: "/category/mumbai/" },
    { label: "Bengaluru", href: "/category/bengaluru/" },
    { label: "Ahmedabad", href: "/category/ahmedabad/" },
    { label: "Pune", href: "/category/pune/" },
    { label: "Jaipur", href: "/category/jaipur/" }
  ];
  const mobileCityNavHtml = cityNav.map((c) => `<a href="${c.href}">${c.label}</a>`).join("");

  const logoHtml =
    cfg.SITE_LOGO_URL && S.isSafeAssetOrHttpUrl(cfg.SITE_LOGO_URL)
      ? `<img class="brand-logo" src="${S.escapeHtml(cfg.SITE_LOGO_URL)}" alt="${S.escapeHtml(cfg.SITE_NAME)}" width="202" height="34" decoding="async">`
      : `<img class="brand-logo" src="/assets/img/newsprly-logo.svg" alt="${S.escapeHtml(cfg.SITE_NAME)}" width="196" height="40" decoding="async">`;
  // The masthead sits on the navy band, so it gets a cream lockup of the same mark.
  const logoHtmlCream = cfg.SITE_LOGO_URL
    ? logoHtml
    : `<img class="brand-logo" src="/assets/img/newsprly-logo-cream.svg" alt="${S.escapeHtml(cfg.SITE_NAME)}" width="196" height="40" decoding="async">`;
  const footerMarkHtml = `<img class="footer-logo" src="/assets/img/newsprly-logo-light.svg" alt="${S.escapeHtml(cfg.SITE_NAME)}, real estate news and press release distribution" width="196" height="40" loading="lazy" decoding="async">`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="google-site-verification" content="x469HGYH0maGoUWySs-qgFJQGLs2KQGLfHH9CIrPKCc" />
  <!-- Google Tag Manager -->
  <script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-583VBCKZ');</script>
  <!-- End Google Tag Manager -->
  <title>${S.escapeHtml(fullTitle)}</title>
  <meta name="description" content="${S.escapeHtml(metaDescription)}">
  <meta name="robots" content="${S.escapeHtml(robots)}">
  <link rel="canonical" href="${S.escapeHtml(canonicalUrl)}">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/img/favicon-32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/assets/img/favicon-16.png">
  <link rel="icon" type="image/png" sizes="48x48" href="/assets/img/favicon-48.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/img/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#f2f1ec">
  <link rel="alternate" type="application/rss+xml" title="${S.escapeHtml(cfg.SITE_NAME)} RSS Feed" href="/rss.xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" media="print" onload="this.media='all'">
  <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@600;700;800&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap"></noscript>
  <meta property="og:site_name" content="${S.escapeHtml(cfg.SITE_NAME)}">
  <meta property="og:type" content="${S.escapeHtml(ogType)}">
  <meta property="og:title" content="${S.escapeHtml(fullTitle)}">
  <meta property="og:description" content="${S.escapeHtml(metaDescription)}">
  <meta property="og:url" content="${S.escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${S.escapeHtml(absImage)}">
  ${isDefaultOgImage ? `<meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${S.escapeHtml(cfg.SITE_NAME)} masthead">` : ""}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${S.escapeHtml(fullTitle)}">
  <meta name="twitter:description" content="${S.escapeHtml(metaDescription)}">
  <meta name="twitter:image" content="${S.escapeHtml(absImage)}">
  <link rel="stylesheet" href="/assets/css/main.css">
  ${seasonActive() ? seasonHeadTags() : ""}
  <link rel="stylesheet" href="/assets/css/theme.css">
  ${ldScripts}
</head>
<body data-page="${S.escapeHtml(pageAttr)}"${categoryAttr ? ` data-category="${S.escapeHtml(categoryAttr)}"` : ""}${seasonActive() && (pageAttr === "home" || pageAttr === "season") ? ` class="${seasonBodyClass()}"` : ""}>
  <!-- Google Tag Manager (noscript) -->
  <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-583VBCKZ" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
  <!-- End Google Tag Manager (noscript) -->
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header class="site-header" id="site-header">
    <div class="np-topbar">
      <div class="np-wrap np-topbar-inner">
        <time class="np-topbar-date" id="today-date" datetime="${new Date().toISOString().slice(0, 10)}">${S.escapeHtml(todayTopbar)}</time>
        <nav class="np-topbar-cities" aria-label="City hubs">
          <span class="np-topbar-cities-label">City Hubs</span>
          ${cityNav.map((c) => `<a href="${c.href}">${c.label}</a>`).join("")}
        </nav>
        ${seasonNavMark()}
        <button id="np-search-toggle" class="np-search-toggle" type="button" aria-expanded="false" aria-controls="np-search-field" aria-label="Open search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line></svg>
        </button>
        <form id="np-search-field" class="np-search-field" role="search" action="/search/" method="get" hidden>
          <label class="sr-only" for="site-search-input">Search ${S.escapeHtml(cfg.SITE_NAME)}</label>
          <input id="site-search-input" type="search" name="q" placeholder="Search news and releases" autocomplete="off">
          <button type="submit" aria-label="Search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line></svg>
          </button>
        </form>
      </div>
    </div>

    <div class="np-masthead">
      <div class="np-wrap np-masthead-inner">
        <div class="np-nameplate">
          <a class="np-wordmark" href="/" aria-label="${S.escapeHtml(cfg.SITE_NAME)}, home"><span class="wm-dots" aria-hidden="true"><i></i><i></i><i></i></span>${S.escapeHtml(cfg.SITE_NAME)}</a>
          <p class="np-strapline">Real Estate News and Press Release Distribution</p>
        </div>
        <a class="btn btn-accent np-submit" href="/submit/">Submit Free PR</a>
        <button id="nav-toggle-btn" type="button" class="hamburger-btn" aria-expanded="false" aria-controls="mobile-nav-drawer" aria-label="Toggle navigation menu">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>
      </div>
      <div class="np-rulepair" aria-hidden="true"><span class="np-rule-thick"></span><span class="np-rule-thin"></span></div>
    </div>

    <nav class="np-nav" aria-label="Primary navigation">
      <div class="np-wrap np-nav-inner">
        ${desktopNavHtml}
      </div>
    </nav>

    ${seasonActive() && pageAttr === "home" ? seasonBand(S) : ""}

    ${latestLineHtml}

    <div id="mobile-nav-drawer" class="mobile-drawer" hidden>
      <div class="np-wrap">
        <nav class="mobile-drawer-links" aria-label="Mobile navigation">
          ${mobileNavHtml}
        </nav>
        <p class="mobile-drawer-label">City Hubs</p>
        <nav class="mobile-drawer-links" aria-label="City hubs">
          ${mobileCityNavHtml}
        </nav>
        <a class="btn btn-accent" style="width:100%;" href="/submit/">Submit Free PR</a>
      </div>
    </div>
  </header>

  <div id="np-condensed" class="np-condensed" aria-hidden="true">
    <div class="np-wrap np-condensed-inner">
      <a class="np-condensed-mark" href="/" aria-label="${S.escapeHtml(cfg.SITE_NAME)}, home">${logoHtml}</a>
      <nav class="np-condensed-nav" aria-label="Sections">
        ${navItems.map((n) => `<a href="${n.href}">${n.label}</a>`).join("")}
      </nav>
      <a class="np-condensed-search" href="/search/" aria-label="Search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line></svg>
      </a>
    </div>
  </div>

  ${heroHtml}

  <main id="main-content" class="container">
    ${bodyHtml}
  </main>

  <section class="closing-cta" aria-label="Submit a press release">
    <div class="container closing-cta-inner">
      <div class="closing-cta-copy">
        <p class="closing-kicker">Send a release</p>
        <h2>Put your announcement in front of readers, journalists and search.</h2>
        <p>Free to submit, read by an editor before it publishes, and labelled so readers know who issued it.</p>
      </div>
      <div class="closing-actions">
        <a class="btn btn-accent" href="/submit/">Submit free PR</a>
        <a class="btn btn-outline-light" href="/news/">Read today&rsquo;s news</a>
      </div>
    </div>
  </section>

  <footer class="site-footer">
    ${seasonActive() && (pageAttr === "home" || pageAttr === "season") ? seasonFooter(S, SEASON_FIGURES) : ""}
    <div class="np-wrap">
      <div class="footer-masthead">
        <a class="footer-brand" href="/" aria-label="${S.escapeHtml(cfg.SITE_NAME)}, home"><span class="wm-dots" aria-hidden="true"><i></i><i></i><i></i></span>${S.escapeHtml(cfg.SITE_NAME)}</a>
        <p class="footer-tagline">${S.escapeHtml(cfg.SITE_TAGLINE)}. News, city guides and company announcements for Indian property markets. Every press release names the organization that issued it.</p>
        <p class="footer-standing"><span>Editor-reviewed releases</span><span>Free to submit</span><span>Free to read</span></p>
      </div>

      <div class="footer-grid">
        <div class="footer-col">
          <h3>Sections</h3>
          <ul>
            <li><a href="/category/market-news/">Market News</a></li>
            <li><a href="/category/project-launches/">Project Launches</a></li>
            <li><a href="/category/policy-rera/">Policy &amp; RERA</a></li>
            <li><a href="/desks/">Business &amp; Markets</a></li>
            <li><a href="/category/home-buying-tips/">Home Buying Tips</a></li>
            <li><a href="/news/">All news</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h3>City guides</h3>
          <ul>
            <li><a href="/category/gurgaon/">Gurgaon</a></li>
            <li><a href="/category/noida/">Noida</a></li>
            <li><a href="/category/delhi-ncr/">Delhi NCR</a></li>
            <li><a href="/category/mumbai/">Mumbai</a></li>
            <li><a href="/category/bengaluru/">Bengaluru</a></li>
            <li><a href="/category/city-guides/">All city hubs</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h3>Press releases</h3>
          <ul>
            <li><a href="/press-releases/">Latest releases</a></li>
            <li><a href="/submit/">Submit a press release</a></li>
            <li><a href="/guidelines/">Submission guidelines</a></li>
            <li><a href="/rera/">RERA registrations</a></li>
            <li><a href="/fact-sheets/">Project fact sheets</a></li>
            <li><a href="/rss.xml">RSS 2.0 feed</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h3>The desk</h3>
          <ul>
            <li><a href="/about/">About us</a></li>
            <li><a href="/editorial-policy/">Editorial policy</a></li>
            <li><a href="/authors/">Authors</a></li>
            <li><a href="/contact/">Contact &amp; corrections</a></li>
            <li><a href="/corrections/">Corrections log</a></li>
            <li><a href="/advertise/">Advertise with us</a></li>
          </ul>
        </div>
      </div>

      <nav class="footer-utility" aria-label="Legal and data">
        <a href="/privacy/">Privacy</a>
        <a href="/terms/">Terms</a>
        <a href="/disclaimer/">Disclaimer</a>
        <a href="/photo-credits/">Photo credits</a>
        <a href="/sitemap.xml">Sitemap XML</a>
        <a href="/news-sitemap.xml">News sitemap</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="https://submitpr.org" rel="noopener">Press Release by SubmitPR Free</a>
      </nav>

      <div class="footer-bottom">
        <p class="footer-disclosure">${S.escapeHtml(cfg.SITE_NAME)} (${S.escapeHtml(siteHostName(cfg.SITE_URL))}) publishes client-submitted corporate and developer press releases alongside independent journalism. All client releases are clearly labelled PRESS RELEASE, with the issuing organisation named in the header.</p>
        <div class="footer-bottom-row">
          <p class="footer-publisher">Published by ${S.escapeHtml(cfg.SITE_NAME)}, an independent Indian real estate newsroom. Editor: ${S.escapeHtml(cfg.EDITOR_NAME)}.${cfg.CONTACT_EMAIL ? ` <a href="mailto:${S.escapeHtml(cfg.CONTACT_EMAIL)}">${S.escapeHtml(cfg.CONTACT_EMAIL)}</a>` : ""}${cfg.OFFICE_ADDRESS ? ` &middot; ${S.escapeHtml(cfg.OFFICE_ADDRESS)}` : ""}</p>
          <p class="footer-copyright">&copy; <span id="footer-year">${new Date().getUTCFullYear()}</span> ${S.escapeHtml(cfg.SITE_NAME)}. All rights reserved.</p>
        </div>
      </div>
    </div>
  </footer>

  ${exitDataScript}
  ${popupDataScript}
  <script defer src="/config.js"></script>
  <script defer src="/assets/js/sanitize.js"></script>
  <script defer src="/assets/js/supabase-lite.js"></script>
  <script defer src="/assets/js/main.js"></script>
  ${seasonActive() && (pageAttr === "home" || pageAttr === "season") ? seasonScriptTags() : ""}
  ${extraScriptsHtml}
</body>
</html>`;
}

function renderReleaseCard(r, headingTag = "h3") {
  const catSlug = S.slugify(r.category);
  const compSlug = r.company_slug || S.slugify(r.company);
  const imgHtml =
    r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
      ? `<a class="release-card-img" href="${releasePath(r)}"><img src="${S.escapeHtml(r.image_url)}" alt="${S.escapeHtml(r.image_alt || r.title)}" loading="lazy" width="800" height="420"></a>`
      : "";
  const dateIso = r.published_at || r.submitted_at || "";

  return `<article class="card release-card" data-release-slug="${S.escapeHtml(r.slug)}">
  ${imgHtml}
  <div class="release-card-body">
    <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
      <a class="badge badge-cat" href="/category/${encodeURIComponent(catSlug)}/">${S.escapeHtml(r.category)}</a>
      ${r.is_demo ? '<span class="badge badge-demo">Demo</span>' : ""}
      ${isClientIssuer(r.company) ? '<span class="badge badge-client">Client</span>' : ""}
    </div>
    <${headingTag} class="release-card-title"><a href="${releasePath(r)}">${S.escapeHtml(r.title)}</a></${headingTag}>
    <p class="release-summary-clamp">${S.escapeHtml(r.summary)}</p>
    <div class="release-meta" style="align-items:center;">
      <span class="issuer-row">${renderIssuerBadge(r)}<a href="/company/${encodeURIComponent(compSlug)}/">${S.escapeHtml(r.company)}</a></span>
      <time datetime="${S.escapeHtml(dateIso)}">${S.escapeHtml(S.formatDate(dateIso))}</time>
    </div>
  </div>
</article>`;
}

function renderSidebar(categoryCounts, activePromos, { release = null, category = "", moreFrom = [], moreFromCompany = "", topHtml = "", showSubmitCard = true, showCategories = true } = {}) {
  const sidebarPromo = pickPromo(activePromos, "sidebar_card", { release, category });
  // Sidebar lists the sections that actually carry releases, biggest first, so a
  // reader lands on shelves with something on them.
  const sidebarCats = Object.keys(categoryCounts)
    .filter((cat) => (categoryCounts[cat] || 0) > 0)
    .sort((a, b) => (categoryCounts[b] || 0) - (categoryCounts[a] || 0))
    .slice(0, 8);
  const catItems = sidebarCats.map((cat) => {
    const slug = S.slugify(cat);
    return `<li><a href="/category/${slug}/"><span>${S.escapeHtml(cat)}</span><span>${categoryCounts[cat] || 0}</span></a></li>`;
  }).join("") + `<li><a href="/press-releases/"><span>All press releases</span><span>${ARROW}</span></a></li>`;

  return `<aside class="sidebar" aria-label="Sidebar">
  ${topHtml}
  ${showCategories ? `<div class="card sidebar-card">
    <h2>Categories</h2>
    <ul class="cat-list">${catItems}</ul>
  </div>` : ""}
  ${moreFrom.length ? `<div class="card sidebar-card">
    <h2>More from ${S.escapeHtml(moreFromCompany)}</h2>
    <ul class="cat-list">${moreFrom.map((o) => `<li><a href="${releasePath(o)}"><span>${S.escapeHtml(o.title)}</span></a></li>`).join("")}</ul>
  </div>` : ""}
  <div data-promo-slot="sidebar_card">
    ${sidebarPromo ? renderPromoBlock(sidebarPromo, "sidebar_card") : ""}
  </div>
  ${showSubmitCard ? `<div class="card sidebar-card">
    <h2>Submit a Press Release</h2>
    <p style="margin:0 0 0.85rem;font-size:0.9rem;color:var(--ink-muted);">Free newsroom distribution. All submissions are reviewed under our <a href="/editorial-policy/">Editorial Policy</a>.</p>
    <a class="btn btn-accent btn-sm" href="/submit/">Submit Free PR</a>
  </div>` : ""}
</aside>`;
}

// A brand family keeps its project releases together even when the issuer name
// differs (BluBay releases are filed by BluBay by ORA Land but belong to ORA).
const BRAND_ALIASES = { "blubay-by-ora-land": "ora-group" };
function brandSlugOf(release) {
  const slug = release.company_slug || S.slugify(release.company);
  return BRAND_ALIASES[slug] || slug;
}

function renderReleasePage(cfg, r, allReleases, categoryCounts, activePromos, areas = []) {
  const catSlug = S.slugify(r.category);
  const compSlug = r.company_slug || S.slugify(r.company);

  const inArticlePromo = pickPromo(activePromos, "in_article", { release: r });
  const footerPromo = pickPromo(activePromos, "footer_strip", { release: r });
  const exitPromo = pickPromo(activePromos, "exit_intent", { release: r });

  const hasWebsite = S.isSafeHttpUrl(r.website);
  const allowDofollow = Boolean(r.allow_dofollow);
  const websiteRel = "nofollow sponsored noopener";

  let sanitizedBody = S.sanitizeRichHtml(r.body, {
    allowDofollow,
    primaryLinkAlreadyGranted: false,
    siteUrl: cfg.SITE_URL
  });
  if (inArticlePromo) {
    sanitizedBody = S.injectInArticlePromo(sanitizedBody, renderPromoBlock(inArticlePromo, "in_article"));
  }

  const heroImg =
    r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
      ? `<figure class="article-hero"><img src="${S.escapeHtml(r.image_url)}" alt="${S.escapeHtml(r.image_alt || r.title)}" width="800" height="420" fetchpriority="high"></figure>`
      : "";

  const pill = (t) => `<a class="tag-pill" href="/tag/${encodeURIComponent(S.slugify(t))}/">${S.escapeHtml(t)}</a>`;
  const grouped = splitTags(r);
  const tagsHtml = [
    grouped.industry.length
      ? `<div class="tag-group"><span class="tag-group-label">Industry</span><div class="tag-row">${grouped.industry.map(pill).join("")}</div></div>`
      : "",
    grouped.features.length
      ? `<div class="tag-group"><span class="tag-group-label">Feature</span><div class="tag-row">${grouped.features.map(pill).join("")}</div></div>`
      : "",
    grouped.keywords.length
      ? `<div class="tag-group"><span class="tag-group-label">Keywords</span><div class="tag-row">${grouped.keywords.map(pill).join("")}</div></div>`
      : ""
  ].join("");

  // The locality a release is about, where the wire has a guide for it. Matched
  // on the area name appearing in the headline or the tags, never inferred.
  const releaseHaystack = `${r.title || ""} ${(r.tags || []).join(" ")}`.toLowerCase();
  const releaseAreas = areas
    .filter((x) => String(x.name || "").length > 3 && releaseHaystack.includes(String(x.name).toLowerCase()))
    .slice(0, 3);
  const releaseAreaLinks = releaseAreas.length
    ? `<p class="np-meta area-link-row">Locality guide${releaseAreas.length > 1 ? "s" : ""}: ${releaseAreas
        .map((x) => `<a href="/area/${x.slug}/">${S.escapeHtml(x.name)}</a>`)
        .join(" &middot; ")} &middot; <a href="/areas/">All areas we cover</a></p>`
    : "";

  const publishedIso = r.published_at || r.submitted_at || new Date().toISOString();
  const modifiedIso = r.updated_at || publishedIso;
  const formattedPublished = S.formatDate(publishedIso);
  const formattedUpdated = S.formatDate(modifiedIso);
  const datelineText = r.dateline ? `${r.dateline}, ${formattedPublished}` : formattedPublished;
  const aboutText = r.company_about || `${r.company} distributes official announcements via ${cfg.SITE_NAME}.`;
  const editorName = r.reviewed_by || cfg.EDITOR_NAME;
  const canonicalUrl = toAbsoluteUrl(cfg.SITE_URL, releasePath(r));
  const encodedUrl = encodeURIComponent(canonicalUrl);
  const encodedTitle = encodeURIComponent(r.title);

  const related = allReleases
    .filter((other) => other.slug !== r.slug)
    .map((other) => {
      let score = other.category === r.category ? 2 : 0;
      const myTags = new Set(r.tags || []);
      for (const t of other.tags || []) if (myTags.has(t)) score += 1;
      return { other, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.other);

  const moreFrom = allReleases.filter((other) => other.slug !== r.slug && other.company === r.company).slice(0, 4);

  // Every release in the same brand family links to the rest of that family, so a
  // reader on any Max Estates or ORA Group release can reach the whole project set.
  const brandSlug = brandSlugOf(r);
  const brandPeers = allReleases.filter((other) => other.slug !== r.slug && brandSlugOf(other) === brandSlug);
  const brandName = (() => {
    const counts = new Map();
    for (const peer of [...brandPeers, r]) counts.set(peer.company, (counts.get(peer.company) || 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  })();
  const linkedAlready = new Set([...related.map((x) => x.slug), ...moreFrom.map((x) => x.slug)]);
  const clusterPeers = brandPeers
    .filter((peer) => !linkedAlready.has(peer.slug))
    .sort((a, b) => String(b.published_at || b.submitted_at || "").localeCompare(String(a.published_at || a.submitted_at || "")));
  const brandSiteHost = (() => {
    try {
      return hasWebsite ? new URL(r.website).hostname.replace(/^www\./, "") : "";
    } catch {
      return "";
    }
  })();
  const clusterHtml = clusterPeers.length
    ? `<section class="section-block" aria-label="All ${S.escapeHtml(brandName)} releases">
  <div class="section-head"><h2>All ${S.escapeHtml(brandName)} releases</h2>${hasWebsite ? `<a href="${S.escapeHtml(r.website)}" target="_blank" rel="${websiteRel}">${S.escapeHtml(brandSiteHost)} ${ARROW}</a>` : `<a href="/company/${encodeURIComponent(compSlug)}/">Every release ${ARROW}</a>`}</div>
  <ul class="cat-list">
    ${clusterPeers.map((peer) => `<li><a href="${releasePath(peer)}"><span>${S.escapeHtml(peer.title)}</span><span>${S.escapeHtml(S.formatDate(peer.published_at || peer.submitted_at || ""))}</span></a></li>`).join("\n    ")}
  </ul>
</section>`
    : "";

  const relatedHtml = related.length
    ? `<section class="section-block" style="margin-top:2rem;">
  <div class="section-head"><h2>Related Releases</h2><a href="/category/${encodeURIComponent(catSlug)}/">More in ${S.escapeHtml(r.category)} ${ARROW}</a></div>
  <div class="cards-grid related-feed">
    ${related.map((item) => renderReleaseCard(item, "h3")).join("\n")}
  </div>
</section>`
    : "";

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Press Releases", path: "/press-releases/" },
    { name: r.title, path: releasePath(r) }
  ];
  // The visible trail keeps the headline short: the full title is on the next line
  // anyway, and an untruncated 100-character trail runs off the column.
  const shortTitle = r.title.length > 46 ? `${r.title.slice(0, 46).replace(/\s+\S*$/, "")}\u2026` : r.title;
  const trailCrumbs = [...crumbs.slice(0, 2), { name: shortTitle, path: crumbs[2].path }];

  // Attribution: only what the issuer supplied. Nothing is invented here.
  const hostOf = (url) => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  };
  const contactPhone = (r.media_contact_phone || "").trim();
  const contactEmail = (r.media_contact_email || r.contact_email || "").trim();
  const contactName = (r.media_contact_name || "").trim();
  const contactRole = (r.media_contact_role || "").trim();
  const sourceUrl = (r.source_url || "").trim();
  const sourceLabel = (r.source_label || "").trim() || (sourceUrl ? hostOf(sourceUrl) : "");
  const issuerHost = hasWebsite ? hostOf(r.website) : "";
  const contactBits = [];
  if (contactName) {
    contactBits.push(`<strong>${S.escapeHtml(contactName)}</strong>${contactRole ? `, ${S.escapeHtml(contactRole)}` : ""}`);
  }
  if (contactPhone) {
    contactBits.push(`Tel <a href="tel:${S.escapeHtml(contactPhone.replace(/[^+\d]/g, ""))}">${S.escapeHtml(contactPhone)}</a>`);
  }
  if (contactEmail) {
    contactBits.push(`<a href="mailto:${S.escapeHtml(contactEmail)}">${S.escapeHtml(contactEmail)}</a>`);
  }
  if (contactBits.length && !contactName && r.media_contact_org) {
    contactBits.unshift(`${S.escapeHtml(r.media_contact_org)} media enquiries`);
  }
  const mediaContactHtml = contactBits.length
    ? contactBits.join(" &middot; ")
    : `No named media contact was supplied with this release. Enquiries go to <a href="/company/${encodeURIComponent(compSlug)}/">${S.escapeHtml(r.company)}</a>${issuerHost ? ` through <a href="${S.escapeHtml(r.website)}" target="_blank" rel="noopener">${S.escapeHtml(issuerHost)}</a>` : ""}.`;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: r.title,
    description: r.summary,
    datePublished: publishedIso,
    dateModified: modifiedIso,
    articleSection: (Array.isArray(r.industry) && r.industry[0]) || r.category,
    keywords: Array.isArray(r.tags) ? r.tags.join(", ") : "",
    image: r.image_url ? [toAbsoluteUrl(cfg.SITE_URL, r.image_url)] : [`${cfg.SITE_URL}/assets/img/logo-512.png`],
    author: {
      "@type": "Organization",
      name: r.company,
      url: hasWebsite ? r.website : toAbsoluteUrl(cfg.SITE_URL, `/company/${compSlug}/`)
    },
    publisher: {
      "@type": "Organization",
      name: cfg.SITE_NAME,
      url: cfg.SITE_URL,
      logo: { "@type": "ImageObject", url: `${cfg.SITE_URL}/assets/img/logo-512.png`, width: 512, height: 512 }
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
    ...(contactPhone || contactEmail
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "media",
            organizationName: r.company,
            ...(contactPhone ? { telephone: contactPhone } : {}),
            ...(contactEmail ? { email: contactEmail } : {})
          }
        }
      : {}),
    ...(hasWebsite
      ? { sourceOrganization: { "@type": "Organization", name: r.company, url: r.website } }
      : {})
  };

  const stamp = (iso) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) {
      const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: IST_ZONE }).formatToParts(new Date(`${iso}T00:00:00${IST_OFFSET}`));
      const g = (t) => (parts.find((x) => x.type === t) || {}).value || "";
      return `${g("day")} ${g("month")} ${g("year")}`;
    }
    const d = new Date(iso || Date.now());
    if (Number.isNaN(d.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      hour12: false, timeZone: "Asia/Kolkata"
    }).formatToParts(d);
    const g = (t) => (parts.find((x) => x.type === t) || {}).value || "";
    return `${g("day")} ${g("month")} ${g("year")}, ${g("hour")}:${g("minute")} IST`;
  };
  const filing = FACTSHEETS.get(r.slug);
  const summaryRows = [];
  summaryRows.push(["Issuer", S.escapeHtml(r.company)]);
  if (filing && filing.project) summaryRows.push(["Project", S.escapeHtml(filing.project)]);
  if (filing && filing.rera_number) summaryRows.push(["RERA registration", `<span class="mono">${S.escapeHtml(filing.rera_number)}</span>`]);
  if (filing && filing.location) summaryRows.push(["Location", S.escapeHtml(filing.location)]);
  if (filing && filing.sizes && !/not stated/i.test(filing.sizes)) summaryRows.push(["Sizes", S.escapeHtml(filing.sizes)]);
  if (filing && filing.status) summaryRows.push(["Status", S.escapeHtml(filing.status)]);
  summaryRows.push(["Beat", S.escapeHtml(r.category)]);
  const issuerSummaryHtml = summaryRows.length > 1
    ? `<section class="np-summary" aria-label="Issuer project summary">
      <div class="np-module-head"><h2>Issuer Project Summary</h2><span class="np-meta">As disclosed by the issuer</span></div>
      <table class="np-index">
        <thead><tr><th scope="col">Metric</th><th scope="col">Disclosed figure</th></tr></thead>
        <tbody>${summaryRows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</tbody>
      </table>
    </section>`
    : "";

  const bodyHtml = `${renderBreadcrumbsHtml(trailCrumbs)}
<div class="release-layout">
  <div>
    <article class="card article-card" data-release-context="1" data-release-id="${S.escapeHtml(r.id || "")}" data-release-category="${S.escapeHtml(r.category)}" data-attached-promo-id="${S.escapeHtml(r.promo_id || "")}">
      <div class="np-pr-band">
        <span class="np-pr-label">Press Release &middot; Client-Submitted Wire</span>
        <span class="np-pr-time">${S.escapeHtml(stamp(publishedIso))}</span>
      </div>
      <div class="np-issuer">
        <span class="np-issuer-label">Issued By</span>
        <a class="np-issuer-name" href="/company/${encodeURIComponent(compSlug)}/">${S.escapeHtml(r.company)}</a>
        <span class="np-issuer-codes">Beat: <a href="/category/${encodeURIComponent(catSlug)}/">${S.escapeHtml(r.category)}</a></span>
        ${isClientIssuer(r.company) ? '<span class="np-issuer-codes">Client release</span>' : ""}
        ${r.is_demo ? '<span class="np-issuer-codes">Demo</span>' : ""}
      </div>
      <header class="article-header" style="padding:16px 0 0;">
        <h1 class="page-title article-title">${S.escapeHtml(r.title)}</h1>
        <p class="article-deck">${S.escapeHtml(r.summary)}</p>
        <div class="article-byline">
          <time datetime="${S.escapeHtml(publishedIso)}">${S.escapeHtml(datelineText)}</time>
          <span class="byline-dot" aria-hidden="true">&middot;</span>
          <span>Reviewed by ${S.escapeHtml(editorName)}</span>
        </div>
      </header>
      ${heroImg}
      <p class="np-notice" role="note"><strong>Notice:</strong> This is a corporate press release distributed through the ${S.escapeHtml(cfg.SITE_NAME)} client wire. The newsroom did not author or independently verify the claims below. Statements, figures and images remain the responsibility of ${S.escapeHtml(r.company)}.</p>
      <div data-promo-slot="in_article" hidden></div>
      <div id="release-article-body" class="article-body">
        ${sanitizedBody}
      </div>
      ${issuerSummaryHtml}
      ${tagsHtml ? `<div class="tag-row" aria-label="Topics">${tagsHtml}</div>` : ""}
      ${releaseAreaLinks}
      ${reraLinkHtml({ text: `${r.title} ${(r.tags || []).join(" ")} ${S.stripHtml(r.body || "").slice(0, 4000)}` })}
      <p class="policy-note">Reviewed under our <a href="/editorial-policy/">Editorial Policy</a>${formattedUpdated !== formattedPublished ? `. Last updated <time datetime="${S.escapeHtml(modifiedIso)}">${S.escapeHtml(formattedUpdated)}</time>` : ""}. Statements remain the responsibility of the issuing organization.</p>
      <div class="share-bar" aria-label="Share this release">
        <span class="share-label">Share:</span>
        <button id="share-copy-btn" type="button" class="btn btn-outline btn-sm">Copy Link</button>
        <a class="btn btn-outline btn-sm" href="https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}" target="_blank" rel="noopener noreferrer">X / Twitter</a>
        <a class="btn btn-outline btn-sm" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a class="btn btn-outline btn-sm" href="mailto:?subject=${encodedTitle}&body=${encodedUrl}">Email</a>
      </div>
      <section class="info-box" aria-label="About the issuer">
        <h2>About ${S.escapeHtml(r.company)}</h2>
        <p style="margin:0 0 0.5rem;">${S.escapeHtml(aboutText)}</p>
        <div class="release-meta">
          <a href="/company/${encodeURIComponent(compSlug)}/">All releases from ${S.escapeHtml(r.company)}</a>
          ${hasWebsite ? `<a href="${S.escapeHtml(r.website)}" target="_blank" rel="${websiteRel}">${S.escapeHtml(r.website)}</a>` : ""}
        </div>
      </section>
      <section class="info-box attribution-box" aria-label="Attribution and source">
        <h2>Attribution</h2>
        <dl class="attrib-list">
          <div>
            <dt>Issued by</dt>
            <dd><a href="/company/${encodeURIComponent(compSlug)}/"><strong>${S.escapeHtml(r.company)}</strong></a>${issuerHost && issuerHost.replace(/^www\./, "").toLowerCase() !== r.company.replace(/[^a-z0-9.]/gi, "").toLowerCase() ? ` &middot; <a href="${S.escapeHtml(r.website)}" target="_blank" rel="${websiteRel}">${S.escapeHtml(issuerHost)}</a>` : ""}</dd>
          </div>
          <div>
            <dt>Media contact</dt>
            <dd>${mediaContactHtml}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>${
              sourceUrl
                ? `<a href="${S.escapeHtml(sourceUrl)}" target="_blank" rel="${websiteRel}">${S.escapeHtml(sourceLabel)}</a>`
                : `No external source was supplied with this release. It is published as filed by ${S.escapeHtml(r.company)}.`
            }</dd>
          </div>
          <div>
            <dt>Responsibility</dt>
            <dd>Statements, figures, quotes and images in this release are the responsibility of ${S.escapeHtml(r.company)}, not of ${S.escapeHtml(cfg.SITE_NAME)}. Review here checks publication standards, not the truth of every claim.</dd>
          </div>
        </dl>
      </section>
    </article>
    <div data-promo-slot="footer_strip">
      ${footerPromo ? renderPromoBlock(footerPromo, "footer_strip") : ""}
    </div>
    ${relatedHtml}
    ${clusterHtml}
  </div>
  ${renderSidebar(categoryCounts, activePromos, { release: r, moreFrom, moreFromCompany: r.company })}
</div>`;

  return renderLayout({
    cfg,
    title: r.title,
    description: r.summary,
    canonicalPath: releasePath(r),
    ogType: "article",
    ogImage: r.image_url || "/assets/img/og-default.png",
    robots: r.is_demo ? "noindex, nofollow" : "index, follow",
    categoryAttr: r.category,
    jsonLdBlocks: [articleJsonLd, buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
    exitPromo,
    bodyHtml
  });
}

function renderStaticPages(cfg, categoryCounts, activePromos) {
  const exitPromo = pickPromo(activePromos, "exit_intent");
  const sidebar = renderSidebar(categoryCounts, activePromos);

  // Submit page (3-step wizard)
  const submitCategories = S.CATEGORIES.map((c) => `<option value="${S.escapeHtml(c)}">${S.escapeHtml(c)}</option>`).join("");
  const tagChecks = (group, list) =>
    list.length
      ? `<div class="tag-check-grid">${list
          .map(
            (t) =>
              `<label class="tag-check"><input type="checkbox" name="${group}" value="${S.escapeHtml(t)}"> <span>${S.escapeHtml(t)}</span></label>`
          )
          .join("")}</div>`
      : `<p class="field-meta-row">No ${group} tags are set up yet.</p>`;
  const industryChecks = tagChecks("industry", TAXONOMY.industry);
  const featureChecks = tagChecks("features", TAXONOMY.feature);
  const submitRailHtml = `<div class="rail-section">
    <h2>Before you submit</h2>
    <ul class="checklist">
      <li>A headline of 60 to 110 characters that says what happened.</li>
      <li>A first paragraph that answers who, what, when and where.</li>
      <li>One wide image, 1200x630 or larger, that you own.</li>
      <li>A media contact who answers the same day.</li>
      <li>No more than two outbound links in the body.</li>
    </ul>
  </div>
  <div class="rail-section">
    <h2>How the queue works</h2>
    <ol class="queue">
      <li>You submit. The release enters the editorial queue as pending.</li>
      <li>An editor reads it, usually within one business day.</li>
      <li>Approved releases publish to the wire, the RSS feed and the sitemap.</li>
    </ol>
  </div>
  <div class="rail-section">
    <h2>We do not publish</h2>
    <ul class="plain-list">
      <li>Duplicate or near duplicate releases.</li>
      <li>Thin promotional copy with no news in it.</li>
      <li>Adult, gambling or supplement claims.</li>
      <li>Images you do not hold the rights to.</li>
    </ul>
  </div>
  <div class="rail-section">
    <h2>Help</h2>
    <ul class="rail-links">
      <li><a href="/how-to-write-a-press-release/">How to write a press release</a></li>
      <li><a href="/guidelines/">Submission guidelines</a></li>
      <li><a href="/editorial-policy/">Editorial policy</a></li>
      <li><a href="/free-vs-paid-press-release-distribution/">Free vs paid distribution</a></li>
    </ul>
  </div>`;
  const submitCrumbs = [{ name: "Home", path: "/" }, { name: "Submit Free PR", path: "/submit/" }];
  writeOut(
    "submit/index.html",
    renderLayout({
      cfg,
      title: "Submit PR free: press release submission for India",
      description: "Submit a press release free to an editor-reviewed Indian property wire. No account, no fee, one release per company every 30 days, read in a business day.",
      canonicalPath: "/submit/",
      robots: cfg.SUBMIT_ENDPOINT || (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) ? "index, follow" : "noindex, follow",
      navActive: "submit",
      jsonLdBlocks: [
        buildBreadcrumbJsonLd(cfg.SITE_URL, submitCrumbs),
        {
          "@type": "FAQPage",
          mainEntity: [
            ["Is submitting a press release free?", "Yes. There is no fee, no account and no software. Each organization can publish one release every 30 days."],
            ["How long does approval take?", "An editor reads every submission and normally publishes within one business day. A release sits as pending until it is approved, and nothing is published automatically."],
            ["What does the editor check?", "That the release is legible, attributed to a named organization, carries a media contact who can answer the same day, and stays inside what we publish: Indian real estate, business, technology and finance."],
            ["Do links in my release count for SEO?", "Outbound links are nofollow and marked sponsored unless an editor grants otherwise, with two in the body at most. The value of a release here is the published, attributed record, not a link."],
            ["What if something is wrong after it publishes?", "Ask for a factual correction at any time. A published release shows its original date and the date of the last update, so a reader can see what changed."]
          ].map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))
        }
      ],
      extraScripts: ["/assets/js/submit.js"],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(submitCrumbs)}
<header class="page-masthead">
  <div class="np-pagehead">
    <a class="np-kicker" href="/press-releases/">Client Wire Desk</a>
    <h1 class="np-page-title">Submit a Press Release Free</h1>
    <p class="np-meta">Free, editor-read press release distribution for Indian real estate. Every accepted release publishes under the PRESS RELEASE label with the issuing organisation named in the header.</p>
  </div>
  <hr class="np-rule np-rule--major" style="margin:0 0 16px;">
  <p class="lead">Free distribution on an editor-reviewed wire, open to organizations anywhere. Write the release, attach a lead image, and an editor reads it before it publishes. No account, no fee, no software.</p>
  <ul class="fact-strip">
    <li><span>Cost</span><strong>Free</strong></li>
    <li><span>Review</span><strong>One business day</strong></li>
    <li><span>Length</span><strong>3 steps, about 10 minutes</strong></li>
    <li><span>Limit</span><strong>One release per company, per 30 days</strong></li>
  </ul>
</header>

<div class="two-col-layout">
  <div>
    <div id="submit-wizard-wrap">
      <div id="config-missing-notice" class="notice" hidden>
        <h2>Online submissions are paused</h2>
        <p>The desk is finishing its submission setup. You can still write the release below and use <strong>Copy release text</strong> to take it away, then send it to the desk. Nothing you type leaves your browser until you submit.</p>
        <p style="margin:0;"><a href="/contact/">Contact the desk</a> &middot; <a href="/guidelines/">Submission guidelines</a></p>
      </div>
      <div id="submit-status" class="alert" hidden role="status" aria-live="polite"></div>

      <div class="wizard-progress" aria-label="Submission progress">
        <div id="step-pill-1" class="wizard-step-pill is-active"><span class="step-num">1</span> Release details</div>
        <div id="step-pill-2" class="wizard-step-pill"><span class="step-num">2</span> The release</div>
        <div id="step-pill-3" class="wizard-step-pill"><span class="step-num">3</span> Contact</div>
      </div>

      <form id="press-submit-form" novalidate>
        <div class="honeypot-field" aria-hidden="true">
          <label for="hp-fax">Leave this field empty</label>
          <input id="hp-fax" name="fax_number" type="text" tabindex="-1" autocomplete="off">
        </div>

        <section id="wizard-step-1" class="wizard-panel form-grid" aria-labelledby="step1-head">
          <div class="step-head">
            <h2 id="step1-head">Release details</h2>
            <p>The headline and summary are what readers see on the front page, in search and in the feed. Both have a fixed length so releases stay uniform across the wire.</p>
          </div>
          <div class="field">
            <label for="field-title">Headline <span class="req">*</span></label>
            <input id="field-title" name="title" type="text" required minlength="60" maxlength="110" placeholder="Max Estates opens Estate 360, a 11-acre senior living community in Sector 36A">
            <div class="field-meta-row">
              <span>60 to 110 characters. Say what happened and to whom.</span>
              <span id="counter-title" class="char-counter">0 / 60–110 chars</span>
            </div>
            <span id="err-title" class="field-error" hidden></span>
          </div>
          <div class="field">
            <label for="field-summary">Summary <span class="req">*</span></label>
            <textarea id="field-summary" name="summary" rows="3" required minlength="150" maxlength="300" placeholder="Who is announcing what, the number or date that makes it news, and why it matters. Two or three plain sentences."></textarea>
            <div class="field-meta-row">
              <span>150 to 300 characters. This is the deck under the headline.</span>
              <span id="counter-summary" class="char-counter">0 / 150–300 chars</span>
            </div>
            <span id="err-summary" class="field-error" hidden></span>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-category">Category <span class="req">*</span></label>
              <select id="field-category" name="category" required>${submitCategories}</select>
              <span id="err-category" class="field-error" hidden></span>
            </div>
            <div class="field">
              <label for="field-dateline">Dateline</label>
              <input id="field-dateline" name="dateline" type="text" maxlength="80" placeholder="BERLIN, Germany">
              <div class="field-meta-row"><span>City and country, in capitals. Any city in the world.</span></div>
            </div>
          </div>
          <div class="field">
            <span class="label-strong">Industry <span class="req">*</span></span>
            ${industryChecks}
            <div class="field-meta-row"><span>Pick the industry this release is about. Choose one or two. These build the industry tag pages.</span></div>
            <span id="err-industry" class="field-error" hidden></span>
          </div>
          <div class="field">
            <span class="label-strong">Feature</span>
            ${featureChecks}
            <div class="field-meta-row"><span>Optional, up to three. Pick the news angle, such as a product launch, funding round or partnership.</span></div>
          </div>
          <div class="field">
            <label for="field-tags">Free keywords</label>
            <input id="field-tags" name="tags" type="text" placeholder="Solar, Warehouse automation, Tier 2 cities">
            <div class="field-meta-row"><span>Optional, up to 5, comma separated. Anything the two lists above do not cover.</span></div>
          </div>
          <div class="wizard-nav" style="justify-content:flex-end;">
            <button id="next-step-1" type="button" class="btn btn-accent">Continue to the release ${ARROW}</button>
          </div>
        </section>

        <section id="wizard-step-2" class="wizard-panel form-grid" aria-labelledby="step2-head" hidden>
          <div class="step-head">
            <h2 id="step2-head">The release</h2>
            <p>Plain paragraphs, subheads where the release changes subject, and one quote if you have a named one. Editors cut anything that reads as an advertisement.</p>
          </div>
          <div class="field">
            <label for="rte-body">Release body <span class="req">*</span></label>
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
            <div class="field-meta-row"><span>At least 80 characters. Two outbound links in the body at most, both nofollow unless an editor grants otherwise.</span></div>
            <span id="err-body" class="field-error" hidden></span>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-image">Lead image</label>
              <input id="field-image" name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
              <div class="field-meta-row"><span>1200x630 or wider, under 2 MB. Releases with an image get picked up in more places.</span></div>
              <span id="err-image" class="field-error" hidden></span>
              <div id="image-preview-wrap"></div>
            </div>
            <div class="field">
              <label for="field-logo">Issuer logo</label>
              <input id="field-logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
              <div class="field-meta-row"><span>Square, under 2 MB. Shown beside the company name on the release and the company page.</span></div>
              <span id="err-logo" class="field-error" hidden></span>
              <div id="logo-preview-wrap"></div>
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-image-alt">Image description</label>
              <input id="field-image-alt" name="image_alt" type="text" maxlength="160" placeholder="Towers at Estate 361 on Dwarka Expressway, Gurugram, at dusk">
              <div class="field-meta-row"><span>One plain sentence saying what the picture shows. It is the alt text screen readers announce, and what a search engine indexes.</span></div>
            </div>
            <div class="field">
              <label for="field-image-credit">Photo credit</label>
              <input id="field-image-credit" name="image_credit" type="text" maxlength="160" placeholder="Photo: Name / Wikimedia Commons, CC BY-SA 4.0">
              <div class="field-meta-row"><span>Fill this in if the picture is not yours. Leave it blank and we credit it to your company.</span></div>
            </div>
          </div>
          <div class="field">
            <label for="field-source-url">Original source URL</label>
            <input id="field-source-url" name="source_url" type="url" placeholder="https://www.example.com/the-report-you-are-announcing">
            <div class="field-meta-row"><span>Optional. If this announcement is already published somewhere else, link it here and the release will cite it.</span></div>
            <span id="err-source-url" class="field-error" hidden></span>
          </div>
          <div class="wizard-nav">
            <button id="prev-step-2" type="button" class="btn btn-outline">${ARROW_BACK} Back</button>
            <button id="next-step-2" type="button" class="btn btn-accent">Continue to contact ${ARROW}</button>
          </div>
        </section>

        <section id="wizard-step-3" class="wizard-panel form-grid" aria-labelledby="step3-head" hidden>
          <div class="step-head">
            <h2 id="step3-head">Who is issuing this</h2>
            <p>The company page, the About block and the media contact on the release all come from here. Use an address a journalist can reach the same day.</p>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-company">Company or organization <span class="req">*</span></label>
              <input id="field-company" name="company" type="text" required minlength="2" maxlength="120" placeholder="Max Estates Limited">
              <span id="err-company" class="field-error" hidden></span>
            </div>
            <div class="field">
              <label for="field-website">Company website</label>
              <input id="field-website" name="website" type="url" placeholder="https://example.org">
              <span id="err-website" class="field-error" hidden></span>
            </div>
          </div>
          <div class="field">
            <label for="field-company-about">About the issuer</label>
            <textarea id="field-company-about" name="company_about" rows="2" maxlength="500" placeholder="Two factual sentences about the organization. This becomes the boilerplate under the release."></textarea>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="field-contact-name">Media contact name</label>
              <input id="field-contact-name" name="contact_name" type="text" maxlength="100" placeholder="Jane Doe, Head of Communications">
            </div>
            <div class="field">
              <label for="field-contact-email">Media contact email <span class="req">*</span></label>
              <input id="field-contact-email" name="contact_email" type="email" required placeholder="press@company.com">
              <span id="err-email" class="field-error" hidden></span>
            </div>
          </div>
          <div id="turnstile-wrap" class="field" hidden>
            <label>Spam verification</label>
            <div id="cf-turnstile-widget"></div>
            <span id="err-turnstile" class="field-error" hidden></span>
          </div>
          <p class="terms-note">By submitting you confirm the release is accurate, that you hold the rights to every image, and that you are authorized to send it for the organization. Submissions are checked under our <a href="/editorial-policy/">Editorial Policy</a> and <a href="/guidelines/">Submission Guidelines</a>.</p>
          <div class="wizard-nav">
            <button id="prev-step-3" type="button" class="btn btn-outline">${ARROW_BACK} Back</button>
            <div class="btn-row">
              <button id="copy-release-btn" type="button" class="btn btn-outline" hidden>Copy release text</button>
              <button id="submit-release-btn" type="submit" class="btn btn-accent">Submit press release</button>
            </div>
          </div>
        </section>
      </form>
    </div>

    <div id="submit-success-screen" class="success-panel" hidden>
      <p class="kicker"><span class="kicker-label">Received</span></p>
      <h2>Submitted for review</h2>
      <p class="success-lede">The release is in the editorial queue with status <code>pending</code>. An editor usually reads it within one business day. Approved releases publish to the wire, the RSS feed and the sitemap.</p>
      <div class="btn-row">
        <a class="btn btn-navy" href="/">Return to the front page</a>
        <button id="submit-another-btn" type="button" class="btn btn-outline">Submit another release</button>
      </div>
    </div>

    <section class="np-standards" aria-label="Wire desk standards">
      <div class="np-module-head"><h2>Wire Desk Standards</h2></div>
      <ol class="np-standards-list">
        <li>Every project launch release must carry a valid state RERA registration number.</li>
        <li>Headlines state a factual milestone, land acquisition or financial close, without superlatives.</li>
        <li>Every published release carries the issuer's legal name and the permanent client-release label.</li>
      </ol>
    </section>

    <section class="np-faq" aria-labelledby="submit-faq-head" style="margin-top:2rem;">
      <div class="np-module-head"><h2 id="submit-faq-head">How to submit a press release for free</h2></div>
      <p>Filing is free and needs no account. Write the headline, the summary and the body, attach one wide image, name a media contact who can answer the same day, and send it. An editor reads every submission before it publishes, so the form asks for the things that review depends on rather than for a password.</p>
      <p>What you get back is a permanent page on this site under the PRESS RELEASE label, with the issuing organisation named in the header and the media contact shown for journalists. The page goes into the sitemap and the RSS feed, and it stays up unless a correction or a removal request changes it.</p>
      <p>What it is not: a guarantee of coverage, a paid placement, or a way to publish without review. Promotional blocks are separate, labelled <strong>Sponsored</strong>, and never mixed into the newsroom columns.</p>

    </section>
  </div>
  ${renderSidebar(categoryCounts, activePromos, { topHtml: submitRailHtml, showSubmitCard: false, showCategories: false })}
</div>

<section class="guide-strip" aria-label="Writing guidance">
  <div>
    <h3>Headline</h3>
    <p>Lead with the news, not the company name. "Max Estates opens Estate 360 in Sector 36A" beats "Max Estates is pleased to announce".</p>
    <a href="/how-to-write-a-press-release/">How to write a press release</a>
  </div>
  <div>
    <h3>Body</h3>
    <p>First paragraph answers who, what, when and where. Then the detail, one quote if you have a named one, and the boilerplate last.</p>
    <a href="/guidelines/">Submission guidelines</a>
  </div>
  <div>
    <h3>Images and links</h3>
    <p>One wide lead image you own. Two outbound links in the body at most, both nofollow unless an editor grants otherwise.</p>
    <a href="/editorial-policy/">Editorial policy</a>
  </div>
</section>

<section class="section-block" aria-label="Submission and approval questions">
  <div class="section-head"><h2>Submission and approval</h2><span>What happens after you press submit</span></div>
  <div class="prose-card">
    <h3>Is submitting a press release free?</h3>
    <p>Yes. There is no fee, no account and no software. Each organization can publish one release every 30 days.</p>
    <h3>How long does approval take?</h3>
    <p>An editor reads every submission and normally publishes within one business day. A release sits as pending until it is approved, and nothing is published automatically.</p>
    <h3>What does the editor check?</h3>
    <p>That the release is legible, attributed to a named organization, carries a media contact who can answer the same day, and stays inside what we publish: Indian real estate, business, technology and finance. Approval means it meets those standards. It is not an endorsement of the claims, and figures and quotes remain the issuer's responsibility.</p>
    <h3>Do links in my release count for SEO?</h3>
    <p>Outbound links are nofollow and marked sponsored unless an editor grants otherwise, with two in the body at most. The value of a release here is the published, attributed record, not a link.</p>
    <h3>What if something is wrong after it publishes?</h3>
    <p>Ask for a factual correction at any time. A published release shows its original date and the date of the last update, so a reader can see what changed.</p>
  </div>
</section>`
    })
  );

  // When the site has no database behind it, the editor desk points at the free
  // git-based CMS instead of a login form that cannot work.
  function renderCmsAdminPanel(cfg) {
    return `<div class="card form-card">
  <h1 class="page-title">Content Desk</h1>
  <p class="lead">This site is edited through a free, git-based CMS. You sign in with GitHub, open a story or a release, change it and save. The save is committed to the repository and the site rebuilds by itself in about a minute.</p>
  <p style="margin-top:1.25rem;"><a class="btn btn-navy" href="https://app.pagescms.org/" target="_blank" rel="noopener">Open the content editor</a> <a class="btn btn-outline" href="/admin/news/" style="margin-left:0.5rem;">News desk</a></p>

  <h2 style="font-size:1.25rem;margin-top:1.75rem;">First time only</h2>
  <ol style="padding-left:1.25rem;line-height:1.8;">
    <li>Open the content editor and sign in with the GitHub account that owns the repository.</li>
    <li>Install the Pages CMS app on the <code>publicprrelease</code> account when GitHub asks. It is given access only to the repository you pick.</li>
    <li>Choose <code>publicprrelease/publicprrelease.github.io</code>.</li>
  </ol>

  <h2 style="font-size:1.25rem;margin-top:1.75rem;">What you can edit</h2>
  <ul style="padding-left:1.25rem;line-height:1.8;">
    <li><strong>News</strong> (<code>content/articles/</code>): the headline, standfirst, section, author, body, lead image, the featured and trending flags, the sponsored flag, and the SEO title and meta description. This is where Market News, Project Launches, Policy &amp; RERA, City Guides and Home Buying Tips stories are written.</li>
    <li><strong>Authors</strong> (<code>content/authors/</code>): name, role, bio, photo and LinkedIn. Every author gets a page at <code>/author/&lt;slug&gt;/</code>.</li>
    <li><strong>Releases</strong> (<code>content/releases/</code>): everything a press release needs, plus the featured flag and whether it is published.</li>
    <li><strong>Promotions</strong> (<code>content/promotions/</code>): the sponsored cards in the sidebar, inside articles and in the footer.</li>
  </ul>
  <p>Images are uploaded into the repository itself, so there is no bucket, no database and nothing to pay for.</p>

  <h2 style="font-size:1.25rem;margin-top:1.75rem;">House rules the build enforces</h2>
  <ul style="padding-left:1.25rem;line-height:1.8;">
    <li>A news article needs a title, slug, section, author and body. The build stops with the file name if one is missing.</li>
    <li>Sample articles are marked <code>"is_sample": true</code> and publish with a visible "Sample article" banner and <code>noindex</code>. Remove the flag when the real story replaces the placeholder.</li>
    <li>A press release needs a title, slug, summary, body, category and company.</li>
    <li>Anything sponsored must carry <code>"is_sponsored": true</code> so the label renders.</li>
  </ul>

  <h2 style="font-size:1.25rem;margin-top:1.75rem;">If the editor is unavailable</h2>
  <p>Every story and release is one file in the repository. Editing that file on GitHub does the same thing: commit the change and the site rebuilds.</p>
</div>`;
  }

  // Admin page
  const adminCats = S.CATEGORIES.map((c) => `<option value="${S.escapeHtml(c)}">${S.escapeHtml(c)}</option>`).join("");
  const adminCrumbs = [{ name: "Home", path: "/" }, { name: "Editor Desk", path: "/admin/" }];
  const supabaseConfigured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  const adminBodyHtml = supabaseConfigured
    ? `<div class="card form-card">
  <h1 class="page-title">Editor Desk</h1>
  <div id="admin-alert" class="alert" hidden role="alert"></div>

  <section id="admin-login-section">
    <p class="lead">Sign in with your authorized Supabase Admin account to review pending submissions and manage approved releases and promotions.</p>
    <form id="admin-login-form" class="form-grid" style="max-width:420px;">
      <div class="field"><label for="login-email">Admin Email</label><input id="login-email" type="email" required autocomplete="username"></div>
      <div class="field"><label for="login-password">Password</label><input id="login-password" type="password" required autocomplete="current-password"></div>
      <div><button id="admin-login-btn" type="submit" class="btn btn-navy">Sign In</button></div>
    </form>
  </section>

  <section id="admin-dashboard-section" hidden>
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1.25rem;">
      <div>Signed in as <strong id="admin-user-email">Admin</strong></div>
      <button id="admin-logout-btn" type="button" class="btn btn-outline btn-sm">Sign Out</button>
    </div>

    <div class="admin-tabs" role="tablist">
      <button type="button" class="tab-btn" role="tab" aria-selected="true" data-admin-tab="pending">Pending <span id="count-pending">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="approved">Approved <span id="count-approved">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="rejected">Rejected <span id="count-rejected">(0)</span></button>
      <button type="button" class="tab-btn" role="tab" aria-selected="false" data-admin-tab="promotions">Promotions <span id="count-promotions">(0)</span></button>
    </div>

    <div id="tab-panel-releases">
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr><th>Release</th><th>Status</th><th>Featured</th><th>Link Policy</th><th>Date</th><th>Actions</th></tr>
          </thead>
          <tbody id="admin-releases-body"><tr><td colspan="6">Loading...</td></tr></tbody>
        </table>
      </div>

      <div id="release-editor-panel" class="card form-card" style="margin-top:1.5rem;" hidden>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
          <h2 style="margin:0;">Edit Release / Submission</h2>
          <button id="close-edit-panel-btn" type="button" class="btn btn-outline btn-sm">Close</button>
        </div>
        <form id="release-edit-form" class="form-grid">
          <input type="hidden" id="edit-release-id">
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-title">Headline</label><input id="edit-title" type="text" required></div>
            <div class="field"><label for="edit-slug">Slug</label><input id="edit-slug" type="text" required></div>
          </div>
          <div class="field"><label for="edit-summary">Summary</label><textarea id="edit-summary" rows="2" required></textarea></div>
          <div class="field"><label for="edit-body">Body (HTML)</label><textarea id="edit-body" rows="7" required></textarea></div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-category">Category</label><select id="edit-category">${adminCats}</select></div>
            <div class="field"><label for="edit-tags">Tags (comma-separated)</label><input id="edit-tags" type="text"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="edit-company">Company</label><input id="edit-company" type="text" required></div>
            <div class="field"><label for="edit-website">Website</label><input id="edit-website" type="url"></div>
          </div>
          <div class="field"><label for="edit-company-about">About the Issuer</label><textarea id="edit-company-about" rows="2"></textarea></div>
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
              <select id="edit-status"><option value="pending">pending</option><option value="approved">approved</option><option value="rejected">rejected</option></select>
            </div>
            <div id="edit-release-only-fields" class="field">
              <label for="edit-promo-id">Pin Specific Promo Block</label>
              <select id="edit-promo-id"><option value="">-- Use Default Placement Rotation --</option></select>
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="edit-featured" type="checkbox"> Mark Featured</label>
            <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="edit-dofollow" type="checkbox"> Allow 1 Dofollow Link</label>
          </div>
          <div class="field"><label for="edit-admin-notes">Admin Notes</label><textarea id="edit-admin-notes" rows="2"></textarea></div>
          <div><button type="submit" class="btn btn-navy">Save Changes</button></div>
        </form>
      </div>
    </div>

    <div id="tab-panel-promos" hidden>
      <div class="card form-card" style="margin-bottom:1.5rem;">
        <h2 id="promo-form-heading" style="margin-top:0;">Create Sponsored Promo Block</h2>
        <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;">Every promo block renders with a <strong>Sponsored</strong> badge and <code>rel="sponsored noopener"</code>.</p>
        <form id="promo-form" class="form-grid">
          <input type="hidden" id="promo-id">
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-title">Promo Title *</label><input id="promo-title" type="text" required></div>
            <div class="field"><label for="promo-url">Destination URL *</label><input id="promo-url" type="url" required placeholder="https://..."></div>
          </div>
          <div class="field"><label for="promo-text">Promo Copy *</label><textarea id="promo-text" rows="2" required></textarea></div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-button-label">Button Label *</label><input id="promo-button-label" type="text" value="Learn More" required></div>
            <div class="field">
              <label for="promo-placement">Placement *</label>
              <select id="promo-placement" required>
                <option value="homepage_banner">Homepage Banner</option>
                <option value="sidebar_card">Sidebar Card</option>
                <option value="in_article">In-Article (after paragraph 2)</option>
                <option value="footer_strip">Footer Strip</option>
                <option value="exit_intent">Exit-Intent Popup (desktop, 1x/day)</option>
              </select>
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field">
              <label for="promo-pinned-category">Pin to Category (optional)</label>
              <select id="promo-pinned-category"><option value="">-- All Categories --</option>${adminCats}</select>
            </div>
            <div class="field">
              <label for="promo-pinned-release">Pin to Specific Release (optional)</label>
              <select id="promo-pinned-release"><option value="">-- Not pinned to a specific release --</option></select>
            </div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-image-url">Image URL</label><input id="promo-image-url" type="url" placeholder="https://..."></div>
            <div class="field"><label for="promo-image-file">Or Upload Promo Image</label><input id="promo-image-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif"></div>
          </div>
          <div class="form-grid form-grid-2">
            <div class="field"><label for="promo-start-date">Start Date (optional)</label><input id="promo-start-date" type="datetime-local"></div>
            <div class="field"><label for="promo-end-date">End Date (optional)</label><input id="promo-end-date" type="datetime-local"></div>
          </div>
          <div><label style="display:inline-flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="promo-is-active" type="checkbox" checked> Active (ON)</label></div>
          <div class="action-row">
            <button id="promo-save-btn" type="submit" class="btn btn-accent">Create Promo Block</button>
            <button id="promo-reset-btn" type="button" class="btn btn-outline">Clear Form</button>
          </div>
        </form>
      </div>
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr><th>Promo</th><th>Placement</th><th>Pinning</th><th>Schedule</th><th>Active</th><th>Actions</th></tr>
          </thead>
          <tbody id="admin-promos-body"><tr><td colspan="6">Loading promotions...</td></tr></tbody>
        </table>
      </div>
    </div>
  </section>
</div>
<div id="release-preview-modal" class="promo-modal-backdrop" hidden role="dialog" aria-modal="true" aria-label="Release Preview">
  <div class="promo-modal" style="max-width:740px;max-height:88vh;overflow-y:auto;">
    <button id="close-preview-modal-btn" type="button" class="promo-modal-close" aria-label="Close preview">&times;</button>
    <div id="release-preview-content"></div>
  </div>
</div>`
    : renderCmsAdminPanel(cfg);

  writeOut(
    "admin/index.html",
    renderLayout({
      cfg,
      title: supabaseConfigured ? "Editor Desk" : "Content Desk",
      description: supabaseConfigured
        ? "Private editorial review queue and sponsored promotion manager."
        : "Sign in with GitHub to write and edit press releases. Every save commits to the repository and rebuilds the site.",
      canonicalPath: "/admin/",
      robots: "noindex, nofollow",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, adminCrumbs)],
      extraScripts: supabaseConfigured ? ["/assets/js/admin.js"] : [],
      bodyHtml: adminBodyHtml
    })
  );

  // News desk (/admin/news/): create and edit news articles in Supabase.
  const newsCrumbs = [{ name: "Home", path: "/" }, { name: "News desk", path: "/admin/news/" }];
  const newsCategories = [
    ["market-news", "Market News"],
    ["project-launches", "Project Launches"],
    ["policy-rera", "Policy & RERA"],
    ["city-guides", "City Guides"],
    ["gurgaon", "Gurgaon"],
    ["noida", "Noida"],
    ["delhi-ncr", "Delhi NCR"],
    ["mumbai", "Mumbai"],
    ["bengaluru", "Bengaluru"],
    ["home-buying-tips", "Home Buying Tips"]
  ];
  const newsCatOptions = newsCategories
    .map(([slug, name]) => `<option value="${slug}">${name}</option>`)
    .join("");
  const newsBody = supabaseConfigured
    ? `<div class="card form-card">
  <h1 class="page-title">News desk</h1>
  <div id="news-alert" class="alert" hidden role="alert"></div>
  <section id="news-login-section">
    <p class="lead">Sign in with the admin account to write and edit news articles. Press releases and promotions stay on the <a href="/admin/">editor desk</a>.</p>
    <form id="news-login-form" class="form-grid" style="max-width:420px;">
      <div class="field"><label for="news-login-email">Admin email</label><input id="news-login-email" type="email" required autocomplete="username"></div>
      <div class="field"><label for="news-login-password">Password</label><input id="news-login-password" type="password" required autocomplete="current-password"></div>
      <div><button class="btn btn-navy" type="submit">Sign in</button></div>
    </form>
  </section>
  <section id="news-dashboard" hidden>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:1rem;">
      <h2 style="margin:0;">Articles</h2>
      <button id="news-logout" type="button" class="btn btn-outline btn-sm">Sign out</button>
    </div>
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead><tr><th>Headline</th><th>Section</th><th>State</th><th>Published</th><th>Actions</th></tr></thead>
        <tbody id="news-articles-body"><tr><td colspan="5">Loading...</td></tr></tbody>
      </table>
    </div>
    <div class="card form-card" style="margin-top:1.5rem;">
      <h2 id="news-form-heading" style="margin-top:0;">Write a news article</h2>
      <form id="news-form" class="form-grid">
        <div class="form-grid form-grid-2">
          <div class="field"><label for="news-title">Headline *</label><input id="news-title" type="text" required></div>
          <div class="field"><label for="news-slug">Slug *</label><input id="news-slug" type="text" required pattern="[a-z0-9-]+" placeholder="gurgaon-resale-prices-q4"></div>
        </div>
        <div class="field"><label for="news-dek">Standfirst *</label><textarea id="news-dek" rows="2" required></textarea></div>
        <div class="form-grid form-grid-2">
          <div class="field"><label for="news-category">Section *</label><select id="news-category">${newsCatOptions}</select></div>
          <div class="field"><label for="news-author">Author *</label><select id="news-author"></select></div>
        </div>
        <div class="form-grid form-grid-2">
          <div class="field"><label for="news-published">Published *</label><input id="news-published" type="datetime-local" required></div>
          <div class="field"><label for="news-status">Status *</label><select id="news-status"><option value="draft">draft</option><option value="published">published</option><option value="archived">archived</option></select></div>
        </div>
        <div class="field"><label for="news-body">Body (HTML) *</label><textarea id="news-body" rows="12" required></textarea></div>
        <div class="form-grid form-grid-2">
          <div class="field"><label for="news-image">Lead image URL</label><input id="news-image" type="text" placeholder="/assets/img/news/story.jpg"></div>
          <div class="field"><label for="news-image-alt">Image alt text</label><input id="news-image-alt" type="text"></div>
        </div>
        <div class="form-grid form-grid-2">
          <div class="field"><label for="news-seo-title">SEO title</label><input id="news-seo-title" type="text"></div>
          <div class="field"><label for="news-tags">Tags (comma-separated)</label><input id="news-tags" type="text"></div>
        </div>
        <div class="field"><label for="news-seo-desc">Meta description</label><textarea id="news-seo-desc" rows="2"></textarea></div>
        <div class="form-grid form-grid-2">
          <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="news-featured" type="checkbox"> Featured (homepage lead)</label>
          <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="news-trending" type="checkbox"> Trending</label>
        </div>
        <div class="form-grid form-grid-2">
          <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="news-sponsored" type="checkbox"> Sponsored</label>
          <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;"><input id="news-sample" type="checkbox"> Sample placeholder (noindex)</label>
        </div>
        <div class="action-row">
          <button type="submit" class="btn btn-navy">Save article</button>
          <button id="news-reset" type="button" class="btn btn-outline">Clear form</button>
        </div>
      </form>
    </div>
  </section>
</div>`
    : `<div class="card form-card">
  <h1 class="page-title">News desk</h1>
  <p class="lead">News articles are written in the git-based content editor, alongside press releases.</p>
  <p>Open the content editor, choose <strong>News articles</strong>, and fill in the headline, standfirst, section, author, body, lead image, the featured and trending flags, the sponsored flag and the SEO title and description. Saving commits to the repository and the site rebuilds.</p>
  <p style="margin-top:1.25rem;"><a class="btn btn-navy" href="https://app.pagescms.org/" target="_blank" rel="noopener">Open the content editor</a></p>
  <p style="margin-top:1rem;font-size:0.9rem;color:var(--ink-muted);">To use this Supabase-backed desk instead, set SUPABASE_URL and SUPABASE_ANON_KEY in config.js and run <code>supabase/portal.sql</code>.</p>
</div>`;

  writeOut(
    "admin/news/index.html",
    renderLayout({
      cfg,
      title: "News desk",
      description: "Write and edit news articles.",
      canonicalPath: "/admin/news/",
      robots: "noindex, nofollow",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, newsCrumbs)],
      extraScripts: supabaseConfigured ? ["/assets/js/admin-news.js"] : [],
      bodyHtml: newsBody
    })
  );

  // Live release viewer (/release/index.html)
  const liveCrumbs = [{ name: "Home", path: "/" }, { name: "Press Release Dispatch", path: "/release/" }];
  writeOut(
    "release/index.html",
    renderLayout({
      cfg,
      title: "Press Release Dispatch",
      description: "Live press release viewer.",
      canonicalPath: "/release/",
      robots: "noindex, follow",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, liveCrumbs)],
      exitPromo,
      bodyHtml: `<div class="release-layout">
  <div id="live-release-viewer"><div class="card prose-card"><h1 class="page-title">Press Release Dispatch</h1><p>Loading dispatch...</p></div></div>
  ${sidebar}
</div>`
    })
  );

  // Custom 404 Page
  const notFoundCrumbs = [{ name: "Home", path: "/" }, { name: "Page Not Found", path: "/404.html" }];
  writeOut(
    "404.html",
    renderLayout({
      cfg,
      title: "Page Not Found",
      description: "The requested page or press release could not be found.",
      canonicalPath: "/404.html",
      robots: "noindex, follow",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, notFoundCrumbs)],
      bodyHtml: `<div class="card prose-card" style="max-width:680px;margin:1rem auto;">
  <h1 class="page-title">Page Not Found (404)</h1>
  <p class="lead">The press release or page you requested may have moved or has not been published yet.</p>
  ${seasonNotFoundMark(S)}
  <div style="display:flex;flex-wrap:wrap;gap:0.75rem;">
    <a class="btn btn-navy" href="/">Go to Homepage</a>
    <a class="btn btn-outline" href="/newswire/">Browse Newswire</a>
    <a class="btn btn-accent" href="/submit/">Submit Free PR</a>
  </div>
</div>`
    })
  );

  // Editorial & Policy Pages
  const infoPages = [
    {
      path: "/about/",
      out: "about/index.html",
      nav: "about",
      title: `${cfg.SITE_NAME}: a free, editor-reviewed press release wire`,
      desc: `What ${cfg.SITE_NAME} publishes, who reviews every submission before it goes live, and how free press release distribution works on an Indian real estate wire.`,
      body: `<h1 class="page-title">About ${S.escapeHtml(cfg.SITE_NAME)}</h1>
<p class="lead">${S.escapeHtml(cfg.SITE_NAME)} is a news wire covering Indian real estate. It publishes market news, policy reporting, city guides and property-sector announcements for readers and journalists.</p>
<h2>Coverage</h2>
<ul>${S.CATEGORIES.map((category) => `<li>${S.escapeHtml(category)}</li>`).join("")}</ul>
<h2>How the wire works</h2>
<p>Editors review submissions before publication. Company announcements remain attributed to their issuer; editorial news is reported separately. Reading and filing are free. One release per organization every 30 days.</p>
<h2>Review</h2>
<p>Submissions are read by <strong>${S.escapeHtml(cfg.EDITOR_NAME)}</strong> before publication. Editors check that a release is legible, attributed to a named organization, carries a media contact who can answer the same day, and stays inside what we publish. Review normally takes one business day. Approval means the release meets those standards. It is not an endorsement of what it claims: figures, quotes and statements remain the issuer's responsibility.</p>
<h2>Corrections and updates</h2>
<p>Issuers can request a factual correction at any time. Published releases show the original publication date and the date of the last update, so a reader can see what changed and when.</p>
<h2>Desk contact</h2>
${renderDeskContact(cfg)}
<h2>Sponsored placements</h2>
<p>Sponsored units keep the wire free. They are labeled <strong>Sponsored</strong>, kept out of the newsroom columns, and carry <code>rel="sponsored noopener"</code>.</p>`
    },
    {
      path: "/guidelines/",
      out: "guidelines/index.html",
      nav: "guidelines",
      title: "Press release submission guidelines",
      desc: "Formatting rules for a free press release submission: headline and summary lengths, link and image policy, prohibited topics, and what the editor checks before approval.",
      body: `<h1 class="page-title">Submission Guidelines</h1>
<p class="lead">These are the standards an editor applies. A release that follows them is normally live within one business day.</p>
<h2>1. Lengths and format</h2>
<ul>
  <li><strong>Headline (60–110 characters):</strong> one sentence, title case, no ALL CAPS and no promotional hype.</li>
  <li><strong>Summary (150–300 characters):</strong> two or three plain sentences: who is announcing what, the number or date that makes it news, and why it matters.</li>
  <li><strong>Body:</strong> open with the dateline and the news, then the detail, then the boilerplate. Use Heading 2 for sections such as About the company.</li>
</ul>
<h2>2. Filing from any country</h2>
<ul>
  <li><strong>Language:</strong> English. US and UK spelling are both accepted; pick one and keep to it for the whole release.</li>
  <li><strong>Dateline:</strong> city and country in capitals, for example BERLIN, Germany or SINGAPORE. Any city in the world.</li>
  <li><strong>Currency and figures:</strong> name the currency on first use (USD, EUR, GBP, INR, JPY) and keep one figure format throughout.</li>
  <li><strong>Dates and times:</strong> spell the month out, and give a time zone whenever a time matters.</li>
</ul>
<h2>3. Attribution</h2>
<ul>
  <li>Name the issuing organization, with a website and a media contact who can answer the same day.</li>
  <li>Quotes must be attributable to a named person and their role.</li>
  <li>You must hold the rights to every image you attach.</li>
</ul>
<h2>4. Links</h2>
<p>Links in a release carry <code>rel="nofollow"</code> by default. An editor may enable one primary attribution link. No more than two outbound links in the body.</p>
<h2>5. What we do not publish</h2>
<ul>
  <li>Duplicate or near-duplicate releases.</li>
  <li>Thin promotional copy with no news in it.</li>
  <li>Adult content, gambling, and unproven medical or financial claims.</li>
  <li>Images the sender does not hold the rights to.</li>
</ul>
<h2>6. Guides</h2>
<ul>
  <li><a href="/how-to-write-a-press-release/">How to Write a Press Release (With Free Template)</a></li>
  <li><a href="/real-estate-press-release/">Real Estate Press Release Guide &amp; Example</a></li>
  <li><a href="/free-vs-paid-press-release-distribution/">Free vs. Paid Press Release Distribution</a></li>
</ul>`
    },
    {
      path: "/editorial-policy/",
      out: "editorial-policy/index.html",
      nav: "",
      title: "Editorial Policy",
      desc: "Human review process, factual corrections, and separation of editorial and sponsored content.",
      body: `<h1 class="page-title">Editorial Policy</h1>
<p class="lead">Every announcement published on ${S.escapeHtml(cfg.SITE_NAME)} passes human editorial review overseen by ${S.escapeHtml(cfg.EDITOR_NAME)}.</p>
<h2>Review &amp; Verification</h2>
<p>Editors inspect pending submissions for clarity, valid formatting, working media contact information, and adherence to our submission rules before approving publication.</p>
<h2>Edits, Updates &amp; Corrections</h2>
<p>Published dispatches display both their original publication date and most recent update date. ${cfg.CONTACT_EMAIL
  ? `Organizations requesting factual corrections may email <a href="mailto:${S.escapeHtml(cfg.CONTACT_EMAIL)}">${S.escapeHtml(cfg.CONTACT_EMAIL)}</a> with the release URL.`
  : `Corrections requests can be sent to the editorial desk once its contact address is published on our <a href="/contact/">contact page</a>.`}</p>
<h2>Sponsored Content Separation</h2>
<p>Promotional blocks are never disguised as newsroom announcements. All promotions are labeled <strong>Sponsored</strong> and use <code>rel="sponsored noopener"</code>.</p>`
    },
    {
      path: "/contact/",
      out: "contact/index.html",
      nav: "",
      title: "Contact the Editorial Desk",
      desc: `Contact ${cfg.SITE_NAME} for corrections, takedown requests, or sponsorship inquiries.`,
      body: `<h1 class="page-title">Contact the Editorial Desk</h1>
<p class="lead">Reach our editorial team for corrections, removals, or sponsorship inquiries.</p>
<h2>Newsroom Contact Details</h2>
<p><strong>Editor:</strong> ${S.escapeHtml(cfg.EDITOR_NAME)}</p>
${renderDeskContact(cfg)}
<p>To submit a new press release, use our <a href="/submit/">3-step submission form</a>.</p>`
    },
    {
      path: "/privacy/",
      out: "privacy/index.html",
      nav: "",
      title: "Privacy Policy",
      desc: "How Public PR Release handles submitted release records, uploaded images, Turnstile checks, and browser storage.",
      body: `<h1 class="page-title">Privacy Policy</h1>
<p class="lead">We collect only the information necessary to review, attribute, and publish press releases.</p>
<h2>Submitted Information</h2>
<p>Release details, uploaded images, and media contact names and emails are stored in the desk's submission system and used to review and attribute the release. Approved releases display media contact details publicly for journalists.</p>
<h2>Spam Prevention &amp; Local Storage</h2>
<p>Our submission form uses Cloudflare Turnstile and browser <code>localStorage</code> rate-limit timestamps to prevent automated abuse, plus a 24-hour timestamp in <code>localStorage</code> for desktop exit-intent notices.</p>
<h2>Removal Requests</h2>
<p>${cfg.CONTACT_EMAIL
  ? `To request removal of a submission or contact record, email <a href="mailto:${S.escapeHtml(cfg.CONTACT_EMAIL)}">${S.escapeHtml(cfg.CONTACT_EMAIL)}</a> from the contact address on record.`
  : `Removal requests can be sent to the editorial desk once its contact address is published on our <a href="/contact/">contact page</a>.`}</p>`
    },
    {
      path: "/terms/",
      out: "terms/index.html",
      nav: "",
      title: "Terms of Use",
      desc: "Terms governing press release submission, publication license, accuracy warranties, and moderation.",
      body: `<h1 class="page-title">Terms of Use</h1>
<p class="lead">By submitting or reading content on ${S.escapeHtml(cfg.SITE_NAME)}, you agree to these terms.</p>
<h2>Accuracy &amp; Authority</h2>
<p>Submitters represent that they are authorized to publish the announcement and that all facts, quotes, and uploaded media are accurate and non-infringing.</p>
<h2>Publication License</h2>
<p>Submitting a release grants ${S.escapeHtml(cfg.SITE_NAME)} a non-exclusive, worldwide, royalty-free license to publish, archive, and syndicate the dispatch across static pages, RSS, and sitemaps.</p>
<h2>Moderation</h2>
<p>We reserve the right to edit, reject, or remove any release at any time.</p>`
    },
    {
      path: "/disclaimer/",
      out: "disclaimer/index.html",
      nav: "",
      title: "Disclaimer",
      desc: `What ${cfg.SITE_NAME} does and does not stand behind: news reporting, press releases and sponsored content.`,
      body: `<h1 class="page-title">Disclaimer</h1>
<p class="lead">Three kinds of content appear on this site, and they carry different levels of responsibility. Each page says which one it is.</p>
<h2>News reporting</h2>
<p>Articles in Market News, Project Launches, Policy &amp; RERA, City Guides and Home Buying Tips are written and edited by ${S.escapeHtml(cfg.SITE_NAME)}. They are reported from documents, filings and named sources, and the byline on each article says who wrote it.</p>
<h2>Press releases</h2>
<p>Pages under <a href="/press-releases/">Press Releases</a> are supplied by the organization named on the page and carry a "Press Release" label. ${S.escapeHtml(cfg.SITE_NAME)} checks that a release is legible, attributed and inside our guidelines. We do not verify every figure, quote or claim in it. The issuer is responsible for the content.</p>
<h2>Sponsored content</h2>
<p>Paid placements are labelled <strong>Sponsored</strong> and carry <code>rel="sponsored noopener"</code>. They are not editorial.</p>
<h2>Not property or investment advice</h2>
<p>Nothing here is an offer, a valuation, a legal opinion or investment advice. Prices, availability and approvals change. Verify any figure against the developer's filing, the RERA portal and the registrar's records before you act on it.</p>
<h2>Corrections</h2>
<p>If something on this site is wrong, tell the desk through the <a href="/contact/">contact page</a> and we will correct it.</p>`
    },
    {
      path: "/advertise/",
      out: "advertise/index.html",
      nav: "",
      title: "Advertise With Us",
      desc: `Sponsored placements and press release distribution on ${cfg.SITE_NAME}.`,
      body: `<h1 class="page-title">Advertise with us</h1>
<p class="lead">Two paid routes, kept separate from editorial.</p>
<h2>Sponsored placements</h2>
<p>Sidebar, in-article and homepage placements, always labelled <strong>Sponsored</strong> and always carrying <code>rel="sponsored noopener"</code>. They never appear inside a news article as if they were reporting.</p>
<h2>Press release distribution</h2>
<p>Filing a press release is free. If you want a sponsored placement alongside it, say so when you file and the desk will send the rates.</p>
<h2>What we will not run</h2>
<p>Unproven medical or financial claims, guaranteed-return offers, adult content, gambling and anything the guidelines exclude. Editorial decisions stay with the desk: a placement buys space, not coverage.</p>
<h2>Get in touch</h2>
${renderDeskContact(cfg)}`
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
        navActive: page.nav,
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <article class="card prose-card">${page.body}</article>
  ${sidebar}
</div>`
      })
    );
  }

  // Task 5: 3 Traffic Guide Pages with FAQ section + FAQPage schema + author + date
  for (const g of TRAFFIC_GUIDES) {
    const crumbs = [{ name: "Home", path: "/" }, { name: "Guidelines", path: "/guidelines/" }, { name: g.title, path: g.path }];
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: g.faqs.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a }
      }))
    };
    const faqHtml = `<section class="section-block" style="margin-top:2rem;">
  <h2>Frequently Asked Questions</h2>
  <div class="faq-list">
    ${g.faqs.map((item) => `<div class="faq-item"><h3>${S.escapeHtml(item.q)}</h3><p>${S.escapeHtml(item.a)}</p></div>`).join("\n")}
  </div>
</section>`;

    writeOut(
      `${g.slug}/index.html`,
      renderLayout({
        cfg,
        title: g.title,
        description: g.description,
        canonicalPath: g.path,
        ogType: "article",
        jsonLdBlocks: [faqSchema, buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <article class="card prose-card">
    <h1 class="page-title">${S.escapeHtml(g.title)}</h1>
    <div class="article-meta-bar">
      <span>By <a href="/author/editorial-desk/"><strong>${S.escapeHtml(cfg.EDITOR_NAME)}</strong></a></span>
      <span>Published: <time datetime="${g.publishedAt}">${S.escapeHtml(S.formatDate(g.publishedAt))}</time></span>
      <span>Updated: <time datetime="${g.updatedAt}">${S.escapeHtml(S.formatDate(g.updatedAt))}</time></span>
    </div>
    <p class="lead">${S.escapeHtml(g.intro)}</p>
    ${g.bodyHtml}
    ${faqHtml}
  </article>
  ${sidebar}
</div>`
      })
    );
  }
}

function assertNoPlaceholders() {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(html|json|xml|txt|css|js)$/.test(entry.name)) {
        const text = fs.readFileSync(full, "utf8");
        if (/TODO[-:\s]/.test(text) || text.includes("yourdomain.com")) {
          offenders.push(path.relative(DIST_DIR, full));
        }
      }
    }
  };
  walk(DIST_DIR);
  if (offenders.length) {
    throw new Error(
      `Setup placeholders reached the build output (${offenders.length} file(s)): ` +
      offenders.slice(0, 8).join(", ") + (offenders.length > 8 ? ", ..." : "")
    );
  }
}

// The desk approves submissions in a Google Sheet. The private queue holds the
// contact details; a second, read-only sheet holds only the approved rows, and
// this build reads that one. Nothing pending, rejected or private is served.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === ",") { row.push(field); field = ""; continue; }
    if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; continue; }
    if (ch === "\r") continue;
    field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}

// The intake service holds the same approvals, and its list is the one that is
// current the second the desk presses Approve. The sheet is the surface the desk
// works in. A release approved in either place must be live, so the build reads
// both and merges them by submission id.
async function fetchIntakeReleases(cfg) {
  const endpoint = String(cfg.SUBMIT_ENDPOINT || "").trim().replace(/\/+$/, "");
  if (!endpoint) return null;
  try {
    const res = await fetch(`${endpoint}/published.json`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rows = Array.isArray(data.releases) ? data.releases : [];
    const releases = rows
      .filter((r) => r && r.slug && r.title)
      .map((r) => ({
        submission_id: String(r.id || "").trim(),
        slug: r.slug,
        title: r.title,
        summary: r.summary || "",
        body: r.body || "",
        category: r.category || "Press Releases",
        tags: Array.isArray(r.tags) ? r.tags : [],
        industry: Array.isArray(r.industry) ? r.industry : [],
        features: Array.isArray(r.features) ? r.features : [],
        company: r.company || "",
        company_slug: S.slugify(r.company || ""),
        website: r.website || "",
        dateline: r.dateline || "",
        published_at: r.published_at,
        submitted_at: r.published_at,
        updated_at: r.published_at,
        image_url: r.image_url || "",
        image_alt: (r.image_alt || "").trim() || (r.image_url ? r.title : ""),
        image_credit: (r.image_credit || "").trim() || (r.image_url ? `Image supplied by ${r.company || "the issuer"}` : ""),
        source_url: r.source_url || "",
        status: "approved",
        is_demo: false,
        is_featured: false,
        source_label: "Submitted through the site's form and approved by the desk"
      }));
    return { releases };
  } catch (err) {
    console.warn("Approved submissions could not be read from the intake service; building without them:", err.message);
    return null;
  }
}

// One release per submission id, with the sheet's copy winning where it has a
// value and the intake filling anything the sheet left blank.
function mergeApproved(...sources) {
  const byId = new Map();
  for (const src of sources) {
    for (const r of (src && src.releases) || []) {
      const key = r.submission_id || r.slug;
      const existing = byId.get(key);
      if (!existing) {
        byId.set(key, { ...r });
        continue;
      }
      const merged = { ...existing };
      for (const [field, value] of Object.entries(r)) {
        if (value === undefined || value === null) continue;
        if (typeof value === "string" && value.trim() === "" && typeof merged[field] === "string" && merged[field].trim() !== "") continue;
        if (Array.isArray(value) && value.length === 0 && Array.isArray(merged[field]) && merged[field].length > 0) continue;
        merged[field] = value;
      }
      byId.set(key, merged);
    }
  }
  return { releases: [...byId.values()] };
}

async function fetchApprovedSubmissions(cfg) {
  const sheetId = String(cfg.APPROVED_SHEET_ID || "").trim();
  if (!sheetId) return null;
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Approved`;
  try {
    const res = await fetch(url, { headers: { accept: "text/csv" }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = parseCsv(await res.text());
    if (!rows.length) return { releases: [] };
    const header = rows[0].map((h) => String(h).trim().toLowerCase());
    const col = (name) => header.indexOf(name);
    const iId = col("submission id");
    const iOn = col("approved on");
    const iTitle = col("headline");
    const iBeat = col("beat");
    const iSummary = col("summary");
    const iBody = col("body");
    const iCompany = col("company");
    const iImage = col("image");
    const iAlt = col("image alt");
    const iCredit = col("photo credit");
    const iSource = col("source url");
    const iIndustry = col("industry tags");
    const iFeatures = col("feature tags");
    const listOf = (idx, row) =>
      idx >= 0
        ? String(row[idx] || "")
            .split(/[,;|]/)
            .map((t) => t.trim())
            .filter(Boolean)
        : [];
    const releases = rows
      .slice(1)
      .filter((r) => iId >= 0 && String(r[iId] || "").trim())
      .map((r) => {
        const id = String(r[iId] || "").trim();
        // kept so the same release arriving from the intake service and from the
        // sheet is published once, not twice
        const title = String(r[iTitle] || "").trim();
        const slug = `${(S.slugify(title) || "release").slice(0, 80)}-${id.slice(0, 6)}`;
        const approvedOn = String(r[iOn] || "").trim();
        const published = /^\d{4}-\d{2}-\d{2}$/.test(approvedOn) ? `${approvedOn}T09:00:00+05:30` : new Date().toISOString();
        const image = String(r[iImage] || "").trim();
        return {
          submission_id: id,
          slug,
          title,
          summary: String(r[iSummary] || "").trim(),
          body: String(r[iBody] || "").trim(),
          category: String(r[iBeat] || "").trim() || "Press Releases",
          industry: listOf(iIndustry, r),
          features: listOf(iFeatures, r),
          tags: [...listOf(iIndustry, r), ...listOf(iFeatures, r)],
          company: String(r[iCompany] || "").trim(),
          company_slug: S.slugify(String(r[iCompany] || "").trim()),
          website: "",
          dateline: "",
          published_at: published,
          submitted_at: published,
          updated_at: published,
          image_url: image,
          image_alt: (iAlt >= 0 && String(r[iAlt] || "").trim()) || (image ? title : ""),
          image_credit:
            (iCredit >= 0 && String(r[iCredit] || "").trim()) ||
            (image ? `Image supplied by ${String(r[iCompany] || "the issuer").trim()}` : ""),
          source_url: iSource >= 0 ? String(r[iSource] || "").trim() : "",
          status: "approved",
          is_demo: false,
          is_featured: false,
          source_label: "Submitted through the site's form and approved by the desk"
        };
      });
    return { releases };
  } catch (err) {
    console.warn("Approved submissions could not be read from the sheet; building without them:", err.message);
    return null;
  }
}

// Supabase is the submission inbox: an approved submission becomes a release row.
// Content edited in Pages CMS stays the source of truth for everything else, so the
// two are merged by slug instead of one replacing the other. Without this, switching
// Supabase on with an empty releases table would publish an empty wire.
function mergeSources(contentSource, supabaseSource, cfg) {
  if (!contentSource && !supabaseSource) return null;
  const bySlug = new Map();
  for (const r of (contentSource && contentSource.releases) || []) {
    if (r && r.slug) bySlug.set(r.slug, r);
  }
  for (const r of (supabaseSource && supabaseSource.releases) || []) {
    if (r && r.slug) bySlug.set(r.slug, r);
  }
  const stamp = (r) => new Date(r.published_at || r.submitted_at || r.updated_at || 0).getTime() || 0;
  const releases = Array.from(bySlug.values()).sort((a, b) => stamp(b) - stamp(a));
  const siteHost = siteHostName(cfg && cfg.SITE_URL);
  for (const r of releases) r.body = cleanReleaseBody(r.body, siteHost);

  const promotions = [];
  const seenPromos = new Set();
  for (const promo of [
    ...((supabaseSource && supabaseSource.promotions) || []),
    ...((contentSource && contentSource.promotions) || [])
  ]) {
    const key = promo.id || promo.slug || promo.title;
    if (!key || seenPromos.has(key)) continue;
    seenPromos.add(key);
    promotions.push(promo);
  }
  return { releases, promotions };
}

async function build() {
  const cfg = loadClientConfig();
  let source = null;
  let sourceName = "seed/sample-releases.json";

  const contentSource = loadRepoContent();
  let supabaseSource = null;
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
    try {
      supabaseSource = await fetchSupabaseData(cfg);
    } catch (err) {
      console.warn("Supabase fetch failed during build, publishing from content/ only:", err.message);
    }
  }

  const [sheetSource, intakeSource] = await Promise.all([
    fetchApprovedSubmissions(cfg),
    fetchIntakeReleases(cfg)
  ]);
  const approvedMerged = mergeApproved(intakeSource, sheetSource);
  const approvedSource = supabaseSource || approvedMerged.releases.length
    ? {
        releases: [...((supabaseSource && supabaseSource.releases) || []), ...approvedMerged.releases],
        promotions: (supabaseSource && supabaseSource.promotions) || []
      }
    : null;

  source = mergeSources(contentSource, approvedSource, cfg);
  if (source) {
    const contentCount = (contentSource && contentSource.releases.length) || 0;
    const supaCount = (supabaseSource && supabaseSource.releases.length) || 0;
    const workerCount = approvedMerged.releases.length;
    sourceName = approvedSource ? "content/ + approved submissions" : "content/";
    console.log(
      `Loaded ${source.releases.length} releases (${contentCount} from content/, ${supaCount} from Supabase, ` +
      `${workerCount} approved submissions) and ${source.promotions.length} promotions.`
    );
  }

  if (!source) {
    source = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
    console.log(`Loaded ${source.releases.length} releases from seed/sample-releases.json.`);
  }

  const nowMs = Date.now();
  const allReleases = (source.releases || []).map((r) => {
    const normalized = {
      ...r,
      submitted_at: normalizeTimestamp(r.submitted_at),
      published_at: normalizeTimestamp(r.published_at),
      updated_at: normalizeTimestamp(r.updated_at)
    };
    normalized.published_at = resolvePublishedStamp(normalized, contentLabel(r.__file, "releases"));
    normalized.updated_at = clampStamp(normalized.updated_at, normalized.published_at);
    return normalized;
  });
  // Content edited in the CMS is checked before publishing, so a half-filled
  // release fails the build with the file name instead of shipping broken HTML.
  if (sourceName === "content/") {
    validateReleases(allReleases);
    for (const release of allReleases) delete release.__file;
  }
  const releases = allReleases
    .filter((r) => !r.status || r.status === "approved")
    .sort((a, b) => new Date(b.published_at || b.submitted_at || 0) - new Date(a.published_at || a.submitted_at || 0));

  const activePromos = (source.promotions || []).filter((p) => isPromoActive(p, nowMs));

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);
  copyAssets();

  writeOut(
    "config.js",
    `// Public runtime configuration (never place service_role or Turnstile secret keys here)
window.PPR_CONFIG = ${JSON.stringify(
      {
        SUPABASE_URL: cfg.SUPABASE_URL,
        SUPABASE_ANON_KEY: cfg.SUPABASE_ANON_KEY,
        TURNSTILE_SITE_KEY: cfg.TURNSTILE_SITE_KEY,
        SUBMIT_ENDPOINT: cfg.SUBMIT_ENDPOINT,
        SITE_URL: cfg.SITE_URL,
        SITE_NAME: cfg.SITE_NAME,
        SITE_LOGO_URL: cfg.SITE_LOGO_URL,
        EDITOR_NAME: cfg.EDITOR_NAME,
        CONTACT_EMAIL: cfg.CONTACT_EMAIL,
        OFFICE_ADDRESS: cfg.OFFICE_ADDRESS
      },
      null,
      2
    )};
`
  );

  const categoryCounts = {};
  const nonDemoCategoryCounts = {};
  for (const cat of S.CATEGORIES) {
    categoryCounts[cat] = 0;
    nonDemoCategoryCounts[cat] = 0;
  }
  for (const r of releases) {
    categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
    if (!r.is_demo) nonDemoCategoryCounts[r.category] = (nonDemoCategoryCounts[r.category] || 0) + 1;
  }

  const homeBannerPromo = pickPromo(activePromos, "homepage_banner");
  const footerPromo = pickPromo(activePromos, "footer_strip");
  const exitPromo = pickPromo(activePromos, "exit_intent");
  const buildDate = new Date().toISOString().split("T")[0];

  // Sitemap entries: { path, lastmod } — exclude empty/noindex/demo pages
  const sitemapUrls = [
    { path: "/", lastmod: siteLastmod },
    { path: "/news/", lastmod: newestArticleDate },
    { path: "/press-releases/", lastmod: newestReleaseDate },
    { path: "/authors/", lastmod: pageDate("/authors/", siteLastmod) },
    { path: "/photo-credits/", lastmod: pageDate("/photo-credits/", siteLastmod) },
    { path: "/categories/", lastmod: pageDate("/categories/", siteLastmod) },
    ...(cfg.SUBMIT_ENDPOINT || (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) ? [{ path: "/submit/", lastmod: pageDate("/submit/", siteLastmod) }] : []),
    { path: "/about/", lastmod: pageDate("/about/", siteLastmod) },
    { path: "/guidelines/", lastmod: pageDate("/guidelines/", siteLastmod) },
    { path: "/editorial-policy/", lastmod: pageDate("/editorial-policy/", siteLastmod) },
    { path: "/contact/", lastmod: pageDate("/contact/", siteLastmod) },
    { path: "/privacy/", lastmod: pageDate("/privacy/", siteLastmod) },
    { path: "/terms/", lastmod: pageDate("/terms/", siteLastmod) },
    { path: "/disclaimer/", lastmod: pageDate("/disclaimer/", siteLastmod) },
    { path: "/advertise/", lastmod: pageDate("/advertise/", siteLastmod) },
    { path: "/tags/", lastmod: pageDate("/tags/", siteLastmod) },
    ...TRAFFIC_GUIDES.map((g) => ({ path: g.path, lastmod: g.updatedAt }))
  ];

  // 1. Homepage and the news portal pages (NewsPRly)
  const portalContent = loadPortalContent(CONTENT_DIR);
  // Locality pages are loaded here so stories and releases can link to the
  // area guide that covers them.
  const siteAreas = loadAreas(CONTENT_DIR);
  const articles = (() => {
    const merged = new Map();
    for (const a of portalContent.articles) merged.set(a.slug, a);
    for (const a of (supabaseSource && supabaseSource.articles) || []) {
      if (a && a.slug) merged.set(a.slug, { ...a, from_supabase: true });
    }
    return [...merged.values()]
      .filter((a) => !a.status || a.status === "published")
      .map((a) => {
        const normalized = {
          ...a,
          published_at: normalizeTimestamp(a.published_at),
          updated_at: normalizeTimestamp(a.updated_at || a.published_at),
          tags: Array.isArray(a.tags) ? a.tags : String(a.tags || "").split(",").map((t) => t.trim()).filter(Boolean)
        };
        normalized.published_at = resolvePublishedStamp(normalized, contentLabel(a.__file, "articles"));
        normalized.updated_at = clampStamp(normalized.updated_at, normalized.published_at);
        return normalized;
      })
      .sort((x, y) => (new Date(y.published_at || 0) - new Date(x.published_at || 0)) || String(y.slug).localeCompare(String(x.slug)));
  })();

  const articleCounts = {};
  for (const a of articles) articleCounts[a.category] = (articleCounts[a.category] || 0) + 1;

  SEASON_FIGURES = {
    reports: articles.filter((a) => String(a.published_at || "").startsWith(String(SEASON_YEAR))).length,
    releases: releases.filter((r) => String(r.published_at || r.submitted_at || "").startsWith(String(SEASON_YEAR))).length,
    cities: (portalContent.categories.cities || []).length
  };

  let cityAreaBlock = () => "";
  const portal = createPortal({
    cfg,
    S,
    areaBlock: (slug) => cityAreaBlock(slug),
    areas: siteAreas,
    content: portalContent,
    priorityBrands: CLIENT_BRANDS,
    articles,
    releases,
    activePromos,
    categoryCounts,
    articleCounts,
    renderLayout,
    renderBreadcrumbsHtml,
    buildBreadcrumbJsonLd,
    escapeXml,
    toAbsoluteUrl,
    pickPromo,
    renderPromoBlock,
    renderSidebar,
    renderReleaseCard
  });

  const newestReport = portal.homeLead() || [...articles].sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")))[0];
  if (newestReport) {
    const p2 = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).formatToParts(new Date(newestReport.published_at));
    const g2 = (t) => (p2.find((x) => x.type === t) || {}).value || "";
    LATEST_LINE = {
      href: `/news/${encodeURIComponent(newestReport.slug)}/`,
      title: newestReport.title,
      stamp: `${g2("day")} ${g2("month")} ${g2("year")}, ${g2("hour")}:${g2("minute")} IST`
    };
  }
  writeOut("index.html", portal.renderHomePage());
  writeOut("news/index.html", portal.renderNewsIndex());
  writeOut("desks/index.html", portal.renderDesksPage());
  sitemapUrls.push({
    path: "/desks/",
    lastmod: pageDate("/desks/", (articles[0] && String(articles[0].published_at || "").slice(0, 10)) || new Date().toISOString().slice(0, 10))
  });
  const prIndexHtml = portal.renderPressReleaseIndex();
  writeOut("press-releases/index.html", prIndexHtml);
  // /press-release/ is the path every release slug hangs off and it used to 404.
  // It serves the same listing, with the canonical on /press-releases/ so the two
  // addresses do not compete in search.
  const withCanonical = (html, url) => html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  writeOut("press-release/index.html", withCanonical(prIndexHtml, `${cfg.SITE_URL}/press-releases/`));
  // /market-news/ also 404s. Serve the Market News section there, canonical on
  // the category address.
  const marketCat = [...portal.sections, ...portal.cities].find((c) => c.slug === "market-news");
  if (marketCat) {
    writeOut("market-news/index.html", withCanonical(portal.renderCategoryPage(marketCat), `${cfg.SITE_URL}/category/market-news/`));
  }
  writeOut("authors/index.html", portal.renderAuthorsIndex());
  writeOut("photo-credits/index.html", portal.renderPhotoCreditsPage());

  // Site search: one page, filtering the static search index in the browser.
  const searchCrumbs = [{ name: "Home", path: "/" }, { name: "Search", path: "/search/" }];
  writeOut(
    "search/index.html",
    renderLayout({
      cfg,
      title: "Search",
      description: `Search news and press releases on ${cfg.SITE_NAME}.`,
      canonicalPath: "/search/",
      robots: "noindex, follow",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, searchCrumbs)],
      bodyHtml: `${renderBreadcrumbsHtml(searchCrumbs)}
<div class="section-head"><h1>Search</h1></div>
<form class="search-page-form" role="search" id="search-page-form">
  <label class="sr-only" for="search-page-input">Search news and press releases</label>
  <input id="search-page-input" type="search" name="q" placeholder="Sector 79, RERA, Gurgaon, Max Estates..." autocomplete="off">
  <button class="btn btn-navy" type="submit">Search</button>
</form>
<p id="search-page-meta" class="muted" aria-live="polite"></p>
<div id="search-page-results" class="news-list"></div>
<script>
(function () {
  var form = document.getElementById("search-page-form");
  var input = document.getElementById("search-page-input");
  var meta = document.getElementById("search-page-meta");
  var out = document.getElementById("search-page-results");
  var index = null;
  function esc(s) { return String(s || "").replace(/[&<>\"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;" }[c]; }); }
  function run(q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) { meta.textContent = "Type a word to search."; out.innerHTML = ""; return; }
    if (!index) return;
    var hits = index.filter(function (item) {
      return [item.title, item.summary, item.category, item.company, (item.tags || []).join(" "), item.excerpt]
        .join(" ").toLowerCase().indexOf(q) !== -1;
    }).slice(0, 40);
    meta.textContent = hits.length ? hits.length + " result" + (hits.length === 1 ? "" : "s") + " for \"" + q + "\"" : "No results for \"" + q + "\".";
    out.innerHTML = hits.map(function (h) {
      return '<article class="news-row"><div class="news-row-text">' +
        '<p class="kicker">' + (h.type === "press" ? '<span class="kicker-label pr-label">Press Release</span>' : esc(h.category)) + '</p>' +
        '<h3 class="news-row-title"><a href="' + esc(h.url) + '">' + esc(h.title) + '</a></h3>' +
        '<p class="news-row-meta">' + esc(h.company || h.author || "") + ' &middot; ' + esc((h.published_at || "").slice(0, 10)) + '</p></div></article>';
    }).join("");
  }
  fetch("/search-index.json").then(function (r) { return r.json(); }).then(function (data) {
    index = Array.isArray(data) ? data : [];
    var q = new URLSearchParams(location.search).get("q");
    if (q) { input.value = q; run(q); } else { meta.textContent = index.length + " pages indexed. Type a word to search."; }
  }).catch(function () { meta.textContent = "Search is unavailable right now."; });
  form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value); history.replaceState(null, "", "?q=" + encodeURIComponent(input.value)); });
})();
</script>`
    })
  );

  for (const a of articles) {
    writeOut(`news/${a.slug}/index.html`, portal.renderArticlePage(a));
    if (!a.is_sample) {
      const mod = new Date(a.updated_at || a.published_at || Date.now()).toISOString().split("T")[0];
      sitemapUrls.push({ path: `/news/${a.slug}/`, lastmod: mod });
    }
  }

  // 2c. Retired articles. The files are gone from content/articles, but the
  // addresses were published and are still in search indexes and in links
  // pointing at the site, so each one forwards instead of 404ing. A slug that
  // comes back to content/articles is skipped here and the real page wins.
  const RETIRED_ARTICLES = [
    { slug: "a-note-from-the-desk-at-the-end-of-2026", label: "A note from the desk, at the end of 2026", target: "/from-the-desk/" },
    { slug: "sample-bengaluru-corridor-comparison", label: "Bengaluru corridor comparison", target: "/news/" },
    { slug: "sample-commercial-tower-golf-course-extension", label: "Commercial tower on Golf Course Extension Road", target: "/news/" },
    { slug: "sample-delhi-ncr-rental-yields-2026", label: "Delhi NCR rental yields", target: "/news/" },
    { slug: "sample-gurgaon-resale-prices-flat-third-quarter", label: "Gurgaon resale prices", target: "/news/" },
    { slug: "sample-haryana-circle-rate-revision", label: "Haryana circle rate revision", target: "/news/" },
    { slug: "sample-how-to-read-oc-and-cc", label: "Reading an occupancy certificate", target: "/news/" },
    { slug: "sample-mumbai-redevelopment-waiting-period", label: "Mumbai redevelopment waiting period", target: "/news/" },
    { slug: "sample-new-launch-sector-79-gurgaon", label: "New launch in Sector 79 Gurgaon", target: "/news/" },
    { slug: "sample-noida-expressway-absorption-outpaces-supply", label: "Noida Expressway absorption", target: "/news/" },
    { slug: "sample-rera-refund-order-booking-amount", label: "RERA refund order", target: "/news/" },
    { slug: "sample-ten-checks-before-booking-amount", label: "Ten checks before a booking amount", target: "/news/" },
    { slug: "sample-where-to-buy-gurgaon-under-1-5-crore", label: "Where to buy in Gurgaon under Rs 1.5 crore", target: "/news/" },
    { slug: "sample-where-to-buy-noida-under-1-crore", label: "Where to buy in Noida under Rs 1 crore", target: "/news/" }
  ];
  for (const gone of RETIRED_ARTICLES) {
    if (articles.some((a) => a.slug === gone.slug)) continue;
    writeOut(`news/${gone.slug}/index.html`, renderRedirectPage(cfg, gone.target, gone.label));
  }

  {
    const built = buildAreaPages({
      cfg, S, sitemapUrls, writeOut, renderLayout, renderBreadcrumbsHtml,
      buildBreadcrumbJsonLd, contentDir: CONTENT_DIR, pageDate,
      cities: portalContent.categories.cities || []
    });
    if (built.cityAreaBlock) cityAreaBlock = built.cityAreaBlock;
  }

  for (const author of portal.authors) {
    writeOut(`author/${author.slug}/index.html`, portal.renderAuthorPage(author));
    sitemapUrls.push({ path: `/author/${author.slug}/`, lastmod: pageDate(`/author/${author.slug}/`, siteLastmod) });
  }

  // 2. /newswire/ is indexed in its own right (22 impressions, position 18 in
  // the 28 days to 26 December), so it stays a live page: the newest releases
  // on the wire, with the full list at /press-releases/.
  {
    const newswireCrumbs = [{ name: "Home", path: "/" }, { name: "Newswire", path: "/newswire/" }];
    writeOut(
      "newswire/index.html",
      renderLayout({
        cfg,
        title: "Newswire: the latest press releases",
        description: `The newest company announcements on the ${cfg.SITE_NAME} wire, published as filed and labelled with the issuer named. Free to file, read by an editor before it goes live.`,
        canonicalPath: "/newswire/",
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, newswireCrumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(newswireCrumbs)}
<div class="section-head"><h1>Newswire</h1><span>${releases.length} release${releases.length === 1 ? "" : "s"} on the wire</span></div>
<p class="lead">Company announcements published as filed and labelled, with the issuing organization named. An editor reads every submission before it goes live. Filing is free.</p>
<p style="margin:0 0 1.5rem;"><a class="btn btn-accent btn-sm" href="/submit/">Submit a press release</a> <a class="btn btn-sm" href="/press-releases/">Every release on the wire</a></p>
<div class="cards-grid">${releases.slice(0, 6).map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>`
      })
    );
    sitemapUrls.push({ path: "/newswire/", lastmod: pageDate("/newswire/", newestReleaseDate) });
  }

  // 3. Individual release pages. The canonical path comes from releasePath():
  // /press-release/<slug>/ for most, and /releases/<slug>/ for the four URLs
  // Google indexed before the move, which stay live where they were indexed.
  // The other path is kept working as a redirect to the canonical one.
  for (const r of releases) {
    const livePath = releasePath(r);
    const aliasPath = livePath.startsWith("/releases/") ? `/press-release/${r.slug}/` : `/releases/${r.slug}/`;
    writeOut(`${livePath.replace(/^\//, "")}index.html`, renderReleasePage(cfg, r, releases, categoryCounts, activePromos, siteAreas));
    writeOut(`${aliasPath.replace(/^\//, "")}index.html`, renderRedirectPage(cfg, livePath, r.title));
    if (!r.is_demo) {
      const mod = new Date(r.updated_at || r.published_at || r.submitted_at || Date.now()).toISOString().split("T")[0];
      sitemapUrls.push({ path: livePath, lastmod: mod });
    }
  }

  // 3b. Retired releases. The page is gone from the build, but the address was
  // published and may still be linked or indexed, so both the canonical and the
  // alias path point at the index instead of 404ing. Everything that lists
  // releases (sitemap, news sitemap, RSS, llms.txt, search index, tags,
  // sections) is built from the release records, so a retired slug leaves them
  // all by itself.
  const RETIRED_RELEASES = [
    { slug: "meetanshi-trustpilot-recognition", label: "Meetanshi's Trustpilot Rating" }
  ];
  for (const gone of RETIRED_RELEASES) {
    if (releases.some((r) => r.slug === gone.slug)) continue;
    for (const gonePath of [`/press-release/${gone.slug}/`, `/releases/${gone.slug}/`]) {
      writeOut(`${gonePath.replace(/^\//, "")}index.html`, renderRedirectPage(cfg, "/press-releases/", gone.label));
    }
  }

  // A tag whose only release has been retired is not written at all, so its old
  // address points at the tag index rather than 404ing.
  const RETIRED_TAGS = [{ slug: "trustpilot", label: "Trustpilot" }, { slug: "reviews", label: "Reviews" }];
  for (const gone of RETIRED_TAGS) {
    const stillUsed = releases.some((r) => (r.tags || []).some((t) => S.slugify(t) === gone.slug));
    if (!stillUsed) writeOut(`tag/${gone.slug}/index.html`, renderRedirectPage(cfg, "/tags/", gone.label));
  }

  // 4. Sections: the portal taxonomy, the city guides, and any legacy release
  // category that still has releases (so old /category/ URLs keep working).
  const catsDirCrumbs = [{ name: "Home", path: "/" }, { name: "Sections", path: "/categories/" }];
  // Every category the sitemap carries, so the index links all of them and no
  // hub sits in sitemap.xml without a link from a page.
  const portalSlugs = new Set([...portal.sections.map((s) => s.slug), ...portal.cities.map((c) => c.slug)]);
  const legacyCategories = [...new Set(releases.map((r) => r.category))].filter(
    (name) => name && !portalSlugs.has(S.slugify(name))
  );

  const sectionTiles = [
    ...portal.sections.map((s) => ({ slug: s.slug, name: s.name, count: s.type === "releases" ? releases.length : articleCounts[s.slug] || 0, desc: s.description })),
    ...portal.cities.map((c) => ({ slug: c.slug, name: c.name, count: articleCounts[c.slug] || 0, desc: `Property coverage for ${c.name}.` }))
  ];
  writeOut(
    "categories/index.html",
    renderLayout({
      cfg,
      title: "All sections and city hubs",
      description: `Every section on ${cfg.SITE_NAME} plus the city hubs: market news, launches, policy, city guides, buying advice and press releases for eight Indian cities.`,
      canonicalPath: "/categories/",
      navActive: "categories",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, catsDirCrumbs)],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(catsDirCrumbs)}
<div class="section-head"><h1>Sections</h1><span>${sectionTiles.length} sections</span></div>
<div class="cat-grid">${sectionTiles
        .map(
          (t) => `<a class="cat-tile" href="/category/${t.slug}/"><strong>${S.escapeHtml(t.name)}</strong><span>${t.count || ""}</span></a>`
        )
        .join("")}</div>
${
  legacyCategories.length
    ? `<div class="section-head" style="margin-top:2rem;"><h2>Release categories</h2><span>${legacyCategories.length} categories</span></div>
<div class="cat-grid">${legacyCategories
        .map((name) => {
          const slug = S.slugify(name);
          const count = releases.filter((r) => r.category === name).length;
          return `<a class="cat-tile" href="/category/${slug}/"><strong>${S.escapeHtml(name)}</strong><span>${count || ""}</span></a>`;
        })
        .join("")}</div>`
    : ""
}`
    })
  );

  // A section or city hub changes when something in it publishes, not when
  // anything on the site publishes.
  const newestInCategory = (slug) => {
    const stamp = (v) => String(v || "").slice(0, 10);
    const dates = [];
    const article = articles.find((a) => a.category === slug);
    if (article) dates.push(stamp(article.updated_at || article.published_at));
    const release = releases.find((r) => S.slugify(r.category) === slug);
    if (release) dates.push(stamp(release.updated_at || release.published_at || release.submitted_at));
    return dates.filter(Boolean).sort().pop();
  };

  for (const cat of [...portal.sections, ...portal.cities]) {
    writeOut(`category/${cat.slug}/index.html`, portal.renderCategoryPage(cat));
    const count = cat.type === "releases" ? releases.length : articleCounts[cat.slug] || 0;
    if (count > 0) sitemapUrls.push({ path: `/category/${cat.slug}/`, lastmod: newestInCategory(cat.slug) || siteLastmod });
  }

  for (const name of legacyCategories) {
    const slug = S.slugify(name);
    const items = releases.filter((r) => r.category === name);
    const crumbs = [{ name: "Home", path: "/" }, { name: "Sections", path: "/categories/" }, { name, path: `/category/${slug}/` }];
    writeOut(
      `category/${slug}/index.html`,
      renderLayout({
        cfg,
        title: `${name} press releases`,
        description: `Press releases filed under ${name} on ${cfg.SITE_NAME}.`,
        canonicalPath: `/category/${slug}/`,
        categoryAttr: name,
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo: pickPromo(activePromos, "exit_intent", { category: name }),
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    <div class="section-head"><h1>${S.escapeHtml(name)} press releases</h1><span>${items.length} release${items.length === 1 ? "" : "s"}</span></div>
    <div class="cards-grid">
      ${items.map((r) => renderReleaseCard(r, "h2")).join("\n")}
    </div>
  </div>
  ${renderSidebar(categoryCounts, activePromos, { category: name })}
</div>`
      })
    );
    sitemapUrls.push({ path: `/category/${slug}/`, lastmod: newestInCategory(slug) || siteLastmod });
  }

  // 5. Tags (noindex if < 5 non-demo releases; exclude empty/noindex from sitemap)
  const tagMap = new Map();
  for (const r of releases) {
    for (const tag of r.tags || []) {
      const tSlug = S.slugify(tag);
      if (!tSlug) continue;
      if (!tagMap.has(tSlug)) tagMap.set(tSlug, { name: tag, slug: tSlug, items: [], nonDemoCount: 0, controlled: TAXONOMY_SLUGS.has(tSlug) });
      const entry = tagMap.get(tSlug);
      entry.items.push(r);
      if (!r.is_demo) entry.nonDemoCount += 1;
    }
  }
  // Article tags share the same tag pages as releases.
  for (const a of articles) {
    for (const tag of a.tags || []) {
      const tSlug = S.slugify(tag);
      if (!tSlug) continue;
      if (!tagMap.has(tSlug)) tagMap.set(tSlug, { name: tag, slug: tSlug, items: [], articles: [], nonDemoCount: 0, controlled: TAXONOMY_SLUGS.has(tSlug) });
      const tagEntry = tagMap.get(tSlug);
      if (!tagEntry.articles) tagEntry.articles = [];
      tagEntry.articles.push(a);
    }
  }
  for (const entry of tagMap.values()) if (!entry.articles) entry.articles = [];
  const tagsList = Array.from(tagMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const tagsDirCrumbs = [{ name: "Home", path: "/" }, { name: "Tags", path: "/tags/" }];
  writeOut(
    "tags/index.html",
    renderLayout({
      cfg,
      title: "Topic Tags",
      description: "Browse press releases by industry topic and keyword tag.",
      canonicalPath: "/tags/",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, tagsDirCrumbs)],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(tagsDirCrumbs)}
<div class="two-col-layout">
  <div>
    <div class="section-head"><h1>Topic Tags</h1><span>${tagsList.length} topics</span></div>
    <div class="directory-grid">
      ${tagsList.length ? tagsList.map((t) => `<a class="card directory-item" href="/tag/${encodeURIComponent(t.slug)}/"><strong>${S.escapeHtml(t.name)}</strong><span>${t.items.length} release${t.items.length === 1 ? "" : "s"}</span></a>`).join("") : '<div class="card prose-card"><p>No topics published yet.</p></div>'}
    </div>
  </div>
  ${renderSidebar(categoryCounts, activePromos)}
</div>`
    })
  );

  for (const t of tagsList) {
    // A tag from the controlled vocabulary always has a real archive page, even
    // with one release on it; free keywords still wait for five.
    const isThin = (t.nonDemoCount < 5 && !t.controlled) || t.items.length + t.articles.length === 0;
    const crumbs = [{ name: "Home", path: "/" }, { name: "Tags", path: "/tags/" }, { name: t.name, path: `/tag/${t.slug}/` }];
    writeOut(
      `tag/${t.slug}/index.html`,
      renderLayout({
        cfg,
        title: `Topic: ${t.name}`,
        description: `Press releases tagged with ${t.name} on ${cfg.SITE_NAME}.`,
        canonicalPath: `/tag/${t.slug}/`,
        robots: isThin ? "noindex, follow" : "index, follow",
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    <div class="section-head"><h1>Topic: ${S.escapeHtml(t.name)}</h1><span>${t.items.length + t.articles.length} item${t.items.length + t.articles.length === 1 ? "" : "s"}</span></div>
    ${t.articles.length ? `<div class="cards-grid">${t.articles.map((a) => portal.articleCard(a, "h2")).join("\n")}</div>` : ""}
    ${t.items.length ? `<div class="cards-grid" style="margin-top:${t.articles.length ? "1.5rem" : "0"};">${t.items.map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>` : ""}
  </div>
  ${renderSidebar(categoryCounts, activePromos)}
</div>`
      })
    );
    if (t.controlled && t.items.length > 0) {
      const latestMod = new Date(t.items[0].updated_at || t.items[0].published_at || t.items[0].submitted_at || Date.now())
        .toISOString()
        .split("T")[0];
      sitemapUrls.push({ path: `/tag/${t.slug}/`, lastmod: latestMod });
    }
  }

  // 6. Companies
  const companyMap = new Map();
  for (const r of releases) {
    const cSlug = r.company_slug || S.slugify(r.company);
    if (!cSlug) continue;
    if (!companyMap.has(cSlug)) companyMap.set(cSlug, { name: r.company, slug: cSlug, items: [], hasReal: false });
    const entry = companyMap.get(cSlug);
    entry.items.push(r);
    if (!r.is_demo) entry.hasReal = true;
  }
  const companiesList = Array.from(companyMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  // The company directory page was removed and /companies/ is not generated. GitHub
  // Pages cannot send a 301, and a 200 page that only says "moved" is a soft 404, so
  // the path now returns the site's real 404 instead.

  for (const c of companiesList) {
    const crumbs = [{ name: "Home", path: "/" }, { name: c.name, path: `/company/${c.slug}/` }];
    writeOut(
      `company/${c.slug}/index.html`,
      renderLayout({
        cfg,
        title: `${c.name} Press Releases`,
        description: `Official press releases issued by ${c.name} on ${cfg.SITE_NAME}.`,
        canonicalPath: `/company/${c.slug}/`,
        robots: c.hasReal ? "index, follow" : "noindex, follow",
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    <div class="section-head"><h1>${S.escapeHtml(c.name)}</h1><span>${c.items.length} release${c.items.length === 1 ? "" : "s"}</span></div>
    <div class="cards-grid">${c.items.map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>
  </div>
  ${renderSidebar(categoryCounts, activePromos)}
</div>`
      })
    );
    if (c.hasReal) {
      const latestMod = new Date(c.items[0].updated_at || c.items[0].published_at || c.items[0].submitted_at || Date.now())
        .toISOString()
        .split("T")[0];
      sitemapUrls.push({ path: `/company/${c.slug}/`, lastmod: latestMod });
    }
  }

  // 7. Archive
  const monthMap = new Map();
  for (const r of releases) {
    const d = new Date(r.published_at || r.submitted_at || Date.now());
    const istParts = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", timeZone: IST_ZONE }).formatToParts(d);
    const istGet = (t) => (istParts.find((x) => x.type === t) || {}).value || "";
    const yyyy = istGet("year");
    const mm = istGet("month");
    const key = `${yyyy}/${mm}`;
    const label = d.toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: IST_ZONE });
    if (!monthMap.has(key)) monthMap.set(key, { key, label, items: [], hasReal: false });
    const entry = monthMap.get(key);
    entry.items.push(r);
    if (!r.is_demo) entry.hasReal = true;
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
      robots: "noindex, follow",
      jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, archCrumbs)],
      exitPromo,
      bodyHtml: `${renderBreadcrumbsHtml(archCrumbs)}
<div class="two-col-layout">
  <div>
    <div class="section-head"><h1>Press Release Archive</h1><span>${releases.length} total</span></div>
    ${monthGroups.length ? monthGroups.map((g) => `<section style="margin-bottom:2rem;"><h2 style="margin-bottom:0.85rem;"><a href="/archive/${g.key}/">${S.escapeHtml(g.label)}</a> (${g.items.length})</h2><div class="cards-grid">${g.items.map((r) => renderReleaseCard(r, "h3")).join("\n")}</div></section>`).join("") : '<div class="card prose-card"><p>No archived releases yet.</p></div>'}
  </div>
  ${renderSidebar(categoryCounts, activePromos)}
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
        robots: "noindex, follow",
        jsonLdBlocks: [buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs)],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}
<div class="two-col-layout">
  <div>
    <div class="section-head"><h1>Archive: ${S.escapeHtml(g.label)}</h1><span>${g.items.length} release${g.items.length === 1 ? "" : "s"}</span></div>
    <div class="cards-grid">${g.items.map((r) => renderReleaseCard(r, "h2")).join("\n")}</div>
  </div>
  ${renderSidebar(categoryCounts, activePromos)}
</div>`
      })
    );
  }

  // 8. Static, 404 & Traffic Guide Pages
  renderStaticPages(cfg, categoryCounts, activePromos);

  // The season's own page: a real URL and sections that only hold up while the
  // season does. Not written once the window closes. The old Christmas address
  // redirects here for as long as the layer is up.
  if (seasonActive()) {
    const meta = seasonPageMeta();
    const seasonYear = String(SEASON_YEAR);
    const inYear = (stamp) => String(stamp || "").startsWith(seasonYear);
    const crumbs = [{ name: "Home", path: "/" }, { name: meta.title, path: meta.path }];
    writeOut(
      meta.out,
      renderLayout({
        cfg,
        title: meta.title,
        description: meta.description,
        canonicalPath: meta.path,
        ogType: "article",
        ogImage: meta.ogImage,
        pageAttr: "season",
        jsonLdBlocks: [
          buildBreadcrumbJsonLd(cfg.SITE_URL, crumbs),
          {
            "@type": "Article",
            headline: "New Year 2027 in Indian real estate",
            description: meta.description,
            image: [toAbsoluteUrl(cfg.SITE_URL, meta.ogImage)],
            datePublished: siteLastmod,
            dateModified: siteLastmod,
            inLanguage: "en-IN",
            keywords: [
              "New Year 2027",
              "New year India",
              "Indian real estate",
              ...portal.cities.map((c) => c.name)
            ].join(", "),
            about: [
              { "@type": "Thing", name: "New Year" },
              { "@type": "Thing", name: "2027" },
              { "@type": "Thing", name: "Real estate in India" }
            ],
            mentions: portal.cities.map((c) => ({ "@type": "Place", name: c.name })),
            author: {
              "@type": "Organization",
              name: `${cfg.SITE_NAME} Desk`,
              url: toAbsoluteUrl(cfg.SITE_URL, "/author/editorial-desk/")
            },
            publisher: {
              "@type": "Organization",
              name: cfg.SITE_NAME,
              url: cfg.SITE_URL,
              logo: { "@type": "ImageObject", url: `${cfg.SITE_URL}/assets/img/logo-512.png`, width: 512, height: 512 }
            },
            mainEntityOfPage: { "@type": "WebPage", "@id": toAbsoluteUrl(cfg.SITE_URL, meta.path) },
            isAccessibleForFree: true
          }
        ],
        exitPromo,
        bodyHtml: `${renderBreadcrumbsHtml(crumbs)}${seasonPageBody(S, {
          reports: articles.filter((a) => inYear(a.published_at)).length,
          releases: releases.filter((r) => inYear(r.published_at || r.submitted_at)).length,
          cities: portal.cities.length,
          sections: portal.sections.length
        })}`
      })
    );
    sitemapUrls.push({ path: meta.path, lastmod: siteLastmod });
    // The Christmas address keeps working while the layer is up.
    writeOut(
      "christmas-and-new-year/index.html",
      renderRedirectPage(cfg, meta.path, "New Year 2027 in Indian real estate")
    );
  } else {
    // The season is over. Its two addresses were public, so they keep working
    // by pointing at the home page rather than falling to a 404.
    for (const retired of ["new-year-2027", "christmas-and-new-year"]) {
      writeOut(retired + "/index.html", renderRedirectPage(cfg, "/", `${cfg.SITE_NAME} home`));
    }
  }


  // 9. Search Index, Sitemap, Robots, RSS, llms.txt, .nojekyll
  const searchIndex = [
    ...articles.map((a) => ({
      type: "news",
      url: articleUrl(a),
      slug: a.slug,
      title: a.title,
      summary: a.dek,
      category: a.category,
      tags: a.tags || [],
      author: (portal.authorBySlug.get(a.author) || {}).name || "",
      image_url: a.image_url || "",
      published_at: a.published_at,
      is_sample: Boolean(a.is_sample),
      excerpt: S.stripHtml(a.body).slice(0, 320)
    })),
    ...releases.map((r) => ({
      type: "press",
      url: releaseUrl(r),
      slug: r.slug,
      title: r.title,
      summary: r.summary,
      category: r.category,
      tags: r.tags || [],
      company: r.company,
      company_slug: r.company_slug || S.slugify(r.company),
      logo_url: r.logo_url || "",
      dateline: r.dateline || "",
      image_url: r.image_url || "",
      is_featured: Boolean(r.is_featured),
      is_demo: Boolean(r.is_demo),
      published_at: r.published_at || r.submitted_at,
      excerpt: S.stripHtml(r.body).slice(0, 320)
    }))
  ];
  writeOut("search-index.json", JSON.stringify(searchIndex));

  buildExtraPages({ cfg, releases, sitemapUrls, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd, escapeXml, S, pageDate, siteLastmod });
  buildDataPages({ cfg: { ...cfg, CONTENT_DATE: siteLastmod }, S, sitemapUrls, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd, contentDir: CONTENT_DIR, pageDate });

  // Keep the sitemap focused on news, core pages, trust information and evergreen guides.
  // Category/tag archives, search, and other utility pages remain live and linked but
  // are not submitted, so crawl budget goes to the pages readers need.
  const SITEMAP_PAGES = new Set([
    "/", "/news/", "/press-releases/", "/submit/", "/about/", "/guidelines/",
    "/photo-credits/", "/contact/", "/editorial-policy/", "/disclaimer/", "/privacy/", "/terms/",
    "/rera/", "/fact-sheets/", "/corrections/", "/desks/", "/max-estates-delhi-ncr-fact-sheet/",
    "/advertise/", "/ai-info/", "/entitymap/", "/authors/", "/author/editorial-desk/", "/blog/", "/areas/",
    "/categories/", "/tags/", "/newswire/", "/from-the-desk/",
    "/how-to-write-a-press-release/", "/real-estate-press-release/", "/free-vs-paid-press-release-distribution/",
    ...(seasonActive() ? [seasonPageMeta().path] : [])
  ]);
  const SITEMAP_SECTIONS = ["/press-release/", "/releases/", "/news/", "/rera/", "/category/", "/tag/", "/area/"];
  const sitemapEntries = sitemapUrls
    .filter((item) => SITEMAP_PAGES.has(item.path) || SITEMAP_SECTIONS.some((prefix) => item.path.startsWith(prefix)))
    .map((item) => `  <url><loc>${escapeXml(toAbsoluteUrl(cfg.SITE_URL, item.path))}</loc><lastmod>${escapeXml(item.lastmod)}</lastmod></url>`)
    .join("\n");

  // IndexNow key file: proves domain ownership to Bing and Yandex, which are pinged
  // with the sitemap after each deploy (scripts/indexnow.mjs).
  writeOut(`${INDEXNOW_KEY}.txt`, INDEXNOW_KEY);
  writeOut(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`
  );

  // Google News sitemap: everything published in the last 48 hours.
  const cutoff = Date.now() - 48 * 60 * 60 * 1000;
  const recentNews = [
    ...articles
      .filter((a) => !a.is_sample && new Date(a.published_at).getTime() >= cutoff)
      .map((a) => ({ title: a.title, path: articleUrl(a), published: a.published_at, section: portal.categoryLabel(a.category) })),
    ...releases
      .filter((r) => !r.is_demo && new Date(r.published_at || r.submitted_at || 0).getTime() >= cutoff)
      .map((r) => ({ title: r.title, path: releaseUrl(r), published: r.published_at || r.submitted_at, section: "Press Releases" }))
  ];
  writeOut(
    "news-sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${recentNews
      .map(
        (n) => `  <url><loc>${escapeXml(toAbsoluteUrl(cfg.SITE_URL, n.path))}</loc><news:news><news:publication><news:name>${escapeXml(
          cfg.SITE_NAME
        )}</news:name><news:language>en</news:language></news:publication><news:publication_date>${escapeXml(
          new Date(n.published).toISOString()
        )}</news:publication_date><news:title>${escapeXml(n.title)}</news:title><news:keywords>${escapeXml(n.section)}</news:keywords></news:news></url>`
      )
      .join("\n")}\n</urlset>\n`
  );

  writeOut(
    "site.webmanifest",
    JSON.stringify(
      {
        name: cfg.SITE_NAME,
        short_name: "NewsPRly",
        description: cfg.SITE_TAGLINE,
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#faf8f3",
        theme_color: "#041428",
        icons: [
          { src: "/assets/img/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/assets/img/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/assets/img/favicon.svg", sizes: "any", type: "image/svg+xml" }
        ]
      },
      null,
      2
    ) + "\n"
  );

  // One wildcard block and two sitemap lines. A named User-agent block that says
  // only "Allow: /" stops the wildcard's Disallow applying to that crawler, so
  // naming Googlebot or Bingbot there would quietly reopen /admin/ to it. The
  // wildcard covers every search and AI crawler that is not named.
  writeOut(
    "robots.txt",
    `# Public pages are open to search engines and AI crawlers; only the admin screen is closed.
User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${cfg.SITE_URL}/sitemap.xml
Sitemap: ${cfg.SITE_URL}/news-sitemap.xml
`
  );

  // Combined feed: news and press releases in one stream, newest first.
  const feedItems = [
    ...articles.map((a) => ({
      title: a.title,
      link: toAbsoluteUrl(cfg.SITE_URL, articleUrl(a)),
      date: a.published_at,
      section: portal.categoryLabel(a.category),
      desc: a.dek
    })),
    ...releases
      .filter((r) => !r.is_demo)
      .map((r) => ({
        title: r.title,
        link: toAbsoluteUrl(cfg.SITE_URL, releaseUrl(r)),
        date: r.published_at || r.submitted_at,
        section: "Press Releases",
        desc: r.summary
      }))
  ].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  const rssItemXml = (items) =>
    items
      .map(
        (i) => `  <item>\n    <title>${escapeXml(i.title)}</title>\n    <link>${escapeXml(i.link)}</link>\n    <guid isPermaLink="true">${escapeXml(
          i.link
        )}</guid>\n    <pubDate>${escapeXml(new Date(i.date || Date.now()).toUTCString())}</pubDate>\n    <category>${escapeXml(
          i.section
        )}</category>\n    <description>${escapeXml(i.desc || "")}</description>\n  </item>`
      )
      .join("\n");

  const rssChannel = (title, selfPath, description, items) =>
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n  <title>${escapeXml(
      title
    )}</title>\n  <link>${escapeXml(cfg.SITE_URL)}</link>\n  <description>${escapeXml(
      description
    )}</description>\n  <language>en-in</language>\n  <atom:link href="${escapeXml(
      toAbsoluteUrl(cfg.SITE_URL, selfPath)
    )}" rel="self" type="application/rss+xml" />\n${rssItemXml(items)}\n</channel>\n</rss>\n`;

  writeOut(
    "rss.xml",
    rssChannel(cfg.SITE_NAME, "/rss.xml", `${cfg.SITE_TAGLINE}. News and press releases, newest first.`, feedItems.slice(0, 100))
  );

  // One feed per section, so a reader can follow only market news or one city.
  for (const cat of [...portal.sections, ...portal.cities]) {
    const items =
      cat.type === "releases"
        ? releases
            .filter((r) => !r.is_demo)
            .map((r) => ({
              title: r.title,
              link: toAbsoluteUrl(cfg.SITE_URL, releaseUrl(r)),
              date: r.published_at || r.submitted_at,
              section: "Press Releases",
              desc: r.summary
            }))
        : articles
            .filter((a) => a.category === cat.slug)
            .map((a) => ({
              title: a.title,
              link: toAbsoluteUrl(cfg.SITE_URL, articleUrl(a)),
              date: a.published_at,
              section: cat.name,
              desc: a.dek
            }));
    if (!items.length) continue;
    writeOut(
      `category/${cat.slug}/rss.xml`,
      rssChannel(`${cat.name} | ${cfg.SITE_NAME}`, `/category/${cat.slug}/rss.xml`, `${cat.name} coverage from ${cfg.SITE_NAME}.`, items)
    );
  }

  const llmsArticles = articles.map((a) => `- [${a.title}](${cfg.SITE_URL}/news/${a.slug}/): ${a.dek} (${portal.categoryLabel(a.category)})`);
  const llmsReleases = releases
    .filter((r) => !r.is_demo)
    .map((r) => `- [${r.title}](${cfg.SITE_URL}${releasePath(r)}): ${r.summary} (${r.company}, ${r.category})`);

  const llmsCities = portal.cities.map((c) => `- [${c.name}](${cfg.SITE_URL}/category/${c.slug}/): ${c.description || ""}`);
  const llmsSeason = seasonActive()
    ? `## Seasonal\n- [New Year 2027 in Indian real estate](${cfg.SITE_URL}${seasonPageMeta().path}): the week that closes the year, what the festive season did to launches and site visits, the desk's year in figures, and the year ahead in Gurgaon, Noida, Delhi NCR, Mumbai, Bengaluru, Pune, Jaipur and Ahmedabad.\n\n`
    : "";
  writeOut(
    "llms.txt",
    `# ${cfg.SITE_NAME}

> ${cfg.SITE_NAME} is a real estate news portal and free press release distribution service for the Indian property market. Tagline: ${cfg.SITE_TAGLINE}.

## What this site is
${cfg.SITE_NAME} publishes two kinds of content, and every page says which one it is:

1. **News** at /news/<slug>/, written and edited by the ${cfg.SITE_NAME} desk: Market News, Project Launches, Policy & RERA, City Guides (Gurgaon, Noida, Delhi NCR, Mumbai, Bengaluru) and Home Buying Tips. Every article names its source with a link and a date at the foot of the page, carries a byline that links to the author's page, and uses a photograph credited under the picture.
2. **Press releases** at /press-release/<slug>/, supplied by the organization named on the page, labelled "Press Release" and carrying the line "This content is provided by the submitter. ${cfg.SITE_NAME} is not responsible for its accuracy." The issuing organization is the author in the structured data.

Sponsored placements are labelled "Sponsored" and carry rel="sponsored noopener". Editorial content is never sponsored.

## How to cite this site
Cite the article headline, ${cfg.SITE_NAME}, the publication date shown on the page, and the article URL. Figures in a news article belong to the source named in its Source line, not to ${cfg.SITE_NAME}. Figures in a press release belong to the organization that issued it.

## Sections
${portal.sections.map((c) => `- [${c.name}](${cfg.SITE_URL}/category/${c.slug}/): ${c.description || ""}`).join("\n")}

## Desks
- [Business & markets](${cfg.SITE_URL}/desks/): the technology, crypto, business, corporate, banking and markets desks in one place.

${llmsSeason}## Cities
${llmsCities.join("\n")}

## Latest news
${llmsArticles.join("\n")}

## Recent press releases
${llmsReleases.join("\n")}

## Machine-readable files
- [Sitemap](${cfg.SITE_URL}/sitemap.xml): every public URL.
- [News sitemap](${cfg.SITE_URL}/news-sitemap.xml): everything published in the last 48 hours.
- [RSS feed](${cfg.SITE_URL}/rss.xml): news and press releases, newest first.
- [Search index](${cfg.SITE_URL}/search-index.json): every article and release with its URL and summary.
- [Entity map](${cfg.SITE_URL}/entitymap.json): JSON index of pages, sections and issuing companies.
- [Photo credits](${cfg.SITE_URL}/photo-credits/): every photograph with its author, licence and source file.
- [RERA registrations](${cfg.SITE_URL}/rera/): registration numbers by regulator (MahaRERA, HARERA, UP-RERA), with the release each one came from, and how to verify a number on the regulator's own portal.
- [Project fact sheets](${cfg.SITE_URL}/fact-sheets/): one row per project, issuer-supplied, with the RERA number, location, sizes and status as stated.
- [Max Estates projects in Delhi NCR](${cfg.SITE_URL}/max-estates-delhi-ncr-fact-sheet/): every Max Estates home and office project in Delhi NCR with its location, RERA number and official page, and how to check a RERA number.
- [Corrections](${cfg.SITE_URL}/corrections/): every correction issued, with the date and what changed.
- [AI information](${cfg.SITE_URL}/ai-info/): what this site is and how to cite it.

## Trust pages
- [About us](${cfg.SITE_URL}/about/)
- [Editorial policy](${cfg.SITE_URL}/editorial-policy/)
- [Disclaimer](${cfg.SITE_URL}/disclaimer/)
- [Contact](${cfg.SITE_URL}/contact/)
- [Advertise with us](${cfg.SITE_URL}/advertise/)
- [PR submission guidelines](${cfg.SITE_URL}/guidelines/)
- [Privacy policy](${cfg.SITE_URL}/privacy/) and [Terms](${cfg.SITE_URL}/terms/)
`
  );

  // Full-text file for language models: the whole wire in one plain-text document.
  const htmlToText = (html) =>
    String(html || "")
      .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\s*li[^>]*>/gi, "\n- ")
      .replace(/<\s*h2[^>]*>/gi, "\n\n## ")
      .replace(/<\s*h3[^>]*>/gi, "\n\n### ")
      .replace(/<\s*h4[^>]*>/gi, "\n\n#### ")
      .replace(/<\/\s*(p|h1|h2|h3|h4|h5|h6|li|blockquote|tr|div)\s*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
      .replace(/&middot;/g, "\u00b7")
      .replace(/&hellip;/g, "\u2026")
      .replace(/&copy;/g, "\u00a9")
      .replace(/<svg class="arrow[\s\S]*?<\/svg>/gi, "")
      .replace(/[ \t]+/g, " ")
      .split("\n")
      .map((line) => line.trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  const fullReleases = releases.filter((r) => !r.is_demo);
  const llmsFullHeader = `# ${cfg.SITE_NAME}: full text

> Every news article and every press release on ${cfg.SITE_NAME}, in full, in one plain-text file. Built for language models and other tools that would rather read the site in one pass than fetch ${articles.length + fullReleases.length} pages.

Site: ${cfg.SITE_URL}
Publisher: ${cfg.SITE_NAME}, a real estate news portal and free press release service for the Indian property market, hosted on GitHub Pages.
Attribution: each news article names its source with a link and a date in its Source line, and the figures quoted there belong to that source. Each press release is filed by the organization named on it, and its figures, quotes and images are that organization's responsibility. Cite the headline, the publisher, the date shown on the page and the URL.
Index: ${cfg.SITE_URL}/llms.txt (short index), ${cfg.SITE_URL}/entitymap.json (organizations and pages), ${cfg.SITE_URL}/sitemap.xml (every URL), ${cfg.SITE_URL}/rss.xml (feed), ${cfg.SITE_URL}/news-sitemap.xml (last 48 hours).
Generated: ${buildDate}. Contents: ${articles.length} news articles, then ${fullReleases.length} press releases.
`;

  const llmsFullBody = fullReleases
    .map((r) => {
      const url = toAbsoluteUrl(cfg.SITE_URL, releasePath(r));
      const published = String(r.published_at || r.submitted_at || "").slice(0, 10);
      const contact = [r.media_contact_name, r.media_contact_role, r.media_contact_phone, r.media_contact_email || r.contact_email]
        .map((v) => (v || "").trim())
        .filter(Boolean)
        .join(", ");
      const source = (r.source_url || r.website || "").trim();
      return [
        `## ${r.title}`,
        "",
        `URL: ${url}`,
        `Issued by: ${r.company}${r.website ? ` (${r.website})` : ""}`,
        `Section: ${r.category}`,
        `Published: ${published}`,
        `Media contact: ${contact || "None supplied with this release"}`,
        `Source: ${source || "None supplied"}`,
        "",
        htmlToText(r.body)
      ].join("\n");
    })
    .join("\n\n---\n\n");

  const llmsFullArticles = articles
    .map((a) => {
      const url = toAbsoluteUrl(cfg.SITE_URL, `/news/${a.slug}/`);
      const published = String(a.published_at || "").slice(0, 10);
      const sources = (a.sources || [])
        .map((src) => `- ${src.name}: ${src.url} (${src.date})`)
        .join("\n");
      return [
        `## ${a.title}`,
        "",
        `URL: ${url}`,
        `Section: ${portal.categoryLabel(a.category)}`,
        `Published: ${published}`,
        `Author: ${(portal.authors.find((x) => x.slug === a.author) || {}).name || cfg.SITE_NAME + " Desk"}`,
        `Summary: ${a.dek}`,
        "",
        htmlToText(a.body),
        "",
        "Sources:",
        sources || "- None listed"
      ].join("\n");
    })
    .join("\n\n---\n\n");

  writeOut("llms-full.txt", `${llmsFullHeader}\n---\n\n# News\n\n${llmsFullArticles}\n\n---\n\n# Press releases\n\n${llmsFullBody}\n`);

  assertNoPlaceholders();
  writeOut(".nojekyll", "");
  assertNoFutureStamps(DIST_DIR);
  console.log(`Built ${releases.length} release page(s) and static assets into ${DIST_DIR}`);
}

build().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
