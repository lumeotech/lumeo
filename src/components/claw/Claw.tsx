"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowDown, LuArrowLeft, LuArrowRight, LuArrowUp, LuCheck, LuDownload, LuLink, LuLoaderCircle, LuRotateCcw, LuSticker, LuVolume2, LuVolumeX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clawLink, emptyMachine, HZ, KEYS, LINES, lineIn, newMachine, pour, readClawLink, overChute, settle, step, still, steerTo, toyOf, type Knock, type LogoToy, type Machine, type Setup } from "@/lib/claw";
import { blend, contrast, hexToRgb, hsl, rgbToHex } from "@/lib/color";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, useKitLogo } from "../kit-logo";
import { drawFlat } from "./flat";
import { knock } from "./sound";
import type { Dress, Paint, Pose, Stage, View } from "./stage";
import { paintLine, sticker } from "./sticker";

const FONT = "var(--font-display)", START = ["You found the launch date", "One of one. Keep it.", "Say hi in the group"];
const PADS = [["left", LuArrowLeft, "Move left"], ["back", LuArrowUp, "Move back"], ["front", LuArrowDown, "Move forward"], ["right", LuArrowRight, "Move right"]] as const;
const out = (v: number) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 3;
/** The eye looks down at the machine; the prize looks up at the eye. */
const LEAN = -0.33;
type Won = { toy: number; line: string };
/** One try, tick by tick, for the video. */
type Reel = { from: number; pose: Pose[]; knocks: [number, Knock][]; toy: number; line: string };

/** The machine in the brand's own colors; `lead` says which one the cabinet has. */
function dressOf(brand: string[], lead: number): Dress {
  const mix = (a: string, b: string, k: number) => rgbToHex(blend(hexToRgb(a), hexToRgb(b), k)), vivid = (c: string) => { const [, s, l] = hsl(hexToRgb(c)); return s * (1 - Math.abs(2 * l - 1)); };
  const own = [...new Set(brand)], body = own[lead % Math.max(1, own.length)] ?? "#FF6B35", bright = own.toSorted((a, b) => vivid(b) - vivid(a))[0] ?? body, ink = mix(bright, "#0E1018", 0.16);
  const rest = own.filter((c) => c !== body).sort((a, b) => vivid(b) - vivid(a)), wall = rest[0] ?? mix(body, "#ffffff", 0.45);
  const shells = ["#FFFFFF", ...own.filter((c) => contrast(c, "#ffffff") > 1.25), mix(bright, "#ffffff", 0.45)];
  return { body, trim: contrast(body, "#ffffff") > 1.25 ? "#FFFFFF" : ink, wall, room: mix(rest[1] ?? body, "#ffffff", 0.2), shells: shells.length < 3 ? [...shells, ink] : shells, light: "#FFFFFF", ink };
}
const onto = (c: string, d: Dress) => (contrast(d.light, c) >= contrast(d.ink, c) ? d.light : d.ink);
const signOf = (name: string, font: string, d: Dress): Paint => (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = contrast(d.body, "#fff") > 2.4 ? d.body : d.ink; paintLine(x, name, font, w / 2, h / 2, w * 0.86, h * 0.74); };
const artOf = (name: string, font: string, d: Dress): { head: Paint; wall: Paint } => ({ head: signOf(name, font, d), wall: (x, w, h) => { x.fillStyle = d.wall; x.fillRect(0, 0, w, h); x.fillStyle = onto(d.wall, d); paintLine(x, name, font, w / 2, h * 0.36, w * 0.8, h * 0.26); } });
const paperOf = (line: string, font: string, d: Dress): Paint => (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = d.ink; paintLine(x, line || "It's yours", font, w / 2, h / 2, w * 0.62, h * 0.8); };
/** The whole window for any shape of picture, from high enough to see how deep in the box the claw is. */
function seat(a: number, x: number): View { const far = 104, half = Math.max(28, 35 / a); return { eye: [x * 0.35, 60, 114], at: [x * 0.05, 20.5, 0], fov: (Math.atan(half / far) * 360) / Math.PI }; }

