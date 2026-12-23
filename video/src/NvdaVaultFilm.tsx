import React from "react";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CoinShadow, darkGloss, Ground, lift, pop, Push, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * How a $LUMEO holder's NVDA comes from the Lumeo × Idlex collab, 25 s at 30 frames a second and 120 beats a minute (a
 * beat is 15 frames). Flat and designed, in the house manner (warm cream ground, dark UI cards, a huge two-line headline
 * with the sunset second line); the glossy 3D coin is the only 3D. Its own look is "printed steps": a dark rail on the
 * left lists the five steps, and each step prints down out of a slot as a dark card, the way a receipt comes out of a
 * printer. The cuts into and out of the steps are a print head passing down the frame. It shows the mechanism only:
 * no amounts, rates, minimum figure, dates, addresses or contract. The vault is deployed but pays no one yet, so the
 * film says "first epochs coming". The wallet labels (0x…a3f and the rest) are made up.
 */
const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["700", "800"], subsets: ["latin"] });
const { fontFamily: TEXT } = loadText("normal", { weights: ["500", "600"], subsets: ["latin"] });
export const NVDA_FRAMES = 750;
const INK = C.ink, CARD = C.card, CARD2 = "#1E1B19", CREAM = C.cream, MUTED = C.muted, LINE = "rgba(244,241,234,.1)";
const LIME = "#C2EA4E", NV = "#5CC12E", WIPE = 16;
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const GROUND: React.CSSProperties = {
  background: CREAM,
  backgroundImage: "linear-gradient(rgba(11,10,10,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(11,10,10,.045) 1px, transparent 1px)",
  backgroundSize: "60px 60px",
};
const STAGE = 105, END = 660;
const SHADE = "rgba(70,48,24,.2)";
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
/** Warm paper under a soft light: the grid fades out with the light, fine grain, a light vignette. */
const Paper: React.FC<{ at?: string; children?: React.ReactNode }> = ({ at = "55% 40%", children }) => (
  <Ground base={CREAM} light="#FFFEFA" edge="#DDD4C3" pattern={GROUND.backgroundImage as string} patternSize="60px 60px" at={at} grain={0.05} vignette={0.16}>{children}</Ground>
);
const CardSheen: React.FC = () => <Sheen p={lin(useCurrentFrame() % 120, 10, 110)} strength={0.05} />;

