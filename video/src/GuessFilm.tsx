import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Say } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./guess-takes.json";

/**
 * Guess the logo (/guess): 25 s, 16:9. Its own look, a split-flap board in a dark hall: the headline and the end card are
 * chrome-edged flap tiles, and every cut is a wall of flaps closing over one scene and opening on the next. Between,
 * the live page playing day #1 (over before the film is posted): the hidden shape, three misses that each show more,
 * the right name, the copied grid and the project's Hub page. Recorded by scripts/record-guess.mjs (public/rec/guess/,
 * not committed). 120 BPM, a beat is 15 frames; scripts/guess-music.mjs counts from the same starts.
 */
const B = 15, T = { open: 8 * B, board: 4 * B, wrong: 12 * B, right: 7 * B, result: 5 * B, hub: 5 * B, end: 9 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const GUESS_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
/** Frames the flap wall takes to close over a cut, and again to open. */
export const HALF = 7;
/** Where each take starts and how fast it plays; the music reads the same numbers. */
export const CUTS = { board: { take: "board", from: 40, rate: 1 }, wrong: { take: "play", from: 50, rate: 1.6 }, right: { take: "play", from: 360, rate: 1.4 }, result: { take: "result", from: 0, rate: 1 }, hub: { take: "hub", from: 0, rate: 1 } };
const HALL = "#0B0C0F", CREAM = "#F4F1EA";
const SUN = [C.amber, C.ember, C.rose, C.violet];

const { takes, grid } = data as unknown as { takes: Record<string, { width: number; height: number } & Record<string, number>>; grid: string };

/* ---------- parts ---------- */

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};
/** The sunset ramp at t in 0..1, for line two. */
const sun = (t: number) => { const s = Math.min(0.999, Math.max(0, t)) * (SUN.length - 1), i = Math.floor(s); return mix(SUN[i], SUN[i + 1], s - i); };

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?#./";
/**
 * One flap tile: a dark split card in a chrome bezel. Before `land` it rattles through letters; `flip` frames give a
 * quick fold of the top half (the same letter), so a settled board still moves.
 */
const Flap: React.FC<{ ch: string; w: number; h: number; color?: string; land?: number; flips?: number[]; seed?: number }> = ({ ch, w, h, color = CREAM, land = -99, flips = [], seed = 0 }) => {
  const f = useCurrentFrame();
  const shown = f >= land ? ch : ch === " " ? " " : CHARS[(Math.floor(f / 2) * 7 + seed * 13) % CHARS.length];
  const fold = [land, ...flips].map((a) => f - a).find((d) => d >= 0 && d < 5);
  const k = fold === undefined ? 0 : Math.sin((fold / 5) * Math.PI);
  return (
    <div style={{ position: "relative", width: w, height: h, borderRadius: w * 0.12, padding: 3, background: "linear-gradient(160deg,#F3F4F6,#8D929A 30%,#E2E4E8 52%,#50555D 78%,#C6C9CF)", boxShadow: "0 14px 22px -12px rgba(0,0,0,.8)" }}>
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: w * 0.1, overflow: "hidden", background: "linear-gradient(#24262B, #17181C 49.5%, #0E0F12 50.5%, #1A1B1F)" }}>
        <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: MONO, fontWeight: 500, fontSize: h * 0.66, lineHeight: 1, color, transform: `scaleY(${1 - k * 0.9})`, transformOrigin: "50% 50%" }}>{shown === " " ? "" : shown}</span>
        <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 2, marginTop: -1, background: "#050506" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: "50%", background: `rgba(255,255,255,${0.05 + k * 0.12})` }} />
      </div>
    </div>
  );
};

/** A row of flap tiles. `color` gives each tile its ink by position. */
const Row: React.FC<{ text: string; w: number; h: number; gap?: number; color?: (i: number, n: number) => string; land?: (i: number) => number; flips?: (i: number) => number[] }> = ({ text, w, h, gap = 8, color, land, flips }) => (
  <div style={{ display: "flex", gap }}>
    {[...text].map((ch, i, a) => <Flap key={i} ch={ch} w={w} h={h} color={color?.(i, a.length)} land={land?.(i)} flips={flips?.(i)} seed={i} />)}
  </div>
);

