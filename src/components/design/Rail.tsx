"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  LuArrowLeft, LuCalendarDays, LuChartColumn, LuChevronDown, LuGem, LuLanguages, LuLayers, LuLayoutTemplate, LuLink2, LuListPlus, LuLoaderCircle, LuPalette, LuPencilLine, LuSlidersHorizontal, LuSmartphone, LuSparkles, LuTrophy, LuX,
} from "react-icons/lu";
import type { IconType } from "react-icons";
import { cleanSymbol } from "@/lib/agent";
import { sentenceOf, type Direction } from "@/lib/ai-guard";
import { aiPost, aiReady } from "@/lib/byok";
import { cardExample } from "@/lib/card-examples";
import { CARD_LABEL, planCard, type CardSpec, type CardType } from "@/lib/cards";
import { layoutToFrame, nextSpot, planFrame } from "@/lib/design/adapt";
import type { WeekHandoff } from "@/lib/design/calendar";
import type { ChainSource, Doc, FrameNode } from "@/lib/design/model";
import { sourceOf } from "@/lib/design/sizes";
import { templateOf } from "@/lib/design/video-templates";
import { canRelay, engineVariant, frameSentence, layoutsFor, MAX_LINES, planLines, relayFrame, rewordFrame } from "@/lib/design/write";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import { textPair, type Kit } from "@/lib/kit";
import { VARIANT_LABEL, type Layout } from "@/lib/layout";
import { MAX_TEXT } from "@/lib/parse";
import { EXAMPLE_TX, type ProofEvent } from "@/lib/proof";
import { POST_TEMPLATES, type PostTemplate } from "@/lib/templates";
import { cn } from "@/lib/utils";
import AgentPanel from "../AgentPanel";
import CardForm, { READY_CARDS } from "../cards/CardForm";
import ChartPanel from "./ChartPanel";
import LanguagePanel from "./LanguagePanel";
import OwnKey from "../OwnKey";
import MaterialsPanel from "./MaterialsPanel";
import MyTemplatesPanel from "./MyTemplatesPanel";
import VideoTemplatesPanel from "./VideoTemplatesPanel";
import { Seg } from "./Panels";
import { Pick, Picks } from "./Pick";
import WeekPlanner from "./WeekPlanner";

/**
 * The editor's left side: a rail of panels, each one way to put something on the canvas. Write turns a sentence into
 * layouts (and holds the AI art director, the chain and several posts at once), Templates and Cards are picked by
 * looking at them in the kit, Languages copies a frame, Kit shows what layers may use and Layers is the tree. A panel
 * stays as it was left: it is hidden, not thrown away, so a half-filled card or a watched token is still there.
 */

export type PanelId = "write" | "kit" | "templates" | "materials" | "devices" | "cards" | "languages" | "layers";
const RAIL: { id: PanelId; label: string; icon: IconType }[] = [
  { id: "write", label: "Write", icon: LuPencilLine }, { id: "kit", label: "Kit", icon: LuPalette }, { id: "templates", label: "Templates", icon: LuLayoutTemplate },
  { id: "materials", label: "Materials", icon: LuGem }, { id: "devices", label: "Devices", icon: LuSmartphone },
  { id: "cards", label: "Cards", icon: LuTrophy }, { id: "languages", label: "Languages", icon: LuLanguages }, { id: "layers", label: "Layers", icon: LuLayers },
];

/** The rail itself: a column on the left, or a row at the bottom of a phone, where the frame's own properties join it. */
export function Rail({ panel, onPanel, mobile }: { panel: PanelId | "props" | null; onPanel: (p: PanelId | "props" | null) => void; mobile: boolean }) {
  const items: { id: PanelId | "props"; label: string; icon: IconType }[] = mobile ? [RAIL[0], { id: "props", label: "Design", icon: LuSlidersHorizontal }, ...RAIL.slice(1)] : RAIL;
  return (
    <nav aria-label="Panels" className={cn("z-20 flex shrink-0 bg-card", mobile ? "h-16 overflow-x-auto border-t border-white/[0.07] px-1 [scrollbar-width:none]" : "w-[76px] flex-col gap-1 overflow-y-auto border-r border-white/[0.07] px-1.5 py-2 [scrollbar-width:none]")}>
      {items.map((x) => {
        const on = panel === x.id;
        return (
          <button key={x.id} type="button" aria-pressed={on} onClick={() => onPanel(on ? null : x.id)}
            className={cn("grid shrink-0 justify-items-center gap-1 rounded-[10px] text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-400",
              mobile ? "min-w-[66px] flex-1 content-center" : "py-2", on ? "text-foreground" : "text-muted-foreground hover:text-foreground", on && !mobile && "bg-accent")}>
            <x.icon aria-hidden="true" className={cn("size-5", on && "text-orange-400")} />{x.label}
          </button>
        );
      })}
    </nav>
  );
}

