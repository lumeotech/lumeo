import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { IdlexDot, LumeoDot, P } from "./IdlexBadges";
import { DARK_CARD, Head, SHADOW, WHITE_CARD, grad, pop, up } from "./IdlexCollab";
import { CELL, hash } from "./Motion3D";
import { Eyebrow, Ground, LIGHT } from "./StyleStudy";
import hub from "../../brand/x/chain-hub/hub-2026-12-12.json";
import pageShot from "../../brand/x/chain-hub/unclaimed-page.png";

/**
 * Robinhood Chain Hub film (12 Dec 2026): the series styling rules (paper with the faint grid, a numbered mono eyebrow,
 * Bricolage 500 with the second line in the sunset, one glow per scene, dark product cards with real values, pixel wipes,
 * original 120 BPM music, an end card with the URL pill and the CA chip) on a layout none of the earlier films used,
 * held for every scene: the object large across the top, a hairline, the title bottom left and a mono fact column
 * bottom right that names where the scene's figures come from.
 * Figures: the TensorGrid page as captured on 12 Dec 06:40 UTC (brand/x/chain-hub/unclaimed-page.png, its logo shown
 * as the page shows it), and the live directory from GET /api/chain-hub at 08:00 UTC the same day (hub-2026-12-12.json).
 * Music: scripts/hub-music.mjs (one bar = 60 frames, every cut on a downbeat). 16:9, 38 s.
 * Render: npx remotion render src/index-hub-film.tsx RobinhoodChainHubFilm ../brand/video/lumeo-robinhood-chain-hub.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const HUB_FPS = 30;
const BEAT = 15, BAR = 60;
const STARTS = [0, 2, 5, 8, 11, 14, 16].map((b) => b * BAR);
export const HUB_FRAMES = 19 * BAR;
const INK = P.ink, SOFT = "#6F6A63", MUTED = "#8E887F", AMBER_BG = "#2A2210", AMBER = "#F5C451";
export const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const SUNSET_STOPS = ["#FFD9A0", C.amber, C.ember, C.rose, C.violet];
export type From = "tl" | "br" | "c" | "l";
const WIPES: From[] = ["tl", "c", "br", "l", "tl", "c"];

export const Label: React.FC<{ children: React.ReactNode; color?: string; style?: React.CSSProperties }> = ({ children, color = MUTED, style }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.14em", color, textTransform: "uppercase", ...style }}>{children}</span>
);

export const Tick: React.FC<{ on: number; color?: string }> = ({ on, color = C.ember }) => (
  <span style={{ width: 32, height: 32, borderRadius: 99, background: `rgba(255,107,53,${0.16 * on})`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <svg width="18" height="18" viewBox="0 0 24 24" style={{ opacity: on }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

const Glow: React.FC<{ x: number; global: number }> = ({ x, global }) => {
  const kick = global >= 2 * BAR && global < 16 * BAR ? Math.exp(-((global % BEAT) / BEAT) * 5) : 0;
  const a = 0.15 + kick * 0.04;
  return <AbsoluteFill style={{ background: `radial-gradient(36% 44% at ${x}% 34%, rgba(255,107,53,${a}), rgba(224,52,140,${a * 0.45}) 55%, transparent 75%)` }} />;
};

/** A brand mark as a coin: the face, a few layers of edge behind it, so it shows thickness when it turns. */
export const Coin: React.FC<{ kind: "lumeo" | "idlex"; size: number; turn: number; tilt?: number; grow?: number; fly?: number }> = ({ kind, size, turn, tilt = 0, grow, fly }) => {
  const edge = kind === "lumeo" ? ["#2A2522", "#0B0908"] : ["#6FA81C", "#3F6600"];
  const depth = size * 0.09, n = 10;
  return (
    <div style={{ width: size, height: size, position: "relative", transformStyle: "preserve-3d", transform: `perspective(${size * 7}px) rotateY(${turn}deg) rotateX(${tilt}deg)` }}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} style={{ position: "absolute", inset: 0, borderRadius: 999, background: i === n - 1 ? edge[1] : edge[0], transform: `translateZ(${-depth * (i + 1) / n}px)` }} />
      ))}
      <div style={{ position: "absolute", inset: 0, transform: "translateZ(0.5px)", backfaceVisibility: "hidden" }}>
        {kind === "lumeo" ? <LumeoDot size={size} grow={grow} /> : <IdlexDot size={size} fly={fly} />}
      </div>
    </div>
  );
};

