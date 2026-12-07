import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, Burst, C, DISPLAY, MONO, io } from "./Ad";
import { Chip, Floor, Scene, Tick, Words } from "./Teaser";
import { DexHeader } from "./Dex";
import { EndCard, Glyph, Label, Panel, Ticker } from "./LaunchKit";

/**
 * "Dex paid": the X post for the $LUMEO DexScreener profile, 14 s at 30 fps, 16:9. It shows the profile images made in
 * Dex.tsx in a plain card of our own (not DexScreener's interface or logo). No CA, no price, no figures: the post text
 * carries the CA and the chart link.
 */

export const DEX_FPS = 30;
export const DEX_FRAMES = 420;
const S = { hook: [0, 110], profile: [100, 210], end: [300, 120] } as const;

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 30, fps, config: { damping: 12, stiffness: 120 } });
  return (
    <Scene len={S.hook[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, perspective: 900 }}>
          <Label t={io(frame, 0, 14)}>DexScreener profile</Label>
          <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
            <Words text="Dex paid." at={6} size={190} accent={["paid"]} />
            <div style={{ transform: `scale(${s})`, filter: "drop-shadow(0 10px 40px rgba(61,220,151,.45))" }}><Tick s={1} size={150} /></div>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 18, opacity: io(frame, 40, 56) }}>
            <Ticker size={56} />
            <span style={{ fontFamily: MONO, fontSize: 26, letterSpacing: "0.12em", color: "#A29D95", textTransform: "uppercase" }}>on Robinhood Chain</span>
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const ITEMS = ["Icon", "Header", "Socials", "Description"];

const Profile: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 18, stiffness: 80 } });
  const tilt = (1 - s) * 22 + Math.sin(frame / 40) * 1.5;
  return (
    <Scene len={S.profile[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1800 }}>
        <div style={{ width: 1320, transform: `rotateX(${tilt}deg) translateY(${(1 - s) * 120}px)`, opacity: s }}>
          <Panel glow style={{ overflow: "hidden" }}>
            {/* The real header image, 1500×500, scaled into the card. */}
            <div style={{ position: "relative", width: 1320, height: 440, overflow: "hidden" }}>
              <div style={{ position: "absolute", left: 0, top: 0, width: 1500, height: 500, transform: "scale(0.88)", transformOrigin: "0 0" }}>
                <DexHeader />
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 30, padding: "0 44px 40px", marginTop: -56 }}>
              {/* The icon, overlapping the header edge. */}
              <div style={{ width: 150, height: 150, borderRadius: 999, background: "#0A0A0A", display: "grid", placeItems: "center", boxShadow: "0 0 0 6px #1a1716, 0 20px 50px -10px rgba(0,0,0,.8)", flexShrink: 0, transform: `scale(${io(frame, 20, 40, 0.6, 1)})`, opacity: io(frame, 20, 34) }}>
                <Burst size={120} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 50 }}>
                <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.04em", color: C.cream, lineHeight: 1, whiteSpace: "nowrap" }}>Lumeo <span style={{ color: "#A29D95" }}>$LUMEO</span></span>
                <span style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.08em", color: "#A29D95", whiteSpace: "nowrap" }}>Robinhood Chain</span>
              </div>
              <div style={{ marginLeft: "auto", marginTop: 50, display: "flex", gap: 12 }}>
                {ITEMS.map((t, i) => (
                  <Chip key={t} t={io(frame, 50 + i * 10, 64 + i * 10)} tone="green" style={{ fontSize: 20, padding: "10px 16px" }}>
                    <Tick s={io(frame, 54 + i * 10, 68 + i * 10)} size={22} />{t}
                  </Chip>
                ))}
              </div>
            </div>
          </Panel>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, marginTop: 34, fontFamily: MONO, fontSize: 28, color: C.cream, opacity: io(frame, 100, 116) }}>
            <Glyph name="up" size={30} />CA and chart link in the post
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const LaunchDex: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.hook[0]} durationInFrames={S.hook[1]}><Hook /></Sequence>
    <Sequence from={S.profile[0]} durationInFrames={S.profile[1]}><Profile /></Sequence>
    <Sequence from={S.end[0]}><EndCard line="Find us on DexScreener." accent={["DexScreener"]} note="Check the CA against @lumeotechnology before you use it" /></Sequence>
  </AbsoluteFill>
);
