"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuArrowRight, LuDownload, LuImagePlus, LuRotateCcw, LuWandSparkles } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { autoFixFrame, checkAll, type FrameReport } from "@/lib/design/checks";
import { carriedKit, kitChoices, kitFromStored, STUDIO_STORE_KEY, storedFromKit, type KitChoice } from "@/lib/design/kits";
import { describeDesign, designHref, lookOf } from "@/lib/design/library";
import type { Doc } from "@/lib/design/model";
import { keepBatch, listBatches, listDesigns, loadDesign, saveDesign, undoBatch, type RebrandBatch, type Stored } from "@/lib/design/storage";
import { SAMPLE_KIT, type Kit } from "@/lib/kit";
import { rebrandDoc } from "@/lib/rebrand";
import { cleanKit } from "@/lib/studio-store";
import { deliver } from "../ar/capture";
import { freshLook } from "../design/thumb";
import { saveBlob, slug, zipBlobs } from "../export";
import { FONT_VAR } from "../render";
import { oldVsNewCard } from "./card";
import { rebrandPicture, type PictureResult } from "./pictures";

type From = { key: string; name: string; kit: Kit; recs: Stored[]; libraryId: string | null };
type Row = { id: string; name: string; before: Stored; beforeThumb: string | null; after: Doc; afterThumb: string | null; reports: FrameReport[]; w: number; h: number };

