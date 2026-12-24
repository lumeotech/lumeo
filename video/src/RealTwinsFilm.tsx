import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, TEXT, io } from "./Ad";
import { CoinShadow, pop, Push, Sheen } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-mark-twins-takes.json";

/**
 * Look-alike domains (/twins), from a real take of the page (scripts/record-real-mark-twins.mjs). The name looked up,
 * tilmorwick.com, is made up, and none of its 130 look-alikes was found in DNS, so nobody's domain is on show. The big
 * board in the third shot is drawn here, from rows of the CSV the page saved. 15 s at 30 frames a second, 120 beats a
 * minute.
 * Its look is "departures hall": a tall window wall in cool daylight over a polished floor, a split-flap board of glossy
 * black flaps between brass rails; names and results flip in letter by letter, and every cut is the whole picture
 * turning over like one flap. The glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes as unknown as { "twins-look": Record<string, number>; rows: string[][] };
export const TWINS_FRAMES = 450;
export const TWINS_CUTS = [0, 92, 232, 354];
const TURN = 14;
const TAKE = T["twins-look"], COUNT = T.rows.length, NONE = T.rows.filter((r) => r[3] === "Not found in DNS").length;
if (NONE !== COUNT) throw new Error("The board's headline says none was found in DNS");
const LOOK_FROM = TAKE.text + 6, LOOK_RATE = 1.72;
const BOARD = ["tilrnorwick.com", "ti1morwick.com", "tilmorvvick.com", "tlimorwick.com", "tilmorwick-claim.com", "tilmorwick.net", "timorwick.com"].map((n) => { const r = T.rows.find((x) => x[0] === n); if (!r) throw new Error(n); return r; });

const INK = "#0C1A2B", BRASS = "linear-gradient(180deg,#FFF3CC 0%,#E3B95C 22%,#9A6A1E 58%,#D9A84A 84%,#6E4710 100%)", WARM = "#FFC45E";
const LINE2 = "linear-gradient(100deg,#E2570B,#E0264F 52%,#7A2BD6)";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the hall ---------------- */
const PANE = 274;
/** Tall panes with steel mullions, daylight falling through in hard slanted sheets, and a polished floor. */
const Hall: React.FC<{ f: number; children?: React.ReactNode }> = ({ f, children }) => (
  <AbsoluteFill style={{ background: "#BCD0E2" }}>
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stopColor="#F4FAFF" /><stop offset=".5" stopColor="#CFE1F1" /><stop offset="1" stopColor="#9DB9D2" /></linearGradient>
        <linearGradient id="steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#F2F8FD" /><stop offset=".3" stopColor="#8FA8BF" /><stop offset=".75" stopColor="#5C748C" /><stop offset="1" stopColor="#B9CCDD" /></linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5F7A94" /><stop offset=".12" stopColor="#86A1BA" /><stop offset="1" stopColor="#3D566E" /></linearGradient>
        <clipPath id="fl"><rect y="902" width="1920" height="178" /></clipPath>
      </defs>
      {Array.from({ length: 8 }, (_, i) => { const x = i * PANE - 60; return (
        <g key={i}>
          <rect x={x} y={-10} width={PANE} height={912} fill="url(#sky)" />
          <path d={`M${x + 30} 902L${x + 180} 0H${x + 236}L${x + 86} 902Z`} fill="#fff" opacity=".5" /><path d={`M${x + 104} 902L${x + 254} 0H${x + 266}L${x + 116} 902Z`} fill="#fff" opacity=".42" />
          <rect x={x} y={430} width={PANE} height={9} fill="#7E97AE" /><rect x={x} y={430} width={PANE} height={2} fill="#fff" />
          <rect x={x - 4} y={-10} width={8} height={442} fill="#D3E1EE" /><rect x={x - 11} y={430} width={22} height={472} fill="url(#steel)" />
        </g>); })}
      {/* daylight across the hall */}
      <path d={`M${1240 + f * 0.5} 0L${520 + f * 0.5} 902H${900 + f * 0.5}L${1620 + f * 0.5} 0Z`} fill="#fff" opacity=".26" />
      <rect y="902" width="1920" height="178" fill="url(#floor)" /><rect y="900" width="1920" height="4" fill="#EAF4FC" />
      <g clipPath="url(#fl)">{Array.from({ length: 8 }, (_, i) => { const x = i * PANE - 60; return <path key={i} d={`M${x + 20} 902H${x + PANE - 22}L${x + PANE - 22 + (x - 830) * 0.24} 1080H${x + 20 + (x - 960) * 0.24}Z`} fill="#EAF5FF" opacity=".3" />; })}</g>
    </svg>
    {children}
  </AbsoluteFill>
);
const Rail: React.FC<{ y: number; w: number }> = ({ y, w }) => (
  <div style={{ position: "absolute", left: -26, top: y, width: w + 52, height: 26, borderRadius: 13, background: BRASS, boxShadow: "0 10px 14px rgba(8,18,32,.45), inset 0 1.5px 0 rgba(255,255,255,.8)" }}>
    {[14, w + 24].map((x) => <div key={x} style={{ position: "absolute", left: x, top: 6, width: 14, height: 14, borderRadius: 7, background: "linear-gradient(145deg,#FFF6D8,#8A5B16)", boxShadow: "inset 0 0 0 1px rgba(70,40,0,.6)" }} />)}
  </div>
);
/** The board's case: black lacquer between two brass rails, hung from the ceiling on two rods. */
const Case: React.FC<{ x: number; y: number; w: number; h: number; sheen?: number; rods?: boolean; children: React.ReactNode }> = ({ x, y, w, h, sheen = -1, rods, children }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
    {rods && [0.12, 0.88].map((k) => <div key={k} style={{ position: "absolute", left: w * k - 7, top: -y - 20, width: 14, height: y + 24, background: "linear-gradient(90deg,#8A5B16,#FFE9B4 35%,#C08C34 60%,#5F3D0C)" }} />)}
    <div style={{ position: "absolute", inset: 0, borderRadius: 14, background: "linear-gradient(165deg,#3B4450 0%,#12171E 26%,#05070A 60%,#1A2028 100%)", boxShadow: "inset 0 2px 0 rgba(255,255,255,.6), inset 0 0 0 1px rgba(255,255,255,.12), 0 36px 0 -18px rgba(12,26,43,.35), 0 60px 90px rgba(12,26,43,.5)" }} />
    {children}
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: 14 }}><Sheen p={sheen} strength={0.26} width={14} /></div>
    <Rail y={-15} w={w} /><Rail y={h - 11} w={w} />
  </div>
);

