"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuDownload, LuLoaderCircle, LuMaximize, LuMic, LuMusic, LuPause, LuPlay, LuSquare, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { textPair } from "@/lib/kit";
import { calm as calmed, clipOf, frameAt, historyAt } from "@/lib/live/sound";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { clipSound, createPlayer, demoSong, openMic, readSong, type Mic, type Song } from "./player";
import { SCENES, type SceneId } from "./shaders";
import { openStage, readMark, type Mark, type Stage } from "./stage";

const SHAPES = [{ id: "16:9", size: [1920, 1080] }, { id: "1:1", size: [1080, 1080] }, { id: "9:16", size: [1080, 1920] }] as const;
type Shape = (typeof SHAPES)[number]["id"];
const LENGTHS = [15, 30, 60] as const;
/** The moment of the demo track that a scene's small picture and a still page show: just after the drop. */
const SHOW = 21.36;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
class Stopped extends Error {}

export function Pills<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} disabled={disabled} onClick={() => onChange(v)}
          className={cn("min-w-11 rounded-full px-3 text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/**
 * A brand's logo, moved by sound: a song, a recording or the microphone. The picture is one WebGL canvas (stage.ts); a
 * song is listened to ahead of time, so the preview and the saved MP4 are drawn from the same numbers.
 */
export default function Live() {
  const [choices, setChoices] = useState<KitChoice[]>([]);
  const [kitId, setKitId] = useState<string | null>(null);
  const [scene, setScene] = useState<SceneId>("chrome");
  const [started, setStarted] = useState<Set<SceneId>>(new Set());
  const [thumbs, setThumbs] = useState<Partial<Record<SceneId, string>>>({});
  const [doing, setDoing] = useState<string | null>("Reading the logo");
  const [problem, setProblem] = useState<string | null>(null);
  const [song, setSong] = useState<Song | null>(null);
  const [state, setState] = useState<"still" | "preview" | "playing" | "mic">("still");
  const [taping, setTaping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shape, setShape] = useState<Shape>("16:9");
  const [length, setLength] = useState<(typeof LENGTHS)[number]>(30);
  const [busy, setBusy] = useState<number | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [calm, setCalm] = useState(false);
  const [full, setFull] = useState(false);
  const [hint, setHint] = useState(false);
  const [over, setOver] = useState(false);

  const box = useRef<HTMLElement>(null), host = useRef<HTMLDivElement>(null), strip = useRef<HTMLCanvasElement>(null), seek = useRef<HTMLInputElement>(null), time = useRef<HTMLSpanElement>(null), file = useRef<HTMLInputElement>(null);
  const stage = useRef<Stage | null>(null), player = useRef<ReturnType<typeof createPlayer> | null>(null), mic = useRef<Mic | null>(null), tape = useRef<{ stop: () => Promise<Blob> } | null>(null), show = useRef<Song | null>(null);
  const stop = useRef(false), wanted = useRef<SceneId[]>([]), mark = useRef<Mark | null>(null);
  // What the drawing loop reads; it runs outside React.
  const live = useRef({ scene, calm, saving, shape, length, busy: false, full });
  live.current = { ...live.current, scene, calm, saving, shape, length, full };

  const choice = choices.find((c) => c.id === kitId) ?? choices[0] ?? null, kit = choice?.kit ?? null;
  const lite = useMemo(() => typeof window !== "undefined" && (matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4), []);

  // The kits of this browser, and the demo track.
  useEffect(() => {
    const read = () => { const raw = store(); setChoices(kitChoices(raw)); setKitId((id) => id ?? activeKitId(raw)); };
    read();
    window.addEventListener("storage", read);
    const less = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setCalm(less);
    const p = createPlayer();
    player.current = p;
    let on = true;
    demoSong().then((s) => {
      if (!on) return;
      show.current = s;
      if (p.song) return; // a file came first
      p.load(s); setSong(s);
      if (less) p.seek(SHOW); else { void p.play(true); setState("preview"); }
    }).catch((e) => on && toast.error((e as Error).message));
    return () => { on = false; window.removeEventListener("storage", read); p.close(); mic.current?.close(); mic.current = null; };
  }, []);

  // The stage: the logo is read, then the scenes start one at a time, the one on screen first.
  useEffect(() => {
    if (!kit) return;
    let on = true;
    setProblem(null); setDoing("Reading the logo"); setThumbs({});
    wanted.current = [];
    (async () => {
      const m = await readMark(kit);
      if (!on || !host.current) return;
      mark.current = m;
      if (stage.current) stage.current.wear(m);
      else {
        const canvas = document.createElement("canvas");
        canvas.className = "block size-full";
        canvas.setAttribute("role", "img");
        stage.current = openStage(canvas, m, lite);
        host.current.replaceChildren(canvas);
      }
      const order = [live.current.scene, ...SCENES.map((s) => s.id).filter((id) => id !== live.current.scene)];
      for (const id of order) {
        if (id === live.current.scene) setDoing(`Starting ${SCENES.find((s) => s.id === id)!.name}`);
        await stage.current!.load(id);
        if (!on) return;
        wanted.current.push(id);
        setStarted((s) => new Set(s).add(id));
        if (id === live.current.scene) setDoing(null);
        await new Promise((ok) => setTimeout(ok, 120));
      }
    })().catch((e) => { if (on) { setDoing(null); setProblem((e as Error).message); } });
    return () => { on = false; };
  }, [kit, lite]);
  useEffect(() => () => { stage.current?.close(); stage.current = null; }, []);
  useEffect(() => { stage.current?.canvas.setAttribute("aria-label", `${kit?.name ?? "The"} logo, moving to the sound`); }, [kit, started]);

  // The strip under the picture: the song's shape, what was played, and the part a video would take.
  const drawStrip = useCallback((at: number) => {
    const c = strip.current, s = player.current?.song;
    if (!c || !s) return;
    const dpr = Math.min(2, devicePixelRatio), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (!W || !H) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const ctx = c.getContext("2d")!, step = 4 * dpr, n = Math.floor(W / step), d = s.buffer.duration, { saving: open, length: want } = live.current, clip = clipOf(d, at, want);
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * d, v = Math.max(...s.peaks.subarray(Math.floor((i * s.peaks.length) / n), Math.floor(((i + 1) * s.peaks.length) / n) + 1)), h = Math.max(2 * dpr, v ** 1.4 * H * 0.94);
      const inside = open ? t >= clip.from && t < clip.from + clip.seconds : t <= at;
      ctx.fillStyle = inside ? "#ff6b35" : "rgb(244 241 234 / 0.24)";
      ctx.fillRect(i * step, (H - h) / 2, step * 0.6, h);
    }
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(Math.round((at / d) * W) - dpr, 0, 2 * dpr, H);
  }, []);

  // One loop draws everything. The picture gets smaller in pixels when this device cannot keep up.
  useEffect(() => {
    let id = 0, last = 0, slow = 0, seen = 0, scale = 1, tried = 0, stuck = false;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      const s = stage.current, p = player.current, l = live.current;
      if (!s || !p || l.busy) { last = now; return; }
      const gap = now - last;
      last = now;

      const next = wanted.current.shift(), sample = show.current;
      if (next && sample) {
        s.size(320, 180);
        const small = document.createElement("canvas");
        if (s.draw(next, frameAt(sample.track, SHOW), historyAt(sample.track, SHOW), SHOW)) { small.width = 320; small.height = 180; small.getContext("2d")!.drawImage(s.canvas, 0, 0); const url = small.toDataURL("image/jpeg", 0.86); setThumbs((t) => ({ ...t, [next]: url })); }
      } else if (next) wanted.current.unshift(next);

      const el = host.current!, dpr = lite ? Math.min(devicePixelRatio, 2) : 1.5;
      let w = el.clientWidth, h = el.clientHeight;
      if (l.saving && !l.full) { const [a, b] = SHAPES.find((x) => x.id === l.shape)!.size, k = Math.min(w / a, h / b); w = a * k; h = b * k; }
      s.canvas.style.width = `${w}px`; s.canvas.style.height = `${h}px`;
      const fit = Math.min(dpr, Math.sqrt((lite ? 1_100_000 : 3_700_000) / Math.max(1, w * h))) * scale;
      s.size(Math.max(2, Math.round(w * fit)), Math.max(2, Math.round(h * fit)));

      const heard = mic.current ? mic.current.hear() : p.hear();
      if (heard) s.draw(l.scene, l.calm ? calmed(heard.frame) : heard.frame, heard.past, heard.at);
      if (!mic.current && p.song) {
        const at = p.at();
        drawStrip(at);
        if (time.current) time.current.textContent = `${clock(at)} / ${clock(p.song.buffer.duration)}`;
        if (seek.current && document.activeElement !== seek.current) seek.current.value = String(at);
      }

      // Forty frames at a time: too slow, and the picture drops to four fifths; no faster for it, and that was not the reason.
      if (gap < 200 && !next) { slow += gap; seen++; }
      if (seen >= 40) {
        const mean = slow / seen;
        if (mean > 21 && scale > 0.4 && !stuck) { if (tried && mean > tried * 0.93) stuck = true; else { tried = mean; scale *= 0.8; } }
        slow = seen = 0;
      }
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [drawStrip, lite]);

  const closeMic = useCallback(() => { mic.current?.close(); mic.current = null; tape.current = null; setTaping(false); }, []);
  const toggle = useCallback(() => {
    const p = player.current;
    if (!p?.song || live.current.busy) return;
    if (mic.current) { closeMic(); setState("still"); return; }
    if (p.playing && !p.muted) { p.pause(); setState("still"); return; }
    // The first sound starts at the start, not where the silent preview happens to be.
    if (p.playing && p.muted) p.seek(0);
    void p.play().then(() => setState("playing"), () => toast.error("This browser did not start the sound."));
  }, [closeMic]);

  const take = useCallback(async (blob: Blob | undefined, name: string) => {
    const p = player.current;
    if (!blob || !p) return;
    setDoing("Listening to the song");
    try {
      const s = await readSong(blob, name);
      closeMic();
      p.load(s); setSong(s); setSaved(null);
      await p.play(); setState("playing");
    } catch (e) { toast.error((e as Error).message); } finally { setDoing(null); }
  }, [closeMic]);

  async function listen() {
    if (mic.current) { closeMic(); setState("still"); return; }
    try {
      const m = await openMic();
      player.current?.pause();
      mic.current = m; setSaving(false); setState("mic");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function record() {
    if (!mic.current) return;
    if (!tape.current) { tape.current = mic.current.record(); setTaping(true); return; }
    const t = tape.current;
    tape.current = null; setTaping(false);
    await take(await t.stop(), "Your recording");
    setSaving(true);
  }
  // A recording stops by itself at the longest a video can be.
  useEffect(() => { if (!taping) return; const id = setTimeout(() => void record(), 60_000); return () => clearTimeout(id); }, [taping]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    const p = player.current, s = stage.current;
    if (!p?.song || !s || !kit) return;
    const track = p.song.track, clip = clipOf(p.song.buffer.duration, p.at(), length), [w, h] = SHAPES.find((x) => x.id === shape)!.size, soft = calm, which = scene;
    p.pause(); p.seek(clip.from); setState("still");
    setBusy(0); setSaved(null); stop.current = false; live.current.busy = true;
    try {
      const { canMakeVideo, encode } = await import("../video");
      if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      s.size(w, h);
      const made = await encode(s.canvas, clip.seconds, (t) => {
        if (stop.current) throw new Stopped();
        const at = clip.from + t, f = frameAt(track, at);
        s.draw(which, soft ? calmed(f) : f, historyAt(track, at), at, true);
      }, (x) => setBusy(Math.floor(x * 100)), clipSound(p.song, clip.from, clip.seconds), 60, w * h * 9);
      const name = `${slug(kit.name)}-live-${which}-${shape.replace(":", "x")}.${made.ext}`;
      saveBlob(made.blob, name);
      setSaved(`Saved ${name}: ${w} × ${h}, ${Math.round(clip.seconds)} s, ${(made.blob.size / 1e6).toFixed(1)} MB`);
    } catch (e) {
      if (!(e instanceof Stopped)) toast.error((e as Error).message || "The video could not be made.");
    } finally { live.current.busy = false; setBusy(null); }
  }

  // Full screen: only the picture. Where a phone cannot do it, the picture covers the page instead.
  const enter = useCallback(() => { setFull(true); void box.current?.requestFullscreen?.().catch(() => null); }, []);
  const leave = useCallback(() => { setFull(false); if (document.fullscreenElement) void document.exitFullscreen(); }, []);
  useEffect(() => {
    const change = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    if (!full) return;
    let id = 0, lock: { release: () => Promise<void> } | null = null, on = true;
    const wake = () => { setHint(true); clearTimeout(id); id = window.setTimeout(() => setHint(false), 3500); };
    wake();
    window.addEventListener("pointermove", wake); window.addEventListener("pointerdown", wake);
    // A stage screen must not go to sleep.
    navigator.wakeLock?.request("screen").then((l) => { if (on) lock = l; else void l.release(); }, () => null);
    document.body.style.overflow = "hidden";
    return () => { on = false; clearTimeout(id); setHint(false); window.removeEventListener("pointermove", wake); window.removeEventListener("pointerdown", wake); void lock?.release().catch(() => null); document.body.style.overflow = ""; };
  }, [full]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || live.current.busy) return;
      if (e.key === "Escape" && live.current.full) return leave();
      if ((e.target as HTMLElement).closest?.("input:not([type=range]), textarea, [role=dialog]")) return;
      const at = Number(e.key) - 1;
      if (SCENES[at]) setScene(SCENES[at].id);
      else if (e.key === "f") { if (live.current.full) leave(); else enter(); }
      else if (e.key === " " && !(e.target as HTMLElement).closest?.("button, a, input")) { e.preventDefault(); toggle(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enter, leave, toggle]);

  const now = SCENES.find((s) => s.id === scene)!, sounding = state === "playing" || state === "mic", ink = kit ? textPair(kit).text : "#f4f1ea", ground = kit?.colors[0].value ?? "#0b0a0a";
  const waiting = doing ?? (!started.has(scene) && !problem ? `Starting ${now.name}` : null);

  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (busy === null) void take(f, f?.name.replace(/\.\w+$/, "") ?? ""); }}>
      <section ref={box} aria-label="Stage" style={{ background: ground, color: ink }}
        className={cn("relative overflow-hidden", full ? "fixed inset-0 z-[100] h-full" : "h-[58svh] min-h-[340px] md:h-[calc(100svh-18rem)] md:min-h-[400px]", full && !hint && "cursor-none")}>
        <div ref={host} className="absolute inset-0 grid place-items-center" />
        <div className={cn("pointer-events-none absolute inset-0 transition-opacity duration-700", (sounding || full || saving || busy !== null) && "opacity-0")} style={{ "--ground": ground } as React.CSSProperties}>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,var(--ground)_12%,transparent_52%)] opacity-85 md:bg-[linear-gradient(90deg,var(--ground)_22%,transparent_46%)]" />
          <div className="relative mx-auto max-w-6xl px-4 pt-5 sm:px-6 md:pt-9">
          <h1 className="font-heading text-[2rem] leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-5xl lg:text-6xl">Play your<br />logo a song.</h1>
          <p className="mt-4 hidden max-w-[17rem] text-base opacity-80 lg:block">Drop in a track or turn on the mic. Your logo moves with it, and you can save it as a video.</p>
          </div>
        </div>
        {over && <div className="absolute inset-3 grid place-items-center rounded-2xl bg-black/60 text-2xl font-semibold text-white">Drop the song</div>}
        {problem ? <p role="alert" className="absolute inset-0 m-auto h-fit max-w-md px-6 text-center text-lg">{problem}</p>
          : waiting && <p role="status" className="absolute inset-x-0 bottom-5 mx-auto flex w-fit items-center gap-2.5 rounded-full bg-black/70 px-4 py-2.5 text-sm text-white"><LuLoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />{waiting}</p>}
        {full && (
          <div className={cn("absolute inset-x-0 bottom-6 flex justify-center px-4 transition-opacity duration-500", !hint && "opacity-0")}>
            <button type="button" onClick={leave} className="flex min-h-11 items-center gap-2.5 rounded-full bg-black/75 px-5 text-sm text-white outline-none focus-visible:ring-3 focus-visible:ring-white/70"><LuX aria-hidden className="size-4" />Leave full screen<span className="opacity-70 max-sm:hidden">Esc. Keys 1 to 5 change the scene, space pauses.</span></button>
          </div>
        )}
      </section>

      <section aria-label="Controls" className="mx-auto max-w-6xl px-4 pt-4 pb-6 sm:px-6">
        <div className="flex items-center gap-4">
          <Button onClick={toggle} disabled={!song || busy !== null} className={cn("size-14 shrink-0 rounded-full p-0", state === "preview" && "w-auto px-5 text-base")} aria-label={state === "mic" ? "Stop listening" : sounding ? "Pause" : "Play with sound"}>
            {sounding ? <LuPause aria-hidden className="size-5" /> : <LuPlay aria-hidden className="size-5" />}{state === "preview" && <span className="max-sm:hidden">Play with sound</span>}
          </Button>
          {state === "mic" ? (
            <div className="flex min-h-15 min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
              <p className="text-base">{taping ? "Recording, up to a minute" : "Listening to your microphone"}</p>
              <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => void record()}>{taping ? <><LuSquare aria-hidden />Stop and make the video</> : "Record a clip"}</Button>
            </div>
          ) : (
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <p className="min-w-0 truncate">{song?.name ?? "Making the demo track"}{song?.track.bpm && <span className="text-muted-foreground tabular-nums">, {song.track.bpm} BPM</span>}</p>
                <span ref={time} className="shrink-0 text-muted-foreground tabular-nums">0:00</span>
              </div>
              <div className="relative mt-1 h-9 rounded-md has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60">
                <canvas ref={strip} aria-hidden className="absolute inset-0 size-full" />
                <input ref={seek} type="range" min={0} max={song?.buffer.duration ?? 1} step={0.1} defaultValue={0} disabled={!song || busy !== null} aria-label="Place in the song"
                  onChange={(e) => player.current?.seek(+e.target.value)} onPointerUp={(e) => e.currentTarget.blur()} className="absolute inset-0 size-full cursor-pointer opacity-0" />
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
          <div role="radiogroup" aria-label="Scene" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 max-sm:w-[calc(100%+2rem)] sm:mx-0 sm:px-1">
            {SCENES.map((s, i) => (
              <button key={s.id} type="button" role="radio" aria-checked={s.id === scene} title={`${s.note} (key ${i + 1})`} disabled={busy !== null} onClick={() => setScene(s.id)}
                className="group w-[88px] shrink-0 rounded-lg text-left text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60 aria-checked:text-foreground">
                <span className="block aspect-video overflow-hidden rounded-lg ring-offset-2 ring-offset-background group-aria-checked:ring-2 group-aria-checked:ring-foreground" style={{ background: ground }}>
                  {thumbs[s.id] && <img src={thumbs[s.id]} alt="" className="size-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />}
                </span>
                <span className="mt-1.5 block font-medium">{s.name}</span>
              </button>
            ))}
          </div>

          {saving ? (
            <div className="flex flex-wrap items-center gap-2">
              <Pills label="Shape" value={shape} onChange={setShape} disabled={busy !== null} options={SHAPES.map((s) => [s.id, s.id] as const)} />
              <Pills label="Length" value={length} onChange={setLength} disabled={busy !== null} options={LENGTHS.map((s) => [s, `${s} s`] as const)} />
              {busy === null
                ? <Button className="h-11 rounded-full px-5" disabled={!started.has(scene)} onClick={() => void save()}><LuDownload aria-hidden />Save MP4</Button>
                : <Button variant="secondary" className="h-11 rounded-full px-5 tabular-nums" onClick={() => { stop.current = true; }}><LuLoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />{busy}%, cancel</Button>}
              <Button variant="ghost" size="icon" className="size-11 rounded-full" aria-label="Close saving" disabled={busy !== null} onClick={() => setSaving(false)}><LuX aria-hidden /></Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <KitSwitcher className="h-11 w-36 rounded-full px-3.5 text-sm" activeId={choice?.id ?? null} onPick={setKitId} items={choices.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))} />
              <Button variant="secondary" className="h-11 rounded-full px-4" onClick={() => file.current?.click()}><LuMusic aria-hidden />Your song</Button>
              <Button variant="secondary" className="h-11 rounded-full px-4" aria-pressed={state === "mic"} onClick={() => void listen()}><LuMic aria-hidden />{state === "mic" ? "Stop mic" : "Mic"}</Button>
              <Button variant="secondary" size="icon" className="size-11 rounded-full" aria-label="Full screen" title="Full screen (F)" onClick={enter}><LuMaximize aria-hidden /></Button>
              <Button className="h-11 rounded-full px-5" disabled={!song || state === "mic"} onClick={() => setSaving(true)}><LuDownload aria-hidden />Save video</Button>
            </div>
          )}
        </div>
        <input ref={file} type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" className="sr-only" tabIndex={-1} aria-label="Your song" onChange={(e) => { const f = e.target.files?.[0]; void take(f, f?.name.replace(/\.\w+$/, "") ?? ""); e.target.value = ""; }} />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-sm text-muted-foreground">
          <p aria-live="polite">{saved ?? (saving ? "The video starts where the song stands now. Move it on the strip above." : `${now.note}. Your sound stays in this browser.`)}</p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5"><input type="checkbox" checked={calm} disabled={busy !== null} onChange={(e) => setCalm(e.target.checked)} className="size-4 accent-[#ff6b35]" />Calmer motion, no flashes</label>
        </div>
      </section>
    </div>
  );
}
