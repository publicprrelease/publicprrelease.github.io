// Supabase Edge Function: trigger-rebuild
// Receives a Supabase Database Webhook on `releases` (or `promotions`) changes
// and triggers GitHub Actions `repository_dispatch` (`supabase-rebuild`) to
// pre-render new static HTML pages on GitHub Pages.
//
// Required Supabase Function Secrets:
//   GITHUB_TOKEN = fine-grained PAT with `Actions: Read and write` (or repo contents write)
//   GITHUB_REPO  = publicprrelease/publicprrelease.github.io
//   WEBHOOK_SECRET = random shared secret sent in x-webhook-secret header (recommended)

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const expectedSecret = Deno.env.get("WEBHOOK_SECRET");
  if (expectedSecret) {
    const provided = req.headers.get("x-webhook-secret");
    if (provided !== expectedSecret) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  const githubToken = Deno.env.get("GITHUB_TOKEN");
  const githubRepo = Deno.env.get("GITHUB_REPO") || "publicprrelease/publicprrelease.github.io";
  if (!githubToken) {
    return new Response("Missing GITHUB_TOKEN secret", { status: 500 });
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = await req.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const table = payload.table as string | undefined;
  const record = payload.record as Record<string, unknown> | undefined;
  const oldRecord = payload.old_record as Record<string, unknown> | undefined;

  // For `releases`, skip rebuild unless the release is (or was) approved
  if (table === "releases") {
    const isApprovedNow = record?.status === "approved";
    const wasApprovedBefore = oldRecord?.status === "approved";
    if (!isApprovedNow && !wasApprovedBefore) {
      return new Response(JSON.stringify({ skipped: true, reason: "Not approved" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  }

  const ghRes = await fetch(`https://api.github.com/repos/${githubRepo}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${githubToken}`,
      "User-Agent": "PublicPRRelease-Supabase-Webhook",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      event_type: "supabase-rebuild",
      client_payload: {
        table: table || "manual",
        triggered_at: new Date().toISOString()
      }
    })
  });

  if (!ghRes.ok) {
    const errText = await ghRes.text();
    return new Response(`GitHub dispatch failed: ${ghRes.status} ${errText}`, { status: 502 });
  }

  return new Response(JSON.stringify({ dispatched: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
});
