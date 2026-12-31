// Max Estates projects in Delhi NCR, as one fact sheet page.
//
// The facts, the structure and the style rules are the client's own, supplied
// by the owner of this site on 31 December 2026: facts only, no prices, no
// possession dates, no awards, no claims, never "ready to move", none of best,
// luxury, premium, world-class or seamless, no em dashes, short plain
// sentences. Nothing here is inferred, and nothing should be added to it.
export const MAX_FACT_SHEET = {
  path: "/max-estates-delhi-ncr-fact-sheet/",
  title: "Max Estates Projects in Delhi NCR: Fact Sheet",
  description:
    "Max Estates homes and offices in Noida, Gurugram and Delhi, with the location, RERA number and official page for each project, and how to check a RERA number.",
  intro: [
    "Max Estates Limited is the real estate company of Max Group.",
    "It is listed on the NSE and BSE under the symbol MAXESTATES.",
    "It builds homes and offices in Noida, Gurugram and Delhi."
  ],
  residential: [
    {
      project: "Estate 128",
      location: "Sector 128, Noida",
      rera: "UPRERAPRJ446459",
      page: "https://maxestates.in/residential-projects/noida-residential-projects/estate-128"
    },
    {
      project: "Estate 105",
      location: "Sector 105, Noida",
      rera: "UPRERAPRJ529777/03/2026",
      page: "https://maxestates.in/residential-projects/noida-residential-projects/estate-105"
    },
    {
      project: "Estate 360",
      location: "Sector 36A, Gurugram",
      rera: "RC/REP/HARERA/GGM/860/592/2024/87",
      page: "https://maxestates.in/residential-projects/gurgaon/estate-360"
    },
    {
      project: "Estate 361",
      location: "Sector 36A, Gurugram",
      rera: "RC/REP/HARERA/GGM/1012/744/2025/115",
      page: "https://maxestates.in/residential-projects/gurgaon/estate-361"
    },
    {
      project: "The Bungalows",
      location: "Sector 59, Gurugram",
      rera: "RC/REP/HARERA/GGM/1099/831/2026/71",
      page: "https://maxestates.in/residential-projects/gurgaon/the-bungalows"
    }
  ],
  offices: [
    { project: "Max Towers", location: "Sector 16B, Noida", page: "https://maxestates.in/commercial-projects/noida/max-towers" },
    { project: "Max Square", location: "Sector 129, Noida", page: "https://maxestates.in/commercial-projects/noida/max-square" },
    { project: "Max House", location: "Okhla, New Delhi", page: "https://maxestates.in/commercial-projects/delhi/max-house" }
  ],
  // Three steps, in the client's own order. The two portals are the ones the
  // site already names as the official regulators on /rera/.
  reraSteps: [
    { text: "Find the project's city and its RERA number in the table above." },
    {
      text: "For a Noida project, check the number on the official UP RERA site at",
      href: "https://up-rera.in/",
      label: "up-rera.in",
      tail: "."
    },
    {
      text: "For a Gurugram project, check the number on the official Haryana RERA site at",
      href: "https://haryanarera.gov.in/",
      label: "haryanarera.gov.in",
      tail: "."
    }
  ],
  faqs: [
    {
      q: "Which company owns the Max Estates brand?",
      a: "Max Estates Limited is the real estate company of Max Group."
    },
    {
      q: "Where are Max Estates homes in Gurugram?",
      a: "Estate 360 and Estate 361 are in Sector 36A. The Bungalows is in Sector 59."
    },
    {
      q: "Where are Max Estates homes in Noida?",
      a: "Estate 128 is in Sector 128. Estate 105 is in Sector 105."
    },
    {
      q: "Which Max Estates projects are offices?",
      a: "Max Towers is in Sector 16B, Noida. Max Square is in Sector 129, Noida. Max House is in Okhla, New Delhi."
    },
    {
      q: "Is Max Estates a listed company?",
      a: "Yes. Max Estates Limited is listed on the NSE and BSE under the symbol MAXESTATES."
    }
  ]
};
