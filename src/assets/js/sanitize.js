(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PPRSanitize = factory();
  }
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  // The browser global, so helpers below can read window.PPR_CONFIG. Without
  // this, every call that did not pass siteUrl threw "root is not defined" and
  // the paste cleaner returned nothing.
  var root = typeof self !== "undefined" ? self : typeof globalThis !== "undefined" ? globalThis : {};

  // NewsPRly sections. These drive the submit form, the admin dropdowns and the
  // section pages. Existing releases keep whatever category they were filed
  // under; their old /category/ pages are still generated from that value.
  var CATEGORIES = [
    "Market News",
    "Project Launches",
    "Policy & RERA",
    "City Guides",
    "Home Buying Tips",
    "Press Releases"
  ];

  var SPAM_TERMS = [
    "viagra",
    "cialis",
    "casino online",
    "online gambling",
    "porn",
    "xxx",
    "payday loan",
    "crypto giveaway",
    "guaranteed profit",
    "wire transfer scam",
    "buy followers",
    "hacked account",
    "darkweb",
    "escort service",
    "casino",
    "betting tips",
    "crypto investment",
    "crypto signal",
    "adult content",
    "adult video",
    "pharmacy online",
    "pharma wholesale",
    "buy prescription drugs",
    "sports betting",
    "loan approval guaranteed"
  ];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function slugify(input) {
    return String(input || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function isSafeHttpUrl(url) {
    if (!url || typeof url !== "string") return false;
    var trimmed = url.trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed);
  }

  // A path on this site, such as /rera/maharera/. Same origin only: it may not
  // start with // and may not carry a scheme, so it cannot leave the site.
  function isSafeSitePath(url) {
    if (!url || typeof url !== "string") return false;
    var trimmed = url.trim();
    if (!/^\/(?!\/)/.test(trimmed)) return false;
    if (/[\s"'<>]/.test(trimmed)) return false;
    if (trimmed.indexOf(":") !== -1) return false;
    return true;
  }

  function isSafeAssetOrHttpUrl(url) {
    if (!url || typeof url !== "string") return false;
    var trimmed = url.trim();
    if (/^\/assets\/img\/(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(trimmed)) return true;
    return isSafeHttpUrl(trimmed);
  }

  function stripHtml(html) {
    return String(html || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function sanitizeRichHtml(rawHtml, options) {
    var opts = options || {};
    var allowDofollow = Boolean(opts.allowDofollow);
    var dofollowUsed = Boolean(opts.primaryLinkAlreadyGranted);
    // Editorial bodies cite sources: a circular, a court order, a news report.
    // Those are citations, not paid placements, so the caller can ask for plain
    // nofollow without the sponsored token. Issuer-supplied release bodies leave
    // this off and keep the sponsored label they have always carried.
    var editorialSources = Boolean(opts.editorialSources);
    var siteUrl = opts.siteUrl || (root.PPR_CONFIG && root.PPR_CONFIG.SITE_URL) || "https://publicprrelease.github.io";
    var siteHost = "";
    try {
      siteHost = new URL(siteUrl).hostname.toLowerCase();
    } catch (e) {
      siteHost = "";
    }

    var html = String(rawHtml || "");
    // Remove dangerous blocks completely
    html = html
      .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|textarea|button|select)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
      .replace(/<\s*(script|style|iframe|object|embed|form|input|textarea|button|select|meta|link|base)[^>]*\/?>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "");

    var allowedTags = {
      p: true,
      br: true,
      strong: true,
      b: true,
      em: true,
      i: true,
      u: true,
      h2: true,
      h3: true,
      h4: true,
      ul: true,
      ol: true,
      li: true,
      blockquote: true,
      code: true,
      a: true
    };

    // Normalize <div> / <h1> to <p> / <h2>
    html = html
      .replace(/<\s*h1(\b[^>]*)>/gi, "<h2>")
      .replace(/<\/\s*h1\s*>/gi, "</h2>")
      .replace(/<\s*div(\b[^>]*)>/gi, "<p>")
      .replace(/<\/\s*div\s*>/gi, "</p>");

    // An anchor whose target is neither http(s) nor a path on this site is
    // unwrapped to its text. Stripping only the opening tag left a stray
    // closing tag behind and broke the markup around it.
    html = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, function (match, attrs, inner) {
      var hrefMatch = (attrs || "").match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      var href = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "").trim() : "";
      if (isSafeHttpUrl(href) || isSafeSitePath(href)) return match;
      return inner;
    });

    // Process tags cleanly
    html = html.replace(/<\/?([a-zA-Z0-9]+)(\s[^>]*)?\/?>/g, function (match, tagName, attrs) {
      var tag = tagName.toLowerCase();
      if (!allowedTags[tag]) {
        return "";
      }
      var isClosing = match.indexOf("</") === 0;
      if (isClosing) {
        return "</" + tag + ">";
      }
      if (tag === "br") {
        return "<br>";
      }
      if (tag === "a") {
        var hrefMatch = (attrs || "").match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        var href = hrefMatch ? (hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || "").trim() : "";
        if (!isSafeHttpUrl(href)) {
          if (!isSafeSitePath(href)) return "";
          return '<a href="' + escapeHtml(href) + '" rel="nofollow noopener">';
        }
        var linkHost = "";
        try {
          linkHost = new URL(href).hostname.toLowerCase();
        } catch (e) {
          linkHost = "";
        }
        var isSameSite = Boolean(siteHost && linkHost === siteHost);
        // Outbound issuer and client links are sponsored placements, so they carry
        // nofollow sponsored. A link back to the site itself is not a placement,
        // and neither is a source cited in an editorial body.
        var rel = isSameSite || editorialSources ? "nofollow noopener" : "nofollow sponsored noopener";
        if (allowDofollow && !dofollowUsed) {
          if (isSameSite) rel = "noopener";
          dofollowUsed = true;
        }
        return '<a href="' + escapeHtml(href) + '" target="_blank" rel="' + rel + '">';
      }
      return "<" + tag + ">";
    });

    // If plain text without <p>, wrap lines in paragraphs
    if (!/<(p|h2|h3|h4|ul|ol|blockquote)\b/i.test(html)) {
      var parts = html
        .split(/\n{2,}/)
        .map(function (chunk) {
          return chunk.trim();
        })
        .filter(Boolean);
      if (parts.length > 0) {
        html = parts
          .map(function (chunk) {
            return "<p>" + chunk.replace(/\n/g, "<br>") + "</p>";
          })
          .join("");
      }
    }

    return html.trim();
  }

  function injectInArticlePromo(bodyHtml, promoHtml) {
    if (!promoHtml) return bodyHtml;
    var count = 0;
    var inserted = false;
    var out = String(bodyHtml || "").replace(/<\/p>/gi, function (match) {
      count += 1;
      if (count === 2 && !inserted) {
        inserted = true;
        return match + "\n" + promoHtml;
      }
      return match;
    });
    if (!inserted) {
      out += "\n" + promoHtml;
    }
    return out;
  }

  function checkSpam(fields) {
    var title = String(fields.title || "").trim();
    var summary = String(fields.summary || "").trim();
    var body = String(fields.body || "").trim();
    var company = String(fields.company || "").trim();
    var combined = (title + " " + summary + " " + stripHtml(body) + " " + company).toLowerCase();

    for (var i = 0; i < SPAM_TERMS.length; i++) {
      if (combined.indexOf(SPAM_TERMS[i]) !== -1) {
        return { ok: false, reason: "Submission contains prohibited promotional terms." };
      }
    }

    var linkMatches = body.match(/https?:\/\//gi) || [];
    if (linkMatches.length > 5) {
      return { ok: false, reason: "Too many external links in release body (maximum 5 allowed)." };
    }

    var letters = title.replace(/[^a-zA-Z]/g, "");
    var upper = title.replace(/[^A-Z]/g, "");
    if (letters.length >= 12 && upper.length / letters.length > 0.8) {
      return { ok: false, reason: "Please use standard title case rather than ALL CAPS in the headline." };
    }

    return { ok: true };
  }

  function formatDate(isoStr) {
    if (!isoStr) return "";
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    // The site has one clock: Asia/Kolkata. A UTC date would put a late-evening
    // IST publish on the previous day.
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "Asia/Kolkata"
    });
  }

  return {
    CATEGORIES: CATEGORIES,
    SPAM_TERMS: SPAM_TERMS,
    escapeHtml: escapeHtml,
    slugify: slugify,
    isSafeHttpUrl: isSafeHttpUrl,
    isSafeAssetOrHttpUrl: isSafeAssetOrHttpUrl,
    stripHtml: stripHtml,
    sanitizeRichHtml: sanitizeRichHtml,
    injectInArticlePromo: injectInArticlePromo,
    checkSpam: checkSpam,
    formatDate: formatDate
  };
});
