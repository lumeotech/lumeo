import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, Layer, pop, Push, Sheen } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-mark-twins-takes.json";

/**
 * Invisible mark (/mark), from real takes of the page (scripts/record-real-mark-twins.mjs) with a made-up brand, Sollin:
 * an S that is one ring cut in half and slid apart. The handle goes into the poster, the page tests its copies (the wait
 * is cut out), the page's own picture of the change comes up, and a copy at 75% size and JPEG 75 is read back. 15 s at 30
 * frames a second, 96 beats a minute.
 * Its look is "darkroom": a glossy tiled wall under one deep red safelight, prints drying on a line, each recording a
 * sheet of glossy paper lying in an enamel tray of developer; the change develops across the print; every cut is a
 * print being lifted out. The glossy coin is the only 3D. No CA, prices or charts.
 */
type Marks = Record<string, number>;
const T = takes as unknown as { "mark-write": Marks & { result: string }; "mark-read": Marks };
export const MARK_FRAMES = 450;
export const MARK_CUTS = [0, 90, 208, 292, 370];
const LIFT = 14;
// the write take: typing up to the press, then from just before the result
export const WRITE_A = { from: T["mark-write"].text + 8, rate: 1.3, len: 52 }, WRITE_B = { from: T["mark-write"].done - 3, rate: 1.05 };
export const READ_FROM = T["mark-read"].tab + 4, READ_RATE = 0.85;
export const FOUND = Math.round((T["mark-read"].found - READ_FROM) / READ_RATE) + 8;
const num = (re: RegExp) => re.exec(T["mark-write"].result)?.[1] ?? "";
const MOVED = num(/(\d+)% of the pixels/), MOST = num(/at most (\d+) steps/), TESTS = num(/through (\d+) tests/), PSNR = num(/PSNR ([\d.]+)/);

const PAPER = "#FFF3EE", HOT = "#FF5A3C", MUTED = "rgba(255,226,218,.78)";
const LINE2 = "linear-gradient(100deg, #FFD9A8, #FF8A5C 46%, #FF4B6A)";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));
const rec = (n: string) => staticFile(`rec/real/${n}`);