const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "none" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 20, color = MUTED, style }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: "uppercase", color, ...style }}>{children}</span>
);
const Tick: React.FC<{ size?: number; color?: string; on?: number }> = ({ size = 26, color = NV, on = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}>
    <circle cx={12} cy={12} r={11} fill={color} opacity={on} />
    <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={16} strokeDashoffset={16 * (1 - on)} />
  </svg>
);
const Cross: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}><circle cx={12} cy={12} r={11} fill="none" stroke={C.rose} strokeWidth={2} /><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke={C.rose} strokeWidth={2.4} strokeLinecap="round" /></svg>
);
/** A token as a flat glossy chip: a disc with a crisp highlight band, and its name. */
const Token: React.FC<{ color: string; label: string; size?: number; style?: React.CSSProperties }> = ({ color, label, size = 30, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "8px 16px 8px 8px", borderRadius: 999, background: "rgba(244,241,234,.08)", boxShadow: `inset 0 0 0 1px ${LINE}`, ...style }}>
    <span style={{ width: size, height: size, borderRadius: "50%", background: `linear-gradient(160deg, #FFFFFF 0%, ${color} 34%, ${color} 70%, rgba(0,0,0,.35) 100%)`, boxShadow: `inset 0 0 0 2px rgba(255,255,255,.35)` }} />
    <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size * 0.62, letterSpacing: "0.06em", color: CREAM }}>{label}</span>
  </span>
);
/** A dark UI card with a mono header. */
const Card: React.FC<{ x: number; y?: number; w: number; h: number; title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }> = ({ x, y = 0, w, h, title, right, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 28, ...darkGloss(SHADE), overflow: "hidden", fontFamily: TEXT, color: CREAM }}>
    <TopLight strength={0.07} />
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "26px 30px 20px", borderBottom: `1px solid ${LINE}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>{title}</div>
      {right}
    </div>
    <div style={{ position: "relative", padding: "24px 30px" }}>{children}</div>
    <CardSheen />
  </div>
);
const Row: React.FC<{ k: string; v: React.ReactNode; on?: number }> = ({ k, v, on = 1 }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 0", borderBottom: `1px solid ${LINE}`, opacity: on, transform: `translateY(${(1 - on) * 12}px)` }}>
    <span style={{ fontSize: 24, color: MUTED }}>{k}</span>
    <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 25, fontWeight: 600 }}>{v}</span>
  </div>
);
const Pill: React.FC<{ color: string; children: React.ReactNode }> = ({ color, children }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 999, background: "rgba(244,241,234,.07)", fontFamily: MONO, fontSize: 18, letterSpacing: "0.08em", textTransform: "uppercase", color: CREAM }}>
    <span style={{ width: 10, height: 10, borderRadius: "50%", background: color }} />{children}
  </span>
);

/* ---------------- the five steps ---------------- */
/** 01: the job card, sent to an Idlex GPU node that draws and verifies it. */
const Job: React.FC<{ t: number }> = ({ t }) => {
  const drawn = io(t, 20, 68), done = t >= 70;
  return (
    <>
      <Card x={0} y={20} w={560} h={500} title={<><span style={{ width: 22, height: 22, borderRadius: 6, backgroundImage: SUNSET }} /><Mono color={CREAM}>Lumeo job</Mono></>} right={<Mono>Studio</Mono>}>
        <svg width={500} height={210} viewBox="0 0 500 210" style={{ display: "block", borderRadius: 16 }}>
          <defs><linearGradient id="jobsky" x1={0} y1={0} x2={0} y2={1}><stop offset={0} stopColor="#2A1450" /><stop offset={1} stopColor="#7B3FE4" /></linearGradient></defs>
          <rect width={500} height={210} fill="url(#jobsky)" />
          <circle cx={330} cy={170} r={92} fill={C.ember} />
          <circle cx={330} cy={170} r={64} fill={C.amber} />
          {[0, 1, 2, 3].map((k) => <rect key={k} x={0} y={150 + k * 16} width={500} height={7} fill={C.violet} opacity={0.9} />)}
          <polygon points="0,210 140,96 260,210" fill={C.rose} /><polygon points="90,210 200,130 330,210" fill="#1A0D33" />
        </svg>
        <div style={{ marginTop: 14 }}>
          <Row k="Picture" v="Background scene" />
          <Row k="Size" v="1920 × 1080" />
          <Row k="Job tag" v={<span style={{ fontFamily: MONO, fontSize: 22 }}>lumeo-a3f2</span>} />
        </div>
      </Card>
      <svg width={140} height={40} style={{ position: "absolute", left: 575, top: 250 }}>
        <line x1={0} y1={20} x2={124} y2={20} stroke={INK} strokeWidth={3} strokeDasharray="10 8" strokeDashoffset={-t * 2} />
        <path d="M118 10l14 10-14 10" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <Card x={730} y={20} w={570} h={500} title={<><Img src={staticFile("idlex-mark.svg")} style={{ width: 28, height: 28 }} /><Mono color={CREAM}>Idlex GPU node</Mono></>} right={done ? <Pill color={NV}>Verified</Pill> : <Pill color={C.amber}>Drawing</Pill>}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 170, padding: "6px 0 14px" }}>
          {Array.from({ length: 18 }, (_, k) => {
            const h = done ? 0.38 + 0.12 * Math.sin(k * 1.3) : 0.3 + 0.7 * Math.abs(Math.sin(t * 0.22 + k * 0.75));
            return <div key={k} style={{ flex: 1, height: `${h * 100}%`, borderRadius: 4, background: k % 3 ? "rgba(194,234,78,.85)" : LIME }} />;
          })}
        </div>
        <div style={{ height: 12, borderRadius: 6, background: "rgba(244,241,234,.08)", overflow: "hidden" }}><div style={{ width: `${drawn * 100}%`, height: "100%", background: LIME }} /></div>
        <div style={{ marginTop: 10 }}>
          <Row k="Network check" v={done ? <><Tick />Passed</> : <Mono>running</Mono>} />
          <Row k="Receipt" v={<><Tick on={io(t, 74, 84)} />Kept</>} on={io(t, 72, 82)} />
        </div>
      </Card>
    </>
  );
};

/** 02: the verified job's collab bonus goes into the vault, a chip at a time. */
const BONUS_CHIPS = [24, 38, 52, 66];
const Bonus: React.FC<{ t: number }> = ({ t }) => {
  const landed = BONUS_CHIPS.filter((a) => t >= a + 18).length;
  return (
    <>
      <Card x={0} y={20} w={540} h={500} title={<><Tick size={24} /><Mono color={CREAM}>Job verified</Mono></>} right={<Mono>lumeo-a3f2</Mono>}>
        <Row k="Drawn on" v="Idlex GPU node" />
        <Row k="Checked by" v="The network" />
        <Row k="Receipt" v={<><Tick size={24} />Kept</>} />
        <div style={{ marginTop: 26, padding: 22, borderRadius: 18, background: CARD2, boxShadow: `inset 0 0 0 1px ${LINE}` }}>
          <Mono>Part of every job</Mono>
          <div style={{ marginTop: 12, display: "flex", alignItems: "center", gap: 14 }}><Token color={LIME} label="COLLAB BONUS" /><span style={{ fontSize: 26, fontWeight: 600 }}>→ vault</span></div>
        </div>
      </Card>
      <Card x={700} y={20} w={600} h={500} title={<Mono color={CREAM}>NVDA vault</Mono>} right={<Pill color={NV}>Live</Pill>}>
        <div style={{ position: "relative", height: 330, borderRadius: 22, background: CARD2, boxShadow: `inset 0 0 0 1px ${LINE}`, overflow: "hidden" }}>
          {Array.from({ length: 12 }, (_, k) => <div key={k} style={{ position: "absolute", left: 0, right: 0, top: k * 28, height: 1, background: LINE }} />)}
          {Array.from({ length: 4 }, (_, k) => {
            const on = io(t, BONUS_CHIPS[k] + 18, BONUS_CHIPS[k] + 26);
            return <div key={k} style={{ position: "absolute", left: 18, right: 18, bottom: 18 + k * 62, height: 52, borderRadius: 12, background: LIME, transformOrigin: "bottom", transform: `scaleY(${on})`, opacity: on, boxShadow: "inset 0 6px 0 rgba(255,255,255,.35)" }} />;
          })}
        </div>
        <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between" }}><Mono>Collab bonus in</Mono><Mono color={CREAM}>{"■".repeat(landed) + "□".repeat(4 - landed)}</Mono></div>
      </Card>
      {BONUS_CHIPS.map((a, k) => {
        const u = io(t, a, a + 18);
        if (t < a || t > a + 19) return null;
        const x = 60 + (820 - 60) * u, y = 395 - Math.sin(Math.PI * u) * 40 + u * (420 - 395 - k * 62);
        return <Token key={k} color={LIME} label="BONUS" style={{ position: "absolute", left: x, top: y, background: CARD2 }} />;
      })}
    </>
  );
};

/** 03: the vault swaps the bonus to NVDA; the vault's layers turn over from the bottom. */
const Swap: React.FC<{ t: number }> = ({ t }) => {
  const turn = io(t, 26, 46), done = t >= 58;
  return (
    <>
      <Card x={0} y={20} w={760} h={500} title={<Mono color={CREAM} size={24}>Vault swap</Mono>} right={done ? <Pill color={NV}>Swapped</Pill> : <Pill color={C.amber}>Swapping</Pill>}>
        <div style={{ padding: 26, borderRadius: 20, background: CARD2, boxShadow: `inset 0 0 0 1px ${LINE}` }}>
          <Mono>From</Mono>
          <div style={{ marginTop: 12 }}><Token color={LIME} label="COLLAB BONUS" size={40} /></div>
        </div>
        <div style={{ display: "flex", justifyContent: "center", margin: "-14px 0" }}>
          <div style={{ position: "relative", zIndex: 1, width: 64, height: 64, borderRadius: 18, background: CREAM, display: "grid", placeItems: "center", boxShadow: `0 0 0 6px ${CARD}` }}>
            <svg width={30} height={30} viewBox="0 0 24 24" style={{ transform: `rotate(${turn * 360}deg)` }}><path d="M12 4v16M6 14l6 6 6-6" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        </div>
        <div style={{ padding: 26, borderRadius: 20, background: CARD2, boxShadow: `inset 0 0 0 1px ${done ? NV : LINE}` }}>
          <Mono>To</Mono>
          <div style={{ marginTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between" }}><Token color={NV} label="NVDA" size={40} />{done && <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 26, fontWeight: 600, opacity: io(t, 58, 66) }}><Tick />In the vault</span>}</div>
        </div>
      </Card>
      <Card x={800} y={20} w={500} h={500} title={<Mono color={CREAM}>NVDA vault</Mono>} right={<Pill color={NV}>Live</Pill>}>
        <div style={{ position: "relative", height: 330, borderRadius: 22, background: CARD2, boxShadow: `inset 0 0 0 1px ${LINE}`, overflow: "hidden" }}>
          {Array.from({ length: 4 }, (_, k) => {
            const nv = io(t, 34 + k * 7, 44 + k * 7);
            return <div key={k} style={{ position: "absolute", left: 18, right: 18, bottom: 18 + k * 62, height: 52, borderRadius: 12, background: nv > 0.5 ? NV : LIME, transform: `scaleX(${1 - Math.sin(Math.PI * nv) * 0.06})`, boxShadow: "inset 0 6px 0 rgba(255,255,255,.35)" }} />;
          })}
        </div>
        <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between" }}><Mono>Holding</Mono><Mono color={done ? NV : CREAM}>{done ? "NVDA" : "Swapping"}</Mono></div>
      </Card>
    </>
  );
};

/** 04: one 6-hour epoch; each wallet's holding drawn across it against the minimum line. */
const WALLETS = [
  { tag: "a3f", you: true, white: false, path: [0.62, 0.66, 0.64, 0.7, 0.68, 0.72, 0.7], ok: "Held all epoch" },
  { tag: "7c1", you: false, white: false, path: [0.84, 0.86, 0.88, 0.85, 0.9, 0.88, 0.9], ok: "Held all epoch" },
  { tag: "e09", you: false, white: false, path: [0.66, 0.6, 0.22, 0.1, 0.4, 0.58, 0.64], ok: "" },
  { tag: "2fa", you: false, white: true, path: [], ok: "Whitelist" },
];
const MIN = 0.45;
const Epoch: React.FC<{ t: number }> = ({ t }) => {
  const p = io(t, 10, 88), end = t >= 90, W = 640, H = 78;
  return (
    <Card x={0} y={20} w={1300} h={510} title={<Mono color={CREAM}>Epoch · 6 hours</Mono>} right={
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Mono>0h</Mono><div style={{ width: 360, height: 10, borderRadius: 5, background: "rgba(244,241,234,.08)", overflow: "hidden" }}><div style={{ width: `${p * 100}%`, height: "100%", backgroundImage: SUNSET }} /></div><Mono>6h</Mono>
      </div>
    }>
      {WALLETS.map((w, k) => {
        const pts = w.path.map((v, i) => `${(i / (w.path.length - 1)) * W},${H - v * H}`).join(" ");
        const status = !end ? null : w.ok ? <><Tick />{w.ok}</> : <><Cross />Dipped below</>;
        return (
          <div key={w.tag} style={{ display: "flex", alignItems: "center", gap: 30, padding: "8px 0", borderBottom: k < 3 ? `1px solid ${LINE}` : "none" }}>
            <div style={{ width: 250, display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontFamily: MONO, fontSize: 26, color: CREAM }}>0x…{w.tag}</span>
              {w.you && <span style={{ padding: "4px 10px", borderRadius: 8, backgroundImage: SUNSET, fontFamily: MONO, fontSize: 16, letterSpacing: "0.08em", color: INK }}>YOU</span>}
              {w.white && <span style={{ padding: "4px 10px", borderRadius: 8, background: LIME, fontFamily: MONO, fontSize: 16, letterSpacing: "0.08em", color: INK }}>LIST</span>}
            </div>
            <svg width={W} height={H} style={{ overflow: "visible" }}>
              <line x1={0} x2={W} y1={H - MIN * H} y2={H - MIN * H} stroke={MUTED} strokeWidth={2} strokeDasharray="8 8" />
              {k === 0 && <text x={W + 10} y={H - MIN * H + 6} fill={MUTED} fontFamily={MONO} fontSize={16} letterSpacing="0.08em">MINIMUM</text>}
              <defs><clipPath id={`ep${k}`}><rect x={0} y={-20} width={W * p} height={H + 40} /></clipPath></defs>
              <g clipPath={`url(#ep${k})`}>
                {w.white ? <rect x={0} y={H * 0.18} width={W} height={H * 0.26} rx={8} fill={LIME} /> : <polyline points={pts} fill="none" stroke={w.ok ? (w.you ? C.ember : CREAM) : C.rose} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />}
              </g>
            </svg>
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, fontSize: 25, fontWeight: 600, color: w.ok ? CREAM : MUTED, opacity: io(t, 90 + k * 3, 98 + k * 3) }}>{status}</div>
          </div>
        );
      })}
    </Card>
  );
};

