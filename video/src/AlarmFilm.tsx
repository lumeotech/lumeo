import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, DISPLAY, MONO } from "./Ad";
import { CAMERA, COPIES, FIRST, type Spot } from "./AlarmPicture";
import { End, MARK, Mat, Wedges, WIPE } from "./BrandAd";
import { CA } from "./Demo";
import { ALL, clamp01, Fly, INK, knock, mix, spr, Type, World } from "./HolderFilm";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Brand alarm as a film: a shell game. One coin becomes five that look the same and change places. All of them list the
 * brand's X account, because anyone can; only one has its contract live there, and the others lose their color. The last
 * scene is the picture in AlarmPicture.tsx. The rule is the product's own (src/lib/brand-alarm.ts, callOf), and so are
 * the words "Another token uses …" and "Likely a copycat". 120 BPM; scripts/alarm-music.mjs has the same times.
 */

const S = { open: 0, five: 1.5, game: 3.5, lists: 6.5, live: 9, call: 12, alarm: 14.5, end: 18.5 }, FPS = 60;
export const ALARM_FRAMES = 22.5 * FPS;

/* ---------- where each coin is; 0 is the real one ---------- */

const ROW = { y: 336, r: 152, gap: 346 }, slotX = (s: number) => 960 + (s - 2) * ROW.gap;
const STARTS = [2, 0, 1, 3, 4], SWAP = 0.42;
/** Two slots change places at each time. The real coin goes 2, 1, 4, 0, 3. */
const SWAPS = ([[1, 2], [0, 3], [1, 4], [2, 3], [0, 4], [0, 3]] as const).map(([a, b], i) => ({ at: S.game + 0.3 + i * 0.42, a, b }));
const ends = (k: number, upTo: number) => SWAPS.slice(0, upTo).reduce((s: number, { a, b }) => (s === a ? b : s === b ? a : s), STARTS[k]);
const SLOT = STARTS.map((_, k) => ends(k, SWAPS.length)), REAL = SLOT[0];

const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const START: Spot = { x: 960, y: 344, z: 0, r: 288 };
const rowAt = (k: number, t: number): Spot => {
  const n = SWAPS.filter((s) => t >= s.at).length, from = ends(k, Math.max(0, n - 1)), to = ends(k, n), p = n ? inOut(clamp01((t - SWAPS[n - 1].at) / SWAP)) : 1, arc = Math.sin(p * Math.PI) * Math.sign(to - from);
  return { x: mix(slotX(from), slotX(to), p), y: ROW.y + arc * 26, z: arc * 420, r: ROW.r };
};
/** When each coin is looked up: the four copies first, the real one after a beat of nothing. */
const found = (k: number) => (k ? S.live + 0.75 + SLOT.filter((s, j) => j && s < SLOT[k]).length * 0.25 : S.live + 2.25);
const far = (k: number): Spot => (k ? COPIES[SLOT.filter((s, j) => j && s < SLOT[k]).length] : FIRST);
const blend = (a: Spot, b: Spot, p: number): Spot => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p), z: mix(a.z, b.z, p), r: mix(a.r, b.r, p) });

const Coins: React.FC<{ t: number }> = ({ t }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 34px 32px rgba(0,0,0,.55))" }}>
    <Env />
    <ambientLight intensity={0.25} />
    <directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
    {STARTS.map((_, k) => {
      if (k && t < S.five) return null;
      const order = Math.abs(STARTS[k] - 2) * 0.07, go = spr(t, S.alarm + (k ? 0.1 + 0.07 * k : 0)), s = blend(blend(START, rowAt(k, t), spr(t, S.five + order)), far(k), go);
      const hit = found(k), up = k ? 0 : spr(t, hit, "loose") * (1 - go), sink = k ? spr(t, hit, "snap") * (1 - go) : 0;
      const turns = (k ? 0 : spr(t, 0.45)) + spr(t, S.five + order) + spr(t, hit - 0.05) * (k ? 1 : 2) + spr(t, S.alarm + 0.05 * k);
      return (
        <group key={k} position={[s.x - 960, 540 - s.y + up * 26 - sink * 10, s.z + k * 0.5]} scale={(s.r / R) * (1 + up * 0.2 - sink * 0.1 + knock(t, hit, 2.6, 7) * 0.06 + knock(t, S.five, 2.6, 7) * 0.04)} rotation={[0.12 + Math.sin(t * 0.9 + k) * 0.03, -0.3 - go * 0.12 + Math.sin(t * 0.7 + k) * 0.06 + turns * Math.PI, 0]}>
          <Coin3D gray={k ? clamp01((t - hit) / 0.16) : 0} />
        </group>
      );
    })}
  </ThreeCanvas>
);