/** Squares in a brand gradient cover the frame toward the cut and clear after it, starting from `from`. */
export const PixelWipe: React.FC<{ f: number; at: number; stops: string[]; from: From }> = ({ f, at, stops, from }) => {
  if (f < at - 16 || f > at + 20) return null;
  const cover = io(f, at - 16, at - 1), reveal = io(f, at + 1, at + 20);
  const cols = 1920 / CELL, rows = Math.ceil(1080 / CELL), cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c / (cols - 1), y = r / (rows - 1);
    let d = from === "c" ? Math.hypot(x - 0.5, (y - 0.5) * 0.56) / 0.58 : from === "l" ? x : (x + y) / 2;
    if (from === "br") d = 1 - d;
    d += (hash(r * cols + c, 7) - 0.5) * 0.08;
    const s = Math.min(1, Math.max(0, (cover - d * 0.6) / 0.4)) * (1 - Math.min(1, Math.max(0, (reveal - d * 0.6) / 0.4)));
    if (s <= 0.02) continue;
    const z = (CELL + 1) * s;
    cells.push(<rect key={r * cols + c} x={c * CELL + (CELL - z) / 2} y={r * CELL + (CELL - z) / 2} width={z} height={z} rx={s > 0.95 ? 0 : 4} fill={`url(#hw${at})`} />);
  }
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs><linearGradient id={`hw${at}`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={1920} y2={1080}>{stops.map((s, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={s} />)}</linearGradient></defs>
      {cells}
    </svg>
  );
};

/** The amber label the Hub puts on every page it made and nobody claimed yet. */
const Unclaimed: React.FC<{ style?: React.CSSProperties }> = ({ style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "8px 16px", borderRadius: 999, background: AMBER_BG, boxShadow: `inset 0 0 0 1.5px rgba(245,196,81,.45)`, fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: AMBER, whiteSpace: "nowrap", ...style }}>
    <span style={{ width: 8, height: 8, borderRadius: 99, background: AMBER }} />Unclaimed · auto-generated by Lumeo
  </span>
);

/** TensorGrid's logo exactly as its Hub page shows it: a crop of the capture, not a redraw. */
const TgLogo: React.FC<{ size: number }> = ({ size }) => {
  const k = size / 144; // the tile is 144 px wide in the 2160 px capture, at (252, 557)
  return <div style={{ width: size, height: size, borderRadius: size * 0.22, flexShrink: 0, backgroundImage: `url(${pageShot})`, backgroundSize: `${2160 * k}px auto`, backgroundPosition: `${-252 * k}px ${-557 * k}px` }} />;
};

/* ---------- the fixed frame: object on top, hairline, title bottom left, facts bottom right ---------- */

