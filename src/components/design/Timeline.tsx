"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowLeft, LuArrowRight, LuDownload, LuLoaderCircle, LuMic, LuPause, LuPlay, LuX } from "react-icons/lu";
import { toast } from "sonner";
import type { FrameReport } from "@/lib/design/checks";
import { LABEL as NODE_LABEL, rootFrameOf, type Doc, type Node, type TextNode } from "@/lib/design/model";
import {
  ENTER_LABEL, EXITS, MUSIC, MUSIC_LABEL, TRANSITIONS, TRANSITION_LABEL, entersFor, enterSeconds, framesOutside, moveScene, motionsOf, planOf, timeline, tracksOf, withScenes,
  type Motion, type Scene, type VideoPlan,
} from "@/lib/design/timeline";
import { MAX_TEXT } from "@/lib/parse";
import type { Kit } from "@/lib/kit";
import { VOICES, type VoiceId } from "@/lib/video-assist";
import { cn } from "@/lib/utils";
import { assist } from "../brand-video/assist-jobs";
import { saveBlob, slug } from "../export";
import Captions from "./Captions";
import { VOICE_AT, loadVoice, mixSound, openPlayer, renderVideo, speechOf, type Player } from "./video-render";

const field = "h-11 rounded-lg bg-white/[0.05] px-2.5 text-[13px] ring-1 ring-white/10 outline-none focus-visible:ring-2 focus-visible:ring-orange-400";
const iconBtn = "grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-white/[0.07] hover:text-foreground focus-visible:outline-2 focus-visible:outline-orange-400 disabled:opacity-30";
const secs = (t: number) => `${t.toFixed(1)} s`;

/**
 * The video strip under the canvas: the frames play in order as scenes, each with a length and a transition; the
 * layers of the open scene each have a track (their entrance, when it starts, an optional exit). Preview with play,
 * pause and scrub; the MP4 is made in this browser at 1920 × 1080 (or the frames' own shape).
 */
