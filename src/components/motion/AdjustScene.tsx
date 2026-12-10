"use client";

import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { Layer, Layout, Rect } from "@/lib/layout";
import { svgText, withScriptFallback } from "@/lib/scripts";
import { FONT_VAR, backgroundLayers } from "../render";

/**
 * Remotion scene: one layout from the engine, assembled the way an editor would adjust it by hand. The background
 * "denoises" in, the logo starts off its spot and is dragged into its clear space, the headline starts too big and is
 * fitted to the safe area, then the six brand checks pass one by one. Every end position is the engine's real output;
 * only the start positions are staged.
 */

export type AdjustProps = { layout: Layout; logoSrc: string; palette: string[]; seed: number; guides: boolean };

export const ADJUST_FPS = 30;
export const ADJUST_FRAMES = 225;
const CHECK_AT = 168;
const CHECK_EVERY = 6;

/** How many of the six brand checks have passed by `frame` (drives the check list outside the player). */
export const checksPassed = (frame: number) => Math.max(0, Math.min(6, Math.floor((frame - CHECK_AT) / CHECK_EVERY) + 1));

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.33, 0, 0.2, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const union = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};

type Role = "ground" | "panel" | "scrim" | "accent" | "logo" | "text";
function roleOf(x: Layer, W: number, H: number): Role | null {
  if (x.type === "logo") return "logo";
  if (x.type === "text") return "text";
  if (x.type === "gradient") return "scrim";
  if (x.type === "fill") {
    if (x.rect.w >= W * 0.98 && x.rect.h >= H * 0.98) return "ground";
    if (x.rect.w < W * 0.12 || x.rect.h < H * 0.03) return "accent";
    return "panel";
  }
  return null;
}

function Cursor({ x, y, size, press }: { x: number; y: number; size: number; press: number }) {
  const s = (size / 24) * (1 - press * 0.12);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} style={{ filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.55))" }}>
      <path d="M1 1 L1 19.5 L6.2 14.6 L9.6 22.4 L13 21 L9.7 13.4 L16.8 13.4 Z" fill="#F4F1EA" stroke="#0B0A0A" strokeWidth={1.4} strokeLinejoin="round" />
    </g>
  );
}

function Selection({ r, label, unit, color = "#FF6B35" }: { r: Rect; label: string; unit: number; color?: string }) {
  const hs = unit * 0.9;
  const corners = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
  const fs = unit * 1.35;
  const tw = label.length * fs * 0.6 + unit * 1.6;
  const ty = r.y - fs * 1.9 < 0 ? r.y + r.h + unit * 0.6 : r.y - fs * 1.9;
  return (
    <g>
      <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="none" stroke={color} strokeWidth={unit * 0.22} />
      {corners.map(([cx, cy], i) => <rect key={i} x={cx - hs / 2} y={cy - hs / 2} width={hs} height={hs} fill="#F4F1EA" stroke={color} strokeWidth={unit * 0.2} />)}
      <rect x={r.x} y={ty} width={tw} height={fs * 1.55} rx={fs * 0.3} fill={color} />
      <text x={r.x + unit * 0.8} y={ty + fs * 1.1} fontSize={fs} fill="#0B0A0A" style={{ fontFamily: `var(${FONT_VAR.mono})` }}>{label}</text>
    </g>
  );
}

