import { easeOut, type Frame, type LayerPose } from "../motion.ts";
import { isVoice, type VoiceId } from "../video-assist.ts";
import { MAX_TEXT } from "../parse.ts";
import { captionSeconds, cleanCaptions, type Captions } from "./captions.ts";
import { ancestors, descendants, type Doc, type FrameNode, type Node, type TextNode } from "./model.ts";

/**
 * Canvas to video: the frames of a design play in order as scenes, each layer of a frame enters (and may leave) with a
 * preset, and an optional voice-over and music bed play under it. Everything here is pure: the editor keeps the plan
 * in `doc.video`, the renderer asks for a scene and a pose per layer at a time.
 *
 * Brand checks hold per scene: every scene has at least MIN_HOLD seconds where every layer is at rest, so that
 * moment is exactly the checked frame.
 */

export const TRANSITIONS = ["cut", "fade", "slide", "pixel"] as const;
export type Transition = (typeof TRANSITIONS)[number];
export const TRANSITION_LABEL: Record<Transition, string> = { cut: "Cut", fade: "Fade", slide: "Slide", pixel: "Pixel wipe" };
export const TRANSITION_SECONDS: Record<Transition, number> = { cut: 0, fade: 0.5, slide: 0.6, pixel: 0.7 };

export const ENTERS = ["rise", "fade", "scale", "type", "draw", "zoom"] as const;
export type Enter = (typeof ENTERS)[number];
export const ENTER_LABEL: Record<Enter, string> = { rise: "Rise", fade: "Fade", scale: "Scale", type: "Type on", draw: "Draw", zoom: "Slow zoom" };
export const EXITS = ["fade", "rise", "scale"] as const;
export type Exit = (typeof EXITS)[number];

export const MUSIC = ["none", "pulse", "air", "brand"] as const;
export type Music = (typeof MUSIC)[number];
export const MUSIC_LABEL: Record<Music, string> = { none: "No music", pulse: "Pulse", air: "Air", brand: "Your brand's loop" };

/** One layer's motion: its entrance, when it starts (seconds into the scene), and an optional exit at the scene's end. */
export type Motion = { enter: Enter; at: number; exit: Exit | null };
/** seconds null: from the scene's text length. */
export type Scene = { frame: string; seconds: number | null; transition: Transition };
/** A voice-over from GPU nodes: the words it says, the voice, and where its audio is served (our own output route). */
export type VoiceOver = { url: string; text: string; voice: VoiceId };
export type VideoPlan = { v: 1; scenes: Scene[] | null; motion: Record<string, Motion>; music: Music; voice: VoiceOver | null; captions?: Captions };

export const emptyPlan = (): VideoPlan => ({ v: 1, scenes: null, motion: {}, music: "none", voice: null });

export const ENTER_SECONDS = 0.7;
export const EXIT_SECONDS = 0.45;
export const MIN_HOLD = 1;
const STAGGER = 0.09, SPREAD = 0.3; // between the lines of one text, and at most across all of them
const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
const round = (x: number, step = 0.1) => Math.round(x / step) * step;

// ---- scenes ----------------------------------------------------------------------------------------------------

const isFrame = (d: Doc, id: string): boolean => d.nodes[id]?.type === "frame" && d.nodes[id].parent === null;
export const sameShape = (a: { w: number; h: number }, b: { w: number; h: number }) => Math.abs(a.w / a.h - b.w / b.h) < 0.01;

/**
 * The scenes of the video. The plan's own list when it has one, else every frame of the design in order. Only frames
 * of the first scene's shape play: a video has one size.
 */
export function scenesOf(d: Doc, plan: VideoPlan | undefined, first?: string | null): Scene[] {
  const own = plan?.scenes?.filter((s) => isFrame(d, s.frame));
  let list: Scene[] = own?.length ? own : d.roots.filter((id) => isFrame(d, id)).map((frame) => ({ frame, seconds: null, transition: "fade" as Transition }));
  if (!own?.length && first && isFrame(d, first)) list = [list.find((s) => s.frame === first)!, ...list.filter((s) => s.frame !== first)];
  const shape = list[0] && d.nodes[list[0].frame];
  return shape ? list.filter((s) => sameShape(d.nodes[s.frame], shape)) : [];
}