export default function Timeline({ doc, kit, reports, first, mobile = false, onChange, onSeal, onPick, onSelect, onClose, onGif }: {
  doc: Doc; mobile?: boolean; kit: Kit; reports: Record<string, FrameReport>; first: string | null;
  onChange: (d: Doc, group?: string) => void; onSeal: () => void; onPick: (frame: string) => void; onSelect: (ids: string[]) => void; onClose: () => void; onGif: () => void;
}) {
  const plan = planOf(doc);
  const { scenes, total } = useMemo(() => timeline(doc, doc.video, first), [doc, first]);
  const [open, setOpen] = useState(0);
  const scene = scenes[Math.min(open, scenes.length - 1)];
  const setPlan = (p: VideoPlan, group?: string) => onChange({ ...doc, video: p }, group);
  const editScenes = (f: (s: Scene[]) => Scene[]) => setPlan(withScenes(doc, plan, f, first));

  const [voiceBuf, setVoiceBuf] = useState<AudioBuffer | null>(null);
  const speech = useMemo(() => voiceBuf && speechOf(voiceBuf), [voiceBuf]);

  // ---- preview ----
  const [player, setPlayer] = useState<Player | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const screen = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(m.matches);
    const f = () => setStill(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  useEffect(() => {
    let live = true;
    const id = window.setTimeout(() => void openPlayer(doc, kit, doc.video, first, voiceBuf).then((p) => live && setPlayer(p)), 120);
    return () => { live = false; window.clearTimeout(id); };
  }, [doc, kit, first, voiceBuf]);
  useEffect(() => {
    const c = screen.current;
    if (!c || !player) return;
    const w = Math.round(player.width / 2), h = Math.round(player.height / 2);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    player.draw(c.getContext("2d")!, Math.min(t, player.total), still);
  }, [player, t, still]);

  // ---- sound ----
  const [voiceGone, setVoiceGone] = useState(false);
  useEffect(() => {
    let live = true;
    setVoiceBuf(null); setVoiceGone(false);
    if (plan.voice) void loadVoice(plan.voice.url).then((b) => { if (live) { setVoiceBuf(b); setVoiceGone(!b); } });
    return () => { live = false; };
  }, [plan.voice]);
  const [sound, setSound] = useState<AudioBuffer | null>(null);
  useEffect(() => {
    let live = true;
    if (!player) return;
    void mixSound(doc.video, player, voiceBuf, kit).then((s) => live && setSound(s)).catch(() => live && setSound(null));
    return () => { live = false; };
  }, [player, voiceBuf, doc.video, kit]);

  // Playback: frames on the animation clock, the sound from the same point.
  const audio = useRef<{ ctx: AudioContext; src: AudioBufferSourceNode } | null>(null);
  const stopSound = () => { audio.current?.src.stop(); void audio.current?.ctx.close(); audio.current = null; };
  useEffect(() => {
    if (!playing || !player) return;
    const from = t >= player.total - 0.05 ? 0 : t, t0 = performance.now();
    if (sound) {
      const ctx = new AudioContext(), src = ctx.createBufferSource();
      src.buffer = sound; src.connect(ctx.destination); src.start(0, from);
      audio.current = { ctx, src };
    }
    let raf = 0;
    const tick = () => {
      const now = from + (performance.now() - t0) / 1000;
      if (now >= player.total) { setT(player.total); setPlaying(false); return; }
      setT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); stopSound(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, player, sound]);
  useEffect(() => () => stopSound(), []);

  // ---- voice-over from GPU nodes ----
  const [voiceId, setVoiceId] = useState<VoiceId>(plan.voice?.voice ?? VOICES[0].id);
  const headlines = useMemo(() => scenes.map((s) => {
    // The biggest words of each scene (a quote mark or a lone figure is not a sentence), one sentence each; a big figure
    // goes with the words under it ("12 days to go").
    const words = Object.values(doc.nodes).filter((n): n is TextNode => n.type === "text" && !n.hidden && rootFrameOf(doc, n.id) === s.frame).sort((a, b) => b.size - a.size);
    const said = words.find((n) => /\p{L}{2,}/u.test(n.text)), figure = words[0] !== said && /\d/.test(words[0].text) ? `${words[0].text} ` : "";
    const line = said ? `${figure}${said.text}`.replace(/\s+/g, " ").trim() : "";
    return line && !/[.!?]$/.test(line) ? `${line}.` : line;
  }).filter(Boolean).join(" ").slice(0, MAX_TEXT), [doc, scenes]);
  // Follows the scenes' words until someone types their own.
  const [typed, setScript] = useState<string | null>(plan.voice?.text ?? null), script = typed ?? headlines;
  const [busy, setBusy] = useState<"voice" | "export" | null>(null);
  const [progress, setProgress] = useState(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function makeVoice() {
    setBusy("voice");
    try {
      const s = await assist({ kind: "voice", sentence: script, voice: voiceId }, "", () => alive.current);
      if (!s.audioUrl) throw new Error(`The voice job ended ${s.status}${s.note ? `: ${s.note}` : ""}.`);
      setPlan({ ...planOf(doc), voice: { url: s.audioUrl, text: script, voice: voiceId } });
    } catch (e) {
      if (alive.current) toast.error(`Voice-over: ${(e as Error).message}`);
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  // ---- export ----
  const failing = scenes.filter((s) => !reports[s.frame]?.pass);
  async function exportMp4() {
    if (!player || failing.length) return;
    setBusy("export"); setPlaying(false); setProgress(0);
    try {
      const v = await renderVideo(player, sound ?? (await mixSound(doc.video, player, voiceBuf, kit)), (p) => setProgress(Math.round(p * 100)));
      saveBlob(v.blob, `${slug(doc.name)}-video.${v.ext}`);
    } catch (e) {
      toast.error((e as Error).message || "The video could not be made.");
    } finally {
      setBusy(null);
    }
  }

  if (!scenes.length) {
    return (
      <section aria-label="Video" className="flex h-[72px] shrink-0 items-center gap-3 border-t border-white/[0.07] bg-card px-4 text-[13px] text-muted-foreground">
        Add a frame to make a video.<button type="button" onClick={onClose} className="ml-auto h-11 rounded-lg px-3 hover:bg-white/[0.07]">Close</button>
      </section>
    );
  }

  const motions = motionsOf(doc, doc.video, scene.frame);
  const tracks = tracksOf(doc, scene.frame);
  const setMotion = (id: string, m: Partial<Motion>, group?: string) => setPlan({ ...plan, motion: { ...plan.motion, [id]: { ...motions[id], ...m } } }, group);
  const outside = framesOutside(doc, scenes);
  const over = voiceBuf ? VOICE_AT + voiceBuf.duration - total : 0;

  return (
    <section aria-label="Video" className={cn("flex shrink-0 border-t border-white/[0.07] bg-card", mobile ? "h-[min(62dvh,560px)] flex-col overflow-y-auto" : "h-[312px]")}>
      {/* preview */}
      <div className={cn("flex shrink-0 flex-col gap-2 border-white/[0.07] p-3", mobile ? "border-b" : "w-[clamp(260px,30%,420px)] border-r")}>
        <div className={cn("grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-lg bg-black/40", mobile ? "h-[26dvh]" : "min-h-0 flex-1")}>
          <canvas ref={screen} aria-label={`Video preview at ${secs(t)}`} role="img" className="max-h-full max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)} disabled={!player} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-white disabled:opacity-40">
            {playing ? <LuPause aria-hidden="true" className="size-4" /> : <LuPlay aria-hidden="true" className="size-4 translate-x-px" />}
          </button>
          <input type="range" min={0} max={total} step={0.01} value={Math.min(t, total)} aria-label="Scrub" onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }}
            className="h-11 min-w-0 flex-1 accent-orange-400" />
          <span className="w-[86px] shrink-0 text-right font-mono text-[11px] text-muted-foreground tabular-nums">{t.toFixed(1)} / {total.toFixed(1)}</span>
        </div>
        {still && <p className="text-[11px] text-muted-foreground">Reduced motion is on, so the preview shows each scene still. The MP4 keeps the motion.</p>}
      </div>

      {/* scenes and the open scene's tracks */}
      <div className={cn("flex min-w-0 flex-col", !mobile && "flex-1")}>
        <div role="list" aria-label="Scenes" className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-white/[0.07] px-3 py-2 [scrollbar-width:thin]">
          {scenes.map((s, i) => (
            <div key={s.frame} role="listitem" className={cn("flex shrink-0 items-center gap-1 rounded-lg p-1 pr-1.5", i === open ? "bg-white/[0.08] ring-1 ring-orange-400/70" : "bg-white/[0.03]")}>
              <button type="button" onClick={() => { setOpen(i); setT(s.start); setPlaying(false); onPick(s.frame); }} aria-pressed={i === open}
                className="flex h-11 items-center gap-2 rounded-md px-2 text-left text-[12.5px] focus-visible:outline-2 focus-visible:outline-orange-400">
                <span aria-hidden="true" className={cn("size-2 rounded-full", reports[s.frame]?.pass ? "bg-emerald-400" : "bg-rose-400")} />
                <span className="max-w-[120px] truncate font-medium">{i + 1}. {doc.nodes[s.frame].name}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{secs(s.seconds)}</span>
              </button>
              {i === open && <>
                <label className="sr-only" htmlFor="scene-len">Scene length in seconds</label>
                <input id="scene-len" type="number" min={s.min} max={30} step={0.5} value={s.seconds} onChange={(e) => { const v = Number(e.target.value); if (v > 0) editScenes((l) => l.map((x, j) => (j === i ? { ...x, seconds: Math.min(30, v) } : x))); }}
                  className={cn(field, "w-[68px]")} title={`At least ${secs(s.min)} so every layer is in and holds for a second`} />
                {i > 0 && (
                  <select aria-label="Transition into this scene" value={s.transition} onChange={(e) => editScenes((l) => l.map((x, j) => (j === i ? { ...x, transition: e.target.value as Scene["transition"] } : x)))} className={field}>
                    {TRANSITIONS.map((x) => <option key={x} value={x}>{TRANSITION_LABEL[x]}</option>)}
                  </select>
                )}
                <button type="button" aria-label="Play this scene earlier" disabled={i === 0} onClick={() => { editScenes((l) => moveScene(l, i, -1)); setOpen(i - 1); }} className={iconBtn}><LuArrowLeft aria-hidden="true" className="size-4" /></button>
                <button type="button" aria-label="Play this scene later" disabled={i === scenes.length - 1} onClick={() => { editScenes((l) => moveScene(l, i, 1)); setOpen(i + 1); }} className={iconBtn}><LuArrowRight aria-hidden="true" className="size-4" /></button>
                <button type="button" aria-label="Leave this frame out of the video" disabled={scenes.length < 2} onClick={() => { editScenes((l) => l.filter((_, j) => j !== i)); setOpen(Math.max(0, i - 1)); }} className={iconBtn}><LuX aria-hidden="true" className="size-4" /></button>
              </>}
            </div>
          ))}
          {outside.length > 0 && (
            <select aria-label="Add a frame as a scene" value="" onChange={(e) => e.target.value && editScenes((l) => [...l, { frame: e.target.value, seconds: null, transition: "fade" }])} className={cn(field, "w-auto shrink-0")}>
              <option value="">Add a frame…</option>
              {outside.map((id) => <option key={id} value={id}>{doc.nodes[id].name}</option>)}
            </select>
          )}
        </div>

        <Captions doc={doc} kit={kit} scenes={scenes} index={scenes.indexOf(scene)} speech={speech} now={t - scene.start} report={reports[scene.frame]} mobile={mobile} onChange={onChange} onSeal={onSeal} />

        <div role="list" aria-label={`Layers of ${doc.nodes[scene.frame].name}`} className={cn("px-3 py-1.5", !mobile && "min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]")}>
          {tracks.map((n) => <Track key={n.id} mobile={mobile} n={n} m={motions[n.id]} seconds={scene.seconds} now={t - scene.start} onSelect={() => onSelect([n.id])} onSeal={onSeal}
            onChange={(m, group) => setMotion(n.id, m, group)} />)}
          {!tracks.length && <p className="py-3 text-[13px] text-muted-foreground">This frame has no layers yet.</p>}
        </div>
      </div>

      {/* sound and export */}
      <div className={cn("flex shrink-0 flex-col gap-2.5 border-white/[0.07] p-3", mobile ? "border-t" : "w-[272px] overflow-y-auto border-l [scrollbar-width:thin]")}>
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] tracking-[0.06em] text-muted-foreground uppercase">Sound</span>
          <button type="button" onClick={onClose} aria-label="Close the video timeline" className={cn(iconBtn, "-mr-2 -mt-2")}><LuX aria-hidden="true" className="size-4" /></button>
        </div>
        <select aria-label="Music" value={plan.music} onChange={(e) => setPlan({ ...plan, music: e.target.value as VideoPlan["music"] })} className={field}>
          {MUSIC.map((x) => <option key={x} value={x}>{x === "none" ? "No music" : `Music: ${MUSIC_LABEL[x]}`}</option>)}
        </select>
        <label className="grid gap-1 text-[11px] text-muted-foreground">Voice-over says
          <textarea value={script} maxLength={MAX_TEXT} rows={2} onChange={(e) => setScript(e.target.value)} className={cn(field, "h-auto resize-none py-2 leading-snug text-foreground")} />
        </label>
        <div className="flex gap-2">
          <select aria-label="Voice" value={voiceId} onChange={(e) => setVoiceId(e.target.value as VoiceId)} className={cn(field, "w-[92px]")}>
            {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
          <button type="button" disabled={!!busy || !script.trim()} onClick={() => void makeVoice()} className={cn(field, "flex flex-1 items-center justify-center gap-1.5 hover:bg-white/[0.09] disabled:opacity-40")}>
            {busy === "voice" ? <LuLoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <LuMic aria-hidden="true" className="size-3.5" />}{busy === "voice" ? "Recording…" : plan.voice ? "Record again" : "Record on GPU nodes"}
          </button>
        </div>
        {plan.voice && (
          <p className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground" aria-live="polite">
            <span>{voiceGone ? "The voice-over is no longer there. Record it again." : voiceBuf ? `Voice-over, ${secs(voiceBuf.duration)}${over > 0 ? `, runs ${secs(over)} past the end` : ""}` : "Loading the voice-over…"}</span>
            <button type="button" onClick={() => setPlan({ ...plan, voice: null })} className="min-h-11 px-1 text-foreground underline-offset-2 hover:underline">Remove</button>
          </p>
        )}

        <div className="mt-auto space-y-2 pt-1">
          {failing.length > 0
            ? <p className="text-[12px] text-rose-200/90">{failing.map((s) => doc.nodes[s.frame].name).join(", ")} {failing.length > 1 ? "break" : "breaks"} the kit&apos;s rules. Fix {failing.length > 1 ? "them" : "it"} in Checks to export.</p>
            : <p className="text-[11px] text-muted-foreground">{player ? `${player.width} × ${player.height}` : ""} · {secs(total)} · every scene passes its checks</p>}
          <div className="flex gap-2">
          <button type="button" disabled={!player || !!busy || failing.length > 0} onClick={() => void exportMp4()}
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground hover:bg-white disabled:opacity-40">
            {busy === "export" ? <LuLoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LuDownload aria-hidden="true" className="size-4" />}{busy === "export" ? `Making the video ${progress}%` : "Export MP4"}
          </button>
          <button type="button" disabled={!!busy} onClick={onGif} aria-label="Export a GIF" className={cn(field, "shrink-0 px-3.5 font-medium hover:bg-white/[0.09] disabled:opacity-40")}>GIF…</button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** One layer's track: its name, a bar for its entrance (drag it, or use the arrow keys, to change when it starts), and its presets. */
function Track({ n, m, seconds, now, mobile, onChange, onSelect, onSeal }: { n: Node; mobile: boolean; m: Motion; seconds: number; now: number; onChange: (m: Partial<Motion>, group?: string) => void; onSelect: () => void; onSeal: () => void }) {
  const drag = useRef<{ x: number; at: number } | null>(null);
  const len = enterSeconds(n, m), group = `video-at-${n.id}`;
  const move = (at: number) => onChange({ at: Math.max(0, Math.min(seconds - len, Math.round(at * 20) / 20)) }, group);
  return (
    <div role="listitem" className={cn("grid items-center gap-2", mobile ? "grid-cols-[104px_minmax(0,1fr)] border-b border-white/[0.05] py-1.5 last:border-0" : "grid-cols-[120px_minmax(0,1fr)_96px_96px] py-0.5")}>
      <button type="button" onClick={onSelect} className="h-11 truncate rounded-md px-1.5 text-left text-[12.5px] hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-orange-400" title={n.name}>
        {n.name || NODE_LABEL[n.type]}
      </button>
      <div className="relative h-11 overflow-hidden rounded-md bg-white/[0.03]">
        <button type="button" aria-label={`${n.name}: enters at ${m.at.toFixed(2)} s. Arrow keys move it.`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, at: m.at }; }}
          onPointerMove={(e) => { if (drag.current) move(drag.current.at + ((e.clientX - drag.current.x) / e.currentTarget.parentElement!.clientWidth) * seconds); }}
          onPointerUp={() => { drag.current = null; onSeal(); }}
          onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); move(m.at + (e.key === "ArrowLeft" ? -0.1 : 0.1)); } }}
          onKeyUp={onSeal}
          className="absolute inset-y-1.5 cursor-ew-resize touch-none rounded bg-orange-400/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
          style={{ left: `${(m.at / seconds) * 100}%`, width: `${Math.max(2, (len / seconds) * 100)}%` }} />
        {m.exit && <span aria-hidden="true" className="absolute inset-y-1.5 right-0 w-[6%] rounded bg-white/25" />}
        {now >= 0 && now <= seconds && <span aria-hidden="true" className="absolute inset-y-0 w-px bg-white" style={{ left: `${(now / seconds) * 100}%` }} />}
      </div>
      {/* On a phone the presets go under the bar, two side by side. */}
      <div className={mobile ? "col-span-2 grid grid-cols-2 gap-2" : "contents"}>
      <select aria-label={`${n.name} enters with`} value={m.enter} onChange={(e) => onChange({ enter: e.target.value as Motion["enter"] })} className={cn(field, "w-full px-1.5")}>
        {entersFor(n).map((x) => <option key={x} value={x}>{ENTER_LABEL[x]}</option>)}
      </select>
      <select aria-label={`${n.name} leaves with`} value={m.exit ?? ""} onChange={(e) => onChange({ exit: (e.target.value || null) as Motion["exit"] })} className={cn(field, "w-full px-1.5")}>
        <option value="">Stays</option>
        {EXITS.map((x) => <option key={x} value={x}>Out: {ENTER_LABEL[x]}</option>)}
      </select>
      </div>
    </div>
  );
}