// ---- small parts ----

const hint = "text-[13px] leading-snug text-muted-foreground";
const box = "w-full rounded-lg bg-white/[0.06] px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400/70";
const line = "flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium transition-colors hover:bg-white/[0.12] disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4";
const main = "flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-white disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4";

/** A part of a panel that opens when asked for. What is in it starts with the first opening and then stays. */
function Fold({ title, icon: Icon, open: force, children }: { title: string; icon: IconType; open?: boolean; children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (force && ref.current) ref.current.open = true; }, [force]);
  return (
    <details ref={ref} onToggle={(e) => { if (e.currentTarget.open) setSeen(true); }} className="group/fold border-t border-white/[0.07]">
      <summary className="flex h-11 cursor-pointer list-none items-center gap-2.5 px-4 text-sm font-medium hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-400 [&::-webkit-details-marker]:hidden">
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" /><span className="flex-1">{title}</span>
        <LuChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition-transform duration-150 group-open/fold:rotate-180 motion-reduce:transition-none" />
      </summary>
      {seen && children}
    </details>
  );
}

function FormatPick({ format, onFormat }: { format: FormatId; onFormat: (f: FormatId) => void }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><span className="shrink-0">New frames</span>
      <select value={format} onChange={(e) => onFormat(e.target.value as FormatId)} className="h-8 min-w-0 flex-1 rounded-lg bg-white/[0.06] px-2 text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70">
        {FORMATS.filter((f) => f.text).map((f) => <option key={f.id} value={f.id}>{f.name} · {f.width} × {f.height}</option>)}
      </select>
    </label>
  );
}

// ---- the panels ----

type Change = (d: Doc, group?: string, name?: string) => void;
type Shared = { doc: Doc; kit: Kit; frameId: string | null; onChange: Change; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void; onSeal: () => void };

export default function RailPanels({ panel, onClose, onVideo, weekHandoff, onWeekHandoffUsed, kitPanel, devicesPanel, layers, tries, ...s }: Shared & {
  panel: PanelId; onClose: () => void; onVideo: (first: string) => void; weekHandoff: WeekHandoff | null; onWeekHandoffUsed: () => void; kitPanel: ReactNode; devicesPanel: ReactNode; layers: ReactNode; tries: number;
}) {
  const { doc, kit, frameId, onChange, onSelect, onFocus } = s;
  const [seen, setSeen] = useState<PanelId[]>([panel]);
  if (!seen.includes(panel)) setSeen([...seen, panel]);
  const frame = frameId ? (doc.nodes[frameId] as FrameNode) : null;
  const [format, setFormat] = useState<FormatId>("post-16x9");
  const shown = frame?.format && formatById(frame.format)?.text ? frame.format : null;
  useEffect(() => { if (shown) setFormat(shown); }, [shown]);
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => { void aiReady().then(setAi); }, []);

  // The sentence box says what the selected frame says, and keeps its words when nothing is selected.
  const own = useMemo(() => (frameId ? frameSentence(doc, frameId) : null), [doc, frameId]);
  const [text, setText] = useState("");
  // The words of a video template's scene: they are not news for the next template.
  const [scene, setScene] = useState("");
  useEffect(() => { if (own !== null) { setText(own); setScene(templateOf(sourceOf(doc, frameId!)) ? own : ""); } }, [own, frameId]); // eslint-disable-line react-hooks/exhaustive-deps

  const [kind, setKind] = useState<"posts" | "video">("posts");
  const show = (r: { doc: Doc; id: string }, name?: string) => { onChange(r.doc, undefined, name); onSelect([r.id]); onFocus([r.id]); };
  const body = (id: PanelId): ReactNode => {
    switch (id) {
      case "write": return <WritePanel {...s} own={own} text={text} onText={setText} format={format} onFormat={setFormat} ai={ai} weekHandoff={weekHandoff} onWeekHandoffUsed={onWeekHandoffUsed} show={show} />;
      case "kit": return kitPanel;
      case "templates": return (
        <>
          <div className="px-4 pt-1 pb-4"><Seg label="Kind of template" value={kind} onChange={setKind} options={[["posts", "Posts"], ["video", "Video"]] as const} /></div>
          {kind === "video" ? (
            <VideoTemplatesPanel doc={doc} kit={kit} frameId={frameId} idea={text === scene ? "" : text} tries={tries} onChange={onChange} onSeal={s.onSeal}
              onAdd={(d, frames, name) => { onChange(d, undefined, name); onSelect([frames[0]]); onFocus(frames); onVideo(frames[0]); }} />
          ) : (
            <MyTemplatesPanel doc={doc} kit={kit} frameId={frameId} idea={text} onAdd={show} head={<FormatPick format={format} onFormat={setFormat} />}
              posts={<PostTemplates doc={doc} kit={kit} format={format} show={show} />} />
          )}
        </>
      );
      case "materials": return <MaterialsPanel doc={doc} kit={kit} frameId={frameId} show={show} tries={tries} />;
      case "devices": return devicesPanel;
      case "cards": return <CardsPanel {...s} format={format} onFormat={setFormat} show={show} />;
      case "languages": return <LanguagePanel doc={doc} kit={kit} frameId={frameId} ai={ai} onChange={onChange} onSelect={onSelect} onFocus={onFocus} />;
      case "layers": return layers;
    }
  };
  return (
    <>
      <header className="flex h-12 shrink-0 items-center justify-between pr-2 pl-4">
        <h2 className="font-heading text-lg font-bold tracking-tight">{RAIL.find((x) => x.id === panel)!.label}</h2>
        <button type="button" aria-label="Close panel" onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.07] hover:text-foreground max-md:size-11"><LuX aria-hidden="true" className="size-[18px]" /></button>
      </header>
      {seen.map((id) => <div key={id} hidden={id !== panel} className={cn("min-h-0 flex-1", id === "layers" ? "flex flex-col" : "overflow-y-auto [scrollbar-width:thin]")}>{body(id)}</div>)}
    </>
  );
}

