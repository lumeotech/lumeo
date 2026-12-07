import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { Backdrop, C, DISPLAY, MONO, io } from "./Ad";
import { Floor, Scene, Words } from "./Teaser";
import { DraftStamp, EndCard, Glyph, GlyphTile, Label, Panel, Para, Slot, Ticker } from "./LaunchKit";

/**
 * "$LUMEO supply: burned and locked", for X, about 24 s at 30 fps, 16:9. The amounts and dates are not known yet:
 * every figure below is `null` until the owner fills it in, and a null renders as a dashed slot with its name plus a
 * DRAFT stamp. Nothing here invents a number. Set SHOW_BURN or SHOW_LOCK to false to drop that scene.
 *
 * Fill in here, or at render time:
 *   npx remotion render src/index.ts LaunchSupply out/lumeo-launch-supply.mp4 --props='{"burnedPercent":"…","lockUntil":"…"}'
 */

/* ---------- edit here (null = not known yet) ---------- */

/** Share of total supply sent to the burn address, as text without the % sign. */
export const BURNED_PERCENT: string | null = null;
/** Amount burned, as text with your own grouping and unit. */
export const BURNED_AMOUNT: string | null = "91,435,455.49 $LUMEO";
/** Share of the liquidity (LP) that is locked, without the % sign. */
export const LP_LOCKED_PERCENT: string | null = null;
/** The date the lock ends, as text, in the form it should be shown. */
export const LOCK_UNTIL: string | null = null;
/** The locker used (its name), or null. */
export const LOCKER: string | null = null;
export const SHOW_BURN = true;
/** Off: show the burned token amount only, without a % of supply. */
export const SHOW_PERCENT = false;
/** Off: the post is about the burn only (owner decision). */
export const SHOW_LOCK = false;

/* ------------------------------------------------------ */

export type SupplyProps = {
  burnedPercent: string | null; burnedAmount: string | null; lpLockedPercent: string | null; lockUntil: string | null; locker: string | null;
  showBurn: boolean; showLock: boolean; showPercent: boolean;
};
export const SUPPLY_DEFAULTS: SupplyProps = {
  burnedPercent: BURNED_PERCENT, burnedAmount: BURNED_AMOUNT, lpLockedPercent: LP_LOCKED_PERCENT, lockUntil: LOCK_UNTIL, locker: LOCKER, showBurn: SHOW_BURN, showLock: SHOW_LOCK, showPercent: SHOW_PERCENT,
};

export const SUPPLY_FPS = 30;
const LEN = { title: 100, burn: 240, lock: 240, verify: 110, end: 104 };
const OVER = 10;

const timeline = (p: SupplyProps) => {
  const parts: [keyof typeof LEN, number][] = [];
  let at = 0;
  for (const k of ["title", "burn", "lock", "verify", "end"] as const) {
    if (k === "burn" && !p.showBurn) continue;
    if (k === "lock" && !p.showLock) continue;
    parts.push([k, at]);
    at += LEN[k] - OVER;
  }
  return { parts, total: at + OVER };
};

export const supplyMetadata: CalculateMetadataFunction<SupplyProps> = ({ props }) => ({ durationInFrames: timeline(props).total });

/** A percentage as a number for the ring, or null when it is not a plain number. */
const pct = (v: string | null) => {
  if (v === null) return null;
  const n = Number(v.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
};

/* ---------- scenes ---------- */

const Title: React.FC<{ p: SupplyProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const line = [p.showBurn && "Burned.", p.showLock && "Locked."].filter(Boolean).join("\n");
  return (
    <Scene len={LEN.title}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26, perspective: 800 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 22, opacity: io(frame, 0, 16) }}>
            <Ticker size={64} />
            <Label t={1} color="#A29D95" size={26}>supply</Label>
          </div>
          <Words text={line} at={8} size={150} align="center" accent={[p.showLock ? "Locked" : "Burned"]} lh={0.98} />
          <Para t={io(frame, 40, 58)} align="center" width={900}>On-chain, where anyone can check it.</Para>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/** The supply ring: the burned arc fills to the figure, or stays a dashed outline while the figure is missing. */
const Ring: React.FC<{ value: number | null; t: number; size: number }> = ({ value, t, size }) => {
  const r = 42, c = 2 * Math.PI * r;
  const frac = value === null ? 0 : (value / 100) * t;
  const id = React.useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)", overflow: "visible" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={C.amber} /><stop offset="0.5" stopColor={C.ember} /><stop offset="1" stopColor={C.rose} /></linearGradient>
      </defs>
      <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(244,241,234,.1)" strokeWidth="7" />
      {value === null ? (
        <circle cx="50" cy="50" r={r} fill="none" stroke={C.amber} strokeWidth="1.2" strokeDasharray="3 3" opacity={t} />
      ) : (
        <circle cx="50" cy="50" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} style={{ filter: "drop-shadow(0 0 3px rgba(255,107,53,.6))" }} />
      )}
    </svg>
  );
};

