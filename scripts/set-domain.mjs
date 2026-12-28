// Switch the site's public address in one step.
//
//   node scripts/set-domain.mjs https://newsprly.in            (dry run)
//   node scripts/set-domain.mjs https://newsprly.in --apply    (writes)
//
// It changes SITE_URL in config.js, which is the one value the build reads for
// canonicals, og:url, schema, the sitemaps, RSS, llms.txt, robots.txt and the
// IndexNow host, and it rewrites absolute links to the old host inside content/,
// seed/ and supabase/ so old internal links do not point at github.io after the
// move. Everything else follows from a rebuild.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const [, , targetArg, ...flags] = process.argv;
const apply = flags.includes("--apply");

if (!targetArg || !/^https:\/\/[a-z0-9.-]+$/i.test(targetArg)) {
  console.error("Usage: node scripts/set-domain.mjs https://example.com [--apply]");
  process.exit(1);
}
const next = targetArg.replace(/\/+$/, "");
const configPath = path.join(ROOT, "config.js");
const config = fs.readFileSync(configPath, "utf8");
const found = config.match(/SITE_URL:\s*"([^"]+)"/);
const current = found ? found[1].replace(/\/+$/, "") : "";
const oldHost = current.replace(/^https?:\/\//, "");
const newHost = next.replace(/^https?:\/\//, "");
const changes = [];

if (current !== next) {
  changes.push({ file: "config.js", note: `SITE_URL ${current} -> ${next}` });
  if (apply) fs.writeFileSync(configPath, config.replace(/SITE_URL:\s*"[^"]*"/, `SITE_URL: "${next}"`), "utf8");
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]
  );
const targets = ["content", "seed", "supabase"]
  .map((dir) => path.join(ROOT, dir))
  .filter((dir) => fs.existsSync(dir))
  .flatMap(walk)
  .filter((file) => /\.(json|sql|md|txt)$/.test(file));

for (const file of targets) {
  const text = fs.readFileSync(file, "utf8");
  const hits = text.split(`https://${oldHost}`).length - 1;
  if (!hits) continue;
  changes.push({ file: path.relative(ROOT, file), note: `${hits} absolute link(s) to ${oldHost}` });
  if (apply) fs.writeFileSync(file, text.split(`https://${oldHost}`).join(next), "utf8");
}

if (!changes.length) {
  console.log(`Nothing to change: the site already reads ${next}.`);
} else {
  for (const change of changes) console.log(`${apply ? "changed" : "would change"}: ${change.file} - ${change.note}`);
}
if (!apply) console.log("\nDry run. Add --apply to write, then commit and deploy.");
console.log(`
After --apply:
  1. Add a CNAME file at the repo root containing ${newHost}
  2. Point the domain's DNS at GitHub Pages (see DOMAIN-CUTOVER.md)
  3. git add -A && git commit -m "Serve the site on ${newHost}" && git push
  4. In Search Console: add ${next} as a new property, submit ${next}/sitemap.xml
  5. Leave the github.io property in place so the old URLs keep reporting`);