type Show = (r: { doc: Doc; id: string }, name?: string) => void;

function WritePanel({ doc, kit, frameId, own, text, onText, format, onFormat, ai, onChange, onSelect, onFocus, onSeal, weekHandoff, onWeekHandoffUsed, show }: Shared & {
  own: string | null; text: string; onText: (t: string) => void; format: FormatId; onFormat: (f: FormatId) => void; ai: boolean | null; weekHandoff: WeekHandoff | null; onWeekHandoffUsed: () => void; show: Show;
}) {
  const frame = frameId ? (doc.nodes[frameId] as FrameNode) : null;
  const open = !!frameId && own !== null && canRelay(doc, frameId);
  // Is the frame still one of the layouts (a material block or background aside)? Then typing lays it out again; a frame
  // edited by hand adds a frame unless This frame is picked, and then typing changes its words in place.
  const variant = useMemo(() => (open && frameId ? engineVariant(doc, kit, frameId) : null), [open, doc, kit, frameId]);
  const [asked, setAsked] = useState<"this" | "new" | null>(null);
  useEffect(() => setAsked(null), [frameId]);
  const here = open && (asked ?? (variant ? "this" : "new")) === "this";

  const words = useDeferredValue(text);
  const fmt = here ? frame!.format! : format, seed = here ? frame!.seed : doc.roots.length + 7;
  const layouts = useMemo(() => layoutsFor(kit, fmt, words, seed), [kit, fmt, words, seed]);
  const scene = here ? frame!.scene : "glow";
  const drawn = useMemo(() => (scene ? layouts : layouts.map((l) => ({ ...l, usesBackground: false }))), [layouts, scene]);

  function type(v: string) {
    onText(v);
    const d = !here ? null : variant ? relayFrame(doc, kit, frameId!, v, variant) : rewordFrame(doc, kit, frameId!, v);
    if (d) onChange(d, `write-${frameId}`, "Edit sentence");
  }
  function pick(v: Layout["variant"]) {
    if (here) {
      const d = relayFrame(doc, kit, frameId!, text, v);
      if (d) onChange(d, undefined, `${VARIANT_LABEL[v]} layout`);
      return;
    }
    const r = planFrame(doc, kit, text, fmt, { variant: v, strict: true, seed });
    if (r) show(r);
  }
  const add = (sentence: string, v: string | null, tx?: Omit<ChainSource, "kind">) => {
    const r = planFrame(doc, kit, sentence, format, { variant: v, tx });
    if (r) show(r);
    return !!r;
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-3 px-4 pt-1 pb-5">
        <div>
          <div className="flex justify-between text-[13px]"><label htmlFor="dz-say" className="font-semibold">What happened?</label><span className="text-xs text-muted-foreground tabular-nums">{text.length}/{MAX_TEXT}</span></div>
          <textarea id="dz-say" rows={3} maxLength={MAX_TEXT} value={text} onChange={(e) => type(e.target.value)} onBlur={onSeal} placeholder="Season 2 is open: 40 new quests" aria-describedby="dz-say-hint" className={cn(box, "mt-2 resize-none text-[15px] leading-snug max-md:text-base")} />
          <p id="dz-say-hint" aria-live="polite" className={cn(hint, "mt-1.5", words.trim() && !layouts.length && "text-rose-300")}>
            {words.trim() && !layouts.length ? `No layout has room for that. Keep the headline under ${formatById(fmt)!.maxChars} characters.` : !words.trim() ? "One sentence. The layouts show up here as you type." : "Numbers stay exactly as you type them."}
          </p>
        </div>
        {open && <Seg label="Where a layout goes" value={here ? "this" : "new"} onChange={setAsked} options={[["this", "This frame"], ["new", "New frame"]] as const} />}
        {here && !variant && <p className={hint}>You edited this frame by hand. Typing changes its words where they are; picking a layout replaces its layers (materials stay), and Undo brings them back.</p>}
        {!here && <FormatPick format={format} onFormat={onFormat} />}
        {drawn.length > 0 && (
          <Picks>
            {drawn.map((l) => <Pick key={l.variant} l={l} kit={kit} seed={seed} scene={scene ?? undefined} name={VARIANT_LABEL[l.variant]} on={here ? l.variant === variant && own === words : undefined}
              label={here ? `Use the ${VARIANT_LABEL[l.variant]} layout` : `Add a frame in the ${VARIANT_LABEL[l.variant]} layout`} onPick={() => pick(l.variant)} />)}
          </Picks>
        )}
      </div>
      <Fold title="AI art director" icon={LuSparkles}><ArtDirector kit={kit} format={format} ai={ai} add={add} /></Fold>
      <Fold title="From the chain" icon={LuLink2}><FromChain format={format} ai={ai} add={add} /></Fold>
      <Fold title="A week of posts" icon={LuCalendarDays} open={!!weekHandoff}>
        <WeekPlanner doc={doc} kit={kit} format={format} handoff={weekHandoff} onHandoffUsed={onWeekHandoffUsed} onChange={onChange} onSelect={onSelect} onFocus={onFocus} />
      </Fold>
      <Fold title="Several at once" icon={LuListPlus}>
        <SeveralLines doc={doc} kit={kit} format={format} onAdd={(r) => { onChange(r.doc, undefined, `Add ${r.ids.length} frames`); onSelect(r.ids); onFocus(r.ids); }} />
      </Fold>
    </>
  );
}

