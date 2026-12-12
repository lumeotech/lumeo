import React from "react";
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, MONO, TEXT, Wordmark, io } from "./Ad";
import { Burst3D, CA } from "./Demo";
import { Pill, ease, hash, sx, sy, typed, useBox, type V3 } from "./Motion3D";
import { InkLabel, InkSubtitle, LightStage, LightStream, LightTick, PORCELAIN, PaperGrid, WhiteCard, Wipe } from "./Update46Motion";

/**
 * "Graphics can lie. The chain can't." A proof post as a light 3D motion explainer, in the update 46 look: warm paper
 * with a faint pixel grid, three.js depth, white cards in perspective, one subtitle per beat, a sunset pixel wipe at
 * every scene change. 1) A Lumeo PnL card whose return is quietly edited (+3.33% to +83.33%). 2) The edited card goes
 * into Lumeo's check: the figures are read, the trades are read from Robinhood Chain, the edited figures are flagged
 * with the gap. 3) The real card's QR is scanned and resolves to its on-chain record. 4) The mark, the URL and the CA.
 * Both cards are the update 42 test cards (Midnight starter kit, a real PUNCH/ETH trade; no wallet shown); the figures
 * are the ones the live check gave. Silent, 16:9, 32 s.
 * Render: npx remotion render src/index-proof.tsx ProofMotion ../brand/video/lumeo-proof.mp4 --codec h264 --crf 18 --gl=angle --config=remotion.site.config.js
 */

const INK = "#141211", MUTED = "#7A746C", HAIR = "rgba(20,18,17,.1)";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const S = { lie: [0, 240], check: [240, 540], proof: [540, 780], end: [780, 960] } as const;
export const PROOF_FRAMES = S.end[1];
const CUTS = [S.check[0], S.proof[0], S.end[0]];

/** Screen pixels to scene units at z = 0, so 3D things can sit on HTML things. */
const ux = (px: number) => (px - 960) / (sx(1) - sx(0)), uy = (py: number) => (540 - py) / (sx(1) - sx(0));

/** Where the edited card differs from the real one, in the card's own 1200 x 675 pixels. */
const EDITS = [
  { x: 84, y: 188, w: 310, h: 90 },
  { x: 470, y: 300, w: 134, h: 34 },
  { x: 486, y: 338, w: 118, h: 34 },
];
const QR = { x: 980, y: 474, w: 147, h: 147 };
const CELLPX = 14;

/** A card in perspective; `edit` dissolves the edited figures in, cell by cell, from that frame. */
const PnlCard: React.FC<{ x: number; y: number; w: number; src: "real" | "edited"; edit?: number; tilt?: number; o?: number; children?: React.ReactNode }> = ({ x, y, w, src, edit, tilt = -10, o = 1, children }) => {
  const f = useCurrentFrame();
  const k = w / 1200, h = 675 * k;
  let clip = "";
  if (edit !== undefined && f >= edit) {
    for (const r of EDITS) {
      for (let cy = 0; cy < r.h; cy += CELLPX) for (let cx = 0; cx < r.w; cx += CELLPX) {
        if (f < edit + hash(r.x + cx, r.y + cy) * 16) continue;
        const X = (r.x + cx) * k, Y = (r.y + cy) * k, Z = CELLPX * k + 0.5;
        clip += `M${X} ${Y}h${Z}v${Z}h${-Z}Z`;
      }
    }
  }
  const R = 22 * k + 4, depth = Math.round(16 * k) + 4, ry = tilt + Math.sin(f / 55) * 1.5;
  // A light band that sweeps the face now and then, and a steady highlight that follows the tilt.
  const s = ((f * 1.1) % 300) - 60;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, opacity: o, perspective: 2200 }}>
      <div style={{ position: "absolute", left: "6%", right: "6%", top: "18%", bottom: "-8%", borderRadius: R, background: "linear-gradient(90deg,#FF3FA4,#5B8CFF 55%,#22D3EE)", filter: "blur(70px)", opacity: 0.38 }} />
      <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateY(${ry}deg) rotateX(${3 + (1 - o) * 14}deg) translateY(${(1 - o) * 40}px)` }}>
        {/* The card's thickness: stacked slices behind the face, so its edge shows as it turns. */}
        {Array.from({ length: depth }, (_, i) => (
          <div key={i} style={{ position: "absolute", inset: 0, borderRadius: R, background: i === depth - 1 ? "#0B0618" : `linear-gradient(90deg,#3A1F63,#1B0E33 50%,#123A55)`, transform: `translateZ(${-(i + 1)}px)` }} />
        ))}
        <div style={{ position: "absolute", inset: 0, borderRadius: R, overflow: "hidden", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18)" }}>
          <Img src={staticFile(src === "real" ? "u42/proof-real.png" : "u42/proof-edited.png")} style={{ position: "absolute", inset: 0, width: w, height: h }} />
          {clip ? <Img src={staticFile("u42/proof-edited.png")} style={{ position: "absolute", inset: 0, width: w, height: h, clipPath: `path('${clip}')` }} /> : null}
          <div style={{ position: "absolute", inset: 0, mixBlendMode: "screen", background: `linear-gradient(115deg, transparent ${s - 14}%, rgba(255,255,255,.18) ${s}%, transparent ${s + 14}%), radial-gradient(120% 90% at ${30 - ry * 2}% 0%, rgba(255,255,255,.12), transparent 55%)` }} />
          <svg width={w} height={h} viewBox="0 0 1200 675" style={{ position: "absolute", inset: 0 }}>{children}</svg>
        </div>
      </div>
    </div>
  );
};

