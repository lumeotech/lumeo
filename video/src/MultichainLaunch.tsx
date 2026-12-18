import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, io, MONO } from "./Ad";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { LIGHT } from "./StyleStudy";
import { Coin, full, mix, Pic, pow, sp } from "./WeekRecap";

/**
 * Multichain launch: paste a token's contract address from Base, BNB Chain or Solana and Lumeo builds its kit from the
 * DEX Screener listing. Its own look, apart from the build recap: an ink ground, three chain-colored lanes, shutter
 * wipes in those three colors, a three-panel split for the chains and a dark end card. Chains show their real logos (Base its official lockup), Lumeo its own mark and wordmark.
 * The field is the live /for/base page (scripts/record-multichain.mjs) with a made-up address, so no other project's brand
 * shows; the posts are Lumeo's own sample kits, exported from the live Studio (record-week-recap.mjs). 120 BPM.
 */
export const LAUNCH_FRAMES = 930;
const PASTE = 180, BASE = 390, BNB = 480, SOL = 570, ANY = 660, END = 780;
const CHAINS = [
  { name: "Base", color: "#0000FF", ink: "#FFF8EC", logo: "base-square-blue", on: "base-square-blue", lockup: "base-lockup-white", at: BASE, row: ["ocean-sq", "cast-signal", "lime-st", "mono-sq", "cast-paper", "sunset-st"] },
  { name: "BNB Chain", color: "#F0B90B", ink: "#141211", logo: "bnb", on: "bnb-ink", lockup: "", at: BNB, row: ["midnight-sq", "forest-st", "cast-lime", "candy-sq", "neon-st", "paper-sq"] },
  { name: "Solana", color: "#9945FF", ink: "#FFF8EC", logo: "solana", on: "solana-white", lockup: "", at: SOL, row: ["neon-st", "cast-neon", "lumeo-sq", "signal-st", "cast-forest", "ocean-sq"] },
];
/** A chain's real logo (video/public/chains: Base from its brand kit, BNB Chain and Solana from @web3icons/core). */
const Logo: React.FC<{ file: string; size: number; style?: React.CSSProperties }> = ({ file, size, style }) => <Img src={staticFile(`chains/${file}.svg`)} style={{ width: size, height: size, display: "block", ...style }} />;
/** Base's official lockup (its square and wordmark, white) stands in for logo + name: the square alone reads as a blank tile. */
const Lockup: React.FC<{ h: number; style?: React.CSSProperties }> = ({ h, style }) => <Img src={staticFile("chains/base-lockup-white.svg")} style={{ height: h, width: h * 3.953, display: "block", ...style }} />;
const INK = "#0B0A0A", CREAM = "#FFF8EC", MUTE = "#9A948C";
/** A post and its size at `base` px wide (stories a little narrower so they are not too tall). */
const post = (id: string): [string, number] => [`week-recap/${id}.jpg`, id.endsWith("-st") ? 16 / 9 : id.startsWith("cast-") ? 9 / 16 : 1];
const size = (ratio: number, base: number) => { const w = ratio > 1 ? base * 0.62 : base; return { w, h: w * ratio }; };

/** A line of type that rises out of its own baseline. */
const Line: React.FC<{ f: number; at: number; children: React.ReactNode }> = ({ f, at, children }) => {
  const t = sp(f, at, 18, 120);
  return <div style={{ overflow: "hidden", paddingBottom: "0.08em" }}><div style={{ transform: `translateY(${(1 - Math.min(1, t)) * 110}%)` }}>{children}</div></div>;
};

/** Three bars in the chain colors cross the frame left to right; the frame is covered at `at`. */
const Shutter: React.FC<{ f: number; at: number }> = ({ f, at }) => {
  if (f < at - 24 || f > at + 24) return null;
  return (
    <AbsoluteFill>
      {CHAINS.map((c, i) => {
        const t = pow(f, at - 24 + i * 3, at + 18 + i * 3, 1), x = mix(-1940, 1940, t < 0.5 ? (t * 2) ** 2 / 2 : 1 - ((1 - t) * 2) ** 2 / 2);
        return <div key={c.name} style={{ position: "absolute", left: x, top: i * 360, width: 1940, height: 362, background: c.color }} />;
      })}
    </AbsoluteFill>
  );
};