/* ---------------- flaps ---------------- */
type Face = { t: string; c?: string };
const GLYPHS = "abcdefghijklmnopqrstuvwxyz1.-";
/** One split flap: from `a` to `b`, `p` of the way through its turn. */
const Flap: React.FC<{ w: number; h: number; a: Face; b: Face; p: number; size: number; font?: string; seam?: number }> = ({ w, h, a, b, p, size, font = MONO, seam = Math.max(2, h / 56) }) => {
  const half = (face: Face, top: boolean, extra?: React.CSSProperties, dark = 0) => (
    <div style={{ position: "absolute", left: 0, top: top ? 0 : h / 2, width: w, height: h / 2, overflow: "hidden", borderRadius: top ? "6px 6px 1px 1px" : "1px 1px 6px 6px", background: top ? "linear-gradient(180deg,#4A535F 0%,#262C35 12%,#1B2028 100%)" : "linear-gradient(180deg,#12161C 0%,#1E242C 70%,#2B323C 100%)", ...extra }}>
      <div style={{ position: "absolute", left: 0, top: top ? 0 : -h / 2, width: w, height: h, lineHeight: `${h}px`, textAlign: "center", whiteSpace: "nowrap", fontFamily: font, fontWeight: 600, fontSize: size, color: face.c ?? "#F4F1E8" }}>{face.t}</div>
      {dark > 0 && <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${dark})` }} />}
    </div>
  );
  return (
    <div style={{ position: "relative", width: w, height: h, perspective: h * 7, flex: "none", borderRadius: 6, boxShadow: "0 0 0 1.5px #030405, 0 3px 5px rgba(0,0,0,.7)" }}>
      {half(p > 0 ? b : a, true)}{half(p >= 1 ? b : a, false)}
      {p > 0 && p < 0.5 && half(a, true, { transform: `rotateX(${-p * 180}deg)`, transformOrigin: "50% 100%" }, p * 0.8)}
      {p >= 0.5 && p < 1 && half(b, false, { transform: `rotateX(${(1 - p) * 180}deg)`, transformOrigin: "50% 0%" }, (1 - p) * 0.8)}
      <div style={{ position: "absolute", left: 0, right: 0, top: (h - seam) / 2, height: seam, background: "#020304" }} />
    </div>
  );
};
const STEP = 3;
/** A flap that runs through a few letters, as these boards do, and stops on `to` after `n` turns. */
const Runner: React.FC<{ f: number; at: number; n: number; from: Face; to: Face; w: number; h: number; size: number; seed: number }> = ({ f, at, n, from, to, w, h, size, seed }) => {
  const k = Math.floor((f - at) / STEP), face = (i: number): Face => (i < 0 ? from : i >= n - 1 ? to : { t: GLYPHS[(seed * 7 + i * 5) % GLYPHS.length] });
  if (f < at) return <Flap w={w} h={h} a={from} b={from} p={0} size={size} />;
  if (k >= n) return <Flap w={w} h={h} a={to} b={to} p={0} size={size} />;
  return <Flap w={w} h={h} a={face(k - 1)} b={face(k)} p={((f - at) % STEP) / STEP + 0.17} size={size} />;
};
/** The letters of a look-alike that differ from the real name, in warm yellow: only the changed run of letters. */
const changed = (name: string, real = "tilmorwick.com") => {
  let a = 0, b = 0;
  while (a < name.length && name[a] === real[a]) a++;
  while (b < name.length - a && b < real.length - a && name[name.length - 1 - b] === real[real.length - 1 - b]) b++;
  // a missing letter leaves nothing to color
  return (i: number) => name.length >= real.length && i >= a && i < Math.max(name.length - b, a + 1);
};

/* ---------------- type ---------------- */
const Two: React.FC<{ f: number; lines: string[]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.12, marginBottom: -size * 0.06, whiteSpace: "nowrap" }}>
        <div style={{ transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 114}%)` }}>{k === lines.length - 1 ? <span style={{ backgroundImage: LINE2, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", paddingRight: 8 }}>{l}</span> : l}</div>
      </div>
    ))}
  </div>
);

