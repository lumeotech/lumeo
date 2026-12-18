import React from "react";
import { AbsoluteFill, Audio, Img, interpolateColors, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { C, io, MONO } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { Mat } from "./BrandAd";
import { CA } from "./Demo";
import { ALL, Grid, INK, PAPER, Type } from "./HolderFilm";
import { Coin3D, Env, R } from "./Logo3D";
import { LIGHT } from "./StyleStudy";

/**
 * Build recap, 8 to 14 December 2026: one word per feature, each on its own flat color, and real posts doing the talking.
 * Every post is an export of the live Studio (scripts/record-week-recap.mjs, record-scenes.mjs,
 * record-self-reported.mjs). The scenes are GPU node renders, receipts in brand/x/scenes/post.md. The commit count is
 * GitHub's for main since 8 December, merges left out (269 late on the 14th, so "260+" stays true). 120 BPM: a beat is 30 frames, every cut is on one.
 */
export const WEEK_FRAMES = 1380;
const SAME = 105, COUNT = 210, SCENES = 330, LOGOS = 510, LANGS = 660, PROOF = 810, RING = 990, END = 1170;

export const sp = (f: number, at: number, damping = 15, stiffness = 120) => spring({ frame: f - at, fps: 60, config: { damping, stiffness } });
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const pow = (f: number, a: number, b: number, k = 3) => Math.min(1, Math.max(0, (f - a) / (b - a))) ** k;
const sunset = (t: number) => interpolateColors(t, [0, 0.34, 0.68, 1], [C.amber, C.ember, C.rose, C.violet]);
export const full: React.CSSProperties = { position: "absolute", inset: 0 };

/** A word whose letters drop in one after the other. */
export const Word: React.FC<{ f: number; at: number; text: string; size: number; color?: string; up?: boolean; step?: number }> = ({ f, at, text, size, color, up, step = 2 }) => (
  <span style={{ display: "block", fontFamily: LIGHT, fontWeight: 600, fontSize: size, lineHeight: 1.1, letterSpacing: "-0.055em", whiteSpace: "pre" }}>
    {[...text].map((c, i) => {
      const t = sp(f, at + i * step, 13, 150), s = up ? 1 : -1;
      return <span key={i} style={{ display: "inline-block", whiteSpace: "pre", color: color ?? sunset(i / Math.max(1, text.length - 1)), opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * size * 0.8 * s}px) rotate(${(1 - t) * 16 * s}deg)` }}>{c}</span>;
    })}
  </span>
);
export const Title: React.FC<{ f: number; at: number; text: string; size?: number; color?: string; top?: number; out?: number }> = ({ f, at, text, size = 230, color, top = 52, out = 0 }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center", transform: `translateY(${-out * 420}px)` }}><Word f={f} at={at} text={text} size={size} color={color} /></div>
);
export const Note: React.FC<{ f: number; at: number; color: string; top: number; out?: number; children: React.ReactNode }> = ({ f, at, color, top, out = 0, children }) => {
  const t = sp(f, at, 18);
  return <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", fontFamily: LIGHT, fontWeight: 500, fontSize: 50, letterSpacing: "-0.03em", color, opacity: Math.min(1, t) * (1 - out), transform: `translateY(${(1 - t) * 40 - out * 420}px)` }}>{children}</div>;
};

/** Lumeo's mark opens over the frame: its disc and twelve rays in the next scene's color, full at `at`. */
export const Burst: React.FC<{ f: number; at: number; color: string; x?: number; y?: number }> = ({ f, at, color, x = 960, y = 540 }) => {
  const t = pow(f, at - 22, at, 2.6);
  if (t <= 0 || f >= at) return null;
  const far = Math.hypot(Math.max(x, 1920 - x), Math.max(y, 1080 - y)), r = far * 1.04 * t;
  return (
    <svg width={1920} height={1080} style={full}>
      <g transform={`translate(${x} ${y}) rotate(${(1 - t) * -50})`}>
        <circle r={r} fill={color} />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x={r * 0.9} y={-r * 0.11} width={r * 0.55} height={r * 0.22} rx={r * 0.11} fill={color} transform={`rotate(${i * 30})`} />)}
      </g>
    </svg>
  );
};

/** Big squares of the next scene's color drop in column by column, full at `at`. */
export const Blocks: React.FC<{ f: number; at: number; color: string }> = ({ f, at, color }) => f < at - 22 || f >= at ? null : (
  <svg width={1920} height={1080} style={full}>
    {Array.from({ length: 40 }, (_, i) => {
      const c = i % 8, y = Math.floor(i / 8), t = pow(f, at - 22 + ((c * 5 + y * 3) % 8) * 1.6, at - 9 + ((c * 5 + y * 3) % 8) * 1.1, 2), w = 242 * t;
      return <rect key={i} x={c * 240 + 120 - w / 2} y={y * 216 + 108 - w / 2} width={w} height={w} fill={color} />;
    })}
  </svg>
);

export const Coin: React.FC<{ x: number; y: number; r: number; turn: number; tilt?: number; shadow?: string }> = ({ x, y, r, turn, tilt = 0.12, shadow = "0 46px 44px rgba(0,0,0,.5)" }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ ...full, filter: `drop-shadow(${shadow})` }}>
    <Env /><ambientLight intensity={0.25} /><directionalLight position={[-5, 7, 9]} intensity={1.5} color="#FFFFFF" />
    <group position={[x - 960, 540 - y, 0]} scale={Math.max(0.01, r) / R} rotation={[tilt, turn, 0]}><Coin3D /></group>
  </ThreeCanvas>
);

/* ---------- the posts ---------- */

type Post = [file: string, w: number, h: number];
const W = "week-recap/", sq = (id: string): Post => [`${W}${id}-sq.jpg`, 230, 230], st = (id: string): Post => [`${W}${id}-st.jpg`, 180, 320], wide = (id: string): Post => [`${W}${id}.jpg`, 344, 194], lang = (id: string): Post => [`self-reported/${id}.jpg`, 180, 320];
/** In ring order, so neighbours never share a kit or a shape. */
const INNER = [sq("lumeo"), st("lime"), sq("candy"), st("neon"), sq("ocean"), st("sunset"), sq("paper"), st("forest"), sq("mono")];
const OUTER = [wide("scene-wave"), sq("midnight"), lang("es"), wide("scene-canyon"), st("signal"), wide("cast-lime"), lang("ja"), wide("scene-stairs"), wide("cast-neon"), lang("ko"), wide("scene-peaks"), wide("cast-signal"), lang("de"), wide("scene-dunes")];
const POSTS = [...INNER, ...OUTER];
/** Where post i stands on the two ellipses; `k` pulls them in. */
const orbit = (i: number, turn: number, k = 1) => {
  const inner = i < INNER.length, n = inner ? INNER.length : OUTER.length, a = ((inner ? i : i - INNER.length) / n) * Math.PI * 2 + (inner ? turn : -turn * 0.6 + 0.2);
  return { x: 960 + Math.cos(a) * (inner ? 560 : 900) * k, y: 540 + Math.sin(a) * (inner ? 335 : 560) * k, tilt: Math.cos(a) * 9 };
};
export const ROUND = 20, LIFT = "0 24px 50px -14px rgba(0,0,0,.55)";
export const Pic: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...style }} />;

/* ---------- scenes ---------- */

/** A post anyone could have made: a dot, two lines, a button. */
const Plain: React.FC = () => (
  <div style={{ ...full, background: "#4A443F", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "13%", boxSizing: "border-box" }}>
    <div style={{ width: "24%", aspectRatio: "1", borderRadius: 999, background: "#7D746C" }} />
    <div><div style={{ height: 28, width: "88%", borderRadius: 6, background: "#A39A91", marginBottom: 12 }} /><div style={{ height: 28, width: "58%", borderRadius: 6, background: "#7D746C" }} /></div>
  </div>
);

/** The coin states the problem over a row of posts that are all the same; then each one turns over into its own brand. */
const Problem: React.FC<{ f: number }> = ({ f }) => {
  const go = sp(f, SAME, 17, 90), rush = pow(f, COUNT - 40, COUNT, 3), out = io(f, SAME - 6, SAME + 16), turn = f / 420 + rush * 0.5;
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <div style={{ ...full, opacity: 0.9, transform: "scaleX(-1)" }}><Mat i={0} t={4 + f / 60} calm={1190} /></div>
      <div style={{ ...full, background: C.ink, opacity: go }} />
      <Coin x={mix(400, 960, go)} y={540} r={mix(330 * (1.22 - 0.22 * sp(f, 0, 16, 70)), 168, go) * (1 + rush * 1.2)} turn={mix(-2.4, -0.5, sp(f, 0, 16, 60)) + f / 260 + go * Math.PI * 2} />
      <div style={{ position: "absolute", left: 800, top: 132, opacity: 1 - out, transform: `translateY(${-out * 160}px)` }}>
        <Type size={138} color={C.cream}>Every crypto post</Type>
        <Type size={138} sun={ALL}>looks the same.</Type>
      </div>
      {POSTS.map(([src, w, h], i) => {
        const t = sp(f, SAME + (i % 9) * 2.5, 16, 100), o = orbit(i, turn, 1 + rush * 2.2), flip = Math.min(1, Math.max(0, t)) * 180;
        const cw = mix(310, w, t), ch = mix(310, h, t), x = mix(1010 + i * 340 - f * 0.9, o.x, t), y = mix(715, o.y, t);
        return (
          <div key={src} style={{ position: "absolute", left: x - cw / 2, top: y - ch / 2, width: cw, height: ch, perspective: 1100 }}>
            <div style={{ ...full, borderRadius: ROUND, overflow: "hidden", boxShadow: LIFT, transform: `rotate(${o.tilt * t}deg) rotateY(${flip > 90 ? flip - 180 : flip}deg) scale(${1 + rush * 0.8})` }}>
              {flip > 90 ? <Pic src={src} /> : <Plain />}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const COMMITS = 260;
const Count: React.FC<{ f: number }> = ({ f }) => {
  const n = Math.round(COMMITS * io(f, 2, 52));
  return (
    <AbsoluteFill style={{ background: C.ember, transform: "none" }}>
      <div style={{ ...full, transform: `scale(${1 + f * 0.0005})` }}>
        <div style={{ position: "absolute", left: 130, top: 104, fontFamily: MONO, fontWeight: 600, fontSize: 40, color: INK, opacity: io(f, 4, 18) }}>Lumeo build recap, Dec 8 to 14</div>
        <div style={{ position: "absolute", left: 116, top: 310, display: "flex", fontVariantNumeric: "tabular-nums" }}><Word f={f} at={0} text={`${n}${n === COMMITS ? "+" : ""} commits.`} size={248} color={INK} /></div>
        <div style={{ position: "absolute", left: 116, top: 595 }}><Word f={f} at={18} text="One week." size={248} color="#FFF8EC" up /></div>
      </div>
    </AbsoluteFill>
  );
};

/** Six GPU node renders as Studio sets them behind a coin: a fan, then the wall it belongs to, then into one coin. */
const FAN = ["peaks", "canyon", "agate", "wave", "stairs", "dunes"], FW = 350, FH = 540;
const ROWS: [number, string[]][] = [
  [-560, ["week-recap/cast-lime.jpg", "week-recap/scene-dunes.jpg", "week-recap/cast-signal.jpg", "week-recap/scene-stairs.jpg", "week-recap/cast-neon.jpg"]],
  [560, ["week-recap/scene-canyon.jpg", "week-recap/cast-paper.jpg", "week-recap/scene-wave.jpg", "week-recap/cast-forest.jpg", "week-recap/scene-agate.jpg"]],
];
const Scenes: React.FC<{ f: number }> = ({ f }) => {
  const wall = sp(f, 92, 18, 80), dive = pow(f, 142, 180, 2.6), out = io(f, 88, 108);
  return (
    <AbsoluteFill>
      <Grid />
      <div style={{ ...full, transformOrigin: "50% 50%", transform: `scale(${mix(1, 0.86, wall) * (1 + dive * 2.6)}) rotate(${-7 * wall * (1 - dive)}deg)` }}>
        {ROWS.map(([y, row], r) => row.map((src, i) => (
          <div key={src} style={{ position: "absolute", left: 960 + (i - 2) * 590 - 280 + (r ? -1 : 1) * (f - 100) * 0.7, top: 540 + mix(y * 2.4, y, wall) - 157, width: 560, height: 315, borderRadius: 24, overflow: "hidden", boxShadow: LIFT }}><Pic src={src} /></div>
        )))}
        {[[-4, "ocean-sq"], [3, "candy-sq"]].map(([at, id]) => (
          <div key={id} style={{ position: "absolute", left: 960 + Number(at) * 384 - FW / 2, top: 540 + mix(1400, 0, wall) - FH / 2, width: FW, height: FH, borderRadius: 28, overflow: "hidden", boxShadow: LIFT }}><Pic src={`${W}${id}.jpg`} /></div>
        ))}
        {FAN.map((id, i) => {
          const k = i - 2.5, open = sp(f, 10 + Math.abs(k) * 3, 14, 90), a = k * 11 * open * (1 - wall);
          const x = mix(960, 960 + (i - 3) * 384, wall), y = mix(mix(1500, 780 + Math.abs(k) * 8, sp(f, 4, 15, 90)), 540, wall);
          return (
            <div key={id} style={{ position: "absolute", left: x - FW / 2, top: y - FH / 2, width: FW, height: FH, borderRadius: 28, overflow: "hidden", boxShadow: LIFT, transformOrigin: `50% ${mix(1500, 270, wall)}px`, transform: `rotate(${a}deg)`, zIndex: 10 - Math.round(Math.abs(i - 3)) }}>
              <OffthreadVideo src={staticFile(`scenes/${id}.mp4`)} muted trimBefore={80} style={{ position: "absolute", height: FH, width: (FH * 16) / 9, left: FW / 2 - 0.742 * ((FH * 16) / 9), top: 0 }} />
            </div>
          );
        })}
      </div>
      <Title f={f} at={4} text="scenes" color={INK} top={40} out={out} />
      <Note f={f} at={26} color={INK} top={300} out={out}>Rendered on GPU nodes. 3 free a day, each with a receipt.</Note>
    </AbsoluteFill>
  );
};

/** One object per look, as Studio's own video export turns it. */
const LOOKS: [string, string, number][] = [["chrome", "Chrome", 0.735], ["liquid", "Liquid", 0.738], ["satin", "Satin", 0.738], ["holo", "Holo", 0.735]];
const Logos: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: C.violet }}>
    <Title f={f} at={2} text="3D logos" color={C.cream} top={36} />
    {LOOKS.map(([id, name, cx], i) => {
      const t = sp(f, 6 + i * 6, 13, 85), leave = pow(f, 128 + i * 3, 150 + i * 3, 2), w = 412, h = 580, beat = sp(f, 62 + i * 15, 9, 200) - sp(f, 74 + i * 15, 14, 160);
      return (
        <div key={id} style={{ position: "absolute", left: 88 + i * 444, top: 344, width: w, transform: `translate(${(1 - t) * -520}px, ${(1 - t) * 900 + leave * (i % 2 ? 1000 : -1100)}px) rotate(${(1 - t) * 38}deg) translateY(${-beat * 34}px)` }}>
          <div style={{ position: "relative", height: h, borderRadius: 34, overflow: "hidden", boxShadow: "0 40px 70px -20px rgba(20,5,50,.65)" }}>
            <OffthreadVideo src={staticFile(`week-recap/look-${id}.mp4`)} muted trimBefore={10} style={{ position: "absolute", height: h, width: (h * 16) / 9, left: w / 2 - cx * ((h * 16) / 9), top: 0 }} />
          </div>
          <div style={{ marginTop: 18, textAlign: "center", fontFamily: LIGHT, fontWeight: 600, fontSize: 58, letterSpacing: "-0.04em", color: beat > 0.25 ? C.amber : C.cream }}>{name}</div>
        </div>
      );
    })}
  </AbsoluteFill>
);

/** The same card in six of the languages; the camera then runs along the one thing that is equal in all of them. */
const LANG = ["es", "ko", "ar", "ja", "hi", "de"];
const Languages: React.FC<{ f: number }> = ({ f }) => {
  const close = sp(f, 66, 20, 60), s = mix(1, 1.72, close), pan = io(f, 66, 170, 250, -250) * close;
  return (
    <AbsoluteFill style={{ background: C.amber }}>
      <div style={{ ...full, transformOrigin: "960px 590px", transform: `translate(${pan}px, ${close * 70}px) scale(${s})` }}>
        {LANG.map((l, i) => {
          const t = sp(f, -10 + i * 4, 15, 90);
          return <div key={l} style={{ position: "absolute", left: 30 + i * 312, top: 356, width: 300, height: 535, borderRadius: 24, overflow: "hidden", boxShadow: "0 30px 60px -18px rgba(80,40,0,.6)", transform: `translateY(${(1 - t) * (i % 2 ? -1100 : 900)}px)` }}><Pic src={`self-reported/${l}.jpg`} /></div>;
        })}
      </div>
      <div style={{ ...full, height: 318, background: C.amber }} />
      <Title f={f} at={2} text="14 languages" color={INK} size={210} top={46} out={io(f, 62, 78)} />
      <Title f={f} at={74} text="one number" color={INK} size={210} top={46} />
    </AbsoluteFill>
  );
};

/** A typed figure says so on the card; a figure read from the chain brings a QR. Ends inside the QR. */
const Proof: React.FC<{ f: number }> = ({ f }) => {
  const a = sp(f, 4, 15, 80), b = sp(f, 34, 15, 80), dive = pow(f, 140, 180, 2.4), cw = 880, ch = cw * 0.5625, scan = io(f, 74, 112);
  const card = (src: string, left: number, t: number, from: number, label: string, at: number, children?: React.ReactNode) => (
    <div style={{ position: "absolute", left, top: 372, width: cw, perspective: 2200 }}>
      <div style={{ position: "relative", height: ch, transform: `translateX(${(1 - t) * from}px) rotateY(${mix(from > 0 ? -55 : 55, (from > 0 ? -7 : 7) * (1 - dive), t)}deg)` }}>
        <div style={{ ...full, borderRadius: 26, overflow: "hidden", boxShadow: "0 50px 90px -30px rgba(0,0,0,.9), 0 0 0 2px rgba(255,255,255,.08)" }}><Pic src={src} /></div>
        {children}
      </div>
      <div style={{ marginTop: 26, textAlign: "center", fontFamily: LIGHT, fontWeight: 500, fontSize: 58, letterSpacing: "-0.04em", color: C.cream, opacity: sp(f, at, 18) * (1 - io(f, 138, 150)) }}>{label}</div>
    </div>
  );
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Grid dark />
      <div style={{ ...full, transformOrigin: `${980 + cw * 0.853}px ${372 + ch * 0.768}px`, transform: `translate(${dive * (960 - 980 - cw * 0.853)}px, ${dive * (540 - 372 - ch * 0.768)}px) scale(${1 + f * 0.0004 + dive * 9})` }}>
        {card("self-reported/typed.jpg", 60, a, -1100, "Typed? It says so.", 18, <div style={{ position: "absolute", left: "7.2%", top: "81.2%", width: "19.2%", height: "8.2%", borderRadius: 99, boxShadow: `0 0 0 ${7 * sp(f, 26, 12, 160)}px ${C.amber}` }} />)}
        {card("self-reported/chain.jpg", 980, b, 1100, "Read onchain? Scan it.", 48, scan > 0 && scan < 1 && <div style={{ position: "absolute", left: "78.5%", width: "13.6%", top: `${65 + 23 * scan}%`, height: 6, borderRadius: 9, background: C.ember }} />)}
      </div>
      <Title f={f} at={2} text="proof" top={44} out={io(f, 138, 156)} />
    </AbsoluteFill>
  );
};

/** All of it around one line, then everything falls into the coin. */
const Ring: React.FC<{ f: number }> = ({ f }) => {
  const fall = pow(f, 112, 164, 2.2), gone = io(f, 104, 120);
  return (
    <AbsoluteFill style={{ background: C.rose }}>
      {POSTS.map(([src, w, h], i) => {
        const t = sp(f, -12 + ((i * 7) % 24) * 0.7, 16, 70), o = orbit(i, f / 300 + fall * 2.6, mix(1.9, 1.06, t) * (1 - fall * 0.98)), s = (1 - fall) ** 0.8 * 0.92;
        const inner = i < INNER.length;
        return !inner && s > 0.02 && <div key={src} style={{ position: "absolute", left: o.x - w / 2, top: o.y - h / 2, width: w, height: h, borderRadius: ROUND, overflow: "hidden", boxShadow: "0 24px 50px -14px rgba(60,0,35,.6)", transform: `rotate(${o.tilt + fall * 200}deg) scale(${s})` }}><Pic src={src} /></div>;
      })}
      {INNER.map(([src, w, h], i) => {
        // The second ring runs between the outer posts, close to the edge, so the middle stays free for the words.
        const a = ((i + 0.5) / INNER.length) * Math.PI * 2 + f / 300 + fall * 3.4, k = mix(2, 1, sp(f, -8 + i * 2, 16, 70)) * (1 - fall * 0.98), s = (1 - fall) ** 0.8 * 0.8;
        return s > 0.02 && <div key={src} style={{ position: "absolute", left: 960 + Math.cos(a) * 760 * k - w / 2, top: 540 + Math.sin(a) * 400 * k - h / 2, width: w, height: h, borderRadius: ROUND, overflow: "hidden", boxShadow: "0 24px 50px -14px rgba(60,0,35,.6)", transform: `rotate(${Math.cos(a) * 9 + fall * 240}deg) scale(${s})` }}><Pic src={src} /></div>;
      })}
      <div style={{ ...full, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: 1 - gone, transform: `scale(${1 - gone * 0.4})` }}>
        <Word f={f} at={10} text="One brand," size={170} color="#FFF8EC" />
        <Word f={f} at={24} text="every visual." size={170} color={INK} up />
      </div>
      <Burst f={f} at={END - RING} color={PAPER} />
      {f > 104 && <Coin x={960} y={540} r={210 * sp(f, 108, 13, 70)} turn={-0.5 + f / 10} shadow="0 40px 50px rgba(60,0,35,.5)" />}
    </AbsoluteFill>
  );
};

/** The coin becomes the first letter's neighbour: mark, name, address, contract. */
export const LOGO = 1.12, LX = 960 - (901 * LOGO) / 2 - 14, LY = 430;
const End: React.FC<{ f: number }> = ({ f }) => {
  const t = sp(f, 22, 17, 70), word = io(f, 36, 64);
  const rise = (at: number): React.CSSProperties => { const u = sp(f, at, 17); return { opacity: Math.min(1, u), transform: `translateY(${(1 - u) * 50}px)` }; };
  return (
    <AbsoluteFill>
      <Grid />
      <Img src={staticFile("series/lumeo-logo.svg")} style={{ position: "absolute", left: LX, top: LY - 160 * LOGO, width: 901 * LOGO, clipPath: `inset(0 ${(1 - word) * 69}% 0 31%)`, transform: `translateX(${(1 - word) * -60}px)` }} />
      <Coin x={mix(960, LX + 152 * LOGO, t)} y={mix(540, LY, t)} r={mix(210, 124, t)} turn={-0.28 + (1 - sp(f, 0, 18, 42)) * 11.5 + Math.sin(f / 50) * 0.12} shadow="0 30px 34px rgba(60,35,15,.35)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 664, display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
        <span style={{ ...rise(58), fontFamily: MONO, fontWeight: 600, fontSize: 54, color: C.cream, background: INK, borderRadius: 999, padding: "20px 48px" }}>lumeo.technology</span>
        <span style={{ ...rise(70), display: "inline-flex", alignItems: "center", gap: 18, padding: "10px 30px 10px 10px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 2px rgba(20,18,17,.12)" }}>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 25, color: INK, background: ALL, padding: "9px 18px", borderRadius: 999 }}>$LUMEO CA</span>
          <span style={{ fontFamily: MONO, fontSize: 32, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SOUNDS: Sound[] = [
  ["flip", SAME, 0.4], ["flip", SAME + 8, 0.3], ["flip", SAME + 16, 0.25], ["boom", COUNT, 0.35], ["lock", COUNT + 52, 0.4], ["flip", SCENES + 10, 0.35],
  ...[0, 1, 2, 3].map((i): Sound => ["click", LOGOS + 62 + i * 15, 0.45]), ["lock", LANGS + 74, 0.35], ["lock", PROOF + 26, 0.45], ["scan", PROOF + 74, 0.35], ["boom", END, 0.35],
  ...[COUNT, SCENES, LOGOS, LANGS, PROOF, RING, END].map((at): Sound => ["whoosh", at - 22, 0.28]),
];

export const WeekRecap: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      {f < COUNT && <Problem f={f} />}
      {f >= COUNT && f < SCENES && <Count f={f - COUNT} />}
      <Sequence from={SCENES} durationInFrames={LOGOS - SCENES} layout="none"><Scenes f={f - SCENES} /></Sequence>
      <Sequence from={LOGOS} durationInFrames={LANGS - LOGOS} layout="none"><Logos f={f - LOGOS} /></Sequence>
      {f >= LANGS && f < PROOF && <Languages f={f - LANGS} />}
      {f >= PROOF && f < RING && <Proof f={f - PROOF} />}
      {f >= RING && f < END && <Ring f={f - RING} />}
      {f >= END && <End f={f - END} />}
      <Burst f={f} at={COUNT} color={C.ember} />
      <Burst f={f} at={SCENES} color={PAPER} x={1210} y={798} />
      <Burst f={f} at={LOGOS} color={C.violet} />
      <Blocks f={f} at={LANGS} color={C.amber} />
      <Burst f={f} at={PROOF} color={C.ink} />
      <Blocks f={f} at={RING} color={C.rose} />
      <Audio src={staticFile("audio/lumeo-week-recap.wav")} volume={0.9} />
      {SOUNDS.map(([s, at, volume], i) => <Sequence key={i} from={at} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>)}
    </AbsoluteFill>
  );
};
