import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { DISPLAY, MONO, io } from "./Ad";
import { CoinShadow, Layer, pop, Push, Sheen } from "./Finish";
import { Coin, lin } from "./RealShared";
import takes from "./real-maze-takes.json";

/**
 * Logo maze (/maze), from real takes of the page (scripts/record-real-maze-thread.mjs) with a made-up kit, Sennet: an S
 * that is one unbroken line. The page makes the maze, the link is solved with the pointer and the page fills in the logo;
 * the picture and the printed answer on the end card are the files the page saved. 15 s at 30 frames a second.
 * Its look is "enamel puzzle box": the whole frame is a maze of polished brass walls on emerald enamel under hard window
 * light, with rooms left open for the type and the recordings and a bright line running through it; every cut is the
 * box's brass lid sliding shut and open again. The glossy coin is the only 3D. No CA, prices or charts.
 */
const T = takes as unknown as { "maze-make": Record<string, number>; "maze-solve": Record<string, number>; steps: number };
export const MAZE_FRAMES = 450;
export const MAZE_CUTS = [0, 92, 200, 362];
const MAKE = T["maze-make"], SOLVE = T["maze-solve"];
export const MAKE_AT = MAKE.medium - 6, MAKE_RATE = 0.95;
// the solve plays fast, then the page's own finish close to its real speed
export const SOLVE_AT = SOLVE.start - 4, SOLVE_LEN = 86, SOLVE_RATE = (SOLVE.solved - 6 - SOLVE_AT) / SOLVE_LEN, FINISH_RATE = 1.6;
const IVORY = "#FFF4DC", LINE = "#FF5B3D", MUTED = "rgba(255,244,220,.78)";
const BRASS = "linear-gradient(118deg, #FFF6D2, #E9BE62 16%, #9A6A1E 30%, #F6DA8F 46%, #B98431 60%, #FFEFB8 74%, #A87423 88%, #E7BC60)";
const after = (f: number, at: number, k = 170, d = 14) => (f < at ? 0 : pop(f, at, 30, k, d));

