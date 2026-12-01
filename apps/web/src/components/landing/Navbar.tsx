import { motion } from "motion/react";
import { useEffect, useState } from "react";

import { BrandLink } from "@/components/ui/BrandLink";

interface NavbarProps {
  onOpenApp?: () => void;
}

export function Navbar({ onOpenApp }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <motion.header
      className="nav"
      initial={false}
      animate={{
        backgroundColor: scrolled ? "#1435e2" : "rgba(20, 53, 226, 0)",
        borderBottomColor: scrolled ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0)",
      }}
      transition={{ duration: 0.2, ease: "easeOut" }}
    >
      <div className="nav__in">
        <BrandLink
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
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
        </div>
      </div>
    </motion.header>
  );
}
