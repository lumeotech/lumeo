import React, { useId, useMemo } from "react";
import { createTimeline, cubicBezier, spring } from "animejs";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { EARLY_DAYS, HOLDER_AI_TIMES, HOLDER_MIN, POLL } from "../../src/lib/holders.ts";
import { C, MONO, TEXT } from "./Ad";
import { CA } from "./Demo";
import { SUNSET } from "./HubFilm";
import { grad } from "./IdlexCollab";
import { Coin3D, Env, R, sunsetAt } from "./Logo3D";
import { LIGHT } from "./StyleStudy";

/**
 * What $LUMEO holders get (13 Dec 2026), after lumeo.technology/holders: hold 1M, new tools 7 days early, three times
 * the AI use, one vote, and free stays free. Access only: no price, reward or return, and no vote counts.
 * One coin runs through the whole film. It knocks the O out of $LUMEO, becomes a key, opens the next scene through its
 * keyhole, stamps one AI request into three, marks the vote, hops over the last line and lands as the logo.
 * The coin is three.js (Logo3D.tsx), its path and every spring come from anime.js, and the frames are Remotion's. All of
 * it is a function of `t` in seconds. 100 BPM, so a beat is 0.6 s and a bar is 2.4 s.
 * To add a scene, give it a length in LEN where it belongs and a <Scene>; everything after it moves along.
 * Music: scripts/holder-music.mjs, cut to these lengths, so run it again with the same beats if LEN changes.
 * Board pictures: scripts/holder-film-assets.mjs. Render: see index-holder-film.tsx.
 */

const LEN = { why: 3.6, hold: 4.2, tools: 4.2, set: 3.6, ai: 3, pick: 4.2, free: 2.4, end: 3.6 };
type SceneId = keyof typeof LEN;
const S = (() => { let t = 0; return Object.fromEntries(Object.entries(LEN).map(([k, d]) => { const s = t; t += d; return [k, s]; })) as Record<SceneId, number>; })();
export const HOLDER_FPS = 60;
export const HOLDER_FRAMES = Math.round((S.end + LEN.end) * HOLDER_FPS);
const BEAT = 0.6;

export const INK = "#141211", INK_GROUND = "#0B0A0A", PAPER = "#F5F2EC", MUTED = "#B3AEA6", SOFT = "#5F5A53";
const million = `${HOLDER_MIN / 1e6}M`;
const closes = new Date(POLL.closesAt).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });

/* ---------- motion ---------- */

const SPRINGS = { soft: spring({ bounce: 0.28, duration: 620 }), loose: spring({ bounce: 0.46, duration: 560 }), snap: spring({ bounce: 0.36, duration: 380 }) };
export type Kind = keyof typeof SPRINGS;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
/** 0 to 1 from `at`, past 1 and back on the way. */
export const spr = (t: number, at: number, kind: Kind = "soft") => { const s = SPRINGS[kind]; return t <= at ? 0 : s.ease(clamp01((t - at) / (s.settlingDuration / 1000))); };
const OUT = cubicBezier(0.6, -0.25, 0.9, 0.4); // a small step back, then away
/** A knock at `at`: 0, a kick, and a few shrinking swings. */
export const knock = (t: number, at: number, hz = 3.2, fade = 6) => (t < at ? 0 : Math.exp(-(t - at) * fade) * Math.sin((t - at) * hz * Math.PI * 2));

type Pose = { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number };
const ZERO: Pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
const KEYS = Object.keys(ZERO) as (keyof Pose)[];
type FlyProps = { t: number; at: number; to: Partial<Pose>; from?: Partial<Pose>; kind?: Kind; out?: number; away?: Partial<Pose>; float?: number; nudge?: (t: number) => Partial<Pose>; left?: boolean; children: React.ReactNode };
const poseAt = ({ to, from = {}, at, kind, out, away = {}, float = 0, nudge }: Omit<FlyProps, "t" | "children" | "left">, t: number): Pose => {
  const p = spr(t, at, kind), q = out === undefined ? 0 : OUT(clamp01((t - out) / 0.36)), n = nudge?.(t) ?? {}, r = { ...ZERO };
  for (const k of KEYS) r[k] = (to[k] ?? ZERO[k]) + (1 - p) * (from[k] ?? 0) + q * (away[k] ?? 0) + (n[k] ?? 0);
  if (float) { r.x += Math.sin(t * 1.1 + float * 2.1) * 7; r.y += Math.sin(t * 1.5 + float * 1.3) * 9; r.rz += Math.sin(t * 0.9 + float) * 0.7; }
  return r;
};
/** A child centred on a point (or starting at it, with `left`), sprung in from an offset and thrown out again. Its blur is its speed over half a 30 fps frame. */
export const Fly: React.FC<FlyProps> = ({ t, left, children, ...f }) => {
  const id = `b${useId().replace(/:/g, "")}`;
  if (t < f.at || (f.out !== undefined && t > f.out + 0.36)) return null;
  const a = poseAt(f, t), b = poseAt(f, t - 1 / 120), bx = Math.abs(a.x - b.x) * 0.55, by = Math.abs(a.y - b.y) * 0.55, blur = bx + by > 2.5;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: "max-content", transformOrigin: "0 0", opacity: clamp01((t - f.at) / 0.05),
      transform: `translate3d(${a.x}px, ${a.y}px, ${a.z}px) rotateX(${a.rx}deg) rotateY(${a.ry}deg) rotateZ(${a.rz}deg) scale(${Math.max(0, a.s)}) translate(${left ? 0 : -50}%, -50%)` }}>
      {blur && <svg width="0" height="0" style={{ position: "absolute" }}><filter id={id} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation={`${bx} ${by}`} /></filter></svg>}
      <div style={{ filter: blur ? `url(#${id})` : undefined }}>{children}</div>
    </div>
  );
};