/** The hall: a dark room, a crisp light bar along the ceiling and a matte floor line. */
const Hall: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: `linear-gradient(${HALL} 0%, #15171C 62%, #0A0B0D 62.2%, #121318 100%)`, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 0, right: 0, top: 46, height: 4, background: "linear-gradient(90deg, transparent, #F7F4EC 12%, #F7F4EC 88%, transparent)" }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 50, height: 120, background: "linear-gradient(rgba(247,244,236,.10), transparent)" }} />
    {children}
  </AbsoluteFill>
);

/** The page through a full-bleed window. A view is in the page's own pixels: frame, left, top, width (and glide frames). */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Page: React.FC<{ cut: keyof typeof CUTS; views: View[] }> = ({ cut, views }) => {
  const f = useCurrentFrame(), { take, from, rate } = CUTS[cut], { width, height } = takes[take];
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 26)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = 1920 / v[3];
  return (
    <AbsoluteFill style={{ background: HALL, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(`rec/guess/${take}.mp4`)} trimBefore={from} playbackRate={rate} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s }} />
    </AbsoluteFill>
  );
};

/** What a scene shows: a flap-board plate bottom left. */
const Chip: React.FC<{ children: string }> = ({ children }) => {
  const f = useCurrentFrame(), k = pop(f, HALF, 16);
  return (
    <div style={{ position: "absolute", left: 56, bottom: 52, padding: 4, borderRadius: 20, background: "linear-gradient(160deg,#F3F4F6,#8D929A 30%,#E2E4E8 52%,#50555D 78%,#C6C9CF)", boxShadow: "0 30px 50px -20px rgba(0,0,0,.8)", transform: `translateY(${(1 - k) * 160}px)` }}>
      <div style={{ position: "relative", padding: "16px 34px 18px", borderRadius: 16, background: "linear-gradient(#24262B, #17181C 49.5%, #0E0F12 50.5%, #1A1B1F)" }}>
        <Say size={44} color={CREAM}>{children}</Say>
      </div>
    </div>
  );
};

/** The cut: flap tiles fold down over the outgoing scene from the top left, then fold away on the next. */
const COLS = 12, ROWS = 7;
const FlapWall: React.FC<{ at: number }> = ({ at }) => {
  const f = useCurrentFrame() - at;
  if (f < -HALF - 4 || f > HALF + 4) return null;
  const w = 1920 / COLS, h = 1080 / ROWS;
  return (
    <AbsoluteFill style={{ perspective: 1600 }}>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = i % COLS, r = Math.floor(i / COLS), lag = ((c + r) / (COLS + ROWS - 2)) * 4;
        // closing: 90deg (edge on) to 0 by the cut; opening: 0 to -90 after it
        const close = Math.min(1, Math.max(0, (f + HALF - lag) / (HALF - 3))), open = Math.min(1, Math.max(0, (f - lag) / (HALF - 3)));
        const angle = open > 0 ? -90 * open : 90 * (1 - close);
        if (close <= 0 || open >= 1) return null;
        return (
          <div key={i} style={{ position: "absolute", left: c * w, top: r * h, width: w + 1, height: h + 1, transformOrigin: open > 0 ? "50% 100%" : "50% 0%", transform: `rotateX(${angle}deg)`, background: "linear-gradient(#26282D, #17181C 49.5%, #0D0E11 50.5%, #1B1C20)", boxShadow: "inset 0 0 0 2px rgba(210,214,222,.55), inset 0 -3px 0 rgba(158,240,255,.35)" }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 2, background: "#050506" }} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- 0. the board in the hall ---------- */

const L1 = "ONE CHAIN, 180+ LOGOS.", L2 = "HOW MANY CAN YOU NAME?";
/** Frame 0 is the thumbnail: the coin and both lines are already there; waves of flaps run through on the beats. */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  const wave = (i: number, line: number) => [2, 4, 6].map((b) => b * B + line * 6 + i);
  return (
    <Hall>
      <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 50px 30px rgba(0,0,0,.6))" }}>
        <Env /><ambientLight intensity={0.45} /><directionalLight position={[-700, 900, 1300]} intensity={2.4} /><directionalLight position={[900, -400, 600]} intensity={1.0} color="#DCE6FF" />
        <group position={[0, -215, 0]} scale={235 / R} rotation={[0.16, -0.5 + f / 160, 0]}><Coin3D /></group>
      </ThreeCanvas>
      <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "grid", justifyItems: "center", gap: 18 }}>
        <Row text={L1} w={76} h={112} flips={(i) => wave(i, 0)} />
        <Row text={L2} w={76} h={112} color={(i, n) => sun(i / (n - 1))} flips={(i) => wave(i, 1)} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 64, display: "grid", placeItems: "center", opacity: io(f, 4 * B, 5 * B) }}>
        <Say size={40} color="#9B978F">Lumeo hides one of them every day.</Say>
      </div>
    </Hall>
  );
};

