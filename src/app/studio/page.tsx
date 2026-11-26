import type { Metadata } from "next";
import { SiteNav } from "@/components/Chrome";
import Studio from "@/components/Studio";

export const metadata: Metadata = {
  title: "Lumeo studio preview",
  description: "Developer preview of the Lumeo layout engine and compute layer. In development, not a live product.",
  robots: { index: false, follow: false },
};

export default function StudioPage() {
  return (
    <div className="docs">
      <SiteNav here="studio preview" links={[{ href: "/", label: "Site" }]} cta={{ href: "/docs", label: "Docs" }} />
      <main className="studio-main">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span className="tag tag-purple">In development · developer preview</span>
          <h1>Layout engine test bench</h1>
          <p className="lede">
            A working preview of the pipeline: parse, plan, generate, compose, check. Not the studio, not open to projects,
            and nothing here is final. Credits and $LUMEO are not wired in.
          </p>
        </div>
        <Studio />
      </main>
    </div>
  );
}
