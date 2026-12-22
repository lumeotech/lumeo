import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { MONO, TEXT, io } from "./Ad";
import { CAMERA } from "./AlarmPicture";
import { CA } from "./Demo";
import { Type } from "./HolderFilm";
import { pop, slide } from "./IdlexCollab";
import { Coin3D, Env, R } from "./Logo3D";
import data from "./rebrand-takes.json";

/**
 * Rebrand all (/rebrand): 25 s, 16:9. Its own look, a seam: the picture is split on a slanted chrome seam, the old kit's
 * ground on the left and the new kit's on the right, and every cut is that seam sweeping across, the new scene coming in
 * behind it. The page is recorded by scripts/record-rebrand.mjs (public/rebrand/, not committed): the two kits are the
 * ones the recorder makes, and post.png / after.png / card.png are what the live page took in and handed back.
 * 120 BPM, a beat is 15 frames: every cut lands on one.
 */
const B = 15, T = { open: 8 * B, kits: 4 * B, grid: 7 * B, fix: 4 * B, apply: 5 * B, picture: 8 * B, card: 5 * B, end: 9 * B };
type Key = keyof typeof T;
const KEYS = Object.keys(T) as Key[];
export const START = Object.fromEntries(KEYS.map((k, i) => [k, KEYS.slice(0, i).reduce((s, n) => s + T[n], 0)])) as Record<Key, number>;
export const REBRAND_FRAMES = KEYS.reduce((s, k) => s + T[k], 0);
/** Frames a cut takes, the seam going from off the right edge to off the left. */
export const CUT = 15;
/** Where the fix and apply takes are cut in, before their press; the music counts from here too. */
export const LEAD = { fix: 14, apply: 12 };

/** The recorder's two kits, as /rebrand gets them. */
const OLD = { ground: "#120B2E", accent: "#FF3D9A", text: "#F5F3FF" }, NEW = { ground: "#F6F1E7", accent: "#2B59C3", text: "#1C1917" };
const INK = "#0B0A0A";

type Box = { x: number; y: number; width: number; height: number };
const { takes, ca, pictureNotes } = data as unknown as { takes: Record<string, { width: number; height: number } & Record<string, number> & { card: Box }>; ca: string; pictureNotes: string[] };

/* ---------- the seam ---------- */

