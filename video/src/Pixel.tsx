import React from "react";
import { AbsoluteFill, interpolate, interpolateColors, random, useCurrentFrame } from "remotion";
import { C, EASE, MONO, TEXT } from "./Ad";

/**
 * The pixel look on warm paper: a grid whose cells light up now and then, captions that decode letter by letter,
 * isometric line art, a pixel wipe to a full sunset frame between chapters, and particles that gather into the mark.
 * All drawn in SVG and CSS from the frame number, so every render is the same.
 */

export const W = 1920, H = 1080, CELL = 40;
const COLS = W / CELL, ROWS = Math.ceil(H / CELL);
export const PAPER = "#F5F2EC", INK = "#141211", SOFT = "#6F6A63";
export const SUNSET_STOPS = [C.amber, C.ember, C.rose, C.violet];
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => EASE(clamp01(v));
const tint = (i: number) => SUNSET_STOPS[i % 4];

/** The paper, its faint grid, a few cells lighting and fading, and the soft sunset glow at the bottom right. */
export const PixelGrid: React.FC = () => {
  const f = useCurrentFrame();
  const lit: React.ReactNode[] = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    const shift = Math.floor(random(`p${i}`) * 90);
    const cycle = Math.floor((f + shift) / 90);
    if (random(`l${i}-${cycle}`) > 0.05) continue;
    const a = Math.sin((((f + shift) % 90) / 90) * Math.PI);
    const ink = random(`k${i}-${cycle}`) < 0.45;
    lit.push(<rect key={i} x={(i % COLS) * CELL + 2} y={Math.floor(i / COLS) * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill={ink ? INK : tint(cycle + i)} opacity={a * (ink ? 0.05 : 0.16)} />);
  }
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <AbsoluteFill style={{ background: `radial-gradient(40% 55% at 82% 100%, rgba(255,107,53,.20), transparent 70%), radial-gradient(34% 45% at 100% 72%, rgba(224,52,140,.14), transparent 70%)` }} />
      <AbsoluteFill style={{ backgroundImage: `linear-gradient(rgba(20,18,17,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(20,18,17,.045) 1px, transparent 1px)`, backgroundSize: `${CELL}px ${CELL}px` }} />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>{lit}</svg>
      <AbsoluteFill style={{ background: "radial-gradient(80% 80% at 50% 45%, transparent 55%, rgba(245,242,236,.85))" }} />
    </AbsoluteFill>
  );
};

const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghkmnpqrstuvwxyz0123456789#%+$";

/**
 * One caption line that decodes from left to right: letters past the cursor are final, the six ahead of it flicker
 * through random glyphs, the rest wait unseen in place, so the line never shifts. It fades out at `out`.
 */
export const Decode: React.FC<{ text: string; at: number; out: number; y?: number; size?: number; speed?: number }> = ({ text, at, out, y = 930, size = 52, speed = 1.7 }) => {
  const f = useCurrentFrame();
  if (f < at || f > out + 10) return null;
  const head = (f - at) * speed;
  const fade = 1 - clamp01((f - out) / 10);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: TEXT, fontWeight: 600, fontSize: size, letterSpacing: "-0.01em", color: INK, opacity: fade, whiteSpace: "pre" }}>
      {[...text].map((ch, i) => {
        if (i < head - 6 || ch === " ") return <span key={i} style={{ opacity: i < head ? 1 : 0 }}>{ch}</span>;
        if (i < head) return <span key={i} style={{ color: tint(i), opacity: 0.8 }}>{GLYPHS[Math.floor(random(`g${i}-${Math.floor(f / 2)}`) * GLYPHS.length)]}</span>;
        return <span key={i} style={{ opacity: 0 }}>{ch}</span>;
      })}
    </div>
  );
};

/** Small uppercase mono label, the way every object is named. */
export const Label: React.FC<{ x: number; y: number; children: React.ReactNode; show?: number; align?: "center" | "left" }> = ({ x, y, children, show = 1, align = "center" }) => (
  <div style={{ position: "absolute", left: x, top: y, transform: `translate(${align === "center" ? "-50%" : "0"}, ${(1 - show) * 8}px)`, opacity: show, fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", textTransform: "uppercase", color: SOFT, whiteSpace: "nowrap" }}>{children}</div>
);

/** A pill in the sunset, mono uppercase, for one short fact. */
export const Pill: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ display: "inline-block", fontFamily: MONO, fontWeight: 500, fontSize: 18, letterSpacing: "0.12em", textTransform: "uppercase", color: "#FFFFFF", background: `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`, padding: "8px 16px", borderRadius: 999, whiteSpace: "nowrap", ...style }}>{children}</span>
);

