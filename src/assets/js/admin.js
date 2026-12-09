(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;

  var state = {
    submissions: [],
    releases: [],
    promotions: [],
    activeTab: "pending",
    editingSource: null, // "submissions" or "releases"
    editingId: null,
    editingPromoId: null
  };

  function showAdminAlert(kind, msg) {
    var el = document.getElementById("admin-alert");
    if (!el) return;
    el.className = "alert " + (kind === "ok" ? "alert-ok" : kind === "warn" ? "alert-warn" : "alert-err");
    el.textContent = msg;
    el.hidden = false;
  }

  function clearAdminAlert() {
    var el = document.getElementById("admin-alert");
    if (el) el.hidden = true;
  }

  function toLocalInputValue(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function fromLocalInputValue(val) {
    if (!val) return null;
    var d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  async function loadAllData() {
    var results = await Promise.all([
      SB.restSelect("submissions", "order=submitted_at.desc", true),
      SB.restSelect("releases", "order=published_at.desc.nullslast", true),
      SB.restSelect("promotions", "order=created_at.desc", true)
    ]);
    state.submissions = Array.isArray(results[0]) ? results[0] : [];
    state.releases = Array.isArray(results[1]) ? results[1] : [];
    state.promotions = Array.isArray(results[2]) ? results[2] : [];
    renderCounts();
    renderReleaseTable();
    renderPromoTable();
    populatePromoSelects();
  }

  function renderCounts() {
    var pendingCount = state.submissions.filter(function (s) { return s.status === "pending"; }).length;
    var rejectedCount = state.submissions.filter(function (s) { return s.status === "rejected"; }).length;
    var approvedCount = state.releases.filter(function (r) { return r.status === "approved"; }).length;

    var elP = document.getElementById("count-pending");
    var elA = document.getElementById("count-approved");
    var elR = document.getElementById("count-rejected");
    var elPr = document.getElementById("count-promotions");
    if (elP) elP.textContent = "(" + pendingCount + ")";
    if (elA) elA.textContent = "(" + approvedCount + ")";
    if (elR) elR.textContent = "(" + rejectedCount + ")";
    if (elPr) elPr.textContent = "(" + state.promotions.length + ")";
  }

  function populatePromoSelects() {
    var sel = document.getElementById("edit-promo-id");
    if (sel) {
      var cur = sel.value;
      sel.innerHTML = '<option value="">-- Use Default Placement Rotation --</option>';
      state.promotions.forEach(function (p) {
        var opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.title + " [" + p.placement + (p.is_active ? "" : " - OFF") + "]";
        sel.appendChild(opt);
      });
      if (cur) sel.value = cur;
    }

    var relSel = document.getElementById("promo-pinned-release");
    if (relSel) {
      var curRel = relSel.value;
      relSel.innerHTML = '<option value="">-- Not pinned to a specific release --</option>';
      state.releases.forEach(function (r) {
        var opt = document.createElement("option");
        opt.value = r.id;
        opt.textContent = r.title.slice(0, 70) + " (" + r.status + ")";
        relSel.appendChild(opt);
      });
      if (curRel) relSel.value = curRel;
    }
  }

  function getActiveRows() {
    if (state.activeTab === "approved") {
      return {
        source: "releases",
        rows: state.releases.filter(function (r) { return r.status === "approved"; })
      };
    }
    return {
      source: "submissions",
      rows: state.submissions.filter(function (s) { return s.status === state.activeTab; })
    };
  }

  function renderReleaseTable() {
    var tbody = document.getElementById("admin-releases-body");
    if (!tbody) return;

    var data = getActiveRows();
    if (data.rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6">No items in "' + S.escapeHtml(state.activeTab) + '".</td></tr>';
      return;
    }

    tbody.innerHTML = data.rows
      .map(function (r) {
        var isRel = data.source === "releases";
        var promoName = "";
        if (r.promo_id) {
          var found = state.promotions.find(function (p) { return p.id === r.promo_id; });
          promoName = found ? found.title : "Pinned Promo";
        }
        return (
          '<tr data-id="' + S.escapeHtml(r.id) + '">' +
          "<td><strong>" + S.escapeHtml(r.title) + "</strong>" +
          (r.is_demo ? ' <span class="badge">Demo</span>' : "") +
          '<div class="field-meta-row" style="justify-content:flex-start;gap:0.6rem;"><span>' + S.escapeHtml(r.company) + "</span><span>•</span><span>" + S.escapeHtml(r.category) + "</span></div>" +
          '<div style="font-size:0.78rem;color:#4d5d73;">From: ' + S.escapeHtml(r.contact_name || "no name") + " &lt;" + S.escapeHtml(r.contact_email || "") + "&gt;</div>" +
          (promoName ? '<div style="font-size:0.78rem;color:#4d5d73;">Pinned promo: ' + S.escapeHtml(promoName) + "</div>" : "") +
          "</td>" +
          '<td><span class="status-pill status-' + S.escapeHtml(r.status) + '">' + S.escapeHtml(r.status) + "</span></td>" +
          "<td>" + (r.is_featured ? '<span class="badge badge-featured">Featured</span>' : "<span>Standard</span>") + "</td>" +
          "<td>" + (r.allow_dofollow ? '<span class="badge badge-featured">Dofollow (1)</span>' : '<span class="badge">Nofollow</span>') + "</td>" +
          "<td>" + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</td>" +
          '<td><div class="action-row">' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="preview" data-source="' + data.source + '" data-id="' + S.escapeHtml(r.id) + '">Preview</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="edit" data-source="' + data.source + '" data-id="' + S.escapeHtml(r.id) + '">Edit</button>' +
          (r.status !== "approved"
            ? '<button type="button" class="btn btn-accent btn-sm" data-act="approve" data-source="' + data.source + '" data-id="' + S.escapeHtml(r.id) + '">Approve</button>'
            : "") +
          (r.status !== "rejected"
            ? '<button type="button" class="btn btn-outline btn-sm" data-act="reject" data-source="' + data.source + '" data-id="' + S.escapeHtml(r.id) + '">Reject</button>'
            : "") +
          (isRel
            ? '<button type="button" class="btn btn-outline btn-sm" data-act="toggle-featured" data-source="releases" data-id="' + S.escapeHtml(r.id) + '">' + (r.is_featured ? "Unfeature" : "Feature") + "</button>" +
              '<button type="button" class="btn btn-outline btn-sm" data-act="toggle-dofollow" data-source="releases" data-id="' + S.escapeHtml(r.id) + '">' + (r.allow_dofollow ? "Set Nofollow" : "Set Dofollow") + "</button>"
            : "") +
          '<button type="button" class="btn btn-danger btn-sm" data-act="delete" data-source="' + data.source + '" data-id="' + S.escapeHtml(r.id) + '">Delete</button>' +
          "</div></td></tr>"
        );
      })
      .join("");
  }

  function findItem(source, id) {
    var list = source === "releases" ? state.releases : state.submissions;
    return list.find(function (item) { return item.id === id; });
  }

  function openReleasePreview(source, id) {
    var r = findItem(source, id);
    if (!r) return;
    var modal = document.getElementById("release-preview-modal");
    var content = document.getElementById("release-preview-content");
    if (!modal || !content) return;

    var hasWebsite = S.isSafeHttpUrl(r.website);
    var websiteRel = r.allow_dofollow ? "noopener" : "nofollow noopener";
    var bodyHtml = S.sanitizeRichHtml(r.body, {
      allowDofollow: Boolean(r.allow_dofollow),
      primaryLinkAlreadyGranted: false
    });

    content.innerHTML =
      '<div style="margin-bottom:0.5rem;"><span class="badge badge-cat">' + S.escapeHtml(r.category) + '</span> <span class="status-pill status-' + S.escapeHtml(r.status) + '">' + S.escapeHtml(r.status) + "</span></div>" +
      '<h2 style="font-size:1.6rem;margin:0.4rem 0;">' + S.escapeHtml(r.title) + "</h2>" +
      '<p style="color:#4d5d73;margin:0 0 0.75rem;">' + S.escapeHtml(r.summary) + "</p>" +
      '<p style="font-size:0.86rem;font-weight:600;">' + S.escapeHtml(r.dateline ? r.dateline + ", " : "") + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</p>" +
      (r.image_url && S.isSafeAssetOrHttpUrl(r.image_url) ? '<img src="' + S.escapeHtml(r.image_url) + '" alt="' + S.escapeHtml(r.title) + '" style="width:100%;max-height:260px;object-fit:cover;border-radius:6px;margin-bottom:1rem;">' : "") +
      '<div class="article-body">' + bodyHtml + "</div>" +
      '<div class="info-box"><strong>About ' + S.escapeHtml(r.company) + "</strong><p style=\"margin:0.35rem 0 0;\">" + S.escapeHtml(r.company_about || r.company) + "</p>" +
      (hasWebsite ? '<p style="margin:0.35rem 0 0;"><a href="' + S.escapeHtml(r.website) + '" target="_blank" rel="' + websiteRel + '">' + S.escapeHtml(r.website) + "</a></p>" : "") +
      "</div>" +
      '<div class="info-box"><strong>Submission details</strong>' +
      '<table class="detail-table" style="width:100%;font-size:0.86rem;margin-top:0.4rem;"><tbody>' +
      "<tr><td>Submitted by</td><td>" + S.escapeHtml(r.contact_name || "(no name given)") + "</td></tr>" +
      "<tr><td>Contact email</td><td>" + S.escapeHtml(r.contact_email || "") + "</td></tr>" +
      "<tr><td>Company</td><td>" + S.escapeHtml(r.company || "") + "</td></tr>" +
      "<tr><td>Website</td><td>" + S.escapeHtml(r.website || "(none)") + "</td></tr>" +
      "<tr><td>Category / tags</td><td>" + S.escapeHtml(r.category || "") + " / " + S.escapeHtml(Array.isArray(r.tags) ? r.tags.join(", ") : "") + "</td></tr>" +
      "<tr><td>Submitted at</td><td>" + S.escapeHtml(r.submitted_at || "") + "</td></tr>" +
      "<tr><td>Source</td><td>" + (source === "submissions" ? "Public submit form (submissions table)" : "Releases table (edited or loaded by an editor)") + "</td></tr>" +
      "<tr><td>Status</td><td>" + S.escapeHtml(r.status || "") + "</td></tr>" +
      "</tbody></table></div>" +
      '<div class="info-box"><strong>Media Contact:</strong> ' + S.escapeHtml(r.contact_name || "Press Desk") + " &lt;" + S.escapeHtml(r.contact_email) + "&gt;</div>";

    modal.hidden = false;
  }

  function openReleaseEditor(source, id) {
    var r = findItem(source, id);
    if (!r) return;
    state.editingSource = source;
    state.editingId = id;
    populatePromoSelects();

    document.getElementById("edit-release-id").value = r.id;
    document.getElementById("edit-title").value = r.title || "";
    document.getElementById("edit-slug").value = r.slug || "";
    document.getElementById("edit-summary").value = r.summary || "";
    document.getElementById("edit-body").value = r.body || "";
    document.getElementById("edit-category").value = r.category || "Technology";
    document.getElementById("edit-tags").value = Array.isArray(r.tags) ? r.tags.join(", ") : "";
    document.getElementById("edit-company").value = r.company || "";
    document.getElementById("edit-company-about").value = r.company_about || "";
    document.getElementById("edit-website").value = r.website || "";
    document.getElementById("edit-dateline").value = r.dateline || "";
    document.getElementById("edit-contact-name").value = r.contact_name || "";
    document.getElementById("edit-contact-email").value = r.contact_email || "";
    document.getElementById("edit-image-url").value = r.image_url || "";
    document.getElementById("edit-status").value = r.status || "pending";
    document.getElementById("edit-featured").checked = Boolean(r.is_featured);
    document.getElementById("edit-dofollow").checked = Boolean(r.allow_dofollow);
    document.getElementById("edit-promo-id").value = r.promo_id || "";
    document.getElementById("edit-admin-notes").value = r.admin_notes || "";

    var relOnlyWrap = document.getElementById("edit-release-only-fields");
    if (relOnlyWrap) relOnlyWrap.hidden = source !== "releases";

    var panel = document.getElementById("release-editor-panel");
    if (panel) {
      panel.hidden = false;
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function closeReleaseEditor() {
    state.editingSource = null;
    state.editingId = null;
    var panel = document.getElementById("release-editor-panel");
    if (panel) panel.hidden = true;
  }

  function renderPromoTable() {
    var tbody = document.getElementById("admin-promos-body");
    if (!tbody) return;
    if (state.promotions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6">No sponsored promotions created yet.</td></tr>';
      return;
    }

    tbody.innerHTML = state.promotions
      .map(function (p) {
        var schedule = (p.start_date ? S.formatDate(p.start_date) : "Now") + " → " + (p.end_date ? S.formatDate(p.end_date) : "Ongoing");
        var pinLabel = "Global";
        if (p.pinned_release_id) {
          var rel = state.releases.find(function (r) { return r.id === p.pinned_release_id; });
          pinLabel = "Release: " + (rel ? rel.title.slice(0, 32) + "..." : p.pinned_release_id);
        } else if (p.pinned_category) {
          pinLabel = "Category: " + p.pinned_category;
        }

        return (
          "<tr>" +
          "<td><strong>" + S.escapeHtml(p.title) + '</strong> <span class="badge badge-sponsored">Sponsored</span>' +
          '<div style="font-size:0.82rem;color:#4d5d73;margin:0.2rem 0;">' + S.escapeHtml(p.text) + "</div>" +
          '<div style="font-size:0.8rem;"><a href="' + S.escapeHtml(p.url) + '" target="_blank" rel="sponsored noopener">' + S.escapeHtml(p.url) + "</a> (" + S.escapeHtml(p.button_label || "Learn More") + ")</div>" +
          "</td>" +
          "<td><code>" + S.escapeHtml(p.placement) + "</code></td>" +
          "<td>" + S.escapeHtml(pinLabel) + "</td>" +
          "<td>" + S.escapeHtml(schedule) + "</td>" +
          "<td>" + (p.is_active ? '<span class="status-pill status-approved">ON</span>' : '<span class="status-pill status-rejected">OFF</span>') + "</td>" +
          '<td><div class="action-row">' +
          '<button type="button" class="btn btn-outline btn-sm" data-promo-act="toggle" data-id="' + S.escapeHtml(p.id) + '">' + (p.is_active ? "Turn Off" : "Turn On") + "</button>" +
          '<button type="button" class="btn btn-outline btn-sm" data-promo-act="edit" data-id="' + S.escapeHtml(p.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-promo-act="delete" data-id="' + S.escapeHtml(p.id) + '">Delete</button>' +
          "</div></td></tr>"
        );
      })
      .join("");
  }

  function loadPromoIntoForm(id) {
    var p = state.promotions.find(function (item) { return item.id === id; });
    if (!p) return;
    state.editingPromoId = id;
    populatePromoSelects();
    document.getElementById("promo-id").value = p.id;
    document.getElementById("promo-title").value = p.title || "";
    document.getElementById("promo-text").value = p.text || "";
    document.getElementById("promo-url").value = p.url || "";
    document.getElementById("promo-button-label").value = p.button_label || "Learn More";
    document.getElementById("promo-image-url").value = p.image_url || "";
    document.getElementById("promo-placement").value = p.placement === "sidebar" ? "sidebar_card" : p.placement === "footer_banner" ? "footer_strip" : p.placement || "sidebar_card";
    document.getElementById("promo-pinned-category").value = p.pinned_category || "";
    document.getElementById("promo-pinned-release").value = p.pinned_release_id || "";
    document.getElementById("promo-start-date").value = toLocalInputValue(p.start_date);
    document.getElementById("promo-end-date").value = toLocalInputValue(p.end_date);
    document.getElementById("promo-is-active").checked = Boolean(p.is_active);
    document.getElementById("promo-form-heading").textContent = "Edit Sponsored Promo Block";
    document.getElementById("promo-save-btn").textContent = "Update Promo Block";
  }

  function resetPromoForm() {
    state.editingPromoId = null;
    var form = document.getElementById("promo-form");
    if (form) form.reset();
    document.getElementById("promo-id").value = "";
    document.getElementById("promo-button-label").value = "Learn More";
    document.getElementById("promo-is-active").checked = true;
    document.getElementById("promo-form-heading").textContent = "Create Sponsored Promo Block";
    document.getElementById("promo-save-btn").textContent = "Create Promo Block";
  }

  async function verifyAndEnterDashboard(session) {
    var loginBox = document.getElementById("admin-login-section");
    var dashBox = document.getElementById("admin-dashboard-section");
    var userLabel = document.getElementById("admin-user-email");
    if (!session || !session.access_token) {
      if (loginBox) loginBox.hidden = false;
      if (dashBox) dashBox.hidden = true;
      return;
    }
    try {
      await loadAllData();
      if (loginBox) loginBox.hidden = true;
      if (dashBox) dashBox.hidden = false;
      if (userLabel && session.user && session.user.email) userLabel.textContent = session.user.email;
    } catch (err) {
      showAdminAlert("err", "Unable to load admin workspace: " + err.message);
      if (loginBox) loginBox.hidden = false;
      if (dashBox) dashBox.hidden = true;
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    var cfg = SB.getConfig();
    if (!cfg.configured) {
      showAdminAlert("warn", "Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in config.js.");
    }

    var loginForm = document.getElementById("admin-login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        clearAdminAlert();
        var email = document.getElementById("login-email").value.trim();
        var password = document.getElementById("login-password").value;
        try {
          var session = await SB.signInWithPassword(email, password);
          await verifyAndEnterDashboard(session);
        } catch (err) {
          showAdminAlert("err", "Sign in failed: " + (err && err.message ? err.message : "Invalid credentials"));
        }
      });
    }

    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async function () {
        await SB.signOut();
        clearAdminAlert();
        verifyAndEnterDashboard(null);
      });
    }

    var tabButtons = document.querySelectorAll("[data-admin-tab]");
    tabButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var tab = btn.getAttribute("data-admin-tab");
        tabButtons.forEach(function (b) { b.setAttribute("aria-selected", b === btn ? "true" : "false"); });
        var releasesSec = document.getElementById("tab-panel-releases");
        var promosSec = document.getElementById("tab-panel-promos");
        if (tab === "promotions") {
          releasesSec.hidden = true;
          promosSec.hidden = false;
        } else {
          state.activeTab = tab;
          releasesSec.hidden = false;
          promosSec.hidden = true;
          renderReleaseTable();
        }
      });
    });

    var previewCloseBtn = document.getElementById("close-preview-modal-btn");
    var previewModal = document.getElementById("release-preview-modal");
    if (previewCloseBtn && previewModal) {
      previewCloseBtn.addEventListener("click", function () { previewModal.hidden = true; });
      previewModal.addEventListener("click", function (e) { if (e.target === previewModal) previewModal.hidden = true; });
    }

    var releasesBody = document.getElementById("admin-releases-body");
    if (releasesBody) {
      releasesBody.addEventListener("click", async function (e) {
        var btn = e.target.closest("button[data-act]");
        if (!btn) return;
        clearAdminAlert();
        var act = btn.getAttribute("data-act");
        var source = btn.getAttribute("data-source") || "submissions";
        var id = btn.getAttribute("data-id");
        var rel = findItem(source, id);
        if (!rel) return;

        try {
          if (act === "preview") { openReleasePreview(source, id); return; }
          if (act === "edit") { openReleaseEditor(source, id); return; }
          if (act === "approve") {
            if (source === "submissions") {
              await SB.restUpdate("submissions", "id=eq." + encodeURIComponent(id), { status: "approved", reviewed_at: new Date().toISOString() });
            } else {
              await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), {
                status: "approved",
                published_at: rel.published_at || new Date().toISOString(),
                reviewed_by: (root.PPR_CONFIG && root.PPR_CONFIG.EDITOR_NAME) || "Editorial Desk"
              });
            }
            showAdminAlert("ok", 'Approved "' + rel.title + '".');
          } else if (act === "reject") {
            await SB.restUpdate(source, "id=eq." + encodeURIComponent(id), { status: "rejected" });
            showAdminAlert("warn", 'Rejected "' + rel.title + '".');
          } else if (act === "toggle-featured") {
            await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), { is_featured: !rel.is_featured });
            showAdminAlert("ok", 'Updated featured status for "' + rel.title + '".');
          } else if (act === "toggle-dofollow") {
            await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), { allow_dofollow: !rel.allow_dofollow });
            showAdminAlert("ok", 'Updated link policy for "' + rel.title + '".');
          } else if (act === "delete") {
            if (!root.confirm('Permanently delete "' + rel.title + '"?')) return;
            await SB.restDelete(source, "id=eq." + encodeURIComponent(id));
            showAdminAlert("ok", "Deleted.");
          }
          await loadAllData();
        } catch (err) {
          showAdminAlert("err", "Action failed: " + err.message);
        }
      });
    }

    var editForm = document.getElementById("release-edit-form");
    if (editForm) {
      editForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        clearAdminAlert();
        var source = state.editingSource || "submissions";
        var id = document.getElementById("edit-release-id").value;
        var existing = findItem(source, id);
        var status = document.getElementById("edit-status").value;
        var allowDofollow = document.getElementById("edit-dofollow").checked;
        var website = document.getElementById("edit-website").value.trim();
        var sanitizedBody = S.sanitizeRichHtml(document.getElementById("edit-body").value, {
          allowDofollow: allowDofollow,
          primaryLinkAlreadyGranted: Boolean(allowDofollow && S.isSafeHttpUrl(website))
        });
        var tags = document.getElementById("edit-tags").value.split(",").map(function (t) { return t.trim(); }).filter(Boolean);
        var company = document.getElementById("edit-company").value.trim();

        var basePayload = {
          title: document.getElementById("edit-title").value.trim(),
          slug: S.slugify(document.getElementById("edit-slug").value.trim() || document.getElementById("edit-title").value.trim()),
          summary: document.getElementById("edit-summary").value.trim(),
          body: sanitizedBody,
          category: document.getElementById("edit-category").value,
          tags: tags,
          company: company,
          company_about: document.getElementById("edit-company-about").value.trim() || null,
          website: website || null,
          dateline: document.getElementById("edit-dateline").value.trim() || null,
          contact_name: document.getElementById("edit-contact-name").value.trim() || null,
          contact_email: document.getElementById("edit-contact-email").value.trim(),
          image_url: document.getElementById("edit-image-url").value.trim() || null,
          status: status,
          admin_notes: document.getElementById("edit-admin-notes").value.trim() || null
        };

        try {
          if (source === "submissions") {
            if (status === "approved") basePayload.reviewed_at = new Date().toISOString();
            await SB.restUpdate("submissions", "id=eq." + encodeURIComponent(id), basePayload);
            // If featured/dofollow/promo were set while approving a submission, apply to the synced release if created
            if (status === "approved") {
              await loadAllData();
              var sub = state.submissions.find(function (s) { return s.id === id; });
              var targetRelId = sub && sub.release_id;
              if (targetRelId) {
                await SB.restUpdate("releases", "id=eq." + encodeURIComponent(targetRelId), {
                  is_featured: document.getElementById("edit-featured").checked,
                  allow_dofollow: allowDofollow,
                  promo_id: document.getElementById("edit-promo-id").value || null,
                  reviewed_by: (root.PPR_CONFIG && root.PPR_CONFIG.EDITOR_NAME) || "Editorial Desk"
                });
              }
            }
          } else {
            basePayload.company_slug = S.slugify(company) || "company";
            basePayload.is_featured = document.getElementById("edit-featured").checked;
            basePayload.allow_dofollow = allowDofollow;
            basePayload.promo_id = document.getElementById("edit-promo-id").value || null;
            if (status === "approved" && (!existing || !existing.published_at)) {
              basePayload.published_at = new Date().toISOString();
            }
            await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), basePayload);
          }

          closeReleaseEditor();
          await loadAllData();
          showAdminAlert("ok", "Changes saved.");
        } catch (err) {
          showAdminAlert("err", "Save failed: " + err.message);
        }
      });
    }

    var closeEditBtn = document.getElementById("close-edit-panel-btn");
    if (closeEditBtn) closeEditBtn.addEventListener("click", closeReleaseEditor);

    var promoForm = document.getElementById("promo-form");
    if (promoForm) {
      promoForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        clearAdminAlert();
        var id = document.getElementById("promo-id").value;
        var imageUrl = document.getElementById("promo-image-url").value.trim();
        var fileInput = document.getElementById("promo-image-file");
        var file = fileInput && fileInput.files && fileInput.files[0];

        try {
          if (file) {
            var ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
            var path = "promos/" + Date.now() + "-" + S.slugify(document.getElementById("promo-title").value).slice(0, 40) + "." + ext;
            imageUrl = await SB.storageUpload("release-images", path, file, true);
          }

          var payload = {
            title: document.getElementById("promo-title").value.trim(),
            text: document.getElementById("promo-text").value.trim(),
            url: document.getElementById("promo-url").value.trim(),
            button_label: document.getElementById("promo-button-label").value.trim() || "Learn More",
            image_url: imageUrl || null,
            placement: document.getElementById("promo-placement").value,
            pinned_category: document.getElementById("promo-pinned-category").value || null,
            pinned_release_id: document.getElementById("promo-pinned-release").value || null,
            start_date: fromLocalInputValue(document.getElementById("promo-start-date").value),
            end_date: fromLocalInputValue(document.getElementById("promo-end-date").value),
            is_active: document.getElementById("promo-is-active").checked
          };

          if (id) {
            await SB.restUpdate("promotions", "id=eq." + encodeURIComponent(id), payload);
            showAdminAlert("ok", "Sponsored promotion block updated.");
          } else {
            await SB.restInsert("promotions", payload, { useAuth: true, returnRepresentation: false });
            showAdminAlert("ok", "Sponsored promotion block created.");
          }
          resetPromoForm();
          await loadAllData();
        } catch (err) {
          showAdminAlert("err", "Promo save failed: " + err.message);
        }
      });
    }

    var promoResetBtn = document.getElementById("promo-reset-btn");
    if (promoResetBtn) promoResetBtn.addEventListener("click", resetPromoForm);

    var promosBody = document.getElementById("admin-promos-body");
    if (promosBody) {
      promosBody.addEventListener("click", async function (e) {
        var btn = e.target.closest("button[data-promo-act]");
        if (!btn) return;
        clearAdminAlert();
        var act = btn.getAttribute("data-promo-act");
        var id = btn.getAttribute("data-id");
        var promo = state.promotions.find(function (item) { return item.id === id; });
        if (!promo) return;

        try {
          if (act === "edit") loadPromoIntoForm(id);
          else if (act === "toggle") {
            await SB.restUpdate("promotions", "id=eq." + encodeURIComponent(id), { is_active: !promo.is_active });
            await loadAllData();
            showAdminAlert("ok", "Promotion status updated.");
          } else if (act === "delete") {
            if (!root.confirm('Delete promo "' + promo.title + '"?')) return;
            await SB.restDelete("promotions", "id=eq." + encodeURIComponent(id));
            await loadAllData();
            showAdminAlert("ok", "Promotion deleted.");
          }
        } catch (err) {
          showAdminAlert("err", "Promo action failed: " + err.message);
        }
      });
    }

    var token = await SB.getValidAccessToken();
    if (token) verifyAndEnterDashboard(SB.readSession());
  });
})(window);
