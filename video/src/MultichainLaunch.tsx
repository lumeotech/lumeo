import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, io, MONO } from "./Ad";
import { CA } from "./Demo";
import { ALL, Grid, INK, PAPER, Type } from "./HolderFilm";
import { Blocks, Burst, Coin, full, LIFT, LOGO, LX, mix, Pic, pow, ROUND, sp, Title, Word } from "./WeekRecap";

/**
 * Multichain launch: paste a token's contract address from Base, BNB Chain or Solana and Lumeo builds its kit from the
 * DEX Screener listing. The field is the live /for/base page (scripts/record-multichain.mjs) with a made-up address, so no
 * other project's brand shows; the posts are Lumeo's own sample kits, exported from the live Studio (record-week-recap.mjs).
 * Chains are named in type only, never with their logos. Same beat as the build recap: 120 BPM, a beat is 30 frames.
 */
export const LAUNCH_FRAMES = 930;
const PASTE = 180, BASE = 390, BNB = 480, SOL = 570, ANY = 660, END = 780;
const CHAIN = { base: "#0052FF", bnb: "#F0B90B", sol: "#9945FF" };
const CREAM = "#FFF8EC";

const post = (id: string): [string, number, number] => id.endsWith("-st") ? [`week-recap/${id}.jpg`, 225, 400] : id.startsWith("cast-") ? [`week-recap/${id}.jpg`, 430, 242] : [`week-recap/${id}.jpg`, 300, 300];
const FAN = ["lime-st", "candy-sq", "cast-signal", "neon-st", "ocean-sq"].map(post);
const ROWS = {
  base: ["ocean-sq", "cast-signal", "lime-st", "mono-sq", "cast-paper", "sunset-st"],
  bnb: ["midnight-sq", "forest-st", "cast-lime", "candy-sq", "neon-st", "paper-sq"],
  sol: ["neon-st", "cast-neon", "lumeo-sq", "signal-st", "cast-forest", "ocean-sq"],
};
const RING = ["lumeo-sq", "lime-st", "cast-signal", "candy-sq", "neon-st", "cast-paper", "ocean-sq", "sunset-st", "cast-lime", "midnight-sq", "forest-st", "cast-neon", "mono-sq", "signal-st"].map(post);

/** Frame 0 is the thumbnail: coin and question are already in place. */
const Hook: React.FC<{ f: number }> = ({ f }) => {
  const go = pow(f, PASTE - 56, PASTE - 22, 3);
  return (
    <AbsoluteFill>
      <Grid />
      <Coin x={mix(430, 960, go)} y={540} r={300 * (1 + go * 0.4)} turn={-0.62 + f / 200 + go * 5} shadow="0 40px 44px rgba(60,35,15,.32)" />
      <div style={{ position: "absolute", left: 830, top: 330, opacity: 1 - io(f, PASTE - 46, PASTE - 26), transformOrigin: "0 50%", transform: `translateX(${go * 300}px) scale(${1 + f * 0.0005})` }}>
        <Type size={136}>Your token lives</Type>
        <Type size={136} sun={ALL}>on another chain?</Type>
      </div>
    </AbsoluteFill>
  );
};

