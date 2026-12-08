import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, spring } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT, Wordmark, io, sunsetText } from "./Ad";
import { Chip, Words } from "./Teaser";

/**
 * Shared pieces for the $LUMEO launch videos (X only, never the site). A value that is not known yet is `null` and
 * renders as a loud dashed slot carrying its constant's name, so a draft can never pass for a real figure.
 */

/** A figure, or a dashed placeholder naming the constant to fill in. */
export const Slot: React.FC<{ value: string | null; name: string; size: number; suffix?: string; t?: number; hot?: boolean }> = ({ value, name, size, suffix = "", t = 1, hot = true }) => {
  const frame = useCurrentFrame();
  if (value !== null) {
    return (
      <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.04em", lineHeight: 1, opacity: t, ...(hot ? sunsetText(frame) : { color: C.cream }) }}>
        {value}{suffix}
      </span>
    );
  }
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: size * 0.12, opacity: t, padding: `${size * 0.1}px ${size * 0.22}px`, borderRadius: size * 0.16,
      border: `${Math.max(2, size * 0.025)}px dashed ${C.amber}`, background: "rgba(255,182,39,.08)", fontFamily: MONO, fontWeight: 500,
      fontSize: Math.max(18, size * 0.3), letterSpacing: "0.04em", color: C.amber, whiteSpace: "nowrap", lineHeight: 1.1,
    }}>
      {name}{suffix ? <span style={{ opacity: 0.7 }}>{suffix}</span> : null}
    </span>
  );
};

/** A mono label in the site's eyebrow style, without a number. */
export const Label: React.FC<{ children: React.ReactNode; t?: number; color?: string; size?: number }> = ({ children, t = 1, color = "#FF8A5C", size = 22 }) => (
  <div style={{ fontFamily: MONO, fontSize: size, letterSpacing: "0.16em", textTransform: "uppercase", color, opacity: t, transform: `translateY(${(1 - t) * 10}px)` }}>{children}</div>
);

/** Muted body copy. */
export const Para: React.FC<{ children: React.ReactNode; t: number; size?: number; width?: number; align?: "left" | "center" }> = ({ children, t, size = 30, width = 760, align = "left" }) => (
  <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: size, lineHeight: 1.4, color: "#A29D95", maxWidth: width, textAlign: align, opacity: t, transform: `translateY(${(1 - t) * 14}px)` }}>{children}</div>
);

/** A dark glass panel. */
export const Panel: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; glow?: boolean }> = ({ children, style, glow }) => (
  <div style={{
    borderRadius: 26, background: "linear-gradient(180deg, rgba(31,27,25,.92), rgba(18,16,15,.92))",
    boxShadow: `inset 0 0 0 1px rgba(255,255,255,.1), 0 40px 90px -30px rgba(0,0,0,.85)${glow ? ", 0 30px 120px -30px rgba(255,107,53,.5)" : ""}`, ...style,
  }}>{children}</div>
);

/** The ticker in the moving sunset. */
export const Ticker: React.FC<{ size: number; style?: React.CSSProperties }> = ({ size, style }) => {
  const frame = useCurrentFrame();
  return <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.045em", lineHeight: 1, ...sunsetText(frame), ...style }}>$LUMEO</span>;
};

/** Small line drawings, lucide-style strokes. */
const GLYPHS = {
  flame: <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.6 1.2 2.5 2.2 2.5-1-3 0-6 .8-8z" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  swap: <><path d="M4 8h13l-3-3M20 16H7l3 3" /></>,
  vault: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="12" cy="12" r="4" /><path d="M12 8v1M12 15v1M8 12h1M15 12h1M3 18h0" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0" /><circle cx="17" cy="9" r="2.6" /><path d="M15.5 14.2A5 5 0 0 1 21 19" /></>,
  coin: <><circle cx="12" cy="12" r="8.5" /><path d="M9 9.5h4.5a1.8 1.8 0 0 1 0 3.5H10.5a1.8 1.8 0 0 0 0 3.5H15M12 7v2.5M12 16.5V17" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  shield: <path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z" />,
  eye: <><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  reply: <path d="M10 8L4 13l6 5M4 13h10a6 6 0 0 1 6 6" />,
  up: <path d="M12 20V5M6 11l6-6 6 6" />,
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
};
export type GlyphName = keyof typeof GLYPHS;

