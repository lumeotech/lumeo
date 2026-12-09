import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT, io } from "./Ad";

/**
 * The light ad look (the owner's standard from 2026-12-09, as in PremiumAd in Premium.tsx) as a frame for the title and
 * end of a video: warm paper with a sunset glow at the bottom right, a row of mono tags (the first with the mark and an
 * ember outline), two short lines at ad size (the second all in the sunset), one large product shot from the real
 * recording tilted back and running off the bottom, one floating detail card, and a call to action at the bottom left
 * with a dark mono URL pill. On an end card the contract address sits under the pill as a chip. Built to read at 600 px
 * wide. Frame 0 is complete (no text animates in), so it works as a flat hook.
 */

const INK = "#141211";
const SOFT = "#6F6A63";
const MUTED = "#8C867E";
const SHADOW = "0 50px 120px -40px rgba(40,25,15,.28), 0 0 0 1px rgba(20,18,17,.06)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;

/** A floating card listing a few items, like the taskbar menu in the owner's still. */
export const ListCard: React.FC<{ title: string; items: string[]; scale?: number; style?: React.CSSProperties }> = ({ title, items, scale = 1, style }) => (
  <div style={{ width: 300 * scale, borderRadius: 16 * scale, background: "#FFFFFF", boxShadow: SHADOW, padding: `${14 * scale}px ${10 * scale}px ${10 * scale}px`, ...style }}>
    <div style={{ fontFamily: MONO, fontSize: 13 * scale, letterSpacing: "0.16em", color: MUTED, padding: `0 ${12 * scale}px ${8 * scale}px` }}>{title}</div>
    {items.map((s, i) => (
      <div key={s} style={{ display: "flex", alignItems: "center", gap: 12 * scale, padding: `${10 * scale}px ${12 * scale}px`, borderRadius: 10 * scale, background: i === 0 ? "rgba(255,107,53,.09)" : "transparent" }}>
        <Burst size={18 * scale} /><span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 18 * scale, color: INK }}>{s}</span>
      </div>
    ))}
  </div>
);

export type AdFrameProps = {
  tags: string[];
  lines: [string, string];
  /** A still from the real recording, in public/. Shown in a light window card with `heroLabel` in its title row. */
  hero: string;
  heroLabel: string;
  heroLeft?: number;
  card?: React.ReactNode;
  cta: string;
  url: string;
  ca?: string | null;
  /** Fade in over the first frames (an end card) or start complete (a title). */
  fadeIn?: number;
  /** Slide up and away over the last frames (revealing the next scene beneath), given the frame count. */
  fadeOutAt?: number;
  fadeOut?: number;
};