/** /claw: a machine full of one logo, with a line in every toy. */
export default function Claw() {
  const kit = useKitLogo(() => ({ kit: null, packed: readClawLink(location.hash).packed }));
  const [sent, setSent] = useState<Setup | null>(null);
  const [lines, setLines] = useState<string[]>([...START, "", ""]);
  const [seed, setSeed] = useState(1);
  const [lead, setLead] = useState(0);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [phase, setPhase] = useState<Machine["claw"]["phase"]>("steer");
  const [won, setWon] = useState<Won[]>([]);
  const [shown, setShown] = useState<Won | null>(null);
  const [tries, setTries] = useState(0);
  const [missed, setMissed] = useState(false);
  const [sound, setSound] = useState(true);
  const [chute, setChute] = useState(false);
  const [cut, setCut] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [filled, setFilled] = useState(false);
  // The stage has drawn a picture: until then the page shows the flat one, which needs no graphics driver.
  const [real, setReal] = useState(false);
  const host = useRef<HTMLDivElement>(null), zone = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), quick = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), game = useRef<Machine | null>(null), audio = useRef<AudioContext | null>(null);
  const live = useRef({ held: new Map<string, { k: number; from: number; up: boolean }>(), aim: null as [number, number] | null, grip: null as { id: number; x: number; y: number; from: [number, number] } | null, drop: 0, away: false, resting: false, loud: true, calm: false, still: 0, prize: null as { won: Won; at: number } | null, reel: null as Reel | null, run: [] as Pose[], knocks: [] as [number, Knock][], had: 0, passes: 3, chute: false, ready: false, open: false });
  const mine = useRef(lines); mine.current = sent && kit.linked && !kit.upload ? sent.lines : lines.filter((l) => l.trim());

  useEffect(() => { const { packed, setup: s } = readClawLink(location.hash); if (packed && !s) setCut(true); if (s) { setSent(s); setSeed(s.seed); setLead(s.lead); } const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  const guest = !!sent && !!kit.linked && !kit.upload, mark = kit.logo?.mark ?? null, name = kit.source?.name ?? "Logo", brand = kit.logo?.colors ?? kit.source?.colors, colors = useMemo(() => [...new Set(brand ?? [])].slice(0, 4), [brand]);
  const toy = useMemo<LogoToy | null>(() => (mark ? toyOf(mark) : null), [mark]), dress = useMemo(() => dressOf(colors, lead), [colors, lead]);
  const face = () => getComputedStyle(host.current!).getPropertyValue("--font-display").trim() || "sans-serif";
  const wake = () => { live.current.still = 0; };

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    // Nothing is played or drawn while the machine is scrolled out of sight.
    const sight = new IntersectionObserver(([e]) => { live.current.away = e.intersectionRatio < 0.2; live.current.held.clear(); }, { threshold: [0, 0.2] });
    if (host.current) sight.observe(host.current);
    // The name on the machine is painted once, so the font has to be there first; the driver can start without it.
    const v = live.current, font = document.fonts.load(`900 40px ${face()}`).catch(() => null);
    void import("./stage").then(async ({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { stage.current = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (h.clientWidth && h.clientHeight) { const k = Math.min(1.5, devicePixelRatio || 1); stage.current?.size(Math.round(h.clientWidth * k), Math.round(h.clientHeight * k)); wake(); } };
      watch = new ResizeObserver(fit); watch.observe(h); fit();
      await Promise.all([stage.current.prepared.catch(() => {}), font]); if (gone) return;
      live.current.ready = true; setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; v.ready = false; sight.disconnect(); watch?.disconnect(); stage.current?.close(); stage.current = null; void audio.current?.close(); audio.current = null; };
  }, []);

  /** The machine drawn flat, with whatever is in it so far. */
  function sketch(m: Machine | null) {
    const q = quick.current, h = host.current; if (!q || !h?.clientWidth) return;
    const k = Math.min(1.5, devicePixelRatio || 1), w = Math.round(h.clientWidth * k), t = Math.round(h.clientHeight * k); if (q.width !== w || q.height !== t) { q.width = w; q.height = t; }
    drawFlat(q, seat(w / t, 4), dress, kit.logo?.source.name ?? kit.source?.name ?? "", face(), toy, m); q.dataset.flat = "on";
  }
  // Before the logo has been read the machine is empty.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!real && !toy && brand) sketch(null); }, [real, toy, dress, brand]);

  useEffect(() => {
    if (!toy) return;
    const v = live.current, still = matchMedia("(prefers-reduced-motion: reduce)"), ease = () => { v.calm = still.matches; }, m = emptyMachine(seed, toy);
    let raf = 0, built: Stage | null = null, full = false, laid = false, was = performance.now(), owed = 0, slow = 0, beat = 0;
    ease(); still.addEventListener("change", ease); game.current = m;
    Object.assign(v, { open: false, held: new Map(), aim: null, grip: null, drop: 0, still: 0, prize: null, reel: null, run: [], knocks: [], had: 0 }); setFilled(false); setWon([]); setShown(null); setTries(0); setMissed(false); setPhase("steer");
    /** The toys fall in, on the flat picture or on the stage, whichever is there. */
    const filling = (gap: number) => {
      owed = Math.min(6, owed + (gap / 1000) * HZ);
      for (const until = performance.now() + 9; !full && (v.calm || owed >= 1) && performance.now() < until; owed--) full = pour(m, 1);
      const s = stage.current, h = host.current!;
      if (!v.ready || !s) { if (!laid && (!v.calm || full)) { sketch(m); laid = full; } return; }
      if (built !== s) { s.show(m, toy, dress, artOf(name, face(), dress)); built = s; return; }
      if (v.calm && !full) return;
      s.pose(s.poseOf(m)); s.draw(seat(h.clientWidth / h.clientHeight, m.claw.x), v.passes); setReal(true);
      if (full) { owed = 0; v.open = true; setFilled(true); }
    };
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      // After a long load the first frame can carry a time from before it.
      const gap = Math.max(0, t - was), c = m.claw, s = stage.current; was = t;
      if (!v.open || !s) return filling(gap);
      owed += Math.min(0.05, gap / 1000) * HZ;
      if (v.resting || v.away) return void (owed = 0);
      const hands = v.held.size > 0 || !!v.grip || v.drop > 0, idle = c.phase === "steer" && !hands && !v.prize && Math.abs(c.vx) + Math.abs(c.vz) < 0.05 && !v.aim;
      if (idle) { v.still++; } else v.still = 0;
      // At rest the picture is drawn once more, finely, and then left alone.
      if (v.still > HZ && v.still !== HZ + 1) return void (owed = 0);
      slow = Math.max(0, slow + (gap > 24 ? 1 : -1)); if (slow > 10 && v.passes > 1) { slow = 0; v.passes--; }
      while (owed >= 1) { tick(m); owed--; }
      const spot = settle(m), chute = overChute(m); if (chute !== v.chute) { v.chute = chute; setChute(chute); }
      const h = host.current!, view = seat(h.clientWidth / h.clientHeight, v.calm ? 0 : c.x);
      s.pose(s.poseOf(m)); s.aim(c.phase === "steer" && !v.prize && !chute ? [spot.x, spot.y + 0.1, spot.z] : null, spot.toy >= 0);
      if (v.prize) reveal(s, v.prize.won, (t - v.prize.at) / 1000, v.calm, h.clientWidth < 640 ? 34 : 25);
      if (c.phase !== "steer" && !v.calm) s.chase((beat += gap / 170));
      s.draw(view, v.still > HZ ? 20 : v.passes);
    };
    raf = requestAnimationFrame(frame);
    return () => { v.open = false; cancelAnimationFrame(raf); still.removeEventListener("change", ease); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toy, dress, seed]);

  /** The won toy comes up in front of the glass and is pulled apart round its line. */
  function reveal(s: Stage, w: Won, t: number, calm: boolean, up = 25) {
    const rise = calm ? 1 : out(t / 0.6), k = calm ? 1 : t < 0.7 ? 0 : 1 - Math.exp(-5 * (t - 0.7)) * Math.cos((t - 0.7) * 9);
    s.open(w.toy, k, 0, 6 + rise * up, 34, paperOf(w.line, face(), dress), 1, LEAN);
    s.toys[w.toy].all.rotation.set(LEAN, (1 - rise) * -5, (1 - rise) * 0.4);
  }

  function tick(m: Machine) {
    const v = live.current, c = m.claw, was = c.phase;
    let keys = 0;
    if (was === "steer" && !v.prize) {
      // Counted in steps of the machine, so that a quick tap, or one while the first picture is still being made, moves the claw too.
      for (const [id, h] of v.held) if (h.up && m.tick - h.from >= HZ / 20) v.held.delete(id); else if (!v.drop) keys |= h.k;
      if (keys) v.aim = null; else if (v.aim) { keys = steerTo(m, ...v.aim); if (!keys && !v.grip) v.aim = null; }
      // A drop waits until the claw is over its toy and hangs still.
      if (v.drop && (v.drop > HZ * 1.6 || (!keys && still(m) && v.drop > 12))) { keys = KEYS.drop; v.drop = 0; v.aim = null; setTries((n) => n + 1); setMissed(false); }
      else if (v.drop) v.drop++;
    } else v.drop = 0;
    if (was === "steer" && keys !== KEYS.drop && v.run.length > HZ) { v.run.shift(); }
    step(m, keys);
    v.run.push(stage.current!.poseOf(m));
    if (was === "steer" && c.phase !== "steer") { v.knocks = []; v.had = m.won.length; v.reel = { from: m.tick - v.run.length, pose: v.run, knocks: v.knocks, toy: -1, line: "" }; }
    for (const k of m.knocks) { v.knocks.push([m.tick, k]); if (v.loud && audio.current?.state === "running") knock(audio.current, audio.current.destination, k); }
    if (c.phase !== was) setPhase(c.phase);
    if (was !== "steer" && c.phase === "steer") {
      const got = m.won.slice(v.had); v.run = [];
      if (!got.length) return setMissed(true);
      const all = got.map((toy) => ({ toy, line: lineIn({ lines: mine.current }, toy) }));
      if (v.reel) { v.reel.toy = got[0]; v.reel.line = all[0].line; }
      v.prize = { won: all[0], at: performance.now() }; setWon((l) => [...all.reverse(), ...l]); setShown(all.at(-1)!);
    }
  }
  function goOn() { live.current.prize = null; stage.current?.shut(); setShown(null); wake(); }

  // ---- hands on the machine ----
  const spotOf = (m: Machine): [number, number] => { const s = settle(m); return [s.x, s.z]; };
  const hear = () => { if (!live.current.loud) return; if (!audio.current && typeof AudioContext !== "undefined") audio.current = new AudioContext(); void audio.current?.resume(); };
  const press = (id: string, k: number) => { hear(); if (!live.current.open) return; if (live.current.prize) goOn(); wake(); live.current.held.set(id, { k, from: game.current?.tick ?? 0, up: false }); };
  const release = (id: string) => { const h = live.current.held.get(id); if (h) h.up = true; };
  /** On a phone the buttons can be on the screen without the machine. */
  const look = () => host.current?.scrollIntoView({ block: "nearest", behavior: live.current.calm ? "auto" : "smooth" });
  const drop = () => { hear(); if (!live.current.open || game.current?.claw.phase !== "steer") return; if (live.current.prize) goOn(); if (overChute(game.current) || live.current.drop) return; wake(); look(); const v = live.current; if (v.grip || !v.aim) v.aim = spotOf(game.current); v.grip = null; v.drop = 1; setPhase("down"); if (zone.current?.contains(document.activeElement)) host.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    const of = (e: KeyboardEvent) => ({ ArrowLeft: KEYS.left, ArrowRight: KEYS.right, ArrowUp: KEYS.back, ArrowDown: KEYS.front, Space: KEYS.drop })[e.code];
    // The arrows steer only while the machine has the focus, so they still scroll the page elsewhere.
    const down = (e: KeyboardEvent) => { const k = of(e); if (!k || !zone.current?.contains(document.activeElement) || e.metaKey || e.ctrlKey || e.altKey || (k === KEYS.drop && document.activeElement !== host.current)) return; e.preventDefault(); if (e.repeat) return; if (k === KEYS.drop) drop(); else press(e.code, k); };
    const up = (e: KeyboardEvent) => release(e.code), off = () => live.current.held.clear();
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", off);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", off); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const take = (e: React.PointerEvent) => { hear(); const m = game.current; if (!m || m.claw.phase !== "steer" || live.current.drop) return; if (live.current.prize) goOn(); live.current.grip = { id: e.pointerId, x: e.clientX, y: e.clientY, from: [m.claw.x, m.claw.z] }; e.currentTarget.setPointerCapture(e.pointerId); wake(); };
  const drag = (e: React.PointerEvent) => { const g = live.current.grip, h = host.current; if (!g || g.id !== e.pointerId || !h) return; const k = (2 * Math.max(28, (35 * h.clientHeight) / h.clientWidth)) / h.clientHeight; live.current.aim = [g.from[0] + (e.clientX - g.x) * k * 1.15, g.from[1] + (e.clientY - g.y) * k * 1.4]; };
  const leave = () => { const v = live.current; if (v.grip && v.aim && game.current?.claw.phase === "steer") v.aim = spotOf(game.current); v.grip = null; };

  // ---- what leaves the page ----
  const share = kit.share(toy ? name : "", true), setup: Setup = { seed, lead, lines: mine.current }, link = share && "packed" in share && typeof location !== "undefined" ? clawLink(location.origin, share.packed, setup) : "", file = `${slug(name)}-claw`;
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this machine with the same heap of toys." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  async function keep(w: Won) {
    try { await deliver(await new Promise<Blob>((ok, no) => sticker(toy!, dress, w.line, face()).toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png")), `${file}-sticker.png`); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function film() {
    const r = live.current.reel; if (!r || !toy || busy !== null) return;
    let own: Stage | null = null; live.current.resting = true; setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (!video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const c = document.createElement("canvas"); c.width = 1920; c.height = 1080; own = openStage(c); const s = own; s.size(1920, 1080); await s.prepared.catch(() => {});
      s.show(newMachine(seed, toy), toy, dress, artOf(name, face(), dress));
      const long = r.pose.length / HZ, seconds = long + (r.toy >= 0 ? 3 : 0.6), room = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
      for (const [t, k] of r.knocks) knock(room, room.destination, k, Math.max(0, (t - r.from) / HZ));
      const track = await room.startRendering();
      const got = await video.encode(c, seconds, (t) => {
        const at = (u: number) => r.pose[Math.min(r.pose.length - 1, Math.max(0, Math.round(u * HZ)))], x = at(t).claw.x, wins = t > long && r.toy >= 0;
        s.chase(t * 6);
        s.draw(seat(16 / 9, x), 8, (i, n) => { s.pose(at(t + i / n / 60)); if (wins) reveal(s, r, t - long, false); });
      }, setBusy, track, 30, 14_000_000);
      await deliver(got.blob, `${file}.${got.ext}`);
    } catch (e) { toast.error((e as Error).message || "The video could not be made."); }
    finally { own?.close(); live.current.resting = false; wake(); setBusy(null); }
  }

  if (kit.broken || cut) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or fill a machine of your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/claw">Fill your own</a></Button>
      </main>
    );
  }
  const empty = !!kit.logo && !toy, ready = !!toy && filled && staged === "yes", moving = phase !== "steer", last = won[0];
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div ref={zone} className="lg:sticky lg:top-16 lg:flex lg:h-[calc(100svh-4rem)] lg:flex-col">
        <section ref={host} tabIndex={0} aria-label="Claw machine. Arrow keys move the claw, the space bar drops it." className="relative scroll-mt-16 h-[calc(100svh-18.5rem)] min-h-[18rem] cursor-grab touch-none overflow-hidden outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset active:cursor-grabbing lg:h-auto lg:flex-1" style={{ background: dress.room, fontFamily: FONT }}
          onPointerDown={ready ? take : undefined} onPointerMove={drag} onPointerUp={leave} onPointerCancel={leave}>
          {/* The stage fades in over the flat picture. */}
          <canvas ref={quick} aria-hidden className="absolute inset-0 size-full" />
          <canvas ref={canvas} data-real={real ? "on" : undefined} className={cn("absolute inset-0 size-full motion-safe:transition-opacity motion-safe:duration-500", !real && "opacity-0")} role="img" aria-label={toy ? `A claw machine full of toys shaped like the ${name} logo.` : "Claw machine"} />
          {(staged === "no3d" || empty) && (
            <p className="absolute inset-0 grid place-content-center bg-neutral-950/80 p-8 text-center text-white" role="status">
              {staged === "no3d" ? "This browser cannot show the machine (it needs WebGL)." : "This logo has no clear shape to cast a toy from. Pick another kit, or upload a logo with a see-through background."}
            </p>
          )}
          {ready && shown && (
            <div role="status" className="absolute inset-x-3 bottom-3 mx-auto flex max-w-xl cursor-auto flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-neutral-950" onPointerDown={(e) => e.stopPropagation()}>
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-xl leading-tight font-extrabold break-words">{shown.line || "It's yours."}</p>
                {guest && shown.line && <p className="mt-1 text-[13px] leading-snug text-neutral-600">Written by whoever made this machine. Lumeo has not checked who that is.</p>}
              </div>
              <div className="flex gap-2">
                <Button className="h-11 rounded-full bg-neutral-950 px-5 text-white hover:bg-neutral-800" onClick={() => void keep(shown)}><LuSticker aria-hidden />Save the sticker</Button>
                <Button variant="ghost" className="h-11 rounded-full px-4 text-neutral-950 hover:bg-neutral-100 hover:text-neutral-950" onClick={goOn}>Play on</Button>
              </div>
            </div>
          )}
        </section>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 bg-neutral-950 px-4 py-3 text-white">
          <p className="flex min-h-10 w-full items-center justify-center text-center text-sm leading-5 text-balance text-white/80" role="status">{!ready ? (empty || staged === "no3d" ? "" : "Filling the machine…") : moving ? "Hold on…" : shown ? "You got one. It is yours to keep." : chute ? "The claw is over the chute. Steer it over the toys." : missed ? "It slipped. The grip is the same on every try. A toy that lies free is easier." : tries ? `${won.length} won in ${tries} ${tries === 1 ? "try" : "tries"}.` : "Drag to steer. The ring marks the toy the claw will go for."}</p>
          <div className="flex gap-2">
            {PADS.map(([k, Icon, label]) => (
              <button key={k} type="button" aria-label={label} disabled={!ready || moving} className="grid size-12 touch-none place-content-center rounded-full bg-white/12 outline-none select-none hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-ring/60 active:bg-white/30 disabled:opacity-40"
                onPointerDown={() => press(k, KEYS[k])} onPointerUp={() => release(k)} onPointerLeave={() => release(k)} onPointerCancel={() => release(k)} onContextMenu={(e) => e.preventDefault()}
                onClick={(e) => { if (e.detail === 0) { press(k, KEYS[k]); setTimeout(() => release(k), 180); } }}><Icon className="size-5" aria-hidden /></button>
            ))}
          </div>
          <Button className="h-14 min-w-52 rounded-full bg-white px-8 text-lg font-bold text-neutral-950 hover:bg-neutral-200" disabled={!ready || moving || chute} onClick={drop}>Drop the claw</Button>
        </div>
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">{guest ? `${name}'s claw machine` : "Claw machine"}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{guest ? "Grab a toy and the claw carries it to the chute. " + (lines.some(Boolean) ? "There is a line inside, and the sticker is yours to keep." : "The sticker is yours to keep.") : "Your logo as a heap of glossy toys. Hide a line in them, send the link, and whoever grabs one keeps the sticker."}</p>
        </div>
        {guest ? (
          <Button variant="secondary" className="h-11 rounded-full px-5" asChild><a href="/claw">Fill your own machine</a></Button>
        ) : (
          <>
            <LogoPicker of={kit} />
            {colors.length > 1 && (
              <div className="space-y-2">
                <p className="text-sm font-medium" id="claw-lead">Cabinet</p>
                <div role="radiogroup" aria-labelledby="claw-lead" className="flex gap-2">
                  {colors.map((c, i) => <button key={c} type="button" role="radio" aria-checked={i === lead} aria-label={`Color ${i + 1}, ${c}`} disabled={moving} onClick={() => setLead(i)} className={cn("size-11 rounded-full outline-none ring-1 ring-white/20 focus-visible:ring-3 focus-visible:ring-ring/60", i === lead && "ring-3 ring-foreground ring-offset-2 ring-offset-background")} style={{ background: c }} />)}
                </div>
              </div>
            )}
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Lines in the toys</legend>
              {lines.map((l, i) => <Input key={i} aria-label={`Line ${i + 1}`} value={l} maxLength={LINES.long} placeholder={i ? "Another line" : "You found the launch date"} className="h-11" onChange={(e) => setLines((all) => all.map((v, n) => (n === i ? e.target.value : v)))} />)}
              <p className="text-[13px] leading-relaxed text-muted-foreground">Up to {LINES.most}, shared out over all the toys.</p>
            </fieldset>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="h-11 rounded-full px-5" disabled={moving || !ready} onClick={() => { look(); if (guest) { setFilled(false); setSeed((s) => s + 1); } else setSeed(1 + Math.floor(Math.random() * 999_998)); }}><LuRotateCcw aria-hidden />New heap</Button>
          <Button variant="secondary" className="h-11 rounded-full px-5" aria-pressed={sound} onClick={() => { live.current.loud = !sound; setSound(!sound); }}>{sound ? <LuVolume2 aria-hidden /> : <LuVolumeX aria-hidden />}{sound ? "Sound on" : "Sound off"}</Button>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The logo and the lines travel inside the link, and Lumeo keeps no copy. Someone who takes the link apart can read the lines without playing, so do not put a secret in one.{guest && " Anyone can make a machine like this, and Lumeo has not checked who made it."}</p>
        </div>
        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!tries || moving || busy !== null} onClick={() => void film()}>{busy !== null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy !== null ? `${Math.round(busy * 100)}%` : "Video"}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!last} onClick={() => last && void keep(last)}><LuSticker aria-hidden />Sticker</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video shows your last try again, with sound, in 1920 × 1080. The sticker is the last one you won, a PNG with a see-through background. Both are made in this browser.</p>
        </div>
        <p className="border-t border-white/10 pt-6 text-[13px] leading-relaxed text-muted-foreground">Just for fun, as often as you like. The claw lines up with the toy under the ring and closes with the same force on every try, so it comes down to the toy you aim for.</p>
      </div>
    </main>
  );
}
