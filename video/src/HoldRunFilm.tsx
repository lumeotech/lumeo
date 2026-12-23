import React from "react";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CoinShadow, darkGloss, Ground, Layer, lift, pop, Push, Scale, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * One $LUMEO holder, two ways in: hold for NVDA, run an Idlex GPU node for $LUMEO. 25 s at 30 frames a second, 120 beats
 * a minute (a beat is 15 frames). NVDA leads and is biggest. Its look is "color fields": each part is one full-bleed flat
 * colour ground (NVDA green for holding, violet for running), with the ticker set huge in outline behind crisp dark
 * cards; the glossy 3D coin is the only 3D. Every cut is a venetian blind: the next shot closes in as horizontal slats.
 * The vault is live but its first epochs are still coming, so nothing says NVDA has been paid. No amounts, minimum
 * figure, cap, pool, addresses or CA. The wallet labels and job tags are made up.
 */
const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["700", "800"], subsets: ["latin"] });
const { fontFamily: TEXT } = loadText("normal", { weights: ["500", "600"], subsets: ["latin"] });
export const HOLD_RUN_FRAMES = 750;
const GREEN = "#0D2611", GREEN2 = "#163A1B", NV = "#76D33A", VIOLET = "#1A1138", VIOLET2 = "#2A1D57", LIME = "#C2EA4E";
const CARD = "#0B0A0A", CARD2 = "#1A1816", WHITE = "#F4F1EA", MUTED = "#A09A90", LINE = "rgba(244,241,234,.12)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const BLIND = 18, SLATS = 12;
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
// the fields' own texture: twelve faint slat lines, the same slats the cuts close in
const SLAT_LINES = "repeating-linear-gradient(180deg, rgba(255,255,255,.055) 0px, rgba(255,255,255,.055) 1.5px, transparent 1.5px, transparent 90px)";
const Field: React.FC<{ violet?: boolean; at?: string; children?: React.ReactNode }> = ({ violet, at = "68% 42%", children }) => violet
  ? <Ground base={VIOLET} light="#3B2A80" edge="#0B0720" pattern={SLAT_LINES} patternSize="100% 90px" at={at} grain={0.08}>{children}</Ground>
  : <Ground base={GREEN} light="#24652B" edge="#051209" pattern={SLAT_LINES} patternSize="100% 90px" at={at} grain={0.08}>{children}</Ground>;
const SHADE = "rgba(0,0,0,.42)";
/** The shot's cards as one cluster, scaled to fill the right of the frame. */
const Cluster: React.FC<{ children: React.ReactNode }> = ({ children }) => <AbsoluteFill style={{ transform: "translateY(70px)" }}><Scale k={1.24} at="1840px 480px">{children}</Scale></AbsoluteFill>;
// shots: opening, hold (epoch), hold (vault), run, both, end
export const CUTS = [0, 105, 240, 375, 585, 660];

