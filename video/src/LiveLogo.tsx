import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { demoTrack, DEMO_BPM, DEMO_SECONDS } from "@/lib/live/demo";
import { analyse, BASS, frameAt, HIGH, MID } from "@/lib/live/sound";
import { C, io, MONO } from "./Ad";
import { CA } from "./Demo";
import { Type } from "./HolderFilm";
import { Coin3D, Env, R } from "./Logo3D";
import { LIGHT } from "./StyleStudy";
import data from "./live-logo-takes.json";

/**
 * Play your logo a song (/live): 25 s, 16:9, 60 fps. Its own look, a sound system on amber: a wall of glossy speakers that
 * the coin sits in, still at the start and moving at the end. The whole film is one stretch of the page's demo track, bar 6 round the loop to
 * bar 2, and every clip and take plays at its own place in that song, so a cut never loses the beat. The scenes change like steps on a
 * sequencer, one column on each sixteenth note, the last on the downbeat. Recorded by scripts/record-live-logo.mjs into
 * public/live-logo/ (not committed); music by scripts/live-logo-music.mjs.
 */
const FPS = 60, BEAT = 60 / DEMO_BPM, FIRST = 6 * 4 * BEAT;
/** The frame on which a beat of the film lands. */
const on = (beat: number) => Math.round(beat * BEAT * FPS);
const AT = { open: 0, page: 8, drop: 16, kits: 28, save: 36, end: 44, over: 52 };
export const LIVE_LOGO_FRAMES = on(AT.over);
/** The song's place, in seconds, at a frame of the film. */
const songAt = (f: number) => FIRST + f / FPS;

const AMBER = "#FFB01F", INK = "#17100C", SUN = `linear-gradient(100deg, #E8361B, ${C.rose} 52%, ${C.violet})`;
const { takes, late } = data as { takes: Record<string, number>; late: number };

// What the picture hears: the page's own listener on the page's own track.
const [left, right] = demoTrack(), track = analyse(left.map((v, i) => (v + right[i]) / 2), 44100);
const hear = (f: number) => frameAt(track, songAt(f) % DEMO_SECONDS);

/** Film files at the song's place: `starts` is where in the song the file's first frame is. */
const Clip: React.FC<{ name: string; starts: number; from: number; style?: React.CSSProperties }> = ({ name, starts, from, style }) => (
  <OffthreadVideo src={staticFile(`live-logo/${name}.mp4`)} trimBefore={Math.max(0, Math.round((songAt(from) - starts) * FPS))} muted style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...style }} />
);

