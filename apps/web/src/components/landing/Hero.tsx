import type { CSSProperties } from "react";

interface HeroProps {
  onGetStarted?: () => void;
}

export function Hero({ onGetStarted }: HeroProps) {
  return (
    <section className="hero">
      <h1 className="rise">
        Group chats
        <br />
        that{" "}
        <span className="mark">
          end
          <i />
          <i />
          <i />
          <i />
        </span>
      </h1>
      <p className="rise" style={{ "--d": "70ms" } as CSSProperties}>
        Share a link, talk, and end it when you&apos;re done. Every message goes
        with it.
      </p>
      <div className="hero__cta rise" style={{ "--d": "120ms" } as CSSProperties}>
        <button type="button" className="l-btn l-btn--lg" onClick={onGetStarted}>
          Start a chat
        </button>
        <span className="hero__note">Free. No app to download.</span>
      </div>
    </section>
  );
}