/** 05: distribute() pays the epoch's wallets in one call, and NVDA lands in your wallet. */
const PAYEES = [
  { tag: "a3f", w: 0.7, you: true, white: false }, { tag: "7c1", w: 0.95, you: false, white: false }, { tag: "4b2", w: 0.5, you: false, white: false },
  { tag: "91d", w: 0.38, you: false, white: false }, { tag: "2fa", w: 0.6, you: false, white: true }, { tag: "d60", w: 0.6, you: false, white: true },
];
const Distribute: React.FC<{ t: number }> = ({ t }) => {
  const sent = (k: number) => io(t, 16 + k * 7, 24 + k * 7), land = io(t, 62, 76);
  return (
    <>
      <Card x={0} y={20} w={580} h={500} title={<Mono color={CREAM} size={24} style={{ textTransform: "none" }}>distribute()</Mono>} right={<Mono>One call</Mono>}>
        {PAYEES.map((p, k) => (
          <div key={p.tag} style={{ display: "flex", alignItems: "center", gap: 16, padding: "11px 0", borderBottom: `1px solid ${LINE}` }}>
            <span style={{ width: 130, fontFamily: MONO, fontSize: 22, color: p.you ? C.amber : CREAM }}>0x…{p.tag}</span>
            <div style={{ flex: 1, height: 10, borderRadius: 5, background: "rgba(244,241,234,.08)" }}><div style={{ width: `${p.w * 100 * sent(k)}%`, height: "100%", borderRadius: 5, background: p.white ? LIME : p.you ? C.ember : CREAM }} /></div>
            <span style={{ width: 90, display: "flex", justifyContent: "flex-end" }}><Tick size={24} on={sent(k)} /></span>
          </div>
        ))}
        <div style={{ marginTop: 14, display: "flex", gap: 18 }}><Mono>■ Holders by holding</Mono><Mono color={LIME}>■ Whitelist</Mono></div>
      </Card>
      {/* your wallet, as a glossy card */}
      <div style={{ position: "absolute", left: 650, top: 20, width: 650, height: 500, borderRadius: 32, background: "linear-gradient(135deg, #1D1A18 0%, #0B0A0A 60%, #221C2E 100%)", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.2), inset 0 0 0 1px rgba(244,241,234,.14), ${lift(SHADE)}`, overflow: "hidden", fontFamily: TEXT, color: CREAM }}>
        <TopLight strength={0.08} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: -300 + land * 1200, width: 120, transform: "skewX(-18deg)", background: "rgba(244,241,234,.08)" }} />
        <div style={{ position: "absolute", left: 40, top: 36, display: "flex", alignItems: "center", gap: 14 }}><span style={{ padding: "6px 12px", borderRadius: 8, backgroundImage: SUNSET, fontFamily: MONO, fontSize: 18, letterSpacing: "0.08em", color: INK }}>YOUR WALLET</span></div>
        <div style={{ position: "absolute", right: 40, top: 32, width: 84, height: 62, borderRadius: 12, background: "linear-gradient(135deg, #F4F5F7, #8E99A4 50%, #E3E7EC)" }}>
          {[20, 40].map((y) => <div key={y} style={{ position: "absolute", left: 0, right: 0, top: y, height: 2, background: "rgba(11,10,10,.35)" }} />)}
        </div>
        <div style={{ position: "absolute", left: 40, top: 120, fontFamily: MONO, fontSize: 76, letterSpacing: "0.02em" }}>0x…a3f</div>
        <div style={{ position: "absolute", left: 40, right: 40, top: 250 }}>
          <Row k="$LUMEO above the minimum" v={<><Tick />All epoch</>} />
          <Row k="Incoming" v={land < 1 ? <Mono>distribute()</Mono> : <><Tick />NVDA received</>} />
        </div>
        {[0, 1, 2].map((k) => {
          const u = io(t, 50 + k * 6, 66 + k * 6);
          return <Token key={k} color={NV} label="NVDA" size={36} style={{ position: "absolute", left: 80 + k * 170, top: 420 + (1 - u) * 140, opacity: u, background: CARD2 }} />;
        })}
      </div>
    </>
  );
};

/* ---------------- the stage: rail, slot, headline ---------------- */
const STEPS = [
  { name: "Lumeo job", kicker: "01 · The job", lines: ["A Lumeo job runs", "on an Idlex GPU node."], Body: Job },
  { name: "Collab bonus", kicker: "02 · Collab bonus", lines: ["Part of each job", "goes into the vault."], Body: Bonus },
  { name: "Swap to NVDA", kicker: "03 · Swap", lines: ["The vault swaps", "the bonus to NVDA."], Body: Swap },
  { name: "6-hour epoch", kicker: "04 · Epoch · holders + whitelist", lines: ["Hold above the minimum", "for a whole 6-hour epoch."], Body: Epoch },
  { name: "Your wallet", kicker: "05 · distribute()", lines: ["distribute() sends NVDA", "to your wallet."], Body: Distribute },
];
export const BEATS = [0, 105, 225, 330, 450]; // every step starts on a beat (15 frames)
export const STEP_STARTS = BEATS.map((b) => STAGE + b); // for the music
const PRINT = 16;

const RAIL_X = 360, RAIL_W = 1480, STEP_W = RAIL_W / 5;
const Rail: React.FC<{ s: number; b: number }> = ({ s, b }) => (
  <div style={{ position: "absolute", left: RAIL_X, top: 40, width: RAIL_W, height: 70, borderRadius: 20, ...darkGloss(SHADE, "#2A2622", "#0B0A09"), display: "flex", overflow: "hidden" }}>
    <TopLight strength={0.06} />
    <div style={{ position: "absolute", left: 18 + (b - 1 + io(s - BEATS[b], 0, 12)) * STEP_W, bottom: 8, width: STEP_W - 36, height: 5, borderRadius: 3, backgroundImage: SUNSET, opacity: b === 0 ? io(s, 0, 12) : 1 }} />
    {STEPS.map((st, k) => (
      <div key={k} style={{ position: "relative", width: STEP_W, display: "flex", alignItems: "center", gap: 12, padding: "0 22px", boxSizing: "border-box", borderLeft: k ? `1px solid ${LINE}` : "none" }}>
        <span style={{ fontFamily: MONO, fontSize: 18, color: k === b ? C.amber : MUTED }}>0{k + 1}</span>
        <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 23, whiteSpace: "nowrap", color: k === b ? CREAM : k < b ? "rgba(244,241,234,.6)" : "rgba(244,241,234,.3)" }}>{st.name}</span>
        {k < b && <span style={{ marginLeft: "auto" }}><Tick size={20} color="rgba(92,193,46,.85)" /></span>}
      </div>
    ))}
  </div>
);

const Stage: React.FC = () => {
  const s = useCurrentFrame(), b = BEATS.filter((x) => s >= x).length - 1, t = s - BEATS[b];
  const print = pop(t, 0, 30, 150, 13), out = io(t, 0, 10), Step = STEPS[b], Prev = b > 0 ? STEPS[b - 1] : null;
  const big = (node: React.ReactNode) => <div style={{ position: "absolute", left: 115, top: 0, width: 1300, height: 560, transform: "scale(1.3)", transformOrigin: "top left" }}>{node}</div>;
  const headOut = io(t, 0, 8), headIn = (k: number) => io(t, 6 + k * 4, 18 + k * 4);
  return (
    <Paper at="50% 42%">
      {/* top bar */}
      <div style={{ position: "absolute", left: 80, top: 52, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: INK, letterSpacing: "-0.03em" }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.04em", color: MUTED }}>/ idlex</span></div>
      <div style={{ position: "absolute", right: 80, bottom: 48, display: "flex", alignItems: "center", gap: 12, padding: "12px 22px", borderRadius: 999, ...darkGloss(SHADE, "#2A2622", "#0B0A09"), color: CREAM, fontFamily: TEXT, fontWeight: 600, fontSize: 24 }}>
        <span style={{ width: 12, height: 12, borderRadius: "50%", background: NV, boxShadow: `0 0 0 ${4 + 3 * Math.abs(Math.sin(s / 10))}px rgba(92,193,46,.25)` }} />Live on Robinhood Chain · first epochs coming
      </div>
      <Rail s={s} b={b} />
      {/* the slot and the printed card under it */}
      <div style={{ position: "absolute", left: 80, top: 126, width: 1760, height: 12, borderRadius: 6, background: "linear-gradient(180deg, #2A2622, #0B0A0A)", boxShadow: "0 6px 14px rgba(70,48,24,.25)" }} />
      <Push p={lin(s, 0, 555)} to={1.03} at="50% 40%">
      <div style={{ position: "absolute", left: 0, right: 0, top: 136, height: 760, clipPath: "inset(0px -200px -400px -200px)" }}>
        {Prev && out < 1 && <div style={{ position: "absolute", inset: 0, transform: `translateY(${out * 800}px)` }}>{big(<Prev.Body t={999} />)}</div>}
        <div style={{ position: "absolute", inset: 0, transform: `translateY(${-(1 - print) * 760}px)` }}>{big(<Step.Body t={t} />)}</div>
      </div>
      </Push>
      {/* the chapter and its headline */}
      <div style={{ position: "absolute", left: 80, top: 850, overflow: "hidden", height: 30 }}>
        <div style={{ transform: `translateY(${(1 - headIn(0)) * 30}px)` }}><Mono size={22} color={C.ember}>{Step.kicker}</Mono></div>
      </div>
      <div style={{ position: "absolute", left: 80, top: 884, fontFamily: DISPLAY, fontWeight: 800, fontSize: 70, lineHeight: 1.02, letterSpacing: "-0.04em", color: INK }}>
        {[0, 1].map((k) => (
          <div key={k} style={{ height: 74, overflow: "hidden", position: "relative" }}>
            {Prev && headOut < 1 && <div style={{ position: "absolute", transform: `translateY(${-headOut * 76}px)` }}>{k ? <Sun>{Prev.lines[1]}</Sun> : Prev.lines[0]}</div>}
            <div style={{ transform: `translateY(${(1 - headIn(k)) * 76}px)` }}>{k ? <Sun>{Step.lines[1]}</Sun> : Step.lines[0]}</div>
          </div>
        ))}
      </div>
    </Paper>
  );
};

/* ---------------- the coin, the opening and the end card ---------------- */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.5} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.6} color="#FFE2D0" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);

const Headline: React.FC<{ lines: [string, string]; x: number; y: number; size: number; from?: number }> = ({ lines, x, y, size, from = 0 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: x, top: y, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK }}>
      {lines.map((l, k) => {
        const a = io(f, from + k * 6, from + k * 6 + 16);
        return <div key={k} style={{ height: size * 1.04, overflow: "hidden" }}><div style={{ transform: `translateY(${(1 - a) * size * 1.05}px)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>;
      })}
    </div>
  );
};

