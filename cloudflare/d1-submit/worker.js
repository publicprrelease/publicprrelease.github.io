// Public PR Release: the submission intake Worker.
//
// The site's /submit/ form posts here. This Worker is the only server-side piece
// in the chain, so it is where the queue lives:
//   POST /            a submission is validated, spam-checked and written to D1
//   GET  /admin       the desk's queue, behind a password (cookie session)
//   POST /admin/...   sign in, sign out, move a submission along the queue
//   GET  /health      a one-line check that the pieces are wired up
//
// The Notion mirror below is dormant: it only runs when NOTION_DATABASE_ID is
// set as a secret, so Notion can be switched on later without touching this file.
//
// Storage is Cloudflare D1 (free plan). No paid service, no third-party signup.

const NOTION_VERSION = "2022-06-28";
const NOTION = "https://api.notion.com/v1";
const MAX_BODY_BLOCKS = 400;

const MAX_BODY_CHARS = 60000;
const MAX_IMAGE_CHARS = 800000; // base64 length cap, about 600 KB of image
const RATE_MAX_PER_HOUR = 5;
const RATE_MIN_GAP_MS = 15000;
const MAX_LINKS = 6;
const COOKIE_NAME = "ppr_admin";
const STATUSES = ["new", "in_review", "published", "rejected"];
const STATUS_LABEL = { new: "New", in_review: "In review", published: "Published", rejected: "Rejected" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" }
  });
}

function htmlResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "same-origin",
      "X-Robots-Tag": "noindex, nofollow",
      ...extraHeaders
    }
  });
}

function escapeHtml(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeEntities(text) {
  return String(text)
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// The form sends sanitized HTML. The queue stores the plain text for reading and
// keeps the HTML alongside it for publishing later.
function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// The site is static, so approving a row has to ask GitHub to rebuild. This runs
// only when REBUILD_TOKEN is set as a secret (a token with Actions: write on this
// repository). Without it, approval still works and the queue says so.
async function dispatchRebuild(env) {
  if (!env.REBUILD_TOKEN) return { ok: false, skipped: "no rebuild token" };
  const repo = env.REBUILD_REPO || "publicprrelease/publicprrelease.github.io";
  const workflow = env.REBUILD_WORKFLOW || "deploy.yml";
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.REBUILD_TOKEN}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "newsprly-intake",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ref: "main" })
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

// Cloudflare Turnstile, verified here rather than in the browser, so a script
// that posts straight at this Worker without solving the challenge is refused.
async function verifyTurnstile(request, env, token) {
  if (!env.TURNSTILE_SECRET) return { ok: true, skipped: "not configured" };
  const form = new URLSearchParams();
  form.set("secret", env.TURNSTILE_SECRET);
  form.set("response", String(token || ""));
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form
    });
    const data = await res.json();
    return data && data.success ? { ok: true } : { ok: false, codes: (data && data["error-codes"]) || [] };
  } catch (err) {
    // If Cloudflare itself is unreachable, fall back to the other checks rather
    // than throwing away a real submission.
    return { ok: true, skipped: "siteverify unreachable" };
  }
}

// What the public site is allowed to see. Contact details never leave the queue.
function publicRelease(row, siteUrl) {
  const slug = `${slugify(row.title) || "release"}-${String(row.id).slice(0, 6)}`;
  return {
    id: row.id,
    slug,
    title: row.title,
    summary: row.summary || "",
    body: row.body_html || `<p>${escapeHtml(row.body || "")}</p>`,
    category: row.category || "",
    tags: row.tags ? String(row.tags).split(",").map((t) => t.trim()).filter(Boolean) : [],
    industry: row.industry ? String(row.industry).split(",").map((t) => t.trim()).filter(Boolean) : [],
    features: row.features ? String(row.features).split(",").map((t) => t.trim()).filter(Boolean) : [],
    company: row.company || "",
    website: row.website || "",
    dateline: row.dateline || "",
    published_at: row.published_at || row.created_at,
    image_url: row.image_id ? `${siteUrl}/release-image/${row.id}` : "",
    image_alt: row.image_alt || "",
    image_credit: row.image_credit || "",
    source_url: row.source_url || "",
    source: "submission"
  };
}