/* ---------------- the room ---------------- */
const TILE = 132;
/** The tiled wall: each tile bevelled and glossy, lit from the lamp at `lamp`, with the lamp's hard-edged beam. */
const Room: React.FC<{ f: number; lamp?: number; children?: React.ReactNode }> = ({ f, lamp = 1420, children }) => (
  <AbsoluteFill style={{ background: "#3A0504" }}>
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 78% 96% at ${lamp}px 4%, #C2210F 0%, #7A0D08 40%, #2C0303 78%, #140101 100%)` }} />
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".17" /><stop offset=".34" stopColor="#fff" stopOpacity=".03" /><stop offset=".341" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".26" /></linearGradient>
        <pattern id="tiles" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
          <rect width={TILE} height={TILE} fill="#1B0202" opacity=".62" /><rect x="3" y="3" width={TILE - 6} height={TILE - 6} rx="5" fill="#8E140C" opacity=".42" /><rect x="3" y="3" width={TILE - 6} height={TILE - 6} rx="5" fill="url(#tile)" />
          <path d={`M8 5H${TILE - 8}`} stroke="#FFB9A4" strokeOpacity=".3" strokeWidth="1.6" />
        </pattern>
      </defs>
      <rect width={1920} height={1080} fill="url(#tiles)" opacity=".85" />
      {/* the beam: two hard-edged wedges from the lamp */}
      <path d={`M${lamp - 90} 40L${lamp - 900 + f * 0.5} 1080H${lamp + 700 + f * 0.5}L${lamp + 90} 40Z`} fill="#FF4A2A" opacity=".10" /><path d={`M${lamp - 60} 40L${lamp - 420 + f * 0.5} 1080H${lamp + 260 + f * 0.5}L${lamp + 60} 40Z`} fill="#FF7A54" opacity=".09" />
    </svg>
    <AbsoluteFill style={{ background: "radial-gradient(ellipse 95% 95% at 55% 42%, transparent 52%, rgba(8,0,0,.62) 100%)" }} />
    {children}
  </AbsoluteFill>
);
/** The safelight: a dark glossy housing with a lit red glass. */
const Lamp: React.FC<{ x: number }> = ({ x }) => (
  <div style={{ position: "absolute", left: x - 130, top: -26, width: 260, height: 82, borderRadius: "0 0 26px 26px", background: "linear-gradient(180deg,#0E0404,#2A0C0A 60%,#120303)", boxShadow: "inset 0 -2px 0 rgba(255,150,120,.4), 0 18px 34px rgba(0,0,0,.5)" }}>
    <div style={{ position: "absolute", left: 24, right: 24, bottom: 9, height: 30, borderRadius: 9, background: "linear-gradient(180deg,#FFB08E 0 34%,#FF4A24 35% 100%)", boxShadow: "0 0 0 2px #2A0503, 0 0 46px 6px rgba(255,70,34,.75)" }} />
  </div>
);
/** The drying line, with its sag. */
const Wire: React.FC<{ y: number }> = ({ y }) => (
  <svg width={1920} height={260} style={{ position: "absolute", left: 0, top: y - 20 }}><path d="M-10 10Q960 74 1930 10" fill="none" stroke="#120202" strokeWidth="7" /><path d="M-10 8Q960 72 1930 8" fill="none" stroke="#FFAF96" strokeOpacity=".75" strokeWidth="2" /></svg>
);
/** A glossy print: a white paper edge, the picture, a hard shadow, and a band of light that slides over it. */
const Print: React.FC<{ w: number; h: number; pad?: number; sheen?: number; children: React.ReactNode }> = ({ w, h, pad = 20, sheen = -1, children }) => (
  <div style={{ position: "relative", width: w + pad * 2, height: h + pad * 2, borderRadius: 4, background: `linear-gradient(150deg,#FFFFFF,${PAPER} 45%,#EFC9BE)`, boxShadow: "inset 0 1.5px 0 #fff, 26px 34px 0 -10px rgba(20,0,0,.42), 40px 60px 70px rgba(0,0,0,.5)" }}>
    <div style={{ position: "absolute", left: pad, top: pad, width: w, height: h, overflow: "hidden", background: "#0b0b0d" }}>{children}</div>
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: 4 }}><Sheen p={sheen} strength={0.3} width={16} /></div>
  </div>
);
const Clip: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <div style={{ position: "absolute", left: x - 13, top: y, width: 26, height: 62, borderRadius: 6, background: "linear-gradient(90deg,#7C2A1C,#F0A58E 30%,#C2553F 60%,#5C150C)", boxShadow: "4px 8px 0 rgba(0,0,0,.35), inset 0 1.5px 0 rgba(255,255,255,.6)" }}><div style={{ position: "absolute", left: 0, right: 0, top: 26, height: 5, background: "linear-gradient(180deg,#2A0705,#FFD0C0)" }} /></div>
);
/** A print hung from the line by two clips. */
const Hung: React.FC<{ x: number; y: number; w: number; r: number; f: number; src: string; sheen?: number }> = ({ x, y, w, r, f, src, sheen }) => (
  <div style={{ position: "absolute", left: x, top: y, transform: `rotate(${r + Math.sin(f / 24 + x) * 0.45}deg)`, transformOrigin: "50% 0" }}>
    <Print w={w} h={(w * 9) / 16} pad={18} sheen={sheen}><Img src={rec(src)} style={{ width: "100%", height: "100%", display: "block" }} /></Print>
    <Clip x={70} y={-34} /><Clip x={w - 34} y={-34} />
  </div>
);
/** An enamel tray of developer with a print in it: a thick lit rim, the bath's dark gloss, and ripples of hard light. */
const RIM = 30, BATH = 26;
const Tray: React.FC<{ w: number; h: number; f: number; sheen?: number; children: React.ReactNode }> = ({ w, h, f, sheen, children }) => {
  const pad = 14, iw = w + pad * 2 + BATH * 2, ih = h + pad * 2 + BATH * 2;
  return (
    <div style={{ position: "relative", width: iw + RIM * 2, height: ih + RIM * 2, borderRadius: 40, background: "linear-gradient(155deg,#FFD9CC 0%,#E98A74 22%,#A5301F 60%,#5B0F09 100%)", boxShadow: "inset 0 3px 0 rgba(255,255,255,.85), inset 0 -3px 0 rgba(40,0,0,.6), 34px 44px 0 -12px rgba(14,0,0,.45), 60px 90px 90px rgba(0,0,0,.55)" }}>
      <div style={{ position: "absolute", left: RIM, top: RIM, width: iw, height: ih, borderRadius: 20, overflow: "hidden", background: "linear-gradient(160deg,#5C0C07,#260302 60%,#3D0704)", boxShadow: "inset 0 14px 26px rgba(0,0,0,.65), inset 0 0 0 2px rgba(40,0,0,.7)" }}>
        <div style={{ position: "absolute", left: BATH, top: BATH }}><Print w={w} h={h} pad={pad} sheen={sheen}>{children}</Print></div>
        <svg width={iw} height={ih} style={{ position: "absolute", inset: 0 }}>
          {[0, 1, 2, 3].map((k) => { const y = [10, ih - 15, 17, ih - 8][k], a = 4, o = f * (k % 2 ? -1.6 : 1.9) + k * 90; return <path key={k} d={Array.from({ length: 40 }, (_, i) => `${i ? "L" : "M"}${(i * iw) / 39} ${y + Math.sin((i * 46 + o) / 58) * a}`).join("")} fill="none" stroke="#FFC4B0" strokeOpacity={k < 2 ? 0.85 : 0.35} strokeWidth={k < 2 ? 2.5 : 1.5} />; })}
        </svg>
      </div>
    </div>
  );
};

