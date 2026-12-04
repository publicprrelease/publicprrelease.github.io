-- =============================================================================
-- Public PR Release - Optional Sample Seed Data (3 Approved Releases + Promos)
-- =============================================================================

INSERT INTO public.promotions (id, title, text, url, button_label, image_url, placement, pinned_category, is_active)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'Meetanshi Magento & Shopify Extensions',
    'Trusted ecommerce extensions, payment integrations, and performance tools built for growing online stores.',
    'https://meetanshi.com/',
    'Explore Extensions',
    'https://publicprrelease.github.io/assets/img/promo-meetanshi.svg',
    'sidebar_card',
    'eCommerce',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'Max Estates Commercial & Residential Developments',
    'Explore sustainable Grade-A workspaces and thoughtfully planned residential communities across NCR.',
    'https://maxestates.in/',
    'View Properties',
    'https://publicprrelease.github.io/assets/img/promo-max-estates.svg',
    'in_article',
    'Real Estate',
    true
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'Ora Digital Workspace & Wellness',
    'Discover modern design-led solutions from Ora built for focused teams and everyday clarity.',
    'https://ora.example.com/',
    'Discover Ora',
    'https://publicprrelease.github.io/assets/img/promo-ora.svg',
    'footer_strip',
    NULL,
    true
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.releases (
  id, slug, title, summary, body, category, tags, company, company_slug, company_about,
  website, dateline, contact_name, contact_email, image_url,
  status, is_featured, allow_dofollow, promo_id, submitted_at, published_at
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    'veridian-grid-launches-substation-telemetry-platform-for-municipal-utilities',
    'Veridian Grid Launches Open Substation Telemetry Platform for Municipal Utilities',
    'New edge monitoring software reduces transformer fault detection times by 62 percent across regional distribution networks without proprietary hardware lock-in.',
    '<p><strong>AUSTIN, TX</strong> — Veridian Grid Inc. today announced the general availability of GridPulse 3.0, an open-standards telemetry platform built specifically for municipal electric utilities and rural cooperatives managing aging distribution substations.</p><p>Unlike legacy supervisory systems that require specialized gateway appliances, GridPulse runs on existing industrial Linux controllers and translates Modbus, DNP3, and IEC 61850 streams into unified health diagnostics. Early pilot deployments across four regional utilities recorded a 62 percent reduction in fault isolation time during peak summer load events.</p><h2>Designed for Small Engineering Teams</h2><p>Utility operators frequently manage hundreds of feeder lines with lean field crews. GridPulse surfaces early thermal drift, harmonic distortion, and tap-changer wear alerts directly inside standard maintenance ticketing workflows, allowing crews to schedule preventive servicing before an outage occurs.</p><blockquote><p>"Municipal utilities shouldn''t have to replace functional switchgear just to gain real-time visibility," said Priya Nair, Chief Engineer at Veridian Grid. "Our goal was to make diagnostics portable, auditable, and affordable on a municipal budget."</p></blockquote><p>GridPulse 3.0 is available immediately for pilot evaluation, with full documentation and compliance audit logs included for NERC-aligned reporting.</p>',
    'Technology',
    ARRAY['Energy Tech', 'Infrastructure', 'IoT', 'Smart Grid'],
    'Veridian Grid Inc.',
    'veridian-grid-inc',
    'Veridian Grid Inc. develops open-standards telemetry and grid reliability software for municipal utilities, public power agencies, and rural electric cooperatives across North America.',
    'https://veridiangrid.example.com/',
    'AUSTIN, TX',
    'Marcus Chen',
    'press@veridiangrid.example.com',
    'https://publicprrelease.github.io/assets/img/sample-tech.svg',
    'approved',
    true,
    false,
    NULL,
    '2026-11-28T09:15:00Z',
    '2026-11-28T14:00:00Z'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    'kestrel-commerce-introduces-zero-script-checkout-accessibility-auditor',
    'Kestrel Commerce Introduces Zero-Script Checkout Accessibility Auditor for Online Retailers',
    'Mid-market merchants can now verify WCAG 2.2 AA compliance across multi-step cart, shipping, and payment flows prior to seasonal traffic peaks.',
    '<p><strong>PORTLAND, OR</strong> — Kestrel Commerce today introduced CheckoutCheck, an automated accessibility verification suite tailored to independent and mid-market online storefronts preparing for peak retail seasons.</p><p>While storefront homepages are regularly tested, checkout funnels often break keyboard navigation, screen-reader focus management, and high-contrast form validation whenever third-party shipping or tax calculators update. CheckoutCheck simulates real assistive-technology journeys across desktop and mobile viewports and flags regressions before code reaches production.</p><h2>Built for Fast Merchant Adoption</h2><p>Store engineering teams can connect CheckoutCheck to staging URLs or continuous integration pipelines without embedding third-party tracking scripts on live customer sessions. Detailed remediation reports map each barrier directly to WCAG 2.2 success criteria and European Accessibility Act guidelines.</p><ul><li>Automated keyboard trap and focus-order verification across payment iframes</li><li>Color-contrast checks for dynamic discount badges and error banners</li><li>Exportable compliance summaries for procurement and legal review</li></ul><p>Merchants can request sandbox access starting today through the Kestrel Commerce developer portal.</p>',
    'eCommerce',
    ARRAY['Retail Tech', 'Accessibility', 'Checkout', 'SaaS'],
    'Kestrel Commerce',
    'kestrel-commerce',
    'Kestrel Commerce builds automated quality assurance and accessibility compliance tools for independent ecommerce brands and digital agencies.',
    'https://kestrelcommerce.example.com/',
    'PORTLAND, OR',
    'Elena Rostova',
    'media@kestrelcommerce.example.com',
    'https://publicprrelease.github.io/assets/img/sample-ecommerce.svg',
    'approved',
    false,
    false,
    '11111111-1111-4111-8111-111111111101',
    '2026-11-30T11:30:00Z',
    '2026-11-30T16:45:00Z'
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    'northbridge-urban-breaks-ground-on-net-zero-mixed-use-district-in-pune',
    'Northbridge Urban Breaks Ground on Net-Zero Mixed-Use District in Pune',
    'The 1.4-million-square-foot campus integrates passive solar shading, rainwater harvesting, and flexible commercial floorplates targeted for Q4 2028 handover.',
    '<p><strong>PUNE, INDIA</strong> — Northbridge Urban Developments today announced the groundbreaking of The Baner Commons, a 1.4-million-square-foot mixed-use commercial and civic campus engineered to achieve IGBC Platinum and net-zero operational water certification.</p><p>Designed in collaboration with regional climate engineers, the district pairs shaded pedestrian courtyards with high-efficiency chilled-beam HVAC systems and rooftop solar arrays sized to offset 38 percent of daytime base load. Roughly 40 percent of the site footprint is dedicated to permeable landscaped public plazas and native tree cover.</p><h2>Flexible Workspaces and Transit Links</h2><p>The initial phase comprises two Grade-A office towers featuring column-free 28,000-square-foot floorplates, ground-floor neighborhood retail, and direct sheltered walkways connecting to upcoming metro feeder routes.</p><p>"Employers and residents alike expect measurable environmental performance alongside everyday convenience," said Vikram Deshmukh, Managing Director at Northbridge Urban. "By locking in passive cooling and water recycling during structural design, operating costs stay predictable for tenants over the long term."</p><p>Leasing inquiries for Phase I commercial suites open in Q1 2027, with initial occupancy scheduled for late 2028.</p>',
    'Real Estate',
    ARRAY['Commercial Real Estate', 'Green Building', 'Urban Development', 'Sustainability'],
    'Northbridge Urban Developments',
    'northbridge-urban-developments',
    'Northbridge Urban Developments plans and delivers low-carbon commercial campuses and transit-oriented urban districts across major Indian metropolitan corridors.',
    'https://northbridgeurban.example.com/',
    'PUNE, INDIA',
    'Ananya Kulkarni',
    'communications@northbridgeurban.example.com',
    'https://publicprrelease.github.io/assets/img/sample-realestate.svg',
    'approved',
    false,
    false,
    '11111111-1111-4111-8111-111111111102',
    '2026-12-02T08:00:00Z',
    '2026-12-02T12:15:00Z'
  )
ON CONFLICT (slug) DO NOTHING;
