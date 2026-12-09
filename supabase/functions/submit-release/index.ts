// Supabase Edge Function: submit-release
// Verifies Cloudflare Turnstile token, enforces honeypot + spam + validation,
// and inserts a pending submission into public.submissions.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_CATEGORIES = new Set([
  "Technology",
  "eCommerce",
  "Real Estate",
  "Business",
  "Health",
  "Finance"
]);

const SPAM_TERMS = [
  "viagra", "cialis", "casino online", "online gambling", "porn", "xxx",
  "payday loan", "crypto giveaway", "guaranteed profit", "wire transfer scam",
  "buy followers", "hacked account", "darkweb", "escort service"
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function slugify(input: string): string {
  return (input || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" }
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return jsonResponse({ error: "Method Not Allowed" }, 405);

  let data: Record<string, unknown>;
  try {
    data = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  if (typeof data.fax_number === "string" && data.fax_number.trim() !== "") {
    return jsonResponse({ ok: true, message: "Submitted for review." }, 200);
  }

  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  const token = typeof data.turnstileToken === "string" ? data.turnstileToken.trim() : "";
  if (!turnstileSecret) return jsonResponse({ error: "Server missing TURNSTILE_SECRET_KEY." }, 500);
  if (!token) return jsonResponse({ error: "Please complete the Cloudflare Turnstile verification." }, 400);

  const clientIp = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "";
  const verifyForm = new URLSearchParams({ secret: turnstileSecret, response: token });
  if (clientIp) verifyForm.set("remoteip", clientIp.split(",")[0].trim());

  const cfRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: verifyForm
  });
  const cfJson = await cfRes.json();
  if (!cfJson.success) return jsonResponse({ error: "Turnstile verification failed. Please retry." }, 403);

  const title = String(data.title || "").trim();
  const summary = String(data.summary || "").trim();
  const body = String(data.body || "").trim();
  const category = String(data.category || "").trim();
  const company = String(data.company || "").trim();
  const companyAbout = String(data.company_about || "").trim();
  const website = String(data.website || "").trim();
  const dateline = String(data.dateline || "").trim();
  const contactName = String(data.contact_name || "").trim();
  const contactEmail = String(data.contact_email || "").trim().toLowerCase();
  const imageUrl = String(data.image_url || "").trim();
  const logoUrl = String(data.logo_url || "").trim();
  const tags = Array.isArray(data.tags) ? data.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8) : [];

  if (title.length < 60 || title.length > 110) return jsonResponse({ error: "Headline must be 60 to 110 characters." }, 400);
  if (summary.length < 150 || summary.length > 300) return jsonResponse({ error: "Summary must be 150 to 300 characters." }, 400);
  if (body.replace(/<[^>]+>/g, " ").trim().length < 80) return jsonResponse({ error: "Body must be at least 80 characters." }, 400);
  if (!ALLOWED_CATEGORIES.has(category)) return jsonResponse({ error: "Invalid category." }, 400);
  if (company.length < 2 || company.length > 120) return jsonResponse({ error: "Invalid company name." }, 400);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) return jsonResponse({ error: "Invalid contact email." }, 400);
  if (website && !/^https?:\/\//i.test(website)) return jsonResponse({ error: "Invalid website URL." }, 400);
  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return jsonResponse({ error: "Invalid image URL." }, 400);
  if (logoUrl && !/^https?:\/\//i.test(logoUrl)) return jsonResponse({ error: "Invalid logo URL." }, 400);

  const combined = `${title} ${summary} ${body} ${company}`.toLowerCase();
  if (SPAM_TERMS.some((term) => combined.includes(term))) {
    return jsonResponse({ error: "Submission rejected by automated spam policy." }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return jsonResponse({ error: "Supabase credentials unavailable." }, 500);

  const adminClient = createClient(supabaseUrl, serviceKey);
  const slug = `${slugify(title).slice(0, 80) || "release"}-${Date.now().toString(36).slice(-4)}`;

  const { error: insertErr } = await adminClient.from("submissions").insert({
    slug,
    title,
    summary,
    body,
    category,
    tags,
    company,
    company_about: companyAbout || null,
    website: website || null,
    dateline: dateline || null,
    contact_name: contactName || null,
    contact_email: contactEmail,
    logo_url: logoUrl || null,
    image_url: imageUrl || null,
    status: "pending"
  });

  if (insertErr) return jsonResponse({ error: insertErr.message || "Database insert failed." }, 400);
  return jsonResponse({ ok: true, status: "pending", slug }, 201);
});
