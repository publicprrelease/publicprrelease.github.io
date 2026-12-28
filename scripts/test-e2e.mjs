import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SEED_PATH = path.join(ROOT_DIR, "seed", "sample-releases.json");

function runBuildAsync(rootDir, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", ["scripts/build.mjs"], {
      cwd: rootDir,
      env: { ...process.env, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ status: code, stdout, stderr }));
  });
}

class MiniCDP {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = Buffer.alloc(0);
    this.socket = null;
    this.errors = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      const port = Number(this.wsUrl.port || 80);
      const host = this.wsUrl.hostname;
      const key = crypto.randomBytes(16).toString("base64");
      const sock = net.createConnection({ host, port }, () => {
        sock.write(
          `GET ${this.wsUrl.pathname}${this.wsUrl.search} HTTP/1.1\r\n` +
            `Host: ${host}:${port}\r\n` +
            `Upgrade: websocket\r\n` +
            `Connection: Upgrade\r\n` +
            `Sec-WebSocket-Key: ${key}\r\n` +
            `Sec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      this.socket = sock;
      let upgraded = false;

      sock.on("error", reject);
      sock.on("data", (chunk) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!upgraded) {
          const idx = this.buffer.indexOf("\r\n\r\n");
          if (idx === -1) return;
          const headers = this.buffer.subarray(0, idx).toString("utf8");
          if (!headers.includes("101")) {
            reject(new Error("WebSocket upgrade failed: " + headers));
            return;
          }
          upgraded = true;
          this.buffer = this.buffer.subarray(idx + 4);
          resolve();
        }
        this.drainFrames();
      });
    });
  }

  drainFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      if (this.buffer.length < offset + len) return;
      const payload = this.buffer.subarray(offset, offset + len);
      this.buffer = this.buffer.subarray(offset + len);

      if (opcode === 0x8) {
        this.socket.end();
        return;
      }
      if (opcode === 0x9) {
        this.sendRawFrame(0x0a, payload);
        continue;
      }
      if (opcode === 0x1 || opcode === 0x0) {
        const msg = JSON.parse(payload.toString("utf8"));
        if (msg.method === "Runtime.exceptionThrown") {
          const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "Runtime exception";
          this.errors.push(desc);
        }
        if (msg.method === "Log.entryAdded" && msg.params?.entry?.level === "error") {
          const txt = msg.params.entry.text || "";
          if (!txt.includes("fonts.googleapis.com") && !txt.includes("fonts.gstatic.com")) {
            this.errors.push(txt);
          }
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      }
    }
  }

  sendRawFrame(opcode, payloadBuf) {
    const mask = crypto.randomBytes(4);
    const len = payloadBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, masked]));
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const body = Buffer.from(JSON.stringify({ id, method, params }), "utf8");
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.sendRawFrame(0x1, body);
    });
  }

  async evalJs(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error("Browser JS error: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    if (this.socket) this.socket.destroy();
  }
}

function createMockSupabase() {
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, "utf8"));
  const db = {
    submissions: [],
    releases: seed.releases.map((r) => ({ ...r })),
    promotions: seed.promotions.map((p) => ({ ...p })),
    storage: new Map()
  };
  const ADMIN_EMAIL = "editor@publicprrelease.github.io";
  const ADMIN_PASS = "test-admin-pass-123";
  const ADMIN_TOKEN = "mock-admin-jwt-token";
  const ANON_KEY = "mock-anon-key";

  function promoteSubmission(sub) {
    if (sub.release_id) {
      const idx = db.releases.findIndex((r) => r.id === sub.release_id);
      if (idx !== -1) {
        db.releases[idx] = { ...db.releases[idx], ...sub, id: sub.release_id, status: "approved", is_demo: false };
      }
      return sub.release_id;
    }
    const relId = crypto.randomUUID();
    db.releases.push({
      id: relId,
      slug: sub.slug || sub.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title: sub.title,
      summary: sub.summary,
      body: sub.body,
      category: sub.category,
      tags: sub.tags || [],
      company: sub.company,
      company_slug: sub.company.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      company_about: sub.company_about || null,
      logo_url: sub.logo_url || null,
      website: sub.website || null,
      dateline: sub.dateline || null,
      contact_name: sub.contact_name || null,
      contact_email: sub.contact_email,
      image_url: sub.image_url || null,
      status: "approved",
      is_featured: false,
      is_demo: false,
      allow_dofollow: false,
      promo_id: null,
      reviewed_by: "Editor",
      submitted_at: sub.submitted_at,
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });
    sub.release_id = relId;
    return relId;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }

    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks);
    const isAdmin = (req.headers.authorization || "") === `Bearer ${ADMIN_TOKEN}`;

    if (url.pathname === "/auth/v1/token") {
      const body = JSON.parse(rawBody.toString("utf8") || "{}");
      if (body.email === ADMIN_EMAIL && body.password === ADMIN_PASS) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: ADMIN_TOKEN, refresh_token: "r", expires_in: 3600, user: { id: "u1", email: ADMIN_EMAIL } }));
        return;
      }
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error_description: "Invalid credentials" }));
      return;
    }

    if (url.pathname === "/auth/v1/logout") { res.writeHead(204); res.end(); return; }

    if (url.pathname === "/functions/v1/submit-release" && req.method === "POST") {
      const body = JSON.parse(rawBody.toString("utf8") || "{}");
      if (!body.turnstileToken) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Missing turnstile token" }));
        return;
      }
      const slug = body.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-ef";
      db.submissions.push({
        id: crypto.randomUUID(),
        slug,
        title: body.title,
        summary: body.summary,
        body: body.body,
        category: body.category,
        tags: body.tags || [],
        company: body.company,
        company_about: body.company_about || null,
        website: body.website || null,
        dateline: body.dateline || null,
        contact_name: body.contact_name || null,
        contact_email: body.contact_email,
        logo_url: body.logo_url || null,
        image_url: body.image_url || null,
        status: "pending",
        release_id: null,
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, status: "pending", slug }));
      return;
    }

    if (url.pathname.startsWith("/storage/v1/object/public/")) {
      const key = url.pathname.replace("/storage/v1/object/public/", "");
      const obj = db.storage.get(key);
      if (!obj) { res.writeHead(404); res.end("Not found"); return; }
      res.writeHead(200, { "Content-Type": obj.type });
      res.end(obj.data);
      return;
    }

    if (url.pathname.startsWith("/storage/v1/object/")) {
      const key = url.pathname.replace("/storage/v1/object/", "");
      db.storage.set(key, { type: req.headers["content-type"] || "application/octet-stream", data: rawBody });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ Key: key }));
      return;
    }

    if (url.pathname === "/rest/v1/submissions") {
      if (req.method === "POST") {
        const body = JSON.parse(rawBody.toString("utf8"));
        if (body.status !== "pending") {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "RLS policy violation" }));
          return;
        }
        const row = { id: crypto.randomUUID(), release_id: null, submitted_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...body };
        db.submissions.push(row);
        res.writeHead(201);
        res.end("");
        return;
      }
      if (!isAdmin) { res.writeHead(403); res.end(); return; }
      if (req.method === "GET") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify([...db.submissions].sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at))));
        return;
      }
      if (req.method === "PATCH") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const patch = JSON.parse(rawBody.toString("utf8"));
        const idx = db.submissions.findIndex((s) => s.id === id);
        if (idx === -1) { res.writeHead(404); res.end(); return; }
        db.submissions[idx] = { ...db.submissions[idx], ...patch, updated_at: new Date().toISOString() };
        if (db.submissions[idx].status === "approved") {
          promoteSubmission(db.submissions[idx]);
        }
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "DELETE") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        db.submissions = db.submissions.filter((s) => s.id !== id);
        res.writeHead(204);
        res.end();
        return;
      }
    }

    if (url.pathname === "/rest/v1/releases") {
      if (req.method === "GET") {
        let rows = [...db.releases];
        if (!isAdmin) rows = rows.filter((r) => r.status === "approved");
        const st = url.searchParams.get("status");
        if (st && st.startsWith("eq.")) rows = rows.filter((r) => r.status === st.slice(3));
        const sl = url.searchParams.get("slug");
        if (sl && sl.startsWith("eq.")) rows = rows.filter((r) => r.slug === sl.slice(3));
        rows.sort((a, b) => new Date(b.published_at || b.submitted_at) - new Date(a.published_at || a.submitted_at));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rows));
        return;
      }
      if (!isAdmin) { res.writeHead(403); res.end(); return; }
      if (req.method === "PATCH") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const patch = JSON.parse(rawBody.toString("utf8"));
        const idx = db.releases.findIndex((r) => r.id === id);
        if (idx === -1) { res.writeHead(404); res.end(); return; }
        db.releases[idx] = { ...db.releases[idx], ...patch, updated_at: new Date().toISOString() };
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "DELETE") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        db.releases = db.releases.filter((r) => r.id !== id);
        res.writeHead(204);
        res.end();
        return;
      }
    }

    if (url.pathname === "/rest/v1/promotions") {
      if (req.method === "GET") {
        let rows = [...db.promotions];
        if (!isAdmin) rows = rows.filter((p) => p.is_active);
        if (url.searchParams.get("is_active") === "eq.true") rows = rows.filter((p) => p.is_active);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rows));
        return;
      }
      if (!isAdmin) { res.writeHead(403); res.end(); return; }
      if (req.method === "POST") {
        const body = JSON.parse(rawBody.toString("utf8"));
        db.promotions.unshift({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...body });
        res.writeHead(201);
        res.end();
        return;
      }
      if (req.method === "PATCH") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const patch = JSON.parse(rawBody.toString("utf8"));
        const idx = db.promotions.findIndex((p) => p.id === id);
        if (idx !== -1) db.promotions[idx] = { ...db.promotions[idx], ...patch };
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "DELETE") {
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        db.promotions = db.promotions.filter((p) => p.id !== id);
        res.writeHead(204);
        res.end();
        return;
      }
    }

    res.writeHead(404);
    res.end("Not found");
  });

  return { server, db, ADMIN_EMAIL, ADMIN_PASS, ANON_KEY };
}

function startStaticServer() {
  const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8"
  };

  return http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    let filePath = path.join(DIST_DIR, urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, "index.html");
    else if (!fs.existsSync(filePath) && !path.extname(filePath)) {
      const idx = path.join(filePath, "index.html");
      if (fs.existsSync(idx)) filePath = idx;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
}

function verifyAllDistLinksAndSeo() {
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : path.join(d, e.name)
    );
  const files = walk(DIST_DIR);
  const htmlFiles = files.filter((f) => f.endsWith(".html"));
  assert.ok(fs.existsSync(path.join(DIST_DIR, ".nojekyll")), "Missing .nojekyll in dist");
  assert.ok(fs.existsSync(path.join(DIST_DIR, "404.html")), "Missing custom 404.html in dist");
  assert.ok(!fs.existsSync(path.join(DIST_DIR, "SETUP.md")), "SETUP.md must not exist in dist");
  assert.ok(!fs.existsSync(path.join(DIST_DIR, "supabase")), "supabase/ must not exist in dist");

  const titles = new Set();
  for (const f of htmlFiles) {
    const html = fs.readFileSync(f, "utf8");
    assert.ok(!html.includes(".example.com"), `Found .example.com in ${f}`);
    assert.match(
      html,
      /<meta name="google-site-verification" content="x469HGYH0maGoUWySs-qgFJQGLs2KQGLfHH9CIrPKCc" \/>/,
      `Missing Google Search Console verification tag in ${f}`
    );
    const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
    assert.equal(h1Count, 1, `Expected 1 <h1> in ${f}, got ${h1Count}`);
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    assert.ok(titleMatch, `Missing <title> in ${f}`);
    assert.ok(!titles.has(titleMatch[1]), `Duplicate <title> "${titleMatch[1]}" in ${f}`);
    titles.add(titleMatch[1]);
    assert.match(html, /<meta name="description" content="[^"]+"/i);
    assert.match(html, /<link rel="canonical" href="https:\/\/publicprrelease\.github\.io\//i);
    assert.match(html, /"@type":"BreadcrumbList"/, `Missing BreadcrumbList JSON-LD in ${f}`);

    // Every <img> must have non-empty alt text
    const imgs = [...html.matchAll(/<img\b([^>]*)>/gi)];
    for (const im of imgs) {
      assert.match(im[1], /\balt="[^"]+"/i, `Image missing descriptive alt text in ${f}`);
    }

    // Check internal links & local images resolve in dist/
    const attrMatches = [...html.matchAll(/\b(?:href|src)="(\/[^"#?]*)/g)];
    for (const m of attrMatches) {
      const p = m[1];
      if (p === "/") continue;
      const decoded = decodeURIComponent(p);
      const target = path.join(DIST_DIR, decoded);
      const exists =
        fs.existsSync(target) &&
        (!fs.statSync(target).isDirectory() || fs.existsSync(path.join(target, "index.html")));
      assert.ok(exists, `Broken internal asset/link "${p}" found in ${f}`);
    }
  }

  // Verify robots.txt: one wildcard block that allows the site and closes the
  // admin screen, plus both sitemaps. Naming a crawler with only "Allow: /"
  // would stop the wildcard's Disallow applying to it, so nothing is named.
  const robots = fs.readFileSync(path.join(DIST_DIR, "robots.txt"), "utf8");
  assert.ok(!robots.includes("Disallow: /release/"), "robots.txt must not disallow /release/ or /releases/");
  assert.match(robots, /^User-agent: \*$/m, "robots.txt needs the wildcard block");
  assert.match(robots, /^Allow: \/$/m, "robots.txt must allow the site");
  assert.match(robots, /^Disallow: \/admin\/$/m, "robots.txt must close /admin/");
  assert.match(robots, /^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m, "robots.txt needs the sitemap line");
  assert.match(robots, /^Sitemap: https?:\/\/\S+\/news-sitemap\.xml$/m, "robots.txt needs the news sitemap line");

  // A section page is indexable once it carries a story, and the sitemap lists
  // exactly what is indexable, so a listed page must never be noindex.
  const techCatHtml = fs.readFileSync(path.join(DIST_DIR, "category/technology/index.html"), "utf8");
  assert.match(techCatHtml, /<meta name="robots" content="index, follow">/);
  const sitemap = fs.readFileSync(path.join(DIST_DIR, "sitemap.xml"), "utf8");
  assert.ok(sitemap.includes("/category/technology/"), "An indexable section must be in the sitemap");
  assert.ok(!sitemap.includes("/category/business/"), "Empty category must be excluded from sitemap");
  assert.match(sitemap, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);

  // Verify 3 traffic guide pages + FAQPage schema
  for (const g of [
    "how-to-write-a-press-release/index.html",
    "real-estate-press-release/index.html",
    "free-vs-paid-press-release-distribution/index.html"
  ]) {
    const gHtml = fs.readFileSync(path.join(DIST_DIR, g), "utf8");
    assert.match(gHtml, /"@type":"FAQPage"/, `Missing FAQPage schema in ${g}`);
  }

  return htmlFiles.length;
}

async function run() {
  const mock = createMockSupabase();
  await new Promise((resolve) => mock.server.listen(0, "127.0.0.1", resolve));
  const supaUrl = `http://127.0.0.1:${mock.server.address().port}`;

  const staticSrv = startStaticServer();
  await new Promise((resolve) => staticSrv.listen(0, "127.0.0.1", resolve));
  const siteUrl = `http://127.0.0.1:${staticSrv.address().port}`;

  const chromeUserData = fs.mkdtempSync("/tmp/ppr-chrome-");
  let chromeProc = null;
  let cdp = null;

  try {
    console.log("1. Building static site and verifying GSC tag, SEO, robots.txt, sitemap, 404, guides...");
    const b1 = await runBuildAsync(ROOT_DIR, { SUPABASE_URL: supaUrl, SUPABASE_ANON_KEY: mock.ANON_KEY });
    assert.equal(b1.status, 0, b1.stderr || b1.stdout);
    const pageCount = verifyAllDistLinksAndSeo();
    console.log(`   Verified ${pageCount} HTML pages, zero broken links, all SEO/GSC/FAQPage rules passed.`);

    console.log("2. Launching headless Chrome (360px mobile & 1280px desktop)...");
    chromeProc = spawn(
      "/usr/bin/google-chrome",
      ["--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${chromeUserData}`, "about:blank"],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    const wsBase = await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("Chrome timeout")), 10000);
      const onData = (chunk) => {
        const m = chunk.toString("utf8").match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) { clearTimeout(t); resolve(m[1]); }
      };
      chromeProc.stderr.on("data", onData);
      chromeProc.stdout.on("data", onData);
    });
    const targets = await (await fetch(wsBase.replace(/^ws:/, "http:").replace(/\/devtools\/browser\/.*$/, "/json/list"))).json();
    cdp = new MiniCDP(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");

    const setViewport = async (w, h, mobile) => {
      await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    };
    const navigateAndWait = async (targetUrl) => {
      await cdp.send("Page.navigate", { url: targetUrl });
      for (let i = 0; i < 40; i++) {
        if ((await cdp.evalJs("document.readyState")) === "complete") {
          await new Promise((r) => setTimeout(r, 150));
          return;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error("Navigation timeout: " + targetUrl);
    };

    console.log("3. Testing 360px mobile viewport & hamburger menu...");
    await setViewport(360, 800, true);
    await navigateAndWait(`${siteUrl}/`);
    assert.equal(await cdp.evalJs("document.documentElement.scrollWidth > window.innerWidth"), false, "Overflow at 360px");
    await cdp.evalJs("document.getElementById('nav-toggle-btn').click()");
    assert.equal(await cdp.evalJs("document.getElementById('mobile-nav-drawer').hidden"), false);

    console.log("4. Testing 1280px 3-step submit flow (60-110 headline, 150-300 summary, logo+image upload, submissions table)...");
    await setViewport(1280, 800, false);
    await navigateAndWait(`${siteUrl}/submit/`);
    await new Promise((r) => setTimeout(r, 1100));

    // Verify 60-110 validation rejects short title (< 60 chars)
    await cdp.evalJs(`
      document.getElementById('field-title').value = 'Too short headline';
      document.getElementById('field-summary').value = 'Too short summary';
      document.getElementById('next-step-1').click();
    `);
    assert.equal(await cdp.evalJs("document.getElementById('err-title').hidden"), false);
    assert.equal(await cdp.evalJs("document.getElementById('err-summary').hidden"), false);

    // Valid 60-110 headline (72 chars) & 150-300 summary (166 chars)
    const submittedTitle = "Helios BioLabs Releases Cold-Chain Vaccine Sensor Patch for Rural Clinics";
    const submittedSummary = "Helios BioLabs today introduced a battery-free NFC thermal compliance label that verifies uninterrupted cold-chain storage across rural clinics in fourteen countries.";
    assert.ok(submittedTitle.length >= 60 && submittedTitle.length <= 110);
    assert.ok(submittedSummary.length >= 150 && submittedSummary.length <= 300);

    await cdp.evalJs(`
      const t = document.getElementById('field-title');
      t.value = ${JSON.stringify(submittedTitle)};
      t.dispatchEvent(new Event('input'));
      const s = document.getElementById('field-summary');
      s.value = ${JSON.stringify(submittedSummary)};
      s.dispatchEvent(new Event('input'));
      document.getElementById('field-category').value = 'Health';
      document.getElementById('field-dateline').value = 'BOSTON, MA';
      document.getElementById('field-tags').value = 'Cold Chain, Biotech';
      document.getElementById('next-step-1').click();
    `);
    assert.equal(await cdp.evalJs("document.getElementById('wizard-step-2').hidden"), false);

    await cdp.evalJs(`
      document.getElementById('rte-body').innerHTML = '<p><strong>BOSTON, MA</strong> — Helios BioLabs unveiled ThermoPatch NFC, a battery-free thermal compliance label designed for regional vaccine distribution.</p><p>Field trials across 180 clinics demonstrated 99.4 percent audit accuracy. Read specifications at <a href="https://heliosbio.org/specs">the Helios specs portal</a>.</p><p>Shipments begin in January 2027.</p>';
      const dt1 = new DataTransfer();
      dt1.items.add(new File([new Blob([new Uint8Array([137,80,78,71,13,10,26,10])], { type: 'image/png' })], 'helios.png', { type: 'image/png' }));
      document.getElementById('field-image').files = dt1.files;
      document.getElementById('field-image').dispatchEvent(new Event('change'));
      const dt2 = new DataTransfer();
      dt2.items.add(new File([new Blob([new Uint8Array([137,80,78,71,13,10,26,10])], { type: 'image/png' })], 'helios-logo.png', { type: 'image/png' }));
      document.getElementById('field-logo').files = dt2.files;
      document.getElementById('field-logo').dispatchEvent(new Event('change'));
      document.getElementById('next-step-2').click();
    `);
    assert.equal(await cdp.evalJs("document.getElementById('wizard-step-3').hidden"), false);

    await cdp.evalJs(`
      document.getElementById('field-company').value = 'Helios BioLabs';
      document.getElementById('field-company-about').value = 'Helios BioLabs builds passive cold-chain monitoring labels for public health logistics.';
      document.getElementById('field-website').value = 'https://heliosbio.org/';
      document.getElementById('field-contact-name').value = 'Dr. Samira Patel';
      document.getElementById('field-contact-email').value = 'press@heliosbio.org';
      document.getElementById('press-submit-form').requestSubmit();
    `);
    for (let i = 0; i < 30; i++) {
      if ((await cdp.evalJs("document.getElementById('submit-success-screen').hidden")) === false) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(
      await cdp.evalJs("document.querySelector('#submit-success-screen h2').textContent"),
      "Submitted for review. We usually approve within 24 hours."
    );

    const pendingSub = mock.db.submissions.find((s) => s.title === submittedTitle);
    assert.ok(pendingSub && pendingSub.status === "pending", "Submission should land in submissions table as pending");

    console.log("5. Testing Admin login, pending submission preview, approval -> releases sync, dofollow toggle...");
    await navigateAndWait(`${siteUrl}/admin/`);
    await cdp.evalJs(`
      document.getElementById('login-email').value = ${JSON.stringify(mock.ADMIN_EMAIL)};
      document.getElementById('login-password').value = ${JSON.stringify(mock.ADMIN_PASS)};
      document.getElementById('admin-login-form').requestSubmit();
    `);
    for (let i = 0; i < 30; i++) {
      if ((await cdp.evalJs("document.getElementById('admin-dashboard-section').hidden")) === false) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    await cdp.evalJs(`document.querySelector('button[data-act="approve"][data-id="${pendingSub.id}"]').click()`);
    await new Promise((r) => setTimeout(r, 250));

    const approvedRelease = mock.db.releases.find((r) => r.title === submittedTitle);
    assert.ok(approvedRelease && approvedRelease.status === "approved", "Approved submission must sync to releases table");

    // Switch to Approved tab and toggle dofollow
    await cdp.evalJs("document.querySelector('[data-admin-tab=\"approved\"]').click()");
    await new Promise((r) => setTimeout(r, 100));
    await cdp.evalJs(`document.querySelector('button[data-act="toggle-dofollow"][data-id="${approvedRelease.id}"]').click()`);
    await new Promise((r) => setTimeout(r, 200));

    console.log("6. Rebuilding static HTML and verifying published release, trust bar, newswire, and sitemap...");
    const b2 = await runBuildAsync(ROOT_DIR, { SUPABASE_URL: supaUrl, SUPABASE_ANON_KEY: mock.ANON_KEY });
    assert.equal(b2.status, 0, b2.stderr || b2.stdout);
    verifyAllDistLinksAndSeo();

    const relHtml = fs.readFileSync(path.join(DIST_DIR, "releases", approvedRelease.slug, "index.html"), "utf8");
    assert.match(relHtml, /Reviewed by <strong>/);
    assert.match(relHtml, /Editorial Policy/);
    assert.match(relHtml, /About Helios BioLabs/);
    assert.match(relHtml, /href="https:\/\/heliosbio\.org\/" target="_blank" rel="noopener"/);
    assert.match(relHtml, /href="https:\/\/heliosbio\.org\/specs" target="_blank" rel="nofollow noopener"/);

    const newswireHtml = fs.readFileSync(path.join(DIST_DIR, "newswire/index.html"), "utf8");
    assert.match(newswireHtml, /Helios BioLabs Releases Cold-Chain Vaccine Sensor Patch/);

    const sitemap2 = fs.readFileSync(path.join(DIST_DIR, "sitemap.xml"), "utf8");
    assert.match(sitemap2, new RegExp(approvedRelease.slug));

    assert.equal(cdp.errors.length, 0, "Unexpected browser console errors: " + JSON.stringify(cdp.errors));
    console.log("ALL END-TO-END CHECKS PASSED WITH ZERO CONSOLE ERRORS!");
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 2000);
        chromeProc.once("exit", () => { clearTimeout(timer); resolve(); });
        chromeProc.kill("SIGTERM");
      });
    }
    mock.server.closeAllConnections?.();
    mock.server.close();
    staticSrv.closeAllConnections?.();
    staticSrv.close();
    try { fs.rmSync(chromeUserData, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (_err) {}
    await runBuildAsync(ROOT_DIR);
  }
}

run().catch((err) => {
  console.error("E2E test failed:", err);
  process.exit(1);
});
