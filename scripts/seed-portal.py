#!/usr/bin/env python3
"""Generate SAMPLE seed articles and cover art for NewsPRly.

Every article is a placeholder: the title is prefixed "SAMPLE -" and the body
opens with a replace-me notice, so nothing here can be mistaken for reporting.
"""
import json, os, pathlib

ROOT = pathlib.Path("/tmp/prr")
ART = ROOT / "content" / "articles"
COV = ROOT / "src" / "assets" / "img" / "covers"
AUT = ROOT / "src" / "assets" / "img" / "authors"
ART.mkdir(parents=True, exist_ok=True)
COV.mkdir(parents=True, exist_ok=True)
AUT.mkdir(parents=True, exist_ok=True)

SAMPLE_NOTICE = (
    '<p class="sample-notice"><strong>SAMPLE &ndash; replace.</strong> This is a placeholder '
    'article supplied with the redesign so every section has something in it. The text below '
    'describes what the finished story should cover. Replace it with a real report before the '
    'site is announced.</p>'
)

BODY_TMPL = SAMPLE_NOTICE + """
<p>Open with the one fact a buyer or seller needs: the number, the ruling, the launch, the price band. Two sentences, no throat clearing.</p>
<h2>What changed</h2>
<p>State what is different this week and what it compares against. Name the source of every figure: the developer's filing, the RERA order, the registrar's data, the broker's own numbers. If a figure is an estimate, say whose.</p>
<h2>Why it matters</h2>
<p>Explain the effect on a household: what it does to a monthly outgo, a booking amount, a delivery date, a resale value, or a legal right. Keep it concrete.</p>
<h2>What to check before acting</h2>
<ul>
<li>The document or filing behind the claim, with its number and date.</li>
<li>Who is named on it and who is not.</li>
<li>What the buyer's own position is: budget, loan sanction, timeline.</li>
</ul>
<p>Close with what happens next and when: the next hearing, the next launch phase, the next data release.</p>
<p><em>Sample article for layout only. Nothing in it is a report, a quote or a claim about any company.</em></p>
"""

def article(slug, title, category, dek, tags, days_ago, featured=False, trending=False, image=None):
    return {
        "slug": slug,
        "title": title,
        "dek": dek,
        "category": category,
        "author": "newsprly-desk",
        "published_at": f"2026-12-{11-days_ago:02d}T09:30:00Z",
        "updated_at": f"2026-12-{11-days_ago:02d}T09:30:00Z",
        "image_url": image or f"/assets/img/covers/{category}.svg",
        "image_alt": f"{title} - illustration",
        "image_credit": "",
        "body": BODY_TMPL,
        "tags": tags,
        "is_featured": featured,
        "is_trending": trending,
        "is_sponsored": False,
        "is_sample": True,
        "seo_title": "",
        "seo_description": "",
        "status": "published"
    }

articles = [
    article("sample-gurgaon-resale-prices-flat-third-quarter",
            "SAMPLE - Gurgaon resale prices hold flat for a third quarter",
            "market-news",
            "A placeholder market story: what the resale numbers say about Gurgaon, sector by sector, and what a buyer should ask before offering.",
            ["Gurgaon", "Resale", "Prices"], 1, featured=True, trending=True),
    article("sample-noida-expressway-absorption-outpaces-supply",
            "SAMPLE - Noida Expressway absorption outpaces new supply",
            "market-news",
            "Placeholder story on inventory, absorption and how long the current stock would take to sell at the present pace.",
            ["Noida", "Supply", "Absorption"], 3),
    article("sample-new-launch-sector-79-gurgaon",
            "SAMPLE - New launch in Sector 79 Gurgaon: what is actually on offer",
            "project-launches",
            "Placeholder launch report: unit mix, carpet areas, price band, payment plan, RERA registration and delivery timeline.",
            ["Gurgaon", "New launch", "RERA"], 2, featured=True),
    article("sample-commercial-tower-golf-course-extension",
            "SAMPLE - Commercial tower breaks ground on Golf Course Extension Road",
            "project-launches",
            "Placeholder report on a commercial launch: leasable area, pre-leasing, floor plates and the yield the developer is claiming.",
            ["Gurgaon", "Commercial", "Office"], 5),
    article("sample-rera-refund-order-booking-amount",
            "SAMPLE - RERA orders refund of booking amount with interest",
            "policy-rera",
            "Placeholder policy report: what the order says, which section it relies on, and what it means for anyone holding a similar allotment.",
            ["RERA", "Refund", "Buyer rights"], 4, trending=True),
    article("sample-haryana-circle-rate-revision",
            "SAMPLE - Haryana revises circle rates: the stamp duty effect",
            "policy-rera",
            "Placeholder explainer on circle rates, the registration charge that follows them and who ends up paying the difference.",
            ["Haryana", "Stamp duty", "Circle rates"], 6),
    article("sample-ten-checks-before-booking-amount",
            "SAMPLE - Ten checks before you pay a booking amount",
            "home-buying-tips",
            "Placeholder guide: the documents, approvals and written commitments to get before money leaves your account.",
            ["Checklist", "Booking", "Documents"], 2, trending=True),
    article("sample-how-to-read-oc-and-cc",
            "SAMPLE - How to read an occupancy certificate and a completion certificate",
            "home-buying-tips",
            "Placeholder explainer on OC and CC: what each one certifies, who issues it and why the difference matters at handover.",
            ["OC", "CC", "Handover"], 7),
    article("sample-where-to-buy-gurgaon-under-1-5-crore",
            "SAMPLE - Where to buy in Gurgaon under Rs 1.5 crore",
            "gurgaon",
            "Placeholder city guide: the corridors that still fit a Rs 1.5 crore budget, with carpet area, commute and approval status.",
            ["Gurgaon", "Budget", "Neighbourhoods"], 3),
    article("sample-where-to-buy-noida-under-1-crore",
            "SAMPLE - Where to buy in Noida under Rs 1 crore",
            "noida",
            "Placeholder city guide: sectors worth the commute, what the metro changes and which approvals to verify first.",
            ["Noida", "Budget", "Metro"], 4),
    article("sample-delhi-ncr-rental-yields-2026",
            "SAMPLE - Delhi NCR rental yields: what a landlord actually keeps",
            "delhi-ncr",
            "Placeholder city guide on rent, vacancy, maintenance and the yield left after each.",
            ["Delhi NCR", "Rentals", "Yield"], 5),
    article("sample-mumbai-redevelopment-waiting-period",
            "SAMPLE - Mumbai redevelopment: how long residents really wait",
            "mumbai",
            "Placeholder city guide on redevelopment timelines, rent compensation and what a society should get in writing.",
            ["Mumbai", "Redevelopment", "Society"], 6),
    article("sample-bengaluru-corridor-comparison",
            "SAMPLE - Bengaluru corridor comparison: north, south and the airport road",
            "bengaluru",
            "Placeholder city guide comparing three corridors on price, commute and water.",
            ["Bengaluru", "Corridors", "Commute"], 7),
]