/* ---------------- the box: a maze of brass over the whole frame, with rooms ---------------- */
type Room = [x: number, y: number, w: number, h: number];
const U = 120, GW = 16, GH = 9;
const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
/** A maze on the 16 x 9 squares around the rooms: its walls, and the longest way through its largest part. */
function box(seed: number, rooms: Room[]) {
  let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const room = (c: number) => rooms.findIndex(([x, y, w, h]) => c % GW >= x && c % GW < x + w && Math.floor(c / GW) >= y && Math.floor(c / GW) < y + h);
  const near = (c: number) => { const x = c % GW, y = Math.floor(c / GW); return [x > 0 ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, y > 0 ? c - GW : -1, y < GH - 1 ? c + GW : -1].filter((n) => n >= 0); };
  const open = new Set<string>(), seen = new Set<number>();
  for (let c0 = 0; c0 < GW * GH; c0++) {
    if (seen.has(c0) || room(c0) >= 0) continue;
    const stack = [c0]; seen.add(c0);
    while (stack.length) {
      const c = stack[stack.length - 1], go = near(c).filter((n) => !seen.has(n) && room(n) < 0);
      if (!go.length) { stack.pop(); continue; }
      const n = go[Math.floor(rnd() * go.length)];
      open.add(key(c, n)); seen.add(n); stack.push(n);
    }
  }
  const far = (from: number) => { const back = new Map<number, number>([[from, -1]]), q = [from]; for (const c of q) for (const n of near(c)) if (open.has(key(c, n)) && !back.has(n)) { back.set(n, c); q.push(n); } const way = [q[q.length - 1]]; while (back.get(way[0])! >= 0) way.unshift(back.get(way[0])!); return way; };
  let way: number[] = [];
  for (const c of seen) { const w = far(c); if (w.length > way.length) way = w; }
  const walls: [number, number, number, number][] = [];
  for (let c = 0; c < GW * GH; c++) for (const n of near(c)) {
    if (n < c || open.has(key(c, n)) || (room(c) >= 0 && room(c) === room(n))) continue;
    const x = (n % GW) * U, y = Math.floor(n / GW) * U;
    walls.push(n === c + 1 ? [x, y, x, y + U] : [x, y, x + U, y]);
  }
  return { walls, way: way.map((c) => [((c % GW) + 0.5) * U, (Math.floor(c / GW) + 0.5) * U] as const) };
}
const Box: React.FC<{ f: number; b: ReturnType<typeof box>; run: [number, number]; children?: React.ReactNode }> = ({ f, b, run, children }) => {
  const d = b.walls.map(([x0, y0, x1, y1]) => `M${x0} ${y0}L${x1} ${y1}`).join(""), way = `M${b.way.map((p) => p.join(" ")).join("L")}`, long = (b.way.length - 1) * U, p = io(f, run[0], run[1]), band = f * 1.1;
  const tip = b.way[Math.min(b.way.length - 1, Math.floor(p * (b.way.length - 1)))], nxt = b.way[Math.min(b.way.length - 1, Math.floor(p * (b.way.length - 1)) + 1)], k = (p * (b.way.length - 1)) % 1;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(135deg, #15906C 0%, #0A6049 46%, #05382C 100%)" }}>
      {/* the window on the enamel: three panes, their edges sharp */}
      {[[60, 520, 0.12], [690, 130, 0.1], [1290, 400, 0.08]].map(([x, w, a], i) => <div key={i} style={{ position: "absolute", inset: 0, background: `rgba(222,255,242,${a})`, clipPath: `polygon(${x + band + 330}px 0, ${x + w + band + 330}px 0, ${x + w + band - 330}px 1080px, ${x + band - 330}px 1080px)` }} />)}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="brass" gradientUnits="userSpaceOnUse" x1={-200 + band * 2} y1={0} x2={1500 + band * 2} y2={1080}>
            {["#FFF6D2", "#E9BE62", "#9A6A1E", "#F6DA8F", "#B98431", "#FFEFB8", "#A87423", "#E7BC60"].map((c, i) => <stop key={i} offset={i / 7} stopColor={c} />)}
          </linearGradient>
        </defs>
        <path d={d} transform="translate(13 17)" stroke="rgba(0,22,16,.5)" strokeWidth={18} strokeLinecap="round" fill="none" />
        <g fill="none" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={long} strokeDashoffset={long * (1 - p)} opacity={p > 0 ? 1 : 0}>
          <path d={way} transform="translate(5 8)" stroke="rgba(0,22,16,.45)" strokeWidth={38} />
          <path d={way} stroke="#C2341A" strokeWidth={38} />
          <path d={way} stroke={LINE} strokeWidth={32} />
          <path d={way} transform="translate(-6 -7)" stroke="rgba(255,226,206,.85)" strokeWidth={5} />
        </g>
        {p > 0 && <g transform={`translate(${tip[0] + (nxt[0] - tip[0]) * k} ${tip[1] + (nxt[1] - tip[1]) * k})`}><circle r={27} fill="#FFF1E6" stroke="#C2341A" strokeWidth={6} /><circle cx={-8} cy={-9} r={7} fill="#fff" /></g>}
        <path d={d} stroke="#5E3D0C" strokeWidth={18} strokeLinecap="round" fill="none" />
        <path d={d} stroke="url(#brass)" strokeWidth={14} strokeLinecap="round" fill="none" />
        <path d={d} transform="translate(-3 -3.5)" stroke="rgba(255,253,236,.85)" strokeWidth={2.5} strokeLinecap="round" fill="none" />
      </svg>
      {children}
    </AbsoluteFill>
  );
};

/* ---------------- type and trays ---------------- */
const Two: React.FC<{ f: number; lines: string[]; size: number; from?: number; hot?: number }> = ({ f, lines, size, from = 0, hot = lines.length - 1 }) => (
  <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: IVORY }}>
    {lines.map((l, k) => (
      <div key={k} style={{ overflow: "hidden", paddingBottom: size * 0.13, marginBottom: -size * 0.04, whiteSpace: "nowrap" }}>
        <div style={{ transform: `translateY(${(1 - io(f, from + k * 5, from + k * 5 + 16)) * 115}%)` }}>
          {k >= hot ? <span style={{ backgroundImage: "linear-gradient(100deg, #FFF0B8, #F2C257 40%, #FFE9A6 62%, #E3A93C)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: "drop-shadow(0 5px 0 rgba(0,24,17,.55))" }}>{l}</span> : <span style={{ textShadow: "0 5px 0 rgba(0,24,17,.5)" }}>{l}</span>}
        </div>
      </div>
    ))}
  </div>
);
/** A brass tray: a mitred, polished rim with one hard shadow, holding a recording. */
const Tray: React.FC<{ w: number; h: number; rim?: number; sheen?: number; children: React.ReactNode }> = ({ w, h, rim = 14, sheen = -1, children }) => (
  <div style={{ position: "relative", width: w + rim * 2, height: h + rim * 2, borderRadius: rim, background: BRASS, boxShadow: "inset 0 2px 0 rgba(255,253,236,.95), inset 0 -2px 0 rgba(74,46,6,.7), 26px 34px 0 -4px rgba(0,20,15,.5), 50px 70px 70px rgba(0,16,12,.4)" }}>
    <div style={{ position: "absolute", left: rim, top: rim, width: w, height: h, overflow: "hidden", borderRadius: 4, background: "#0B1714", boxShadow: "0 0 0 2px rgba(74,46,6,.85)" }}>
      {children}
      {sheen >= 0 && sheen <= 1 && <Sheen p={sheen} strength={0.16} width={16} />}
    </div>
  </div>
);
const Note: React.FC<{ on: number; children: React.ReactNode }> = ({ on, children }) => (
  <div style={{ display: "inline-block", opacity: Math.min(1, on * 2), transform: `translateY(${(1 - on) * 26}px)`, fontFamily: MONO, fontWeight: 500, fontSize: 27, letterSpacing: "-0.01em", color: MUTED }}>{children}</div>
);

/* ---------------- 1. the problem ---------------- */
const B1 = box(11, [[0, 5, 14, 3], [11, 0, 4, 5]]);
const Opening: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 100);
  return (
    <Push p={p} to={1.045} at="20% 60%">
      <Box f={f} b={B1} run={[2, 84]}>
        <CoinShadow x={1560} y={300} size={215} color="rgba(0,16,12,.7)" />
        <Coin x={1560} y={300} size={215} turn={[0.2 + Math.sin(f / 26) * 0.05, -0.75 + f * 0.014]} />
        <div style={{ position: "absolute", left: 84, top: 664 }}><Two f={f} lines={["Nobody looks at a logo", "for a full minute."]} size={132} from={2} /></div>
      </Box>
    </Push>
  );
};

