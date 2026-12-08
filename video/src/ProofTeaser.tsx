import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { Floor, Scene, Words } from "./Teaser";
import { EndCard, GlyphTile, Panel } from "./LaunchKit";

/**
 * "In the works: proof links and an open playground", for X, 14 s at 30 fps, 16:9. A build-in-public teaser for the
 * tech update being built now (brief: update-13-plan.md). Nothing is shown as live: no UI is drawn, only what the
 * update is for, and the video says "in the works, not live yet". No figures, no token, no contract address.
 *
 *   npx remotion render src/index.ts ProofTeaser ../brand/video/lumeo-proof-teaser.mp4 --codec h264 --crf 18
 */

export const PROOF_TEASER_FPS = 30;
export const PROOF_TEASER_FRAMES = 420;
const S = { hook: [0, 112], cards: [100, 170], built: [258, 84], end: [330, 90] } as const;
const GRAD = "linear-gradient(90deg,#FFB02E,#FF6B35 40%,#E0338A 75%,#8B3FE0)";

const Kicker: React.FC<{ t: number }> = ({ t }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "10px 20px", borderRadius: 999, border: "1px solid rgba(255,138,92,.45)", background: "rgba(255,107,53,.1)", fontFamily: MONO, fontSize: 24, letterSpacing: "0.12em", color: "#FF8A5C", opacity: t }}>
    <span style={{ width: 10, height: 10, borderRadius: 5, background: "#FFB02E" }} />IN THE WORKS · NOT LIVE YET
  </div>
);

/** Frame 0 is complete: the kicker and the first line are there from the start, so the thumbnail reads on its own. */
const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const second = 1; // both lines from frame 0, so the thumbnail carries the whole hook
  return (
    <AbsoluteFill style={{ opacity: 1 - io(frame, S.hook[1] - 12, S.hook[1]) }}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: "0 220px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40, textAlign: "center" }}>
          <Kicker t={1} />
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 112, lineHeight: 1, letterSpacing: "-0.045em", color: C.cream }}>
            Anyone can edit a number on a graphic.
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 112, lineHeight: 1, letterSpacing: "-0.045em", opacity: second, transform: `translateY(${(1 - second) * 30}px)` }}>
            <span style={{ color: C.cream }}>Soon, anyone can </span>
            <span style={{ backgroundImage: GRAD, WebkitBackgroundClip: "text", color: "transparent" }}>check it.</span>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Card: React.FC<{ at: number; glyph: "eye" | "shield"; title: string; body: string }> = ({ at, glyph, title, body }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { damping: 18, stiffness: 90 } });
  return (
    <div style={{ opacity: s, transform: `translateY(${(1 - s) * 60}px) rotateX(${(1 - s) * 14}deg)` }}>
      <Panel glow={glyph === "shield"} style={{ width: 760, height: 420, boxSizing: "border-box", padding: "44px 48px", display: "flex", flexDirection: "column", gap: 28 }}>
        <GlyphTile name={glyph} size={76} tone={glyph === "shield" ? "green" : "ember"} />
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 58, letterSpacing: "-0.03em", color: C.cream }}>{title}</div>
          <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 33, lineHeight: 1.4, color: "#CFCAC2" }}>{body}</div>
        </div>
      </Panel>
    </div>
  );
};

const Cards: React.FC = () => (
  <Scene len={S.cards[1]}>
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1400 }}>
      <div style={{ display: "flex", gap: 44 }}>
        <Card at={6} glyph="eye" title="An open playground" body="Paste any Robinhood Chain transaction and get the on-brand visual. No account, no wallet." />
        <Card at={40} glyph="shield" title="Proof links" body="Every visual made from a transaction gets a short link. Open it, and the figure is checked against the chain, live." />
      </div>
    </AbsoluteFill>
  </Scene>
);

const Built: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.built[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: "0 220px" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, textAlign: "center", perspective: 800 }}>
          <Words text="Building it now." at={4} size={110} align="center" accent={["now."]} />
          <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 34, lineHeight: 1.4, color: "#CFCAC2", opacity: io(frame, 26, 40) }}>
            It goes live once it is checked in production.
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const ProofTeaser: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.hook[0]} durationInFrames={S.hook[1]}><Hook /></Sequence>
    <Sequence from={S.cards[0]} durationInFrames={S.cards[1]}><Cards /></Sequence>
    <Sequence from={S.built[0]} durationInFrames={S.built[1]}><Built /></Sequence>
    <Sequence from={S.end[0]}><EndCard line={"Proof you can open."} accent={["open."]} chip="In the works · not live yet" note="Follow @lumeotechnology for the day it ships" /></Sequence>
  </AbsoluteFill>
);
