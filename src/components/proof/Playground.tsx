"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LuBox, LuCheck, LuClipboardCopy, LuExternalLink, LuFileDown, LuFilm, LuLoaderCircle, LuSearch, LuShieldCheck, LuSparkles, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGENT_CHAIN, isAddress, isTxHash } from "@/lib/agent";
import { FORMATS, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, type ColorRole, type Kit } from "@/lib/kit";
import { BG_STYLES, planLayouts, type BgStyle, type Layout } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { proofLine, proofPath, proofUrl, sourceOf, withProofLink, type Proof, type ProofEvent } from "@/lib/proof";
import { makeReceipt, type Receipt } from "@/lib/receipt";
import { STARTER_KITS } from "@/lib/starter-kits";
import { layoutToSvg } from "@/lib/svg";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import LayoutSvg from "../LayoutSvg";
import ReceiptCard from "../ReceiptCard";
import Motion3DPreview from "../Motion3DPreview";
import { layoutToBlob, type Background } from "../render";
import CaptionPanel from "../CaptionPanel";
import { canMake3d, layoutToVideo } from "../video";

/**
 * /try: the open playground. Anyone pastes a Robinhood Chain transaction (no account, wallet or access code), sees the
 * burn or mint exactly as the chain records it, picks a ready-made kit and a format, and downloads the visual with its
 * receipt. Visuals carry a proof line and a QR code to the proof page, and the copied post text ends with the proof
 * link (/p/<tx>).
 */

/** A real past burn on Robinhood Chain, so a first visit is never empty. */
export const EXAMPLE_TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const TEXT_FORMATS = FORMATS.filter((f) => f.text);
const verb = (e: ProofEvent) => (e.kind === "burn" ? "burned" : "minted");