/* ---------- the label under each coin ---------- */

const Labels: React.FC<{ t: number }> = ({ t }) => (
  <>
    {STARTS.map((_, k) => {
      const at = S.lists + 0.4 + SLOT[k] * 0.125, hit = found(k), call = S.call + 0.5;
      if (t < at || t >= S.alarm) return null;
      const [since, words] = k && t >= call ? [call, "likely a copycat"] : t >= hit ? [hit, k ? "no live CA" : "CA live"] : [at, "@yourbrand"];
      const real = !k && t >= hit, p = spr(t, since, "snap");
      return (
        <div key={k} style={{ position: "absolute", left: slotX(SLOT[k]) - 170, width: 340, top: real ? 548 : 530, display: "flex", justifyContent: "center", perspective: 700 }}>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: real ? 40 : 31, letterSpacing: "-0.03em", whiteSpace: "nowrap", padding: "11px 24px 13px", borderRadius: 999, background: real ? C.ember : words === "likely a copycat" ? C.cream : "#1B1715", color: real || words === "likely a copycat" ? INK : C.cream, boxShadow: "0 16px 26px -8px rgba(0,0,0,.7)", transform: `rotateX(${(1 - p) * 90}deg)` }}>{words}</span>
        </div>
      );
    })}
  </>
);

/* ---------- the worlds and their words ---------- */

const SCENES: { at: number; world: number; lines: [string, string]; size?: number }[] = [
  { at: S.open, world: 0, lines: ["This is", "your brand."] },
  { at: S.five, world: 1, lines: ["Then five tokens", "use its name."] },
  { at: S.game, world: 7, lines: ["Which one", "is yours?"] },
  { at: S.lists, world: 5, lines: ["Anyone can", "list your X."] },
  { at: S.live, world: 8, lines: ["Only you can", "put the CA there."] },
  { at: S.call, world: 3, lines: ["No live CA?", "Likely a copycat."] },
];

/** The lower half fades to the ground, where the words are. */
const Scene: React.FC<{ t: number } & (typeof SCENES)[number]> = ({ t, at, world, lines }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <Mat i={world} t={t - at + 1} words={false} />
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(11,10,10,.1) 30%, rgba(11,10,10,.93) 62%, #0B0A0A 74%)" }} />
    <World t={t} sway={0}>
      {lines.map((l, i) => <Fly key={l} t={t} at={at ? at + 0.04 + i * 0.1 : -9} kind="snap" to={{ y: 212 + i * 160 }} from={{ y: 150 }}><Type size={156} color={C.cream} sun={i ? ALL : undefined}>{l}</Type></Fly>)}
    </World>
  </AbsoluteFill>
);

/* ---------- the alarm: the picture, with the message as two rays ---------- */