// ---- the wall
const SIZE = 344, CAM = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 6000 };
const HUES = ["#FF4A1C", "#E0338F", "#7B3FE4", "#FF6B35", "#E8361B", "#C42CA0", "#FF4A1C", "#E0338F"];
const cone = new THREE.LatheGeometry([[0, -46], [52, -40], [92, -8], [112, 14]].map(([x, y]) => new THREE.Vector2(x, y)), 96), roll = new THREE.TorusGeometry(121, 13, 28, 96), rim = new THREE.TorusGeometry(147, 15, 28, 120), plate = new THREE.CylinderGeometry(150, 150, 30, 96), cap = new THREE.SphereGeometry(45, 48, 32);
/** A loudspeaker, `push` 0 to 1 out of its frame. */
const Speaker: React.FC<{ x: number; y: number; hue: string; push: number }> = ({ x, y, hue, push }) => (
  <group position={[x, y, 0]} scale={1 + push * 0.035}>
    <mesh geometry={plate} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -60]}><meshPhysicalMaterial color="#0E0908" roughness={0.6} /></mesh>
    <mesh geometry={rim}><meshPhysicalMaterial color="#1B1210" metalness={0.5} roughness={0.22} clearcoat={1} clearcoatRoughness={0.08} /></mesh>
    <group position={[0, 0, push * 92]} scale={1 + push * 0.12}>
      <mesh geometry={roll}><meshPhysicalMaterial color={hue} roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} emissive={hue} emissiveIntensity={0.18} /></mesh>
      <mesh geometry={cone} rotation={[Math.PI / 2, 0, 0]}><meshPhysicalMaterial color="#2A1C18" metalness={0.35} roughness={0.32} clearcoat={0.9} clearcoatRoughness={0.14} side={THREE.DoubleSide} /></mesh>
      <mesh geometry={cap} scale={[1, 1, 0.62]} position={[0, 0, -30]}><meshPhysicalMaterial color={hue} metalness={0.15} roughness={0.12} clearcoat={1} clearcoatRoughness={0.05} emissive={hue} emissiveIntensity={0.12} /></mesh>
    </group>
  </group>
);
/** Three by three, off the right edge, the coin in the middle. Bass moves the big corners, middle the sides, highs the top and bottom. */
const Wall: React.FC<{ f: number; alive: number }> = ({ f, alive }) => {
  const h = hear(f), cx = 1410, cy = 540, bands = [BASS, HIGH, BASS, MID, MID, BASS, HIGH, BASS];
  let k = 0;
  return (
    <ThreeCanvas width={1920} height={1080} camera={CAM} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 26px 26px rgba(94,40,0,.38))" }}>
      <Env /><ambientLight intensity={0.5} /><directionalLight position={[-5, 7, 9]} intensity={1.7} color="#FFFFFF" />
      {[1, 0, -1].flatMap((r) => [-1, 0, 1].map((c) => {
        const x = cx + c * SIZE - 960, y = 540 - cy + r * SIZE;
        if (!r && !c) return <group key="coin" position={[x, y, 40 + 120 * alive * h[BASS]]} scale={(150 / R) * (1 + 0.2 * alive * h[BASS])} rotation={[0.1, -0.32 + alive * Math.sin(songAt(f) / BEAT * Math.PI / 2) * 0.75, -alive * h[MID] * 0.5]}><Coin3D /></group>;
        const i = k++;
        return <Speaker key={i} x={x} y={y} hue={HUES[i]} push={h[bands[i]]} />;
      }))}
    </ThreeCanvas>
  );
};

// ---- shared parts
const Lines: React.FC<{ a: string; b: string; size: number; y: number; at?: number }> = ({ a, b, size, y, at }) => {
  const f = useCurrentFrame(), step = (d: number): React.CSSProperties => at === undefined ? {} : { opacity: io(f, at + d, at + d + 8), transform: `translateX(${(1 - io(f, at + d, at + d + 22)) * -70}px)` };
  return <div style={{ position: "absolute", left: 92, top: y }}><div style={step(0)}><Type size={size} color={INK}>{a}</Type></div><div style={step(5)}><Type size={size} sun={SUN}>{b}</Type></div></div>;
};
const Small: React.FC<{ y: number; at?: number; children: React.ReactNode }> = ({ y, at = 0, children }) => <div style={{ position: "absolute", left: 96, top: y, width: 500, fontFamily: LIGHT, fontWeight: 500, fontSize: 36, lineHeight: 1.28, letterSpacing: "-0.01em", color: INK, opacity: io(useCurrentFrame(), at, at + 14) }}>{children}</div>;

/** The page, off the right edge. The take is 984 x 720 of the page's own pixels. */
const Page: React.FC<{ name: string; from: number }> = ({ name, from }) => (
  <div style={{ position: "absolute", left: 664, top: 88, width: 1236, height: 904, borderRadius: 40, overflow: "hidden", background: "#0B0A0A", boxShadow: "0 50px 90px -30px rgba(94,40,0,.7), 0 0 0 10px #17100C" }}><Clip name={name} starts={takes[name]} from={from} /></div>
);

