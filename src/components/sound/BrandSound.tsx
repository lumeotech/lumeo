"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuDownload, LuFilm, LuPlay, LuSparkles, LuSquare } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { compose, explain, MOODS, moodOf, readTraits, SOUND_KINDS, type MoodId, type Score, type SoundKind } from "@/lib/brand-sound";
import { wav, type Stereo } from "@/lib/brand-sound-render";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { audioBuffer, levels, openRecord, readMark, type Mark, type RecordStage } from "./stage";
import { perform, savedTake, saveTake, type Take } from "./takes";

const NAMES: Record<SoundKind, { name: string; file: string }> = { logo: { name: "Logo sound", file: "logo-sound" }, tick: { name: "Notification", file: "notification" }, loop: { name: "Loop for videos", file: "loop" } };
const SIZES = [{ name: "16:9", w: 1920, h: 1080 }, { name: "1:1", w: 1080, h: 1080 }, { name: "9:16", w: 1080, h: 1920 }];

type Track = { score: Score; sound: Stereo; buffer: AudioBuffer; levels: Float32Array };
const stored = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

/** The sound as one shape, loudest part of each step, mirrored. 200 × 32. */
function wave([l, r]: Stereo): string {
  const n = 200, hop = l.length / n, tops = Array.from({ length: n }, (_, i) => { let p = 0; for (let k = Math.floor(i * hop); k < (i + 1) * hop; k += 3) p = Math.max(p, Math.abs(l[k] + r[k]) / 2); return p; }), top = Math.max(...tops, 1e-6);
  const y = tops.map((v) => Math.max(0.4, (v / top) * 15));
  return `M0 16${y.map((v, i) => `L${i} ${(16 - v).toFixed(1)}`).join("")}L${n} 16${y.map((v, i) => `L${i} ${(16 + v).toFixed(1)}`).reverse().join("")}Z`;
}

function Row({ kind, track, playing, bar, onPlay, onSave }: { kind: SoundKind; track?: Track; playing: boolean; bar: (el: SVGRectElement | null) => void; onPlay: () => void; onSave: () => void }) {
  const path = useMemo(() => (track ? wave(track.sound) : null), [track]), { name } = NAMES[kind], clip = `sound-${kind}`;
  return (
    <li className="flex items-center gap-4">
      <Button variant={kind === "logo" ? "default" : "outline"} size="icon" className="size-12 rounded-full" disabled={!track} aria-label={`${playing ? "Stop" : "Play"} the ${name.toLowerCase()}`} onClick={onPlay}>
        {playing ? <LuSquare aria-hidden className="size-4 fill-current" /> : <LuPlay aria-hidden className="size-5 translate-x-px fill-current" />}
      </Button>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-3"><span className="font-medium">{name}</span><span className="font-mono text-xs text-muted-foreground tabular-nums">{track ? `${track.score.seconds.toFixed(1)} s` : "composing"}</span></p>
        <svg viewBox="0 0 200 32" preserveAspectRatio="none" aria-hidden="true" className="mt-1 h-9 w-full">
          <clipPath id={clip}><rect ref={bar} width="0" height="32" /></clipPath>
          {path && <><path d={path} className="fill-foreground/25" /><path d={path} clipPath={`url(#${clip})`} className="fill-orange-400" /></>}
        </svg>
      </div>
      <Button variant="outline" className="h-11" disabled={!track} aria-label={`${name} as WAV`} onClick={onSave}><LuDownload aria-hidden /> WAV</Button>
    </li>
  );
}

