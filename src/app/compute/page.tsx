import type { Metadata } from "next";
import { LuCpu, LuLoaderCircle, LuReceipt } from "react-icons/lu";
import RefreshEvery from "@/components/RefreshEvery";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/Chrome";
import { shortHash } from "@/lib/receipt";
import { networkStatus } from "@/server/compute/network";

export const metadata: Metadata = {
  title: "GPU nodes at work · Lumeo",
  description: "What GPU nodes are drawing for Lumeo right now, the pictures they just finished with their receipts, and how many nodes are online.",
};
// Read per request (one small query and one model list), so the build never calls the network or the database.
export const dynamic = "force-dynamic";

const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 1 ? "just now" : `${m} min ago`; };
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
      <SiteHeader here="compute" />
      <main className="mx-auto max-w-5xl space-y-10 px-4 pt-12 pb-20 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className={live ? "flex items-center gap-2 font-mono text-xs tracking-wider text-emerald-300 uppercase" : "flex items-center gap-2 font-mono text-xs tracking-wider text-amber-300 uppercase"}>
            <LuCpu aria-hidden="true" className="size-3.5" />{live ? "Live · GPU nodes first" : "Not connected yet"}
          </p>
          <h1 className="font-heading text-4xl leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-6xl">GPU nodes at work</h1>
          <p className="text-lg text-muted-foreground">
            {live
              ? "Studio backgrounds, and the scenes and wallpapers Telegram groups ask for when no holder's browser is free, are drawn on GPU nodes. The network verifies each picture, then Lumeo keeps the SHA-256 of the file, so anyone can check it against its receipt. This page reads itself again every 20 seconds."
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

        <section aria-labelledby="now" className="space-y-3">
          <h2 id="now" className="font-heading text-2xl font-extrabold tracking-tight">Drawing now</h2>
          {s.lumeo?.active.length ? (
            <ul className="divide-y divide-white/10 rounded-2xl ring-1 ring-white/10">
              {s.lumeo.active.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                  <LuLoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin text-amber-300 motion-reduce:animate-none" />
                  <span>{r.askedBy}</span>
                  <span className="text-muted-foreground">{r.model} · {r.width} × {r.height} · {r.status}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{ago(r.filedAt)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nothing on a GPU node right now.</p>}
        </section>

        <section aria-labelledby="drawn" className="space-y-3">
          <h2 id="drawn" className="font-heading text-2xl font-extrabold tracking-tight">Just drawn</h2>
          {s.lumeo?.recent.length ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {s.lumeo.recent.map((r) => (
                <li key={r.id}>
                  <Link href={r.receipt} className="group block overflow-hidden rounded-2xl ring-1 ring-white/10 transition hover:ring-white/25 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none">
                    <div className="relative aspect-video bg-white/[0.04]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.image && <img src={r.image} alt={`Picture a GPU node drew for ${r.askedBy}, ${r.width} × ${r.height}`} width={r.width} height={r.height} loading="lazy" className="absolute inset-0 size-full object-cover" />}
                      <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium">{r.askedBy}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-xs">
                      <LuReceipt aria-hidden="true" className="size-3.5 shrink-0 text-emerald-300" />
                      <span className="font-mono">{shortHash(r.id)}</span>
                      <span className="text-muted-foreground">{r.model} · {r.width} × {r.height}</span>
                      <span className="ml-auto text-muted-foreground">{when(r.verifiedAt)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No verified picture yet.</p>}
        </section>

        <p className="text-xs text-muted-foreground">Read only. The same numbers as JSON: <a className="font-mono underline underline-offset-2 hover:text-foreground" href="/api/compute/status">/api/compute/status</a></p>
      </main>
      <SiteFooter />
      {live && <RefreshEvery seconds={20} />}
    </div>
  );
}
