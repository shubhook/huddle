/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { MotionConfig } from "motion/react";
import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

/** Dev-only fixture lab. The production build defines NODE_ENV, so this branch is dropped. */
const BreakUiLab =
  process.env.NODE_ENV !== "production"
    ? lazy(() => import("./dev/BreakUiLab").then((module) => ({ default: module.BreakUiLab })))
    : null;

const isLabHash = () => window.location.hash.startsWith("#/dev/break-ui");

function Root() {
  const [lab, setLab] = useState(isLabHash);
  useEffect(() => {
    const onHash = () => setLab(isLabHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (BreakUiLab && lab) {
    return (
      <Suspense fallback={null}>
        <BreakUiLab />
      </Suspense>
    );
  }
  return <App />;
}

const elem = document.getElementById("root")!;
const app = (
  <StrictMode>
    {/* Motion animations follow the system "reduce motion" setting. */}
    <MotionConfig reducedMotion="user">
      <Root />
    </MotionConfig>
  </StrictMode>
);

// https://bun.com/docs/bundler/hot-reloading#import-meta-hot-data
(import.meta.hot.data.root ??= createRoot(elem)).render(app);
