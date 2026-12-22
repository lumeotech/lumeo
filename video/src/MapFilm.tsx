import React, { useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./map-takes.json";

/**
 * The map (/map): 25 s, 16:9, 120 BPM, so a beat is 15 frames and every cut lands on one. Its own look is the city at
 * night: a matte dark floor with a thin grid, glossy towers in each project's kit colors, the coin on a chrome spire, and
 * open plots outlined in orange. Every cut is a plot wipe: the next scene opens square by square, ring by ring from the
 * middle, the order the map fills its plots in. The middle is the live page (scripts/record-map.mjs, public/map/, not
 * committed); the opening's towers and the end card's squares are the kit colors of every project on the live map.
 */
const B = 15, T = { open: 9 * B, city: 8 * B, hover: 9 * B, search: 9 * B, picture: 6 * B, end: 9 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const MAP_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
const CUT = 15, NIGHT = "#0B0A0A", FLOOR = "#100E0D", LINE = "#2B2522", ORANGE = "#FF6B35";

type Box = { x: number; y: number; width: number; height: number };
type Take = { width: number; height: number; end: number; canvas: Box } & Record<string, number>;
const { takes, hubs } = data as unknown as { takes: Record<string, Take> & { hover: Take & { names: string[] } }; hubs: { c: string[]; claimed: boolean }[] };
const COUNT = (data as unknown as { count?: number }).count ?? hubs.length;

/** The map's own plot order: square rings out from the middle, the middle kept for the coin. */
const plot = (n: number): [number, number] => {
  const k = n + 1, ring = Math.ceil((Math.sqrt(k + 1) - 1) / 2), side = 2 * ring, i = k - 1 - ((2 * ring - 1) ** 2 - 1);
  const edge = Math.floor(i / side), t = (i % side) + 1 - ring;
  return edge === 0 ? [ring, t] : edge === 1 ? [-t, ring] : edge === 2 ? [-ring, -t] : [t, -ring];
};

/* ---------- the cut: the next scene opens plot by plot ---------- */

const GX = 16, GY = 9, CELL = 120;
const ORDER = Array.from({ length: GX * GY }, (_, i) => {
  const x = i % GX, y = Math.floor(i / GX), dx = x - 7.5, dy = y - 4;
  return { x, y, at: Math.max(Math.abs(dx), Math.abs(dy)) * 1.6 + ((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 1.2 };
});
const LAST = Math.max(...ORDER.map((o) => o.at));
/** Each square grows from its middle; the ones still opening carry an orange outline, as an open plot does. */
const Plots: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  if (f >= CUT) return <AbsoluteFill>{children}</AbsoluteFill>;
  const cells = ORDER.map((o) => ({ ...o, k: Math.min(1, Math.max(0, (f - (o.at / LAST) * (CUT - 6)) / 5)) })).filter((o) => o.k > 0);
  const d = cells.map(({ x, y, k }) => { const s = CELL * (k < 1 ? 0.15 + 0.85 * k : 1.02), cx = x * CELL + 60, cy = y * CELL + 60; return `M${cx - s / 2} ${cy - s / 2}h${s}v${s}h${-s}Z`; }).join("");
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `path("${d || "M0 0Z"}")` }}>{children}</AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {cells.filter((c) => c.k < 1).map(({ x, y, k }) => { const s = CELL * (0.15 + 0.85 * k), cx = x * CELL + 60, cy = y * CELL + 60; return <rect key={`${x}-${y}`} x={cx - s / 2} y={cy - s / 2} width={s} height={s} fill="none" stroke={ORANGE} strokeWidth={3} opacity={1 - k * 0.6} />; })}
      </svg>
    </AbsoluteFill>
  );
};

/* ---------- 0. the coin, alone on its plot ---------- */