/* ---------------- 2. the maker ---------------- */
const MW = 1262, MH = (MW * 9) / 16, B2 = box(5, [[0, 0, 16, 2], [5, 2, 11, 7]]);
const Make: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 116), s = after(f, 0, 130, 17);
  return (
    <Push p={p} to={1.03} at="98% 70%">
      <Box f={f + 100} b={B2} run={[100, 186]}>
        <div style={{ position: "absolute", left: 84, top: 54 }}><Two f={f} lines={["Unless it's a maze."]} size={124} from={6} /></div>
        <Layer p={p} depth={0.5}>
          <div style={{ position: "absolute", left: 612, top: 284 + (1 - s) * 80 }}>
            <Tray w={MW} h={MH} sheen={lin(f, 12, 46)}><OffthreadVideo src={staticFile("rec/real/maze-make.mp4")} trimBefore={MAKE_AT} playbackRate={MAKE_RATE} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /></Tray>
          </div>
        </Layer>
      </Box>
    </Push>
  );
};

/* ---------------- 3. solved: the way through is the logo ---------------- */
// the take is 1600 x 1800; the tray shows it down to the bottom of the board
const SH = 1000, CROP = 1590, SW = Math.round((SH * 1600) / CROP), B3 = box(23, [[0, 1, 7, 4], [7, 0, 9, 9]]);
const Solve: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 164), steps = Math.round(T.steps * lin(f, 4 / SOLVE_RATE, SOLVE_LEN)), done = f >= SOLVE_LEN + 4;
  const film = (from: number, rate: number) => <OffthreadVideo src={staticFile("rec/real/maze-solve.mp4")} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", left: 0, top: 0, width: SW, height: (SW * 1800) / 1600 }} />;
  return (
    <Push p={p} to={1.03} at="99% 50%">
      <Box f={f + 200} b={B3} run={[204, 296]}>
        <div style={{ position: "absolute", left: 876, top: 26 }}>
          <Tray w={SW} h={SH} sheen={lin(f, SOLVE_LEN + 26, SOLVE_LEN + 60)}>
            <Sequence durationInFrames={SOLVE_LEN} layout="none">{film(SOLVE_AT, SOLVE_RATE)}</Sequence>
            <Sequence from={SOLVE_LEN} layout="none">{film(SOLVE.solved - 6, FINISH_RATE)}</Sequence>
          </Tray>
        </div>
        <div style={{ position: "absolute", left: 84, top: 160 }}><Two f={f} lines={["The only", "way through", "draws the logo."]} hot={2} size={104} from={4} /></div>
        <div style={{ position: "absolute", left: 88, top: 524 }}><Note on={after(f, 10)}><span style={{ color: done ? "#FFD978" : IVORY, fontWeight: 500 }}>{steps} steps</span>, no second way</Note></div>
      </Box>
    </Push>
  );
};

