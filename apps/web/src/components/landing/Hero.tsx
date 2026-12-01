import { useState, type CSSProperties } from "react";

import { PixelBubble } from "@/components/landing/PixelBubble";
import { savePendingRoomName } from "@/lib/pendingRoom";

interface HeroProps {
  onGetStarted?: () => void;
}

/** The white note on the bubble is the real form: name the room, create it. */
function RoomNote({ onGetStarted }: HeroProps) {
  const [name, setName] = useState("");
  return (
    <form
      className="note"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) savePendingRoomName(name.trim());
        onGetStarted?.();
      }}
    >
      <label htmlFor="room-name">Name your room</label>
      <div className="note__row">
        <input
          id="room-name"
          value={name}
          maxLength={80}
          placeholder="Saturday football"
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="note__go">
          Create
          <svg viewBox="0 0 16 16" aria-hidden>
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </button>
      </div>
    </form>
  );
}

export function Hero({ onGetStarted }: HeroProps) {
  return (
    <section className="hero">
      <h1 className="hero__title rise">
        A group chat with an end date
      </h1>
      <div className="hero__art rise" style={{ "--d": "80ms" } as CSSProperties}>
        <PixelBubble />
        <RoomNote onGetStarted={onGetStarted} />
      </div>
      <div className="hero__facts rise" style={{ "--d": "140ms" } as CSSProperties}>
        <p>
          Share a link. Friends join with a name, no account. The room deletes
          itself after 1 hour, 24 hours or 7 days, and takes every message
          with it.
        </p>
        <span>Free. Runs in the browser.</span>
      </div>
    </section>
  );
}
