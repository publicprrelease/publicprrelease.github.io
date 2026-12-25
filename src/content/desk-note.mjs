export const DESK_NOTE = {
  path: "/from-the-desk/",
  title: "A note from the desk, at the end of 2026",
  description:
    "Christmas looks different in every home we write for. What the desk did all year was the same: read the filings, check the numbers, and put them where a buyer could find them.",
  credit: "Photos: Tomten Liljeblad / Pexels",
  slides: [
    {
      src: "/assets/img/seasonal/desk-slide-1.webp",
      alt: "Santa Claus at a desk in a warm room, reading letters with a magnifier, a red postbox behind him."
    },
    {
      src: "/assets/img/seasonal/desk-slide-2.webp",
      alt: "Navy card reading 2026 in three numbers: 70 reports filed, 91 client releases, 5 city hubs."
    },
    {
      src: "/assets/img/seasonal/desk-slide-3.webp",
      alt: "Cream card thanking readers for the year and wishing them a Merry Christmas from the NewsPRly desk."
    }
  ],
  signoff: "The NewsPRly desk, 25 December 2026.",
  body: [
    "Some people spend Christmas in a kitchen, arguing about how much ghee goes into the halwa. Some spend it on a site visit, because the sales office is open and the traffic is finally bearable. Some spend it on the phone with a bank, chasing a sanction letter that was promised in November. And some spend it in a flat they moved into this year, still unpacking, with the tree in the corner because the children insisted.",
    "We write for all of them. Through the year the desk has read RERA orders, launch prices, quarterly filings and the fine print on a payment plan, and put what we found where a buyer could reach it: what a project is registered as, what it costs after stamp duty, what the developer has actually delivered before. None of that is festive. All of it is the reason a family can make a decision without being afraid of it.",
    "Thank you for reading this year. Whatever your Christmas looks like, and whoever you spend it with, we hope the new year brings you a home you are glad to be in."
  ]
};

// The three approved season slides, as one strip. Used twice: on the desk note
// and, smaller, on the season page. The markup ships complete, so with scripts
// off it is a scrollable strip of three pictures rather than a broken carousel.
export function deskSlides(esc, { size = "note", heading = "" } = {}) {
  const slides = DESK_NOTE.slides
    .map(
      (s, i) => `        <figure class="np-slide">
          <img src="${esc(s.src)}" alt="${esc(s.alt)}" width="900" height="1125" loading="${i === 0 ? "eager" : "lazy"}" decoding="async">
        </figure>`
    )
    .join("\n");
  return `<div class="np-slides np-slides--${size}" data-slides>
  ${heading ? `<p class="np-slides-head">${esc(heading)}</p>` : ""}
  <div class="np-slides-track" data-slides-track tabindex="0" role="group" aria-label="Christmas 2026 slides">
${slides}
  </div>
  <div class="np-slides-bar">
    <button type="button" class="np-slides-btn" data-slides-prev aria-label="Previous picture">&larr;</button>
    <span class="np-slides-count" data-slides-count aria-live="polite">1 / ${DESK_NOTE.slides.length}</span>
    <button type="button" class="np-slides-btn" data-slides-next aria-label="Next picture">&rarr;</button>
  </div>
  <p class="np-slides-credit">${esc(DESK_NOTE.credit)}</p>
</div>`;
}
