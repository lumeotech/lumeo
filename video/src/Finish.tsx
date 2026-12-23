import React from "react";
import { AbsoluteFill, spring } from "remotion";

/**
 * The finish shared by films 22 to 25 (owner, 2026-12-23: "too plain"): a ground with light falloff, a vignette and a
 * fine grain in the film's own colour; card materials with an edge light, a sheen, layered soft shadows and a floor
 * reflection; a slow camera push with parallax between layers; and springs with a little overshoot for stamps and
 * drops. Flat 2D throughout: the glossy coin stays the only 3D object.
 */

const GRAIN = (() => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0"/></filter><rect width="240" height="240" filter="url(#n)"/></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
})();

/** The ground: a lit centre falling off to the edges, the film's own pattern fading out with the light, grain, vignette. */
export const Ground: React.FC<{ base: string; light: string; edge: string; pattern?: string; patternSize?: string; at?: string; grain?: number; vignette?: number; children?: React.ReactNode }> = ({ base, light, edge, pattern, patternSize = "40px 40px", at = "58% 38%", grain = 0.06, vignette = 0.42, children }) => (
  <AbsoluteFill style={{ background: base }}>
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 75% 85% at ${at}, ${light} 0%, ${base} 52%, ${edge} 100%)` }} />
    {pattern && <AbsoluteFill style={{ backgroundImage: pattern, backgroundSize: patternSize, WebkitMaskImage: `radial-gradient(ellipse 70% 75% at ${at}, #000 0%, rgba(0,0,0,.35) 60%, transparent 100%)`, maskImage: `radial-gradient(ellipse 70% 75% at ${at}, #000 0%, rgba(0,0,0,.35) 60%, transparent 100%)` }} />}
    <AbsoluteFill style={{ backgroundImage: GRAIN, backgroundSize: "240px 240px", opacity: grain, mixBlendMode: "overlay" }} />
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 90% at 50% 45%, transparent 55%, rgba(0,0,0,${vignette}) 100%)` }} />
    {children}
  </AbsoluteFill>
);

/** Shadows that sit a surface on the ground: a contact shadow, a mid shadow and a wide soft one, tinted by the ground. */
export const lift = (tint: string, k = 1) => `0 ${2 * k}px ${4 * k}px rgba(0,0,0,.28), 0 ${22 * k}px ${44 * k}px ${tint}, 0 ${70 * k}px ${130 * k}px ${tint}`;

/** A dark glossy surface: a top-lit gradient, an edge light along the top, a fine rim, and lift. */
export const darkGloss = (tint: string, top = "#24211E", bottom = "#0B0A09"): React.CSSProperties => ({
  background: `linear-gradient(170deg, ${top} 0%, #151312 42%, ${bottom} 100%)`,
  boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.16), inset 0 0 0 1px rgba(255,255,255,.07), inset 0 -30px 60px rgba(0,0,0,.25), ${lift(tint)}`,
});
/** A light glossy surface (paper, forms): warm top light, a cool lower edge, a crisp rim, and lift. */
export const lightGloss = (tint: string, top = "#FFFDF8", bottom = "#E9E3D8"): React.CSSProperties => ({
  background: `linear-gradient(170deg, ${top} 0%, #F6F2EA 50%, ${bottom} 100%)`,
  boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.9), inset 0 0 0 1px rgba(0,0,0,.06), inset 0 -24px 48px rgba(120,100,70,.08), ${lift(tint)}`,
});
/** Tinted glass: see-through colour with a bright rim and a light top. */
export const glass = (tint: string, fill = "rgba(255,255,255,.08)"): React.CSSProperties => ({
  background: `linear-gradient(170deg, rgba(255,255,255,.16) 0%, ${fill} 40%, rgba(255,255,255,.03) 100%)`,
  boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.14), ${lift(tint, 0.8)}`,
});

/** A sheen band that slides across a surface; put it last inside a surface with overflow hidden. */
export const Sheen: React.FC<{ p: number; strength?: number; width?: number }> = ({ p, strength = 0.09, width = 26 }) => (
  <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: `linear-gradient(115deg, transparent ${-30 + p * 130}%, rgba(255,255,255,${strength}) ${-30 + p * 130 + width / 2}%, transparent ${-30 + p * 130 + width}%)` }} />
);
/** A static top light on a surface: brighter near the top-left, like a softbox above. */
export const TopLight: React.FC<{ strength?: number }> = ({ strength = 0.1 }) => (
  <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: `radial-gradient(ellipse 90% 60% at 25% 0%, rgba(255,255,255,${strength}) 0%, transparent 70%)` }} />
);
/** The floor reflection under a surface: a faint mirrored band that fades out. */
export const Reflection: React.FC<{ x: number; y: number; w: number; h?: number; r?: number; strength?: number }> = ({ x, y, w, h = 120, r = 30, strength = 0.1 }) => (
  <div style={{ position: "absolute", left: x, top: y + 10, width: w, height: h, borderRadius: `${r}px ${r}px 0 0`, background: `linear-gradient(180deg, rgba(255,255,255,${strength}) 0%, transparent 85%)`, transform: "scaleY(-1)", transformOrigin: "top" }} />
);

/** A camera push over a shot: the whole frame scales slowly about a point. */
export const Push: React.FC<{ p: number; from?: number; to?: number; at?: string; children: React.ReactNode }> = ({ p, from = 1, to = 1.05, at = "55% 50%", children }) => (
  <AbsoluteFill style={{ transform: `scale(${from + (to - from) * p})`, transformOrigin: at }}>{children}</AbsoluteFill>
);
/** A parallax layer: deeper layers drift less. depth 0 is the ground, 1 is the nearest card. */
export const Layer: React.FC<{ p: number; depth: number; dx?: number; dy?: number; children: React.ReactNode }> = ({ p, depth, dx = -40, dy = -14, children }) => (
  <AbsoluteFill style={{ transform: `translate(${dx * depth * p}px, ${dy * depth * p}px)` }}>{children}</AbsoluteFill>
);

/** A spring from 0 to 1 starting at frame `at`, with a little overshoot. */
export const pop = (f: number, at: number, fps = 30, stiffness = 170, damping = 13) => spring({ frame: f - at, fps, config: { stiffness, damping, mass: 0.9 } });

/** The contact shadow under the glossy coin, so it sits on the ground instead of floating. */
export const CoinShadow: React.FC<{ x: number; y: number; size: number; color?: string }> = ({ x, y, size, color = "rgba(0,0,0,.5)" }) => (
  <div style={{ position: "absolute", left: x - size * 1.1, top: y + size * 0.92, width: size * 2.2, height: size * 0.5, borderRadius: "50%", background: `radial-gradient(ellipse at center, ${color} 0%, transparent 70%)` }} />
);
/** A cluster of cards scaled up about a point, so the hero fills the frame without relaying out every card. */
export const Scale: React.FC<{ k: number; at: string; children: React.ReactNode }> = ({ k, at, children }) => (
  <AbsoluteFill style={{ transform: `scale(${k})`, transformOrigin: at }}>{children}</AbsoluteFill>
);
