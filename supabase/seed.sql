-- =============================================================================
-- Public PR Release - Optional Initial Promotions Seed (Meetanshi, Max Estates, ORA)
-- =============================================================================
-- Note: Demo releases live only in seed/sample-releases.json until you approve real
-- releases in Supabase. Once you approve real releases in Supabase, the live
-- build uses your real Supabase releases automatically!
-- =============================================================================

INSERT INTO public.promotions (id, title, text, url, button_label, image_url, placement, pinned_category, is_active)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'Meetanshi Magento & Shopify Extensions',
    'Magento 2 extensions, Shopify apps and ecommerce development services.',
    'https://meetanshi.com/',
    'Explore Meetanshi',
    NULL,
    'sidebar_card',
    'eCommerce',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Max Estates',
    'Commercial and residential developments in Delhi NCR, built around well-being.',
    'https://maxestates.in/',
    'View Max Estates',
    NULL,
    'in_article',
    'Real Estate',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'ORA Group',
    'Mumbai-based group with interests in real estate, land development, education, hospitality and warehousing.',
    'https://ora.in/',
    'Visit ORA',
    NULL,
    'footer_strip',
    NULL,
    true
  )
ON CONFLICT (id) DO NOTHING;
