import React, { useLayoutEffect, useRef } from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { createStage, type Stage } from "../../src/components/brand-board/stage.ts";
import type { MaterialColors } from "../../src/lib/brand-board.ts";
import type { Recipe } from "../../src/lib/brand-material.ts";
import { C, DISPLAY, MONO } from "./Ad";
import { ALL, clamp01, Fly, Grid, INK, knock, mix, PAPER, Say, spr, Type, World } from "./HolderFilm";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * A 15-second ad about being recognized, for people who have never heard of Lumeo: no token, no figures, no contract.
 * "You know a brand before you read it." The coin stands in one place while the world behind it changes on every beat;
 * after eight worlds the viewer does know it. A new world opens out of the coin as twelve wedges, one for each ray.
 * The worlds are drawn by the same material engine as the brand board (src/components/brand-board/stage.ts) in Lumeo's
 * own colors. 120 BPM: a beat is half a second. scripts/brand-ad-music.mjs has the same times.
 */

export const AD_FPS = 60, AD_FRAMES = 15 * AD_FPS;
const S = { worlds: 3, flash: 7, know: 8, wall: 10, end: 12 };
const COIN = { x: 1452, y: 540, r: 385 };

/* ---------- the worlds ---------- */

const NIGHT: MaterialColors = { ground: "#0B0A0A", floor: "#170B08", deep: "#5E2415", base: C.ember, light: "#FFD8C2", extra: C.violet, isLight: false };
const DUSK: MaterialColors = { ground: "#0D0818", floor: "#130A26", deep: "#37207A", base: C.violet, light: "#DCCBFF", extra: C.amber, isLight: false };
const ROSE: MaterialColors = { ground: "#14060E", floor: "#1E0714", deep: "#6B1642", base: C.rose, light: "#FFD0E4", extra: C.amber, isLight: false };
const GOLD: MaterialColors = { ground: "#120B03", floor: "#1C1004", deep: "#7A4A08", base: C.amber, light: "#FFF0CC", extra: C.rose, isLight: false };
const DAY: MaterialColors = { ground: PAPER, floor: "#B9502A", deep: "#E8845C", base: "#FFB08C", light: "#FFF6EE", extra: C.violet, isLight: true };

const sheet = (form: NonNullable<Recipe["sheet"]>["form"], s: Partial<NonNullable<Recipe["sheet"]>>, r: Partial<Recipe> = {}): Recipe => ({ form, name: form, gloss: 0.5, metal: 0.3, grain: 0.2, second: 0.24, round: 0.5, ...r, sheet: { form, scale: 1.3, warp: 0.4, stretch: 1, angle: 0, relief: 0.7, micro: 0, ...s } });
const solid = (form: NonNullable<Recipe["solid"]>["form"], s: Partial<NonNullable<Recipe["solid"]>>, r: Partial<Recipe> = {}): Recipe => ({ form, name: form, gloss: 0.7, metal: 0.3, grain: 0.1, second: 0.35, round: 0.5, ...r, solid: { form, turns: 4, spread: 1.15, depth: 3.6, size: 1.15, twist: 1, run: [{ size: 1, kind: 0 }, { size: 0.6, kind: 1 }, { size: 0.8, kind: 2 }, { size: 0.5, kind: 0 }], ...s } });

type World1 = { recipe: Recipe; colors: MaterialColors; seed: number; turn?: number; zoom?: number };
export const WORLDS: World1[] = [
  { recipe: sheet("folds", { angle: 0.5 }), colors: NIGHT, seed: 3 },
  { recipe: sheet("blocks", {}, { second: 0.3 }), colors: DUSK, seed: 5 },
  { recipe: solid("ribbon", {}), colors: NIGHT, seed: 11 },
  { recipe: sheet("pins", { scale: 1.2 }, { second: 0.35 }), colors: ROSE, seed: 8 },
  { recipe: sheet("ripples", { scale: 1.5 }), colors: DAY, seed: 4 },
  { recipe: sheet("weave", { scale: 1.5, angle: 0.785 }), colors: GOLD, seed: 6 },
  { recipe: solid("discs", {}), colors: DUSK, seed: 9 },
  { recipe: sheet("facets", { scale: 1.4 }, { metal: 0.5 }), colors: ROSE, seed: 12 },
  { recipe: sheet("terraces", { scale: 1.3, angle: -0.3 }), colors: NIGHT, seed: 7 },
];