export const Glyph: React.FC<{ name: GlyphName; size?: number; color?: string; stroke?: number }> = ({ name, size = 28, color = C.cream, stroke = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">{GLYPHS[name]}</svg>
);

/** A glyph in a soft ember tile. */
export const GlyphTile: React.FC<{ name: GlyphName; size?: number; tone?: "ember" | "green" | "amber" }> = ({ name, size = 64, tone = "ember" }) => {
  const col = tone === "green" ? C.green : tone === "amber" ? C.amber : "#FF8A5C";
  const bg = tone === "green" ? "rgba(61,220,151,.12)" : tone === "amber" ? "rgba(255,182,39,.1)" : "rgba(255,107,53,.12)";
  const ring = tone === "green" ? "rgba(61,220,151,.35)" : tone === "amber" ? "rgba(255,182,39,.35)" : "rgba(255,107,53,.35)";
  return (
    <span style={{ display: "grid", placeItems: "center", width: size, height: size, borderRadius: size * 0.28, background: bg, boxShadow: `inset 0 0 0 1px ${ring}`, flexShrink: 0 }}>
      <Glyph name={name} size={size * 0.5} color={col} />
    </span>
  );
};

/** The closing card: the mark, the ticker, a line, and the handle. */
export const EndCard: React.FC<{ line: string; accent?: string[]; note?: string; chip?: string; ca?: string | null }> = ({ line, accent = [], note, chip = "$LUMEO · Robinhood Chain", ca }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: io(frame, 0, 14) }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, transform: `scale(${0.94 + 0.06 * s})`, opacity: s }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <Burst size={96} grow={io(frame, 2, 26)} />
          <Wordmark size={92} />
        </div>
        <div style={{ textAlign: "center", perspective: 800 }}>
          <Words text={line} at={10} size={72} align="center" accent={accent} />
        </div>
        <Chip t={io(frame, 26, 40)} tone="hot" style={{ fontSize: 26, padding: "14px 30px" }}>{chip}</Chip>
        <div style={{ fontFamily: MONO, fontSize: 21, letterSpacing: "0.08em", color: "#A29D95", opacity: io(frame, 40, 54), textAlign: "center", maxWidth: 1200 }}>
          {note ?? "Official links only from @lumeotechnology"}
        </div>
        {ca ? (
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 22px 8px 8px", borderRadius: 999, background: "rgba(20,18,17,.9)", boxShadow: "0 0 0 1px rgba(255,255,255,.12)", opacity: io(frame, 30, 44), transform: `translateY(${(1 - io(frame, 30, 46)) * 14}px)` }}>
            <span style={{ padding: "6px 14px", borderRadius: 999, background: "linear-gradient(90deg,#FFB02E,#FF6B35 40%,#E0338A 75%,#8B3FE0)", fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 26, color: C.cream, letterSpacing: "0.02em" }}>{ca}</span>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/** A draft stamp in the corner while any placeholder is still empty, so an unfinished render is obvious. */
export const DraftStamp: React.FC<{ missing: string[] }> = ({ missing }) => {
  if (missing.length === 0) return null;
  return (
    <div style={{
      position: "absolute", right: 28, top: 24, padding: "10px 16px", borderRadius: 12, border: `2px dashed ${C.amber}`, background: "rgba(11,10,10,.8)",
      fontFamily: MONO, fontSize: 17, letterSpacing: "0.06em", color: C.amber, maxWidth: 520, lineHeight: 1.35,
    }}>
      DRAFT · fill in: {missing.join(", ")}
    </div>
  );
};