export const Type: React.FC<{ size: number; color?: string; sun?: string; children: React.ReactNode }> = ({ size, color = INK, sun, children }) => (
  <span style={{ display: "block", fontFamily: LIGHT, fontWeight: 500, fontSize: size, lineHeight: 1.16, letterSpacing: "-0.05em", whiteSpace: "nowrap", padding: "0 0.06em", color, ...(sun ? grad(sun) : {}) }}>{children}</span>
);
export const Say: React.FC<{ size?: number; color?: string; children: React.ReactNode }> = ({ size = 44, color = INK, children }) => (
  <span style={{ display: "block", fontFamily: TEXT, fontWeight: 500, fontSize: size, lineHeight: 1.25, whiteSpace: "nowrap", color }}>{children}</span>
);
export const ALL = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;

/* ---------- the grounds: paper or ink, with the same fine grid ---------- */

export const Grid: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <AbsoluteFill style={{ background: `repeating-linear-gradient(0deg, ${dark ? "rgba(255,255,255,.05)" : "rgba(20,18,17,.05)"} 0 1px, transparent 1px 60px), repeating-linear-gradient(90deg, ${dark ? "rgba(255,255,255,.05)" : "rgba(20,18,17,.05)"} 0 1px, transparent 1px 60px), ${dark ? INK_GROUND : PAPER}` }} />
);

/** A scene in depth, with a camera that never quite stands still. */
export const World: React.FC<{ t: number; sway?: number; children: React.ReactNode }> = ({ t, sway = 1, children }) => (
  <AbsoluteFill style={{ perspective: 1600 }}>
    <div style={{ position: "absolute", left: 960, top: 540, transformStyle: "preserve-3d", transform: `rotateY(${Math.sin(t * 0.8) * 2.2 * sway}deg) rotateX(${Math.cos(t * 0.65) * 1.4 * sway}deg) rotateZ(${Math.sin(t * 0.5) * 0.5 * sway}deg)` }}>{children}</div>
  </AbsoluteFill>
);

/* ---------- the question: letters on a line, so the coin can take the O's place ---------- */

// advance widths of Bricolage Grotesque 500, per 1000 px (canvas measureText)
const ADV: Record<string, number> = { $: 630, L: 508, U: 718, M: 909, E: 599, O: 716, "?": 413, W: 957, h: 608, y: 591, " ": 246, o: 604, l: 257, d: 617 };
const ASK = 320, TIGHT = -0.045;
const line = (text: string) => {
  const w = [...text].map((c) => (ADV[c] / 1000 + TIGHT) * ASK), total = w.reduce((a, b) => a + b, 0);
  let x = -total / 2;
  return [...text].map((c, i) => { const m = x + w[i] / 2; x += w[i]; return { c, x: m, u: (m + total / 2) / total }; });
};
const Q1 = line("Why hold"), Q2 = line("$LUMEO?");
const Q1_Y = -185, Q2_Y = 170;
const O = Q2[5], O_Y = Q2_Y, O_R = 105;
const HIT = S.why + 0.95;

// the AI scene: one request card, and where its two copies go
const ASKS = { x: 590, w: 540, h: 390, y: 135 }, STAMP = S.ai + BEAT, SPLIT = S.ai + BEAT * 2, STAMP_R = 92, STAMP_Y = ASKS.y - ASKS.h / 2;
const splitAt = (t: number) => spr(t, SPLIT + 0.12, "loose");

/* ---------- the coin's path, in anime.js: pixels from the centre, y down; `key` grows the shaft, `tw` twists it ---------- */

