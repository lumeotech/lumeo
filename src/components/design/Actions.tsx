"use client";

import { useEffect, useMemo, useState } from "react";
import { LuBox, LuCheck, LuDownload, LuFileArchive, LuFilm, LuHistory, LuLoaderCircle, LuRefreshCw, LuScanEye, LuShieldCheck } from "react-icons/lu";
import { MORE_SIZES, SIZES, sizeFamily, sizeFiles, sizeLabel, sizePlan, tweakedIn } from "@/lib/design/sizes";
import type { FrameReport } from "@/lib/design/checks";
import { GIF_DEFAULT } from "@/lib/design/gif";
import { flattenFrame, kitPalette } from "@/lib/design/flatten";
import { rootFrameOf, type ChainSource, type Doc, type FrameNode, type TextNode } from "@/lib/design/model";
import { formatById, type FormatId } from "@/lib/formats";
import type { Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { makeReceipt, shortHash, type Receipt } from "@/lib/receipt";
import { spokenTexts } from "@/lib/design/languages";
import { layoutToSvg } from "@/lib/svg";
import { cn } from "@/lib/utils";
import { saveBlob, slug, zipBlobs } from "../export";
import { layoutToBlob, type Background } from "../render";
import CaptionPanel from "../CaptionPanel";
import XPreview from "../XPreview";
import { captionCheck, fixCaptions, withCaptionChecks } from "@/lib/design/caption-look";
import { canMake3d, canMakeVideo, layoutToVideo } from "../video";
import { GifPanel, StickerPanel } from "./MotionExport";
import { Section } from "./Panels";
import { kept } from "../account/local";
import { dayLabel, weekCsv, weekFiles, weekFrames, weekTexts } from "@/lib/design/calendar";

function Btn({ onClick, disabled, children, primary, busy }: { onClick: () => void; disabled?: boolean; children: React.ReactNode; primary?: boolean; busy?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy}
      className={cn("flex h-8 items-center max-md:h-11 justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:opacity-40",
        primary ? "bg-primary font-semibold text-primary-foreground hover:bg-white" : "bg-white/[0.06] text-foreground/90 ring-1 ring-white/10 hover:bg-white/[0.1]")}>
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

export function ExportPanel({ doc, kit, frameId, report, reports, onFix, onEverySize, onUpdateSizes, onVideo, onFirstLook, onMaking }: { doc: Doc; kit: Kit; frameId: string | null; report: FrameReport | null; reports: Record<string, FrameReport>; onFix: () => void; onEverySize: (formats: FormatId[]) => void; onUpdateSizes: (reset: boolean) => void; onVideo?: () => void; onFirstLook?: () => void; onMaking?: () => void }) {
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
        // A brand material goes in the SVG as a picture (an SVG cannot run its shader).
        const { inlineMaterials } = await import("./material-render");
        const svg = layoutToSvg(await inlineMaterials(l, kit.logo.src), { palette: bg.palette, logoHref: await dataUrl(kit.logo.src) });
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
      for (const t of weekTexts(doc, files)) out.push({ name: t.path, blob: new Blob([t.text], { type: "text/plain" }) });
      out.push({ name: "week.csv", blob: new Blob([weekCsv(doc, files)], { type: "text/csv" }) });
      saveBlob(await zipBlobs(out), `${slug(doc.name)}-week-${week[0].day}.zip`);
    } catch (e) {
      setError((e as Error).message || "The export failed.");
    } finally { setBusy(null); }
  }

  const videoReports = useMemo(() => withCaptionChecks(doc, kit, reports), [doc, kit, reports]);
  const failing = doc.roots.filter((id) => reports[id] && !reports[id].pass).length;
  // One design in every size: the selected frame's family (its source and the copies made from it).
  const family = useMemo(() => (frameId && doc.nodes[frameId]?.type === "frame" && !doc.nodes[frameId].parent ? sizeFamily(doc, frameId) : null), [doc, frameId]);
  const members = family ? [family.source, ...family.copies] : [];
  const have = new Set(members.map((id) => (doc.nodes[id] as FrameNode).format));
  const [pick, setPick] = useState<FormatId[]>(SIZES);
  const [keepMoves, setKeepMoves] = useState(true);
  // On when the design already has a timeline; anyone can still ask for the video in every size.
  const [withVideo, setWithVideo] = useState(!!doc.video);
  const [withGif, setWithGif] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const moved = family ? family.copies.reduce((n, c) => n + tweakedIn(doc, c).length, 0) : 0;
  const missing = pick.filter((f) => !have.has(f));
  const videoToo = videoOk.flat && withVideo;

  async function sizesZip() {
    if (!family) return;
    setBusy("sizes"); setError(null);
    try {
      const { png, mp4, texts } = sizeFiles(doc, family.source, { video: videoToo || withGif });
      const out: { name: string; blob: Blob }[] = [], noRoom: string[] = [];
      for (const [i, p] of png.filter((x) => reports[x.frame]?.pass).entries()) {
        setStatus(`PNG ${i + 1} of ${png.length}`);
        out.push({ name: p.name, blob: await layoutToBlob(checkedLayout(doc, kit, p.frame, reports[p.frame]), kit.logo.src, bg) });
      }
      for (const t of texts) out.push({ name: t.name, blob: new Blob([t.text], { type: "text/plain" }) });
      if (mp4.length) {
        const v = await import("./video-render");
        const voice = doc.video?.voice ? await v.loadVoice(doc.video.voice.url) : null;
        for (const m of mp4) {
          const label = sizeLabel((doc.nodes[m.frame] as FrameNode).w, (doc.nodes[m.frame] as FrameNode).h).replace("x", ":");
          const own = sizePlan(doc, doc.video, m.frame);
          // Its captions are fitted to this size: another place or a panel where the original had none.
          const d = own?.scenes?.reduce((x, s) => fixCaptions(x, kit, s.frame), { ...doc, video: own } as Doc) ?? doc, plan = own && d.video;
          // A size whose scenes do not all pass is left out, as its PNG is.
          if (!plan?.scenes?.length || plan.scenes.some((s) => !reports[s.frame]?.pass)) continue;
          if (plan.scenes.some((s) => captionCheck(d, kit, s.frame)?.pass === false)) { noRoom.push(label); continue; }
          const player = await v.openPlayer(d, kit, plan, m.frame, voice);
          if (videoToo) {
            const made = await v.renderVideo(player, await v.mixSound(plan, player, voice, kit), (p) => setStatus(`Video ${label} ${Math.round(p * 100)}%`));
            out.push({ name: m.name.replace(/mp4$/, made.ext), blob: made.blob });
          }
          if (withGif) {
            const { videoGif } = await import("./gif-render");
            const made = await videoGif(player, GIF_DEFAULT.width, GIF_DEFAULT.fps, (p) => setStatus(`GIF ${label} ${Math.round(p * 100)}%`), true);
            out.push({ name: m.name.replace(/mp4$/, "gif"), blob: made.blob });
          }
        }
      }
      saveBlob(await zipBlobs(out), `${slug(doc.name)}-sizes.zip`);
      if (noRoom.length) setError(`The ZIP has no ${noRoom.join(" or ")} ${videoToo ? "video" : "GIF"}: its captions would cover the design. Move a layer in that size to make room, then download again.`);
    } catch (e) {
      setError((e as Error).message || "The export failed.");
    } finally { setBusy(null); setStatus(null); }
  }
  // The frame's words for its post text: the largest text is the headline, the next one the supporting line.
  const words = frame ? spokenTexts(Object.values(doc.nodes).filter((n): n is TextNode => n.type === "text" && !n.hidden && rootFrameOf(doc, n.id) === frame.id && !!n.text.trim())).sort((a, b) => b.size - a.size) : [];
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
            <p className="flex items-center gap-1.5 text-xs text-emerald-300"><LuShieldCheck className="size-3.5" />{report?.checks.length ?? 6}/{report?.checks.length ?? 6} checks · {Math.round(frame.w)} × {Math.round(frame.h)}</p>
            <div className="grid grid-cols-3 gap-1.5">
              <Btn primary busy={busy === "png"} onClick={() => run("png")}><LuDownload className="size-3.5" />PNG</Btn>
              <Btn busy={busy === "png2"} onClick={() => run("png2")}>PNG @2x</Btn>
              <Btn busy={busy === "svg"} onClick={() => run("svg")}>SVG</Btn>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {onVideo ? <Btn disabled={!videoOk.flat} onClick={onVideo}><LuFilm className="size-3.5" />Video</Btn>
                : <Btn busy={busy === "flat"} disabled={!wide || !videoOk.flat} onClick={() => run("flat")}><LuFilm className="size-3.5" />Video{busy === "flat" && progress !== null ? ` ${progress}%` : ""}</Btn>}
              <Btn busy={busy === "3d"} disabled={!videoOk.d3} onClick={() => run("3d")}><LuBox className="size-3.5" />3D video{busy === "3d" && progress !== null ? ` ${progress}%` : ""}</Btn>
            </div>
            {frame.children.some((c) => doc.nodes[c]?.type === "material" || doc.nodes[c]?.type === "device") && <p className="text-xs text-muted-foreground">SVG keeps each material and device as a picture inside the file; text and shapes stay vectors.</p>}
            <p className="text-xs text-muted-foreground">{onVideo ? "Video opens the timeline: your frames play as scenes, with motion, sound and an MP4 made in this browser. 3D puts this frame on a 16:9 stage for 5 s." : `Videos are 16:9, 5 s, made in this browser. ${wide ? "" : "Flat video needs a 16:9 frame; 3D puts any frame on a 16:9 stage."}`}</p>
          </div>
        )}
        {receipt && (
          <div className="rounded-md bg-emerald-500/10 px-2.5 py-2 text-xs text-emerald-200 ring-1 ring-emerald-400/20">
            <p className="flex items-center gap-1.5 font-medium"><LuCheck className="size-3.5" />{receipt.file}</p>
            <p className="mt-0.5 font-mono">sha256 {shortHash(receipt.sha256)} · {receipt.checks.filter((c) => c.pass).length}/{receipt.checks.length} checks</p>
            <button type="button" className="mt-1 underline underline-offset-2" onClick={() => saveBlob(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }), `${receipt.file}.receipt.json`)}>Save receipt</button>
          </div>
        )}
        {error && <p className="text-xs text-rose-300">{error}</p>}
      </Section>
      {frame && onMaking && (
        <Section title="Making-of">
          <p className="text-xs text-muted-foreground">Your own steps as a short video: the canvas fills in the way you built it and ends on the finished frame.</p>
          <Btn onClick={onMaking}><LuHistory className="size-3.5" />Play the making-of</Btn>
        </Section>
      )}
      {frame && onFirstLook && (
        <Section title="First look">
          <p className="text-xs text-muted-foreground">Estimate what people see first in this frame, and in what order, before you post it. It says when the logo or the button is buried and offers one fix.</p>
          <Btn onClick={onFirstLook}><LuScanEye className="size-3.5" />Check what people see first</Btn>
        </Section>
      )}
      <GifPanel doc={doc} kit={kit} frameId={frameId} reports={videoReports} />
      <StickerPanel kit={kit} />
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
        <Section title="Week" aside={<span className="font-mono text-[11px] text-muted-foreground">{week.length} day{week.length > 1 ? "s" : ""}</span>}>
          <ul className="space-y-0.5">
            {week.map(({ day, ids }) => {
              const ok = ids.filter((id) => reports[id]?.pass).length;
              return (
                <li key={day} className="flex items-center justify-between gap-2 text-xs">
                  <span>{dayLabel(day)}</span>
                  <span className={cn("font-mono text-[11px]", ok === ids.length ? "text-emerald-300" : "text-amber-300")}>{ok}/{ids.length} pass</span>
                </li>
              );
            })}
          </ul>
          <Btn primary busy={busy === "week"} disabled={!week.some((w) => w.ids.some((id) => reports[id]?.pass))} onClick={exportWeek}><LuFileArchive className="size-3.5" />Export the week (ZIP)</Btn>
          <p className="text-xs text-muted-foreground">One folder per day with a PNG of each passing frame and its post and alt text, and week.csv listing what goes out when. Frames that fail a check are left out until they pass.</p>
        </Section>
      )}
      {family && (
        <Section title="Every size" aside={family.copies.length > 0 ? <span className="font-mono text-[11px] text-muted-foreground">{members.length} sizes</span> : undefined}>
          <div role="group" aria-label="Sizes to make" className="grid grid-cols-3 gap-1.5">
            {[...SIZES, ...MORE_SIZES].map((id) => {
              const fm = formatById(id)!, made = have.has(id), on = made || pick.includes(id);
              return (
                <button key={id} type="button" aria-pressed={on} disabled={made} title={made ? `${fm.name} is on the canvas` : fm.name}
                  onClick={() => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
                  className={cn("flex min-h-11 flex-col items-center justify-center rounded-md px-1 py-1 text-center ring-1 transition md:min-h-10",
                    on ? "bg-primary/15 text-foreground ring-primary/60" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.08]", made && "opacity-60")}>
                  <span className="flex items-center gap-1 font-mono text-xs font-semibold">{made && <LuCheck aria-hidden="true" className="size-3" />}{sizeLabel(fm.width, fm.height).replace("x", ":")}</span>
                  <span className="text-[11px] leading-tight">{fm.name}</span>
                </button>
              );
            })}
          </div>
          <Btn primary disabled={!missing.length} onClick={() => onEverySize(missing)}>{missing.length ? `Make ${missing.length} size${missing.length > 1 ? "s" : ""}` : "Every picked size is made"}</Btn>
          {family.copies.length > 0 && (
            <>
              <ul className="space-y-0.5">
                {members.map((id) => {
                  const f = doc.nodes[id] as FrameNode, r = reports[id];
                  return (
                    <li key={id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate"><span className="font-mono">{sizeLabel(f.w, f.h).replace("x", ":")}</span> {f.name}{id === family.source ? " (original)" : ""}</span>
                      <span className={cn("shrink-0 font-mono text-[11px]", r?.pass ? "text-emerald-300" : "text-amber-300")}>{r ? `${r.passed}/${r.checks.length}` : "…"}</span>
                    </li>
                  );
                })}
              </ul>
              {members.some((id) => reports[id] && !reports[id].pass) && <p className="text-xs text-amber-200/90">A size below 6/6 is left out of the download until it passes. Open it and use Auto-fix, or shorten its words.</p>}
              <Btn onClick={() => onUpdateSizes(!keepMoves)}><LuRefreshCw className="size-3.5" />Update sizes from the original</Btn>
              {moved > 0 && (
                <label className="flex min-h-11 items-center gap-2 text-xs md:min-h-0">
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={keepMoves} onChange={(e) => setKeepMoves(e.target.checked)} />
                  Keep the {moved} layer{moved > 1 ? "s" : ""} you moved by hand
                </label>
              )}
              <Btn primary busy={busy === "sizes"} disabled={!members.some((id) => reports[id]?.pass)} onClick={sizesZip}><LuFileArchive className="size-3.5" />{busy === "sizes" && status ? status : "Download every size (ZIP)"}</Btn>
              {videoOk.flat && (
                <label className="flex min-h-11 items-center gap-2 text-xs md:min-h-0">
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={withVideo} onChange={(e) => setWithVideo(e.target.checked)} />
                  With the video as an MP4 in each size
                </label>
              )}
              <label className="flex min-h-11 items-center gap-2 text-xs md:min-h-0">
                <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={withGif} onChange={(e) => setWithGif(e.target.checked)} />
                With a GIF in each size, up to {GIF_DEFAULT.width} px wide
              </label>
            </>
          )}
          <p className="text-xs text-muted-foreground">{family.copies.length
            ? `Edit the original, then Update sizes to push its words to every size. The ZIP has a PNG per size, named by its shape, and the post text once${videoToo || withGif ? `, plus the ${[videoToo && "video", withGif && "GIF"].filter(Boolean).join(" and the ")} in each size` : ""}.`
            : "Each size is laid out again for its shape, keeps the kit and the words, and is checked and auto-fixed. They stay linked to this frame."}</p>
        </Section>
      )}
      <Section title="All frames">
        <Btn busy={busy === "zip"} disabled={!doc.roots.some((id) => reports[id]?.pass)} onClick={all}><LuFileArchive className="size-3.5" />PNG of every passing frame (ZIP)</Btn>
        {failing > 0 && <p className="text-xs text-muted-foreground">{failing} frame{failing > 1 ? "s" : ""} left out until {failing > 1 ? "they pass" : "it passes"}.</p>}
      </Section>
    </>
  );
}