const SAMPLE_LOGO = { ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" };
/** The kit a design was saved in: the copy it carries (the look before any edit in Studio), else the library's. */
function kitOf(rec: Stored, choices: KitChoice[]): Kit {
  const copy = cleanKit(rec.kit, SAMPLE_LOGO);
  return copy ? kitFromStored(copy) : carriedKit(rec, choices)?.kit ?? SAMPLE_KIT;
}
const failing = (r: Row) => r.reports.filter((x) => !x.pass);

export default function Rebrand() {
  const [choices, setChoices] = useState<KitChoice[]>([]);
  const [stored, setStored] = useState<Stored[] | "off" | null>(null);
  const [batches, setBatches] = useState<RebrandBatch[]>([]);
  const [fromKey, setFromKey] = useState(""), [toId, setToId] = useState("");
  const [rows, setRows] = useState<Row[]>([]), [drawing, setDrawing] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [pics, setPics] = useState<PictureResult[]>([]), [picsBusy, setPicsBusy] = useState(0);
  // What the last Apply moved, and the two kits as they were then: a kit changed in place reads as the new one afterwards.
  const [applied, setApplied] = useState<{ pairs: { before: string; after: string }[]; from: Kit; to: Kit } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const readAll = useCallback(async () => {
    const list = await listDesigns();
    if (!list) { setStored("off"); return; }
    setStored((await Promise.all(list.map((m) => loadDesign(m.id)))).filter((r): r is Stored => !!r));
    setBatches((await listBatches()) ?? []);
  }, []);
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* storage blocked: the ready-made kits are still there */ }
    setChoices(kitChoices(raw));
    void readAll();
  }, [readAll]);

  // Where designs can come from: each kit designs were saved in (as they saw it), then every other kit (for pictures).
  const froms = useMemo<From[]>(() => {
    if (!Array.isArray(stored) || !choices.length) return [];
    const groups = new Map<string, Stored[]>();
    for (const r of stored) groups.set(r.kitId ?? "none", [...(groups.get(r.kitId ?? "none") ?? []), r]);
    const used: From[] = [...groups].map(([key, recs]) => {
      const lib = choices.find((c) => c.id === key), kit = kitOf(recs[0], choices);
      return { key, name: lib?.name ?? kit.name, kit, recs, libraryId: lib?.id ?? null };
    });
    return [...used, ...choices.filter((c) => !groups.has(c.id)).map((c) => ({ key: c.id, name: c.name, kit: c.kit, recs: [], libraryId: c.id }))];
  }, [stored, choices]);
  const changedInStudio = (f: From) => { const lib = choices.find((c) => c.id === f.libraryId); return !!lib && f.recs.some((r) => lookOf(kitOf(r, choices)) !== lookOf(lib.kit)); };

  // First pick: a kit that changed in Studio since its designs were saved, else the kit with the most designs.
  useEffect(() => {
    if (!froms.length || froms.some((f) => f.key === fromKey)) return;
    const f = froms.find((x) => x.recs.length && changedInStudio(x)) ?? [...froms].sort((a, b) => b.recs.length - a.recs.length)[0];
    setFromKey(f.key);
    setToId(changedInStudio(f) ? f.libraryId! : (choices.find((c) => c.own && c.id !== f.key) ?? choices.find((c) => c.id !== f.key))!.id);
  }, [froms]); // eslint-disable-line react-hooks/exhaustive-deps

  const from = froms.find((f) => f.key === fromKey), to = choices.find((c) => c.id === toId);
  // Designs already in the new look (saved after the kit changed, or rebranded before) have nothing to move.
  const todo = useMemo(() => (from && to ? from.recs.filter((r) => from.key !== to.id || lookOf(kitOf(r, choices)) !== lookOf(to.kit)) : []), [from, to, choices]);

  // Before and after of each design, drawn one by one so the grid fills as it goes.
  useEffect(() => {
    if (!to) return;
    let live = true;
    setRows([]); setDrawing(true);
    void (async () => {
      const out: Row[] = [];
      for (const rec of todo) {
        const after = rebrandDoc(rec.doc, to.kit);
        const b = await freshLook(rec.doc, kitOf(rec, choices)), a = await freshLook(after, to.kit);
        if (!live) return;
        out.push({ id: rec.id, name: rec.meta.name, before: rec, beforeThumb: b.thumb, after, afterThumb: a.thumb, reports: Object.values(checkAll(after, to.kit)), w: rec.meta.w || 16, h: rec.meta.h || 9 });
        setRows([...out]);
      }
      setPicked(new Set(out.map((r) => r.id)));
      setDrawing(false);
    })();
    return () => { live = false; };
  }, [todo, to, choices]);

  async function fix(ids: string[]) {
    if (!to) return;
    const next = await Promise.all(rows.map(async (r) => {
      if (!ids.includes(r.id) || !failing(r).length) return r;
      const after = failing(r).reduce((d, x) => autoFixFrame(d, to.kit, x.frame), r.after);
      return { ...r, after, afterThumb: (await freshLook(after, to.kit)).thumb, reports: Object.values(checkAll(after, to.kit)) };
    }));
    setRows(next);
    const still = next.filter((r) => ids.includes(r.id) && failing(r).length).length;
    setNote(still ? `${still} still ${still === 1 ? "fails a check" : "fail a check"} Auto-fix can't settle (usually words too long for the new type). Open ${still === 1 ? "it" : "them"} in /design.` : "Fixed: every check passes.");
  }

  async function apply() {
    if (!from || !to) return;
    const chosen = rows.filter((r) => picked.has(r.id));
    if (!chosen.length) return;
    setBusy(true); setNote(null);
    const batch: RebrandBatch = { id: Date.now().toString(36), at: Date.now(), from: from.name, to: to.name, items: chosen.map((r) => ({ before: r.before, rev: r.before.meta.rev + 1 })) };
    // The old versions are stored before anything is written over, or nothing is.
    if (!(await keepBatch(batch))) { setBusy(false); setNote("This browser would not keep a copy of the old versions, so nothing was changed."); return; }
    const written: RebrandBatch["items"] = [];
    for (const r of chosen) {
      const reports = Object.fromEntries(r.reports.map((x) => [x.frame, x]));
      const res = await saveDesign({ id: r.id, doc: r.after, kitId: to.id, kit: storedFromKit(to.kit, to.id) },
        { savedAt: Date.now(), look: lookOf(to.kit), thumb: r.afterThumb, kitId: to.id, ...describeDesign(r.after, (id) => reports[id]) }, r.before.meta.rev);
      if (res.state === "saved") written.push({ before: r.before, rev: res.rev });
    }
    await keepBatch({ ...batch, items: written });
    setApplied({ pairs: chosen.filter((r) => written.some((w) => w.before.id === r.id)).map((r) => ({ before: r.beforeThumb ?? "", after: r.afterThumb ?? "" })), from: from.kit, to: to.kit });
    const left = chosen.length - written.length;
    setNote(`${written.length} ${written.length === 1 ? "design is" : "designs are"} now in ${to.name}.${left ? ` ${left} changed in another tab meanwhile and ${left === 1 ? "was" : "were"} left as ${left === 1 ? "it was" : "they were"}.` : ""} The old versions are kept: undo below.`);
    await readAll();
    setBusy(false);
  }

  async function undo(b: RebrandBatch) {
    setBusy(true);
    const r = await undoBatch(b);
    setNote(`${r.back} back as ${r.back === 1 ? "it was" : "they were"}.${r.copies ? ` ${r.copies} had been edited since, so the old ${r.copies === 1 ? "version comes" : "versions come"} back as a copy beside it.` : ""}${r.failed ? ` ${r.failed} could not be written; the old versions are still kept.` : ""}`);
    await readAll();
    setBusy(false);
  }

  async function addPictures(files: FileList | null) {
    if (!files?.length || !from || !to) return;
    const list = [...files].filter((f) => f.type.startsWith("image/")).slice(0, 12);
    setPicsBusy(list.length);
    for (const f of list) {
      try { const r = await rebrandPicture(f, applied?.from ?? from.kit, applied?.to ?? to.kit); setPics((p) => [r, ...p]); }
      catch { setNote(`${f.name} could not be read as a picture.`); }
      setPicsBusy((n) => n - 1);
    }
  }

  async function card() {
    if (!from || !to) return;
    const pairs = [...(rows.length ? rows.map((r) => ({ before: r.beforeThumb ?? "", after: r.afterThumb ?? "" })) : applied?.pairs ?? []), ...pics.map((p) => ({ before: p.before, after: p.afterUrl }))].filter((p) => p.before && p.after);
    setBusy(true);
    try { await deliver(await oldVsNewCard(applied?.from ?? from.kit, applied?.to ?? to.kit, pairs, { designs: rows.length || applied?.pairs.length || 0, posts: pics.length }), `${slug(to.name)}-old-vs-new.png`); }
    catch { setNote("The card could not be drawn in this browser."); }
    setBusy(false);
  }

  if (stored === null || !choices.length) return <div role="status" className="grid min-h-[30rem] place-items-center text-muted-foreground">Reading your designs…</div>;
  const fails = rows.filter((r) => failing(r).length);
  const field = "h-11 w-full rounded-xl bg-white/[0.06] px-3 text-[15px] ring-1 ring-white/10 outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70";

  return (
    <div className="space-y-10">
      {/* The two kits */}
      <section aria-label="Kits" className="grid grid-cols-1 items-end gap-4 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10 sm:p-5 md:grid-cols-[1fr_auto_1fr]">
        <label className="grid gap-2 text-sm text-muted-foreground">From the kit they were made in
          <select value={fromKey} onChange={(e) => { setFromKey(e.target.value); setNote(null); setApplied(null); }} className={field}>
            {froms.map((f) => <option key={f.key} value={f.key}>{f.name}{f.recs.length ? ` (${f.recs.length} ${f.recs.length === 1 ? "design" : "designs"})` : ""}{changedInStudio(f) ? ", changed in Studio" : ""}</option>)}
          </select>
          {from && <KitStrip kit={from.kit} />}
        </label>
        <LuArrowRight aria-hidden="true" className="mx-auto mb-14 hidden size-6 text-muted-foreground md:block" />
        <label className="grid gap-2 text-sm text-muted-foreground">To the new kit
          <select value={toId} onChange={(e) => { setToId(e.target.value); setNote(null); setApplied(null); }} className={field}>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.name}{c.own ? "" : " (ready-made)"}{from?.libraryId === c.id && from && changedInStudio(from) ? ", as it is in Studio now" : ""}</option>)}
          </select>
          {to && <KitStrip kit={to.kit} />}
        </label>
      </section>

      {/* Designs */}
      <section aria-labelledby="rb-designs" className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <h2 id="rb-designs" className="font-heading text-2xl font-extrabold tracking-tight">Saved designs</h2>
          {rows.length > 0 && (
            <label className="flex h-11 items-center gap-2.5 text-sm text-muted-foreground">
              <Checkbox checked={picked.size === rows.length ? true : picked.size ? "indeterminate" : false} onCheckedChange={(v) => setPicked(v === true ? new Set(rows.map((r) => r.id)) : new Set())} aria-label="Select every design" />
              {picked.size} of {rows.length} selected
            </label>
          )}
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            {fails.length > 0 && <Button variant="secondary" className="h-11 rounded-full" disabled={busy} onClick={() => void fix(fails.map((r) => r.id))}><LuWandSparkles aria-hidden="true" />Fix {fails.length} that fail</Button>}
            {(rows.length > 0 || !!applied?.pairs.length || pics.length > 0) && <Button variant="secondary" className="h-11 rounded-full" disabled={busy || drawing} onClick={() => void card()}><LuDownload aria-hidden="true" />Old vs new card</Button>}
            {rows.length > 0 && <Button className="h-11 rounded-full px-5" disabled={busy || drawing || !picked.size} onClick={() => void apply()}>Apply to {picked.size === rows.length ? "all" : picked.size}</Button>}
          </div>
        </div>
        {note && <p role="status" className="rounded-xl bg-orange-400/10 px-4 py-3 text-sm text-orange-100">{note}</p>}
        {stored === "off" ? <p className="text-muted-foreground">This browser does not let the page store anything, so there are no saved designs to read. Pictures below still work.</p>
          : !from?.recs.length ? <p className="text-muted-foreground">No designs were saved in {from?.name ?? "this kit"}. Pick another kit on the left, or bring old post pictures below.</p>
          : !todo.length ? <p className="text-muted-foreground">Every design saved in {from.name} is already in this look. Nothing to move.</p>
          : (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy={drawing}>
              {rows.map((r) => <DesignRow key={r.id} r={r} on={picked.has(r.id)} busy={busy} onPick={(v) => setPicked((s) => { const n = new Set(s); if (v) n.add(r.id); else n.delete(r.id); return n; })} onFix={() => void fix([r.id])} />)}
              {drawing && <li role="status" className="grid min-h-48 place-items-center rounded-2xl bg-white/[0.03] text-sm text-muted-foreground">Drawing {rows.length + 1} of {todo.length}…</li>}
            </ul>
          )}
        <p className="max-w-3xl text-sm text-muted-foreground">Colors follow their role (ground, accent, text), the type takes the new kit&apos;s faces, and the old logo is swapped for the new one in the same spot at the same size. My templates keep only layout and color roles, so they already draw in whichever kit you use: nothing to move there.</p>
      </section>

      {batches.length > 0 && (
        <section aria-labelledby="rb-undo" className="space-y-3">
          <h2 id="rb-undo" className="font-heading text-xl font-extrabold tracking-tight">Old versions kept</h2>
          <ul className="grid gap-2">
            {batches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white/[0.03] px-4 py-2.5 text-sm ring-1 ring-white/10">
                <span className="min-w-0 flex-1">{b.from} to {b.to} · {b.items.length} {b.items.length === 1 ? "design" : "designs"} · {new Date(b.at).toLocaleString()}</span>
                <Button variant="ghost" className="h-11 rounded-full" disabled={busy} onClick={() => void undo(b)}><LuRotateCcw aria-hidden="true" />Undo</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Pictures */}
      <section aria-labelledby="rb-pics" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="rb-pics" className="font-heading text-2xl font-extrabold tracking-tight">Old post pictures</h2>
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={(e) => { void addPictures(e.target.files); e.target.value = ""; }} />
          <Button variant="secondary" className="h-11 rounded-full sm:ml-auto" disabled={!!picsBusy} onClick={() => fileInput.current?.click()}><LuImagePlus aria-hidden="true" />{picsBusy ? `Working on ${picsBusy}…` : "Add pictures"}</Button>
          {pics.length > 1 && <Button variant="ghost" className="h-11 rounded-full" onClick={() => void zipBlobs(pics.map((p) => ({ name: `${slug(p.name.replace(/\.\w+$/, ""))}-${slug(to?.name ?? "new")}.png`, blob: p.after }))).then((z) => saveBlob(z, "rebranded-posts.zip"))}><LuDownload aria-hidden="true" />All as ZIP</Button>}
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">PNGs you already posted, done in your browser: the old kit&apos;s colors become the new kit&apos;s, role by role, soft edges included, and the old logo is found and swapped where it stands on a plain ground. What a picture can&apos;t get: words stay in the old typeface (they are pixels), photos and colors outside the old kit stay as they are, and a logo that is turned, cropped, recolored or standing on a photo is left in place. Nothing is uploaded.</p>
        {pics.length > 0 && (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pics.map((p) => (
              <li key={p.afterUrl} className="space-y-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10">
                <Pair before={p.before} after={p.afterUrl} name={p.name} />
                <ul className="space-y-1 text-[13px] leading-snug text-muted-foreground">{p.notes.map((n) => <li key={n}>{n}</li>)}</ul>
                <Button variant="secondary" className="h-11 rounded-full" onClick={() => saveBlob(p.after, `${slug(p.name.replace(/\.\w+$/, ""))}-${slug(to?.name ?? "new")}.png`)}><LuDownload aria-hidden="true" />Download</Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function KitStrip({ kit }: { kit: Kit }) {
  return (
    <span className="flex h-12 items-center gap-3 rounded-xl px-3" style={{ background: kit.colors.find((c) => c.role === "ground")?.value }}>
      <img src={kit.logo.src} alt="" className="h-7 max-w-24 object-contain" />
      <span className="flex gap-1.5">{kit.colors.map((c) => <span key={c.role} title={`${c.role} ${c.value}`} className="size-5 rounded-md ring-1 ring-white/15" style={{ background: c.value }} />)}</span>
      <span className="ml-auto text-lg font-extrabold" style={{ fontFamily: `var(${FONT_VAR[kit.type.display]})`, color: kit.colors.find((c) => c.role === "text")?.value }}>Aa</span>
    </span>
  );
}

function Pair({ before, after, name, ratio }: { before: string | null; after: string | null; name: string; ratio?: string }) {
  const img = (src: string | null, which: string) => (
    <figure className="min-w-0 space-y-1.5">
      <div className="overflow-hidden rounded-lg bg-black/40" style={{ aspectRatio: ratio }}>{src ? <img src={src} alt={`${name}, ${which.toLowerCase()}`} className="size-full object-contain" /> : <div className="grid size-full min-h-24 place-items-center text-xs text-muted-foreground">No picture</div>}</div>
      <figcaption className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">{which}</figcaption>
    </figure>
  );
  return <div className="grid grid-cols-2 gap-2">{img(before, "Before")}{img(after, "After")}</div>;
}

function DesignRow({ r, on, busy, onPick, onFix }: { r: Row; on: boolean; busy: boolean; onPick: (v: boolean) => void; onFix: () => void }) {
  const bad = failing(r), total = r.reports.reduce((a, x) => a + x.checks.length, 0), passed = r.reports.reduce((a, x) => a + x.passed, 0);
  const names = [...new Set(bad.flatMap((x) => x.checks.filter((c) => !c.pass).map((c) => c.name)))];
  return (
    <li className="space-y-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10 data-[off=true]:opacity-60" data-off={!on}>
      <label className="flex min-h-11 items-center gap-3">
        <Checkbox checked={on} onCheckedChange={(v) => onPick(v === true)} aria-label={`Rebrand ${r.name}`} />
        <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
        <Link href={designHref(r.id)} className="shrink-0 text-[13px] text-orange-300 underline underline-offset-2">Open</Link>
      </label>
      <Pair before={r.beforeThumb} after={r.afterThumb} name={r.name} ratio={`${r.w} / ${r.h}`} />
      {bad.length ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-amber-200">{passed}/{total} checks</span>
          <span className="min-w-0 flex-1 text-muted-foreground">{names.join(", ")} now {names.length === 1 ? "fails" : "fail"}</span>
          <Button variant="secondary" className="h-11 rounded-full" disabled={busy} onClick={onFix}><LuWandSparkles aria-hidden="true" />Fix</Button>
        </div>
      ) : <span className="inline-block rounded-full bg-emerald-400/15 px-2.5 py-1 text-[13px] text-emerald-200">{passed}/{total} checks pass</span>}
    </li>
  );
}
