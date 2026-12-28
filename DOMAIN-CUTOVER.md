# Domain cutover checklist

The site's address lives in one place: `SITE_URL` in `config.js`. Canonicals,
`og:url`, schema, `sitemap.xml`, `news-sitemap.xml`, `rss.xml`, `llms.txt`,
`llms-full.txt`, `robots.txt`, the IndexNow host and the footer all read from it.
The build also accepts a `SITE_URL` environment value, which wins over the file.

## The day before

1. `node scripts/set-domain.mjs https://newdomain.example` - dry run. It lists
   every file that holds an absolute link to the old host.
2. Decide the canonical host: apex (`example.com`) or `www`. GitHub Pages wants
   one of them, and the other should redirect to it.

## At the registrar / DNS

For an apex domain, four A records:

```
185.199.108.153
185.199.109.153
185.199.110.153
185.199.111.153
```

For `www`, one CNAME to `<org>.github.io`. Leave the existing github.io site
running; nothing is deleted.

## In the repo

1. `node scripts/set-domain.mjs https://newdomain.example --apply`
2. Add a file named `CNAME` at the repo root, containing just the host
   (`newdomain.example`, no protocol, no trailing slash).
3. In GitHub: Settings, Pages, Custom domain, enter the host and save; tick
   Enforce HTTPS once the certificate is issued (usually minutes, up to 24h).
4. `git add -A && git commit -m "Serve the site on newdomain.example" && git push`
5. Wait for the Actions deploy to finish, then check:
   - `curl -sI https://newdomain.example/` returns 200
   - `curl -s https://newdomain.example/sitemap.xml | head -2` shows the new host
   - `curl -s https://newdomain.example/robots.txt` shows both Sitemap lines
   - one article page: canonical, `og:url` and JSON-LD all show the new host

## In Search Console

1. Add the new host as a property (URL prefix, or Domain if DNS verification is
   available) and verify it.
2. Submit `https://newdomain.example/sitemap.xml` and
   `https://newdomain.example/news-sitemap.xml`.
3. Keep the old `publicprrelease.github.io` property. Do not remove it: it holds
   the history and the old URLs keep resolving there.
4. Use Settings, Change of address, only if the old property is a verified
   Domain property; a github.io URL prefix cannot use it. Otherwise the 301s and
   the new sitemap do the work.

## What happens to the github.io URLs

GitHub Pages keeps serving `publicprrelease.github.io` from the same repo after a
custom domain is added, so the old URLs return 200 with a canonical pointing at
the new host. That is a duplicate, not a redirect. If clean 301s matter, put a
small redirect in front of the github.io host (Cloudflare Worker or a
`github.io` redirect page); it is not required for the move to work.

## Afterwards

- Re-check `sitemap.xml` in Search Console a day later: this is the change that
  has un-stuck sitemap fetches for other github.io sites, and it may simply keep
  saying "Couldn't fetch" for a while, which does not block indexing.
- Bing: IndexNow picks the new host up automatically on the next deploy.
- Anywhere the old host is hardcoded outside this repo (the intake Worker's
  `published.json` links, email templates, the Pages CMS settings) needs the same
  one-line change by hand. `node scripts/set-domain.mjs` lists what it finds
  inside the repo.