/* ---------------- shots ---------------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 106), W = 104, H = 168, a = "tilmorwick.com", b = "tilrnorwick.com", hot = changed(b);
  const row = (name: string, y: number, live: boolean) => (
    <div style={{ position: "absolute", left: 38, top: y, display: "flex", gap: 6 }}>
      {Array.from({ length: 15 }, (_, i) => live
        ? <Runner key={i} f={f} at={16 + i * 1.6} n={4 + (i % 3)} from={{ t: "" }} to={{ t: b[i] ?? "", c: hot(i) ? WARM : undefined }} w={W} h={H} size={100} seed={i + 3} />
        : <Flap key={i} w={W} h={H} a={{ t: name[i] ?? "" }} b={{ t: name[i] ?? "" }} p={0} size={100} />)}
    </div>
  );
  return (
    <Hall f={f}>
      <Push p={p} to={1.03} at="50% 74%">
        <CoinShadow x={262} y={236} size={176} color="rgba(12,26,43,.5)" /><Coin x={262} y={236} size={176} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.75 + f * 0.014]} />
        <div style={{ position: "absolute", left: 100, top: 484 }}><div style={{ position: "relative" }}><Case x={0} y={0} w={1772 - 52} h={424} sheen={lin(f, 44, 84)}>{row(a, 30, false)}{row(b, 212, true)}</Case></div></div>
      </Push>
      <div style={{ position: "absolute", left: 500, top: 96 }}>
        <div style={{ fontFamily: MONO, fontWeight: 600, fontSize: 24, letterSpacing: "0.07em", textTransform: "uppercase", color: "#33506C", marginBottom: 16 }}>Lumeo · Look-alike domains</div>
        <Two f={f} lines={["One of these is your site.", "The other just looks like it."]} size={102} from={3} />
      </div>
    </Hall>
  );
};
const VW = 1376, VH = (VW * 9) / 16;
const Look: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 154);
  return (
    <Hall f={f + 92}>
      <Push p={io(f, 58, 130)} to={1.04} at="82% 20%">
        <Case x={(1920 - VW - 48) / 2} y={206} w={VW + 48} h={VH + 48} sheen={p} rods>
          <div style={{ position: "absolute", left: 24, top: 24, width: VW, height: VH, overflow: "hidden", borderRadius: 5, background: "#0b0b0d" }}><OffthreadVideo src={staticFile("rec/real/twins-look.mp4")} trimBefore={LOOK_FROM} playbackRate={LOOK_RATE} muted style={{ width: "100%", height: "100%", display: "block" }} /></div>
        </Case>
      </Push>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 178, background: "linear-gradient(180deg,#FFFFFF,#E3EEF8)", boxShadow: "0 3px 0 #8FA8BF, 0 22px 34px rgba(12,26,43,.28)" }} />
      <div style={{ position: "absolute", left: 248, top: 42, display: "flex", gap: 22 }}><Two f={f} lines={["Type your domain,", ""]} size={82} from={3} /><Two f={f} lines={["and see who's close."]} size={82} from={7} /></div>
    </Hall>
  );
};
const CW = 48, CH = 74, GAP = 5;
const Board: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 136), done = 60;
  const wide = (text: string, w: number, at: number, c: string) => { const k = Math.min(1, Math.max(0, (f - at) / 7)); return <Flap w={w} h={CH} a={{ t: "" }} b={{ t: text, c }} p={k} size={26} font={TEXT} seam={0} />; };
  return (
    <Hall f={f + 232}>
      <Push p={p} to={1.025} at="50% 60%">
        <Case x={92} y={296} w={1736} h={660} sheen={lin(f, 70, 112)}>
          {BOARD.map((r, j) => { const hot = changed(r[0]); return (
            <div key={r[0]} style={{ position: "absolute", left: 36, top: 36 + j * (CH + 12), display: "flex", gap: GAP }}>
              {Array.from({ length: 20 }, (_, i) => <Runner key={i} f={f} at={6 + j * 4 + i * 0.9} n={3 + ((i + j) % 4)} from={{ t: "" }} to={{ t: r[0][i] ?? "", c: hot(i) && i < r[0].length ? WARM : undefined }} w={CW} h={CH} size={46} seed={i + j * 5} />)}
              <div style={{ width: 8 }} />{wide(r[2], 336, 24 + j * 5, "#C9D5E1")}{wide(r[3], 262, done - 28 + j * 5, "#F4F1E8")}
            </div>); })}
        </Case>
      </Push>
      <div style={{ position: "absolute", left: 96, top: 38 }}><Two f={f} lines={[`${COUNT} names close to tilmorwick.com.`, "None found in DNS, so far."]} size={92} from={2} /></div>
      <div style={{ position: "absolute", left: 1330, top: 142, width: 500, fontFamily: TEXT, fontWeight: 600, fontSize: 28, lineHeight: 1.35, color: "#223B54", opacity: io(f, 40, 52) }}>Seven of the page's rows, for a name we made up. Not found is not proof a name is free.</div>
    </Hall>
  );
};
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 96), pill = after(f, 24), url = "lumeo.technology/twins";
  return (
    <Hall f={f + 354}>
      <Push p={p} to={1.03} at="50% 60%">
        <CoinShadow x={262} y={246} size={184} color="rgba(12,26,43,.5)" /><Coin x={262} y={246} size={184} turn={[0.2 + Math.sin(f / 24) * 0.05, -0.5 + f * 0.012]} />
        <div style={{ position: "absolute", left: 100, top: 520 }}><div style={{ position: "relative" }}><Case x={0} y={0} w={1720} h={196} sheen={lin(f, 40, 80)}>
          <div style={{ position: "absolute", left: 37, top: 32, display: "flex", gap: 5 }}>{[...url].map((c, i) => <Runner key={i} f={f} at={8 + i * 0.8} n={3 + (i % 4)} from={{ t: "" }} to={{ t: c, c: i > 15 ? WARM : undefined }} w={70} h={132} size={76} seed={i + 2} />)}</div>
        </Case></div></div>
      </Push>
      <div style={{ position: "absolute", left: 500, top: 110 }}><Two f={f} lines={["Know the names", "people mistake for yours."]} size={116} from={2} /></div>
      <div style={{ position: "absolute", left: 104, right: 104, top: 772, display: "flex", gap: 24, opacity: Math.min(1, pill * 2), transform: `translateY(${(1 - pill) * 24}px)` }}>
        {["Your browser asks Cloudflare's public DNS, and Google's if that fails.", "Many look-alikes belong to people with every right to them."].map((t) => <div key={t} style={{ flex: 1, padding: "24px 32px 26px", borderRadius: 16, background: "linear-gradient(170deg,#FFFFFF,#EDF5FC 50%,#CFDFED)", boxShadow: "inset 0 1.5px 0 #fff, 0 0 0 1px rgba(60,90,120,.25), 0 20px 34px rgba(12,26,43,.3)", fontFamily: TEXT, fontWeight: 600, fontSize: 31, lineHeight: 1.32, textWrap: "balance", color: INK }}>{t}</div>)}
      </div>
    </Hall>
  );
};

/**
 * The cut: the whole picture turns over like one flap. The old top half falls towards us over the new one, then the new
 * bottom half lands on the old one. `len` is when this shot starts to leave.
 */