const PICK = { x: 470, w: 840, h: 196, y: [-240, 0, 240] };
const RADIO = { x: PICK.x - PICK.w / 2 + 64, y: PICK.y[0] }, CLICK = S.pick + 2.35;
// "Free stays free." on one line: each word's centre, and the hop onto it
const WORDS = [{ w: "Free", x: -596, at: S.free + BEAT }, { w: "stays", x: 10, at: S.free + BEAT * 2 }, { w: "free.", x: 606, at: S.free + BEAT * 3 }];
const WORD_TOP = -56, LAND = S.end + 0.42;
const coin = { x: O.x + 5, y: -760, r: O_R, rx: 0, ry: -20, rz: 0, key: 0, tw: 0 };
const path = (() => {
  const ms = (s: number) => Math.round(s * 1000), tl = createTimeline({ autoplay: false, defaults: { ease: "inOutQuad" } });
  const go = (at: number, dur: number, to: Partial<typeof coin>, ease: string | { ease: (n: number) => number } = "inOutQuad") => tl.add(coin, { ...to, duration: ms(dur), ease: typeof ease === "string" ? ease : ease.ease }, ms(at));
  // falls on the O, bounces twice, rests
  go(HIT - 0.34, 0.34, { y: O_Y }, "inQuad");
  go(HIT, 0.2, { y: O_Y - 150 }, "outQuad"); go(HIT + 0.2, 0.2, { y: O_Y }, "inQuad");
  go(HIT + 0.4, 0.1, { y: O_Y - 34 }, "outQuad"); go(HIT + 0.5, 0.1, { y: O_Y }, "inQuad");
  go(HIT - 0.34, 1.5, { ry: 380 }, "outQuart");
  // crouches, leaps into the next scene and grows
  go(S.hold - 0.3, 0.18, { y: O_Y + 26, r: O_R * 0.92 });
  go(S.hold - 0.1, 1.0, { x: -285, r: 250 }, SPRINGS.loose); go(S.hold - 0.1, 0.95, { y: 62 }, "outBack(1.8)"); go(S.hold - 0.1, 1.2, { ry: 732 }, "outQuart");
  // the shaft springs out of the rim
  go(S.hold + 0.95, 1.0, { key: 1 }, SPRINGS.loose); go(S.hold + 0.9, 0.16, { rz: 5 }); go(S.hold + 1.06, 0.9, { rz: -4 }, SPRINGS.loose);
  go(S.hold + 1.9, 1.0, { ry: 702, rx: 14, rz: 6 }, "inOutSine");
  // turns to point away from us, into the keyhole, and twists
  go(S.tools - 0.85, 0.55, { x: 0, y: 0, r: 120, ry: 810, rx: 0, rz: 0 }, "inOutBack(1.2)");
  go(S.tools - 0.28, 0.26, { tw: 90 }, "outBack(2)"); go(S.tools - 0.02, 0.2, { r: 0.01 }, "inQuad");
  // falls on the one request, stamps it into three, and all three leap out
  tl.set(coin, { x: 0, y: -760, key: 0, tw: 0, ry: -200, rx: 0, rz: 0, r: STAMP_R }, ms(S.tools + 1));
  go(STAMP - 0.3, 0.3, { y: STAMP_Y }, "inQuad"); go(STAMP - 0.3, 0.6, { ry: 0 }, "outQuart");
  go(STAMP + 0.02, SPLIT - STAMP - 0.02, { y: STAMP_Y - 120 }, "outQuad"); go(SPLIT, 0.14, { y: STAMP_Y }, "inQuad"); go(SPLIT - 0.2, 1, { ry: 360 }, "outQuart");
  go(S.pick - 0.4, 0.14, { y: STAMP_Y + 24 }); go(S.pick - 0.26, 0.26, { y: -800 }, "inQuad"); go(S.pick - 0.4, 0.3, { rx: 50 });
  tl.set(coin, { x: RADIO.x, y: RADIO.y, rx: 0, ry: -160, r: 0.01 }, ms(S.pick + 0.5));
  // marks the vote
  go(CLICK, 0.7, { r: 36 }, SPRINGS.loose); go(CLICK, 0.9, { ry: 18 }, "outQuart");
  // hops over the words, a beat each, then up and down into the logo
  const stops = [RADIO, ...WORDS.map((w) => ({ x: w.x, y: WORD_TOP - 92 }))];
  for (let i = 0; i < 3; i++) {
    const a = S.free + i * BEAT, b = stops[i + 1], top = Math.min(stops[i].y, b.y) - (i ? 190 : 150);
    go(a, BEAT, { x: b.x, rz: -360 * (i + 1) }, "linear"); go(a, BEAT * 0.5, { y: top }, "outQuad"); go(a + BEAT * 0.5, BEAT * 0.5, { y: b.y }, "inQuad");
  }
  go(S.free, BEAT, { r: 92 }, "outBack(1.4)");
  const up = S.free + BEAT * 3;
  go(up, LAND - up, { x: -372, rz: -1440, r: 158 }, "inOutSine"); go(up, (LAND - up) * 0.5, { y: -470 }, "outQuad"); go(up + (LAND - up) * 0.5, (LAND - up) * 0.5, { y: -150 }, "inQuad");
  go(LAND, 0.16, { y: -192 }, "outQuad"); go(LAND + 0.16, 0.16, { y: -150 }, "inQuad"); go(LAND, 1.2, { ry: 382 }, "outQuart");
  return tl;
})();
const coinAt = (t: number) => { path.seek(Math.max(0, t) * 1000); return { ...coin }; };

