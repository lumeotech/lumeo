"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Player } from "@remotion/player";
import { LuCheck, LuLock, LuPlus, LuSparkles, LuTrash2, LuVideo, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { BV_FORMATS, type BvFormatId } from "@/lib/brand-video";
import { draftSlots, MAX_ROWS, PACES, planSeries, SERIES_TEMPLATE_LABEL, SLOT_MAX, TRANSITIONS, type Pace, type ProofRow, type Series, type Slots, type Transition } from "@/lib/brand-series";
import type { Kit } from "@/lib/kit";
import type { StoredKit } from "@/lib/studio-store";
import { cn } from "@/lib/utils";
import { slug } from "../export";
import { EXPORT_ON, exportVideo } from "./export-video";
import { SeriesVideo } from "./SeriesVideo";

const SERIES_KEY = "lumeo:series";
const SLOTS_KEY = "lumeo:series-slots";
const read = <T,>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? "") ?? fallback; } catch { return fallback; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode: the series lives for this visit */ } };

/** What a new series starts with, so the preview shows the format before anything is typed. */
const sampleSlots = (name: string): Slots => ({
  kicker: `${name} · Update 7`, line1: "Sync got", line2: "40% faster.", source: `${name} status`,
  rows: [
    { label: "Sync time", value: "1.2 s", href: null, from: "typed" },
    { label: "New chains", value: "3", href: null, from: "typed" },
    { label: "Holders", value: "12,400", href: null, from: "typed" },
  ],
  takeaway: "Your wallet opens before your coffee cools.", url: "", ca: "",
});

let aiCheck: Promise<boolean> | null = null;
const aiConfigured = () => (aiCheck ??= fetch("/api/ai/brief").then((r) => r.json()).then((x) => !!x.configured).catch(() => false));

const field = "w-full rounded-md bg-white/[0.05] px-2 text-xs text-foreground ring-1 ring-white/10 outline-none focus:ring-orange-400/50";
const Label = ({ children, count }: { children: ReactNode; count?: string }) => (
  <span className="flex justify-between text-[10px] text-muted-foreground"><span>{children}</span>{count && <span className="font-mono">{count}</span>}</span>
);
const Why = ({ lines }: { lines: string[] }) => (lines.length ? <span className="block text-[10px] leading-snug text-red-300">{lines.join(". ")}.</span> : null);

/**
 * Studio's Series mode (update 49b). A series is set up once for a kit: its template, pace and transition are locked
 * from then on. Each video of it only fills slots, and every box, size ladder and frame comes from planSeries, so the
 * writer can't move anything off the format. Text that doesn't fit steps down a size or is refused with the reason next
 * to its field. Series and their last slots are kept in this browser.
 */
