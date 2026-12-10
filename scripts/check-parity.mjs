#!/usr/bin/env node
// Checks that what a crawler reads in view-source is what a browser renders.
//
// Every page on this wire is built as static HTML, so the two should always
// agree. This script proves it: it serves dist/, loads each page in headless
// Chrome, and compares the visible text of the raw HTML with the visible text
// of the rendered DOM. A page that depends on JavaScript for its content shows
// up here as DIFF.
//
// Usage:
//   node scripts/check-parity.mjs                 every URL in dist/sitemap.xml
//   node scripts/check-parity.mjs --limit 20      first 20 URLs
//   node scripts/check-parity.mjs --pages /,/about/,/releases/<slug>/
//   CHROME=/path/to/chrome node scripts/check-parity.mjs
//
// Exits 1 if any page differs, so it can gate a release.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const CHROME = process.env.CHROME || "google-chrome";

const ENTITIES = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&middot;": "\u00b7",
  "&bull;": "\u2022",
  "&trade;": "\u2122",
  "&reg;": "\u00ae",
  "&sect;": "\u00a7",
  "&deg;": "\u00b0",
  "&times;": "\u00d7",
  "&laquo;": "\u00ab",
  "&raquo;": "\u00bb",
  "&larr;": "\u2190",
  "&uarr;": "\u2191",
  "&darr;": "\u2193",
  "&hellip;": "\u2026",
  "&copy;": "\u00a9",
  "&rarr;": "\u2192",
  "&mdash;": "\u2014",
  "&ndash;": "\u2013",
  "&rsquo;": "\u2019",
  "&lsquo;": "\u2018",
  "&ldquo;": "\u201c",
  "&rdquo;": "\u201d"
};

function textOf(html) {
  let out = String(html)
    .replace(/<(script|style|noscript|template)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  for (const [entity, char] of Object.entries(ENTITIES)) {
    out = out.split(entity).join(char);
  }
  out = out.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return out;
}

function pagesFromSitemap() {
  const xml = fs.readFileSync(path.join(DIST, "sitemap.xml"), "utf8");
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
    m[1].replace(/^https?:\/\/[^/]+/, "") || "/"
  );
}

function args() {
  const argv = process.argv.slice(2);
  const opts = { limit: Infinity, pages: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--limit") opts.limit = Number(argv[i + 1]);
    if (argv[i] === "--pages") opts.pages = argv[i + 1].split(",").filter(Boolean);
  }
  return opts;
}

function serve() {
  const types = {
    ".html": "text/html; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8"
  };
  const server = http.createServer((req, res) => {
    let file = path.join(DIST, decodeURIComponent(req.url.split("?")[0]));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// Chrome is launched asynchronously: the page server lives in this process, so
// blocking the event loop here would leave Chrome waiting on a server that
// cannot answer.
function dumpDom(url) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      CHROME,
      ["--headless", "--disable-gpu", "--virtual-time-budget=6000", "--dump-dom", url],
      { stdio: ["ignore", "pipe", "ignore"] }
    );
    let out = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("chrome timed out"));
    }, 30000);
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(out);
    });
  });
}

const opts = args();
const pages = opts.pages || pagesFromSitemap();
const list = pages.slice(0, opts.limit);

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
let failures = 0;

for (const page of list) {
  const url = base + page;
  const raw = await (await fetch(url)).text();
  let dom = "";
  try {
    dom = await dumpDom(url);
  } catch (err) {
    console.log(`ERROR ${page}: could not run ${CHROME}. Set CHROME=/path/to/chrome.`);
    failures += 1;
    continue;
  }
  const a = textOf(raw);
  const b = textOf(dom);
  if (a === b) {
    console.log(`MATCH ${page} (${a.split(" ").length} words)`);
    continue;
  }
  failures += 1;
  const aw = a.split(" ");
  const bw = b.split(" ");
  let at = 0;
  while (at < aw.length && at < bw.length && aw[at] === bw[at]) at += 1;
  console.log(`DIFF  ${page} (source ${aw.length} words, rendered ${bw.length} words)`);
  console.log(`      first difference at word ${at}: source "${aw.slice(at, at + 8).join(" ")}" | rendered "${bw.slice(at, at + 8).join(" ")}"`);
}

server.close();
console.log(`\n${list.length - failures}/${list.length} pages match between view-source and the rendered page.`);
process.exit(failures ? 1 : 0);
