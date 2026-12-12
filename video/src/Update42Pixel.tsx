import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { Burst, C, DISPLAY, MONO, TEXT } from "./Ad";
import { Decode, GatherMark, INK, IsoBlock, Label, Pill, PixelGrid, PixelWipe, SOFT, clamp01 } from "./Pixel";

/**
 * Update 42 (check a PnL screenshot) as pure motion graphics in the pixel look, on warm paper. Four chapters split by
 * pixel wipes: the screenshot and what Lumeo reads on it; the trades on Robinhood Chain and the figure-by-figure
 * comparison; the three answers; the mark gathering from particles, the URL and the CA. The figures are the real ones
 * from the live check (PUNCH/ETH: the card was edited from +3.33% to +83.33%, real QR kept). Card image in public/u42/.
 */

const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const SHADOW = "0 30px 70px -30px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.08)";
const WIPES = [240, 495, 735];
export const UPDATE_42P_FRAMES = 1000;

const up = (f: number, at: number, len = 16) => clamp01((f - at) / len);
const rise = (p: number): React.CSSProperties => ({ opacity: p, transform: `translateY(${(1 - p) * 24}px)` });

/** The figures Lumeo read on the edited card, as boxes in the card's own 1200 x 675 pixels. */
const READ = [
  { x: 78, y: 190, w: 330, h: 92, at: 150, label: "Return", value: "+83.33%" },
  { x: 452, y: 308, w: 156, h: 44, at: 166, label: "PnL", value: "+0.0833 ETH" },
  { x: 486, y: 350, w: 108, h: 44, at: 176, label: "In USD", value: "+$118.75" },
];

/** The edited card, with the scan bar and the boxes of what was read; `scan` is the frame the scan starts. */
const Card: React.FC<{ width: number; scan?: number; tilt?: boolean }> = ({ width, scan, tilt }) => {
  const f = useCurrentFrame();
  const k = width / 1200;
  const bar = scan === undefined ? -1 : (f - scan) / 40;
  return (
    <div style={{ position: "relative", width, height: 675 * k, borderRadius: 22 * k + 6, overflow: "hidden", boxShadow: SHADOW, transform: tilt ? "perspective(1800px) rotateY(-9deg) rotateX(5deg)" : undefined }}>
      <Img src={staticFile("u42/card-edited.png")} style={{ display: "block", width, height: 675 * k }} />
      <svg width={width} height={675 * k} viewBox="0 0 1200 675" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="scan" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={C.amber} /><stop offset="0.5" stopColor={C.ember} /><stop offset="1" stopColor={C.rose} /></linearGradient>
        </defs>
        {READ.map((r) => {
          const p = scan === undefined ? 1 : up(f, r.at, 10);
          return p > 0 ? <rect key={r.label} x={r.x - 8} y={r.y - 8} width={r.w + 16} height={r.h + 16} rx={10} fill="none" stroke={C.ember} strokeWidth={7} opacity={p} /> : null;
        })}
        {bar > 0 && bar < 1 && (
          <g>
            <rect x={0} y={bar * 675 - 60} width={1200} height={60} fill="url(#scan)" opacity={0.18} />
            <rect x={0} y={bar * 675 - 3} width={1200} height={6} fill="url(#scan)" />
          </g>
        )}
      </svg>
    </div>
  );
};

const Tags: React.FC = () => (
  <div style={{ position: "absolute", left: 120, top: 64, display: "flex", gap: 12, alignItems: "center" }}>
    <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 22, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "8px 18px 8px 12px", borderRadius: 12 }}><Burst size={24} />Update 42</span>
    <span style={{ fontFamily: MONO, fontSize: 22, color: SOFT, background: "#F5F2EC", boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "8px 18px", borderRadius: 12 }}>Check a PnL</span>
  </div>
);