/** The cut: four columns, one on each sixteenth before the downbeat, so the last lands on it. */
const Steps: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), open = [0, 1, 2, 3].filter((i) => f >= Math.round((i * BEAT * FPS) / 4)), order = [2, 0, 3, 1];
  if (open.length === 4) return <AbsoluteFill>{children}</AbsoluteFill>;
  const d = open.map((i) => `M${order[i] * 480} 0h480v1080h-480z`).join("");
  return <AbsoluteFill style={{ clipPath: `path("${d}")` }}>{children}</AbsoluteFill>;
};
/** How long before its downbeat a scene starts to come in: three sixteenths. */
const LEAD = Math.round((3 * BEAT * FPS) / 4);

// ---- scenes; `f` counts from the scene's downbeat
type Scene = React.FC<{ f: number }>;

/** Frame 0 is the thumbnail. The speakers move with the track; the coin does not. */
const Opening: Scene = ({ f }) => (
  <AbsoluteFill style={{ background: AMBER }}>
    <Wall f={f} alive={0} />
    <Lines a="Music moves." b="Logos don't." size={118} y={404} />
  </AbsoluteFill>
);

/** The real page: Play is pressed on the downbeat where the track goes quiet. */
const PageScene: Scene = () => (
  <AbsoluteFill style={{ background: AMBER }}>
    <Page name="play" from={on(AT.page) - LEAD} />
    <Lines a="Play your" b="logo a song." size={96} y={330} at={LEAD} />
    <Small y={590} at={LEAD + 20}>Drop in a track,<br />or turn on the mic.</Small>
  </AbsoluteFill>
);

/** The drop: the page's five scenes, full frame. Chrome holds a bar, the others two beats each. */
const LOOKS = [["Chrome", "chrome", 0], ["Pixels", "pixels", 4], ["Glass", "glass", 6], ["Tunnel", "tunnel", 8], ["Record", "record", 10]] as const;
const Drop: Scene = () => (
  <AbsoluteFill style={{ background: "#0B0A0A" }}>
    {LOOKS.map(([name, file, beat], i) => {
      const from = i ? on(AT.drop + beat) - on(AT.drop) + LEAD : 0, to = i < 4 ? on(AT.drop + LOOKS[i + 1][2]) - on(AT.drop) + LEAD : on(12) + LEAD + 2;
      return (
        <Sequence key={file} from={from} durationInFrames={to - from}>
          <Clip name={file} starts={late} from={on(AT.drop) - LEAD + from} />
          <div style={{ position: "absolute", left: 0, bottom: 0, display: "flex", alignItems: "flex-end", gap: 24, padding: "20px 44px 26px 92px", background: AMBER, borderTopRightRadius: 40 }}><Type size={92} color={INK}>{name}</Type><span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: INK, paddingBottom: 18 }}>{i + 1}/5</span></div>
        </Sequence>
      );
    })}
  </AbsoluteFill>
);

/** One more brand on each beat, all on the same song: the tall clips the page saved, whole. */
const KITS = [["Midnight", 0], ["Paper", 1], ["Forest", 2], ["Neon", 3], ["Candy", 4]] as const;
const Kits: Scene = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: AMBER }}>
      {KITS.map(([name, beat], i) => {
        const at = i ? LEAD + on(beat) : 0, k = i ? io(f, at - 6, at + 12) : 1;
        return <div key={name} style={{ position: "absolute", left: i * 384, top: 0, width: 385, height: 684, overflow: "hidden", transform: `translateY(${(1 - k) * -700}px)` }}><Clip name={`kit-${name.toLowerCase()}`} starts={late} from={on(AT.kits) - LEAD} /></div>;
      })}
      <Lines a="Same song," b="any brand's logo." size={124} y={728} at={LEAD} />
    </AbsoluteFill>
  );
};

