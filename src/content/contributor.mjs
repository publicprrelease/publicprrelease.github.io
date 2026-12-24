// The contributor desk (/write-for-us/): one source of truth for the page and
// for every machine-readable file that describes it (llms.txt, llms-full.txt,
// /ai-info/, /entitymap.json), so a crawler and a reader are told the same thing.

export const DESK_EMAIL = "deskpr@zohomail.in";

export const CONTRIBUTOR = {
  path: "/write-for-us/",
  title: "Write for NewsPRly",
  description:
    "Contribute a reported article to NewsPRly: the six beats the desk commissions, the rules a submission must meet, review times, byline, links and rights.",
  kicker: "The contributor desk",
  standfirst:
    "Reported pieces on Indian real estate, from people who know one market from the inside: brokers, analysts, architects, RERA practitioners and buyers who have been through the paperwork.",
  entityLine:
    "NewsPRly is a real estate news portal and free press release distribution service for the Indian property market. Its contributor desk, run by the same editorial team, commissions reported articles from outside writers. This page sets out what it commissions, what a submission must contain, and the terms it publishes under.",
  spec: [
    { label: "Word count", value: "900 to 1,500" },
    { label: "Review", value: "Five working days" },
    { label: "Byline", value: "Named, with a bio" },
    { label: "Fee", value: "Unpaid" }
  ],
  shortAnswers: [
    {
      q: "How long should a guest article be?",
      a: "900 to 1,500 words, with a subhead every 250 to 300 words. Under 900 the reporting is usually thin, and anything longer is agreed before you write."
    },
    {
      q: "How long does review take?",
      a: "Five working days for a decision on a pitch, then publication usually three to ten days after an accepted draft, depending on how much fact-checking the piece needs."
    },
    {
      q: "Do contributors get a byline?",
      a: "Yes. Every guest article carries the writer's name, a bio of 60 words or fewer, and an author page that lists their pieces."
    },
    {
      q: "Do contributors get paid?",
      a: "No. Guest articles are unpaid, and there is no fee to publish."
    },
    {
      q: "Are links allowed in a guest article?",
      a: "Body links are nofollow. An editor can enable one attribution link, and a link to your own site or newsletter belongs in the bio line, not the body."
    },
    {
      q: "Who owns the article after publication?",
      a: "The writer keeps the copyright. NewsPRly takes a non-exclusive, worldwide, royalty-free licence to publish, archive and syndicate the piece."
    },
    {
      q: "What topics does NewsPRly accept?",
      a: "Six beats: market news, city guides, policy and RERA, project launches, home buying tips, and commercial and proptech. A piece about a launch must carry the project's RERA registration number."
    }
  ],
  beatsIntro:
    "A piece has to tell a reader something they cannot get from a brochure, a press note or a portal listing. These are the six beats the desk commissions, and what a good piece in each one looks like.",
  beats: [
    {
      tag: "Market News",
      title: "Micro-markets, priced and measured",
      body: "What a locality is doing this quarter: rates, absorption, rent curves, unsold stock. Bring the number, the report it came from and the boundary it applies to."
    },
    {
      tag: "City Guides",
      title: "One corridor, on the ground",
      body: "Gurgaon, Noida, Delhi NCR, Mumbai or Bengaluru. What a buyer meets there now: what is running late, which approvals are stuck, where the registrations are queuing."
    },
    {
      tag: "Policy & RERA",
      title: "The order, read properly",
      body: "RERA adjudications, registration numbers, stamp duty changes, approval delays. Read the document and say what it changes for a buyer, a developer or a broker."
    },
    {
      tag: "Project Launches",
      title: "A launch, checked against its filing",
      body: "RERA number, sanctioned plan, unit mix, price band, handover date. A launch piece without the registration number does not run."
    },
    {
      tag: "Home Buying Tips",
      title: "The process, tested",
      body: "Title checks, loan paperwork, possession checklists, the fees nobody quotes. Written for the state whose rules you are describing."
    },
    {
      tag: "Commercial & PropTech",
      title: "Offices, warehouses and the software",
      body: "Leasing, Grade A supply, warehousing corridors, and the tools: valuation models, listing portals, construction tech. Say what it does and who pays for it."
    }
  ],
  checklist: [
    "A headline under 90 characters that states the finding, not the topic.",
    "A standfirst of 25 to 35 words under it, saying what the piece establishes.",
    "900 to 1,500 words, with a subhead every 250 to 300 words so a reader can scan it.",
    "At least two sources named in the text: a filing, an order, a report, or a person with their role and their city.",
    "One wide image you hold the rights to, 1,200 pixels or wider, with the credit line and the licence.",
    "A bio of 60 words or fewer, and a headshot if you want one shown.",
    "One line on whether you or your employer has a commercial interest in the subject.",
    "Your name, role, city and a phone number or email the desk can verify you on."
  ],
  rules: [
    {
      title: "Original, and not published elsewhere",
      body: "We check the text against the web. A piece that has already run somewhere else, or a rewritten version of one, is rejected. One piece at a time, please: several drafts on the same subject from the same writer are held rather than run together."
    },
    {
      title: "Reported, with sources you can name",
      body: "Every figure has a named source in the text: a regulator's order, a filing, a report, or a person with their role. Market sizes with no report behind them, unnamed experts, and quotes lifted from a brochure do not go in."
    },
    {
      title: "No promotional copy",
      body: "A piece written to promote a project, a brokerage, a course or a client is rejected, and so is one written to place a link. If you work for a developer, a broker or a portal you can still write here, but the disclosure line is mandatory, and you cannot write about your own company or a project you sell."
    },
    {
      title: "Images you hold the rights to",
      body: "Send photographs you took, or images cleared for reuse with the licence named. Every image is credited on the photo credits page. Brochure renders and pictures lifted from a developer's website are not used."
    },
    {
      title: "AI-assisted drafting, disclosed",
      body: "Use AI tools to research or to draft if they help. The reporting has to be yours, you are answerable for every fact, and a line at the end should say where AI tools were used. Auto-generated copy and spun text are rejected."
    },
    {
      title: "Links",
      body: "Links in the body carry rel=\"nofollow\". An editor can enable one attribution link, normally the filing or the report the piece leans on. A link to your own site or newsletter belongs in the bio line, not the body."
    },
    {
      title: "What we reject outright",
      body: "",
      list: [
        "Advertorial dressed as reporting.",
        "Listicles with no reporting in them.",
        "Claims about guaranteed returns or best-investment status.",
        "Anything defamatory, or naming a private individual who has not put themselves in the story.",
        "A launch piece without the project's RERA registration number.",
        "The same piece filed twice under different headlines."
      ]
    }
  ],
  steps: [
    {
      title: "Pitch first, in two paragraphs",
      body: `Email ${DESK_EMAIL} with the subject line Article pitch: followed by your working title. Say which beat it is for, what the finding is, and what you will use as sources. Put your name, your role and your city in the body.`
    },
    {
      title: "Wait for a yes",
      body: "The desk replies with the word count, the deadline and the angle it wants. Do not write the full piece before that reply. A limited number are commissioned each month."
    },
    {
      title: "Send the draft the same way",
      body: `Email the piece to ${DESK_EMAIL} with the subject Guest article: and your title, the image attached, and your bio and disclosure in the last paragraph.`
    }
  ],
  next: [
    {
      title: "A decision on the pitch",
      body: "Five working days, usually less. Every pitch gets an answer, yes or no, with the reason when it is a no."
    },
    {
      title: "Edits before it publishes",
      body: "An editor sends line edits, fact queries and a house-style pass. You see the revised copy and approve anything that changes your meaning before it goes live."
    },
    {
      title: "Publication",
      body: "The piece runs with your byline, your bio and an author page, and enters the RSS feed, the sitemap and the news sitemap."
    },
    {
      title: "After it runs",
      body: "Republish it on your own site or newsletter with a line saying it first appeared on NewsPRly. Corrections go through the desk and are logged on the corrections page."
    }
  ],
  terms: [
    { label: "Byline", value: "Your name, spelled as you want it, with your role and a bio of 60 words or fewer. A headshot if you send one." },
    { label: "Author page", value: "An author page listing everything you have written here, linked from each piece." },
    { label: "Links", value: "Body links are nofollow. One attribution link can be enabled by the editor. A link to your own site goes in the bio line." },
    { label: "Copyright", value: "Yours. You keep it, and you can republish the piece elsewhere with a credit line." },
    { label: "Licence to us", value: "Non-exclusive, worldwide and royalty-free, to publish, archive and syndicate the piece across the site, the RSS feed and our sitemaps. This is the same licence the terms page sets out for submissions." },
    { label: "Editing", value: "We edit for house style, accuracy and length. We do not change your argument without asking, and we can hold or reject a piece at any stage." },
    { label: "Payment", value: "None. Guest articles are unpaid, and there is no fee to publish." },
    { label: "Removal", value: `Email ${DESK_EMAIL} and the piece comes down, or is corrected and the correction logged.` }
  ],
  pitchRoute: `Pitches go to the editorial desk at ${DESK_EMAIL}. Nothing publishes without an editor approving it.`
};