/* ---------------- type ---------------- */
const Two: React.FC<{ f: number; lines: string[]; size: number; from?: number; hot?: number }> = ({ f, lines, size, from = 0, hot = lines.length - 1 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: PAPER }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.1, marginBottom: -size * 0.04, whiteSpace: "nowrap" }}>
        <div style={{ transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 112}%)`, textShadow: k >= hot ? undefined : "0 6px 20px rgba(30,0,0,.55)" }}>
          {k >= hot ? <span style={{ backgroundImage: LINE2, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 6px 14px rgba(30,0,0,.6))" }}>{l}</span> : l}
        </div>
      </div>
    ))}
  </div>
);
const Kick: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 21, letterSpacing: "0.07em", textTransform: "uppercase", color: "#FFC1A8", marginBottom: 14 }}>{children}</div>;
/** A small slip of glossy black card with a figure on it. */
const Slip: React.FC<{ on: number; big: string; small: string }> = ({ on, big, small }) => (
  <div style={{ opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 40}px)`, borderRadius: 18, padding: "18px 21px 20px", marginTop: 20, background: "linear-gradient(165deg,#3A0F0B 0%,#1A0403 48%,#0E0202 100%)", boxShadow: "inset 0 1.5px 0 rgba(255,190,170,.5), inset 0 0 0 1px rgba(255,150,120,.16), 18px 24px 0 -8px rgba(14,0,0,.45)" }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 58, letterSpacing: "-0.04em", lineHeight: 1.05, color: HOT }}>{big}</div>
    <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 25, lineHeight: 1.3, color: MUTED }}>{small}</div>
  </div>
);
const Take: React.FC<{ name: string; from: number; rate: number }> = ({ name, from, rate }) => <OffthreadVideo src={rec(`${name}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;

/* ---------------- shots ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 104);
  return (
    <Room f={f} lamp={960}>
      <Lamp x={960} />
      <Push p={p} to={1.05} at="60% 30%">
        <Wire y={86} />
        <Layer p={p} depth={1}><Hung x={650} y={128} w={530} r={-1.6} f={f} src="sollin-marked.png" sheen={lin(f, 12, 60)} /><Hung x={1268} y={120} w={530} r={1.4} f={f + 30} src="sollin-marked.png" sheen={lin(f, 26, 74)} /></Layer>
        <CoinShadow x={330} y={330} size={220} color="rgba(10,0,0,.7)" />
        <Coin x={330} y={330} size={220} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.75 + f * 0.014]} warm="#FFC9B0" />
      </Push>
      <div style={{ position: "absolute", left: 104, top: 668 }}><Kick>Lumeo · Invisible mark</Kick><Two f={f} lines={["Somebody reposts your picture.", "Your name doesn't come with it."]} size={106} from={3} /></div>
    </Room>
  );
};
const VW = 1140, VH = (VW * 9) / 16;
const Write: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 132), s = after(f, 0, 130, 17);
  return (
    <Room f={f + 90} lamp={1280}>
      <Lamp x={1280} />
      <Push p={p} to={1.035} at="66% 55%">
        <Layer p={p} depth={1}><div style={{ position: "absolute", left: 574, top: 148 + (1 - s) * 60 }}>
          <Tray w={VW} h={VH} f={f} sheen={lin(f, 6, 40)}>
            <Sequence durationInFrames={WRITE_A.len} layout="none"><Take name="mark-write" from={WRITE_A.from} rate={WRITE_A.rate} /></Sequence>
            <Sequence from={WRITE_A.len} layout="none"><Take name="mark-write" from={WRITE_B.from} rate={WRITE_B.rate} /></Sequence>
          </Tray>
        </div></Layer>
      </Push>
      <div style={{ position: "absolute", left: 84, top: 186, width: 480 }}>
        <Kick>1 · Before you post</Kick>
        <Two f={f} lines={["Hide your", "handle in", "the picture."]} size={80} from={3} />
        <div style={{ width: 424, marginTop: 24 }}><Slip on={after(f, WRITE_A.len + 14)} big={`${TESTS} of ${TESTS} copies`} small="read back: the page squeezed and shrunk this picture to test it." /></div>
      </div>
    </Room>
  );
};
const DW = 1150, DH = (DW * 9) / 16;
const Develop: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 98), k = io(f, 12, 44), x = k * DW;
  // the front of the developer: a wavy crisp edge
  const edge = (y: number) => x + Math.sin(y / 46 + f / 5) * 9 * (k > 0 && k < 1 ? 1 : 0);
  const pts = Array.from({ length: 24 }, (_, i) => [edge((i * DH) / 23), (i * DH) / 23] as const);
  return (
    <Room f={f + 208} lamp={700}>
      <Lamp x={700} />
      <Push p={p} to={1.045} at="34% 52%">
        <Layer p={p} depth={1} dx={30}><div style={{ position: "absolute", left: 60, top: 146 }}>
          <Tray w={DW} h={DH} f={f} sheen={lin(f, 46, 82)}>
            <Img src={rec("sollin-marked.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
            <Img src={rec("sollin-change.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", clipPath: `polygon(0 0, ${pts.map(([a, b]) => `${a}px ${b}px`).join(", ")}, 0 ${DH}px)` }} />
            {k > 0 && k < 1 && <svg width={DW} height={DH} style={{ position: "absolute", inset: 0 }}><path d={`M${pts.map(([a, b]) => `${a} ${b}`).join("L")}`} fill="none" stroke="#FFE7DC" strokeWidth={5} /><path d={`M${pts.map(([a, b]) => `${a + 12} ${b}`).join("L")}`} fill="none" stroke="#FF5A3C" strokeWidth={2.5} /></svg>}
          </Tray>
        </div></Layer>
      </Push>
      <div style={{ position: "absolute", left: 1462, top: 186 }}>
        <Kick>What changed</Kick>
        <Two f={f} lines={["Here it is,", "40 times", "as strong."]} size={80} from={3} />
        <div style={{ width: 376, marginTop: 22 }}><Slip on={after(f, 22)} big={`${MOST} of 255`} small={`steps, the most any pixel moved. ${PSNR} dB PSNR.`} /></div>
      </div>
    </Room>
  );
};
const Read: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 92), s = after(f, 0, 130, 17);
  return (
    <Room f={f + 292} lamp={1280}>
      <Lamp x={1280} />
      <Push p={p} to={1.05} at="82% 62%">
        <Layer p={p} depth={1}><div style={{ position: "absolute", left: 574, top: 148 + (1 - s) * 60 }}><Tray w={VW} h={VH} f={f} sheen={lin(f, 30, 66)}><Take name="mark-read" from={READ_FROM} rate={READ_RATE} /></Tray></div></Layer>
      </Push>
      <div style={{ position: "absolute", left: 84, top: 186, width: 480 }}>
        <Kick>2 · When a copy turns up</Kick>
        <Two f={f} lines={["Drop it in.", "Read the", "mark."]} size={80} from={3} />
        <div style={{ width: 424, marginTop: 24 }}><Slip on={after(f, 12)} big="75% size" small="and saved again as JPEG at 75. The mark still reads." /></div>
      </div>
    </Room>
  );
};
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 80), pill = after(f, 14);
  return (
    <Room f={f + 370} lamp={1180}>
      <Lamp x={1180} />
      <Push p={p} to={1.03} at="70% 30%">
        <Wire y={86} />
        <Layer p={p} depth={1}><Hung x={900} y={124} w={440} r={-1.4} f={f} src="sollin-marked.png" sheen={lin(f, 6, 44)} /><Hung x={1420} y={122} w={440} r={1.6} f={f + 20} src="sollin-change.png" sheen={lin(f, 16, 54)} /></Layer>
        <CoinShadow x={330} y={290} size={180} color="rgba(10,0,0,.7)" />
        <Coin x={330} y={290} size={180} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} warm="#FFC9B0" />
      </Push>
      <div style={{ position: "absolute", left: 100, top: 520 }}><Two f={f} lines={["Mark it before you post it.", "Read it when it comes back."]} size={112} from={2} /></div>
      <div style={{ position: "absolute", left: 104, top: 824, display: "flex", alignItems: "center", gap: 40, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px)` }}>
        <div style={{ background: `linear-gradient(172deg,#FFFFFF,${PAPER} 50%,#F2C9BC)`, boxShadow: "inset 0 1.5px 0 #fff, 18px 24px 0 -6px rgba(14,0,0,.45)", color: "#2A0504", fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", padding: "18px 42px 24px", borderRadius: 999 }}>lumeo.technology/mark</div>
        <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 29, lineHeight: 1.35, color: "#FFE2DA" }}>Not proof of who made it: anyone can type any handle.<br />It runs in your browser.</div>
      </div>
    </Room>
  );
};

