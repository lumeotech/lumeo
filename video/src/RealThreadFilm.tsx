import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, TEXT, io } from "./Ad";
import { CoinShadow, pop, Push, Sheen } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-thread-takes.json";

/**
 * String art (/thread), from real takes of the page (scripts/record-real-maze-thread.mjs) with a made-up kit, Halden: a
 * disc with a slot cut from the top and one from the bottom, which leaves an H. The winding, the winding mode, the six
 * template pages and the finished picture are all the page's own. 15 s at 30 frames a second.
 * Its look is "white plaster studio": smooth white plaster in hard morning sun, polished nails throwing long crisp
 * shadows, and one ultramarine thread pulled tight between them; every cut is that thread swept across the frame. The
 * glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes as unknown as { "thread-wind": Record<string, number>; "thread-real": Record<string, number>; panel: string };
export const THREAD_FRAMES = 450;
export const THREAD_CUTS = [0, 92, 226, 354];
const WIND = T["thread-wind"], REAL = T["thread-real"];
export const WIND_AT = WIND.begin - 2, WIND_RATE = (WIND.done - WIND.begin) / 84, REAL_AT = REAL.tap0 - 8, REAL_RATE = 1.15;
const said = { lines: /([\d,]+) lines/.exec(T.panel)![1], meters: /([\d,]+) m of thread/.exec(T.panel)![1], like: /(\d+)% like/.exec(T.panel)![1] };
const INK = "#1B1814", BLUE = "#2036E0", SHADE = "rgba(74,60,42,.3)", MUTED = "#6B6256";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));
type P = readonly [number, number];

/* ---------------- the wall, its nails and the thread ---------------- */
/** Smooth plaster under low sun: two window panes with sharp edges and the bar between them, crossing slowly. */
const Wall: React.FC<{ f: number; children?: React.ReactNode }> = ({ f, children }) => {
  const d = f * 0.9, pane = (x: number, w: number, y0: number, y1: number) => `polygon(${x + d + y0 * 0.62}px ${y0}px, ${x + w + d + y0 * 0.62}px ${y0}px, ${x + w + d + y1 * 0.62}px ${y1}px, ${x + d + y1 * 0.62}px ${y1}px)`;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(140deg, #DCD5C8 0%, #D2CABC 55%, #C6BDAD 100%)" }}>
      {[[-760, 560], [-150, 560], [460, 560], [1300, 420]].flatMap(([x, w], i) => [[-20, 470], [510, 1120]].map(([a, b], k) => <div key={`${i}${k}`} style={{ position: "absolute", inset: 0, background: i === 3 ? "#E9E3D8" : "linear-gradient(120deg, #FBF8F2, #F3EEE4)", clipPath: pane(x, w, a, b) }} />))}
      {children}
    </AbsoluteFill>
  );
};
/** Nails (polished heads, long hard shadows) and one thread over them, drawn as far as `p`. */
const Nails: React.FC<{ id: string; nails: P[]; way: P[]; p: number; size?: number; thread?: number }> = ({ id, nails, way, p, size = 13, thread = 8 }) => {
  const n = Math.max(0, way.length - 1) * p, laid = way.slice(0, Math.floor(n) + 1), a = way[Math.floor(n)], b = way[Math.min(way.length - 1, Math.floor(n) + 1)], k = n % 1;
  if (a && b && k > 0) laid.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  const d = laid.length > 1 ? `M${laid.map((q) => q.join(" ")).join("L")}` : "";
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <defs><radialGradient id={id} cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset=".32" stopColor="#E6E8EC" /><stop offset=".72" stopColor="#878D97" /><stop offset="1" stopColor="#3C4049" /></radialGradient></defs>
      {nails.map(([x, y], i) => <path key={i} d={`M${x - size * 0.5} ${y + size * 0.3}L${x + size * 4.6} ${y + size * 6}L${x + size * 5.3} ${y + size * 5.5}L${x + size * 0.5} ${y - size * 0.3}Z`} fill={SHADE} />)}
      {d && <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={d} transform={`translate(${thread * 1.6} ${thread * 2.1})`} stroke="rgba(74,60,42,.22)" strokeWidth={thread} />
        <path d={d} stroke="#15249E" strokeWidth={thread} />
        <path d={d} transform={`translate(${-thread * 0.08} ${-thread * 0.1})`} stroke="#2B43F2" strokeWidth={thread * 0.7} />
        <path d={d} transform={`translate(${-thread * 0.14} ${-thread * 0.2})`} stroke="rgba(178,190,255,.95)" strokeWidth={thread * 0.22} strokeDasharray={`${thread * 1.3} ${thread * 0.9}`} strokeLinecap="butt" />
      </g>}
      {nails.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r={size} fill={`url(#${id})`} /><circle cx={x} cy={y} r={size} fill="none" stroke="rgba(30,28,26,.35)" strokeWidth={1} /></g>)}
    </svg>
  );
};

