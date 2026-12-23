import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { MONO } from "./Ad";
import { Ground, lift, Sheen, TopLight } from "./Finish";
import { REAL_FRAMES, RealFilm, type Look, type Shot, type Take } from "./RealParts";
import data from "./real-stage-takes.json";

/**
 * Film 28, /stage (brand stage for streams): 25 s, 16:9. Recorded on the live site by scripts/record-real-stage.mjs with
 * the made-up Kestrow kit: the setup page (name, topic, start time, the four scenes, the OBS link copied), then the
 * copied link opened alone in a browser with no storage, as OBS opens it, switching scenes with keys 1 to 4.
 * Its look is "control room": a deep wine room with an acoustic-slat wall lit from above, the recording on a glossy
 * broadcast monitor with a tally lamp that goes red when the stage is on air, and every cut a set of shutter slats
 * closing and opening. The glossy coin is the only 3D. scripts/real-films-music.mjs stage scores the same cuts.
 */
export const STAGE_FRAMES = REAL_FRAMES;
const WINE = "#22090F", TALLY = "#FF3B4E", CREAM = "#F6EFE8";
const { takes } = data as unknown as { takes: Record<string, Take> };

const Room: Look["Ground"] = ({ at = "55% 38%", children }) => (
  <Ground base={WINE} light="#62202D" edge="#070203" at={at} pattern="repeating-linear-gradient(90deg, rgba(255,214,214,.07) 0 2px, transparent 2px 22px)" patternSize="auto" grain={0.08} vignette={0.5}>
    {/* a strip light along the ceiling, falling off down the slats */}
    <div style={{ position: "absolute", left: "12%", right: "12%", top: 0, height: 3, background: "linear-gradient(90deg, transparent, rgba(255,226,220,.6), transparent)" }} />
    <div style={{ position: "absolute", left: "8%", right: "8%", top: 0, height: 260, background: "linear-gradient(180deg, rgba(255,210,200,.10), transparent)", WebkitMaskImage: "linear-gradient(90deg, transparent, #000 25%, #000 75%, transparent)", maskImage: "linear-gradient(90deg, transparent, #000 25%, #000 75%, transparent)" }} />
    {children}
  </Ground>
);

/** A broadcast monitor: a thick glossy black bezel with a chrome rim, a chin with its label and a tally lamp. */
const Monitor: Look["Frame"] = ({ children, on, sheen }) => {
  const f = useCurrentFrame(), b = 22, chin = 46, lamp = on ? 0.75 + 0.25 * Math.sin(f / 5) : 0;
  return (
    <div style={{ position: "absolute", inset: `-${b}px -${b}px -${b + chin}px -${b}px`, borderRadius: 26, background: "linear-gradient(170deg, #2C2A2D 0%, #131215 40%, #060607 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.22), inset 0 0 0 1px rgba(255,255,255,.08), 0 0 0 1.5px rgba(255,230,230,.10), ${lift("rgba(20,2,6,.65)", 1.1)}` }}>
      <div style={{ position: "absolute", left: b, top: b, right: b, bottom: b + chin, borderRadius: 8, overflow: "hidden", background: "#000", boxShadow: "0 0 0 2px #000" }}>
        {children}
        <TopLight strength={0.07} />
        <Sheen p={sheen} strength={0.1} width={22} />
        <div style={{ position: "absolute", inset: 0, borderRadius: 8, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08), inset 0 -60px 120px rgba(0,0,0,.12)" }} />
      </div>
      <div style={{ position: "absolute", left: b + 6, right: b + 6, bottom: 12, height: 26, display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ width: 14, height: 14, borderRadius: 7, background: on ? TALLY : "#3A2A2D", boxShadow: on ? `0 0 ${10 + 14 * lamp}px ${3 + 4 * lamp}px rgba(255,59,78,${0.45 * lamp}), inset 0 1px 0 rgba(255,255,255,.5)` : "inset 0 1px 0 rgba(255,255,255,.2)" }} />
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 18, letterSpacing: "0.14em", color: on ? "#FFB3BB" : "rgba(246,239,232,.45)" }}>{on ? "ON AIR · OBS BROWSER SOURCE" : "PREVIEW · LUMEO.TECHNOLOGY/STAGE"}</span>
        <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 18, letterSpacing: "0.12em", color: "rgba(246,239,232,.35)" }}>1920 × 1080</span>
      </div>
    </div>
  );
};

