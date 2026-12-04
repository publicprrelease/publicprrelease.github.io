-- =============================================================================
-- Public PR Release - Supabase Postgres Schema, Triggers, RLS & Storage Policies
-- =============================================================================
-- Run this entire script in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- Never expose your service_role key in frontend code or GitHub repositories.
-- =============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Admin allowlist table ("my account only")
-- After creating your Auth user in Supabase, insert your user_id & email here.
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
-- No public RLS policies on admin_users: only service_role / SQL Editor manages it.

-- 3. Admin check helper (SECURITY DEFINER so RLS can verify without exposing admin_users)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- 4. Utility functions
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

-- 5. Promotions table (Sponsored blocks managed by admin)
CREATE TABLE IF NOT EXISTS public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  text text NOT NULL CHECK (char_length(trim(text)) BETWEEN 2 AND 500),
  url text NOT NULL CHECK (url ~* '^https?://'),
  image_url text CHECK (image_url IS NULL OR image_url = '' OR image_url ~* '^https?://'),
  placement text NOT NULL CHECK (placement IN ('sidebar', 'in_article', 'footer_banner', 'exit_intent')),
  start_date timestamptz,
  end_date timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promotions_valid_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);

DROP TRIGGER IF EXISTS trg_promotions_updated_at ON public.promotions;
CREATE TRIGGER trg_promotions_updated_at
  BEFORE UPDATE ON public.promotions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active scheduled promotions" ON public.promotions;
