import { motion } from "motion/react";
import type { MouseEvent } from "react";

import { LogoMark } from "@/components/ui/LogoMark";
import { EASE_IN_OUT } from "@/lib/motion";

interface BrandLinkProps {
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * The Huddle logo and wordmark. The landing nav and the account screens
 * both render it with the same layoutId, so moving between them slides
 * the logo from one position to the other instead of jumping.
 */
export function BrandLink({ onClick }: BrandLinkProps) {
  return (
    <motion.a
      layoutId="huddle-brand"
      transition={{ layout: { duration: 0.5, ease: EASE_IN_OUT } }}
      className="logo"
      href="#/"
      aria-label="Huddle home"
      onClick={onClick}
    >
      <LogoMark on="blue" />
      huddle
    </motion.a>
  );
}
