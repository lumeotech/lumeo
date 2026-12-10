"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { LuCircleCheck, LuCircleMinus, LuCircleX, LuImageUp, LuLayoutTemplate, LuLoaderCircle, LuPenTool, LuSparkles, LuTrash2, LuX } from "react-icons/lu";
import { auditImage, overall, remakeHref, safeBox, sentenceOf, textLines, type AuditResult, type LogoHit, type Px } from "@/lib/audit";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import type { OcrLine } from "@/lib/figure-read";
import { FORMATS } from "@/lib/formats";
import { SAMPLE_KIT, type Kit } from "@/lib/kit";
import { planLayouts } from "@/lib/layout";
import { parseAnnouncement } from "@/lib/parse";
import { readPost, templateFromPost } from "@/lib/my-templates";
import { cn } from "@/lib/utils";
import { TEMPLATE_HANDOFF } from "../account/local";
import { KitSwitcher } from "../KitSwitcher";
import { readText } from "../proof/ocr";
import { layoutToBlob } from "../render";
import { findLogo } from "./findLogo";

/**
 * /audit: existing post images scored against a brand kit, all in this browser. Each image is drawn on a canvas
 * (at most 1600 px on its long side), its text read with the OCR from /check, the kit logo looked for by shape, and
 * the six checks run on its pixels (src/lib/audit.ts). Switching the kit re-scores without reading again.
 */

const MAX_IMAGES = 10;
const WORK = 1600;
type Item = {
  id: string; name: string; url: string; width: number; height: number; canvas: HTMLCanvasElement; px: Px;
  lines: OcrLine[] | null; error: string | null; logos: Record<string, LogoHit | null | undefined>;
};
const uid = () => Math.random().toString(36).slice(2, 10);

async function load(file: Blob, name: string): Promise<Item> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, WORK / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const px = { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
  return { id: uid(), name, url: URL.createObjectURL(file), width: canvas.width, height: canvas.height, canvas, px, lines: null, error: null, logos: {} };
}

