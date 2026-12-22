"use client";

import dynamic from "next/dynamic";

/** The designs live in the browser's storage, so the page reads them there; the space is kept meanwhile. */
const Rebrand = dynamic(() => import("./Rebrand"), { ssr: false, loading: () => <div role="status" className="grid min-h-[30rem] place-items-center text-muted-foreground">Reading your designs…</div> });
export default function RebrandLoader() { return <Rebrand />; }
