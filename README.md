# Public PR Release

An independent, free press release distribution wire built with semantic static HTML/CSS/vanilla JS, pre-rendered via GitHub Actions for GitHub Pages. Content lives in the repository and is edited through a free git-based CMS; Supabase is an optional add-on, not a requirement.

## Key Features
- **Public Wire & Discovery**: Featured announcements, category archives (`Technology`, `eCommerce`, `Real Estate`, `Business`, `Health`, `Finance`), topic tags, company pages, monthly archives, RSS 2.0 feed, and instant search.
- **Free No-Login Submission (`/submit/`)**: Rich-text editor, image upload to Supabase Storage, honeypot trap, rate limiting, and automated spam keyword checks. All public submissions enter as `status = "pending"`.
- **Private Editor Desk (`/admin/`)**: Single-admin Supabase Auth login (`public.is_admin()`), pending/approved/rejected queues, full field editing before or after approval, featured flag, per-release `nofollow` / `dofollow` toggle (one dofollow-free link policy), and Sponsored Promotion Manager (`sidebar`, `in_article` after paragraph 2, `footer_banner`, `exit_intent`, date scheduling, and release-specific promo attachment).
- **SEO & AI Visibility**: Pre-rendered static HTML per release, one `<h1>` per page, canonical URLs, `NewsArticle` + `Organization` + `BreadcrumbList` JSON-LD, `sitemap.xml`, `robots.txt`, `rss.xml`, and `llms.txt`.

## Editing Content
Releases and promotions are plain files in `content/`, and images live in `src/assets/img/releases/`. The editor is Pages CMS, configured by [`.pages.yml`](.pages.yml). See [CMS.md](CMS.md) for the one-time sign-in and everyday use.

## Quick Start
See [SETUP.md](SETUP.md) for the complete step-by-step guide to creating your Supabase project, applying [`supabase/schema.sql`](supabase/schema.sql), configuring [`config.js`](config.js), and deploying to GitHub Pages.
