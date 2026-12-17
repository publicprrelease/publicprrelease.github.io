# Submissions into a D1 queue

The submit page posts to this Worker. Each submission is validated, spam-checked
and written to a Cloudflare D1 database, where the desk reads it on the admin
page and moves it along: new, in review, published, rejected.

Free tier only: Workers free plan (100,000 requests a day), D1 free plan, no card,
no third-party signup.

## What is deployed

- Worker `pr-submit` at https://pr-submit.aman-hyvikk.workers.dev
- D1 database `pr-submissions`, bound to the Worker as `DB`
- Secrets: `ADMIN_TOKEN` (the desk password), `NOTION_TOKEN` (kept for the
  dormant Notion mirror below)

## Endpoints

| Route | What it does |
| --- | --- |
| `POST /` | takes the form payload, writes a row, returns `{ok:true,id}` |
| `GET /admin` | the desk queue; password form, then a cookie session |
| `POST /admin/login`, `POST /admin/logout` | session in, session out |
| `POST /admin/status` | moves a submission between new, in review, published, rejected |
| `GET /admin/image/<submission id>` | the lead image, only with a session |
| `GET /published.json` | the approved releases, for the site build. No contact details, no IP hash |
| `GET /release-image/<submission id>` | the lead image of an approved release, for the published page |
| `GET /health` | `{ok, storage, notion, admin, turnstile}` |

## From approved to published

The site is static, so approving a row does not push anything itself. The site's
GitHub Actions build runs every 15 minutes and on every push; it reads
`/published.json` and generates a page at `/press-release/<slug>/` for each
approved row. Anything left as new, in review or rejected is never served, so a
submission cannot reach the site without the desk approving it.

## Spam protection, no paid service

- A hidden honeypot field the form already carries; anything in it is dropped.
- Cloudflare Turnstile, verified server-side with `TURNSTILE_SECRET` before the
  row is written. A script posting straight at this Worker without a solved
  challenge is refused, and the browser check alone is not trusted.
- A time trap: a form filled and sent in under two seconds is dropped.
- Five submissions per IP per hour, and at least 15 seconds between two from the
  same IP, counted in D1 against a hashed IP.
- A release body under 120 characters or over 60,000 is refused, and more than
  six links in the body is refused.
- The admin page needs the desk password and is `noindex`.

## Notion, later

The Notion code is still in the Worker and runs only when `NOTION_TOKEN` and
`NOTION_DATABASE_ID` are both set. Setting the database id later turns the mirror
back on without touching the code: every submission then also lands in that
database, and a failure there never loses the queue row.

## Deploying a change

```bash
cd cloudflare/d1-submit
npx wrangler deploy
```

The D1 binding lives in `wrangler.toml`; the two secrets are set with
`npx wrangler secret put ADMIN_TOKEN` (and `NOTION_TOKEN` if the mirror is on).
