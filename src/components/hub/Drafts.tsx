"use client";

import { useEffect, useState } from "react";
import { LuCheck, LuCopy, LuExternalLink, LuPenLine, LuTrash2 } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import type { Hub } from "@/lib/hub";
import type { Draft } from "@/server/hub/record";
import { cn } from "@/lib/utils";
import ShipVisual, { openInDesign } from "./ShipVisual";

const post = (body: unknown) => fetch("/api/hub/drafts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));

function CopyCaption({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <Button size="sm" variant="secondary" className="rounded-full" onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>{done ? <LuCheck /> : <LuCopy />}Copy caption</Button>;
}

/** The owner's Drafts tab: posts Autopilot made from new ships, ready to edit, export or copy. Nothing is posted for you. */
export default function Drafts({ hub, ownerKey }: { hub: Hub; ownerKey: string }) {
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function load() {
    const { ok, j } = await post({ action: "list", slug: hub.slug, key: ownerKey });
    if (ok) { setDrafts(j.drafts); setError(null); } else setError(j.error ?? "The drafts could not be read.");
  }
  useEffect(() => { void load(); }, [hub.slug, ownerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  async function act(id: string, action: "done" | "delete") {
    setBusy(id);
    try { const { ok, j } = await post({ action, slug: hub.slug, key: ownerKey, id }); if (!ok) setError(j.error ?? "That did not work."); else await load(); } finally { setBusy(null); }
  }
  if (error) return <p role="status" className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-400/20">{error}</p>;
  if (!drafts) return <p className="text-sm text-muted-foreground">Reading your drafts…</p>;
  return (
    <section aria-labelledby="drafts" className="space-y-4">
      <div>
        <h2 id="drafts" className="font-heading text-2xl font-extrabold tracking-tight">Drafts</h2>
        <p className="mt-1 text-sm text-muted-foreground">{hub.record.autopilot ? "Autopilot drafts a post when a new release or contract lands on your Build Record." : "Autopilot is off: switch it on in /hub to get a draft for every new release or contract."} Make a draft from any entry with Post on its page. You post them yourself.</p>
      </div>
      {!drafts.length ? <p className="rounded-2xl bg-white/[0.03] p-6 text-sm text-muted-foreground ring-1 ring-white/[0.06]">No drafts yet.</p> : (
        <div className="grid gap-4 md:grid-cols-2">
          {drafts.map((d) => (
            <article key={d.id} className={cn("space-y-3 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 ring-1 ring-white/10", d.status === "done" && "opacity-60")}>
              <ShipVisual hub={hub} shipId={d.shipId} headline={d.headline} format={d.format} render={d.gpu.status === "verified" && d.gpu.outputHash && d.gpu.outputUrl && d.gpu.job ? { job: d.gpu.job, outputHash: d.gpu.outputHash, outputUrl: d.gpu.outputUrl } : null} />
              {d.gpu.mode === "live" && d.gpu.status !== "verified" && <p className="text-xs text-muted-foreground">Background on GPU nodes: {d.gpu.status}. The drawn background is shown until it is verified.</p>}
              <p className="rounded-2xl bg-black/30 p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere] ring-1 ring-white/10">{d.caption}</p>
              <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground hover:text-foreground">Source: {d.sourceLabel}<LuExternalLink aria-hidden="true" className="size-3" /></a>
              <div className="flex flex-wrap gap-2">
                <CopyCaption text={d.caption} />
                <Button size="sm" variant="secondary" className="rounded-full" onClick={() => openInDesign({ slug: hub.slug, hubName: hub.name, kit: hub.kit, shipId: d.shipId, headline: d.headline, format: d.format })}><LuPenLine />Open in Design</Button>
                {d.status !== "done" && <Button size="sm" variant="ghost" className="rounded-full" disabled={busy === d.id} onClick={() => void act(d.id, "done")}><LuCheck />Posted</Button>}
                <Button size="sm" variant="ghost" className="rounded-full text-red-300" disabled={busy === d.id} onClick={() => void act(d.id, "delete")} aria-label={`Delete the draft ${d.headline}`}><LuTrash2 /></Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
