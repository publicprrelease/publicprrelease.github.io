-- =============================================================================
-- Public PR Release - Complete Supabase Schema & Row Level Security (RLS)
-- =============================================================================
-- Tables: admin_users, categories, companies, promotions, releases, submissions
-- RLS Rules:
--   * Public (anon/authenticated) can INSERT into `submissions` (status='pending')
--   * Public can SELECT only `releases` where status = 'approved'
--   * Public can SELECT `categories`, `companies`, and active `promotions`
--   * Only logged-in admin (`public.is_admin()`) can view pending/rejected
--     submissions and update, approve, edit, or delete releases/submissions.
-- Never expose your service_role key in frontend code.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Admin allowlist
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.admin_users au WHERE au.user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- 2. Helpers
CREATE OR REPLACE FUNCTION public.slugify(input text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(both '-' FROM regexp_replace(lower(coalesce(input, '')), '[^a-z0-9]+', '-', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 3. Categories table
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  slug text UNIQUE NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.categories (name, slug, description)
VALUES
  ('Technology', 'technology', 'Software, hardware, infrastructure, and engineering announcements.'),
  ('eCommerce', 'ecommerce', 'Online retail platforms, merchant tools, and commerce announcements.'),
  ('Real Estate', 'real-estate', 'Commercial, residential, and sustainable property developments.'),
  ('Business', 'business', 'Leadership appointments, partnerships, and corporate milestones.'),
  ('Health', 'health', 'Biotech, healthcare delivery, diagnostics, and public health news.'),
  ('Finance', 'finance', 'Fintech, banking, capital markets, and financial reporting.')
ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read categories" ON public.categories;
CREATE POLICY "Public can read categories"
  ON public.categories FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admin can manage categories" ON public.categories;
CREATE POLICY "Admin can manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 4. Companies table
CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  about text,
  website text CHECK (website IS NULL OR website = '' OR website ~* '^https?://'),
  logo_url text CHECK (logo_url IS NULL OR logo_url = '' OR logo_url ~* '^https?://'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_companies_updated_at ON public.companies;
CREATE TRIGGER trg_companies_updated_at
  BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read companies" ON public.companies;
CREATE POLICY "Public can read companies"
  ON public.companies FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admin can manage companies" ON public.companies;
CREATE POLICY "Admin can manage companies"
  ON public.companies FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 5. Promotions table (Sponsored blocks)
CREATE TABLE IF NOT EXISTS public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  text text NOT NULL CHECK (char_length(trim(text)) BETWEEN 2 AND 500),
  url text NOT NULL CHECK (url ~* '^https?://'),
  button_label text NOT NULL DEFAULT 'Learn More',
  image_url text CHECK (image_url IS NULL OR image_url = '' OR image_url ~* '^https?://'),
  placement text NOT NULL,
  pinned_category text,
  pinned_release_id uuid,
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promotions_valid_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

ALTER TABLE public.promotions ADD COLUMN IF NOT EXISTS button_label text NOT NULL DEFAULT 'Learn More';
ALTER TABLE public.promotions ADD COLUMN IF NOT EXISTS pinned_category text;
ALTER TABLE public.promotions ADD COLUMN IF NOT EXISTS pinned_release_id uuid;
ALTER TABLE public.promotions DROP CONSTRAINT IF EXISTS promotions_placement_check;
ALTER TABLE public.promotions
  ADD CONSTRAINT promotions_placement_check
  CHECK (placement IN ('homepage_banner', 'sidebar_card', 'sidebar', 'in_article', 'footer_strip', 'footer_banner', 'exit_intent'));

DROP TRIGGER IF EXISTS trg_promotions_updated_at ON public.promotions;
CREATE TRIGGER trg_promotions_updated_at
  BEFORE UPDATE ON public.promotions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active scheduled promotions" ON public.promotions;
CREATE POLICY "Public can view active scheduled promotions"
  ON public.promotions FOR SELECT TO anon, authenticated
  USING (
    (is_active = true AND (start_date IS NULL OR start_date <= now()) AND (end_date IS NULL OR end_date >= now()))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admin can manage promotions" ON public.promotions;
CREATE POLICY "Admin can manage promotions"
  ON public.promotions FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 6. Releases table (Published / Approved wire)
CREATE TABLE IF NOT EXISTS public.releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 8 AND 180),
  summary text NOT NULL CHECK (char_length(trim(summary)) BETWEEN 20 AND 450),
  body text NOT NULL CHECK (char_length(trim(body)) >= 80),
  category text NOT NULL REFERENCES public.categories(name) ON UPDATE CASCADE,
  category_id uuid REFERENCES public.categories(id),
  tags text[] NOT NULL DEFAULT '{}',
  company text NOT NULL CHECK (char_length(trim(company)) BETWEEN 2 AND 120),
  company_slug text NOT NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  company_about text,
  logo_url text CHECK (logo_url IS NULL OR logo_url = '' OR logo_url ~* '^https?://'),
  website text CHECK (website IS NULL OR website = '' OR website ~* '^https?://'),
  dateline text,
  contact_name text,
  contact_email text NOT NULL CHECK (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  image_url text CHECK (image_url IS NULL OR image_url = '' OR image_url ~* '^https?://'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_featured boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  allow_dofollow boolean NOT NULL DEFAULT false,
  promo_id uuid REFERENCES public.promotions(id) ON DELETE SET NULL,
  reviewed_by text,
  admin_notes text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.categories(id);
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS company_about text;
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS logo_url text;
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS reviewed_by text;

CREATE INDEX IF NOT EXISTS idx_releases_status_published ON public.releases (status, published_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_releases_category ON public.releases (category);
CREATE INDEX IF NOT EXISTS idx_releases_company_slug ON public.releases (company_slug);
CREATE INDEX IF NOT EXISTS idx_releases_tags ON public.releases USING gin (tags);

DROP TRIGGER IF EXISTS trg_releases_updated_at ON public.releases;
CREATE TRIGGER trg_releases_updated_at
  BEFORE UPDATE ON public.releases FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view approved releases" ON public.releases;
CREATE POLICY "Public can view approved releases"
  ON public.releases FOR SELECT TO anon, authenticated
  USING (status = 'approved' OR public.is_admin());

DROP POLICY IF EXISTS "Admin can insert releases" ON public.releases;
CREATE POLICY "Admin can insert releases"
  ON public.releases FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can update releases" ON public.releases;
CREATE POLICY "Admin can update releases"
  ON public.releases FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can delete releases" ON public.releases;
CREATE POLICY "Admin can delete releases"
  ON public.releases FOR DELETE TO authenticated
  USING (public.is_admin());

-- 7. Submissions table (Public intake queue -> synced to releases/companies on approval)
CREATE TABLE IF NOT EXISTS public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 60 AND 110),
  summary text NOT NULL CHECK (char_length(trim(summary)) BETWEEN 150 AND 300),
  body text NOT NULL CHECK (char_length(trim(body)) >= 80),
  category text NOT NULL REFERENCES public.categories(name) ON UPDATE CASCADE,
  tags text[] NOT NULL DEFAULT '{}',
  company text NOT NULL CHECK (char_length(trim(company)) BETWEEN 2 AND 120),
  company_about text,
  website text CHECK (website IS NULL OR website = '' OR website ~* '^https?://'),
  dateline text,
  contact_name text,
  contact_email text NOT NULL CHECK (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  logo_url text CHECK (logo_url IS NULL OR logo_url = '' OR logo_url ~* '^https?://'),
  image_url text CHECK (image_url IS NULL OR image_url = '' OR image_url ~* '^https?://'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes text,
  release_id uuid REFERENCES public.releases(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_submissions_status ON public.submissions (status, submitted_at DESC);

DROP TRIGGER IF EXISTS trg_submissions_updated_at ON public.submissions;
CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.submissions_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin boolean := public.is_admin();
  v_recent_email_count integer;
  v_recent_global_count integer;
  v_combined text;
  v_spam_terms text[] := ARRAY[
    'viagra', 'cialis', 'casino online', 'online gambling', 'porn', 'xxx',
    'payday loan', 'crypto giveaway', 'guaranteed profit', 'wire transfer scam',
    'buy followers', 'hacked account', 'darkweb', 'escort service'
  ];
  v_term text;
BEGIN
  NEW.title := trim(NEW.title);
  NEW.summary := trim(NEW.summary);
  NEW.body := trim(NEW.body);
  NEW.company := trim(NEW.company);
  NEW.contact_email := lower(trim(NEW.contact_email));

  IF NOT v_admin THEN
    NEW.status := 'pending';
    NEW.release_id := NULL;
    NEW.reviewed_at := NULL;
    NEW.admin_notes := NULL;

    SELECT count(*) INTO v_recent_email_count
    FROM public.submissions
    WHERE contact_email = NEW.contact_email AND submitted_at > now() - interval '1 hour';
    IF v_recent_email_count >= 3 THEN
      RAISE EXCEPTION 'Rate limit exceeded for this contact email.' USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*) INTO v_recent_global_count
    FROM public.submissions
    WHERE submitted_at > now() - interval '1 hour';
    IF v_recent_global_count >= 40 THEN
      RAISE EXCEPTION 'Submission queue is temporarily busy.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_combined := lower(NEW.title || ' ' || NEW.summary || ' ' || NEW.body || ' ' || NEW.company);
  FOREACH v_term IN ARRAY v_spam_terms LOOP
    IF position(v_term IN v_combined) > 0 THEN
      RAISE EXCEPTION 'Submission rejected by automated spam policy.' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  IF NEW.slug IS NULL OR trim(NEW.slug) = '' THEN
    NEW.slug := left(coalesce(nullif(public.slugify(NEW.title), ''), 'release'), 84) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  ELSE
    NEW.slug := public.slugify(NEW.slug);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_submissions_before_insert ON public.submissions;
CREATE TRIGGER trg_submissions_before_insert
  BEFORE INSERT ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.submissions_before_insert();

CREATE OR REPLACE FUNCTION public.sync_submission_on_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_slug text;
  v_company_id uuid;
  v_category_id uuid;
  v_rel_slug text;
  v_suffix integer := 1;
  v_new_release_id uuid;
BEGIN
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved' OR NEW.release_id IS NULL) THEN
    v_company_slug := coalesce(nullif(public.slugify(NEW.company), ''), 'company');

    INSERT INTO public.companies (name, slug, about, website, logo_url)
    VALUES (NEW.company, v_company_slug, NEW.company_about, NEW.website, NEW.logo_url)
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      about = coalesce(nullif(EXCLUDED.about, ''), public.companies.about),
      website = coalesce(nullif(EXCLUDED.website, ''), public.companies.website),
      logo_url = coalesce(nullif(EXCLUDED.logo_url, ''), public.companies.logo_url)
    RETURNING id INTO v_company_id;

    SELECT id INTO v_category_id FROM public.categories WHERE name = NEW.category LIMIT 1;

    IF NEW.release_id IS NOT NULL THEN
      UPDATE public.releases SET
        title = NEW.title,
        summary = NEW.summary,
        body = NEW.body,
        category = NEW.category,
        category_id = v_category_id,
        tags = NEW.tags,
        company = NEW.company,
        company_slug = v_company_slug,
        company_id = v_company_id,
        company_about = NEW.company_about,
        logo_url = NEW.logo_url,
        website = NEW.website,
        dateline = NEW.dateline,
        contact_name = NEW.contact_name,
        contact_email = NEW.contact_email,
        image_url = NEW.image_url,
        status = 'approved',
        published_at = coalesce(published_at, now())
      WHERE id = NEW.release_id;
    ELSE
      v_rel_slug := coalesce(nullif(public.slugify(NEW.slug), ''), public.slugify(NEW.title), 'release');
      WHILE EXISTS (SELECT 1 FROM public.releases WHERE slug = v_rel_slug) LOOP
        v_suffix := v_suffix + 1;
        v_rel_slug := left(public.slugify(NEW.title), 80) || '-' || v_suffix::text;
      END LOOP;

      INSERT INTO public.releases (
        slug, title, summary, body, category, category_id, tags,
        company, company_slug, company_id, company_about, logo_url,
        website, dateline, contact_name, contact_email, image_url,
        status, submitted_at, published_at
      )
      VALUES (
        v_rel_slug, NEW.title, NEW.summary, NEW.body, NEW.category, v_category_id, NEW.tags,
        NEW.company, v_company_slug, v_company_id, NEW.company_about, NEW.logo_url,
        NEW.website, NEW.dateline, NEW.contact_name, NEW.contact_email, NEW.image_url,
        'approved', NEW.submitted_at, now()
      )
      RETURNING id INTO v_new_release_id;

      UPDATE public.submissions SET release_id = v_new_release_id, reviewed_at = now() WHERE id = NEW.id;
    END IF;
  ELSIF NEW.status = 'rejected' AND NEW.release_id IS NOT NULL THEN
    UPDATE public.releases SET status = 'rejected' WHERE id = NEW.release_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_submission_on_review ON public.submissions;
CREATE TRIGGER trg_sync_submission_on_review
  AFTER UPDATE ON public.submissions FOR EACH ROW EXECUTE FUNCTION public.sync_submission_on_review();

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can submit pending submissions" ON public.submissions;
CREATE POLICY "Public can submit pending submissions"
  ON public.submissions FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND release_id IS NULL AND reviewed_at IS NULL);

DROP POLICY IF EXISTS "Admin can read submissions" ON public.submissions;
CREATE POLICY "Admin can read submissions"
  ON public.submissions FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admin can update submissions" ON public.submissions;
CREATE POLICY "Admin can update submissions"
  ON public.submissions FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can delete submissions" ON public.submissions;
CREATE POLICY "Admin can delete submissions"
  ON public.submissions FOR DELETE TO authenticated
  USING (public.is_admin());

-- 8. Storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('release-images', 'release-images', true, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public can read release images" ON storage.objects;
CREATE POLICY "Public can read release images"
  ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'release-images');

DROP POLICY IF EXISTS "Public can upload submission images" ON storage.objects;
CREATE POLICY "Public can upload submission images"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'release-images' AND (name LIKE 'submissions/%' OR public.is_admin()));

DROP POLICY IF EXISTS "Admin can manage release images" ON storage.objects;
CREATE POLICY "Admin can manage release images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'release-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'release-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admin can delete release images" ON storage.objects;
CREATE POLICY "Admin can delete release images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'release-images' AND public.is_admin());

-- Optional image alt text and credit line for release images
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.releases ADD COLUMN IF NOT EXISTS image_credit text;
