"use client";

import dynamic from "next/dynamic";

/** The letters are drawn with paper.js, which only builds for the browser, so the page loads there; the space is kept meanwhile. */
const Engrave = dynamic(() => import("./Engrave"), { ssr: false, loading: () => <main role="status" className="grid min-h-[calc(100svh-4rem)] place-items-center text-muted-foreground">Engraving your note…</main> });
export default function EngraveLoader() { return <Engrave />; }
