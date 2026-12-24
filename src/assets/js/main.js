(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;
  var EXIT_DAY_KEY = "ppr_exit_promo_last_ms";
  var ONE_DAY_MS = 24 * 60 * 60 * 1000;

  function normalizePlacement(p) {
    if (p === "sidebar") return "sidebar_card";
    if (p === "footer_banner") return "footer_strip";
    return p;
  }

  function initials(name) {
    return String(name || "PR")
      .replace(/\(demo\)/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(function (w) { return w[0] ? w[0].toUpperCase() : ""; })
      .join("") || "PR";
  }

  function renderIssuerBadge(r) {
    if (r.logo_url && S.isSafeAssetOrHttpUrl(r.logo_url)) {
      return '<img class="issuer-logo" src="' + S.escapeHtml(r.logo_url) + '" alt="' + S.escapeHtml(r.company) + ' logo" loading="lazy" width="24" height="24">';
    }
    return '<span class="issuer-monogram" aria-hidden="true">' + S.escapeHtml(initials(r.company)) + "</span>";
  }

  function renderPromoHtml(promo, placement) {
    if (!promo || !S.isSafeHttpUrl(promo.url)) return "";
    var norm = normalizePlacement(placement);
    var btnLabel = S.escapeHtml(promo.button_label || "Learn More");
    var imgHtml =
      promo.image_url && S.isSafeAssetOrHttpUrl(promo.image_url)
        ? '<img class="promo-img" src="' + S.escapeHtml(promo.image_url) + '" alt="' + S.escapeHtml(promo.title) + ' sponsored image" loading="lazy" width="600" height="260">'
        : "";

    if (norm === "in_article") {
      return (
        '<aside class="promo-block promo-block-in-article' + (imgHtml ? " has-image" : "") + '" aria-label="Sponsored promotion">' +
        (imgHtml ? "<div>" + imgHtml + "</div>" : "") +
        '<div><span class="badge badge-sponsored">Sponsored</span>' +
        '<h3 class="promo-title">' + S.escapeHtml(promo.title) + "</h3>" +
        '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p>" +
        '<a class="btn btn-outline btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener">' + btnLabel + "</a>" +
        "</div></aside>"
      );
    }

    if (norm === "homepage_banner" || norm === "footer_strip") {
      var cls = norm === "homepage_banner" ? "promo-block promo-block-banner" : "promo-block promo-block-footer";
      return (
        '<aside class="' + cls + '" aria-label="Sponsored promotion">' +
        '<div><span class="badge badge-sponsored">Sponsored</span>' +
        '<h3 class="promo-title">' + S.escapeHtml(promo.title) + "</h3>" +
        '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p></div>" +
        '<a class="btn btn-navy btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener">' + btnLabel + "</a>" +
        "</aside>"
      );
    }

    return (
      '<aside class="promo-block" aria-label="Sponsored promotion">' +
      '<div style="margin-bottom:0.5rem;"><span class="badge badge-sponsored">Sponsored</span></div>' +
      imgHtml +
      '<h3 class="promo-title">' + S.escapeHtml(promo.title) + "</h3>" +
      '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p>" +
      '<a class="btn btn-outline btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener">' + btnLabel + "</a>" +
      "</aside>"
    );
  }

  function isWithinSchedule(promo, nowMs) {
    if (!promo || !promo.is_active) return false;
    if (promo.start_date && new Date(promo.start_date).getTime() > nowMs) return false;
    if (promo.end_date && new Date(promo.end_date).getTime() < nowMs) return false;
    return true;
  }

  function pickPromoForSlot(activePromos, placement, ctx) {
    var matching = activePromos.filter(function (p) { return normalizePlacement(p.placement) === placement; });
    if (ctx.releaseId) {
      var pinnedRel = matching.find(function (p) { return p.id === ctx.attachedId || p.pinned_release_id === ctx.releaseId; });
      if (pinnedRel) return pinnedRel;
    }
    if (ctx.category) {
      var pinnedCat = matching.find(function (p) { return p.pinned_category && p.pinned_category === ctx.category; });
      if (pinnedCat) return pinnedCat;
    }
    var general = matching.find(function (p) { return !p.pinned_release_id && !p.pinned_category; });
    return general || matching[0] || null;
  }

  function setupExitIntent(promo) {
    if (!promo || !S.isSafeHttpUrl(promo.url)) return;
    if (root.innerWidth < 768) return;

    try {
      var lastSeen = Number(localStorage.getItem(EXIT_DAY_KEY) || "0");
      if (lastSeen && Date.now() - lastSeen < ONE_DAY_MS) return;
    } catch (_err) {}

    var backdrop = document.getElementById("promo-exit-backdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "promo-exit-backdrop";
      backdrop.className = "promo-modal-backdrop";
      backdrop.hidden = true;
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");
      backdrop.setAttribute("aria-labelledby", "exit-promo-title");
      var imgHtml =
        promo.image_url && S.isSafeAssetOrHttpUrl(promo.image_url)
          ? '<img class="promo-img" style="margin:0.65rem 0;" src="' + S.escapeHtml(promo.image_url) + '" alt="' + S.escapeHtml(promo.title) + ' sponsored banner" loading="lazy">'
          : "";
      var btnLabel = S.escapeHtml(promo.button_label || "Learn More");
      backdrop.innerHTML =
        '<div class="promo-modal">' +
        '<button type="button" class="promo-modal-close" aria-label="Close promotion">&times;</button>' +
        '<div><span class="badge badge-sponsored">Sponsored</span></div>' +
        imgHtml +
        '<h2 id="exit-promo-title" class="promo-title" style="font-size:1.35rem;margin-top:0.5rem;">' + S.escapeHtml(promo.title) + "</h2>" +
        '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p>" +
        '<a class="btn btn-accent" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener">' + btnLabel + "</a>" +
        "</div>";
      document.body.appendChild(backdrop);
    }

    function markSeenToday() {
      try { localStorage.setItem(EXIT_DAY_KEY, String(Date.now())); } catch (_err) {}
    }

    function closeModal() {
      backdrop.hidden = true;
      markSeenToday();
    }

    var closeBtn = backdrop.querySelector(".promo-modal-close");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) closeModal(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !backdrop.hidden) closeModal(); });

    var triggered = false;
    document.addEventListener("mouseleave", function (e) {
      if (triggered || root.innerWidth < 768) return;
      if (e.clientY <= 4) {
        triggered = true;
        backdrop.hidden = false;
        markSeenToday();
      }
    });
  }


  // Sponsored popup: once per session, 20 seconds after arrival, easy to close.
  var POPUP_SESSION_KEY = "ppr_popup_seen";

  function setupTimedPopup(promo) {
    if (!promo || !S.isSafeHttpUrl(promo.url)) return;
    try {
      if (sessionStorage.getItem(POPUP_SESSION_KEY)) return;
    } catch (_err) { return; }

    var delay = 20000;
    var backdrop = document.createElement("div");
    backdrop.className = "ppr-popup-backdrop";
    backdrop.hidden = true;
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "popup-promo-title");
    var imgHtml =
      promo.image_url && S.isSafeAssetOrHttpUrl(promo.image_url)
        ? '<img class="promo-img" src="' + S.escapeHtml(promo.image_url) + '" alt="' + S.escapeHtml(promo.title) + ' sponsored image" loading="lazy">'
        : "";
    backdrop.innerHTML =
      '<div class="ppr-popup">' +
      '<button type="button" class="ppr-popup-close" aria-label="Close promotion">&times;</button>' +
      '<span class="badge badge-sponsored">Sponsored</span>' +
      imgHtml +
      '<h2 id="popup-promo-title">' + S.escapeHtml(promo.title) + "</h2>" +
      '<p>' + S.escapeHtml(promo.text) + "</p>" +
      '<a class="btn btn-navy btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener">' +
      S.escapeHtml(promo.button_label || "Learn more") +
      "</a></div>";
    document.body.appendChild(backdrop);

    function close() {
      backdrop.hidden = true;
      try { sessionStorage.setItem(POPUP_SESSION_KEY, "1"); } catch (_err) {}
    }
    backdrop.querySelector(".ppr-popup-close").addEventListener("click", close);
    backdrop.addEventListener("click", function (e) { if (e.target === backdrop) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !backdrop.hidden) close(); });

    setTimeout(function () {
      try { if (sessionStorage.getItem(POPUP_SESSION_KEY)) return; } catch (_err) {}
      backdrop.hidden = false;
    }, delay);
  }

  function initTimedPopup() {
    var el = document.getElementById("ppr-popup-promo-data");
    if (!el) return;
    var promo = null;
    try { promo = JSON.parse(el.textContent || "null"); } catch (_err) { promo = null; }
    if (promo) setupTimedPopup(promo);
  }

  async function hydratePromotions() {
    var slots = document.querySelectorAll("[data-promo-slot]");
    var articleEl = document.querySelector("[data-release-context]");
    var ctx = {
      attachedId: articleEl ? articleEl.getAttribute("data-attached-promo-id") || "" : "",
      releaseId: articleEl ? articleEl.getAttribute("data-release-id") || "" : "",
      category: document.body.getAttribute("data-category") || (articleEl ? articleEl.getAttribute("data-release-category") || "" : "")
    };

    var inlineExitJson = document.getElementById("ppr-exit-promo-data");
    var staticExitPromo = null;
    if (inlineExitJson) {
      try { staticExitPromo = JSON.parse(inlineExitJson.textContent || "null"); } catch (_err) { staticExitPromo = null; }
    }

    var cfg = SB ? SB.getConfig() : { configured: false };
    if (!cfg.configured) {
      if (staticExitPromo && isWithinSchedule(staticExitPromo, Date.now())) setupExitIntent(staticExitPromo);
      return;
    }

    try {
      var rows = await SB.restSelect("promotions", "is_active=eq.true&order=created_at.desc", false);
      var nowMs = Date.now();
      var active = (rows || []).filter(function (p) { return isWithinSchedule(p, nowMs); });

      slots.forEach(function (slot) {
        var placement = normalizePlacement(slot.getAttribute("data-promo-slot"));
        var chosen = pickPromoForSlot(active, placement, ctx);

        if (placement === "in_article") {
          var bodyContainer = document.getElementById("release-article-body");
          if (bodyContainer && chosen) {
            var existing = bodyContainer.querySelector(".promo-block-in-article");
            if (existing) existing.remove();
            var html = renderPromoHtml(chosen, "in_article");
            var paragraphs = bodyContainer.querySelectorAll("p");
            var target = paragraphs.length >= 2 ? paragraphs[1] : paragraphs[paragraphs.length - 1];
            if (target) target.insertAdjacentHTML("afterend", html);
            else bodyContainer.insertAdjacentHTML("beforeend", html);
          }
          return;
        }

        if (chosen) slot.innerHTML = renderPromoHtml(chosen, placement);
      });

      var exitPromo = pickPromoForSlot(active, "exit_intent", ctx) || staticExitPromo;
      if (exitPromo && isWithinSchedule(exitPromo, nowMs)) setupExitIntent(exitPromo);
    } catch (_err) {
      if (staticExitPromo && isWithinSchedule(staticExitPromo, Date.now())) setupExitIntent(staticExitPromo);
    }
  }

  function renderReleaseCardHtml(r) {
    var imgHtml =
      r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
        ? '<a class="release-card-img" href="' + (r._liveOnly ? "/release/?slug=" + encodeURIComponent(r.slug) : "/press-release/" + encodeURIComponent(r.slug) + "/") + '"><img src="' + S.escapeHtml(r.image_url) + '" alt="' + S.escapeHtml(r.title) + '" loading="lazy" width="800" height="420"></a>'
        : "";
    var catSlug = S.slugify(r.category);
    var compSlug = r.company_slug || S.slugify(r.company);
    var relUrl = r._liveOnly ? "/release/?slug=" + encodeURIComponent(r.slug) : "/press-release/" + encodeURIComponent(r.slug) + "/";
    return (
      '<article class="card release-card" data-release-slug="' + S.escapeHtml(r.slug) + '">' +
      imgHtml +
      '<div class="release-card-body">' +
      '<div style="display:flex;flex-wrap:wrap;gap:0.4rem;">' +
      '<a class="badge badge-cat" href="/category/' + encodeURIComponent(catSlug) + '/">' + S.escapeHtml(r.category) + "</a>" +
      (r.is_demo ? '<span class="badge badge-demo">Demo</span>' : "") +
      "</div>" +
      '<h3 class="release-card-title"><a href="' + relUrl + '">' + S.escapeHtml(r.title) + "</a></h3>" +
      '<p class="release-summary-clamp">' + S.escapeHtml(r.summary) + "</p>" +
      '<div class="release-meta" style="align-items:center;">' +
      '<span class="issuer-row">' + renderIssuerBadge(r) + '<a href="/company/' + encodeURIComponent(compSlug) + '/">' + S.escapeHtml(r.company) + "</a></span>" +
      '<time datetime="' + S.escapeHtml(r.published_at || r.submitted_at || "") + '">' + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</time>" +
      "</div></div></article>"
    );
  }

  async function initSearch() {
    var searchForm = document.getElementById("wire-search-form");
    var searchInput = document.getElementById("wire-search-input");
    var resultsEl = document.getElementById("wire-release-list");
    var metaEl = document.getElementById("wire-search-meta");
    if (!searchForm || !searchInput || !resultsEl) return;

    var initialHtml = resultsEl.innerHTML;
    var indexData = null;

    async function loadIndex() {
      if (indexData) return indexData;
      try {
        var res = await fetch("/search-index.json");
        indexData = await res.json();
      } catch (_err) {
        indexData = [];
      }

      var cfg = SB ? SB.getConfig() : { configured: false };
      if (cfg.configured) {
        try {
          var live = await SB.restSelect("releases", "status=eq.approved&order=published_at.desc.nullslast&limit=50", false);
          var seen = {};
          indexData.forEach(function (item) { seen[item.slug] = true; });
          (live || []).forEach(function (r) {
            if (!seen[r.slug]) {
              r._liveOnly = true;
              r.excerpt = S.stripHtml(r.body).slice(0, 320);
              indexData.unshift(r);
            }
          });
        } catch (_err) {}
      }
      return indexData;
    }

    function runFilter(query) {
      var q = String(query || "").trim().toLowerCase();
      if (!q) {
        resultsEl.innerHTML = initialHtml;
        if (metaEl) metaEl.textContent = "";
        return;
      }
      loadIndex().then(function (items) {
        var matches = items.filter(function (item) {
          var hay = [item.title, item.summary, item.company, item.category, item.dateline, (item.tags || []).join(" "), item.excerpt || ""]
            .join(" ")
            .toLowerCase();
          return hay.indexOf(q) !== -1;
        });
        if (metaEl) {
          metaEl.textContent =
            matches.length === 0
              ? 'No releases matched "' + query + '".'
              : matches.length + " release" + (matches.length === 1 ? "" : "s") + ' matched "' + query + '".';
        }
        resultsEl.innerHTML =
          matches.length === 0
            ? '<div class="card prose-card" style="grid-column:1/-1;"><p>No matching press releases were found. Try another keyword or browse by category.</p></div>'
            : matches.map(renderReleaseCardHtml).join("");
      });
    }

    searchForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runFilter(searchInput.value);
    });

    searchInput.addEventListener("input", function () {
      if (!searchInput.value.trim()) runFilter("");
    });

    var urlQ = new URLSearchParams(root.location.search).get("q");
    if (urlQ) {
      searchInput.value = urlQ;
      runFilter(urlQ);
    }

    var cfg = SB ? SB.getConfig() : { configured: false };
    if (cfg.configured && (document.body.getAttribute("data-page") === "home" || document.body.getAttribute("data-page") === "newswire")) {
      try {
        var liveReleases = await SB.restSelect("releases", "status=eq.approved&order=published_at.desc.nullslast&limit=25", false);
        if (Array.isArray(liveReleases) && liveReleases.length > 0) {
          var existingSlugs = {};
          resultsEl.querySelectorAll("[data-release-slug]").forEach(function (el) {
            existingSlugs[el.getAttribute("data-release-slug")] = true;
          });
          var newOnes = liveReleases.filter(function (r) { return !existingSlugs[r.slug]; });
          if (newOnes.length > 0) {
            newOnes.forEach(function (r) { r._liveOnly = true; });
            resultsEl.insertAdjacentHTML("afterbegin", newOnes.map(renderReleaseCardHtml).join(""));
            initialHtml = resultsEl.innerHTML;
          }
        }
      } catch (_err) {}
    }
  }

  function initMobileMenu() {
    var btn = document.getElementById("nav-toggle-btn");
    var drawer = document.getElementById("mobile-nav-drawer");
    if (!btn || !drawer) return;

    btn.addEventListener("click", function () {
      var expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", expanded ? "false" : "true");
      drawer.hidden = expanded;
    });

    drawer.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        btn.setAttribute("aria-expanded", "false");
        drawer.hidden = true;
      });
    });
  }

  function initShareButtons() {
    var copyBtn = document.getElementById("share-copy-btn");
    if (!copyBtn) return;
    copyBtn.addEventListener("click", function () {
      var url = root.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          copyBtn.textContent = "Link Copied";
          setTimeout(function () { copyBtn.textContent = "Copy Link"; }, 2000);
        });
      }
    });
  }

  async function initLiveReleaseViewer() {
    var rootEl = document.getElementById("live-release-viewer");
    if (!rootEl) return;

    var slug = new URLSearchParams(root.location.search).get("slug");
    if (!slug) {
      rootEl.innerHTML = '<div class="card prose-card"><h1>Release Not Specified</h1><p>Return to the <a href="/">homepage</a> to browse latest dispatches.</p></div>';
      return;
    }

    var cfg = SB ? SB.getConfig() : { configured: false };
    if (!cfg.configured) {
      rootEl.innerHTML = '<div class="card prose-card"><h1>Release Unavailable</h1><p>Configure Supabase in <code>config.js</code> or view pre-rendered releases from the <a href="/">homepage</a>.</p></div>';
      return;
    }

    try {
      var rows = await SB.restSelect("releases", "slug=eq." + encodeURIComponent(slug) + "&status=eq.approved&limit=1", false);
      var r = rows && rows[0];
      if (!r) {
        rootEl.innerHTML = '<div class="card prose-card"><h1>Release Not Found</h1><p>This press release is pending review or unavailable.</p></div>';
        return;
      }

      document.title = r.title + " | Public PR Release";
      var hasWebsite = S.isSafeHttpUrl(r.website);
      var websiteRel = r.allow_dofollow ? "noopener" : "nofollow noopener";
      var bodyHtml = S.sanitizeRichHtml(r.body, {
        allowDofollow: Boolean(r.allow_dofollow),
        primaryLinkAlreadyGranted: Boolean(r.allow_dofollow && hasWebsite)
      });

      var heroImg =
        r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
          ? '<figure class="article-hero"><img src="' + S.escapeHtml(r.image_url) + '" alt="' + S.escapeHtml(r.title) + '"></figure>'
          : "";
      var tagsHtml = (r.tags || []).map(function (t) {
        return '<a class="tag-pill" href="/tag/' + encodeURIComponent(S.slugify(t)) + '/">' + S.escapeHtml(t) + "</a>";
      }).join("");
      var aboutText = r.company_about || (r.company + " distributes official announcements via Public PR Release.");
      var editorName = r.reviewed_by || (root.PPR_CONFIG && root.PPR_CONFIG.EDITOR_NAME) || "Editorial Desk";

      rootEl.setAttribute("data-release-context", "1");
      rootEl.setAttribute("data-release-id", r.id || "");
      rootEl.setAttribute("data-release-category", r.category || "");
      rootEl.setAttribute("data-attached-promo-id", r.promo_id || "");

      rootEl.innerHTML =
        '<article class="card article-card">' +
        '<header class="article-header">' +
        '<div style="margin-bottom:0.55rem;"><a class="badge badge-cat" href="/category/' + encodeURIComponent(S.slugify(r.category)) + '/">' + S.escapeHtml(r.category) + "</a></div>" +
        '<h1 class="page-title">' + S.escapeHtml(r.title) + "</h1>" +
        '<p class="article-deck">' + S.escapeHtml(r.summary) + "</p>" +
        '<div class="article-dateline">' +
        (r.dateline ? S.escapeHtml(r.dateline) + " | " : "") +
        '<time datetime="' + S.escapeHtml(r.published_at || r.submitted_at) + '">' + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</time>" +
        "</div>" +
        '<div class="release-meta" style="align-items:center;">' +
        '<span class="issuer-row">' + renderIssuerBadge(r) + "Issued by <strong>" + S.escapeHtml(r.company) + "</strong></span>" +
        "</div>" +
        '<div class="trust-bar">' +
        '<span>Reviewed by <strong>' + S.escapeHtml(editorName) + "</strong></span>" +
        "<span>Published: " + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</span>" +
        "<span>Updated: " + S.escapeHtml(S.formatDate(r.updated_at || r.published_at || r.submitted_at)) + "</span>" +
        '<a href="/editorial-policy/">Editorial Policy</a>' +
        "</div></header>" +
        heroImg +
        '<div id="release-article-body" class="article-body">' + bodyHtml + "</div>" +
        (tagsHtml ? '<div class="tag-row">' + tagsHtml + "</div>" : "") +
        '<section class="info-box"><h2>About ' + S.escapeHtml(r.company) + "</h2><p style=\"margin:0 0 0.5rem;\">" + S.escapeHtml(aboutText) + "</p>" +
        (hasWebsite ? '<p style="margin:0;"><a href="' + S.escapeHtml(r.website) + '" target="_blank" rel="' + websiteRel + '">' + S.escapeHtml(r.website) + "</a></p>" : "") +
        "</section>" +
        '<section class="info-box"><h2>Media Contact</h2><div class="contact-grid">' +
        "<div><strong>Organization:</strong> " + S.escapeHtml(r.company) + "</div>" +
        (r.contact_name ? "<div><strong>Contact:</strong> " + S.escapeHtml(r.contact_name) + "</div>" : "") +
        '<div><strong>Email:</strong> <a href="mailto:' + S.escapeHtml(r.contact_email) + '">' + S.escapeHtml(r.contact_email) + "</a></div>" +
        "</div>" +
        "</section></article>";

      hydratePromotions();
    } catch (err) {
      rootEl.innerHTML = '<div class="alert alert-err">Unable to load release: ' + S.escapeHtml(err.message) + "</div>";
    }
  }

  // The date strip and the copyright year come from the visitor's clock, never from
  // the build. A static page cannot know which day it is being read on, and a build
  // stamp leaves yesterday's date on the page until the next deploy.
  // The site has one clock: Asia/Kolkata, whatever timezone the reader is in.
  function istParts(date) {
    var parts = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata"
    }).formatToParts(date);
    var get = function (t) { var hit = parts.filter(function (p) { return p.type === t; })[0]; return hit ? hit.value : ""; };
    return { day: get("day"), month: get("month"), year: get("year"), hour: get("hour"), minute: get("minute") };
  }

  function initTodayDate() {
    var now = new Date();
    var timeEl = document.getElementById("today-date");
    if (timeEl) {
      // One timestamp format across the site: 18 Dec 2026, 11:15 IST
      var t = istParts(now);
      timeEl.textContent = t.day + " " + t.month + " " + t.year + ", " + t.hour + ":" + t.minute + " IST";
      timeEl.setAttribute("datetime", t.year + "-" + t.month + "-" + t.day);
    }
    var yearEl = document.getElementById("footer-year");
    if (yearEl) yearEl.textContent = istParts(now).year;
  }

  // Search is an icon that opens a field, not a box that eats a third of the bar.
  function initMastheadSearch() {
    var toggle = document.getElementById("np-search-toggle");
    var field = document.getElementById("np-search-field");
    if (!toggle || !field) return;
    var input = field.querySelector("input");
    toggle.addEventListener("click", function () {
      var open = field.hasAttribute("hidden");
      if (open) {
        field.removeAttribute("hidden");
        toggle.setAttribute("aria-expanded", "true");
        toggle.setAttribute("aria-label", "Close search");
        if (input) input.focus();
      } else {
        field.setAttribute("hidden", "");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Open search");
      }
    });
  }

  // The condensed bar is fixed and overlaid, so it never shifts the page.
  function initCondensedHeader() {
    var header = document.getElementById("site-header");
    var bar = document.getElementById("np-condensed");
    if (!header || !bar) return;
    var ticking = false;
    var update = function () {
      var threshold = header.offsetHeight;
      var past = window.scrollY > threshold + 8;
      bar.classList.toggle("is-visible", past);
      bar.setAttribute("aria-hidden", past ? "false" : "true");
      ticking = false;
    };
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTodayDate();
    initMobileMenu();
    initMastheadSearch();
    initCondensedHeader();
    initShareButtons();
    initSearch();
    initLiveReleaseViewer();
    initTimedPopup();
    hydratePromotions();
  });
})(window);
