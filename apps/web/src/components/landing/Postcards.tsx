import { useRef } from "react";

// Idea 6. A row of occasions you can drag sideways, each with one line from
// that kind of group. No images yet; each card has room for one later.

const CARDS = [
  { title: "A trip", ends: "Deletes after 7 days", who: "maya", line: "flights are booked! we land friday at 10" },
  { title: "A surprise party", ends: "Deletes after 24 hours", who: "ravi", line: "she suspects nothing. keep it that way" },
  { title: "Match day", ends: "Deletes after 1 hour", who: "ana", line: "pitch 3, bring both bibs" },
  { title: "A group project", ends: "Deletes after 7 days", who: "theo", line: "i'll do the slides if someone does the intro" },
  { title: "A flat hunt", ends: "Stays until you delete it", who: "jo", line: "viewing at 6 on Ferry Road, who's free?" },
];

export function Postcards() {
  const rowRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);

  return (
    <section className="section cards-sec">
      <h2 className="reveal">Made for one plan at a time</h2>
      <div
        ref={rowRef}
        className="cards reveal"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || !rowRef.current) return;
          drag.current = { x: e.clientX, left: rowRef.current.scrollLeft };
          rowRef.current.setPointerCapture(e.pointerId);
          rowRef.current.dataset.dragging = "";
        }}
        onPointerMove={(e) => {
          if (!drag.current || !rowRef.current) return;
          rowRef.current.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
        }}
        onPointerUp={() => {
          drag.current = null;
          if (rowRef.current) delete rowRef.current.dataset.dragging;
        }}
      >
        {CARDS.map((card) => (
          <article key={card.title} className="card">
            <h3>{card.title}</h3>
            <p className="card__line">
              <b>{card.who}</b>
              {card.line}
            </p>
            <span className="card__ends">{card.ends}</span>
          </article>
        ))}
      </div>
    </section>
  );
}