export const Frame: React.FC<{ f: number; n: string; label: string; a: string; b: string; facts: React.ReactNode; children: React.ReactNode; g: number; glow: number }> = ({ f, n, label, a, b, facts, children, g, glow }) => (
  <AbsoluteFill>
    <Glow x={glow} global={g} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 70, height: 600, perspective: 2400 }}>
      <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateX(${6 - io(f, 0, 3 * BAR) * 5}deg) rotateY(${Math.sin(f / 80) * 2}deg) scale(${0.98 + io(f, 0, 3 * BAR) * 0.03})` }}>{children}</div>
    </div>
    <div style={{ position: "absolute", left: 128, top: 700, width: 1664, height: 1.5, background: "rgba(20,18,17,.18)", transformOrigin: "0 0", transform: `scaleX(${io(f, 0, 18)})` }} />
    <div style={{ position: "absolute", left: 128, top: 736, display: "flex", flexDirection: "column", gap: 26 }}>
      <div style={up(f, 2)}><Eyebrow n={n} label={label} /></div>
      <Head f={f} a={a} b={b} g={SUNSET} at={6} size={92} />
    </div>
    <div style={{ position: "absolute", right: 128, top: 742, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 14, textAlign: "right", ...up(f, BEAT * 2) }}>{facts}</div>
  </AbsoluteFill>
);

type S = { f: number; g: number };

/* ---------- 00 open: the Hub's address ---------- */

const Open: React.FC<S> = ({ f, g }) => {
  const url = "lumeo.technology/hub/robinhood";
  const typed = url.slice(0, Math.max(0, Math.floor((f - 20) * 1.1)));
  const c = pop(f, 6, 15);
  return (
    <Frame f={f} g={g} glow={50} n="00" label="ROBINHOOD CHAIN HUB" a="Every project on the chain." b="A brand page each." facts={<><Label color={INK}>Live</Label><Label>12 Dec 2026</Label></>}>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 36 }}>
        <div style={{ opacity: Math.min(1, c * 2), transform: `translateZ(${(1 - c) * -300}px)` }}><Coin kind="lumeo" size={150} turn={(1 - c) * -200 + Math.sin(f / 40) * 10} grow={io(f, 6, 40)} /></div>
        <div style={{ ...DARK_CARD, padding: "34px 44px", display: "flex", alignItems: "center", gap: 20, ...up(f, 12, 40) }}>
          <span style={{ width: 16, height: 16, borderRadius: 99, background: C.ember, boxShadow: "0 0 18px rgba(255,107,53,.8)" }} />
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 54, color: C.cream, minWidth: 1000 }}>{typed}<span style={{ opacity: Math.floor(f / 8) % 2 ? 1 : 0, color: C.ember }}>|</span></span>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 01 discover: pools in, DEX Screener check, the bar ---------- */

const BAR_RULES = ["$5,000 of liquidity", "20 trades in 24 hours", "A pool at least a day old", "A website or an X account"];

const Discover: React.FC<S> = ({ f, g }) => {
  const card = (at: number): React.CSSProperties => { const t = pop(f, at, 16); return { opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -260}px) translateY(${(1 - t) * 40}px)` }; };
  const line = (x: number, w: number, at: number) => <div style={{ position: "absolute", left: x, top: 300, width: w * io(f, at, at + 12), height: 3, borderRadius: 2, background: "rgba(20,18,17,.22)" }} />;
  return (
    <Frame f={f} g={g} glow={40} n="01" label="FOUND, NOT SUBMITTED" a="Lumeo finds the projects." b="No one has to apply." facts={<><Label color={INK}>Pools read from the chain</Label><Label>Rechecked every 6 hours</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 150, width: 460, ...DARK_CARD, padding: "28px 30px", ...card(0) }}>
        <Label color="#B3AEA6">New pools</Label>
        <div style={{ marginTop: 18, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: C.cream, lineHeight: 1.25 }}>Uniswap v4 Initialize<br />Uniswap v3 PoolCreated</div>
        <div style={{ marginTop: 14, fontFamily: MONO, fontSize: 20, color: "#B3AEA6" }}>2,000 blocks a read</div>
      </div>
      {line(588, 120, BEAT)}
      <div style={{ position: "absolute", left: 708, top: 190, width: 380, ...DARK_CARD, padding: "28px 30px", ...card(BEAT + 6) }}>
        <Label color="#B3AEA6">Checked on</Label>
        <div style={{ marginTop: 18, fontFamily: TEXT, fontWeight: 600, fontSize: 34, color: C.cream }}>DEX Screener</div>
        <div style={{ marginTop: 10, fontFamily: MONO, fontSize: 20, color: "#B3AEA6" }}>liquidity · trades · links</div>
      </div>
      {line(1088, 116, BEAT * 3)}
      <div style={{ position: "absolute", left: 1204, top: 110, width: 588, ...WHITE_CARD, padding: "28px 32px", ...card(BEAT * 3 + 6) }}>
        <Label>Listed when it has</Label>
        {BAR_RULES.map((r, i) => (
          <div key={r} style={{ display: "flex", alignItems: "center", gap: 14, marginTop: i ? 14 : 20 }}>
            <Tick on={io(f, BEAT * 4 + i * 8, BEAT * 4 + 6 + i * 8)} />
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: INK }}>{r}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
};

/* ---------- 02 draft kit: TensorGrid's kit as the Hub read it ---------- */

const KIT = [
  { role: "Background", hex: "#F6F5F0", from: "theme-color" },
  { role: "Accent", hex: "#C23A00", from: "CSS --brand-hover" },
  { role: "Text", hex: "#4B4E54", from: "CSS body" },
  { role: "Extra", hex: "#059669", from: "CSS button" },
];