const RAYS = [{ at: S.alarm + 1, y: 826, color: C.ember, left: "Another token uses your name", right: "in Telegram" }, { at: S.alarm + 1.75, y: 958, color: C.rose, left: "Likely a copycat", right: "no live CA" }];
const RAY = { x: 846, w: 1002, h: 116 };
const Alarm: React.FC<{ t: number }> = ({ t }) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <div style={{ position: "absolute", inset: 0, transform: "scaleX(-1)" }}><Mat i={0} t={t - S.alarm + 1} calm={1190} /></div>
    <World t={t} sway={0}>
      {["Brand alarm", "spots them."].map((l, i) => <Fly key={l} left t={t} at={S.alarm + 0.25 + i * 0.1} kind="snap" to={{ x: RAY.x - 968, y: -4 + i * 142 }} from={{ x: 260 }}><Type size={140} color={C.cream} sun={i ? ALL : undefined}>{l}</Type></Fly>)}
    </World>
  </AbsoluteFill>
);
const Rays: React.FC<{ t: number }> = ({ t }) => {
  const list = RAYS.filter((r) => t >= r.at).map((r) => { const p = spr(t, r.at), w = Math.max(RAY.h + 1, RAY.w * p); return { ...r, p, w }; });
  return (
    <>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 30px 34px rgba(0,0,0,.5))" }}>
        <ambientLight intensity={2.9} />
        <directionalLight position={[-3, 16, 3]} intensity={1.5} color="#FFFFFF" />
        {list.map(({ y, w, color }) => <mesh key={y} position={[RAY.x + w / 2 - 960, 540 - y, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[RAY.h / 2, w - RAY.h, 24, 64]} /><meshPhysicalMaterial color={color} metalness={0.1} roughness={0.25} clearcoat={1} clearcoatRoughness={0.12} emissive={color} emissiveIntensity={0.12} /></mesh>)}
      </ThreeCanvas>
      {list.map(({ y, w, p, left, right }) => (
        <div key={y} style={{ position: "absolute", left: RAY.x, width: w, top: y - RAY.h / 2, height: RAY.h, boxSizing: "border-box", padding: "0 48px 4px", display: "flex", alignItems: "center", justifyContent: "space-between", overflow: "hidden", color: INK, whiteSpace: "nowrap", opacity: clamp01((p - 0.86) / 0.12) }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 47, letterSpacing: "-0.02em" }}>{left}</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 31, letterSpacing: "-0.02em" }}>{right}</span>
        </div>
      ))}
    </>
  );
};

/* ---------- the film ---------- */

type Sound = [file: string, at: number, volume: number];
const SFX: Sound[] = [
  ["flip", 0.45, 0.35], ["whoosh", S.five - 0.1, 0.4], ["flip", S.five, 0.5], ...SWAPS.map((s): Sound => ["whoosh", s.at - 0.04, 0.28]),
  ...STARTS.map((_, i): Sound => ["key", S.lists + 0.4 + i * 0.125, 0.4]), ...[1, 2, 3, 4].map((k): Sound => ["deny", found(k), 0.3]), ["boom", found(0), 0.45], ["lock", found(0) + 0.05, 0.5],
  ["flip", S.call + 0.5, 0.5], ["whoosh", S.alarm - 0.1, 0.4], ...RAYS.map((r): Sound => ["click", r.at + 0.06, 0.5]), ["whoosh", S.end - 0.3, 0.35], ["boom", S.end, 0.4], ["lock", S.end + 1, 0.35],
];
const origin = (at: number) => (at === S.call || at === S.alarm ? { x: slotX(REAL), y: ROW.y } : { x: 960, y: ROW.y });

export const AlarmFilm: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Audio src={staticFile("audio/lumeo-alarm.wav")} volume={0.8} />
      {SFX.map(([file, at, volume], i) => <Sequence key={i} from={Math.round(at * FPS)} layout="none"><Audio src={staticFile(`v2/sfx/${file}.wav`)} volume={volume} /></Sequence>)}
      {t < S.end + WIPE && <>
        {SCENES.map((s, i) => <Wedges key={s.at} t={t} at={s.at - (i ? 0 : 1)} until={(SCENES[i + 1]?.at ?? S.alarm) + WIPE} {...origin(s.at)}><Scene t={t} {...s} /></Wedges>)}
        <Wedges t={t} at={S.alarm} {...origin(S.alarm)}><Alarm t={t} /></Wedges>
        <Coins t={t} />
        <Labels t={t} />
        {t >= RAYS[0].at && <Rays t={t} />}
      </>}
      <Wedges t={t} at={S.end} x={MARK.x} y={MARK.y}><End t={t} a={S.end} ca={CA} /></Wedges>
    </AbsoluteFill>
  );
};
