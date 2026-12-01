import { useEffect, useRef, useState } from "react";

import { prefersReducedMotion } from "@/components/landing/pixelBurst";

// Idea 2. A split-flap board of example rooms. Every few seconds one row
// changes, and each changed letter flips through a few random letters
// before it lands.

const ROOMS = [
  ["Lisbon trip", "6 friends", "2d 14h"],
  ["Saturday 5-a-side", "11 players", "5h 20m"],
  ["Maya's surprise party", "14 guests", "Fri 8pm"],
  ["Flat hunt, Leith", "3 flatmates", "6d 02h"],
  ["Physics group project", "4 classmates", "6d 21h"],
  ["Wedding playlist", "9 cousins", "1d 03h"],
  ["Book club, chapter 9", "7 readers", "41m"],
  ["Ski weekend", "8 friends", "4d 11h"],
  ["Moving day", "5 helpers", "12h 30m"],
] as const;

const WIDTHS = [22, 12, 7];
const SHOWN = 5;
const FLAP = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function FlapText({ text, width }: { text: string; width: number }) {
  const target = text.padEnd(width).slice(0, width);
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    if (current.current === target) return;
    if (prefersReducedMotion()) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    current.current = target;
    let step = 0;
    const timer = window.setInterval(() => {
      step++;
      let next = "";
      let done = true;
      for (let i = 0; i < width; i++) {
        // Later letters keep flipping a little longer, so the change sweeps right.
        const settle = 4 + Math.floor(i / 3);
        if (from[i] === target[i] || step >= settle) {
          next += target[i];
        } else {
          next += target[i] === " " && step >= settle - 1 ? " " : FLAP[(Math.random() * FLAP.length) | 0];
          done = false;
        }
      }
      setShown(next);
      if (done) window.clearInterval(timer);
    }, 55);
    return () => window.clearInterval(timer);
  }, [target, width]);

  return (
    <span className="flap" aria-hidden>
      {[...shown].map((ch, i) => (
        <span key={i} className="flap__c">
          {ch}
        </span>
      ))}
    </span>
  );
}

export function DepartureBoard() {
  const [rows, setRows] = useState<number[]>(() => Array.from({ length: SHOWN }, (_, i) => i));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setRows((current) => {
        const unused = ROOMS.map((_, i) => i).filter((i) => !current.includes(i));
        const slot = (Math.random() * current.length) | 0;
        const pick = unused[(Math.random() * unused.length) | 0]!;
        return current.map((room, i) => (i === slot ? pick : room));
      });
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section className="section board-sec">
      <h2 className="reveal">One room per plan</h2>
      <p className="board-sec__sub reveal">Some examples. Each one deletes itself when its time runs out.</p>
      <div className="board reveal" role="table" aria-label="Example rooms">
        <div className="board__head" role="row">
          <span role="columnheader">Room</span>
          <span role="columnheader">Who</span>
          <span role="columnheader">Ends in</span>
        </div>
        {rows.map((room, slot) => {
          const [name, who, ends] = ROOMS[room]!;
          return (
            <div key={slot} className="board__row" role="row" aria-label={`${name}, ${who}, ends in ${ends}`}>
              {[name, who, ends].map((text, col) => (
                <span key={col} role="cell" className={`board__cell board__cell--${col}`}>
                  <FlapText text={text} width={WIDTHS[col]!} />
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
