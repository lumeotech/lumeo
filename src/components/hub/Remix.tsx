"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuImagePlus, LuSend, LuShieldCheck, LuTrash2, LuX } from "react-icons/lu";
import LayoutSvg from "@/components/LayoutSvg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { kitFromStored } from "@/lib/design/kits";
import { FORMATS, type FormatId } from "@/lib/formats";
import type { Hub, HubKit } from "@/lib/hub";
import { palette } from "@/lib/kit";
import { MAX_IMAGE, remixImagePath, remixLayout, remixSeed, type Remix } from "@/lib/remix";
import { cn } from "@/lib/utils";

const TEXT_FORMATS = FORMATS.filter((f) => f.text);

/** A picked image made small enough to send: at most 1280 px on its long side, JPEG, quality lowered until it fits. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let side = 1280;
    for (let q = 0.85; ; q -= 0.1) {
      const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL("image/jpeg", q);
      if (out.length <= MAX_IMAGE) return out;
      if (q < 0.5) { side = Math.round(side * 0.75); q = 0.95; }
      if (side < 320) throw new Error("too large");
    }
  } finally { URL.revokeObjectURL(url); }
}

/** One remix drawn in the Hub's kit, as everyone sees it. */
export function RemixCard({ kit, remix, image, children }: { kit: HubKit; remix: Pick<Remix, "id" | "text" | "format" | "tx" | "hasImage">; image?: string | null; children?: React.ReactNode }) {
  const layout = useMemo(() => remixLayout(kit, remix, remixSeed(remix.id)), [kit, remix]);
  const pal = useMemo(() => palette(kitFromStored(kit)), [kit]);
  const src = image ?? (remix.hasImage ? remixImagePath(remix.id) : null);
  return (
    <article className="flex flex-col rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-3 ring-1 ring-white/10">
      <div className="grid h-52 place-items-center overflow-hidden rounded-2xl bg-[#0f0d0c] p-4 ring-1 ring-white/[0.06]">
        <div className={cn("w-full", remix.format === "story" && "max-w-[6.2rem]", remix.format === "square" && "max-w-44")}>
          {layout && <div className="overflow-hidden rounded-lg ring-1 ring-white/10"><LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={{ imageUrl: src, palette: pal, seed: remixSeed(remix.id) }} label={remix.text} /></div>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-2 pt-3 pb-1">{children}</div>
    </article>
  );
}

/** The Hub's community wall: approved remixes, with credit. */
export function RemixWall({ hub, refresh }: { hub: Hub; refresh: number }) {
  const [items, setItems] = useState<Remix[] | null>(null);
  useEffect(() => {
    fetch(`/api/hub/${hub.slug}/remix`, refresh ? { cache: "no-store" } : undefined).then((r) => r.json()).then((j) => setItems(j.remixes ?? [])).catch(() => setItems([]));
  }, [hub.slug, refresh]);
  if (!items) return <p className="mt-6 text-sm text-muted-foreground">Reading community posts…</p>;
  if (!items.length) return <p className="mt-6 rounded-2xl bg-white/[0.03] p-6 text-sm text-muted-foreground ring-1 ring-white/[0.06]">No community posts yet. Be the first.</p>;
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((r) => (
        <RemixCard key={r.id} kit={hub.kit} remix={r}>
          <p className="text-sm leading-relaxed">{r.text}</p>
          <p className="text-xs text-muted-foreground">by <span className="text-foreground">{r.credit}</span>{r.figure && <span className="ml-2 inline-flex items-center gap-1 text-emerald-300"><LuShieldCheck aria-hidden="true" className="size-3" />{r.figure} checked</span>}</p>
        </RemixCard>
      ))}
    </div>
  );
}