const S = 250, BASE = 112;
const shape = { plinth: new RoundedBoxGeometry(170, 16, 170, 2, 5), band: new RoundedBoxGeometry(BASE + 8, 14, BASE + 8, 2, 5), cap: new RoundedBoxGeometry(BASE * 0.78, 8, BASE * 0.78, 2, 3) };
const Tower: React.FC<{ n: number; rise: number }> = ({ n, rise }) => {
  const [gx, gz] = plot(n), c = hubs[n].c, h = 110 + ((n * 37) % 7) * 34, up = Math.max(0.001, rise);
  const body = useMemo(() => new RoundedBoxGeometry(BASE, h, BASE, 4, 14), [h]);
  return (
    <group position={[gx * S, 0, gz * S]}>
      <mesh geometry={shape.plinth} position={[0, 8, 0]}><meshPhysicalMaterial color={c[0]} roughness={0.25} metalness={0.15} clearcoat={1} clearcoatRoughness={0.06} /></mesh>
      <group scale={[1, up, 1]}>
        <mesh geometry={body} position={[0, 16 + h / 2, 0]}><meshPhysicalMaterial color={c[1]} roughness={0.14} metalness={0.15} clearcoat={1} clearcoatRoughness={0.06} iridescence={0.35} iridescenceIOR={1.4} /></mesh>
        <mesh geometry={shape.band} position={[0, 16 + h * 0.8, 0]}><meshPhysicalMaterial color={c[3] || c[2]} roughness={0.14} metalness={0.15} clearcoat={1} /></mesh>
        <mesh geometry={shape.cap} position={[0, 18 + h, 0]}><meshPhysicalMaterial color="#E9E9EE" metalness={1} roughness={0.07} clearcoat={1} /></mesh>
      </group>
    </group>
  );
};
const OpenPlot: React.FC<{ n: number; show: number }> = ({ n, show }) => {
  const [gx, gz] = plot(n), g = useMemo(() => { const a = 78, p = 20, b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute([-a, 0, -a, a, 0, -a, a, 0, -a, a, 0, a, a, 0, a, -a, 0, a, -a, 0, a, -a, 0, -a, -p, 0, 0, p, 0, 0, 0, 0, -p, 0, 0, p], 3)); return b; }, []);
  return <lineSegments geometry={g} position={[gx * S, 1.5, gz * S]}><lineBasicMaterial color={ORANGE} transparent opacity={0.75 * show} /></lineSegments>;
};
const PLOTS = 24;
const Opening: React.FC = () => {
  const f = useCurrentFrame(), turn = -0.62 + f * 0.0028, lift = 1 - slide(f, 0, 40);
  return (
    <AbsoluteFill style={{ background: NIGHT, overflow: "hidden" }}>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true }} style={{ position: "absolute", inset: 0 }}>
        <color attach="background" args={[NIGHT]} />
        <fog attach="fog" args={[NIGHT, 2600, 6200]} />
        <Env /><ambientLight intensity={0.25} /><directionalLight position={[900, 1600, 700]} intensity={2.4} color="#FFD2AD" /><directionalLight position={[-1200, 600, -900]} intensity={1} color="#C9D2FF" />
        <group position={[420, -470 - lift * 120, -1100]} rotation={[0.5, turn, 0]} scale={0.86}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[12000, 12000]} /><meshStandardMaterial color={FLOOR} roughness={0.92} envMapIntensity={0.12} /></mesh>
          <gridHelper args={[S * 9, 9, LINE, LINE]} position={[0, 1, 0]} />
          {/* The coin on its chrome spire, in the middle plot. */}
          <mesh position={[0, 8, 0]}><boxGeometry args={[180, 16, 180]} /><meshPhysicalMaterial color="#E9E9EE" metalness={1} roughness={0.08} clearcoat={1} /></mesh>
          <mesh position={[0, 250, 0]}><cylinderGeometry args={[7, 12, 480, 24]} /><meshPhysicalMaterial color="#E9E9EE" metalness={1} roughness={0.07} clearcoat={1} /></mesh>
          <group position={[0, 600, 0]} rotation={[0, 0.5 - turn + Math.sin(f / 26) * 0.18, 0]} scale={140 / R}><Coin3D /></group>
          {Array.from({ length: PLOTS }, (_, n) => <OpenPlot key={n} n={n} show={io(f, 6 + n * 0.6, 16 + n * 0.6)} />)}
          {Array.from({ length: PLOTS }, (_, n) => { const at = 3.5 * B + n * 2; return f > at - 1 ? <Tower key={n} n={n} rise={pop(f, at, 13)} /> : null; })}
        </group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 96, top: 84, opacity: io(f, 0, 8) }}>
        <Type size={112} color={C.cream}>{COUNT} projects on Robinhood Chain.</Type>
        <Type size={112} sun={ALL}>Most of them, you’ve never seen.</Type>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- the live page ---------- */