/** Chapter 1: the screenshot arrives, then a scan reads its figures. */
const Screenshot: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 250, top: 190, ...rise(up(f, 10, 22)) }}><Card width={920} scan={130} tilt /></div>
      <Label x={710} y={745} show={up(f, 30)}>A PnL screenshot</Label>
      <div style={{ position: "absolute", left: 1290, top: 250, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", color: SOFT, ...rise(up(f, 140)) }}>READ ON THE IMAGE</div>
        {READ.map((r) => (
          <div key={r.label} style={{ display: "flex", alignItems: "baseline", gap: 18, background: "#FFFFFF", boxShadow: SHADOW, borderRadius: 16, padding: "16px 22px", ...rise(up(f, r.at + 4, 12)) }}>
            <span style={{ fontFamily: MONO, fontSize: 18, letterSpacing: "0.14em", color: SOFT, width: 92 }}>{r.label.toUpperCase()}</span>
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: INK }}>{r.value}</span>
          </div>
        ))}
        <div style={{ ...rise(up(f, 196)) }}><Pill>Read in your browser</Pill></div>
      </div>
    </AbsoluteFill>
  );
};

const ROWS = [
  { label: "Return", image: "+83.33%", chain: "+3.33%" },
  { label: "PnL", image: "+0.0833 ETH", chain: "+0.0033 ETH" },
  { label: "In USD", image: "+$118.75", chain: "+$4.75" },
];

