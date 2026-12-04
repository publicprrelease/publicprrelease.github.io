import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

function runBuildAsync(rootDir, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", ["scripts/build.mjs"], {
      cwd: rootDir,
      env: { ...process.env, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ status: code, stdout: out, stderr: err });
    });
  });
}

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const SEED_PATH = path.join(ROOT_DIR, "seed", "sample-releases.json");

// ---------------------------------------------------------------------------
// Minimal RFC 6455 WebSocket + Chrome DevTools Protocol client (zero npm deps)
// ---------------------------------------------------------------------------
class MiniCDP {
  constructor(wsUrl) {
    this.wsUrl = new URL(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = Buffer.alloc(0);
    this.socket = null;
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
        // ping -> pong
        this.sendRawFrame(0x0a, payload);
        continue;
      }
      if (opcode === 0x1 || opcode === 0x0) {
        const msg = JSON.parse(payload.toString("utf8"));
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
    for (let i = 0; i < len; i++) {
      masked[i] = payloadBuf[i] ^ mask[i % 4];
    }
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
      throw new Error(
        "Browser JS error: " +
          (res.exceptionDetails.exception?.description || res.exceptionDetails.text || "Unknown error")
      );
    }
    return res.result ? res.result.value : undefined;
  }

  close() {
    if (this.socket) this.socket.destroy();
  }
}

