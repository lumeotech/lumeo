"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuFileAudio, LuLink, LuLoaderCircle, LuPlay, LuSquare, LuUpload, LuVideo, LuVolume2 } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "@/lib/game/link";
import { palette } from "@/lib/kit";
import { neonColors } from "@/lib/neon";
import { BEAM_NAME, BEAMS, HZ_MAX, HZ_MIN, makeSound, MOTION_NAME, MOTIONS, reach, READ_SECONDS, readScopeLink, readWav, scopeLink, tripSamples, wav16, type Beam, type Motion, type Sound } from "@/lib/scope";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";
import { createScreen, logoTrip, type Trip } from "./draw";

const GREEN = "#3DFF8B";
const MAX_WAV = 40 * 1024 * 1024, MAX_LOGO = 8 * 1024 * 1024;
type Source = { key: string; name: string; logo: string | Pixels; colors: string[]; packed?: string };
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const fromKit = (c: KitChoice): Source => ({ key: c.id, name: c.kit.name, logo: c.kit.logo.src, colors: palette(c.kit) });

/** Live's Pills, copied: importing them from live/Live pulls that whole studio into this page. */
function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("min-w-11 flex-1 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** Plays a sound round and round, and says which sample is at the speaker. Changing the sound while it plays swaps it in place. */
function usePlayer(sound: Sound | null, volume: number) {
  const [playing, setPlaying] = useState(false);
  const audio = useRef<{ ctx: AudioContext; gain: GainNode; node: AudioBufferSourceNode | null; fade: GainNode | null; start: number } | null>(null);
  const level = (v: number) => (v / 100) ** 2;

  useEffect(() => { const a = audio.current; if (a) a.gain.gain.setTargetAtTime(level(volume), a.ctx.currentTime, 0.02); }, [volume]);
  useEffect(() => {
    const a = audio.current;
    if (!playing || !a || !sound?.left.length) return;
    const buffer = a.ctx.createBuffer(2, sound.left.length, sound.rate), node = a.ctx.createBufferSource(), fade = a.ctx.createGain(), now = a.ctx.currentTime;
    buffer.copyToChannel(sound.left, 0); buffer.copyToChannel(sound.right, 1);
    node.buffer = buffer; node.loop = true;
    node.connect(fade).connect(a.gain);
    fade.gain.setValueAtTime(0, now); fade.gain.linearRampToValueAtTime(1, now + 0.03);
    node.start(now);
    Object.assign(a, { node, fade, start: now });
    return () => { const t = a.ctx.currentTime; fade.gain.cancelScheduledValues(t); fade.gain.setValueAtTime(fade.gain.value, t); fade.gain.linearRampToValueAtTime(0, t + 0.03); node.stop(t + 0.04); };
  }, [playing, sound]);
  useEffect(() => () => { void audio.current?.ctx.close(); audio.current = null; }, []);

  return {
    playing,
    async toggle() {
      if (playing) return setPlaying(false);
      try {
        if (!audio.current) {
          const ctx = new AudioContext(), gain = ctx.createGain();
          gain.gain.value = level(volume); gain.connect(ctx.destination);
          audio.current = { ctx, gain, node: null, fade: null, start: 0 };
        }
        await audio.current.ctx.resume();
        setPlaying(true);
      } catch { toast.error("This browser did not start the sound."); }
    },
    /** Seconds into the sound right now, as heard. */
    at() { const a = audio.current; return a ? Math.max(0, a.ctx.currentTime - a.start - (a.ctx.outputLatency || 0)) : 0; },
  };
}

/** /scope: a kit's logo as a sound that draws it on an oscilloscope, and a screen that draws any stereo WAV. */
export default function Scope() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<Source | null>(null);
  const [upload, setUpload] = useState<Source | null>(null);
  const [hz, setHz] = useState(75);
  const [motion, setMotion] = useState<Motion>("still");
  const [beam, setBeam] = useState<Beam>("green");
  const [volume, setVolume] = useState(30);
  const [trip, setTrip] = useState<{ key: string; trip: Trip | null } | null>(null);
  const [wav, setWav] = useState<{ name: string; sound: Sound } | null>(null);
  const [over, setOver] = useState(false);
  const [packed, setPacked] = useState<{ kit: string; packed: string } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw), want = readScopeLink(location.search, location.hash);
    setKits(list); setHz(want.hz); setMotion(want.motion); setBeam(want.beam);
    setId(list.find((k) => k.id === want.kit)?.id ?? list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (s) setLinked({ key: `link:${want.packed.slice(-24)}`, name: s.game.name, logo: s.logo, colors: s.game.colors, packed: want.packed });
      else toast.error("This link is not complete", { description: "Part of it was probably cut off when it was copied. Showing your own kit instead." });
    }
  }, []);

  const choice = kits.find((k) => k.id === id) ?? null, source = upload ?? linked ?? (choice ? fromKit(choice) : null);
  useEffect(() => {
    if (!source) return;
    let gone = false;
    logoTrip(source.logo).catch(() => null).then((t) => { if (!gone) setTrip({ key: source.key, trip: t }); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.key]);
  const ready = trip && trip.key === source?.key ? trip : null, pitch = useDeferredValue(hz);
  const made = useMemo(() => (ready?.trip ? makeSound(ready.trip.loops, pitch, motion) : null), [ready, pitch, motion]);
  const sound = wav?.sound ?? made, player = usePlayer(sound, volume), color = beam === "green" || !source ? GREEN : neonColors(source.colors).logo;

  // An own kit travels inside the link, as /play's games do; a ready-made one by its id.
  useEffect(() => {
    if (!choice?.own || upload || linked) return;
    let gone = false;
    openLogo(choice.kit.logo.src).then((src) => {
      const game = cleanGame({ name: choice.kit.name, title: choice.kit.name, message: "", url: "", colors: palette(choice.kit), display: choice.kit.type.display, body: choice.kit.type.text, scene: null });
      if (!gone && game) setPacked({ kit: choice.id, packed: encodeGame(game, fitLogo((side) => logoPixels(src, side)).bytes) });
    }, () => {});
    return () => { gone = true; };
  }, [choice, upload, linked]);
  let link = "";
  if (typeof location !== "undefined" && !upload) {
    const look = { hz, motion, beam };
    if (linked?.packed) link = scopeLink(location.origin, look, { packed: linked.packed });
    else if (choice && !choice.own) link = scopeLink(location.origin, look, { id: choice.id });
    else if (choice && packed?.kit === choice.id) link = scopeLink(location.origin, look, { packed: packed.packed });
  }

  const change = (fn: () => void) => { fn(); setCopied(false); };
  function onLogo(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return void toast.error("Pick a PNG, JPG, WebP or SVG file.");
    if (f.size > MAX_LOGO) return void toast.error("That file is over 8 MB. Use a smaller logo file.");
    const r = new FileReader();
    r.onload = () => { setUpload({ key: `up:${f.name}:${f.size}:${f.lastModified}`, name: f.name.replace(/\.[a-z]+$/i, "") || "Logo", logo: String(r.result), colors: source?.colors ?? [] }); setWav(null); setCopied(false); };
    r.onerror = () => toast.error("The file could not be read.");
    r.readAsDataURL(f);
  }
  async function onWav(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX_WAV) return void toast.error("That file is over 40 MB. Try a shorter one.");
    const s = await f.arrayBuffer().then(readWav, () => "The file could not be read.");
    if (typeof s === "string") return void toast.error(s);
    setWav({ name: f.name, sound: s });
    // On a phone the screen is far above the drop zone.
    stage.current?.scrollIntoView({ block: "nearest" });
  }

  const base = `${slug(source?.name ?? "logo")}-scope-${hz}hz`;
  function saveWav() { if (made) void deliver(new Blob([wav16(made)], { type: "audio/wav" }), `${base}.wav`); }
  async function saveVideo() {
    if (!made || busy !== null) return;
    setBusy(0);
    const screen = createScreen();
    try {
      const { canMakeVideo, encode } = await import("../video");
      if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const c = document.createElement("canvas"), ctx = c.getContext("2d", { alpha: false })!, fps = 30, count = Math.round(made.rate / fps), n = tripSamples(pitch);
      c.width = 1920; c.height = 1080;
      const buffer = new AudioBuffer({ length: made.left.length, numberOfChannels: 2, sampleRate: made.rate });
      buffer.copyToChannel(made.left, 0); buffer.copyToChannel(made.right, 1);
      const shot = (t: number) => { const from = Math.round(t * made.rate); screen.draw(ctx, c.width, c.height, { sound: made, from, count, since: 1 / fps, wave: from - (((from % n) + n) % n), waveCount: n * 2, gain: 0.94 / reach(made), color }); };
      // A few frames before the start, so the phosphor is already lit in the first one.
      for (let k = 6; k > 0; k--) shot(-k / fps);
      const out = await encode(c, made.left.length / made.rate, shot, setBusy, buffer, fps);
      await deliver(out.blob, `${base}.${out.ext}`);
    } catch (e) { toast.error((e as Error).message || "The video could not be made."); }
    finally { screen.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens this logo with the same pitch, motion and beam." }); }
    catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }

  const t = ready?.trip, slider = "h-11 min-w-0 flex-1 accent-orange-500";
  const label = wav ? `Oscilloscope screen drawing the samples of ${wav.name}.` : source && t ? `Oscilloscope screen: the sound draws the ${source.name} logo as ${t.loops.length} glowing outline${t.loops.length === 1 ? "" : "s"}.` : "Oscilloscope screen";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div ref={stage} className="relative h-[30rem] scroll-mt-16 bg-[#15171B] sm:h-[40rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]">
        <ScreenView sound={sound} trip={wav ? null : tripSamples(pitch)} color={color} playing={player.playing} at={player.at} label={label} />
        {!wav && !ready && <p className="absolute inset-0 grid place-content-center text-sm text-white" role="status"><span className="flex items-center gap-2 rounded-full bg-black/60 px-4 py-2"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Tracing the logo</span></p>}
        {!wav && ready && !t && <p className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">This logo has no clear shape to trace. Pick another kit, or upload a logo with a see-through background.</p>}
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">A sound that<br />draws your logo</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">The left channel moves the beam sideways, the right one moves it up and down. Played together, they trace your logo on an oscilloscope. This screen draws from the sound&apos;s own samples.</p>
        </div>

        <div className="space-y-3">
          <Button className="h-12 w-full rounded-full text-base" disabled={!sound} aria-pressed={player.playing} onClick={() => void player.toggle()}>{player.playing ? <LuSquare aria-hidden /> : <LuPlay aria-hidden />}{player.playing ? "Stop" : "Play the logo"}</Button>
          <label className="flex items-center gap-3 text-sm"><LuVolume2 className="size-5 shrink-0 text-muted-foreground" aria-hidden /><span className="sr-only">Volume</span><input type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(+e.target.value)} className={slider} /><span className="w-10 text-right tabular-nums">{volume}%</span></label>
          <p className="text-[13px] leading-relaxed text-muted-foreground">It sounds like a buzz, so it starts quiet. The volume changes nothing in the saved file.</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Logo</p>
          {(upload || linked) && <p className="text-[13px] text-muted-foreground">{upload ? `Your upload: ${upload.name}.` : `From the link: ${linked!.name}.`} Pick a kit to go back.</p>}
          <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => change(() => { setId(v); setUpload(null); setLinked(null); setWav(null); })} align="end" className="h-11 w-full px-3 text-sm" />
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary text-sm font-medium transition-colors hover:bg-secondary/80 focus-within:ring-3 focus-within:ring-ring/60">
            <LuUpload className="size-4" aria-hidden />Upload a logo
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="scope-hz">Pitch</label>
          <div className="flex items-center gap-3 text-sm"><input id="scope-hz" type="range" min={HZ_MIN} max={HZ_MAX} value={hz} onChange={(e) => change(() => setHz(+e.target.value))} className={slider} /><span className="w-14 text-right tabular-nums">{hz} Hz</span></div>
          <p className="text-[13px] leading-relaxed text-muted-foreground" aria-live="polite">{t ? `The logo is drawn ${hz} times a second, ${tripSamples(hz)} points each time, over ${t.loops.length} outline${t.loops.length === 1 ? "" : "s"}. Lower is sharper, higher flickers less.${t.dropped ? ` ${t.dropped} very small piece${t.dropped === 1 ? " is" : "s are"} left out.` : ""}` : " "}</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Motion</p><Pills label="Motion" value={motion} options={MOTIONS.map((m) => [m, MOTION_NAME[m]] as const)} onChange={(v) => change(() => setMotion(v))} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Beam</p><Pills label="Beam" value={beam} options={BEAMS.map((b) => [b, BEAM_NAME[b]] as const)} onChange={(v) => change(() => setBeam(v))} /></div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!made} onClick={saveWav}><LuDownload aria-hidden />WAV</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!made || busy !== null} onClick={() => void saveVideo()}>{busy !== null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuVideo aria-hidden />}{busy !== null ? `${Math.round(busy * 100)}%` : "Video"}</Button>
          </div>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The WAV is an 8 second loop, 16-bit stereo at 48 kHz. To see it on a real oscilloscope, set the scope to XY mode, left on X and right on Y. Use the WAV for that: MP3s and the video&apos;s sound are compressed, which bends the lines. We have not tried it on a hardware scope yet.{upload ? " An uploaded logo has no link: it stays in this browser." : ""}</p>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Check a WAV</p>
          <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void onWav(e.dataTransfer.files[0]); }}
            className={cn("flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed p-4 text-center text-sm transition-colors focus-within:ring-3 focus-within:ring-ring/60", over ? "border-orange-400 bg-orange-400/10" : "border-white/25 hover:border-white/50")}>
            <span className="flex max-w-full items-center gap-2 font-medium"><LuFileAudio className="size-4 shrink-0" aria-hidden /><span className="truncate">{wav ? wav.name : "Drop a WAV here, or pick one"}</span></span>
            <span className="text-[13px] text-muted-foreground" aria-live="polite">{wav ? `${(wav.sound.left.length / wav.sound.rate).toFixed(1)} s${wav.sound.left.length >= READ_SECONDS * wav.sound.rate ? " (the first minute)" : ""}, ${wav.sound.rate.toLocaleString("en-US")} Hz stereo. On the screen now.` : "The screen draws whatever is in it. It stays in this browser."}</span>
            <input type="file" accept=".wav,audio/wav,audio/x-wav,audio/wave" className="sr-only" onChange={(e) => { void onWav(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {wav && <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => setWav(null)}>Back to the logo&apos;s sound</Button>}
        </div>
      </div>
    </main>
  );
}