type Add = (sentence: string, variant: string | null, tx?: Omit<ChainSource, "kind">) => boolean;
const NO_ROOM = "Those words do not fit this format. Try another one.";

function ArtDirector({ kit, format, ai, add }: { kit: Kit; format: FormatId; ai: boolean | null; add: Add }) {
  const [idea, setIdea] = useState("");
  const [dirs, setDirs] = useState<Direction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function ask() {
    setBusy(true); setError(null); setDirs([]);
    try {
      const res = await aiPost("brief", { idea, format, brand: kit.name });
      const j = (await res.json()) as { directions?: Direction[]; error?: string };
      if (!res.ok || !j.directions) throw new Error(j.error ?? "The AI did not answer.");
      setDirs(j.directions);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 gap-2.5 px-4 pb-5">
      <p className={hint}>{ai === false ? "The AI is off here. Write the sentence above and pick a layout." : "Tell it the news in your own words. It writes three directions and keeps your numbers; the engine lays out the one you pick."}</p>
      <textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={3} maxLength={600} aria-label="Describe the news" placeholder="We opened season 2 with 40 new quests" className={cn(box, "resize-none")} />
      <button type="button" disabled={!ai || busy || idea.trim().length < 4} onClick={() => void ask()} className={main}>{busy ? <LuLoaderCircle aria-hidden="true" className="animate-spin" /> : <LuSparkles aria-hidden="true" />}Three directions</button>
      <OwnKey />
      {dirs.map((d, i) => (
        <button key={i} type="button" onClick={() => setError(add(sentenceOf(d), d.variant) ? null : NO_ROOM)} className="block w-full rounded-lg bg-white/[0.06] px-3 py-2.5 text-left transition-colors hover:bg-white/[0.1] focus-visible:ring-2 focus-visible:ring-orange-400/70 focus-visible:outline-none">
          <span className="block text-xs text-orange-300">{d.name} · {d.variant}</span>
          <span className="mt-0.5 block text-sm font-semibold">{d.headline}</span>
          {d.support && <span className="block text-[13px] text-foreground/80">{d.support}</span>}
          <span className="mt-1 block text-xs text-muted-foreground">{d.why}</span>
        </button>
      ))}
      {error && <p role="alert" className="text-[13px] text-rose-300">{error}</p>}
    </div>
  );
}

function FromChain({ format, ai, add }: { format: FormatId; ai: boolean | null; add: Add }) {
  const [tx, setTx] = useState("");
  const [events, setEvents] = useState<ProofEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function read(hash: string) {
    setBusy(true); setError(null); setEvents([]);
    try {
      const res = await fetch(`/api/proof/${hash.trim()}`);
      const j = (await res.json()) as { events?: ProofEvent[]; error?: string };
      if (!res.ok || !j.events) throw new Error(j.error ?? "Could not read that transaction.");
      if (!j.events.length) throw new Error("No burn or mint in that transaction.");
      setEvents(j.events);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="grid grid-cols-1 gap-2.5 px-4 pb-5">
      <p className={hint}>The figure is read from Robinhood Chain and locked. The frame carries the proof line and a QR to its proof page.</p>
      <input value={tx} onChange={(e) => setTx(e.target.value)} aria-label="Transaction hash" placeholder="0x… transaction hash" spellCheck={false} className={cn(box, "font-mono text-xs")} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy || !/^0x[0-9a-fA-F]{64}$/.test(tx.trim())} onClick={() => void read(tx)} className={main}>{busy && <LuLoaderCircle aria-hidden="true" className="animate-spin" />}Read it</button>
        <button type="button" disabled={busy} onClick={() => { setTx(EXAMPLE_TX); void read(EXAMPLE_TX); }} className={line}>Try an example</button>
      </div>
      {events.map((e) => (
        <div key={e.id} className="grid grid-cols-1 gap-2 rounded-lg bg-emerald-400/[0.09] p-3">
          <p className="text-sm font-semibold text-emerald-100">{e.mustRead} {e.kind === "burn" ? "burned" : "minted"}</p>
          <p className="font-mono text-[11px] break-all text-emerald-200/80">exact {e.exact} · block {e.block.toLocaleString("en-US")}</p>
          <button type="button" onClick={() => setError(add(e.sentence, "stack", { tx: e.tx, exact: e.exact, figure: e.figure, mustRead: e.mustRead, block: e.block, token: e.token.address }) ? null : NO_ROOM)} className={main}>Add as a frame</button>
        </div>
      ))}
      {error && <p role="alert" className="text-[13px] text-rose-300">{error}</p>}
      <h3 className="mt-3 text-[13px] font-semibold">Watch a token</h3>
      <AgentPanel watchOnly ai={!!ai} format={formatById(format)!}
        onUse={(text, _s, d) => setError(add(text, "stack", { tx: d.tx, exact: d.exact, figure: d.figure, mustRead: `${d.figure} ${cleanSymbol(d.token.symbol)}`, block: d.block, token: d.token.address }) ? null : NO_ROOM)} />
    </div>
  );
}

function SeveralLines({ doc, kit, format, onAdd }: { doc: Doc; kit: Kit; format: FormatId; onAdd: (r: { doc: Doc; ids: string[] }) => void }) {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState<string[]>([]);
  const n = text.split(/\r?\n/).filter((x) => x.trim()).length;
  function go() {
    const r = planLines(doc, kit, text, format);
    setFailed(r.failed);
    // What was laid out leaves the box; what did not fit stays in it to be shortened.
    if (r.ids.length) { onAdd(r); setText([...r.failed, ...text.split(/\r?\n/).filter((x) => x.trim()).slice(MAX_LINES)].join("\n")); }
  }
  return (
    <div className="grid grid-cols-1 gap-2.5 px-4 pb-5">
      <label htmlFor="dz-lines" className={hint}>One sentence per line. Each becomes a frame in its best layout, checked like any other.</label>
      <textarea id="dz-lines" value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder={"Weekend update: v2 is live\nCommunity call: this Friday"} className={cn(box, "resize-y leading-relaxed")} />
      {n > MAX_LINES && <p className="text-[13px] text-amber-300">The first {MAX_LINES} lines go in now. The rest stay here for the next round.</p>}
      <button type="button" disabled={!n} onClick={go} className={main}>Add {n > 1 ? `${Math.min(n, MAX_LINES)} frames` : "a frame"}</button>
      {failed.length > 0 && <p role="alert" className="text-[13px] text-rose-300">No layout has room for: {failed.join("; ")}. Shorten it and add it again.</p>}
    </div>
  );
}

function PostTemplates({ doc, kit, format, show }: { doc: Doc; kit: Kit; format: FormatId; show: Show }) {
  const list = useMemo(() => POST_TEMPLATES.map((t) => { const ls = layoutsFor(kit, format, t.sentence, 7); return { t, l: ls.find((l) => l.variant === t.variant) ?? ls[0] ?? null }; }), [kit, format]);
  function use(t: PostTemplate, l: Layout) {
    const r = planFrame(doc, kit, t.sentence, format, { variant: l.variant, scene: t.style, seed: 7, name: `${formatById(format)!.name} · ${t.name}` });
    if (r) show(r, `Add ${t.name}`);
  }
  return <Picks>{list.map(({ t, l }) => l && <Pick key={t.id} l={l} kit={kit} seed={7} scene={t.style} name={t.name} label={`Add the ${t.name} post: ${t.note}`} onPick={() => use(t, l)} />)}</Picks>;
}

function CardsPanel({ doc, kit, format, onFormat, onChange, onSelect, onFocus, show }: Shared & { format: FormatId; onFormat: (f: FormatId) => void; show: Show }) {
  const [type, setType] = useState<CardType | null>(null);
  const [open, setOpen] = useState(false);
  const [spec, setSpec] = useState<CardSpec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const types = READY_CARDS.filter((t) => t !== "announcement");
  const examples = useMemo(() => new Map(READY_CARDS.map((t) => { const s = cardExample(t, new Date(), textPair(kit).text); return [t, (s && planCard(kit, formatById("post-16x9")!, s).find((l) => l.pass)) ?? null]; })), [kit]);
  function add() {
    if (!spec || !type) return;
    const f = formatById(format)!, l = planCard(kit, f, spec).find((x) => x.pass);
    if (!l) { setError(`This card does not fit a ${f.name.toLowerCase()} in this kit. Try another format.`); return; }
    setError(null);
    show(layoutToFrame(doc, kit, l, nextSpot(doc), { name: `${CARD_LABEL[type]} · ${spec.hero}`.slice(0, 48), seed: 1 }));
  }
  return (
    <>
      <div hidden={open} className="px-4 pt-1 pb-5">
        <p className={cn(hint, "mb-3")}>A post built around one figure. These are examples; pick one to fill in yours.</p>
        <Picks>{types.map((t) => <Pick key={t} l={examples.get(t) ?? null} kit={kit} name={CARD_LABEL[t]} label={`Make a ${CARD_LABEL[t]} card`} onPick={() => { if (t !== type) { setType(t); setSpec(null); setError(null); } setOpen(true); }} />)}</Picks>
      </div>
      <div hidden={open}><Fold title="Chart from the chain" icon={LuChartColumn}><ChartPanel doc={doc} kit={kit} format={format} onChange={onChange} onSelect={onSelect} onFocus={onFocus} /></Fold></div>
      {type && (
        <div hidden={!open} className="grid grid-cols-1 gap-3 px-4 pb-5">
          <button type="button" onClick={() => setOpen(false)} className="flex min-h-9 items-center gap-2 justify-self-start text-[13px] text-muted-foreground hover:text-foreground max-md:min-h-11"><LuArrowLeft aria-hidden="true" className="size-4" />All cards</button>
          <h3 className="text-sm font-semibold">{CARD_LABEL[type]}</h3>
          <CardForm key={type} type={type} onSpec={setSpec} compact markColor={textPair(kit).text} />
          <FormatPick format={format} onFormat={onFormat} />
          <button type="button" disabled={!spec} onClick={add} className={main}>Add as a frame</button>
          {error && <p role="alert" className="text-[13px] text-rose-300">{error}</p>}
        </div>
      )}
    </>
  );
}
