# Submissions into Notion

The submit page posts to this Worker. The Worker holds the Notion key and creates
one page per submission in a Notion database you own. Nothing in the browser ever
sees the key.

Why a Worker at all: a Notion API key cannot sit in the JavaScript of a public
static site. Anyone who opens the page can read it, and a leaked key can read and
write every page in the workspace. The key has to live on a server. This Worker is
that server, and it is about 40 lines of work at runtime.

Cost: zero. Cloudflare's free plan allows 100,000 requests a day, needs no card,
and does not expire. Notion's API is free on every plan.

## What you set up (about 10 minutes, once)

### 1. A Notion database

In Notion, create a full page database called something like `PR Submissions`.
The columns can be whatever you like. The Worker reads the database schema, finds
whichever column is the title column, and puts the headline there. Every other
field (summary, body, company, website, contact, category, tags, images) goes into
the page itself, so you do not have to match column names.

### 2. A Notion integration

1. Open <https://www.notion.so/my-integrations> and click **New integration**.
2. Name it `PR Submissions`, pick your workspace, type **Internal**. Save.
3. Copy the **Internal Integration Secret** (it starts with `ntn_` or `secret_`).
   Treat it like a password.

### 3. Share the database with the integration

Open the database in Notion, click the `...` menu at the top right, choose
**Connections**, and add `PR Submissions`. Without this step Notion refuses the
Worker with a "could not find database" error.

### 4. Deploy the Worker

1. Sign up at <https://dash.cloudflare.com/sign-up> (free, no card).
2. Go to **Workers & Pages**, click **Create**, choose **Worker**, name it
   `pr-submit`, and click **Deploy**.
3. Click **Edit code**, delete the sample, paste the whole of `worker.js` from this
   folder, and click **Deploy**.
4. Copy the Worker URL, which looks like
   `https://pr-submit.your-name.workers.dev`.

### 5. Give the Worker its two values

In the Worker, open **Settings**, then **Variables and Secrets**:

| Name | Type | Value |
| --- | --- | --- |
| `NOTION_TOKEN` | Secret | the integration secret from step 2 |
| `NOTION_DATABASE_ID` | Text | the 32-character id from the database URL |

The database id is the string in the browser address bar between the workspace
name and the `?`: `notion.so/yourname/`**`1a2b3c4d5e6f7890abcdef1234567890`**`?v=...`

Click **Deploy** again so the values take effect.

### 6. Point the site at it

In `config.js` at the root of the repo, set:

```js
SUBMIT_ENDPOINT: "https://pr-submit.your-name.workers.dev",
```

Commit that. The build switches the submit page on and the form posts straight to
the Worker.

## Checking it works

Open `https://pr-submit.your-name.workers.dev/health`. It answers
`{"ok":true,"notion_configured":true}` when both values are in place. Then send a
test release through `/submit/` and it should appear in the database within a
second or two.

## If you would rather deploy from a terminal

```bash
cd cloudflare/notion-submit
npx wrangler deploy
npx wrangler secret put NOTION_TOKEN
npx wrangler secret put NOTION_DATABASE_ID
```

## What it does not do

It does not publish anything. A submission becomes a page in your database and
stops there. Publishing is still the Pages CMS flow in `content/releases/`.

Images: the lead image and logo are uploaded to Notion through its file upload
API and attached to the page. If Notion refuses an upload the submission still
lands, with a note in the response and the text intact.
