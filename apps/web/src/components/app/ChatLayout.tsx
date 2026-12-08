import { useEffect, type ReactNode } from "react";

import type { Theme } from "@/components/app/useTheme";
import "@/components/app/app.css";

/** --panel in app.css, per theme. */
const PANEL_COLOR: Record<Theme, string> = { dark: "#101423", light: "#ffffff" };

interface ChatLayoutProps {
  theme: Theme;
  /** Landing demo: no workspace rail, sized by its frame instead of the viewport. */
  embed?: boolean;
  /** Narrow screens: channels are shown over the conversation. */
  drawerOpen?: boolean;
  onCloseDrawer?: () => void;
  rail?: ReactNode;
  sidebar: ReactNode;
  /** Right-hand channel details panel. Shown over the conversation on narrower screens. */
  details?: ReactNode;
  children: ReactNode;
  /** Dialogs, rendered over the whole app. */
  overlay?: ReactNode;
}

export function ChatLayout({
  theme,
  embed = false,
  drawerOpen = false,
  onCloseDrawer,
  rail,
  sidebar,
  details,
  children,
  overlay,
}: ChatLayoutProps) {
  // The status bar and browser chrome match the app's own theme while it is open,
  // then go back to the page's colour.
  useEffect(() => {
    if (embed) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    const previous = meta.content;
    meta.content = PANEL_COLOR[theme];
    return () => {
      meta.content = previous;
    };
  }, [embed, theme]);

  return (
    <div className={embed ? "app-frame app-frame--embed" : "app-frame"}>
      <div
        className="app"
        data-theme={theme}
        data-embed={embed ? "" : undefined}
        data-drawer={drawerOpen ? "" : undefined}
        data-details={details ? "" : undefined}
      >
        {rail}
        {sidebar}
        <main className="main">{children}</main>
        {details}
        <div className="scrim" onClick={onCloseDrawer} aria-hidden />
        {overlay}
      </div>
    </div>
  );
}