/** Small sunset cubes that spring out of the edited figure. */
const Shards: React.FC<{ f: number; at: number; from: V3 }> = ({ f, at, from }) => {
  const geo = useBox(0.2, 0.2, 0.2, 0.04);
  const t = f - at;
  if (t < 0 || t > 70) return null;
  return (
    <>
      {Array.from({ length: 12 }, (_, i) => {
        const a = hash(i, 3) * Math.PI * 2, sp = 0.04 + hash(i, 5) * 0.05;
        const p: V3 = [from[0] + Math.cos(a) * sp * t * 1.4, from[1] + Math.sin(a) * sp * t + 0.002 * t * t * -1, from[2] + sp * t * 0.6];
        const c = [C.amber, C.ember, C.rose, C.violet][i % 4];
        return (
          <mesh key={i} geometry={geo} position={p} rotation={[t / 9 + i, t / 7, 0]} scale={Math.min(1, t / 6) * (1 - Math.max(0, (t - 40) / 30))}>
            <meshPhysicalMaterial color={c} emissive={c} emissiveIntensity={0.35} clearcoat={1} roughness={0.3} />
          </mesh>
        );
      })}
    </>
  );
};

/** Robinhood Chain: porcelain blocks in a gentle arc, lighting up one after another as they are read. */
const Chain: React.FC<{ f: number; at: number; read: number; pos: V3 }> = ({ f, at, read, pos }) => {
  const geo = useBox(0.78, 0.78, 0.78, 0.16), link = useBox(0.36, 0.11, 0.11, 0.05);
  const N = 5;
  return (
    <group position={pos} rotation={[0.35, -0.5, 0]}>
      {Array.from({ length: N }, (_, i) => {
        const p = ease((f - at - i * 5) / 26);
        const lit = Math.min(1, Math.max(0, (f - read - i * 9) / 10));
        const y = (i - (N - 1) / 2) * -1.02;
        const c = [C.amber, C.ember, C.rose, C.violet, C.ember][i];
        return (
          <group key={i}>
            <mesh geometry={geo} position={[Math.sin(i * 0.9) * 0.35, y + Math.sin(f / 40 + i) * 0.04, 0]} rotation={[f / 90 + i * 0.3, f / 70 + i, 0]} scale={p}>
              <meshPhysicalMaterial {...PORCELAIN} color={lit > 0.5 ? c : PORCELAIN.color} emissive={c} emissiveIntensity={lit * 0.3} />
            </mesh>
            {i < N - 1 ? <mesh geometry={link} position={[Math.sin(i * 0.9 + 0.45) * 0.3, y - 0.51, 0]} rotation={[0, 0, Math.PI / 2]} scale={p}><meshStandardMaterial color={INK} /></mesh> : null}
          </group>
        );
      })}
    </group>
  );
};