/* ---------------- type and boards ---------------- */
const Two: React.FC<{ f: number; lines: string[]; size: number; from?: number }> = ({ f, lines, size, from = 0 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: "-0.05em", color: INK }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.14, marginBottom: -size * 0.06, whiteSpace: "nowrap" }}>
        <div style={{ transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 115}%)`, color: k === lines.length - 1 ? BLUE : INK }}>{l}</div>
      </div>
    ))}
  </div>
);
/** A board standing off the wall: a white edge, and the one hard shadow the sun gives it. */
const Board: React.FC<{ w: number; h: number; edge?: number; sheen?: number; children: React.ReactNode }> = ({ w, h, edge = 12, sheen = -1, children }) => {
  const W = w + edge * 2, H = h + edge * 2, D = 54;
  return (
    <div style={{ position: "relative", width: W, height: H }}>
      <svg width={W + D} height={H + D * 1.3} style={{ position: "absolute", inset: 0, overflow: "visible" }}><path d={`M${W} 0L${W + D} ${D * 1.3}V${H + D * 1.3}H${D}L0 ${H}Z`} fill={SHADE} /></svg>
      <div style={{ position: "absolute", inset: 0, borderRadius: 6, background: "linear-gradient(160deg, #fff, #ECE7DC)", boxShadow: "inset 0 2px 0 #fff, 0 0 0 1px rgba(80,66,46,.2)" }}>
        <div style={{ position: "absolute", inset: edge, overflow: "hidden", borderRadius: 3 }}>{children}{sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.2} width={14} />}</div>
      </div>
    </div>
  );
};

/* ---------------- 1. the problem: a coin in a ring of nails, the thread closing round it ---------------- */
const RING: P[] = Array.from({ length: 41 }, (_, k) => { const a = (k / 41) * Math.PI * 2 - Math.PI / 2; return [1428 + Math.cos(a) * 456, 530 + Math.sin(a) * 456] as const; });
const ROUND: P[] = Array.from({ length: 42 }, (_, i) => RING[(i * 14 + 27) % 41]);
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 108);
  return (
    <Push p={p} to={1.045} at="60% 50%">
      <Wall f={f}>
        <Nails id="n1" nails={RING} way={ROUND} p={0.12 + 0.88 * lin(f, 0, 86)} />
        <CoinShadow x={1450} y={545} size={142} color="rgba(74,60,42,.55)" />
        <Coin x={1428} y={530} size={142} turn={[0.18 + Math.sin(f / 26) * 0.05, -0.7 + f * 0.013]} warm="#FFF6E6" />
        <div style={{ position: "absolute", left: 96, top: 356 }}><Two f={f} lines={["Nobody hangs", "a logo file."]} size={124} from={2} /></div>
      </Wall>
    </Push>
  );
};

/* ---------------- 2. wound on the page ---------------- */
const VW = 1270, VH = (VW * 9) / 16, N2: P[] = [[70, 214], [1862, 196], [1862, 1030], [1402, 1046]];
const FACTS = [[said.lines, "straight lines"], [`${said.meters} m`, "of thread on a 40 cm board"], [`${said.like}%`, "like the logo from across a room"]] as const;
const Wind: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 146), s = after(f, 0, 130, 17);
  return (
    <Push p={p} to={1.03} at="10% 70%">
      <Wall f={f + 92}>
        <div style={{ position: "absolute", left: 80, top: 58 }}><Two f={f} lines={["So wind it in thread."]} size={118} from={6} /></div>
        <Nails id="n2" nails={N2} way={N2} p={io(f, 4, 70)} size={15} thread={9} />
        <div style={{ position: "absolute", left: 80, top: 276 + (1 - s) * 90 }}>
          <Board w={VW} h={VH} sheen={lin(f, 92, 124)}><OffthreadVideo src={staticFile("rec/real/thread-wind.mp4")} trimBefore={WIND_AT} playbackRate={WIND_RATE} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /></Board>
        </div>
        <div style={{ position: "absolute", left: 1450, top: 282, width: 400 }}>
          {FACTS.map(([n, note], i) => { const on = after(f, 22 + i * 18, 180, 15); return (
            <div key={note} style={{ marginBottom: 40, opacity: Math.min(1, on * 2), transform: `translateX(${(1 - on) * 50}px)` }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 118, lineHeight: 0.95, letterSpacing: "-0.05em", color: i === 2 ? BLUE : INK }}>{n}</div>
              <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 27, lineHeight: 1.25, color: MUTED, marginTop: 8, maxWidth: 262 }}>{note}</div>
            </div>); })}
        </div>
      </Wall>
    </Push>
  );
};

/* ---------------- 3. for real: the template taped together, and one nail at a time ---------------- */
// six A4 pages of 210 x 297 mm, 10 mm margins, 12 mm overlap: the ring at real size, as the PDF tiles it
const MM = 2.05, TAPED = 400 * MM, N3: P[] = [[60, 212], [1868, 190]];
const Real: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 140), s = after(f, 8, 120, 16), RW = 1010, RH = (RW * 9) / 16;
  return (
    <Push p={p} to={1.03} at="90% 70%">
      <Wall f={f + 226}>
        <div style={{ position: "absolute", left: 80, top: 58 }}><Two f={f} lines={["Then nail it up for real."]} size={118} from={6} /></div>
        <Nails id="n3" nails={N3} way={N3} p={io(f, 4, 40)} size={15} thread={9} />
        <div style={{ position: "absolute", left: 60, top: 236, width: TAPED, height: TAPED, transform: "rotate(-2deg)" }}>
          {Array.from({ length: 6 }, (_, i) => { const on = after(f, 2 + i * 4, 200, 17), c = i % 3, r = Math.floor(i / 3); return on > 0 && (
            <div key={i} style={{ position: "absolute", left: c * 178 * MM, top: r * 265 * MM + (1 - on) * -90, width: Math.min(190, 400 - c * 178) * MM, height: Math.min(277, 400 - r * 265) * MM, overflow: "hidden", opacity: Math.min(1, on * 2), background: "#fff", boxShadow: "14px 18px 0 -2px rgba(74,60,42,.2), 0 0 0 1px rgba(80,66,46,.16)" }}>
              <Img src={staticFile(`rec/real/thread-page-${i + 1}.png`)} style={{ position: "absolute", left: -10 * MM, top: -10 * MM, width: 210 * MM }} />
            </div>); })}
        </div>
        <div style={{ position: "absolute", left: 826 + (1 - s) * 260, top: 330, opacity: Math.min(1, s * 2) }}>
          <Board w={RW} h={RH} sheen={lin(f, 24, 56)}><OffthreadVideo src={staticFile("rec/real/thread-real.mp4")} trimBefore={REAL_AT} playbackRate={REAL_RATE} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /></Board>
        </div>
        <div style={{ position: "absolute", left: 936, top: 978, fontFamily: TEXT, fontWeight: 600, fontSize: 29, color: INK, opacity: io(f, 26, 38) }}>Template at full size, then one nail at a time.</div>
      </Wall>
    </Push>
  );
};

/* ---------------- 4. the end card ---------------- */
// the saved picture is 2000 square with the board from 100, 86 to 1900, 1886
const BW = 930, K = BW / 1800, N4: P[] = [[-20, 806], [820, 890], [92, 1000], [858, 1012]];
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 100), s = after(f, 1, 130, 17), pill = after(f, 18);
  return (
    <Push p={p} to={1.03} at="80% 50%">
      <Wall f={f + 354}>
        <Nails id="n4" nails={N4.slice(1)} way={N4} p={io(f, 4, 60)} size={15} thread={9} />
        <div style={{ position: "absolute", left: 920, top: 50 + (1 - s) * 120 }}><Board w={BW} h={BW} edge={0} sheen={lin(f, 24, 60)}><Img src={staticFile("rec/real/thread-picture.png")} style={{ position: "absolute", left: -100 * K, top: -86 * K, width: 2000 * K, height: 2000 * K }} /></Board></div>
        <div style={{ position: "absolute", left: 90, top: 150 }}><Two f={f} lines={["This one", "you can hang."]} size={126} from={5} /></div>
        <div style={{ position: "absolute", left: 90, top: 468, opacity: Math.min(1, pill * 2), transform: `scale(${0.92 + 0.08 * pill})`, transformOrigin: "left center", background: "linear-gradient(172deg, #4C62FF 0%, #2036E0 45%, #1526AE 100%)", borderRadius: 999, padding: "24px 46px 28px", fontFamily: DISPLAY, fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", color: "#fff", boxShadow: "inset 0 2px 0 rgba(255,255,255,.55), inset 0 -3px 0 rgba(0,0,40,.35), 22px 29px 0 -5px rgba(74,60,42,.3)" }}>lumeo.technology/thread</div>
        <div style={{ position: "absolute", left: 94, top: 632, fontFamily: TEXT, fontWeight: 600, fontSize: 31, color: MUTED, opacity: io(f, 26, 38) }}>Boards of 30, 40 or 60 cm, template included.</div>
        <div style={{ position: "absolute", left: 660 - 62 + 22, top: 222 - 62 + 29, width: 124, height: 124, borderRadius: 99, background: SHADE }} />
        <Coin x={660} y={222} size={62} turn={[0.2, -0.5 + f * 0.012]} warm="#FFF6E6" />
      </Wall>
    </Push>
  );
};

/* ---------------- the cut: the thread, held at a nail below the frame, sweeps across with the next shot behind it ---------------- */
export const SWEEP = 15;
const PIVOT: P = [960, 1300], FAR = 2300;
const Sweep: React.FC<{ children: React.ReactNode; first?: boolean }> = ({ children, first }) => {
  const f = useCurrentFrame(), t = first ? 1 : lin(f, 0, SWEEP), k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, turn = (x: number) => Math.PI + Math.PI * x;
  const at = (a: number): P => [PIVOT[0] + Math.cos(a) * FAR, PIVOT[1] + Math.sin(a) * FAR], now = turn(k);
  const edge = Array.from({ length: 13 }, (_, i) => at(turn((k * i) / 12)));
  return (
    <>
      <AbsoluteFill style={{ clipPath: k >= 1 ? undefined : `polygon(${[PIVOT, ...edge].map(([x, y]) => `${x}px ${y}px`).join(", ")})` }}>{children}</AbsoluteFill>
      {k < 1 && k > 0 && (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          {Array.from({ length: 9 }, (_, i) => { const [x, y] = at(Math.max(Math.PI, now - i * i * 0.0052 * (1 + 3 * Math.sin(k * Math.PI)))); return (
            <g key={i} strokeLinecap="round"><line x1={PIVOT[0] + 14} y1={PIVOT[1] + 18} x2={x + 14} y2={y + 18} stroke="rgba(74,60,42,.2)" strokeWidth={9} /><line x1={PIVOT[0]} y1={PIVOT[1]} x2={x} y2={y} stroke="#15249E" strokeWidth={11} /><line x1={PIVOT[0] - 1} y1={PIVOT[1]} x2={x - 1} y2={y} stroke="#2B43F2" strokeWidth={7} /><line x1={PIVOT[0] - 2} y1={PIVOT[1]} x2={x - 2} y2={y} stroke="rgba(178,190,255,.95)" strokeWidth={2.4} strokeDasharray="14 10" strokeLinecap="butt" /></g>); })}
        </svg>
      )}
    </>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Wind key="w" />, <Real key="r" />, <End key="e" />];
export const RealThreadFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#DCD5C8", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => (
      <Sequence key={i} from={THREAD_CUTS[i]} durationInFrames={(THREAD_CUTS[i + 1] ?? THREAD_FRAMES) - THREAD_CUTS[i] + (i < SHOTS.length - 1 ? SWEEP : 0)}><Sweep first={i === 0}>{shot}</Sweep></Sequence>
    ))}
    <Audio src={staticFile("audio/lumeo-real-thread.wav")} />
  </AbsoluteFill>
);
