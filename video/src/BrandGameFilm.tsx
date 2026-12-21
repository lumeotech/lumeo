import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { loadFont } from "@remotion/google-fonts/BricolageGrotesque";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Coin3D, Env, R } from "./Logo3D";
import beats from "./brand-game-beats.json";
import takes from "./brand-game-takes.json";

/**
 * The brand game film (/play), 25 s at 60 frames a second and 120 beats a minute, so a beat is 30 frames. Its one idea is
 * the wall: the coin cannot get past it, breaks it, and in the end drops into an opening of its own shape. Headlines are
 * painted on the walls and break with them. The game is the live page (scripts/record-brand-game.mjs), cut so its walls
 * break on the beats of brand-game-beats.json, which scripts/brand-game-music.mjs plays.
 */
const { fontFamily: LIGHT, waitUntilDone } = loadFont("normal", { weights: ["500", "600"], subsets: ["latin"] });
const BEAT = 30, W = 2200, H = 1300, at = (beat: number) => Math.round(beat * BEAT);
export const BRAND_GAME_FRAMES = at(beats.total);
const COBALT = "#1B34E8", AMBER = C.amber, INK = "#0B0A0A", WHITE = "#FFFFFF";
const rnd = (n: number) => { const x = Math.sin(n * 91.7 + 4.3) * 43758.5453; return x - Math.floor(x); };

