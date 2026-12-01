import { useEffect, useState } from "react";

export type AppRoute =
  | "/"
  | "/signin"
  | "/signup"
  | "/join"
  | "/app"
  | "/ended"
  | "/workspace/create";

const ROUTES: AppRoute[] = [
  "/",
  "/signin",
  "/signup",
  "/join",
  "/app",
  "/ended",
  "/workspace/create",
];

function normalizeHash(hash: string): AppRoute {
  const path = hash.replace(/^#/, "") || "/";
  if (path === "/join" || path.startsWith("/join/")) return "/join";
  if (path.startsWith("/app/")) return "/app";
  // The server sends GitHub failures to #/signin/<code>.
  if (path.startsWith("/signin/")) return "/signin";
  return ROUTES.includes(path as AppRoute) ? (path as AppRoute) : "/";
}

export function inviteCodeFromHash(hash = window.location.hash): string {
  const path = hash.replace(/^#/, "") || "/";
  if (!path.startsWith("/join/")) return "";
  return decodeURIComponent(path.slice("/join/".length));
}

/** Workspace id from `#/app/<id>`, or "" when the hash has none. */
export function workspaceIdFromHash(hash = window.location.hash): string {
  const path = hash.replace(/^#/, "");
  if (!path.startsWith("/app/")) return "";
  const id = path.slice("/app/".length).split("/")[0] ?? "";
  return decodeURIComponent(id);
}

/** Failure code from `#/signin/<code>`, or "" when the hash has none. */
export function authNoticeFromHash(hash = window.location.hash): string {
  const path = hash.replace(/^#/, "");
  if (!path.startsWith("/signin/")) return "";
  return decodeURIComponent(path.slice("/signin/".length).split("/")[0] ?? "");
}

interface NavigateOptions {
  /** Only used with "/app": produces `#/app/<workspaceId>`. */
  workspaceId?: string;
  /** Swap the current history entry so Back does not return to the redirect. */
  replace?: boolean;
}

export function navigateTo(route: AppRoute, options: NavigateOptions = {}) {
  if (typeof window === "undefined") return;
  const hash =
    route === "/app" && options.workspaceId
      ? `/app/${encodeURIComponent(options.workspaceId)}`
      : route;

  if (options.replace) {
    const url = `${window.location.pathname}${window.location.search}#${hash}`;
    window.history.replaceState(null, "", url);
    // replaceState does not fire hashchange, so notify the hooks ourselves.
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    return;
  }
  window.location.hash = hash;
}

export function useHashWorkspaceId(): string {
  const [workspaceId, setWorkspaceId] = useState(() =>
    typeof window === "undefined" ? "" : workspaceIdFromHash(),
  );

  useEffect(() => {
    const handleHashChange = () => setWorkspaceId(workspaceIdFromHash());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  return workspaceId;
}

export function useHashAuthNotice(): string {
  const [notice, setNotice] = useState(() =>
    typeof window === "undefined" ? "" : authNoticeFromHash(),
  );

  useEffect(() => {
    const handleHashChange = () => setNotice(authNoticeFromHash());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  return notice;
}

export function useHashRoute(): AppRoute {
  // Keep the whole hash so moving between invite codes also refreshes the page.
  const [hash, setHash] = useState(() =>
    typeof window === "undefined" ? "" : window.location.hash,
  );

  useEffect(() => {
    const handleHashChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  return normalizeHash(hash);
}