/** Frames that could join the video (same shape, not in it yet). */
export const framesOutside = (d: Doc, scenes: Scene[]) =>
  d.roots.filter((id) => isFrame(d, id) && !scenes.some((s) => s.frame === id) && (!scenes[0] || sameShape(d.nodes[id], d.nodes[scenes[0].frame])));

/** The video's pixel size for frames of this shape: 1080 on the short side, at most 1920 on the long one, even numbers. */
export function videoSizeFor(w: number, h: number) {
  let k = 1080 / Math.min(w, h);
  if (Math.max(w, h) * k > 1920) k = 1920 / Math.max(w, h);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { width: even(w * k), height: even(h * k) };
}

// ---- tracks: the layers of a frame that move --------------------------------------------------------------------

/** The layers that get a track: the frame's own children, top first (as the layers panel lists them). A group moves as one. */
export const tracksOf = (d: Doc, frame: string): Node[] =>
  ((d.nodes[frame] as FrameNode | undefined)?.children ?? []).map((id) => d.nodes[id]).filter((n) => n && !n.hidden).reverse();

/** The presets a layer can enter with: type on for text, draw (a wipe from the left) for everything else, and for pictures a slow zoom: there from the first moment, easing back to their place. */
export const entersFor = (n: Node): Enter[] => ENTERS.filter((e) => (e === "type" ? n.type === "text" : e === "draw" ? n.type !== "text" : e === "zoom" ? n.type === "material" || n.type === "image" : true));

/** Motion for a layer nobody set: shapes and pictures first, the logo, then the words biggest first, the QR last. */
export function defaultMotion(d: Doc, frame: string): Record<string, Motion> {
  const out: Record<string, Motion> = {};
  const tracks = tracksOf(d, frame).reverse(); // paint order
  let back = 0;
  for (const n of tracks) {
    if (n.type === "text" || n.type === "qr" || n.type === "logo") continue;
    out[n.id] = { enter: n.type === "rect" || n.type === "ellipse" ? "fade" : "rise", at: round(Math.min(0.4, back)), exit: null };
    back += 0.08;
  }
  for (const n of tracks) if (n.type === "logo") out[n.id] = { enter: "draw", at: 0.15, exit: null };
  let at = 0.35;
  for (const n of tracks.filter((x): x is TextNode => x.type === "text").sort((a, b) => b.size - a.size)) {
    out[n.id] = { enter: "rise", at: round(at), exit: null };
    at += 0.3;
  }
  for (const n of tracks) if (n.type === "qr") out[n.id] = { enter: "fade", at: round(at), exit: null };
  return out;
}

/** The motion of every track of a frame: the plan's, checked against what the layer can do, or the default. */
export function motionsOf(d: Doc, plan: VideoPlan | undefined, frame: string): Record<string, Motion> {
  const def = defaultMotion(d, frame);
  const out: Record<string, Motion> = {};
  for (const n of tracksOf(d, frame)) {
    const m = plan?.motion[n.id] ?? def[n.id];
    out[n.id] = entersFor(n).includes(m.enter) ? m : { ...m, enter: "rise" };
  }
  return out;
}

/** How long a layer takes to enter: type on goes by the number of letters. */
export function enterSeconds(n: Node | undefined, m: Motion) {
  if (m.enter === "type" && n?.type === "text") return clamp(n.text.length * 0.03, 0.5, 2.2);
  if (m.enter === "zoom") return 2.4;
  return m.enter === "draw" ? 1 : n?.type === "text" ? ENTER_SECONDS + SPREAD : ENTER_SECONDS;
}

