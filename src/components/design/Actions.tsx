"use client";

import { useEffect, useMemo, useState } from "react";
import { LuBox, LuCheck, LuDownload, LuFileArchive, LuFilm, LuLayoutTemplate, LuLink2, LuLoaderCircle, LuShieldCheck, LuSparkles } from "react-icons/lu";
import type { Direction } from "@/lib/ai-guard";
import { sentenceOf } from "@/lib/ai-guard";
import { adaptToAll, layoutToFrame, nextSpot, planFrame, X_FORMATS } from "@/lib/design/adapt";
import { CARD_LABEL, planCard, type CardSpec, type CardType } from "@/lib/cards";
import CardForm, { READY_CARDS } from "../cards/CardForm";
import type { FrameReport } from "@/lib/design/checks";
import { flattenFrame, kitPalette } from "@/lib/design/flatten";
import { rootFrameOf, type ChainSource, type Doc, type FrameNode, type TextNode } from "@/lib/design/model";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import { textPair, type Kit } from "@/lib/kit";
import { TEXT_VARIANTS, VARIANT_LABEL, type Layout } from "@/lib/layout";
import { POST_TEMPLATES, type PostTemplate } from "@/lib/templates";
import type { ProofEvent } from "@/lib/proof";
import { makeReceipt, shortHash, type Receipt } from "@/lib/receipt";
import { layoutToSvg } from "@/lib/svg";
import { cn } from "@/lib/utils";
import { saveBlob, slug, zipBlobs } from "../export";
import { layoutToBlob, type Background } from "../render";
import CaptionPanel from "../CaptionPanel";
import XPreview from "../XPreview";
import { canMake3d, canMakeVideo, layoutToVideo } from "../video";
import { Section } from "./Panels";
import WeekPlanner from "./WeekPlanner";
import LanguagePanel from "./LanguagePanel";
import ChartPanel from "./ChartPanel";
import MyTemplatesPanel from "./MyTemplatesPanel";
import { kept } from "../account/local";
import { dayLabel, weekCsv, weekFiles, weekFrames, type WeekHandoff } from "@/lib/design/calendar";

import { EXAMPLE_TX } from "@/lib/proof";

function Btn({ onClick, disabled, children, primary, busy }: { onClick: () => void; disabled?: boolean; children: React.ReactNode; primary?: boolean; busy?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy}
      className={cn("flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:opacity-40",
        primary ? "bg-orange-500/90 text-black hover:bg-orange-400" : "bg-white/[0.06] text-foreground/90 ring-1 ring-white/10 hover:bg-white/[0.1]")}>
      {busy && <LuLoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />}{children}
    </button>
  );
}

/** The frame as the Layout every export uses, with its checks attached (the receipt lists them). */
function checkedLayout(doc: Doc, kit: Kit, frameId: string, report: FrameReport): Layout {
  const { layout } = flattenFrame(doc, kit, frameId);
  return { ...layout, checks: report.checks.map(({ name, pass, detail, onFail }) => ({ name, pass, detail, onFail })), pass: report.pass };
}

/** The chain source of a frame made from a transaction (for its receipt). */
function chainSourceOf(doc: Doc, frameId: string): { chain: 4663; tx: string; block: number; token: string; exact: string } | null {
  const walk = (id: string): ChainSource | null => {
    const n = doc.nodes[id];
    if (n?.type === "text" && n.source?.kind === "figure") return n.source;
    if (n?.type === "frame") for (const c of n.children) { const s = walk(c); if (s) return s; }
    return null;
  };
  const s = walk(frameId);
  return s && s.block !== null && s.token ? { chain: 4663, tx: s.tx, block: s.block, token: s.token, exact: s.exact } : null;
}

async function dataUrl(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const blob = await (await fetch(src)).blob();
  return new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(blob); });
}

// ---- export ----------------------------------------------------------------------------------------------------

