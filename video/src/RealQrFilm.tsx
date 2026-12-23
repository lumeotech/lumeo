import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { MONO } from "./Ad";
import { Ground, lift, Sheen, TopLight } from "./Finish";
import { REAL_FRAMES, RealFilm, lin, type Look, type Shot, type Take } from "./RealParts";
import data from "./real-qr-takes.json";

/**
 * Film 30, /qr (brand QR): 25 s, 16:9. Recorded on the live site by scripts/record-real-qr.mjs with the made-up
 * Kestrow kit: a link typed, modules in the logo's shape, the read-back saying it scans, the sticker and the poster,
 * then Save PNG and Save SVG (both files were decoded there with jsQR). Its look is "cutting mat": a deep teal mat with
 * its printed grid lit from above, the recording on a glossy tablet with an aluminium rim and a camera dot, and every
 * cut a scanner's light bar sweeping across the frame. The glossy coin is the only 3D.
 * scripts/real-films-music.mjs qr scores the same cuts.
 */
export const QR_FRAMES = REAL_FRAMES;
const TEAL = "#0B3B3A", MINT = "#8FF5D2", CREAM = "#EEF7F2";
const { takes } = data as unknown as { takes: Record<string, Take> };

const Mat: Look["Ground"] = ({ at = "50% 34%", children }) => (
  <Ground base={TEAL} light="#1C6A64" edge="#03100F" at={at} grain={0.07} vignette={0.46}
    pattern="linear-gradient(rgba(190,255,235,.16) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(190,255,235,.16) 1.5px, transparent 1.5px), linear-gradient(rgba(190,255,235,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(190,255,235,.06) 1px, transparent 1px)"
    patternSize="120px 120px, 120px 120px, 24px 24px, 24px 24px">
    {children}
  </Ground>
);

/** A tablet in landscape: an aluminium rim, a glossy black bezel with a camera dot, the screen sunk in. */
const Tablet: Look["Frame"] = ({ children, on, sheen }) => {
  const rim = 5, b = 30;
  return (
    <div style={{ position: "absolute", inset: -(rim + b), borderRadius: 54, padding: rim, background: "linear-gradient(160deg, #F2F5F4 0%, #9AA3A1 30%, #E4E9E7 52%, #5E6765 78%, #C9D0CE 100%)", boxShadow: lift("rgba(0,20,18,.6)", 1.1) }}>
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 49, background: "linear-gradient(170deg, #1B1E1E 0%, #0A0C0C 50%, #030404 100%)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.06)" }}>
        <span style={{ position: "absolute", left: 12, top: "50%", width: 8, height: 8, marginTop: -4, borderRadius: 4, background: "radial-gradient(circle at 35% 35%, #4A6A80, #0A1218 70%)" }} />
        <div style={{ position: "absolute", inset: b, borderRadius: 12, overflow: "hidden", background: "#000" }}>
          {children}
          <TopLight strength={0.07} />
          <Sheen p={sheen} strength={0.12} width={18} />
        </div>
        <div style={{ position: "absolute", right: 46, bottom: 7, fontFamily: MONO, fontSize: 15, letterSpacing: "0.14em", color: on ? MINT : "rgba(238,247,242,.35)" }}>{on ? "READ BACK · SCANS" : "LUMEO.TECHNOLOGY/QR"}</div>
      </div>
    </div>
  );
};

/** The cut: a scanner bar sweeps left to right laying the mat over the shot, then sweeps on and lifts it off the next. */
const HALF = 9;
const ScanBar: Look["Cut"] = ({ at }) => {
  const f = useCurrentFrame() - at;
  if (f < -HALF || f > HALF) return null;
  const closing = f < 0, k = closing ? lin(f, -HALF, 0) : lin(f, 0, HALF), e = k * k * (3 - 2 * k), x = e * 2020 - 50;
  const left = closing ? 0 : x, right = closing ? x : 1920;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 0, bottom: 0, left, width: Math.max(0, right - left), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: -left, top: 0, width: 1920, height: 1080 }}><Mat><span /></Mat></div>
      </div>
      <div style={{ position: "absolute", top: 0, bottom: 0, left: x - 7, width: 14, background: `linear-gradient(90deg, transparent, ${MINT} 35%, #FFFFFF 50%, ${MINT} 65%, transparent)`, boxShadow: `0 0 40px 10px rgba(143,245,210,.55), 0 0 120px 30px rgba(143,245,210,.25)` }} />
    </AbsoluteFill>
  );
};

const LOOK: Look = {
  Ground: Mat, Frame: Tablet, Cut: ScanBar, ink: CREAM, muted: "rgba(238,247,242,.62)", kicker: MINT, tint: "rgba(0,20,18,.6)",
  plate: { background: "linear-gradient(170deg, #134A47 0%, #0B302E 55%, #061B1A 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.2), inset 0 0 0 1px rgba(143,245,210,.16), ${lift("rgba(0,20,18,.6)", 0.6)}` },
};

// Both takes are 1440 x 900 CSS px (recorded at 2x). Views are in CSS px.
export const SHOTS: Shot[] = [
  { len: 120, take: "make", from: 10, rate: 1, views: [[0, 150, 60, 1140], [70, 170, 64, 1100, 50]], kicker: "Read back", chip: "Checked before you can save" },
  { len: 105, take: "make", from: 118, rate: 1, views: [[0, 690, 66, 620], [52, 690, 380, 620, 40]], tally: true, kicker: "Logo shape", chip: "Modules in your logo's shape" },
  { len: 85, take: "make", from: 190, rate: 1, views: [[0, 700, 70, 600]], tally: true, kicker: "Sticker", chip: "Read again as a sticker" },
  { len: 105, take: "poster", from: 10, rate: 1, views: [[0, 150, 60, 1140], [62, 700, 66, 600, 40]], kicker: "Poster", chip: "Your call to action on top" },
  { len: 105, take: "poster", from: 140, rate: 1.1, views: [[0, 500, 200, 900]], tally: true, kicker: "Saved", chip: "SVG or PNG, the code that passed" },
];

export const RealQrFilm: React.FC = () => (
  <RealFilm look={LOOK} dir="real-qr" takes={takes} audio="lumeo-real-qr.wav"
    open={{ len: 105, kicker: "Lumeo · brand QR", lines: ["A styled QR code is a gamble.", "You find out at the print shop."] }}
    shots={SHOTS}
    end={{ lines: ["Your brand on the code.", "It still scans."], path: "qr", note: "Read back in your browser before you save. SVG or PNG." }} />
);
