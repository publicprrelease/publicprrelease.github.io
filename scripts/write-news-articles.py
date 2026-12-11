#!/usr/bin/env python3
"""Write the 15 news articles for NewsPRly, each built on a dated source read on 11 Dec 2026.

Rules applied: only facts stated by the named source, attribution in the body,
a linked source line at the end, no invented quotes or figures.
"""
import json, pathlib

ART = pathlib.Path("/tmp/prr/content/articles")
for old in ART.glob("*.json"):
    old.unlink()

def src(name, url, date):
    return f'<p class="source-line"><strong>Source:</strong> <a href="{url}" target="_blank" rel="noopener">{name}</a>, {date}.</p>'

def article(slug, title, category, dek, tags, body, sources, hour, featured=False, trending=False):
    return {
        "slug": slug,
        "title": title,
        "dek": dek,
        "category": category,
        "author": "newsprly-desk",
        "published_at": f"2026-12-11T{hour}:00+05:30",
        "updated_at": f"2026-12-11T{hour}:00+05:30",
        "image_url": f"/assets/img/covers/{category}.svg",
        "image_alt": f"{title}",
        "image_credit": "",
        "body": body + "\n" + "\n".join(
            f'<p class="source-line"><strong>Source:</strong> <a href="{u}" target="_blank" rel="noopener">{n}</a>, {d}.</p>'
            for (n, u, d) in sources
        ),
        "sources": [{"name": n, "url": u, "date": d} for n, u, d in sources],
        "tags": tags,
        "is_featured": featured,
        "is_trending": trending,
        "is_sponsored": False,
        "is_sample": False,
        "seo_title": "",
        "seo_description": "",
        "status": "published"
    }

A = []

A.append(article(
    "housing-stock-on-sale-rises-to-8-7-lakh-units-across-six-cities",
    "Housing stock on sale rises to 8.7 lakh units across six cities",
    "market-news",
    "NoBroker's 2026 report puts available inventory at 8.7 lakh homes, up from 7.5 lakh in 2025, with resale now 63% of what is on the market.",
    ["Inventory", "Resale", "NoBroker"],
    """<p>The stock of homes available for sale across India's six largest residential markets rose from about 7.5 lakh units in 2025 to 8.7 lakh in 2026, according to NoBroker's Real Estate Report 2026, reported by Business Today on 11 December. The six markets in the report are the Mumbai Metropolitan Region, Bengaluru, Pune, Hyderabad, Delhi-NCR and Chennai.</p>
<p>Developers launched around 3.3 lakh homes during the year, 12% more than in 2025. Across 2024 to 2026 the six markets launched about 9.7 lakh homes.</p>
<h2>Where the supply grew</h2>
<p>Pune recorded the fastest growth in overall supply at 38%, followed by Bengaluru at 17%. The Mumbai Metropolitan Region and Noida grew 16% each, Delhi 14% and Hyderabad 10%. Chennai was almost flat at 1%, and Gurgaon recorded a 7% decline.</p>
<h2>Resale is doing the work</h2>
<p>Resale's share of available supply rose from 56% in 2024 to 61% in 2025 and 63% in 2026. Of the total, 41% were lived-in resale homes and 22% completed but never occupied; under-construction homes and fresh launches made up the remaining 37%.</p>
<p>Resale price growth has already slowed in the report's numbers. Gurgaon eased from 23% in 2025 to 9% in 2026, Noida from 22% to 9%, and Hyderabad from 11% to 7%.</p>
<h2>What a budget buys</h2>
<p>The report puts the median all-inclusive price of a standard two-bedroom in a new gated project at Rs 1.71 crore in the Mumbai Metropolitan Region, Rs 1.30 crore in Noida and Rs 1.28 crore in Bengaluru. Pune and Chennai were the only markets where the typical two-bedroom stayed below Rs 1 crore.</p>
<p>On affordability, the report says the number of people earning enough to pay the EMI on a Rs 1 crore home rose by about 13 lakh to more than 51 lakh, and that the annual income needed for that purchase fell from around Rs 20 lakh in 2023 to Rs 17 lakh in 2026.</p>""",
    [("Business Today", "https://www.businesstoday.in/real-estate/story/indias-housing-inventory-jumps-from-7-5-lakh-to-8-7-lakh-units-in-2026-report-572434-2026-12-10", "10 December 2026")],
    "09:10", featured=True, trending=True))