const Grad: React.FC<{ children: React.ReactNode; bg: string }> = ({ children, bg }) => <span style={{ backgroundImage: bg, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "none" }}>{children}</span>;
const NVTEXT = `linear-gradient(100deg, ${LIME}, ${NV} 60%, #3FA81C)`;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string; upper?: boolean }> = ({ children, size = 20, color = MUTED, upper = true }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: upper ? "uppercase" : "none", color }}>{children}</span>
);
const Check: React.FC<{ size?: number; on?: number; color?: string }> = ({ size = 28, on = 1, color = NV }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}>
    <circle cx={12} cy={12} r={11} fill={color} opacity={on} />
    <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke={CARD} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={16} strokeDashoffset={16 * (1 - on)} />
  </svg>
);
const Pill: React.FC<{ dot: string; children: React.ReactNode; bg?: string }> = ({ dot, children, bg = "rgba(244,241,234,.08)" }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 999, background: bg, fontFamily: MONO, fontSize: 18, letterSpacing: "0.08em", textTransform: "uppercase", color: WHITE, whiteSpace: "nowrap" }}>
    <span style={{ width: 10, height: 10, borderRadius: "50%", background: dot }} />{children}
  </span>
);
const Token: React.FC<{ color: string; label: string; size?: number; style?: React.CSSProperties }> = ({ color, label, size = 30, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "8px 16px 8px 8px", borderRadius: 999, background: CARD2, boxShadow: `inset 0 0 0 1px ${LINE}`, ...style }}>
    <span style={{ width: size, height: size, borderRadius: "50%", background: `linear-gradient(160deg, #FFFFFF 0%, ${color} 34%, ${color} 70%, rgba(0,0,0,.35) 100%)` }} />
    <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size * 0.62, letterSpacing: "0.06em", color: WHITE }}>{label}</span>
  </span>
);
const Card: React.FC<{ x: number; y: number; w: number; h: number; title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }> = ({ x, y, w, h, title, right, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 30, ...darkGloss(SHADE), overflow: "hidden", fontFamily: TEXT, color: WHITE }}>
    <TopLight strength={0.07} /><CardSheen />
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "26px 32px 20px", borderBottom: `1px solid ${LINE}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>{title}</div>{right}
    </div>
    <div style={{ position: "relative", padding: "22px 32px" }}>{children}</div>
  </div>
);
const CardSheen: React.FC = () => <Sheen p={lin(useCurrentFrame(), 16, 130)} strength={0.06} />;
const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode; on?: number }> = ({ k, v, on = 1 }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 0", borderBottom: `1px solid ${LINE}`, opacity: on, transform: `translateY(${(1 - on) * 12}px)` }}>
    <span style={{ fontSize: 26, color: MUTED }}>{k}</span>
    <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 26, fontWeight: 600 }}>{v}</span>
  </div>
);
/** A glossy wallet card: the same holder in both halves of the film. */
const Wallet: React.FC<{ x: number; y: number; w?: number; tag: string; kind: string; accent: string; children?: React.ReactNode; shine?: number }> = ({ x, y, w = 560, tag, kind, accent, children, shine = 0 }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: 250, borderRadius: 30, background: "linear-gradient(135deg, #24221F 0%, #0B0A0A 60%, #1F2A1C 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.2), inset 0 0 0 1px rgba(244,241,234,.16), ${lift(SHADE)}`, overflow: "hidden", fontFamily: TEXT, color: WHITE }}>
    <TopLight strength={0.08} />
    <div style={{ position: "absolute", top: 0, bottom: 0, left: -200 + shine * (w + 400), width: 110, transform: "skewX(-18deg)", background: "rgba(244,241,234,.1)" }} />
    <div style={{ position: "absolute", left: 34, top: 30, padding: "6px 12px", borderRadius: 8, background: accent, fontFamily: MONO, fontSize: 17, letterSpacing: "0.08em", color: CARD }}>{kind}</div>
    <div style={{ position: "absolute", right: 34, top: 28, width: 76, height: 56, borderRadius: 12, background: "linear-gradient(135deg, #F4F5F7, #8E99A4 50%, #E3E7EC)" }}>
      {[18, 36].map((t) => <div key={t} style={{ position: "absolute", left: 0, right: 0, top: t, height: 2, background: "rgba(11,10,10,.35)" }} />)}
    </div>
    <div style={{ position: "absolute", left: 34, top: 96, fontFamily: MONO, fontSize: 72 }}>0x…{tag}</div>
    <div style={{ position: "absolute", left: 34, right: 34, bottom: 24 }}>{children}</div>
  </div>
);

/** The cut: the next shot closes in as horizontal slats, top slat first. */
const Blinds: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  if (first || f > BLIND + 6) return <AbsoluteFill>{children}</AbsoluteFill>;
  const h = 1080 / SLATS, polys = Array.from({ length: SLATS }, (_, k) => { const g = io(f, k * 0.5, BLIND - 5 + k * 0.5) * h; const y0 = k * h + (h - g) / 2; return `0px ${y0}px, 1920px ${y0}px, 1920px ${y0 + g}px, 0px ${y0 + g}px, 0px ${y0}px`; });
  // one polygon walking the slats in turn: each slat is closed off by returning to the left edge
  return <AbsoluteFill style={{ clipPath: `polygon(${polys.join(", ")})` }}>{children}</AbsoluteFill>;
};

