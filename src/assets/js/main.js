(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;

  function renderPromoHtml(promo, placement) {
    if (!promo || !S.isSafeHttpUrl(promo.url)) return "";
    var imgHtml =
      promo.image_url && S.isSafeAssetOrHttpUrl(promo.image_url)
        ? '<img class="promo-img" src="' + S.escapeHtml(promo.image_url) + '" alt="' + S.escapeHtml(promo.title) + '" loading="lazy" width="600" height="260">'
        : "";
    var extraClass =
      placement === "in_article"
        ? "promo-block promo-block-in-article" + (imgHtml ? " has-image" : "")
        : placement === "footer_banner"
        ? "promo-block promo-block-footer"
        : "promo-block";

    if (placement === "in_article") {
      return (
        '<aside class="' + extraClass + '" aria-label="Sponsored promotion">' +
        (imgHtml ? "<div>" + imgHtml + "</div>" : "") +
        '<div><div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>' +
        '<h3 class="promo-title">' + S.escapeHtml(promo.title) + "</h3>" +
        '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p>" +
        '<a class="btn btn-secondary btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener noreferrer">Learn More</a>' +
        "</div></aside>"
      );
    }

    if (placement === "footer_banner") {
      return (
        '<aside class="' + extraClass + '" aria-label="Sponsored promotion">' +
        '<div><div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>' +
        '<h3 class="promo-title">' + S.escapeHtml(promo.title) + "</h3>" +
        '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p></div>" +
        '<a class="btn btn-primary btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener noreferrer">Visit Partner</a>' +
        "</aside>"
      );
    }

    return (
      '<aside class="' + extraClass + '" aria-label="Sponsored promotion">' +
      '<div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>' +
      imgHtml +
      '<h3 class="promo-title">' + S.escapeHtml(promo.title) + "</h3>" +
      '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p>" +
      '<a class="btn btn-secondary btn-sm" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener noreferrer">Explore</a>' +
      "</aside>"
    );
  }

  function isWithinSchedule(promo, nowMs) {
    if (!promo || !promo.is_active) return false;
    if (promo.start_date && new Date(promo.start_date).getTime() > nowMs) return false;
    if (promo.end_date && new Date(promo.end_date).getTime() < nowMs) return false;
    return true;
  }

  function setupExitIntent(promo) {
    if (!promo || !S.isSafeHttpUrl(promo.url)) return;
    try {
      if (sessionStorage.getItem("ppr_exit_promo_seen") === "1") return;
    } catch (_err) {
      // ignore
    }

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
          ? '<img class="promo-img" src="' + S.escapeHtml(promo.image_url) + '" alt="' + S.escapeHtml(promo.title) + '" loading="lazy">'
          : "";
      backdrop.innerHTML =
        '<div class="promo-modal">' +
        '<button type="button" class="promo-modal-close" aria-label="Close promotion">&times;</button>' +
        '<div class="promo-header"><span class="badge badge-sponsored">Sponsored</span></div>' +
        imgHtml +
        '<h2 id="exit-promo-title" class="promo-title" style="font-size:1.35rem">' + S.escapeHtml(promo.title) + "</h2>" +
        '<p class="promo-text">' + S.escapeHtml(promo.text) + "</p>" +
        '<a class="btn btn-primary" href="' + S.escapeHtml(promo.url) + '" target="_blank" rel="sponsored noopener noreferrer">Learn More</a>' +
        "</div>";
      document.body.appendChild(backdrop);
    }

    function closeModal() {
      backdrop.hidden = true;
      try {
        sessionStorage.setItem("ppr_exit_promo_seen", "1");
      } catch (_err) {
        // ignore
      }
    }

    var closeBtn = backdrop.querySelector(".promo-modal-close");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !backdrop.hidden) closeModal();
    });

    var triggered = false;
    document.addEventListener("mouseleave", function (e) {
      if (triggered) return;
      if (e.clientY <= 4) {
        triggered = true;
        backdrop.hidden = false;
        try {
          sessionStorage.setItem("ppr_exit_promo_seen", "1");
        } catch (_err) {
          // ignore
        }
      }
    });
  }

  async function hydratePromotions() {
    var slots = document.querySelectorAll("[data-promo-slot]");
    var attachedId = "";
    var articleEl = document.querySelector("[data-attached-promo-id]");
    if (articleEl) {
      attachedId = articleEl.getAttribute("data-attached-promo-id") || "";
    }

    var inlineExitJson = document.getElementById("ppr-exit-promo-data");
    var staticExitPromo = null;
    if (inlineExitJson) {
      try {
        staticExitPromo = JSON.parse(inlineExitJson.textContent || "null");
      } catch (_err) {
        staticExitPromo = null;
      }
    }

    var cfg = SB ? SB.getConfig() : { configured: false };
    if (!cfg.configured) {
      if (staticExitPromo && isWithinSchedule(staticExitPromo, Date.now())) {
        setupExitIntent(staticExitPromo);
      }
      return;
    }

    try {
      var rows = await SB.restSelect("promotions", "is_active=eq.true&order=created_at.desc", false);
      var nowMs = Date.now();
      var active = (rows || []).filter(function (p) {
        return isWithinSchedule(p, nowMs);
      });

      var attachedPromo = attachedId
        ? active.find(function (p) {
            return p.id === attachedId;
          })
        : null;

      slots.forEach(function (slot) {
        var placement = slot.getAttribute("data-promo-slot");
        var chosen = null;
        if (attachedPromo && attachedPromo.placement === placement) {
          chosen = attachedPromo;
        } else if (attachedPromo && placement === "sidebar" && !active.some(function (p) { return p.placement === "sidebar"; })) {
          chosen = attachedPromo;
        } else {
          chosen = active.find(function (p) {
            return p.placement === placement;
          });
        }

        if (placement === "in_article") {
          var bodyContainer = document.getElementById("release-article-body");
          if (bodyContainer && chosen) {
            var existingInArticle = bodyContainer.querySelector(".promo-block-in-article");
            if (existingInArticle) existingInArticle.remove();
            var html = renderPromoHtml(chosen, "in_article");
            var paragraphs = bodyContainer.querySelectorAll("p");
            var target = paragraphs.length >= 2 ? paragraphs[1] : paragraphs[paragraphs.length - 1];
            if (target) {
              target.insertAdjacentHTML("afterend", html);
            } else {
              bodyContainer.insertAdjacentHTML("beforeend", html);
            }
          }
          return;
        }

        if (chosen) {
          slot.innerHTML = renderPromoHtml(chosen, placement);
        }
      });

      var exitPromo =
        (attachedPromo && attachedPromo.placement === "exit_intent" ? attachedPromo : null) ||
        active.find(function (p) {
          return p.placement === "exit_intent";
        }) ||
        staticExitPromo;

      if (exitPromo && isWithinSchedule(exitPromo, nowMs)) {
        setupExitIntent(exitPromo);
      }
    } catch (_err) {
      if (staticExitPromo && isWithinSchedule(staticExitPromo, Date.now())) {
        setupExitIntent(staticExitPromo);
      }
    }
  }

  function renderReleaseCardHtml(r) {
    var thumb =
      r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
        ? '<div class="release-card-thumb"><a href="/releases/' +
          encodeURIComponent(r.slug) +
          '/"><img src="' +
          S.escapeHtml(r.image_url) +
          '" alt="' +
          S.escapeHtml(r.title) +
          '" loading="lazy" width="380" height="238"></a></div>'
        : "";
    var catSlug = S.slugify(r.category);
    var compSlug = r.company_slug || S.slugify(r.company);
    var relUrl = r._liveOnly ? "/release/?slug=" + encodeURIComponent(r.slug) : "/releases/" + encodeURIComponent(r.slug) + "/";
    return (
      '<article class="release-card' + (thumb ? " has-thumb" : "") + '">' +
      '<div>' +
      '<div class="eyebrow"><a class="badge badge-accent" href="/category/' + encodeURIComponent(catSlug) + '/">' + S.escapeHtml(r.category) + "</a>" +
      (r.is_featured ? '<span class="badge">Featured</span>' : "") +
      "</div>" +
      '<h2><a href="' + relUrl + '">' + S.escapeHtml(r.title) + "</a></h2>" +
      '<p class="release-summary">' + S.escapeHtml(r.summary) + "</p>" +
      '<div class="release-meta">' +
      '<span>By <a href="/company/' + encodeURIComponent(compSlug) + '/">' + S.escapeHtml(r.company) + "</a></span>" +
      (r.dateline ? "<span>" + S.escapeHtml(r.dateline) + "</span>" : "") +
      '<time datetime="' + S.escapeHtml(r.published_at || r.submitted_at || "") + '">' + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</time>" +
      "</div>" +
      "</div>" +
      thumb +
      "</article>"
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
          var live = await SB.restSelect(
            "releases",
            "status=eq.approved&order=published_at.desc.nullslast&limit=50",
            false
          );
          var seen = {};
          indexData.forEach(function (item) {
            seen[item.slug] = true;
          });
          (live || []).forEach(function (r) {
            if (!seen[r.slug]) {
              r._liveOnly = true;
              r.excerpt = S.stripHtml(r.body).slice(0, 320);
              indexData.unshift(r);
            }
          });
        } catch (_err) {
          // keep static index
        }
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
          var haystack = [
            item.title,
            item.summary,
            item.company,
            item.category,
            item.dateline,
            (item.tags || []).join(" "),
            item.excerpt || ""
          ]
            .join(" ")
            .toLowerCase();
          return haystack.indexOf(q) !== -1;
        });
        if (metaEl) {
          metaEl.textContent =
            matches.length === 0
              ? 'No releases matched "' + query + '".'
              : matches.length + ' release' + (matches.length === 1 ? "" : "s") + ' matched "' + query + '".';
        }
        if (matches.length === 0) {
          resultsEl.innerHTML =
            '<div class="prose-card"><p>No matching press releases were found. Try another keyword or browse by category.</p></div>';
        } else {
          resultsEl.innerHTML = matches.map(renderReleaseCardHtml).join("");
        }
      });
    }

    searchForm.addEventListener("submit", function (e) {
      e.preventDefault();
      runFilter(searchInput.value);
    });

    searchInput.addEventListener("input", function () {
      if (!searchInput.value.trim()) {
        runFilter("");
      }
    });

    // Sync live approved releases on homepage even before search if Supabase has newer releases
    var cfg = SB ? SB.getConfig() : { configured: false };
    if (cfg.configured && document.body.getAttribute("data-page") === "home") {
      try {
        var liveReleases = await SB.restSelect(
          "releases",
          "status=eq.approved&order=published_at.desc.nullslast&limit=25",
          false
        );
        if (Array.isArray(liveReleases) && liveReleases.length > 0) {
          var existingSlugs = {};
          resultsEl.querySelectorAll("[data-release-slug]").forEach(function (el) {
            existingSlugs[el.getAttribute("data-release-slug")] = true;
          });
          var newOnes = liveReleases.filter(function (r) {
            return !existingSlugs[r.slug];
          });
          if (newOnes.length > 0) {
            newOnes.forEach(function (r) {
              r._liveOnly = true;
            });
            resultsEl.insertAdjacentHTML("afterbegin", newOnes.map(renderReleaseCardHtml).join(""));
            initialHtml = resultsEl.innerHTML;
          }
        }
      } catch (_err) {
        // fallback cleanly to pre-rendered list
      }
    }
  }

  async function initLiveReleaseViewer() {
    var rootEl = document.getElementById("live-release-viewer");
    if (!rootEl) return;

    var params = new URLSearchParams(window.location.search);
    var slug = params.get("slug");
    if (!slug) {
      rootEl.innerHTML = '<div class="prose-card"><h1>Release Not Specified</h1><p>Return to the <a href="/">homepage</a> to browse latest dispatches.</p></div>';
      return;
    }

    var cfg = SB ? SB.getConfig() : { configured: false };
    if (!cfg.configured) {
      rootEl.innerHTML = '<div class="prose-card"><h1>Release Unavailable</h1><p>Configure Supabase in <code>config.js</code> or view pre-rendered releases from the <a href="/">homepage</a>.</p></div>';
      return;
    }

    try {
      var rows = await SB.restSelect("releases", "slug=eq." + encodeURIComponent(slug) + "&status=eq.approved&limit=1", false);
      var r = rows && rows[0];
      if (!r) {
        rootEl.innerHTML = '<div class="prose-card"><h1>Release Not Found</h1><p>This press release is pending review or unavailable.</p></div>';
        return;
      }

      document.title = r.title + " — Public PR Release";
      var hasWebsite = S.isSafeHttpUrl(r.website);
      var websiteRel = r.allow_dofollow ? "noopener noreferrer" : "nofollow noopener noreferrer";
      var bodyHtml = S.sanitizeRichHtml(r.body, {
        allowDofollow: Boolean(r.allow_dofollow),
        primaryLinkAlreadyGranted: Boolean(r.allow_dofollow && hasWebsite)
      });

      var heroImg =
        r.image_url && S.isSafeAssetOrHttpUrl(r.image_url)
          ? '<figure class="article-hero"><img src="' + S.escapeHtml(r.image_url) + '" alt="' + S.escapeHtml(r.title) + '"></figure>'
          : "";

      var tagsHtml = (r.tags || [])
        .map(function (t) {
          return '<a class="tag-pill" href="/tag/' + encodeURIComponent(S.slugify(t)) + '/">' + S.escapeHtml(t) + "</a>";
        })
        .join("");

      rootEl.setAttribute("data-attached-promo-id", r.promo_id || "");
      rootEl.innerHTML =
        '<article class="article-shell">' +
        '<header class="article-header">' +
        '<div class="eyebrow"><a class="badge badge-accent" href="/category/' + encodeURIComponent(S.slugify(r.category)) + '/">' + S.escapeHtml(r.category) + "</a></div>" +
        '<h1 class="page-title">' + S.escapeHtml(r.title) + "</h1>" +
        '<p class="article-deck">' + S.escapeHtml(r.summary) + "</p>" +
        '<div class="release-meta">' +
        '<span>Issued by <strong>' + S.escapeHtml(r.company) + "</strong></span>" +
        (r.dateline ? "<span>Dateline: " + S.escapeHtml(r.dateline) + "</span>" : "") +
        '<time datetime="' + S.escapeHtml(r.published_at || r.submitted_at) + '">' + S.escapeHtml(S.formatDate(r.published_at || r.submitted_at)) + "</time>" +
        "</div></header>" +
        heroImg +
        '<div id="release-article-body" class="article-body">' + bodyHtml + "</div>" +
        (tagsHtml ? '<div class="tag-row">' + tagsHtml + "</div>" : "") +
        '<section class="contact-box"><h2>Media Contact</h2><div class="contact-grid">' +
        "<div><strong>Organization:</strong> " + S.escapeHtml(r.company) + "</div>" +
        (r.contact_name ? "<div><strong>Contact:</strong> " + S.escapeHtml(r.contact_name) + "</div>" : "") +
        '<div><strong>Email:</strong> <a href="mailto:' + S.escapeHtml(r.contact_email) + '">' + S.escapeHtml(r.contact_email) + "</a></div>" +
        (hasWebsite
          ? '<div><strong>Website:</strong> <a href="' + S.escapeHtml(r.website) + '" target="_blank" rel="' + websiteRel + '">' + S.escapeHtml(r.website) + "</a></div>"
          : "") +
        "</div>" +
        '<p class="policy-note">Link policy: ' +
        (r.allow_dofollow ? "One editorial-approved dofollow link active on this release." : 'Standard rel="nofollow" outbound link policy applies.') +
        "</p></section></article>";

      hydratePromotions();
    } catch (err) {
      rootEl.innerHTML = '<div class="alert alert-err">Unable to load release: ' + S.escapeHtml(err.message) + "</div>";
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    initSearch();
    initLiveReleaseViewer();
    hydratePromotions();
  });
})(window);