/** Chapter 2: the QR names the trades, the chain is read, and the figures are set side by side. */
const Chain: React.FC = () => {
  const f = useCurrentFrame();
  const ox = 1230, oy = 170, s = 92;
  const blocks = [0, 1.6, 3.2, 4.8];
  const path = "M 640 520 C 820 560, 980 470, 1150 330";
  const dash = 1 - up(f, 258, 30);
  const packet = clamp01((f - 270) / 30);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 120, top: 250 }}><Card width={560} /></div>
      <Label x={400} y={600} show={1}>The screenshot</Label>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <path id="link" d={path} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="8 10" pathLength={1000} strokeDashoffset={dash * 1000} opacity={0.6} />
        {packet > 0 && packet < 1 && <rect width={14} height={14} rx={3} fill={C.ember} style={{ offsetPath: `path("${path}")`, offsetDistance: `${packet * 100}%` } as React.CSSProperties} x={-7} y={-7} />}
        {blocks.map((b, i) => {
          const p = up(f, 250 + i * 5, 14);
          const glow = up(f, 290 + i * 9, 10);
          return <g key={b} opacity={p} transform={`translate(0 ${(1 - p) * 30})`}><IsoBlock id={`b${i}`} x={ox + b * 0.866 * s} y={oy + b * 0.5 * s} s={s} w={1.1} d={1.1} h={0.62} glow={glow} /></g>;
        })}
        {blocks.slice(1).map((b, i) => {
          const a = [ox + (blocks[i] + 1.1) * 0.866 * s - 0.55 * 0.866 * s, oy + (blocks[i] + 1.1) * 0.5 * s + 0.55 * 0.5 * s - 0.31 * s];
          const z = [ox + b * 0.866 * s - 0.55 * 0.866 * s, oy + b * 0.5 * s + 0.55 * 0.5 * s - 0.31 * s];
          return <line key={b} x1={a[0]} y1={a[1]} x2={z[0]} y2={z[1]} stroke={INK} strokeWidth={2} opacity={up(f, 262)} />;
        })}
      </svg>
      <Label x={930} y={540} show={up(f, 275)}>The QR names the trades</Label>
      <Label x={1560} y={545} show={up(f, 268)}>Robinhood Chain</Label>
      <div style={{ position: "absolute", left: 1150, top: 120, ...rise(up(f, 300)) }}><Pill>Buy · 0.198 ETH</Pill></div>
      <div style={{ position: "absolute", left: 1470, top: 220, ...rise(up(f, 318)) }}><Pill>Sell · 0.1023 ETH</Pill></div>
      <div style={{ position: "absolute", left: 980, top: 610, width: 800, background: "#FFFFFF", boxShadow: SHADOW, borderRadius: 22, padding: "20px 30px", ...rise(up(f, 372, 18)) }}>
        <div style={{ display: "grid", gridTemplateColumns: "150px 1fr 1fr", fontFamily: MONO, fontSize: 16, letterSpacing: "0.18em", color: SOFT, paddingBottom: 8 }}>
          <span /><span>ON THE IMAGE</span><span>ON THE CHAIN</span>
        </div>
        {ROWS.map((r, i) => (
          <div key={r.label} style={{ display: "grid", gridTemplateColumns: "150px 1fr 1fr", alignItems: "baseline", padding: "8px 0", borderTop: "1px solid rgba(20,18,17,.08)", ...rise(up(f, 384 + i * 12, 12)) }}>
            <span style={{ fontFamily: MONO, fontSize: 18, letterSpacing: "0.14em", color: SOFT }}>{r.label.toUpperCase()}</span>
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, color: INK }}>{r.image}</span>
            <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", opacity: up(f, 396 + i * 12, 10) }}>{r.chain}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Chapter 3: the three answers, then the one this card gets. */
const Answers: React.FC = () => {
  const f = useCurrentFrame();
  const focus = up(f, 612, 18);
  const cards = [
    { head: "MATCHES THE CHAIN", title: "Matches", ring: C.green, lines: ["Image +3.33%", "Chain +3.33%"], pills: [] as string[] },
    { head: "DOESN'T MATCH", title: "Doesn't match", ring: C.ember, lines: ["Image +83.33%", "Chain +3.33%"], pills: ["80 points more", "PnL 25.2× the chain's"] },
    { head: "CAN'T VERIFY", title: "Can't verify", ring: C.amber, lines: ["Buys before the window", "Trades on an exchange"], pills: [] },
  ];
  return (
    <AbsoluteFill>
      {cards.map((c, i) => {
        const p = up(f, 505 + i * 12, 18);
        const main = i === 1;
        const dim = main ? 1 : 1 - 0.6 * focus;
        return (
          <div key={c.head} style={{ position: "absolute", left: 150 + i * 560, top: 220, width: 500, height: 520, background: "#FFFFFF", borderRadius: 26, boxShadow: main ? `${SHADOW}, 0 0 0 ${4 * focus}px ${C.ember}` : SHADOW, padding: 36, opacity: p * dim, transform: `translateY(${(1 - p) * 40}px) scale(${main ? 1 + 0.05 * focus : 1})` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 18, letterSpacing: "0.18em", color: SOFT }}>
              <span style={{ width: 16, height: 16, borderRadius: 4, background: c.ring }} />{c.head}
            </div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 58, letterSpacing: "-0.04em", color: INK, marginTop: 34 }}>{c.title}</div>
            <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 10 }}>
              {c.lines.map((l) => <span key={l} style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, color: INK }}>{l}</span>)}
            </div>
            <div style={{ marginTop: 30, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
              {c.pills.map((t, j) => <div key={t} style={rise(up(f, 560 + j * 14))}><Pill>{t}</Pill></div>)}
              {i === 2 && <div style={rise(up(f, 575))}><Pill>With the reason</Pill></div>}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Chapter 4: the mark gathers from particles, then the URL and the CA. */
const End: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <GatherMark at={745} cx={960} cy={380} size={300} Mark={({ size }) => <Burst size={size} />} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 590, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, ...rise(up(f, 820, 18)) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: "#F4F1EA", background: INK, padding: "14px 28px", borderRadius: 14 }}>lumeo.technology/check</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: SUNSET, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Update42Pixel: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <PixelGrid />
      {f < WIPES[0] && <Screenshot />}
      {f >= WIPES[0] && f < WIPES[1] && <Chain />}
      {f >= WIPES[1] && f < WIPES[2] && <Answers />}
      {f >= WIPES[2] && <End />}
      {f < WIPES[2] && <Tags />}
      <Decode text="Someone posts a PnL screenshot." at={20} out={112} />
      <Decode text="Lumeo reads the figures on it." at={125} out={218} />
      <Decode text="Then it reads the trades on Robinhood Chain." at={262} out={362} />
      <Decode text="And compares them, figure by figure." at={376} out={472} />
      <Decode text="You get one of three answers." at={515} out={600} />
      <Decode text="It calls a figure wrong only when the chain clearly says so." at={614} out={712} />
      <Decode text="Lumeo checks the image against the chain." at={828} out={1100} />
      {WIPES.map((w) => <PixelWipe key={w} at={w} />)}
    </AbsoluteFill>
  );
};
