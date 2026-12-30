"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDisc3, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPlay, LuSquare } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compose, moodOf, readTraits, type Score } from "@/lib/brand-sound";
import type { Stereo } from "@/lib/brand-sound-render";
import type { FontKey, Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { byHand, cleanTitle, cut, dressOf, grooveNear, grooveSvg, LABEL, LAST, MAX_TITLE, needleAngle, ORDER, PLAYS, radiusAt, RATE, readTune, readVinylLink, packTune, RIM, spinAt, STYLE_NAME, STYLES, trackStart, TURN, vinylLink, wrap, type Dress, type Side, type Style, type Tune } from "@/lib/vinyl";
import { deliver } from "../ar/capture";
import { saveBlob, slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { FONT_VAR } from "../render";
import { savedTake } from "../sound/takes";
import { printLogo } from "../print-logo";
import { labelArt, labelCut, readShape, sleeveBack, sleeveFront, sleeveSheet, spineArt, type Print } from "./art";
import { openFlat, type Flat } from "./flat";
import type { Player } from "./player";
import { between, camOf, deckView, ease, mix, power, REST, shown, touch, UP, type Cam, type Look } from "./shots";
import type { Stage, Vinyl as Wear } from "./stage";
import type { Track } from "./vinyl.worker";

/** Seconds the arm takes to swing over and land; the music under the needle starts that much earlier, unheard. */
const SWING = 0.75;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = (n: number) => { const s = Math.max(0, Math.floor(n / RATE)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
/** The track at sample `n`; before the first one that is the first. */
const trackOf = (s: Side, n: number) => Math.max(0, ORDER.findLastIndex((_, i) => trackStart(s, i) <= n));
const family = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
/** Pixels to a side and pictures averaged, from the best to what an old laptop can turn in time. */
const LADDER: [number, number][] = [[2, 2], [1.5, 1], [1, 1], [0.75, 1], [0.5, 1]];

type Cutting = { of: KitLogo; tune: Tune; side: Side; waves: Float32Array<ArrayBuffer>[]; loud: (Float32Array<ArrayBuffer> | null)[]; sounds: (Stereo | null)[] };
type Pics = Partial<Record<"label" | "front" | "back" | "spine", HTMLCanvasElement>>;
/** What the drawing shows before the logo is read: a side of four tracks, in the colors of the example. */
const PLAIN = cut(ORDER.map(() => 15 * RATE)), SAMPLE = ["#FF6B35", "#F4F1EA", "#E0348C"];
/** The real record fades in over the drawing in this many ms. */
const FADE = 500;
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Plays one track and cuts its groove in a worker. Call what it returns to stop early. */
function cutTrack(score: Score, done: (t: Track) => void, fail: () => void): () => void {
  const worker = new Worker(new URL("./vinyl.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Track>) => { worker.terminate(); done(data); };
  worker.onerror = () => { worker.terminate(); fail(); };
  worker.postMessage(score);
  return () => worker.terminate();
}

/** The logo's kit, or one made up from the colors an uploaded logo or a link brings along. */
function kitOf(l: KitLogo, own: Kit | null): Kit {
  const roles = ["ground", "accent", "text", "extra"] as const;
  return own ?? { version: 1, name: l.source.name, ticker: "", logo: { src: "", aspect: 1 }, colors: l.colors.slice(0, 4).map((value, i) => ({ role: roles[i], value })), type: { display: l.source.display, text: "text" }, rules: { logoClearSpace: 0.5, minTextContrast: 4.5 } };
}

/** /vinyl: the brand's sound cut into a record that can be played, scratched and looked at down to the groove. */
export default function Vinyl() {
  const of = useKitLogo(() => readVinylLink(location.search, location.hash)), { logo } = of, mark = logo?.mark ?? null;
  const [style, setStyle] = useState<Style>("solid");
  const [title, setTitle] = useState("Side one");
  const [names, setNames] = useState<string[]>(ORDER.map(() => ""));
  const [art, setArt] = useState<{ of: KitLogo; pic: HTMLCanvasElement } | null>(null);
  const [record, setRecord] = useState<Cutting | null>(null);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<"" | "sound" | "logo">("");
  /** The real record is up. Until then, and where it cannot be drawn, the plain drawing under it shows. */
  const [real, setReal] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const [look, setLook] = useState<Look>("record");
  const [zoom, setZoom] = useState(0);
  const [wide, setWide] = useState(16 / 9);
  const [on, setOn] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [held, setHeld] = useState(false);
  const [sec, setSec] = useState(0);
  const [busy, setBusy] = useState<{ what: "video" | "sleeve" | "label" | "groove"; part: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), plain = useRef<HTMLCanvasElement>(null), asked = useRef<{ key: string | null; tune: Tune | null } | null>(null);
  /** What moves between frames. `motor`: the disc turns by itself. `down`: the needle is in the groove. */
  const run = useRef({
    stage: null as Stage | null, flat: null as Flat | null, real: false, since: 0, busy: true, ask: 0 as number | ReturnType<typeof setTimeout>,
    wear: null as { vinyl: Wear; paper: string; ground: string } | null, pics: {} as Pics,
    /** What the stage was given last. */
    sent: {} as Pics & { side?: Cutting; vinyl?: Wear; paper?: string },
    player: null as Player | null, opening: false, cutting: null as Cutting | null, /** The needle waits over a track that is still being cut. */ wait: null as number | null, pos: 0, off: 0, motor: false, down: false, out: REST, lift: 12,
    swing: null as null | { at: number; out: number; lift: number; to: "disc" | "rest" }, zoom: 0, aim: 0, look: "record" as Look, from: null as null | { cam: Cam; at: number }, cam: null as Cam | null,
    grab: null as null | { id: number; cam: Cam; angle: number; r: number; x: number; y: number; far: number; want: number }, key: 0, want: 0, raf: 0, last: 0, rung: 0, gaps: [] as number[], drawn: 0, fine: 0 as number | ReturnType<typeof setTimeout>, w: 0, h: 0, stop: false,
  });

  useEffect(() => {
    const l = readVinylLink(location.search, location.hash);
    setStyle(l.style); setNames(l.tracks);
    if (l.title || l.tune) setTitle(l.title);
    asked.current = { key: null, tune: l.tune };
  }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  // ---- the record ----
  useEffect(() => {
    if (!logo?.mark) return;
    let gone = false;
    const stops: (() => void)[] = [], own = of.upload || of.linked ? null : of.kits.find((k) => k.id === of.id)?.kit ?? null, src = logo.source.logo, a = asked.current;
    setRecord(null); setDone(0); setFailed("");
    if (a && a.key === null) a.key = logo.source.key;
    void (async () => {
      const drawn = () => printLogo(src, matchMedia("(pointer: coarse)").matches ? 1400 : 2400).catch(() => null);
      let tune = a?.key === logo.source.key ? a.tune : null, pic = tune || typeof src === "string" ? undefined : await drawn();
      if (pic === null) { if (!gone) setFailed("logo"); return; }
      if (!tune) {
        const traits = readTraits(kitOf(logo, own), await readShape(typeof src === "string" ? src : pic!.toDataURL())), raw = { traits, seed: savedTake(traits).seed };
        // Rounded as a link rounds it, so whoever opens the link hears exactly this.
        tune = readTune(packTune(raw)) ?? raw;
      }
      if (gone) return;
      const scores = ORDER.map((m) => compose(tune.traits, moodOf(m), "loop", tune.seed)), lens = scores.map((s) => Math.round(s.seconds * RATE)), side = cut(lens);
      const made: Cutting = { of: logo, tune, side, waves: lens.map((n) => new Float32Array(n)), loud: ORDER.map(() => null), sounds: ORDER.map(() => null) };
      setRecord(made);
      scores.forEach((s, i) => stops.push(cutTrack(s, ({ sound, wave, loud }) => {
        if (gone) return;
        if (sound[0].length !== lens[i]) return setFailed("sound");
        const r = run.current;
        made.sounds[i] = sound; made.waves[i] = wave; made.loud[i] = loud;
        if (r.sent.side === made) r.stage?.wave(0, i, wave, loud);
        r.player?.send({ put: { track: i, sound } });
        if (r.cutting === made && r.wait !== null && trackOf(side, r.wait) === i) void drop(r.wait);
        setDone((n) => n + 1); go();
      }, () => { if (!gone) setFailed("sound"); })));
      // The tracks take the longest, so they are under way before the logo is drawn for print.
      pic ??= await drawn();
      if (gone) return;
      if (pic) setArt({ of: logo, pic }); else setFailed("logo");
    })().catch(() => { if (!gone) setFailed("sound"); });
    return () => { gone = true; for (const s of stops) s(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logo]);

  const dress = useMemo<Dress | null>(() => {
    if (!logo?.mark) return null;
    const { colors, label } = logo.mark, size = colors.map((_, l) => label.reduce((n, v) => n + +(v === l), 0)), all = size.reduce((a, b) => a + b, 0);
    return dressOf(logo.colors, colors.filter((_, l) => size[l] > all * 0.06));
  }, [logo]);
  // The kit's colors are known before its logo is read.
  const worn = useMemo<Dress | null>(() => dress ?? (of.source ? dressOf(of.source.colors ?? SAMPLE, []) : null), [dress, of.source]);
  const tracks = useMemo(() => ORDER.map((m, i) => ({ name: names[i].trim() || moodOf(m).name, time: record ? clock(record.side.loops[i] * PLAYS) : "" })), [names, record]);
  const print = useMemo<Print | null>(() => {
    if (!logo || art?.of !== logo || !dress) return null;
    return { logo: art.pic, name: logo.source.name, title: title.trim(), ground: dress.ground, ink: dress.ink, bands: dress.bands, label: dress.label, labelInk: dress.ink, face: family(logo.source.display) };
  }, [logo, art, dress, title]);
  const vinyl = useMemo<Wear | null>(() => (worn ? { style, colors: worn.vinyl } : null), [worn, style]);
  const ready = !!record && record.of === logo && !!print, whole = ready && done === ORDER.length;

  // ---- the deck ----
  const view = (r = run.current): { cam: Cam; n: number; zoom: number } => {
    const n = r.cutting ? (r.motor || r.down ? r.player?.now().pos ?? r.pos : r.pos) : 0;
    r.pos = n;
    const z = r.look === "record" && r.real ? r.zoom : 0, want = camOf(r.look, z, r.w / Math.max(1, r.h), r.cutting?.side ?? PLAIN, n), k = r.from ? (performance.now() - r.from.at) / 700 : 1;
    if (k >= 1) r.from = null;
    return { cam: r.from ? between(r.from.cam, want, k) : want, n, zoom: z };
  };
  function draw(many: number) {
    const r = run.current;
    if (!r.wear || !r.w) return;
    const side = r.cutting?.side ?? PLAIN, { cam, n, zoom: z } = view(), d = { side, waves: r.cutting?.waves ?? [], n, off: r.off, out: r.out, lift: r.lift }, v = deckView(d, cam, r.motor ? shown(d, z) : n);
    // Down in the groove the lamps stand lower, so a crisp panel of light lies across it.
    const lamp = ease(z * 1.6); v.lamps = [v.lamps![0] + lamp * 240, v.lamps![1] - lamp * 190];
    // The sleeves are out of this picture, and drawing them would wait for a program that may not be built yet.
    if (r.look === "record" && !r.from) v.things = v.things.filter((o) => o.kind === "disc");
    r.cam = cam;
    if (r.real) r.stage!.draw(() => v, many);
    if (!r.real || performance.now() - r.since < FADE) r.flat?.({ view: v, side, vinyl: r.wear.vinyl, paper: r.wear.paper, print: { label: r.pics.label ?? null, sleeves: [r.pics.front ?? null, r.pics.back ?? null], spine: r.pics.spine ?? null, ground: r.wear.ground } });
  }
  /** Hands the stage what is new and lets it take over from the drawing once its programs are there; then has the rest built and handed over, a piece at a time. */
  function settle() {
    const r = run.current, s = r.stage, c = r.cutting, w = r.wear;
    clearTimeout(r.ask);
    if (!s || !w || r.stop) return;
    const again = (ms: number) => { r.busy = true; r.ask = setTimeout(settle, ms); }, over = r.look !== "record" || !!r.from;
    const put = (k: keyof Pics) => { const p = r.pics[k]; if (!p || r.sent[k] === p) return false; r.sent[k] = p; if (k === "spine") s.spine(p); else if (k === "label") s.label(0, p); else s.sleeve(k === "front" ? 0 : 1, p); return true; };
    try {
      const built = s.ready({ styles: [w.vinyl.style], sleeves: over }), label = r.pics.label;
      if (c && label && r.sent.side !== c) { r.sent.side = c; r.sent.label = label; r.sent.vinyl = w.vinyl; s.press(0, c.side, null, w.vinyl, label); c.loud.forEach((l, i) => { if (l) s.wave(0, i, c.waves[i], l); }); }
      if (r.sent.vinyl !== w.vinyl) { r.sent.vinyl = w.vinyl; s.look(0, w.vinyl); }
      if (r.sent.paper !== w.paper) { r.sent.paper = w.paper; s.table(w.paper); }
      put("label"); if (over) { put("front"); put("back"); put("spine"); }
      const up = built && !!c && !!label;
      if (up !== r.real) { r.real = up; r.since = performance.now(); setReal(up); }
      go();
      if (!built) again(30);
      else if (up && (put("front") || put("back") || put("spine") || !s.ready({ styles: [], sleeves: true }) || STYLES.some((x) => !s.ready({ styles: [x], sleeves: false })))) again(90);
      else r.busy = false;
    } catch { drawnOnly(); }
  }
  /** The real record is out of reach, from the start or because the browser took the graphics away: the drawing goes on alone. */
  function drawnOnly() { const r = run.current; clearTimeout(r.ask); r.stage = null; r.real = false; r.from = null; setReal(false); setNo3d(true); go(); }
  const fit = () => { const r = run.current, h = host.current; if (!h) return; r.w = h.clientWidth; r.h = h.clientHeight; const s = Math.min(devicePixelRatio || 1, LADDER[r.rung][0]), f = Math.min(devicePixelRatio || 1, 1.5), size = (k: number) => [Math.max(2, Math.round(r.w * k)), Math.max(2, Math.round(r.h * k))] as const; r.stage?.size(...size(s)); if (plain.current) [plain.current.width, plain.current.height] = size(f); setWide(r.w / Math.max(1, r.h)); };
  /** Runs while something moves; then one clean picture, and it stops. */
  function go() {
    const r = run.current;
    clearTimeout(r.fine);
    if (r.raf || r.stop || !r.flat) return;
    r.last = performance.now(); r.gaps = [];
    const tick = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - r.last) / 1000), quiet = calm();
      r.gaps.push(now - r.last); r.last = now;
      const side = r.cutting?.side ?? PLAIN;
      if (r.key) hand(byHand(-r.key * dt * 5));
      if (r.motor && r.down && !r.grab && !r.key && r.player && r.player.now().pos >= side.total - 1) up();
      if (r.swing) {
        const s = r.swing, p = quiet ? 1 : (now - s.at) / 1000 / SWING, disc = s.to === "disc";
        r.out = mix(s.out, disc ? radiusAt(side, r.motor ? r.player?.now().pos ?? r.pos : r.pos) : REST, ease(p / 0.8));
        r.lift = disc ? Math.max(mix(s.lift, 0, ease((p - 0.55) / 0.45)), s.lift < 5 ? UP * 0.5 * Math.sin(Math.PI * Math.min(1, p)) : 0) : mix(Math.max(s.lift, UP * 0.6 * Math.min(1, p * 5)), 12, ease((p - 0.5) / 0.5));
        if (p >= 1) { r.swing = null; r.lift = disc ? 0 : 12; if (disc) { r.down = true; r.player?.send({ down: true }); } }
      } else if (r.down) r.out = radiusAt(side, r.player?.now().pos ?? r.pos);
      r.zoom = quiet || Math.abs(r.aim - r.zoom) < 0.0015 ? r.aim : r.zoom + (r.aim - r.zoom) * (1 - Math.exp(-dt * 7));
      if (r.motor) r.off = quiet ? 0 : r.off * Math.exp(-dt * 8);
      if (quiet) r.from = null;
      const alive = (r.real && now - r.since < FADE) || r.motor || !!r.swing || !!r.from || r.zoom !== r.aim || !!r.grab || !!r.key;
      // Asked to keep still: the disc plays on, but its picture is only set right once a second.
      if (!quiet || r.grab || r.key || !r.motor || r.swing || now - r.drawn > 1000) { draw(LADDER[r.rung][1]); r.drawn = now; }
      setSec(Math.floor(r.pos / RATE));
      // Frames count only once nothing is being built beside them.
      if (!r.real || r.busy) r.gaps = [];
      if (r.gaps.length > 24) { const g = [...r.gaps].sort((a, b) => a - b)[12]; r.gaps = []; if (g > 25 && r.rung < LADDER.length - 1) { r.rung++; fit(); } }
      if (alive) { r.raf = requestAnimationFrame(tick); return; }
      r.raf = 0;
      if (r.real) r.fine = setTimeout(() => { if (r.real) draw(r.rung < 3 ? 12 : 4); }, 120);
    };
    r.raf = requestAnimationFrame(tick);
  }
  /** Moves the groove under the needle by hand; with the needle up only the disc turns. */
  function hand(by: number) {
    const r = run.current;
    if (!r.cutting) return;
    if (r.down && r.motor) { r.want = Math.max(0, Math.min(r.cutting.side.total, r.want + by)); r.player?.send({ want: r.want }); }
    else r.off = wrap(r.off - (by / TURN) * Math.PI * 2);
  }
  const hold = () => { const r = run.current; if (!r.down || !r.motor) return; r.want = r.player!.now().pos; r.player!.send({ held: true, want: r.want }); setHeld(true); };
  const release = () => { const r = run.current; r.player?.send({ held: false, rate: r.motor ? 1 : 0 }); setHeld(false); };

  /** Puts the needle down so that it lands at sample `n`, or just after where `now` says the disc is. */
  async function drop(n: number, now = false) {
    const r = run.current, c = r.cutting;
    if (!c || r.opening) return;
    if (!r.player) {
      r.opening = true;
      try {
        const { openPlayer } = await import("./player"), p = await openPlayer(c.side, c.sounds);
        if (r.cutting !== c || r.stop) { p.close(); return; }
        r.player = p;
      } catch { toast.error("This browser could not start the sound. Try a recent Chrome, Edge, Firefox or Safari."); return; } finally { r.opening = false; }
    }
    const early = !c.sounds[trackOf(c.side, n)];
    r.wait = early ? n : null; setWaiting(early);
    const was = spinAt(c.side, r.motor ? r.player.now().pos : r.pos) + r.off, start = Math.max(0, now ? n : n - (calm() ? 0 : SWING) * RATE);
    r.player.send({ pos: start, rate: 1, held: false, down: false });
    r.pos = start; r.off = wrap(was - spinAt(c.side, start)); r.motor = true; r.down = false;
    // Its track is still being cut: the disc turns already, and the needle follows as soon as there is something to hear.
    r.swing = early ? null : { at: performance.now(), out: r.out, lift: r.lift, to: "disc" };
    setOn(true); setHeld(false); go();
  }
  function up() {
    const r = run.current;
    if (!r.motor) return;
    r.pos = r.player?.now().pos ?? r.pos; r.motor = r.down = false; r.key = 0; r.wait = null; setWaiting(false);
    if (r.cutting && r.pos >= r.cutting.side.total - 1) r.pos = trackStart(r.cutting.side, 0);
    r.player?.send({ down: false, held: false, rate: 0 });
    r.swing = { at: performance.now(), out: r.out, lift: r.lift, to: "rest" };
    setOn(false); setHeld(false); go();
  }
  const toggle = () => { const r = run.current; if (r.motor) up(); else if (r.cutting) void drop(Math.max(r.pos, trackStart(r.cutting.side, 0))); };
  const play = (i: number) => { if (!record) return; show("record"); void drop(trackStart(record.side, i)); };
  function show(l: Look) {
    const r = run.current;
    if (r.look === l) return;
    r.from = r.cam && r.real && !calm() ? { cam: r.cam, at: performance.now() } : null;
    r.look = l; setLook(l); go(); settle();
  }
  const magnify = (z: number) => { run.current.aim = z; setZoom(z); go(); };

  // ---- touch, mouse and keys ----
  const under = (e: { clientX: number; clientY: number }, cam: Cam | null): [number, number] | null => { const b = canvas.current?.getBoundingClientRect(); return b && cam ? touch(cam, (e.clientX - b.left - b.width / 2) / b.height, (b.height / 2 - (e.clientY - b.top)) / b.height) : null; };
  const onDisc = (p: [number, number] | null) => !!p && Math.hypot(...p) < RIM + 4;
  function grabDisc(e: React.PointerEvent<HTMLDivElement>) {
    const r = run.current, p = under(e, r.cam);
    if (e.button || !ready || r.look !== "record" || r.grab || !p || !onDisc(p)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    r.grab = { id: e.pointerId, cam: r.cam!, angle: Math.atan2(p[1], p[0]), r: Math.hypot(...p), x: e.clientX, y: e.clientY, far: 0, want: 0 };
    hold(); go();
  }
  function moveDisc(e: React.PointerEvent) {
    const g = run.current.grab;
    if (g?.id !== e.pointerId) return;
    g.far = Math.max(g.far, Math.hypot(e.clientX - g.x, e.clientY - g.y));
    const p = under(e, g.cam);
    // So near the hole a hair's move would be half a turn.
    if (!p || Math.hypot(...p) < 8) return;
    const a = Math.atan2(p[1], p[0]);
    if (g.far >= 5) hand(byHand(wrap(a - g.angle)));
    g.angle = a;
  }
  function letGo(e: React.PointerEvent, tapped: boolean) {
    const r = run.current, g = r.grab;
    if (g?.id !== e.pointerId) return;
    r.grab = null; release();
    if (!tapped || g.far >= 5 || !r.cutting || g.r < LABEL) return;
    // A tap: the needle comes down in the groove that was touched, without the disc jumping.
    const { side } = r.cutting, n = r.motor ? r.player!.now().pos : r.pos, at = Math.max(LAST, Math.min(RIM, g.r)), turn = (needleAngle(at) - spinAt(side, n) - r.off) / (Math.PI * 2);
    void drop(Math.min(side.total - RATE, grooveNear(side, at, turn)), true);
  }
  function keys(e: React.KeyboardEvent) {
    const r = run.current, way = { ArrowRight: 1, ArrowLeft: -1 }[e.key], side = r.cutting?.side;
    if (!side || !ready || e.target !== e.currentTarget) return;
    if (way) {
      e.preventDefault();
      if (r.key === way) return;
      if (!r.key) hold();
      r.key = way; go();
    } else if (["Enter", " "].includes(e.key)) { e.preventDefault(); if (!e.repeat) toggle(); }
    else if (["PageUp", "PageDown", "Home"].includes(e.key)) { e.preventDefault(); play(e.key === "Home" ? 0 : Math.max(0, Math.min(ORDER.length - 1, track + (e.key === "PageDown" ? 1 : -1)))); }
  }
  const keyUp = () => { const r = run.current; if (!r.key) return; r.key = 0; release(); };

  useEffect(() => {
    let gone = false;
    const r = run.current, h = host.current;
    r.stop = false;
    // A finger on the disc scratches; beside it the page scrolls as it should. Only a listener that may stop the scroll can tell the two apart.
    const keep = (e: TouchEvent) => { if (r.look === "record" && r.cutting && e.touches.length === 1 && onDisc(under(e.touches[0], r.cam))) e.preventDefault(); };
    h?.addEventListener("touchstart", keep, { passive: false });
    if (!h || !plain.current) return;
    r.flat = openFlat(plain.current);
    const watch = new ResizeObserver(() => { fit(); go(); });
    watch.observe(h); fit();
    // The drawing is on the screen first.
    void new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0))).then(() => import("./stage")).then(({ openStage }) => {
      if (gone || !canvas.current) return;
      r.stage = openStage(canvas.current, 2, matchMedia("(pointer: coarse)").matches ? 1024 : 2048); r.sent = {};
      canvas.current.addEventListener("webglcontextlost", () => { if (!gone) drawnOnly(); });
      fit(); settle();
    }).catch(() => { if (!gone) drawnOnly(); });
    return () => { gone = true; r.stop = true; cancelAnimationFrame(r.raf); clearTimeout(r.fine); clearTimeout(r.ask); r.raf = 0; watch.disconnect(); h.removeEventListener("touchstart", keep); r.player?.close(); r.player = null; r.stage?.close(); r.stage = null; r.flat = null; r.real = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Another record: the needle goes up and the old one is taken off.
  useEffect(() => {
    const r = run.current;
    r.player?.close(); r.player = null; r.motor = r.down = false; r.swing = r.from = null; r.grab = null; r.key = 0; r.wait = null; r.out = REST; r.lift = 12; r.off = 0; r.cutting = record;
    r.pos = record ? trackStart(record.side, 0) : 0;
    setOn(false); setHeld(false); setWaiting(false); setSec(0); settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record]);
  useEffect(() => { if (!vinyl || !worn) return; const r = run.current, first = !r.wear; r.wear = { vinyl, paper: worn.paper, ground: worn.label }; if (first) draw(1); settle(); go(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [vinyl, worn]);
  const sheet = useMemo(() => tracks.map((t) => `${t.name}|${t.time}`).join("\n"), [tracks]);
  useEffect(() => {
    const r = run.current;
    if (!print) { r.pics = {}; settle(); go(); return; }
    let gone = false;
    const show = (k: keyof Pics, c: HTMLCanvasElement) => { r.pics = { ...r.pics, [k]: c }; settle(); go(); };
    if (!r.pics.label) show("label", labelArt(print, 1024));
    // Typing goes on while the print waits; the letters have to be loaded before they can be printed.
    const t = setTimeout(() => void (async () => {
      await Promise.all([800, 600].map((w) => document.fonts.load(`${w} 40px ${print.face}`, `${print.name}${print.title}${sheet}33⅓`))).catch(() => null);
      const steps: [keyof Pics, () => HTMLCanvasElement][] = [["label", () => labelArt(print, 1024)], ["front", () => sleeveFront(print, 2048)], ["back", () => sleeveBack(print, tracks, 2048)], ["spine", () => spineArt(print, 4096, 42)]];
      for (const [k, make] of steps) { if (gone) return; show(k, make()); await pause(40); }
    })(), 120);
    return () => { gone = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [print, sheet]);

  // ---- files ----
  const name = of.source?.name ?? "Logo", file = slug(name), locked = busy !== null, shared = of.share();
  const link = shared && record && record.of === logo && typeof location !== "undefined" ? vinylLink(location.origin, shared, { style, title, tracks: names, tune: record.tune }) : "";
  async function save(what: "video" | "sleeve" | "label" | "groove") {
    if (!record || !print || !vinyl || !dress || locked) return;
    if (what === "video") up();
    setBusy({ what, part: 0 });
    // A breath, so the button can say what it is doing before the page is busy.
    await pause(60);
    try {
      if (what === "groove") saveBlob(new Blob([grooveSvg(record.side, record.waves, name)], { type: "image/svg+xml" }), `${file}-groove.svg`);
      else {
        const files = await import("./files");
        if (what === "video") {
          const got = await files.vinylVideo({ side: record.side, waves: record.waves, sounds: record.sounds as Stereo[], vinyl, print, paper: dress.paper }, (part) => setBusy({ what, part }));
          await deliver(got.blob, `${file}-vinyl.${got.ext}`);
        } else if (what === "label") await deliver(await files.pngOf(labelCut(print, 2362), 600), `${file}-record-label.png`);
        else {
          let dpi = 300, c = sleeveSheet(print, tracks, dpi);
          if (!c) { dpi = 200; c = sleeveSheet(print, tracks, dpi); }
          if (!c) throw new Error("This browser has no room for a picture this big. Try it on a computer.");
          await deliver(await files.pngOf(c, dpi), `${file}-sleeve-${dpi}dpi.png`);
          if (dpi < 300) toast.info("Saved at 200 dots per inch, the most this browser can hold. A computer makes it at 300.");
        }
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); } finally { setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this record, with the same sound." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or press your own record.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/vinyl">Press yours</a></Button>
      </main>
    );
  }
  const empty = !!logo && (!mark || failed === "logo"), paper = worn?.paper ?? "#F1E4D3", pos = sec * RATE, side = record?.side ?? null, track = side ? trackOf(side, pos + RATE) : 0;
  const trouble = empty ? "This logo has no clear shape to print. Pick another kit, or upload a logo with a see-through background." : failed === "sound" ? "The sound could not be made. Reload the page to try again." : "";
  const status = trouble || (!ready ? "Reading the logo" : waiting ? `Cutting track ${track + 1}, one moment` : on ? `${clock(pos)} · ${tracks[track].name}` : done < ORDER.length ? `Cutting track ${done + 1} of ${ORDER.length}` : "Needle up");
  const what = (w: NonNullable<typeof busy>["what"], label: string) => (busy?.what === w ? (w === "video" ? `${Math.round(busy.part * 100)}%` : "Working") : label), icon = (w: NonNullable<typeof busy>["what"], I: typeof LuImage) => (busy?.what === w ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <I aria-hidden />);
  return (
    <main>
      <section aria-label="Record deck" className="relative text-[#17131A]" style={{ background: paper }}>
        <div className={cn("px-5 pt-8 transition-opacity duration-300 lg:pointer-events-none lg:absolute lg:top-10 lg:left-10 lg:z-10 lg:w-[26%] lg:max-w-sm lg:p-0", (look === "spine" || (look === "record" && zoom > 0.04)) && "lg:opacity-0")}>
          <h1 className="font-heading text-[2.9rem] leading-[0.9] font-extrabold tracking-[-0.045em] lg:text-[clamp(2.75rem,4.6vw,4.5rem)]">Pressed on vinyl</h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed">The sound your logo makes, cut into a record in your colors. Tap the record to put the needle there. Drag it to scratch.</p>
        </div>
        <div ref={host} className="relative h-[24rem] touch-pan-y rounded-lg outline-none select-none after:pointer-events-none after:absolute after:inset-2 after:rounded-2xl after:ring-[#17131A] focus-visible:after:ring-4 sm:h-[32rem] lg:h-[max(30rem,calc(100svh-11rem))]"
          role="slider" tabIndex={0} aria-label="Record. Left and right arrows scratch, Enter lifts and drops the needle, Page Up and Page Down change the track" aria-valuemin={0} aria-valuemax={side ? Math.floor(side.total / RATE) : 0} aria-valuenow={sec} aria-valuetext={ready ? `${on ? "Playing" : "Needle up"}, track ${track + 1}, ${tracks[track].name}` : status} aria-disabled={!ready}
          onPointerDown={grabDisc} onPointerMove={moveDisc} onPointerUp={(e) => letGo(e, true)} onPointerCancel={(e) => letGo(e, false)} onKeyDown={keys} onKeyUp={keyUp} onBlur={keyUp}>
          <div className={cn("absolute inset-0", look === "record" && (held ? "cursor-grabbing" : "cursor-grab"), !!trouble && "invisible")} aria-hidden>
            <canvas ref={plain} className="absolute inset-0 size-full" />
            <canvas ref={canvas} className="absolute inset-0 size-full transition-opacity motion-reduce:transition-none" style={{ opacity: real ? 1 : 0, transitionDuration: `${FADE}ms` }} />
          </div>
          {trouble && (
            <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
              {trouble}
            </p>
          )}
        </div>
        <div className="grid gap-x-8 gap-y-4 px-5 pb-7 lg:grid-cols-[1fr_auto_1fr] lg:items-end lg:px-10">
          <div className="order-2 max-w-md lg:order-1 [&_[role=radiogroup]]:h-13"><Pills label="Look at" value={look} options={[["record", "Record"], ["front", "Front"], ["spine", "Spine"], ["back", "Back"]] as const} onChange={show} disabled={!!trouble} /></div>
          <div className="order-1 flex flex-col items-center gap-2 lg:order-2">
            <p className="text-sm font-medium tabular-nums">{status}</p>
            {no3d && <p className="max-w-xs text-center text-sm">This browser shows a drawing of your record. The close-up and the video need WebGL 2, which a recent Chrome, Edge, Firefox or Safari has.</p>}
            <button type="button" disabled={!ready || !!trouble || locked} onClick={() => { show("record"); toggle(); }}
              className="flex h-16 w-full items-center justify-center gap-3 rounded-full bg-[#17131A] px-9 font-heading text-xl font-extrabold tracking-[-0.02em] text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-[#17131A]/50 focus-visible:ring-offset-2 disabled:opacity-60 motion-safe:active:scale-[0.97] sm:w-72">
              {on ? <LuSquare className="size-5" aria-hidden /> : <LuDisc3 className="size-6" aria-hidden />}{on ? "Lift the needle" : "Drop the needle"}
            </button>
          </div>
          <div className="order-3 w-full max-w-md lg:justify-self-end">
            <div className="flex justify-between text-sm"><label htmlFor="vinyl-zoom" className="font-medium">Zoom to the needle</label><span className="tabular-nums">{Math.round(power(zoom, wide))}×</span></div>
            <input id="vinyl-zoom" type="range" min={0} max={100} value={Math.round(zoom * 100)} disabled={!real || !!trouble || look !== "record"} onChange={(e) => magnify(+e.target.value / 100)} className="h-11 w-full accent-[#17131A] outline-none focus-visible:ring-4 focus-visible:ring-[#17131A]/50 disabled:opacity-40" />
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-x-14 gap-y-10 px-5 py-10 md:grid-cols-2 lg:grid-cols-3 lg:px-10 lg:py-14">
        <div className="space-y-7">
          <LogoPicker of={of} />
          <fieldset>
            <legend className="text-sm font-medium">Vinyl</legend>
            <div className="mt-2 grid grid-cols-5 gap-1">
              {STYLES.map((s) => (
                <label key={s} className="group flex cursor-pointer flex-col items-center gap-2 rounded-xl py-2 text-center text-[13px] leading-tight text-muted-foreground has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring">
                  <input type="radio" name="vinyl-style" value={s} checked={style === s} onChange={() => setStyle(s)} className="sr-only" />
                  <Swatch style={s} colors={worn?.vinyl ?? ["#FF6B35", "#F4F1EA", "#E0348C"]} on={style === s} />
                  {STYLE_NAME[s]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="vinyl-title" className="text-sm font-medium">Title</label>
            <Input id="vinyl-title" value={title} maxLength={MAX_TITLE} autoComplete="off" placeholder="No title" onChange={(e) => setTitle(cleanTitle(e.target.value))} className="h-11 rounded-xl px-4" />
          </div>
          <div role="group" aria-label="Tracks" className="space-y-2">
            <p className="text-sm font-medium" aria-hidden>Tracks</p>
            {ORDER.map((m, i) => (
              <div key={m} className="flex items-center gap-2">
                <Button variant={on && track === i ? "default" : "secondary"} className="size-11 rounded-full p-0" disabled={!ready || locked} aria-label={`Play track ${i + 1}, ${tracks[i].name}`} onClick={() => play(i)}><LuPlay aria-hidden /></Button>
                <Input aria-label={`Name of track ${i + 1}`} value={names[i]} maxLength={MAX_TITLE} autoComplete="off" placeholder={moodOf(m).name} onChange={(e) => setNames((all) => all.map((v, k) => (k === i ? cleanTitle(e.target.value) : v)))} className="h-11 min-w-0 flex-1 rounded-xl px-4" />
                <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">{tracks[i].time}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-3 md:col-span-2 lg:col-span-1">
          <p className="text-sm font-medium">Take it with you</p>
          <Button className="h-12 w-full rounded-full text-base" disabled={!whole || no3d || locked} onClick={() => void save("video")}>{icon("video", LuDownload)}{what("video", "Save the video")}</Button>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("sleeve")}>{icon("sleeve", LuImage)}{what("sleeve", "Sleeve to print")}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("label")}>{icon("label", LuImage)}{what("label", "Label")}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!whole || locked} onClick={() => void save("groove")}>{icon("groove", LuDownload)}{what("groove", "Groove")}</Button>
          </div>
          <Button variant="secondary" className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 12 seconds in full HD, with sound. The sleeve is one sheet with back, spine and front, 12⅜ inches high. The groove is an SVG at true size; the fastest wiggles are smoothed. Everything is made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{on ? `Playing ${tracks[track].name}` : whole ? "The record is ready." : ""}</p>
    </main>
  );
}

/** A small disc in the style's own colors, with hard edges like the real one. */
function Swatch({ style, colors: [a, b, c], on }: { style: Style; colors: [string, string, string]; on: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-12 rounded-full ring-offset-3 ring-offset-background transition-shadow", on && "ring-3 ring-foreground")} aria-hidden>
      {style === "clear" && <circle cx="24" cy="24" r="24" fill="#fff" />}
      <circle cx="24" cy="24" r="24" fill={style === "black" ? "#151316" : a} fillOpacity={style === "clear" ? 0.62 : 1} />
      {style === "clear" && <path d="M0 24a24 24 0 0 1 41-17L7 41A24 24 0 0 1 0 24Z" fill="#fff" fillOpacity="0.38" />}
      {style === "split" && <path d="M0 24a24 24 0 0 0 48 0Z" fill={b} />}
      {style === "splatter" && [[24, 5, 2.2, 6, 0, b], [38, 11, 1.6, 5, 48, c], [44, 26, 1.8, 4.5, 96, b], [36, 39, 2.4, 6, 140, b], [22, 43, 1.5, 4.5, 185, c], [9, 36, 2.1, 6, 230, b], [5, 22, 1.5, 5, 275, c], [12, 10, 1.9, 5.5, 318, b]].map(([x, y, rx, ry, t, f], i) => <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} fill={String(f)} transform={`rotate(${t} ${x} ${y})`} />)}
      <circle cx="24" cy="24" r="16" fill="none" stroke="#fff" strokeOpacity={style === "black" ? 0.22 : 0.3} />
      <circle cx="24" cy="24" r="8" fill={style === "black" ? a : "#17131A"} /><circle cx="24" cy="24" r="1.6" fill="#fff" />
      <circle cx="24" cy="24" r="23.5" fill="none" stroke="#fff" strokeOpacity="0.35" />
    </svg>
  );
}
