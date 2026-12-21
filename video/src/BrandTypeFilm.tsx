import React, { useEffect, useMemo, useState } from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, continueRender, delayRender, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import everyone from "../public/type/everyone.json";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./type-takes.json";

/**
 * Brand type (/type): 25 s, 16:9. Its own look, letters: the coin stands among porcelain copies of the letter every brand
 * uses, every cut flies through a letter of a font the page has just drawn, and from the first cut on the film's own words
 * are set in the .otf files the page saved (LumeoLoud-Regular.otf is the one saved on screen). The page is recorded by
 * scripts/record-type.mjs (public/type/, not committed). 120 BPM, a beat is 15 frames: every cut and hit lands on one.
 */
const B = 15, T = { open: 8 * B, write: 8 * B, signal: 3 * B, neon: 3 * B, sunset: 3 * B, ocean: 3 * B, bolder: 4 * B, wider: 4 * B, save: 4 * B, used: 4 * B, end: 6 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const BRAND_TYPE_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
/** Frames a cut takes, from the letter showing up to the letter filling the picture. */
const CUT = 15;
const PLASTER = "#E9E7E2", INK = "#0B0A0A", SUNNY = "#FFC21A";

type Shape = { adv: number; box: number[]; at: number[]; r: number; cmds: (string | number)[][] };
type Box = { x: number; y: number; width: number; height: number };
const { takes, shapes } = data as unknown as { takes: Record<string, { width: number; height: number; canvas: Box } & Record<string, number>>; shapes: Record<string, Record<string, Shape>> };
const KITS = [
  { id: "signal", ground: "#FFFFFF", ink: "#0057FF", says: "Straight sides, so square shoulders." },
  { id: "neon", ground: "#120B2E", ink: "#FF3D9A", says: "Separate pieces, so a slit in every letter." },
  { id: "sunset", ground: "#2B1328", ink: "#FF7A3D", says: "Sharp points, so thick and thin strokes." },
  { id: "ocean", ground: "#062A3F", ink: "#36C5F0", says: "All curves, so round letters." },
] as const;

/** The saved .otf files, loaded before the first frame is drawn. */
const FONTS = ["lumeo", "loud", ...KITS.map((k) => k.id)];
const useFonts = () => {
  const [wait] = useState(() => delayRender("the saved fonts"));
  useEffect(() => { void Promise.all(FONTS.map(async (n) => { const f = new FontFace(`type-${n}`, `url(${staticFile(`type/fonts/${n}.otf`)})`); await f.load(); document.fonts.add(f); })).then(() => continueRender(wait)); }, [wait]);
};
const Set: React.FC<{ font?: string; size: number; color?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ font = "loud", size, color = INK, children, style }) => (
  <span style={{ display: "block", fontFamily: `type-${font}`, fontSize: size, lineHeight: 1.08, whiteSpace: "nowrap", color, fontKerning: "normal", ...style }}>{children}</span>
);

/* ---------- parts ---------- */