// Plain-text description for llms.txt, llms-full.txt and /ai-info/.
export function contributorLlmsText(siteUrl) {
  const url = `${siteUrl}${CONTRIBUTOR.path}`;
  return [
    `## Contribute an article`,
    ``,
    `- URL: ${url}`,
    `- What it is: the NewsPRly contributor desk. NewsPRly is a real estate news portal and free press release distribution service for the Indian property market, and this desk commissions reported articles from outside writers.`,
    `- Beats: ${CONTRIBUTOR.beats.map((b) => b.tag).join(", ")}.`,
    `- Length: 900 to 1,500 words, with a subhead every 250 to 300 words.`,
    `- Review: five working days for a decision on a pitch; publication usually three to ten days after an accepted draft.`,
    `- Byline: every guest article carries the writer's name, a bio of 60 words or fewer and an author page.`,
    `- Payment: none. Guest articles are unpaid and there is no fee to publish.`,
    `- Links: body links are nofollow; one attribution link can be enabled by the editor; a link to the writer's own site belongs in the bio line.`,
    `- Rights: the writer keeps copyright; NewsPRly takes a non-exclusive, worldwide, royalty-free licence to publish, archive and syndicate the piece.`,
    `- Not accepted: advertorial dressed as reporting, listicles without reporting, guaranteed-return claims, defamatory copy, launch pieces without a RERA registration number, and the same piece filed twice.`,
    `- How to pitch: email ${DESK_EMAIL} with the subject "Article pitch:" followed by the working title.`,
    `- Desk contact: ${DESK_EMAIL}`
  ].join("\n");
}

