"use client";

import React from "react";
import { AbsoluteFill, Audio, Easing, Img, interpolate, random, Sequence, useCurrentFrame } from "remotion";
import { BV_TIMELINE, GLOW_ALPHA, PARTNER_TILE, type BvPlan, type BvScene, type BvText } from "@/lib/brand-video";

/**
 * The brand video as a Remotion composition (update 49). Everything is placed by planBrandVideo (src/lib/brand-video):
 * this only animates it into those places, so the frames the checks ran on are the frames that play and export. The
 * look borrows from Lumeo's own videos: a faint pixel grid with a few cells lighting, soft glows (Update 46), a huge
 * headline with its last line in the accent (PremiumAd), and a pixel wipe between scenes that grows from the top left
 * and shrinks away the same way, here in the kit's accent and extra colors. The logo is the kit's own file, only moved
 * and scaled; words and figures are drawn exactly as planned, never counted up or retyped.
 */

/** What the shared pieces need from a plan: its size and its colors. */
export type Look = Pick<BvPlan, "width" | "height" | "ground" | "text" | "accent" | "extra">;

export const FONT = { display: "var(--font-display), sans-serif", text: "var(--font-text), sans-serif", mono: "var(--font-jetbrains), monospace" } as const;
const CELL = 40;
export const ease = Easing.bezier(0.16, 1, 0.3, 1);
export const io = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
const rgba = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

/** Ground, two drifting glows in the kit's accent and extra, a faint grid and a few cells lighting and fading. */
export const Backdrop: React.FC<{ plan: Look }> = ({ plan }) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = plan;
  const drift = Math.sin(f / 70) * 4;
  const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const lit: React.ReactNode[] = [];
  for (let i = 0; i < cols * rows; i += 1) {
    const shift = Math.floor(random(`p${i}`) * 90);
    const cycle = Math.floor((f + shift) / 90);
    if (random(`l${i}-${cycle}`) > 0.035) continue;
    const a = Math.sin((((f + shift) % 90) / 90) * Math.PI);
    lit.push(<rect key={i} x={(i % cols) * CELL + 2} y={Math.floor(i / cols) * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill={i % 2 ? plan.accent : plan.extra} opacity={a * 0.12} />);
  }
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(45% 55% at ${78 + drift}% ${92 - drift}%, ${rgba(plan.accent, GLOW_ALPHA)}, transparent 70%), radial-gradient(38% 48% at ${100 - drift}% ${66 + drift}%, ${rgba(plan.extra, GLOW_ALPHA * 0.8)}, transparent 70%)` }} />
      <AbsoluteFill style={{ backgroundImage: `linear-gradient(${rgba(plan.text, 0.05)} 1px, transparent 1px), linear-gradient(90deg, ${rgba(plan.text, 0.05)} 1px, transparent 1px)`, backgroundSize: `${CELL}px ${CELL}px` }} />
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>{lit}</svg>
    </AbsoluteFill>
  );
};

/** One block of text, each line rising out of its own mask. A figure rises character by character, as written. */
export const Words: React.FC<{ t: BvText & { fill?: string[]; align?: "left" | "right" | "center" }; at: number; chars?: boolean }> = ({ t, at, chars }) => {
  const f = useCurrentFrame();
  const lh = t.size * t.lh;
  const style: React.CSSProperties = { fontFamily: FONT[t.font], fontSize: t.size, fontWeight: t.weight, letterSpacing: `${t.ls}em`, lineHeight: `${lh}px`, color: t.color, whiteSpace: "pre",
    // a gradient in kit colors (the series' accent line), clipped to the letters
    ...(t.fill ? { backgroundImage: `linear-gradient(90deg, ${t.fill.join(", ")})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" } : {}) };
  return (
    <>
      {t.lines.map((ln, j) => {
        const p = io(f, at + j * 4, at + j * 4 + 24);
        const pad = t.size * 0.25;
        return (
          // Right and centered lines hang from the box's edge or middle, so the browser's own text width decides, not the estimate.
          <div key={j} style={{ position: "absolute", top: ln.y - pad, ...(t.align === "right" ? { left: t.box.x + t.box.w + pad, transform: "translateX(-100%)" } : t.align === "center" ? { left: t.box.x + t.box.w / 2, transform: "translateX(-50%)" } : { left: ln.x - pad }), height: lh + pad * 2, padding: pad, boxSizing: "border-box", overflow: "hidden" }}>
            {chars ? (
              <div style={{ ...style, display: "flex" }}>
                {[...ln.text].map((ch, k) => {
                  const q = io(f, at + k * 3, at + k * 3 + 22);
                  return <span key={k} style={{ display: "inline-block", transform: `translateY(${(1 - q) * lh * 1.2}px)`, opacity: q }}>{ch}</span>;
                })}
              </div>
            ) : (
              <div style={{ ...style, transform: `translateY(${(1 - p) * lh * 1.2}px)`, opacity: Math.min(1, p * 1.6) }}>{ln.text}</div>
            )}
          </div>
        );
      })}
    </>
  );
};

