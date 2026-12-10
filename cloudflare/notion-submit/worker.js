// Public PR Release: turns the site's submission form into a Notion page.
//
// The browser can never hold a Notion token, so this Worker is the one piece of
// server-side code in the chain. It holds two secrets (NOTION_TOKEN,
// NOTION_DATABASE_ID) and does three things:
//   1. accepts the form POST (CORS handled here),
//   2. uploads the optional lead image and logo to Notion,
//   3. creates a page in your database with every field a reader can work from.
//
// Deploy notes and the Notion setup steps are in README.md next to this file.

const NOTION_VERSION = "2022-06-28";
const NOTION = "https://api.notion.com/v1";
const MAX_BODY_BLOCKS = 400;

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

// The database's title property can be called anything, so read the schema and
// find it instead of hard-coding "Name". Everything else goes into the page body,
// which means any database works without matching property names.
async function findTitleProperty(env) {
  const db = await notion(env, `/databases/${env.NOTION_DATABASE_ID}`);
  const props = (db && db.properties) || {};
  for (const [name, prop] of Object.entries(props)) {
    if (prop && prop.type === "title") return name;
  }
  throw new Error("That Notion database has no title property.");
}

function richText(content) {
  return [{ type: "text", text: { content: String(content).slice(0, 1900) } }];
}

function paragraph(text) {
  return {
    object: "block",
    type: "paragraph",
    paragraph: { rich_text: richText(text) }
  };
}

function heading(text) {
  return {
    object: "block",
    type: "heading_3",
    heading_3: { rich_text: richText(text) }
  };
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

function decodeEntities(text) {
  return String(text)
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// The form sends sanitized HTML. Notion wants blocks, so headings and paragraphs
// are mapped and everything else is reduced to its text.
function htmlToBlocks(html) {
  const blocks = [];
  const cleaned = String(html || "")
    .replace(/\r/g, "")
    .replace(/<(br|BR)\s*\/?>/g, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<h2[^>]*>/gi, "\n## ")
    .replace(/<h3[^>]*>/gi, "\n### ")
    .replace(/<\/(h2|h3|li|ul|ol|blockquote|div)>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  const text = decodeEntities(cleaned);

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("## ")) blocks.push(heading(line.slice(3)));
    else if (line.startsWith("### ")) blocks.push(heading(line.slice(4)));
    else blocks.push(paragraph(line.startsWith("- ") ? `• ${line.slice(2)}` : line));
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
    image: {
      type: "file_upload",
      file_upload: { id: uploadId },
      caption: richText(caption)
    }
  };
}

function validate(payload) {
  const missing = [];
  if (!String(payload.title || "").trim()) missing.push("headline");
  if (!String(payload.company || "").trim()) missing.push("company");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(payload.contact_email || "").trim())) missing.push("contact email");
  return missing;
}

async function createSubmission(env, payload) {
  const titleProperty = await findTitleProperty(env);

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

  let imageWarning = "";
  try {
    const leadId = await uploadFile(env, payload.image);
    if (leadId) blocks.unshift(imageBlock(leadId, payload.image.caption || "Lead image"));
  } catch (err) {
    imageWarning = `Lead image was not attached: ${err.message}`;
  }
  try {
    const logoId = await uploadFile(env, payload.logo);
    if (logoId) blocks.push(imageBlock(logoId, "Issuer logo"));
  } catch (err) {
    imageWarning = `${imageWarning} Logo was not attached: ${err.message}`.trim();
  }

  const firstChunk = blocks.slice(0, 100);
  const page = await notion(env, "/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: { database_id: env.NOTION_DATABASE_ID },
      properties: {
        [titleProperty]: { title: richText(payload.title) }
      },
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

  return { page, imageWarning };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === "/health") {
      return json({
        ok: true,
        notion_configured: Boolean(env.NOTION_TOKEN && env.NOTION_DATABASE_ID)
      });
    }

    if (request.method !== "POST") {
      return json({ ok: false, error: "Send a POST request." }, 405);
    }

    if (!env.NOTION_TOKEN || !env.NOTION_DATABASE_ID) {
      return json({ ok: false, error: "This endpoint is missing its Notion settings." }, 500);
    }

    let payload;
    try {
      payload = await request.json();
    } catch (_err) {
      return json({ ok: false, error: "The submission was not valid JSON." }, 400);
    }

    // Honeypot: real people never fill a field they cannot see.
    if (payload.fax_number) return json({ ok: true, skipped: "spam" });

    const missing = validate(payload);
    if (missing.length) {
      return json({ ok: false, error: `Missing ${missing.join(", ")}.` }, 400);
    }

    try {
      const { page, imageWarning } = await createSubmission(env, payload);
      return json({
        ok: true,
        page_id: page && page.id,
        page_url: page && page.url,
        warning: imageWarning || undefined
      });
    } catch (err) {
      return json({ ok: false, error: err.message || "Notion rejected the submission." }, 502);
    }
  }
};