/** Make a post or meme with the Hub's kit and send it to the team. The six checks run here and again on the server. */
export function RemixForm({ hub }: { hub: Hub }) {
  const [text, setText] = useState("");
  const [format, setFormat] = useState<FormatId>("square");
  const [credit, setCredit] = useState("");
  const [tx, setTx] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const preview = useMemo(() => ({ id: "preview", text: text.trim(), format, tx: /^0x[0-9a-fA-F]{64}$/.test(tx.trim()) ? tx.trim() : null, hasImage: !!image }), [text, format, tx, image]);
  const passes = useMemo(() => preview.text.length >= 3 && !!remixLayout(hub.kit, preview, remixSeed("preview")), [hub.kit, preview]);

  async function pick(f: File | undefined) {
    if (!f) return;
    try { setImage(await shrink(f)); setMsg(null); } catch { setMsg({ ok: false, text: "That image could not be used. Try a PNG or JPEG." }); }
  }
  async function send() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/hub/remix", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "submit", slug: hub.slug, remix: { text, format, credit, tx: tx.trim() || null, image } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg({ ok: false, text: j.error ?? `Failed (${r.status}).` });
      setText(""); setTx(""); setImage(null);
      setMsg({ ok: true, text: `Sent. The ${hub.name} team sees it first; once approved it shows here with your credit.` });
    } catch { setMsg({ ok: false, text: "Could not reach Lumeo. Check your connection." }); } finally { setBusy(false); }
  }

  return (
    <div className="mt-6 grid gap-4 rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 ring-1 ring-white/10 md:grid-cols-[1fr_18rem]">
      <div className="space-y-3">
        <label className="block space-y-1.5"><span className="text-sm font-medium">Your words</span>
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={160} placeholder="gm: we build through every market" aria-label="Your words" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5"><span className="text-sm font-medium">Format</span>
            <select value={format} onChange={(e) => setFormat(e.target.value as FormatId)} aria-label="Format" className="h-9 w-full rounded-xl bg-white/[0.05] px-2 text-sm ring-1 ring-white/10">
              {TEXT_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5"><span className="text-sm font-medium">Credit</span>
            <Input value={credit} onChange={(e) => setCredit(e.target.value)} maxLength={32} placeholder="Your name or @handle" aria-label="Credit" />
          </label>
        </div>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Transaction <span className="font-normal text-muted-foreground">(optional: then your words must carry its exact figure)</span></span>
          <Input value={tx} onChange={(e) => setTx(e.target.value)} placeholder="0x…" aria-label="Transaction" className="font-mono text-xs" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full bg-secondary px-3 text-sm ring-1 ring-white/10 hover:bg-secondary/80">
            <LuImagePlus aria-hidden="true" className="size-4" />{image ? "Change the image" : "Add an image (meme)"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Background image" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          {image && <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setImage(null)}><LuX />Remove the image</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Made with {hub.name}&apos;s locked kit and the six brand checks. No links or addresses. The team approves every post before it shows.</p>
        <Button className="rounded-full" disabled={busy || !passes || credit.trim().length < 2} onClick={() => void send()}><LuSend />{busy ? "Sending…" : "Send to the team"}</Button>
        {msg && <p role="status" className={cn("rounded-2xl p-3 text-sm ring-1", msg.ok ? "bg-emerald-500/10 text-emerald-200 ring-emerald-400/20" : "bg-red-500/10 text-red-200 ring-red-400/20")}>{msg.text}</p>}
      </div>
      <div>
        {preview.text.length >= 3 ? (
          <RemixCard kit={hub.kit} remix={preview} image={image}>
            <p className={cn("flex items-center gap-1.5 text-xs", passes ? "text-emerald-300" : "text-amber-300")}>{passes ? <><LuCheck aria-hidden="true" className="size-3.5" />Passes the six checks</> : "Too long for this format: shorten it or pick another"}</p>
          </RemixCard>
        ) : <div className="grid h-full min-h-52 place-items-center rounded-3xl bg-white/[0.03] p-6 text-center text-sm text-muted-foreground ring-1 ring-white/[0.06]">Write a few words to see your post in {hub.name}&apos;s kit.</div>}
      </div>
    </div>
  );
}

/** The owner's queue: approve or reject what the community sent, take approved posts down. */
export function RemixQueue({ hub, ownerKey }: { hub: Hub; ownerKey: string }) {
  const [data, setData] = useState<{ pending: (Remix & { image: string | null })[]; approved: Remix[]; waiting: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function load() {
    const r = await fetch("/api/hub/remix", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "queue", slug: hub.slug, key: ownerKey }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setData(j); setError(null); } else setError(j.error ?? "The queue could not be read.");
  }
  useEffect(() => { void load(); }, [hub.slug, ownerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  async function act(id: string, decision: "approve" | "reject" | "remove") {
    setBusy(id);
    try {
      const r = await fetch("/api/hub/remix", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "decide", slug: hub.slug, key: ownerKey, id, decision }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error ?? "That did not work."); else await load();
    } finally { setBusy(null); }
  }
  if (error) return <p role="status" className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-400/20">{error}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Reading the queue…</p>;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium">Waiting: {data.waiting}{data.waiting > data.pending.length && <span className="font-normal text-muted-foreground"> (oldest {data.pending.length} shown)</span>}</p>
        {data.pending.length ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {data.pending.map((r) => (
              <RemixCard key={r.id} kit={hub.kit} remix={r} image={r.image}>
                <p className="text-sm">{r.text}</p>
                <p className="text-xs text-muted-foreground">by {r.credit}{r.figure && ` · ${r.figure} checked`}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" className="rounded-full" disabled={busy === r.id} onClick={() => void act(r.id, "approve")} aria-label={`Approve the post by ${r.credit}`}><LuCheck />Approve</Button>
                  <Button size="sm" variant="ghost" className="rounded-full" disabled={busy === r.id} onClick={() => void act(r.id, "reject")} aria-label={`Reject the post by ${r.credit}`}><LuX />Reject</Button>
                </div>
              </RemixCard>
            ))}
          </div>
        ) : <p className="mt-2 text-sm text-muted-foreground">Nothing waiting.</p>}
      </div>
      {data.approved.length > 0 && (
        <div>
          <p className="text-sm font-medium">On the Hub</p>
          <ul className="mt-2 divide-y divide-white/[0.06] rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.06]">
            {data.approved.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{r.text} <span className="text-muted-foreground">by {r.credit}</span></span>
                <Button size="icon" variant="ghost" disabled={busy === r.id} onClick={() => void act(r.id, "remove")} aria-label={`Take down the post by ${r.credit}`}><LuTrash2 /></Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
