"use client";

import dynamic from "next/dynamic";

/** The kits live in the browser's storage and a shared morph in the link's #, so the page draws it there; the space is kept meanwhile. */
const Morph = dynamic(() => import("./Morph"), { ssr: false, loading: () => <div role="status" className="grid min-h-[36rem] place-items-center text-muted-foreground">Tracing both logos…</div> });
export default function MorphLoader() { return <Morph />; }
