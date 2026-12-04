(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;

  var state = {
    releases: [],
    promotions: [],
    activeTab: "pending",
    editingReleaseId: null,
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
    return (
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      "T" +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  }

  function fromLocalInputValue(val) {
    if (!val) return null;
    var d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  async function loadAllData() {
    var results = await Promise.all([
      SB.restSelect("releases", "order=submitted_at.desc", true),
      SB.restSelect("promotions", "order=created_at.desc", true)
    ]);
    state.releases = Array.isArray(results[0]) ? results[0] : [];
    state.promotions = Array.isArray(results[1]) ? results[1] : [];
    renderCounts();
    renderReleaseTable();
    renderPromoTable();
    populatePromoSelect();
  }

  function renderCounts() {
    var counts = { pending: 0, approved: 0, rejected: 0, all: state.releases.length };
    state.releases.forEach(function (r) {
      if (counts[r.status] !== undefined) counts[r.status] += 1;
    });
    ["pending", "approved", "rejected", "all"].forEach(function (k) {
      var badge = document.getElementById("count-" + k);
      if (badge) badge.textContent = "(" + counts[k] + ")";
    });
  }

  function populatePromoSelect() {
    var sel = document.getElementById("edit-promo-id");
    if (!sel) return;
    var current = sel.value;
    sel.innerHTML = '<option value="">-- Use Default Placement Rotation --</option>';
    state.promotions.forEach(function (p) {
      var opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = p.title + " [" + p.placement + (p.is_active ? "" : " - OFF") + "]";
      sel.appendChild(opt);
    });
    if (current) sel.value = current;
  }

  function renderReleaseTable() {
    var tbody = document.getElementById("admin-releases-body");
    if (!tbody) return;

    var filtered =
      state.activeTab === "all"
        ? state.releases
        : state.releases.filter(function (r) {
            return r.status === state.activeTab;
          });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6">No releases in this queue.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(function (r) {
        var promoName = "";
        if (r.promo_id) {
          var found = state.promotions.find(function (p) { return p.id === r.promo_id; });
          promoName = found ? found.title : "Attached Promo";
        }
        var viewLink =
          r.status === "approved"
            ? '<div><a href="/release/?slug=' + encodeURIComponent(r.slug) + '" target="_blank">Preview Live</a></div>'
            : "";

        return (
          '<tr data-id="' + S.escapeHtml(r.id) + '">' +
          "<td><strong>" + S.escapeHtml(r.title) + "</strong>" +
          '<div class="hint">' + S.escapeHtml(r.company) + " • " + S.escapeHtml(r.category) + "</div>" +
          (promoName ? '<div class="hint">Promo: ' + S.escapeHtml(promoName) + "</div>" : "") +
          viewLink +
          "</td>" +
          '<td><span class="status-pill status-' + S.escapeHtml(r.status) + '">' + S.escapeHtml(r.status) + "</span></td>" +
          "<td>" +
          (r.is_featured ? '<span class="badge badge-accent">Featured</span>' : "<span>Standard</span>") +
          "</td>" +
          "<td>" +
          (r.allow_dofollow ? '<span class="badge badge-accent">Dofollow (1)</span>' : '<span class="badge">Nofollow</span>') +
          "</td>" +
          "<td>" + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</td>" +
          '<td><div class="action-row">' +
          (r.status !== "approved"
            ? '<button type="button" class="btn btn-primary btn-sm" data-act="approve" data-id="' + S.escapeHtml(r.id) + '">Approve</button>'
            : "") +
          (r.status !== "rejected"
            ? '<button type="button" class="btn btn-secondary btn-sm" data-act="reject" data-id="' + S.escapeHtml(r.id) + '">Reject</button>'
            : "") +
          '<button type="button" class="btn btn-secondary btn-sm" data-act="edit" data-id="' + S.escapeHtml(r.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-act="toggle-featured" data-id="' + S.escapeHtml(r.id) + '">' +
          (r.is_featured ? "Unfeature" : "Feature") +
          "</button>" +
          '<button type="button" class="btn btn-secondary btn-sm" data-act="toggle-dofollow" data-id="' + S.escapeHtml(r.id) + '">' +
          (r.allow_dofollow ? "Set Nofollow" : "Set Dofollow") +
          "</button>" +
          '<button type="button" class="btn btn-danger btn-sm" data-act="delete" data-id="' + S.escapeHtml(r.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function openReleaseEditor(id) {
    var r = state.releases.find(function (item) { return item.id === id; });
    if (!r) return;
    state.editingReleaseId = id;
    populatePromoSelect();

    document.getElementById("edit-release-id").value = r.id;
    document.getElementById("edit-title").value = r.title || "";
    document.getElementById("edit-slug").value = r.slug || "";
    document.getElementById("edit-summary").value = r.summary || "";
    document.getElementById("edit-body").value = r.body || "";
    document.getElementById("edit-category").value = r.category || "Technology";
    document.getElementById("edit-tags").value = Array.isArray(r.tags) ? r.tags.join(", ") : "";
    document.getElementById("edit-company").value = r.company || "";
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

    var panel = document.getElementById("release-editor-panel");
    if (panel) {
      panel.hidden = false;
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function closeReleaseEditor() {
    state.editingReleaseId = null;
    var panel = document.getElementById("release-editor-panel");
    if (panel) panel.hidden = true;
  }

  function renderPromoTable() {
    var tbody = document.getElementById("admin-promos-body");
    if (!tbody) return;
    if (state.promotions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5">No promotional blocks created yet.</td></tr>';
      return;
    }

    tbody.innerHTML = state.promotions
      .map(function (p) {
        var schedule =
          (p.start_date ? S.formatDate(p.start_date) : "Immediate") +
          " → " +
          (p.end_date ? S.formatDate(p.end_date) : "Ongoing");

        return (
          "<tr>" +
          "<td><strong>" + S.escapeHtml(p.title) + '</strong> <span class="badge badge-sponsored">Sponsored</span>' +
          '<div class="hint">' + S.escapeHtml(p.text) + "</div>" +
          '<div class="hint"><a href="' + S.escapeHtml(p.url) + '" target="_blank" rel="sponsored noopener noreferrer">' + S.escapeHtml(p.url) + "</a></div>" +
          "</td>" +
          "<td><code>" + S.escapeHtml(p.placement) + "</code></td>" +
          "<td>" + S.escapeHtml(schedule) + "</td>" +
          "<td>" +
          (p.is_active ? '<span class="status-pill status-approved">ON</span>' : '<span class="status-pill status-rejected">OFF</span>') +
          "</td>" +
          '<td><div class="action-row">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-promo-act="toggle" data-id="' + S.escapeHtml(p.id) + '">' +
          (p.is_active ? "Turn Off" : "Turn On") +
          "</button>" +
          '<button type="button" class="btn btn-secondary btn-sm" data-promo-act="edit" data-id="' + S.escapeHtml(p.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-promo-act="delete" data-id="' + S.escapeHtml(p.id) + '">Delete</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function loadPromoIntoForm(id) {
    var p = state.promotions.find(function (item) { return item.id === id; });
    if (!p) return;
    state.editingPromoId = id;
    document.getElementById("promo-id").value = p.id;
    document.getElementById("promo-title").value = p.title || "";
    document.getElementById("promo-text").value = p.text || "";
    document.getElementById("promo-url").value = p.url || "";
    document.getElementById("promo-image-url").value = p.image_url || "";
    document.getElementById("promo-placement").value = p.placement || "sidebar";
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
      if (userLabel && session.user && session.user.email) {
        userLabel.textContent = session.user.email;
      }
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

    // Tabs
    var tabButtons = document.querySelectorAll("[data-admin-tab]");
    tabButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var tab = btn.getAttribute("data-admin-tab");
        tabButtons.forEach(function (b) { b.setAttribute("aria-selected", b === btn ? "true" : "false"); });
        var releasesSec = document.getElementById("tab-panel-releases");
        var promosSec = document.getElementById("tab-panel-promos");
        if (tab === "promos") {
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

    // Release quick actions
    var releasesBody = document.getElementById("admin-releases-body");
    if (releasesBody) {
      releasesBody.addEventListener("click", async function (e) {
        var btn = e.target.closest("button[data-act]");
        if (!btn) return;
        clearAdminAlert();
        var act = btn.getAttribute("data-act");
        var id = btn.getAttribute("data-id");
        var rel = state.releases.find(function (item) { return item.id === id; });
        if (!rel) return;

        try {
          if (act === "edit") {
            openReleaseEditor(id);
            return;
          }
          if (act === "approve") {
            await SB.restUpdate(
              "releases",
              "id=eq." + encodeURIComponent(id),
              {
                status: "approved",
                published_at: rel.published_at || new Date().toISOString()
              }
            );
            showAdminAlert("ok", 'Approved "' + rel.title + '". Static rebuild runs via GitHub Action webhook or push.');
          } else if (act === "reject") {
            await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), { status: "rejected" });
            showAdminAlert("warn", 'Rejected "' + rel.title + '".');
          } else if (act === "toggle-featured") {
            await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), { is_featured: !rel.is_featured });
            showAdminAlert("ok", 'Updated featured status for "' + rel.title + '".');
          } else if (act === "toggle-dofollow") {
            await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), { allow_dofollow: !rel.allow_dofollow });
            showAdminAlert("ok", 'Updated link policy for "' + rel.title + '".');
          } else if (act === "delete") {
            if (!root.confirm('Permanently delete "' + rel.title + '"?')) return;
            await SB.restDelete("releases", "id=eq." + encodeURIComponent(id));
            showAdminAlert("ok", "Release deleted.");
          }
          await loadAllData();
        } catch (err) {
          showAdminAlert("err", "Action failed: " + err.message);
        }
      });
    }

    // Release edit form save
    var editForm = document.getElementById("release-edit-form");
    if (editForm) {
      editForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        clearAdminAlert();
        var id = document.getElementById("edit-release-id").value;
        var existing = state.releases.find(function (item) { return item.id === id; });
        var status = document.getElementById("edit-status").value;
        var allowDofollow = document.getElementById("edit-dofollow").checked;
        var website = document.getElementById("edit-website").value.trim();
        var rawBody = document.getElementById("edit-body").value;
        var sanitizedBody = S.sanitizeRichHtml(rawBody, {
          allowDofollow: allowDofollow,
          primaryLinkAlreadyGranted: Boolean(allowDofollow && S.isSafeHttpUrl(website))
        });

        var tags = document
          .getElementById("edit-tags")
          .value.split(",")
          .map(function (t) { return t.trim(); })
          .filter(Boolean);

        var company = document.getElementById("edit-company").value.trim();
        var payload = {
          title: document.getElementById("edit-title").value.trim(),
          slug: S.slugify(document.getElementById("edit-slug").value.trim() || document.getElementById("edit-title").value.trim()),
          summary: document.getElementById("edit-summary").value.trim(),
          body: sanitizedBody,
          category: document.getElementById("edit-category").value,
          tags: tags,
          company: company,
          company_slug: S.slugify(company) || "company",
          website: website || null,
          dateline: document.getElementById("edit-dateline").value.trim() || null,
          contact_name: document.getElementById("edit-contact-name").value.trim() || null,
          contact_email: document.getElementById("edit-contact-email").value.trim(),
          image_url: document.getElementById("edit-image-url").value.trim() || null,
          status: status,
          is_featured: document.getElementById("edit-featured").checked,
          allow_dofollow: allowDofollow,
          promo_id: document.getElementById("edit-promo-id").value || null,
          admin_notes: document.getElementById("edit-admin-notes").value.trim() || null
        };

        if (status === "approved" && (!existing || !existing.published_at)) {
          payload.published_at = new Date().toISOString();
        }

        try {
          await SB.restUpdate("releases", "id=eq." + encodeURIComponent(id), payload);
          closeReleaseEditor();
          await loadAllData();
          showAdminAlert("ok", "Release changes saved.");
        } catch (err) {
          showAdminAlert("err", "Save failed: " + err.message);
        }
      });
    }

    var closeEditBtn = document.getElementById("close-edit-panel-btn");
    if (closeEditBtn) closeEditBtn.addEventListener("click", closeReleaseEditor);

    // Promo form save & upload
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
            image_url: imageUrl || null,
            placement: document.getElementById("promo-placement").value,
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
          if (act === "edit") {
            loadPromoIntoForm(id);
          } else if (act === "toggle") {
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

    // Restore session if already signed in
    var token = await SB.getValidAccessToken();
    if (token) {
      verifyAndEnterDashboard(SB.readSession());
    }
  });
})(window);