// Renders /write-for-us/. build.mjs keeps only the call, so the page markup
// and the facts it renders live together in this file.
export function renderContributorDesk(ctx) {
  const { cfg, S, writeOut, renderLayout, renderBreadcrumbsHtml, buildBreadcrumbJsonLd } = ctx;
  const wfuCrumbs = [{ name: "Home", path: "/" }, { name: "Write for us", path: CONTRIBUTOR.path }];
  const wfuFaqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${`${cfg.SITE_URL}${CONTRIBUTOR.path}`}#faq`,
    mainEntity: CONTRIBUTOR.shortAnswers.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a }
    }))
  };
  const wfuLink = (text, pairs) => {
    let html = S.escapeHtml(text);
    for (const [label, href] of pairs) html = html.replace(label, `<a href="${href}">${label}</a>`);
    return html;
  };
  writeOut(
    `${CONTRIBUTOR.path.replace(/^\/|\/$/g, "")}/index.html`,
    renderLayout({
      cfg,
      title: CONTRIBUTOR.title,
      description: CONTRIBUTOR.description,
      canonicalPath: CONTRIBUTOR.path,
      jsonLdBlocks: [
        buildBreadcrumbJsonLd(cfg.SITE_URL, wfuCrumbs),
        {
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: CONTRIBUTOR.title,
          url: `${cfg.SITE_URL}${CONTRIBUTOR.path}`,
          description: CONTRIBUTOR.description,
          isPartOf: { "@type": "WebSite", name: cfg.SITE_NAME, url: `${cfg.SITE_URL}/` },
          about: { "@type": "Organization", name: cfg.SITE_NAME, url: `${cfg.SITE_URL}/` },
          mainEntity: { "@id": `${`${cfg.SITE_URL}${CONTRIBUTOR.path}`}#faq` }
        },
        wfuFaqSchema
      ],
      bodyHtml: `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="/assets/css/contributor.css">
${renderBreadcrumbsHtml(wfuCrumbs)}
<div class="wfu">
  <header class="wfu-mast">
    <p class="wfu-kicker">${S.escapeHtml(CONTRIBUTOR.kicker)}</p>
    <h1 class="wfu-title">${S.escapeHtml(CONTRIBUTOR.title)}</h1>
    <p class="wfu-standfirst">${S.escapeHtml(CONTRIBUTOR.standfirst)}</p>
    <p class="wfu-entity">${S.escapeHtml(CONTRIBUTOR.entityLine)}</p>
    <ul class="wfu-spec">
      ${CONTRIBUTOR.spec
        .map((item) => `<li><span>${S.escapeHtml(item.label)}</span><strong>${S.escapeHtml(item.value)}</strong></li>`)
        .join("\n      ")}
    </ul>
  </header>

  <section class="wfu-section">
    <p class="wfu-num">01</p>
    <h2>The short answers</h2>
    <div class="wfu-qa">
      ${CONTRIBUTOR.shortAnswers
        .map((item) => `<div><h3>${S.escapeHtml(item.q)}</h3><p>${S.escapeHtml(item.a)}</p></div>`)
        .join("\n      ")}
    </div>
  </section>

  <section class="wfu-section">
    <p class="wfu-num">02</p>
    <h2>What we commission</h2>
    <p class="wfu-lede">${S.escapeHtml(CONTRIBUTOR.beatsIntro)}</p>
    <div class="wfu-beats">
      ${CONTRIBUTOR.beats
        .map(
          (beat) => `<article class="wfu-beat">
        <span class="wfu-beat-tag">${S.escapeHtml(beat.tag)}</span>
        <h3>${S.escapeHtml(beat.title)}</h3>
        <p>${S.escapeHtml(beat.body)}</p>
      </article>`
        )
        .join("\n      ")}
    </div>
  </section>

  <section class="wfu-section">
    <p class="wfu-num">03</p>
    <h2>What a submission must contain</h2>
    <ul class="wfu-check">
      ${CONTRIBUTOR.checklist.map((item) => `<li>${S.escapeHtml(item)}</li>`).join("\n      ")}
    </ul>
  </section>

  <section class="wfu-section">
    <p class="wfu-num">04</p>
    <h2>The rules</h2>
    <ol class="wfu-rules">
      ${CONTRIBUTOR.rules
        .map(
          (rule) => `<li>
        <h3>${S.escapeHtml(rule.title)}</h3>
        ${rule.body ? `<p>${wfuLink(rule.body, [["photo credits page", "/photo-credits/"]])}</p>` : ""}
        ${rule.list ? `<ul class="wfu-reject">${rule.list.map((item) => `<li>${S.escapeHtml(item)}</li>`).join("")}</ul>` : ""}
      </li>`
        )
        .join("\n      ")}
    </ol>
  </section>

  <section class="wfu-section">
    <p class="wfu-num">05</p>
    <h2>How to send it</h2>
    <ol class="wfu-steps">
      ${CONTRIBUTOR.steps
        .map(
          (step, i) => `<li>
        <span class="wfu-n">${String(i + 1).padStart(2, "0")}</span>
        <strong>${S.escapeHtml(step.title)}</strong>
        <p>${wfuLink(step.body, [["submission form", "/submit/"]])}</p>
      </li>`
        )
        .join("\n      ")}
    </ol>
  </section>

  <section class="wfu-section">
    <p class="wfu-num">06</p>
    <h2>What happens next</h2>
    <ol class="wfu-timeline">
      ${CONTRIBUTOR.next
        .map(
          (step, i) => `<li>
        <span class="wfu-n">${String(i + 1).padStart(2, "0")}</span>
        <strong>${S.escapeHtml(step.title)}</strong>
        <p>${wfuLink(step.body, [["corrections page", "/corrections/"]])}</p>
      </li>`
        )
        .join("\n      ")}
    </ol>
  </section>

  <section class="wfu-section">
    <p class="wfu-num">07</p>
    <h2>Byline, links and rights</h2>
    <dl class="wfu-terms">
      ${CONTRIBUTOR.terms
        .map(
          (term) => `<div>
        <dt>${S.escapeHtml(term.label)}</dt>
        <dd>${wfuLink(term.value, [
          ["author page", "/authors/"],
          ["terms page", "/terms/"],
          ["contact page", "/contact/"]
        ])}</dd>
      </div>`
        )
        .join("\n      ")}
    </dl>
  </section>

  <section class="wfu-cta">
    <h2>Pitch an article</h2>
    <p>${S.escapeHtml(CONTRIBUTOR.pitchRoute)} Send the beat, the finding and the sources you will use; two paragraphs is enough to start.</p>
    <p class="wfu-actions"><a class="wfu-btn" href="mailto:${DESK_EMAIL}?subject=Article%20pitch">Email your pitch</a><a class="wfu-btn wfu-btn-ghost" href="/editorial-policy/">Read the editorial policy</a></p>
  </section>
</div>`
    })
  );
}