const SHAFT = 11.2, TEETH = [[8.1, 1.5, 0.18], [9.5, 2.1, 0.55], [10.8, 1.25, 0.95]]; // along the shaft, length, place in the sunset
const metal = { color: "#1B1614", metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 };
/** The coin; at `key` 1 it is the bow of a key, with a shaft and three teeth in the mark's own colors. */
const Coin: React.FC<{ t: number }> = ({ t }) => {
  const c = coinAt(t), d = Math.PI / 180, sway = c.r > 1 ? Math.sin(t * 1.7) * 7 : 0, k = c.key;
  const bar = useMemo(() => new THREE.CapsuleGeometry(0.52, SHAFT - R, 12, 40), []), collar = useMemo(() => new THREE.CylinderGeometry(0.86, 0.86, 0.5, 48), []);
  return (
    <ThreeCanvas width={1920} height={1080} camera={{ fov: (2 * Math.atan(540 / 1600)) / d, position: [0, 0, 1600], near: 10, far: 5000 }} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
      <Env />
      <ambientLight intensity={0.2} />
      <directionalLight position={[-5, 7, 9]} intensity={1.3} color="#FFFFFF" />
      {t > SPLIT && t < S.pick && [-1, 1].map((side) => (
        <group key={side} position={[side * ASKS.x * splitAt(t), -c.y, 0]} rotation={[c.rx * d, (c.ry + sway) * d, side * (1 - splitAt(t)) * 2]} scale={c.r / (R + 0.1)}><Coin3D /></group>
      ))}
      <group position={[c.x, -c.y, 0]} rotation={[c.rx * d, (c.ry + sway) * d, c.rz * d]} scale={Math.max(0.0001, c.r / (R + 0.1))}>
        <group rotation={[c.tw * d, 0, 0]}>
          <Coin3D />
          {k > 0.01 && (
            <group scale={[k, 1, 1]}>
              <mesh geometry={bar} position={[(R + SHAFT) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}><meshPhysicalMaterial {...metal} /></mesh>
              {[R + 0.5, R + 1.25].map((x, i) => <mesh key={x} geometry={collar} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><meshPhysicalMaterial {...metal} color={sunsetAt(0.08 + i * 0.1)} metalness={0.2} /></mesh>)}
              {TEETH.map(([x, len, u], i) => {
                const g = spr(t, S.hold + 1.12 + i * 0.09, "loose");
                return (
                  <mesh key={x} position={[x, -0.3 - (len * g) / 2, 0]} scale={[1, Math.max(0.001, g), 1]}>
                    <capsuleGeometry args={[0.36, len, 12, 32]} />
                    <meshPhysicalMaterial color={sunsetAt(u)} metalness={0.1} roughness={0.25} clearcoat={1} emissive={sunsetAt(u)} emissiveIntensity={0.1} />
                  </mesh>
                );
              })}
            </group>
          )}
        </group>
      </group>
    </ThreeCanvas>
  );
};

/* ---------- 1 the question ---------- */

const Why: React.FC<{ t: number }> = ({ t }) => {
  // a wave runs out from the coin when it lands
  const jolt = (x: number, y: number) => (u: number) => { const d = Math.abs(x - O.x) / 950, k = knock(u, HIT + d * 0.22, 2.6, 5) * (1 - d * 0.55); return { y: -k * 64 * (y > 0 ? 1 : 0.7), rz: k * (x < O.x ? -7 : 7) }; };
  const letter = (l: (typeof Q1)[number], i: number, y: number, n: number, sun?: boolean) => (
    <Fly key={`${y}${i}`} t={t} at={-1} to={{ x: l.x, y }} nudge={jolt(l.x, y)} out={S.hold - 0.16 + (n - i) * 0.014} away={{ x: -1500, y: (i % 2 ? -1 : 1) * 160, rz: i % 2 ? -40 : 30, z: 260 }}>
      {/* each letter is its own box, so each takes its slice of the line's sunset */}
      <Type size={ASK} sun={sun ? `linear-gradient(100deg, #${sunsetAt(l.u - 0.08).getHexString()}, #${sunsetAt(l.u + 0.08).getHexString()})` : undefined}>{l.c === " " ? "\u00a0" : l.c}</Type>
    </Fly>
  );
  const s = t - HIT;
  return (
    <World t={t} sway={0.4}>
      {Q1.map((l, i) => letter(l, i, Q1_Y, 8))}
      {Q2.map((l, i) => (i === 5 ? null : letter(l, i, Q2_Y, 8, true)))}
      {/* the O the coin knocks out: up, over and off the bottom */}
      {s < 1.2 && <Fly t={t} at={-1} to={{ x: O.x + Math.max(0, s) * 900, y: Q2_Y + (s > 0 ? -900 * s + 2600 * s * s : 0), z: Math.max(0, s) * 500, rz: Math.max(0, s) * 420 }}><Type size={ASK} sun={`linear-gradient(100deg, #${sunsetAt(O.u - 0.08).getHexString()}, #${sunsetAt(O.u + 0.08).getHexString()})`}>O</Type></Fly>}
    </World>
  );
};

/* ---------- 2 hold 1M ---------- */

const Hold: React.FC<{ t: number }> = ({ t }) => {
  const a = S.hold, off = S.tools - 0.75;
  return (
    <World t={t}>
      <Fly t={t} at={a + 0.12} to={{ x: -222, y: -322 }} from={{ x: 1300, rz: 14 }} out={off} away={{ y: -700, rz: -8 }} float={1}><Type size={270}>Hold</Type></Fly>
      <Fly t={t} at={a + 0.36} kind="loose" to={{ x: 292, y: -322, z: 40 }} from={{ s: -1, rz: -30, y: 200 }} out={off + 0.05} away={{ y: -700, rz: 10 }} float={2}><Type size={270} sun={ALL}>{million}.</Type></Fly>
      <Fly t={t} at={a + 1.5} to={{ x: 0, y: 385 }} from={{ y: 320, rx: -50 }} out={off + 0.04} away={{ y: 600 }}><Say size={54}>{HOLDER_MIN.toLocaleString("en-US")} $LUMEO opens holder access.</Say></Fly>
      <Fly t={t} at={a + 1.8} to={{ x: 0, y: 462 }} from={{ y: 320, rx: -50 }} out={off + 0.08} away={{ y: 600 }}><Say size={40} color={SOFT}>You sign one message. Your tokens don’t move.</Say></Fly>
    </World>
  );
};

/* ---------- 3 new tools first, seen through the keyhole ---------- */

const BOARD = 1120, HERO = { x: 480, y: -10, z: -60, rx: 5, ry: -15, rz: 2 };
const Board: React.FC<{ name: string; w: number }> = ({ name, w }) => (
  <div style={{ width: w, height: (w * 9) / 16, borderRadius: w * 0.016, overflow: "hidden", boxShadow: "0 50px 90px -30px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.12)" }}>
    {name === "lumeo" ? <Sequence from={Math.round((S.tools - 0.3) * HOLDER_FPS)} layout="none"><OffthreadVideo muted src={staticFile("holder-film/lumeo.mp4")} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></Sequence>
      : <Img src={staticFile(`holder-film/${name}.webp`)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
  </div>
);
const FACES = ["lumeo", "signal", "candy", "lumeo"], FLIPS = [1.8, 2.4, 3].map((s) => S.tools + s);
const AROUND = [
  { k: "ocean", x: 190, y: -690, z: -900, w: 820, rz: -7 }, { k: "lime", x: 1120, y: -640, z: -700, w: 760, rz: 6 }, { k: "forest", x: 1420, y: 60, z: -800, w: 800, rz: -4 },
  { k: "sunset", x: 1100, y: 700, z: -650, w: 780, rz: 8 }, { k: "midnight", x: 120, y: 730, z: -850, w: 820, rz: 5 },
];
const Tools: React.FC<{ t: number }> = ({ t }) => {
  const a = S.tools, off = S.set - 0.1, turn = FLIPS.reduce((s, f) => s + spr(t, f, "soft") * 180, 0), face = Math.min(FACES.length - 1, Math.floor((turn + 90) / 180));
  return (
    <AbsoluteFill>
      <Grid dark />
      <World t={t} sway={1.6}>
        {AROUND.map((b, i) => <Fly key={b.k} t={t} at={a + 0.1 + i * 0.07} to={{ x: b.x - (t - a) * 26, y: b.y, z: b.z, ry: -22, rz: b.rz }} from={{ x: 900, z: 1500, rz: 30 }} out={off + i * 0.03} away={{ x: 1500, y: b.y, z: 600 }} float={i + 1}><Board name={b.k} w={b.w} /></Fly>)}
        {t < S.set && <Fly t={t} at={a - 0.3} to={{ ...HERO, ry: HERO.ry + turn }} from={{ x: -420, z: 700, rz: -14 }}><div style={{ transform: `rotateY(${-180 * face}deg)` }}><Board name={FACES[face]} w={BOARD} /></div></Fly>}
        <Fly t={t} at={a + 0.3} left to={{ x: -850, y: -205 }} from={{ x: -900, rz: -10 }} float={1} out={off + 0} away={{ x: -1400 }}><Type size={154} color={C.cream}>New tools</Type></Fly>
        <Fly t={t} at={a + 0.46} kind="loose" left to={{ x: -850, y: -25 }} from={{ x: -900, rz: 12 }} float={2} out={off + 0.04} away={{ x: -1400 }}><Type size={154} sun={ALL}>first.</Type></Fly>
        <Fly t={t} at={a + 0.9} left to={{ x: -840, y: 138 }} from={{ x: -800 }} out={off + 0.07} away={{ x: -1400 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 16, fontFamily: TEXT, fontWeight: 600, fontSize: 32, color: INK, background: C.cream, padding: "15px 26px", borderRadius: 16, whiteSpace: "nowrap" }}><span style={{ width: 15, height: 15, borderRadius: 99, background: C.ember }} />Brand board · open to holders now</span>
        </Fly>
        <Fly t={t} at={a + 1.15} left to={{ x: -836, y: 226 }} from={{ x: -800 }} out={off + 0.1} away={{ x: -1400 }}><Say size={38} color={C.cream}>{EARLY_DAYS} days before everyone else</Say></Fly>
      </World>
    </AbsoluteFill>
  );
};
/* ---------- 4 the set: the board comes apart into the files a holder saves ---------- */

// each tile's box on the board (fractions of it), and where it flies: centre, width, depth, turn
const TILES = [
  { box: [0.015, 0.0267, 0.4167, 0.5126], x: -665, y: -300, w: 440, z: 40, rz: -6, name: "Posters" },
  { box: [0.4417, 0.0267, 0.2133, 0.5141], x: 440, y: -345, w: 230, z: 0, rz: 5, name: "App icon" },
  { box: [0.665, 0.0267, 0.32, 0.2993], x: -90, y: -390, w: 420, z: -40, rz: 2, name: "Tagline" },
  { box: [0.665, 0.3437, 0.32, 0.6296], x: 780, y: -130, w: 320, z: 60, rz: 6, name: "Screen" },
  { box: [0.015, 0.557, 0.4167, 0.4163], x: 560, y: 330, w: 450, z: 40, rz: -4, name: "Deck cover" },
  { box: [0.4417, 0.5585, 0.2133, 0.4148], x: 0, y: 345, w: 225, z: 0, rz: 4, name: "Logo" },
] as const;
const SetOut: React.FC<{ t: number }> = ({ t }) => {
  const a = S.set, flat = 1 - spr(t, a, "soft"), out = S.ai - 0.02;
  return (
    <World t={t} sway={1.2}>
      <div style={{ position: "absolute", left: 0, top: 0, transformStyle: "preserve-3d", transform: `translate3d(${HERO.x * flat}px, ${HERO.y * flat}px, ${HERO.z * flat}px) rotateX(${HERO.rx * flat}deg) rotateY(${HERO.ry * flat}deg) rotateZ(${HERO.rz * flat}deg)` }}>
        {TILES.map(({ box: [bx, by, bw, bh], ...o }, i) => {
          const at = a + i * 0.03, w0 = bw * BOARD, H = (BOARD * 9) / 16, k = o.w / w0, h = bh * H * k, go = spr(t, at + 0.35, "snap");
          return (
            <Fly key={o.name} t={t} at={a - 1} to={{ x: 0, y: 0 }} nudge={(u) => { const p = spr(u, at, "loose"); return { x: mix((bx + bw / 2 - 0.5) * BOARD, o.x, p), y: mix((by + bh / 2 - 0.5) * H, o.y, p), z: mix(0, o.z, p), rz: mix(0, o.rz, p) + Math.sin(u * 1.2 + i) * 1.2 * p, s: mix(1 / k, 1, p) - 1 }; }} out={out} away={{ y: -1200 }}>
              <div style={{ position: "relative", width: o.w, height: h }}>
                <div style={{ width: o.w, height: h, borderRadius: 20, backgroundImage: `url(${staticFile("holder-film/board.webp")})`, backgroundSize: `${o.w / bw}px ${h / bh}px`, backgroundPosition: `${(-bx * o.w) / bw}px ${(-by * h) / bh}px`, boxShadow: "0 40px 80px -30px rgba(0,0,0,.8), inset 0 0 0 1.5px rgba(255,255,255,.16)" }} />
                <span style={{ position: "absolute", [o.name === "Deck cover" ? "right" : "left"]: 14, bottom: -20, transform: `scale(${go})`, fontFamily: TEXT, fontWeight: 600, fontSize: 25, color: INK, background: C.cream, padding: "7px 16px", borderRadius: 11, whiteSpace: "nowrap" }}>{o.name}</span>
              </div>
            </Fly>
          );
        })}
      </div>
      <Fly t={t} at={a + 0.3} kind="loose" to={{ x: -590, y: 325, z: 30, rz: 4 }} from={{ x: -900, y: 500, rz: -40 }} out={out} away={{ y: -1200 }} float={2}>
        <div style={{ position: "relative" }}>
          <div style={{ width: 480, height: 270, borderRadius: 20, overflow: "hidden", boxShadow: "0 40px 80px -30px rgba(0,0,0,.8)" }}><Sequence from={Math.round((S.tools - 0.3) * HOLDER_FPS)} layout="none"><OffthreadVideo muted src={staticFile("holder-film/lumeo.mp4")} style={{ width: "100%", height: "100%", display: "block" }} /></Sequence></div>
          <span style={{ position: "absolute", left: 14, bottom: -20, display: "flex", alignItems: "center", gap: 10, fontFamily: TEXT, fontWeight: 600, fontSize: 25, color: INK, background: C.ember, padding: "7px 16px", borderRadius: 11, whiteSpace: "nowrap" }}><svg width="17" height="17" viewBox="0 0 10 10"><path d="M1.5 0.5 9.5 5l-8 4.5Z" fill={INK} /></svg>12-second video loop</span>
        </div>
      </Fly>
      <Fly t={t} at={a + 0.2} to={{ x: -60, y: -95, z: 90 }} from={{ s: -0.7, rz: -8 }} out={out} away={{ y: -1200 }} float={1}><Type size={156} color={C.cream}>One kit in.</Type></Fly>
      <Fly t={t} at={a + 0.38} kind="loose" to={{ x: -60, y: 72, z: 90 }} from={{ s: -0.8, rz: 9 }} out={out} away={{ y: -1200 }} float={2}><Type size={156} sun={ALL}>Full set out.</Type></Fly>
    </World>
  );
};

/* ---------- 5 three times the AI: one request, stamped into three ---------- */

if (HOLDER_AI_TIMES !== 3) throw new Error("the AI scene says three times: change its words and its cards");
const REQUESTS = [ // the first is the one the coin lands on
  { side: 0, ground: C.ember, ink: INK, tool: "Art director", ask: ["Three ideas for", "our launch post"] },
  { side: -1, ground: C.amber, ink: INK, tool: "Captions", ask: ["Write a caption", "for this one"] },
  { side: 1, ground: C.violet, ink: C.cream, tool: "Translations", ask: ["Now say it", "in Spanish"] },
];
const More: React.FC<{ t: number }> = ({ t }) => {
  const a = S.ai, off = S.pick - 0.16, p = splitAt(t);
  return (
    <World t={t} sway={0.6}>
      {/* the copies start behind the first card */}
      {[...REQUESTS].reverse().map((r) => (r.side && t < SPLIT + 0.1 ? null : (
        <Fly key={r.tool} t={t} at={a + 0.02} to={{ x: r.side * ASKS.x * p, y: ASKS.y, z: r.side ? (1 - p) * -340 : 0, ry: r.side * (1 - p) * 70, rz: r.side * 2.5 * p }} from={{ y: 900, rz: -10 }} out={off + Math.abs(r.side) * 0.05} away={{ y: -1300, rz: r.side * 12 }}
          nudge={(u) => ({ y: knock(u, STAMP, 2.6, 6) * 46 + knock(u, SPLIT + 0.14, 2.6, 6) * 46 })}>
          <div style={{ width: ASKS.w, height: ASKS.h, boxSizing: "border-box", padding: "128px 40px 34px", display: "flex", flexDirection: "column", justifyContent: "space-between", borderRadius: 34, background: r.ground, color: r.ink, boxShadow: "0 60px 90px -40px rgba(0,0,0,.8)" }}>
            <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 62, lineHeight: 1.06, letterSpacing: "-0.04em", whiteSpace: "nowrap" }}>{r.ask.map((l) => <span key={l} style={{ display: "block" }}>{l}</span>)}</span>
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 32 }}>{r.tool}</span>
          </div>
        </Fly>
      )))}
      <Fly t={t} at={a + 0.1} to={{ x: -270, y: -345, z: 30 }} from={{ x: -1400, rz: -10 }} out={off} away={{ y: -700 }} float={1}><Type size={186} color={C.cream}>Three times</Type></Fly>
      <Fly t={t} at={a + 0.26} kind="loose" to={{ x: 500, y: -345, z: 30 }} from={{ x: 1400, rz: 12 }} out={off + 0.03} away={{ y: -700 }} float={2}><Type size={186} sun={ALL}>the AI.</Type></Fly>
      <Fly t={t} at={SPLIT + 0.4} to={{ x: 0, y: 432 }} from={{ y: 300 }} out={off + 0.02} away={{ y: -1300 }}><Say size={42} color={C.cream}>Three times the requests for holders, in Studio and Design.</Say></Fly>
    </World>
  );
};

