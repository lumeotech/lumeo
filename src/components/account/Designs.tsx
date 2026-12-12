"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuCircleX, LuClapperboard, LuCopy, LuDownload, LuEllipsis, LuFileUp, LuSearch, LuTrash2, LuTrophy, LuType, LuX } from "react-icons/lu";
import type { IconType } from "react-icons";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Recent } from "@/lib/account";
import { designFile } from "@/lib/design/file";
import { carriedKit, type KitChoice } from "@/lib/design/kits";
import { designHref, designsFile, lookOf, parseDesigns, START_SEED, startHref, type DesignMeta } from "@/lib/design/library";
import { addDesign, deleteDesign, duplicateDesign, listDesigns, loadDesign, onDesignsChange, renameDesign, restoreDesign, setLook } from "@/lib/design/storage";
import { FORMATS, formatById } from "@/lib/formats";
import { planLayouts, VARIANT_LABEL } from "@/lib/layout";
import { MAX_TEXT, parseAnnouncement } from "@/lib/parse";
import { cn } from "@/lib/utils";
import { freshLook } from "../design/thumb";
import { saveBlob, slug } from "../export";
import LayoutSvg from "../LayoutSvg";

/** The designs of this browser on the dashboard: a post from one sentence, the grid, and the New design window. */

export const go = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-white disabled:opacity-50 md:min-h-10 [&>svg]:size-4";
export const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium transition-colors hover:bg-[#322c28] disabled:opacity-50 md:min-h-10 [&>svg]:size-4 [&>svg]:text-muted-foreground";
const field = "w-full rounded-xl bg-accent px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function Mark({ passed, total = 6, className }: { passed: number; total?: number; className?: string }) {
  const ok = passed === total, Icon = ok ? LuCheck : LuX;
  return <span className={cn("inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium", ok ? "text-emerald-300" : "text-rose-300", className)} title={ok ? "Passes every brand check" : `${total - passed} brand ${total - passed > 1 ? "checks need" : "check needs"} a fix`}><Icon aria-hidden="true" className="size-3.5" />{passed}/{total}</span>;
}

const rel = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
export function ago(t: number, now = Date.now()): string {
  const m = Math.round((t - now) / 60_000);
  if (m > -1) return "just now";
  if (m > -60) return rel.format(m, "minute");
  if (m > -1440) return rel.format(Math.round(m / 60), "hour");
  if (m > -43_200) return rel.format(Math.round(m / 1440), "day");
  return new Date(t).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
}

// ---- one sentence, drawn at once ----

