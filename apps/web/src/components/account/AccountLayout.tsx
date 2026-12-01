import type { ReactNode } from "react";

import { PixelField } from "@/components/landing/PixelField";
import { LogoMark } from "@/components/ui/LogoMark";
import { Icon } from "@/components/ui/Icon";
import { startGithubLogin } from "@/lib/api";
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
        <a className="logo" href="#/" aria-label="Huddle home">
          <LogoMark on="blue" />
          huddle
        </a>
      </header>
      <section className="sheet">
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
        {children}
      </section>
    </div>
  );
}

export function GithubButton() {
  return (
    <>
      <button type="button" className="gh" onClick={() => startGithubLogin()}>
        <Icon name="github" />
        Continue with GitHub
      </button>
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