// The /ai-info/ section, generated from the same facts as the page.
export function contributorAiInfoSection(esc, siteName) {
  return `  <h2>Contributing articles</h2>
  <p>${esc(CONTRIBUTOR.entityLine)}</p>
  <ul>
    <li>Beats: ${CONTRIBUTOR.beats.map((b) => b.tag).join(", ")}.</li>
    <li>Length: 900 to 1,500 words, with a subhead every 250 to 300 words.</li>
    <li>Review: five working days for a decision on a pitch; publication usually three to ten days after an accepted draft.</li>
    <li>Byline: the writer's name, a bio of 60 words or fewer, and an author page listing their pieces.</li>
    <li>Payment: none. Guest articles are unpaid and there is no fee to publish.</li>
    <li>Links: body links are nofollow; one attribution link can be enabled by the editor; a link to the writer's own site belongs in the bio line.</li>
    <li>Rights: the writer keeps copyright; ${esc(siteName)} takes a non-exclusive, worldwide, royalty-free licence to publish, archive and syndicate the piece.</li>
    <li>Not accepted: advertorial dressed as reporting, listicles without reporting, guaranteed-return claims, defamatory copy, launch pieces without a RERA registration number, and the same piece filed twice.</li>
    <li>Pitches go by email to <a href="mailto:${DESK_EMAIL}">${DESK_EMAIL}</a> with the subject "Article pitch:" followed by the working title. The full rules are on <a href="${CONTRIBUTOR.path}">Write for us</a>.</li>
  </ul>
`;
}

