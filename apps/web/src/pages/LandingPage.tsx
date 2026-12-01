import { useEffect, useRef, useState } from "react";

import { Closing } from "@/components/landing/Closing";
import { DepartureBoard } from "@/components/landing/DepartureBoard";
import { DissolvingChat } from "@/components/landing/DissolvingChat";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { InviteTicket } from "@/components/landing/InviteTicket";
import { Navbar } from "@/components/landing/Navbar";
import { PixelField } from "@/components/landing/PixelField";
import { Postcards } from "@/components/landing/Postcards";
import { ScrollCountdown } from "@/components/landing/ScrollCountdown";
import { readIdeas, TrySwitcher, type IdeaId } from "@/components/landing/TrySwitcher";
import "@/components/landing/landing.css";
import "@/components/landing/sections.css";

interface LandingPageProps {
  onOpenApp?: () => void;
  onGetStarted?: () => void;
}

export function LandingPage({ onOpenApp, onGetStarted }: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [ideas, setIdeas] = useState<Set<IdeaId>>(readIdeas);

  // Sections fade up once as they scroll into view. Runs again when the set of
  // sections changes, since new ones mount with the .reveal class.
  useEffect(() => {
    const els = rootRef.current?.querySelectorAll<HTMLElement>(".reveal:not(.is-in)");
    if (!els) return;

    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -80px 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ideas]);

  return (
    <div className="landing" ref={rootRef}>
      <PixelField />
      <Navbar onOpenApp={onOpenApp} onGetStarted={onGetStarted} />
      <main className="rails">
        <Hero
          onGetStarted={onGetStarted}
          nameInput={ideas.has("name")}
          aside={ideas.has("chat") ? <DissolvingChat /> : undefined}
        />
        {ideas.has("board") && <DepartureBoard />}
        {ideas.has("countdown") && <ScrollCountdown onGetStarted={onGetStarted} />}
        {ideas.has("ticket") && <InviteTicket />}
        {ideas.has("cards") && <Postcards />}
        <Closing onGetStarted={onGetStarted} />
      </main>
      <Footer onOpenApp={onOpenApp} />
      <TrySwitcher ideas={ideas} onChange={setIdeas} />
    </div>
  );
}
