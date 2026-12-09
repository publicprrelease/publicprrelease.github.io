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
    'Trusted ecommerce extensions, payment integrations, and performance tools built for growing online stores.',
    'https://meetanshi.com/',
    'Explore Meetanshi',
    NULL,
    'sidebar_card',
    'eCommerce',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Max Estates Commercial & Residential Developments',
    'Explore sustainable Grade-A workspaces and thoughtfully planned residential communities across NCR.',
    'https://maxestates.in/',
    'View Max Estates',
    NULL,
    'in_article',
    'Real Estate',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'ORA',
    'Discover modern solutions from ORA. Update your exact destination URL in Admin.',
    'https://publicprrelease.github.io/#todo-ora-url',
    'Visit ORA',
    NULL,
    'footer_strip',
    NULL,
    true
  )
ON CONFLICT (id) DO NOTHING;