type Line = { text: string; color: string | string[]; size: number; x: number; y: number };
/** The wall's paint: its color and the lines on it, at film pixels. Null until the font is there; the canvas waits for it, as it draws a frame once. */
function usePaint(ground: string, lines: Line[]) {
  const [map, set] = useState<THREE.CanvasTexture | null>(null), [wait] = useState(() => delayRender("the paint on the wall"));
  useEffect(() => {
    void waitUntilDone().then(() => document.fonts.load(`600 100px "${LIGHT}"`)).then(() => {
      const c = document.createElement("canvas"); c.width = W * 1.5; c.height = H * 1.5;
      const g = c.getContext("2d")!; g.scale(1.5, 1.5); g.fillStyle = ground; g.fillRect(0, 0, W, H); g.translate((W - 1920) / 2, (H - 1080) / 2); g.textBaseline = "alphabetic";
      for (const l of lines) {
        g.font = `600 ${l.size}px "${LIGHT}"`; g.letterSpacing = `${-l.size * 0.04}px`;
        if (Array.isArray(l.color)) { const s = g.createLinearGradient(l.x, 0, l.x + g.measureText(l.text).width, 0); l.color.forEach((k, i, a) => s.addColorStop(i / (a.length - 1), k)); g.fillStyle = s; } else g.fillStyle = l.color;
        g.fillText(l.text, l.x, l.y);
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(1 / W, 1 / H); t.offset.set(0.5, 0.5); set(t);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (map) continueRender(wait); }, [map, wait]); // the canvas that shows it holds the frame from here
  return map;
}
/** Round upright ribs, RIB pixels wide, as a normal map. */
const RIB = 110;
const ribs = () => {
  const n = 128, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * 2 - 1, nx = Math.sign(x) * Math.abs(x) ** 1.6 * 0.5, nz = Math.sqrt(1 - nx * nx); d.set([(nx * 0.5 + 0.5) * 255, 127, (nz * 0.5 + 0.5) * 255, 255], i * 4); }
  const t = new THREE.DataTexture(d, n, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.repeat.set(1 / RIB, 1 / RIB); t.needsUpdate = true; return t;
};
const Gloss: React.FC<{ map: THREE.Texture; bump: THREE.Texture; edge: string; glow?: number }> = ({ map, bump, edge, glow = 0 }) => (
  <>
    <meshPhysicalMaterial attach="material-0" map={map} normalMap={bump} roughness={0.34} metalness={0} clearcoat={1} clearcoatRoughness={0.12} clearcoatNormalMap={bump} />
    <meshPhysicalMaterial attach="material-1" color={edge} roughness={0.6} envMapIntensity={0.4} emissive={edge} emissiveIntensity={0.15 + glow * 0.8} />
  </>
);

/** The wall in pieces that fit without a gap. `since`: seconds after it breaks at `hit`; `loose`: 0 to 1, how far the pieces round the hit already hang out. */
const COLS = 13, ROWS = 8, THICK = 46;
const Wall: React.FC<{ map: THREE.Texture; edge: string; since: number; hit: [number, number]; loose?: number; doors?: number; y?: number }> = ({ map, edge, since, hit, loose = 0, doors = 0, y = 0 }) => {
  const bump = useMemo(ribs, []);
  const pieces = useMemo(() => {
    const p = (c: number, r: number): [number, number] => {
      const rim = c === 0 || c === COLS || r === 0 || r === ROWS, mid = c * 2 === COLS + 1;
      return [(c / COLS - 0.5) * W + (rim || mid ? 0 : (rnd(c * 31 + r) - 0.5) * 110), (r / ROWS - 0.5) * H + (rim ? 0 : (rnd(c * 17 + r * 7 + 3) - 0.5) * 100)];
    };
    return Array.from({ length: COLS * ROWS }, (_, i) => {
      const c = i % COLS, r = Math.floor(i / COLS), q = [p(c, r), p(c + 1, r), p(c + 1, r + 1), p(c, r + 1)];
      return (rnd(i) < 0.5 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]).map((k, j) => {
        const pts = k.map((n) => q[n]), cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: THICK, bevelEnabled: false }); geo.translate(-cx, -cy, -THICK);
        return { geo, cx, cy, left: c * 2 < COLS + 1, k: i * 2 + j };
      });
    }).flat();
  }, []);
  // The paint is looked up by where a piece stood in the wall: the uv is set before the piece moves to its own middle.
  return (
    <group position={[0, y, 0]}>
      {pieces.map(({ geo, cx, cy, left, k }) => {
        const dx = cx - hit[0], dy = cy - hit[1], far = Math.hypot(dx, dy) || 1, t = Math.max(0, since - far / 9000), near = Math.max(0, 1 - far / 420) * loose, push = 0.35 + 900 / (far + 420);
        const v = [(dx / far) * 620 * push + (rnd(k + 9) - 0.5) * 380, (dy / far) * 560 * push + 260 + rnd(k + 5) * 260, (rnd(k + 2) < 0.62 ? 1500 : -1900) * (0.35 + rnd(k + 3)) * push], spin = t * (3 + rnd(k + 4) * 8);
        const z = Math.min(2050, v[2] * t) + near * (10 + 26 * rnd(k + 6));
        return (
          <mesh key={k} geometry={geo} castShadow receiveShadow position={[cx + v[0] * t + (left ? -1 : 1) * doors, cy + v[1] * t - 1500 * t * t, z]} rotation={[(rnd(k + 7) - 0.5) * (spin + near * 0.12), (rnd(k + 8) - 0.5) * (spin + near * 0.12), (rnd(k + 1) - 0.5) * spin * 0.8]}>
            <Gloss map={map} bump={bump} edge={edge} />
          </mesh>
        );
      })}
    </group>
  );
};
const Lights: React.FC = () => (
  <>
    <Env /><ambientLight intensity={0.3} />
    <directionalLight position={[-1300, 1100, 1500]} intensity={1.9} castShadow shadow-mapSize={[2048, 2048]} shadow-radius={9} shadow-bias={-0.0006} shadow-camera-left={-1300} shadow-camera-right={1300} shadow-camera-top={900} shadow-camera-bottom={-900} shadow-camera-near={100} shadow-camera-far={5000} />
  </>
);
const Stage: React.FC<{ dx?: number; dy?: number; children: React.ReactNode }> = ({ dx = 0, dy = 0, children }) => <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat shadows="percentage" gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}><Lights /><group position={[dx, -dy, 0]}>{children}</group></ThreeCanvas>;
/** The coin at film pixels x, y; z is how far it hangs in front of the wall. */
const Mark: React.FC<{ x: number; y: number; z: number; size: number; tilt: [number, number] }> = ({ x, y, z, size, tilt }) => <group position={[x - 960, 540 - y, z]} scale={size / R} rotation={[tilt[0], tilt[1], 0]}><group onUpdate={(g) => g.traverse((o) => { o.castShadow = true; })}><Coin3D /></group></group>;

