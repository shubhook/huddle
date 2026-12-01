import { useEffect, useRef, useState } from "react";

import { PixelBurst, prefersReducedMotion } from "@/components/landing/pixelBurst";

// Idea 3. One room card stays pinned while the section scrolls past. The
// "Ends in" timer runs from 24 hours to zero with the scroll, messages arrive
// along the way, and at zero the card breaks into pixels.

const DAY = 24 * 60 * 60;
const END_AT = 0.86;

const MESSAGES = [
  { at: 0.06, who: "ravi", text: "who's got the ball?" },
  { at: 0.2, who: "you", text: "me. pitch 3 at 10", mine: true },
  { at: 0.34, who: "ana", text: "running 5 minutes late" },
  { at: 0.5, who: "maya", text: "great game. same time next week?" },
  { at: 0.66, who: "ravi", text: "new room next week then" },
];

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

interface ScrollCountdownProps {
  onGetStarted?: () => void;
}

export function ScrollCountdown({ onGetStarted }: ScrollCountdownProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(0);
  const ended = progress >= END_AT;
  const wasEnded = useRef(false);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      setProgress(Math.min(1, Math.max(0, -rect.top / Math.max(travel, 1))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Burst once, on the way down. Scrolling back up just brings the card back.
  useEffect(() => {
    if (ended && !wasEnded.current && canvasRef.current && cardRef.current && !prefersReducedMotion()) {
      const stage = canvasRef.current.getBoundingClientRect();
      const card = cardRef.current.getBoundingClientRect();
      new PixelBurst(canvasRef.current).burst({
        x: card.left - stage.left,
        y: card.top - stage.top,
        width: card.width,
        height: card.height,
      });
    }
    wasEnded.current = ended;
  }, [ended]);

  const remaining = DAY * (1 - Math.min(progress / END_AT, 1));

  return (
    <section className="section countdown" ref={sectionRef}>
      <div className="countdown__stage">
        <div className="countdown__copy">
          <h2>Every room runs out</h2>
          <p>Keep scrolling and watch this one end.</p>
        </div>
        <div className="countdown__slot">
          <div ref={cardRef} className={ended ? "room is-ended" : "room"} aria-hidden={ended}>
            <div className="room__head">
              <b>Saturday 5-a-side</b>
              <span className="room__ends">
                Ends in <span className="room__clock">{clock(remaining)}</span>
              </span>
            </div>
            <div className="room__feed">
              {MESSAGES.filter((m) => progress >= m.at).map((m) => (
                <p key={m.text} className={m.mine ? "room__msg room__msg--mine" : "room__msg"}>
                  <b>{m.who}</b>
                  {m.text}
                </p>
              ))}
            </div>
          </div>
          <div className={ended ? "countdown__after is-shown" : "countdown__after"} aria-hidden={!ended}>
            <p>Room deleted. Every message is gone.</p>
            <button type="button" className="l-btn l-btn--lg" onClick={onGetStarted} tabIndex={ended ? 0 : -1}>
              Create a room
            </button>
          </div>
          <canvas ref={canvasRef} className="countdown__burst" />
        </div>
      </div>
    </section>
  );
}
