// NewsPRly site settings. Fill these in, then rebuild.
// NEVER put your Supabase service_role key or Turnstile secret key in this file.
//
// Values left empty are treated as "not configured": the build drops the related
// copy from the page instead of publishing placeholder text. The build fails if a
// placeholder such as "TODO" or "yourdomain.com" reaches the output.
window.PPR_CONFIG = {
  SUPABASE_URL: "", // Supabase Project URL (https://xxxxx.supabase.co)
  SUPABASE_ANON_KEY: "", // Supabase public anon key (NEVER service_role)
  TURNSTILE_SITE_KEY: "0x4AAAAAAGzueqG2EMZ9n7-6", // Cloudflare Turnstile site key (public; the secret lives on the intake Worker)
  SUBMIT_ENDPOINT: "https://pr-submit.aman-hyvikk.workers.dev", // Intake Worker URL (cloudflare/d1-submit). Set and the form posts there.
  APPROVED_SHEET_ID: "1Li_Ewch1ScSH2RqGkaz3gGHyhJkCqZMVek5WwqiPQ68", // Public read-only sheet of approved rows; the build publishes these
  SITE_URL: "https://publicprrelease.github.io",
  SITE_NAME: "NewsPRly", // Masthead, logo, title tags, schema and llms.txt
  SITE_TAGLINE: "Real Estate News & Free Press Release Distribution",
  SITE_DESCRIPTION:
    "Real estate news, city guides and free press releases for Indian property markets: Gurgaon, Noida, Delhi NCR, Mumbai, Bengaluru, Pune, Jaipur and Ahmedabad.",
  SITE_LOGO_URL: "", // Optional: /assets/img/logo.svg or an https URL; the built-in mark is used when empty
  EDITOR_NAME: "", // Editor for the footer and bylines. Falls back to "Editorial Desk"
  CONTACT_EMAIL: "deskpr@zohomail.in", // Editorial email address
  OFFICE_ADDRESS: "", // Postal address, e.g. "12 Example Road, Gurugram, Haryana 122001, India"
  NEWSLETTER_ENDPOINT: "" // Form action for the newsletter signup; the sidebar shows a contact link until this is set
};
