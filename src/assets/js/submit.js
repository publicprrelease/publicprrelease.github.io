(function (root) {
  "use strict";

  var S = root.PPRSanitize;
  var SB = root.PPRSupabase;
  var RATE_KEY = "ppr_submit_timestamps";
  var loadedAt = Date.now();
  var turnstileToken = "";
  var turnstileWidgetId = null;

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
    } catch (_err) {}
  }

  function showGlobalStatus(kind, msg) {
    var box = document.getElementById("submit-status");
    if (!box) return;
    box.className = "alert " + (kind === "ok" ? "alert-ok" : kind === "warn" ? "alert-warn" : "alert-err");
    box.textContent = msg;
    box.hidden = false;
  }

  function clearGlobalStatus() {
    var box = document.getElementById("submit-status");
    if (box) box.hidden = true;
  }

  function setFieldError(errId, msg) {
    var el = document.getElementById(errId);
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }

  function setStep(stepNum) {
    [1, 2, 3].forEach(function (n) {
      var panel = document.getElementById("wizard-step-" + n);
      var pill = document.getElementById("step-pill-" + n);
      if (panel) panel.hidden = n !== stepNum;
      if (pill) {
        pill.classList.remove("is-active", "is-done");
        if (n === stepNum) pill.classList.add("is-active");
        else if (n < stepNum) pill.classList.add("is-done");
      }
    });
    clearGlobalStatus();
  }

  function checkedTags(name) {
    var boxes = document.querySelectorAll('input[name="' + name + '"]:checked');
    var out = [];
    for (var i = 0; i < boxes.length; i += 1) out.push(boxes[i].value);
    return out;
  }

  function validateStep1() {
    var ok = true;
    var title = document.getElementById("field-title").value.trim();
    var summary = document.getElementById("field-summary").value.trim();
    var category = document.getElementById("field-category").value.trim();

    if (title.length < 60 || title.length > 110) {
      setFieldError("err-title", "Headline must be between 60 and 110 characters (currently " + title.length + ").");
      ok = false;
    } else {
      setFieldError("err-title", "");
    }

    if (summary.length < 150 || summary.length > 300) {
      setFieldError("err-summary", "Summary must be between 150 and 300 characters (currently " + summary.length + ").");
      ok = false;
    } else {
      setFieldError("err-summary", "");
    }

    if (S.CATEGORIES.indexOf(category) === -1) {
      setFieldError("err-category", "Please choose a category.");
      ok = false;
    } else {
      setFieldError("err-category", "");
    }

    var industry = checkedTags("industry");
    var features = checkedTags("features");
    if (!industry.length) {
      setFieldError("err-industry", "Pick at least one industry.");
      ok = false;
    } else if (industry.length > 2) {
      setFieldError("err-industry", "Pick at most two industries.");
      ok = false;
    } else {
      setFieldError("err-industry", "");
    }
    if (features.length > 3) {
      setFieldError("err-industry", "Pick at most three feature tags.");
      ok = false;
    }

    return ok;
  }

  function validateStep2() {
    var editor = document.getElementById("rte-body");
    var plain = S.stripHtml(editor ? editor.innerHTML : "");
    if (plain.length < 80) {
      setFieldError("err-body", "Please write at least 80 characters in the release body.");
      return false;
    }
    setFieldError("err-body", "");
    return true;
  }

  function validateStep3() {
    var ok = true;
    var company = document.getElementById("field-company").value.trim();
    var website = document.getElementById("field-website").value.trim();
    var email = document.getElementById("field-contact-email").value.trim();

    if (company.length < 2) {
      setFieldError("err-company", "Please enter your company or organization name.");
      ok = false;
    } else {
      setFieldError("err-company", "");
    }

    if (website && !S.isSafeHttpUrl(website)) {
      setFieldError("err-website", "Website must start with https:// or http://");
      ok = false;
    } else {
      setFieldError("err-website", "");
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setFieldError("err-email", "Please enter a valid media contact email address.");
      ok = false;
    } else {
      setFieldError("err-email", "");
    }

    var cfg = root.PPR_CONFIG || {};
    if (cfg.TURNSTILE_SITE_KEY && !turnstileToken) {
      setFieldError("err-turnstile", "Please complete the Cloudflare Turnstile verification.");
      ok = false;
    } else {
      setFieldError("err-turnstile", "");
    }

    return ok;
  }

  function initCounters() {
    var titleEl = document.getElementById("field-title");
    var titleCounter = document.getElementById("counter-title");
    if (titleEl && titleCounter) {
      var updateTitle = function () {
        var len = titleEl.value.trim().length;
        titleCounter.textContent = len + " / 60–110 chars";
        titleCounter.className = "char-counter" + (len >= 60 && len <= 110 ? " is-ideal" : len > 0 ? " is-warn" : "");
      };
      titleEl.addEventListener("input", updateTitle);
      updateTitle();
    }

    var sumEl = document.getElementById("field-summary");
    var sumCounter = document.getElementById("counter-summary");
    if (sumEl && sumCounter) {
      var updateSum = function () {
        var len = sumEl.value.trim().length;
        sumCounter.textContent = len + " / 150–300 chars";
        sumCounter.className = "char-counter" + (len >= 150 && len <= 300 ? " is-ideal" : len > 0 ? " is-warn" : "");
      };
      sumEl.addEventListener("input", updateSum);
      updateSum();
    }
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
        if (url && S.isSafeHttpUrl(url)) document.execCommand("createLink", false, url.trim());
        return;
      }
      document.execCommand(cmd, false, val);
    });

    editor.addEventListener("paste", function (e) {
      var html = e.clipboardData && e.clipboardData.getData("text/html");
      if (!html) return; // a plain paste is inserted by the browser, untouched
      e.preventDefault();
      var cleaned;
      try {
        cleaned = S.sanitizeRichHtml(html, { allowDofollow: false });
      } catch (err) {
        // A cleaner fault must never eat what the visitor pasted: fall back to
        // the plain text of the same clipboard, escaped, one paragraph per line.
        cleaned = "";
      }
      if (!cleaned) {
        var plain = (e.clipboardData && e.clipboardData.getData("text/plain")) || S.stripHtml(html);
        cleaned = plain
          .split(/\n{2,}/)
          .map(function (block) { return "<p>" + block.replace(/\n/g, "<br>") + "</p>"; })
          .join("");
      }
      document.execCommand("insertHTML", false, cleaned);
    });
  }

  function setupFilePreview(inputId, previewId, errId) {
    var input = document.getElementById(inputId);
    var preview = document.getElementById(previewId);
    if (!input || !preview) return;

    input.addEventListener("change", function () {
      preview.innerHTML = "";
      setFieldError(errId, "");
      var file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        setFieldError(errId, "Image exceeds 2 MB limit.");
        input.value = "";
        return;
      }
      var allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
      if (allowed.indexOf(file.type) === -1) {
        setFieldError(errId, "Allowed formats: PNG, JPG, WebP, GIF.");
        input.value = "";
        return;
      }
      var img = document.createElement("img");
      img.alt = "Selected image preview";
      img.style.maxWidth = "220px";
      img.style.marginTop = "0.6rem";
      img.style.borderRadius = "6px";
      img.style.border = "1px solid #e1e7ef";
      img.src = URL.createObjectURL(file);
      preview.appendChild(img);
    });
  }

  function initTurnstile() {
    var cfg = root.PPR_CONFIG || {};
    var box = document.getElementById("turnstile-wrap");
    var widgetEl = document.getElementById("cf-turnstile-widget");
    if (!box || !widgetEl) return;

    if (!cfg.TURNSTILE_SITE_KEY) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    var tryRender = function () {
      if (root.turnstile && typeof root.turnstile.render === "function") {
        turnstileWidgetId = root.turnstile.render("#cf-turnstile-widget", {
          sitekey: cfg.TURNSTILE_SITE_KEY,
          callback: function (token) {
            turnstileToken = token;
            setFieldError("err-turnstile", "");
          },
          "expired-callback": function () { turnstileToken = ""; }
        });
      } else {
        setTimeout(tryRender, 200);
      }
    };

    var script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = tryRender;
    document.head.appendChild(script);
  }

  // The Notion intake Worker, when configured, is the whole backend: it holds the
  // Notion key and creates one page per submission. No key ever reaches the browser.
  function submitEndpoint() {
    var cfg = root.PPR_CONFIG || {};
    return String(cfg.SUBMIT_ENDPOINT || "").trim();
  }

  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || "");
        var comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = function () { reject(new Error("Could not read " + file.name)); };
      reader.readAsDataURL(file);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initCounters();
    initRichTextEditor();
    setupFilePreview("field-image", "image-preview-wrap", "err-image");
    setupFilePreview("field-logo", "logo-preview-wrap", "err-logo");
    initTurnstile();
    setStep(1);

    var form = document.getElementById("press-submit-form");
    if (!form) return;

    var cfg = SB.getConfig();
    var online = Boolean(submitEndpoint()) || cfg.configured;
    var configNotice = document.getElementById("config-missing-notice");
    if (configNotice && !online) configNotice.hidden = false;

    // Without a backend the page still works: compose the release, then take it away.
    var copyBtn = document.getElementById("copy-release-btn");
    if (!online) {
      var submitBtnIdle = document.getElementById("submit-release-btn");
      if (submitBtnIdle) submitBtnIdle.hidden = true;
      if (copyBtn) copyBtn.hidden = false;
    }
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var val = function (id) {
          var el = document.getElementById(id);
          return el && el.value ? el.value.trim() : "";
        };
        var bodyEl = document.getElementById("rte-body");
        var parts = [
          val("field-title"),
          val("field-dateline") ? val("field-dateline").toUpperCase() + ". " + val("field-summary") : val("field-summary"),
          S.stripHtml(bodyEl ? bodyEl.innerHTML : "").trim(),
          val("field-company") ? "About " + val("field-company") + (val("field-company-about") ? "\n" + val("field-company-about") : "") : "",
          val("field-website") ? "Website: " + val("field-website") : "",
          (val("field-contact-name") || val("field-contact-email"))
            ? "Media contact: " + [val("field-contact-name"), val("field-contact-email")].filter(Boolean).join(", ")
            : "",
          "Category: " + val("field-category"),
          checkedTags("industry").length ? "Industry: " + checkedTags("industry").join(", ") : "",
          checkedTags("features").length ? "Feature: " + checkedTags("features").join(", ") : "",
          val("field-tags") ? "Keywords: " + val("field-tags") : ""
        ].filter(function (part) { return part && part.length; });
        var text = parts.join("\n\n");
        if (!text) {
          showGlobalStatus("warn", "Write the release first, then copy it.");
          return;
        }
        var done = function () {
          showGlobalStatus("ok", "Release copied. Paste it into an email to the desk.");
        };
        var fallback = function () {
          var area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "readonly");
          area.style.position = "fixed";
          area.style.left = "-9999px";
          document.body.appendChild(area);
          area.select();
          try { document.execCommand("copy"); done(); }
          catch (_e) { showGlobalStatus("warn", "Copy failed. Select the text and copy it by hand."); }
          document.body.removeChild(area);
        };
        if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
          root.navigator.clipboard.writeText(text).then(done, fallback);
        } else {
          fallback();
        }
      });
    }

    var next1 = document.getElementById("next-step-1");
    if (next1) next1.addEventListener("click", function () { if (validateStep1()) setStep(2); });

    var prev2 = document.getElementById("prev-step-2");
    if (prev2) prev2.addEventListener("click", function () { setStep(1); });

    var next2 = document.getElementById("next-step-2");
    if (next2) next2.addEventListener("click", function () { if (validateStep2()) setStep(3); });

    var prev3 = document.getElementById("prev-step-3");
    if (prev3) prev3.addEventListener("click", function () { setStep(2); });

    var anotherBtn = document.getElementById("submit-another-btn");
    if (anotherBtn) {
      anotherBtn.addEventListener("click", function () {
        document.getElementById("submit-success-screen").hidden = true;
        document.getElementById("submit-wizard-wrap").hidden = false;
        setStep(1);
      });
    }

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      clearGlobalStatus();

      if (!validateStep1()) { setStep(1); return; }
      if (!validateStep2()) { setStep(2); return; }
      if (!validateStep3()) { setStep(3); return; }

      var hpField = document.getElementById("hp-fax");
      if (hpField && hpField.value.trim() !== "") {
        document.getElementById("submit-wizard-wrap").hidden = true;
        document.getElementById("submit-success-screen").hidden = false;
        form.reset();
        return;
      }

      if (Date.now() - loadedAt < 1000) {
        showGlobalStatus("err", "Please review your details briefly before submitting.");
        return;
      }

      var recent = getRecentSubmissions();
      if (recent.length >= 3) {
        showGlobalStatus("err", "Rate limit reached: maximum 3 submissions per hour from this browser.");
        return;
      }
      if (recent.length > 0 && Date.now() - recent[recent.length - 1] < 30000) {
        showGlobalStatus("warn", "Please wait at least 30 seconds between submissions.");
        return;
      }

      var title = document.getElementById("field-title").value.trim();
      var summary = document.getElementById("field-summary").value.trim();
      var editor = document.getElementById("rte-body");
      var rawBody = editor ? editor.innerHTML : "";
      var body;
      try {
        body = S.sanitizeRichHtml(rawBody, { allowDofollow: false });
      } catch (err) {
        body = String(rawBody || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      }
      var category = document.getElementById("field-category").value.trim();
      var tagsRaw = document.getElementById("field-tags").value.trim();
      var industryTags = checkedTags("industry");
      var featureTags = checkedTags("features");
      var keywords = tagsRaw
        ? tagsRaw.split(",").map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 5)
        : [];
      var allTags = industryTags.concat(featureTags, keywords).slice(0, 12);
      var company = document.getElementById("field-company").value.trim();
      var companyAbout = document.getElementById("field-company-about").value.trim();
      var website = document.getElementById("field-website").value.trim();
      var dateline = document.getElementById("field-dateline").value.trim();
      var imageAlt = document.getElementById("field-image-alt") ? document.getElementById("field-image-alt").value.trim() : "";
      var imageCredit = document.getElementById("field-image-credit") ? document.getElementById("field-image-credit").value.trim() : "";
      var sourceUrl = document.getElementById("field-source-url") ? document.getElementById("field-source-url").value.trim() : "";
      if (sourceUrl && !S.isSafeHttpUrl(sourceUrl)) {
        showGlobalStatus("err", "The original source URL must start with https:// or http://");
        return;
      }
      var contactName = document.getElementById("field-contact-name").value.trim();
      var contactEmail = document.getElementById("field-contact-email").value.trim();
      var fileInput = document.getElementById("field-image");
      var imageFile = fileInput && fileInput.files && fileInput.files[0];
      var logoInput = document.getElementById("field-logo");
      var logoFile = logoInput && logoInput.files && logoInput.files[0];

      var spamCheck = S.checkSpam({ title: title, summary: summary, body: body, company: company });
      if (!spamCheck.ok) {
        showGlobalStatus("err", spamCheck.reason);
        return;
      }

      var currentCfg = SB.getConfig();
      var endpoint = submitEndpoint();
      if (!endpoint && !currentCfg.configured) {
        showGlobalStatus("err", "Online submissions are paused while the desk finishes setup. Use Copy release text and send it to the desk.");
        return;
      }

      var submitBtn = document.getElementById("submit-release-btn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting...";
      }

      var finishSuccess = function () {
        recordSubmission();
        root.dataLayer = root.dataLayer || [];
        root.dataLayer.push({ event: "submit_release", category: category });
        form.reset();
        if (editor) editor.innerHTML = "";
        ["image-preview-wrap", "logo-preview-wrap"].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.innerHTML = "";
        });
        turnstileToken = "";
        if (root.turnstile && turnstileWidgetId !== null) root.turnstile.reset(turnstileWidgetId);
        initCounters();
        document.getElementById("submit-wizard-wrap").hidden = true;
        document.getElementById("submit-success-screen").hidden = false;
      };

      try {
        if (endpoint) {
          var endpointPayload = {
            title: title,
            summary: summary,
            body: body,
            category: category,
            tags: allTags,
            industry: industryTags,
            features: featureTags,
            company: company,
            company_about: companyAbout,
            website: website,
            dateline: dateline,
            contact_name: contactName,
            contact_email: contactEmail,
            page_url: root.location ? root.location.href : "",
            fax_number: hpField ? hpField.value : "",
            image_alt: imageAlt,
            image_credit: imageCredit,
            source_url: sourceUrl,
            elapsed_ms: Date.now() - loadedAt,
            turnstile_token: turnstileToken
          };
          if (imageFile) {
            endpointPayload.image = { name: imageFile.name, type: imageFile.type, dataBase64: await fileToBase64(imageFile) };
          }
          if (logoFile) {
            endpointPayload.logo = { name: logoFile.name, type: logoFile.type, dataBase64: await fileToBase64(logoFile) };
          }
          var endpointRes = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(endpointPayload)
          });
          var endpointJson = {};
          try { endpointJson = await endpointRes.json(); } catch (_jsonErr) { endpointJson = {}; }
          if (!endpointRes.ok || !endpointJson.ok) {
            throw new Error(endpointJson.error || "The desk's intake service did not accept the submission.");
          }
          finishSuccess();
          return;
        }

        var uploadedImageUrl = null;
        if (imageFile) {
          var ext = (imageFile.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
          uploadedImageUrl = await SB.storageUpload(
            "release-images",
            "submissions/" + Date.now() + "-" + S.slugify(title).slice(0, 42) + "." + ext,
            imageFile,
            false
          );
        }

        var uploadedLogoUrl = null;
        if (logoFile) {
          var lExt = (logoFile.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
          uploadedLogoUrl = await SB.storageUpload(
            "release-images",
            "submissions/logo-" + Date.now() + "-" + S.slugify(company).slice(0, 32) + "." + lExt,
            logoFile,
            false
          );
        }

        var tags = allTags;
        var uniqueSlug = (S.slugify(title).slice(0, 80) || "release") + "-" + Date.now().toString(36).slice(-4);
        var runtimeCfg = root.PPR_CONFIG || {};

        if (runtimeCfg.TURNSTILE_SITE_KEY) {
          var efRes = await fetch(currentCfg.url + "/functions/v1/submit-release", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: currentCfg.key,
              Authorization: "Bearer " + currentCfg.key
            },
            body: JSON.stringify({
              title: title,
              summary: summary,
              body: body,
              category: category,
              tags: tags,
              company: company,
              company_about: companyAbout,
              website: website,
              dateline: dateline,
              contact_name: contactName,
              contact_email: contactEmail,
              logo_url: uploadedLogoUrl,
              image_url: uploadedImageUrl,
              fax_number: hpField ? hpField.value : "",
              turnstileToken: turnstileToken
            })
          });
          var efJson = await efRes.json();
          if (!efRes.ok) throw new Error(efJson.error || "Turnstile verification or submission failed.");
        } else {
          await SB.restInsert(
            "submissions",
            {
              slug: uniqueSlug,
              title: title,
              summary: summary,
              body: body,
              category: category,
              tags: tags,
              company: company,
              company_about: companyAbout || null,
              website: website || null,
              dateline: dateline || null,
              contact_name: contactName || null,
              contact_email: contactEmail,
              logo_url: uploadedLogoUrl,
              image_url: uploadedImageUrl,
              status: "pending"
            },
            { returnRepresentation: false, useAuth: false }
          );
        }

        finishSuccess();
      } catch (err) {
        showGlobalStatus("err", "Submission failed: " + (err && err.message ? err.message : "Unknown error"));
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Submit Press Release";
        }
      }
    });
  });
})(window);
