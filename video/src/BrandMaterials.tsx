import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * Brand materials as layers: 25 s, 16:9. Its own look, apart from the canvas video and the radar films: an ink-violet
 * ground, the coin centred over a centred headline and a row of the same gray stock card; chapters are the live /design
 * full-bleed (scripts/record-canvas-materials.mjs, clips in public/canvas-materials/, not committed) under a moving
 * camera, with a lower-third that carries the chapter and the live tiles; a diagonal slice with a sunset edge is the cut;
 * the end card sets the seven looks as a wall of tiles. The tiles are the live editor's own renders in the Lumeo kit.
 * Music: the every-channel film's track.
 */
const T = { open: 105, looks: 150, logo: 135, kit: 120, fix: 150, end: 105 };
export const BRAND_MATERIALS_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const SLICE = 16, GROUND = "#100D14";
const LOOKS = ["Silk", "Fluted glass", "Twist", "Orbit", "Pillars", "Tiles", "Pixels"], FINISH = ["Chrome", "Liquid", "Satin", "Holo"];
const tile = (n: string) => staticFile(`canvas-materials/stills/tile-${n.toLowerCase().replace(" ", "-")}.png`);
const rise = (f: number, d: number) => ({ opacity: io(f, d, d + 12), transform: `translateY(${(1 - io(f, d, d + 16)) * 24}px)` });

/** Frame 0 is the thumbnail: the coin, the problem and five copies of one gray stock card. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
      <Coin f={f} x={960} y={250} size={175} lean={-0.3} loses={false} glow="rgba(0,0,0,.7)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 440, textAlign: "center" }}>
        <Type size={112} color={C.cream}>Every post, the same</Type>
        <Type size={112} sun={ALL}>stock background.</Type>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 790, display: "flex", justifyContent: "center", gap: 28 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ width: 300, height: 170, borderRadius: 12, background: "linear-gradient(135deg,#2E2C33,#4A4850)", position: "relative", transform: `translateY(${Math.sin((f + i * 9) / 14) * 5}px)`, boxShadow: "0 20px 40px -20px rgba(0,0,0,.8)" }}>
            <span style={{ position: "absolute", left: 22, top: 26, width: 150, height: 16, borderRadius: 3, background: "rgba(255,255,255,.55)" }} />
            <span style={{ position: "absolute", left: 22, top: 54, width: 96, height: 10, borderRadius: 3, background: "rgba(255,255,255,.3)" }} />
            <span style={{ position: "absolute", left: 22, bottom: 18, fontFamily: MONO, fontSize: 18, color: "rgba(255,255,255,.55)" }}>stock-bg.jpg</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** The cut: a diagonal slice crosses left to right, a sunset edge on its line, the next scene behind it. */
const Slice: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), k = 560, x = io(f, 0, SLICE) * (1920 + k);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `polygon(0 0, ${x}px 0, ${x - k}px 1080px, 0 1080px)` }}>{children}</AbsoluteFill>
      {x < 1920 + k && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <defs><linearGradient id="slice" x1="0" y1="0" x2="1920" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor={C.amber} /><stop offset=".35" stopColor={C.ember} /><stop offset=".7" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} /></linearGradient></defs>
          <line x1={x} y1={0} x2={x - k} y2={1080} stroke="url(#slice)" strokeWidth={8} />
        </svg>
      )}
    </AbsoluteFill>
  );
};