// the keyhole: a round head and a flared foot, `s` times its resting size, around the centre
const keyhole = (s: number) => { const r = 70 * s, n = 22 * s, f = 46 * s, b = 175 * s; return `path("M ${960 - n} ${540 + r * 0.86} A ${r} ${r} 0 1 1 ${960 + n} ${540 + r * 0.86} L ${960 + f} ${540 + b} L ${960 - f} ${540 + b} Z")`; };
const keyholeAt = (t: number) => spr(t, S.tools - 0.7, "snap") * 1.15 + Math.pow(clamp01((t - S.tools + 0.04) / 0.5), 3) * 34;

/* ---------- 6 you pick what's next ---------- */

const cursorState = { x: 1100, y: 700, s: 1 };
const cursorPath = createTimeline({ autoplay: false })
  .add(cursorState, { x: 560, y: 40, duration: 620, ease: "outBack(1.5)" }, (S.pick + 0.85) * 1000)
  .add(cursorState, { x: 700, y: 262, duration: 420, ease: "inOutBack(1.6)" }, (S.pick + 1.45) * 1000)
  .add(cursorState, { x: RADIO.x + 26, y: RADIO.y + 24, duration: 460, ease: "inOutBack(1.3)" }, (S.pick + 1.86) * 1000)
  .add(cursorState, { s: [{ to: 0.78, duration: 70 }, { to: 1, duration: 260, ease: "outBack(3)" }] }, CLICK * 1000 - 40)
  .add(cursorState, { x: 420, y: 420, duration: 700, ease: "inOutBack(1.2)" }, (CLICK + 0.7) * 1000);