/** Only ever rendered in the browser (SoundPage loads it without SSR), so the kits are read on the first render. */
export default function BrandSound() {
  const [choices, setChoices] = useState<KitChoice[]>(() => kitChoices(stored())), [kitId, setKitId] = useState(() => activeKitId(stored()));
  const choice = choices.find((c) => c.id === kitId) ?? choices[0], kit = choice.kit;
  const [read, setRead] = useState<{ src: string; mark: Mark } | null>(null), mark = read?.src === kit.logo.src ? read.mark : null;
  const traits = useMemo(() => (mark ? readTraits(kit, mark) : null), [kit, mark]);
  const [picked, setPicked] = useState<Record<number, Take>>({}), take = traits ? (picked[traits.id] ?? savedTake(traits)) : null;
  const [tracks, setTracks] = useState<Partial<Record<SoundKind, Track>>>({}), [playing, setPlaying] = useState<SoundKind | null>(null);
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [flat, setFlat] = useState<string | null>(null);
  const view = useRef<HTMLCanvasElement>(null), stage = useRef<RecordStage | null>(null), bars = useRef<Partial<Record<SoundKind, SVGRectElement | null>>>({});
  const audio = useRef<AudioContext | null>(null), stopNow = useRef(() => {}), eager = useRef(false);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === STUDIO_STORE_KEY) setChoices(kitChoices(e.newValue)); };
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("storage", onStorage); void audio.current?.close(); audio.current = null; };
  }, []);
  useEffect(() => {
    let gone = false;
    readMark(kit.logo.src).then((m) => !gone && setRead({ src: kit.logo.src, mark: m }), (e: Error) => !gone && setError(`This kit's logo could not be read: ${e.message}`));
    return () => { gone = true; };
  }, [kit.logo.src]);

  // ---- picture ----
  const paint = useCallback((now: Parameters<RecordStage["draw"]>[0]) => {
    const c = view.current, s = stage.current;
    if (!c || !s) return;
    const k = Math.min(devicePixelRatio || 1, 1920 / Math.max(1, c.clientWidth)), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k);
    if (!w || !h) return;
    s.size(w, h);
    s.draw(now);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.getContext("2d")!.drawImage(s.canvas, 0, 0);
  }, []);
  useEffect(() => {
    if (!mark) return;
    try { stage.current = openRecord(kit, mark); setFlat(null); } catch (e) { setFlat((e as Error).message); }
    paint(null);
    const size = new ResizeObserver(() => { if (!playingRef.current) paint(null); });
    size.observe(view.current!);
    return () => { size.disconnect(); stopNow.current(); stage.current?.close(); stage.current = null; };
  }, [kit, mark, paint]);

  // ---- sound ----
  const playingRef = useRef<SoundKind | null>(null);
  const play = useCallback((kind: SoundKind, track: Track) => {
    stopNow.current();
    const ctx = (audio.current ??= new AudioContext()), src = ctx.createBufferSource(), gain = ctx.createGain(), loop = kind === "loop", len = track.score.seconds;
    void ctx.resume();
    src.buffer = track.buffer; src.loop = loop;
    src.connect(gain).connect(ctx.destination);
    const from = ctx.currentTime + 0.06;
    src.start(from);
    let frame = 0;
    const end = () => {
      cancelAnimationFrame(frame);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.015); src.stop(ctx.currentTime + 0.1);
      stopNow.current = () => {}; playingRef.current = null; setPlaying(null);
      bars.current[kind]?.setAttribute("width", "0");
      paint(null);
    };
    stage.current?.load(track.levels);
    const tick = () => {
      // What is heard now left the page a moment ago.
      const t = Math.max(0, ctx.currentTime - from - (ctx.outputLatency || 0));
      if (!loop && t >= len) return end();
      bars.current[kind]?.setAttribute("width", String(((t % len) / len) * 200));
      // Like a video: it only moves because someone pressed Play, and Stop is right there, so it plays under reduced motion too.
      paint({ score: track.score, t: t % len, again: t >= len });
      frame = requestAnimationFrame(tick);
    };
    stopNow.current = end; playingRef.current = kind; setPlaying(kind);
    tick();
  }, [paint]);

  const mood = take?.mood, seed = take?.seed;
  useEffect(() => {
    if (!traits || !mood || !seed) return;
    stopNow.current();
    setTracks({}); setError(null);
    return perform(SOUND_KINDS.map((k) => compose(traits, moodOf(mood), k, seed)), (score, sound) => {
      const track = { score, sound, buffer: audioBuffer(sound), levels: levels(score, sound) };
      setTracks((old) => ({ ...old, [score.kind]: track }));
      if (score.kind === "logo" && eager.current) { eager.current = false; play("logo", track); }
    }, () => setError("The sound could not be made in this browser. Reload the page to try again."));
  }, [traits, mood, seed, play]);

  /** A press is a wish to hear it: the new logo sound plays as soon as it is ready. */
  const choose = (next: Take) => {
    if (!traits) return;
    eager.current = true;
    void (audio.current ??= new AudioContext()).resume();
    saveTake(traits, next); setPicked((p) => ({ ...p, [traits.id]: next }));
  };
  const toggle = (kind: SoundKind) => { const t = tracks[kind]; if (playing === kind) stopNow.current(); else if (t) play(kind, t); };
  const file = (what: string) => `${slug(kit.name)}-${what}-${mood}-${seed}`;

  const film = async (s: (typeof SIZES)[number]) => {
    const t = tracks.logo;
    if (!t || !mark || busy) return;
    setBusy(`${s.name} 0%`); setError(null);
    let shot: RecordStage | null = null;
    try {
      const { canMakeVideo, encode } = await import("../video");
      if (!canMakeVideo()) throw new Error("this browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const mine = (shot = openRecord(kit, mark));
      mine.load(t.levels); mine.size(s.w, s.h);
      const v = await encode(mine.canvas, t.score.seconds, (at) => mine.draw({ score: t.score, t: at, again: false }), (p) => setBusy(`${s.name} ${Math.round(p * 100)}%`), t.buffer);
      saveBlob(v.blob, `${file("logo-sound")}-${s.name.replace(":", "x")}.${v.ext}`);
    } catch (e) {
      setError(`That video did not work: ${(e as Error).message}`);
    } finally { shot?.close(); setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <KitSwitcher className="h-11 w-full text-sm sm:w-52" activeId={choice.id} onPick={(id) => { eager.current = true; void (audio.current ??= new AudioContext()).resume(); setKitId(id); }}
          items={choices.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))}
          footer={<Link href="/studio" className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:text-foreground">Edit kits in Studio</Link>} />
        <fieldset className="flex h-11 rounded-lg bg-white/[0.05] p-1 max-sm:w-full">
          <legend className="sr-only">Mood</legend>
          {MOODS.map((m) => (
            <label key={m.id} className={cn("grid flex-1 cursor-pointer place-items-center rounded-md px-3.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400", mood === m.id ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground")}>
              <input type="radio" name="mood" className="sr-only" checked={mood === m.id} disabled={!take} onChange={() => choose({ mood: m.id as MoodId, seed: take!.seed })} />{m.name}
            </label>
          ))}
        </fieldset>
        <Button variant="outline" className="h-11 max-sm:w-full" disabled={!take} onClick={() => choose({ mood: take!.mood, seed: take!.seed + 1 })}><LuSparkles aria-hidden /> Another one</Button>
      </div>

      <button type="button" disabled={!tracks.logo} onClick={() => (playing ? stopNow.current() : toggle("logo"))} aria-label={playing ? "Stop" : `Play the ${kit.name} logo sound`}
        className="group relative block w-full overflow-hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400" style={{ background: kit.colors[0].value }}>
        <canvas ref={view} className="block aspect-square w-full sm:aspect-video" />
        {!playing && (
          <span aria-hidden="true" className="absolute bottom-4 left-4 inline-flex h-12 items-center gap-2 rounded-full bg-white pr-5 pl-4 text-base font-semibold text-black shadow-[0_8px_30px_rgb(0_0_0/0.35)] transition-transform duration-200 motion-safe:group-hover:scale-105">
            <LuPlay className="size-5 fill-current" />{tracks.logo ? "Play" : "Composing"}
          </span>
        )}
      </button>
      {flat && <p className="text-sm text-muted-foreground">{flat}.</p>}

      <div className="grid gap-x-16 gap-y-10 pt-2 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-8">
          <ul className="space-y-5">
            {SOUND_KINDS.map((k) => <Row key={k} kind={k} track={tracks[k]} playing={playing === k} bar={(el) => { bars.current[k] = el; }} onPlay={() => toggle(k)} onSave={() => { const t = tracks[k]; if (t) saveBlob(wav(t.sound), `${file(NAMES[k].file)}.wav`); }} />)}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 text-sm text-muted-foreground max-sm:w-full">Logo video with sound</span>
            {/* Focusable while a file is made, so a keyboard user keeps their place; film() ignores a second press. */}
            {SIZES.map((s) => <Button key={s.name} variant="outline" className="h-11 tabular-nums aria-disabled:opacity-50" disabled={!tracks.logo} aria-disabled={!!busy} aria-label={`Logo video ${s.name} as MP4`} onClick={() => void film(s)}><LuFilm aria-hidden /> {busy?.startsWith(`${s.name} `) ? busy : s.name}</Button>)}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <section aria-label="How the kit decides the sound">
          <h2 className="font-heading text-xl font-bold tracking-tight">Why it sounds like this</h2>
          <dl className="mt-3 space-y-3">
            {traits && explain(traits, kit).map((x) => <div key={x.from}><dt className="text-sm text-muted-foreground">{x.from}</dt><dd>{x.says}</dd></div>)}
          </dl>
          <p className="mt-5 text-sm text-muted-foreground">Take {seed ?? 1}. Every note is composed and played by code in your browser, so there are no samples to license. The loop is also in the video timeline of the <Link href="/design" className="underline underline-offset-4 hover:text-foreground">design editor</Link>, under Music.</p>
        </section>
      </div>
    </div>
  );
}
