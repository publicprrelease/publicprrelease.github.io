// Public newsroom settings. Fill these in, then rebuild.
// NEVER put your Supabase service_role key or Turnstile secret key in this file.
//
// Values left empty are treated as "not configured": the build drops the related
// copy from the page instead of publishing placeholder text. The build fails if a
// placeholder such as "TODO" or "yourdomain.com" reaches the output.
window.PPR_CONFIG = {
  SUPABASE_URL: "", // Supabase Project URL (https://xxxxx.supabase.co)
  SUPABASE_ANON_KEY: "", // Supabase public anon key (NEVER service_role)
  TURNSTILE_SITE_KEY: "", // Cloudflare Turnstile site key
  SUBMIT_ENDPOINT: "https://pr-submit.aman-hyvikk.workers.dev", // Intake Worker URL (cloudflare/d1-submit). Set and the form posts there.
  SITE_URL: "https://publicprrelease.github.io",
  SITE_NAME: "Public PR Release", // Newsroom name shown in the masthead
  SITE_LOGO_URL: "", // Optional: /assets/img/logo.svg or an https URL; the built-in mark is used when empty
  EDITOR_NAME: "", // Chief editor or desk name. Falls back to "Editorial Desk"
  CONTACT_EMAIL: "", // Editorial email address, e.g. desk@yournewsroom.com
  OFFICE_ADDRESS: "" // Postal address, e.g. "12 Example Road, Bhavnagar, Gujarat 364001, India"
};