/** The live /for/base page, one picture per typed character (scripts/record-multichain.mjs); then the posts a kit lays out. */
const TYPED = 42, SHOT = { w: 1540, h: 748 };
const Paste: React.FC<{ f: number }> = ({ f }) => {
  const typed = Math.round(TYPED * io(f, 10, 66)), press = sp(f, 80, 12, 200) - sp(f, 88, 14, 160), lift = sp(f, 100, 17, 90), fan = sp(f, 112, 15, 80);
  const ripple = io(f, 80, 104);
  return (
    <AbsoluteFill>
      <Grid dark />
      <div style={{ position: "absolute", left: 960 - SHOT.w / 2, top: 60, width: SHOT.w, height: SHOT.h, transformOrigin: "50% 0", transform: `scale(${mix(1, 0.56, lift) * (1 - press * 0.02) * mix(0.94, 1, sp(f, 0, 16, 110))})` }}>
        <div style={{ ...full, borderRadius: 30, overflow: "hidden", boxShadow: "0 0 0 2px rgba(255,248,236,.12), 0 40px 80px -24px rgba(0,0,0,.9)" }}>
          <Img src={staticFile(`multichain/type-${String(typed).padStart(2, "0")}.jpg`)} style={{ width: "100%", height: "100%", display: "block" }} />
        </div>
        {ripple > 0 && ripple < 1 && <div style={{ position: "absolute", left: 1170 - 160 * ripple, top: 645 - 160 * ripple, width: 320 * ripple, height: 320 * ripple, borderRadius: 999, border: "6px solid #FFF8EC", opacity: 1 - ripple }} />}
      </div>
      {FAN.map(([src, w, h], i) => {
        const k = i - 2, t = sp(f, 112 + Math.abs(k) * 4, 14, 85), x = 960 + k * 330 * fan, y = mix(420, 700 + Math.abs(k) * 26, t);
        return t > 0.01 && <div key={src} style={{ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h, borderRadius: ROUND, overflow: "hidden", boxShadow: LIFT, transform: `rotate(${k * 7 * t}deg) scale(${mix(0.2, 1, t)})`, zIndex: 5 - Math.abs(k) }}><Pic src={src} /></div>;
      })}
      <div style={{ position: "absolute", left: 0, right: 0, top: 990, textAlign: "center", fontFamily: MONO, fontWeight: 600, fontSize: 38, color: "#B9B2A9", opacity: io(f, 150, 168) }}>It finds the listing, then reads the logo and colors.</div>
    </AbsoluteFill>
  );
};

/** One chain per beat-and-a-half: its name, and a row of posts tumbling across. */
const Chain: React.FC<{ f: number; name: string; color: string; ink: string; row: string[]; dir: 1 | -1 }> = ({ f, name, color, ink, row, dir }) => (
  <AbsoluteFill style={{ background: color }}>
    {row.map(post).map(([src, w, h], i) => {
      const t = sp(f, -6 + i * 3, 15, 95), x = 960 + dir * ((i - 2.5) * 330 - f * 2.4) + (1 - t) * dir * 1300, s = 0.8;
      return <div key={src + i} style={{ position: "absolute", left: x - (w * s) / 2, top: 700 - (h * s) / 2, width: w * s, height: h * s, borderRadius: ROUND, overflow: "hidden", boxShadow: "0 28px 50px -16px rgba(0,0,0,.45)", transform: `rotate(${(1 - t) * dir * 50 + (i % 2 ? 5 : -5)}deg)` }}><Pic src={src} /></div>;
    })}
    <Title f={f} at={2} text={name} color={ink} size={250} top={96} />
  </AbsoluteFill>
);

/** Every kit around two lines, then into the coin. */
const Any: React.FC<{ f: number }> = ({ f }) => {
  const fall = pow(f, 68, 112, 2.2), gone = io(f, 62, 76);
  return (
    <AbsoluteFill>
      <Grid />
      {RING.map(([src, w, h], i) => {
        const a = (i / RING.length) * Math.PI * 2 + f / 260 + fall * 3, k = mix(1.9, 1, sp(f, -14 + (i % 7) * 2, 16, 75)) * (1 - fall * 0.98), s = (1 - fall) ** 0.8 * 0.66;
        return s > 0.02 && <div key={src} style={{ position: "absolute", left: 960 + Math.cos(a) * 800 * k - w / 2, top: 540 + Math.sin(a) * 420 * k - h / 2, width: w, height: h, borderRadius: ROUND, overflow: "hidden", boxShadow: "0 24px 50px -14px rgba(60,35,15,.45)", transform: `rotate(${Math.cos(a) * 9 + fall * 220}deg) scale(${s})` }}><Pic src={src} /></div>;
      })}
      <div style={{ ...full, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: 1 - gone, transform: `scale(${1 - gone * 0.4})` }}>
        <Word f={f} at={2} text="One Studio." size={176} color={INK} />
        <Word f={f} at={14} text="Any token." size={176} up />
      </div>
      {f > 62 && <Coin x={960} y={540} r={210 * sp(f, 66, 13, 70)} turn={-0.5 + f / 10} shadow="0 40px 44px rgba(60,35,15,.32)" />}
    </AbsoluteFill>
  );
};