const cursorAt = (t: number) => { cursorPath.seek(Math.max(0, t) * 1000); return { ...cursorState }; };

const Pick: React.FC<{ t: number }> = ({ t }) => {
  const a = S.pick, off = S.free - 0.1, cur = cursorAt(t - 0.05), on = t >= CLICK;
  return (
    <AbsoluteFill>
      {/* three columns rise and make the new ground */}
      {[0, 1, 2].map((i) => { const p = spr(t, a - 0.34 + i * 0.09, "soft"); return <div key={i} style={{ position: "absolute", left: i * 640, width: 641, top: 0, height: 1300, overflow: "hidden", transform: `translateY(${(1 - p) * 1120}px)` }}><div style={{ position: "absolute", left: -i * 640, top: 0, width: 1920, height: 1300 }}><Grid /></div></div>; })}
      <World t={t} sway={0.7}>
        <Fly t={t} at={a - 0.12} left to={{ x: -850, y: -180 }} from={{ x: -1100, rz: -12 }} out={off} away={{ x: -1300 }} float={1}><Type size={150}>You pick</Type></Fly>
        <Fly t={t} at={a + 0.02} kind="loose" left to={{ x: -850, y: 0 }} from={{ x: -1300, rz: 10 }} out={off + 0.04} away={{ x: -1300 }} float={2}><Type size={150} sun={ALL}>what’s next.</Type></Fly>
        <Fly t={t} at={a + 0.75} left to={{ x: -840, y: 165 }} from={{ y: 500 }} out={off + 0.08} away={{ x: -1300 }}><Say>One vote per wallet.</Say></Fly>
        <Fly t={t} at={a + 0.9} left to={{ x: -840, y: 226 }} from={{ y: 500 }} out={off + 0.1} away={{ x: -1300 }}><Say color={SOFT}>Open until {closes}.</Say></Fly>
      </World>
      <World t={t} sway={0}>
        {POLL.options.map((o, i) => {
          const near = Math.exp(-(((cur.y - PICK.y[i]) / 110) ** 2)) * clamp01((t - a - 1.1) / 0.2) * (on ? 0 : 1), mine = on && i === 0, pop = i === 0 ? spr(t, CLICK, "loose") : 0, duck = i ? spr(t, CLICK + 0.04 * i, "soft") : 0;
          return (
            <Fly key={o.id} t={t} at={a + 0.12 + i * 0.1} kind="loose" to={{ x: PICK.x + near * -14 + duck * 22, y: PICK.y[i] + duck * 8, z: near * 34 - duck * 60, rz: (i - 1) * 2 * (1 - pop) + (i === 2 ? duck : 0) }} from={{ x: 1300, rz: 24 - i * 8, ry: -40 }} out={i === 0 ? off + 0.12 : off + 0.02 * i} away={{ x: 1400, rz: 10 }}>
              <div style={{ width: PICK.w, height: PICK.h, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 34, padding: "0 40px 0 36px", borderRadius: 28, background: mine ? INK : "#FFFFFF", color: mine ? C.cream : INK, boxShadow: "0 40px 70px -40px rgba(40,25,15,.5), 0 0 0 1.5px rgba(20,18,17,.1)" }}>
                <span style={{ flex: "none", width: 56, height: 56, boxSizing: "border-box", borderRadius: 99, border: mine ? 0 : `4px solid ${INK}`, background: mine ? C.cream : undefined, boxShadow: mine ? `0 0 0 15px ${C.cream}` : undefined }} />
                <span>
                  <span style={{ display: "block", fontFamily: LIGHT, fontWeight: 600, fontSize: 50, letterSpacing: "-0.03em", lineHeight: 1.15 }}>{o.label}</span>
                  <span style={{ display: "block", marginTop: 6, fontFamily: TEXT, fontWeight: 500, fontSize: 29, lineHeight: 1.22, textWrap: "balance", color: mine ? MUTED : SOFT }}>{o.note}</span>
                </span>
              </div>
            </Fly>
          );
        })}
      </World>
    </AbsoluteFill>
  );
};
const Cursor: React.FC<{ t: number }> = ({ t }) => {
  const c = cursorAt(t), p = spr(t, CLICK, "soft");
  return (
    <AbsoluteFill>
      {t > CLICK && t < CLICK + 0.5 && <div style={{ position: "absolute", left: 960 + RADIO.x, top: 540 + RADIO.y, width: 130 * p, height: 130 * p, transform: "translate(-50%, -50%)", borderRadius: "50%", border: `${5 * (1 - clamp01((t - CLICK) / 0.5))}px solid ${C.ember}` }} />}
      <svg width="76" height="76" viewBox="0 0 24 24" style={{ position: "absolute", left: 960 + c.x - 12, top: 540 + c.y - 8, transform: `scale(${c.s}) rotate(${Math.sin(t * 2) * 4}deg)`, transformOrigin: "20% 12%", filter: "drop-shadow(0 8px 10px rgba(20,12,8,.35))" }}><path d="M4 2.5 20 11l-7 2-3.2 6.8Z" fill={INK} stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" /></svg>
    </AbsoluteFill>
  );
};

