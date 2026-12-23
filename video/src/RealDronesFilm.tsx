import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Ground, lift, Layer, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Film 36, /drones, from the live site: lumeo.technology/drones recorded with a made-up kit (Halvo: an H whose crossbar
 * climbs, coral and teal), and the page's own 1920x1080 export of the show (800 drones, words HALVO). 25 s at 30 fps.
 * Its look is "flight plan": a cool off-white ground with a fine dot grid and dashed flight arcs in ink, lit from the
 * upper left; the recording and the export sit in a glossy black display with a bright top edge and layered navy
 * shadows; a chapter rail (01 trace, 02 fill, 03 words, 04 land) runs with the export so each claim is seen happening.
 * Every cut is a line of drone lights sweeping across the frame with the next shot behind it. The coin is the only 3D.
 * No CA, prices or charts.
 */
export const DRONES_FRAMES = 750;
export const CUTS = [0, 100, 280, 640];
const INK = "#10141B", SOFT = "rgba(16,20,27,.58)", TINT = "rgba(24,36,64,.22)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const after = (f: number, at: number, k = 170, d = 13) => (f < at ? 0 : pop(f, at, 30, k, d));
export const HEAD: [string, string] = ["Logos get scrolled past.", "A sky full of one doesn't."];
// the export plays from 0.6 s at 2x: export time t is shot frame (t - 0.6) * 15
const EXP_FROM = 0.6, EXP_RATE = 2;
const atExport = (t: number) => Math.round((t - EXP_FROM) * (30 / EXP_RATE));
// the show's clock (src/components/drones/stage.ts T): lift 1.2, logo filled by about 6, words formed from 11.5 to 14.4, down at 19.5
export const CHAPTERS = [
  { n: "01", name: "Trace", line: "The outline lifts off first", at: atExport(1.2) },
  { n: "02", name: "Fill", line: "The inside, in the kit's color", at: atExport(5.6) },
  { n: "03", name: "Words", line: "The same drones spell HALVO", at: atExport(12.3) },
  { n: "04", name: "Land", line: "Every drone back on the barge", at: atExport(19.6) },
];

const CAMERA = { fov: (2 * Math.atan(540 / 2600) * 180) / Math.PI, position: [0, 0, 2600] as [number, number, number], near: 10, far: 14000 };
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.6} /><directionalLight position={[-1200, 1400, 1500]} intensity={1.9} color="#FFFFFF" /><directionalLight position={[1400, -500, 900]} intensity={0.55} color="#CFE0FF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

/** The flight plan: off-white, a dot grid fading with the light, and dashed arcs from a launch point, drawn in. */
const Plan: React.FC<{ at?: string; f?: number; children?: React.ReactNode }> = ({ at = "30% 26%", f = 0, children }) => (
  <Ground base="#E6EAEF" light="#FBFCFD" edge="#C4CBD4" at={at} grain={0.05} vignette={0.16}
    pattern="radial-gradient(circle, rgba(16,24,40,.2) 1.3px, transparent 1.8px)" patternSize="30px 30px">
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      {[0, 1, 2, 3].map((k) => {
        const d = `M ${-80 + k * 30} ${1020 - k * 12} C ${420 + k * 90} ${560 - k * 150}, ${1150 + k * 60} ${420 - k * 110}, ${2000} ${330 + k * 120}`;
        return <path key={k} d={d} fill="none" stroke="rgba(16,24,40,.22)" strokeWidth={1.6} strokeDasharray="2 10" strokeLinecap="round" pathLength={1000} strokeDashoffset={-f * (0.6 + k * 0.2)} />;
      })}
      <g transform="translate(120 990)" opacity={0.55}><circle r={7} fill="none" stroke={INK} strokeWidth={1.6} /><path d="M-14 0H14M0 -14V14" stroke={INK} strokeWidth={1.2} /></g>
    </svg>
    {children}
  </Ground>
);
const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 20, color = SOFT }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color }}>{children}</span>
);
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; size?: number; from?: number; left?: number; top?: number }> = ({ f, kicker, lines, size = 60, from = 8, left = 96, top = 60 }) => {
  const w = (k: number) => io(f, from + k * 5, from + 16 + k * 5);
  return (
    <div style={{ position: "absolute", left, top }}>
      <div style={{ opacity: w(0) }}><Mono size={21} color={C.ember}>{kicker}</Mono></div>
      <div style={{ marginTop: 10, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: INK }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 6 }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};
const Big: React.FC<{ f: number; lines: [string, string]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 8 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 18)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);