/** The seam leans this much: x moves SL px right for every px up. */
const SL = 0.22, ANG = Math.atan(SL);
const leftOf = (cx: number) => `polygon(-10px -10px, ${cx + 550 * SL}px -10px, ${cx - 550 * SL}px 1090px, -10px 1090px)`;
const rightOf = (cx: number) => `polygon(${cx + 550 * SL}px -10px, 1930px -10px, 1930px 1090px, ${cx - 550 * SL}px 1090px)`;
const CHROME = "linear-gradient(90deg, #2F3237 0%, #9EA4AC 10%, #F6F8FA 22%, #C2C7CE 32%, #50555C 46%, #2A2D31 52%, #8D939B 62%, #FFFFFF 75%, #B9BEC5 86%, #3E4146 100%)";
/** A chrome bar on the seam through (cx, 540). The glint runs down it as the film plays. */
const Chrome: React.FC<{ cx: number; w?: number }> = ({ cx, w = 34 }) => {
  const f = useCurrentFrame(), g = ((f * 1.6) % 150) - 25;
  return (
    <div style={{ position: "absolute", left: cx - w / 2, top: -220, width: w, height: 1520, transform: `rotate(${ANG}rad)`, background: CHROME, boxShadow: "-16px 0 28px rgba(0,0,0,.34), 10px 0 18px rgba(0,0,0,.18)" }}>
      <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, rgba(255,255,255,0) ${g - 9}%, rgba(255,255,255,.9) ${g}%, rgba(255,255,255,0) ${g + 9}%)` }} />
    </div>
  );
};
/** The two grounds, split on the seam. */
const Ground: React.FC<{ cx: number }> = ({ cx }) => (
  <>
    <AbsoluteFill style={{ background: NEW.ground }} />
    <AbsoluteFill style={{ background: OLD.ground, clipPath: leftOf(cx) }} />
  </>
);
/** The same thing drawn twice, once in each kit, each copy on its own side of the seam. */
const Both: React.FC<{ cx: number; children: (old: boolean) => React.ReactNode }> = ({ cx, children }) => (
  <>
    <AbsoluteFill style={{ clipPath: leftOf(cx) }}>{children(true)}</AbsoluteFill>
    <AbsoluteFill style={{ clipPath: rightOf(cx) }}>{children(false)}</AbsoluteFill>
  </>
);
/** The cut: the seam sweeps right to left and the next scene is behind it. */
const Wipe: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  if (f >= CUT) return <AbsoluteFill>{children}</AbsoluteFill>;
  const cx = interpolate(f, [0, CUT], [2330, -410], { easing: Easing.inOut(Easing.cubic) });
  return <AbsoluteFill><AbsoluteFill style={{ clipPath: rightOf(cx) }}>{children}</AbsoluteFill><Chrome cx={cx} w={46} /></AbsoluteFill>;
};

/** The glossy coin, `r` px across its middle, at (x, y) on the picture. */
const Coin: React.FC<{ x: number; y: number; r: number; turn: number; tilt?: number }> = ({ x, y, r, turn, tilt = 0.08 }) => (
  <ThreeCanvas width={1920} height={1080} camera={CAMERA} flat gl={{ antialias: true, alpha: true }} style={{ position: "absolute", inset: 0, filter: "drop-shadow(0 34px 30px rgba(10,6,20,.45))" }}>
    <Env /><ambientLight intensity={0.5} /><directionalLight position={[-700, 900, 1400]} intensity={2.2} /><directionalLight position={[900, -400, 800]} intensity={0.9} color="#BFD0FF" />
    <group position={[x - 960, 540 - y, 0]} scale={r / R} rotation={[tilt, turn, 0]}><Coin3D /></group>
  </ThreeCanvas>
);

/** A line under the page: a cream plate in the new kit with a chrome edge on the seam's slant. */
const Caption: React.FC<{ children: string; at?: number }> = ({ children, at = CUT - 3 }) => {
  const f = useCurrentFrame(), k = pop(f, at, 18), H = 116, cut = H * SL;
  return (
    <div style={{ position: "absolute", left: 0, bottom: 64, height: H, transform: `translateX(${(k - 1) * 1300}px)`, clipPath: `polygon(0 0, 100% 0, calc(100% - ${cut}px) 100%, 0 100%)`, background: "linear-gradient(180deg, #4A4E54, #F4F6F8 32%, #8F96A0 52%, #FFFFFF 70%, #5D6168)", paddingRight: 15, filter: "drop-shadow(0 20px 30px rgba(0,0,0,.4))" }}>
      <div style={{ height: H, display: "flex", alignItems: "center", padding: `0 ${cut + 44}px 4px 100px`, background: NEW.ground, clipPath: `polygon(0 0, 100% 0, calc(100% - ${cut}px) 100%, 0 100%)` }}>
        <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 52, letterSpacing: "-0.02em", color: NEW.text, whiteSpace: "nowrap" }}>{children}</span>
      </div>
    </div>
  );
};

/** The page through a full-bleed window. A view is in the page's own pixels: frame, left, top, width (and frames to get there). */
type View = [at: number, left: number, top: number, width: number, ease?: number];
const Page: React.FC<{ take: string; from?: number; views: View[] }> = ({ take, from = 0, views }) => {
  const f = useCurrentFrame(), { width, height } = takes[take];
  let v = views[0];
  for (let i = 1; i < views.length; i++) { const k = slide(f, views[i][0], views[i][0] + (views[i][4] ?? 26)); v = [0, ...[1, 2, 3].map((j) => (v[j] as number) + ((views[i][j] as number) - (v[j] as number)) * k)] as unknown as View; }
  const s = 1920 / v[3];
  return (
    <AbsoluteFill style={{ background: INK, overflow: "hidden" }}>
      <OffthreadVideo src={staticFile(`rebrand/${take}.mp4`)} trimBefore={from} muted style={{ position: "absolute", left: -v[1] * s, top: -v[2] * s, width: width * s, height: height * s }} />
    </AbsoluteFill>
  );
};

/* ---------- 0. you rebranded; your old designs didn't ---------- */

/** Frame 0 is the thumbnail. The first line changes kit across the seam; the second stays in the old one on both sides. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), cx = 830 - 70 * io(f, 0, 110), flip = io(f, 5 * B, 7 * B) * Math.PI * 2;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground cx={cx} />
      <Both cx={cx}>{(old) => (
        <div style={{ position: "absolute", left: 100, top: 78 }}>
          <Type size={150} color={old ? OLD.text : NEW.text}>You rebranded.</Type>
          <Type size={150} color={OLD.accent}>Your old designs didn’t.</Type>
        </div>
      )}</Both>
      <Chrome cx={cx} />
      <Coin x={cx - 250 * SL} y={790} r={205} turn={-0.42 + Math.sin(f / 34) * 0.16 + flip} />
    </AbsoluteFill>
  );
};

/* ---------- 1 to 4. the page ---------- */

const Kits: React.FC = () => (
  <AbsoluteFill>
    <Page take="open" from={8} views={[[0, 30, 40, 1220], [12, 70, 262, 1140, 36]]} />
    <Caption>Pick the old kit and the new one.</Caption>
  </AbsoluteFill>
);
const Grid: React.FC = () => {
  const o = takes.open, from = o.scroll - 6;
  return (
    <AbsoluteFill>
      <Page take="open" from={from} views={[[0, 70, 262, 1140], [6, 30, 0, 1220, 30], [o.drawn - from + 6, 60, 110, 660, 34]]} />
      <Caption>Every saved design, redrawn and checked.</Caption>
    </AbsoluteFill>
  );
};
const Fix: React.FC = () => {
  const t = takes.fix, c = t.card, from = t.press - LEAD.fix;
  return (
    <AbsoluteFill>
      <Page take="fix" from={from} views={[[0, c.x - 150, c.y - 40, 660], [t.fixed - from, c.x - 150, c.y + 20, 660, 22]]} />
      <Caption>One fails a check. One click fixes it.</Caption>
    </AbsoluteFill>
  );
};
const Apply: React.FC = () => {
  const t = takes.apply, from = t.press - LEAD.apply;
  return (
    <AbsoluteFill>
      <Page take="apply" from={from} views={[[0, 520, 20, 760], [t.done - from + 4, 40, 40, 1180, 30], [t.kept - from, 40, 150, 1180, 30]]} />
      <Caption>Apply to all. The old versions stay.</Caption>
    </AbsoluteFill>
  );
};

/* ---------- 5. an old post picture, before and after ---------- */

const POST = { x: 320, y: 128, w: 1280, h: 720 };
const Framed: React.FC<{ src: string }> = ({ src }) => (
  <div style={{ position: "absolute", left: POST.x, top: POST.y, width: POST.w, height: POST.h, borderRadius: 22, overflow: "hidden", boxShadow: "0 50px 90px -30px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.08)" }}>
    <Img src={staticFile(`rebrand/${src}`)} style={{ width: "100%", height: "100%", display: "block" }} />
  </div>
);
/** The seam comes in, stops in the middle of the post to show both, and goes on to leave the new one. */
const Picture: React.FC = () => {
  const f = useCurrentFrame(), e = Easing.inOut(Easing.cubic);
  const cx = f < 3 * B + 10 ? interpolate(f, [CUT + 2, 3 * B], [2330, 960], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e }) : interpolate(f, [5 * B, 6 * B], [960, -410], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });
  const note = pictureNotes.find((n) => /logo found/i.test(n)) ?? pictureNotes[0];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground cx={cx} />
      <Both cx={cx}>{(old) => <Framed src={old ? "post.png" : "after.png"} />}</Both>
      <Chrome cx={cx} />
      {note && <div style={{ position: "absolute", right: 1920 - POST.x - POST.w, top: 50, padding: "12px 26px 14px", borderRadius: 999, background: INK, color: NEW.ground, fontFamily: MONO, fontWeight: 500, fontSize: 28, transform: `scale(${pop(f, 6 * B + 4, 14)})`, transformOrigin: "right center" }}>{note}</div>}
      <Caption>Posts you already put out, too.</Caption>
    </AbsoluteFill>
  );
};

/* ---------- 6. the card the page saves ---------- */

const Card: React.FC = () => {
  const f = useCurrentFrame(), k = io(f, CUT - 6, T.card + CUT);
  return (
    <AbsoluteFill style={{ background: INK, overflow: "hidden", perspective: 2400 }}>
      <div style={{ position: "absolute", left: 260, top: 44, width: 1400, height: 788, borderRadius: 24, overflow: "hidden", transform: `rotateX(${6 - 6 * k}deg) rotateY(${-7 + 5 * k}deg) scale(${0.94 + 0.06 * k})`, boxShadow: "0 60px 110px -30px rgba(0,0,0,.8), 0 0 0 1px rgba(255,255,255,.1)" }}>
        <Img src={staticFile("rebrand/card.png")} style={{ width: "100%", display: "block" }} />
      </div>
      <Caption>And a before and after card to post.</Caption>
    </AbsoluteFill>
  );
};

/* ---------- 7. end card ---------- */

const End: React.FC = () => {
  const f = useCurrentFrame(), cx = 940 + 40 * io(f, 0, T.end);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground cx={cx} />
      <Both cx={cx}>{(old) => (
        <div style={{ position: "absolute", left: 0, right: 0, top: 402, display: "grid", placeItems: "center", opacity: io(f, 8, 18), transform: `translateY(${(1 - io(f, 8, 24)) * 30}px)` }}>
          <Type size={112} color={old ? OLD.text : NEW.text}>Bring every old design along.</Type>
        </div>
      )}</Both>
      <Chrome cx={cx} />
      <Coin x={cx + 330 * SL} y={210} r={128} turn={-0.35 + Math.sin(f / 30) * 0.3 + io(f, 0, 24) * Math.PI * 2} tilt={0.12} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 622, display: "grid", placeItems: "center" }}>
        <div style={{ padding: "24px 56px 26px", borderRadius: 999, background: INK, boxShadow: "0 0 0 3px #C9CED6, 0 30px 50px -20px rgba(0,0,0,.6)", transform: `scale(${pop(f, 22, 13)})`, fontFamily: TEXT, fontWeight: 600, fontSize: 60, letterSpacing: "-0.02em", color: NEW.ground }}>lumeo.technology/rebrand</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 828, display: "grid", placeItems: "center", opacity: io(f, 30, 40) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "12px 30px 12px 12px", borderRadius: 999, background: INK, boxShadow: "0 0 0 2px #8D939B" }}>
          <span style={{ padding: "6px 18px", borderRadius: 999, background: NEW.ground, color: INK, fontFamily: MONO, fontWeight: 500, fontSize: 28 }}>CA</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 34, color: NEW.ground }}>{ca || CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const RebrandFilm: React.FC = () => {
  const scene: Record<Key, React.ReactNode> = { open: <Opening />, kits: <Kits />, grid: <Grid />, fix: <Fix />, apply: <Apply />, picture: <Picture />, card: <Card />, end: <End /> };
  return (
    <AbsoluteFill style={{ background: INK }}>
      {KEYS.map((k, i) => <Sequence key={k} from={START[k]} durationInFrames={T[k] + (i < KEYS.length - 1 ? CUT : 0)}>{i ? <Wipe>{scene[k]}</Wipe> : scene[k]}</Sequence>)}
      <Audio src={staticFile("audio/lumeo-rebrand.wav")} />
    </AbsoluteFill>
  );
};