/** 1. The coin and the problem. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Paper at="76% 62%">
      <Push p={lin(f, 0, 105)} to={1.05} at="78% 66%">
        <CoinShadow x={1530} y={720} size={270} color="rgba(70,48,24,.35)" />
        <Coin x={1530} y={720} size={270} turn={[0.14 + Math.sin(f / 26) * 0.05, -0.95 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 110, top: 150, opacity: io(f, 2, 12) }}><Mono size={24} color={C.ember}>Lumeo × Idlex · NVDA vault</Mono></div>
      <Headline lines={["Most holder rewards", "are a black box."]} x={104} y={200} size={140} from={4} />
      <div style={{ position: "absolute", left: 110, top: 540, fontFamily: TEXT, fontWeight: 600, fontSize: 44, color: INK, opacity: io(f, 30, 44), transform: `translateY(${(1 - io(f, 30, 44)) * 16}px)` }}>This one you can follow, step by step.</div>
    </Paper>
  );
};

/** 3. The end card: the coin, where the vault stands and the link. */
const End: React.FC = () => {
  const f = useCurrentFrame(), show = (k: number) => io(f, 14 + k * 6, 28 + k * 6), u = f < 26 ? 0 : pop(f, 26);
  return (
    <Paper at="76% 50%">
      <Push p={lin(f, 0, 90)} to={1.04} at="80% 50%">
        <CoinShadow x={1590} y={540} size={280} color="rgba(70,48,24,.35)" />
        <Coin x={1590} y={540} size={280} turn={[0.16 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.008]} />
      </Push>
      <div style={{ position: "absolute", left: 110, top: 180, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: INK, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: MUTED }}>/ idlex</span></div>
      <Headline lines={["The NVDA vault is live", "on Robinhood Chain."]} x={104} y={290} size={100} from={8} />
      <div style={{ position: "absolute", left: 110, top: 530, fontFamily: TEXT, fontWeight: 600, fontSize: 44, color: INK, opacity: show(1) }}>First epochs coming.</div>
      <div style={{ position: "absolute", left: 110, top: 640, opacity: Math.min(1, u * 2), transform: `translateY(${(1 - u) * 30}px) scale(${0.95 + 0.05 * u})`, transformOrigin: "left center", ...darkGloss(SHADE, "#2A2622", "#0B0A09"), color: CREAM, fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", padding: "20px 44px 24px", borderRadius: 999 }}>lumeo.technology/idlex</div>
    </Paper>
  );
};

/** The cut: a print head passes down the frame and leaves the next scene behind it. */
const Print: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame();
  if (first || f > WIPE) return <AbsoluteFill>{children}</AbsoluteFill>;
  const y = -40 + 1160 * io(f, 0, WIPE);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `inset(0 0 ${Math.max(0, 1080 - y)}px 0)` }}>{children}</AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: y - 26, height: 26, background: INK }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: y, height: 5, backgroundImage: SUNSET }} />
    </AbsoluteFill>
  );
};

export const CUTS = [0, STAGE, END];
const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Stage key="s" />, <End key="e" />];

export const NvdaVaultFilm: React.FC = () => (
  <AbsoluteFill style={{ background: CREAM, overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={CUTS[i]} durationInFrames={(CUTS[i + 1] ?? NVDA_FRAMES) - CUTS[i] + (i < SHOTS.length - 1 ? WIPE + 1 : 0)}><Print first={i === 0}>{shot}</Print></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-nvda-vault.wav")} />
  </AbsoluteFill>
);