A.append(article(
    "sales-by-value-up-7-in-october-while-new-launches-fall-24",
    "Sales by value rise 7% in October while new launches fall 24%",
    "market-news",
    "Nuvama Research finds sales value in the top seven cities up year on year in October, with fresh supply down nearly a quarter.",
    ["Sales", "Launches", "Nuvama"],
    """<p>Housing sales by value across India's top seven cities rose 7% year on year in October, even as new project launches fell 24%, according to a Nuvama Research report reported on 27 November.</p>
<p>The rise came in a month that included Shraddh, a period buyers traditionally avoid, and against a high base: October 2025 had the benefit of Diwali demand.</p>
<h2>Why the gap matters</h2>
<p>Sales value rising while launches fall means the money being spent is going into a shrinking pipeline of new projects. Sales value can rise on higher prices and larger homes without more units changing hands, which is how the report reads the numbers.</p>
<p>For a buyer, a thinner launch pipeline narrows choice in the newest projects and pushes attention towards under-construction stock already registered and towards resale.</p>
<p>For a developer, the same figures argue for holding prices rather than discounting, because the demand is still there in value terms even as volumes moderate.</p>
<h2>What to watch</h2>
<p>The launch number is the one to follow over the next two quarters. If launches stay down while sales value holds, prices in the best-located projects have room to stay firm. If launches recover quickly, the balance shifts back towards the buyer.</p>""",
    [("Indian Economic Observer", "https://www.indianeconomicobserver.com/news/housing-sales-value-up-7-on-higher-prices-larger-homes-new-launches-down-24-report20261127093626/", "27 November 2026")],
    "10:20"))

A.append(article(
    "35-bengaluru-projects-registered-with-k-rera-in-november",
    "35 Bengaluru projects registered with K-RERA in November, holding 4,650 homes",
    "project-launches",
    "Registrations fell from 51 in October, but one Brigade project in Bengaluru East accounts for nearly two in five of the month's homes.",
    ["Bengaluru", "K-RERA", "New launches"],
    """<p>Bengaluru recorded 35 new project registrations with K-RERA in November, down from 51 in October, according to a BREI briefing published on 2 December. The month's filings cover 18 group-housing projects, 14 plotted projects, two mixed-use and one commercial project, holding 4,650 homes and 1,203 plots between them.</p>
<h2>Where the homes are</h2>
<p>Bengaluru East took 3,030 of the 4,650 homes. Its largest registration, Floris and Commercial at Brigade Autograph, holds 1,898 homes, about two in five of the month's total; the same filing lists 401 non-residential units, 247 of them hotel units.</p>
<p>Bengaluru North registered 623 homes, Hoskote 392 homes and 385 plots, Devanahalli 380 homes and 65 plots, Bengaluru South 176 homes and 247 plots, and Anekal 49 homes and 506 plots. Anekal and Hoskote together hold about three-quarters of the month's plots.</p>
<h2>Reading a registration list</h2>
<p>A K-RERA registration is the point at which a project becomes legally sellable, and the filing carries the unit count, the land area and the promoter's details. It is not a completion date, and it is not evidence that construction has started.</p>
<p>For a buyer comparing launches, the filing is the document to read first: it gives the number of units the promoter has committed to the authority, which is what the project's delivery obligations are measured against.</p>""",
    [("BREI", "https://brei.in/briefings/november-registrations", "2 December 2026")],
    "11:00"))

A.append(article(
    "maharera-clears-435-projects-in-a-single-approval-round",
    "MahaRERA clears 435 projects in a single approval round",
    "project-launches",
    "The 23 October round covers 32,981 flats and an estimated Rs 23,719 crore of investment, with Pune and the Mumbai Metropolitan Region taking most of it.",
    ["Mumbai", "MahaRERA", "Approvals"],
    """<p>MahaRERA approved 435 housing projects on 23 October 2026, according to a PropertyWala report published on 17 November that cites Mumbai Live and Times of India coverage of the round. The approvals cover an estimated investment of Rs 23,719 crore and 32,981 flats.</p>
<h2>Where the approvals landed</h2>
<p>The Mumbai Metropolitan Region accounted for 201 of the 435 projects. Thane had 70, Mumbai city and its suburbs 63, Raigad 36, Palghar 25, Ratnagiri 5 and Sindhudurg 2. Pune recorded 140 projects, the highest for any single district.</p>
<p>The round came around Dussehra, as developers moved projects into the market ahead of Diwali, the report says.</p>
<h2>What an approval does and does not mean</h2>
<p>Registration makes a project legal to sell and puts its plans, promoter details and declared timelines on the authority's record. It does not certify construction quality, and it does not guarantee the delivery date the promoter has filed.</p>
<p>Buyers comparing projects from a round like this one should check the registered carpet area, the number of units, the promoter's other registered projects and their delivery record, all of which sit in the MahaRERA record for each project.</p>""",
    [("PropertyWala", "https://propertywala.com/news/regulatory/maharera-registers-63-projects-in-mumbai-city-and-suburbs-in-a-single-23-october-approval-round", "17 November 2026")],
    "11:40"))