/* ---------- 7 free stays free, and 8 the end: the orange ground shrinks into the address ---------- */

const PILL = { w: 980, h: 132, y: 138 };
const Free: React.FC<{ t: number }> = ({ t }) => {
  const a = S.free, p = spr(t, a - 0.18, "soft"), k = spr(t, S.end, "soft");
  const w = mix(2100, PILL.w, k), h = mix(1300, PILL.h, k);
  return (
    <AbsoluteFill>
      {t >= S.end && <Grid />}
      <div style={{ position: "absolute", left: 960 - w / 2, top: 540 + PILL.y * k - h / 2, width: w, height: h, borderRadius: 40 * clamp01(k), background: C.ember, transform: `translateX(${(1 - p) * -2300}px) skewX(${(1 - p) * -14}deg)` }} />
      <World t={t} sway={0.5}>
        {WORDS.map((o, i) => <Fly key={o.w} t={t} at={a + 0.12 + i * 0.12} kind="loose" to={{ x: o.x, y: 60 }} from={{ y: 900, rz: 18 - i * 14 }} nudge={(u) => { const n = knock(u, o.at, 2.4, 5); return { y: n * 46, rz: n * (i - 1) * 3 }; }} out={S.end - 0.12 + i * 0.03} away={{ y: 900, rz: 20 - i * 20 }}><Type size={250}>{o.w}</Type></Fly>)}
        <Fly t={t} at={a + 0.75} to={{ x: 0, y: 300 }} from={{ y: 500 }} out={S.end - 0.14} away={{ y: 800 }}><Say size={50}>Everything that’s free today.</Say></Fly>
      </World>
    </AbsoluteFill>
  );
};
const End: React.FC<{ t: number }> = ({ t }) => {
  const a = S.end;
  return (
    <World t={t} sway={0.25}>
      <Fly t={t} at={a + 0.26} kind="loose" to={{ x: 194, y: -168 }} from={{ x: 1300, rz: 12 }} nudge={(u) => ({ y: knock(u, LAND, 2.6, 6) * -24 })}><Type size={282}>lumeo</Type></Fly>
      <Fly t={t} at={a + 0.4} to={{ x: 0, y: PILL.y }} from={{ s: -0.4 }}><span style={{ display: "block", fontFamily: MONO, fontWeight: 600, fontSize: 56, letterSpacing: "-0.02em", color: INK, whiteSpace: "nowrap" }}>lumeo.technology/holders</span></Fly>
      <Fly t={t} at={a + 0.75} to={{ x: 0, y: 262 }} from={{ y: 400 }}><Say size={34} color={SOFT}>Access to the product, not an investment.</Say></Fly>
      <Fly t={t} at={a + 0.95} to={{ x: 0, y: 440 }} from={{ y: 300 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 24px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 30px 60px -30px rgba(40,25,15,.45), 0 0 0 1px rgba(20,18,17,.07)", whiteSpace: "nowrap" }}>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.1em", color: INK, background: SUNSET, padding: "8px 16px", borderRadius: 999 }}>$LUMEO CA</span>
          <span style={{ fontFamily: MONO, fontSize: 25, color: INK }}>{CA}</span>
        </span>
      </Fly>
    </World>
  );
};