export function ExportPanel({ doc, kit, frameId, report, reports, onFix }: { doc: Doc; kit: Kit; frameId: string | null; report: FrameReport | null; reports: Record<string, FrameReport>; onFix: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoOk, setVideoOk] = useState({ flat: false, d3: false });
  useEffect(() => setVideoOk({ flat: canMakeVideo(), d3: canMakeVideo() && canMake3d() }), []);
  useEffect(() => { setReceipt(null); setError(null); }, [frameId]);

  const frame = frameId ? (doc.nodes[frameId] as FrameNode) : null;
  const bg: Background = { imageUrl: null, palette: kitPalette(kit), seed: 1 };
  const base = frame ? `${slug(doc.name)}-${slug(frame.name)}` : "";
  const wide = frame ? Math.abs(frame.w / frame.h - 16 / 9) < 0.01 : false;

  async function run(kind: "png" | "png2" | "svg" | "flat" | "3d") {
    if (!frame || !report?.pass) return;
    setBusy(kind); setError(null); setReceipt(null); setProgress(null);
    try {
      const l = checkedLayout(doc, kit, frame.id, report);
      let blob: Blob, file: string;
      if (kind === "svg") {
        const svg = layoutToSvg(l, { palette: bg.palette, logoHref: await dataUrl(kit.logo.src) });
        blob = new Blob([svg], { type: "image/svg+xml" });
        file = `${base}.svg`;
      } else if (kind === "png" || kind === "png2") {
        blob = await layoutToBlob(l, kit.logo.src, bg, { scale: kind === "png2" ? 2 : 1 });
        file = `${base}${kind === "png2" ? "@2x" : ""}.png`;
      } else {
        const v = await layoutToVideo(l, kit.logo.src, bg, { preset: "rise", seconds: 5, depth: kind === "3d" ? "3d" : "flat", onProgress: (p) => setProgress(Math.round(p * 100)) });
        blob = v.blob;
        file = `${base}${kind === "3d" ? "-3d" : ""}.${v.ext}`;
      }
      saveBlob(blob, file);
      setReceipt(kept(l, "post")(await makeReceipt({ file, blob, layout: l, kit: { name: kit.name, colors: kitPalette(kit), logoSrc: kit.logo.src || null }, background: { source: "drawn", style: frame.scene ?? "none", seed: frame.seed }, source: chainSourceOf(doc, frame.id) })));
    } catch (e) {
      setError((e as Error).message || "The export failed.");
    } finally {
      setBusy(null); setProgress(null);
    }
  }

  async function all() {
    const ids = doc.roots.filter((id) => reports[id]?.pass);
    if (!ids.length) return;
    setBusy("zip"); setError(null);
    try {
      const files = [];
      for (const id of ids) {
        const f = doc.nodes[id] as FrameNode;
        files.push({ name: `${String(files.length + 1).padStart(2, "0")}-${slug(f.name)}.png`, blob: await layoutToBlob(checkedLayout(doc, kit, id, reports[id]), kit.logo.src, bg) });
      }
      saveBlob(await zipBlobs(files), `${slug(doc.name)}.zip`);
    } catch (e) {
      setError((e as Error).message || "The export failed.");
    } finally { setBusy(null); }
  }

  // The content calendar (update 21): one folder per day, plus week.csv.
  const week = useMemo(() => weekFrames(doc), [doc]);
  async function exportWeek() {
    const { files } = weekFiles(doc, reports);
    if (!files.length) return;
    setBusy("week"); setError(null);
    try {
      const out = [];
      for (const f of files) out.push({ name: f.path, blob: await layoutToBlob(checkedLayout(doc, kit, f.frame, reports[f.frame]), kit.logo.src, bg) });
      out.push({ name: "week.csv", blob: new Blob([weekCsv(doc, files)], { type: "text/csv" }) });
      saveBlob(await zipBlobs(out), `${slug(doc.name)}-week-${week[0].day}.zip`);
    } catch (e) {
      setError((e as Error).message || "The export failed.");
    } finally { setBusy(null); }
  }

  const failing = doc.roots.filter((id) => reports[id] && !reports[id].pass).length;
  // The frame's words for its post text: the largest text is the headline, the next one the supporting line.
  const words = frame ? Object.values(doc.nodes).filter((n): n is TextNode => n.type === "text" && !n.hidden && rootFrameOf(doc, n.id) === frame.id && !!n.text.trim()).sort((a, b) => b.size - a.size) : [];
  const fmt = frame?.format ? formatById(frame.format) : null;
  // The frame as X will show it (update 20): flattened like the export, checks or not.
  const preview = useMemo(() => (frame ? flattenFrame(doc, kit, frame.id).layout : null), [doc, kit, frame]);
  const previewBg = useMemo<Background>(() => ({ imageUrl: null, palette: kitPalette(kit), seed: 1 }), [kit]);
  return (
    <>
      <Section title="Export frame">
        {!frame ? <p className="text-xs text-muted-foreground">Select a frame to export it.</p> : !report?.pass ? (
          <div className="space-y-2">
            <p className="text-xs text-rose-200/90">This frame breaks {(report?.checks.length ?? 6) - (report?.passed ?? 0)} of the kit&apos;s rules, so it cannot be downloaded yet.</p>
            <Btn primary onClick={onFix}>Auto-fix</Btn>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-[11px] text-emerald-300"><LuShieldCheck className="size-3.5" />{report?.checks.length ?? 6}/{report?.checks.length ?? 6} checks · {Math.round(frame.w)} × {Math.round(frame.h)}</p>
            <div className="grid grid-cols-3 gap-1.5">
              <Btn primary busy={busy === "png"} onClick={() => run("png")}><LuDownload className="size-3.5" />PNG</Btn>
              <Btn busy={busy === "png2"} onClick={() => run("png2")}>PNG @2x</Btn>
              <Btn busy={busy === "svg"} onClick={() => run("svg")}>SVG</Btn>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Btn busy={busy === "flat"} disabled={!wide || !videoOk.flat} onClick={() => run("flat")}><LuFilm className="size-3.5" />Video{busy === "flat" && progress !== null ? ` ${progress}%` : ""}</Btn>
              <Btn busy={busy === "3d"} disabled={!videoOk.d3} onClick={() => run("3d")}><LuBox className="size-3.5" />3D video{busy === "3d" && progress !== null ? ` ${progress}%` : ""}</Btn>
            </div>
            <p className="text-[11px] text-muted-foreground">Videos are 16:9, 5 s, made in this browser. {wide ? "" : "Flat video needs a 16:9 frame; 3D puts any frame on a 16:9 stage."}</p>
          </div>
        )}
        {receipt && (
          <div className="rounded-md bg-emerald-500/10 px-2.5 py-2 text-[11px] text-emerald-200 ring-1 ring-emerald-400/20">
            <p className="flex items-center gap-1.5 font-medium"><LuCheck className="size-3.5" />{receipt.file}</p>
            <p className="mt-0.5 font-mono">sha256 {shortHash(receipt.sha256)} · {receipt.checks.filter((c) => c.pass).length}/{receipt.checks.length} checks</p>
            <button type="button" className="mt-1 underline underline-offset-2" onClick={() => saveBlob(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }), `${receipt.file}.receipt.json`)}>Save receipt</button>
          </div>
        )}
        {error && <p className="text-[11px] text-rose-300">{error}</p>}
      </Section>
      {frame && report?.pass && words.length > 0 && (
        <Section title="Post text">
          <CaptionPanel className="bg-transparent p-0 ring-0" headline={words[0].text.replace(/\s+/g, " ")} support={words[1]?.text.replace(/\s+/g, " ") ?? null}
            formatId={fmt?.text ? fmt.id : "post-16x9"} formatName={fmt?.name ?? "Post image"} brand={kit.name === "Lumeo sample" ? null : kit.name}
            proof={!!chainSourceOf(doc, frame.id)} pass />
        </Section>
      )}
      {frame && preview && (
        <Section title="Preview on X">
          <XPreview expandable className="bg-transparent p-0 ring-0" layout={preview} kit={kit} bg={previewBg} text={words[0]?.text.replace(/\s+/g, " ") ?? ""} />
        </Section>
      )}
      {week.length > 0 && (
        <Section title="Week" aside={<span className="font-mono text-[10px] text-muted-foreground">{week.length} day{week.length > 1 ? "s" : ""}</span>}>
          <ul className="space-y-0.5">
            {week.map(({ day, ids }) => {
              const ok = ids.filter((id) => reports[id]?.pass).length;
              return (
                <li key={day} className="flex items-center justify-between gap-2 text-[11px]">
                  <span>{dayLabel(day)}</span>
                  <span className={cn("font-mono text-[10px]", ok === ids.length ? "text-emerald-300" : "text-amber-300")}>{ok}/{ids.length} pass</span>
                </li>
              );
            })}
          </ul>
          <Btn primary busy={busy === "week"} disabled={!week.some((w) => w.ids.some((id) => reports[id]?.pass))} onClick={exportWeek}><LuFileArchive className="size-3.5" />Export the week (ZIP)</Btn>
          <p className="text-[11px] text-muted-foreground">One folder per day with a PNG of each passing frame, and week.csv listing what goes out when. Frames that fail a check are left out until they pass.</p>
        </Section>
      )}
      <Section title="All frames">
        <Btn busy={busy === "zip"} disabled={!doc.roots.some((id) => reports[id]?.pass)} onClick={all}><LuFileArchive className="size-3.5" />PNG of every passing frame (ZIP)</Btn>
        {failing > 0 && <p className="text-[11px] text-muted-foreground">{failing} frame{failing > 1 ? "s" : ""} left out until {failing > 1 ? "they pass" : "it passes"}.</p>}
      </Section>
    </>
  );
}