function htmlToText(html) {
  const cleaned = String(html || "")
    .replace(/\r/g, "")
    .replace(/<(br|BR)\s*\/?>/g, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|li|h2|h3|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(cleaned)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq > 0 && trimmed.slice(0, eq) === name) return trimmed.slice(eq + 1);
  }
  return "";
}

async function sessionValue(env) {
  return sha256Hex(`admin:${env.ADMIN_TOKEN}`);
}

async function isAdmin(request, env) {
  if (!env.ADMIN_TOKEN) return false;
  const cookie = readCookie(request, COOKIE_NAME);
  if (!cookie) return false;
  return safeEqual(cookie, await sessionValue(env));
}

function istTime(iso) {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_err) {
    return String(iso);
  }
}

/* ------------------------------------------------------------------ *
 * Notion mirror (dormant until NOTION_TOKEN and NOTION_DATABASE_ID are set)
 * ------------------------------------------------------------------ */

function notionHeaders(env) {
  return {
    Authorization: `Bearer ${env.NOTION_TOKEN}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json"
  };
}

async function notion(env, path, init = {}) {
  const res = await fetch(`${NOTION}${path}`, {
    ...init,
    headers: { ...notionHeaders(env), ...(init.headers || {}) }
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch (_err) {
    parsed = null;
  }
  if (!res.ok) {
    const message = (parsed && (parsed.message || parsed.code)) || `Notion ${res.status}`;
    throw new Error(message);
  }
  return parsed;
}

async function readSchema(env) {
  const db = await notion(env, `/databases/${env.NOTION_DATABASE_ID}`);
  return (db && db.properties) || {};
}

function findTitleProperty(props) {
  for (const [name, prop] of Object.entries(props)) {
    if (prop && prop.type === "title") return name;
  }
  throw new Error("That Notion database has no title property.");
}

function richText(content) {
  return [{ type: "text", text: { content: String(content).slice(0, 1900) } }];
}

function paragraph(text) {
  return { object: "block", type: "paragraph", paragraph: { rich_text: richText(text) } };
}

function heading(text) {
  return { object: "block", type: "heading_3", heading_3: { rich_text: richText(text) } };
}

function bullet(label, value) {
  return {
    object: "block",
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: [
        { type: "text", text: { content: `${label}: ` }, annotations: { bold: true } },
        { type: "text", text: { content: String(value).slice(0, 1900) } }
      ]
    }
  };
}

function htmlToBlocks(html) {
  const blocks = [];
  const text = htmlToText(html);
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    blocks.push(paragraph(line.startsWith("- ") ? `• ${line.slice(2)}` : line));
    if (blocks.length >= MAX_BODY_BLOCKS) break;
  }
  return blocks;
}

async function uploadFile(env, file) {
  if (!file || !file.dataBase64) return null;
  const created = await notion(env, "/file_uploads", {
    method: "POST",
    body: JSON.stringify({
      filename: String(file.name || "upload").slice(0, 120),
      content_type: String(file.type || "application/octet-stream")
    })
  });
  if (!created || !created.id) return null;

  const bytes = Uint8Array.from(atob(file.dataBase64), (c) => c.charCodeAt(0));
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: file.type || "application/octet-stream" }), file.name || "upload");

  const sent = await fetch(`${NOTION}/file_uploads/${created.id}/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.NOTION_TOKEN}`, "Notion-Version": NOTION_VERSION },
    body: form
  });
  if (!sent.ok) {
    const detail = await sent.text();
    throw new Error(`Image upload failed: ${sent.status} ${detail.slice(0, 120)}`);
  }
  return created.id;
}

function imageBlock(uploadId, caption) {
  return {
    object: "block",
    type: "image",
    image: { type: "file_upload", file_upload: { id: uploadId }, caption: richText(caption) }
  };
}

const COLUMN_FIELDS = [
  { keys: ["issuer", "company"], value: (p) => p.company },
  { keys: ["contact name", "contact"], value: (p) => p.contact_name },
  { keys: ["contact email", "email"], value: (p) => p.contact_email },
  { keys: ["category"], value: (p) => p.category },
  { keys: ["dateline"], value: (p) => p.dateline },
  { keys: ["tags", "topic tags"], value: (p) => (p.tags && p.tags.length ? p.tags : null) },
  { keys: ["status"], value: () => "New" },
  { keys: ["received", "received date", "date received"], value: () => new Date().toISOString().slice(0, 10) },
  { keys: ["source page", "source url", "page url"], value: (p) => p.page_url }
];

function propertyPayload(prop, field, payload) {
  const value = field.value(payload);
  if (value === null || value === undefined || value === "") return null;
  const type = prop.type;
  if (type === "title") return { title: richText(value) };
  if (type === "rich_text") return { rich_text: richText(value) };
  if (type === "email") {
    return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(value)) ? { email: String(value) } : null;
  }
  if (type === "url") {
    return /^https?:\/\//i.test(String(value)) ? { url: String(value) } : null;
  }
  if (type === "date") return { date: { start: String(value) } };
  if (type === "select") {
    const name = String(value).slice(0, 100);
    const options = (prop.select && prop.select.options) || [];
    if (options.length && !options.some((o) => String(o.name).toLowerCase() === name.toLowerCase())) return null;
    return { select: { name } };
  }
  if (type === "multi_select") {
    const names = (Array.isArray(value) ? value : [value]).map((v) => String(v).slice(0, 100)).slice(0, 10);
    return { multi_select: names.map((name) => ({ name })) };
  }
  return null;
}

function buildProperties(props, payload, titleProperty) {
  const properties = { [titleProperty]: { title: richText(payload.title) } };
  for (const field of COLUMN_FIELDS) {
    for (const [name, prop] of Object.entries(props)) {
      if (!prop || prop.type === "title") continue;
      if (!field.keys.includes(String(name).trim().toLowerCase())) continue;
      const built = propertyPayload(prop, field, payload);
      if (built) properties[name] = built;
      break;
    }
  }
  return properties;
}

async function createNotionSubmission(env, payload) {
  const schema = await readSchema(env);
  const titleProperty = findTitleProperty(schema);

  const blocks = [];
  const summary = String(payload.summary || "").trim();
  if (summary) blocks.push(paragraph(summary));

  blocks.push(heading("Release"));
  blocks.push(...htmlToBlocks(payload.body));

  blocks.push(heading("Issuer"));
  if (payload.company) blocks.push(bullet("Company", payload.company));
  if (payload.website) blocks.push(bullet("Website", payload.website));
  if (payload.company_about) blocks.push(bullet("About", payload.company_about));

  blocks.push(heading("Contact"));
  if (payload.contact_name) blocks.push(bullet("Name", payload.contact_name));
  if (payload.contact_email) blocks.push(bullet("Email", payload.contact_email));

  blocks.push(heading("Filing"));
  if (payload.category) blocks.push(bullet("Category", payload.category));
  if (payload.dateline) blocks.push(bullet("Dateline", payload.dateline));
  if (payload.tags && payload.tags.length) blocks.push(bullet("Tags", payload.tags.join(", ")));
  blocks.push(bullet("Received", new Date().toISOString().slice(0, 10)));
  if (payload.page_url) blocks.push(bullet("From page", payload.page_url));

  try {
    const leadId = await uploadFile(env, payload.image);
    if (leadId) blocks.unshift(imageBlock(leadId, "Lead image"));
  } catch (_err) {
    /* the queue already has the text */
  }

  const firstChunk = blocks.slice(0, 100);
  const page = await notion(env, "/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { database_id: env.NOTION_DATABASE_ID },
      properties: buildProperties(schema, payload, titleProperty),
      children: firstChunk
    })
  });

  const rest = blocks.slice(100);
  if (rest.length && page && page.id) {
    for (let i = 0; i < rest.length; i += 100) {
      await notion(env, `/blocks/${page.id}/children`, {
        method: "PATCH",
        body: JSON.stringify({ children: rest.slice(i, i + 100) })
      });
    }
  }
  return page;
}

/* ------------------------------------------------------------------ *
 * Submissions
 * ------------------------------------------------------------------ */

async function handleSubmission(request, env) {
  if (!env.DB) return json({ ok: false, error: "This endpoint is not ready." }, 500);

  let payload;
  try {
    payload = await request.json();
  } catch (_err) {
    return json({ ok: false, error: "The submission was not valid JSON." }, 400);
  }

  // Honeypot: real people never fill a field they cannot see.
  if (payload.fax_number) return json({ ok: true, skipped: "spam" });

  // Time trap: a form that was filled and sent in under two seconds was not
  // filled by a person. Answer as if it worked so a bot learns nothing.
  const elapsed = Number(payload.elapsed_ms || 0);
  if (elapsed && elapsed < 2000) return json({ ok: true, skipped: "too fast" });

  // Turnstile, checked against Cloudflare before anything is stored.
  const captcha = await verifyTurnstile(request, env, payload.turnstile_token);
  if (!captcha.ok) {
    return json(
      { ok: false, error: "The anti-spam check did not pass. Reload the page and try again." },
      400
    );
  }

  const title = String(payload.title || "").trim();
  const summary = String(payload.summary || "").trim();
  const bodyHtml = String(payload.body || "");
  const bodyText = htmlToText(bodyHtml);
  const email = String(payload.contact_email || "").trim();

  const missing = [];
  if (!title) missing.push("headline");
  if (!String(payload.company || "").trim()) missing.push("company");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) missing.push("contact email");
  if (missing.length) return json({ ok: false, error: `Missing ${missing.join(", ")}.` }, 400);

  if (title.length > 200) return json({ ok: false, error: "That headline is longer than 200 characters." }, 400);
  if (bodyText.length < 120) {
    return json({ ok: false, error: "The release body is too short. Add the full announcement." }, 400);
  }
  if (bodyText.length > MAX_BODY_CHARS) {
    return json({ ok: false, error: "That release is too long for this form." }, 400);
  }
  const linkCount = (bodyHtml.match(/<a\s/gi) || []).length;
  if (linkCount > MAX_LINKS) {
    return json({ ok: false, error: "Too many links in the body. Two are expected, six is the limit." }, 400);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "";
  const ipHash = ip ? await sha256Hex(`${ip}|${env.ADMIN_TOKEN || "salt"}`) : "";
  if (ipHash) {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n, MAX(created_at) AS last FROM submissions WHERE ip_hash = ?1 AND created_at > ?2"
    ).bind(ipHash, new Date(Date.now() - 3600 * 1000).toISOString()).first();
    if (recent && recent.n >= RATE_MAX_PER_HOUR) {
      return json({ ok: false, error: "Too many submissions from this connection in the last hour. Try again later." }, 429);
    }
    if (recent && recent.last && Date.now() - Date.parse(recent.last) < RATE_MIN_GAP_MS) {
      return json({ ok: false, error: "Please wait a few seconds before sending another." }, 429);
    }
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const warnings = [];

  async function storeImage(file, kind) {
    if (!file || !file.dataBase64) return null;
    const data = String(file.dataBase64);
    const name = String(file.name || `${kind}-upload`).slice(0, 120);
    const type = String(file.type || "application/octet-stream").slice(0, 80);
    if (data.length > MAX_IMAGE_CHARS) {
      warnings.push(`The ${kind} image was too large to store (over about 600 KB), so it is not in the queue.`);
      return { id: null, name, type, bytes: Math.round((data.length * 3) / 4) };
    }
    const imageId = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO images (id, submission_id, kind, name, type, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
    ).bind(imageId, id, kind, name, type, data).run();
    return { id: imageId, name, type, bytes: Math.round((data.length * 3) / 4) };
  }

  const lead = await storeImage(payload.image, "lead");
  const logo = await storeImage(payload.logo, "logo");

  const asList = (v) =>
    Array.isArray(v)
      ? v.map((t) => String(t).trim()).filter(Boolean)
      : String(v || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
  const industryList = asList(payload.industry).slice(0, 2);
  const featureList = asList(payload.features).slice(0, 3);
  const tags = asList(payload.tags).slice(0, 12).join(", ");
  const industry = industryList.join(", ");
  const features = featureList.join(", ");

  await env.DB.prepare(
    `INSERT INTO submissions
      (id, created_at, status, title, summary, body, body_html, category, tags, dateline,
       company, website, contact_name, contact_email, contact_phone, page_url,
       image_id, image_name, image_type, image_bytes, logo_name, ip_hash, published_at,
       image_alt, image_credit, source_url, industry, features)
     VALUES (?1, ?2, 'new', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, NULL, ?22, ?23, ?24, ?25, ?26)`
  ).bind(
    id, createdAt, title, summary, bodyText, bodyHtml,
    String(payload.category || "").trim(), tags, String(payload.dateline || "").trim(),
    String(payload.company || "").trim(), String(payload.website || "").trim(),
    String(payload.contact_name || "").trim(), email, String(payload.contact_phone || "").trim(),
    String(payload.page_url || "").trim(),
    lead ? lead.id : null, lead ? lead.name : null, lead ? lead.type : null, lead ? lead.bytes : 0,
    logo ? logo.name : null, ipHash,
    String(payload.image_alt || "").trim().slice(0, 200),
    String(payload.image_credit || "").trim().slice(0, 200),
    String(payload.source_url || "").trim().slice(0, 500),
    industry,
    features
  ).run();

  // The Queue sheet is where the desk actually works. The Apps Script web app
  // URL goes in SHEET_WEBHOOK; when it is set every submission lands there as a
  // row. Never fails the submission, and never blocks the submitter.
  if (env.SHEET_WEBHOOK) {
    try {
      const sheetRes = await fetch(env.SHEET_WEBHOOK, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id,
          received: createdAt,
          title,
          category: String(payload.category || "").trim(),
          summary,
          body: bodyText,
          company: String(payload.company || "").trim(),
          contact_name: String(payload.contact_name || "").trim(),
          contact_email: email,
          image_url: lead ? `${new URL(request.url).origin}/release-image/${id}` : "",
          image_alt: String(payload.image_alt || "").trim(),
          image_credit: String(payload.image_credit || "").trim(),
          source_url: String(payload.source_url || "").trim(),
          industry,
          features,
          tags
        })
      });
      if (!sheetRes.ok) warnings.push(`Saved here, but the queue sheet answered HTTP ${sheetRes.status}.`);
    } catch (err) {
      warnings.push("Saved here, but the queue sheet could not be reached.");
    }
  }

  // Dormant until Notion is switched on; never fails the submission.
  if (env.NOTION_TOKEN && env.NOTION_DATABASE_ID) {
    try {
      await createNotionSubmission(env, payload);
    } catch (err) {
      warnings.push(`Saved here, but the Notion copy failed: ${err && err.message ? err.message : "unknown error"}`);
    }
  }

  return json({ ok: true, id, received: createdAt, warning: warnings.length ? warnings.join(" ") : undefined });
}

/* ------------------------------------------------------------------ *
 * Admin queue
 * ------------------------------------------------------------------ */

const ADMIN_CSS = `
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:#f6f2ea;color:#16150f;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif}
header{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;padding:12px 16px;background:#16150f;color:#f6f2ea}
header h1{margin:0;font-size:15px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;white-space:nowrap}
header .counts{flex:1 0 100%;font-size:12.5px;opacity:.8;line-height:1.4}
main{max-width:760px;margin:0 auto;padding:16px}
form.logout{display:inline}
button{font:inherit;border:1px solid #16150f;background:#16150f;color:#f6f2ea;border-radius:6px;padding:8px 12px;cursor:pointer}
button.ghost{background:transparent;color:#16150f}
button.small{padding:6px 10px;font-size:13px}
article{background:#fffdf8;border:1px solid #ddd5c6;border-radius:10px;padding:14px;margin:0 0 14px}
article h2{margin:0 0 6px;font-size:19px;line-height:1.3}
.meta{font-size:13px;color:#57534a;display:flex;flex-wrap:wrap;gap:4px 14px;margin:0 0 10px}
.pill{display:inline-block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:#eee7d8;color:#4a463d}
.pill.new{background:#dbeafe;color:#1e3a8a}
.pill.in_review{background:#fef3c7;color:#92400e}
.pill.published{background:#dcfce7;color:#166534}
.pill.rejected{background:#fee2e2;color:#991b1b}
details{margin:10px 0 0}
summary{cursor:pointer;font-weight:600;font-size:14px}
.body{white-space:pre-wrap;font-size:15px;background:#faf7f0;border:1px solid #ece5d7;border-radius:8px;padding:12px;margin-top:8px;max-height:60vh;overflow:auto}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
img.thumb{display:block;max-width:100%;border-radius:8px;border:1px solid #ece5d7;margin-top:10px}
.login{max-width:360px;margin:12vh auto;background:#fffdf8;border:1px solid #ddd5c6;border-radius:12px;padding:20px}
.login label{display:block;font-size:13px;margin-bottom:6px}
.login input{width:100%;padding:12px;font-size:16px;border:1px solid #c9c0ad;border-radius:8px;background:#fff}
.login button{width:100%;margin-top:12px;padding:12px}
.err{color:#991b1b;font-size:14px;margin:0 0 10px}
.empty{background:#fffdf8;border:1px dashed #c9c0ad;border-radius:10px;padding:28px;text-align:center;color:#57534a}
a{color:#8a1c1c}
@media (max-width:560px){
  header{padding:10px 12px}
  header h1{font-size:13px;letter-spacing:.1em}
  header button.small{padding:6px 8px;font-size:12px;white-space:nowrap}
  main{padding:12px}
  article{padding:12px}
  article h2{font-size:17px}
  .actions button{padding:9px 12px;font-size:14px}
}
`;

function adminPage(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(title)}</title>
<style>${ADMIN_CSS}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function loginForm(message) {
  return `<main>
  <form class="login" method="post" action="/admin/login">
    <h1 style="font-size:18px;margin:0 0 14px">PR Submissions</h1>
    ${message ? `<p class="err">${escapeHtml(message)}</p>` : ""}
    <label for="key">Desk password</label>
    <input id="key" name="key" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" required>
    <button type="submit">Open the queue</button>
  </form>
</main>`;
}

function statusPill(status) {
  const key = STATUSES.includes(status) ? status : "new";
  return `<span class="pill ${key}">${escapeHtml(STATUS_LABEL[key])}</span>`;
}

function statusButtons(row) {
  return STATUSES.filter((s) => s !== row.status).map((s) => `
    <form method="post" action="/admin/status" style="display:inline">
      <input type="hidden" name="id" value="${escapeHtml(row.id)}">
      <input type="hidden" name="status" value="${s}">
      <button class="small${s === "published" ? "" : " ghost"}" type="submit">${escapeHtml(STATUS_LABEL[s])}</button>
    </form>`).join("");
}

function submissionCard(row) {
  const contact = [row.contact_name, row.contact_email].filter(Boolean).join(" · ");
  const phone = row.contact_phone ? `<span>${escapeHtml(row.contact_phone)}</span>` : "";
  const image = row.image_id
    ? `<a href="/admin/image/${escapeHtml(row.id)}" target="_blank" rel="noopener"><img class="thumb" src="/admin/image/${escapeHtml(row.id)}" alt="Lead image for this release"></a>`
    : (row.image_name ? `<p class="meta">Lead image sent but not stored: ${escapeHtml(row.image_name)}</p>` : "");
  return `<article id="s-${escapeHtml(row.id)}">
  <h2>${escapeHtml(row.title)}</h2>
  <p class="meta">
    ${statusPill(row.status)}
    <span>${escapeHtml(istTime(row.created_at))} IST</span>
    ${row.category ? `<span>${escapeHtml(row.category)}</span>` : ""}
    ${row.company ? `<span>${escapeHtml(row.company)}</span>` : ""}
    ${contact ? `<span>${escapeHtml(contact)}</span>` : ""}
    ${phone}
    ${row.dateline ? `<span>${escapeHtml(row.dateline)}</span>` : ""}
    ${row.tags ? `<span>${escapeHtml(row.tags)}</span>` : ""}
    ${row.image_credit ? `<span>Photo credit: ${escapeHtml(row.image_credit)}</span>` : ""}
    ${row.source_url ? `<span>Source: ${escapeHtml(row.source_url)}</span>` : ""}
  </p>
  ${row.summary ? `<p style="margin:0 0 6px">${escapeHtml(row.summary)}</p>` : ""}
  <details>
    <summary>Read the release</summary>
    <div class="body">${escapeHtml(row.body || "")}</div>
  </details>
  ${image}
  ${row.status === "published" ? `<p class="meta"><a href="/release/${escapeHtml(`${slugify(row.title) || "release"}-${String(row.id).slice(0, 6)}`)}" target="_blank" rel="noopener">Open on the site</a> <span>live once the next build finishes</span></p>` : ""}
  <div class="actions">${statusButtons(row)}</div>
</article>`;
}

function queuePage(rows) {
  const counts = STATUSES.map((s) => {
    const n = rows.filter((r) => r.status === s).length;
    return `${STATUS_LABEL[s]} ${n}`;
  }).join(" · ");
  const list = rows.length
    ? rows.map(submissionCard).join("\n")
    : `<div class="empty">No submissions yet. Everything sent through the site's form lands here.</div>`;
  return adminPage("PR Submissions", `<header>
  <h1>PR Submissions</h1>
  <form class="logout" method="post" action="/admin/logout"><button class="small ghost" type="submit" style="color:#f6f2ea;border-color:#f6f2ea">Sign out</button></form>
  <span class="counts">${escapeHtml(counts)}</span>
</header>
<main>${list}</main>`);
}

async function handleAdmin(request, env, url, ctx) {
  if (!env.ADMIN_TOKEN) {
    return htmlResponse(adminPage("Not configured", `<main><div class="empty">Admin access is not set up on this Worker.</div></main>`), 500);
  }
  if (!env.DB) {
    return htmlResponse(adminPage("Not configured", `<main><div class="empty">The submissions database is not attached to this Worker.</div></main>`), 500);
  }

  if (request.method === "POST" && url.pathname === "/admin/login") {
    const form = new URLSearchParams(await request.text());
    const provided = String(form.get("key") || "");
    const ok = safeEqual(await sha256Hex(provided), await sha256Hex(env.ADMIN_TOKEN));
    if (!ok) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return htmlResponse(adminPage("Sign in", loginForm("That password was not right.")), 401);
    }
    return new Response(null, {
      status: 303,
      headers: {
        Location: "/admin",
        "Set-Cookie": `${COOKIE_NAME}=${await sessionValue(env)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
        "Cache-Control": "no-store"
      }
    });
  }

  if (request.method === "POST" && url.pathname === "/admin/logout") {
    return new Response(null, {
      status: 303,
      headers: {
        Location: "/admin",
        "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
        "Cache-Control": "no-store"
      }
    });
  }

  if (!(await isAdmin(request, env))) {
    if (url.pathname.startsWith("/admin/image/")) return new Response("Not found", { status: 404 });
    return htmlResponse(adminPage("Sign in", loginForm("")), 200);
  }

  if (request.method === "POST" && url.pathname === "/admin/status") {
    const form = new URLSearchParams(await request.text());
    const id = String(form.get("id") || "");
    const status = String(form.get("status") || "");
    if (id && STATUSES.includes(status)) {
      if (status === "published") {
        await env.DB.prepare(
          "UPDATE submissions SET status = ?1, published_at = COALESCE(published_at, ?2) WHERE id = ?3"
        ).bind(status, new Date().toISOString(), id).run();
        const rebuild = dispatchRebuild(env);
        if (ctx && ctx.waitUntil) ctx.waitUntil(rebuild);
      } else {
        await env.DB.prepare("UPDATE submissions SET status = ?1 WHERE id = ?2").bind(status, id).run();
      }
    }
    return new Response(null, { status: 303, headers: { Location: `/admin#s-${id}`, "Cache-Control": "no-store" } });
  }

  if (request.method === "GET" && url.pathname.startsWith("/admin/image/")) {
    const id = url.pathname.split("/").pop();
    const row = await env.DB.prepare("SELECT name, type, data FROM images WHERE submission_id = ?1 AND kind = 'lead'").bind(id).first();
    if (!row || !row.data) return new Response("Not found", { status: 404 });
    const bytes = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
    return new Response(bytes, {
      headers: {
        "Content-Type": row.type || "application/octet-stream",
        "Cache-Control": "private, max-age=600",
        "Content-Disposition": `inline; filename="${String(row.name || "image").replace(/["\\]/g, "")}"`
      }
    });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }

  const rows = await env.DB.prepare("SELECT * FROM submissions ORDER BY created_at DESC LIMIT 100").all();
  return htmlResponse(queuePage((rows && rows.results) || []));
}

/* ------------------------------------------------------------------ *
 * Router
 * ------------------------------------------------------------------ */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === "/health") {
      return json({
        ok: true,
        storage: env.DB ? "d1" : "none",
        notion: Boolean(env.NOTION_TOKEN && env.NOTION_DATABASE_ID),
        admin: Boolean(env.ADMIN_TOKEN),
        turnstile: Boolean(env.TURNSTILE_SECRET),
        rebuild: Boolean(env.REBUILD_TOKEN)
      });
    }

    // The site's build reads this: only rows the desk has approved, and never a
    // contact address or an IP hash.
    if (url.pathname === "/published.json") {
      if (!env.DB) return json({ ok: false, releases: [] });
      const rows = await env.DB.prepare(
        "SELECT * FROM submissions WHERE status = 'published' ORDER BY COALESCE(published_at, created_at) DESC LIMIT 500"
      ).all();
      const site = `${url.protocol}//${url.host}`;
      const releases = ((rows && rows.results) || []).map((row) => publicRelease(row, site));
      return new Response(JSON.stringify({ ok: true, count: releases.length, releases }), {
        headers: {
          ...CORS,
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex"
        }
      });
    }

    // Lead image for an approved release, so the published page has its picture.
    if (url.pathname.startsWith("/release-image/")) {
      if (!env.DB) return new Response("Not found", { status: 404 });
      const id = url.pathname.split("/").pop();
      const row = await env.DB.prepare(
        "SELECT name, type, data FROM images WHERE submission_id = ?1 AND kind = 'lead'"
      ).bind(id).first();
      if (!row || !row.data) return new Response("Not found", { status: 404 });
      const approved = await env.DB.prepare("SELECT status FROM submissions WHERE id = ?1").bind(id).first();
      if (!approved || approved.status !== "published") return new Response("Not found", { status: 404 });
      const bytes = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
      return new Response(bytes, {
        headers: {
          "Content-Type": row.type || "application/octet-stream",
          "Cache-Control": "public, max-age=3600"
        }
      });
    }

    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
      return handleAdmin(request, env, url, ctx);
    }

    if (request.method !== "POST") {
      return json({ ok: false, error: "Send a POST request." }, 405);
    }

    return handleSubmission(request, env);
  }
};