/** The page through a full-bleed window (or w x h). A view is in the page's own pixels: frame, left, top, width. */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Page: React.FC<{ take: string; from?: number; rate?: number; views: View[]; h?: number }> = ({ take, from = 0, rate = 1, views, h = 1080 }) => {
  const f = useCurrentFrame(), { width, height } = takes[take];
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 26)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = 1920 / v[3];
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: 1920, height: h, overflow: "hidden", background: INK }}>
      <OffthreadVideo src={staticFile(`type/${take}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s }} />
    </div>
  );
};

const d = (s: Shape, k: number, x: number, y: number) => s.cmds.map(([t, ...n]) => t + n.map((v, i) => (i % 2 ? y - (v as number) * k : x + (v as number) * k).toFixed(1)).join(" ")).join("");
/** The cut: a letter lands in the middle of the picture in one flat color, the next scene comes up inside it and the camera goes through its thickest stroke. */
const Through: React.FC<{ shape?: Shape; color?: string; children: React.ReactNode }> = ({ shape, color, children }) => {
  const f = useCurrentFrame();
  if (!shape || f >= CUT) return <AbsoluteFill>{children}</AbsoluteFill>;
  const [x0, y0, x1, y1] = shape.box, land = pop(f, -3, 13), fly = Math.max(0, (f - 5) / (CUT - 6)), k0 = (860 / (y1 - y0)) * (0.35 + 0.65 * land), k1 = 1240 / shape.r;
  const k = k0 * Math.pow(k1 / k0, fly * fly * (3 - 2 * fly) * 0.35 + 0.65 * fly * fly), t = Math.min(1, fly * 2.2), aim = [((x0 + x1) / 2) * (1 - t) + shape.at[0] * t, ((y0 + y1) / 2) * (1 - t) + shape.at[1] * t];
  return <AbsoluteFill style={{ clipPath: `path("${d(shape, k, 960 - aim[0] * k, 540 + aim[1] * k)}")` }}>{children}<AbsoluteFill style={{ background: color, opacity: 1 - io(f, 6, 12) }} /></AbsoluteFill>;
};

/** A letter as a solid: 1 unit is 1 px at z 0, its middle at the origin. The bevel stays under half the thinnest stroke, or the shape folds over itself. */
const useLetter = (s: Shape, size: number, depth: number, bevel: number, curveSegments = 24) => useMemo(() => {
  const p = new THREE.ShapePath(), k = size / 700;
  for (const [t, ...n] of s.cmds) { const v = (n as number[]).map((x) => x * k); if (t === "M") p.moveTo(v[0], v[1]); if (t === "L") p.lineTo(v[0], v[1]); if (t === "C") p.bezierCurveTo(v[0], v[1], v[2], v[3], v[4], v[5]); }
  const g = new THREE.ExtrudeGeometry(p.toShapes(), { depth, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 10, curveSegments });
  g.translate((-(s.box[0] + s.box[2]) / 2) * k, 0, -depth / 2);
  return toCreasedNormals(g, 0.7);
}, [s, size, depth, bevel, curveSegments]);

/* ---------- 0. everyone's letter, and one coin ---------- */

const OPEN = everyone as unknown as Shape;
/** Frame 0 is the thumbnail. On the last bar the copies hop together on every beat; the coin does not join them. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), g = useLetter(OPEN, 470, 90, 17, 3);
  const hop = (at: number) => { const t = (f - at) / 11; return t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0; }, up = [2, 3, 4, 5, 6].reduce((s, b) => s + hop(b * B), 0);
  const back = [-1180, -785, -390, 5, 400, 795, 1190], front = [-770, -330, 550, 990], spin = f < 5 * B ? f / 150 : 0.5 + 0.12 * Math.pow((f - 5 * B) / 9, 2);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, #F1EFEB 0 52%, #D9D6CF 100%)`, overflow: "hidden" }}>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} shadows flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
        <Env /><ambientLight intensity={0.42} /><directionalLight position={[-1300, 1500, 1100]} intensity={1.15} castShadow shadow-mapSize={[4096, 4096]} shadow-radius={9} shadow-camera-left={-1800} shadow-camera-right={1800} shadow-camera-top={1400} shadow-camera-bottom={-1400} shadow-camera-far={6000} shadow-bias={-0.0006} />
        <group rotation={[0.14, 0, 0]} position={[0, -40, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -420, 0]} receiveShadow><planeGeometry args={[9000, 5000]} /><shadowMaterial opacity={0.2} /></mesh>
          {back.map((x) => <mesh key={x} geometry={g} castShadow position={[x, -416 + up * 46, -640]}><meshPhysicalMaterial color="#D8D5CE" roughness={0.28} clearcoat={1} clearcoatRoughness={0.12} /></mesh>)}
          {front.map((x) => <mesh key={x} geometry={g} castShadow position={[x, -416 + up * 46, 40]}><meshPhysicalMaterial color="#F3F0EA" roughness={0.16} clearcoat={1} clearcoatRoughness={0.06} /></mesh>)}
          <group position={[112, -416 + 214, 60]} scale={208 / R} rotation={[-0.04, -0.42 + spin, 0]}><Coin3D /></group>
        </group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 100, top: 74 }}><Type size={140} color={INK}>Your logo is yours.</Type><Type size={140} sun={`linear-gradient(100deg, #F08A00, ${C.ember} 30%, ${C.rose} 66%, ${C.violet})`}>Your font is everyone’s.</Type></div>
    </AbsoluteFill>
  );
};