/** Mark and name, then what is true today and where. */
const End: React.FC<{ f: number }> = ({ f }) => {
  const t = sp(f, 10, 17, 70), word = io(f, 22, 50);
  const rise = (at: number): React.CSSProperties => { const u = sp(f, at, 17); return { opacity: Math.min(1, u), transform: `translateY(${(1 - u) * 50}px)` }; };
  const LY = 400;
  return (
    <AbsoluteFill>
      <Grid />
      <Img src={staticFile("series/lumeo-logo.svg")} style={{ position: "absolute", left: LX, top: LY - 160 * LOGO, width: 901 * LOGO, clipPath: `inset(0 ${(1 - word) * 69}% 0 31%)`, transform: `translateX(${(1 - word) * -60}px)` }} />
      <Coin x={mix(960, LX + 152 * LOGO, t)} y={mix(540, LY, t)} r={mix(210, 124, t)} turn={0.6 + (1 - sp(f, 0, 18, 42)) * 4.4 + Math.sin(f / 50) * 0.12} shadow="0 30px 34px rgba(60,35,15,.35)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 590, display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
        <span style={{ ...rise(40), fontFamily: MONO, fontWeight: 600, fontSize: 44, color: INK }}>Base · BNB Chain · Solana. Live now.</span>
        <span style={{ ...rise(50), fontFamily: MONO, fontWeight: 600, fontSize: 54, color: C.cream, background: INK, borderRadius: 999, padding: "20px 48px" }}>lumeo.technology</span>
        <span style={{ ...rise(60), display: "inline-flex", alignItems: "center", gap: 18, padding: "10px 30px 10px 10px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 2px rgba(20,18,17,.12)" }}>
          <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 25, color: INK, background: ALL, padding: "9px 18px", borderRadius: 999 }}>$LUMEO CA</span>
          <span style={{ fontFamily: MONO, fontSize: 32, color: INK }}>{CA}</span>
        </span>
        <span style={{ ...rise(70), fontFamily: MONO, fontWeight: 600, fontSize: 36, color: "#5F5A53" }}>Built on Robinhood Chain.</span>
      </div>
    </AbsoluteFill>
  );
};

type Sound = [file: string, at: number, volume: number];
const SOUNDS: Sound[] = [
  ...Array.from({ length: 12 }, (_, i): Sound => ["key", PASTE + 18 + i * 4, 0.25]), ["lock", PASTE + 74, 0.4], ["flip", PASTE + 112, 0.35], ["flip", PASTE + 120, 0.25],
  ["boom", BASE, 0.3], ["boom", BNB, 0.25], ["boom", SOL, 0.3], ["boom", END, 0.35],
  ...[PASTE, BASE, BNB, SOL, ANY, END].map((at): Sound => ["whoosh", at - 22, 0.28]),
];

export const MultichainLaunch: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      {f < PASTE && <Hook f={f} />}
      {f >= PASTE && f < BASE && <Paste f={f - PASTE} />}
      {f >= BASE && f < BNB && <Chain f={f - BASE} name="Base" color={CHAIN.base} ink={CREAM} row={ROWS.base} dir={1} />}
      {f >= BNB && f < SOL && <Chain f={f - BNB} name="BNB Chain" color={CHAIN.bnb} ink={INK} row={ROWS.bnb} dir={-1} />}
      {f >= SOL && f < ANY && <Chain f={f - SOL} name="Solana" color={CHAIN.sol} ink={CREAM} row={ROWS.sol} dir={1} />}
      {f >= ANY && f < END && <Any f={f - ANY} />}
      {f >= END && <End f={f - END} />}
      <Burst f={f} at={PASTE} color={C.ink} />
      <Burst f={f} at={BASE} color={CHAIN.base} x={960} y={300} />
      <Blocks f={f} at={BNB} color={CHAIN.bnb} />
      <Burst f={f} at={SOL} color={CHAIN.sol} />
      <Blocks f={f} at={ANY} color={PAPER} />
      <Audio src={staticFile("audio/lumeo-multichain-launch.wav")} volume={0.9} />
      {SOUNDS.map(([s, at, volume], i) => <Sequence key={i} from={at} layout="none"><Audio src={staticFile(`v2/sfx/${s}.wav`)} volume={volume} /></Sequence>)}
    </AbsoluteFill>
  );
};
