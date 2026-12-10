// Copy this file to config.js and fill in your public keys and site details.
// NEVER put your Supabase service_role key or Turnstile secret key in this file.
window.PPR_CONFIG = {
  SUPABASE_URL: "", // TODO: Paste your Supabase Project URL (https://xxxxx.supabase.co)
  SUPABASE_ANON_KEY: "", // TODO: Paste your Supabase public anon key (NEVER service_role)
  TURNSTILE_SITE_KEY: "", // TODO: Paste your Cloudflare Turnstile Site Key
  SUBMIT_ENDPOINT: "", // TODO: Paste your Notion intake Worker URL (see cloudflare/notion-submit/README.md)
  SITE_URL: "https://publicprrelease.github.io",
  SITE_NAME: "Public PR Release", // TODO: Confirm or replace your newsroom name
  SITE_LOGO_URL: "", // TODO: Add path or URL to your real logo image (e.g. /assets/img/logo.png)
  EDITOR_NAME: "TODO: Editorial Desk", // TODO: Replace with real chief editor name
  CONTACT_EMAIL: "TODO-desk@yourdomain.com", // TODO: Replace with real editorial email
  OFFICE_ADDRESS: "TODO: Street Address, City, Country" // TODO: Replace with real office address
};