CREATE POLICY "Public can view active scheduled promotions"
  ON public.promotions
  FOR SELECT
  TO anon, authenticated
  USING (
    (
      is_active = true
      AND (start_date IS NULL OR start_date <= now())
      AND (end_date IS NULL OR end_date >= now())
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admin can insert promotions" ON public.promotions;
CREATE POLICY "Admin can insert promotions"
  ON public.promotions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can update promotions" ON public.promotions;
CREATE POLICY "Admin can update promotions"
  ON public.promotions
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can delete promotions" ON public.promotions;
CREATE POLICY "Admin can delete promotions"
  ON public.promotions
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 6. Releases table
CREATE TABLE IF NOT EXISTS public.releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 8 AND 180),
  summary text NOT NULL CHECK (char_length(trim(summary)) BETWEEN 20 AND 450),
  body text NOT NULL CHECK (char_length(trim(body)) >= 80),
  category text NOT NULL CHECK (category IN ('Technology', 'eCommerce', 'Real Estate', 'Business', 'Health', 'Finance')),
  tags text[] NOT NULL DEFAULT '{}',
  company text NOT NULL CHECK (char_length(trim(company)) BETWEEN 2 AND 120),
  company_slug text NOT NULL,
  website text CHECK (website IS NULL OR website = '' OR website ~* '^https?://'),
  dateline text,
  contact_name text,
  contact_email text NOT NULL CHECK (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  image_url text CHECK (image_url IS NULL OR image_url = '' OR image_url ~* '^https?://'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_featured boolean NOT NULL DEFAULT false,
  allow_dofollow boolean NOT NULL DEFAULT false,
  promo_id uuid REFERENCES public.promotions(id) ON DELETE SET NULL,
  admin_notes text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_releases_status_published
  ON public.releases (status, published_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_releases_category
  ON public.releases (category);
CREATE INDEX IF NOT EXISTS idx_releases_company_slug
  ON public.releases (company_slug);
CREATE INDEX IF NOT EXISTS idx_releases_tags
  ON public.releases USING gin (tags);

DROP TRIGGER IF EXISTS trg_releases_updated_at ON public.releases;
CREATE TRIGGER trg_releases_updated_at
  BEFORE UPDATE ON public.releases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 7. Server-side submission guard: slug generation, spam check, rate limit, status lock
CREATE OR REPLACE FUNCTION public.releases_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin boolean := public.is_admin();
  v_base_slug text;
  v_candidate text;
  v_suffix integer := 1;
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
  -- Trim key fields
  NEW.title := trim(NEW.title);
  NEW.summary := trim(NEW.summary);
  NEW.body := trim(NEW.body);
  NEW.company := trim(NEW.company);
  NEW.contact_email := lower(trim(NEW.contact_email));
  NEW.company_slug := coalesce(nullif(public.slugify(NEW.company), ''), 'company');

  -- Enforce safe defaults for non-admin submissions
  IF NOT v_admin THEN
    NEW.status := 'pending';
    NEW.is_featured := false;
    NEW.allow_dofollow := false;
    NEW.promo_id := NULL;
    NEW.published_at := NULL;
    NEW.admin_notes := NULL;

    -- Rate limit: max 3 submissions per email per hour, max 40 anonymous submissions per hour globally
    SELECT count(*) INTO v_recent_email_count
    FROM public.releases
    WHERE contact_email = NEW.contact_email
      AND submitted_at > now() - interval '1 hour';

    IF v_recent_email_count >= 3 THEN
      RAISE EXCEPTION 'Rate limit exceeded for this contact email. Please wait before submitting another release.'
        USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*) INTO v_recent_global_count
    FROM public.releases
    WHERE submitted_at > now() - interval '1 hour';

    IF v_recent_global_count >= 40 THEN
      RAISE EXCEPTION 'Submission queue is temporarily busy. Please try again shortly.'
        USING ERRCODE = 'P0001';
    END IF;
  ELSE
    IF NEW.status = 'approved' AND NEW.published_at IS NULL THEN
      NEW.published_at := now();
    END IF;
  END IF;

  -- Basic spam term filter
  v_combined := lower(NEW.title || ' ' || NEW.summary || ' ' || NEW.body || ' ' || NEW.company);
  FOREACH v_term IN ARRAY v_spam_terms LOOP
    IF position(v_term IN v_combined) > 0 THEN
      RAISE EXCEPTION 'Submission rejected by automated spam policy.'
        USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  -- Generate unique slug
  v_base_slug := coalesce(nullif(public.slugify(coalesce(nullif(NEW.slug, ''), NEW.title)), ''), 'release');
  v_base_slug := left(v_base_slug, 90);
  v_candidate := v_base_slug;

  WHILE EXISTS (SELECT 1 FROM public.releases WHERE slug = v_candidate) LOOP
    v_suffix := v_suffix + 1;
    v_candidate := left(v_base_slug, 84) || '-' || v_suffix::text;
  END LOOP;
  NEW.slug := v_candidate;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_releases_before_insert ON public.releases;
CREATE TRIGGER trg_releases_before_insert
  BEFORE INSERT ON public.releases
  FOR EACH ROW
  EXECUTE FUNCTION public.releases_before_insert();

CREATE OR REPLACE FUNCTION public.releases_before_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.company_slug := coalesce(nullif(public.slugify(NEW.company), ''), 'company');
  IF NEW.status = 'approved' AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_releases_before_update ON public.releases;
CREATE TRIGGER trg_releases_before_update
  BEFORE UPDATE ON public.releases
  FOR EACH ROW
  EXECUTE FUNCTION public.releases_before_update();

-- 8. Row Level Security on releases
ALTER TABLE public.releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view approved releases" ON public.releases;
CREATE POLICY "Public can view approved releases"
  ON public.releases
  FOR SELECT
  TO anon, authenticated
  USING (status = 'approved' OR public.is_admin());

DROP POLICY IF EXISTS "Anyone can submit pending release" ON public.releases;
CREATE POLICY "Anyone can submit pending release"
  ON public.releases
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    (
      status = 'pending'
      AND is_featured = false
      AND allow_dofollow = false
      AND promo_id IS NULL
      AND published_at IS NULL
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admin can update releases" ON public.releases;
CREATE POLICY "Admin can update releases"
  ON public.releases
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can delete releases" ON public.releases;
CREATE POLICY "Admin can delete releases"
  ON public.releases
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 9. Storage bucket for release & promo images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'release-images',
  'release-images',
  true,
  2097152, -- 2 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public can read release images" ON storage.objects;
CREATE POLICY "Public can read release images"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'release-images');

DROP POLICY IF EXISTS "Public can upload submission images" ON storage.objects;
CREATE POLICY "Public can upload submission images"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    bucket_id = 'release-images'
    AND (name LIKE 'submissions/%' OR public.is_admin())
  );

DROP POLICY IF EXISTS "Admin can update release images" ON storage.objects;
CREATE POLICY "Admin can update release images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'release-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'release-images' AND public.is_admin());

DROP POLICY IF EXISTS "Admin can delete release images" ON storage.objects;
CREATE POLICY "Admin can delete release images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'release-images' AND public.is_admin());
