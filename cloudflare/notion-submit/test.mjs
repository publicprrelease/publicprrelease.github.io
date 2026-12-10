// Local check for worker.js: stubs the Notion API and inspects what the Worker
// actually sends. Run with `node cloudflare/notion-submit/test.mjs`.
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert";

const here = new URL("./", import.meta.url).pathname;
const source = await readFile(join(here, "worker.js"), "utf8");
const copy = join(tmpdir(), `worker-under-test-${Date.now()}.mjs`);
await writeFile(copy, source);
const { default: worker } = await import(copy);

const env = { NOTION_TOKEN: "secret_test", NOTION_DATABASE_ID: "db-123" };

let calls = [];
let notionBehaviour = "ok";

function stubFetch() {
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    const method = init.method || "GET";
    const body = init.body && typeof init.body === "string" ? JSON.parse(init.body) : null;
    calls.push({ url, method, body, isForm: init.body instanceof FormData });

    if (url.endsWith("/v1/databases/db-123")) {
      if (notionBehaviour === "db-error") {
        return new Response(JSON.stringify({ message: "Could not find database" }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          object: "database",
          properties: {
            Headline: { type: "title" },
            Notes: { type: "rich_text" },
            Status: { type: "select" }
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.endsWith("/v1/file_uploads")) {
      return new Response(JSON.stringify({ id: "upload-1", upload_url: "https://x/y" }), { status: 200 });
    }
    if (url.includes("/v1/file_uploads/upload-1/send")) {
      return new Response(JSON.stringify({ id: "upload-1", status: "uploaded" }), { status: 200 });
    }
    if (url.endsWith("/v1/pages")) {
      if (notionBehaviour === "page-error") {
        return new Response(JSON.stringify({ message: "body failed validation" }), { status: 400 });
      }
      return new Response(
        JSON.stringify({ id: "page-1", url: "https://notion.so/page-1" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/v1/blocks/page-1/children")) {
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    throw new Error(`unexpected fetch ${method} ${url}`);
  };
}

async function post(payload) {
  return worker.fetch(
    new Request("https://worker.example/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }),
    env
  );
}

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
const good = {
  title: "Max Estate 360 closes a 40 crore Series B",
  summary: "The round was led by an existing investor.",
  body: "<p>First paragraph of the release.</p><h2>About the company</h2><p>Second paragraph.</p>",
  company: "Max Estate 360",
  website: "https://example.com",
  company_about: "A proptech firm in Pune.",
  contact_name: "Press Desk",
  contact_email: "press@example.com",
  category: "Funding",
  dateline: "PUNE, December 10, 2026",
  tags: ["funding", "proptech"],
  page_url: "https://publicprrelease.github.io/submit/",
  image: { name: "lead.png", type: "image/png", dataBase64: png, caption: "Lead image" }
};

// 1. health
stubFetch();
calls = [];
let res = await worker.fetch(new Request("https://worker.example/health"), env);
let body = await res.json();
assert.equal(res.status, 200);
assert.equal(body.notion_configured, true);
console.log("health ok:", JSON.stringify(body));

// 2. preflight
res = await worker.fetch(new Request("https://worker.example/", { method: "OPTIONS" }), env);
assert.equal(res.status, 204);
assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
console.log("preflight ok");

// 3. full submission
calls = [];
res = await post(good);
body = await res.json();
assert.equal(res.status, 200, JSON.stringify(body));
assert.equal(body.ok, true);
assert.equal(body.page_id, "page-1");

const dbCall = calls.find((c) => c.url.endsWith("/v1/databases/db-123"));
assert.ok(dbCall, "reads the database schema to find the title column");

const uploads = calls.filter((c) => c.url.endsWith("/v1/file_uploads"));
assert.equal(uploads.length, 1, "one image upload created");
assert.equal(uploads[0].body.filename, "lead.png");
assert.equal(uploads[0].body.content_type, "image/png");
const sends = calls.filter((c) => c.url.includes("/send"));
assert.equal(sends.length, 1, "image bytes posted to the upload");
assert.ok(sends[0].isForm, "upload body is multipart");

const pageCall = calls.find((c) => c.url.endsWith("/v1/pages"));
assert.ok(pageCall, "creates a page");
assert.deepEqual(Object.keys(pageCall.body.properties), ["Headline"], "uses the database's own title column");
assert.equal(pageCall.body.parent.database_id, "db-123");
assert.equal(pageCall.body.properties.Headline.title[0].text.content, good.title);
const blocks = pageCall.body.children;
assert.equal(blocks[0].type, "image", "lead image is the first block");
assert.equal(blocks[0].image.file_upload.id, "upload-1");
const text = JSON.stringify(blocks);
for (const needle of ["First paragraph of the release.", "About the company", "Max Estate 360", "press@example.com", "Funding", "PUNE, December 10, 2026", "funding, proptech"]) {
  assert.ok(text.includes(needle), `page body carries ${needle}`);
}
assert.ok(!text.includes("<p>"), "no raw html reaches Notion");
console.log("submission ok: page with", blocks.length, "blocks,", calls.length, "notion calls");

// 4. missing fields
res = await post({ title: "x" });
body = await res.json();
assert.equal(res.status, 400);
assert.ok(/company/.test(body.error) && /contact email/.test(body.error), body.error);
console.log("validation ok:", body.error);

// 5. honeypot
res = await post({ ...good, fax_number: "123" });
body = await res.json();
assert.equal(body.ok, true);
assert.equal(body.skipped, "spam");
console.log("honeypot ok");

// 6. notion rejects the page
stubFetch();
notionBehaviour = "page-error";
calls = [];
res = await post(good);
body = await res.json();
assert.equal(res.status, 502);
assert.ok(/body failed validation/.test(body.error), body.error);
console.log("notion error surfaced:", body.error);

// 7. missing secrets
res = await worker.fetch(new Request("https://worker.example/", { method: "POST", body: "{}" }), {});
body = await res.json();
assert.equal(res.status, 500);
console.log("unconfigured ok:", body.error);

// 8. long body splits into a second append call
stubFetch();
notionBehaviour = "ok";
calls = [];
const longBody = Array.from({ length: 140 }, (_, i) => `<p>Paragraph number ${i + 1} of the release.</p>`).join("");
res = await post({ ...good, image: null, logo: null, body: longBody });
body = await res.json();
assert.equal(res.status, 200);
const append = calls.filter((c) => c.url.includes("/v1/blocks/page-1/children"));
assert.ok(append.length >= 1, "overflow blocks appended in a second call");
assert.ok(append[0].body.children.length > 0);
console.log("long body ok:", append.length, "append call(s)");

console.log("\nall worker checks passed");