const Burn: React.FC<{ p: SupplyProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 10, fps, config: { damping: 18, stiffness: 80 } });
  const fill = io(frame, 30, 110);
  // Embers drifting up from the ring.
  const embers = Array.from({ length: 16 }, (_, i) => {
    const life = ((frame + i * 13) % 70) / 70;
    const x = Math.sin(i * 2.4) * 160 + Math.sin((frame + i * 9) / 14) * 14;
    return { x, y: 120 - life * 330, o: Math.sin(life * Math.PI) * 0.8, s: 4 + (i % 4) * 2 };
  });
  return (
    <Scene len={LEN.burn}>
      <div style={{ position: "absolute", left: 150, top: 0, bottom: 0, width: 760, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, perspective: 800 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, opacity: io(frame, 2, 16) }}><GlyphTile name="flame" size={60} /><Label>Burned supply</Label></div>
        <Words text={"Gone for good."} at={10} size={100} accent={["good"]} />
        <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap", opacity: io(frame, 34, 50) }}>
          <Slot value={p.burnedAmount} name="BURNED_AMOUNT" size={p.showPercent ? 58 : 84} />
        </div>
        <Para t={io(frame, 46, 64)} width={700}>Sent to the burn address. No one holds its key, so these tokens can never move again.</Para>
      </div>
      <div style={{ position: "absolute", right: 170, top: "50%", width: 560, height: 560, transform: `translateY(-50%) scale(${0.85 + 0.15 * s})`, opacity: s }}>
        {embers.map((e, i) => <span key={i} style={{ position: "absolute", left: 280 + e.x, top: 280 + e.y, width: e.s, height: e.s, borderRadius: 99, background: i % 3 ? C.ember : C.amber, opacity: e.o * fill, boxShadow: `0 0 12px ${C.ember}` }} />)}
        {!p.showPercent ? (
          // Amount only: a flame in a glowing disc, no ring, so nothing reads as a share of supply.
          <div style={{ position: "absolute", inset: 60, borderRadius: 999, display: "grid", placeItems: "center", background: "radial-gradient(circle, rgba(255,107,53,.28), rgba(224,52,140,.12) 55%, transparent 72%)", boxShadow: "inset 0 0 0 1px rgba(255,182,39,.18)" }}>
            <div style={{ transform: `scale(${0.9 + 0.06 * Math.sin(frame / 6)})`, filter: "drop-shadow(0 0 40px rgba(255,107,53,.7))" }}><Glyph name="flame" size={250} color={C.amber} stroke={1.4} /></div>
          </div>
        ) : (<>
        <div style={{ position: "absolute", inset: 0 }}><Ring value={pct(p.burnedPercent)} t={fill} size={560} /></div>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
          {pct(p.burnedPercent) !== null ? (
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, letterSpacing: "-0.05em", color: C.cream, lineHeight: 1 }}>
              {(pct(p.burnedPercent)! * fill).toFixed(pct(p.burnedPercent)! % 1 ? 1 : 0)}%
            </span>
          ) : (
            <Slot value={p.burnedPercent} name="BURNED_PERCENT" size={80} suffix=" %" t={io(frame, 30, 44)} />
          )}
          <span style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.14em", color: "#A29D95", textTransform: "uppercase" }}>of total supply</span>
        </div>
        </>)}
      </div>
    </Scene>
  );
};