A.append(article(
    "up-rera-has-resolved-12-696-cases-worth-rs-6-661-crore-since-2017",
    "UP-RERA says it has resolved 12,696 cases worth Rs 6,661 crore since 2017",
    "policy-rera",
    "The authority says district magistrates have made Rs 2,342 crore available to allottees in 8,921 cases, and sets out which projects are exempt from registration.",
    ["UP-RERA", "Refunds", "Noida"],
    """<p>The Uttar Pradesh Real Estate Regulatory Authority has resolved 12,696 cases involving property disputes worth Rs 6,661 crore since 2017, according to a Times of India report published on 7 December. The figure covers cases closed through the legal recovery process, mutual settlements between promoters and allottees, and the conciliation forum.</p>
<p>Of that, district magistrate offices made Rs 2,342 crore available to allottees across 8,921 cases, the report says. Most complaints were filed under Section 31 of the Act, which covers refunds and registration issues.</p>
<h2>Who is exempt</h2>
<p>The report sets out the categories of project that do not need to register under Section 3(2) of the Act: projects on land of 500 square metres or less, or with eight apartments or fewer; projects completed before 1 May 2017 where the promoter had a completion certificate before the section came into force; and renovation, repair or redevelopment of those projects.</p>
<p>The authority's chairman, Sanjay Bhoosreddy, said the objective was timely relief for homebuyers along with transparency and accountability, and that disputes are resolved through consent and conciliation wherever possible, according to the report.</p>
<h2>What this means for a buyer in a stalled project</h2>
<p>The recovery figures are the practical measure of the authority's reach: an order is only worth what can be recovered against it. A buyer filing a complaint should keep the payment trail, the allotment letter and the correspondence on record, because those are what a recovery proceeding works from.</p>""",
    [("The Times of India", "https://timesofindia.indiatimes.com/city/noida/up-rera-resolved-property-disputes-worth-rs-6-6k-crore/articleshow/136508324.cms", "7 December 2026")],
    "12:10", trending=True))

A.append(article(
    "haryana-rera-orders-10-9-interest-for-delayed-possession-in-sector-89",
    "Haryana RERA orders 10.9% interest for delayed possession in Sector 89 project",
    "policy-rera",
    "The authority rejected MRG Infrabuild's pleas on Covid, construction bans and an NCLT moratorium, holding that a promoter cannot benefit from its own wrong.",
    ["HRERA", "Gurgaon", "Delay"],
    """<p>Haryana Real Estate Regulatory Authority has ordered MRG Infrabuild LLP to pay 10.9% annual interest to buyers in an affordable housing project in Sector 89, Gurgaon, for delayed possession, according to a Times of India report published on 30 November.</p>
<p>The buyers named in the order are Saurabh Tomar, Pooja Chaudhary and Hitesh Bhutani. The authority found all of the developer's pleas "devoid of merits" and held that a promoter cannot benefit from its own wrong, the report says.</p>
<h2>The sequence</h2>
<p>The occupation certificate for the project, The Meridian, came on 13 April 2026 and the offer of possession on 14 May 2026, both after the complaints were filed. The developer argued that Covid-19, construction bans ordered by the National Green Tribunal and insolvency proceedings had delayed it, and that a moratorium imposed on 21 August 2024 stopped it from applying for the occupation certificate until the NCLAT set that aside on 23 September 2025.</p>
<h2>Why the reasoning matters</h2>
<p>The interest rate in the order is the rate the rules prescribe for delay, and the finding on the developer's own conduct is the part that carries beyond this project: a delay caused by the promoter's own decisions is not a force majeure event.</p>
<p>For buyers in a delayed project, the useful record is the occupation certificate date against the date of possession promised in the agreement, because that gap is what a delay claim is measured on.</p>""",
    [("The Times of India", "https://timesofindia.indiatimes.com/city/gurgaon/pay-10-9-interest-to-the-meridian-buyers-for-delay-in-gurgaon-flat-handover-rera-to-builder-promoter-cannot-benefit-from-its-own-wrong-says-authority/articleshow/136274388.cms", "30 November 2026")],
    "12:40", trending=True))