const Kit: React.FC<S> = ({ f, g }) => {
  const t = pop(f, 4, 16);
  return (
    <Frame f={f} g={g} glow={60} n="02" label="DRAFT KIT" a="A draft kit," b="read from their own site." facts={<><Label color={INK}>TensorGrid · tensorgrid.run</Label><Label>Every color names its source</Label></>}>
      <div style={{ position: "absolute", left: 210, top: 40, width: 1500, ...DARK_CARD, padding: "34px 40px", opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -300}px) rotateX(${(1 - t) * 14}deg)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <TgLogo size={112} />
          <div style={{ flex: 1 }}>
            <Label color="#B3AEA6">Robinhood Chain · $TGRD</Label>
            <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 64, letterSpacing: "-0.035em", color: C.cream, lineHeight: 1.05, marginTop: 6 }}>TensorGrid</div>
          </div>
          <div style={up(f, BEAT * 2, 20)}><Unclaimed /></div>
        </div>
        <div style={{ display: "flex", gap: 18, marginTop: 30 }}>
          {KIT.map((c, i) => {
            const s = pop(f, BEAT * 2 + i * 6, 14);
            return (
              <div key={c.hex} style={{ flex: 1, borderRadius: 18, background: "#1E1B19", padding: 18, opacity: Math.min(1, s * 2), transform: `translateY(${(1 - s) * -36}px)` }}>
                <div style={{ height: 96, borderRadius: 12, background: c.hex, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.12)" }} />
                <div style={{ marginTop: 14, display: "flex", alignItems: "baseline", gap: 10 }}>
                  <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: C.cream }}>{c.role}</span>
                  <span style={{ fontFamily: MONO, fontSize: 20, color: "#B3AEA6" }}>{c.hex}</span>
                </div>
                <div style={{ marginTop: 6, fontFamily: MONO, fontSize: 18, color: AMBER }}>from {c.from}</div>
              </div>
            );
          })}
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 03 page: live figures, each linking to its source ---------- */

const FIGS = [["Liquidity, deepest pool", "$19,726"], ["Volume, 24 hours", "$36,302"], ["Trades, 24 hours", "427"], ["Pool opened", "1 Dec 2026"]];

const Page: React.FC<S> = ({ f, g }) => (
  <Frame f={f} g={g} glow={50} n="03" label="LIVE FIGURES" a="Live figures," b="each one with its source." facts={<><Label color={INK}>TensorGrid page · DEX Screener</Label><Label>Checked 12 Dec 2026 06:40 UTC</Label></>}>
    <div style={{ position: "absolute", left: 128, right: 128, top: 60, display: "flex", alignItems: "center", gap: 20, ...up(f, 2, 30) }}>
      <TgLogo size={72} />
      <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 48, letterSpacing: "-0.03em", color: INK }}>Live on Robinhood Chain</span>
      <span style={{ flex: 1 }} />
      <Unclaimed />
    </div>
    <div style={{ position: "absolute", left: 128, right: 128, top: 190, display: "flex", gap: 22 }}>
      {FIGS.map(([k, v], i) => {
        const t = pop(f, BEAT + i * 8, 15);
        return (
          <div key={k} style={{ flex: 1, ...DARK_CARD, padding: "30px 30px 26px", opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -280 + (i % 2) * 20}px) translateY(${(1 - t) * 50}px) rotateY(${(1.5 - i) * 4}deg)` }}>
            <div style={{ fontFamily: TEXT, fontSize: 24, color: "#B3AEA6" }}>{k}</div>
            <div style={{ marginTop: 14, fontFamily: LIGHT, fontWeight: 600, fontSize: 66, letterSpacing: "-0.03em", color: C.cream, lineHeight: 1 }}>{v}</div>
            <div style={{ marginTop: 22, display: "flex", alignItems: "center", gap: 10, opacity: io(f, BEAT * 3 + i * 6, BEAT * 3 + 10 + i * 6) }}>
              <span style={{ fontFamily: MONO, fontSize: 20, color: C.ember }}>DEX Screener</span>
              <svg width="18" height="18" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke={C.ember} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
          </div>
        );
      })}
    </div>
    <div style={{ position: "absolute", left: 128, top: 470, display: "flex", alignItems: "center", gap: 16, ...up(f, BEAT * 5, 20) }}>
      <Tick on={1} />
      <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: INK }}>Plus a stats card read from the chain in your browser, with its proof QR.</span>
    </div>
  </Frame>
);

/* ---------- 04 claim: an owner key and one proof ---------- */

const PROOFS = [
  { name: "Website", how: "a DNS TXT record or a meta tag", code: "_lumeo.<your domain>" },
  { name: "X post", how: "a post from the listed account", code: "lumeo-claim:<code>" },
  { name: "Wallet", how: "a signature from the launch wallet or owner()", code: "Sign-in with Ethereum" },
];

const Claim: React.FC<S> = ({ f, g }) => (
  <Frame f={f} g={g} glow={50} n="04" label="CLAIM THIS BRAND" a="The team claims it" b="with one proof." facts={<><Label color={INK}>Owner key stored only as a hash</Label><Label>Then the kit is theirs to lock</Label></>}>
    <div style={{ position: "absolute", left: 128, right: 128, top: 50, ...WHITE_CARD, borderRadius: 18, padding: "20px 26px", display: "flex", alignItems: "center", gap: 18, ...up(f, 2, 30) }}>
      <Label>1 · Owner key</Label>
      <span style={{ fontFamily: MONO, fontSize: 26, color: INK, flex: 1 }}>made in your browser, never sent</span>
      <Label color={C.ember}>Lumeo keeps its SHA-256</Label>
    </div>
    <div style={{ position: "absolute", left: 128, top: 172 }}><Label>2 · One proof</Label></div>
    <div style={{ position: "absolute", left: 128, right: 128, top: 220, display: "flex", gap: 22 }}>
      {PROOFS.map((p, i) => {
        const t = pop(f, BEAT * 2 + i * BEAT, 15);
        return (
          <div key={p.name} style={{ flex: 1, ...DARK_CARD, padding: "30px 32px", opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -280}px) translateY(${(1 - t) * 50}px) rotateX(${(1 - t) * 16}deg)` }}>
            <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 48, letterSpacing: "-0.03em", color: C.cream }}>{p.name}</div>
            <div style={{ marginTop: 10, fontFamily: TEXT, fontSize: 26, color: "#CFCAC2", lineHeight: 1.3 }}>{p.how}</div>
            <div style={{ marginTop: 22, display: "inline-block", fontFamily: MONO, fontSize: 21, color: AMBER, background: "#1E1B19", padding: "10px 14px", borderRadius: 10 }}>{p.code}</div>
          </div>
        );
      })}
    </div>
  </Frame>
);