/** Words in a frame (its texts, hidden ones left out). */
export const wordsIn = (d: Doc, frame: string) =>
  descendants(d, frame).map((id) => d.nodes[id]).filter((n): n is TextNode => n?.type === "text" && !n.hidden).reduce((s, t) => s + (t.text.match(/\S+/g)?.length ?? 0), 0);

export type TimedScene = Scene & { start: number; seconds: number; auto: number; min: number; enterEnd: number; exitAt: number };

/**
 * When each scene starts and how long it lasts. A scene with no length set lasts until its last layer is in, plus the
 * time to read its words (about 3.5 words a second), between 2.5 and 12 seconds. No scene is shorter than its
 * entrances, its exits and MIN_HOLD seconds at rest between them. Captions may ask for longer, to read at an easy pace.
 */
export function timeline(d: Doc, plan: VideoPlan | undefined, first?: string | null): { scenes: TimedScene[]; total: number } {
  let start = 0;
  const scenes = scenesOf(d, plan, first).map((s, i) => {
    const ms = motionsOf(d, plan, s.frame);
    const enterEnd = Math.max(0, ...Object.entries(ms).map(([id, m]) => m.at + enterSeconds(d.nodes[id], m)));
    const exits = Object.values(ms).some((m) => m.exit);
    const min = Math.ceil((enterEnd + MIN_HOLD + (exits ? EXIT_SECONDS : 0)) * 10 - 1e-6) / 10;
    const auto = clamp(round(Math.max(enterEnd + Math.max(1.5, wordsIn(d, s.frame) / 3.5), captionSeconds(d, plan, s.frame)), 0.5), 2.5, 12);
    const seconds = Math.max(min, s.seconds ?? auto);
    const t: TimedScene = { ...s, transition: i === 0 ? "cut" : s.transition, start, seconds, auto, min, enterEnd, exitAt: exits ? seconds - EXIT_SECONDS : seconds };
    start += seconds;
    return t;
  });
  return { scenes, total: round(start, 0.001) };
}

/** Where time t falls: the scene, seconds into it, and the transition from the scene before (p from 0 to 1) while it runs. */
export function sceneAt(scenes: TimedScene[], t: number): { index: number; local: number; from: number | null; p: number } | null {
  if (!scenes.length) return null;
  let i = scenes.findIndex((s) => t < s.start + s.seconds);
  if (i < 0) i = scenes.length - 1;
  const s = scenes[i], local = clamp(t - s.start, 0, s.seconds), run = TRANSITION_SECONDS[s.transition];
  if (i > 0 && run > 0 && local < run) return { index: i, local, from: i - 1, p: easeInOut(local / run) };
  return { index: i, local, from: null, p: 1 };
}

export const easeInOut = (x: number) => { const v = clamp(x, 0, 1); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };

/**
 * The pixel wipe: a grid of square cells across the frame, each with the share of the transition after which it shows
 * the new scene. Left to right with a seeded scatter, so the wipe has a direction and crisp edges.
 */
export function pixelCells(width: number, height: number, seed = 7): { cols: number; rows: number; at: Float32Array } {
  const cols = 24, rows = Math.max(1, Math.round((cols * height) / width)), at = new Float32Array(cols * rows);
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) at[r * cols + c] = clamp(0.62 * (c / (cols - 1)) + 0.36 * rnd(), 0, 0.98);
  return { cols, rows, at };
}

// ---- poses -----------------------------------------------------------------------------------------------------

export const REST: LayerPose = { alpha: 1, dx: 0, dy: 0, scale: 1, wipe: 1 };

function enterPose(e: Enter, p: number, dist: number): LayerPose {
  if (p >= 1) return REST;
  if (e === "zoom") return { ...REST, scale: 1.12 - 0.12 * Math.max(0, p) };
  if (p <= 0) return { ...REST, alpha: 0 };
  switch (e) {
    case "rise": return { ...REST, alpha: p, dy: (1 - p) * dist };
    case "scale": return { ...REST, alpha: p, scale: 0.85 + 0.15 * p };
    case "draw": return { ...REST, alpha: Math.min(1, p * 3), wipe: p, scale: 0.96 + 0.04 * p };
    default: return { ...REST, alpha: p };
  }
}

