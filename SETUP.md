# Public PR Release — Step-by-Step Setup Guide

Two ways to receive submissions. Pick one; you do not need both.

## Option A: Notion (recommended if you already work in Notion)

Ten minutes, one Cloudflare account, no card, nothing to renew. Submissions become
pages in a Notion database you own, and the site's form posts to a small Worker
that holds the Notion key.

Follow [`cloudflare/notion-submit/README.md`](cloudflare/notion-submit/README.md).
The only value the site needs is `SUBMIT_ENDPOINT` in `config.js`.

The built-in Editor Desk at `/admin/` stays off in this setup. Publishing still
happens through Pages CMS in `content/releases/`.

## Option B: Supabase (built-in Editor Desk)

Use this if you want the site's own review desk: sign in at `/admin/`, approve a
submission, and it becomes a published release. It needs one Supabase account
(free plan, no card) and the steps below.

Note: Supabase pauses free projects after about a week without activity, and you
resume them from the dashboard. The Notion route has no such pause.

---

Follow these steps in order to connect Supabase (Postgres, Auth, Storage, Edge Functions, Webhooks), Cloudflare Turnstile, and GitHub Pages.

> **Security Rule:** Never place your Supabase `service_role` key or Cloudflare Turnstile `secret key` in `config.js`, GitHub Actions, or any client-side code. Only put `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `TURNSTILE_SITE_KEY` in `config.js`.

---

## Step 1: Create a Supabase Project

1. Sign in to [https://supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Wait for provisioning, then open **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon / public key** (`SUPABASE_ANON_KEY`)

---

## Step 2: Run the SQL Schema & Row Level Security (RLS)

1. Open **SQL Editor → New query** in Supabase.
2. Copy the entire contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run** (safe to re-run on an existing project).
3. *(Optional)* Run [`supabase/seed.sql`](supabase/seed.sql) in a new query to populate the 3 sample approved releases and sample Sponsored promotions.
4. In **Database → Tables**, confirm **RLS Enabled** is active on `public.releases`, `public.promotions`, and `public.admin_users`.

---

## Step 3: Create Your Admin Account ("My Account Only")

1. In Supabase Dashboard, go to **Authentication → Sign In / Providers** and disable **Allow new users to sign up** so nobody else can register an account.
2. Go to **Authentication → Users → Add user → Create new user**, enter your admin email and password, check **Auto Confirm User**, and click **Create user**.
3. Copy your **User UID**, then run in **SQL Editor**:
   ```sql
   INSERT INTO public.admin_users (user_id, email)
   VALUES ('YOUR-USER-UUID-HERE', 'your-admin-email@example.com')
   ON CONFLICT (user_id) DO NOTHING;
   ```

---

## Step 4: Configure Cloudflare Turnstile Spam Protection

1. Sign in to the [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Turnstile → Add widget**.
2. Enter Widget Name (`Public PR Release`), add your domain (`publicprrelease.github.io` and optionally `localhost` for local testing), choose **Managed**, and click **Create**.
3. Copy:
   - **Site Key** (`TURNSTILE_SITE_KEY`, public — goes in `config.js`)
   - **Secret Key** (`TURNSTILE_SECRET_KEY`, private — goes ONLY in Supabase Edge Function secrets)
4. Deploy the `submit-release` Edge Function (`supabase/functions/submit-release/index.ts`):
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase secrets set TURNSTILE_SECRET_KEY="your-turnstile-secret-key"
   npx supabase functions deploy submit-release --no-verify-jwt
   ```

---

## Step 5: Fill in `config.js`

Open [`config.js`](config.js) (or copy from [`config.example.js`](config.example.js)) and fill in your public keys:

```js
window.PPR_CONFIG = {
  SUPABASE_URL: "https://your-project-ref.supabase.co",
  SUPABASE_ANON_KEY: "your-public-anon-key",
  TURNSTILE_SITE_KEY: "your-cloudflare-turnstile-site-key",
  SITE_URL: "https://publicprrelease.github.io",
  SITE_NAME: "Public PR Release",
  SITE_LOGO_URL: "/assets/img/logo.png",
  EDITOR_NAME: "Your Name",
  CONTACT_EMAIL: "desk@yourdomain.com",
  OFFICE_ADDRESS: "Your City, Country"
};
```

*(Optional CI alternative: store `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `TURNSTILE_SITE_KEY` under GitHub **Settings → Secrets and variables → Actions → Variables**.)*

---

## Step 6: Enable GitHub Pages & Deploy `./dist`

1. Push to `main`.
2. In GitHub **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
3. Confirm `.github/workflows/deploy.yml` runs cleanly and deploys only `./dist` (with `.nojekyll`). `SETUP.md`, `supabase/`, `src/`, `scripts/`, and `node_modules/` are never published.

---

## Step 7: Auto-Rebuild Static HTML on Approval (Webhook → GitHub Action)

1. Create a GitHub Fine-Grained PAT scoped to `publicprrelease/publicprrelease.github.io` with **Contents: Read and write** and **Actions: Read and write**.
2. Deploy `trigger-rebuild` (`supabase/functions/trigger-rebuild/index.ts`):
   ```bash
   npx supabase secrets set \
     GITHUB_TOKEN="github_pat_..." \
     GITHUB_REPO="publicprrelease/publicprrelease.github.io" \
     WEBHOOK_SECRET="choose-a-long-random-secret"
   npx supabase functions deploy trigger-rebuild --no-verify-jwt
   ```
3. In **Database → Webhooks → Create a new hook**:
   - **Name:** `rebuild-on-release-change`
   - **Table:** `public.releases` *(public pending forms insert into `public.submissions`, so pending submissions never trigger rebuilds)*
   - **Events:** `Insert`, `Update`, `Delete`
   - **Type:** `Supabase Edge Functions` → `trigger-rebuild`
   - **HTTP Headers:** `x-webhook-secret: choose-a-long-random-secret`
4. Create a second webhook on `public.promotions` (`Insert`, `Update`, `Delete`) pointing to `trigger-rebuild` with the same `x-webhook-secret` header.

---

## Local Build & End-to-End Verification

```bash
npm run build
npm run preview
npm run test:e2e
```
