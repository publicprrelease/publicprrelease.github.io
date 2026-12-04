# Public PR Release — Step-by-Step Setup Guide

Follow these steps in order to connect Supabase (Postgres, Auth, Storage, Webhook) and deploy the static site to GitHub Pages.

> **Security Rule:** Never put your Supabase `service_role` key in `config.js`, GitHub Actions, or any frontend file. Only use `SUPABASE_URL` and the public `SUPABASE_ANON_KEY` (`anon` / publishable key).

---

## Step 1: Create a Supabase Project

1. Sign in to [https://supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Choose an organization, enter a project name (for example, `publicprrelease`), set a strong database password, and select a region close to your readers.
3. Wait for provisioning to finish, then open **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`, looks like `https://abcdefghijklmno.supabase.co`)
   - **anon / public key** (`SUPABASE_ANON_KEY`)

---

## Step 2: Run the SQL Schema & Row Level Security (RLS)

1. In your Supabase dashboard, open **SQL Editor → New query**.
2. Open [`supabase/schema.sql`](supabase/schema.sql) from this repository, copy its entire contents, paste into the SQL Editor, and click **Run**.
   This creates:
   - `public.releases` (with server-side slug generation, rate limiting, spam-word checks, and `status = 'pending'` lock for public inserts)
   - `public.promotions` (for your `Sponsored` blocks)
   - `public.admin_users` & `public.is_admin()` (`SECURITY DEFINER` check)
   - Row Level Security policies on `releases`, `promotions`, and `admin_users`
   - Public storage bucket `release-images` (2 MB limit, PNG/JPG/WebP/GIF) and storage RLS policies
3. *(Optional but recommended)* To populate the 3 sample approved releases and sample promo blocks in Supabase, open a new SQL query, paste [`supabase/seed.sql`](supabase/seed.sql), and click **Run**.

---

## Step 3: Verify Row Level Security (RLS)

In **Database → Tables**, confirm the **RLS Enabled** badge is active on:
- `public.releases`
- `public.promotions`
- `public.admin_users`

Also check **Storage → Buckets → `release-images` → Policies** to confirm:
- Public (`anon`) can `SELECT` images and `INSERT` only under `submissions/...`
- Only `public.is_admin()` can `UPDATE` or `DELETE` images

---

## Step 4: Create Your Admin Account ("My Account Only")

1. In Supabase Dashboard, go to **Authentication → Providers → Email**:
   - Ensure **Email** is enabled.
   - *(Recommended)* Go to **Authentication → Sign In / Providers** (or **Auth Settings**) and **disable "Allow new users to sign up"** so nobody else can register an account on your Auth project.
2. Go to **Authentication → Users → Add user → Create new user**:
   - Enter your admin email and a strong password, check **Auto Confirm User**, and click **Create user**.
3. Copy your new user's **User UID** from the Users table, then run this in **SQL Editor**:
   ```sql
   INSERT INTO public.admin_users (user_id, email)
   VALUES ('YOUR-USER-UUID-HERE', 'your-admin-email@example.com');
   ```
   Only users listed in `public.admin_users` pass `public.is_admin()` and can view pending/rejected releases, approve/edit releases, toggle `allow_dofollow`, or manage promotions.

---

## Step 5: Add Supabase Keys to `config.js`

1. Open [`config.js`](config.js) in the root of this repository (you can also reference [`config.example.js`](config.example.js)).
2. Fill in your **Project URL** and **anon public key**:
   ```js
   window.PPR_CONFIG = {
     SUPABASE_URL: "https://your-project-ref.supabase.co",
     SUPABASE_ANON_KEY: "your-public-anon-key",
     SITE_URL: "https://publicprrelease.github.io",
     SITE_NAME: "Public PR Release"
   };
   ```
3. *(Optional alternative for CI)* You can also set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in GitHub under **Settings → Secrets and variables → Actions → Variables** if you prefer not to commit `config.js` values. Never store `service_role` in either place.

---

## Step 6: Enable GitHub Pages & Deploy

1. Push your repository changes to the `main` branch on GitHub (`publicprrelease/publicprrelease.github.io`).
2. On GitHub, open **Settings → Pages**:
   - Under **Build and deployment → Source**, select **GitHub Actions**.
3. Open the **Actions** tab and verify that **Build and Deploy to GitHub Pages** completes cleanly.
4. Visit `https://publicprrelease.github.io/` and verify:
   - Homepage loads with your releases, categories, and search
   - `/submit/` submits a test release with status `"pending"`
   - `/admin/` logs in with your admin email/password and shows the pending release

---

## Step 7: Auto-Rebuild Static HTML on Approval (Supabase Webhook → GitHub Action)

When you approve or edit a release in `/admin/`, a database webhook triggers `.github/workflows/deploy.yml` so new static `/releases/<slug>/index.html`, `sitemap.xml`, `rss.xml`, and `llms.txt` files are pre-rendered for search engines and AI crawlers.

1. **Create a GitHub Fine-Grained Personal Access Token (PAT):**
   - GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
   - Repository access: **Only select repositories** → `publicprrelease/publicprrelease.github.io`
   - Permissions: **Contents: Read and write** (required to trigger `repository_dispatch`) and **Actions: Read and write**
   - Copy the generated token.

2. **Deploy the Edge Function (`supabase/functions/trigger-rebuild/index.ts`):**
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase secrets set \
     GITHUB_TOKEN="github_pat_..." \
     GITHUB_REPO="publicprrelease/publicprrelease.github.io" \
     WEBHOOK_SECRET="choose-a-long-random-secret"
   npx supabase functions deploy trigger-rebuild --no-verify-jwt
   ```

3. **Create the Database Webhooks in Supabase Dashboard:**
   - Go to **Database → Webhooks → Create a new hook**:
     - **Name:** `rebuild-on-release-change`
     - **Table:** `public.releases`
     - **Events:** `Update`, `Delete` *(leave `Insert` unchecked so pending public submissions do not trigger rebuilds)*
     - **Type:** `Supabase Edge Functions` → select `trigger-rebuild`
     - **HTTP Headers:** Add `x-webhook-secret: choose-a-long-random-secret`
   - Create a second webhook on `public.promotions` (`Insert`, `Update`, `Delete`) pointing to the same `trigger-rebuild` function so promo changes also rebuild static HTML.

4. **Test the full loop:**
   Submit a release at `/submit/` → sign in at `/admin/` → click **Approve** → check the **Actions** tab on GitHub to watch the static site rebuild and publish `/releases/<your-slug>/`.

---

## Local Development & Verification

```bash
# Build static output into ./dist
npm run build

# Serve ./dist locally at http://127.0.0.1:4321
npm run preview

# Run the automated end-to-end test (submit -> approve -> publish + SEO checks)
npm run test:e2e
```
