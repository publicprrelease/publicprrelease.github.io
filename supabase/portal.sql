-- NewsPRly portal tables: sections, authors, news articles, newsletter list.
-- Safe to run on an existing install: every object is created only if missing.
-- Run after supabase/schema.sql (it reuses public.is_admin()).
--
-- The static build reads content/ first and merges published rows from these
-- tables on top, exactly the way releases already work. So the site keeps
-- building from the repository even if Supabase is empty or unreachable.

-- 1. Sections ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  kind text NOT NULL DEFAULT 'news',        -- news | hub | releases | city
  parent_slug text,                          -- city sections point at city-guides
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sections are public" ON public.categories;
CREATE POLICY "Sections are public" ON public.categories FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage sections" ON public.categories;
CREATE POLICY "Admins manage sections" ON public.categories FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.categories (slug, name, description, kind, sort_order) VALUES
  ('market-news', 'Market News', 'Prices, absorption, launches and the numbers behind the Indian property market.', 'news', 10),
  ('project-launches', 'Project Launches', 'New residential and commercial launches, what is on offer and the RERA status of each one.', 'news', 20),
  ('policy-rera', 'Policy & RERA', 'RERA orders, state policy, stamp duty, taxation and the rules that decide what a buyer can do.', 'news', 30),
  ('city-guides', 'City Guides', 'Neighbourhood reporting for Gurgaon, Noida, Delhi NCR, Mumbai and Bengaluru.', 'hub', 40),
  ('home-buying-tips', 'Home Buying Tips', 'Paperwork, site checks, home loans and the practical side of buying a home in India.', 'news', 50),
  ('press-releases', 'Press Releases', 'Company announcements, published as filed and clearly labelled as press releases.', 'releases', 60),
  ('gurgaon', 'Gurgaon', 'Property coverage for Gurgaon.', 'city', 41),
  ('noida', 'Noida', 'Property coverage for Noida.', 'city', 42),
  ('delhi-ncr', 'Delhi NCR', 'Property coverage for Delhi NCR.', 'city', 43),
  ('mumbai', 'Mumbai', 'Property coverage for Mumbai.', 'city', 44),
  ('bengaluru', 'Bengaluru', 'Property coverage for Bengaluru.', 'city', 45)
ON CONFLICT (slug) DO NOTHING;

-- 2. Authors ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.authors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  role text,
  bio text,
  photo text,
  linkedin text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.authors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authors are public" ON public.authors;
CREATE POLICY "Authors are public" ON public.authors FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage authors" ON public.authors;
CREATE POLICY "Admins manage authors" ON public.authors FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO public.authors (slug, name, role, bio, photo) VALUES
  ('newsprly-desk', 'NewsPRly Desk', 'Editorial Desk',
   'The NewsPRly editorial desk writes and edits market, policy and city coverage for Indian real estate. This is the default byline while the named reporting team is being appointed.',
   '/assets/img/authors/newsprly-desk.svg')
ON CONFLICT (slug) DO NOTHING;

-- 3. News articles ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  dek text,
  category text NOT NULL,                    -- category slug
  author text NOT NULL DEFAULT 'newsprly-desk', -- author slug
  body text NOT NULL,
  image_url text,
  image_alt text,
  image_credit text,
  tags text[] NOT NULL DEFAULT '{}',
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz,
  is_featured boolean NOT NULL DEFAULT false,
  is_trending boolean NOT NULL DEFAULT false,
  is_sponsored boolean NOT NULL DEFAULT false,
  is_sample boolean NOT NULL DEFAULT false,
  seo_title text,
  seo_description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS articles_status_published_idx ON public.articles (status, published_at DESC);
CREATE INDEX IF NOT EXISTS articles_category_idx ON public.articles (category);

ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;

-- Published stories are public; drafts are visible to the admin only.
DROP POLICY IF EXISTS "Published articles are public" ON public.articles;
CREATE POLICY "Published articles are public" ON public.articles FOR SELECT
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage articles" ON public.articles;
CREATE POLICY "Admins manage articles" ON public.articles FOR ALL
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4. Newsletter list -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  source text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Anyone may subscribe; only the admin may read the list back.
DROP POLICY IF EXISTS "Anyone can subscribe" ON public.newsletter_subscribers;
CREATE POLICY "Anyone can subscribe" ON public.newsletter_subscribers FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Admins read subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Admins read subscribers" ON public.newsletter_subscribers FOR SELECT
  USING (public.is_admin());
