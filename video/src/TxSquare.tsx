import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, C, DISPLAY, MONO, io } from "./Ad";
import { Floor } from "./Teaser";
import { EndCard } from "./LaunchKit";

/**
 * "One transaction hash in, this visual out", for X, 15 s at 30 fps, 1:1 (a square takes more of the feed than 16:9).
 * Frame 0 is already the finished visual with the hook line, so the thumbnail X picks is the strongest frame.
 * Footage: b12-square.mp4, a real request to lumeo.technology/api/v1/layouts with a real past burn tx (format square,
 * kit midnight), recorded 2026-12-08; the still is that recording's last frame. No contract address.
 *
 *   npx remotion render src/index.ts TxSquare ../brand/video/lumeo-tx-to-visual-1x1.mp4 --codec h264 --crf 18
 */

export const TX_SQUARE_FPS = 30;
export const TX_SQUARE_FRAMES = 450;
const CLIP = "rec/b12-square.mp4";
const S = { hook: [0, 78], term: [70, 190], visual: [252, 126], end: [370, 80] } as const;

const Badge: React.FC<{ t: number; children: React.ReactNode }> = ({ t, children }) => (
  <div style={{ position: "absolute", right: 36, bottom: 36, display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", borderRadius: 999, background: "rgba(11,10,10,.78)", border: "1px solid rgba(244,241,234,.14)", fontFamily: MONO, fontSize: 21, color: C.cream, opacity: t }}>
    <span style={{ width: 10, height: 10, borderRadius: 5, background: "#FF5A4E" }} />{children}
  </div>
);

const Caption: React.FC<{ t: number; step: string; children: React.ReactNode }> = ({ t, step, children }) => (
  <div style={{ position: "absolute", left: 56, right: 56, bottom: 120, opacity: t, transform: `translateY(${(1 - t) * 24}px)` }}>
    <div style={{ fontFamily: MONO, fontSize: 24, letterSpacing: "0.14em", color: "#FF8A5C", marginBottom: 14 }}>{step}</div>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, lineHeight: 1.04, letterSpacing: "-0.03em", color: C.cream }}>{children}</div>
  </div>
);

/** Frame 0: the finished visual, full bleed, with the hook. Nothing fades in, so the first frame is the poster. */
const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const out = io(frame, 60, 78);
  return (
    <AbsoluteFill style={{ opacity: 1 - out }}>
      <div style={{ position: "absolute", left: 60, right: 60, top: 54, textAlign: "center" }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 74, lineHeight: 1.02, letterSpacing: "-0.035em", color: C.cream }}>
          Made from <span style={{ backgroundImage: "linear-gradient(90deg,#FFB02E,#FF6B35 40%,#E0338A 75%,#8B3FE0)", WebkitBackgroundClip: "text", color: "transparent" }}>one transaction hash.</span>
        </div>
        <div style={{ fontFamily: MONO, fontSize: 25, color: "#A29D95", marginTop: 16 }}>No design tool. One API request.</div>
      </div>
      <div style={{ position: "absolute", left: (1080 - 720) / 2, top: 318, width: 720, height: 720, borderRadius: 26, overflow: "hidden", transform: `scale(${1 + 0.04 * (frame / 78)})`, boxShadow: "0 40px 110px rgba(0,0,0,.6), 0 0 0 1px rgba(244,241,234,.14), 0 0 80px rgba(61,220,151,.18)" }}>
        <Img src={staticFile("x/tx-visual.png")} style={{ width: "100%", height: "100%", display: "block" }} />
      </div>
    </AbsoluteFill>
  );
};

const Terminal: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 200 } });
  // The clip's answer lands at about 3.5 s; the second caption follows it.
  const first = io(frame, 6, 18) * (1 - io(frame, 100, 112));
  const second = io(frame, 112, 124);
  return (
    <AbsoluteFill style={{ opacity: s * (1 - io(frame, 176, 190)) }}>
      <OffthreadVideo src={staticFile(CLIP)} trimBefore={0} trimAfter={196} muted style={{ width: "100%", height: "100%" }} />
      <Caption t={first} step="STEP 1">Paste a transaction hash.</Caption>
      <Caption t={second} step="STEP 2">The burn is read from Robinhood Chain.</Caption>
      <Badge t={io(frame, 4, 16)}>Live request to lumeo.technology</Badge>
    </AbsoluteFill>
  );
};

const Visual: React.FC = () => {
  const frame = useCurrentFrame();
  const z = interpolate(frame, [0, 126], [1.06, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: io(frame, 0, 12) * (1 - io(frame, 112, 126)), transform: `scale(${z})` }}>
      <OffthreadVideo src={staticFile(CLIP)} trimBefore={250} trimAfter={420} muted style={{ width: "100%", height: "100%" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 140, background: "linear-gradient(to bottom, rgba(8,8,8,.7), rgba(8,8,8,0))" }} />
      <div style={{ position: "absolute", left: 56, top: 40, fontFamily: MONO, fontSize: 24, letterSpacing: "0.14em", color: "#FF8A5C", opacity: io(frame, 8, 20) }}>STEP 3 · ON BRAND, NUMBER EXACT</div>
      <Badge t={io(frame, 10, 22)}>burn.svg, as the API returned it</Badge>
    </AbsoluteFill>
  );
};

export const TxSquare: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.term[0]} durationInFrames={S.term[1]}><Terminal /></Sequence>
    <Sequence from={S.visual[0]} durationInFrames={S.visual[1]}><Visual /></Sequence>
    <Sequence from={S.end[0]}><EndCard line={"One hash in. On brand out."} accent={["On", "brand"]} chip="lumeo.technology/docs" /></Sequence>
    <Sequence from={S.hook[0]} durationInFrames={S.hook[1]}><Hook /></Sequence>
  </AbsoluteFill>
);