A.append(article(
    "what-the-50-bps-repo-hike-means-for-a-home-loan-emi",
    "What the 50 bps repo hike means for a home loan EMI",
    "home-buying-tips",
    "The RBI raised the repo rate to 6% on 4 December. On a 20-year loan, the EMI rises by roughly Rs 31 for every lakh borrowed if the full increase is passed on.",
    ["Home loan", "RBI", "EMI"],
    """<p>The Reserve Bank of India raised the benchmark repo rate by 50 basis points to 6% on 4 December, its second increase in a row after a 25 basis point rise in October, according to Hindustan Times. The two moves follow four cuts totalling 125 basis points in 2025.</p>
<p>Home loans are priced off an external benchmark, so a repo change reaches borrowers at the next reset. On a 20-year loan, if the full 50 basis points is passed on, the monthly EMI rises by about Rs 31 for every lakh borrowed, according to calculations by Raoul Kapoor of Andromeda Sales and Distribution quoted in the report.</p>
<h2>The numbers</h2>
<ul>
<li>Rs 25 lakh loan: EMI up about Rs 785 a month.</li>
<li>Rs 50 lakh loan: EMI up about Rs 1,569 a month.</li>
<li>Rs 1 crore loan: EMI up about Rs 3,138 a month.</li>
</ul>
<p>Home loan rates are currently around 8.5%, the report says.</p>
<h2>What a borrower can do</h2>
<p>Check the reset date on your loan, because the change applies from that date rather than from the announcement. If the lender offers a choice between a higher EMI and a longer tenure, the EMI keeps the total interest down; the tenure extension keeps the monthly outgo down and adds to what you pay overall.</p>
<p>A borrower close to the end of the loan should ask for the EMI route: extending a tenure that has only a few years left barely moves the monthly figure and adds interest for no benefit.</p>""",
    [("Hindustan Times", "https://www.hindustantimes.com/real-estate/rbi-hikes-repo-rate-by-50-bps-to-6-what-it-means-for-home-loan-borrowers-101796361256075.html", "6 December 2026")],
    "13:10"))

A.append(article(
    "emi-or-tenure-what-75-bps-costs-on-a-34-lakh-home-loan",
    "EMI or tenure: what 75 bps of hikes costs on a Rs 34 lakh home loan",
    "home-buying-tips",
    "On the average home loan of Rs 34.1 lakh, paying the higher EMI saves about Rs 9.5 lakh against letting the tenure stretch by nearly four years.",
    ["Home loan", "EMI", "Tenure"],
    """<p>With the repo rate up 75 basis points since October, the choice lenders put to borrowers is whether to raise the EMI or extend the tenure. Mint worked through both on 7 December using an average home loan of Rs 34.1 lakh, from CRIF High Mark data for the June 2026 quarter, at an initial rate of 8.5% over 20 years.</p>
<h2>What the two hikes do</h2>
<p>If both increases are passed on in full, the rate goes from 8.5% to 9.25% and the EMI on Rs 34.1 lakh rises from Rs 29,593 to Rs 31,231, an increase of Rs 1,638 a month. Keeping the original 20-year tenure adds about Rs 3.93 lakh to the total interest cost.</p>
<p>If the borrower keeps paying the original EMI instead, the tenure stretches by 46 months, nearly four years, and the extra interest comes to about Rs 13.43 lakh. Choosing the higher EMI and holding the tenure saves roughly Rs 9.5 lakh by comparison.</p>
<h2>Why tenure is the default</h2>
<p>Most lenders extend the tenure rather than raise the EMI, the report says, because it keeps the monthly payment where the borrower is used to it. The cost is paid later, in interest.</p>
<p>New floating-rate retail loans have been tied to an external benchmark since October 2019, and many banks use the repo rate for it, so the change reaches the loan at the next reset, which happens at least once every three months.</p>
<h2>What to ask your lender</h2>
<p>Ask for the reset date, the new rate, and the EMI and tenure figures under both options in writing. Then compare the total interest payable, not the monthly number.</p>""",
    [("Mint", "https://www.livemint.com/money/personal-finance/rbi-repo-rate-hike-home-loan-emi-interest-cost-impact-11796620706031.html", "7 December 2026")],
    "13:40"))