/** A part's headline column: kicker, two big lines, a short line under. */
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; grad: string; sub: string; kc?: string; size?: number }> = ({ f, kicker, lines, grad, sub, kc = LIME, size = 76 }) => {
  const w = (k: number) => io(f, 6 + k * 5, 22 + k * 5);
  return (
    <div style={{ position: "absolute", left: 100, top: 250, width: 560 }}>
      <div style={{ opacity: w(0) }}><Mono size={22} color={kc}>{kicker}</Mono></div>
      <div style={{ marginTop: 22, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.045em", color: WHITE }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden" }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Grad bg={grad}>{l}</Grad> : l}</div></div>)}
      </div>
      <div style={{ marginTop: 28, fontFamily: TEXT, fontWeight: 500, fontSize: 27, lineHeight: 1.35, color: "rgba(244,241,234,.75)", opacity: w(3) }}>{sub}</div>
    </div>
  );
};
const Ghost: React.FC<{ text: string; color: string; size?: number; right?: number; bottom?: number }> = ({ text, color, size = 560, right = -40, bottom = -150 }) => (
  <div style={{ position: "absolute", right, bottom, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.06em", lineHeight: 1, color: "transparent", WebkitTextStroke: `3px ${color}` }}>{text}</div>
);
const Top: React.FC<{ part: string; color: string }> = ({ part, color }) => (
  <>
    <div style={{ position: "absolute", left: 100, top: 70, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: WHITE, letterSpacing: "-0.03em" }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, color: "rgba(244,241,234,.6)" }}>{part}</span></div>
    <div style={{ position: "absolute", right: 100, top: 66 }}><Pill dot={color} bg="rgba(0,0,0,.35)">One holder · two ways in</Pill></div>
  </>
);

/* ---------------- 1. Hold: a whole epoch above the minimum ---------------- */
const HoldEpoch: React.FC = () => {
  const f = useCurrentFrame(), p = io(f, 14, 104), W = 700, H = 175, MIN = 0.42, cam = lin(f, 0, 160);
  const path = [0.66, 0.7, 0.68, 0.74, 0.72, 0.78, 0.76, 0.8].map((v, i, a) => `${(i / (a.length - 1)) * W},${H - v * H}`).join(" ");
  return (
    <Field>
      <Push p={cam} to={1.04} at="70% 50%">
      <Layer p={cam} depth={0.3}><Ghost text="NVDA" color="rgba(118,211,58,.16)" /></Layer>
      <Layer p={cam} depth={1}><Cluster>
      <Card x={960} y={210} w={860} h={430} title={<Mono color={WHITE}>Epoch · 6 hours</Mono>} right={
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}><Mono>0h</Mono><div style={{ width: 280, height: 10, borderRadius: 5, background: "rgba(244,241,234,.1)", overflow: "hidden" }}><div style={{ width: `${p * 100}%`, height: "100%", background: NV }} /></div><Mono>6h</Mono></div>
      }>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: MONO, fontSize: 28 }}>0x…a3f</span><Pill dot={NV}>Your wallet</Pill>
        </div>
        <svg width={W + 90} height={H + 30} style={{ display: "block", marginTop: 14, overflow: "visible" }}>
          <line x1={0} x2={W} y1={H - MIN * H} y2={H - MIN * H} stroke={MUTED} strokeWidth={2} strokeDasharray="8 8" />
          <text x={W + 12} y={H - MIN * H + 6} fill={MUTED} fontFamily={MONO} fontSize={16} letterSpacing="0.08em">MINIMUM</text>
          <defs><clipPath id="hold"><rect x={0} y={-20} width={W * p} height={H + 60} /></clipPath></defs>
          <polyline clipPath="url(#hold)" points={path} fill="none" stroke={NV} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <Row k="Above the minimum" v={<><Check on={io(f, 104, 114)} />All epoch</>} on={io(f, 100, 110)} />
      </Card>
      <div style={{ position: "absolute", left: 960, top: 670, width: 860, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "24px 32px", boxSizing: "border-box", borderRadius: 24, background: `linear-gradient(170deg, #2A5A2C, ${GREEN2})`, boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(194,234,78,.18), ${lift(SHADE, 0.7)}`, opacity: Math.min(1, io(f, 60, 66) * 2), transform: `translateY(${(1 - (f < 60 ? 0 : pop(f, 60))) * 40}px)`, fontFamily: TEXT, color: WHITE }}>
        <span style={{ display: "flex", alignItems: "center", gap: 16 }}><span style={{ fontFamily: MONO, fontSize: 26 }}>0x…2fa</span><Pill dot={LIME}>Whitelist</Pill></span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 26, fontWeight: 600 }}><Check />In this epoch too</span>
      </div>
      </Cluster></Layer>
      </Push>
      <Top part="/ nvda vault" color={NV} />
      <Head f={f} kicker="01 · Hold" lines={["Hold $LUMEO", "all epoch."]} grad={NVTEXT} sub="Stay above the minimum for a whole 6-hour epoch, or be on the whitelist." />
    </Field>
  );
};

/* ---------------- 2. Hold: NVDA from the vault ---------------- */
const HoldVault: React.FC = () => {
  const f = useCurrentFrame(), cam = lin(f, 0, 160);
  return (
    <Field>
      <Push p={cam} to={1.04} at="70% 50%">
      <Layer p={cam} depth={0.3}><Ghost text="NVDA" color="rgba(118,211,58,.16)" /></Layer>
      <Layer p={cam} depth={1}><Cluster>
      <Card x={960} y={190} w={860} h={330} title={<><Token color={NV} label="NVDA" size={30} /><Mono color={WHITE}>Lumeo NVDA vault</Mono></>} right={<Pill dot={NV}>Live</Pill>}>
        <Row k="Chain" v="Robinhood Chain" />
        <Row k="Each 6-hour epoch" v={<span style={{ fontFamily: MONO, fontSize: 26 }}>distribute()</span>} />
        <Row k="Status" v={<Pill dot={C.amber}>First epochs coming</Pill>} />
      </Card>
      {[0, 1, 2].map((k) => {
        const u = io(f, 34 + k * 7, 56 + k * 7);
        if (u <= 0 || u >= 1) return null;
        return <Token key={k} color={NV} label="NVDA" size={34} style={{ position: "absolute", left: 1080 + k * 150, top: 470 + u * 230 - Math.sin(Math.PI * u) * 50 }} />;
      })}
      <Wallet x={960} y={570} w={860} tag="a3f" kind="YOUR WALLET" accent={NV} shine={io(f, 60, 80)}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 26, color: MUTED }}>Your share of NVDA</span>
          <span style={{ display: "flex", gap: 10 }}>{[0, 1, 2].map((k) => { const d = f < 48 + k * 7 ? 0 : pop(f, 48 + k * 7, 30, 240, 11); return <Token key={k} color={NV} label="NVDA" size={28} style={{ opacity: Math.min(1, d * 2), transform: `translateY(${(1 - d) * -26}px) scale(${0.7 + 0.3 * d})` }} />; })}</span>
        </div>
      </Wallet>
      </Cluster></Layer>
      </Push>
      <Top part="/ nvda vault" color={NV} />
      <Head f={f} kicker="02 · NVDA" lines={["NVDA comes", "from the vault."]} grad={NVTEXT} sub="Each epoch, distribute() sends each wallet its share. First epochs coming." />
    </Field>
  );
};

/* ---------------- 3. Run: the same holder runs an Idlex GPU node ---------------- */
export const JOB_AT = [18, 34, 50, 66, 82];
const Run: React.FC = () => {
  const f = useCurrentFrame(), cam = lin(f, 0, 210);
  return (
    <Field violet>
      <Push p={cam} to={1.04} at="70% 50%">
      <Layer p={cam} depth={0.3}><Ghost text="$LUMEO" color="rgba(176,140,255,.16)" size={420} bottom={-90} /></Layer>
      <Layer p={cam} depth={1}><Cluster>
      <Card x={960} y={190} w={860} h={390} title={<><Img src={staticFile("idlex-mark.svg")} style={{ width: 28, height: 28 }} /><Mono color={WHITE}>Your Idlex GPU node</Mono></>} right={<Pill dot={LIME}>This hour</Pill>}>
        {JOB_AT.map((t, k) => (
          <div key={k} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 0", borderBottom: `1px solid ${LINE}`, opacity: io(f, t, t + 8), transform: `translateX(${(1 - io(f, t, t + 8)) * -20}px)` }}>
            <span style={{ fontFamily: MONO, fontSize: 24 }}>lumeo-{["b41", "c07", "d9a", "e25", "f6c"][k]}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 24, fontWeight: 600 }}><Check size={24} on={io(f, t + 6, t + 14)} color={LIME} />Verified · one entry</span>
          </div>
        ))}
      </Card>
      <Wallet x={960} y={620} w={860} tag="a3f" kind="SAME WALLET · NODE OWNER" accent={LIME} shine={io(f, 150, 170)}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 25, fontWeight: 600, opacity: io(f, 110, 120) }}><Check size={26} on={io(f, 114, 124)} color={LIME} />Holds the hour's minimum</span>
          <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 25, fontWeight: 600, opacity: io(f, 140, 150) }}><Check size={26} on={io(f, 144, 154)} color={LIME} />$LUMEO credited</span>
        </div>
      </Wallet>
      </Cluster></Layer>
      </Push>
      <Top part="× idlex" color={C.violet} />
      <Head f={f} kicker="03 · Run" lines={["Run a node", "for $LUMEO too."]} grad={SUNSET} kc={C.amber} sub="The same holder can run an Idlex GPU node. Each verified Lumeo job counts in the hourly $LUMEO round." />
    </Field>
  );
};

/* ---------------- 4. Both: hold for NVDA, run a node for $LUMEO ---------------- */
const Both: React.FC = () => {
  const f = useCurrentFrame(), a = io(f, 4, 20), b = io(f, 14, 30);
  return (
    <AbsoluteFill style={{ background: CARD }}>
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1240, clipPath: `inset(0 ${(1 - a) * 100}% 0 0)` }}>
        <Field at="40% 50%" />
        <Ghost text="NVDA" color="rgba(118,211,58,.2)" size={600} right={-80} bottom={-170} />
        <div style={{ position: "absolute", left: 100, top: 300, transform: `scale(${1 + 0.05 * lin(f, 0, 75)})`, transformOrigin: "left center" }}>
          <Mono size={24} color={LIME}>Hold $LUMEO</Mono>
          <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 230, letterSpacing: "-0.05em", lineHeight: 1, filter: "drop-shadow(0 14px 30px rgba(0,0,0,.4))" }}><Grad bg={NVTEXT}>NVDA</Grad></div>
          <div style={{ marginTop: 20, fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: WHITE }}>from the vault, each 6-hour epoch</div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1240, top: 0, bottom: 0, right: 0, clipPath: `inset(0 0 0 ${(1 - b) * 100}%)`, boxShadow: "inset 18px 0 40px rgba(0,0,0,.35)" }}>
        <Field violet at="40% 50%" />
        <div style={{ position: "absolute", left: 70, top: 380, transform: `scale(${1 + 0.05 * lin(f, 0, 75)})`, transformOrigin: "left center" }}>
          <Mono size={22} color={C.amber}>Run an Idlex node</Mono>
          <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 112, letterSpacing: "-0.045em", lineHeight: 1, filter: "drop-shadow(0 12px 26px rgba(0,0,0,.4))" }}><Grad bg={SUNSET}>$LUMEO</Grad></div>
          <div style={{ marginTop: 18, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: WHITE }}>from the hourly round</div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 100, top: 90, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: WHITE, letterSpacing: "-0.03em" }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, color: "rgba(244,241,234,.6)" }}>one holder · two ways in</span></div>
    </AbsoluteFill>
  );
};

/* ---------------- the coin, the opening and the end card ---------------- */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.7} color="#DFFFD0" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);
const Opening: React.FC = () => {
  const f = useCurrentFrame(), w = (k: number) => io(f, 4 + k * 6, 20 + k * 6);
  return (
    <Field at="30% 40%">
      <Push p={lin(f, 0, 105)} to={1.05} at="78% 65%">
      <Layer p={lin(f, 0, 105)} depth={0.4}><Ghost text="NVDA" color="rgba(118,211,58,.12)" size={620} right={-60} bottom={-180} /></Layer>
      <CoinShadow x={1600} y={660} size={280} />
      <Coin x={1600} y={660} size={280} turn={[0.14 + Math.sin(f / 26) * 0.05, -0.95 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 110, top: 220, opacity: w(0) }}><Mono size={24} color={LIME}>For $LUMEO holders</Mono></div>
      <div style={{ position: "absolute", left: 104, top: 270, fontFamily: DISPLAY, fontWeight: 800, fontSize: 100, lineHeight: 1.04, letterSpacing: "-0.045em", color: WHITE, textShadow: "0 8px 30px rgba(0,0,0,.3)" }}>
        {["Holding a token", "usually means waiting."].map((l, k) => <div key={k} style={{ overflow: "hidden" }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Grad bg={NVTEXT}>{l}</Grad> : l}</div></div>)}
      </div>
      <div style={{ position: "absolute", left: 110, top: 530, fontFamily: TEXT, fontWeight: 600, fontSize: 44, color: WHITE, opacity: io(f, 34, 48), transform: `translateY(${(1 - io(f, 34, 48)) * 16}px)` }}>With $LUMEO there are two ways in.</div>
    </Field>
  );
};
const End: React.FC = () => {
  const f = useCurrentFrame(), w = (k: number) => io(f, 10 + k * 6, 26 + k * 6), u = f < 34 ? 0 : pop(f, 34);
  return (
    <Field at="74% 50%">
      <Push p={lin(f, 0, 90)} to={1.04} at="78% 50%">
      <CoinShadow x={1610} y={540} size={270} />
      <Coin x={1610} y={540} size={270} turn={[0.16 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.008]} />
      </Push>
      <div style={{ position: "absolute", left: 110, top: 170, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: WHITE, letterSpacing: "-0.03em", opacity: w(0) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "rgba(244,241,234,.6)" }}>× idlex</span></div>
      <div style={{ position: "absolute", left: 104, top: 260, fontFamily: DISPLAY, fontWeight: 800, fontSize: 94, lineHeight: 1.04, letterSpacing: "-0.045em", color: WHITE, textShadow: "0 8px 30px rgba(0,0,0,.3)" }}>
        {["The NVDA vault is live", "on Robinhood Chain."].map((l, k) => <div key={k} style={{ overflow: "hidden" }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Grad bg={NVTEXT}>{l}</Grad> : l}</div></div>)}
      </div>
      <div style={{ position: "absolute", left: 110, top: 490, display: "flex", gap: 16, opacity: w(3) }}>
        <Pill dot={C.amber} bg="rgba(0,0,0,.35)">First epochs coming</Pill><Pill dot={LIME} bg="rgba(0,0,0,.35)">Node rounds every hour</Pill>
      </div>
      <div style={{ position: "absolute", left: 110, top: 590, opacity: Math.min(1, u * 2), transform: `translateY(${(1 - u) * 30}px) scale(${0.95 + 0.05 * u})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #ECE6DA)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(SHADE, 0.6)}`, color: CARD, fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", padding: "20px 44px 24px", borderRadius: 999 }}>lumeo.technology/idlex</div>
    </Field>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <HoldEpoch key="he" />, <HoldVault key="hv" />, <Run key="r" />, <Both key="b" />, <End key="e" />];
export const HoldRunFilm: React.FC = () => (
  <AbsoluteFill style={{ background: GREEN, overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={CUTS[i]} durationInFrames={(CUTS[i + 1] ?? HOLD_RUN_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? BLIND + 7 : 0)}><Blinds first={i === 0}>{shot}</Blinds></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-hold-run.wav")} />
  </AbsoluteFill>
);
