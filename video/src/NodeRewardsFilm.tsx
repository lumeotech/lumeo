import React from "react";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CoinShadow, Ground, Layer, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * $LUMEO for Idlex node owners who run Lumeo jobs, 25 s at 30 frames a second, 120 beats a minute (a beat is 15 frames).
 * Its look is "the hour hand": a deep indigo ground with one big flat hour dial, crisp 2D throughout; the glossy 3D coin
 * is the only 3D. Every cut is a clock hand sweeping the next shot in around the frame. The stage is one hour: each
 * verified Lumeo job an Idlex GPU node runs lands on the dial as an entry, a disputed one drops out, the hour closes,
 * the receipts fold into one root, each job draws its reward from that root between the hour's min and max (no figures),
 * the credit goes to the wallet Idlex pays for the job once it holds the hour's minimum, and that wallet claims it on
 * lumeo.technology. No amounts, range, minimum figure, pool, address or CA. Job tags, the root and the wallet are made up.
 */
const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["700", "800"], subsets: ["latin"] });
const { fontFamily: TEXT } = loadText("normal", { weights: ["500", "600"], subsets: ["latin"] });
export const NODE_FRAMES = 750;
const BG = "#120D29", PANEL = "#1C1640", PANEL2 = "#251E52", WHITE = "#F4F1EA", MUTED = "#9C96C2", LINE = "rgba(244,241,234,.12)";
const LIME = "#C2EA4E", ROSE = C.rose, SWEEP = 18;
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const STAGE = 105, END = 660;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const SHADE = "rgba(3,1,16,.55)";
// the ground's own texture: sixty faint minute rays from the dial's centre
const rays = (at: string) => `repeating-conic-gradient(from -0.3deg at ${at}, rgba(255,255,255,.07) 0deg 0.6deg, transparent 0.6deg 6deg)`;
const Night: React.FC<{ at: string; children?: React.ReactNode }> = ({ at, children }) => (
  <Ground base={BG} light="#33287A" edge="#07051A" pattern={rays(at)} patternSize="100% 100%" at={at} grain={0.08}>{children}</Ground>
);
/** A panel in glossy indigo: lit from the top, a fine rim, a passing sheen. */
const GLOSS: React.CSSProperties = { background: "linear-gradient(165deg, #2D2468 0%, #1D1743 46%, #130E31 100%)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.08)" };
const Finish: React.FC<{ t: number }> = ({ t }) => <><TopLight strength={0.08} /><Sheen p={lin(t, 0, 110)} strength={0.06} /></>;
const rand = (k: number) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "none" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string; upper?: boolean }> = ({ children, size = 20, color = MUTED, upper = true }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: upper ? "uppercase" : "none", color }}>{children}</span>
);
const Check: React.FC<{ size?: number; on?: number }> = ({ size = 28, on = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}>
    <circle cx={12} cy={12} r={11} fill={LIME} opacity={on} />
    <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke={BG} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={16} strokeDashoffset={16 * (1 - on)} />
  </svg>
);
const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode; on?: number }> = ({ k, v, on = 1 }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 0", borderBottom: `1px solid ${LINE}`, opacity: on, transform: `translateX(${(1 - on) * -16}px)` }}>
    <span style={{ fontSize: 28, color: MUTED }}>{k}</span>
    <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 28, fontWeight: 600 }}>{v}</span>
  </div>
);

/** The cut: a clock hand sweeps round from twelve and leaves the next shot behind it. */
const Sweep: React.FC<{ p: number; cx: number; cy: number; reach: number; inner?: number; children: React.ReactNode }> = ({ p, cx, cy, reach, inner = 0, children }) => {
  if (p >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  const a = p * 360, mask = `conic-gradient(from 0deg at ${cx}px ${cy}px, #000 0deg ${a}deg, transparent ${a}deg)`;
  const r = (a * Math.PI) / 180;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask }}>{children}</AbsoluteFill>
      <svg style={{ position: "absolute", inset: 0, overflow: inner ? "hidden" : "visible", borderRadius: inner ? 36 : 0 }} width="100%" height="100%">
        <line x1={cx + inner * Math.sin(r)} y1={cy - inner * Math.cos(r)} x2={cx + reach * Math.sin(r)} y2={cy - reach * Math.cos(r)} stroke={LIME} strokeWidth={6} strokeLinecap="round" />
        {inner === 0 && <circle cx={cx} cy={cy} r={12} fill={LIME} />}
      </svg>
    </AbsoluteFill>
  );
};

