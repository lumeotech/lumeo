import React from "react";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { qrFor, qrPathD, QUIET } from "../../src/lib/qr.ts";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { darkGloss, glass, Ground, Layer, lift, lightGloss, pop, Push, Reflection, Sheen, TopLight } from "./Finish";
import { Coin3D, Env, R } from "./Logo3D";

/**
 * Studio data cards: typed figures carry a Self-reported badge, Stats cards read the chain. 25 s at 30 frames a second,
 * 120 beats a minute (a beat is 15 frames). Its look is "cobalt desk": a lit cobalt ground with a fine dot grid, light
 * falloff, grain and a vignette; the Studio cards drawn as they are built (src/lib/cards.ts, src/lib/data-cards.ts:
 * kicker, big figure, the line under it, bars, footer, the proof line and its QR, or the solid Self-reported pill and
 * its line), large in frame, in glossy dark material with an edge light, a sheen, soft shadows and a reflection on the
 * desk; a slow camera push with parallax; and every cut a card flip. The glossy 3D coin is the only 3D. The token
 * (Fennel, $FNL), its block range and its count are made up; the QR is a real code for lumeo.technology/chart, drawn by
 * the site's own encoder. No CA, prices or trading charts.
 */
const { fontFamily: DISPLAY } = loadDisplay("normal", { weights: ["700", "800"], subsets: ["latin"] });
const { fontFamily: TEXT } = loadText("normal", { weights: ["500", "600"], subsets: ["latin"] });
export const DATA_FRAMES = 750;
const INK = "#0B0A0A", CREAM = "#F4F1EA", MUTED = "#9A948C";
const GAIN = "#4ADE80", SKY = "#A9C4FF", FLIP = 6, TINT = "rgba(3,10,40,.5)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const CUTS = [0, 105, 300, 510, 660];
const lin = (f: number, a: number, b: number) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const group = (n: number) => Math.round(n).toLocaleString("en-US");
const Desk: React.FC<{ children?: React.ReactNode; at?: string }> = ({ children, at }) => (
  <Ground base="#0E2A7A" light="#2552C9" edge="#061848" at={at} pattern="radial-gradient(rgba(255,255,255,.16) 1.5px, transparent 1.7px)" patternSize="34px 34px" grain={0.08}>{children}</Ground>
);