export default function SeriesStudio({ kit, stored, className, modes }: { kit: Kit; stored: StoredKit; className?: string; modes: ReactNode }) {
  const [all, setAll] = useState<Series[]>(() => read<Series[]>(SERIES_KEY, []));
  const mine = all.filter((s) => s.kitId === stored.id);
  const [pick, setPick] = useState<string | null>(null);
  const series = mine.find((s) => s.id === pick) ?? mine[0] ?? null;
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<{ name: string; pace: Pace; transition: Transition }>({ name: "", pace: "standard", transition: "pixel" });

  const [slotsBy, setSlotsBy] = useState<Record<string, Slots>>(() => read<Record<string, Slots>>(SLOTS_KEY, {}));
  const slots = series ? slotsBy[series.id] ?? sampleSlots(kit.name) : null;
  const [format, setFormat] = useState<BvFormatId>("16x9");
  const [sentence, setSentence] = useState("");
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState(false);
  const [rec, setRec] = useState<number | null>(null);
  useEffect(() => { void aiConfigured().then(setAi); }, []);

  const plan = useMemo(() => (series && slots ? planSeries(kit, series, slots, format) : null), [kit, series, slots, format]);

  function saveSeries(list: Series[]) { setAll(list); write(SERIES_KEY, list); }
  function setSlots(next: Slots) {
    if (!series) return;
    const v = { ...slotsBy, [series.id]: next };
    setSlotsBy(v);
    write(SLOTS_KEY, v);
  }
  const set = (patch: Partial<Slots>) => slots && setSlots({ ...slots, ...patch });
  const setRow = (i: number, patch: Partial<ProofRow>) => slots && set({ rows: slots.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  function create() {
    const s: Series = { id: `s${Date.now().toString(36)}`, name: draft.name.trim().slice(0, 40) || `${kit.name} updates`, template: "data-update", kitId: stored.id, pace: draft.pace, transition: draft.transition };
    saveSeries([...all, s]);
    setPick(s.id);
    setCreating(false);
  }
  function remove() {
    if (!series || !window.confirm(`Delete the series "${series.name}"? Its last slots go with it. Videos you exported stay as they are.`)) return;
    saveSeries(all.filter((s) => s.id !== series.id));
    const { [series.id]: _gone, ...rest } = slotsBy;
    setSlotsBy(rest);
    write(SLOTS_KEY, rest);
    setPick(null);
  }

  /** One sentence → slots: the AI when it's set up (its rows checked against the sentence), else a plain split. */
  async function fill() {
    if (!slots || sentence.trim().length < 4) return;
    const keep = { source: slots.source, url: slots.url, ca: slots.ca };
    setBusy(true);
    try {
      if (ai) {
        const r = await fetch("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "slots", idea: sentence, brand: kit.name }) });
        const x = (await r.json()) as { slots?: Slots; dropped?: string[]; error?: string };
        if (r.ok && x.slots) {
          setSlots({ ...x.slots, ...keep });
          if (x.dropped?.length) toast.message("Some of the draft was left out", { description: `Dropped: ${x.dropped.join("; ")}. Values only come from your sentence.` });
          return;
        }
        toast.message("Filled without AI", { description: x.error ?? "The AI is not available right now." });
      }
      setSlots({ ...draftSlots(sentence, kit.name), ...keep });
    } catch {
      setSlots({ ...draftSlots(sentence, kit.name), ...keep });
    } finally { setBusy(false); }
  }

  async function exportMp4() {
    if (!plan || !series) return;
    setRec(0);
    try {
      await exportVideo("brand-series", SeriesVideo, { plan }, plan, `${slug(series.name)}-${format}.mp4`, setRec);
      toast.success("Downloaded", { description: `${plan.width} × ${plan.height} MP4, ${plan.frames / plan.fps} s, made in this browser` });
    } catch (e) {
      toast.error("The video could not be made in this browser", { description: (e as Error).message });
    } finally { setRec(null); }
  }

  const why = (re: RegExp) => plan?.reasons.filter((r) => re.test(r)) ?? [];
  const tall = plan ? plan.height > plan.width : false;

  const setup = (
    <div className="space-y-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">Set the format up once. After that, every video in the series uses the same layout, timing and moves, and you only write the words.</p>
      <label className="block space-y-1"><Label>Series name</Label>
        <input value={draft.name} maxLength={40} placeholder={`${kit.name} updates`} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} className={cn(field, "h-8")} />
      </label>
      <div className="space-y-1"><Label>Template</Label>
        <p className="rounded-md bg-white/[0.05] px-2 py-1.5 text-xs ring-1 ring-white/10">{SERIES_TEMPLATE_LABEL["data-update"]}: title, proof table, takeaway, end card</p>
      </div>
      {([["Pace", PACES, "pace"], ["Transition", TRANSITIONS, "transition"]] as const).map(([name, opts, key]) => (
        <div key={key} className="space-y-1">
          <Label>{name}</Label>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={name}>
            {Object.entries(opts).map(([id, v]) => (
              <button key={id} type="button" role="radio" aria-checked={draft[key] === id} onClick={() => setDraft((d) => ({ ...d, [key]: id }))}
                className={cn("min-h-9 rounded-lg px-2 py-1.5 text-xs ring-1 transition", draft[key] === id ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
                {typeof v === "string" ? v : v.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <button type="button" onClick={create} className="h-9 flex-1 rounded-full bg-white text-xs font-semibold text-black transition hover:bg-white/90">Create series</button>
        {mine.length > 0 && <button type="button" onClick={() => setCreating(false)} className="h-9 rounded-full px-3 text-xs text-muted-foreground ring-1 ring-white/10 hover:text-foreground">Cancel</button>}
      </div>
    </div>
  );

  return (
    <div className={cn("grid min-w-0 lg:grid-cols-[minmax(0,1fr)_340px]", className)}>
      <div className="flex min-h-[600px] min-w-0 flex-col bg-dots">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Video format">
            {BV_FORMATS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={format === f.id} onClick={() => setFormat(f.id)}
                className={cn("min-h-8 rounded-full px-3 py-1 text-xs ring-1 transition", format === f.id ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
                {f.label}
              </button>
            ))}
          </div>
          {plan && <span className="ml-auto font-mono text-[10px] text-muted-foreground">{plan.width} × {plan.height} · {plan.frames / plan.fps} s · lock {plan.lockId}</span>}
        </div>
        <div className="flex flex-1 items-start justify-center p-4 sm:p-8">
          {plan ? (
            <div className={cn("w-full overflow-hidden rounded-lg ring-1 ring-white/10", tall ? "max-w-[340px]" : format === "square" ? "max-w-[560px]" : "max-w-[900px]")}>
              <Player component={SeriesVideo} inputProps={{ plan }} durationInFrames={plan.frames} fps={plan.fps} compositionWidth={plan.width} compositionHeight={plan.height}
                controls loop clickToPlay style={{ width: "100%", aspectRatio: `${plan.width} / ${plan.height}` }} />
            </div>
          ) : (
            <p className="max-w-sm py-16 text-center text-sm text-muted-foreground">Set up a series for {kit.name} on the right. Every video in it will share one layout, one pace and one look.</p>
          )}
        </div>
        {plan && (
          <div className="space-y-1.5 border-t border-white/10 px-4 py-3 sm:px-5">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Checked on frames {plan.timeline.scenes.map((s) => s.key).join(", ")}, where each scene is at rest</p>
            {plan.checks.map((c) => (
              <p key={c.name} className="flex items-start gap-1.5 text-[11px]">
                {c.pass ? <LuCheck className="mt-0.5 size-3 shrink-0 text-emerald-400" aria-label="passes" /> : <LuX className="mt-0.5 size-3 shrink-0 text-red-400" aria-label="fails" />}
                <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
              </p>
            ))}
          </div>
        )}
      </div>

      <aside className="space-y-4 border-t border-white/10 bg-white/[0.02] p-5 lg:border-t-0 lg:border-l">
        {modes}
        {!series || creating ? setup : (
          <>
            <div className="space-y-2">
              <div className="flex items-end gap-2">
                <label className="block flex-1 space-y-1"><Label>Series</Label>
                  <select value={series.id} onChange={(e) => setPick(e.target.value)} className={cn(field, "h-8")}>
                    {mine.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => { setDraft({ name: "", pace: "standard", transition: "pixel" }); setCreating(true); }} aria-label="New series"
                  className="grid size-8 place-items-center rounded-full ring-1 ring-white/15 hover:bg-white/[0.06]"><LuPlus className="size-3.5" aria-hidden /></button>
                <button type="button" onClick={remove} aria-label="Delete this series"
                  className="grid size-8 place-items-center rounded-full text-muted-foreground ring-1 ring-white/10 hover:text-red-300"><LuTrash2 className="size-3.5" aria-hidden /></button>
              </div>
              <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <LuLock className="size-3 shrink-0" aria-hidden />Locked: {SERIES_TEMPLATE_LABEL[series.template]} · {PACES[series.pace].label} · {TRANSITIONS[series.transition]}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-white/10 pt-4">
              <label className="block space-y-1"><Label count={`${sentence.length}/600`}>Fill the slots from one sentence</Label>
                <textarea value={sentence} maxLength={600} rows={2} placeholder="Update 7: sync is 40% faster, 3 new chains and 12,400 holders" onChange={(e) => setSentence(e.target.value)}
                  className={cn(field, "resize-none py-1.5 text-sm")} />
              </label>
              <button type="button" onClick={() => void fill()} disabled={busy || sentence.trim().length < 4}
                className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-xs ring-1 ring-white/15 transition hover:bg-white/[0.06] disabled:opacity-40">
                <LuSparkles className="size-3.5" aria-hidden />{busy ? "Filling…" : ai ? "Fill with AI" : "Fill the slots"}
              </button>
              <p className="text-[10px] leading-relaxed text-muted-foreground">Values come only from your sentence, exactly as written. Edit anything below.</p>
            </div>

            {slots && (
              <div className="space-y-3 border-t border-white/10 pt-4" aria-live="polite">
                <label className="block space-y-1"><Label count={`${slots.kicker.length}/${SLOT_MAX.kicker}`}>Kicker</Label>
                  <input value={slots.kicker} maxLength={SLOT_MAX.kicker} onChange={(e) => set({ kicker: e.target.value })} className={cn(field, "h-8 font-mono uppercase")} />
                  <Why lines={why(/kicker/i)} />
                </label>
                <label className="block space-y-1"><Label>Headline, line 1</Label>
                  <input value={slots.line1} maxLength={SLOT_MAX.line} onChange={(e) => set({ line1: e.target.value })} className={cn(field, "h-8")} />
                  <Why lines={why(/^Headline line 1|^Write both headline/)} />
                </label>
                <label className="block space-y-1"><Label>Headline, line 2 (in your accent)</Label>
                  <input value={slots.line2} maxLength={SLOT_MAX.line} onChange={(e) => set({ line2: e.target.value })} className={cn(field, "h-8")} />
                  <Why lines={why(/^Headline line 2/)} />
                </label>
                <label className="block space-y-1"><Label>Source, over the table</Label>
                  <input value={slots.source} maxLength={SLOT_MAX.source} placeholder="Explorer · job 0x…" onChange={(e) => set({ source: e.target.value })} className={cn(field, "h-8 font-mono uppercase")} />
                  <Why lines={why(/source label/)} />
                </label>

                <fieldset className="space-y-2">
                  <legend className="text-[10px] text-muted-foreground">Proof rows (3 or 4)</legend>
                  {slots.rows.map((r, i) => (
                    <div key={i} className="space-y-1 rounded-md bg-white/[0.03] p-2 ring-1 ring-white/10">
                      <div className="flex gap-1.5">
                        <input value={r.label} maxLength={SLOT_MAX.label} aria-label={`Row ${i + 1} label`} placeholder="Label" onChange={(e) => setRow(i, { label: e.target.value })} className={cn(field, "h-8 flex-1")} />
                        <input value={r.value} maxLength={SLOT_MAX.value} aria-label={`Row ${i + 1} value`} placeholder="Value" onChange={(e) => setRow(i, { value: e.target.value, from: "typed" })} className={cn(field, "h-8 w-24 text-right font-mono")} />
                        <button type="button" onClick={() => set({ rows: slots.rows.filter((_, j) => j !== i) })} aria-label={`Remove row ${i + 1}`}
                          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:text-foreground"><LuX className="size-3.5" aria-hidden /></button>
                      </div>
                      <input value={r.href ?? ""} aria-label={`Row ${i + 1} source link`} placeholder="Source link (optional)" onChange={(e) => setRow(i, { href: e.target.value || null })} className={cn(field, "h-7 font-mono text-[11px]")} />
                      {r.from === "sentence" && <span className="block text-[10px] text-muted-foreground">Value taken word for word from your sentence</span>}
                      <Why lines={why(new RegExp(`^Row ${i + 1}\\b`))} />
                    </div>
                  ))}
                  {slots.rows.length < MAX_ROWS && (
                    <button type="button" onClick={() => set({ rows: [...slots.rows, { label: "", value: "", href: null, from: "typed" }] })}
                      className="flex min-h-8 w-full items-center justify-center gap-1.5 rounded-md text-xs text-muted-foreground ring-1 ring-white/10 ring-dashed hover:text-foreground">
                      <LuPlus className="size-3.5" aria-hidden />Add a row
                    </button>
                  )}
                  <Why lines={why(/^A proof table/)} />
                </fieldset>

                <label className="block space-y-1"><Label count={`${slots.takeaway.length}/${SLOT_MAX.takeaway}`}>Takeaway, on the color card</Label>
                  <textarea value={slots.takeaway} maxLength={SLOT_MAX.takeaway} rows={2} onChange={(e) => set({ takeaway: e.target.value })} className={cn(field, "resize-none py-1.5")} />
                  <Why lines={why(/takeaway/i)} />
                </label>
                <label className="block space-y-1"><Label>End card link (optional)</Label>
                  <input value={slots.url} maxLength={SLOT_MAX.url} placeholder="yourproject.xyz" onChange={(e) => set({ url: e.target.value })} className={cn(field, "h-8 font-mono")} />
                  <Why lines={why(/link is not/)} />
                </label>
                <label className="block space-y-1"><Label>Contract address (optional)</Label>
                  <input value={slots.ca} maxLength={SLOT_MAX.ca} placeholder="0x…" onChange={(e) => set({ ca: e.target.value.trim() })} className={cn(field, "h-8 font-mono text-[11px]")} />
                  <Why lines={why(/contract address|CA is not/)} />
                </label>
              </div>
            )}

            <div className="space-y-1.5 border-t border-white/10 pt-4">
              <button type="button" disabled={!plan?.pass || rec !== null || !EXPORT_ON} onClick={() => void exportMp4()} aria-live="polite"
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-white text-xs font-semibold text-black transition hover:bg-white/90 disabled:opacity-40">
                <LuVideo className="size-3.5" aria-hidden />{rec === null ? "Export MP4" : `Making the video… ${Math.round(rec * 100)}%`}
              </button>
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                {!EXPORT_ON ? "MP4 export is coming soon. The preview above is the exact video." : !plan?.pass ? "Export opens once every check passes." : "Made in this browser, frame by frame. Nothing is uploaded."}
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
