import type { Metadata } from "next";
import Link from "next/link";
import { LuBookOpen, LuCpu, LuHouse, LuReceipt, LuSparkles } from "react-icons/lu";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import { shortHash } from "@/lib/receipt";
import { networkStatus } from "@/server/compute/network";

export const metadata: Metadata = {
  title: "Compute status · Lumeo",
  description: "Where Lumeo's backgrounds render: the image models on the GPU network, how many nodes run them now, and every background Lumeo rendered there, with its receipt.",
};
// Read per request (one small query and one model list), so the build never calls the network or the database.
export const dynamic = "force-dynamic";

const when = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "");

function Stat({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
      <p className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">{k}</p>
      <p className="mt-2 font-heading text-3xl font-extrabold tracking-tight tabular-nums">{v}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

export default async function ComputePage() {
  const s = await networkStatus(10);
  const live = s.mode === "live";
  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[480px] bg-hero-glow" />
      <SiteHeader here="compute" links={[{ href: "/", label: "Home", icon: LuHouse }, { href: "/docs", label: "Docs", icon: LuBookOpen }]} cta={{ href: "/studio", label: "Open Studio", icon: LuSparkles }} />
      <main className="mx-auto max-w-5xl space-y-10 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className={live ? "flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase" : "flex items-center gap-2 font-mono text-xs tracking-wider text-amber-300 uppercase"}>
            <LuCpu aria-hidden="true" className="size-3.5" />{live ? "Live · GPU nodes first" : "Not connected yet"}
          </p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">Compute status</h1>
          <p className="text-lg text-muted-foreground">
            {live
              ? "Studio backgrounds render on a network of GPU nodes. Each one is verified by the network, then Lumeo stores the SHA-256 of the output, so anyone can check the image against its receipt."
              : "GPU nodes are not connected to Lumeo yet, so no background has rendered there. Until they are, Studio draws backgrounds in your browser."}
          </p>
          {s.fallback !== "none" && <p className="text-sm text-muted-foreground">Fallback: when GPU nodes cannot take a job, Workers AI renders it. Those backgrounds are labelled as Workers AI and get no GPU-node receipt.</p>}
        </div>

        <section aria-label="Network now" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat k="Nodes online" v={s.nodesOnline === null ? "–" : String(s.nodesOnline)} note="most nodes on one image model" />
          <Stat k="Image models" v={s.models ? String(s.models.length) : "–"} />
          <Stat k="Rendered by Lumeo" v={s.lumeo ? String(s.lumeo.jobsRendered) : "–"} note="verified backgrounds" />
          <Stat k="Median time" v={s.lumeo?.medianSeconds == null ? "–" : `${s.lumeo.medianSeconds} s`} note="filed to verified, last 200" />
        </section>

        {s.models && s.models.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-heading text-2xl font-extrabold tracking-tight">Models available</h2>
            <ul className="divide-y divide-white/10 rounded-2xl ring-1 ring-white/10">
              {s.models.map((m) => (
                <li key={m.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <span className="font-mono">{m.id}</span>
                  <span className="text-muted-foreground tabular-nums">{m.nodesOnline} {m.nodesOnline === 1 ? "node" : "nodes"} online</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="font-heading text-2xl font-extrabold tracking-tight">Latest receipts</h2>
          {s.lumeo?.recent.length ? (
            <ul className="divide-y divide-white/10 rounded-2xl ring-1 ring-white/10">
              {s.lumeo.recent.map((r) => (
                <li key={r.id}>
                  <Link href={r.receipt} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm transition hover:bg-white/[0.04] focus-visible:bg-white/[0.06] focus-visible:outline-none">
                    <LuReceipt aria-hidden="true" className="size-4 shrink-0 text-emerald-300" />
                    <span className="font-mono">{shortHash(r.id)}</span>
                    <span className="text-muted-foreground">{r.model} · {r.width} × {r.height}</span>
                    <span className="font-mono text-xs text-muted-foreground">sha256 {shortHash(r.outputSha256 ?? "")}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{when(r.verifiedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No verified background yet.</p>
          )}
        </section>

        <p className="text-xs text-muted-foreground">Read only. The same numbers as JSON: <a className="font-mono underline underline-offset-2 hover:text-foreground" href="/api/compute/status">/api/compute/status</a></p>
      </main>
      <SiteFooter />
    </div>
  );
}