/* ---------- 1 and 2. the page draws one from the logo ---------- */

/** What the logo has, so what the letters get: the page's own reason, set in the font it made. */
const Reason: React.FC<{ font: string; logo: string; ground: string; ink: string; at: number; children: string }> = ({ font, logo, ground, ink, at, children }) => {
  const f = useCurrentFrame(), up = pop(f, at, 17);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 196, display: "flex", background: ink, transform: `translateY(${(1 - up) * 210}px)`, boxShadow: `0 60px 0 ${ink}` }}>
      <div style={{ width: 260, height: 256, background: ground, display: "grid", placeItems: "center", paddingBottom: 60, boxSizing: "border-box" }}><Img src={staticFile(logo)} style={{ width: 142, height: 142, transform: `scale(${pop(f, at + 4, 11)})` }} /></div>
      <div style={{ paddingLeft: 56, display: "flex", alignItems: "center", paddingBottom: 6 }}><Set font={font} size={74} color={ground}>{children}</Set></div>
    </div>
  );
};
const Write: React.FC = () => (
  <AbsoluteFill>
    <Page take="write" from={takes.write.type - 4} views={[[0, 0, 84, 1280], [24, 12, 312, 920, 34], [5 * B - 6, -8, 350, 960, 22]]} />
    <Reason font="lumeo" logo="type/lumeo-icon.svg" ground="#0B0A0A" ink="#FF6B35" at={5 * B - 4}>No hard corners, so round ends.</Reason>
  </AbsoluteFill>
);
const Kit: React.FC<(typeof KITS)[number]> = ({ id, ground, ink, says }) => {
  const c = takes[id].canvas;
  return (
    <AbsoluteFill style={{ background: ground }}>
      <Page take={id} from={6} views={[[0, c.x, c.y + 72, c.width], [0, c.x + 5, c.y + 73, c.width - 10, 60]]} h={890} />
      <Reason font={id} logo={`type/${id}.svg`} ground={ground} ink={ink} at={3}>{says}</Reason>
    </AbsoluteFill>
  );
};

/* ---------- 3. two sliders ---------- */

const Slide: React.FC<{ take: "bolder" | "wider" }> = ({ take }) => <Page take={take} from={takes[take].from - 6} views={[[0, 60, 296, 1160], [0, 84, 306, 1112, 60]]} />;

/* ---------- 4. a name, a file, and the file at work ---------- */

/** Where the take is cut in; the music counts from here too. */
const SAVED = 22;
const Save: React.FC = () => <Page take="save" from={SAVED} views={[[0, 520, 760, 710], [22, 420, 700, 800, 22]]} />;