/** Two demo posts drawn here: one made by Lumeo with the kit, one made elsewhere (off-kit colors, small text near the edge, 4:3). */
async function examples(kit: Kit): Promise<{ blob: Blob; name: string }[]> {
  const f = FORMATS.find((x) => x.id === "post-16x9")!;
  const layout = planLayouts(kit, f, parseAnnouncement("Weekend update: v2 is live"), 3).find((l) => l.pass);
  const out: { blob: Blob; name: string }[] = [];
  if (layout) out.push({ blob: await layoutToBlob(layout, kit.logo.src, { imageUrl: null, palette: kit.colors.map((c) => c.value), seed: 3, style: "calm" }), name: "Made with the kit.png" });
  const c = document.createElement("canvas");
  c.width = 1200; c.height = 900;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 1200, 900);
  g.addColorStop(0, "#2F6FDB"); g.addColorStop(1, "#22B8CF");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1200, 900);
  ctx.fillStyle = "#8FD3FF";
  ctx.font = "800 96px system-ui, sans-serif";
  ctx.fillText("Big sale today", 24, 110);
  ctx.font = "500 22px system-ui, sans-serif";
  ctx.fillText("Terms apply. Offer valid while supplies last, see site for details.", 24, 880);
  out.push({ blob: await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/png")), name: "Made elsewhere.png" });
  return out;
}

const STATUS_ICON = { pass: LuCircleCheck, fail: LuCircleX, na: LuCircleMinus };
const STATUS_COLOR = { pass: "text-emerald-300", fail: "text-rose-300", na: "text-muted-foreground" };

function Overlay({ item, r }: { item: Item; r: AuditResult }) {
  const s = safeBox(r.format, item.width, item.height);
  const bad = new Set(r.contrasts.filter((c) => c.ratio < c.min).map((c) => c.line));
  return (
    <svg viewBox={`0 0 ${item.width} ${item.height}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
      {r.formatOff <= 0.03 && <rect x={s.x0} y={s.y0} width={s.x1 - s.x0} height={s.y1 - s.y0} fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeDasharray="10 8" strokeWidth={Math.max(2, item.width / 400)} />}
      {r.lines.map((l, i) => <rect key={i} x={l.box.x0 - 4} y={l.box.y0 - 4} width={l.box.x1 - l.box.x0 + 8} height={l.box.y1 - l.box.y0 + 8} rx={6} fill="none" stroke={bad.has(l) ? "#fb7185" : "#34d399"} strokeWidth={Math.max(2, item.width / 320)} />)}
      {r.logo && <rect x={r.logo.box.x0 - 4} y={r.logo.box.y0 - 4} width={r.logo.box.x1 - r.logo.box.x0 + 8} height={r.logo.box.y1 - r.logo.box.y0 + 8} rx={6} fill="none" stroke="#fdba74" strokeWidth={Math.max(2, item.width / 320)} />}
    </svg>
  );
}

function ItemCard({ item, r, kitReady, kitId, onRemove, onTemplate }: { item: Item; r: AuditResult | null; kitReady: boolean; kitId: string | null; onRemove: () => void; onTemplate: () => void }) {
  const sentence = r ? sentenceOf(r.lines) : null;
  const busy = !item.error && (!item.lines || !kitReady);
  return (
    <li className="grid gap-4 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div className="space-y-2">
        <div className="relative overflow-hidden rounded-xl bg-black/40 ring-1 ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.url} alt={item.name} className="block w-full" />
          {r && <Overlay item={item} r={r} />}
        </div>
        <p className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate">{item.name}</span>
          <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 hover:text-foreground"><LuX className="size-3" />Remove</button>
        </p>
      </div>
      <div className="min-w-0 space-y-3">
        {item.error ? <p className="text-sm text-rose-300">{item.error}</p> : busy || !r ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><LuLoaderCircle className="size-4 animate-spin" />{item.lines ? "Looking for the kit logo…" : "Reading the text on the image…"}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-sm font-semibold", r.onBrand ? "bg-emerald-400/15 text-emerald-300" : r.score >= 0.5 ? "bg-amber-400/15 text-amber-300" : "bg-rose-400/15 text-rose-300")}>
                {r.passed}/{r.applicable}
              </span>
              <span className="text-sm font-medium">{r.onBrand ? "On brand" : `${r.applicable - r.passed} check${r.applicable - r.passed > 1 ? "s" : ""} failed`}</span>
              <span className="text-xs text-muted-foreground">· read as {r.format.name} ({r.format.size})</span>
            </div>
            <ul className="space-y-1.5">
              {r.checks.map((c) => {
                const Icon = STATUS_ICON[c.status];
                return (
                  <li key={c.name} className="flex gap-2 text-[13px] leading-snug">
                    <Icon className={cn("mt-0.5 size-4 shrink-0", STATUS_COLOR[c.status])} />
                    <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
                  </li>
                );
              })}
            </ul>
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Text read on the image ({r.lines.length} line{r.lines.length === 1 ? "" : "s"})</summary>
              {r.lines.length ? (
                <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] text-foreground/80">
                  {r.lines.map((l, i) => <li key={i}>{l.text} <span className="text-muted-foreground">· {Math.round(l.confidence)} %{r.contrasts.find((c) => c.line === l) ? ` · ${r.contrasts.find((c) => c.line === l)!.ratio.toFixed(1)}:1` : ""}</span></li>)}
                </ul>
              ) : <p className="mt-1 text-muted-foreground">No text the reader was sure of.</p>}
            </details>
            <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onTemplate} className="inline-flex h-8 items-center gap-2 rounded-lg bg-white/[0.06] px-3 text-xs font-medium ring-1 ring-white/10 transition hover:bg-white/[0.1]">
              <LuLayoutTemplate aria-hidden="true" className="size-3.5" />Make it my template
              <span className="font-normal text-muted-foreground">· its layout, in your kit, for future posts</span>
            </button>
            {!r.onBrand && sentence && (
              <Link href={remakeHref(sentence, r.format.id, kitId)} className="inline-flex h-8 items-center gap-2 rounded-lg bg-orange-400/15 px-3 text-xs font-medium text-orange-200 ring-1 ring-orange-400/30 transition hover:bg-orange-400/25">
                <LuPenTool className="size-3.5" />Fix it in /design
                <span className="font-normal text-orange-200/70">· remade with the kit as a {r.format.name}</span>
              </Link>
            )}
            </div>
          </>
        )}
      </div>
    </li>
  );
}

export default function BrandAudit() {
  const [choices, setChoices] = useState<KitChoice[]>([]);
  const [kitId, setKitId] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  // Kits: the studio's library plus the ready-made ones, kept in step with other tabs.
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* storage blocked */ }
    const list = kitChoices(raw);
    setChoices(list);
    setKitId(activeKitId(raw) ?? list[0]?.id ?? null);
    const onStorage = (e: StorageEvent) => { if (e.key === STUDIO_STORE_KEY) setChoices(kitChoices(e.newValue)); };
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("storage", onStorage); itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)); };
  }, []);
  const choice = choices.find((c) => c.id === kitId) ?? choices[0];
  const kit = choice?.kit ?? SAMPLE_KIT;
  const kitKey = choice?.id ?? "sample";

  const patch = (id: string, p: Partial<Item> | ((i: Item) => Partial<Item>)) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...(typeof p === "function" ? p(x) : p) } : x)));

  const add = useCallback(async (files: { blob: Blob; name: string }[]) => {
    const room = MAX_IMAGES - itemsRef.current.length;
    const take = files.filter((f) => /^image\/(png|jpeg|webp)$/.test(f.blob.type)).slice(0, Math.max(0, room));
    if (files.length > take.length) setNote(room <= 0 ? `An audit holds ${MAX_IMAGES} images. Remove some first.` : `Only PNG, JPEG or WebP, and ${MAX_IMAGES} images at most: ${files.length - take.length} left out.`);
    else setNote(null);
    for (const f of take) {
      let item: Item;
      try { item = await load(f.blob, f.name); } catch { setNote(`“${f.name}” could not be opened as an image.`); continue; }
      setItems((xs) => [...xs, item]);
      readText(item.canvas, item.width, item.height)
        .then((lines) => patch(item.id, { lines }))
        .catch((e) => { console.warn("audit: OCR failed", e); patch(item.id, { lines: [], error: null }); });
    }
  }, []);

  // The logo for the current kit, one image at a time (the slow part after the OCR).
  const inflight = useRef(new Set<string>());
  useEffect(() => {
    if (inflight.current.size) return;
    const todo = items.find((i) => i.lines && !i.error && !(kitKey in i.logos));
    if (!todo) return;
    const key = `${todo.id}:${kitKey}`;
    inflight.current.add(key);
    findLogo(todo.canvas, todo.width, todo.height, kit, textLines(todo.lines!).map((l) => l.box))
      .catch(() => null)
      .then((hit) => { inflight.current.delete(key); patch(todo.id, (i) => ({ logos: { ...i.logos, [kitKey]: hit } })); });
  }, [items, kit, kitKey]);

  const results = useMemo(() => items.map((i) => {
    const hit = i.logos[kitKey];
    return i.lines && !i.error && hit !== undefined ? auditImage(i.px, i.lines, hit, kit) : null;
  }), [items, kit, kitKey]);
  const done = results.filter((r): r is AuditResult => !!r);

  // My templates (update 37): the post's layout read from its pixels (an estimate), reviewed in /design before it is saved.
  const toTemplate = (item: Item, r: AuditResult) => {
    const reading = readPost(item.px, r.lines, r.logo?.box ?? null);
    const template = templateFromPost(reading, kit, item.name.replace(/\.[a-z0-9]+$/i, ""));
    // The post's own picture goes into its photo slot in Design; it only travels inside this browser.
    const b = reading.background.photo;
    let photo: string | null = null;
    if (b && b.x1 - b.x0 >= 8 && b.y1 - b.y0 >= 8) {
      const c = document.createElement("canvas");
      c.width = Math.round(b.x1 - b.x0); c.height = Math.round(b.y1 - b.y0);
      c.getContext("2d")?.drawImage(item.canvas, Math.round(b.x0), Math.round(b.y0), c.width, c.height, 0, 0, c.width, c.height);
      photo = c.toDataURL("image/jpeg", 0.86);
    }
    const save = (h: object) => sessionStorage.setItem(TEMPLATE_HANDOFF, JSON.stringify(h));
    try {
      try { save({ template, kitId: choice?.id ?? null, photo }); } catch { save({ template, kitId: choice?.id ?? null }); }
    } catch { setNote("This browser blocks storage, so the template cannot be opened in Design."); return; }
    window.location.assign("/design");
  };
  const total = overall(done);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void add([...(e.dataTransfer.files ?? [])].map((f) => ({ blob: f, name: f.name })));
  };
  const remove = (id: string) => setItems((xs) => { const x = xs.find((i) => i.id === id); if (x) URL.revokeObjectURL(x.url); return xs.filter((i) => i.id !== id); });
  const clear = () => { items.forEach((i) => URL.revokeObjectURL(i.url)); setItems([]); setNote(null); };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10">
        <span className="text-xs text-muted-foreground">Audit against</span>
        <KitSwitcher className="w-56" activeId={choice?.id ?? null} onPick={setKitId}
          items={choices.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))}
          footer={<Link href="/studio" className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:text-foreground">Edit kits in Studio</Link>} />
        <div className="flex-1" />
        {items.length > 0 && (
          <>
            <div className="text-right">
              <p className="font-heading text-2xl leading-none font-extrabold">{done.length ? `${total.score} %` : "…"}</p>
              <p className="text-[11px] text-muted-foreground">{done.length ? `${total.onBrand} of ${total.total} on brand` : "scoring"}{done.length < items.length ? ` · ${items.length - done.length} still reading` : ""}</p>
            </div>
            <button type="button" onClick={clear} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 text-xs hover:bg-white/[0.09]"><LuTrash2 className="size-3.5" />Clear</button>
          </>
        )}
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onPaste={(e) => void add([...e.clipboardData.files].map((f) => ({ blob: f, name: f.name || "Pasted image.png" })))}
        className={cn("flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-8 text-center transition", dragging ? "border-orange-400 bg-orange-400/10" : "border-white/15 bg-white/[0.02]")}
      >
        <LuImageUp className="size-7 text-muted-foreground" />
        <div className="space-y-1">
          <p className="text-sm font-medium">Drop up to {MAX_IMAGES} post images you already published</p>
          <p className="text-xs text-muted-foreground">PNG, JPEG or WebP. They are read on this device and never uploaded.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-9 items-center gap-2 rounded-lg bg-white/[0.08] px-3 text-sm font-medium hover:bg-white/[0.12]"><LuImageUp className="size-4" />Choose images</button>
          <button type="button" onClick={() => { void examples(kit).then((xs) => add(xs.map((x) => ({ blob: x.blob, name: x.name })))); }} className="inline-flex h-9 items-center gap-2 rounded-lg bg-orange-400/15 px-3 text-sm font-medium text-orange-200 ring-1 ring-orange-400/30 hover:bg-orange-400/25">
            <LuSparkles className="size-4" />Audit two examples
          </button>
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="Choose post images to audit" className="sr-only"
          onChange={(e) => { void add([...(e.target.files ?? [])].map((f) => ({ blob: f, name: f.name }))); e.target.value = ""; }} />
        {note && <p className="text-xs text-amber-300">{note}</p>}
      </div>

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((i, n) => <ItemCard key={i.id} item={i} r={results[n]} kitReady={i.logos[kitKey] !== undefined} kitId={choice?.id ?? null} onRemove={() => remove(i.id)} onTemplate={() => results[n] && toTemplate(i, results[n]!)} />)}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        An audit is an estimate from the pixels: text is read by OCR and the logo is matched by its shape, so a recolored or very small logo can be missed and blurry text misread.
        Colors count when they are kit colors or blends of two of them. The first image loads the reader (about 15 MB, once).
        &quot;Make it my template&quot; reads a post&apos;s layout the same way, so it is an estimate too: use it only for your team&apos;s own posts. The image is not kept; the template holds only where things go, in your kit.
      </p>
    </div>
  );
}
