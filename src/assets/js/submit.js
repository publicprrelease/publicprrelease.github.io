(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;
  var RATE_KEY = "ppr_submit_timestamps";
  var loadedAt = Date.now();

  function getRecentSubmissions() {
    try {
      var raw = localStorage.getItem(RATE_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      var cutoff = Date.now() - 60 * 60 * 1000;
      return Array.isArray(list) ? list.filter(function (ts) { return ts > cutoff; }) : [];
    } catch (_err) {
      return [];
    }
  }

  function recordSubmission() {
    try {
      var list = getRecentSubmissions();
      list.push(Date.now());
      localStorage.setItem(RATE_KEY, JSON.stringify(list));
    } catch (_err) {
      // ignore
    }
  }

  function showStatus(kind, msg) {
    var box = document.getElementById("submit-status");
    if (!box) return;
    box.className = "alert " + (kind === "ok" ? "alert-ok" : kind === "warn" ? "alert-warn" : "alert-err");
    box.textContent = msg;
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function initRichTextEditor() {
    var editor = document.getElementById("rte-body");
    var toolbar = document.getElementById("rte-toolbar");
    if (!editor || !toolbar) return;

    toolbar.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-cmd]");
      if (!btn) return;
      e.preventDefault();
      editor.focus();
      var cmd = btn.getAttribute("data-cmd");
      var val = btn.getAttribute("data-val") || null;

      if (cmd === "createLink") {
        var url = root.prompt("Enter full URL (https://...):", "https://");
        if (url && S.isSafeHttpUrl(url)) {
          document.execCommand("createLink", false, url.trim());
        }
        return;
      }
      document.execCommand(cmd, false, val);
    });

    // Clean pasted HTML to prevent messy inline styles
    editor.addEventListener("paste", function (e) {
      var html = e.clipboardData && e.clipboardData.getData("text/html");
      var text = e.clipboardData && e.clipboardData.getData("text/plain");
      if (html) {
        e.preventDefault();
        var cleaned = S.sanitizeRichHtml(html, { allowDofollow: false });
        document.execCommand("insertHTML", false, cleaned);
      } else if (text) {
        // default plain text paste is fine
      }
    });
  }

  function initImagePreview() {
    var input = document.getElementById("field-image");
    var preview = document.getElementById("image-preview-wrap");
    if (!input || !preview) return;

    input.addEventListener("change", function () {
      preview.innerHTML = "";
      var file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        showStatus("err", "Image exceeds 2 MB limit. Please choose a smaller PNG, JPG, or WebP file.");
        input.value = "";
        return;
      }
      var allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
      if (allowed.indexOf(file.type) === -1) {
        showStatus("err", "Unsupported image type. Allowed formats: PNG, JPG, WebP, GIF.");
        input.value = "";
        return;
      }
      var img = document.createElement("img");
      img.alt = "Selected press image preview";
      img.style.maxWidth = "260px";
      img.style.marginTop = "0.5rem";
      img.style.borderRadius = "4px";
      img.style.border = "1px solid #dfdcd3";
      img.src = URL.createObjectURL(file);
      preview.appendChild(img);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initRichTextEditor();
    initImagePreview();

    var form = document.getElementById("press-submit-form");
    if (!form) return;

    var cfg = SB.getConfig();
    var configNotice = document.getElementById("config-missing-notice");
    if (configNotice && !cfg.configured) {
      configNotice.hidden = false;
    }

    form.addEventListener("submit", async function (e) {
      e.preventDefault();

      var submitBtn = document.getElementById("submit-release-btn");
      var hpField = document.getElementById("hp-fax");
      if (hpField && hpField.value.trim() !== "") {
        // Honeypot tripped: silently mimic success without inserting
        showStatus("ok", "Thank you. Your press release has been received for editorial review.");
        form.reset();
        return;
      }

      if (Date.now() - loadedAt < 1000) {
        showStatus("err", "Please take a moment to review your submission before sending.");
        return;
      }

      var recent = getRecentSubmissions();
      if (recent.length >= 3) {
        showStatus("err", "Rate limit reached: you can submit up to 3 press releases per hour from this browser.");
        return;
      }
      if (recent.length > 0 && Date.now() - recent[recent.length - 1] < 30000) {
        showStatus("warn", "Please wait at least 30 seconds between submissions.");
        return;
      }

      var title = document.getElementById("field-title").value.trim();
      var summary = document.getElementById("field-summary").value.trim();
      var editor = document.getElementById("rte-body");
      var rawBody = editor ? editor.innerHTML : "";
      var body = S.sanitizeRichHtml(rawBody, { allowDofollow: false });
      var plainBody = S.stripHtml(body);
      var category = document.getElementById("field-category").value.trim();
      var tagsRaw = document.getElementById("field-tags").value.trim();
      var company = document.getElementById("field-company").value.trim();
      var website = document.getElementById("field-website").value.trim();
      var dateline = document.getElementById("field-dateline").value.trim();
      var contactName = document.getElementById("field-contact-name").value.trim();
      var contactEmail = document.getElementById("field-contact-email").value.trim();
      var fileInput = document.getElementById("field-image");
      var imageFile = fileInput && fileInput.files && fileInput.files[0];

      if (title.length < 8 || title.length > 180) {
        showStatus("err", "Headline must be between 8 and 180 characters.");
        return;
      }
      if (summary.length < 20 || summary.length > 450) {
        showStatus("err", "Summary must be between 20 and 450 characters.");
        return;
      }
      if (plainBody.length < 80) {
        showStatus("err", "Release body must contain at least 80 characters of plain text.");
        return;
      }
      if (S.CATEGORIES.indexOf(category) === -1) {
        showStatus("err", "Please choose a valid category.");
        return;
      }
      if (company.length < 2) {
        showStatus("err", "Please enter the issuing company or organization name.");
        return;
      }
      if (website && !S.isSafeHttpUrl(website)) {
        showStatus("err", "Company website must begin with http:// or https://");
        return;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) {
        showStatus("err", "Please provide a valid media contact email address.");
        return;
      }

      var spamCheck = S.checkSpam({ title: title, summary: summary, body: body, company: company });
      if (!spamCheck.ok) {
        showStatus("err", spamCheck.reason);
        return;
      }

      var currentCfg = SB.getConfig();
      if (!currentCfg.configured) {
        showStatus("err", "Supabase is not configured yet. Follow SETUP.md and update config.js first.");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting...";
      }

      try {
        var uploadedImageUrl = null;
        if (imageFile) {
          var ext = (imageFile.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
          var safeSlug = S.slugify(title).slice(0, 48) || "release";
          var path = "submissions/" + Date.now() + "-" + safeSlug + "." + ext;
          uploadedImageUrl = await SB.storageUpload("release-images", path, imageFile, false);
        }

        var tags = tagsRaw
          ? tagsRaw
              .split(",")
              .map(function (t) { return t.trim(); })
              .filter(Boolean)
              .slice(0, 8)
          : [];

        var uniqueSlug = (S.slugify(title).slice(0, 80) || "release") + "-" + Date.now().toString(36).slice(-4);

        var payload = {
          slug: uniqueSlug,
          title: title,
          summary: summary,
          body: body,
          category: category,
          tags: tags,
          company: company,
          company_slug: S.slugify(company) || "company",
          website: website || null,
          dateline: dateline || null,
          contact_name: contactName || null,
          contact_email: contactEmail,
          image_url: uploadedImageUrl,
          status: "pending",
          is_featured: false,
          allow_dofollow: false,
          promo_id: null
        };

        await SB.restInsert("releases", payload, { returnRepresentation: false, useAuth: false });
        recordSubmission();
        form.reset();
        if (editor) editor.innerHTML = "";
        var preview = document.getElementById("image-preview-wrap");
        if (preview) preview.innerHTML = "";
        showStatus(
          "ok",
          'Submitted! "' +
            title +
            '" is now in our editorial queue with status "pending". Once approved by an editor, it will be published on the wire.'
        );
      } catch (err) {
        showStatus("err", "Submission failed: " + (err && err.message ? err.message : "Unknown error"));
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Submit Press Release";
        }
      }
    });
  });
})(window);