type Clip = { file: string; from: number; rate: number; views: [at: number, zoom: number, ox: number, oy: number][] };
type Ch = { n: number; a: string; b: string; len: number; clip: Clip; side: React.ReactNode };
const Chapter: React.FC<Ch> = ({ n, a, b, len, clip, side }) => {
  const f = useCurrentFrame(), v = clip.views, at = v.map((x) => x[0]);
  const k = (i: 1 | 2 | 3) => (v.length < 2 ? v[0][i] : interpolate(f, at, v.map((x) => x[i]), { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const band = Math.min(1, pop(f, 6, 18));
  return (
    <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(`canvas-materials/${clip.file}.mp4`)} trimBefore={clip.from} trimAfter={clip.from + Math.ceil((len + SLICE) * clip.rate) + 2} playbackRate={clip.rate} muted
        style={{ width: 1920, height: 1080, transform: `scale(${k(1)})`, transformOrigin: `${k(2)}% ${k(3)}%` }} />
      <div style={{ position: "absolute", left: 60, right: 60, top: 806, height: 220, borderRadius: 22, background: "rgba(16,13,20,.95)", border: "1px solid rgba(255,255,255,.08)", boxShadow: "0 30px 60px -20px rgba(0,0,0,.8)", transform: `translateY(${(1 - band) * 260}px)`, display: "flex", alignItems: "center", padding: "0 44px", gap: 40 }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 96, lineHeight: 1, backgroundImage: ALL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{String(n).padStart(2, "0")}</span>
        <div style={{ flex: 1 }}>
          <div style={rise(f, 10)}><Type size={60} color={C.cream}>{a}</Type></div>
          <div style={rise(f, 15)}><Type size={60} sun={ALL}>{b}</Type></div>
        </div>
        <div style={rise(f, 20)}>{side}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Live tiles in a row; the one at `lit` (an index, or -1 for none) is ringed. */
const Tiles: React.FC<{ names: string[]; size: number; lit?: number }> = ({ names, size, lit = -1 }) => (
  <div style={{ display: "flex", gap: 10 }}>
    {names.map((n, i) => (
      <div key={n} style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
        <Img src={tile(n)} style={{ width: size, height: size, borderRadius: 10, boxShadow: i === lit ? `0 0 0 3px ${C.ember}` : "none" }} />
        <span style={{ fontFamily: MONO, fontSize: 15, color: i === lit ? C.cream : C.muted, whiteSpace: "nowrap" }}>{n}</span>
      </div>
    ))}
  </div>
);
const Pills: React.FC<{ items: [string, string][] }> = ({ items }) => (
  <div style={{ display: "flex", gap: 12 }}>
    {items.map(([t, c]) => <span key={t} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 22px", borderRadius: 12, background: "rgba(255,255,255,.07)", fontFamily: LIGHT, fontWeight: 600, fontSize: 28, color: C.cream, whiteSpace: "nowrap" }}><span style={{ width: 16, height: 16, background: c }} />{t}</span>)}
  </div>
);

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 4, 20));
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <div style={{ position: "absolute", left: 110, top: 250, display: "flex", flexDirection: "column", gap: 36 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 140, letterSpacing: "-0.06em", color: C.cream, lineHeight: 1, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
          lumeo<span style={{ fontFamily: MONO, fontSize: 78, letterSpacing: "0", color: C.ember }}>/ design</span>
        </div>
        <div style={rise(f, 10)}><Type size={58} color={C.cream}>Your kit, <span style={{ backgroundImage: ALL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>drawn as layers.</span></Type></div>
        <div style={{ display: "flex", alignSelf: "flex-start", ...rise(f, 18) }}>
          <span style={{ padding: "18px 40px", borderRadius: 99, background: "#1E1A22", border: "2px solid rgba(255,107,53,.6)", color: C.cream, fontFamily: MONO, fontSize: 36 }}>lumeo.technology/design</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, alignSelf: "flex-start", padding: "8px 26px 8px 8px", borderRadius: 999, background: "#1E1A22", ...rise(f, 26) }}>
          <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 25, color: C.cream }}>{CA}</span>
        </div>
      </div>
      <div style={{ position: "absolute", right: 110, top: 200, display: "grid", gridTemplateColumns: "repeat(3, 196px)", gap: 14 }}>
        {[...LOOKS, "Chrome", "Holo"].map((n, i) => (
          <div key={n} style={{ position: "relative", opacity: io(f, 6 + i * 3, 18 + i * 3), transform: `scale(${0.9 + 0.1 * io(f, 6 + i * 3, 20 + i * 3)})` }}>
            <Img src={tile(n)} style={{ width: 196, height: 196, borderRadius: 12, display: "block" }} />
            <span style={{ position: "absolute", left: 10, bottom: 10, padding: "4px 10px", borderRadius: 6, background: "rgba(16,13,20,.8)", fontFamily: MONO, fontSize: 16, color: C.cream }}>{n}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Clip timing (set after recording): where each take starts, its speed, and the camera (zoom and its center in %). */
export const CLIPS: Record<"looks" | "logo" | "kit" | "fix", Clip> = {
  looks: { file: "b-looks", from: 285, rate: 2.4, views: [[0, 1.3, 0, 22]] },
  logo: { file: "b-logo", from: 0, rate: 2.4, views: [[0, 1.18, 62, 26]] },
  // the 3D block did not draw again after this kit switch, so the camera keeps to the words, the Silk and the rail
  kit: { file: "b-kit", from: 45, rate: 3.2, views: [[0, 1.74, 0, 13]] },
  fix: { file: "b-fix", from: 0, rate: 1.8, views: [[0, 1.2, 76, 22]] },
};

export const BrandMaterials: React.FC<{ music?: boolean }> = ({ music = true }) => {
  let at = 0;
  const seq = (len: number, node: React.ReactNode, first = false) => { const from = at; at += len; return <Sequence key={from} from={from} durationInFrames={len + SLICE}>{first ? node : <Slice>{node}</Slice>}</Sequence>; };
  const cuts = [T.open, T.open + T.looks, T.open + T.looks + T.logo, T.open + T.looks + T.logo + T.kit, BRAND_MATERIALS_FRAMES - T.end];
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      {music && <Audio src={staticFile("audio/lumeo-every-channel.wav")} volume={(t) => 0.8 * Math.min(1, t / 10, (BRAND_MATERIALS_FRAMES - t) / 24)} />}
      {seq(T.open, <Opening />, true)}
      {seq(T.looks, <Chapter n={1} a="Seven looks," b="drawn in your colors." len={T.looks} clip={CLIPS.looks} side={<Tiles names={LOOKS} size={78} lit={0} />} />)}
      {seq(T.logo, <Chapter n={2} a="Your logo in 3D," b="as a layer." len={T.logo} clip={CLIPS.logo} side={<Tiles names={FINISH} size={112} lit={3} />} />)}
      {seq(T.kit, <Chapter n={3} a="Switch the kit." b="The looks re-color." len={T.kit} clip={CLIPS.kit} side={<Pills items={[["Lumeo sample", C.ember], ["Sunset", C.amber], ["Neon", C.rose]]} />} />)}
      {seq(T.fix, <Chapter n={4} a="Words on a busy layer?" b="Auto-fix moves it clear." len={T.fix} clip={CLIPS.fix} side={<Pills items={[["Text contrast", C.rose], ["Auto-fix", C.green]]} />} />)}
      {seq(T.end, <End />)}
      {cuts.map((c) => <Sequence key={c} from={c - 4} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.25} /></Sequence>)}
    </AbsoluteFill>
  );
};