/** The screen, live. Playing, the beam follows the speaker; stopped, it shows one trip of the sound, standing still. */
function ScreenView({ sound, trip, color, playing, at, label }: { sound: Sound | null; trip: number | null; color: string; playing: boolean; at: () => number; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), clock = useRef(at);
  useEffect(() => { clock.current = at; });
  useEffect(() => {
    const c = canvas.current, host = c?.parentElement;
    if (!c || !host) return;
    const ctx = c.getContext("2d", { alpha: false })!, screen = createScreen(), gain = sound ? 0.94 / Math.max(0.02, reach(sound)) : 1, n = trip ?? 2048;
    let raf = 0, last = 0, seen = 0;
    const fit = () => { const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(host.clientWidth * dpr)), h = Math.max(2, Math.round(host.clientHeight * dpr)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };
    const still = () => { fit(); screen.draw(ctx, c.width, c.height, { sound, from: 0, count: Math.min(n, sound?.left.length ?? 0), since: null, wave: 0, waveCount: n * 2, gain, color }); };
    const live = (now: number) => {
      fit();
      const t = Math.floor(clock.current() * sound!.rate), since = last ? Math.min(0.1, (now - last) / 1000) : 0.1;
      // The samples since the last frame; at least one trip, so the picture is whole at every frame rate.
      const count = Math.max(n, Math.min(Math.round(0.1 * sound!.rate), t - seen)), from = t - count;
      if (t > 0) screen.draw(ctx, c.width, c.height, { sound, from, count, since, wave: trip ? from - (((from % n) + n) % n) : from, waveCount: n * 2, gain, color });
      last = now; seen = t;
      raf = requestAnimationFrame(live);
    };
    if (playing && sound) { still(); raf = requestAnimationFrame(live); } else still();
    const ro = new ResizeObserver(() => { if (!raf) still(); });
    ro.observe(host);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); screen.close(); };
  }, [sound, trip, color, playing]);
  return <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={label} />;
}
