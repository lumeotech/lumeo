"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LuCheck, LuClipboardCopy, LuDownload, LuPenTool, LuPlay, LuVideo, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { cardIn, cardParts, LANGUAGE_CARDS } from "@/lib/card-languages";
import { cardWords, CARD_LABEL, DEFAULT_STYLE, planCard, type CardSpec, type CardStyle, type CardType } from "@/lib/cards";
import { BG_LABEL, BG_STYLES, type BgStyle } from "@/lib/layout";
import { onMaterial } from "@/lib/materials";
import { colorOf, textPair } from "@/lib/kit";
import { formatById, type FormatId } from "@/lib/formats";
import { palette as paletteOf, type Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { makeReceipt, receiptJson, type Receipt } from "@/lib/receipt";
import type { StoredKit } from "@/lib/studio-store";
import { langName, type LangId } from "@/lib/translate";
import { cn } from "@/lib/utils";
import { copyPng, saveBlob, slug, zipBlobs } from "../export";
import LayoutSvg from "../LayoutSvg";
import CaptionPanel from "../CaptionPanel";
import ReceiptCard from "../ReceiptCard";
import { layoutToBlob, type Background } from "../render";
import { sceneOfPost } from "../BatchView";
import { useScenes } from "../useScenes";
import AnimatedLayout from "./AnimatedLayout";
import CardForm from "./CardForm";
import CardLanguages, { type CardRows } from "./CardLanguages";
import { ActionBar, Preview, SIDE, SIDE_BODY, SIDE_FOOT, SPLIT, STAGE, STAGE_BAR, STAGE_CHECKS, Strip } from "../studio/Shell";
import { kept } from "../account/local";

export const CARD_HANDOFF = "lumeo.design.card";
/** The scene lives in this tab only, so it goes to Design as a picture of its own. */
async function withPictures(l: Layout, scene: string | null): Promise<Layout> {
  if (!scene) return l;
  const img = new Image(), c = document.createElement("canvas");
  img.src = scene;
  await img.decode();
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext("2d")!.drawImage(img, 0, 0);
  const src = c.toDataURL("image/jpeg", 0.9);
  return { ...l, layers: l.layers.map((x) => (x.type === "image" && x.src === scene ? { ...x, src } : x)) };
}

export type CardHandoff = { kit: StoredKit; layout: Layout; name: string };

/** Hands a planned card to Design as a new frame, in the same kit. */
export function openCardInDesign(h: CardHandoff) {
  try { sessionStorage.setItem(CARD_HANDOFF, JSON.stringify(h)); } catch { /* storage blocked: Design opens as it was */ }
  window.location.href = "/design";
}

const CARD_FORMATS: { id: FormatId; label: string }[] = [{ id: "post-16x9", label: "16:9 post" }, { id: "square", label: "Square" }, { id: "story", label: "9:16 story" }];

const NO_ROWS: CardRows = {};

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
  const [receipts, setReceipts] = useState<{ items: Receipt[]; zip: string | null } | null>(null);
  /** Translations, kept with the words they translate: other words, other translations. `lang` is the one on the stage. */
  const [saved, setSaved] = useState<{ key: string; rows: CardRows }>({ key: "", rows: {} });
  const [lang, setLang] = useState<LangId | null>(null);
  const [look, setLook] = useState<Omit<CardStyle, "art"> & { logo3d: boolean }>({ ...DEFAULT_STYLE, logo3d: false });
  /** "scene": the kit's own scene (lib/shader-scene.ts), as on every post. */
  const [scene, setScene] = useState<BgStyle | "scene">("scene");
  const [art, setArt] = useState<CardStyle["art"]>(null);
  // The 3D logo is made from the kit's own logo file, in the browser, when it is switched on.
  useEffect(() => {
    if (!look.logo3d || !kit.logo.src) { setArt(null); return; }
    let live = true;
    import("./extrude").then(({ extrudeLogo }) => extrudeLogo(kit.logo.src, kit.logo.aspect, colorOf(kit, "accent") ?? textPair(kit).text, textPair(kit).ground))
      .then((a) => { if (live) setArt(a); }).catch(() => { if (live) setArt(null); });
    return () => { live = false; };
  }, [look.logo3d, kit]);
  const plain = useMemo((): Partial<CardStyle> => ({ panel: look.panel, grain: look.grain, ticker: look.ticker, sticker: look.sticker?.trim() || null, art }), [look, art]);
  const sceneSrc = bg.imageUrl ? null : sceneOfPost(kit, bg.seed), wanted = useMemo(() => (sceneSrc && scene === "scene" ? [sceneSrc] : []), [sceneSrc, scene]), colors = paletteOf(kit).join();
  const picture = useScenes(wanted, colors)[sceneSrc ?? ""] ?? null, shown = scene === "scene" && !picture ? bg.style ?? "glow" : scene;
  bg = { ...bg, style: shown === "scene" ? bg.style : shown };
  const style = useMemo(() => ({ ...plain, scene: shown === "scene" ? picture : null }), [plain, shown, picture]);
  const format = formatById(formatId)!;
  const dress = useCallback((l: Layout) => onMaterial(l, shown === "scene" ? picture : null), [shown, picture]);
  const translates = LANGUAGE_CARDS.includes(type), wordsKey = useMemo(() => (spec && translates ? cardParts(spec).map((p) => p.text).join("\n") : ""), [spec, translates]);
  const rows = saved.key === wordsKey ? saved.rows : NO_ROWS;
  // The card on the stage: the original, or the picked language while its words can be used.
  const inLang = useMemo(() => { const s = spec && lang && rows[lang] ? cardIn(spec, rows[lang], lang) : null; return s && !("error" in s) ? s : null; }, [spec, lang, rows]);
  const card = inLang ?? spec, shownLang = inLang ? lang : null;
  const plan = useCallback((s: CardSpec | null) => (s ? planCard(kit, format, s, bg.seed, style).map(dress) : []), [kit, format, bg.seed, style, dress]);
  const originals = useMemo(() => plan(spec), [plan, spec]);
  const layouts = useMemo(() => (inLang ? plan(inLang) : originals), [plan, inLang, originals]);
  const at = (ls: Layout[]) => ls[Math.min(selected, Math.max(0, ls.length - 1))] ?? null;
  const sel = at(layouts), original = at(originals);
  const label = (l: Layout) => (l.variant === "poster" ? "Big number" : l.variant === "share" ? "Share card" : l.variant === "scene" ? "Beside your scene" : l.variant[0].toUpperCase() + l.variant.slice(1));
  const name = (l: Layout) => `${slug(stored.name)}-${type}-${l.format}-${l.variant}${shownLang ? `-${shownLang}` : ""}.png`;
  const receiptOf = async (file: string, blob: Blob, l: Layout) => kept(l, "card")(await makeReceipt({ file, blob, layout: l, kit: { name: stored.name, colors: paletteOf(kit), logoSrc: kit.logo.src || null }, background: { source: "drawn", style: shown, seed: bg.seed } }));

  async function download(l: Layout) {
    try {
      const blob = await layoutToBlob(l, kit.logo.src, bg, { type: "png", scale: 1 });
      saveBlob(blob, name(l));
      setReceipts({ items: [await receiptOf(name(l), blob, l)], zip: null });
      toast.success("Downloaded", { description: `${l.width} × ${l.height} PNG, with its receipt below` });
    } catch (e) { toast.error((e as Error).message); }
  }
  /** The original and every passing language, with their receipts, as one ZIP. */
  async function downloadLanguages(items: { name: string; layout: Layout }[]) {
    try {
      const files = [], list: Receipt[] = [];
      for (const it of items) {
        const file = `${slug(stored.name)}-${type}-${it.name}.png`, blob = await layoutToBlob(it.layout, kit.logo.src, bg, { type: "png", scale: 1 });
        files.push({ name: file, blob });
        list.push(await receiptOf(file, blob, it.layout));
      }
      const zip = `${slug(stored.name)}-${type}-languages-${format.id}.zip`;
      saveBlob(await zipBlobs([...files, { name: "receipts.json", blob: new Blob([receiptJson(list)], { type: "application/json" }) }]), zip);
      setReceipts({ items: list, zip });
      toast.success(`Downloaded ${files.length} images as one ZIP`);
    } catch (e) { toast.error((e as Error).message); }
  }
  /** The card's entrance (the same motion as the preview) as an MP4, or WebM where the browser cannot encode H.264. */
  async function video(l: Layout) {
    setRec(0);
    try {
      const { cardToVideo } = await import("../video");
      const v = await cardToVideo(l, kit.logo.src, shown === "scene" ? { ...bg, imageUrl: picture, scene: sceneSrc, cast: null } : bg, setRec);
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
                <AnimatedLayout key={`${sel.id}-${shownLang}-${sel.usesBackground}`} play={play} layout={sel} logoSrc={kit.logo.src} bg={bg} label={`${CARD_LABEL[type]} card, ${format.name}, ${label(sel)}${shownLang ? `, ${langName(shownLang)}` : ""}`} />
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
            {([...(sceneSrc ? ["scene" as const] : []), ...BG_STYLES]).map((st) => (
              <button key={st} type="button" role="radio" aria-checked={(bg.imageUrl ? shown : scene) === st} onClick={() => setScene(st)} disabled={!!bg.imageUrl}
                className={cn("rounded-full px-2.5 py-1 text-[11px] capitalize ring-1 transition disabled:opacity-40", (bg.imageUrl ? shown : scene) === st ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:text-foreground")}>{st === "scene" ? "Your scene" : BG_LABEL[st]}</button>
            ))}
          </div>
        </div>
        {translates && spec && original && (
          <CardLanguages kit={kit} format={format} spec={spec} original={original} seed={bg.seed} style={style} dress={dress} bg={bg} brand={stored.id === "kit_sample" ? null : stored.name}
            rows={rows} onRows={(change) => setSaved((s) => ({ key: wordsKey, rows: change(s.key === wordsKey ? s.rows : {}) }))} shown={shownLang} onShow={setLang} onDownload={downloadLanguages} />
        )}
        {card && sel && <CaptionPanel className="rounded-none border-t border-white/10 bg-transparent px-0 pt-4 pb-0 ring-0" {...cardWords(card)} formatId={formatId} formatName={format.name} brand={stored.id === "kit_sample" ? null : stored.name} pass={sel.pass} />}
        </div>
        <div className={SIDE_FOOT} role="group" aria-label="Export">
          {receipts && <ReceiptCard {...receipts} />}
          <ActionBar {...(sel && { passed: sel.checks.filter((c) => c.pass).length, total: sel.checks.length })}>
            <button type="button" disabled={!sel?.pass} onClick={() => sel && void download(sel)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-medium text-black transition hover:bg-white/90 disabled:opacity-40 lg:h-10"><LuDownload className="size-4" />Download PNG</button>
          </ActionBar>
          <button type="button" disabled={!sel?.pass || rec !== null} onClick={() => sel && void video(sel)} aria-live="polite" className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuVideo className="size-3.5" aria-hidden />{rec === null ? "Download video" : `Drawing the video… ${Math.round(rec * 100)}%`}</button>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" disabled={!sel?.pass} onClick={() => sel && void copy(sel)} className="flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuClipboardCopy className="size-3.5" />Copy</button>
            <button type="button" disabled={!sel} onClick={() => sel && void withPictures(sel, picture).then((layout) => openCardInDesign({ kit: stored, layout, name: `${CARD_LABEL[type]} · ${card?.hero ?? ""}`.slice(0, 48) }), () => toast.error("The scene could not be opened in Design"))} className="flex h-8 items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40"><LuPenTool className="size-3.5" />Open in Design</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
