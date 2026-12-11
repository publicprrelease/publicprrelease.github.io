// News desk: create and edit news articles in Supabase.
// Loaded only on /admin/news/ when Supabase is configured.
(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;
  var state = { articles: [], authors: [], editingId: null };

  function $(id) { return document.getElementById(id); }

  function alertBox(kind, msg) {
    var el = $("news-alert");
    if (!el) return;
    el.className = "alert " + (kind === "ok" ? "alert-ok" : kind === "warn" ? "alert-warn" : "alert-err");
    el.textContent = msg;
    el.hidden = false;
  }
  function clearAlert() { var el = $("news-alert"); if (el) el.hidden = true; }

  function toLocal(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function fromLocal(v) { return v ? new Date(v).toISOString() : null; }

  function esc(v) { return S.escapeHtml(v); }

  function renderTable() {
    var body = $("news-articles-body");
    if (!body) return;
    if (!state.articles.length) {
      body.innerHTML = '<tr><td colspan="5">No articles yet. Write the first one below.</td></tr>';
      return;
    }
    body.innerHTML = state.articles
      .map(function (a) {
        return (
          "<tr>" +
          "<td><strong>" + esc(a.title) + "</strong><br><span style=\"color:var(--ink-muted);font-size:0.8rem;\">/news/" + esc(a.slug) + "/</span></td>" +
          "<td>" + esc(a.category) + "</td>" +
          "<td>" + esc(a.status) + (a.is_featured ? " &middot; featured" : "") + (a.is_trending ? " &middot; trending" : "") + (a.is_sponsored ? " &middot; sponsored" : "") + "</td>" +
          "<td>" + esc((a.published_at || "").slice(0, 10)) + "</td>" +
          '<td class="action-row">' +
          '<button type="button" class="btn btn-outline btn-sm" data-edit="' + esc(a.id) + '">Edit</button> ' +
          '<button type="button" class="btn btn-outline btn-sm" data-toggle="' + esc(a.id) + '">' + (a.status === "published" ? "Unpublish" : "Publish") + "</button> " +
          '<button type="button" class="btn btn-danger btn-sm" data-delete="' + esc(a.id) + '">Delete</button>' +
          "</td></tr>"
        );
      })
      .join("");
  }

  function fillAuthorSelect() {
    var sel = $("news-author");
    if (!sel) return;
    sel.innerHTML = state.authors
      .map(function (a) { return '<option value="' + esc(a.slug) + '">' + esc(a.name) + "</option>"; })
      .join("") || '<option value="newsprly-desk">NewsPRly Desk</option>';
  }

  function resetForm() {
    state.editingId = null;
    $("news-form").reset();
    $("news-form-heading").textContent = "Write a news article";
    $("news-published").value = toLocal(new Date().toISOString());
    $("news-status").value = "draft";
    fillAuthorSelect();
  }

  function openEditor(id) {
    var a = state.articles.find(function (x) { return String(x.id) === String(id); });
    if (!a) return;
    state.editingId = a.id;
    $("news-form-heading").textContent = "Edit: " + a.title;
    $("news-title").value = a.title || "";
    $("news-slug").value = a.slug || "";
    $("news-dek").value = a.dek || "";
    $("news-category").value = a.category || "market-news";
    $("news-published").value = toLocal(a.published_at);
    $("news-body").value = a.body || "";
    $("news-image").value = a.image_url || "";
    $("news-image-alt").value = a.image_alt || "";
    $("news-seo-title").value = a.seo_title || "";
    $("news-seo-desc").value = a.seo_description || "";
    $("news-tags").value = (a.tags || []).join(", ");
    $("news-status").value = a.status || "draft";
    fillAuthorSelect();
    if (a.author) $("news-author").value = a.author;
    $("news-featured").checked = Boolean(a.is_featured);
    $("news-trending").checked = Boolean(a.is_trending);
    $("news-sponsored").checked = Boolean(a.is_sponsored);
    $("news-sample").checked = Boolean(a.is_sample);
    $("news-form").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function loadData() {
    var results = await Promise.all([
      SB.restSelect("articles", "order=published_at.desc", true),
      SB.restSelect("authors", "order=name.asc", true).catch(function () { return []; })
    ]);
    state.articles = Array.isArray(results[0]) ? results[0] : [];
    state.authors = Array.isArray(results[1]) ? results[1] : [];
    fillAuthorSelect();
    renderTable();
  }

  function payload() {
    return {
      title: $("news-title").value.trim(),
      slug: $("news-slug").value.trim(),
      dek: $("news-dek").value.trim(),
      category: $("news-category").value,
      author: $("news-author").value || "newsprly-desk",
      published_at: fromLocal($("news-published").value),
      body: $("news-body").value,
      image_url: $("news-image").value.trim(),
      image_alt: $("news-image-alt").value.trim(),
      tags: $("news-tags").value.split(",").map(function (t) { return t.trim(); }).filter(Boolean),
      is_featured: $("news-featured").checked,
      is_trending: $("news-trending").checked,
      is_sponsored: $("news-sponsored").checked,
      is_sample: $("news-sample").checked,
      seo_title: $("news-seo-title").value.trim(),
      seo_description: $("news-seo-desc").value.trim(),
      status: $("news-status").value,
      updated_at: new Date().toISOString()
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var cfg = SB.getConfig();
    if (!cfg.configured) return;

    var loginForm = $("news-login-form");
    var dashboard = $("news-dashboard");
    var loginSection = $("news-login-section");

    function showDashboard() {
      if (loginSection) loginSection.hidden = true;
      if (dashboard) dashboard.hidden = false;
      loadData().catch(function (err) { alertBox("err", err.message); });
    }

    Promise.resolve(SB.readSession()).then(function (session) {
      if (session) showDashboard();
    });

    if (loginForm) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        clearAlert();
        try {
          await SB.signInWithPassword($("news-login-email").value, $("news-login-password").value);
          showDashboard();
        } catch (err) {
          alertBox("err", err.message);
        }
      });
    }

    var logout = $("news-logout");
    if (logout) logout.addEventListener("click", async function () { await SB.signOut(); location.reload(); });

    $("news-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      clearAlert();
      var data = payload();
      if (!data.title || !data.slug || !data.body) { alertBox("err", "Title, slug and body are required."); return; }
      try {
        if (state.editingId) {
          await SB.restUpdate("articles", "id=eq." + encodeURIComponent(state.editingId), data);
          alertBox("ok", "Saved. The site rebuilds on the next deploy.");
        } else {
          await SB.restInsert("articles", data, { useAuth: true });
          alertBox("ok", "Article created as " + data.status + ".");
        }
        resetForm();
        await loadData();
      } catch (err) {
        alertBox("err", err.message);
      }
    });

    $("news-reset").addEventListener("click", resetForm);

    $("news-articles-body").addEventListener("click", async function (e) {
      var t = e.target;
      var id = t.getAttribute("data-edit") || t.getAttribute("data-toggle") || t.getAttribute("data-delete");
      if (!id) return;
      var a = state.articles.find(function (x) { return String(x.id) === String(id); });
      try {
        if (t.hasAttribute("data-edit")) { openEditor(id); return; }
        if (t.hasAttribute("data-toggle")) {
          await SB.restUpdate("articles", "id=eq." + encodeURIComponent(id), { status: a.status === "published" ? "draft" : "published", updated_at: new Date().toISOString() });
        } else if (t.hasAttribute("data-delete")) {
          if (!confirm("Delete this article? This cannot be undone.")) return;
          await SB.restDelete("articles", "id=eq." + encodeURIComponent(id));
        }
        await loadData();
      } catch (err) {
        alertBox("err", err.message);
      }
    });
  });
})(window);