for a in articles:
    (ART / f"{a['slug']}.json").write_text(json.dumps(a, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

PALETTE = {
    "market-news": ("#0b2545", "#163761", "Market News"),
    "project-launches": ("#0b2545", "#1f4d7a", "Project Launches"),
    "policy-rera": ("#0b2545", "#2a3f5f", "Policy & RERA"),
    "city-guides": ("#0b2545", "#22456b", "City Guides"),
    "home-buying-tips": ("#0b2545", "#2f5170", "Home Buying Tips"),
    "gurgaon": ("#0b2545", "#2c4a6e", "Gurgaon"),
    "noida": ("#0b2545", "#2c4a6e", "Noida"),
    "delhi-ncr": ("#0b2545", "#2c4a6e", "Delhi NCR"),
    "mumbai": ("#0b2545", "#2c4a6e", "Mumbai"),
    "bengaluru": ("#0b2545", "#2c4a6e", "Bengaluru"),
}

def cover(slug, c1, c2, label):
    esc = label.replace("&", "&amp;")
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="{esc}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{c1}"/>
      <stop offset="1" stop-color="{c2}"/>
    </linearGradient>
    <pattern id="lines" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <line x1="0" y1="0" x2="0" y2="60" stroke="#ffffff" stroke-opacity="0.05" stroke-width="10"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <rect width="1200" height="630" fill="url(#lines)"/>
  <g fill="#ffffff" opacity="0.92">
    <rect x="90" y="470" width="70" height="80" opacity="0.18"/>
    <rect x="175" y="430" width="70" height="120" opacity="0.24"/>
    <rect x="260" y="390" width="70" height="160" opacity="0.3"/>
    <rect x="345" y="440" width="70" height="110" opacity="0.22"/>
    <rect x="430" y="410" width="70" height="140" opacity="0.28"/>
  </g>
  <text x="90" y="300" font-family="Merriweather, Georgia, serif" font-size="64" font-weight="700" fill="#ffffff">{esc}</text>
  <text x="90" y="360" font-family="Inter, Helvetica, Arial, sans-serif" font-size="26" letter-spacing="6" fill="#c9d6e6">NEWSPRLY</text>
</svg>
'''
    (COV / f"{slug}.svg").write_text(svg, encoding="utf-8")

for slug, (c1, c2, label) in PALETTE.items():
    cover(slug, c1, c2, label)

avatar = '''<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="NewsPRly Desk">
  <rect width="160" height="160" rx="80" fill="#0b2545"/>
  <text x="80" y="102" text-anchor="middle" font-family="Merriweather, Georgia, serif" font-size="58" font-weight="700" fill="#ffffff">NP</text>
</svg>
'''
(AUT / "newsprly-desk.svg").write_text(avatar, encoding="utf-8")

print(f"wrote {len(articles)} sample articles, {len(PALETTE)} covers, 1 avatar")