export function AdjustScene({ layout: l, logoSrc, palette, seed, guides }: AdjustProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const W = l.width, H = l.height, m = Math.min(W, H);
  const unit = m / 42;

  // background: glows grow in while a noise layer clears, like a diffusion render finishing
  const back = backgroundLayers(l, { imageUrl: null, palette, seed });
  const backLayers = back === "image" ? [] : back;
  const bgIn = interpolate(frame, [0, 34], [0, 1], { ...clamp, easing: ease });
  const noise = interpolate(frame, [0, 40], [0.55, 0], clamp);

  // logo: dragged from a staged spot into the engine's position
  const logoLayer = l.layers.find((x) => x.type === "logo") as Extract<Layer, { type: "logo" }> | undefined;
  const lr = logoLayer?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const lc = { x: lr.x + lr.w / 2, y: lr.y + lr.h / 2 };
  const dirX = lc.x < W / 2 ? 1 : -1, dirY = lc.y < H / 2 ? 1 : -1;
  // a big mark (token logo) starts small and off-center instead of oversized, so it never leaves the frame
  const big = lr.w > W * 0.4;
  const logoStart = big ? { x: lc.x - W * 0.12, y: lc.y - H * 0.1 } : { x: lc.x + dirX * W * 0.17, y: lc.y + dirY * H * 0.2 };
  const logoP = spring({ frame: frame - 62, fps, config: { damping: 15, mass: 0.9, stiffness: 110 } });
  const logoPos = { x: lerp(logoStart.x, lc.x, logoP), y: lerp(logoStart.y, lc.y, logoP) };
  const logoScale = lerp(big ? 0.55 : 1.4, 1, logoP);
  const logoIn = interpolate(frame, [14, 26], [0, 1], clamp);
  const logoT = `translate(${logoPos.x - lc.x} ${logoPos.y - lc.y}) translate(${lc.x} ${lc.y}) scale(${logoScale}) translate(${-lc.x} ${-lc.y})`;
  const logoNow: Rect = { x: logoPos.x - (lr.w * logoScale) / 2, y: logoPos.y - (lr.h * logoScale) / 2, w: lr.w * logoScale, h: lr.h * logoScale };

  // text group: starts oversized and off, then is fitted into the safe area
  const textRects = l.layers.flatMap((x) => (x.type === "text" ? [x.block.box] : roleOf(x, W, H) === "accent" && x.type === "fill" ? [x.rect] : []));
  const hasText = textRects.length > 0;
  const tb = hasText ? union(textRects) : { x: 0, y: 0, w: 0, h: 0 };
  const tc = { x: tb.x + tb.w / 2, y: tb.y + tb.h / 2 };
  const textP = spring({ frame: frame - 124, fps, config: { damping: 16, mass: 1, stiffness: 95 } });
  const textScale = lerp(1.3, 1, textP);
  const textOff = { x: lerp(W * 0.035, 0, textP), y: lerp(H * 0.06, 0, textP) };
  const textIn = interpolate(frame, [30, 44], [0, 1], clamp);
  const textT = `translate(${textOff.x} ${textOff.y}) translate(${tc.x} ${tc.y}) scale(${textScale}) translate(${-tc.x} ${-tc.y})`;
  const textNow: Rect = { x: tc.x + (tb.x - tc.x) * textScale + textOff.x, y: tc.y + (tb.y - tc.y) * textScale + textOff.y, w: tb.w * textScale, h: tb.h * textScale };
  const fitted = !hasText || textP > 0.92;

  const detailsIn = interpolate(frame, [146, 166], [0, 1], { ...clamp, easing: ease });
  const panelIn = interpolate(frame, [18, 40], [0, 1], { ...clamp, easing: ease });

  // cursor path
  const off = { x: W * 1.04, y: H * 1.12 };
  const corner = { x: textNow.x + textNow.w, y: textNow.y + textNow.h };
  let cur = off, press = 0;
  if (frame < 60) {
    const t = interpolate(frame, [30, 58], [0, 1], { ...clamp, easing: ease });
    cur = { x: lerp(off.x, logoStart.x, t), y: lerp(off.y, logoStart.y, t) };
    press = interpolate(frame, [54, 60], [0, 1], clamp);
  } else if (frame < 98) {
    cur = logoPos;
    press = interpolate(frame, [92, 98], [1, 0], clamp);
  } else if (frame < 124 && hasText) {
    const t = interpolate(frame, [98, 120], [0, 1], { ...clamp, easing: ease });
    cur = { x: lerp(lc.x, corner.x, t), y: lerp(lc.y, corner.y, t) };
    press = interpolate(frame, [116, 124], [0, 1], clamp);
  } else if (frame < 162 && hasText) {
    cur = corner;
    press = interpolate(frame, [154, 162], [1, 0], clamp);
  } else {
    const from = hasText ? corner : lc;
    const t = interpolate(frame, hasText ? [170, 200] : [104, 134], [0, 1], { ...clamp, easing: ease });
    cur = { x: lerp(from.x, off.x, t), y: lerp(from.y, off.y, t) };
  }

  // guides: safe area turns from amber to green once everything sits inside it
  const guideIn = interpolate(frame, [10, 30], [0, 1], clamp);
  const safeOk = logoP > 0.92 && fitted;
  const clearRel = { x: l.logoClear.x - lr.x, y: l.logoClear.y - lr.y };
  const clearNow: Rect = {
    x: logoNow.x + clearRel.x * logoScale, y: logoNow.y + clearRel.y * logoScale,
    w: l.logoClear.w * logoScale, h: l.logoClear.h * logoScale,
  };
  const uid = `a${seed}${l.id}`.replace(/[^a-z0-9]/gi, "");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style={{ display: "block" }}>
      <defs>
        {[...backLayers, ...l.layers].map((x, i) => x.type === "gradient" && (
          x.dir === "r"
            ? <radialGradient key={i} id={`${uid}g${i}`}>{x.stops.map(([o, a], j) => <stop key={j} offset={o} stopColor={x.color} stopOpacity={a} />)}</radialGradient>
            : <linearGradient key={i} id={`${uid}g${i}`} x1="0" y1="0" x2={x.dir === "x" ? "1" : "0"} y2={x.dir === "y" ? "1" : "0"}>{x.stops.map(([o, a], j) => <stop key={j} offset={o} stopColor={x.color} stopOpacity={a} />)}</linearGradient>
        ))}
        <filter id={`${uid}n`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency={0.9} numOctaves={2} seed={seed} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>

      <rect x={0} y={0} width={W} height={H} fill={l.ground} />
      {backLayers.map((x, i) => {
        if (x.type === "fill") return <rect key={i} x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} fill={x.color} fillOpacity={x.opacity} />;
        if (x.type !== "gradient") return null;
        const cx = x.rect.x + x.rect.w / 2, cy = x.rect.y + x.rect.h / 2, s = lerp(0.55, 1, bgIn);
        return <rect key={i} x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} fill={`url(#${uid}g${i})`} opacity={bgIn} transform={`translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`} />;
      })}
      {noise > 0 && <rect x={0} y={0} width={W} height={H} filter={`url(#${uid}n)`} opacity={noise} style={{ mixBlendMode: "overlay" }} />}

      {l.layers.map((x, i) => {
        const role = roleOf(x, W, H);
        const gi = backLayers.length + i;
        if (role === "ground" && x.type === "fill") return <rect key={i} x={0} y={0} width={W} height={H} fill={x.color} fillOpacity={x.opacity} />;
        if (role === "panel" && x.type === "fill") {
          return <rect key={i} x={x.rect.x} y={x.rect.y} width={x.rect.w * panelIn} height={x.rect.h} rx={x.radius} fill={x.color} fillOpacity={x.opacity} />;
        }
        if (role === "scrim" && x.type === "gradient") return <rect key={i} x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} fill={`url(#${uid}g${gi})`} opacity={bgIn} />;
        if (role === "accent" && x.type === "fill") {
          return <g key={i} transform={textT} opacity={textIn}><rect x={x.rect.x} y={x.rect.y} width={x.rect.w * detailsIn} height={x.rect.h} rx={x.radius} fill={x.color} fillOpacity={x.opacity} /></g>;
        }
        if (role === "logo" && x.type === "logo") {
          return <g key={i} transform={logoT} opacity={logoIn}><image href={logoSrc} x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} preserveAspectRatio="xMidYMid meet" /></g>;
        }
        if (role === "text" && x.type === "text") {
          const b = x.block, t = svgText(b), words = b.lines.map((ln) => ln.text).join(" ");
          const op = b.role === "support" ? textIn * interpolate(frame, [136, 156], [0.35, 1], clamp) : textIn;
          return (
            <g key={i} transform={textT} opacity={op}>
              <text fill={b.color} fontSize={b.size} fontWeight={b.weight} letterSpacing={`${t.letterSpacing}em`} textAnchor={t.anchor} style={{ fontFamily: withScriptFallback(`var(${FONT_VAR[b.font]})`, words) }}>
                {t.lines.map((ln, j) => <tspan key={j} x={ln.x} y={ln.y}>{ln.text}</tspan>)}
              </text>
            </g>
          );
        }
        return null;
      })}

      {guides && (
        <g fill="none" strokeWidth={Math.max(2, W / 500)} strokeDasharray="12 8" opacity={guideIn}>
          <rect x={l.safe.x} y={l.safe.y} width={l.safe.w} height={l.safe.h} stroke={safeOk ? "#22c55e" : "#f59e0b"} />
          <rect x={clearNow.x} y={clearNow.y} width={clearNow.w} height={clearNow.h} stroke="#f43f5e" opacity={logoIn} />
        </g>
      )}

      {frame >= 40 && frame < 100 && <Selection r={logoNow} label={logoP > 0.92 ? "Logo · clear space ok" : "Logo · kit file"} unit={unit} color={logoP > 0.92 ? "#22c55e" : "#FF6B35"} />}
      {hasText && frame >= 104 && frame < 166 && <Selection r={textNow} label={fitted ? "Headline · fits safe area" : "Headline · too big"} unit={unit} color={fitted ? "#22c55e" : "#FF6B35"} />}

      <Cursor x={cur.x} y={cur.y} size={m * 0.085} press={press} />
    </svg>
  );
}