// ---------------------------------------------------------------------------
// Mock Supabase Backend (Postgres REST + Auth + Storage)
// ---------------------------------------------------------------------------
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
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks);

    const authHeader = req.headers.authorization || "";
    const isAdmin = authHeader === `Bearer ${ADMIN_TOKEN}`;

    // Auth
    if (url.pathname === "/auth/v1/token") {
      const body = JSON.parse(rawBody.toString("utf8") || "{}");
      if (body.email === ADMIN_EMAIL && body.password === ADMIN_PASS) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            access_token: ADMIN_TOKEN,
            refresh_token: "mock-refresh",
            expires_in: 3600,
            user: { id: "admin-uid-1", email: ADMIN_EMAIL }
          })
        );
        return;
      }
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error_description: "Invalid login credentials" }));
      return;
    }

    if (url.pathname === "/auth/v1/logout") {
      res.writeHead(204);
      res.end();
      return;
    }

    // Storage
    if (url.pathname.startsWith("/storage/v1/object/public/")) {
      const key = url.pathname.replace("/storage/v1/object/public/", "");
      const obj = db.storage.get(key);
      if (!obj) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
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

    // REST: releases
    if (url.pathname === "/rest/v1/releases") {
      if (req.method === "GET") {
        let rows = [...db.releases];
        if (!isAdmin) rows = rows.filter((r) => r.status === "approved");
        const statusParam = url.searchParams.get("status");
        if (statusParam && statusParam.startsWith("eq.")) {
          const val = statusParam.slice(3);
          rows = rows.filter((r) => r.status === val);
        }
        const slugParam = url.searchParams.get("slug");
        if (slugParam && slugParam.startsWith("eq.")) {
          const val = slugParam.slice(3);
          rows = rows.filter((r) => r.slug === val);
        }
        rows.sort((a, b) => new Date(b.published_at || b.submitted_at) - new Date(a.published_at || a.submitted_at));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rows));
        return;
      }

      if (req.method === "POST") {
        const body = JSON.parse(rawBody.toString("utf8"));
        // Enforce RLS rule for anon
        if (!isAdmin && (body.status !== "pending" || body.is_featured || body.allow_dofollow || body.promo_id)) {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "RLS policy violation on releases insert" }));
          return;
        }
        const row = {
          id: crypto.randomUUID(),
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          published_at: null,
          ...body
        };
        db.releases.push(row);
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(req.headers.prefer === "return=representation" ? JSON.stringify([row]) : "");
        return;
      }

      if (req.method === "PATCH") {
        if (!isAdmin) {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ message: "Admin auth required" }));
          return;
        }
        const idParam = url.searchParams.get("id");
        const id = idParam ? idParam.replace("eq.", "") : "";
        const patch = JSON.parse(rawBody.toString("utf8"));
        const idx = db.releases.findIndex((r) => r.id === id);
        if (idx === -1) {
          res.writeHead(404);
          res.end();
          return;
        }
        db.releases[idx] = { ...db.releases[idx], ...patch, updated_at: new Date().toISOString() };
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method === "DELETE") {
        if (!isAdmin) {
          res.writeHead(403);
          res.end();
          return;
        }
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        db.releases = db.releases.filter((r) => r.id !== id);
        res.writeHead(204);
        res.end();
        return;
      }
    }

    // REST: promotions
    if (url.pathname === "/rest/v1/promotions") {
      if (req.method === "GET") {
        let rows = [...db.promotions];
        if (!isAdmin) rows = rows.filter((p) => p.is_active);
        const activeParam = url.searchParams.get("is_active");
        if (activeParam === "eq.true") rows = rows.filter((p) => p.is_active);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(rows));
        return;
      }
      if (req.method === "POST") {
        if (!isAdmin) {
          res.writeHead(403);
          res.end();
          return;
        }
        const body = JSON.parse(rawBody.toString("utf8"));
        const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...body };
        db.promotions.unshift(row);
        res.writeHead(201);
        res.end();
        return;
      }
      if (req.method === "PATCH") {
        if (!isAdmin) {
          res.writeHead(403);
          res.end();
          return;
        }
        const id = (url.searchParams.get("id") || "").replace("eq.", "");
        const patch = JSON.parse(rawBody.toString("utf8"));
        const idx = db.promotions.findIndex((p) => p.id === id);
        if (idx !== -1) db.promotions[idx] = { ...db.promotions[idx], ...patch };
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === "DELETE") {
        if (!isAdmin) {
          res.writeHead(403);
          res.end();
          return;
        }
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
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    } else if (!fs.existsSync(filePath) && !path.extname(filePath)) {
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

function assertHtmlSeoRules(filePath) {
  const html = fs.readFileSync(filePath, "utf8");
  const h1Matches = html.match(/<h1\b[^>]*>/gi) || [];
  assert.equal(h1Matches.length, 1, `Expected exactly one <h1> in ${filePath}, found ${h1Matches.length}`);
  assert.match(html, /<title>[^<]+<\/title>/i, `Missing <title> in ${filePath}`);
  assert.match(html, /<meta name="description" content="[^"]+"/i, `Missing meta description in ${filePath}`);
  assert.match(html, /<link rel="canonical" href="https:\/\/[^"]+"/i, `Missing canonical tag in ${filePath}`);
}

async function run() {
  const mock = createMockSupabase();
  await new Promise((resolve) => mock.server.listen(0, "127.0.0.1", resolve));
  const supaPort = mock.server.address().port;
  const supaUrl = `http://127.0.0.1:${supaPort}`;

  const staticSrv = startStaticServer();
  await new Promise((resolve) => staticSrv.listen(0, "127.0.0.1", resolve));
  const sitePort = staticSrv.address().port;
  const siteUrl = `http://127.0.0.1:${sitePort}`;

  const chromeUserData = fs.mkdtempSync("/tmp/ppr-chrome-");
  let chromeProc = null;
  let cdp = null;

  try {
    // 1. Initial build using mock Supabase
    console.log("1. Building static site against mock Supabase...");
    const build1 = await runBuildAsync(ROOT_DIR, {
      SUPABASE_URL: supaUrl,
      SUPABASE_ANON_KEY: mock.ANON_KEY
    });
    assert.equal(build1.status, 0, build1.stderr || build1.stdout);

    // Check SEO & schema on initial sample release pages
    assertHtmlSeoRules(path.join(DIST_DIR, "index.html"));
    assertHtmlSeoRules(
      path.join(
        DIST_DIR,
        "releases/veridian-grid-launches-substation-telemetry-platform-for-municipal-utilities/index.html"
      )
    );
    const sampleReleaseHtml = fs.readFileSync(
      path.join(
        DIST_DIR,
        "releases/veridian-grid-launches-substation-telemetry-platform-for-municipal-utilities/index.html"
      ),
      "utf8"
    );
    assert.match(sampleReleaseHtml, /"@type":"NewsArticle"/);
    assert.match(sampleReleaseHtml, /"@type":"BreadcrumbList"/);
    assert.match(sampleReleaseHtml, /rel="nofollow noopener noreferrer"/);
    assert.match(sampleReleaseHtml, /badge-sponsored">Sponsored</);
    assert.match(sampleReleaseHtml, /rel="sponsored noopener noreferrer"/);

    // 2. Launch headless Google Chrome
    console.log("2. Launching headless Google Chrome for end-to-end UI flow...");
    chromeProc = spawn(
      "/usr/bin/google-chrome",
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--remote-debugging-port=0",
        `--user-data-dir=${chromeUserData}`,
        "about:blank"
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const wsBase = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Chrome startup timed out")), 10000);
      const onData = (chunk) => {
        const text = chunk.toString("utf8");
        const m = text.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timeout);
          resolve(m[1]);
        }
      };
      chromeProc.stderr.on("data", onData);
      chromeProc.stdout.on("data", onData);
    });

    const targetsRes = await fetch(wsBase.replace(/^ws:/, "http:").replace(/\/devtools\/browser\/.*$/, "/json/list"));
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    assert.ok(pageTarget && pageTarget.webSocketDebuggerUrl, "No page target found in Chrome");

    cdp = new MiniCDP(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const navigateAndWait = async (targetUrl) => {
      await cdp.send("Page.navigate", { url: targetUrl });
      for (let i = 0; i < 40; i++) {
        const ready = await cdp.evalJs("document.readyState");
        if (ready === "complete") {
          await new Promise((r) => setTimeout(r, 150));
          return;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error("Navigation timeout: " + targetUrl);
    };

    // 3. Test public submission (Submit -> Pending)
    console.log("3. Testing public submission form (with spam check + image upload + pending status)...");
    await navigateAndWait(`${siteUrl}/submit/`);
    await new Promise((r) => setTimeout(r, 1100)); // pass 1s bot-timing guard

    // First verify spam-word rejection in browser UI
    await cdp.evalJs(`
      document.getElementById('field-title').value = 'Best online gambling bonus announced today';
      document.getElementById('field-summary').value = 'This is a long enough summary for testing spam filter rejection.';
      document.getElementById('rte-body').innerHTML = '<p>Paragraph one with sufficient text length for validation testing.</p><p>Paragraph two with extra details.</p>';
      document.getElementById('field-company').value = 'SpamCo';
      document.getElementById('field-contact-email').value = 'spam@example.com';
      document.getElementById('press-submit-form').requestSubmit();
    `);
    await new Promise((r) => setTimeout(r, 200));
    const spamAlert = await cdp.evalJs("document.getElementById('submit-status').textContent");
    assert.match(spamAlert, /prohibited promotional terms/i);

    // Now submit legitimate release
    const submittedTitle = "Helios BioLabs Releases Cold-Chain Vaccine Sensor Patch";
    await cdp.evalJs(`
      (async () => {
        document.getElementById('field-title').value = ${JSON.stringify(submittedTitle)};
        document.getElementById('field-summary').value = 'Passive NFC temperature logger verifies unbroken cold-chain storage for rural clinics across 14 countries.';
        document.getElementById('rte-body').innerHTML = '<p><strong>BOSTON, MA</strong> — Helios BioLabs today unveiled ThermoPatch NFC, a battery-free thermal compliance label designed for regional vaccine distribution.</p><p>Field trials across 180 clinics demonstrated 99.4 percent audit accuracy while eliminating single-use lithium coin cells. Read technical specifications at <a href="https://docs.heliosbio.example.com/specs">the developer docs</a>.</p><p>Shipments for public health agencies begin in January 2027.</p>';
        document.getElementById('field-category').value = 'Health';
        document.getElementById('field-tags').value = 'Cold Chain, Biotech, Logistics';
        document.getElementById('field-company').value = 'Helios BioLabs';
        document.getElementById('field-website').value = 'https://heliosbio.example.com/';
        document.getElementById('field-dateline').value = 'BOSTON, MA';
        document.getElementById('field-contact-name').value = 'Dr. Samira Patel';
        document.getElementById('field-contact-email').value = 'press@heliosbio.example.com';

        // Attach a synthetic PNG image to file input
        const dt = new DataTransfer();
        const blob = new Blob([new Uint8Array([137,80,78,71,13,10,26,10])], { type: 'image/png' });
        dt.items.add(new File([blob], 'helios-logo.png', { type: 'image/png' }));
        document.getElementById('field-image').files = dt.files;

        document.getElementById('press-submit-form').requestSubmit();
      })();
    `);

    for (let i = 0; i < 30; i++) {
      const txt = await cdp.evalJs("document.getElementById('submit-status').textContent");
      if (txt && txt.includes("pending")) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const submitResult = await cdp.evalJs("document.getElementById('submit-status').textContent");
    assert.match(submitResult, /status "pending"/i);

    const pendingRow = mock.db.releases.find((r) => r.title === submittedTitle);
    assert.ok(pendingRow, "Submitted release should exist in Supabase DB");
    assert.equal(pendingRow.status, "pending");
    assert.equal(pendingRow.allow_dofollow, false);
    assert.ok(pendingRow.image_url && pendingRow.image_url.includes("/storage/v1/object/public/release-images/submissions/"));

    // Verify public REST does NOT expose pending release
    const anonCheck = await fetch(`${supaUrl}/rest/v1/releases?status=eq.approved`);
    const anonRows = await anonCheck.json();
    assert.ok(!anonRows.some((r) => r.id === pendingRow.id), "Pending release must not be visible publicly");

    // 4. Test Admin Login -> Promo Creation -> Release Edit + Dofollow Toggle + Approve
    console.log("4. Testing Admin login, Promo Manager, field edit, dofollow toggle, and approval...");
    await navigateAndWait(`${siteUrl}/admin/`);
    await cdp.evalJs(`
      document.getElementById('login-email').value = ${JSON.stringify(mock.ADMIN_EMAIL)};
      document.getElementById('login-password').value = ${JSON.stringify(mock.ADMIN_PASS)};
      document.getElementById('admin-login-form').requestSubmit();
    `);

    for (let i = 0; i < 30; i++) {
      const hidden = await cdp.evalJs("document.getElementById('admin-dashboard-section').hidden");
      if (hidden === false) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(await cdp.evalJs("document.getElementById('admin-dashboard-section').hidden"), false);

    // Create a new Sponsored promo in Promotion Manager
    await cdp.evalJs(`
      document.querySelector('[data-admin-tab="promos"]').click();
      document.getElementById('promo-title').value = 'Ora Cold Storage Monitoring';
      document.getElementById('promo-url').value = 'https://ora.example.com/cold-chain';
      document.getElementById('promo-text').value = 'Real-time facility dashboards from Ora for regulated labs.';
      document.getElementById('promo-placement').value = 'in_article';
      document.getElementById('promo-is-active').checked = true;
      document.getElementById('promo-form').requestSubmit();
    `);
    await new Promise((r) => setTimeout(r, 300));
    const createdPromo = mock.db.promotions.find((p) => p.title === "Ora Cold Storage Monitoring");
    assert.ok(createdPromo, "Admin should have created Ora promo block");

    // Switch back to Pending tab, open Edit panel, attach promo, enable 1 dofollow link, mark featured, approve!
    await cdp.evalJs(`
      document.querySelector('[data-admin-tab="pending"]').click();
      document.querySelector('button[data-act="edit"][data-id="${pendingRow.id}"]').click();
    `);
    await new Promise((r) => setTimeout(r, 150));

    await cdp.evalJs(`
      document.getElementById('edit-promo-id').value = ${JSON.stringify(createdPromo.id)};
      document.getElementById('edit-featured').checked = true;
      document.getElementById('edit-dofollow').checked = true;
      document.getElementById('edit-status').value = 'approved';
      document.getElementById('release-edit-form').requestSubmit();
    `);
    await new Promise((r) => setTimeout(r, 300));

    const approvedRow = mock.db.releases.find((r) => r.id === pendingRow.id);
    assert.equal(approvedRow.status, "approved");
    assert.equal(approvedRow.is_featured, true);
    assert.equal(approvedRow.allow_dofollow, true);
    assert.equal(approvedRow.promo_id, createdPromo.id);

    // 5. Rebuild static site (simulating GitHub Action webhook rebuild on approval)
    console.log("5. Rebuilding static HTML on approval and verifying published output + SEO/AI files...");
    const build2 = await runBuildAsync(ROOT_DIR, {
      SUPABASE_URL: supaUrl,
      SUPABASE_ANON_KEY: mock.ANON_KEY
    });
    assert.equal(build2.status, 0, build2.stderr || build2.stdout);

    const newReleaseFile = path.join(DIST_DIR, "releases", approvedRow.slug, "index.html");
    assert.ok(fs.existsSync(newReleaseFile), "Pre-rendered HTML for newly approved release must exist");
    assertHtmlSeoRules(newReleaseFile);

    const newReleaseHtml = fs.readFileSync(newReleaseFile, "utf8");
    // Primary website link gets dofollow (no nofollow), while body link stays rel="nofollow" (one-link policy)
    assert.match(newReleaseHtml, /href="https:\/\/heliosbio\.example\.com\/" target="_blank" rel="noopener noreferrer"/);
    assert.match(newReleaseHtml, /href="https:\/\/docs\.heliosbio\.example\.com\/specs" target="_blank" rel="nofollow noopener noreferrer"/);
    // Attached sponsored promo is injected after paragraph 2 with Sponsored badge & rel="sponsored"
    assert.match(newReleaseHtml, /Ora Cold Storage Monitoring/);
    assert.match(newReleaseHtml, /href="https:\/\/ora\.example\.com\/cold-chain" target="_blank" rel="sponsored noopener noreferrer"/);
    assert.match(newReleaseHtml, /"@type":"NewsArticle"/);

    // Verify category, company, tag, sitemap, rss, llms.txt
    assert.ok(fs.existsSync(path.join(DIST_DIR, "category/health/index.html")));
    assert.ok(fs.existsSync(path.join(DIST_DIR, "company/helios-biolabs/index.html")));
    assert.ok(fs.existsSync(path.join(DIST_DIR, "tag/cold-chain/index.html")));

    const sitemap = fs.readFileSync(path.join(DIST_DIR, "sitemap.xml"), "utf8");
    const rss = fs.readFileSync(path.join(DIST_DIR, "rss.xml"), "utf8");
    const llms = fs.readFileSync(path.join(DIST_DIR, "llms.txt"), "utf8");
    const robots = fs.readFileSync(path.join(DIST_DIR, "robots.txt"), "utf8");
    assert.match(sitemap, new RegExp(approvedRow.slug));
    assert.match(rss, new RegExp(approvedRow.slug));
    assert.match(llms, new RegExp(approvedRow.slug));
    assert.match(robots, /Disallow: \/admin\//);

    // 6. Visit published release & homepage search in real Chrome
    console.log("6. Verifying published release and homepage search in browser...");
    await navigateAndWait(`${siteUrl}/releases/${approvedRow.slug}/`);
    const renderedH1 = await cdp.evalJs("document.querySelector('h1').textContent");
    assert.equal(renderedH1, submittedTitle);

    await navigateAndWait(`${siteUrl}/`);
    await cdp.evalJs(`
      document.getElementById('wire-search-input').value = 'Helios';
      document.getElementById('wire-search-form').requestSubmit();
    `);
    await new Promise((r) => setTimeout(r, 300));
    const searchMeta = await cdp.evalJs("document.getElementById('wire-search-meta').textContent");
    assert.match(searchMeta, /1 release matched/i);

    console.log("ALL END-TO-END CHECKS PASSED!");
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 2000);
        chromeProc.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
        chromeProc.kill("SIGTERM");
      });
    }
    mock.server.closeAllConnections?.();
    mock.server.close();
    staticSrv.closeAllConnections?.();
    staticSrv.close();
    try {
      fs.rmSync(chromeUserData, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (_err) {
      // ignore temp cleanup race
    }
    // Restore clean dist built from seed/config.js (without mock localhost URL in dist/config.js)
    await runBuildAsync(ROOT_DIR);
  }
}

run().catch((err) => {
  console.error("E2E test failed:", err);
  process.exit(1);
});