function exitPose(e: Exit, p: number, dist: number): LayerPose {
  if (p <= 0) return REST;
  if (e === "rise") return { ...REST, alpha: 1 - p, dy: -p * dist };
  if (e === "scale") return { ...REST, alpha: 1 - p, scale: 1 - 0.08 * p };
  return { ...REST, alpha: 1 - p };
}

const join = (a: LayerPose, b: LayerPose): LayerPose =>
  a === REST ? b : b === REST ? a : { alpha: a.alpha * b.alpha, dx: a.dx + b.dx, dy: a.dy + b.dy, scale: a.scale * b.scale, wipe: Math.min(a.wipe, b.wipe) };

const exitP = (m: Motion, local: number, exitAt: number) => (m.exit ? clamp((local - exitAt) / EXIT_SECONDS, 0, 1) ** 2 : 0);

/** A layer's pose `local` seconds into its scene. `dist` is how far a rise travels (in the frame's pixels). */
export function poseAt(n: Node | undefined, m: Motion, local: number, exitAt: number, dist: number): LayerPose {
  const e = m.enter === "type" ? "fade" : m.enter;
  const pose = enterPose(e, easeOut((local - m.at) / enterSeconds(n, m)), dist);
  return m.exit ? join(pose, exitPose(m.exit, exitP(m, local, exitAt), dist)) : pose;
}

/** The poses of a text's lines: one after another for type on (each line wipes in by its share of the letters), staggered otherwise. */
export function linePoses(n: Node | undefined, m: Motion, lines: string[], local: number, exitAt: number, dist: number): LayerPose[] {
  const out = m.exit ? exitPose(m.exit, exitP(m, local, exitAt), dist) : REST;
  if (m.enter === "type") {
    const total = enterSeconds(n, m), chars = lines.map((l) => Math.max(1, l.length)), all = chars.reduce((a, b) => a + b, 0);
    let before = 0;
    return lines.map((_, j) => {
      const from = m.at + (before / all) * total, len = (chars[j] / all) * total;
      before += chars[j];
      const p = clamp((local - from) / len, 0, 1);
      return join(p >= 1 ? REST : p <= 0 ? { ...REST, alpha: 0 } : { ...REST, wipe: p }, out);
    });
  }
  const step = lines.length > 1 ? Math.min(STAGGER, SPREAD / (lines.length - 1)) : 0;
  return lines.map((_, j) => join(enterPose(m.enter, easeOut((local - m.at - j * step) / ENTER_SECONDS), dist), out));
}

/** The track (a child of the frame) a node belongs to, or null for the frame itself. */
export function trackOf(d: Doc, frame: string, id: string | null): string | null {
  if (!id || id === frame) return null;
  return [id, ...ancestors(d, id)].find((x) => d.nodes[x]?.parent === frame) ?? null;
}

/**
 * The motion frame of a scene at `local` seconds, for the layout flattenFrame made of it (`owners[i]` is the node of
 * layer i). Layers of the frame itself (its fill and scene) stay put.
 */
export function sceneFrame(d: Doc, scene: TimedScene, motions: Record<string, Motion>, layout: { height: number; layers: { type: string; block?: { lines: { text: string }[] } }[] }, owners: (string | null)[], local: number): Frame {
  const dist = layout.height * 0.05;
  const layers: LayerPose[] = [], lines: (LayerPose[] | null)[] = [];
  layout.layers.forEach((x, i) => {
    const tr = trackOf(d, scene.frame, owners[i]), m = tr ? motions[tr] : undefined;
    if (!m) { layers.push(REST); lines.push(null); return; }
    const n = d.nodes[tr!];
    if (x.type === "text" && x.block) {
      layers.push(REST);
      lines.push(linePoses(n, m, x.block.lines.map((l) => l.text), local, scene.exitAt, dist));
    } else {
      layers.push(poseAt(n, m.enter === "type" ? { ...m, enter: "fade" } : m, local, scene.exitAt, dist));
      lines.push(null);
    }
  });
  return { bg: { scale: 1, dx: 0, dy: 0 }, layers, lines, wipeLayers: true };
}

