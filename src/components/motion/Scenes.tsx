"use client";

import { Suspense, lazy } from "react";
import { useMounted } from "./useMounted";

/**
 * Client entry points for the animated scenes, safe to place in server components. Remotion is loaded only in the
 * browser, after the page is up; until then an empty box of the right size holds the space.
 */
const JobFlowPlayer = lazy(() => import("./ScenePlayers").then((m) => ({ default: m.JobFlowPlayer })));
const LoopPlayer = lazy(() => import("./ScenePlayers").then((m) => ({ default: m.LoopPlayer })));

function Hold({ ratio, className }: { ratio: string; className?: string }) {
  return <div aria-hidden="true" className={className} style={{ aspectRatio: ratio }} />;
}

export function JobFlow({ className }: { className?: string }) {
  const mounted = useMounted();
  const hold = <Hold ratio="1600 / 440" className={className} />;
  return mounted ? <Suspense fallback={hold}><JobFlowPlayer className={className} /></Suspense> : hold;
}

export function Flywheel({ className }: { className?: string }) {
  const mounted = useMounted();
  const hold = <Hold ratio="1 / 1" className={className} />;
  return mounted ? <Suspense fallback={hold}><LoopPlayer className={className} /></Suspense> : hold;
}