/** Save video on the page, a shape on each beat; then the three files it saved, each at the song's place. */
const Save: Scene = () => {
  const f = useCurrentFrame(), swap = LEAD + on(4), boxes: [string, number, number, number, number][] = [["shape-16x9", 664, 88, 700, 394], ["shape-1x1", 664, 514, 478, 478], ["shape-9x16", 1396, 88, 508, 904]];
  return (
    <AbsoluteFill style={{ background: AMBER }}>
      {f < swap + 14 && <div style={{ position: "absolute", inset: 0, transform: `translateX(${io(f, swap - 8, swap + 12) * 1400}px)` }}><Page name="save" from={on(AT.save) - LEAD} /></div>}
      <Sequence from={swap} layout="none">
        {boxes.map(([name, x, y, w, h], i) => <Pop key={name} at={on(i)} x={x} y={y} w={w} h={h}><Clip name={name} starts={DEMO_SECONDS} from={on(AT.save + 4)} /></Pop>)}
      </Sequence>
      <Lines a="Save it" b="as an MP4." size={106} y={350} at={LEAD} />
      <Small y={624} at={LEAD + 20}>1080p, sound included.<br />Wide, square or tall.</Small>
    </AbsoluteFill>
  );
};
const Pop: React.FC<{ at: number; x: number; y: number; w: number; h: number; children: React.ReactNode }> = ({ at, x, y, w, h, children }) => {
  const f = useCurrentFrame(), k = io(f, at, at + 16);
  return <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 32, overflow: "hidden", opacity: f < at ? 0 : 1, transform: `scale(${0.72 + 0.28 * k})`, boxShadow: "0 40px 70px -30px rgba(94,40,0,.7)" }}>{children}</div>;
};

/** The wall again, and now the coin moves too. */
const End: Scene = ({ f }) => (
  <AbsoluteFill style={{ background: AMBER }}>
    <Wall f={f + on(AT.end)} alive={1} />
    <div style={{ position: "absolute", left: 88, top: 250, display: "flex", alignItems: "baseline", gap: 22, fontFamily: LIGHT, fontWeight: 600, fontSize: 168, lineHeight: 1, letterSpacing: "-0.06em", color: INK }}>lumeo<span style={{ letterSpacing: "-0.03em", fontSize: 112, backgroundImage: SUN, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" }}>/ live</span></div>
    <div style={{ position: "absolute", left: 92, top: 474 }}><Type size={60} color={INK}>Play your logo a song.</Type></div>
    <div style={{ position: "absolute", left: 92, top: 602, padding: "24px 46px 28px", borderRadius: 999, background: INK, color: C.cream, fontFamily: LIGHT, fontWeight: 600, fontSize: 50, letterSpacing: "-0.02em" }}>lumeo.technology/live</div>
    <div style={{ position: "absolute", left: 92, top: 762, display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontSize: 27, color: INK, whiteSpace: "nowrap" }}><span style={{ padding: "7px 16px", borderRadius: 999, background: INK, color: AMBER, fontWeight: 500 }}>CA</span>{CA}</div>
  </AbsoluteFill>
);

const SCENES: [number, number, Scene][] = [[AT.open, AT.page, Opening], [AT.page, AT.drop, PageScene], [AT.drop, AT.kits, Drop], [AT.kits, AT.save, Kits], [AT.save, AT.end, Save], [AT.end, AT.over, End]];
const Placed: React.FC<{ of: Scene; lead: number }> = ({ of: S, lead }) => <S f={useCurrentFrame() - lead} />;

export const LiveLogo: React.FC = () => (
  <AbsoluteFill style={{ background: AMBER, overflow: "hidden" }}>
    <Audio src={staticFile("audio/lumeo-live-logo.wav")} />
    {SCENES.map(([a, b, S], i) => {
      const lead = i ? LEAD : 0, from = on(a) - lead;
      return <Sequence key={a} from={from} durationInFrames={on(b) - from}>{i ? <Steps><Placed of={S} lead={lead} /></Steps> : <Placed of={S} lead={0} />}</Sequence>;
    })}
  </AbsoluteFill>
);