/** A glossy black display: a thick bezel with a bright top edge, a fine rim, a sheen, navy layered shadows and a floor reflection. */
const Display: React.FC<{ w: number; sheen?: number; children: React.ReactNode; mirror?: React.ReactNode }> = ({ w, sheen = -1, children, mirror }) => {
  const b = Math.round(w * 0.012), h = (w * 9) / 16;
  return (
    <div style={{ position: "relative", width: w + 2 * b, height: h + 2 * b }}>
      {mirror && <div style={{ position: "absolute", left: b, top: h + 2 * b + 8, width: w, height: h, transform: "scaleY(-1)", opacity: 0.12, overflow: "hidden", borderRadius: 10, WebkitMaskImage: "linear-gradient(0deg, #000, transparent 26%)", maskImage: "linear-gradient(0deg, #000, transparent 26%)" }}>{mirror}</div>}
      <div style={{ position: "absolute", inset: 0, borderRadius: b * 1.9, background: "linear-gradient(175deg, #2C3038 0%, #121419 40%, #07080A 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.42), inset 0 0 0 1px rgba(255,255,255,.08), inset 0 -2px 0 rgba(0,0,0,.6), ${lift(TINT, w / 800)}` }} />
      <div style={{ position: "absolute", left: b, top: b, width: w, height: h, borderRadius: b * 0.8, overflow: "hidden", background: "#05070C", boxShadow: "0 0 0 1px rgba(0,0,0,.8)" }}>
        {children}
        <TopLight strength={0.07} />
        {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.1} width={16} />}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(255,255,255,.07) 0%, transparent 28%)" }} />
      </div>
    </div>
  );
};
const Video: React.FC<{ src: string; from?: number; rate?: number }> = ({ src, from = 0, rate = 1 }) => (
  <OffthreadVideo src={staticFile(`real/${src}`)} trimBefore={Math.round(from * 30)} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
);
const card: React.CSSProperties = { background: "linear-gradient(170deg, #FFFFFF, #F1F3F6)", boxShadow: `inset 0 1.5px 0 #fff, inset 0 0 0 1px rgba(16,24,40,.07), ${lift(TINT, 0.5)}` };
const Chip: React.FC<{ children: React.ReactNode; on?: number }> = ({ children, on = 1 }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "14px 22px", borderRadius: 999, ...card, fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: INK, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 24}px) scale(${0.92 + 0.08 * on})`, transformOrigin: "left center", whiteSpace: "nowrap" }}>{children}</div>
);

/* ---------------- 1. the problem ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110);
  return (
    <Plan f={f} at="74% 30%">
      <Push p={p} to={1.06} at="74% 30%">
        <CoinShadow x={1480} y={300} size={260} color="rgba(24,36,64,.34)" />
        <Coin x={1480} y={300} size={260} turn={[0.22 + Math.sin(f / 26) * 0.05, -0.8 + f * 0.013]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 560, opacity: io(f, 2, 12) }}><Mono size={24} color={C.ember}>Lumeo · drone show · live on lumeo.technology</Mono></div>
      <div style={{ position: "absolute", left: 96, top: 606 }}><Big f={f} lines={HEAD} size={104} from={4} /></div>
    </Plan>
  );
};

/* ---------------- 2. the maker, recorded live ---------------- */
const SCREEN = { x: 96, y: 262, w: 1300 };
const Maker: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 180), on = after(f, 0, 120, 15);
  return (
    <Plan f={f + 100} at="40% 40%">
      <Push p={p} to={1.05} at="40% 60%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: SCREEN.x, top: SCREEN.y, transform: `translateY(${(1 - on) * 60}px) scale(${0.96 + 0.04 * on})`, transformOrigin: "40% 60%" }}>
            <Display w={SCREEN.w} sheen={lin(f, 16, 52)}><Video src="drones-make.mp4" from={0.8} /></Display>
          </div>
        </Layer>
        <Layer p={p} depth={0.6} dx={30}>
          <div style={{ position: "absolute", left: 1470, top: 360, display: "flex", flexDirection: "column", gap: 18, alignItems: "flex-start" }}>
            <Mono size={18}>Your show</Mono>
            <Chip on={after(f, 40)}>Kit · Halvo</Chip>
            <Chip on={after(f, 62)}>Words · HALVO</Chip>
            <Chip on={after(f, 118)}>Drones · 800</Chip>
            <Chip on={after(f, 140)}>25 s over a city</Chip>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Live on lumeo.technology/drones" lines={["Type your words,", "pick how many drones."]} size={52} />
    </Plan>
  );
};

/* ---------------- 3. the show the page saved, chapter by chapter ---------------- */
const Show: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 360), on = after(f, 0, 120, 15);
  const now = CHAPTERS.reduce((k, c, i) => (f >= c.at ? i : k), 0);
  return (
    <Plan f={f + 280} at="40% 40%">
      <Push p={p} to={1.05} at="40% 58%">
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: SCREEN.x, top: SCREEN.y, transform: `translateY(${(1 - on) * 60}px) scale(${0.96 + 0.04 * on})`, transformOrigin: "40% 60%" }}>
            <Display w={SCREEN.w} sheen={lin(f, 330, 360)}><Video src="drones-export.mp4" from={EXP_FROM} rate={EXP_RATE} /></Display>
            <div style={{ position: "absolute", right: 34, top: 30, padding: "10px 18px", borderRadius: 999, background: "rgba(8,10,16,.62)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.1)", fontFamily: MONO, fontWeight: 500, fontSize: 18, letterSpacing: "0.06em", color: "rgba(255,255,255,.85)", opacity: io(f, 20, 34) }}>halvo-drone-show.mp4 · 1920×1080 · 2× speed</div>
          </div>
        </Layer>
        <Layer p={p} depth={0.6} dx={30}>
          <div style={{ position: "absolute", left: 1470, top: 250, width: 380 }}>
            <Mono size={18}>The saved video</Mono>
            <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 14 }}>
              {CHAPTERS.map((c, i) => {
                const act = i === now, done = i < now, k = after(f, 10 + i * 6, 170, 14), hit = act ? after(f, c.at, 240, 13) : 0;
                const span = (CHAPTERS[i + 1]?.at ?? 360) - c.at, prog = act ? lin(f, c.at, c.at + span) : done ? 1 : 0;
                return (
                  <div key={c.n} style={{ position: "relative", padding: "18px 22px", borderRadius: 22, ...card, opacity: Math.min(1, k * 2) * (act ? 1 : 0.62), transform: `translateX(${(1 - k) * 40 - hit * 0}px) scale(${act ? 1 + 0.03 * hit : 0.97})`, transformOrigin: "left center", overflow: "hidden" }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                      <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, color: act || done ? C.ember : SOFT }}>{c.n}</span>
                      <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, letterSpacing: "-0.03em", color: INK }}>{c.name}</span>
                      {done && <svg width={24} height={24} viewBox="0 0 24 24" style={{ marginLeft: "auto" }}><circle cx={12} cy={12} r={11} fill={INK} /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" /></svg>}
                    </div>
                    <div style={{ marginTop: 4, fontFamily: TEXT, fontWeight: 500, fontSize: 20, color: SOFT }}>{c.line}</div>
                    <div style={{ position: "absolute", left: 0, bottom: 0, height: 4, width: `${prog * 100}%`, background: SUNSET }} />
                  </div>
                );
              })}
            </div>
          </div>
        </Layer>
      </Push>
      <Head f={f} kicker="Saved from the page, as it came out" lines={["A 1080p video,", "ready to post."]} size={52} />
    </Plan>
  );
};

/* ---------------- 4. the end card ---------------- */
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 110), w = (k: number) => after(f, 12 + k * 6), on = after(f, 4, 120, 15);
  return (
    <Plan f={f + 640} at="70% 40%">
      <Push p={p} to={1.04} at="70% 46%">
        <Layer p={p} depth={0.6}>
          <div style={{ position: "absolute", left: 1000, top: 400, opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 50}px)` }}>
            <Display w={820}><Video src="drones-export.mp4" from={14.6} /></Display>
          </div>
        </Layer>
        <CoinShadow x={1690} y={215} size={150} color="rgba(24,36,64,.34)" />
        <Coin x={1690} y={215} size={150} turn={[0.18 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 200, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: INK, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: SOFT }}>/ drones</span></div>
      <div style={{ position: "absolute", left: 96, top: 280 }}><Big f={f} lines={["Your logo,", "in the night sky."]} size={112} from={6} /></div>
      <div style={{ position: "absolute", left: 104, top: 600, opacity: Math.min(1, w(2)), transform: `translateY(${(1 - w(2)) * 24}px) scale(${0.96 + 0.04 * w(2)})`, transformOrigin: "left center", background: "linear-gradient(180deg, #1D222B, #0B0D11)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.3), ${lift(TINT, 0.6)}`, color: "#FFFFFF", fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, letterSpacing: "-0.02em", padding: "22px 46px 26px", borderRadius: 999 }}>lumeo.technology/drones</div>
    </Plan>
  );
};

