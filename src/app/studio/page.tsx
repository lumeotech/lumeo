import type { Metadata } from "next";
import Link from "next/link";
import Studio from "@/components/Studio";

export const metadata: Metadata = {
  title: "Lumeo studio preview",
  description: "Developer preview of the Lumeo layout engine and compute layer. In development, not a live product.",
  robots: { index: false, follow: false },
};

export default function StudioPage() {
  return (
    <div className="docs">
      <header className="docs-header">
        <div className="bar">
          <Link href="/" className="docs-brand">
            <img src="/lumeo-icon.svg" alt="" width={26} height={26} />
            lumeo <span className="mono">/ studio preview</span>
          </Link>
          <Link href="/docs" className="docs-back">Docs</Link>
        </div>
      </header>
      <main style={{ maxWidth: 1160, margin: "0 auto", padding: "40px 24px 88px", display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="badge">In development · developer preview</span>
          <h1 style={{ margin: 0, fontFamily: "var(--display)", fontWeight: 800, fontSize: "clamp(32px, 4.6vw, 48px)", lineHeight: 1.05, letterSpacing: "-0.03em" }}>
            Layout engine test bench
          </h1>
          <p className="lede" style={{ maxWidth: 40 + "em" }}>
            A working preview of the pipeline: parse, plan, generate, compose, check. Not the studio, not open to projects,
            and nothing here is final. Credits and $LUMEO are not wired in.
          </p>
        </div>
        <Studio />
      </main>
    </div>
  );
}