/** Frame 0 is the thumbnail: three lanes run into the coin, the question beside it. */
const Hook: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill style={{ background: INK }}>
    <svg width={1920} height={1080} style={full}>
      {CHAINS.map((c, i) => {
        const y = 480 + i * 190, k = io(f, PASTE - 50, PASTE - 20);
        return (
          <g key={c.name}>
            <path d={`M -20 ${y} C 700 ${y}, 1000 ${y}, 1440 660`} stroke={c.color} strokeWidth={6 + k * 40} fill="none" strokeLinecap="round" />
            <path d={`M -20 ${y} C 700 ${y}, 1000 ${y}, 1440 660`} stroke={CREAM} strokeWidth={6} fill="none" strokeDasharray="10 70" strokeDashoffset={-f * 4 - i * 25} strokeLinecap="round" opacity={0.7} />
          </g>
        );
      })}
    </svg>
    {CHAINS.map((c, i) => <div key={c.name} style={{ position: "absolute", left: 96, top: 480 + i * 190 - 92, display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontWeight: 600, fontSize: 30, letterSpacing: "0.12em", color: c.color === "#0000FF" ? "#6E7BFF" : c.color }}>{c.lockup ? <Lockup h={50} /> : <><Logo file={c.logo} size={58} />{c.name.toUpperCase()}</>}</div>)}
    <Img src={staticFile("series/lumeo-logo-on-dark.svg")} style={{ position: "absolute", left: 1440 - 0.655 * 901 * 0.5, top: 940, width: 901 * 0.5 }} />
    <Coin x={1440} y={660} r={250} turn={-0.9 + f / 160} shadow="0 40px 50px rgba(0,0,0,.6)" />
    <div style={{ position: "absolute", left: 96, top: 70, opacity: 1 - io(f, PASTE - 40, PASTE - 20) }}>
      <Type size={112} color={CREAM}>Your token lives</Type>
      <Type size={112} sun={ALL}>on another chain?</Type>
    </div>
  </AbsoluteFill>
);

/** The live /for/base page, tilted, one picture per typed character; the posts it lays out run up beside it. */
const SHOT = { w: 1120, h: 544 };
const FEED = ["lime-st", "candy-sq", "cast-signal", "neon-st", "ocean-sq", "cast-paper", "forest-st"].map(post);
const Paste: React.FC<{ f: number }> = ({ f }) => {
  const typed = Math.round(42 * io(f, 8, 64)), press = sp(f, 76, 12, 200) - sp(f, 84, 14, 160), ripple = io(f, 76, 100), feed = io(f, 92, 210, 0, 1);
  return (
    <AbsoluteFill style={{ background: INK }}>
      <div style={{ position: "absolute", left: 80, top: 250, width: SHOT.w, height: SHOT.h, perspective: 1800 }}>
        <div style={{ ...full, transform: `rotateY(${mix(28, 12, sp(f, 0, 18, 70))}deg) rotateX(4deg) scale(${1 - press * 0.02})`, transformOrigin: "0 50%" }}>
          <div style={{ ...full, borderRadius: 26, overflow: "hidden", boxShadow: "0 0 0 2px rgba(255,248,236,.14), 0 50px 90px -30px rgba(0,0,0,.95)" }}>
            <Img src={staticFile(`multichain/type-${String(typed).padStart(2, "0")}.jpg`)} style={{ width: "100%", height: "100%", display: "block" }} />
          </div>
          {ripple > 0 && ripple < 1 && <div style={{ position: "absolute", left: 851 - 130 * ripple, top: 469 - 130 * ripple, width: 260 * ripple, height: 260 * ripple, borderRadius: 999, border: `6px solid ${CREAM}`, opacity: 1 - ripple }} />}
        </div>
      </div>
      <div style={{ position: "absolute", left: 1330, top: 0, width: 520, height: 1080, overflow: "hidden", opacity: io(f, 86, 100) }}>
        {FEED.map(([src, ratio], i) => {
          const { w, h } = size(ratio, 440), y = 1120 + i * 520 - feed * 1900;
          return <div key={src} style={{ position: "absolute", left: (520 - w) / 2, top: y, width: w, height: h, borderRadius: 22, overflow: "hidden", boxShadow: "0 30px 60px -20px rgba(0,0,0,.9)" }}><Pic src={src} /></div>;
        })}
      </div>
      <div style={{ position: "absolute", left: 96, top: 860, fontFamily: MONO, fontWeight: 600, fontSize: 36, color: MUTE, opacity: io(f, 120, 140) }}>
        <Line f={f} at={120}>It finds the listing, then reads the logo and colors.</Line>
      </div>
      <div style={{ position: "absolute", left: 96, top: 140, fontFamily: MONO, fontWeight: 600, fontSize: 32, letterSpacing: "0.12em", color: C.amber }}>
        <Line f={f} at={4}><span style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>PASTE THE CONTRACT ADDRESS{CHAINS.map((c) => (c.lockup ? <Lockup key={c.name} h={30} style={{ marginLeft: 8 }} /> : <Logo key={c.name} file={c.logo} size={40} style={{ marginLeft: 8 }} />))}</span></Line>
      </div>
    </AbsoluteFill>
  );
};

