import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { MONO } from "./Ad";
import { Ground, lift, Sheen, TopLight } from "./Finish";
import { REAL_FRAMES, RealFilm, lin, type Look, type Shot, type Take } from "./RealParts";
import data from "./real-check-takes.json";

/**
 * Film 31, /check (brand check): 25 s, 16:9. Recorded on the live site by scripts/record-real-check.mjs, on Lumeo's own
 * brand only: a look-alike account (@lumeotechnoIogy, a capital I for the l) that no project lists, then Lumeo's real
 * account and how Lumeo knows it is Lumeo's. Contract addresses on the page stay out of the crops. Its look is
 * "evidence desk": warm sandstone with fine engraved guilloche lines lit from the top left, the recording in a polished
 * chrome browser window, and every cut a loupe: a dark lens with a chrome ring closing to a point and opening again.
 * The glossy coin is the only 3D. scripts/real-films-music.mjs check scores the same cuts.
 */
export const CHECK_FRAMES = REAL_FRAMES;
const SAND = "#D9CDB8", INK = "#2A2118";
const { takes } = data as unknown as { takes: Record<string, Take> };

const Desk: Look["Ground"] = ({ at = "35% 28%", children }) => (
  <Ground base={SAND} light="#FBF6EC" edge="#9C8B70" at={at} grain={0.06} vignette={0.3}
    pattern="repeating-radial-gradient(circle at 18% 120%, rgba(90,66,36,.13) 0 1px, transparent 1px 9px), repeating-radial-gradient(circle at 82% -20%, rgba(90,66,36,.08) 0 1px, transparent 1px 9px)" patternSize="auto">
    {children}
  </Ground>
);

/** A browser window in polished chrome: a bright bevelled rim, a slim bar with the address, the page under it. */
const Window: Look["Frame"] = ({ children, on, sheen }) => {
  const rim = 6, bar = 44;
  return (
    <div style={{ position: "absolute", left: -rim, right: -rim, top: -(rim + bar), bottom: -rim, borderRadius: 24, padding: rim, background: "linear-gradient(155deg, #FFFFFF 0%, #A9ADB3 26%, #EEF0F2 48%, #6C7178 74%, #D3D6DA 100%)", boxShadow: lift("rgba(70,50,20,.32)", 1.1) }}>
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 19, overflow: "hidden", background: "#0B0A0A" }}>
        <div style={{ height: bar, display: "flex", alignItems: "center", gap: 18, padding: "0 20px", background: "linear-gradient(180deg, #2B2826, #151312)", boxShadow: "inset 0 -1px 0 rgba(255,255,255,.06)" }}>
          <div style={{ display: "flex", gap: 8 }}>{["#5A5550", "#5A5550", "#5A5550"].map((c, i) => <span key={i} style={{ width: 12, height: 12, borderRadius: 6, background: c }} />)}</div>
          <div style={{ flex: 1, maxWidth: 560, margin: "0 auto", height: 28, borderRadius: 14, background: "rgba(255,255,255,.07)", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, fontFamily: MONO, fontSize: 16, letterSpacing: "0.06em", color: "rgba(244,241,234,.75)" }}>
            <span style={{ width: 8, height: 8, borderRadius: 4, background: on ? "#3DDC97" : "#E0A84A" }} />lumeo.technology/check
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: bar, bottom: 0, overflow: "hidden" }}>
          {children}
          <TopLight strength={0.06} />
          <Sheen p={sheen} strength={0.1} width={20} />
        </div>
      </div>
    </div>
  );
};

/** The cut: a loupe. A dark lens with a chrome ring closes over the shot to a point, then opens on the next. */
const HALF = 9;
const Loupe: Look["Cut"] = ({ at }) => {
  const f = useCurrentFrame() - at;
  if (f < -HALF || f > HALF) return null;
  const k = f < 0 ? 1 - lin(f, -HALF, 0) : lin(f, 0, HALF), e = k * k * (3 - 2 * k), r = 30 + e * 1150;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, transparent ${r}px, #F4EDE0 ${r + 2}px, #A6A9AE ${r + 10}px, #FFFFFF ${r + 16}px, #6F737A ${r + 26}px, #1A1512 ${r + 30}px, #0C0A08 100%)` }} />
  );
};

const LOOK: Look = {
  Ground: Desk, Frame: Window, Cut: Loupe, light: true, ink: INK, muted: "rgba(42,33,24,.62)", kicker: "#9A5B1E", tint: "rgba(70,50,20,.3)",
  plate: { background: "linear-gradient(170deg, #FFFDF8 0%, #F4EEE2 55%, #E8DFCF 100%)", boxShadow: `inset 0 1.5px 0 #fff, inset 0 0 0 1px rgba(70,50,20,.08), ${lift("rgba(70,50,20,.28)", 0.6)}` },
};

// The takes are 1440 x 900 CSS px (recorded at 2x). Views are in CSS px. The real answer's token row (with the contract)
// starts at y 559 in the brand take, so its views end above it. The image check stays off screen (its examples are burn
// figures): it is named in one caption only. The loading waits between a click and an answer are cut out.
export const SHOTS: Shot[] = [
  { len: 75, take: "brand", from: 30, rate: 1, views: [[0, 140, 70, 1000], [30, 150, 150, 820, 35]], kicker: "Look-alike", chip: "One l swapped for a capital I" },
  { len: 115, take: "brand", from: 245, rate: 1, views: [[0, 150, 150, 820], [40, 150, 190, 790, 40]], kicker: "Look-alike", chip: "No project lists it. Lumeo can't tell whose it is." },
  { len: 65, take: "brand", from: 360, rate: 1, views: [[0, 150, 150, 820]], kicker: "The real one", chip: "Now the real @lumeotechnology" },
  { len: 120, take: "brand", from: 465, rate: 1, views: [[0, 150, 110, 780]], tally: true, kicker: "The real one", chip: "This is Lumeo's own account" },
  { len: 145, take: "brand", from: 478, rate: 0.75, views: [[0, 162, 211, 600]], tally: true, kicker: "How it knows", chip: "Named on its own website" },
];

export const RealCheckFilm: React.FC = () => (
  <RealFilm look={LOOK} dir="real-check" takes={takes} audio="lumeo-real-check.wav"
    open={{ len: 105, kicker: "Lumeo · brand check", lines: ["Someone is posting with a brand you know.", "Is it really them?"], size: 80 }}
    shots={SHOTS}
    end={{ lines: ["Whose brand", "is it, really?"], path: "check", note: "Got a screenshot instead? Drop it in, it checks the figures. No account, no wallet." }} />
);