/* ---------------- the stage: one hour ---------------- */
// stage frames: the hour runs 0-245; the panel cuts at 255 (receipts), 375 (wallet) and 480 (claim)
const HOUR = 245, CUT_ROOT = 255, CUT_WALLET = 375, CUT_CLAIM = 480;
export const ENTRY_AT = Array.from({ length: 16 }, (_, k) => 12 + k * 14);
const DISPUTED = 5, DISPUTE_AT = 150;
const CX = 470, CY = 390, RING = 320, PLATE = 218; // the dial, inside the panel; PLATE is the readout's disc

const Dial: React.FC<{ s: number }> = ({ s }) => {
  const p = lin(s, 0, HOUR), a = p * 360, closed = s >= HOUR, flash = io(s, HOUR, HOUR + 4) * (1 - io(s, HOUR + 4, HOUR + 14));
  const last = ENTRY_AT.filter((t, k) => s >= t && k !== DISPUTED).length;
  const mins = Math.floor(p * 60);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <svg width={940} height={780} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <defs>
          <radialGradient id="disc" cx="38%" cy="28%" r="80%"><stop offset="0%" stopColor="#372C80" /><stop offset="55%" stopColor="#1E1846" /><stop offset="100%" stopColor="#120E2E" /></radialGradient>
          <radialGradient id="plate" cx="40%" cy="25%" r="85%"><stop offset="0%" stopColor="#2F2670" /><stop offset="100%" stopColor="#17123A" /></radialGradient>
          <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgba(255,255,255,.45)" /><stop offset="45%" stopColor="rgba(255,255,255,.05)" /><stop offset="100%" stopColor="rgba(255,255,255,.12)" /></linearGradient>
        </defs>
        <circle cx={CX} cy={CY} r={RING + 36} fill="url(#disc)" />
        <circle cx={CX} cy={CY} r={RING + 35} fill="none" stroke="url(#rim)" strokeWidth={2.5} />
        <path d={arc(CX, CY, RING + 28, -58, 58)} fill="none" stroke="rgba(255,255,255,.09)" strokeWidth={14} strokeLinecap="round" />
        <circle cx={CX} cy={CY} r={RING} fill="none" stroke={closed ? LIME : LINE} strokeWidth={closed ? 4 + flash * 8 : 2} />
        {Array.from({ length: 60 }, (_, k) => {
          const r = (k * 6 * Math.PI) / 180, long = k % 5 === 0, done = k * 6 <= a;
          return <line key={k} x1={CX + (RING + 14) * Math.sin(r)} y1={CY - (RING + 14) * Math.cos(r)} x2={CX + (RING + (long ? 30 : 22)) * Math.sin(r)} y2={CY - (RING + (long ? 30 : 22)) * Math.cos(r)} stroke={done ? WHITE : "rgba(244,241,234,.3)"} strokeWidth={long ? 4 : 2} strokeLinecap="round" />;
        })}
        {/* the elapsed part of the hour */}
        <path d={arc(CX, CY, RING - 26, 0, Math.min(359.9, a))} fill="none" stroke={LIME} strokeOpacity={0.6} strokeWidth={10} strokeLinecap="round" />
        {ENTRY_AT.map((t, k) => {
          if (s < t) return null;
          const r = ((t / HOUR) * 360 * Math.PI) / 180, ring = io(s, t, t + 8), land = pop(s, t, 30, 260, 10), bad = k === DISPUTED && s >= DISPUTE_AT;
          const gone = k === DISPUTED ? io(s, DISPUTE_AT + 12, DISPUTE_AT + 30) : 0, out = gone * 120;
          const x = CX + (RING + out) * Math.sin(r), y = CY - (RING + out) * Math.cos(r) + gone * 60;
          return (
            <g key={k} opacity={1 - gone}>
              <circle cx={x} cy={y} r={16 + ring * 34} fill="none" stroke={bad ? ROSE : LIME} strokeWidth={3} opacity={1 - ring} />
              <circle cx={x} cy={y} r={15 * land} fill={bad ? ROSE : LIME} stroke={BG} strokeWidth={4} />
              {bad && <path d={`M${x - 6} ${y - 6}l12 12M${x + 6} ${y - 6}l-12 12`} stroke={BG} strokeWidth={3.4} strokeLinecap="round" />}
            </g>
          );
        })}
        {!closed && <line x1={CX} y1={CY} x2={CX + (RING - 14) * Math.sin((a * Math.PI) / 180)} y2={CY - (RING - 14) * Math.cos((a * Math.PI) / 180)} stroke={WHITE} strokeWidth={6} strokeLinecap="round" />}
        {/* the text plate over the hand's inner part */}
        <circle cx={CX} cy={CY} r={PLATE} fill="url(#plate)" />
        <circle cx={CX} cy={CY} r={PLATE - 1} fill="none" stroke="url(#rim)" strokeWidth={2} />
      </svg>
      {/* the readout in the middle of the dial */}
      <div style={{ position: "absolute", left: CX - 190, top: CY - 150, width: 380, display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Img src={staticFile("idlex-mark.svg")} style={{ width: 26, height: 26 }} /><Mono color={WHITE}>Idlex GPU nodes</Mono></div>
        <div style={{ fontFamily: MONO, fontSize: 64, color: WHITE, letterSpacing: "0.02em" }}>{closed ? "60:00" : `${String(mins).padStart(2, "0")}:${String(Math.floor((p * 3600) % 60)).padStart(2, "0")}`}</div>
        <Mono size={18}>{closed ? "Hour closed" : "This hour"}</Mono>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 7, width: 300, marginTop: 64 }}>
          {Array.from({ length: 15 }, (_, k) => <span key={k} style={{ width: 12, height: 12, borderRadius: "50%", background: k < last ? LIME : "rgba(244,241,234,.14)" }} />)}
        </div>
        <Mono size={16}>Verified Lumeo jobs</Mono>
      </div>
      {/* the disputed one says so */}
      <div style={{ position: "absolute", left: 560, top: 30, whiteSpace: "nowrap", opacity: io(s, DISPUTE_AT, DISPUTE_AT + 8) * (1 - io(s, DISPUTE_AT + 70, DISPUTE_AT + 80)), display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderRadius: 12, background: PANEL2, boxShadow: `inset 0 0 0 1px ${ROSE}` }}>
        <Mono color={ROSE}>Disputed · drops out</Mono>
      </div>
    </div>
  );
};
function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** The receipts fold into one root, and each job draws from it between the hour's min and max. */
const LEAVES = 8, LX = (k: number) => 110 + k * 103, LY = 470;
export const SETTLE_AT = Array.from({ length: LEAVES }, (_, k) => 64 + k * 5);
const Root: React.FC<{ t: number }> = ({ t }) => {
  const levels = [8, 4, 2, 1], grow = (lv: number) => io(t, 10 + lv * 12, 22 + lv * 12);
  const x = (lv: number, k: number) => { const span = 2 ** lv; return (LX(k * span) + LX(k * span + span - 1)) / 2; };
  const y = (lv: number) => LY - lv * 110;
  return (
    <div style={{ position: "absolute", inset: 0, ...GLOSS, borderRadius: 36, overflow: "hidden" }}>
      <Finish t={t} />
      <svg width={940} height={780} style={{ position: "absolute", inset: 0 }}>
        {levels.slice(1).map((n, i) => Array.from({ length: n }, (_, k) => [0, 1].map((c) => {
          const lv = i + 1, x0 = x(lv - 1, k * 2 + c), y0 = y(lv - 1), x1 = x(lv, k), y1 = y(lv), g = grow(lv);
          return <line key={`${lv}${k}${c}`} x1={x0} y1={y0} x2={x0 + (x1 - x0) * g} y2={y0 + (y1 - y0) * g} stroke={LIME} strokeWidth={3} />;
        })))}
        {levels.slice(1, 3).map((n, i) => Array.from({ length: n }, (_, k) => <rect key={`n${i}${k}`} x={x(i + 1, k) - 14} y={y(i + 1) - 14} width={28} height={28} rx={8} fill={PANEL2} stroke={LIME} strokeWidth={3} opacity={grow(i + 1)} />))}
        {Array.from({ length: LEAVES }, (_, k) => <rect key={k} x={LX(k) - 34} y={LY - 22} width={68} height={44} rx={10} fill={PANEL2} stroke={LINE} strokeWidth={2} />)}
        {/* each job's draw: a track from the hour's min to its max, the marker rolls then settles */}
        {Array.from({ length: LEAVES }, (_, k) => {
          const st = SETTLE_AT[k], v = 0.15 + rand(k + 3) * 0.75, roll = t < st ? 0.5 + 0.45 * Math.sin(t * 0.9 + k * 2) : v, on = io(t, 52, 60);
          const top = 540, bot = 730, my = bot - (bot - top) * roll;
          return (
            <g key={`d${k}`} opacity={on}>
              <line x1={LX(k)} y1={top} x2={LX(k)} y2={bot} stroke="rgba(244,241,234,.18)" strokeWidth={8} strokeLinecap="round" />
              <line x1={LX(k)} y1={my} x2={LX(k)} y2={bot} stroke={t >= st ? LIME : "rgba(194,234,78,.4)"} strokeWidth={8} strokeLinecap="round" />
              <circle cx={LX(k)} cy={my} r={14} fill={t >= st ? LIME : WHITE} stroke={PANEL} strokeWidth={4} />
            </g>
          );
        })}
      </svg>
      {Array.from({ length: LEAVES }, (_, k) => <div key={k} style={{ position: "absolute", left: LX(k) - 34, top: LY - 13, width: 68, textAlign: "center" }}><Mono size={15} color={WHITE}>{`r${k + 1}`}</Mono></div>)}
      <div style={{ position: "absolute", left: 40, top: 528, opacity: io(t, 52, 60) }}><Mono size={15}>Hour max</Mono></div>
      <div style={{ position: "absolute", left: 40, top: 718, opacity: io(t, 52, 60) }}><Mono size={15}>Hour min</Mono></div>
      <div style={{ position: "absolute", left: x(3, 0) - 200, top: y(3) - 62, width: 400, display: "flex", justifyContent: "center", opacity: io(t, 46, 52), transform: `scale(${0.6 + 0.4 * (t < 46 ? 0 : pop(t, 46, 30, 240, 11))})` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 24px", borderRadius: 16, background: "linear-gradient(180deg, #DDF77A, #B5DE3C)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.7), 0 10px 26px rgba(194,234,78,.3)", color: BG }}>
          <span style={{ fontFamily: MONO, fontSize: 18, letterSpacing: "0.08em" }}>RECEIPT ROOT</span><span style={{ fontFamily: MONO, fontSize: 26, fontWeight: 600 }}>9f3c…e1</span>
        </div>
      </div>
    </div>
  );
};

/** The credit goes to the wallet Idlex pays for the job, which must hold the hour's minimum. */
const Wallet: React.FC<{ t: number }> = ({ t }) => (
  <div style={{ position: "absolute", inset: 0, ...GLOSS, borderRadius: 36, padding: "50px 56px", boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "flex-start", fontFamily: TEXT, color: WHITE, overflow: "hidden" }}>
    <Finish t={t} />
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <Mono color={WHITE}>Wallet Idlex pays for the job</Mono>
      <span style={{ fontFamily: MONO, fontSize: 20, color: MUTED }}>pay_node</span>
    </div>
    {/* this node's verified jobs, each in its own place in a row */}
    <div style={{ marginTop: 26, display: "flex", gap: 14, height: 46 }}>
      {[0, 1, 2, 3].map((k) => { const u = t < 14 + k * 10 ? 0 : pop(t, 14 + k * 10, 30, 240, 11); return <div key={k} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 16px", borderRadius: 999, background: PANEL2, boxShadow: `inset 0 0 0 1.5px ${LIME}`, opacity: Math.min(1, u * 2), transform: `translateY(${(1 - u) * 18}px) scale(${0.8 + 0.2 * u})` }}><Check size={22} /><Mono size={18} color={WHITE} upper={false}>{`lumeo-${["b41", "c07", "d9a", "e25"][k]}`}</Mono></div>; })}
    </div>
    <div style={{ position: "relative", marginTop: 26, height: 300, flex: "none", borderRadius: 28, background: "linear-gradient(135deg, #3A2F80 0%, #15102F 62%, #4A2560 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.25), inset 0 0 0 1px rgba(244,241,234,.16), ${lift(SHADE, 0.6)}`, overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 0, bottom: 0, left: -200 + io(t, 80, 100) * 1100, width: 110, transform: "skewX(-18deg)", background: "rgba(244,241,234,.1)" }} />
      <div style={{ position: "absolute", left: 40, top: 34, padding: "6px 12px", borderRadius: 8, backgroundImage: SUNSET, fontFamily: MONO, fontSize: 18, letterSpacing: "0.08em", color: BG }}>NODE OWNER</div>
      <div style={{ position: "absolute", left: 40, top: 92, fontFamily: MONO, fontSize: 112, letterSpacing: "0.01em" }}>0x…7e2</div>
      <div style={{ position: "absolute", left: 42, bottom: 26 }}><Mono size={17}>Paid by Idlex for each job it runs</Mono></div>
      <div style={{ position: "absolute", right: 40, top: 34, display: "flex", gap: 10 }}>
        {[0, 1, 2, 3].map((k) => <span key={k} style={{ width: 22, height: 22, borderRadius: "50%", background: t >= 34 + k * 10 ? LIME : "rgba(244,241,234,.16)", transform: `scale(${t >= 34 + k * 10 ? 1 + 0.4 * (1 - io(t, 34 + k * 10, 42 + k * 10)) : 1})` }} />)}
      </div>
    </div>
    <div style={{ marginTop: 18 }}>
      <Row k="Verified Lumeo jobs this hour" v={t < 36 ? <Mono size={18}>pending</Mono> : <><Check on={io(t, 36, 46)} />Counted</>} on={0.35 + 0.65 * io(t, 30, 40)} />
      <Row k="Holds the hour's minimum $LUMEO" v={t < 70 ? <Mono size={18}>pending</Mono> : <><Check on={io(t, 70, 80)} />Contract checked</>} on={0.35 + 0.65 * io(t, 62, 72)} />
      <Row k="$LUMEO credit" v={t < 86 ? <Mono size={18}>pending</Mono> : <><Check on={io(t, 86, 96)} />Credited</>} on={0.35 + 0.65 * io(t, 80, 90)} />
    </div>
  </div>
);

/** The wallet claims it itself on lumeo.technology. */
const Claim: React.FC<{ t: number }> = ({ t }) => {
  const press = io(t, 32, 36) * (1 - io(t, 36, 42)), done = t >= 40;
  const cx = 500 + (1 - io(t, 6, 30)) * 240, cy = 556 + (1 - io(t, 6, 30)) * 150;
  return (
    <div style={{ position: "absolute", inset: 0, ...GLOSS, borderRadius: 36, overflow: "hidden", fontFamily: TEXT, color: WHITE }}>
      <Finish t={t} />
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "24px 32px", borderBottom: `1px solid ${LINE}` }}>
        {[ROSE, C.amber, LIME].map((c) => <span key={c} style={{ width: 14, height: 14, borderRadius: "50%", background: c }} />)}
        <div style={{ marginLeft: 20, flex: 1, padding: "10px 20px", borderRadius: 999, background: PANEL2, fontFamily: MONO, fontSize: 22, color: WHITE }}>lumeo.technology</div>
      </div>
      <div style={{ padding: "90px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.03em" }}>Your $LUMEO credits</span>
          <span style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 999, background: PANEL2 }}><span style={{ width: 10, height: 10, borderRadius: "50%", background: LIME }} /><Mono color={WHITE} upper={false}>0x…7e2</Mono></span>
        </div>
        <div style={{ marginTop: 20 }}>
          <Row k="From verified Lumeo jobs on your node" v={<><Check />Ready</>} />
          <Row k="Claimed by" v="This wallet" />
        </div>
        <div style={{ marginTop: 80, display: "flex", justifyContent: "center" }}>
          <div style={{ width: 520, height: 104, borderRadius: 999, display: "flex", alignItems: "center", justifyContent: "center", gap: 14, background: done ? "linear-gradient(180deg, #DDF77A, #B5DE3C)" : "linear-gradient(180deg, #FFFFFF, #E4DFD4)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.8), ${done ? "0 14px 40px rgba(194,234,78,.35)" : lift(SHADE, 0.5)}`, color: BG, fontFamily: DISPLAY, fontWeight: 800, fontSize: 42, transform: `scale(${(1 - press * 0.05) * (done ? 0.94 + 0.06 * pop(t, 40, 30, 260, 10) : 1)})` }}>
            {done ? <><Check size={36} on={io(t, 40, 50)} />Claimed</> : "Claim"}
          </div>
        </div>
      </div>
      {/* the pointer */}
      <svg width={44} height={52} viewBox="0 0 22 26" style={{ position: "absolute", left: cx, top: cy, opacity: 1 - io(t, 48, 58) }}><path d="M2 2l17 10-7.5 2 4.5 8-3 1.5-4.5-8L3 20z" fill={WHITE} stroke={BG} strokeWidth={1.6} strokeLinejoin="round" /></svg>
    </div>
  );
};

const BEATS = [
  { at: 0, kicker: "01 · A Lumeo job on an Idlex GPU node", lines: ["Every verified job", "is one entry."], sub: "Each Lumeo job the network verifies counts once in that hour's $LUMEO round." },
  { at: 135, kicker: "02 · Still verified at the hour", lines: ["A disputed job", "drops out."], sub: "Only jobs that are still verified when the hour settles count." },
  { at: CUT_ROOT, kicker: "03 · Random, from the receipt root", lines: ["Each job draws", "from the root."], sub: "Between the hour's min and max. Anyone with the receipts can recompute it." },
  { at: CUT_WALLET, kicker: "04 · The wallet Idlex pays", lines: ["It goes to", "the node owner."], sub: "The owner holds the hour's minimum $LUMEO, and the contract checks it." },
  { at: CUT_CLAIM, kicker: "05 · On lumeo.technology", lines: ["The wallet", "claims it itself."], sub: "No one claims for it. The credit waits for the wallet." },
];
export const BEAT_AT = BEATS.map((b) => b.at);

const Stage: React.FC = () => {
  const s = useCurrentFrame(), i = BEATS.filter((b) => s >= b.at).length - 1, B = BEATS[i], t = s - B.at;
  const panel = (at: number, prev: React.ReactNode, next: React.ReactNode) => (s < at ? prev : <><div style={{ position: "absolute", inset: 0 }}>{s < at + SWEEP ? prev : null}</div><Sweep p={io(s, at, at + SWEEP)} cx={470} cy={390} reach={640} inner={PLATE + 12}>{next}</Sweep></>);
  const dial = <Dial s={s} />, root = <Root t={s - CUT_ROOT} />, wallet = <Wallet t={s - CUT_WALLET} />, claim = <Claim t={s - CUT_CLAIM} />;
  const right = s < CUT_ROOT ? dial : s < CUT_WALLET ? panel(CUT_ROOT, dial, root) : s < CUT_CLAIM ? panel(CUT_WALLET, root, wallet) : panel(CUT_CLAIM, wallet, claim);
  const cam = lin(s, 0, 555), P = i > 0 ? BEATS[i - 1] : null;
  const inn = (k: number) => io(t, 3 + k * 3, 17 + k * 3), out = (k: number) => io(t, k * 3, 14 + k * 3);
  const head = (b: (typeof BEATS)[number], clip: (k: number) => string) => (
    <div style={{ position: "absolute", left: 0, top: 0, width: 740 }}>
      <div style={{ height: 32, clipPath: clip(0) }}><Mono size={22} color={C.amber}>{b.kicker}</Mono></div>
      <div style={{ marginTop: 22, fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, lineHeight: 1.02, letterSpacing: "-0.045em", color: WHITE }}>
        {b.lines.map((l, k) => <div key={k} style={{ clipPath: clip(k + 1) }}>{k ? <Sun>{l}</Sun> : l}</div>)}
      </div>
      <div style={{ marginTop: 34, fontFamily: TEXT, fontWeight: 500, fontSize: 32, lineHeight: 1.35, color: MUTED, clipPath: clip(3) }}>{b.sub}</div>
    </div>
  );
  return (
    <Night at="71% 50%">
      <div style={{ position: "absolute", left: 100, top: 70, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: WHITE, letterSpacing: "-0.03em" }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, color: MUTED }}>× idlex</span></div>
      <Layer p={cam} depth={0.35}>
      <div style={{ position: "absolute", left: 100, top: 300, width: 740 }}>
        {P && out(3) < 1 && head(P, (k) => `inset(-12px -12px -24px ${out(k) * 100}%)`)}
        {head(B, (k) => `inset(-12px ${(1 - inn(k)) * 100}% -24px -12px)`)}
      </div>
      </Layer>
      <div style={{ position: "absolute", left: 100, bottom: 80, display: "flex", alignItems: "center", gap: 12, padding: "12px 22px", borderRadius: 999, ...GLOSS, color: WHITE, fontFamily: TEXT, fontWeight: 600, fontSize: 24 }}>
        <span style={{ width: 12, height: 12, borderRadius: "50%", background: LIME, boxShadow: `0 0 0 ${4 + 3 * Math.abs(Math.sin(s / 10))}px rgba(194,234,78,.22)` }} />Live · every hour
      </div>
      <Push p={cam} to={1.045} at="72% 50%"><Layer p={cam} depth={1}><div style={{ position: "absolute", left: 900, top: 150, width: 940, height: 780, filter: "drop-shadow(0 30px 40px rgba(3,1,16,.5)) drop-shadow(0 80px 120px rgba(3,1,16,.45))" }}>{right}</div></Layer></Push>
      {/* where we are in the story */}
      <div style={{ position: "absolute", left: 100, top: 230, display: "flex", gap: 10 }}>
        {BEATS.map((_, k) => <span key={k} style={{ width: k === i ? 46 : 18, height: 8, borderRadius: 4, background: k <= i ? LIME : "rgba(244,241,234,.18)" }} />)}
      </div>
    </Night>
  );
};

/* ---------------- the coin, the opening and the end card ---------------- */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.7} color="#D9D2FF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);
const Headline: React.FC<{ lines: [string, string]; x: number; y: number; size: number; from?: number }> = ({ lines, x, y, size, from = 0 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.045em", color: WHITE }}>
      {lines.map((l, k) => <div key={k} style={{ clipPath: `inset(0 ${(1 - io(f, from + k * 7, from + k * 7 + 18)) * 100}% 0 0)` }}>{k ? <Sun>{l}</Sun> : l}</div>)}
    </div>
  );
};
/** A flat hour ring behind the coin, the one motif carried through the film. */
const Ring: React.FC<{ x: number; y: number; r: number; p: number }> = ({ x, y, r, p }) => (
  <svg style={{ position: "absolute", inset: 0 }} width={1920} height={1080}>
    {Array.from({ length: 60 }, (_, k) => {
      const a = (k * 6 * Math.PI) / 180, long = k % 5 === 0;
      return <line key={k} x1={x + r * Math.sin(a)} y1={y - r * Math.cos(a)} x2={x + (r + (long ? 26 : 16)) * Math.sin(a)} y2={y - (r + (long ? 26 : 16)) * Math.cos(a)} stroke={k / 60 <= p ? LIME : "rgba(244,241,234,.22)"} strokeWidth={long ? 4 : 2} strokeLinecap="round" />;
    })}
  </svg>
);

const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Night at="78% 52%">
      <Push p={lin(f, 0, 105)} to={1.05} at="79% 52%">
      <Ring x={1520} y={540} r={340} p={lin(f, 0, 100)} />
      <CoinShadow x={1520} y={540} size={265} color="rgba(3,1,16,.6)" />
      <Coin x={1520} y={540} size={265} turn={[0.12 + Math.sin(f / 26) * 0.05, -0.95 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 110, top: 220, opacity: io(f, 2, 12) }}><Mono size={24} color={C.amber}>For Idlex node owners</Mono></div>
      <Headline lines={["Every Lumeo job", "runs on someone's GPU."]} x={104} y={280} size={90} from={4} />
      <div style={{ position: "absolute", left: 110, top: 500, fontFamily: TEXT, fontWeight: 600, fontSize: 42, color: WHITE, opacity: io(f, 34, 48), transform: `translateY(${(1 - io(f, 34, 48)) * 16}px)` }}>What does its owner get from Lumeo?</div>
    </Night>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame(), show = (k: number) => io(f, 16 + k * 6, 30 + k * 6), u = f < 28 ? 0 : pop(f, 28);
  return (
    <Night at="78% 50%">
      <Push p={lin(f, 0, 90)} to={1.04} at="79% 50%">
      <Ring x={1530} y={540} r={340} p={1} />
      <CoinShadow x={1530} y={540} size={270} color="rgba(3,1,16,.6)" />
      <Coin x={1530} y={540} size={270} turn={[0.16 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.008]} />
      </Push>
      <div style={{ position: "absolute", left: 110, top: 190, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: WHITE, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: MUTED }}>× idlex</span></div>
      <Headline lines={["Live for Idlex", "node owners."]} x={104} y={290} size={116} from={8} />
      <div style={{ position: "absolute", left: 110, top: 572, fontFamily: TEXT, fontWeight: 600, fontSize: 42, color: WHITE, opacity: show(1) }}>$LUMEO for verified Lumeo jobs, every hour.</div>
      <div style={{ position: "absolute", left: 110, top: 676, opacity: Math.min(1, u * 2), transform: `translateY(${(1 - u) * 30}px) scale(${0.95 + 0.05 * u})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #E4DFD4)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(SHADE, 0.6)}`, color: BG, fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", padding: "20px 44px 24px", borderRadius: 999 }}>lumeo.technology/idlex</div>
    </Night>
  );
};

export const CUTS = [0, STAGE, END];
const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Stage key="s" />, <End key="e" />];
const Cut: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  return first ? <AbsoluteFill>{children}</AbsoluteFill> : <Sweep p={io(f, 0, SWEEP)} cx={960} cy={540} reach={1200}>{children}</Sweep>;
};

export const NodeRewardsFilm: React.FC = () => (
  <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={CUTS[i]} durationInFrames={(CUTS[i + 1] ?? NODE_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? SWEEP + 1 : 0)}><Cut first={i === 0}>{shot}</Cut></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-node-rewards.wav")} />
  </AbsoluteFill>
);
