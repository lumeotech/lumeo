import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, Burst, C, MONO, io } from "./Ad";
import { Chip, Floor, Scene, Tick, Words } from "./Teaser";
import { EndCard, Glyph, GlyphTile, Label, Panel, Para, Ticker } from "./LaunchKit";

/**
 * "$LUMEO is live": the contract-live post for X, 16 s at 30 fps, in 16:9 and 1:1. It never shows an address: the
 * owner adds the CA to the post. Everything is centred in a 1000 px column so both sizes share one set of scenes.
 */

/* ---------- edit here ---------- */

/** Where readers find the CA. The video points there and never shows an address. */
export const CA_WHERE = "CA in the post";
/** The account readers should trust for the CA. */
export const OFFICIAL = "@lumeotechnology";

/* ------------------------------- */

export const CA_FPS = 30;
export const CA_FRAMES = 480;
const S = { intro: [0, 122], chain: [112, 128], ca: [230, 150], end: [370, 110] } as const;

/** Text scale for the square format. */
const useK = () => (useVideoConfig().width < 1500 ? 0.84 : 1);

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = useK();
  const s = spring({ frame: frame - 18, fps, config: { damping: 14, stiffness: 90 } });
  const g = io(frame, 0, 34);
  return (
    <Scene len={S.intro[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", opacity: 0.16 * g, transform: `scale(${1.6 + frame * 0.004}) rotate(${frame * 0.15}deg)` }}>
          <Burst size={760} grow={g} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, perspective: 900 }}>
          <div style={{ opacity: Math.min(1, s * 1.3), transform: `translateY(${(1 - s) * 80}px) scale(${0.85 + 0.15 * s})`, filter: `drop-shadow(0 20px 60px rgba(255,107,53,${0.35 * s}))` }}>
            <Ticker size={250 * k} />
          </div>
          <Words text="is live." at={34} size={120 * k} align="center" />
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const Chain: React.FC = () => {
  const frame = useCurrentFrame();
  const k = useK();
  return (
    <Scene len={S.chain[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, perspective: 800 }}>
          <Label t={io(frame, 2, 16)}>The contract is deployed</Label>
          <Words text={"Live on\nRobinhood Chain."} at={8} size={112 * k} align="center" accent={["Robinhood", "Chain"]} />
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
            <Chip t={io(frame, 36, 50)} tone="green"><Tick s={io(frame, 40, 54)} size={26} />Contract live</Chip>
            <Chip t={io(frame, 44, 58)}>Chain ID 4663</Chip>
          </div>
          <Para t={io(frame, 54, 72)} size={28 * k} width={1000} align="center">The token of Lumeo, the AI studio that keeps every visual on&#8209;brand.</Para>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const CA: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = useK();
  const s = spring({ frame: frame - 6, fps, config: { damping: 18, stiffness: 90 } });
  const scan = (frame * 9) % 1200;
  return (
    <Scene len={S.ca[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1400 }}>
        <div style={{ width: 940 * k, display: "flex", flexDirection: "column", gap: 30, transform: `rotateX(${(1 - s) * 24}deg) translateY(${(1 - s) * 120}px)`, opacity: s }}>
          <Panel glow style={{ padding: 40 * k, display: "flex", flexDirection: "column", gap: 26 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Label size={20 * k} color="#A29D95">Contract address · $LUMEO</Label>
              <Glyph name="copy" size={30 * k} color="#6E6963" />
            </div>
            {/* The address field: abstract bars only, never characters, with the pointer on top. */}
            <div style={{ position: "relative", height: 120 * k, borderRadius: 18, background: "rgba(11,10,10,.7)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08)", overflow: "hidden" }}>
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", gap: 10, padding: "0 28px", opacity: 0.5, filter: "blur(5px)" }}>
                {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ flex: 1, height: 30 * k, borderRadius: 6, background: "rgba(244,241,234,.18)" }} />)}
              </div>
              <div style={{ position: "absolute", top: 0, bottom: 0, left: scan - 200, width: 200, background: "linear-gradient(90deg, transparent, rgba(255,107,53,.22), transparent)" }} />
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 18, opacity: io(frame, 20, 36), transform: `scale(${0.9 + 0.1 * io(frame, 20, 36)})` }}>
                <Glyph name="up" size={50 * k} color={C.cream} stroke={2.2} />
                <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 52 * k, letterSpacing: "0.02em", color: C.cream }}>{CA_WHERE}</span>
              </div>
            </div>
          </Panel>
          <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: io(frame, 46, 62), transform: `translateY(${(1 - io(frame, 46, 62)) * 16}px)` }}>
            <GlyphTile name="shield" size={64 * k} tone="amber" />
            <span style={{ fontFamily: MONO, fontSize: 27 * k, lineHeight: 1.4, color: C.cream }}>
              Only copy the CA posted by <span style={{ color: C.amber }}>{OFFICIAL}</span>. Any other address is not ours.
            </span>
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const LaunchCA: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.intro[0]} durationInFrames={S.intro[1]}><Intro /></Sequence>
    <Sequence from={S.chain[0]} durationInFrames={S.chain[1]}><Chain /></Sequence>
    <Sequence from={S.ca[0]} durationInFrames={S.ca[1]}><CA /></Sequence>
    <Sequence from={S.end[0]}><EndCard line="The contract is live." accent={["live"]} note={`Check the CA against ${OFFICIAL} before you use it`} /></Sequence>
  </AbsoluteFill>
);