/** One world, filling `w` x `h`. The side the words sit on fades to its plain ground, as on the brand board. */
export const Mat: React.FC<{ i: number; t: number; w?: number; h?: number; words?: boolean; calm?: number }> = ({ i, t, w = 1920, h = 1080, words = true, calm = 1040 }) => {
  const ref = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), { recipe, colors, seed, turn = 0, zoom = 1 } = WORLDS[i];
  useLayoutEffect(() => {
    stage.current = createStage(colors, recipe, seed);
    return () => { stage.current?.dispose(); stage.current = null; };
  }, [colors, recipe, seed]);
  useLayoutEffect(() => {
    const g = ref.current?.getContext("2d"), s = stage.current;
    if (!g || !s) return;
    const [at] = s.draw([{ w, h, look: { at: 0.2 + t * 0.02, zoom, turn: turn + t * 0.02, shift: [0.22, 0] }, calm: words ? { rect: { x: -200, y: -200, w: calm, h: h + 400 }, feather: 520 } : undefined }], (t / 14) % 1, 1);
    g.drawImage(s.canvas, at.x, at.y, w, h, 0, 0, w, h);
  });
  return <canvas ref={ref} width={w} height={h} style={{ display: "block", width: w, height: h }} />;
};

/* ---------- when each world opens ---------- */

const OPENS = [0, 3, 4, 5, 6, 7, 7.25, 7.5, 7.75];
export const WIPE = 0.36;
const SPINS = [1.5, ...OPENS.slice(1), 9]; // the coin turns once in the opening too, and once on "anywhere"
/** The words of each world. They sit inside it, so the next world wipes them away with it and two lines never cross. */
const ANY = { at: S.flash, lines: ["Any day."] };
const WORDS: { at: number; lines: string[]; size?: number; sun?: number }[] = [
  { at: -9, lines: ["You know", "a brand before", "you read it."], size: 130, sun: 2 }, { at: 3, lines: ["Monday."] }, { at: 4, lines: ["Launch", "day."] }, { at: 5, lines: ["Event", "night."] }, { at: 6, lines: ["Quiet", "Sunday."] },
  ANY, ANY, ANY, { at: S.know, lines: ["You’d know it", "anywhere."], size: 150, sun: 1 },
];
if (OPENS.length !== WORLDS.length || OPENS.length !== WORDS.length) throw new Error("one opening for each world");
const ease = (p: number) => 1 - (1 - clamp01(p)) ** 2.4;

/** Opens as twelve wedges from a point, one along each ray of the mark. */
export const Wedges: React.FC<{ t: number; at: number; until?: number; x: number; y: number; children: React.ReactNode }> = ({ t, at, until = 99, x, y, children }) => {
  if (t < at || t >= until) return null;
  const p = ease((t - at) / WIPE), deg = 30 * p, m = `repeating-conic-gradient(from ${-deg / 2 + (1 - p) * 24}deg at ${x}px ${y}px, #000 0deg ${deg}deg, transparent ${deg}deg 30deg)`;
  return <AbsoluteFill style={p < 1 ? { maskImage: m, WebkitMaskImage: m } : undefined}>{children}</AbsoluteFill>;
};

/** The coin, always in the same place. Both faces are the same, so after each half turn it stands as it did before. */
export const Coin: React.FC<{ turns: number; x: number; y: number; r: number; t: number; hit?: number }> = ({ turns, x, y, r, t, hit = 0 }) => (
  <ThreeCanvas width={1920} height={1080} camera={{ fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600], near: 10, far: 6000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 46px 44px rgba(0,0,0,.5))" }}>
    <Env />
    <ambientLight intensity={0.25} />
    <directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
    <group position={[x - 960, 540 - y, 0]} scale={(r / R) * (1 + hit * 0.05)} rotation={[0.13 + Math.sin(t * 0.9) * 0.05, -0.34 + Math.sin(t * 0.7) * 0.12 + turns * Math.PI, 0]}><Coin3D /></group>
  </ThreeCanvas>
);

