import { LogoMark } from "@/components/ui/LogoMark";

interface FooterProps {
  onOpenApp?: () => void;
}

export function Footer({ onOpenApp }: FooterProps) {
  return (
    <footer className="foot">
      <div className="foot__in">
        <span className="logo">
          <LogoMark on="blue" />
          huddle
        </span>
        <nav className="foot__links">
          <a
            href="#/app"
            onClick={(e) => {
              e.preventDefault();
              onOpenApp?.();
            }}
          >
            Sign in
          </a>
          <a href="https://github.com/shubhook/huddle" target="_blank" rel="noreferrer">
            GitHub
          </a>
          <span>© 2026</span>
        </nav>
      </div>
    </footer>
  );
}