export default function Playground() {
  const [tx, setTx] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<Proof | null>(null);
  const [pick, setPick] = useState(0);
  const [kitId, setKitId] = useState(STARTER_KITS[0].id);
  const [formatId, setFormatId] = useState<FormatId>("post-16x9");
  const [style, setStyle] = useState<BgStyle>("glow");
  const [proofOn, setProofOn] = useState(true);
  const [qrOn, setQrOn] = useState(true);
  const [variant, setVariant] = useState(0);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [exporting, setExporting] = useState<"png" | "svg" | "mp4" | null>(null);
  const [progress, setProgress] = useState(0);
  const [view3d, setView3d] = useState(false);
  const [depthOk, setDepthOk] = useState(false);
  useEffect(() => setDepthOk(canMake3d()), []);

  const starter = STARTER_KITS.find((k) => k.id === kitId)!;
  const kit: Kit = useMemo(() => ({
    ...SAMPLE_KIT, name: starter.name, ticker: "",
    logo: { src: starter.logo.src, aspect: starter.logo.aspect },
    colors: starter.colors.map((value, i) => ({ role: ROLES[i], value })),
    type: { display: starter.display, text: starter.body },
  }), [starter]);
  const format = TEXT_FORMATS.find((f) => f.id === formatId)!;
  const event = proof?.events[pick] ?? null;
  const bg: Background = useMemo(() => ({ imageUrl: null, palette: starter.colors, seed: 3, style }), [starter, style]);

  const layouts: Layout[] = useMemo(() => {
    if (!event) return [];
    const p = parseAnnouncement(event.sentence);
    return planLayouts(kit, format, p, 3, { proof: proofOn ? proofLine(event.tx) : null, qr: qrOn ? proofUrl(event.tx) : null }).sort((a, b) => Number(b.pass) - Number(a.pass));
  }, [event, kit, format, proofOn, qrOn]);
  const layout = layouts[Math.min(variant, layouts.length - 1)] ?? null;

  async function read(hash = tx.trim(), tok = token.trim()) {
    if (!isTxHash(hash)) return void toast.error("Paste a transaction hash: 0x and 64 hex characters.");
    if (tok && !isAddress(tok)) return void toast.error("The token is a contract address: 0x and 40 hex characters.");
    setBusy(true);
    setReceipts([]);
    try {
      const r = await fetch(`/api/proof/${hash}${tok ? `?token=${tok}` : ""}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `answered ${r.status}`);
      setProof(j as Proof);
      setPick(0);
      setVariant(0);
      if (!(j as Proof).events.length) toast("No burn or mint in that transaction.", { description: "Lumeo makes visuals from burns and mints of a token." });
    } catch (e) {
      setProof(null);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function example() {
    setTx(EXAMPLE_TX);
    setToken("");
    void read(EXAMPLE_TX, "");
  }

  const fileBase = () => `lumeo-${event ? `${event.kind}-${event.tx.slice(2, 10)}` : "visual"}-${format.id}-${slug(starter.name)}`;

  async function download(kind: "png" | "svg" | "mp4") {
    if (!layout || !event) return;
    if (!layout.pass) return void toast.error("This layout does not pass every check. Pick another layout or format.");
    setExporting(kind);
    setProgress(0);
    try {
      let blob: Blob, name: string;
      if (kind === "mp4") {
        // The 3D clip: 16:9 full HD, 5 s, the layout landing flat; the proof QR reads from its last frames.
        const clip = await layoutToVideo(layout, kit.logo.src, bg, { preset: "rise", seconds: 5, depth: "3d", onProgress: (p) => setProgress(p) });
        blob = clip.blob;
        name = `${fileBase()}-3d.${clip.ext}`;
      } else {
        blob = kind === "png"
          ? await layoutToBlob(layout, kit.logo.src, bg)
          : new Blob([layoutToSvg(layout, { palette: starter.colors, style, seed: 3, logoHref: `${window.location.origin}${kit.logo.src}` })], { type: "image/svg+xml" });
        name = `${fileBase()}.${kind}`;
      }
      saveBlob(blob, name);
      const receipt = await makeReceipt({
        file: name, blob, layout, kit: { name: starter.name, colors: starter.colors, logoSrc: kit.logo.src },
        background: { source: "drawn", style, seed: 3 }, source: sourceOf(event),
      });
      setReceipts([receipt]);
    } catch (e) {
      toast.error(`Could not export: ${(e as Error).message}`);
    } finally {
      setExporting(null);
    }
  }

  async function copyPost() {
    if (!event) return;
    try {
      await navigator.clipboard.writeText(withProofLink(`${event.sentence}.`, event.tx));
      toast.success("Post text copied", { description: "It ends with the proof link. Nothing was posted." });
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <div className="space-y-5">
        <section className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-white/10">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">1 · A transaction</p>
          <div className="space-y-1.5">
            <label htmlFor="try-tx" className="text-xs text-muted-foreground">Transaction hash on {AGENT_CHAIN.name}</label>
            <Input id="try-tx" value={tx} spellCheck={false} onChange={(e) => setTx(e.target.value.trim())} onKeyDown={(e) => { if (e.key === "Enter") void read(); }} placeholder="0x… transaction hash" className="h-10 border-0 bg-white/[0.05] font-mono text-xs ring-1 ring-white/10" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="try-token" className="text-xs text-muted-foreground">Token (optional, only its burns and mints)</label>
            <Input id="try-token" value={token} spellCheck={false} onChange={(e) => setToken(e.target.value.trim())} placeholder="0x… token contract" className="h-10 border-0 bg-white/[0.05] font-mono text-xs ring-1 ring-white/10" />
          </div>
          <div className="flex gap-2">
            <Button className="h-10 flex-1 rounded-full" onClick={() => void read()} disabled={busy}>{busy ? <LuLoaderCircle className="animate-spin" /> : <LuSearch />}Read the chain</Button>
            <Button variant="secondary" className="h-10 rounded-full bg-white/[0.06] ring-1 ring-white/10" onClick={example} disabled={busy}><LuSparkles />Try an example</Button>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">Read-only. No account, no wallet, nothing is signed or sent.</p>
        </section>

        {event && (
          <section className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-white/10">
            <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">What the chain says</p>
            {proof!.events.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {proof!.events.map((e, i) => (
                  <button key={e.id} type="button" onClick={() => { setPick(i); setVariant(0); setReceipts([]); }} className={cn("rounded-full px-2.5 py-1 font-mono text-[10px] ring-1", i === pick ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/15")}>{e.kind} {e.figure}</button>
                ))}
              </div>
            )}
            <p className="font-heading text-2xl font-extrabold tracking-tight">{event.mustRead} {verb(event)}</p>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Exact</dt><dd className="font-mono break-all text-right">{event.exact}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Token</dt><dd className="truncate text-right">{event.token.name || "Unnamed"} <span className="font-mono text-muted-foreground">{event.token.address.slice(0, 8)}…{event.token.address.slice(-4)}</span></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Block</dt><dd className="font-mono">{event.block.toLocaleString("en-US")}{proof!.time ? ` · ${new Date(proof!.time * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-3 text-xs">
              <Link href={proofPath(event.tx)} target="_blank" className="inline-flex items-center gap-1 text-emerald-300 underline underline-offset-4"><LuShieldCheck className="size-3.5" />Proof page</Link>
              <a href={event.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-4">Explorer<LuExternalLink className="size-3" /></a>
            </div>
          </section>
        )}

        <section className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-white/10">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">2 · A kit and a format</p>
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Ready-made kit">
            {STARTER_KITS.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={s.id === kitId} onClick={() => { setKitId(s.id); setReceipts([]); }} title={s.note}
                className={cn("flex flex-col items-center gap-1 rounded-xl p-2 text-[10px] ring-1 transition", s.id === kitId ? "bg-white/[0.08] ring-orange-400/60" : "ring-white/10 hover:bg-white/[0.04]")}>
                <span className="relative grid size-7 place-items-center rounded-full ring-1 ring-white/15" style={{ background: s.colors[0] }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.logo.src} alt="" className="size-4" />
                  <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[#141211]" style={{ background: s.colors[1] }} />
                </span>
                {s.name}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Format">
            {TEXT_FORMATS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={f.id === formatId} onClick={() => { setFormatId(f.id); setVariant(0); setReceipts([]); }}
                className={cn("rounded-full px-3 py-1.5 text-[11px] ring-1 transition", f.id === formatId ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/15 hover:text-foreground")}>{f.name}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Background">
            {BG_STYLES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={s === style} onClick={() => { setStyle(s); setReceipts([]); }}
                className={cn("rounded-full px-2.5 py-1 text-[10px] capitalize ring-1 transition", s === style ? "bg-white/[0.1] text-foreground ring-white/30" : "text-muted-foreground ring-white/10")}>{s}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={proofOn} onChange={(e) => { setProofOn(e.target.checked); setReceipts([]); }} className="accent-orange-400" />
            Proof line on the image
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={qrOn} onChange={(e) => { setQrOn(e.target.checked); setReceipts([]); }} className="accent-orange-400" />
            QR code to the proof page
          </label>
          <p className="text-[11px] leading-relaxed text-muted-foreground">Anyone can scan the code from a screen, or drop a screenshot on <Link href="/check" className="underline underline-offset-4">/check</Link>. It survives reposts and recompression; the link in the post text may not.</p>
        </section>
      </div>

      <div className="space-y-4">
        <div className="overflow-hidden rounded-3xl bg-card p-3 ring-1 ring-white/10 sm:p-4">
          {layout && depthOk && (
            <div className="mb-3 flex items-center gap-1" role="radiogroup" aria-label="Preview">
              {([[false, "Image"], [true, "3D video"]] as const).map(([v, text]) => (
                <button key={text} type="button" role="radio" aria-checked={view3d === v} onClick={() => setView3d(v)}
                  className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] ring-1 transition", view3d === v ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/15 hover:text-foreground")}>
                  {v ? <LuBox className="size-3" /> : null}{text}
                </button>
              ))}
              {view3d && <span className="ml-auto text-[10px] text-muted-foreground">1920 × 1080 · 5 s · lands on the checked layout</span>}
            </div>
          )}
          {layout && view3d && depthOk ? (
            <Motion3DPreview layout={layout} logoSrc={kit.logo.src} bg={bg} preset="rise" seconds={5} className="overflow-hidden rounded-2xl bg-black/40" />
          ) : layout ? (
            <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bg} label={`${format.name} in the ${starter.name} kit`} className="rounded-2xl" />
          ) : (
            <div className="grid aspect-video place-items-center rounded-2xl bg-black/30 text-center text-sm text-muted-foreground">
              <p className="max-w-sm px-6">{busy ? "Reading the chain…" : "Paste a transaction, or press “Try an example”. The visual appears here."}</p>
            </div>
          )}
        </div>
        {layout && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {layouts.map((l, i) => (
                <button key={l.id} type="button" onClick={() => { setVariant(i); setReceipts([]); }} className={cn("rounded-full px-3 py-1.5 text-[11px] capitalize ring-1", i === variant ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/15")}>{l.variant}</button>
              ))}
              <span className={cn("ml-auto flex items-center gap-1 text-xs", layout.pass ? "text-emerald-300" : "text-amber-300")}>
                {layout.pass ? <LuCheck className="size-3.5" /> : <LuX className="size-3.5" />}{layout.checks.filter((c) => c.pass).length}/{layout.checks.length} checks
              </span>
            </div>
            <ul className="grid gap-1 text-[11px] text-muted-foreground sm:grid-cols-2">
              {layout.checks.map((c) => <li key={c.name} className="flex gap-1.5"><span className={c.pass ? "text-emerald-300" : "text-amber-300"}>{c.pass ? "✓" : "×"}</span><span><span className="text-foreground">{c.name}</span> {c.detail}</span></li>)}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button className="h-10 rounded-full px-5" onClick={() => void download("png")} disabled={!!exporting || !layout.pass}>{exporting === "png" ? <LuLoaderCircle className="animate-spin" /> : <LuFileDown />}Download PNG</Button>
              <Button variant="secondary" className="h-10 rounded-full bg-white/[0.06] ring-1 ring-white/10" onClick={() => void download("svg")} disabled={!!exporting || !layout.pass}>{exporting === "svg" ? <LuLoaderCircle className="animate-spin" /> : <LuFileDown />}SVG</Button>
              {depthOk && <Button variant="secondary" className="h-10 rounded-full bg-white/[0.06] ring-1 ring-white/10" onClick={() => void download("mp4")} disabled={!!exporting || !layout.pass}>{exporting === "mp4" ? <><LuLoaderCircle className="animate-spin" />{Math.round(progress * 100)}%</> : <><LuFilm />3D video</>}</Button>}
              <Button variant="secondary" className="h-10 rounded-full bg-white/[0.06] ring-1 ring-white/10" onClick={() => void copyPost()}><LuClipboardCopy />Copy post text</Button>
            </div>
            {receipts.length > 0 && <ReceiptCard items={receipts} zip={null} />}
            {event && <CaptionPanel headline={parseAnnouncement(event.sentence).headline} support={parseAnnouncement(event.sentence).support} formatId={format.id} formatName={format.name} proof={proofOn || qrOn} pass={layout.pass} />}
            <p className="text-[11px] leading-relaxed text-muted-foreground">Backgrounds here are drawn from the kit colors in your browser. For your own logo and colors, use the <Link href="/studio" className="underline underline-offset-4">studio</Link>.</p>
          </>
        )}
      </div>
    </div>
  );
}