/** How hard the picture shakes, in pixels, after a blow at frame `b`. */
const shake = (f: number, b: number, much = 16) => (f < b || f > b + 16 ? 0 : much * Math.exp(-(f - b) / 5) * Math.cos((f - b) * 1.9));

/** 1. The coin runs into a wall that has no way through: twice it bounces off, the third time the wall goes. */
const X = 1500, Y = 540, SIZE = 246, REST = 320, TOUCH = 56;
const Opening: React.FC = () => {
  const f = useCurrentFrame(), go = at(7), bumps = [at(2), at(4)];
  const map = usePaint(COBALT, [{ text: "People scroll", color: WHITE, size: 168, x: 92, y: 506 }, { text: "past your logo.", color: [AMBER, "#FF8F4A", "#FF9DB8"], size: 168, x: 92, y: 674 }]);
  let z = REST + Math.sin(f / 26) * 12;
  for (const b of bumps) { const d = f - b; if (d > -13 && d <= 0) z = REST + (TOUCH - REST) * ((d + 13) / 13) ** 2.4; else if (d > 0 && d < 34) z = TOUCH + (REST - TOUCH) * io(d, 0, 34); }
  if (f > at(5.4)) z = f <= go - 9 ? z + 520 * io(f, at(5.4), go - 9) : REST + 520 + (TOUCH - REST - 520) * ((f - go + 9) / 9) ** 1.8;
  if (f > go) z = TOUCH - 420 * (f - go);
  const last = bumps.filter((b) => b <= f).at(-1) ?? -99, wobble = f < go - 9 ? Math.sin((f - last) * 0.42) * 0.2 * Math.exp(-(f - last) / 13) : 0;
  return (
    <AbsoluteFill>
      {map && <Stage dx={shake(f, bumps[0], 9) + shake(f, bumps[1], 14)} dy={shake(f, go, 20)}>
        <Wall map={map} edge="#0E1C9A" since={(f - go) / 60} hit={[X - 960, 540 - Y]} loose={f >= bumps[1] ? 1 : f >= bumps[0] ? 0.3 : 0} />
        <Mark x={X} y={Y} z={z} size={SIZE} tilt={[0.1 + wobble, -0.34 * (1 - io(f, at(5.4), go - 9)) + Math.sin(f / 40) * 0.05 + wobble]} />
      </Stage>}
    </AbsoluteFill>
  );
};
/** 2. Two halves of a wall shut over the picture, and the coin comes from behind us and goes through. */
const Doors: React.FC = () => {
  const f = useCurrentFrame() + at(18.75), shut = at(19.25), go = at(21), x = 960, y = 470;
  const map = usePaint(AMBER, [{ text: "Another logo makes", color: INK, size: 168, x: 200, y: 505 }, { text: "another game.", color: INK, size: 168, x: 200, y: 671 }]);
  return (
    <AbsoluteFill>
      {map && <Stage dx={shake(f, shut, 15)} dy={shake(f, go, 20)}>
        <Wall map={map} edge="#C77E00" since={(f - go) / 60} hit={[x - 960, 540 - y]} doors={1120 * (1 - Math.min(1, Math.max(0, (f - shut + 14) / 14)) ** 2.2)} />
        {f > go - 12 && <Mark x={x} y={y} z={f <= go ? 2150 + (TOUCH - 2150) * ((f - go + 12) / 12) : TOUCH - 420 * (f - go)} size={280} tilt={[0.1, -0.2]} />}
      </Stage>}
    </AbsoluteFill>
  );
};
/** 3. The game on a phone, on a wall that drops in; the last tap takes the wall with it. */
const phone = { w: 430, x: 1290 };
const Phone: React.FC = () => {
  const start = at(30.35), f = useCurrentFrame() + start, land = at(30.6), go = at(37), t = takes.phone, h = Math.round((phone.w * 844) / 390);
  const map = usePaint(COBALT, [{ text: "It runs in the", color: WHITE, size: 150, x: 120, y: 470 }, { text: "browser, on a", color: WHITE, size: 150, x: 120, y: 620 }, { text: "phone too.", color: [AMBER, "#FF8F4A", "#FF9DB8"], size: 150, x: 120, y: 770 }]);
  const drop = 1 - Math.min(1, Math.max(0, (f - start) / (land - start))) ** 2, off = Math.max(0, f - go);
  return (
    <AbsoluteFill>
      {map && <Stage dy={shake(f, land, 18) + shake(f, go, 20)}><Wall map={map} edge="#0E1C9A" since={(f - go) / 60} hit={[phone.x + phone.w / 2 - 960, 0]} y={1220 * drop} /></Stage>}
      <div style={{ position: "absolute", left: phone.x, top: 540 - h / 2, width: phone.w, height: h, boxSizing: "content-box", margin: -14, border: `14px solid ${INK}`, borderRadius: 66, overflow: "hidden", background: INK, boxShadow: "0 0 0 2px #5A6BFF, -34px 60px 70px rgba(3,8,60,.55)", transform: `translateY(${-1220 * drop + shake(f, land, 18) + off * off * 1.6 - off * 9}px) rotate(${off * 0.9}deg)` }}>
        <OffthreadVideo muted src={staticFile("brand-game/phone.mp4")} trimBefore={t.hits[0].frame - (at(32) - start)} style={{ width: "100%", height: "100%" }} />
      </div>
    </AbsoluteFill>
  );
};
/** 4. The end wall has an opening the size of the coin, and the coin drops into it. */
const HOLE = { x: 1430, y: 520, r: 338 };
const End: React.FC = () => {
  const f = useCurrentFrame() + at(43.6), shut = at(44), land = at(beats.land), bump = useMemo(ribs, []);
  const map = usePaint(COBALT, [{ text: "Brand game", color: WHITE, size: 156, x: 116, y: 480 }]);
  const geo = useMemo(() => { const s = new THREE.Shape([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]].map(([a, b]) => new THREE.Vector2(a, b))), o = new THREE.Path(); o.absarc(HOLE.x - 960, 540 - HOLE.y, HOLE.r + 16, 0, Math.PI * 2, true); s.holes.push(o); return new THREE.ExtrudeGeometry(s, { depth: 190, bevelEnabled: false, curveSegments: 120 }).translate(0, 0, -190); }, []);
  const up = 1240 * (1 - Math.min(1, Math.max(0, (f - at(43.6)) / (shut - at(43.6)))) ** 2), k = Math.min(1, Math.max(0, (f - land + 26) / 26)), after = Math.max(0, f - land);
  const z = f < land ? 2150 + (-30 - 2150) * k ** 1.25 : -30 + 46 * Math.exp(-after / 7) * Math.abs(Math.sin(after * 0.34)), lit = io(f, land, land + 10), show = (b: number) => io(f, at(b), at(b) + 14), jolt = shake(f, shut, 18) + shake(f, land, 13);
  return (
    <AbsoluteFill>
      {map && <Stage dy={jolt}>
        <group position={[0, -up, 0]}>
          <mesh geometry={geo} castShadow receiveShadow><Gloss map={map} bump={bump} edge={`#${new THREE.Color("#0E1C9A").lerp(new THREE.Color(AMBER), lit).getHexString()}`} glow={lit} /></mesh>
          <mesh position={[HOLE.x - 960, 540 - HOLE.y, -188]}><circleGeometry args={[HOLE.r + 30, 90]} /><meshBasicMaterial color={new THREE.Color("#070B33").lerp(new THREE.Color(AMBER), lit)} /></mesh>
        </group>
        {f > land - 26 && <Mark x={HOLE.x} y={HOLE.y} z={z} size={HOLE.r - 8} tilt={[(1 - k) * 0.9, (1 - k) * -1.6]} />}
      </Stage>}
      <div style={{ position: "absolute", left: 120, top: 262, fontFamily: LIGHT, fontWeight: 600, fontSize: 64, letterSpacing: "-0.03em", color: AMBER, transform: `translateY(${up + jolt}px)` }}>Lumeo</div>
      <div style={{ position: "absolute", left: 120, top: 560, opacity: show(45.5), transform: `translateY(${24 * (1 - show(45.5)) + jolt}px)`, background: INK, color: WHITE, fontFamily: LIGHT, fontWeight: 600, fontSize: 52, letterSpacing: "-0.02em", padding: "20px 40px 24px", borderRadius: 60 }}>lumeo.technology/play</div>
      <div style={{ position: "absolute", left: 120, top: 706, opacity: show(46), transform: `translateY(${24 * (1 - show(46)) + jolt}px)`, background: WHITE, color: INK, fontFamily: MONO, fontWeight: 500, fontSize: 25, padding: "14px 26px", borderRadius: 40 }}>CA {CA}</div>
    </AbsoluteFill>
  );
};