const EXAMPLE = "v2 is live: exports are 3x faster";
/** Pick a layout and it opens as a new design. With nothing typed it shows an example, so a first visit has something to open. */
function Compose({ kit, ready }: { kit: KitChoice; ready: boolean }) {
  const [text, setText] = useState("");
  const words = useDeferredValue(text.trim() || EXAMPLE);
  const layouts = useMemo(() => {
    if (!ready) return null;
    try { return planLayouts(kit.kit, formatById("post-16x9")!, parseAnnouncement(words), START_SEED).filter((l) => l.pass).slice(0, 4); } catch { return []; }
  }, [kit, words, ready]);
  const bg = { imageUrl: null, palette: kit.kit.colors.map((c) => c.value), seed: START_SEED };
  return (
    <section aria-label="Start from a sentence" className="grid items-center gap-4 rounded-2xl bg-[#f4f1ea] p-4 text-[#171412] sm:p-6 xl:grid-cols-[minmax(280px,0.62fr)_minmax(0,1fr)] xl:gap-7">
      <div>
        <label htmlFor="say" className="font-heading text-2xl font-extrabold tracking-tight">What happened?</label>
        <textarea id="say" rows={2} maxLength={MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} aria-describedby="say-hint"
          className="mt-2.5 mb-2 block w-full resize-none rounded-xl bg-white px-3.5 py-2.5 text-[17px] leading-snug outline-none placeholder:text-[#6d665e] focus-visible:ring-2 focus-visible:ring-[#b8400d]" />
        <p id="say-hint" aria-live="polite" className="text-[13px] text-[#5b544c]">
          {layouts && !layouts.length ? `No layout fits these words yet. Keep the headline under ${formatById("post-16x9")!.maxChars} characters.` : text.trim() ? `Drawn in the ${kit.name} kit. Pick a layout to edit it.` : `An example in the ${kit.name} kit. Write your own sentence, or open one.`}
        </p>
      </div>
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
        {(layouts ?? [0, 1, 2, 3]).map((l) => typeof l === "number" ? <li key={l} className="w-3/5 shrink-0 sm:w-auto"><div className="aspect-video rounded-lg bg-[#e4dfd4]" /><div className="h-7" /></li> : (
          <li key={l.variant} className="w-3/5 shrink-0 snap-start scroll-ml-4 sm:w-auto">
            <Link href={startHref({ sentence: words, format: "post-16x9", variant: l.variant, kitId: kit.id })} aria-label={`Open the ${VARIANT_LABEL[l.variant]} layout as a new design`}
              className="group block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#b8400d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f4f1ea]">
              <div className="overflow-hidden rounded-lg shadow-[0_10px_24px_-12px_rgba(0,0,0,0.55)] transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none">
                <LayoutSvg layout={l} logoSrc={kit.kit.logo.src} bg={bg} label="" />
              </div>
              <span className="mt-1.5 flex justify-between gap-1 text-[13px] font-medium"><span className="truncate">{VARIANT_LABEL[l.variant]}</span><Mark passed={l.checks.filter((c) => c.pass).length} total={l.checks.length} className="text-[#0c6b43]" /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- the grid ----

function Act({ icon: Icon, children, run, red }: { icon: IconType; children: React.ReactNode; run: () => void; red?: boolean }) {
  return <button type="button" onClick={run} className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-accent md:min-h-9", red && "text-rose-300")}><Icon aria-hidden="true" className="size-4" />{children}</button>;
}

async function saveFile(id: string) {
  const d = await loadDesign(id);
  if (d) saveBlob(new Blob([designFile(d.doc, d.kit)], { type: "application/json" }), `${slug(d.doc.name)}.lumeo`);
}
async function remove(id: string, name: string) {
  const d = await deleteDesign(id);
  if (!d) return void toast.error(`"${name}" could not be deleted.`);
  toast(`Deleted "${name}"`, { duration: 10_000, action: { label: "Undo", onClick: () => { void restoreDesign(d).then((r) => { if (r.state !== "saved") toast.error(`"${name}" could not be put back.`); }); } } });
}

function DesignCard({ d }: { d: DesignMeta }) {
  const [name, setName] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const dots = useRef<HTMLButtonElement>(null);
  const format = d.format && formatById(d.format);
  function rename() {
    const next = name?.trim();
    setName(null);
    if (next && next !== d.name) void renameDesign(d.id, next).then((ok) => { if (!ok) toast.error("The new name could not be saved."); });
  }
  const act = (f: () => void) => () => { setMenu(false); f(); };
  return (
    <li className="min-w-0">
      <Link href={designHref(d.id)} aria-label={`Open ${d.name}`} className="relative grid aspect-[16/10] place-items-center overflow-hidden rounded-2xl bg-card p-3.5 transition-colors hover:bg-accent">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.thumb ? <span className="absolute inset-3.5 flex items-center justify-center"><img src={d.thumb} alt="" width={d.w} height={d.h} decoding="async" className="h-auto max-h-full w-auto max-w-full rounded-[5px]" /></span>
          : <span className="text-[13px] text-muted-foreground">{d.frames ? "Drawing…" : "Empty canvas"}</span>}
        {d.frames > 1 && <span className="absolute right-2.5 bottom-2.5 rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium">{d.frames} frames</span>}
      </Link>
      <div className="flex items-start gap-1 pt-2 pl-1">
        <div className="min-w-0 flex-1">
          {name === null ? <h3 className="flex h-6 items-center gap-2 text-[15px] font-semibold"><span className="truncate">{d.name}</span>{d.total > 0 && <Mark passed={d.passed} total={d.total} />}</h3>
            : <input autoFocus aria-label="Design name" value={name} maxLength={80} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} onBlur={rename}
                onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setName(null); }} className="-ml-1.5 h-8 w-full rounded-lg bg-accent px-1.5 text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-6 md:text-[15px]" />}
          <p className="truncate text-[13px] text-muted-foreground">{d.frames ? `${format ? format.name : "Custom size"} · ${d.w} × ${d.h}` : "No frames yet"}</p>
          <p className="text-[13px] text-muted-foreground">Edited {ago(d.savedAt)}</p>
        </div>
        <Popover open={menu} onOpenChange={setMenu}>
          <PopoverTrigger ref={dots} aria-label={`Actions for ${d.name}`} className="-mt-1 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground md:mt-0 md:size-9"><LuEllipsis aria-hidden="true" className="size-5" /></PopoverTrigger>
          <PopoverContent align="end" className="w-52 gap-0 p-1.5" onCloseAutoFocus={(e) => { if (name !== null) e.preventDefault(); }}>
            <Act icon={LuType} run={act(() => setName(d.name))}>Rename</Act>
            <Act icon={LuCopy} run={act(() => { void duplicateDesign(d.id).then((ok) => { if (!ok) toast.error("The design could not be copied. This browser's storage may be full."); }); })}>Duplicate</Act>
            <Act icon={LuDownload} run={act(() => void saveFile(d.id))}>Save a .lumeo file</Act>
            <Act icon={LuTrash2} red run={act(() => void remove(d.id, d.name))}>Delete</Act>
          </PopoverContent>
        </Popover>
      </div>
    </li>
  );
}

/** The designs of this browser, kept in step with other tabs. `null`: still reading; "off": the browser blocks storage. */
export function useDesigns(choices: KitChoice[], ready: boolean): DesignMeta[] | "off" | null {
  const [list, setList] = useState<DesignMeta[] | "off" | null>(null);
  const read = useCallback(() => void listDesigns().then((l) => setList(l ?? "off")), []);
  useEffect(() => { read(); return onDesignsChange(read); }, [read]);
  // A design that came from a file or the older editor has no picture yet, and an edited kit makes the old one wrong.
  const drawing = useRef(new Set<string>());
  useEffect(() => {
    if (!ready || !Array.isArray(list)) return;
    const stale = list.filter((d) => {
      const kit = choices.find((c) => c.id === d.kitId)?.kit, key = `${d.id}.${d.rev}.${kit ? lookOf(kit) : ""}`;
      if ((d.look && (!kit || lookOf(kit) === d.look)) || drawing.current.has(key)) return false;
      drawing.current.add(key);
      return true;
    });
    if (!stale.length) return;
    void (async () => {
      for (const d of stale) {
        const rec = await loadDesign(d.id), kit = rec && (carriedKit(rec, choices) ?? choices[0]);
        if (!rec || !kit) continue;
        await setLook(d.id, rec.meta.rev, await freshLook(rec.doc, kit.kit));
      }
      read();
    })();
  }, [list, choices, ready, read]);
  return list;
}

export function DesignsView({ kit, list, ready, recent }: { kit: KitChoice; list: DesignMeta[] | "off" | null; ready: boolean; recent: Recent[] }) {
  const [q, setQ] = useState(""), [fix, setFix] = useState(false);
  const all = Array.isArray(list) ? list : [], needsFix = all.filter((d) => d.passed < d.total).length;
  const shown = all.filter((d) => (!fix || d.passed < d.total) && d.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <Compose kit={kit} ready={ready} />
      <div className="mt-8 mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="font-heading text-3xl font-extrabold tracking-tight">Designs</h1>
        {needsFix > 0 && (
          <div role="group" aria-label="Show" className="flex gap-1">
            {([[false, "All"], [true, `Needs a fix (${needsFix})`]] as const).map(([v, label]) => <button key={label} type="button" aria-pressed={fix === v} onClick={() => setFix(v)} className="h-11 rounded-full px-4 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground md:h-9">{label}</button>)}
          </div>
        )}
        {all.length > 0 && (
          <label className="relative w-full sm:ml-auto sm:w-64">
            <LuSearch aria-hidden="true" className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a design" aria-label="Find a design" className={cn(field, "h-11 pl-10 md:h-10 md:text-sm")} />
          </label>
        )}
      </div>
      {list === null ? <p role="status" className="py-10 text-sm text-muted-foreground">Opening your designs…</p>
        : list === "off" ? <p role="alert" className="max-w-xl py-6 text-[15px] text-muted-foreground">This browser does not let Lumeo store designs, often because of a private window. You can still work in the editor: save a .lumeo file before you close it.</p>
        : !all.length ? <p className="max-w-xl py-6 text-[15px] text-muted-foreground">Nothing here yet. Write what happened in the box above and open a layout you like: it is saved here as soon as it opens, in this browser.</p>
        : shown.length ? <ul className="grid gap-x-5 gap-y-6 min-[560px]:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(236px,1fr))]">{shown.map((d) => <DesignCard key={d.id} d={d} />)}</ul>
        : <p className="py-6 text-[15px] text-muted-foreground">No design matches. <button type="button" onClick={() => { setQ(""); setFix(false); }} className="text-orange-300 underline underline-offset-4">Show all</button></p>}
      {all.length > 0 && <p className="mt-8 text-sm text-muted-foreground">Designs are saved in this browser only. To keep a copy or move them to another device, <button type="button" onClick={() => void exportDesigns(all)} className="text-orange-300 underline underline-offset-4">save them all to one file</button>.</p>}
      {recent.length > 0 && (
        <section aria-labelledby="recent" className="mt-14">
          <h2 id="recent" className="font-heading text-xl font-bold tracking-tight">Recent downloads</h2>
          <p className="mt-1 text-sm text-muted-foreground">The words and the receipt of each post or card you downloaded. The image itself is only on your device.</p>
          <ul className="mt-4 grid gap-1">
            {recent.map((r) => (
              <li key={`${r.at}-${r.file}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-1 py-2.5 text-sm">
                {r.pass ? <LuCheck role="img" aria-label="Every check passed" className="size-4 shrink-0 text-emerald-300" /> : <LuCircleX role="img" aria-label="A check failed" className="size-4 shrink-0 text-rose-300" />}
                <span className="min-w-0 flex-1 basis-40 truncate">{r.text || r.file}</span>
                <span className="text-[13px] text-muted-foreground">{r.kind === "card" ? "Card" : "Post"} · {formatById(r.format)?.name ?? r.format} · {r.kit} · {ago(r.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// ---- files ----

/** Opens .lumeo files: one design goes straight to the editor, a saved library fills the grid. */
async function openFiles(file: File, choices: KitChoice[]) {
  const found = file.size < 200_000_000 ? parseDesigns(await file.text()) : [];
  if (!found.length) return void toast.error("That file has no Lumeo design in it.");
  const ids: string[] = [];
  for (const d of found) {
    const id = await addDesign({ doc: d.doc, kit: d.kit, kitId: carriedKit({ kit: d.kit }, choices)?.id ?? null });
    if (!id) break;
    ids.push(id);
  }
  if (ids.length < found.length) return void toast.error(`${ids.length} of ${found.length} designs were added: this browser's storage is full or blocked.`);
  if (ids.length === 1) window.location.href = designHref(ids[0]);
  else toast(`Added ${ids.length} designs.`);
}
async function exportDesigns(list: DesignMeta[]) {
  const all = (await Promise.all(list.map((d) => loadDesign(d.id)))).filter((d) => !!d);
  saveBlob(new Blob([designsFile(all)], { type: "application/json" }), `lumeo-designs-${all.length}.lumeo`);
}

// ---- New design ----

export function NewDesign({ kit, choices, onClose }: { kit: KitChoice; choices: KitChoice[]; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <Dialog title="New design" onClose={onClose} wide>
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">In the {kit.name} kit. Every design is checked against it while you work.</p>
      <form onSubmit={(e) => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get("t")).trim(); if (t) window.location.href = startHref({ sentence: t, format: "post-16x9", kitId: kit.id }); }}>
        <label htmlFor="new-say" className="text-sm font-semibold">Start from a sentence</label>
        <div className="mt-2 flex flex-wrap gap-2">
          <input id="new-say" name="t" maxLength={MAX_TEXT} required placeholder="Weekend update: v2 is live" className={cn(field, "h-11 min-w-0 flex-1 basis-56")} />
          <button type="submit" className={cn(go, "min-h-11 max-sm:w-full md:min-h-11")}>Lay it out</button>
        </div>
      </form>
      <h3 className="mt-6 text-sm font-semibold">Or pick a format</h3>
      <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(118px,1fr))]">
        {FORMATS.filter((f) => f.text).map((f) => {
          const s = Math.min(54 / f.width, 40 / f.height);
          return (
            <li key={f.id}>
              <Link href={startHref({ format: f.id, kitId: kit.id })} className="flex h-full flex-col items-center rounded-xl px-1 pt-3 pb-2.5 text-center transition-colors hover:bg-accent">
                <span className="mb-1.5 grid h-11 place-items-center"><span className="block rounded-[3px]" style={{ width: f.width * s, height: f.height * s, background: kit.kit.colors[1]?.value }} /></span>
                <span className="text-[13px] font-semibold">{f.name}</span>
                <span className="text-xs text-muted-foreground">{f.width} × {f.height}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/studio?card=pnl" className={cn(quiet, "max-sm:w-full")}><LuTrophy aria-hidden="true" />A card with figures</Link>
        <Link href="/studio?card=video" className={cn(quiet, "max-sm:w-full")}><LuClapperboard aria-hidden="true" />A brand video</Link>
        <button type="button" onClick={() => file.current?.click()} className={cn(quiet, "max-sm:w-full")}><LuFileUp aria-hidden="true" />Open a .lumeo file</button>
        <input ref={file} type="file" accept=".lumeo,application/json,.json" aria-label="Open a .lumeo file" tabIndex={-1} className="sr-only"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void openFiles(f, choices).then(onClose); }} />
      </div>
    </Dialog>
  );
}

/** A window over the dashboard; a sheet from the bottom on phones. The browser keeps focus inside and closes it with Escape. */
export function Dialog({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className={cn("m-auto max-h-[92dvh] w-[min(560px,calc(100vw-24px))] overflow-y-auto rounded-3xl bg-popover p-0 text-foreground backdrop:bg-black/70 max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none", wide && "w-[min(780px,calc(100vw-24px))]")}>
      <div className="p-5 sm:p-6">
        <header className="mb-5 flex items-center gap-2">
          <h2 className="min-w-0 flex-1 font-heading text-2xl font-extrabold tracking-tight">{title}</h2>
          <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"><LuX aria-hidden="true" className="size-5" /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

