import type { Metadata } from "next";
import Show from "@/components/stage/Show";

export const metadata: Metadata = { title: "Stage · Lumeo", robots: { index: false } };

/** The browser source: 1920 × 1080, nothing around it. What it shows is in the link (see src/lib/stage.ts). */
export default function StageShowPage() {
  return <main><Show /></main>;
}
