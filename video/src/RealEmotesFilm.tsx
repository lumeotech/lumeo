import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { MONO } from "./Ad";
import { Ground, lift, pop, Sheen, TopLight } from "./Finish";
import { REAL_FRAMES, RealFilm, type Look, type Shot, type Take } from "./RealParts";
import data from "./real-emotes-takes.json";

/**
 * Film 29, /emotes (emote pack): 25 s, 16:9. Recorded on the live site by scripts/record-real-emotes.mjs with the
 * made-up Kestrow kit: the twelve emotes moving with their 28 px checks, the chat preview, the pack made and checked,
 * the ZIP downloaded (its files were read back there). Its look is "candy glass": a pale lilac ground with a fine dot
 * grid lit from the top left, the recording in a thick frosted-glass slab with a lilac rim light and a little tab
 * naming the chat size, and every cut a grid of glossy rounded tiles in the kit's colours that pops in and out like a
 * sheet of emotes. The glossy coin is the only 3D. scripts/real-films-music.mjs emotes scores the same cuts.
 */
export const EMOTES_FRAMES = REAL_FRAMES;
const INK = "#1D1640", LILAC = "#C9C0F2";
const { takes } = data as unknown as { takes: Record<string, Take> };

const Lilac: Look["Ground"] = ({ at = "40% 30%", children }) => (
  <Ground base={LILAC} light="#F4F1FF" edge="#8E83C6" at={at} pattern="radial-gradient(circle, rgba(45,30,110,.16) 1.6px, transparent 2px)" patternSize="26px 26px" grain={0.05} vignette={0.28}>
    {children}
  </Ground>
);

/** A frosted glass slab: a thick see-through rim with a bright top edge, a tab on top, the screen sunk inside. */
const Slab: Look["Frame"] = ({ children, on, sheen }) => {
  const b = 20;
  return (
    <div style={{ position: "absolute", inset: -b, borderRadius: 40, background: "linear-gradient(160deg, rgba(255,255,255,.75) 0%, rgba(240,236,255,.42) 40%, rgba(214,206,250,.5) 100%)", backdropFilter: "blur(10px)", boxShadow: `inset 0 2px 0 rgba(255,255,255,.95), inset 0 0 0 1.5px rgba(255,255,255,.7), inset 0 -3px 0 rgba(120,100,210,.25), ${lift("rgba(60,40,140,.28)", 1.1)}` }}>
      <div style={{ position: "absolute", left: 40, top: -40, height: 40, padding: "0 20px", display: "flex", alignItems: "center", gap: 10, borderRadius: "16px 16px 0 0", background: "linear-gradient(180deg, rgba(255,255,255,.85), rgba(244,241,255,.7))", boxShadow: "inset 0 1.5px 0 #fff" }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: on ? "#3DDC97" : "#FF6A3D" }} />
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: INK }}>{on ? "PACK · DISCORD · TWITCH · TELEGRAM" : "LUMEO.TECHNOLOGY/EMOTES"}</span>
      </div>
      <div style={{ position: "absolute", inset: b, borderRadius: 22, overflow: "hidden", background: "#000", boxShadow: "0 0 0 1.5px rgba(40,20,110,.35)" }}>
        {children}
        <TopLight strength={0.08} />
        <Sheen p={sheen} strength={0.1} width={20} />
      </div>
    </div>
  );
};

/** The cut: a sheet of glossy rounded tiles in the kit's colours pops in over the shot, then out on the next. */
const HALF = 8, COLS = 10, ROWS = 6, TILES = ["#FF6A3D", "#5BD6C0", "#F7F2EA", "#14112B", "#9D8CF0"];
const TilePop: Look["Cut"] = ({ at }) => {
  const f = useCurrentFrame() - at;
  if (f < -HALF - 2 || f > HALF + 12) return null;
  const w = 1920 / COLS, h = 1080 / ROWS;
  return (
    <AbsoluteFill>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = i % COLS, r = Math.floor(i / COLS), lag = ((c + r) / (COLS + ROWS)) * 5;
        const inK = Math.min(1, pop(f + HALF, lag, 30, 260, 16) * 1.0), outK = f > 0 ? pop(f, lag, 30, 220, 20) : 0, k = Math.max(0, inK - outK);
        if (k <= 0.01) return null;
        const col = TILES[(c * 3 + r * 7) % TILES.length];
        return (
          <div key={i} style={{ position: "absolute", left: c * w - 1, top: r * h - 1, width: w + 2, height: h + 2, display: "grid", placeItems: "center" }}>
            <div style={{ width: (w + 30) * k, height: (h + 30) * k, borderRadius: 30 * k, background: `linear-gradient(160deg, rgba(255,255,255,.5), rgba(255,255,255,0) 45%), ${col}`, boxShadow: "inset 0 2px 0 rgba(255,255,255,.6), inset 0 -4px 0 rgba(0,0,0,.18)" }} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const LOOK: Look = {
  // Every word on the lilac stands at least 4.5:1 against its brightest patch (relative luminance about 0.81).
  Ground: Lilac, Frame: Slab, Cut: TilePop, light: true, ink: INK, muted: "rgba(29,22,64,.76)", kicker: "#5133C4",
  sun: "linear-gradient(120deg, #B23A0A, #B0136A 50%, #6D28D9)", tint: "rgba(60,40,140,.28)",
  plate: { background: "linear-gradient(170deg, #FFFFFF 0%, #F3F0FF 60%, #E6E0FF 100%)", boxShadow: `inset 0 1.5px 0 #fff, inset 0 0 0 1px rgba(60,40,140,.08), ${lift("rgba(60,40,140,.25)", 0.6)}` },
};

// Both takes are 1440 x 900 CSS px (recorded at 2x). Views are in CSS px.
export const SHOTS: Shot[] = [
  { len: 120, take: "grid", from: 0, rate: 1, views: [[0, 120, 64, 1080], [70, 130, 70, 1040, 40]], kicker: "Your kit", chip: "Twelve emotes from one logo" },
  { len: 120, take: "grid", from: 110, rate: 0.9, views: [[0, 140, 80, 1000], [36, 140, 160, 760, 60]], kicker: "28 px", chip: "Each one checked at chat size" },
  { len: 90, take: "grid", from: 250, rate: 1.0, views: [[0, 130, 40, 1020], [24, 140, 70, 580, 45]], kicker: "In a chat", chip: "Dark chat and light, at real size" },
  { len: 90, take: "pack", from: 5, rate: 1.4, views: [[0, 140, 60, 1100]], tally: true, kicker: "The pack", chip: "Discord, Twitch and Telegram" },
  { len: 105, take: "pack", from: 575, rate: 1, views: [[0, 130, 90, 1020], [40, 140, 150, 720, 40]], tally: true, kicker: "70 files", chip: "Every file under its limit" },
];

export const RealEmotesFilm: React.FC = () => (
  <RealFilm look={LOOK} dir="real-emotes" takes={takes} audio="lumeo-real-emotes.wav"
    open={{ len: 105, kicker: "Lumeo · emote pack", lines: ["Most community emotes are a logo", "shrunk to 28 pixels until it's a smudge."], size: 80 }}
    shots={SHOTS}
    end={{ lines: ["Your logo,", "in every chat."], path: "emotes", note: "Twelve emotes. Discord, Twitch, Telegram. Every file checked." }} />
);