const Sun: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", textShadow: "none", filter: "drop-shadow(0 6px 18px rgba(3,10,40,.4))" }}>{children}</span>;
const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string; upper?: boolean }> = ({ children, size = 20, color = MUTED, upper = true }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: size, letterSpacing: "0.08em", textTransform: upper ? "uppercase" : "none", color }}>{children}</span>
);
const Check: React.FC<{ size?: number; on?: number }> = ({ size = 28, on = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: "none" }}>
    <circle cx={12} cy={12} r={11} fill={GAIN} opacity={Math.min(1, on)} />
    <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={16} strokeDashoffset={16 * (1 - Math.min(1, on))} />
  </svg>
);
/** The headline in the top-left corner: kicker, then two lines. */
const Head: React.FC<{ f: number; kicker: string; lines: [string, string]; size?: number }> = ({ f, kicker, lines, size = 66 }) => {
  const w = (k: number) => io(f, 8 + k * 5, 24 + k * 5);
  return (
    <div style={{ position: "absolute", left: 96, top: 64 }}>
      <div style={{ opacity: w(0) }}><Mono size={21} color={C.amber}>{kicker}</Mono></div>
      <div style={{ marginTop: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: CREAM, textShadow: "0 6px 24px rgba(3,10,40,.45)" }}>
        {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 4 }}><div style={{ transform: `translateY(${(1 - w(k + 1)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
      </div>
    </div>
  );
};
/** A glass tag on the desk, for a short side note. */
const Tag: React.FC<{ x: number; y: number; on: number; children: React.ReactNode }> = ({ x, y, on, children }) => (
  <div style={{ position: "absolute", left: x, top: y, padding: "18px 26px", borderRadius: 22, ...glass(TINT, "rgba(120,160,255,.14)"), opacity: Math.min(1, on), transform: `translateY(${(1 - on) * 24}px) scale(${0.94 + 0.06 * on})`, fontFamily: TEXT, color: CREAM, overflow: "hidden" }}>{children}</div>
);

/* ---------------- the Studio card, as the site draws it ---------------- */
const QR_D = (() => { const m = qrFor("https://lumeo.technology/chart"); return { d: qrPathD(m), n: m.size + QUIET * 2, q: QUIET }; })();
const Qr: React.FC<{ size: number; on?: number }> = ({ size, on = 1 }) => (
  <svg width={size} height={size} viewBox={`${-QR_D.q} ${-QR_D.q} ${QR_D.n} ${QR_D.n}`} style={{ display: "block", borderRadius: 10, background: CREAM, opacity: Math.min(1, on), transform: `scale(${0.85 + 0.15 * Math.min(1.08, on)})`, shapeRendering: "crispEdges", boxShadow: "0 6px 14px rgba(0,0,0,.35)" }}>
    <path d={QR_D.d} fill={INK} />
  </svg>
);
/** The maker's mark: one letter in a rounded square. */
const Mark: React.FC<{ size?: number }> = ({ size = 54 }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.28, background: "linear-gradient(140deg, #FAD77A, #F2A33C 45%, #D9622A)", boxShadow: "inset 0 1.5px 0 rgba(255,255,255,.6), 0 6px 14px rgba(0,0,0,.35)", display: "grid", placeItems: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: size * 0.62, color: INK, letterSpacing: "-0.04em" }}>F</div>
);
type CardProps = { x: number; y: number; s?: number; sheen?: number; kicker: string; hero: string; sub?: React.ReactNode; bars?: number[]; barsOn?: number; footer?: string; proof: React.ReactNode; qr?: number };
const W = 640;
/** The card in card units (640 square), scaled into the frame. */
const StudioCard: React.FC<CardProps> = ({ x, y, s = 1, sheen = 0, kicker, hero, sub, bars, barsOn = 1, footer, proof, qr }) => (
  <>
    <Reflection x={x + 20 * s} y={y + W * s} w={(W - 40) * s} h={130} strength={0.07} />
    <div style={{ position: "absolute", left: x, top: y, width: W, height: W, transform: `scale(${s})`, transformOrigin: "top left", borderRadius: 30, ...darkGloss(TINT), overflow: "hidden", fontFamily: TEXT, color: CREAM }}>
      <TopLight strength={0.07} />
      <div style={{ position: "absolute", left: 44, top: 44 }}><Mark /></div>
      <div style={{ position: "absolute", left: 44, top: 130, fontFamily: TEXT, fontWeight: 700, fontSize: 20, letterSpacing: "0.14em", color: MUTED }}>{kicker.toUpperCase()}</div>
      <div style={{ position: "absolute", left: 40, top: 160, fontFamily: DISPLAY, fontWeight: 800, fontSize: Math.min(132, 560 / (hero.length * 0.56)), letterSpacing: "-0.045em", lineHeight: 1.05, height: 150, display: "flex", alignItems: "center", backgroundImage: "linear-gradient(180deg, #FFFFFF 0%, #EDE7DC 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{hero}</div>
      {sub && <div style={{ position: "absolute", left: 44, top: 312, fontSize: 26, fontWeight: 600 }}>{sub}</div>}
      {bars && (
        <div style={{ position: "absolute", left: 44, right: 44, top: 362, height: 92, display: "flex", alignItems: "flex-end", gap: 8 }}>
          {bars.map((b, k) => <div key={k} style={{ flex: 1, height: `${b * 100 * io(barsOn * bars.length, k, k + 1.5)}%`, borderRadius: 5, background: k >= bars.length / 2 ? "linear-gradient(180deg, #FFFFFF, #D9D2C5)" : "linear-gradient(180deg, rgba(244,241,234,.55), rgba(244,241,234,.3))", boxShadow: "inset 0 1px 0 rgba(255,255,255,.5)" }} />)}
        </div>
      )}
      {footer && <div style={{ position: "absolute", left: 44, top: 476, fontFamily: TEXT, fontSize: 19, color: MUTED }}>{footer}</div>}
      <div style={{ position: "absolute", left: 44, right: qr !== undefined ? 186 : 44, bottom: 42, display: "flex", alignItems: "center", gap: 12, minHeight: 40 }}>{proof}</div>
      {qr !== undefined && <div style={{ position: "absolute", right: 40, bottom: 40 }}><Qr size={128} on={qr} /></div>}
      <Sheen p={sheen} strength={0.07} />
    </div>
  </>
);
/** The typed card's proof line: a solid pill in the text color, then the words; it stamps on with an overshoot. */
const SelfReported: React.FC<{ label: string; line: string; stamp: number }> = ({ label, line, stamp }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14, opacity: Math.min(1, stamp * 3), transform: `scale(${1.7 - 0.7 * stamp})`, transformOrigin: "left center" }}>
    <span style={{ padding: "8px 16px", borderRadius: 999, background: "linear-gradient(180deg, #FFFFFF, #E6E0D4)", boxShadow: "inset 0 1px 0 #fff, 0 4px 10px rgba(0,0,0,.35)", color: "#131110", fontFamily: TEXT, fontWeight: 800, fontSize: 19, letterSpacing: "0.06em", whiteSpace: "nowrap" }}>{label.toUpperCase()}</span>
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
  const f = useCurrentFrame(), p = lin(f, 0, 195), typed = Math.floor(io(f, 30, 100) * TYPED.length), shown = TYPED.slice(0, Math.max(1, typed)).replace(/,$/, "");
  const stamp = f < STAMP_AT ? 0 : pop(f, STAMP_AT, 30, 260, 11), hit = f >= STAMP_AT + 3 && f < STAMP_AT + 12 ? Math.sin((f - STAMP_AT) * 2.4) * 6 * (1 - (f - STAMP_AT) / 12) : 0;
  const lang = f < 150 ? 0 : Math.min(BADGES.length - 1, Math.floor((f - 150) / 9) + 1), b = BADGES[lang];
  const caret = Math.floor(f / 8) % 2 === 0 && f < 104;
  return (
    <Desk at="64% 46%">
      <Push p={p} to={1.045} at="62% 55%">
        <Layer p={p} depth={0.45}>
          <div style={{ position: "absolute", left: 96, top: 330, width: 740, padding: "40px 44px", boxSizing: "border-box", borderRadius: 32, ...lightGloss(TINT), color: INK, fontFamily: TEXT, overflow: "hidden" }}>
            <Mono size={19} color="#6B6660">Studio · Milestone</Mono>
            {[["Project", "Fennel"], ["What it counts", "holders"]].map(([k, v]) => (
              <div key={k} style={{ marginTop: 22 }}><div style={{ fontSize: 22, color: "#6B6660" }}>{k}</div><div style={{ marginTop: 8, padding: "16px 20px", borderRadius: 16, background: "linear-gradient(180deg, #E4DED2, #EDE8DF)", boxShadow: "inset 0 2px 4px rgba(0,0,0,.08)", fontSize: 32, fontWeight: 600 }}>{v}</div></div>
            ))}
            <div style={{ marginTop: 22 }}>
              <div style={{ fontSize: 22, color: "#6B6660" }}>The number</div>
              <div style={{ marginTop: 8, padding: "16px 20px", borderRadius: 16, background: "#FFFFFF", boxShadow: `inset 0 0 0 3px ${C.ember}, 0 0 0 6px rgba(255,107,53,.18)`, fontFamily: MONO, fontSize: 42, fontWeight: 600 }}>{shown}<span style={{ opacity: caret ? 1 : 0 }}>|</span></div>
            </div>
            <div style={{ marginTop: 24, fontSize: 21, lineHeight: 1.4, color: "#4A4540", opacity: io(f, STAMP_AT + 10, STAMP_AT + 20) }}>Your own numbers: the card carries a “Self-reported” badge and no QR.</div>
          </div>
        </Layer>
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", inset: 0, transform: `translate(${hit}px, ${Math.abs(hit) * 0.4}px)` }}>
            <StudioCard x={900} y={192} s={1.3} sheen={lin(f, 40, 160)} kicker="Fennel · Milestone" hero={shown} sub="holders" proof={<SelfReported label={b.label} line={b.line} stamp={stamp} />} />
          </div>
        </Layer>
        <Layer p={p} depth={1.25}>
          <Tag x={1380} y={50} on={f < 150 ? 0 : pop(f, 150)}>
            <Mono size={17} color={SKY}>Fixed wording</Mono>
            <div style={{ marginTop: 6, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, letterSpacing: "-0.03em" }}>in 14 languages</div>
          </Tag>
        </Layer>
      </Push>
      <Head f={f} kicker="Milestone · Recap · your own numbers" lines={["Type any number.", "It says Self-reported."]} />
    </Desk>
  );
};

/* ---------------- 2. Stats: the card counts the chain ---------------- */
const TOTAL = 4812, FROM = 1204880, TO = 1219280;
const BARS = [0.42, 0.5, 0.38, 0.56, 0.47, 0.52, 0.61, 0.55, 0.66, 0.58, 0.72, 0.64];
const Stats: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 210), read = io(f, 24, 150), n = TOTAL * read, done = f >= 150;
  return (
    <Desk at="64% 46%">
      <Push p={p} to={1.045} at="62% 55%">
        <Layer p={p} depth={0.45}>
          <div style={{ position: "absolute", left: 96, top: 330, width: 740, padding: "38px 42px", boxSizing: "border-box", borderRadius: 32, ...glass(TINT, "rgba(70,110,230,.22)"), fontFamily: TEXT, color: CREAM, overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><Mono size={19} color={SKY}>Robinhood Chain · Transfer logs</Mono><Mono size={19} color={CREAM}>{done ? "Read" : "Reading"}</Mono></div>
            <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 8 }}>
              {Array.from({ length: 96 }, (_, k) => { const on = k / 96 < read, fresh = on && k / 96 > read - 0.05; return <div key={k} style={{ height: 30, borderRadius: 6, background: on ? (fresh ? "#FFFFFF" : Math.floor(k / 8) % 2 ? "linear-gradient(180deg, #F4F1EA, #D8D2C6)" : "linear-gradient(180deg, rgba(244,241,234,.7), rgba(244,241,234,.45))") : "rgba(255,255,255,.08)", boxShadow: on ? `inset 0 1px 0 rgba(255,255,255,.7)${fresh ? ", 0 0 14px rgba(255,255,255,.6)" : ""}` : "inset 0 0 0 1px rgba(255,255,255,.06)" }} />; })}
            </div>
            {[["Blocks", `${group(FROM)}–${group(FROM + (TO - FROM) * read)}`], ["Window", "last 1 hour"], ["Counted", `${group(n)} transfers`]].map(([k, v], i) => (
              <div key={k} style={{ marginTop: i ? 12 : 26, display: "flex", justifyContent: "space-between", fontSize: 25 }}><span style={{ color: "rgba(244,241,234,.7)" }}>{k}</span><span style={{ fontFamily: MONO }}>{v}</span></div>
            ))}
          </div>
        </Layer>
        <Layer p={p} depth={1}>
          <StudioCard x={900} y={192} s={1.3} sheen={lin(f, 140, 210)} kicker="FNL · Transfers · last 1 hour" hero={group(n)}
            sub={<span style={{ color: done ? GAIN : MUTED }}>{done ? "transfers · +12.4% in the second half" : "transfers"}</span>}
            bars={BARS} barsOn={read} footer="14:00–15:00 UTC · 23 Dec 2026"
            proof={<span style={{ fontSize: 16, lineHeight: 1.35, opacity: io(f, 150, 162) }}>Checked on Robinhood Chain: lumeo.technology/chart · blocks {group(FROM)}–{group(TO)}</span>}
            qr={f < 156 ? 0 : pop(f, 156)} />
        </Layer>
        <Layer p={p} depth={1.25}>
          <Tag x={1300} y={50} on={f < 162 ? 0 : pop(f, 162)}>
            <Mono size={17} color={SKY}>Volume · transfers · addresses</Mono>
            <div style={{ marginTop: 6, fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, letterSpacing: "-0.03em" }}>Bars per block range</div>
          </Tag>
        </Layer>
      </Push>
      <Head f={f} kicker="Stats · read from the chain" lines={["Stats cards", "read the chain instead."]} />
    </Desk>
  );
};

/* ---------------- 3. Scan: the QR recounts the same blocks ---------------- */
export const SCAN_AT = 34, RECOUNT = [56, 120];
const CS = 1.12, CX = 96, CY = 290;
const Scan: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 150), beam = io(f, 14, SCAN_AT), open = io(f, SCAN_AT, SCAN_AT + 12), re = io(f, RECOUNT[0], RECOUNT[1]), same = f >= RECOUNT[1];
  const q = (W - 40 - 128) * CS;
  return (
    <Desk at="55% 50%">
      <Push p={p} to={1.05} at="55% 55%">
        <Layer p={p} depth={0.55}>
          <StudioCard x={CX} y={CY} s={CS} kicker="FNL · Transfers · last 1 hour" hero={group(TOTAL)} sub={<span style={{ color: GAIN }}>transfers · +12.4% in the second half</span>} bars={BARS} footer="14:00–15:00 UTC · 23 Dec 2026" proof={<span style={{ fontSize: 16, lineHeight: 1.35 }}>Checked on Robinhood Chain: lumeo.technology/chart · blocks {group(FROM)}–{group(TO)}</span>} qr={1} />
          {/* the scanner frame on the QR */}
          <div style={{ position: "absolute", left: CX + q - 16, top: CY + q - 16, width: 128 * CS + 32, height: 128 * CS + 32, opacity: 1 - io(f, SCAN_AT + 6, SCAN_AT + 14) }}>
            {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b2]) => <div key={`${a}${b2}`} style={{ position: "absolute", [a ? "right" : "left"]: 0, [b2 ? "bottom" : "top"]: 0, width: 30, height: 30, borderStyle: "solid", borderColor: C.amber, borderWidth: `${b2 ? 0 : 5}px ${a ? 5 : 0}px ${b2 ? 5 : 0}px ${a ? 0 : 5}px` }} />)}
            <div style={{ position: "absolute", left: 6, right: 6, top: 8 + beam * (128 * CS + 12), height: 4, background: C.amber, boxShadow: `0 0 16px ${C.amber}` }} />
          </div>
        </Layer>
        {/* the phone, open on /chart */}
        <Layer p={p} depth={1}>
          <div style={{ position: "absolute", left: 930, top: 80, width: 500, height: 960, borderRadius: 66, background: "linear-gradient(160deg, #3A3733, #0E0D0C 40%, #1F1D1B)", padding: 16, boxSizing: "border-box", boxShadow: `inset 0 1.5px 0 rgba(255,255,255,.25), inset 0 0 0 2px rgba(255,255,255,.12), ${lift(TINT, 1.1)}`, transform: `translateY(${(1 - (f < 0 ? 0 : pop(f, 0, 30, 120, 16))) * 360}px)` }}>
            <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 52, background: "linear-gradient(180deg, #1A1816, #0E0D0C)", overflow: "hidden", fontFamily: TEXT, color: CREAM }}>
              <div style={{ margin: "30px 26px 0", padding: "12px 18px", borderRadius: 999, background: "#24211F", fontFamily: MONO, fontSize: 21 }}>lumeo.technology/chart</div>
              <div style={{ padding: "30px 32px", opacity: open }}>
                <Mono size={17}>FNL · Transfers</Mono>
                <div style={{ marginTop: 10, fontSize: 23, color: MUTED }}>Reading the same blocks again</div>
                <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 20 }}>{group(FROM)}–{group(TO)}</div>
                <div style={{ marginTop: 26, display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 6 }}>
                  {Array.from({ length: 48 }, (_, k) => <div key={k} style={{ height: 22, borderRadius: 5, background: k / 48 < re ? "linear-gradient(180deg, #FFFFFF, #D8D2C6)" : "rgba(255,255,255,.08)" }} />)}
                </div>
                <div style={{ marginTop: 34, fontFamily: DISPLAY, fontWeight: 800, fontSize: 112, letterSpacing: "-0.045em", lineHeight: 1 }}>{group(TOTAL * re)}</div>
                <div style={{ marginTop: 6, fontSize: 23, color: MUTED }}>transfers, counted here</div>
                <div style={{ marginTop: 38, display: "flex", alignItems: "center", gap: 14, padding: "20px 22px", borderRadius: 20, background: same ? "rgba(74,222,128,.14)" : "#24211F", boxShadow: same ? `inset 0 0 0 2px ${GAIN}, 0 0 30px rgba(74,222,128,.25)` : "none", fontSize: 26, fontWeight: 600, transform: `scale(${same ? 0.9 + 0.1 * pop(f, RECOUNT[1]) : 1})`, transformOrigin: "left center" }}>
                  {same ? <><Check size={32} on={pop(f, RECOUNT[1])} />Matches the card</> : <span style={{ color: MUTED }}>Counting…</span>}
                </div>
              </div>
              <Sheen p={lin(f, 20, 150)} strength={0.06} />
            </div>
          </div>
        </Layer>
        <Layer p={p} depth={1.3}>
          <Tag x={1470} y={380} on={f < RECOUNT[1] + 4 ? 0 : pop(f, RECOUNT[1] + 4)}>
            <Mono size={17} color={SKY}>Anyone can check</Mono>
            <div style={{ marginTop: 8, fontFamily: DISPLAY, fontWeight: 800, fontSize: 84, letterSpacing: "-0.045em", lineHeight: 1 }}>{group(TOTAL)}</div>
            <div style={{ marginTop: 4, fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.03em", lineHeight: 1 }}><Sun>= {group(TOTAL)}</Sun></div>
            <div style={{ marginTop: 12, fontSize: 21, lineHeight: 1.35, color: "rgba(244,241,234,.8)", width: 280 }}>The card and the page, from the same blocks.</div>
          </Tag>
        </Layer>
      </Push>
      <Head f={f} kicker="Scan the QR" lines={["Same blocks,", "same count."]} />
    </Desk>
  );
};

/* ---------------- the coin, the opening and the end card ---------------- */
const Coin: React.FC<{ x: number; y: number; size: number; turn: [number, number] }> = ({ x, y, size, turn }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0 }}>
    <Env /><ambientLight intensity={0.55} /><directionalLight position={[-1300, 1100, 1500]} intensity={1.8} /><directionalLight position={[1400, -500, 900]} intensity={0.7} color="#D0DCFF" />
    <group position={[x - 960, 540 - y, 0]} scale={size / R} rotation={[turn[0], turn[1], 0]}><Coin3D /></group>
  </ThreeCanvas>
);
/** The coin's shadow and reflection on the desk. */
const CoinFloor: React.FC<{ x: number; y: number; size: number }> = ({ x, y, size }) => (
  <div style={{ position: "absolute", left: x - size * 1.1, top: y + size * 0.92, width: size * 2.2, height: size * 0.5, borderRadius: "50%", background: "radial-gradient(ellipse at center, rgba(2,8,30,.55) 0%, rgba(2,8,30,.2) 45%, transparent 70%)" }} />
);
const Big: React.FC<{ f: number; lines: [string, string]; x: number; y: number; size: number; from?: number }> = ({ f, lines, x, y, size, from = 0 }) => (
  <div style={{ position: "absolute", left: x, top: y, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.04, letterSpacing: "-0.045em", color: CREAM, textShadow: "0 8px 30px rgba(3,10,40,.45)" }}>
    {lines.map((l, k) => <div key={k} style={{ overflow: "hidden", paddingBottom: 6 }}><div style={{ transform: `translateY(${(1 - io(f, from + k * 6, from + k * 6 + 16)) * 110}%)` }}>{k ? <Sun>{l}</Sun> : l}</div></div>)}
  </div>
);
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 105);
  return (
    <Desk at="72% 62%">
      <Push p={p} to={1.06} at="75% 65%">
        <CoinFloor x={1600} y={640} size={300} />
        <Coin x={1600} y={640} size={300} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.6 + f * 0.012]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 214, opacity: io(f, 2, 12) }}><Mono size={24} color={C.amber}>Lumeo Studio · data cards</Mono></div>
      <Big f={f} lines={["Anyone can type", "any number into a card."]} x={98} y={262} size={104} from={4} />
      <div style={{ position: "absolute", left: 104, top: 520, fontFamily: TEXT, fontWeight: 600, fontSize: 46, color: CREAM, opacity: io(f, 34, 48), transform: `translateY(${(1 - io(f, 34, 48)) * 16}px)` }}>So which numbers can you check?</div>
    </Desk>
  );
};
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 90), w = (k: number) => (f < 14 + k * 6 ? 0 : pop(f, 14 + k * 6));
  return (
    <Desk at="72% 50%">
      <Push p={p} to={1.04} at="75% 50%">
        <CoinFloor x={1590} y={540} size={270} />
        <Coin x={1590} y={540} size={270} turn={[0.16 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.008]} />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 170, display: "flex", alignItems: "baseline", gap: 12, fontFamily: DISPLAY, fontWeight: 800, fontSize: 54, color: CREAM, letterSpacing: "-0.03em", opacity: io(f, 4, 14) }}>lumeo<span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "rgba(244,241,234,.6)" }}>/ studio</span></div>
      <Big f={f} lines={["Typed says Self-reported.", "Stats reads the chain."]} x={98} y={262} size={90} from={8} />
      <div style={{ position: "absolute", left: 104, top: 500, display: "flex", gap: 16, opacity: Math.min(1, w(1)), transform: `translateY(${(1 - w(1)) * 20}px)` }}>
        <span style={{ padding: "12px 20px", borderRadius: 999, background: "linear-gradient(180deg, #FFFFFF, #E6E0D4)", boxShadow: "inset 0 1px 0 #fff, 0 6px 16px rgba(0,0,0,.3)", color: "#131110", fontFamily: TEXT, fontWeight: 800, fontSize: 24, letterSpacing: "0.06em" }}>SELF-REPORTED</span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 20px", borderRadius: 999, ...glass(TINT, "rgba(0,0,0,.25)"), fontFamily: MONO, fontSize: 21, color: CREAM }}><Check size={24} />CHECKED ON ROBINHOOD CHAIN</span>
      </div>
      <div style={{ position: "absolute", left: 104, top: 610, opacity: Math.min(1, w(2)), transform: `translateY(${(1 - w(2)) * 24}px) scale(${0.96 + 0.04 * w(2)})`, transformOrigin: "left center", background: "linear-gradient(180deg, #FFFFFF, #ECE6DA)", boxShadow: `inset 0 1.5px 0 #fff, ${lift(TINT, 0.6)}`, color: INK, fontFamily: DISPLAY, fontWeight: 800, fontSize: 56, letterSpacing: "-0.02em", padding: "22px 48px 26px", borderRadius: 999 }}>lumeo.technology/studio</div>
    </Desk>
  );
};

/** The cut: the frame turns edge-on like a card and the next shot turns face up. */
const Flip: React.FC<{ children: React.ReactNode; len: number; first?: boolean; last?: boolean }> = ({ children, len, first, last }) => {
  const f = useCurrentFrame(), inn = first ? 1 : io(f, 0, FLIP), out = last ? 1 : 1 - io(f, len - FLIP, len), k = Math.min(inn, out);
  return <AbsoluteFill style={{ transform: `scaleX(${Math.max(0.001, k)}) skewY(${(1 - k) * (inn < 1 ? -6 : 6)}deg)`, boxShadow: k < 1 ? "0 0 80px rgba(0,0,0,.6)" : "none" }}>{children}</AbsoluteFill>;
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Typed key="t" />, <Stats key="s" />, <Scan key="q" />, <End key="e" />];
export const DataCardsFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#061848", overflow: "hidden" }}>
    <Desk />
    {SHOTS.map((shot, i) => {
      const len = (CUTS[i + 1] ?? DATA_FRAMES) - CUTS[i];
      return <Sequence key={i} from={CUTS[i]} durationInFrames={len}><Flip len={len} first={i === 0} last={i === SHOTS.length - 1}>{shot}</Flip></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-data-cards.wav")} />
  </AbsoluteFill>
);
