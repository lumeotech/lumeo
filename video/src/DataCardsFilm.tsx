import React from "react";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { qrFor, qrPathD, QUIET } from "../../src/lib/qr.ts";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Studio data cards: typed figures carry a Self-reported badge, Stats cards read the chain. 25 s at 30 frames a second,
 * 120 beats a minute (a beat is 15 frames). Its look is "cobalt desk": a deep cobalt ground with a fine dot grid, the
 * Studio cards drawn as they are built (src/lib/cards.ts, src/lib/data-cards.ts: kicker, big figure, the line under it,
 * bars, footer, the proof line and its QR, or the solid Self-reported pill and its line), and every cut a card flip: the
 * frame turns edge-on and the next shot turns face up. The glossy 3D coin is the only 3D. The token (Fennel, $FNL), its
 * block range and its count are made up; the QR is a real code for lumeo.technology/chart, drawn by the site's own
 * encoder. No CA, prices or trading charts.
 */
const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["700", "800"], subsets: ["latin"] });
const { fontFamily: TEXT } = loadText("normal", { weights: ["500", "600"], subsets: ["latin"] });
export const DATA_FRAMES = 750;
const COBALT = "#0E2A7A", COBALT2 = "#173A9C", INK = "#0B0A0A", PANEL = "#131110", CREAM = "#F4F1EA", MUTED = "#9A948C", LINE = "rgba(244,241,234,.12)";
const GAIN = "#4ADE80", SKY = "#8FB3FF", FLIP = 6;
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const CUTS = [0, 105, 300, 510, 660];
const GROUND: React.CSSProperties = { background: COBALT, backgroundImage: "radial-gradient(rgba(255,255,255,.13) 1.5px, transparent 1.6px)", backgroundSize: "36px 36px" };
const group = (n: number) => Math.round(n).toLocaleString("en-US");

const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string; upper?: boolean }> = ({ children, size = 20, color = MUTED, upper = true }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: upper ? "uppercase" : "none", color }}>{children}</span>
);
const Check: React.FC<{ size?: number; on?: number }> = ({ size = 28, on = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}>
    <circle cx={12} cy={12} r={11} fill={GAIN} opacity={on} />
    <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={16} strokeDashoffset={16 * (1 - on)} />
  </svg>
);
/** The headline across the top of a shot: kicker, then two big lines. */
const Head: React.FC<{ f: number; kicker: string; lines: [string, string] }> = ({ f, kicker, lines }) => {
  const w = (k: number) => io(f, 8 + k * 5, 24 + k * 5);
  return (
    <div style={{ position: "absolute", left: 100, top: 70 }}>
      <div style={{ opacity: w(0) }}><Mono size={22} color={C.amber}>{kicker}</Mono></div>
      <div style={{ marginTop: 14, fontFamily: DISPLAY, fontWeight: 800, fontSize: 78, lineHeight: 1.02, letterSpacing: "-0.04em", color: CREAM }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden" }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};

/* ---------------- the Studio card, as the site draws it ---------------- */
const QR_D = (() => { const m = qrFor("https://lumeo.technology/chart"); return { d: qrPathD(m), n: m.size + QUIET * 2, q: QUIET }; })();
const Qr: React.FC<{ size: number; on?: number }> = ({ size, on = 1 }) => (
  <svg width={size} height={size} viewBox={`${-QR_D.q} ${-QR_D.q} ${QR_D.n} ${QR_D.n}`} style={{ display: "block", borderRadius: 10, background: CREAM, opacity: on, shapeRendering: "crispEdges" }}>
    <path d={QR_D.d} fill={INK} />
  </svg>
);
/** The maker's mark: one letter in a rounded square. */
const Mark: React.FC<{ size?: number }> = ({ size = 54 }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.28, background: "linear-gradient(140deg, #F6C453, #E0702E)", display: "grid", placeItems: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: size * 0.62, color: INK, letterSpacing: "-0.04em" }}>F</div>
);
type CardProps = { x: number; y: number; s?: number; kicker: string; hero: string; sub?: React.ReactNode; bars?: number[]; barsOn?: number; footer?: string; proof: React.ReactNode; qr?: number };
const W = 640;
const StudioCard: React.FC<CardProps> = ({ x, y, s = 1, kicker, hero, sub, bars, barsOn = 1, footer, proof, qr }) => (
  <div style={{ position: "absolute", left: x, top: y, width: W, height: W, transform: `scale(${s})`, transformOrigin: "top left", borderRadius: 30, background: PANEL, boxShadow: `inset 0 0 0 1px ${LINE}, 0 30px 60px rgba(4,12,40,.45)`, overflow: "hidden", fontFamily: TEXT, color: CREAM }}>
    <div style={{ position: "absolute", left: 44, top: 44 }}><Mark /></div>
    <div style={{ position: "absolute", left: 44, top: 130, fontFamily: TEXT, fontWeight: 700, fontSize: 20, letterSpacing: "0.14em", color: MUTED }}>{kicker.toUpperCase()}</div>
    <div style={{ position: "absolute", left: 40, top: 160, fontFamily: DISPLAY, fontWeight: 800, fontSize: Math.min(132, 560 / (hero.length * 0.56)), letterSpacing: "-0.045em", lineHeight: 1.05, height: 150, display: "flex", alignItems: "center" }}>{hero}</div>
    {sub && <div style={{ position: "absolute", left: 44, top: 312, fontSize: 26, fontWeight: 600 }}>{sub}</div>}
    {bars && (
      <div style={{ position: "absolute", left: 44, right: 44, top: 362, height: 92, display: "flex", alignItems: "flex-end", gap: 8 }}>
        {bars.map((b, k) => <div key={k} style={{ flex: 1, height: `${b * 100 * io(barsOn * bars.length, k, k + 1.5)}%`, borderRadius: 4, background: k >= bars.length / 2 ? CREAM : "rgba(244,241,234,.45)" }} />)}
      </div>
    )}
    {footer && <div style={{ position: "absolute", left: 44, top: 476, fontFamily: TEXT, fontSize: 19, color: MUTED }}>{footer}</div>}
    <div style={{ position: "absolute", left: 44, right: qr !== undefined ? 186 : 44, bottom: 42, display: "flex", alignItems: "center", gap: 12, minHeight: 40 }}>{proof}</div>
    {qr !== undefined && <div style={{ position: "absolute", right: 40, bottom: 40 }}><Qr size={128} on={qr} /></div>}
  </div>
);
/** The typed card's proof line: a solid pill in the text color, then the words. */
const SelfReported: React.FC<{ label: string; line: string; stamp: number }> = ({ label, line, stamp }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14, opacity: Math.min(1, stamp * 3), transform: `scale(${1 + (1 - stamp) * 0.6})`, transformOrigin: "left center" }}>
    <span style={{ padding: "8px 16px", borderRadius: 999, background: CREAM, color: PANEL, fontFamily: TEXT, fontWeight: 800, fontSize: 19, letterSpacing: "0.06em", whiteSpace: "nowrap" }}>{label.toUpperCase()}</span>
    <span style={{ fontSize: 19, fontWeight: 500, color: CREAM, whiteSpace: "nowrap" }}>{line}</span>
  </div>
);