const Lines: React.FC<{ t: number; at: number; lines: string[]; size: number; color: string; sun?: number; step?: number }> = ({ t, at, lines, size, color, sun, step = 0.07 }) => (
  <World t={t} sway={0}>
    {lines.map((l, i) => <Fly key={l} left t={t} at={at + i * step} kind="snap" to={{ x: -850, y: (i - (lines.length - 1) / 2) * size * 1.02 }} from={{ x: -220 }}><Type size={size} color={color} sun={i === sun ? ALL : undefined}>{l}</Type></Fly>)}
  </World>
);

/* ---------- 1 and 2: the worlds, the coin, the words ---------- */

const Stand: React.FC<{ t: number }> = ({ t }) => {
  const turns = SPINS.reduce((n, at) => n + spr(t, at - 0.05, "soft"), 0), hit = SPINS.reduce((n, at) => n + knock(t, at, 2.6, 7), 0);
  return (
    <AbsoluteFill>
      {OPENS.map((at, i) => <Wedges key={at} t={t} at={at - (i ? 0 : 1)} until={(OPENS[i + 1] ?? 98) + WIPE} x={COIN.x} y={COIN.y}><Mat i={i} t={t - at + 1} /><Lines t={t} size={204} color={at === 6 ? INK : C.cream} {...WORDS[i]} at={WORDS[i].at + 0.02} /></Wedges>)}
      <Coin t={t} turns={turns} hit={hit} {...COIN} />
    </AbsoluteFill>
  );
};

/* ---------- 3: the screen steps back and is one post among many ---------- */