A.append(article(
    "dwarka-expressway-capital-values-up-59-per-cent-since-late-2023",
    "Dwarka Expressway capital values up 59% since late 2023",
    "gurgaon",
    "GHAR.tv Research puts the corridor average at Rs 17,449 per sq ft, with 10,770 unsold homes and a shortage of stock below Rs 1 crore.",
    ["Gurgaon", "Dwarka Expressway", "Prices"],
    """<p>Capital values on the Dwarka Expressway corridor in Gurugram have risen 59% since late 2023, moving from an average of Rs 10,955 per square foot to Rs 17,449 per square foot in the July to September 2026 quarter, according to GHAR.tv Research, published in December.</p>
<p>The same research puts annual growth in the latest quarter at 8.1%, a slower pace than the earlier rally.</p>
<h2>Rents and the buyer profile</h2>
<p>Rents grew 11% year on year, ahead of capital growth in the same period, and are up 87% since 2021. The most sought-after budget band on the corridor is Rs 1.5 crore to Rs 3 crore, with the three-bedroom the preferred configuration.</p>
<p>The top end has moved sharply: homes priced above Rs 10 crore worth Rs 8,347 crore sold in 2025, against Rs 383 crore in 2024, according to the research.</p>
<h2>Two supply signals</h2>
<p>There are 10,770 unsold homes on the corridor, equal to about 18 months of sales, and a clear shortage of stock below Rs 1 crore. Those two facts explain a lot of what buyers report: plenty of choice at the upper end, very little at the entry level.</p>
<h2>What to check</h2>
<p>On a corridor that has moved this far this fast, the checks that matter are the ones that do not move with the market: the RERA registration and the delivery record of the specific project, the occupancy certificate on a completed building, and the actual carpet area against the price per square foot being quoted.</p>""",
    [("GHAR.tv Research", "https://www.ghar.tv/intelligence/dwarka-expressway-gurugram-premium-corridor-capital-values-rise-59-percent/artgi3775", "December 2026")],
    "14:00"))

A.append(article(
    "noida-commission-orders-refund-of-25-2-lakh-with-6-interest",
    "Noida commission orders refund of Rs 25.2 lakh with 6% interest in plot case",
    "noida",
    "The district consumer commission found a Mohali developer had taken full payment for a 150 sq yard plot in Sector 124 and sold the land to another buyer.",
    ["Noida", "Consumer commission", "Refund"],
    """<p>The District Consumer Disputes Redressal Commission of Gautam Buddha Nagar has ordered Mohali-based Bajwa Developers Ltd, through its managing director Jarnail Singh Bajwa, to refund Rs 25.2 lakh with 6% interest from 9 April 2025, the date the complaint was filed, within 30 days, according to a Times of India report published on 19 November.</p>
<p>The commission, headed by Anil Kumar Pundir, also ordered Rs 10,000 in compensation, the report says.</p>
<h2>What the buyer said</h2>
<p>The complainant booked a 150-square-yard plot in KT Block, Sunny Enclave, Sector 124, under an earnest money agreement dated 21 September 2021, at Rs 16,800 per square yard, and paid Rs 25.2 lakh in instalments. The plot allotted was number 526 T.</p>
<p>The complaint was that possession was never handed over and that the land was sold to another buyer at a higher price.</p>
<h2>Why this case is worth reading</h2>
<p>It is a plot case rather than an apartment case, and the agreement was an earnest money agreement rather than a registered sale deed. The commission still treated the payment and the allotment as a consumer contract and ordered a refund with interest.</p>
<p>For anyone buying a plot, the lesson is documentary: keep the allotment letter, every payment receipt and the written correspondence, because those are the record a commission works from when possession never arrives.</p>""",
    [("The Times of India", "https://timesofindia.indiatimes.com/city/noida/noida-couple-pays-rs-25-2-lakh-for-a-150-sq-yard-plot-to-build-dream-house-in-2021-builder-delays-possession-and-sells-land-to-another-buyer-for-higher-price-consumer-commission-orders-refund-with-6-interest/articleshow/135984645.cms", "19 November 2026")],
    "14:20"))

