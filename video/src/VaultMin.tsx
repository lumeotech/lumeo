import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { Floor, Scene, Tick, Words } from "./Teaser";
import { EndCard, GlyphTile, Label, Panel, Para, Ticker } from "./LaunchKit";

/**
 * "Reward Vault: hold 2,000,000 $LUMEO", for X, 18 s at 30 fps, 16:9. The owner asked for the minimum only: the
 * other vault rules (whitelist, payout ceiling, wallet cap) are left out on purpose. Figures only as the owner gave
 * them: the 2,000,000 minimum and tokenized AMD every 6-hour epoch. The vault is for posts on X only: no site URL
 * and no contract address on screen. No returns are promised.
 *
 *   npx remotion render src/index.ts VaultMin ../brand/video/lumeo-reward-vault-2m.mp4 --codec h264 --crf 18
 */

export const VAULT_MIN = 2_000_000;
export const VAULT_MIN_FPS = 30;
export const VAULT_MIN_FRAMES = 540;
const S = { title: [0, 108], min: [96, 216], clock: [300, 132], end: [420, 120] } as const;

const Title: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.title[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, perspective: 800 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 20, opacity: io(frame, 0, 16) }}>
            <Ticker size={60} /><Label t={1} color="#A29D95" size={26}>reward vault</Label>
          </div>
          <Words text="The Reward Vault." at={8} size={132} align="center" accent={["Reward", "Vault."]} lh={1} />
          <Para t={io(frame, 40, 58)} align="center" width={1300}>Paid out in tokenized AMD, every 6 hours.</Para>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const Row: React.FC<{ t: number; children: React.ReactNode }> = ({ t, children }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, opacity: t, transform: `translateY(${(1 - t) * 16}px)` }}>
    <Tick s={t} size={34} />
    <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 32, color: C.cream }}>{children}</span>
  </div>
);

const Minimum: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 6, fps, config: { damping: 18, stiffness: 80 } });
  // Counts up to the minimum and lands on it exactly.
  const n = Math.round(interpolate(frame, [14, 62], [0, VAULT_MIN], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }));
  const landed = frame >= 62;
  return (
    <Scene len={S.min[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1600 }}>
        <div style={{ width: 1420, transform: `rotateX(${(1 - s) * 18}deg) translateY(${(1 - s) * 90}px)`, opacity: s }}>
          <Panel glow style={{ padding: "56px 64px", display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
            <Label t={io(frame, 4, 18)}>Minimum hold</Label>
            <div style={{ display: "flex", alignItems: "baseline", gap: 26 }}>
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 190, letterSpacing: "-0.05em", lineHeight: 1, color: C.cream, fontVariantNumeric: "tabular-nums", textShadow: landed ? `0 0 ${24 + 10 * Math.sin(frame / 8)}px rgba(255,107,53,.35)` : undefined }}>
                {n.toLocaleString("en-US")}
              </span>
              <Ticker size={86} />
            </div>
            <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 34, lineHeight: 1.4, color: "#CFCAC2", textAlign: "center", opacity: io(frame, 70, 86) }}>
              Hold at least this much for the whole 6-hour epoch, and your wallet qualifies.
            </div>
            <div style={{ display: "flex", gap: 56, marginTop: 6 }}>
              <Row t={io(frame, 96, 110)}>Nothing to stake</Row>
              <Row t={io(frame, 108, 122)}>Nothing to claim</Row>
              <Row t={io(frame, 120, 134)}>Just hold</Row>
            </div>
          </Panel>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/** A 6-hour dial: the hand sweeps, the four epoch ends (00, 06, 12, 18 UTC) are marked. */
const Dial: React.FC<{ size: number }> = ({ size }) => {
  const frame = useCurrentFrame();
  const a = (frame * 2.4) % 360;
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100">
      <circle r="44" fill="none" stroke="rgba(244,241,234,.12)" strokeWidth="5" />
      <circle r="44" fill="none" stroke={C.ember} strokeWidth="5" strokeDasharray={`${(a / 360) * 276.5} 276.5`} transform="rotate(-90)" strokeLinecap="round" />
      {[0, 90, 180, 270].map((d) => <circle key={d} cx={44 * Math.sin((d * Math.PI) / 180)} cy={-44 * Math.cos((d * Math.PI) / 180)} r="4" fill={C.cream} />)}
      <line x1="0" y1="0" x2={30 * Math.sin((a * Math.PI) / 180)} y2={-30 * Math.cos((a * Math.PI) / 180)} stroke={C.cream} strokeWidth="3.5" strokeLinecap="round" />
      <circle r="4" fill={C.cream} />
    </svg>
  );
};

const Clock: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Scene len={S.clock[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 80 }}>
          <div style={{ opacity: io(frame, 0, 16), transform: `scale(${0.9 + 0.1 * io(frame, 0, 20)})` }}><Dial size={340} /></div>
          <div style={{ display: "flex", flexDirection: "column", gap: 26, perspective: 800 }}>
            <Words text={"Every 6 hours."} at={6} size={104} accent={["6", "hours."]} />
            <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 40, color: C.cream, opacity: io(frame, 30, 44) }}>00:00 · 06:00 · 12:00 · 18:00 UTC</span>
            <div style={{ display: "flex", alignItems: "center", gap: 18, opacity: io(frame, 44, 58) }}>
              <GlyphTile name="coin" size={56} tone="amber" />
              <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 32, color: "#CFCAC2" }}>Paid in tokenized AMD, straight to qualifying wallets</span>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const VaultMin: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.title[0]} durationInFrames={S.title[1]}><Title /></Sequence>
    <Sequence from={S.min[0]} durationInFrames={S.min[1]}><Minimum /></Sequence>
    <Sequence from={S.clock[0]} durationInFrames={S.clock[1]}><Clock /></Sequence>
    <Sequence from={S.end[0]}><EndCard line={"Hold 2,000,000 $LUMEO."} accent={["2,000,000"]} note="No returns are promised. Payouts depend on what the vault holds." /></Sequence>
  </AbsoluteFill>
);