/* ---------------- 4. the end card ---------------- */
const B4 = box(41, [[0, 1, 9, 6], [9, 0, 7, 9]]);
const End: React.FC = () => {
  const f = useCurrentFrame(), p = lin(f, 0, 100), a = after(f, 2, 120, 16), b = after(f, 9, 120, 16), pill = after(f, 20);
  const PH = 930, PWID = (PH * 1600) / 2068;
  return (
    <Push p={p} to={1.03} at="96% 60%">
      <Box f={f + 362} b={B4} run={[368, 436]}>
        <div style={{ position: "absolute", left: 1372, top: 140, width: 560, transform: `translateX(${(1 - b) * 500}px) rotate(7deg)`, boxShadow: "20px 26px 0 -2px rgba(0,20,15,.45)", overflow: "hidden", height: 792 }}><Img src={staticFile("rec/real/maze-page-2.png")} style={{ width: "100%", display: "block" }} /></div>
        <div style={{ position: "absolute", left: 962, top: 96 + (1 - a) * 700, transform: "rotate(-3deg)" }}><Tray w={PWID * 0.8} h={PH * 0.8} rim={12} sheen={lin(f, 26, 60)}><Img src={staticFile("rec/real/maze-picture.png")} style={{ width: "100%", height: "100%" }} /></Tray></div>
        <div style={{ position: "absolute", left: 84, top: 170 }}><Two f={f} lines={["Send the link.", "They find the logo."]} size={98} from={6} /></div>
        <div style={{ position: "absolute", left: 84, top: 450, opacity: Math.min(1, pill * 2), transform: `scale(${0.92 + 0.08 * pill})`, transformOrigin: "left center", background: BRASS, borderRadius: 999, padding: 6, boxShadow: "18px 24px 0 -4px rgba(0,20,15,.5)" }}>
          <div style={{ background: "linear-gradient(170deg, #0F1F1A, #06110D)", borderRadius: 999, padding: "20px 44px 24px", fontFamily: DISPLAY, fontWeight: 800, fontSize: 52, letterSpacing: "-0.02em", color: IVORY, boxShadow: "inset 0 2px 0 rgba(255,255,255,.2)" }}>lumeo.technology/maze</div>
        </div>
        <div style={{ position: "absolute", left: 90, top: 636 }}><Note on={after(f, 30)}>Three sizes. Play it, post it or print it.</Note></div>
        <CoinShadow x={858} y={518} size={56} color="rgba(0,16,12,.7)" />
        <Coin x={858} y={518} size={56} turn={[0.2, -0.5 + f * 0.012]} />
      </Box>
    </Push>
  );
};

/* ---------------- the cut: the box's brass lid slides shut, then open on the next shot ---------------- */
export const LID = 9;
const ENGRAVED = box(77, []);
const Lid: React.FC = () => {
  const f = useCurrentFrame(), a = lin(f, 0, LID), b = lin(f, LID + 1, LID * 2 + 1), x = f <= LID ? 2060 * (1 - a) ** 2.2 : -2060 * b ** 2.2, d = ENGRAVED.walls.map(([x0, y0, x1, y1]) => `M${x0} ${y0}L${x1} ${y1}`).join("");
  return (
    <div style={{ position: "absolute", left: -60, top: -30, width: 2040, height: 1140, transform: `translateX(${x}px)`, background: "linear-gradient(112deg, #FFF3C6 0%, #E3B557 14%, #B07C2A 27%, #F7DC92 41%, #D09C40 53%, #FFF0BE 66%, #A87423 82%, #EBC468 100%)", boxShadow: "0 0 0 3px #5E3D0C, 0 0 0 7px #F6DA8F, 34px 0 0 rgba(0,18,13,.4), -34px 0 0 rgba(0,18,13,.4)" }}>
      <svg width={2040} height={1140} style={{ position: "absolute", inset: 0 }}><g transform="translate(60 30)" fill="none" strokeLinecap="round"><path d={d} transform="translate(2 3)" stroke="rgba(255,250,225,.8)" strokeWidth={5} /><path d={d} stroke="rgba(94,61,12,.75)" strokeWidth={5} /></g></svg>
    </div>
  );
};

const SHOTS: React.ReactNode[] = [<Opening key="o" />, <Make key="m" />, <Solve key="s" />, <End key="e" />];
export const RealMazeFilm: React.FC = () => (
  <AbsoluteFill style={{ background: "#0A6049", overflow: "hidden" }}>
    {SHOTS.map((shot, i) => <Sequence key={i} from={MAZE_CUTS[i]} durationInFrames={(MAZE_CUTS[i + 1] ?? MAZE_FRAMES) - MAZE_CUTS[i]}>{shot}</Sequence>)}
    {MAZE_CUTS.slice(1).map((c) => <Sequence key={c} from={c - LID} durationInFrames={LID * 2 + 1}><Lid /></Sequence>)}
    <Audio src={staticFile("audio/lumeo-real-maze.wav")} />
  </AbsoluteFill>
);