/** The cut: a column of drone lights sweeps left to right, with the next shot behind it and short trails. */
const SWEEP = 16;
const Sweep: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = lin(f, 0, SWEEP), k = first ? 1 : t * t * (3 - 2 * t), x = -120 + k * 2160;
  return (
    <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `polygon(0 0, ${x}px 0, ${x - 90}px 100%, 0 100%)` }}>
      {children}
      {k < 1 && Array.from({ length: 11 }, (_, i) => {
        const y = 20 + i * 104, dx = x - (y / 1080) * 90;
        return (
          <div key={i} style={{ position: "absolute", left: dx - 180, top: y - 6, width: 192, height: 12 }}>
            <div style={{ position: "absolute", left: 0, top: 5, width: 180, height: 2, background: `linear-gradient(90deg, transparent, ${i % 2 ? "#3FE0D0" : "#FF6A4A"})`, opacity: 0.8 }} />
            <div style={{ position: "absolute", right: 0, top: 0, width: 12, height: 12, borderRadius: 99, background: "#FFFFFF", boxShadow: `0 0 0 3px ${i % 2 ? "#3FE0D0" : "#FF6A4A"}, 0 0 14px 3px rgba(255,255,255,.8)` }} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Maker key="m" />, <Show key="s" />, <End key="e" />];
export const RealDronesFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#C4CBD4", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (CUTS[i + 1] ?? DRONES_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? SWEEP : 0);
      return <Sequence key={i} from={CUTS[i]} durationInFrames={len}><Sweep first={i === 0}>{shot}</Sweep></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-drones.wav")} />
  </AbsoluteFill>
);