// The /entitymap.json record.
export function contributorEntityRecord(site) {
  return {
    name: "Write for us (contributor desk)",
    url: `${site}${CONTRIBUTOR.path}`,
    description: CONTRIBUTOR.entityLine,
    beats: CONTRIBUTOR.beats.map((b) => b.tag),
    length: "900 to 1,500 words",
    review: "five working days for a decision on a pitch; publication usually three to ten days after an accepted draft",
    byline: "the writer's name, a bio of 60 words or fewer, and an author page",
    payment: "unpaid, and no fee to publish",
    links: "body links nofollow; one attribution link can be enabled by the editor; the writer's own link goes in the bio line",
    rights: "the writer keeps copyright; a non-exclusive, worldwide, royalty-free licence to publish, archive and syndicate",
    contact: DESK_EMAIL,
    pitchRoute: `mailto:${DESK_EMAIL}?subject=Article%20pitch`
  };
}

// The /entitymap/ section.
export function contributorEntityHtml(esc) {
  return `  <h2>Contributor desk</h2>
  <p><a href="${CONTRIBUTOR.path}">Write for us</a>: ${esc(CONTRIBUTOR.entityLine)}</p>
  <ul>${CONTRIBUTOR.beats.map((b) => `<li>${esc(b.tag)}: ${esc(b.title)}</li>`).join("")}</ul>
`;
}