export const AdFrame: React.FC<AdFrameProps> = ({ tags, lines, hero, heroLabel, heroLeft = 640, card, cta, url, ca, fadeIn = 0, fadeOutAt, fadeOut = 12 }) => {
  const frame = useCurrentFrame();
  const opacity = fadeIn ? io(frame, 0, fadeIn) : 1;
  const out = fadeOutAt ? io(frame, fadeOutAt - fadeOut, fadeOutAt) : 0;
  const rise = interpolate(frame, [0, 90], [26, 0], { extrapolateRight: "clamp" });
  const drift = Math.sin(frame / 22) * 4;
  const W = 1220;
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden", opacity, transform: `translateY(${-1080 * out}px)`, boxShadow: out > 0 ? "0 40px 80px rgba(40,25,15,.25)" : undefined }}>
      <AbsoluteFill style={{ background: `radial-gradient(42% 55% at 70% 92%, rgba(255,107,53,.42), transparent 70%), radial-gradient(38% 50% at 92% 70%, rgba(224,52,140,.30), transparent 70%), radial-gradient(30% 40% at 45% 100%, rgba(255,182,39,.30), transparent 70%)` }} />
      {/* tags */}
      <div style={{ position: "absolute", left: 120, top: 96, display: "flex", gap: 14, alignItems: "center" }}>
        {tags.map((s, i) => i === 0 ? (
          <span key={s} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />{s}</span>
        ) : (
          <span key={s} style={{ fontFamily: MONO, fontSize: 24, color: SOFT, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>{s}</span>
        ))}
      </div>
      {/* headline */}
      <div style={{ position: "absolute", left: 112, top: 178, fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, lineHeight: 1.0, letterSpacing: "-0.05em", whiteSpace: "nowrap" }}>
        <div style={{ color: INK }}>{lines[0]}</div>
        <div style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", paddingBottom: 24 }}>{lines[1]}</div>
      </div>
      {/* hero: the real app, large and tilted back, running off the bottom */}
      <div style={{ position: "absolute", left: heroLeft, top: 600 + rise, transform: "perspective(2600px) rotateX(16deg) rotateZ(-2deg)", transformOrigin: "50% 0%" }}>
        <div style={{ width: W, borderRadius: 30, background: "#FFFFFF", boxShadow: SHADOW, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "20px 28px" }}>
            <Burst size={30} />
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 27, color: INK }}>Lumeo</span>
            <span style={{ fontFamily: MONO, fontSize: 22, color: MUTED }}>· {heroLabel}</span>
          </div>
          <Img src={staticFile(hero)} style={{ display: "block", width: W, height: "auto" }} />
        </div>
      </div>
      {card ? <div style={{ position: "absolute", right: 70, top: 520 + drift, transform: "rotate(2deg)" }}>{card}</div> : null}
      {/* call to action */}
      <div style={{ position: "absolute", left: 120, bottom: ca ? 78 : 110, display: "flex", flexDirection: "column", gap: 18 }}>
        <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: INK }}>{cta}</span>
        <span style={{ alignSelf: "flex-start", fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#F4F1EA", background: INK, padding: "14px 26px", borderRadius: 14 }}>{url}</span>
        {ca ? (
          <span style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
            <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{ca}</span>
          </span>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- a recorded section in the same look ---------- */

export const AD_LEAD = 14;
export const AD_TAIL = 12;
export const AD_OVERLAP = 12;

/** A recording in public/rec/. `badge` replaces "Recorded on lumeo.technology" (say where it was recorded). */
export type Clip = { file: string; frames: number; rate?: number; trimStart?: number; trimEnd?: number; zoom?: number; origin?: string; badge?: string };
export type AdSectionProps = { label: string; title: string; accent?: string[]; chips?: string[]; clip: Clip };

export const adClipLen = (c: Clip) => Math.ceil((c.frames - (c.trimStart ?? 12) - (c.trimEnd ?? 18)) / (c.rate ?? 1));
export const adSectionLen = (s: AdSectionProps) => AD_LEAD + adClipLen(s.clip) + AD_TAIL;

/** Splits the title so the accent words (at its end) are drawn in the sunset. */
const Title: React.FC<{ text: string; accent: string[]; size: number }> = ({ text, accent, size }) => {
  const tail = accent.join(" ");
  const cut = tail && text.endsWith(tail) ? text.length - tail.length : text.length;
  return (
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.05, letterSpacing: "-0.045em", whiteSpace: "nowrap", paddingBottom: 12 }}>
      <span style={{ color: INK }}>{text.slice(0, cut)}</span>
      <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{text.slice(cut)}</span>
    </div>
  );
};

/**
 * One recorded section: tags at the top (the label with the mark, then the chips), the title at ad size with its accent
 * in the sunset, and the production recording in a light window card, tilted back a little and running off the bottom.
 */
export const AdSection: React.FC<{ s: AdSectionProps }> = ({ s }) => {
  const frame = useCurrentFrame();
  const len = adSectionLen(s);
  const out = io(frame, len - AD_OVERLAP, len);
  const k = io(frame, 0, 22);
  const CW = 1400;
  const c = s.clip;
  return (
    <AbsoluteFill style={{ background: "#F5F2EC", overflow: "hidden", transform: `translateY(${-1080 * out}px)`, boxShadow: out > 0 ? "0 40px 80px rgba(40,25,15,.25)" : undefined }}>
      <AbsoluteFill style={{ background: `radial-gradient(42% 55% at 70% 96%, rgba(255,107,53,.34), transparent 70%), radial-gradient(38% 50% at 94% 74%, rgba(224,52,140,.24), transparent 70%), radial-gradient(30% 40% at 30% 100%, rgba(255,182,39,.26), transparent 70%)` }} />
      <div style={{ position: "absolute", left: 120, top: 70, display: "flex", gap: 14, alignItems: "center" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />{s.label}</span>
        {(s.chips ?? []).map((t) => <span key={t} style={{ fontFamily: MONO, fontSize: 24, color: SOFT, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>{t}</span>)}
      </div>
      <div style={{ position: "absolute", left: 114, top: 140 }}>
        <Title text={s.title} accent={s.accent ?? []} size={104} />
      </div>
      <div style={{ position: "absolute", left: (1920 - CW) / 2, top: 300 + (1 - k) * 60, width: CW, transform: "perspective(2600px) rotateX(7deg)", transformOrigin: "50% 0%" }}>
        <div style={{ borderRadius: 26, background: "#FFFFFF", boxShadow: SHADOW, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 24px" }}>
            <Burst size={26} />
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 23, color: INK }}>Lumeo</span>
            <span style={{ flex: 1 }} />
            <span style={{ width: 10, height: 10, borderRadius: 99, background: "#FF4D4D" }} />
            <span style={{ fontFamily: MONO, fontSize: 18, color: MUTED }}>{c.badge ?? "Recorded on lumeo.technology"}{c.rate && c.rate !== 1 ? ` · ${c.rate}×` : ""}</span>
          </div>
          <div style={{ width: CW, height: Math.round((CW * 9) / 16), overflow: "hidden", background: C.ink }}>
            {/* the lead and tail play the recording just before and after the cut, so the card is never empty */}
            <Sequence layout="none">
              <OffthreadVideo src={staticFile(`rec/${c.file}`)} trimBefore={Math.max(0, (c.trimStart ?? 12) - Math.round(AD_LEAD * (c.rate ?? 1)))} trimAfter={Math.min(c.frames, c.frames - (c.trimEnd ?? 18) + Math.round(AD_TAIL * (c.rate ?? 1)))} playbackRate={c.rate ?? 1} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: c.zoom ? `scale(${c.zoom})` : undefined, transformOrigin: c.origin ?? "50% 50%" }} />
            </Sequence>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