/** A line over the game, on a block of the wall's own color. */
const Say: React.FC<{ from: number; to: number; dark?: boolean; x?: string; children: React.ReactNode }> = ({ from, to, dark, x = "50%", children }) => {
  const f = useCurrentFrame(), a = io(f, at(from), at(from) + 10), b = Math.min(1, Math.max(0, (f - at(to)) / 6));
  return f < at(from) || b >= 1 ? null : <div style={{ position: "absolute", left: x, top: 34, transform: `translate(-50%, ${(1 - a) * -170 - b * b * 170}px)`, background: dark ? AMBER : COBALT, color: dark ? INK : WHITE, fontFamily: LIGHT, fontWeight: 600, fontSize: 50, lineHeight: 1.08, letterSpacing: "-0.03em", padding: "18px 32px 22px", borderRadius: 20, whiteSpace: "pre" }}>{children}</div>;
};
/** A take from `from` to `to` beats, with its frame `mark` on beat `on`. */
const Take: React.FC<{ name: string; from: number; to: number; mark: number; on: number; style?: React.CSSProperties }> = ({ name, from, to, mark, on, style }) => <Sequence from={at(from)} durationInFrames={at(to) - at(from)}><OffthreadVideo muted src={staticFile(`brand-game/${name}.mp4`)} trimBefore={mark - (at(on) - at(from))} style={{ width: 1920, height: 1080, ...style }} /></Sequence>;
export const BrandGameFilm: React.FC = () => {
  const f = useCurrentFrame(), x = Math.min(1, Math.max(0, (f - at(40.7)) / (at(41.9) - at(40.7)))), near = x * x * (3 - 2 * x);
  return (
  <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
    <Take name="lumeo" from={7} to={19.3} mark={takes.lumeo.hits[0].frame} on={8} />
    <Take name="signal" from={21} to={27.35} mark={takes.signal.hits[0].frame} on={22} />
    {(["neon", "midnight", "forest"] as const).map((k, i) => <Take key={k} name={`burst-${k}`} from={27.35 + i} to={i < 2 ? 28.35 + i : 30.65} mark={takes[`burst-${k}`].hits[0].frame} on={28 + i} />)}
    <Take name="end" from={37} to={40.5} mark={takes.end.end} on={37} />
    <AbsoluteFill style={{ transform: `scale(${1 + 0.75 * near})`, transformOrigin: "100% 108%" }}><Take name="copy" from={40.5} to={44.1} mark={takes.copy.click} on={42} style={{ height: 1290, top: -60, position: "absolute" }} /></AbsoluteFill>
    <Say from={8.4} to={12.9}>Tap when your logo fits the opening.</Say>
    <Say from={13.6} to={16.7} dark>A miss ends the streak.</Say>
    <Say from={17.1} to={19}>A perfect fit counts double.</Say>
    <Say from={22.2} to={27} dark>The logo cuts the walls, the colors paint the scene.</Say>
    <Say from={38} to={40.3}>The end screen carries your message and link.</Say>
    <Say from={40.9} to={43.4} x="25%">Copy one link and post it.</Say>
    <Sequence durationInFrames={at(7) + 56}><Opening /></Sequence>
    <Sequence from={at(18.75)} durationInFrames={at(21) + 56 - at(18.75)}><Doors /></Sequence>
    <Sequence from={at(30.35)} durationInFrames={at(37) + 56 - at(30.35)}><Phone /></Sequence>
    <Sequence from={at(43.6)}><End /></Sequence>
    <Audio src={staticFile("audio/lumeo-brand-game.wav")} />
  </AbsoluteFill>
  );
};