/** Isometric projection around an origin, `s` pixels per unit. */
export const isoAt = (ox: number, oy: number, s: number) => (x: number, y: number, z: number) => [ox + (x - y) * 0.866 * s, oy + (x + y) * 0.5 * s - z * s] as const;
const pts = (ps: (readonly [number, number])[]) => ps.map((p) => p.join(",")).join(" ");

/** An isometric block in line art: three faces, the top one in the sunset when `glow` is on (0 to 1). */
export const IsoBlock: React.FC<{ x: number; y: number; s: number; w?: number; d?: number; h?: number; glow?: number; id: string }> = ({ x, y, s, w = 1, d = 1, h = 0.6, glow = 0, id }) => {
  const p = isoAt(x, y, s);
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={C.amber} /><stop offset="0.35" stopColor={C.ember} /><stop offset="0.7" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} />
        </linearGradient>
      </defs>
      <polygon points={pts([p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)])} fill="#EDE8DF" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <polygon points={pts([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)])} fill="#E2DBD0" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <polygon points={pts([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)])} fill="#FBF9F5" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <polygon points={pts([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)])} fill={`url(#${id})`} opacity={glow} />
    </g>
  );
};

/**
 * The pixel wipe between chapters: cells grow from the right into one full sunset frame that covers the screen at
 * `at`, then shrink away from the left to show the next chapter, about 22 frames each way.
 */
export const PixelWipe: React.FC<{ at: number }> = ({ at }) => {
  const f = useCurrentFrame();
  const t = f - at;
  if (t < -24 || t > 26) return null;
  const rects: React.ReactNode[] = [];
  let full = true;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = 1 - (c / COLS) * 0.78 - (r / ROWS) * 0.22 + random(`w${r}-${c}`) * 0.08;
      const grow = ease((t + 22 - d * 14) / 8);
      const shrink = ease((t - 2 - (1.08 - d) * 14) / 8);
      const s = Math.min(grow, 1 - shrink);
      if (s < 0.999) full = false;
      if (s <= 0.01) continue;
      const size = CELL * s + 0.6;
      rects.push(<rect key={`${r}-${c}`} x={c * CELL + (CELL - size) / 2} y={r * CELL + (CELL - size) / 2} width={size} height={size} rx={s < 0.95 ? 3 : 0} fill="url(#wipe)" />);
    }
  }
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="wipe" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2={H}>
          <stop offset="0" stopColor="#FFE3B0" /><stop offset="0.3" stopColor={C.amber} /><stop offset="0.55" stopColor={C.ember} /><stop offset="0.8" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} />
        </linearGradient>
      </defs>
      {full ? <rect width={W} height={H} fill="url(#wipe)" /> : rects}
    </svg>
  );
};

/**
 * Particles that start scattered and gather into Lumeo's burst mark centered at (cx, cy), `size` wide, from frame
 * `at`; the solid mark takes over as they land.
 */
export const GatherMark: React.FC<{ at: number; cx: number; cy: number; size: number; Mark: React.FC<{ size: number }> }> = ({ at, cx, cy, size, Mark }) => {
  const f = useCurrentFrame();
  const t = f - at;
  if (t < 0) return null;
  const k = size / 1024;
  const dots: React.ReactNode[] = [];
  let n = 0;
  for (let ray = 0; ray < 12; ray++) {
    const a = (ray * Math.PI) / 6;
    for (let j = 0; j < 26; j++, n++) {
      const along = 172 + (370 - 172) * random(`ra${n}`);
      const across = (random(`rc${n}`) - 0.5) * 70;
      const tx = cx + (512 + along * Math.cos(a) - across * Math.sin(a) - 512) * k;
      const ty = cy + (512 + along * Math.sin(a) + across * Math.cos(a) - 512) * k;
      const sx = random(`sx${n}`) * W, sy = random(`sy${n}`) * H;
      const p = ease((t - random(`st${n}`) * 22) / 34);
      const curl = Math.sin(random(`cu${n}`) * 6 + t / 9) * 60 * (1 - p);
      const x = sx + (tx - sx) * p + curl, y = sy + (ty - sy) * p - curl * 0.6;
      const col = interpolateColors(tx, [cx - size / 2, cx - size / 6, cx + size / 6, cx + size / 2], SUNSET_STOPS);
      const z = 7 * (1 - p) + 5;
      dots.push(<rect key={n} x={x - z / 2} y={y - z / 2} width={z} height={z} rx={1.5} fill={col} opacity={(0.35 + 0.65 * p) * (1 - clamp01((t - 62) / 14))} />);
    }
  }
  const solid = clamp01((t - 52) / 16);
  return (
    <>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>{dots}</svg>
      <div style={{ position: "absolute", left: cx - size / 2, top: cy - size / 2, opacity: solid, transform: `scale(${interpolate(solid, [0, 1], [0.94, 1])})` }}><Mark size={size} /></div>
    </>
  );
};