const LINE = ["This line is set in", "the file it just saved."];
const Used: React.FC = () => {
  const f = useCurrentFrame(), typed = Math.max(0, Math.floor((f - 6) * 1.35)), rise = pop(f, 2, 18);
  return (
    <AbsoluteFill style={{ background: PLASTER, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 96, top: 74 }}>
        {LINE.map((l, i) => { const n = Math.max(0, typed - (i ? LINE[0].length : 0)); return <Set key={l} size={150} color={i ? C.ember : INK} style={{ height: 172 }}>{l.slice(0, n)}{n > 0 && n < l.length && <i style={{ display: "inline-block", width: 10, height: 118, marginLeft: 8, background: INK, verticalAlign: "-14px" }} />}</Set>; })}
      </div>
      {/* Windows' own font viewer, with the saved file open in it. */}
      <div style={{ position: "absolute", left: 620, top: 480 + (1 - rise) * 640, width: 1200, height: 803, borderRadius: 12, overflow: "hidden", boxShadow: "0 50px 90px rgba(40,30,20,.34), 0 0 0 1px rgba(0,0,0,.14)" }}><Img src={staticFile("type/windows.png")} style={{ width: 1200, display: "block" }} /></div>
      <div style={{ position: "absolute", left: 100, top: 600, opacity: io(f, 12, 22), transform: `translateY(${(1 - io(f, 12, 26)) * 30}px)` }}>
        <div style={{ width: 200, height: 248, borderRadius: 22, background: INK, display: "grid", placeItems: "center", boxShadow: "inset 0 6px 0 rgba(255,255,255,.14), 0 26px 40px rgba(40,30,20,.3)" }}><Set size={116} color={C.ember}>Aa</Set></div>
        <div style={{ marginTop: 26, fontFamily: MONO, fontWeight: 500, fontSize: 32, lineHeight: 1.35, color: INK }}>LumeoLoud-<br />Regular.otf</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 5. the word, solid ---------- */

const WORD = [..."Lumeo"].map((c) => shapes.loud[c]), SIZE = 318;
const Solid: React.FC<{ s: Shape; i: number; x: number }> = ({ s, i, x }) => {
  const f = useCurrentFrame(), g = useLetter(s, SIZE, 96, 21), at = 9 + i * 4, land = pop(f, at, 15);
  return <mesh geometry={g} castShadow position={[x, (land - 1) * 900, 0]} rotation={[(1 - land) * 1.1, 0.24 * Math.sin((f - i * 7) / 26) - 0.1, 0]}><meshPhysicalMaterial color="#14100D" metalness={0.35} roughness={0.12} clearcoat={1} clearcoatRoughness={0.03} envMapIntensity={3.2} /></mesh>;
};
const End: React.FC = () => {
  const f = useCurrentFrame(), k = SIZE / 700, total = WORD.reduce((s, w) => s + w.adv * k, 0);
  let x = -total / 2;
  const xs = WORD.map((w) => { const at = x + ((w.box[0] + w.box[2]) / 2) * k; x += w.adv * k; return at; });
  return (
    <AbsoluteFill style={{ background: SUNNY, overflow: "hidden" }}>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 46px 30px rgba(120,60,0,.42))" }}>
        <Env /><ambientLight intensity={0.6} /><directionalLight position={[-600, 900, 1200]} intensity={3} color="#FFF3DA" /><directionalLight position={[900, -300, 700]} intensity={1.6} color="#FF6B35" />
        <group position={[0, -10, 0]} rotation={[0.1, 0, 0]}>{WORD.map((s, i) => <Solid key={i} s={s} i={i} x={xs[i]} />)}</group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 0, right: 0, top: 92, textAlign: "center", opacity: io(f, 10, 20) }}><Set size={92}>Get a font drawn from your logo.</Set></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 684, display: "grid", placeItems: "center" }}><div style={{ padding: "26px 58px 28px", borderRadius: 999, background: INK, transform: `scale(${pop(f, 26, 13)})` }}><Set size={66} color="#F4F1EA">lumeo.technology/type</Set></div></div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 892, display: "flex", justifyContent: "center", alignItems: "center", gap: 18, opacity: io(f, 32, 42) }}>
        <span style={{ padding: "8px 20px", borderRadius: 999, background: INK, color: SUNNY, fontFamily: MONO, fontWeight: 500, fontSize: 30 }}>CA</span><span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 38, color: INK }}>{CA}</span>
      </div>
    </AbsoluteFill>
  );
};

const COLOR: Partial<Record<Key, string>> = { write: C.ember, signal: "#0057FF", neon: "#FF3D9A", sunset: "#FF7A3D", ocean: "#36C5F0", bolder: C.ember, save: "#F4F1EA", used: C.ember, end: SUNNY };
/** Which letter each cut goes through; the two slider takes follow each other as one shot does. */
const LETTER: Partial<Record<Key, Shape>> = { write: shapes.lumeo.y, signal: shapes.signal.S, neon: shapes.neon.N, sunset: shapes.sunset.G, ocean: shapes.ocean.O, bolder: shapes.lumeo.B, save: shapes.loud.g, used: shapes.loud.t, end: shapes.loud.e };
export const BrandTypeFilm: React.FC = () => {
  useFonts();
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, write: <Write />, signal: <Kit {...KITS[0]} />, neon: <Kit {...KITS[1]} />, sunset: <Kit {...KITS[2]} />, ocean: <Kit {...KITS[3]} />, bolder: <Slide take="bolder" />, wider: <Slide take="wider" />, save: <Save />, used: <Used />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: INK }}>
      {KEYS.map((k, i) => <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < KEYS.length - 1 ? CUT : 0)}><Through shape={LETTER[k]} color={COLOR[k]}>{scene[k]}</Through></Sequence>)}
      <Audio src={staticFile("audio/lumeo-brand-type.wav")} />
    </AbsoluteFill>
  );
};
