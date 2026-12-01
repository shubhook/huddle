import { motion } from "motion/react";
import type { ReactNode } from "react";

import { PixelField } from "@/components/landing/PixelField";
import { BrandLink } from "@/components/ui/BrandLink";
import { Icon } from "@/components/ui/Icon";
import { startGithubLogin } from "@/lib/api";
import { PRESS, PRESS_TRANSITION, rise } from "@/lib/motion";
import "@/components/account/account.css";

interface AccountLayoutProps {
  title: string;
  lede: ReactNode;
  children: ReactNode;
}

/**
 * The frame for sign-in, sign-up and setup screens: the landing's blue page
 * and pixel field, with the form on a white card shaped like a chat bubble.
 */
export function AccountLayout({ title, lede, children }: AccountLayoutProps) {
  return (
    <div className="flow">
      <PixelField />
      <header className="flow__top">
        <BrandLink />
      </header>
      <motion.section className="sheet" {...rise(0.08)}>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
        {children}
      </motion.section>
    </div>
  );
}

export function GithubButton() {
  return (
    <>
      <motion.button
        type="button"
        className="gh"
        whileTap={PRESS}
        transition={PRESS_TRANSITION}
        onClick={() => startGithubLogin()}
      >
        <Icon name="github" />
        Continue with GitHub
      </motion.button>
      <div className="or">or</div>
    </>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="error" role="alert">
      {message}
    </p>
  );
}