// ---- Lumeo: AI art director, chain figures, every format --------------------------------------------------------

type Read = { events: ProofEvent[]; block: number | null } | null;

export function LumeoPanel({ doc, kit, frameId, weekHandoff, onWeekHandoffUsed, onChange, onSelect, onFocus }: {
  doc: Doc; kit: Kit; frameId: string | null; weekHandoff: WeekHandoff | null; onWeekHandoffUsed: () => void; onChange: (d: Doc) => void; onSelect: (ids: string[]) => void; onFocus: (ids: string[]) => void;
}) {
  const frame = frameId ? (doc.nodes[frameId] as FrameNode) : null;
  const [format, setFormat] = useState<FormatId>("post-16x9");
  useEffect(() => { if (frame?.format) setFormat(frame.format); }, [frame?.format]);
  const [idea, setIdea] = useState("");
  const [ai, setAi] = useState<boolean | null>(null);
  const [dirs, setDirs] = useState<Direction[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tx, setTx] = useState("");
  const [read, setRead] = useState<Read>(null);
  const [cardType, setCardType] = useState<CardType>("pnl");
  const [cardSpec, setCardSpec] = useState<CardSpec | null>(null);

  /** A card (update 31) planned in this kit and format, added as a frame: its figures, chart and proof QR as layers. */
  function addCard() {
    if (!cardSpec) return;
    const f = formatById(format)!;
    const l = planCard(kit, f, cardSpec).find((x) => x.pass);
    if (!l) { setError(`This card does not fit a ${f.name.toLowerCase()} in this kit. Try another format.`); return; }
    setError(null);
    const r = layoutToFrame(doc, kit, l, nextSpot(doc), { name: `${CARD_LABEL[cardType]} · ${cardSpec.hero}`.slice(0, 48), seed: 1 });
    onChange(r.doc);
    onSelect([r.id]);
    onFocus([r.id]);
  }

  useEffect(() => {
    fetch("/api/ai/brief").then((r) => r.json()).then((j: { configured?: boolean }) => setAi(!!j.configured)).catch(() => setAi(false));
  }, []);

  function add(sentence: string, variant: string | null, extra: { tx?: Omit<ChainSource, "kind"> } = {}) {
    const r = planFrame(doc, kit, sentence, format, { variant, ...extra });
    if (!r) { setError("That sentence does not fit this format. Try a shorter one."); return null; }
    onChange(r.doc);
    onSelect([r.id]);
    onFocus([r.id]);
    return r.id;
  }

  async function directions() {
    setBusy("ai"); setError(null); setDirs([]);
    try {
      const res = await fetch("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idea, format, brand: kit.name }) });
      const j = (await res.json()) as { directions?: Direction[]; error?: string };
      if (!res.ok || !j.directions) throw new Error(j.error ?? "The AI did not answer.");
      setDirs(j.directions);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  function layOut() {
    setError(null);
    let d = doc;
    const ids: string[] = [];
    for (const v of TEXT_VARIANTS) {
      const r = planFrame(d, kit, idea, format, { variant: v, strict: true, name: `${formatById(format)!.name} · ${VARIANT_LABEL[v]}` });
      if (r) { d = r.doc; ids.push(r.id); }
    }
    if (!ids.length) { setError("That sentence does not fit this format. Try a shorter one."); return; }
    onChange(d);
    onSelect(ids);
    onFocus(ids);
  }

  function fromTemplate(t: PostTemplate) {
    setError(null);
    const r = planFrame(doc, kit, t.sentence, format, { variant: t.variant, scene: t.style, name: `${formatById(format)!.name} · ${t.name}` });
    if (!r) { setError("That template does not fit this format."); return; }
    setIdea(t.sentence);
    onChange(r.doc);
    onSelect([r.id]);
    onFocus([r.id]);
  }

  async function readChain(hash: string) {
    setBusy("tx"); setError(null); setRead(null);
    try {
      const res = await fetch(`/api/proof/${hash.trim()}`);
      const j = (await res.json()) as { events?: ProofEvent[]; block?: number | null; error?: string };
      if (!res.ok || !j.events) throw new Error(j.error ?? "Could not read that transaction.");
      if (!j.events.length) throw new Error("No burn or mint in that transaction.");
      setRead({ events: j.events, block: j.block ?? null });
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  function addEvent(e: ProofEvent) {
    add(e.sentence, "stack", { tx: { tx: e.tx, exact: e.exact, figure: e.figure, mustRead: e.mustRead, block: e.block, token: e.token.address } });
  }

  function everyFormat() {
    if (!frameId) return;
    const r = adaptToAll(doc, kit, frameId);
    onChange(r.doc);
    onSelect(r.ids);
    onFocus([frameId, ...r.ids]);
  }

  return (
    <>
      <Section title="Format for new frames">
        <select value={format} onChange={(e) => setFormat(e.target.value as FormatId)} className="h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none">
          {FORMATS.filter((f) => f.text).map((f) => <option key={f.id} value={f.id}>{f.name} · {f.width} × {f.height}</option>)}
        </select>
      </Section>
      <MyTemplatesPanel doc={doc} kit={kit} frameId={frameId} idea={idea} onAdd={(r) => { onChange(r.doc); onSelect([r.id]); onFocus([r.id]); }} />
      <Section title="Templates">
        <div className="flex flex-wrap gap-1.5">
          {POST_TEMPLATES.map((t) => (
            <button key={t.id} type="button" onClick={() => fromTemplate(t)} title={`${t.note}: ${t.sentence}`}
              className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground ring-1 ring-white/10 transition hover:bg-white/[0.08] hover:text-foreground">
              {t.name}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground">A new frame in your kit with a starting sentence, its layout and background. Change the words on the canvas.</p>
      </Section>
      <Section title="AI art director" aside={ai === false ? <span className="text-[10px] text-muted-foreground">AI off here</span> : null}>
        <textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={2} maxLength={600} placeholder="One sentence: what are you announcing?"
          className="w-full resize-none rounded-md bg-white/[0.05] px-2 py-1.5 text-xs ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
        <div className="grid grid-cols-2 gap-1.5">
          <Btn primary busy={busy === "ai"} disabled={!ai || idea.trim().length < 4} onClick={directions}><LuSparkles className="size-3.5" />Three directions</Btn>
          <Btn disabled={idea.trim().length < 4} onClick={layOut}><LuLayoutTemplate className="size-3.5" />Lay it out</Btn>
        </div>
        {dirs.map((d, i) => (
          <button key={i} type="button" onClick={() => add(sentenceOf(d), d.variant)} className="block w-full rounded-md bg-white/[0.04] px-2.5 py-2 text-left ring-1 ring-white/10 hover:ring-orange-400/50">
            <span className="block text-[11px] text-orange-300">{d.name} · {d.variant}</span>
            <span className="block text-xs font-semibold">{d.headline}</span>
            {d.support && <span className="block text-[11px] text-muted-foreground">{d.support}</span>}
            <span className="mt-1 block text-[10px] text-muted-foreground">{d.why}</span>
          </button>
        ))}
        <p className="text-[11px] text-muted-foreground">Each direction becomes a frame laid out by the layout engine, with your numbers kept and all six checks passing. Then edit any layer.</p>
      </Section>
      <Section title="Card type">
        <select value={cardType} onChange={(e) => { setCardType(e.target.value as CardType); setCardSpec(null); }} className="h-8 w-full rounded-md bg-white/[0.05] px-2 text-xs ring-1 ring-white/10 outline-none" aria-label="Card type">
          {READY_CARDS.filter((t) => t !== "announcement").map((t) => <option key={t} value={t}>{CARD_LABEL[t]}</option>)}
        </select>
        <CardForm key={cardType} type={cardType} onSpec={setCardSpec} compact markColor={textPair(kit).text} />
        <Btn primary disabled={!cardSpec} onClick={addCard}><LuLayoutTemplate className="size-3.5" />Add as a frame</Btn>
      </Section>
      <WeekPlanner doc={doc} kit={kit} format={format} handoff={weekHandoff} onHandoffUsed={onWeekHandoffUsed} onChange={onChange} onSelect={onSelect} onFocus={onFocus} />
      <Section title="From a transaction">
        <input value={tx} onChange={(e) => setTx(e.target.value)} placeholder="Robinhood Chain tx hash (0x…)" spellCheck={false}
          className="h-8 w-full rounded-md bg-white/[0.05] px-2 font-mono text-[11px] ring-1 ring-white/10 outline-none focus:ring-orange-400/50" />
        <div className="grid grid-cols-2 gap-1.5">
          <Btn primary busy={busy === "tx"} disabled={!/^0x[0-9a-fA-F]{64}$/.test(tx.trim())} onClick={() => readChain(tx)}><LuLink2 className="size-3.5" />Read the chain</Btn>
          <Btn onClick={() => { setTx(EXAMPLE_TX); readChain(EXAMPLE_TX); }}>Try an example</Btn>
        </div>
        {read?.events.map((e) => (
          <div key={e.id} className="space-y-1.5 rounded-md bg-emerald-500/[0.07] px-2.5 py-2 ring-1 ring-emerald-400/20">
            <p className="text-xs font-semibold text-emerald-100">{e.mustRead} {e.kind === "burn" ? "burned" : "minted"}</p>
            <p className="font-mono text-[10px] text-emerald-200/70">exact {e.exact} · block {e.block.toLocaleString("en-US")}</p>
            <Btn primary onClick={() => addEvent(e)}>Add as a frame</Btn>
          </div>
        ))}
        <p className="text-[11px] text-muted-foreground">The figure is read from the chain and locked; the frame carries the proof line and a QR code to its proof page.</p>
      </Section>
      <ChartPanel doc={doc} kit={kit} format={format} onChange={onChange} onSelect={onSelect} onFocus={onFocus} />
      <Section title="Every format">
        <Btn disabled={!frame || !frame.format} onClick={everyFormat}>Make this frame in every X format</Btn>
        <p className="text-[11px] text-muted-foreground">{frame?.format ? `Adds ${X_FORMATS.filter((f) => f !== frame.format).map((f) => formatById(f)!.name).join(", ")}, each re-checked and auto-fixed.` : "Select a frame in a Lumeo format."}</p>
      </Section>
      <LanguagePanel doc={doc} kit={kit} frameId={frameId} ai={ai} onChange={onChange} onSelect={onSelect} onFocus={onFocus} />
      {error && <p className="px-3.5 py-2 text-[11px] text-rose-300">{error}</p>}
    </>
  );
}

