"use client";

import dynamic from "next/dynamic";

/** The editor draws on a canvas (Konva), so it only runs in the browser. */
const DesignEditor = dynamic(() => import("./DesignEditor"), {
  ssr: false,
  loading: () => <div className="grid h-dvh place-items-center bg-background text-sm text-muted-foreground">Opening Lumeo Design…</div>,
});

export default function DesignLoader() {
  return <DesignEditor />;
}
