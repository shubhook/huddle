import { motion } from "motion/react";
import type { ReactNode } from "react";

import { PixelField } from "@/components/landing/PixelField";
import { BrandLink } from "@/components/ui/BrandLink";
import { Icon, type IconName } from "@/components/ui/Icon";
import { startGithubLogin } from "@/lib/api";
import { PRESS, PRESS_TRANSITION, RISE_UI } from "@/lib/motion";
import "@/components/account/account.css";
import "@/components/account/room-entry.css";

interface AccountLayoutProps {
  title: string;
  lede: ReactNode;
  children: ReactNode;
  roomIcon?: IconName;
}

/**
 * The frame for sign-in, sign-up and setup screens: the landing's blue page
 * and pixel field, with the form on a white card shaped like a chat bubble.
 */
export function AccountLayout({ title, lede, children, roomIcon }: AccountLayoutProps) {
  const heading = (
    <>
      <h1>{title}</h1>
      <p className="lede">{lede}</p>
    </>
  );

  return (
    <div className="flow">
      <PixelField />
      <header className="flow__top">
        <BrandLink />
      </header>
      <motion.section className={roomIcon ? "sheet room-entry" : "sheet"} {...RISE_UI}>
        {roomIcon ? (
          <header className="room-entry__header">
            <span className="room-entry__stamp"><Icon name={roomIcon} /></span>
            {heading}
          </header>
        ) : heading}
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
