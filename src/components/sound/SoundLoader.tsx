"use client";

import dynamic from "next/dynamic";

/** The kits live in the browser's storage, so the page draws them there; the space is kept meanwhile. */
const BrandSound = dynamic(() => import("./BrandSound"), { ssr: false, loading: () => <div role="status" className="grid min-h-[36rem] place-items-center text-muted-foreground">Reading your kit…</div> });
export default function SoundLoader() { return <BrandSound />; }