/** The cut: the shot becomes a print, gets its white edge, and is lifted up out of the way of the next one. */
const Lifted: React.FC<{ len: number; last?: boolean; children: React.ReactNode }> = ({ len, last, children }) => {
  const f = useCurrentFrame(), t = last ? 0 : lin(f, len, len + LIFT), edge = Math.min(1, t * 4), k = t * t * (2.2 - 1.2 * t);
  return (
    <AbsoluteFill style={t ? { transform: `translateY(${-1240 * k}px) rotate(${-5 * k}deg) scale(${1 - 0.05 * edge})`, transformOrigin: "20% 0", boxShadow: `0 0 0 ${26 * edge}px ${PAPER}, 0 60px 90px 20px rgba(0,0,0,.6)` } : undefined}>
      {children}
      {t > 0 && <Sheen p={0.2 + t * 0.8} strength={0.34} width={22} />}
    </AbsoluteFill>
  );
};
const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Write key="w" />, <Develop key="d" />, <Read key="r" />, <End key="e" />];
export const RealMarkFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#140101", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const last = i === SHOTS.length - 1, len = (MARK_CUTS[i + 1] ?? MARK_FRAMES) - MARK_CUTS[i];
      return <Sequence key={i} from={MARK_CUTS[i]} durationInFrames={len + (last ? 0 : LIFT)} style={{ zIndex: SHOTS.length - i }}><Lifted len={len} last={last}>{shot}</Lifted></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-mark.wav")} />
  </AbsoluteFill>
);
