import { useEffect, useState } from "react";

import { LogoMark } from "@/components/ui/LogoMark";

interface NavbarProps {
  onOpenApp?: () => void;
  onGetStarted?: () => void;
}

export function Navbar({ onOpenApp, onGetStarted }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={scrolled ? "nav is-scrolled" : "nav"}>
      <div className="nav__in">
        <a
          className="logo"
          href="#/"
          aria-label="Huddle home"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <LogoMark on="blue" />
          huddle
        </a>
        <div className="nav__end">
          <a
            className="l-link"
            href="#/app"
            onClick={(e) => {
              e.preventDefault();
              onOpenApp?.();
            }}
          >
            Sign in
          </a>
          <button type="button" className="l-btn l-btn--sm" onClick={onGetStarted}>
            Get started
          </button>
        </div>
      </div>
    </header>
  );
}