const COL = 380, GAP = 22;
/** Height for width, as the shapes X uses: 16:9, square, 4:5, a 3:1 header. */
type Tile = { i: number; h: number; text?: string; light?: boolean };
const wide = Math.round(COL * 9 / 16), sq = COL, tall = Math.round(COL * 1.25), head = Math.round(COL / 3);
const UP: Tile[][] = [[{ i: 4, h: sq, light: true }, { i: 1, h: wide }, { i: 6, h: tall }], [{ i: 2, h: tall }, { i: 5, h: head }, { i: 3, h: sq }], [{ i: 7, h: wide }, { i: 0, h: tall }, { i: 1, h: sq }]];
const DOWN: Tile[][] = [[{ i: 5, h: wide }, { i: 7, h: sq }, { i: 2, h: tall }], [{ i: 1, h: sq }, { i: 4, h: wide, light: true }, { i: 0, h: tall }], [{ i: 3, h: tall }, { i: 6, h: wide }, { i: 2, h: sq }]];
const Post: React.FC<{ tile: Tile }> = ({ tile: { i, h } }) => {
  const d = h < 150 ? h * 0.74 : Math.min(COL, h) * 0.62;
  return (
    <div style={{ width: COL, height: h, borderRadius: 14, overflow: "hidden", position: "relative", boxShadow: "0 30px 50px -20px rgba(0,0,0,.7)" }}>
      <Img src={staticFile(`brand-ad/world-${i}.webp`)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }} />
      <Img src={staticFile("brand-ad/coin.webp")} style={{ position: "absolute", left: (COL - d) / 2, top: (h - d) / 2, width: d, height: d, filter: "drop-shadow(0 12px 12px rgba(0,0,0,.45))" }} />
    </div>
  );
};
const Wall: React.FC<{ t: number }> = ({ t }) => {
  const a = t - S.wall, p = spr(t, S.wall, "soft"), k = mix(1, COL / 1920, p), drift = [-1, 1, -1];
  return (
    <AbsoluteFill style={{ background: C.ink, perspective: 2200 }}>
      <div style={{ position: "absolute", left: 960, top: 540, transformStyle: "preserve-3d", transform: `translate(${515 * p}px, 0px) rotateZ(${-7 * p}deg) rotateY(${-9 * p}deg) scale(${1 + a * 0.03})` }}>
        {[-1, 0, 1].map((c, n) => {
          const q = spr(t, S.wall + 0.04 + Math.abs(c) * 0.08, "soft"), y0 = c * 70 + drift[n] * a * 26, far = (1 - q) * 1500;
          const col = (list: Tile[], dir: 1 | -1) => { let y = wide / 2 + GAP; return list.map((tile) => { const top = dir > 0 ? y : -y - tile.h; y += tile.h + GAP; return <div key={`${tile.i}${dir}`} style={{ position: "absolute", left: c * (COL + GAP) - COL / 2 + c * far, top: top + (c ? y0 : 0) + dir * far }}><Post tile={tile} /></div>; }); };
          return <React.Fragment key={c}>{col(UP[n], -1)}{col(DOWN[n], 1)}{c !== 0 && <div style={{ position: "absolute", left: c * (COL + GAP) - COL / 2 + c * far, top: -wide / 2 + y0 }}><Post tile={{ i: c < 0 ? 0 : 5, h: wide }} /></div>}</React.Fragment>;
        })}
        <div style={{ position: "absolute", left: -960, top: -540, width: 1920, height: 1080, transform: `scale(${k})`, borderRadius: 70 * p, overflow: "hidden" }}><Stand t={Math.min(t, S.wall + 0.6)} /></div>
      </div>
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${C.ink} 38%, rgba(11,10,10,0) 52%)`, opacity: clamp01(a / 0.3) }} />
      <Lines t={t} at={S.wall + 0.18} lines={["One brand.", "Every visual."]} size={118} color={C.cream} sun={1} step={0.5} />
    </AbsoluteFill>
  );
};

/* ---------- 4: the name ---------- */

export const MARK = { x: 960 - 408, y: 400, r: 138 };
/** The coin, the name, what it is and where. `ca` adds the contract, for posts about the project itself. */
export const End: React.FC<{ t: number; a: number; ca?: string }> = ({ t, a, ca }) => {
  return (
    <AbsoluteFill>
      <Grid />
      <Coin t={t} turns={2 * spr(t, a, "soft")} x={MARK.x} y={MARK.y} r={MARK.r * Math.max(0.01, spr(t, a, "loose"))} />
      <World t={t} sway={0}>
        {[..."lumeo"].map((c, i) => <Fly key={i} left t={t} at={a + 0.12 + i * 0.05} kind="loose" to={{ x: -214 + [0, 70, 234.5, 486, 640][i], y: MARK.y - 540 }} from={{ y: 220 }}><span style={{ display: "block", fontFamily: DISPLAY, fontWeight: 800, fontSize: 277, lineHeight: 1.16, color: INK }}>{c}</span></Fly>)}
        <Fly t={t} at={a + 0.5} to={{ y: 104 }} from={{ y: 160 }}><Say size={62}>The brand studio for onchain teams.</Say></Fly>
        <Fly t={t} at={a + 1} kind="loose" to={{ y: ca ? 256 : 288 }} from={{ y: 300 }}><span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 800, height: 124, borderRadius: 38, background: C.ember, fontFamily: MONO, fontWeight: 500, fontSize: 58, letterSpacing: "-0.02em", color: INK, whiteSpace: "nowrap" }}>lumeo.technology</span></Fly>
        {ca && <Fly t={t} at={a + 1.5} to={{ y: 404 }} from={{ y: 180 }}><span style={{ display: "flex", alignItems: "center", gap: 18, whiteSpace: "nowrap" }}><span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.1em", color: INK, background: ALL, padding: "8px 18px", borderRadius: 999 }}>$LUMEO CA</span><span style={{ fontFamily: MONO, fontSize: 28, color: INK }}>{ca}</span></span></Fly>}
      </World>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SFX: Sound[] = [["whoosh", S.worlds - 0.3, 0.35], ...OPENS.slice(1, 6).map((at): Sound => ["flip", at, 0.5]), ...OPENS.slice(6).map((at): Sound => ["click", at, 0.5]), ["flip", 1.5, 0.4], ["flip", 9, 0.35], ["boom", S.know, 0.4], ["whoosh", S.wall - 0.1, 0.45], ["whoosh", S.end - 0.35, 0.35], ["boom", S.end, 0.4], ["lock", S.end + 1, 0.35]];

export const BrandAd: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Audio src={staticFile("audio/lumeo-brand-ad.wav")} volume={0.8} />
      {SFX.map(([file, at, volume]) => <Sequence key={`${file}${at}`} from={Math.round(at * AD_FPS)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
      {t < S.wall && <Stand t={t} />}
      {t >= S.wall && t < S.end + WIPE && <Wall t={t} />}
      <Wedges t={t} at={S.end} x={MARK.x} y={MARK.y}><End t={t} a={S.end} /></Wedges>
    </AbsoluteFill>
  );
};

/** The coin alone, for the small posts on the wall. */
export const CoinStill: React.FC = () => <Coin t={0} turns={0} x={960} y={540} r={500} />;