const SFX: [file: string, at: number, volume: number][] = [
  ["boom", HIT, 0.45], ["tick", HIT + 0.4, 0.3], ["tick", HIT + 0.6, 0.15],
  ["whoosh", S.hold - 0.12, 0.4], ["flip", S.hold + 0.95, 0.5], ...[0, 1, 2].map((i) => ["tick", S.hold + 1.2 + i * 0.09, 0.3] as [string, number, number]),
  ["lock", S.tools - 0.28, 0.55], ["whoosh", S.tools, 0.4], ...FLIPS.map((f) => ["flip", f, 0.45] as [string, number, number]),
  ["whoosh", S.set - 0.05, 0.4], ["whoosh", S.ai - 0.05, 0.4], ["boom", STAMP, 0.3], ["lock", SPLIT + 0.14, 0.5], ["flip", SPLIT + 0.2, 0.4], ["whoosh", S.pick - 0.3, 0.35], ["click", CLICK, 0.7], ["tick", CLICK + 0.06, 0.4],
  ["whoosh", S.free - 0.18, 0.4], ...WORDS.map((w) => ["tick", w.at, 0.4] as [string, number, number]), ["whoosh", S.end - 0.02, 0.35], ["boom", LAND, 0.3],
];

export const HolderFilm: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps, hole = keyholeAt(t);
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      <Grid />
      <Audio src={staticFile("audio/lumeo-holders.wav")} volume={0.85} />
      {SFX.map(([file, at, volume]) => <Sequence key={`${file}${at}`} from={Math.round(at * HOLDER_FPS)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
      {t < S.hold + 0.4 && <Why t={t} />}
      {t > S.hold - 0.2 && t < S.tools && <Hold t={t} />}
      {t > S.tools - 0.7 && t < S.pick + 0.6 && <AbsoluteFill style={{ clipPath: hole < 30 ? keyhole(hole) : undefined }}><Tools t={t} />{t >= S.set && t < S.ai + 0.4 && <SetOut t={t} />}{t > S.ai && <More t={t} />}</AbsoluteFill>}
      {t > S.pick - 0.4 && t < S.free + 0.5 && <Pick t={t} />}
      {t > S.free - 0.2 && <Free t={t} />}
      {t > S.end && <End t={t} />}
      <Coin t={t} />
      {t > S.pick + 0.8 && t < S.free + 0.1 && <Cursor t={t} />}
    </AbsoluteFill>
  );
};
