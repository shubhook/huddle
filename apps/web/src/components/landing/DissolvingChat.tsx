import { useEffect, useRef, useState } from "react";

import { PixelBurst, prefersReducedMotion } from "@/components/landing/pixelBurst";

// Idea 1. A short group chat in the hero. Every few seconds the oldest
// message breaks into pixels and a new one arrives at the bottom.

const LINES = [
  { who: "maya", text: "flights are booked! we land friday at 10" },
  { who: "ravi", text: "who's bringing the speaker?" },
  { who: "ana", text: "rooftop place is free on saturday" },
  { who: "you", text: "i'll book dinner for 8", mine: true },
  { who: "maya", text: "see you all at the airport" },
  { who: "ravi", text: "sunscreen. don't forget it this time" },
  { who: "ana", text: "taxi from the hotel at 7?" },
  { who: "you", text: "done. sending the address now", mine: true },
];

const VISIBLE = 4;
const ROW = 64;
const EVERY = 2800;

interface Item {
  id: number;
  line: number;
}

export function DissolvingChat() {
  const [items, setItems] = useState<Item[]>(() =>
    Array.from({ length: VISIBLE }, (_, i) => ({ id: i, line: i })),
  );
  const [going, setGoing] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nextId = useRef(VISIBLE);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    if (prefersReducedMotion() || !canvasRef.current) return;
    const burst = new PixelBurst(canvasRef.current);
    let timeout = 0;

    const interval = window.setInterval(() => {
      if (document.hidden) return;
      const box = boxRef.current;
      const first = box?.querySelector<HTMLElement>("[data-slot='0'] .bubble");
      if (box && first && canvasRef.current) {
        // The canvas overhangs the box so pixels can drift past its edges.
        const outer = canvasRef.current.getBoundingClientRect();
        const rect = first.getBoundingClientRect();
        burst.burst({
          x: rect.left - outer.left,
          y: rect.top - outer.top,
          width: rect.width,
          height: rect.height,
        });
      }
      setGoing(itemsRef.current[0]?.id ?? null);
      timeout = window.setTimeout(() => {
        setGoing(null);
        setItems((current) => {
          const last = current[current.length - 1]?.line ?? 0;
          return [...current.slice(1), { id: nextId.current++, line: (last + 1) % LINES.length }];
        });
      }, 420);
    }, EVERY);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
      burst.stop();
    };
  }, []);

  return (
    <div className="dchat" ref={boxRef} style={{ height: VISIBLE * ROW }} aria-hidden>
      {items.map((item, slot) => {
        const line = LINES[item.line]!;
        return (
          <div
            key={item.id}
            data-slot={slot}
            className={line.mine ? "dchat__row dchat__row--mine" : "dchat__row"}
            style={{ transform: `translateY(${slot * ROW}px)` }}
          >
            <div className={item.id === going ? "bubble is-going" : "bubble"}>
              <b>{line.who}</b>
              <span>{line.text}</span>
            </div>
          </div>
        );
      })}
      <canvas ref={canvasRef} className="dchat__burst" />
    </div>
  );
}
