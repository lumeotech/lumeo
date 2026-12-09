"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuArrowLeft, LuBadgeCheck, LuCopy, LuCheck, LuCpu, LuExternalLink, LuPenLine, LuPlus } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { shipPost, sourceLabel } from "@/lib/build-record";
import { kitFromStored } from "@/lib/design/kits";
import { hubPath, type Hub } from "@/lib/hub";
import { useRecord } from "./BuildRecord";
import ShipVisual, { openInDesign } from "./ShipVisual";

const savedKey = (slug: string) => { try { return (JSON.parse(localStorage.getItem("lumeo.hub.keys") ?? "{}") as Record<string, string>)[slug] ?? null; } catch { return null; } };
const KIND = { release: "Release", commit: "Commit", contract: "Contract" } as const;

/** /b/<slug>/s/<id>: one ship of a Hub's Build Record, the page its visual's QR opens. */
export default function ShipView({ slug, id }: { slug: string; id: string }) {
  const [hub, setHub] = useState<Hub | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    setKey(savedKey(slug));
    fetch(`/api/hub/${slug}`).then(async (r) => { const j = await r.json().catch(() => ({})); if (r.ok) setHub(j.hub); else setError(j.error ?? "No Hub here."); }).catch(() => setError("This page could not be read."));
  }, [slug]);
  const { data } = useRecord(slug, !!hub);
  const ship = data?.ships.find((s) => s.id === id) ?? null;
  const post = useMemo(() => (hub && ship ? shipPost(hub.name, ship, kitFromStored(hub.kit)) : null), [hub, ship]);
  const render = ship ? data?.renders[ship.id] ?? null : null;

  if (error) return <p className="py-24 text-center text-muted-foreground">{error}</p>;
  if (!hub || !data) return <p className="py-24 text-center text-sm text-muted-foreground" aria-live="polite">Reading the record…</p>;
  if (!ship) return <p className="py-24 text-center text-muted-foreground">This ship is not on {hub.name}&apos;s Build Record. <Link href={hubPath(slug)} className="underline">Open the Hub</Link></p>;

  async function makeDraft() {
    const r = await fetch("/api/hub/drafts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "make", slug, key, ship: id }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Added to your Drafts on the Hub." : j.error ?? "That did not work.");
  }

  return (
    <div className="space-y-8">
      <Link href={hubPath(slug)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><LuArrowLeft className="size-4" />{hub.name}&apos;s Hub</Link>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 rounded-3xl bg-[#0f0d0c] p-6 ring-1 ring-white/10">
          {post ? <ShipVisual hub={hub} shipId={ship.id} headline={post.headline} format={post.format} render={render} /> : <p className="text-sm text-amber-300">This ship&apos;s words do not pass the six checks in the kit.</p>}
        </div>
        <aside className="min-w-0 space-y-4">
          <div>
            <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{KIND[ship.kind]} · {new Date(ship.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}{ship.kind === "contract" ? " (first seen)" : ""}</p>
            <h1 className="mt-2 font-heading text-2xl font-extrabold tracking-tight [overflow-wrap:anywhere]">{ship.title}</h1>
          </div>
          <ul className="space-y-2 text-sm">
            <li className="flex items-start gap-2"><LuExternalLink aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-orange-300" /><span>Source: <a href={ship.url} target="_blank" rel="noopener noreferrer" className="font-mono text-xs underline underline-offset-2 [overflow-wrap:anywhere]">{sourceLabel(ship)}</a>{ship.kind === "contract" ? `, created by the deployer ${hub.domain} named in its owner record` : ""}</span></li>
            <li className="flex items-start gap-2"><LuBadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-300" /><span>On the official Hub of {hub.domain}, in its kit, with the six checks passed.</span></li>
            {render && <li className="flex items-start gap-2"><LuCpu aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-300" /><span>Rendered on GPU nodes, verified. Output SHA-256 <span className="font-mono text-xs [overflow-wrap:anywhere]">{render.outputHash}</span></span></li>}
          </ul>
          {post && (
            <div>
              <div className="flex items-center justify-between"><p className="text-sm font-medium">Caption</p>
                <button type="button" aria-label="Copy the caption" onClick={() => void navigator.clipboard.writeText(post.caption).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.08] hover:text-foreground">{copied ? <LuCheck className="size-3.5 text-emerald-400" /> : <LuCopy className="size-3.5" />}</button>
              </div>
              <p className="mt-2 rounded-2xl bg-white/[0.03] p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere] ring-1 ring-white/[0.06]">{post.caption}</p>
            </div>
          )}
          {key && post && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="rounded-full" onClick={() => void makeDraft()}><LuPlus />Add to Drafts</Button>
              <Button size="sm" variant="secondary" className="rounded-full" onClick={() => openInDesign({ slug, hubName: hub.name, kit: hub.kit, shipId: ship.id, headline: post.headline, format: post.format })}><LuPenLine />Open in Design</Button>
            </div>
          )}
          {msg && <p role="status" className="text-sm text-muted-foreground">{msg}</p>}
        </aside>
      </div>
    </div>
  );
}
