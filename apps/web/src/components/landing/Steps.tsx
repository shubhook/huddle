import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Icon } from "@/components/ui/Icon";

const EXPIRY = [
  { id: "1h", label: "1h", line: "Ends in 1 hour" },
  { id: "24h", label: "24h", line: "Ends in 24 hours" },
  { id: "7d", label: "7d", line: "Ends in 7 days" },
  { id: "never", label: "Never", line: "Ends when you say" },
] as const;

function ExpiryPicker() {
  const [index, setIndex] = useState(1);
  const current = EXPIRY[index]!;

  return (
    <div className="vis vis--expiry">
      <div className="vis__line">
        <span className="vis__url">Lisbon trip</span>
        <span key={current.id} className="swap">
          {current.line}
        </span>
      </div>
      <div className="seg" role="radiogroup" aria-label="Ends after">
        <span className="seg__thumb" style={{ "--i": index } as CSSProperties} aria-hidden />
        {EXPIRY.map((option, i) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={i === index}
            className="seg__opt"
            onClick={() => setIndex(i)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function GuestJoin() {
  const [name, setName] = useState("Sam");
  const [joined, setJoined] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <form
      className="vis vis--join"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setJoined(true);
        timer.current = window.setTimeout(() => setJoined(false), 2400);
      }}
    >
      {joined ? (
        <p key="joined" className="joined swap">
          <Icon name="check" />
          {name.trim()} joined Lisbon trip
        </p>
      ) : (
        <div key="form" className="join">
          <input
            aria-label="Your name"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="l-btn l-btn--sm">
            Join
          </button>
        </div>
      )}
    </form>
  );
}

const HOLD_MS = 1400;

function HoldToEnd() {
  const [state, setState] = useState<"idle" | "holding" | "ended">("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const start = () => {
    if (state !== "idle") return;
    setState("holding");
    timer.current = window.setTimeout(() => {
      setState("ended");
      timer.current = window.setTimeout(() => setState("idle"), 2400);
    }, HOLD_MS);
  };

  const cancel = () => {
    if (state !== "holding") return;
    window.clearTimeout(timer.current);
    setState("idle");
  };

  return (
    <div className="vis vis--end">
      <button
        type="button"
        className="hold"
        data-state={state}
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") cancel();
        }}
      >
        {state === "ended" ? (
          <span key="ended" className="swap">
            Ended. Nothing kept.
          </span>
        ) : (
          <>
            <span>Hold to end huddle</span>
            <span className="hold__fill" aria-hidden>
              Hold to end huddle
            </span>
          </>
        )}
      </button>
    </div>
  );
}

const STEPS = [
  {
    title: "Start a chat",
    body: "Pick when it ends, or keep it open.",
    visual: <ExpiryPicker />,
  },
  {
    title: "Share the link",
    body: "Friends join with just a name.",
    visual: <GuestJoin />,
  },
  {
    title: "End it",
    body: "Every message is deleted, for everyone.",
    visual: <HoldToEnd />,
  },
];

export function Steps() {
  return (
    <section className="section" id="how">
      <h2 className="reveal">Three steps</h2>
      <ol className="steps">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className="reveal"
            style={{ "--d": `${[0, 60, 100][i]}ms` } as CSSProperties}
          >
            <span className="steps__n">{String(i + 1).padStart(2, "0")}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
            {step.visual}
          </li>
        ))}
      </ol>
    </section>
  );
}
