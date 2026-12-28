// IndexNow key. Served at <SITE_URL>/<key>.txt and used to submit the sitemap to
// Bing and Yandex after each deploy. The host is read from config.js so a host
// change is one line, not two.
import fs from "node:fs";
import path from "node:path";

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

export const INDEXNOW_KEY = "fbd5bdc01cff78a0c8a3041be348641b";
export const INDEXNOW_HOST = SITE_URL.replace(/^https?:\/\//, "");