/** The cut: twelve dark glossy slats close over the shot top to bottom, then open on the next. */
const HALF = 8, SLATS = 12;
const Shutter: Look["Cut"] = ({ at }) => {
  const f = useCurrentFrame() - at;
  if (f < -HALF - 3 || f > HALF + 3) return null;
  const h = 1080 / SLATS;
  return (
    <AbsoluteFill>
      {Array.from({ length: SLATS }, (_, i) => {
        const lag = (i / SLATS) * 4, close = Math.min(1, Math.max(0, (f + HALF - lag) / (HALF - 3))), open = Math.min(1, Math.max(0, (f - lag) / (HALF - 3)));
        const k = open > 0 ? 1 - open : close;
        if (k <= 0) return null;
        return <div key={i} style={{ position: "absolute", left: 0, right: 0, top: i * h, height: h + 1, transform: `scaleY(${k})`, transformOrigin: open > 0 ? "50% 0%" : "50% 100%", background: "linear-gradient(180deg, #4A1A24 0%, #200A0F 45%, #0B0305 100%)", boxShadow: "inset 0 2px 0 rgba(255,214,214,.22), inset 0 -1px 0 rgba(0,0,0,.6)" }} />;
      })}
    </AbsoluteFill>
  );
};

const LOOK: Look = {
  Ground: Room, Frame: Monitor, Cut: Shutter, ink: CREAM, muted: "rgba(246,239,232,.62)", kicker: "#FF8C97", tint: "rgba(20,2,6,.6)",
  plate: { background: "linear-gradient(170deg, #34151C 0%, #1A080C 50%, #0C0406 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.07), ${lift("rgba(20,2,6,.6)", 0.6)}` },
};

// The setup take is 1440 x 900 CSS px (recorded at 2x), the show take 1920 x 1080. Views are in CSS px.
export const SHOTS: Shot[] = [
  { len: 135, take: "setup", from: 12, rate: 1.45, views: [[0, 80, 70, 1300], [40, 400, 200, 1040, 70]], kicker: "Setup", chip: "Your kit, your name, your topic" },
  { len: 120, take: "setup", from: 222, rate: 1.7, views: [[0, 72, 112, 892]], kicker: "Scenes", chip: "Starting soon, live, be right back, ending" },
  { len: 90, take: "setup", from: 510, rate: 1.0, views: [[0, 580, 230, 860], [48, 440, 330, 1000, 30]], kicker: "One link", chip: "Copy it into OBS or Streamlabs" },
  { len: 90, take: "show", from: 50, rate: 1.25, views: [[0, 0, 0, 1920]], tally: true, kicker: "The link alone", chip: "A countdown, then live with a lower third" },
  { len: 90, take: "show", from: 185, rate: 1.9, views: [[0, 0, 0, 1920]], tally: true, kicker: "Keys 1 to 4", chip: "Switch scenes mid-stream. No sign-in." },
];

export const RealStageFilm: React.FC = () => (
  <RealFilm look={LOOK} dir="real-stage" takes={takes} audio="lumeo-real-stage.wav"
    open={{ len: 105, kicker: "Lumeo · brand stage for streams", lines: ["Your stream has a brand.", "Your starting screen doesn't."] }}
    shots={SHOTS}
    end={{ lines: ["Your brand on", "every stream."], path: "stage", note: "Four scenes, a countdown, one link. No sign-in." }} />
);