/* ---------------- 1. Typed: a fake big number, and the badge stamps on ---------------- */
const TYPED = "8,200,000";
const BADGES = [
  { label: "Self-reported", line: "Not checked onchain: typed by its maker" },
  { label: "Autodeclarado", line: "Sin verificar onchain: escrito por su autor" },
  { label: "自己申告", line: "オンチェーン未確認：作成者が入力" },
  { label: "Selbst gemeldet", line: "Nicht onchain geprüft: vom Ersteller eingegeben" },
  { label: "Self-reported", line: "Not checked onchain: typed by its maker" },
];
export const STAMP_AT = 118;
const Typed: React.FC = () => {
  const f = useCurrentFrame(), typed = Math.floor(io(f, 30, 100) * TYPED.length), shown = TYPED.slice(0, Math.max(1, typed)).replace(/,$/, "");
  const stamp = io(f, STAMP_AT, STAMP_AT + 6), shake = f >= STAMP_AT + 6 && f < STAMP_AT + 14 ? Math.sin(f * 3) * 4 : 0;
  const lang = f < 150 ? 0 : Math.min(BADGES.length - 1, Math.floor((f - 150) / 9) + 1), b = f < 150 ? BADGES[0] : BADGES[lang];
  const caret = Math.floor(f / 8) % 2 === 0 && f < 104;
  return (
    <AbsoluteFill style={GROUND}>
      <Head f={f} kicker="Milestone · Recap · your own numbers" lines={["Type any number.", "It says Self-reported."]} />
      {/* the form */}
      <div style={{ position: "absolute", left: 100, top: 360, width: 620, padding: "34px 38px", boxSizing: "border-box", borderRadius: 28, background: CREAM, color: INK, fontFamily: TEXT }}>
        <Mono size={18} color="#6B6660">Studio · Milestone</Mono>
        {[["Project", "Fennel"], ["What it counts", "holders"]].map(([k, v]) => (
          <div key={k} style={{ marginTop: 22 }}><div style={{ fontSize: 20, color: "#6B6660" }}>{k}</div><div style={{ marginTop: 8, padding: "14px 18px", borderRadius: 14, background: "#E6E1D7", fontSize: 28, fontWeight: 600 }}>{v}</div></div>
        ))}
        <div style={{ marginTop: 22 }}>
          <div style={{ fontSize: 20, color: "#6B6660" }}>The number</div>
          <div style={{ marginTop: 8, padding: "14px 18px", borderRadius: 14, background: "#FFFFFF", boxShadow: `inset 0 0 0 3px ${C.ember}`, fontFamily: MONO, fontSize: 34, fontWeight: 600 }}>{shown}<span style={{ opacity: caret ? 1 : 0 }}>|</span></div>
        </div>
        <div style={{ marginTop: 22, fontSize: 19, lineHeight: 1.4, color: "#4A4540", opacity: io(f, STAMP_AT + 10, STAMP_AT + 20) }}>Your own numbers: the card carries a “Self-reported” badge and no QR.</div>
      </div>
      <StudioCard x={800 + shake} y={360} kicker="Fennel · Milestone" hero={shown} sub="holders" proof={<SelfReported label={b.label} line={b.line} stamp={stamp} />} />
      {/* the badge's fixed wording, in the card's language */}
      <div style={{ position: "absolute", left: 1490, top: 470, width: 340, opacity: io(f, 150, 160), fontFamily: TEXT, color: CREAM }}>
        <Mono size={18} color={SKY}>Fixed wording</Mono>
        <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.03em", lineHeight: 1 }}>14 languages</div>
        <div style={{ marginTop: 16, fontSize: 24, lineHeight: 1.4, color: "rgba(244,241,234,.75)" }}>Only the words change. The badge never drops off.</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- 2. Stats: the card counts the chain ---------------- */
const TOTAL = 4812, FROM = 1204880, TO = 1219280;
const BARS = [0.42, 0.5, 0.38, 0.56, 0.47, 0.52, 0.61, 0.55, 0.66, 0.58, 0.72, 0.64];
const Stats: React.FC = () => {
  const f = useCurrentFrame(), read = io(f, 24, 150), n = TOTAL * read, done = f >= 150;
  return (
    <AbsoluteFill style={GROUND}>
      <Head f={f} kicker="Stats · read from the chain" lines={["Stats cards", "read the chain instead."]} />
      {/* the blocks being read: Transfer logs counted in the browser */}
      <div style={{ position: "absolute", left: 100, top: 360, width: 620, padding: "34px 38px", boxSizing: "border-box", borderRadius: 28, background: COBALT2, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.16)", fontFamily: TEXT, color: CREAM }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}><Mono size={18} color={SKY}>Robinhood Chain · Transfer logs</Mono><Mono size={18} color={CREAM}>{done ? "Read" : "Reading"}</Mono></div>
        <div style={{ marginTop: 22, display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 7 }}>
          {Array.from({ length: 96 }, (_, k) => <div key={k} style={{ height: 26, borderRadius: 5, background: k / 96 < read ? (Math.floor(k / 8) % 2 ? CREAM : "rgba(244,241,234,.6)") : "rgba(255,255,255,.1)" }} />)}
        </div>
        <div style={{ marginTop: 24, display: "flex", justifyContent: "space-between", fontSize: 22 }}><span style={{ color: "rgba(244,241,234,.7)" }}>Blocks</span><span style={{ fontFamily: MONO }}>{group(FROM)}–{group(FROM + (TO - FROM) * read)}</span></div>
        <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontSize: 22 }}><span style={{ color: "rgba(244,241,234,.7)" }}>Window</span><span style={{ fontFamily: MONO }}>last 1 hour</span></div>
        <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", fontSize: 22 }}><span style={{ color: "rgba(244,241,234,.7)" }}>Counted</span><span style={{ fontFamily: MONO }}>{group(n)} transfers</span></div>
      </div>
      <StudioCard x={800} y={360} kicker="FNL · Transfers · last 1 hour" hero={group(n)}
        sub={<span style={{ color: done ? GAIN : MUTED }}>{done ? "transfers · +12.4% in the second half" : "transfers"}</span>}
        bars={BARS} barsOn={read} footer="14:00–15:00 UTC · 23 Dec 2026"
        proof={<span style={{ fontSize: 16, lineHeight: 1.35, opacity: io(f, 150, 162) }}>Checked on Robinhood Chain: lumeo.technology/chart · blocks {group(FROM)}–{group(TO)}</span>}
        qr={io(f, 156, 168)} />
      <div style={{ position: "absolute", left: 1490, top: 470, width: 340, opacity: io(f, 160, 172), fontFamily: TEXT, color: CREAM }}>
        <Mono size={18} color={SKY}>Volume · transfers · active addresses</Mono>
        <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.03em", lineHeight: 1 }}>Bars per block range</div>
        <div style={{ marginTop: 16, fontSize: 24, lineHeight: 1.4, color: "rgba(244,241,234,.75)" }}>And a QR that reads the same blocks again.</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- 3. Scan: the QR recounts the same blocks ---------------- */
export const SCAN_AT = 34, RECOUNT = [56, 120];
const Scan: React.FC = () => {
  const f = useCurrentFrame(), beam = io(f, 14, SCAN_AT), open = io(f, SCAN_AT, SCAN_AT + 12), re = io(f, RECOUNT[0], RECOUNT[1]), same = f >= RECOUNT[1];
  return (
    <AbsoluteFill style={GROUND}>
      <Head f={f} kicker="Scan the QR" lines={["Same blocks,", "same count."]} />
      <StudioCard x={100} y={360} s={0.92} kicker="FNL · Transfers · last 1 hour" hero={group(TOTAL)} sub={<span style={{ color: GAIN }}>transfers · +12.4% in the second half</span>} bars={BARS} footer="14:00–15:00 UTC · 23 Dec 2026" proof={<span style={{ fontSize: 16, lineHeight: 1.35 }}>Checked on Robinhood Chain: lumeo.technology/chart · blocks {group(FROM)}–{group(TO)}</span>} qr={1} />
      {/* the scanner frame on the QR */}
      <div style={{ position: "absolute", left: 100 + (W - 40 - 128) * 0.92 - 14, top: 360 + (W - 40 - 128) * 0.92 - 14, width: 128 * 0.92 + 28, height: 128 * 0.92 + 28, opacity: 1 - io(f, SCAN_AT + 6, SCAN_AT + 14) }}>
        {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b2]) => <div key={`${a}${b2}`} style={{ position: "absolute", [a ? "right" : "left"]: 0, [b2 ? "bottom" : "top"]: 0, width: 28, height: 28, borderStyle: "solid", borderColor: C.amber, borderWidth: `${b2 ? 0 : 5}px ${a ? 5 : 0}px ${b2 ? 5 : 0}px ${a ? 0 : 5}px` }} />)}
        <div style={{ position: "absolute", left: 6, right: 6, top: 8 + beam * (128 * 0.92 + 8), height: 4, background: C.amber }} />
      </div>
      {/* the phone, open on /chart */}
      <div style={{ position: "absolute", left: 1010, top: 250, width: 420, height: 800, borderRadius: 56, background: INK, padding: 14, boxSizing: "border-box", boxShadow: "inset 0 0 0 2px rgba(255,255,255,.14), 0 30px 60px rgba(4,12,40,.5)", transform: `translateY(${(1 - io(f, 0, 16)) * 300}px)` }}>
        <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 44, background: PANEL, overflow: "hidden", fontFamily: TEXT, color: CREAM }}>
          <div style={{ margin: "26px 22px 0", padding: "10px 16px", borderRadius: 999, background: "#24211F", fontFamily: MONO, fontSize: 18 }}>lumeo.technology/chart</div>
          <div style={{ padding: "26px 28px", opacity: open }}>
            <Mono size={15}>FNL · Transfers</Mono>
            <div style={{ marginTop: 10, fontSize: 20, color: MUTED }}>Reading the same blocks again</div>
            <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 17 }}>{group(FROM)}–{group(TO)}</div>
            <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 5 }}>
              {Array.from({ length: 48 }, (_, k) => <div key={k} style={{ height: 18, borderRadius: 4, background: k / 48 < re ? CREAM : "rgba(255,255,255,.08)" }} />)}
            </div>
            <div style={{ marginTop: 30, fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, letterSpacing: "-0.045em" }}>{group(TOTAL * re)}</div>
            <div style={{ fontSize: 20, color: MUTED }}>transfers, counted here</div>
            <div style={{ marginTop: 34, display: "flex", alignItems: "center", gap: 12, padding: "16px 18px", borderRadius: 18, background: same ? "rgba(74,222,128,.14)" : "#24211F", boxShadow: same ? `inset 0 0 0 2px ${GAIN}` : "none", fontSize: 22, fontWeight: 600 }}>
              {same ? <><Check on={io(f, RECOUNT[1], RECOUNT[1] + 8)} />Matches the card</> : <span style={{ color: MUTED }}>Counting…</span>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1490, top: 470, width: 340, opacity: io(f, RECOUNT[1] + 4, RECOUNT[1] + 14), fontFamily: TEXT, color: CREAM }}>
        <Mono size={18} color={SKY}>Anyone can check</Mono>
        <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, letterSpacing: "-0.045em", lineHeight: 1 }}>{group(TOTAL)}</div>
        <div style={{ marginTop: 8, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.03em", lineHeight: 1 }}><Sun>= {group(TOTAL)}</Sun></div>
        <div style={{ marginTop: 16, fontSize: 24, lineHeight: 1.4, color: "rgba(244,241,234,.75)" }}>The card and the page, from the same blocks.</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- the coin, the opening and the end card ---------------- */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.7} color="#D0DCFF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);
const Big: React.FC<{ f: number; lines: [string, string]; x: number; y: number; size: number; from?: number }> = ({ f, lines, x, y, size, from = 0 }) => (
  <div style={{ position: "absolute", left: x, top: y, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.045em", color: CREAM }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden" }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 16)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={GROUND}>
      <div style={{ position: "absolute", left: 110, top: 230, opacity: io(f, 2, 12) }}><Mono size={24} color={C.amber}>Lumeo Studio · data cards</Mono></div>
      <Big f={f} lines={["Anyone can type", "any number into a card."]} x={104} y={280} size={108} from={4} />
      <div style={{ position: "absolute", left: 110, top: 540, fontFamily: TEXT, fontWeight: 600, fontSize: 46, color: CREAM, opacity: io(f, 34, 48), transform: `translateY(${(1 - io(f, 34, 48)) * 16}px)` }}>So which numbers can you check?</div>
      <Coin x={1620} y={760} size={210} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.6 + f * 0.012]} />
    </AbsoluteFill>
  );
};
const End: React.FC = () => {
  const f = useCurrentFrame(), w = (k: number) => io(f, 14 + k * 6, 28 + k * 6);
  return (
    <AbsoluteFill style={GROUND}>
      <div style={{ position: "absolute", left: 110, top: 190, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, color: CREAM, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "rgba(244,241,234,.6)" }}>/ studio</span></div>
      <Big f={f} lines={["Typed says Self-reported.", "Stats reads the chain."]} x={104} y={290} size={100} from={8} />
      <div style={{ position: "absolute", left: 110, top: 540, display: "flex", gap: 16, opacity: w(1) }}>
        <span style={{ padding: "10px 18px", borderRadius: 999, background: CREAM, color: PANEL, fontFamily: TEXT, fontWeight: 800, fontSize: 22, letterSpacing: "0.06em" }}>SELF-REPORTED</span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", borderRadius: 999, background: "rgba(0,0,0,.3)", fontFamily: MONO, fontSize: 20, color: CREAM }}><Check size={22} />CHECKED ON ROBINHOOD CHAIN</span>
      </div>
      <div style={{ position: "absolute", left: 110, top: 650, opacity: w(2), transform: `translateY(${(1 - w(2)) * 20}px)`, background: CREAM, color: INK, fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", padding: "20px 44px 24px", borderRadius: 999 }}>lumeo.technology/studio</div>
      <Coin x={1580} y={560} size={220} turn={[0.16 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.008]} />
    </AbsoluteFill>
  );
};

/** The cut: the frame turns edge-on like a card and the next shot turns face up. */
const Flip: React.FC<{ children: React.ReactNode; len: number; first?: boolean; last?: boolean }> = ({ children, len, first, last }) => {
  const f = useCurrentFrame(), inn = first ? 1 : io(f, 0, FLIP), out = last ? 1 : 1 - io(f, len - FLIP, len), k = Math.min(inn, out);
  return <AbsoluteFill style={{ transform: `scaleX(${Math.max(0.001, k)}) skewY(${(1 - k) * (inn < 1 ? -6 : 6)}deg)` }}>{children}</AbsoluteFill>;
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Typed key="t" />, <Stats key="s" />, <Scan key="q" />, <End key="e" />];
export const DataCardsFilm: React.FC = () => (
  <AbsoluteFill style={{ ...GROUND, backgroundColor: "#0A2063", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const len = (CUTS[i + 1] ?? DATA_FRAMES) - CUTS[i];
      return <Sequence key={i} from={CUTS[i]} durationInFrames={len}><Flip len={len} first={i === 0} last={i === SHOTS.length - 1}>{shot}</Flip></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-data-cards.wav")} />
  </AbsoluteFill>
);