A.append(article(
    "delhi-ncr-needs-eight-quarters-to-sell-its-unsold-housing",
    "Delhi-NCR needs eight quarters to sell its unsold housing, Knight Frank says",
    "delhi-ncr",
    "The inventory overhang in Delhi-NCR has stretched to about two years, against an India average of 6.1 quarters, as luxury sales moderate.",
    ["Delhi NCR", "Inventory", "Knight Frank"],
    """<p>The time needed to sell existing residential inventory in Delhi-NCR rose to eight quarters, about two years, in the September 2026 quarter, from 7.3 quarters a year earlier, according to Knight Frank data reported by Hindustan Times on 26 November.</p>
<p>Unsold inventory in the region stayed broadly stable; the absorption period lengthened because average sales fell 8%, mainly on weaker demand for homes priced between Rs 5 crore and Rs 10 crore.</p>
<h2>The national picture</h2>
<p>Across India's eight major residential markets, the average time to sell rose to 6.1 quarters, or about 1.52 years, from an eight-year low of 5.8 quarters a year earlier. It is still well below the seven to 11 quarters recorded between 2018 and 2021.</p>
<p>Ahmedabad had the highest overhang at 8.2 quarters, up from 7.8, with unsold inventory up 9% against a 3% rise in average sales. Mumbai and Kolkata improved, while Bengaluru and Pune saw unsold stock rise as new launches outpaced sales.</p>
<h2>What it means for a buyer in NCR</h2>
<p>An eight-quarter overhang is leverage. It means a buyer has time to compare, to ask for the occupancy certificate on completed stock, and to negotiate on ready inventory rather than only on new launches.</p>
<p>The moderation is concentrated at the top of the market, so the pressure to negotiate will be strongest in the Rs 5 crore to Rs 10 crore segment and weakest in the entry segment where supply is thin.</p>""",
    [("Hindustan Times", "https://www.hindustantimes.com/real-estate/delhincr-ahmedabad-take-two-years-to-clear-unsold-housing-inventory-average-qts-rises-across-eight-cities-knight-frank-101795698109617.html", "26 November 2026")],
    "14:40"))

A.append(article(
    "kamathipura-redevelopment-moves-to-consent-stage",
    "Kamathipura redevelopment moves to consent stage with February 2027 construction target",
    "mumbai",
    "MHADA has opened a project office, a consent registration centre and a sample flat for the cluster scheme covering more than 1,200 buildings.",
    ["Mumbai", "Redevelopment", "MHADA"],
    """<p>The Kamathipura Cluster Redevelopment Project in South Mumbai has opened a project office, a consent registration centre and a sample flat, with MHADA targeting a construction start in February 2027, according to The ESG India, reporting on 27 November.</p>
<p>The facilities were inaugurated by MPs Milind Deora and Arvind Sawant and MLA Amin Patel, with MHADA's vice president and chief executive officer Sanjeev Jaiswal present. The project office is at Lane No. 1 in Kamathipura.</p>
<h2>The scheme</h2>
<p>The cluster covers more than 1,200 buildings. The consent registration centre is where residents, tenants and landowners submit consent and get guidance on rehabilitation, and the sample flat shows the proposed 500 square foot rehabilitation home.</p>
<p>MHADA is leading the project under the Development Control and Promotion Regulations 2034, and a 7 December consent deadline has been set.</p>
<h2>What residents should watch</h2>
<p>Cluster redevelopment turns on consent and on the rehabilitation agreement, not on the model flat. Before signing, a resident should have the permanent alternative accommodation terms, the corpus, the rent during construction and the date from which it is paid in writing, along with the carpet area of the replacement home.</p>
<p>The construction start is a target at this stage. The dates that bind the developer are the ones in the agreement each resident signs.</p>""",
    [("The ESG India", "https://theesgindia.com/kamathipura-redevelopment-project-mhada/", "27 November 2026")],
    "15:00"))

