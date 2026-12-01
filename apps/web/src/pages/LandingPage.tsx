import { useEffect, useRef } from "react";

import { Closing } from "@/components/landing/Closing";
import { Footer } from "@/components/landing/Footer";
import { Hero } from "@/components/landing/Hero";
import { Navbar } from "@/components/landing/Navbar";
import { PixelField } from "@/components/landing/PixelField";
import "@/components/landing/landing.css";

interface LandingPageProps {
  onOpenApp?: () => void;
  onGetStarted?: () => void;
}

export function LandingPage({ onOpenApp, onGetStarted }: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  // Sections fade up once as they scroll into view. Stagger inside a group
  // comes from a --d custom property set in markup, not from DOM order.
  useEffect(() => {
    const els = rootRef.current?.querySelectorAll<HTMLElement>(".reveal");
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
  }, []);

  return (
    <div className="landing" ref={rootRef}>
      <PixelField />
      <Navbar onOpenApp={onOpenApp} onGetStarted={onGetStarted} />
      <main className="rails">
        <Hero onGetStarted={onGetStarted} />

        <Closing onGetStarted={onGetStarted} />
      </main>
      <Footer onOpenApp={onOpenApp} />
    </div>
  );
}
