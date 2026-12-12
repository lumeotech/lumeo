"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuClipboardCopy, LuDownload, LuPenTool, LuPlay, LuVideo, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { CARD_LABEL, DEFAULT_STYLE, planCard, type CardSpec, type CardStyle, type CardType } from "@/lib/cards";
import { BG_LABEL, BG_STYLES, type BgStyle } from "@/lib/layout";
import { colorOf, textPair } from "@/lib/kit";
import { formatById, type FormatId } from "@/lib/formats";
import { palette as paletteOf, type Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { makeReceipt, type Receipt } from "@/lib/receipt";
import type { StoredKit } from "@/lib/studio-store";
import { cn } from "@/lib/utils";
import { copyPng, saveBlob, slug } from "../export";
import ReceiptCard from "../ReceiptCard";
import { layoutToBlob, type Background } from "../render";
import AnimatedLayout from "./AnimatedLayout";
import CardForm from "./CardForm";
import { kept } from "../account/local";

export const CARD_HANDOFF = "lumeo.design.card";
export type CardHandoff = { kit: StoredKit; layout: Layout; name: string };

/** Hands a planned card to Design as a new frame, in the same kit. */
export function openCardInDesign(h: CardHandoff) {
  try { sessionStorage.setItem(CARD_HANDOFF, JSON.stringify(h)); } catch { /* storage blocked: Design opens as it was */ }
  window.location.href = "/design";
}

const CARD_FORMATS: { id: FormatId; label: string }[] = [{ id: "post-16x9", label: "16:9 post" }, { id: "square", label: "Square" }, { id: "story", label: "9:16 story" }];

/**
 * Studio for card types (update 31): the card's inputs on the right, its layouts (classic or story, and the
 * big-number poster) in the middle, each held to the six checks, exported as a PNG with a receipt, or opened in Design.
 */
export default function CardStudio({ type, kit, stored, bg, startTyped, className }: { type: CardType; kit: Kit; stored: StoredKit; bg: Background; startTyped?: boolean; className?: string }) {
  const [spec, setSpec] = useState<CardSpec | null>(null);
  const [formatId, setFormatId] = useState<FormatId>("post-16x9");
  const [selected, setSelected] = useState(0);
  const [play, setPlay] = useState(0);
  /** Progress of a video being drawn, 0 to 1; null when none is. */
  const [rec, setRec] = useState<number | null>(null);
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [look, setLook] = useState<Omit<CardStyle, "art"> & { logo3d: boolean }>({ ...DEFAULT_STYLE, logo3d: false });
  const [scene, setScene] = useState<BgStyle>(bg.style ?? "glow");
  const [art, setArt] = useState<CardStyle["art"]>(null);
  // The 3D logo is made from the kit's own logo file, in the browser, when it is switched on.
  useEffect(() => {
    if (!look.logo3d || !kit.logo.src) { setArt(null); return; }
    let live = true;
    import("./extrude").then(({ extrudeLogo }) => extrudeLogo(kit.logo.src, kit.logo.aspect, colorOf(kit, "accent") ?? textPair(kit).text, textPair(kit).ground))
      .then((a) => { if (live) setArt(a); }).catch(() => { if (live) setArt(null); });
    return () => { live = false; };
  }, [look.logo3d, kit]);
  const style = useMemo((): Partial<CardStyle> => ({ panel: look.panel, grain: look.grain, ticker: look.ticker, sticker: look.sticker?.trim() || null, art }), [look, art]);
  bg = { ...bg, style: scene };
  const format = formatById(formatId)!;
  const layouts = useMemo(() => (spec ? planCard(kit, format, spec, bg.seed, style) : []), [kit, format, spec, bg.seed, style]);
  const sel = layouts[Math.min(selected, Math.max(0, layouts.length - 1))] ?? null;
  const tall = format.height > format.width;
  const name = (l: Layout) => `${slug(stored.name)}-${type}-${l.format}-${l.variant}.png`;

  async function download(l: Layout) {
    try {
      const blob = await layoutToBlob(l, kit.logo.src, bg, { type: "png", scale: 1 });
      saveBlob(blob, name(l));
      setReceipts([kept(l, "card")(await makeReceipt({ file: name(l), blob, layout: l, kit: { name: stored.name, colors: paletteOf(kit), logoSrc: kit.logo.src || null }, background: { source: "drawn", style: bg.style ?? "glow", seed: bg.seed } }))]);
      toast.success("Downloaded", { description: `${l.width} × ${l.height} PNG, with its receipt below` });
    } catch (e) { toast.error((e as Error).message); }
  }
  /** The card's entrance (the same motion as the preview) as an MP4, or WebM where the browser cannot encode H.264. */
  async function video(l: Layout) {
    setRec(0);
    try {
      const { cardToVideo } = await import("../video");
      const v = await cardToVideo(l, kit.logo.src, bg, setRec);
      saveBlob(v.blob, name(l).replace(/.png$/, `.${v.ext}`));
      toast.success("Downloaded", { description: `${v.width} × ${v.height} ${v.ext.toUpperCase()}, the card's entrance then the card held still` });
    } catch (e) { toast.error((e as Error).message); } finally { setRec(null); }
  }
  async function copy(l: Layout) {
    const ok = await copyPng(await layoutToBlob(l, kit.logo.src, bg, { type: "png", scale: 1 }));
    if (ok) toast.success("Copied as PNG"); else toast.error("This browser cannot copy images; download it instead.");
  }

  return (
    <div className={cn("grid min-w-0 lg:grid-cols-[minmax(0,1fr)_320px]", className)}>
      <div className="flex min-h-[600px] min-w-0 flex-col bg-dots">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Card format">
          {CARD_FORMATS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={formatId === f.id} onClick={() => { setFormatId(f.id); setSelected(0); }}
              className={cn("rounded-full px-3 py-1 text-xs ring-1 transition", formatId === f.id ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
              {f.label}
            </button>
          ))}
          </div>
          {spec && (
            <button type="button" onClick={() => setPlay((n) => n + 1)} className="ml-auto flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs text-muted-foreground ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-foreground">
              <LuPlay className="size-3" aria-hidden />Play the motion
            </button>
          )}
        </div>
        <div className="flex flex-1 items-start justify-center p-4 sm:p-8">
          {!spec ? (
            <p className="max-w-sm py-16 text-center text-sm text-muted-foreground">Fill in the {CARD_LABEL[type]} card on the right: it appears here in your kit, in every layout, with the six checks.</p>
          ) : layouts.length === 0 ? (
            <p className="max-w-sm py-16 text-center text-sm text-muted-foreground">This card does not fit a {format.name.toLowerCase()} in this kit. Try a shorter token name or another format.</p>
          ) : (
            <div className={cn("grid w-full gap-6", tall ? "grid-cols-2" : "grid-cols-1 xl:grid-cols-2")}>
              {layouts.map((l, i) => (
                <button key={l.id} type="button" onClick={() => setSelected(i)} className={cn("group flex min-w-0 flex-col gap-2 text-left", tall && "mx-auto w-full max-w-[300px]")} aria-pressed={sel?.id === l.id}>
                  <span className={cn("flex items-center gap-1.5 font-mono text-[10px] capitalize", sel?.id === l.id ? "text-orange-300" : "text-muted-foreground")}>
                    {l.pass ? <LuCheck className="size-3 text-emerald-400" /> : <LuX className="size-3 text-red-400" />}{l.variant === "poster" ? "big number" : l.variant === "share" ? "share card" : l.variant}
                  </span>
                  <span className={cn("block overflow-hidden rounded-lg transition", sel?.id === l.id ? "ring-2 ring-orange-400 ring-offset-2 ring-offset-[#0f0d0c]" : "ring-1 ring-white/10 group-hover:ring-white/30")}>
                    <AnimatedLayout play={play} layout={l} logoSrc={kit.logo.src} bg={bg} label={`${CARD_LABEL[type]} card, ${format.name}, ${l.variant}`} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        {sel && (
          <div className="space-y-1.5 border-t border-white/10 px-4 py-3 sm:px-5">
            {sel.checks.map((c) => (
              <p key={c.name} className="flex items-start gap-1.5 text-[11px]">
                {c.pass ? <LuCheck className="mt-0.5 size-3 shrink-0 text-emerald-400" /> : <LuX className="mt-0.5 size-3 shrink-0 text-red-400" />}
                <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
              </p>
            ))}
          </div>
        )}
      </div>
      <aside className="space-y-4 border-t border-white/10 bg-white/[0.02] p-5 lg:border-t-0 lg:border-l">
        <h3 className="font-heading text-sm font-bold">{CARD_LABEL[type]} card</h3>
        <CardForm type={type} onSpec={setSpec} startTyped={startTyped} markColor={textPair(kit).text} />
        <div className="space-y-2 border-t border-white/10 pt-4">
          <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Style</p>
          <div className="grid grid-cols-2 gap-1 rounded-full bg-black/30 p-1 ring-1 ring-white/10" role="radiogroup" aria-label="Panel">
            {(["glass", "solid"] as const).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={look.panel === p} onClick={() => setLook({ ...look, panel: p })} className={cn("rounded-full py-1 text-[11px] capitalize transition", look.panel === p ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>{p} panel</button>
            ))}
          </div>
          {([["grain", "Grain"], ["ticker", "Ticker tape"], ["logo3d", "3D logo (cards without a chart)"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <input type="checkbox" checked={look[k]} onChange={(e) => setLook({ ...look, [k]: e.target.checked })} className="accent-orange-500" />{l}
            </label>
          ))}
          <label className="block space-y-1 text-[10px] text-muted-foreground">Badge (optional)
            <input value={look.sticker ?? ""} maxLength={14} placeholder="Live, New, Verified…" onChange={(e) => setLook({ ...look, sticker: e.target.value })} className="h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
          </label>
          <p className="text-[10px] text-muted-foreground">Background</p>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Card background">
            {BG_STYLES.map((st) => (
              <button key={st} type="button" role="radio" aria-checked={scene === st} onClick={() => setScene(st)} disabled={!!bg.imageUrl}
                className={cn("rounded-full px-2.5 py-1 text-[11px] capitalize ring-1 transition disabled:opacity-40", scene === st ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground")}>{BG_LABEL[st]}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-4">
          <button type="button" disabled={!sel?.pass} onClick={() => sel && void download(sel)} className="col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-full bg-white text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-40"><LuDownload className="size-3.5" />Download PNG</button>
          <button type="button" disabled={!sel?.pass || rec !== null} onClick={() => sel && void video(sel)} aria-live="polite" className="col-span-2 flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuVideo className="size-3.5" aria-hidden />{rec === null ? "Download video" : `Drawing the video… ${Math.round(rec * 100)}%`}</button>
          <button type="button" disabled={!sel?.pass} onClick={() => sel && void copy(sel)} className="flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuClipboardCopy className="size-3.5" />Copy</button>
          <button type="button" disabled={!sel} onClick={() => sel && openCardInDesign({ kit: stored, layout: sel, name: `${CARD_LABEL[type]} · ${spec?.hero ?? ""}`.slice(0, 48) })} className="flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuPenTool className="size-3.5" />Open in Design</button>
        </div>
        {receipts && <ReceiptCard items={receipts} zip={null} />}
      </aside>
    </div>
  );
}
