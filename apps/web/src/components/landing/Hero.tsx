import type { CSSProperties } from "react";

interface HeroProps {
  onGetStarted?: () => void;
}

export function Hero({ onGetStarted }: HeroProps) {
  return (
    <section className="hero">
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
        <button type="button" className="l-btn l-btn--lg" onClick={onGetStarted}>
          Create a room
        </button>
        <span className="hero__note">Free. Friends only need a name to join.</span>
      </div>
    </section>
  );
}
