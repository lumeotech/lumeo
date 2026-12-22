"use client";

import dynamic from "next/dynamic";

/** The kits live in the browser's storage and the collab in the link's #, so the page draws it there; the space is kept meanwhile. */
const Collab = dynamic(() => import("./Collab"), { ssr: false, loading: () => <div role="status" className="grid min-h-[36rem] place-items-center text-muted-foreground">Reading both brands…</div> });
export default function CollabLoader() { return <Collab />; }