/** A scene: its logos settle in, its words rise in order, update items get their ticks. */
const Scene: React.FC<{ plan: BvPlan; s: BvScene; at: number; step: number }> = ({ plan, s, at, step }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      {s.logos.map((l, i) => {
        const p = io(f, at + i * 6, at + i * 6 + 26);
        const box = l.tile ?? l.rect;
        const dx = s.logos.length > 1 ? (i === 0 ? -1 : 1) * (1 - p) * 60 : 0;
        return (
          <div key={i} style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, opacity: p, transform: `translateX(${dx}px) scale(${0.86 + 0.14 * p})` }}>
            {l.tile && <div style={{ position: "absolute", inset: 0, borderRadius: box.h * 0.22, background: PARTNER_TILE }} />}
            <Img src={l.src} style={{ position: "absolute", left: l.rect.x - box.x, top: l.rect.y - box.y, width: l.rect.w, height: l.rect.h, objectFit: "contain" }} />
          </div>
        );
      })}
      {s.cross && (() => {
        const p = io(f, at + 8, at + 30);
        return <div style={{ position: "absolute", inset: 0, opacity: p, transform: `rotate(${(1 - p) * -90}deg)`, transformOrigin: `${s.cross.box.x + s.cross.box.w / 2}px ${s.cross.box.y + s.cross.box.h / 2}px` }}><Words t={s.cross} at={at + 8} /></div>;
      })()}
      {s.ticks.map((t, i) => {
        const p = io(f, at + step * (i + (s.texts.length - s.ticks.length)), at + step * (i + (s.texts.length - s.ticks.length)) + 20);
        return (
          <svg key={i} width={t.d} height={t.d} viewBox="0 0 24 24" style={{ position: "absolute", left: t.x, top: t.y, transform: `scale(${0.5 + 0.5 * p})`, opacity: p }}>
            <circle cx="12" cy="12" r="12" fill={plan.accent} />
            <path d="M6.5 12.5l3.6 3.6L17.5 8.5" fill="none" stroke={plan.ground} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="20" strokeDashoffset={20 * (1 - p)} />
          </svg>
        );
      })}
      {s.texts.map((t, i) => <Words key={i} t={t} at={at + 4 + i * step} chars={t.role === "figure"} />)}
    </AbsoluteFill>
  );
};

/** Squares in the kit's accent and extra grow from the top left until they cover the frame at `at`, then shrink away the same way. */
export const PixelWipe: React.FC<{ plan: Look; at: number }> = ({ plan, at }) => {
  const f = useCurrentFrame();
  const t = f - at;
  if (t < -24 || t > 26) return null;
  const { width: W, height: H } = plan;
  const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const rects: React.ReactNode[] = [];
  let full = true;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const d = (c / cols) * 0.62 + (r / rows) * 0.38 + random(`w${r}-${c}`) * 0.08;
      const s = Math.min(io(t + 22 - d * 14, 0, 8), 1 - io(t - 2 - d * 14, 0, 8));
      if (s < 0.999) full = false;
      if (s <= 0.01) continue;
      const size = CELL * s + 0.6;
      rects.push(<rect key={`${r}-${c}`} x={c * CELL + (CELL - size) / 2} y={r * CELL + (CELL - size) / 2} width={size} height={size} rx={s < 0.95 ? 3 : 0} fill="url(#bv-wipe)" />);
    }
  }
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <linearGradient id="bv-wipe" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2={H}>
          <stop offset="0" stopColor={plan.accent} /><stop offset="1" stopColor={plan.extra} />
        </linearGradient>
      </defs>
      {full ? <rect width={W} height={H} fill="url(#bv-wipe)" /> : rects}
    </svg>
  );
};

/** How much of the kit's ground lies over a GPU scene, so the words keep the contrast the checks measured on the ground. */
export const SCENE_SCRIM = 0.82;

/** A scene rendered on GPU nodes, under the ground at SCENE_SCRIM, moving in slowly over the whole video. */
const SceneLayer: React.FC<{ src: string; plan: Look; frames: number }> = ({ src, plan, frames }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.04 + 0.06 * (f / frames)})` }} />
      <AbsoluteFill style={{ background: plan.ground, opacity: SCENE_SCRIM }} />
    </AbsoluteFill>
  );
};

/** When the voice-over starts: once the mark has settled. It stops with the video. */
export const VOICE_FROM = 12;

/**
 * `picture` and `voice` are what GPU nodes made for this video (same-origin addresses): a scene under the ground and a
 * voice-over of the sentence.
 */
export const BrandVideo: React.FC<{ plan: BvPlan; picture?: string | null; voice?: string | null }> = ({ plan, picture, voice }) => {
  const f = useCurrentFrame();
  const T = BV_TIMELINE;
  const scene = f < T.wipe1 ? "intro" : f < T.wipe2 ? "message" : "end";
  const at = scene === "intro" ? 0 : (scene === "message" ? T.message : T.end) + 6;
  return (
    <AbsoluteFill style={{ background: plan.ground, overflow: "hidden" }}>
      {picture && <SceneLayer src={picture} plan={plan} frames={plan.frames} />}
      <Backdrop plan={plan} />
      {voice && <Sequence from={VOICE_FROM}><Audio src={voice} /></Sequence>}
      <Scene key={scene} plan={plan} s={plan.scenes[scene]} at={at} step={scene === "end" ? 6 : 8} />
      <PixelWipe plan={plan} at={T.wipe1} />
      <PixelWipe plan={plan} at={T.wipe2} />
    </AbsoluteFill>
  );
};