/** Corner brackets that close in on the QR, the way a camera locks on. */
const Lock: React.FC<{ p: number }> = ({ p }) => {
  const pad = 60 * (1 - p) + 14, { x, y, w, h } = QR, L = 34;
  const x0 = x - pad, y0 = y - pad, x1 = x + w + pad, y1 = y + h + pad;
  const d = `M${x0} ${y0 + L}V${y0}H${x0 + L} M${x1 - L} ${y0}H${x1}V${y0 + L} M${x1} ${y1 - L}V${y1}H${x1 - L} M${x0 + L} ${y1}H${x0}V${y1 - L}`;
  return <path d={d} fill="none" stroke={C.ember} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" opacity={Math.min(1, p * 3)} />;
};

/** 1: a real card, then one figure quietly edited. */
const LieScene: React.FC = () => {
  const f = useCurrentFrame();
  const W = 980, X = 470, Y = 170, k = W / 1200;
  const sel = io(f, 70, 82) * (1 - io(f, 96, 104));
  const r = EDITS[0];
  return (
    <AbsoluteFill>
      <PnlCard x={X} y={Y} w={W} src="real" edit={98} o={io(f, 4, 30)}>
        {sel > 0 ? <rect x={r.x} y={r.y} width={r.w * sel} height={r.h} rx={6} fill="rgba(91,140,255,.35)" /> : null}
        {f >= 70 && f < 100 ? <rect x={r.x + r.w * sel} y={r.y + 4} width={4} height={r.h - 8} fill="#0E1A2B" opacity={Math.floor(f / 6) % 2 ? 1 : 0.2} /> : null}
      </PnlCard>
      <LightStage>
        <Shards f={f} at={100} from={[ux(X + (r.x + r.w / 2) * k), uy(Y + (r.y + r.h / 2) * k), 0.5]} />
      </LightStage>
      <InkLabel x={X + W / 2} y={Y + 675 * k + 38} text="A PNL SCREENSHOT" o={io(f, 30, 50) * (1 - io(f, 130, 142))} />
      <InkLabel x={X + W / 2} y={Y + 675 * k + 38} text="SAME CARD, SAME QR, ONE FIGURE CHANGED" o={io(f, 146, 160)} color={INK} />
    </AbsoluteFill>
  );
};

const ROWS = [
  { label: "RETURN", image: "+83.33%", chain: "+3.33%", gap: "80 points more" },
  { label: "PNL", image: "+0.0833 ETH", chain: "+0.0033 ETH", gap: "25.2× the chain's" },
];