/** True when every layer of a frame is at rest: what is drawn is the checked frame. */
export const atRest = (f: Frame) =>
  f.layers.every((p) => p.alpha === 1 && !p.dx && !p.dy && p.scale === 1 && p.wipe === 1) && f.lines.every((ls) => !ls || ls.every((p) => p.alpha === 1 && !p.dx && !p.dy && p.scale === 1 && p.wipe === 1));

// ---- edits (pure, for the editor) -------------------------------------------------------------------------------

export const planOf = (d: Doc): VideoPlan => d.video ?? emptyPlan();
/** The plan with its scene list written out, so an edit to one scene keeps the rest as they play now. */
export const withScenes = (d: Doc, plan: VideoPlan, f: (s: Scene[]) => Scene[], first?: string | null): VideoPlan => ({ ...plan, scenes: f(scenesOf(d, plan, first).map(({ frame, seconds, transition }) => ({ frame, seconds, transition }))) });
export const moveScene = (s: Scene[], i: number, by: -1 | 1) => { const j = i + by; if (j < 0 || j >= s.length) return s; const o = s.slice(); [o[i], o[j]] = [o[j], o[i]]; return o; };

// ---- files -----------------------------------------------------------------------------------------------------

const VOICE_URL = /^\/api\/compute\/output\?u=[\w%.~!*'()-]{1,1800}$/;
const isId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,48}$/.test(v);
const sec = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(round(v, 0.01), lo, hi) : d);
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);

/**
 * A stored video plan, checked field by field (the file reader calls this with the nodes it kept). Version 1; an older
 * file has none and opens with the default motion. Unknown versions are dropped rather than guessed at.
 */
export function cleanPlan(v: unknown, nodes: Record<string, Node>): VideoPlan | null {
  const p = v as Record<string, unknown>;
  if (!p || typeof p !== "object" || p.v !== 1) return null;
  const scenes = Array.isArray(p.scenes)
    ? (p.scenes as Record<string, unknown>[]).slice(0, 60).filter((s) => s && isId(s.frame) && nodes[s.frame]?.type === "frame" && nodes[s.frame].parent === null)
      .map((s) => ({ frame: s.frame as string, seconds: s.seconds === null || s.seconds === undefined ? null : sec(s.seconds, 1, 30, 4), transition: oneOf(TRANSITIONS, s.transition, "fade") }))
    : null;
  const motion: Record<string, Motion> = {};
  if (p.motion && typeof p.motion === "object") {
    for (const [id, m] of Object.entries(p.motion as Record<string, Record<string, unknown>>).slice(0, 5000)) {
      if (!isId(id) || !nodes[id] || !m || typeof m !== "object" || !ENTERS.includes(m.enter as Enter)) continue;
      motion[id] = { enter: m.enter as Enter, at: sec(m.at, 0, 30, 0), exit: EXITS.includes(m.exit as Exit) ? (m.exit as Exit) : null };
    }
  }
  const vo = p.voice as Record<string, unknown> | null;
  const voice = vo && typeof vo === "object" && typeof vo.url === "string" && VOICE_URL.test(vo.url) && isVoice(vo.voice) && typeof vo.text === "string"
    ? { url: vo.url, text: vo.text.slice(0, MAX_TEXT), voice: vo.voice } : null;
  const captions = cleanCaptions(p.captions, nodes);
  return { v: 1, scenes: scenes?.length ? scenes : null, motion, music: oneOf(MUSIC, p.music, "none"), voice, ...(captions ? { captions } : {}) };
}
