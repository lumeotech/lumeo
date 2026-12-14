"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuClipboardCopy, LuDownload, LuPenTool, LuPlay, LuVideo, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { cardWords, CARD_LABEL, DEFAULT_STYLE, planCard, type CardSpec, type CardStyle, type CardType } from "@/lib/cards";
import { BG_LABEL, BG_STYLES, type BgStyle } from "@/lib/layout";
import { materialOf, onMaterial } from "@/lib/materials";
import { colorOf, textPair } from "@/lib/kit";
import { formatById, type FormatId } from "@/lib/formats";
import { palette as paletteOf, type Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { makeReceipt, type Receipt } from "@/lib/receipt";
import type { StoredKit } from "@/lib/studio-store";
import { cn } from "@/lib/utils";
import { copyPng, saveBlob, slug } from "../export";
import LayoutSvg from "../LayoutSvg";
import CaptionPanel from "../CaptionPanel";
import ReceiptCard from "../ReceiptCard";
import { layoutToBlob, type Background } from "../render";
import AnimatedLayout from "./AnimatedLayout";
import CardForm from "./CardForm";
import { ActionBar, Preview, SIDE, SIDE_BODY, SIDE_FOOT, SPLIT, STAGE, STAGE_BAR, STAGE_CHECKS, Strip } from "../studio/Shell";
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
 * Studio for card types (update 31): the card's inputs on the right, its chosen layout on the stage with the others
 * (classic or story, and the big-number poster) as a strip under it, each held to the six checks, exported as a PNG with a receipt, or opened in Design.
 */
export default function CardStudio({ type, kit, stored, bg, startTyped }: { type: CardType; kit: Kit; stored: StoredKit; bg: Background; startTyped?: boolean }) {
  const [spec, setSpec] = useState<CardSpec | null>(null);
  const [formatId, setFormatId] = useState<FormatId>("post-16x9");
  const [selected, setSelected] = useState(0);
  const [play, setPlay] = useState(0);
  /** Progress of a video being drawn, 0 to 1; null when none is. */
  const [rec, setRec] = useState<number | null>(null);
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [look, setLook] = useState<Omit<CardStyle, "art"> & { logo3d: boolean }>({ ...DEFAULT_STYLE, logo3d: false });
  /** "material": the kit's ready picture (lib/materials.ts), for the kits that have one. */
  const [scene, setScene] = useState<BgStyle | "material">("material");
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
  const material = bg.imageUrl ? null : materialOf(kit, bg.seed), shown = scene === "material" && !material ? bg.style ?? "glow" : scene;
  bg = { ...bg, style: shown === "material" ? bg.style : shown };
  const format = formatById(formatId)!;
  const layouts = useMemo(() => (spec ? planCard(kit, format, spec, bg.seed, style).map((l) => onMaterial(l, shown === "material" ? material : null)) : []), [kit, format, spec, bg.seed, style, shown, material]);
  const sel = layouts[Math.min(selected, Math.max(0, layouts.length - 1))] ?? null;
  const label = (l: Layout) => (l.variant === "poster" ? "Big number" : l.variant === "share" ? "Share card" : l.variant[0].toUpperCase() + l.variant.slice(1));
  const name = (l: Layout) => `${slug(stored.name)}-${type}-${l.format}-${l.variant}.png`;

  async function download(l: Layout) {
    try {
      const blob = await layoutToBlob(l, kit.logo.src, bg, { type: "png", scale: 1 });
      saveBlob(blob, name(l));
      setReceipts([kept(l, "card")(await makeReceipt({ file: name(l), blob, layout: l, kit: { name: stored.name, colors: paletteOf(kit), logoSrc: kit.logo.src || null }, background: { source: "drawn", style: shown, seed: bg.seed } }))]);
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
    <div className={SPLIT}>
      <section aria-label="Layouts" className={STAGE}>
        <div className={STAGE_BAR}>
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
        {!sel ? (
          <Preview ratio={1} empty><span className="max-w-sm">{!spec ? `Fill in the ${CARD_LABEL[type]} card: it appears here in your kit, in every layout, with the six checks.` : `This card does not fit a ${format.name.toLowerCase()} in this kit. Try a shorter token name or another format.`}</span></Preview>
        ) : (
          <>
            <Preview ratio={sel.width / sel.height}>
              <div className="overflow-hidden rounded-lg shadow-[0_24px_80px_-30px_rgba(0,0,0,0.9)] ring-1 ring-white/15">
                <AnimatedLayout key={sel.id} play={play} layout={sel} logoSrc={kit.logo.src} bg={bg} label={`${CARD_LABEL[type]} card, ${format.name}, ${label(sel)}`} />
              </div>
            </Preview>
            <Strip label="Card layouts" items={layouts.map((l, i) => ({
              id: l.id, name: label(l), on: sel.id === l.id, ratio: l.width / l.height, onPick: () => setSelected(i),
              mark: l.pass ? <LuCheck className="size-3 text-emerald-400" aria-label="Passes every check" /> : <LuX className="size-3 text-red-400" aria-label="Fails a check" />,
              picture: <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={bg} label="" />,
            }))} />
          </>
        )}
        {sel && (
          <div id="checks" className={STAGE_CHECKS}>
            {sel.checks.map((c) => (
              <p key={c.name} className="flex items-start gap-1.5 text-[11px]">
                {c.pass ? <LuCheck className="mt-0.5 size-3 shrink-0 text-emerald-400" /> : <LuX className="mt-0.5 size-3 shrink-0 text-red-400" />}
                <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
              </p>
            ))}
          </div>
        )}
      </section>
      <aside aria-label={`${CARD_LABEL[type]} card`} className={SIDE}>
        <div className={SIDE_BODY}>
        <h2 className="text-sm font-semibold">{CARD_LABEL[type]} card</h2>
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
            <input value={look.sticker ?? ""} maxLength={14} placeholder="Live, New, Soon…" onChange={(e) => setLook({ ...look, sticker: e.target.value })} className="h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
          </label>
          <p className="text-[10px] text-muted-foreground">Background</p>
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Card background">
            {([...(material ? ["material" as const] : []), ...BG_STYLES]).map((st) => (
              <button key={st} type="button" role="radio" aria-checked={shown === st} onClick={() => setScene(st)} disabled={!!bg.imageUrl}
                className={cn("rounded-full px-2.5 py-1 text-[11px] capitalize ring-1 transition disabled:opacity-40", shown === st ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground")}>{st === "material" ? "Material" : BG_LABEL[st]}</button>
            ))}
          </div>
        </div>
        {spec && sel && <CaptionPanel className="rounded-none border-t border-white/10 bg-transparent px-0 pt-4 pb-0 ring-0" {...cardWords(spec)} formatId={formatId} formatName={format.name} brand={stored.id === "kit_sample" ? null : stored.name} pass={sel.pass} />}
        </div>
        <div className={SIDE_FOOT} role="group" aria-label="Export">
          {receipts && <ReceiptCard items={receipts} zip={null} />}
          <ActionBar {...(sel && { passed: sel.checks.filter((c) => c.pass).length, total: sel.checks.length })}>
            <button type="button" disabled={!sel?.pass} onClick={() => sel && void download(sel)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-medium text-black transition hover:bg-white/90 disabled:opacity-40 lg:h-10"><LuDownload className="size-4" />Download PNG</button>
          </ActionBar>
          <button type="button" disabled={!sel?.pass || rec !== null} onClick={() => sel && void video(sel)} aria-live="polite" className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuVideo className="size-3.5" aria-hidden />{rec === null ? "Download video" : `Drawing the video… ${Math.round(rec * 100)}%`}</button>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" disabled={!sel?.pass} onClick={() => sel && void copy(sel)} className="flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuClipboardCopy className="size-3.5" />Copy</button>
            <button type="button" disabled={!sel} onClick={() => sel && openCardInDesign({ kit: stored, layout: sel, name: `${CARD_LABEL[type]} · ${spec?.hero ?? ""}`.slice(0, 48) })} className="flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuPenTool className="size-3.5" />Open in Design</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