const Turned: React.FC<{ len: number; first?: boolean; last?: boolean; children: React.ReactNode }> = ({ len, first, last, children }) => {
  const f = useCurrentFrame(), into = first ? 1 : lin(f, -1, TURN - 1), out = last ? 0 : lin(f, len - 1, len + TURN - 1);
  const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (1 - k) * (1 - k) * 2);
  const half = (top: boolean, z: number, deg = 0) => (
    <AbsoluteFill key={`${top}${z}`} style={{ zIndex: z, clipPath: top ? "inset(0 0 50% 0)" : "inset(50% 0 0 0)", transform: deg ? `perspective(3400px) rotateX(${deg}deg)` : undefined, transformOrigin: "50% 50%" }}>
      {children}
      {deg !== 0 && <AbsoluteFill style={{ background: `rgba(6,14,24,${(Math.abs(deg) / 90) * 0.5})` }} />}
      {(deg !== 0 || z > 1) && <div style={{ position: "absolute", left: 0, right: 0, top: top ? 536 : 540, height: 4, background: "#0A1420" }} />}
    </AbsoluteFill>
  );
  if (into < 1) { const k = ease(into); return <>{half(true, 1)}{k >= 0.5 && half(false, 4, (1 - k) * 180)}</>; }
  if (out > 0) { const k = ease(out); return <>{half(false, 2)}{k < 0.5 && half(true, 4, -k * 180)}</>; }
  return <AbsoluteFill>{children}</AbsoluteFill>;
};
const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Look key="l" />, <Board key="b" />, <End key="e" />];
export const RealTwinsFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#0A1420", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => {
      const last = i === SHOTS.length - 1, len = (TWINS_CUTS[i + 1] ?? TWINS_FRAMES) - TWINS_CUTS[i];
      return <Sequence key={i} from={TWINS_CUTS[i]} durationInFrames={len + (last ? 0 : TURN - 1)}><Turned len={len} first={!i} last={last}>{shot}</Turned></Sequence>;
    })}
    <Audio src={staticFile("audio/lumeo-real-twins.wav")} />
  </AbsoluteFill>
);
