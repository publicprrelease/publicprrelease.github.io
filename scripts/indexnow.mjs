// Submits every URL in the live sitemap to IndexNow (Bing, Yandex, Seznam and
// others share the endpoint). Runs after a deploy. Never fails the deploy: if the
// ping is refused or the sitemap is not live yet, it logs and exits 0.
import { INDEXNOW_KEY, INDEXNOW_HOST } from "./indexnow-key.mjs";

const SITE = `https://${INDEXNOW_HOST}`;

try {
  const sitemapRes = await fetch(`${SITE}/sitemap.xml`, { headers: { "cache-control": "no-cache" } });
  if (!sitemapRes.ok) {
    console.log(`IndexNow: sitemap returned HTTP ${sitemapRes.status}, skipping`);
    process.exit(0);
  }
  const xml = await sitemapRes.text();
  const urlList = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).slice(0, 10000);
  if (!urlList.length) {
    console.log("IndexNow: sitemap listed no URLs, skipping");
    process.exit(0);
  }

  const pingRes = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: INDEXNOW_HOST,
      key: INDEXNOW_KEY,
      keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
      urlList
    })
  });
  console.log(`IndexNow: submitted ${urlList.length} URLs, HTTP ${pingRes.status}`);
} catch (err) {
  console.log(`IndexNow: skipped after error, ${err.message}`);
}
process.exit(0);
