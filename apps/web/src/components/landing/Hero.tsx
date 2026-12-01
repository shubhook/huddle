import { useState, type CSSProperties, type ReactNode } from "react";

import { savePendingRoomName } from "@/lib/pendingRoom";

interface HeroProps {
  onGetStarted?: () => void;
  /** Idea 4: ask for the room name right here instead of a plain button. */
  nameInput?: boolean;
  /** Something to show beside the text, which turns the hero into a split. */
  aside?: ReactNode;
}

function RoomNameForm({ onGetStarted }: { onGetStarted?: () => void }) {
  const [name, setName] = useState("");
  return (
    <form
      className="namer"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) savePendingRoomName(name.trim());
        onGetStarted?.();
      }}
    >
      <input
        aria-label="Name your room"
        placeholder="Name your room, like Lisbon trip"
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="l-btn l-btn--lg">
        Create a room
      </button>
    </form>
  );
}

export function Hero({ onGetStarted, nameInput, aside }: HeroProps) {
  return (
    <section className={aside ? "hero hero--split" : "hero"}>
      <div className="hero__text">
        <h1 className="rise">
          <span className="mark">
            Temporary
            <i />
            <i />
            <i />
            <i />
          </span>
          <br />
          chat rooms
        </h1>
        <p className="rise" style={{ "--d": "70ms" } as CSSProperties}>
          Create a room and share the link. When you&apos;re done, delete it and
          every message is gone.
        </p>
        <div className="hero__cta rise" style={{ "--d": "120ms" } as CSSProperties}>
          {nameInput ? (
            <RoomNameForm onGetStarted={onGetStarted} />
          ) : (
            <button type="button" className="l-btn l-btn--lg" onClick={onGetStarted}>
              Create a room
            </button>
          )}
          <span className="hero__note">Free. Friends only need a name to join.</span>
        </div>
      </div>
      {aside && (
        <div className="hero__aside rise" style={{ "--d": "180ms" } as CSSProperties}>
          {aside}
        </div>
      )}
    </section>
  );
}