A.append(article(
    "bengaluru-unsold-flats-up-21-per-cent-as-launches-outrun-sales",
    "Bengaluru unsold flats up 21% as launches outrun sales",
    "bengaluru",
    "Knight Frank data shows 18,393 launches against 15,172 sales in the September quarter, with clearance time at 5.5 quarters.",
    ["Bengaluru", "Inventory", "Knight Frank"],
    """<p>Bengaluru's unsold housing inventory rose 21% year on year even as sales grew 4%, according to Knight Frank data reported by NDTV Profit on 29 November. The city's clearance time rose to 5.5 quarters, and new launches outpaced sales at 18,393 against 15,172 in the September 2026 quarter.</p>
<p>The report also notes uncertainty in the IT job market as a factor weighing on demand, in a city where a large share of buyers work in technology services.</p>
<h2>The argument around the number</h2>
<p>A widely shared post by Abid Hassan, co-founder of Sensibull, put the city's unsold apartments at more than 75,000 and said that stock would take about 15 months to clear even if launches stopped. The figure travelled further than the qualification behind it, and the Knight Frank numbers in the same report are the ones to work from: 21% growth in unsold stock, 5.5 quarters of clearance, and launches ahead of sales.</p>
<h2>What a buyer should take from it</h2>
<p>Rising stock in a city with steady sales is not the same as a falling market. It is a market where the choice is widening and where the weaker projects will feel it first.</p>
<p>That makes the project-level checks decisive: the promoter's delivery record in the city, the RERA registration and the construction stage against the payment schedule, and how much of the project is already sold.</p>""",
    [("NDTV Profit", "https://www.ndtvprofit.com/business/bengaluru-real-estate-rising-unsold-inventory-new-supply-and-it-job-fears-add-to-pressure-12391931", "29 November 2026")],
    "15:20"))

A.append(article(
    "supply-is-rising-in-five-cities-and-so-is-the-time-to-sell",
    "Supply is rising in five cities, and so is the time to sell",
    "city-guides",
    "Three reports this month point the same way: more homes on the market, slower absorption in some cities, and a buyer with more time to choose.",
    ["Supply", "Inventory", "Cities"],
    """<p>Three reports published over the past three weeks describe the same shift in different ways, and together they give a city-by-city picture of where the balance sits at the end of 2026.</p>
<h2>More stock on the market</h2>
<p>NoBroker's Real Estate Report 2026, reported by Business Today on 11 December, puts available inventory across six markets at 8.7 lakh units, up from 7.5 lakh in 2025. Supply grew fastest in Pune at 38% and Bengaluru at 17%, with the Mumbai Metropolitan Region and Noida at 16% each, Delhi 14% and Hyderabad 10%. Gurgaon was the exception, with supply down 7%.</p>
<h2>Slower absorption in some cities</h2>
<p>Knight Frank's Quarters to Sell measure, reported by Hindustan Times on 26 November, rose to 6.1 quarters nationally from 5.8 a year earlier. Delhi-NCR went to eight quarters from 7.3 on an 8% fall in average sales, concentrated in the Rs 5 crore to Rs 10 crore segment. Ahmedabad had the highest overhang at 8.2 quarters. Mumbai and Kolkata improved.</p>
<p>In Bengaluru, unsold inventory rose 21% while sales grew 4%, and launches ran ahead of sales at 18,393 against 15,172 in the September quarter, NDTV Profit reported on 29 November.</p>
<h2>What it adds up to</h2>
<p>Delhi-NCR and Ahmedabad are the two markets where a buyer has the most room to negotiate. Mumbai and Kolkata are the two where stock is being absorbed faster than a year ago. Bengaluru sits in between: steady demand, growing supply, and a widening gap between the best projects and the rest.</p>
<p>For anyone buying in the next quarter, the practical reading is to negotiate hardest where the overhang is longest, and to check the project rather than the city wherever supply is rising faster than sales.</p>""",
    [("Business Today", "https://www.businesstoday.in/real-estate/story/indias-housing-inventory-jumps-from-7-5-lakh-to-8-7-lakh-units-in-2026-report-572434-2026-12-10", "10 December 2026"),
     ("Hindustan Times", "https://www.hindustantimes.com/real-estate/delhincr-ahmedabad-take-two-years-to-clear-unsold-housing-inventory-average-qts-rises-across-eight-cities-knight-frank-101795698109617.html", "26 November 2026"),
     ("NDTV Profit", "https://www.ndtvprofit.com/business/bengaluru-real-estate-rising-unsold-inventory-new-supply-and-it-job-fears-add-to-pressure-12391931", "29 November 2026")],
    "15:40"))

for a in A:
    (ART / f"{a['slug']}.json").write_text(json.dumps(a, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

print(f"wrote {len(A)} articles")
for a in A:
    print(f"  {a['category']:18} {a['slug']}")