/** 2: the edited card goes into Lumeo's check, the chain is read, the figures are flagged. */
const CheckScene: React.FC = () => {
  const f = useCurrentFrame() + S.check[0];
  const scan = (f - 282) / 34;
  const CW = 470, k = CW / 1200;
  const bad = io(f, 452, 470);
  return (
    <AbsoluteFill>
      <WhiteCard x={150} y={130} w={900} h={660} o={io(f, 244, 266)} tilt={9} head={["LUMEO", "CHECK A PNL"]}>
        <div style={{ display: "flex", gap: 26, marginTop: 20, alignItems: "flex-start" }}>
          <div style={{ position: "relative", width: CW, height: 675 * k, borderRadius: 12, overflow: "hidden", flexShrink: 0, boxShadow: `0 0 0 1px ${HAIR}` }}>
            <Img src={staticFile("u42/proof-edited.png")} style={{ width: CW, height: 675 * k, display: "block" }} />
            <svg width={CW} height={675 * k} viewBox="0 0 1200 675" style={{ position: "absolute", inset: 0 }}>
              {EDITS.slice(0, 2).map((r, i) => <rect key={i} x={r.x - 6} y={r.y - 6} width={r.w + 12} height={r.h + 12} rx={10} fill="none" stroke={bad > 0 ? C.ember : INK} strokeWidth={8} opacity={io(f, 296 + i * 10, 306 + i * 10)} />)}
              {scan > 0 && scan < 1 ? <rect x={0} y={scan * 675 - 4} width={1200} height={8} fill={C.ember} /> : null}
            </svg>
          </div>
          <div style={{ fontFamily: TEXT, fontSize: 21, lineHeight: 1.45, color: MUTED, paddingTop: 6 }}>
            <div style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", marginBottom: 10 }}>READ ON THE IMAGE</div>
            {ROWS.map((r, i) => <div key={r.label} style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, color: INK, opacity: io(f, 300 + i * 10, 312 + i * 10) }}>{r.image}</div>)}
            <div style={{ marginTop: 14, opacity: io(f, 320, 334) }}>Read in your browser. The image is not uploaded.</div>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "150px 1fr 1fr 1.3fr", fontFamily: MONO, fontSize: 15, letterSpacing: "0.18em", color: MUTED, marginTop: 30, opacity: io(f, 392, 406) }}>
          <span /><span>IMAGE</span><span>CHAIN</span><span />
        </div>
        {ROWS.map((r, i) => (
          <div key={r.label} style={{ display: "grid", gridTemplateColumns: "150px 1fr 1fr 1.3fr", alignItems: "center", padding: "12px 0", borderTop: `1px solid ${HAIR}`, opacity: io(f, 400 + i * 14, 414 + i * 14) }}>
            <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.14em", color: MUTED }}>{r.label}</span>
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 30, color: bad > 0.5 ? C.ember : INK }}>{r.image}</span>
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 30, color: INK }}>{r.chain}</span>
            <span><Pill text={r.gap.toUpperCase()} o={io(f, 440 + i * 12, 452 + i * 12)} /></span>
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 22, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: INK, opacity: bad }}>
          <span style={{ width: 30, height: 30, borderRadius: 99, background: C.ember, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <svg width={16} height={16} viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" /></svg>
          </span>
          Doesn&apos;t match the chain
        </div>
      </WhiteCard>
      <LightStage>
        <Chain f={f} at={286} read={334} pos={[4.6, 0.25, 0]} />
        <LightStream f={f} a={[0.1, 1.2, 0.4]} c={[2.0, 2.9, 1.2]} b={[3.9, 1.6, 0]} p={io(f, 318, 336) * (1 - io(f, 420, 436))} color={C.ember} />
        <LightStream f={f + 24} a={[3.9, -1.2, 0]} c={[2.0, -2.6, 1.2]} b={[0.1, -0.8, 0.4]} p={io(f, 366, 384) * (1 - io(f, 440, 456))} color={C.amber} flat />
      </LightStage>
      <InkLabel x={sx(4.6)} y={sy(0.25 - 3.0)} text="ROBINHOOD CHAIN" o={io(f, 300, 320)} />
      <div style={{ position: "absolute", left: sx(4.6) - 150, top: sy(0.25 + 3.15), width: 300, textAlign: "center" }}><Pill text="1 BUY · 1 SELL" o={io(f, 380, 396)} /></div>
    </AbsoluteFill>
  );
};