/* ---------- 05 live: the directory as it stood ---------- */

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const PROJECTS = hub.projects;

const Live: React.FC<S> = ({ f, g }) => (
  <Frame f={f} g={g} glow={50} n="05" label="LIVE TODAY" a={`${PROJECTS.length} projects listed.`} b="None claimed yet." facts={<><Label color={INK}>Deepest pool liquidity · DEX Screener</Label><Label>12 Dec 2026 08:00 UTC</Label></>}>
    <div style={{ position: "absolute", left: 128, right: 128, top: 30, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 26px" }}>
      {PROJECTS.map((p, i) => {
        const t = pop(f, 4 + i * 4, 16);
        return (
          <div key={p.token} style={{ ...(i % 2 ? WHITE_CARD : WHITE_CARD), borderRadius: 16, padding: "16px 24px", display: "flex", alignItems: "center", gap: 18, opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -240}px) translateY(${(1 - t) * 30}px)` }}>
            <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 22, color: C.ember, width: 120 }}>${p.symbol.toUpperCase()}</span>
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: INK, flex: 1, whiteSpace: "nowrap" }}>{p.name}</span>
            <span style={{ fontFamily: MONO, fontSize: 24, color: SOFT }}>{usd(p.liquidityUsd)}</span>
          </div>
        );
      })}
    </div>
  </Frame>
);

/* ---------- 06 end: address, CA ---------- */

const End: React.FC<S> = ({ f, g }) => {
  const c = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} glow={50} n="06" label="ROBINHOOD CHAIN HUB" a="Find your project." b="Claim your brand." facts={<>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 20px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)` }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 18, letterSpacing: "0.14em", color: C.cream, background: SUNSET, padding: "7px 14px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
      </span>
    </>}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={130} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
          <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 120, letterSpacing: "-0.05em", color: INK, ...up(f, 10, 50) }}>lumeo<span style={{ color: MUTED }}> / </span><span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>hub</span></span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 40, color: C.cream, background: INK, padding: "20px 36px", borderRadius: 18, boxShadow: SHADOW, ...up(f, BEAT * 2, 30) }}>lumeo.technology/hub/robinhood</span>
      </div>
    </Frame>
  );
};

export const RobinhoodChainHubFilm: React.FC = () => {
  const f = useCurrentFrame();
  const scenes = [Open, Discover, Kit, Page, Claim, Live, End];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {scenes.map((Scene, i) => {
        const start = STARTS[i], end = STARTS[i + 1] ?? HUB_FRAMES;
        return f >= start && f < end ? <AbsoluteFill key={i}><Scene f={f - start} g={f} /></AbsoluteFill> : null;
      })}
      {STARTS.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, HUB_FRAMES - 20, HUB_FRAMES - 4) }} />
      <Audio src={staticFile("audio/robinhood-chain-hub.wav")} />
    </AbsoluteFill>
  );
};

export const HUB_STILLS = { open: 100, discover: STARTS[1] + 150, kit: STARTS[2] + 150, page: STARTS[3] + 150, claim: STARTS[4] + 150, live: STARTS[5] + 100, end: STARTS[6] + 150 };