const Lock: React.FC<{ p: SupplyProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 8, fps, config: { damping: 16, stiffness: 90 } });
  const shut = spring({ frame: frame - 40, fps, config: { damping: 10, stiffness: 160 } });
  const bar = io(frame, 60, 140);
  return (
    <Scene len={LEN.lock}>
      <div style={{ position: "absolute", left: 150, top: 0, bottom: 0, width: 780, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, perspective: 800 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, opacity: io(frame, 2, 16) }}><GlyphTile name="lock" size={60} /><Label>Locked liquidity</Label></div>
        <Words text={"The pool stays put."} at={10} size={96} accent={["put"]} />
        <Para t={io(frame, 40, 58)} width={720}>The LP tokens sit in a time lock. The locked share cannot be pulled before the unlock date.</Para>
      </div>
      <div style={{ position: "absolute", right: 150, top: "50%", width: 640, transform: `translateY(-50%) rotateY(${(1 - s) * -24}deg)`, opacity: s, perspective: 1200 }}>
        <Panel glow style={{ padding: 40, display: "flex", flexDirection: "column", gap: 30 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            {/* The padlock: the shackle drops shut. */}
            <svg width={120} height={170} viewBox="0 -30 120 170">
              <path d="M32 70 V44 a28 28 0 0 1 56 0 V70" transform={`translate(0 ${(1 - shut) * -26})`} fill="none" stroke={C.cream} strokeWidth="11" strokeLinecap="round" />
              <rect x="14" y="62" width="92" height="72" rx="16" fill="url(#lockg)" />
              <circle cx="60" cy="94" r="8" fill={C.ink} /><rect x="56" y="98" width="8" height="18" rx="3" fill={C.ink} />
              <defs><linearGradient id="lockg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={C.amber} /><stop offset="0.5" stopColor={C.ember} /><stop offset="1" stopColor={C.rose} /></linearGradient></defs>
            </svg>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Slot value={p.lpLockedPercent} name="LP_LOCKED_PERCENT" size={88} suffix="%" t={io(frame, 30, 46)} />
              <span style={{ fontFamily: MONO, fontSize: 21, letterSpacing: "0.14em", color: "#A29D95", textTransform: "uppercase" }}>of the liquidity, locked</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 20, letterSpacing: "0.1em", color: "#A29D95", textTransform: "uppercase" }}>
              <span>Locked now</span><span>Unlocks</span>
            </div>
            <div style={{ position: "relative", height: 14, borderRadius: 99, background: "rgba(244,241,234,.08)", overflow: "hidden" }}>
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${bar * 100}%`, borderRadius: 99, background: `linear-gradient(90deg, ${C.amber}, ${C.ember}, ${C.rose})` }} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", opacity: io(frame, 120, 136) }}>
              <Slot value={p.lockUntil} name="LOCK_UNTIL" size={46} hot={false} />
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: MONO, fontSize: 22, color: "#A29D95", opacity: io(frame, 140, 156) }}>
            <Glyph name="shield" size={26} color="#A29D95" />Locker:&nbsp;<Slot value={p.locker} name="LOCKER" size={40} hot={false} />
          </div>
        </Panel>
      </div>
    </Scene>
  );
};

const Verify: React.FC<{ p: SupplyProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  return (
    <Scene len={LEN.verify}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, perspective: 800 }}>
          <GlyphTile name="eye" size={96} tone="green" />
          <Words text={"Don't trust it.\nCheck it."} at={6} size={104} align="center" accent={["Check"]} />
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: MONO, fontSize: 30, color: C.cream, opacity: io(frame, 40, 56) }}>
            <Glyph name="up" size={34} />{p.showLock ? "Transaction links in the post" : "Burn transaction in the post"}
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const LaunchSupply: React.FC<SupplyProps> = (p) => {
  const { parts } = timeline(p);
  const missing = [
    p.showBurn && p.showPercent && p.burnedPercent === null && "BURNED_PERCENT",
    p.showBurn && p.burnedAmount === null && "BURNED_AMOUNT",
    p.showLock && p.lpLockedPercent === null && "LP_LOCKED_PERCENT",
    p.showLock && p.lockUntil === null && "LOCK_UNTIL",
    p.showLock && p.locker === null && "LOCKER",
  ].filter(Boolean) as string[];
  const scene = (k: keyof typeof LEN) => {
    switch (k) {
      case "title": return <Title p={p} />;
      case "burn": return <Burn p={p} />;
      case "lock": return <Lock p={p} />;
      case "verify": return <Verify p={p} />;
      case "end": return <EndCard line={"Supply you can verify."} accent={["verify"]} />;
    }
  };
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <Backdrop />
      <Floor />
      {parts.map(([k, at]) => <Sequence key={k} from={at} durationInFrames={k === "end" ? undefined : LEN[k]}>{scene(k)}</Sequence>)}
      <DraftStamp missing={missing} />
    </AbsoluteFill>
  );
};