/** 3: the real card's QR is scanned and resolves to its record on the chain. */
const ProofScene: React.FC = () => {
  const f = useCurrentFrame() + S.proof[0];
  const W = 780, X = 1030, Y = 250, k = W / 1200;
  const lock = io(f, 582, 604);
  const qr: V3 = [ux(X + (QR.x + QR.w / 2) * k), uy(Y + (QR.y + QR.h / 2) * k), 0.3];
  const url = "lumeo.technology/p/pnl/cwWXF…";
  const rows = [
    { k: "PAIR", v: "PUNCH / ETH" },
    { k: "BUY", v: "4,941,727.29 PUNCH for 0.198 ETH" },
    { k: "SELL", v: "2,470,863.64 PUNCH for 0.102314 ETH" },
    { k: "REALIZED", v: "+0.003302 ETH · +3.33%" },
  ];
  return (
    <AbsoluteFill>
      <PnlCard x={X} y={Y} w={W} src="real" tilt={-12} o={io(f, 544, 566)}>
        {lock > 0 ? <Lock p={lock} /> : null}
      </PnlCard>
      <LightStage>
        <LightStream f={f} a={qr} c={[(qr[0] + -2.6) / 2, 2.6, 1.4]} b={[-2.6, 0.9, 0]} p={io(f, 606, 624) * (1 - io(f, 690, 706))} color={C.rose} />
      </LightStage>
      <InkLabel x={X + W / 2} y={Y + 675 * k + 38} text="A REAL LUMEO CARD" o={io(f, 560, 580)} />
      <div style={{ position: "absolute", left: X + (QR.x + QR.w / 2) * k - 150, top: Y - 60, width: 300, textAlign: "center" }}><Pill text="PROOF QR" o={io(f, 596, 610)} /></div>
      <WhiteCard x={140} y={170} w={800} h={600} o={io(f, 616, 636)} tilt={10} head={["ROBINHOOD CHAIN", "ON-CHAIN RECORD"]}>
        <div style={{ marginTop: 18, padding: "12px 16px", borderRadius: 10, background: "#F1EDE6", boxShadow: `0 0 0 1px ${HAIR}`, fontFamily: MONO, fontSize: 22, color: INK, height: 54 }}>{typed(url, f, 630, 1.6)}</div>
        <div style={{ marginTop: 18 }}>
          {rows.map((r, i) => (
            <div key={r.k} style={{ display: "grid", gridTemplateColumns: "150px 1fr", alignItems: "baseline", padding: "12px 0", borderTop: `1px solid ${HAIR}`, opacity: io(f, 652 + i * 10, 664 + i * 10) }}>
              <span style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.14em", color: MUTED }}>{r.k}</span>
              <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 25, color: INK }}>{r.v}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 22, fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: INK, opacity: io(f, 706, 720) }}>
          <LightTick ok />Matches the card
        </div>
      </WhiteCard>
    </AbsoluteFill>
  );
};

/** 4: the chrome mark, the URL and the CA. */
const EndScene: React.FC = () => {
  const f = useCurrentFrame() + S.end[0];
  const s = 0.8 * ease((f - 784) / 40);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <LightStage>
        <group position={[0, 2.0, 0]} scale={s} rotation={[0, 0, (1 - ease((f - 784) / 50)) * -2.4]}><group scale={0.42}><Burst3D frame={f} /></group></group>
      </LightStage>
      <div style={{ position: "absolute", top: 480, opacity: io(f, 806, 824) }}><Wordmark size={104} style={{ color: INK }} /></div>
      <div style={{ position: "absolute", top: 640, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: io(f, 824, 840) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#fff", background: INK, padding: "12px 26px", borderRadius: 14 }}>lumeo.technology/check</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#fff", boxShadow: `0 0 0 1px ${HAIR}, 0 10px 30px -12px rgba(70,45,25,.25)` }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const ProofMotion: React.FC = () => (
  <AbsoluteFill style={{ background: "#F7F4EF", fontFamily: DISPLAY }}>
    <PaperGrid />
    <Sequence durationInFrames={S.lie[1]}><LieScene /></Sequence>
    <Sequence from={S.check[0]} durationInFrames={S.check[1] - S.check[0]}><CheckScene /></Sequence>
    <Sequence from={S.proof[0]} durationInFrames={S.proof[1] - S.proof[0]}><ProofScene /></Sequence>
    <Sequence from={S.end[0]}><EndScene /></Sequence>
    <InkSubtitle text="Graphics can lie." from={14} to={118} />
    <InkSubtitle text="One figure, quietly edited." from={128} to={240} />
    <InkSubtitle text="The chain can't." from={254} to={344} />
    <InkSubtitle text="Lumeo reads the figures and checks them against Robinhood Chain." from={352} to={444} />
    <InkSubtitle text="The edited figure is flagged, with the gap." from={452} to={540} />
    <InkSubtitle text="Real Lumeo cards carry a QR." from={554} to={646} />
    <InkSubtitle text="It proves them on-chain." from={656} to={780} />
    <InkSubtitle text="Graphics can lie. The chain can't." from={800} to={960} />
    <Wipe cuts={CUTS} />
  </AbsoluteFill>
);