/* ---------- 1 to 5. the live page ---------- */

const Board: React.FC = () => <AbsoluteFill><Page cut="board" views={[[0, 120, 0, 1200], [10, 150, 40, 1140, 40]]} /><Chip>One logo a day, the same for everyone</Chip></AbsoluteFill>;
const Wrong: React.FC = () => <AbsoluteFill><Page cut="wrong" views={[[0, 150, 50, 1140], [120, 140, 60, 1000, 60]]} /><Chip>Every miss shows a little more</Chip></AbsoluteFill>;
const Right: React.FC = () => <AbsoluteFill><Page cut="right" views={[[0, 140, 60, 1000], [40, 160, 70, 1120, 40]]} /><Chip>Six guesses to name it</Chip></AbsoluteFill>;
const Result: React.FC = () => <AbsoluteFill><Page cut="result" views={[[0, 80, 20, 1280], [24, 560, 320, 760, 30]]} /><Chip>Copy your grid, keep your streak</Chip></AbsoluteFill>;
const Hub: React.FC = () => <AbsoluteFill><Page cut="hub" views={[[0, 150, 90, 690], [20, 160, 100, 660, 50]]} /><Chip>Then meet the project behind it</Chip></AbsoluteFill>;

/* ---------- 6. the board flips to the grid and the link ---------- */

const End: React.FC = () => {
  const f = useCurrentFrame();
  const lines = grid.replace(/\r/g, "").split("\n"), head = lines[0].replace(/\s+/g, " ").replace("Lumeo logo guess ", "DAY "), cells = lines[1].replace(/ /g, "");
  const URL = "LUMEO.TECHNOLOGY/GUESS";
  return (
    <Hall>
      <div style={{ position: "absolute", left: 0, right: 0, top: 220, display: "grid", justifyItems: "center", gap: 20 }}>
        <Row text={head} w={64} h={94} land={(i) => HALF + 4 + i * 2} />
        <div style={{ display: "flex", gap: 14 }}>
          {[...cells].map((c, i) => <Flap key={i} ch={c === "■" ? "✓" : c === "□" ? "×" : " "} w={92} h={120} color={c === "■" ? "#3DDC97" : "#FF6B7A"} land={HALF + 12 + i * 3} seed={i + 3} />)}
        </div>
        <div style={{ height: 22 }} />
        <Row text={URL} w={62} h={92} color={(i, n) => sun(i / (n - 1))} land={(i) => 3 * B + i * 2} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 800, display: "flex", justifyContent: "center", alignItems: "center", gap: 18, opacity: io(f, 6 * B, 6 * B + 10) }}>
        <span style={{ padding: "8px 20px", borderRadius: 10, background: CREAM, color: HALL, fontFamily: MONO, fontWeight: 500, fontSize: 30 }}>CA</span>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 38, color: CREAM }}>{CA}</span>
      </div>
    </Hall>
  );
};

export const GuessFilm: React.FC = () => {
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, board: <Board />, wrong: <Wrong />, right: <Right />, result: <Result />, hub: <Hub />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: HALL }}>
      {KEYS.map((k) => <Sequence key={k} from={START[k]} durationInFrames={T[k]}>{scene[k]}</Sequence>)}
      {KEYS.slice(1).map((k) => <FlapWall key={k} at={START[k]} />)}
      <Audio src={staticFile("audio/lumeo-guess.wav")} />
    </AbsoluteFill>
  );
};
