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
          // Ignore optional external Google Fonts offline errors if any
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
    releases: seed.releases.map((r) => ({ ...r })),
    promotions: seed.promotions.map((p) => ({ ...p })),
    storage: new Map()
  };
  const ADMIN_EMAIL = "editor@publicprrelease.github.io";
  const ADMIN_PASS = "test-admin-pass-123";
  const ADMIN_TOKEN = "mock-admin-jwt-token";
  const ANON_KEY = "mock-anon-key";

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
      db.releases.push({
        id: crypto.randomUUID(),
        slug,
        title: body.title,
        summary: body.summary,
        body: body.body,
        category: body.category,
        tags: body.tags || [],
        company: body.company,
        company_slug: body.company.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        company_about: body.company_about || null,
        website: body.website || null,
        dateline: body.dateline || null,
        contact_name: body.contact_name || null,
        contact_email: body.contact_email,
        image_url: body.image_url || null,
        status: "pending",
        is_featured: false,
        allow_dofollow: false,
        promo_id: null,
        submitted_at: new Date().toISOString(),
        published_at: null,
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
      if (req.method === "POST") {
        const body = JSON.parse(rawBody.toString("utf8"));
        if (!isAdmin && (body.status !== "pending" || body.is_featured || body.allow_dofollow || body.promo_id)) {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "RLS policy violation" }));
          return;
        }
        const row = { id: crypto.randomUUID(), submitted_at: new Date().toISOString(), updated_at: new Date().toISOString(), published_at: null, ...body };
        db.releases.push(row);
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end("");
        return;
      }
      if (req.method === "PATCH") {
        if (!isAdmin) { res.writeHead(403); res.end(); return; }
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
        if (!isAdmin) { res.writeHead(403); res.end(); return; }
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
      if (req.method === "POST") {
        if (!isAdmin) { res.writeHead(403); res.end(); return; }
        const body = JSON.parse(rawBody.toString("utf8"));
        db.promotions.unshift({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...body });
        res.writeHead(201);
        res.end();
        return;
      }
      if (req.method === "PATCH") {
        if (!isAdmin) { res.writeHead(403); res.end(); return; }
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const patch = JSON.parse(rawBody.toString("utf8"));
        const idx = db.promotions.findIndex((p) => p.id === id);
        if (idx !== -1) db.promotions[idx] = { ...db.promotions[idx], ...patch };
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "DELETE") {
        if (!isAdmin) { res.writeHead(403); res.end(); return; }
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
  assert.ok(!fs.existsSync(path.join(DIST_DIR, "SETUP.md")), "SETUP.md must not exist in dist");
  assert.ok(!fs.existsSync(path.join(DIST_DIR, "supabase")), "supabase/ must not exist in dist");

  for (const f of htmlFiles) {
    const html = fs.readFileSync(f, "utf8");
    const h1Count = (html.match(/<h1\b[^>]*>/gi) || []).length;
    assert.equal(h1Count, 1, `Expected 1 <h1> in ${f}, got ${h1Count}`);
    assert.match(html, /<title>[^<]+<\/title>/i);
    assert.match(html, /<meta name="description" content="[^"]+"/i);
    assert.match(html, /<link rel="canonical" href="https:\/\/publicprrelease\.github\.io\//i);
    assert.match(html, /"@type":"BreadcrumbList"/, `Missing BreadcrumbList JSON-LD in ${f}`);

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
    console.log("1. Building static site and verifying SEO/links across all generated pages...");
    const b1 = await runBuildAsync(ROOT_DIR, { SUPABASE_URL: supaUrl, SUPABASE_ANON_KEY: mock.ANON_KEY });
    assert.equal(b1.status, 0, b1.stderr || b1.stdout);
    const pageCount = verifyAllDistLinksAndSeo();
    console.log(`   Verified ${pageCount} HTML pages, zero broken links, all SEO/BreadcrumbList rules passed.`);

    const homeHtml = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
    assert.match(homeHtml, /"@type":"Organization"/);
    assert.match(homeHtml, /"@type":"WebSite"/);
    assert.match(homeHtml, /"@type":"SearchAction"/);

    console.log("2. Launching headless Chrome (testing 1280px desktop & 360px mobile)...");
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

    // 3. Test 360px mobile layout + hamburger menu + no exit-intent popup on mobile
    console.log("3. Testing 360px mobile viewport (layout, hamburger menu, exit-intent disabled on mobile)...");
    await setViewport(360, 800, true);
    await navigateAndWait(`${siteUrl}/`);
    const mobileOverflow = await cdp.evalJs("document.documentElement.scrollWidth > window.innerWidth");
    assert.equal(mobileOverflow, false, "Homepage should have zero horizontal overflow at 360px");
    await cdp.evalJs("document.getElementById('nav-toggle-btn').click()");
    assert.equal(await cdp.evalJs("document.getElementById('mobile-nav-drawer').hidden"), false);

    // 4. Test 1280px desktop + 3-step Submit flow + Turnstile Edge Function verification
    console.log("4. Testing 1280px desktop 3-step submit flow (inline validation, counters, spam check, image preview)...");
    await setViewport(1280, 800, false);
    await navigateAndWait(`${siteUrl}/submit/`);
    await new Promise((r) => setTimeout(r, 1100));

    // Inline error on empty Step 1
    await cdp.evalJs("document.getElementById('next-step-1').click()");
    assert.equal(await cdp.evalJs("document.getElementById('err-title').hidden"), false);

    // Fill Step 1 with valid details and check live char counters
    const submittedTitle = "Helios BioLabs Releases Cold-Chain Vaccine Sensor Patch";
    await cdp.evalJs(`
      const t = document.getElementById('field-title');
      t.value = ${JSON.stringify(submittedTitle)};
      t.dispatchEvent(new Event('input'));
      const s = document.getElementById('field-summary');
      s.value = 'Passive NFC temperature logger verifies unbroken cold-chain storage for rural clinics across 14 countries with zero batteries required.';
      s.dispatchEvent(new Event('input'));
      document.getElementById('field-category').value = 'Health';
      document.getElementById('field-dateline').value = 'BOSTON, MA';
      document.getElementById('field-tags').value = 'Cold Chain, Biotech';
    `);
    const titleCounterTxt = await cdp.evalJs("document.getElementById('counter-title').textContent");
    assert.match(titleCounterTxt, new RegExp(submittedTitle.length + " chars"));
    await cdp.evalJs("document.getElementById('next-step-1').click()");
    assert.equal(await cdp.evalJs("document.getElementById('wizard-step-2').hidden"), false);

    // Fill Step 2 (Rich text + image preview)
    await cdp.evalJs(`
      document.getElementById('rte-body').innerHTML = '<p><strong>BOSTON, MA</strong> — Helios BioLabs today unveiled ThermoPatch NFC, a battery-free thermal compliance label designed for regional vaccine distribution.</p><p>Field trials across 180 clinics demonstrated 99.4 percent audit accuracy while eliminating single-use lithium cells. See <a href="https://docs.heliosbio.example.com/specs">technical docs</a>.</p><p>Deployments begin Q1 2027.</p>';
      const dt = new DataTransfer();
      const blob = new Blob([new Uint8Array([137,80,78,71,13,10,26,10])], { type: 'image/png' });
      dt.items.add(new File([blob], 'helios.png', { type: 'image/png' }));
      const fi = document.getElementById('field-image');
      fi.files = dt.files;
      fi.dispatchEvent(new Event('change'));
    `);
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(await cdp.evalJs("document.querySelector('#image-preview-wrap img') !== null"), "Image preview should render");
    await cdp.evalJs("document.getElementById('next-step-2').click()");
    assert.equal(await cdp.evalJs("document.getElementById('wizard-step-3').hidden"), false);

    // Fill Step 3 & submit
    await cdp.evalJs(`
      document.getElementById('field-company').value = 'Helios BioLabs';
      document.getElementById('field-company-about').value = 'Helios BioLabs manufactures passive cold-chain telemetry labels for global public health supply chains.';
      document.getElementById('field-website').value = 'https://heliosbio.example.com/';
      document.getElementById('field-contact-name').value = 'Dr. Samira Patel';
      document.getElementById('field-contact-email').value = 'press@heliosbio.example.com';
      document.getElementById('press-submit-form').requestSubmit();
    `);
    for (let i = 0; i < 30; i++) {
      if ((await cdp.evalJs("document.getElementById('submit-success-screen').hidden")) === false) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const successHeading = await cdp.evalJs("document.querySelector('#submit-success-screen h2').textContent");
    assert.equal(successHeading, "Submitted for review. We usually approve within 24 hours.");

    // Also test Turnstile Edge Function verification endpoint directly
    const efRes = await fetch(`${supaUrl}/functions/v1/submit-release`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Turnstile Edge Verified Release Title",
        summary: "Summary verifying the Cloudflare Turnstile Edge Function submission path works end to end.",
        body: "<p>Paragraph one with sufficient text length for Turnstile endpoint validation.</p><p>Paragraph two confirming pending insertion.</p>",
        category: "Business",
        company: "Turnstile Verified Co",
        contact_email: "media@turnstile.example.com",
        turnstileToken: "mock-cf-token"
      })
    });
    assert.equal(efRes.status, 201);

    const pendingRow = mock.db.releases.find((r) => r.title === submittedTitle);
    assert.ok(pendingRow && pendingRow.status === "pending");

    // 5. Admin Flow: 4 tabs, Preview modal, Promos (homepage_banner, in_article pinned to Health, exit_intent), Edit, Dofollow, Approve
    console.log("5. Testing Admin 4 tabs, Preview modal, Promo placements/pinning, Dofollow toggle, and Approval...");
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

    // Preview pending release
    await cdp.evalJs(`document.querySelector('button[data-act="preview"][data-id="${pendingRow.id}"]').click()`);
    assert.equal(await cdp.evalJs("document.getElementById('release-preview-modal').hidden"), false);
    await cdp.evalJs("document.getElementById('close-preview-modal-btn').click()");

    // Create Promotions: 1) Health-pinned in_article, 2) homepage_banner, 3) exit_intent
    await cdp.evalJs("document.querySelector('[data-admin-tab=\"promotions\"]').click()");
    for (const p of [
      { title: "Ora Cold Storage Monitoring", url: "https://ora.example.com/cold", text: "Cold-chain analytics by Ora.", label: "Inspect Ora", placement: "in_article", cat: "Health" },
      { title: "Meetanshi Launch Partner", url: "https://meetanshi.com/", text: "Grow your digital commerce stack with Meetanshi.", label: "Visit Meetanshi", placement: "homepage_banner", cat: "" },
      { title: "Max Estates Newsroom Sponsor", url: "https://maxestates.in/", text: "Sustainable workplaces across NCR.", label: "Explore Spaces", placement: "exit_intent", cat: "" }
    ]) {
      await cdp.evalJs(`
        document.getElementById('promo-title').value = ${JSON.stringify(p.title)};
        document.getElementById('promo-url').value = ${JSON.stringify(p.url)};
        document.getElementById('promo-text').value = ${JSON.stringify(p.text)};
        document.getElementById('promo-button-label').value = ${JSON.stringify(p.label)};
        document.getElementById('promo-placement').value = ${JSON.stringify(p.placement)};
        document.getElementById('promo-pinned-category').value = ${JSON.stringify(p.cat)};
        document.getElementById('promo-is-active').checked = true;
        document.getElementById('promo-form').requestSubmit();
      `);
      await new Promise((r) => setTimeout(r, 180));
    }

    // Edit Helios release: enable dofollow & featured, approve!
    await cdp.evalJs(`
      document.querySelector('[data-admin-tab="pending"]').click();
      document.querySelector('button[data-act="edit"][data-id="${pendingRow.id}"]').click();
    `);
    await new Promise((r) => setTimeout(r, 150));
    await cdp.evalJs(`
      document.getElementById('edit-featured').checked = true;
      document.getElementById('edit-dofollow').checked = true;
      document.getElementById('edit-status').value = 'approved';
      document.getElementById('release-edit-form').requestSubmit();
    `);
    await new Promise((r) => setTimeout(r, 250));

    // 6. Rebuild & verify published release, promos, exit-intent once-per-day desktop vs disabled on 360px mobile
    console.log("6. Rebuilding static HTML and verifying release page, promos, exit-intent, and 360px/1280px viewports...");
    const b2 = await runBuildAsync(ROOT_DIR, { SUPABASE_URL: supaUrl, SUPABASE_ANON_KEY: mock.ANON_KEY });
    assert.equal(b2.status, 0, b2.stderr || b2.stdout);
    verifyAllDistLinksAndSeo();

    const approvedRow = mock.db.releases.find((r) => r.id === pendingRow.id);
    const relHtml = fs.readFileSync(path.join(DIST_DIR, "releases", approvedRow.slug, "index.html"), "utf8");
    assert.match(relHtml, /Ora Cold Storage Monitoring/);
    assert.match(relHtml, /rel="sponsored noopener"/);
    assert.match(relHtml, /About Helios BioLabs/);
    assert.match(relHtml, /href="https:\/\/heliosbio\.example\.com\/" target="_blank" rel="noopener"/);
    assert.match(relHtml, /href="https:\/\/docs\.heliosbio\.example\.com\/specs" target="_blank" rel="nofollow noopener"/);

    // Check 360px mobile on release page & ensure exit-intent does NOT fire on 360px
    await setViewport(360, 800, true);
    await navigateAndWait(`${siteUrl}/releases/${approvedRow.slug}/`);
    assert.equal(await cdp.evalJs("document.documentElement.scrollWidth > window.innerWidth"), false, "Release page overflow at 360px");
    await cdp.evalJs("document.dispatchEvent(new MouseEvent('mouseleave', { clientY: 0 }));");
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(await cdp.evalJs("document.getElementById('promo-exit-backdrop')"), null, "Exit-intent must NOT mount on mobile");

    // Check 1280px desktop homepage banner + exit-intent triggers once per day and closes
    await setViewport(1280, 800, false);
    await navigateAndWait(`${siteUrl}/`);
    assert.match(await cdp.evalJs("document.body.textContent"), /Meetanshi Launch Partner/);
    await cdp.evalJs("document.dispatchEvent(new MouseEvent('mouseleave', { clientY: 0 }));");
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(await cdp.evalJs("document.getElementById('promo-exit-backdrop').hidden"), false, "Exit-intent should open on desktop");
    await cdp.evalJs("document.querySelector('#promo-exit-backdrop .promo-modal-close').click()");
    assert.equal(await cdp.evalJs("document.getElementById('promo-exit-backdrop').hidden"), true, "Exit-intent should close");

    // Reload and verify exit-intent does not trigger again same day
    await navigateAndWait(`${siteUrl}/`);
    await cdp.evalJs("document.dispatchEvent(new MouseEvent('mouseleave', { clientY: 0 }));");
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(await cdp.evalJs("document.getElementById('promo-exit-backdrop')"), null, "Exit-intent must not re-fire same day");

    assert.equal(cdp.errors.length, 0, "Unexpected browser console/runtime errors: " + JSON.stringify(cdp.errors));
    console.log("ALL 360px & 1280px END-TO-END CHECKS PASSED WITH ZERO CONSOLE ERRORS!");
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
