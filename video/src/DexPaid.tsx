import React from "react";
import { AbsoluteFill, Img, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, Burst, C, MONO, io } from "./Ad";
import { Floor, Scene, Words } from "./Teaser";
import { EndCard, Label, Para, Ticker } from "./LaunchKit";

/**
 * "Dex paid": the $LUMEO token profile on DexScreener, for X, 10 s at 30 fps, 16:9. Shows the profile header as
 * made in brand/dexscreener. No contract address, no figures, no promises.
 *
 *   npx remotion render src/index.ts DexPaid ../brand/video/lumeo-dex-paid.mp4 --codec h264 --crf 18
 */

export const DEX_PAID_FPS = 30;
export const DEX_PAID_FRAMES = 300;
const S = { title: [0, 108], header: [96, 132], end: [216, 84] } as const;

const Title: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - 2, fps, config: { damping: 12, stiffness: 120 } });
  return (
    <Scene len={S.title[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, perspective: 800 }}>
          <div style={{ transform: `scale(${0.6 + 0.4 * pop}) rotate(${(1 - pop) * -40}deg)`, opacity: pop }}>
            <Burst size={150} grow={io(frame, 0, 24)} />
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 20, opacity: io(frame, 6, 20) }}>
            <Ticker size={60} /><Label t={1} color="#A29D95" size={26}>on dexscreener</Label>
          </div>
          <Words text="Dex paid." at={12} size={170} align="center" accent={["paid."]} lh={1} />
          <Para t={io(frame, 44, 60)} align="center" width={1300}>The $LUMEO token profile is live on DexScreener.</Para>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const Header: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 18, stiffness: 80 } });
  return (
    <Scene len={S.header[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1600 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 44 }}>
          <div style={{ fontFamily: MONO, fontSize: 26, letterSpacing: "0.14em", textTransform: "uppercase", color: "#FF8A5C", opacity: io(frame, 0, 14) }}>
            Token profile · header · icon · links
          </div>
          <div style={{ width: 1500, transform: `rotateX(${(1 - s) * 20}deg) translateY(${(1 - s) * 100}px) scale(${1 + 0.03 * io(frame, 20, 130)})`, opacity: s, borderRadius: 28, overflow: "hidden", boxShadow: "0 40px 120px rgba(0,0,0,.6), 0 0 0 1px rgba(244,241,234,.12), 0 0 90px rgba(255,107,53,.25)" }}>
            <Img src={staticFile("dex/header.png")} style={{ width: "100%", display: "block" }} />
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const DexPaid: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.title[0]} durationInFrames={S.title[1]}><Title /></Sequence>
    <Sequence from={S.header[0]} durationInFrames={S.header[1]}><Header /></Sequence>
    <Sequence from={S.end[0]}><EndCard line={"Find $LUMEO on DexScreener."} accent={["DexScreener."]} /></Sequence>
  </AbsoluteFill>
);