/** One panel per chain: Base takes the frame, then BNB Chain and Solana push in from the right until all three share it. */
const Chains: React.FC<{ f: number }> = ({ f }) => {
  const weight = CHAINS.map((c, i) => (i === 0 ? 1 : Math.min(1, sp(f, c.at - BASE - 6, 18, 110))));
  const total = weight.reduce((x, y) => x + y, 0);
  let left = 0;
  return (
    <AbsoluteFill style={{ background: INK }}>
      {CHAINS.map((c, i) => {
        const w = (1920 * weight[i]) / total, x = left, local = f - (c.at - BASE);
        left += w;
        return (
          <div key={c.name} style={{ position: "absolute", left: x, top: 0, width: Math.ceil(w) + 1, height: 1080, background: c.color, overflow: "hidden" }}>
            {c.row.map(post).map(([src, ratio], k) => {
              const { w: pw, h } = size(ratio, 320), y = 300 + k * 360 - local * 3.2 - 120;
              return <div key={src + k} style={{ position: "absolute", left: 40 + ((k * 0.37) % 1) * Math.max(0, w - 420), top: y, width: pw, height: h, borderRadius: 20, overflow: "hidden", boxShadow: "0 26px 50px -18px rgba(0,0,0,.55)", transform: `rotate(${k % 2 ? 4 : -4}deg)` }}><Pic src={src} /></div>;
            })}
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 470, background: `linear-gradient(180deg, transparent, ${c.color} 45%)` }} />
            <div style={{ position: "absolute", left: 48, top: 44, fontFamily: MONO, fontWeight: 600, fontSize: 28, letterSpacing: "0.12em", color: c.ink, opacity: 0.8 }}>0{i + 1} / 03</div>
            {c.lockup ? (
              <div style={{ position: "absolute", left: 50, bottom: 60 }}><Line f={f} at={c.at - BASE + 6}><Lockup h={118} /></Line></div>
            ) : <>
            <Logo file={c.on} size={120} style={{ position: "absolute", left: 50, bottom: c.name.length > 6 ? 190 : 210, transform: `scale(${Math.min(1, sp(f, c.at - BASE + 2, 15, 160))})`, transformOrigin: "0 100%" }} />
            <div style={{ position: "absolute", left: 44, bottom: 44, fontFamily: LIGHT, fontWeight: 600, fontSize: c.name.length > 6 ? 104 : 128, letterSpacing: "-0.05em", color: c.ink, whiteSpace: "nowrap" }}>
              <Line f={f} at={c.at - BASE + 6}>{c.name}</Line>
            </div></>}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** The panels close to three lanes; the coin rolls in on them; one line above, one below. */
const Any: React.FC<{ f: number }> = ({ f }) => {
  const close = sp(f, 0, 20, 90), roll = sp(f, 18, 16, 70), out = pow(f, 96, 120, 2);
  return (
    <AbsoluteFill style={{ background: INK }}>
      {CHAINS.map((c, i) => {
        const w = mix(640, 26, close), x = mix(i * 640, 960 - 52 + i * 39, close);
        return <div key={c.name} style={{ position: "absolute", left: x, top: mix(0, 300, close), width: w, height: mix(1080, 480, close), background: c.color, transform: `scaleY(${1 - out})` }} />;
      })}
      <Coin x={mix(2300, 960, roll)} y={540} r={220} turn={-(1 - roll) * 9 + f / 90} shadow="0 40px 50px rgba(0,0,0,.6)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 80, textAlign: "center", fontFamily: LIGHT, fontWeight: 600, fontSize: 150, letterSpacing: "-0.05em", color: CREAM }}>
        <Line f={f} at={22}>One Studio.</Line>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 820, display: "flex", justifyContent: "center" }}>
        <Line f={f} at={34}><Type size={150} sun={ALL}>Any token.</Type></Line>
      </div>
    </AbsoluteFill>
  );
};

/** Dark end card, set left: the name, the three chains, address and contract; the coin stands large on the right. */
const WORD = 0.92;
const End: React.FC<{ f: number }> = ({ f }) => {
  const t = sp(f, 0, 17, 60), word = io(f, 10, 36);
  const rise = (at: number): React.CSSProperties => { const u = sp(f, at, 17); return { opacity: Math.min(1, u), transform: `translateX(${(1 - u) * -60}px)` }; };
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Coin x={mix(960, 1460, t)} y={540} r={mix(220, 330, t)} turn={0.4 + (1 - t) * 6 + f / 200} shadow="0 50px 60px rgba(0,0,0,.65)" />
      <Img src={staticFile("series/lumeo-logo-on-dark.svg")} style={{ position: "absolute", left: 110 - 0.07 * 901 * WORD, top: 150, width: 901 * WORD, clipPath: `inset(0 ${(1 - word) * 93}% 0 0)` }} />
      <div style={{ position: "absolute", left: 120, top: 470, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 30 }}>
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          {CHAINS.map((c, i) => <span key={c.name} style={{ ...rise(24 + i * 5), display: "inline-flex", alignItems: "center", gap: 14, fontFamily: LIGHT, fontWeight: 600, fontSize: 46, letterSpacing: "-0.03em", color: c.ink, background: c.color, borderRadius: 999, padding: c.lockup ? "16px 34px" : "12px 34px 12px 16px" }}>{c.lockup ? <Lockup h={44} /> : <><Logo file={c.on} size={52} />{c.name}</>}</span>)}
          <span style={{ ...rise(40), fontFamily: MONO, fontWeight: 600, fontSize: 36, color: CREAM, marginLeft: 10 }}>live now</span>
        </div>
        <span style={{ ...rise(48), fontFamily: MONO, fontWeight: 600, fontSize: 54, color: INK, background: CREAM, borderRadius: 999, padding: "20px 48px" }}>lumeo.technology</span>
        <span style={{ ...rise(58), display: "inline-flex", alignItems: "center", gap: 18, padding: "10px 30px 10px 10px", borderRadius: 999, background: "#1C1917", boxShadow: "0 0 0 2px rgba(255,248,236,.14)" }}>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 25, color: INK, background: ALL, padding: "9px 18px", borderRadius: 999 }}>$LUMEO CA</span>
          <span style={{ fontFamily: MONO, fontSize: 30, color: CREAM }}>{CA}</span>
        </span>
        <span style={{ ...rise(66), fontFamily: MONO, fontWeight: 600, fontSize: 34, color: MUTE }}>Built on Robinhood Chain.</span>
      </div>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SOUNDS: Sound[] = [
  ...Array.from({ length: 12 }, (_, i): Sound => ["key", PASTE + 10 + i * 4, 0.25]), ["lock", PASTE + 76, 0.4],
  ["boom", BASE, 0.3], ["tick", BNB, 0.5], ["tick", SOL, 0.5], ["boom", END, 0.35], ["whoosh", ANY + 14, 0.3],
  ...[PASTE, BASE].map((at): Sound => ["whoosh", at - 20, 0.3]),
];

export const MultichainLaunch: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
      {f < PASTE && <Hook f={f} />}
      {f >= PASTE && f < BASE && <Paste f={f - PASTE} />}
      {f >= BASE && f < ANY && <Chains f={f - BASE} />}
      {f >= ANY && f < END && <Any f={f - ANY} />}
      {f >= END && <End f={f - END} />}
      <Shutter f={f} at={PASTE} />
      <Shutter f={f} at={BASE} />
      <Audio src={staticFile("audio/lumeo-multichain-launch.wav")} volume={0.9} />
      {SOUNDS.map(([s, at, volume], i) => <Sequence key={i} from={at} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>)}
    </AbsoluteFill>
  );
};