/** The page through the picture: a view is [frame, left, top, width] in the page's own pixels, eased from the one before. */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Page: React.FC<{ take: string; from?: number; rate?: number; views: View[] }> = ({ take, from = 0, rate = 1, views }) => {
  const f = useCurrentFrame(), { width, height } = takes[take];
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 26)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = 1920 / v[3];
  return (
    <AbsoluteFill style={{ background: NIGHT, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(`map/${take}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s }} />
    </AbsoluteFill>
  );
};
/** The whole map canvas at 16:9, and a tighter view `k` of the way in toward (cx, cy), in canvas fractions. */
const full = (c: Box): [number, number, number] => { const w = c.width, h = (w * 9) / 16; return [c.x, c.y + (c.height - h) / 2, w]; };
const near = (c: Box, k: number, cx = 0.5, cy = 0.5): [number, number, number] => { const w = c.width * (1 - k), h = (w * 9) / 16; return [c.x + (c.width - w) * cx, c.y + (c.height - h) * cy, w]; };

/** The city take runs slower, so the camera's way down fills the scene and it ends before the pointer reaches the map. */
export const CITY_RATE = 0.75;
/** The film's own line over a take: a dark slab rising from the bottom left, the eyebrow in mono. */
const Line: React.FC<{ at?: number; eyebrow: string; children: React.ReactNode }> = ({ at = 6, eyebrow, children }) => {
  const f = useCurrentFrame(), up = pop(f, at, 15);
  return (
    <div style={{ position: "absolute", left: 64, bottom: 60, padding: "26px 40px 30px", borderRadius: 30, background: "rgba(11,10,10,.86)", boxShadow: "0 0 0 1px rgba(255,255,255,.1), 0 30px 60px rgba(0,0,0,.45)", transform: `translateY(${(1 - up) * 260}px)`, opacity: Math.min(1, up * 1.4) }}>
      <div style={{ fontFamily: MONO, fontSize: 24, letterSpacing: "0.12em", textTransform: "uppercase", color: ORANGE, marginBottom: 6 }}>{eyebrow}</div>
      <Type size={66} color={C.cream}>{children}</Type>
    </div>
  );
};

const City: React.FC = () => {
  const t = takes.city, c = t.canvas, from = Math.max(0, t.loaded - 4), [x, y, w] = full(c), [x2, y2, w2] = near(c, 0.16, 0.5, 0.42);
  return (
    <AbsoluteFill>
      <Page take="city" from={from} rate={CITY_RATE} views={[[0, x, y, w], [40, x2, y2, w2, 90]]} />
      <Line at={B} eyebrow="lumeo.technology/map">Every project, in its own colors.</Line>
    </AbsoluteFill>
  );
};
const Hover: React.FC = () => {
  const t = takes.hover, [x, y, w] = near(t.canvas, 0.14, 0.5, 0.45);
  return (
    <AbsoluteFill>
      <Page take="hover" from={Math.max(0, t.on0 - 22)} views={[[0, x, y, w]]} />
      <Line at={B} eyebrow="Hover a tower">Its name, and whose page it is.</Line>
    </AbsoluteFill>
  );
};
/** Where the search take is cut in (the music counts its key presses from here too). */
export const SEARCH_FROM = Math.max(0, takes.search.type - 10);
const Search: React.FC = () => {
  const t = takes.search, [x, y, w] = full(t.canvas), [x2, y2, w2] = near(t.canvas, 0.45, 0, 0);
  return (
    <AbsoluteFill>
      <Page take="search" from={SEARCH_FROM} views={[[0, x2, y2, w2], [t.enter - SEARCH_FROM + 6, x, y, w, 24]]} />
      <Line at={B * 4} eyebrow="Search">Find one. The city flies you there.</Line>
    </AbsoluteFill>
  );
};

/* ---------- the picture the page saved ---------- */

const Picture: React.FC = () => {
  const f = useCurrentFrame(), land = pop(f, 4, 15), tilt = 1 - land;
  return (
    <AbsoluteFill style={{ background: NIGHT, overflow: "hidden", perspective: 2400 }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: 0.55 }}>
        {Array.from({ length: 17 }, (_, i) => <line key={`v${i}`} x1={i * 120} y1={0} x2={i * 120} y2={1080} stroke={LINE} strokeWidth={2} />)}
        {Array.from({ length: 10 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 120} x2={1920} y2={i * 120} stroke={LINE} strokeWidth={2} />)}
      </svg>
      <div style={{ position: "absolute", left: 260, top: 170, width: 1400, height: 788, borderRadius: 18, overflow: "hidden", boxShadow: "0 60px 120px rgba(0,0,0,.6), 0 0 0 2px rgba(255,255,255,.12)", transform: `translateY(${tilt * 900}px) rotateX(${tilt * 38}deg) rotateZ(${tilt * -6}deg) scale(${0.94 + 0.06 * io(f, 10, 70)})` }}>
        <Img src={staticFile("map/picture.png")} style={{ width: 1400, height: 788, display: "block" }} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 58, textAlign: "center", opacity: io(f, 12, 22) }}><Type size={70} color={C.cream}>Save its spot as a picture. Post it.</Type></div>
    </AbsoluteFill>
  );
};

/* ---------- the end: every project from above, in its own colors ---------- */

const TILE = 42, GAP = 8;
const End: React.FC = () => {
  const f = useCurrentFrame(), cx = 1390, cy = 540;
  return (
    <AbsoluteFill style={{ background: NIGHT, overflow: "hidden" }}>
      {hubs.map((h, n) => {
        const [gx, gz] = plot(n), ring = Math.max(Math.abs(gx), Math.abs(gz)), k = pop(f, 2 + ring * 2.2, 14);
        return <div key={n} style={{ position: "absolute", left: cx + gx * (TILE + GAP) - TILE / 2, top: cy + gz * (TILE + GAP) - TILE / 2, width: TILE, height: TILE, borderRadius: 10, background: `linear-gradient(140deg, ${h.c[1]}, ${h.c[1]} 55%, ${h.c[3] || h.c[2]})`, boxShadow: `inset 0 0 0 3px ${h.c[0]}, inset 0 6px 0 rgba(255,255,255,.28)`, transform: `scale(${k})` }} />;
      })}
      {Array.from({ length: 6 }, (_, i) => { const [gx, gz] = plot(COUNT + i), k = io(f, 26, 36); return <div key={`o${i}`} style={{ position: "absolute", left: cx + gx * (TILE + GAP) - TILE / 2, top: cy + gz * (TILE + GAP) - TILE / 2, width: TILE, height: TILE, borderRadius: 10, border: `3px solid ${ORANGE}`, boxSizing: "border-box", opacity: k * (0.55 + 0.45 * Math.sin(f / 5)) }} />; })}
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
        <Env /><ambientLight intensity={0.5} /><directionalLight position={[-500, 900, 1200]} intensity={2.6} color="#FFF1E0" />
        <group position={[cx - 960, 540 - cy, 120]} scale={(48 / R) * pop(f, 0, 12)} rotation={[0.12, -0.5 + f * 0.03, 0]}><Coin3D /></group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 100, top: 250 }}>
        <div style={{ opacity: io(f, 6, 16) }}><Type size={92} color={C.cream}>Every Robinhood Chain</Type><Type size={92} sun={ALL}>project, in its colors.</Type></div>
        <div style={{ marginTop: 56, display: "inline-block", padding: "22px 46px 24px", borderRadius: 999, background: C.cream, transform: `scale(${pop(f, 18, 13)})`, transformOrigin: "0 50%" }}><Type size={58} color={NIGHT}>lumeo.technology/map</Type></div>
        <div style={{ marginTop: 44, display: "flex", alignItems: "center", gap: 16, opacity: io(f, 30, 40) }}>
          <span style={{ padding: "8px 18px", borderRadius: 999, background: ORANGE, color: NIGHT, fontFamily: MONO, fontWeight: 500, fontSize: 26 }}>CA</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: C.cream }}>{CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const MapFilm: React.FC = () => {
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, city: <City />, hover: <Hover />, search: <Search />, picture: <Picture />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: NIGHT }}>
      {KEYS.map((k, i) => <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < KEYS.length - 1 ? CUT : 0)}>{i ? <Plots>{scene[k]}</Plots> : scene[k]}</Sequence>)}
      <Audio src={staticFile("audio/lumeo-map.wav")} />
    </AbsoluteFill>
  );
};
