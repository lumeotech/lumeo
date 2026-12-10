import React from "react";
import { AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, EASE, MONO, TEXT } from "./Ad";
import { CA, CREAM, Chip, ChromeBurst, GROUND, Italic, SOFT, SUNSET, Serif } from "./Demo";

/**
 * "What Lumeo is for", demo v2 (owner, 2026-12-10): the cinematic look of Demo.tsx (near-black ground, chrome burst,
 * serif titles, italic subtitles), cut to a 120 BPM grid (one beat = 15 frames) so a music track can be laid under it,
 * with UI sounds synthesized for it (public/v2/sfx). About 64 s.
 * - Frame 0 is a 3D wall of real exports in motion; the burst lands on it at 2 s.
 * - The output is the hero: the kit's tokens assemble into a visual, the same news flips through five kits, one visual
 *   morphs across X formats, the six checks tick in. Every visual is a real PNG exported from Studio or /try on
 *   lumeo.technology (public/v2, JPG copies), never a mockup: 20 from Studio's own example sentences in five kits and
 *   five backgrounds fill the wall on frame 0 and the three sliding rows after Auto-fix.
 * - Recordings sit in a tilted 3D window with a reflection, and a camera that pushes in on the control or result (UI
 *   text at 28 px or more at 1080p) with a ring that dims the rest. Idle UI is cut out.
 * - Proof: a WETH mint, never a burn; the recipient is blurred on /p. The CA shows only on the end card.
 * Render with --gl=angle. Recordings in public/rec/ (not committed).
 */

const BEAT = 15;
const OV = 4; // frames each side of a soft cut
const clampX = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const INOUT = Easing.bezier(0.65, 0, 0.35, 1);
const io = (f: number, a: number, b: number, from = 0, to = 1, easing: (x: number) => number = EASE) =>
  interpolate(f, [a, b], [from, to], { ...clampX, easing });
const v2 = (f: string) => staticFile(`v2/${f}`);
const GREEN = C.green;
const RED = "#FF5A5F";

/* ---------- sound ---------- */

type Sfx = { f: number; s: string; v?: number };
const Sounds: React.FC<{ list: Sfx[] }> = ({ list }) => (
  <>
    {list.map((x, i) => (
      <Sequence key={i} from={Math.max(0, Math.round(x.f))} durationInFrames={60} layout="none">
        <Audio src={v2(`sfx/${x.s}.wav`)} volume={x.v ?? 0.4} />
      </Sequence>
    ))}
  </>
);

/* ---------- ground ---------- */

const rnd = (i: number, n: number) => (((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1;
const DOTS = Array.from({ length: 18 }, (_, i) => ({
  x: rnd(i, 1) * 1920, y: rnd(i, 2) * 1080, s: 90 + rnd(i, 3) * 300, c: [C.amber, C.ember, C.rose, C.violet][i % 4],
  o: 0.035 + rnd(i, 4) * 0.06, sp: 0.15 + rnd(i, 5) * 0.5, ph: rnd(i, 6) * 6.28,
}));
const Bokeh: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      {DOTS.map((d, i) => {
        const x = d.x + Math.sin(f / 90 * d.sp + d.ph) * 60, y = d.y + Math.cos(f / 110 * d.sp + d.ph) * 40;
        const a = Math.round(d.o * 255).toString(16).padStart(2, "0");
        return <div key={i} style={{ position: "absolute", left: x - d.s / 2, top: y - d.s / 2, width: d.s, height: d.s, borderRadius: "50%", background: `radial-gradient(circle, ${d.c}${a} 0%, ${d.c}${a} 52%, transparent 70%)` }} />;
      })}
    </AbsoluteFill>
  );
};
const Ground2: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 55% at 50% 112%, rgba(255,107,53,.12), transparent 70%), radial-gradient(ellipse 120% 90% at 50% 40%, #0F0C0B, ${GROUND} 70%)` }} />
);

/* ---------- shared bits ---------- */

const Sub: React.FC<{ text: string; total: number }> = ({ text, total }) => {
  const f = useCurrentFrame();
  const o = io(f, 6, 18) * (1 - io(f, total - 10, total - 2));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 968, opacity: o, transform: `translateY(${(1 - o) * 8}px)`, textShadow: "0 2px 24px rgba(0,0,0,.9)" }}>
      <Italic text={text} size={44} color="#ECE6DD" />
    </div>
  );
};

/** A real export as a card: rounded, lit from behind, with a faint reflection under it. */
const Card: React.FC<{ src: string; w: number; h: number; glow?: number; reflect?: boolean; style?: React.CSSProperties }> = ({ src, w, h, glow = 1, reflect = true, style }) => (
  <div style={{ position: "absolute", width: w, height: h, ...style }}>
    <div style={{ position: "absolute", inset: "12% 8% -6% 8%", borderRadius: 60, background: SUNSET, opacity: 0.22 * glow, filter: "blur(70px)" }} />
    <Img src={src} style={{ position: "absolute", inset: 0, width: w, height: h, objectFit: "cover", borderRadius: Math.max(10, w / 70), boxShadow: "0 60px 120px -40px rgba(0,0,0,.9), 0 0 0 1px rgba(244,241,234,.08)" }} />
    {reflect ? (
      <div style={{ position: "absolute", left: 0, top: h + 10, width: w, height: h * 0.32, overflow: "hidden", opacity: 0.16, WebkitMaskImage: "linear-gradient(to bottom, #000, transparent)", maskImage: "linear-gradient(to bottom, #000, transparent)" }}>
        <Img src={src} style={{ position: "absolute", left: 0, top: 0, width: w, height: h, objectFit: "cover", transformOrigin: "0 0", transform: `translateY(${h}px) scaleY(-1)`, filter: "blur(3px)" }} />
      </div>
    ) : null}
  </div>
);

const Sweep: React.FC<{ f: number; a: number; b: number; opacity?: number }> = ({ f, a, b, opacity = 0.22 }) => {
  const p = io(f, a, b, -0.4, 1.4, INOUT);
  if (f < a || f > b) return null;
  return <div style={{ position: "absolute", inset: 0, background: `linear-gradient(105deg, transparent ${p * 100 - 14}%, rgba(255,236,220,${opacity}) ${p * 100}%, transparent ${p * 100 + 14}%)`, mixBlendMode: "screen", pointerEvents: "none" }} />;
};

const CheckMark: React.FC<{ p: number; size: number; color?: string }> = ({ p, size, color = "#07140E" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={24} strokeDashoffset={24 * (1 - p)} /></svg>
);

/* ---------- recordings in a tilted window with a camera ---------- */

type Key = [t: number, x: number, y: number, z: number];
type Ring = { t0: number; t1: number; x: number; y: number; w: number; h: number; color?: string };
type Rec = {
  kind: "rec"; file: string; frames: number; from: number; rate: number; keys: Key[]; rings?: Ring[]; url: string; sub: string;
  sounds?: { t: number; s: string; v?: number }[]; typing?: [number, number];
};

function camAt(keys: Key[], t: number): [number, number, number] {
  if (t <= keys[0][0]) return [keys[0][1], keys[0][2], keys[0][3]];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) {
      const p = INOUT((t - a[0]) / Math.max(0.001, b[0] - a[0]));
      return [a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p, a[3] + (b[3] - a[3]) * p];
    }
  }
  const z = keys[keys.length - 1];
  return [z[1], z[2], z[3]];
}

const W = 1504, H = 846, BAR = 40;
const recTrim = (r: Rec, pre: number) => Math.max(0, Math.round(r.from * 30 - pre * r.rate));

const RecView: React.FC<{ r: Rec; total: number; pre: number; idx: number }> = ({ r, total, pre, idx }) => {
  const frame = useCurrentFrame();
  const trimBefore = recTrim(r, pre);
  const trimAfter = Math.min(r.frames, Math.round(trimBefore + total * r.rate + 2));
  const t = (trimBefore + frame * r.rate) / 30;
  const [cx0, cy0, z] = camAt(r.keys, t);
  const cx = Math.min(1 - 0.5 / z, Math.max(0.5 / z, cx0)), cy = Math.min(1 - 0.5 / z, Math.max(0.5 / z, cy0));
  const tx = W / 2 - cx * W * z, ty = H / 2 - cy * H * z;
  const dir = idx % 2 ? 1 : -1;
  const ry = dir * interpolate(frame, [0, total], [8, 3.5]);
  const rx = interpolate(frame, [0, total], [5, 2.5]);
  const push = interpolate(frame, [0, total], [0.965, 1]);
  const body = (
    <div style={{ width: W, height: H, overflow: "hidden", position: "relative", background: "#0D0C0B" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${z})` }}>
        <OffthreadVideo src={staticFile(`rec/${r.file}`)} trimBefore={trimBefore} trimAfter={trimAfter} playbackRate={r.rate} muted style={{ width: W, height: H }} />
        {(r.rings ?? []).map((g, i) => {
          const o = Math.min(io(t * 30, g.t0 * 30, g.t0 * 30 + 7), 1 - io(t * 30, g.t1 * 30 - 6, g.t1 * 30));
          if (o <= 0.001) return null;
          const col = g.color ?? C.ember;
          const grow = 1 + (1 - io(t * 30, g.t0 * 30, g.t0 * 30 + 10)) * 0.25;
          const pad = 8 / z;
          return (
            <div key={i} style={{
              position: "absolute", left: g.x * W - pad, top: g.y * H - pad, width: g.w * W + 2 * pad, height: g.h * H + 2 * pad,
              borderRadius: 12 / z, border: `${3 / z}px solid ${col}`, opacity: o, transform: `scale(${grow})`,
              boxShadow: `0 0 ${26 / z}px ${col}, inset 0 0 ${18 / z}px ${col}55, 0 0 0 4000px rgba(5,4,4,.55)`,
            }} />
          );
        })}
      </div>
    </div>
  );
  return (
    <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: "50% 42%" }}>
      <div style={{ position: "absolute", left: (1920 - W) / 2, top: 34, width: W, transformStyle: "preserve-3d", transform: `rotateY(${ry}deg) rotateX(${rx}deg) scale(${push})` }}>
        <div style={{ position: "absolute", left: 120, right: 120, top: 140, height: H - 60, borderRadius: 60, background: "rgba(255,107,53,.13)", filter: "blur(90px)" }} />
        <div style={{ position: "relative", borderRadius: 20, overflow: "hidden", background: "#0D0C0B", border: "1px solid rgba(244,241,234,.10)", boxShadow: "0 90px 170px -50px rgba(0,0,0,.95), 0 30px 60px -30px rgba(0,0,0,.8)" }}>
          <div style={{ height: BAR, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", borderBottom: "1px solid rgba(244,241,234,.06)", background: "#111010" }}>
            <div style={{ position: "absolute", left: 18, display: "flex", gap: 8 }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 11, height: 11, borderRadius: 11, background: "rgba(244,241,234,.13)" }} />)}</div>
            <span style={{ fontFamily: MONO, fontSize: 17, color: "#8F8A83" }}>{r.url}</span>
          </div>
          {body}
          <Sweep f={frame} a={0} b={26} opacity={0.12} />
        </div>
        <div style={{ position: "absolute", left: 0, top: BAR + H + 14, width: W, height: 190, overflow: "hidden", opacity: 0.14, WebkitMaskImage: "linear-gradient(to bottom, #000, transparent)", maskImage: "linear-gradient(to bottom, #000, transparent)", borderRadius: 20 }}>
          <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "0 0", transform: `translateY(${H}px) scaleY(-1)`, filter: "blur(4px)" }}>{body}</div>
        </div>
      </div>
      <Sub text={r.sub} total={total} />
    </AbsoluteFill>
  );
};

/** Sound cues of a recording, from clip seconds to frames of its sequence. */
const recSounds = (r: Rec, pre: number, total: number): Sfx[] => {
  const tb = recTrim(r, pre);
  const at = (t: number) => (t * 30 - tb) / r.rate;
  const out: Sfx[] = (r.sounds ?? []).map((x) => ({ f: at(x.t), s: x.s, v: x.v }));
  if (r.typing) for (let f = Math.max(0, at(r.typing[0])); f < Math.min(total, at(r.typing[1])); f += 3) out.push({ f, s: "key", v: 0.14 });
  return out.filter((x) => x.f >= 0 && x.f < total);
};

/* ---------- motion scenes ---------- */

const KITS = [
  { src: "kit-paper.jpg", name: "Paper", dot: "#E0632A" },
  { src: "kit-midnight.jpg", name: "Midnight", dot: "#3DDC97" },
  { src: "kit-neon.jpg", name: "Neon", dot: "#FF3D9A" },
  { src: "kit-forest.jpg", name: "Forest", dot: "#F2C14E" },
  { src: "kit-signal.jpg", name: "Signal", dot: "#0057FF" },
];

/* ---------- the wall: every real export at once ---------- */

const WIDE = [
  ...Array.from({ length: 20 }, (_, i) => `wall/w${String(i).padStart(2, "0")}-${["midnight", "paper", "neon", "forest", "signal"][i % 5]}.jpg`),
  "kit-neon.jpg", "kit-paper.jpg", "kit-midnight.jpg", "kit-forest.jpg", "kit-signal.jpg", "kit-lumeo.jpg",
];

const KIT5 = ["midnight", "paper", "neon", "forest", "signal"];
/** Neighbours differ in kit (dark and light alternate) and in sentence; the fifth sentence is the v2 news. */
const wallTile = (r: number, c: number) => {
  const k = (c * 2 + r * 3 + 2) % 5, n = (r + c) % 5;
  return n === 4 ? `kit-${KIT5[k]}.jpg` : `wall/w${String(n * 5 + k).padStart(2, "0")}-${KIT5[k]}.jpg`;
};

/** A 3D floor of real exports gliding past the camera, lit by a slow sunset sweep. `travel` is how far it has moved. */
const Wall: React.FC<{ travel: number; sweep: number }> = ({ travel, sweep }) => {
  const TW = 560, TH = 315, G = 30, COLS = 7, ROWS = 9;
  const gw = COLS * (TW + G), gh = ROWS * (TH + G);
  const tiles = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const src = wallTile(r, c);
    const y = r * (TH + G) + (c % 2 ? TH / 2 : 0) - (((travel * (c % 2 ? 1.12 : 1)) % (TH + G)) + (TH + G)) % (TH + G);
    tiles.push(
      <Img key={`${r}-${c}`} src={v2(src)} style={{ position: "absolute", left: c * (TW + G), top: y, width: TW, height: TH, borderRadius: 14, boxShadow: "0 30px 60px -20px rgba(0,0,0,.8), 0 0 0 1px rgba(255,255,255,.06)" }} />,
    );
  }
  return (
    <AbsoluteFill style={{ perspective: 1700, perspectiveOrigin: "50% 20%" }}>
      <div style={{ position: "absolute", left: 960 - gw / 2, top: 540 - gh / 2 + 120, width: gw, height: gh, transformStyle: "preserve-3d", transform: "rotateX(46deg) rotateZ(-17deg) scale(1.18)" }}>
        {tiles}
        <div style={{ position: "absolute", inset: 0, background: `linear-gradient(115deg, transparent ${sweep * 100 - 16}%, rgba(255,214,170,.16) ${sweep * 100}%, transparent ${sweep * 100 + 16}%)`, mixBlendMode: "screen" }} />
      </div>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 75% 70% at 50% 58%, transparent 40%, ${GROUND} 100%), linear-gradient(to bottom, ${GROUND} 0%, transparent 22%)` }} />
    </AbsoluteFill>
  );
};

/** Frame 0 is a wall of real exports in motion; at 2 s it dims and the burst lands with the title. */
const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const travel = 900 * (1 - Math.exp(-f / 40)) + f * 2;
  const dim = io(f, 48, 70);
  const land = io(f, 60, 80);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: 1 - dim * 0.78, filter: dim > 0 ? `blur(${dim * 7}px)` : undefined }}>
        <Wall travel={travel} sweep={io(f, 0, 60, -0.2, 1.2, Easing.linear)} />
      </AbsoluteFill>
      {f >= 58 ? (
        <AbsoluteFill style={{ opacity: land, transform: `scale(${0.7 + 0.3 * land})`, transformOrigin: "960px 300px" }}>
          <ChromeBurst size={330} y={300} />
        </AbsoluteFill>
      ) : null}
      <div style={{ position: "absolute", left: 0, right: 0, top: 500, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <div style={{ opacity: io(f, 66, 82), transform: `translateY(${(1 - io(f, 66, 82)) * 24}px)` }}><Serif text="Every post, on brand." accent="on brand." size={132} /></div>
        <div style={{ opacity: io(f, 76, 92) }}><Italic text="A brand studio for teams that post every day." size={50} /></div>
        <div style={{ display: "flex", gap: 14, marginTop: 22, opacity: io(f, 86, 100) }}><Chip text="lumeo.technology/studio" dot /><Chip text="Studio · Design · Proof" /></div>
      </div>
    </AbsoluteFill>
  );
};

type Tile = { src: string; w: number };
const ROW_H = 250;
const MARQUEE: Tile[][] = [
  [...Array.from({ length: 10 }, (_, i) => ({ src: WIDE[i], w: 444 })), { src: "wall/s0-square.jpg", w: 250 }].sort((a, b) => (a.src.length * 7) % 5 - (b.src.length * 7) % 5),
  [{ src: "fmt-header.jpg", w: 750 }, { src: "wall/s1-story.jpg", w: 141 }, { src: "kit-neon.jpg", w: 444 }, { src: "fmt-square.jpg", w: 250 }, { src: "fmt-link.jpg", w: 476 }, { src: "wall/s3-story.jpg", w: 141 }, { src: "kit-forest.jpg", w: 444 }, { src: "wall/s2-square.jpg", w: 250 }, { src: "kit-paper.jpg", w: 444 }, { src: "fmt-story.jpg", w: 141 }],
  [...Array.from({ length: 10 }, (_, i) => ({ src: WIDE[10 + i], w: 444 }))],
];
/** Three rows of real exports, every shape Studio makes, sliding past in opposite directions. */
const Marquee: React.FC = () => {
  const f = useCurrentFrame();
  const SPEED = [5.5, -4.5, 6.5];
  return (
    <AbsoluteFill style={{ perspective: 2000 }}>
      <div style={{ position: "absolute", left: -200, top: 96, width: 2320, transform: "rotateY(-9deg) rotateX(4deg)", transformStyle: "preserve-3d" }}>
        {MARQUEE.map((row, ri) => {
          const items = [...row, ...row, ...row];
          const rowW = row.reduce((a, t) => a + t.w + 24, 0);
          const x = (((SPEED[ri] * f + ri * 260) % rowW) + rowW) % rowW;
          let acc = 0;
          return (
            <div key={ri} style={{ position: "relative", height: ROW_H, marginBottom: 26 }}>
              {items.map((t, i) => {
                const left = acc - x - (SPEED[ri] < 0 ? rowW : 0);
                acc += t.w + 24;
                return <Img key={i} src={v2(t.src)} style={{ position: "absolute", left, top: 0, width: t.w, height: ROW_H, objectFit: "cover", borderRadius: 12, boxShadow: "0 30px 60px -24px rgba(0,0,0,.85), 0 0 0 1px rgba(255,255,255,.06)" }} />;
              })}
            </div>
          );
        })}
        <Sweep f={f} a={4} b={70} opacity={0.12} />
      </div>
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${GROUND} 0%, transparent 14%, transparent 86%, ${GROUND} 100%)` }} />
      <Sub text="Updates, releases, docs, events: every post, on brand." total={90} />
    </AbsoluteFill>
  );
};

/** The Neon kit's tokens (logo, four colors, two typefaces) land one by one, then fly into the visual they make. */
const KitAssemble: React.FC = () => {
  const f = useCurrentFrame();
  const fly = io(f, 62, 90, 0, 1, INOUT);
  const card = io(f, 74, 98);
  const pop = (a: number) => ({ o: io(f, a, a + 8), s: 0.7 + 0.3 * io(f, a, a + 12, 0, 1, Easing.bezier(0.34, 1.56, 0.64, 1)) });
  const tok = (a: number, x: number, y: number, tx: number, ty: number, ts: number, node: React.ReactNode, w: number, h: number, key: string) => {
    const p = pop(a);
    const cx = x + (tx - x) * fly, cy = y + (ty - y) * fly;
    return (
      <div key={key} style={{ position: "absolute", left: cx - w / 2, top: cy - h / 2, width: w, height: h, opacity: p.o * (1 - io(f, 84, 94)), transform: `scale(${p.s * (1 + (ts - 1) * fly)})` }}>{node}</div>
    );
  };
  const COLORS = ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"];
  const label = (t: string) => <div style={{ fontFamily: MONO, fontSize: 24, color: SOFT, textAlign: "center", marginTop: 16 }}>{t}</div>;
  return (
    <AbsoluteFill>
      {card > 0 ? (
        <div style={{ position: "absolute", left: 320, top: 150, width: 1280, height: 720, opacity: card, transform: `scale(${0.9 + 0.1 * card})` }}>
          <Card src={v2("kit-neon.jpg")} w={1280} h={720} />
          <div style={{ position: "absolute", inset: 0, borderRadius: 18, overflow: "hidden" }}><Sweep f={f} a={92} b={118} opacity={0.2} /></div>
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 0, right: 0, top: 84, display: "flex", justifyContent: "center", opacity: io(f, 96, 108) }}><Chip text="Neon kit · locked once, used on every post" dot /></div>
      {tok(4, 330, 430, 444, 254, 0.36, (
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 220, height: 220, borderRadius: 40, background: "#120B2E", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 1px rgba(255,255,255,.1), 0 30px 80px -20px rgba(255,61,154,.5)" }}><Img src={v2("neon.svg")} style={{ width: 150, height: 150 }} /></div>
          {label("logo")}
        </div>
      ), 220, 280, "logo")}
      {COLORS.map((c, n) => tok(16 + n * 5, 640 + n * 160, 430, 960, 510, 0.2, (
        <div style={{ textAlign: "center" }}>
          <div style={{ width: 128, height: 128, borderRadius: 128, background: c, margin: "0 auto", boxShadow: `0 0 0 1px rgba(255,255,255,.14), 0 0 60px ${c}66` }} />
          {label(c)}
        </div>
      ), 150, 190, c))}
      {tok(40, 1460, 400, 700, 560, 0.5, (
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, lineHeight: 1, color: CREAM, letterSpacing: "-0.04em" }}>Aa</div>
          {label("Bricolage Grotesque")}
        </div>
      ), 360, 210, "display")}
      {tok(46, 1460, 580, 640, 680, 0.5, (
        <div style={{ textAlign: "center" }}>
          <div style={{ fontFamily: MONO, fontSize: 64, lineHeight: 1, color: CREAM }}>Aa 0123</div>
          {label("JetBrains Mono")}
        </div>
      ), 360, 120, "mono")}
      <Sub text="Lock your logo, colors and type once." total={120} />
    </AbsoluteFill>
  );
};

/** The same news in five ready-made kits, a 3D stack that flips one card away every beat and a half. */
const KitStack: React.FC = () => {
  const f = useCurrentFrame();
  const FL = [16, 40, 64, 88];
  const prog = FL.reduce((a, s) => a + io(f, s, s + 14, 0, 1, INOUT), 0);
  const cw = 1200, ch = 675;
  const front = Math.min(KITS.length - 1, Math.round(prog));
  return (
    <AbsoluteFill style={{ perspective: 2400, perspectiveOrigin: "50% 40%" }}>
      {KITS.map((k, i) => {
        const rel = i - prog;
        if (rel < -1) return null;
        const gone = Math.min(0, rel);
        const back = Math.max(0, rel);
        const tf = gone < 0
          ? `translateX(${gone * 900}px) translateZ(${-gone * 120}px) rotateY(${gone * -75}deg)`
          : `translateZ(${-back * 170}px) translateY(${-back * 50}px)`;
        return (
          <div key={k.name} style={{ position: "absolute", left: 960 - cw / 2, top: 470 - ch / 2, width: cw, height: ch, zIndex: 100 - Math.round(rel * 10), opacity: (1 + gone) * Math.max(0, 1 - back * 0.24), filter: `brightness(${1 - back * 0.28})`, transform: tf }}>
            <Card src={v2(k.src)} w={cw} h={ch} glow={rel < 0.5 ? 1 : 0.2} reflect={rel < 0.5} />
          </div>
        );
      })}
      <div style={{ position: "absolute", left: 0, right: 0, top: 860, display: "flex", justifyContent: "center", gap: 14 }}>
        {KITS.map((k, i) => (
          <div key={k.name} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, padding: "10px 18px", borderRadius: 999, color: i === front ? CREAM : "#6F6A64", border: `1px solid ${i === front ? "rgba(244,241,234,.3)" : "rgba(244,241,234,.08)"}`, background: i === front ? "rgba(244,241,234,.07)" : "transparent" }}>
            <span style={{ width: 10, height: 10, borderRadius: 10, background: k.dot, opacity: i === front ? 1 : 0.4 }} />{k.name}
          </div>
        ))}
      </div>
      <Sub text="The same news, in every kit in your library." total={120} />
    </AbsoluteFill>
  );
};

const FORMATS = [
  { src: "fmt-post.jpg", name: "Post image", px: "1600 × 900", w: 1200, h: 675 },
  { src: "fmt-square.jpg", name: "Square post", px: "1080 × 1080", w: 700, h: 700 },
  { src: "fmt-header.jpg", name: "X banner", px: "1500 × 500", w: 1380, h: 460 },
  { src: "fmt-link.jpg", name: "Link preview", px: "1200 × 630", w: 1160, h: 609 },
];
/** One visual, its frame morphing from format to format while the layout inside crossfades. */
const FormatMorph: React.FC = () => {
  const f = useCurrentFrame();
  const M = [24, 54, 84];
  const s = M.reduce((a, m) => a + io(f, m, m + 16, 0, 1, INOUT), 0);
  const a = Math.min(FORMATS.length - 1, Math.floor(s)), b = Math.min(FORMATS.length - 1, a + 1), p = s - a;
  const w = FORMATS[a].w + (FORMATS[b].w - FORMATS[a].w) * p, h = FORMATS[a].h + (FORMATS[b].h - FORMATS[a].h) * p;
  const cy = 470;
  const cur = FORMATS[Math.round(s)];
  return (
    <AbsoluteFill style={{ perspective: 2200 }}>
      <div style={{ position: "absolute", left: 960 - w / 2, top: cy - h / 2, width: w, height: h, transform: "rotateX(6deg)" }}>
        <div style={{ position: "absolute", inset: "10% 8% -6% 8%", borderRadius: 60, background: SUNSET, opacity: 0.2, filter: "blur(70px)" }} />
        <div style={{ position: "absolute", inset: 0, borderRadius: 16, overflow: "hidden", boxShadow: "0 60px 120px -40px rgba(0,0,0,.9), 0 0 0 1px rgba(244,241,234,.1)", background: "#0A0A0A" }}>
          <Img src={v2(FORMATS[a].src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 1 - p }} />
          {b !== a ? <Img src={v2(FORMATS[b].src)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: p }} /> : null}
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 860, display: "flex", justifyContent: "center", gap: 14 }}>
        {FORMATS.map((x) => (
          <div key={x.name} style={{ fontFamily: MONO, fontSize: 24, padding: "10px 18px", borderRadius: 999, color: x === cur ? CREAM : "#6F6A64", border: `1px solid ${x === cur ? "rgba(244,241,234,.3)" : "rgba(244,241,234,.08)"}`, background: x === cur ? "rgba(244,241,234,.07)" : "transparent" }}>
            {x.name} <span style={{ color: x === cur ? SOFT : "#55514C" }}>{x.px}</span>
          </div>
        ))}
      </div>
      <Sub text="One visual, laid out for every X format." total={120} />
    </AbsoluteFill>
  );
};

const CHECKS = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];
const TICKS = CHECKS.map((_, i) => 10 + i * BEAT);
/** The six checks tick in on the beat while a scan line crosses the visual, then 6/6 locks. */
const SixChecks: React.FC = () => {
  const f = useCurrentFrame();
  const badge = io(f, 100, 112, 0, 1, Easing.bezier(0.34, 1.56, 0.64, 1));
  const scan = io(f, 6, 96, 0, 1, Easing.linear);
  return (
    <AbsoluteFill style={{ perspective: 2000 }}>
      <div style={{ position: "absolute", left: 130, top: 250, width: 800, height: 450, transform: "rotateY(14deg)" }}>
        <Card src={v2("fmt-post.jpg")} w={800} h={450} />
        <div style={{ position: "absolute", inset: 0, borderRadius: 12, overflow: "hidden" }}>
          <div style={{ position: "absolute", top: 0, bottom: 0, left: `${scan * 100}%`, width: 3, background: GREEN, boxShadow: `0 0 24px ${GREEN}, 0 0 60px ${GREEN}`, opacity: f < 98 ? 0.9 : 0 }} />
          <div style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: `${scan * 100}%`, background: "rgba(61,220,151,.06)" }} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 1040, top: 200, width: 760 }}>
        {CHECKS.map((c, i) => {
          const p = io(f, TICKS[i], TICKS[i] + 8);
          const sw = io(f, TICKS[i], TICKS[i] + 14, 0, 1, INOUT);
          return (
            <div key={c} style={{ position: "relative", display: "flex", alignItems: "center", gap: 26, height: 84, padding: "0 24px", marginBottom: 10, borderRadius: 18, overflow: "hidden", background: `rgba(244,241,234,${0.03 + 0.03 * p})`, border: `1px solid rgba(244,241,234,${0.06 + 0.08 * p})` }}>
              <div style={{ width: 46, height: 46, borderRadius: 46, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", border: `2px solid ${p > 0 ? GREEN : "rgba(244,241,234,.25)"}`, background: `rgba(61,220,151,${p})`, boxShadow: p > 0 ? `0 0 ${24 * p}px ${GREEN}88` : "none" }}>
                <CheckMark p={io(f, TICKS[i] + 2, TICKS[i] + 10)} size={30} />
              </div>
              <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 40, color: p > 0 ? CREAM : "#77716A" }}>{c}</div>
              <div style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 24, color: GREEN, opacity: p }}>pass</div>
              {f >= TICKS[i] && f <= TICKS[i] + 16 ? <div style={{ position: "absolute", inset: 0, background: `linear-gradient(100deg, transparent ${sw * 120 - 30}%, rgba(255,236,220,.22) ${sw * 120 - 10}%, transparent ${sw * 120 + 10}%)` }} /> : null}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 130, top: 740, width: 800, display: "flex", justifyContent: "center", opacity: Math.min(1, badge * 1.4), transform: `scale(${0.6 + 0.4 * badge})` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: MONO, fontWeight: 500, fontSize: 38, color: "#07140E", padding: "14px 30px", borderRadius: 999, background: GREEN, boxShadow: `0 0 40px ${GREEN}99, 0 0 90px ${GREEN}55` }}>
          <CheckMark p={1} size={34} />6/6 checks
        </div>
      </div>
      <Sub text="Six brand checks pass before anything exports." total={120} />
    </AbsoluteFill>
  );
};

/** The proof QR draws itself module by module, a scan line reads it, and the figure from the chain locks. */
const QR = { x: 1323, y: 648, s: 180 }; // the QR in weth.png (1600 x 900)
const QrScan: React.FC = () => {
  const f = useCurrentFrame();
  const N = 20, size = 440, cell = size / N, k = size / QR.s;
  const left = 300, top = 220;
  const scan = io(f, 34, 56, 0, 1, INOUT);
  const exact = "0.238692532660175947 WETH";
  const shown = Math.round(io(f, 52, 66, 0, exact.length, Easing.linear));
  const lock = io(f, 70, 80, 0, 1, Easing.bezier(0.34, 1.56, 0.64, 1));
  const tiles = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const at = 2 + ((r + c) / (2 * N - 2)) * 22 + rnd(r * N + c, 9) * 6;
    const p = io(f, at, at + 5);
    if (p <= 0) continue;
    tiles.push(<div key={`${r}-${c}`} style={{ position: "absolute", left: c * cell, top: r * cell, width: cell + 0.6, height: cell + 0.6, opacity: p, transform: `scale(${0.4 + 0.6 * p})`, backgroundImage: `url(${v2("weth.jpg")})`, backgroundSize: `${1600 * k}px ${900 * k}px`, backgroundPosition: `${-(QR.x * k + c * cell)}px ${-(QR.y * k + r * cell)}px` }} />);
  }
  const br = io(f, 24, 34);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: left - 30, top: top - 30, width: size + 60, height: size + 60, borderRadius: 30, background: SUNSET, opacity: 0.16, filter: "blur(60px)" }} />
      <div style={{ position: "absolute", left, top, width: size, height: size, borderRadius: 10, overflow: "hidden" }}>
        {tiles}
        {f >= 34 && f <= 60 ? <div style={{ position: "absolute", left: 0, right: 0, top: scan * size - 2, height: 4, background: GREEN, boxShadow: `0 0 26px ${GREEN}, 0 0 70px ${GREEN}` }} /> : null}
        {f >= 34 ? <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: scan * size, background: "rgba(61,220,151,.10)", opacity: 1 - io(f, 58, 70) }} /> : null}
      </div>
      {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => (
        <div key={`${a}${b}`} style={{ position: "absolute", left: left - 26 + a * (size + 52) - (a ? 52 : 0), top: top - 26 + b * (size + 52) - (b ? 52 : 0), width: 52, height: 52, opacity: br,
          borderTop: b ? "none" : `4px solid ${C.ember}`, borderBottom: b ? `4px solid ${C.ember}` : "none", borderLeft: a ? "none" : `4px solid ${C.ember}`, borderRight: a ? `4px solid ${C.ember}` : "none",
          borderRadius: `${!a && !b ? 14 : 0}px ${a && !b ? 14 : 0}px ${a && b ? 14 : 0}px ${!a && b ? 14 : 0}px` }} />
      ))}
      <div style={{ position: "absolute", left: 900, top: 250, width: 900 }}>
        <div style={{ fontFamily: MONO, fontSize: 24, letterSpacing: "0.12em", color: GREEN, opacity: io(f, 44, 54) }}>READ AGAIN FROM ROBINHOOD CHAIN</div>
        <div style={{ fontFamily: MONO, fontSize: 40, color: "#CFC8BF", marginTop: 26, height: 50, opacity: 1 - io(f, 68, 76) * 0.55 }}>{exact.slice(0, shown)}</div>
        <div style={{ fontFamily: TEXT, fontSize: 28, color: SOFT, marginTop: 34, opacity: io(f, 64, 72) }}>The figure on the image must read</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, lineHeight: 1.05, color: CREAM, letterSpacing: "-0.03em", opacity: Math.min(1, lock * 1.5), transform: `scale(${1.15 - 0.15 * lock})`, transformOrigin: "0 50%", textShadow: `0 0 ${40 * lock}px rgba(61,220,151,.35)` }}>0.23 WETH</div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12, marginTop: 26, fontFamily: MONO, fontSize: 28, color: "#07140E", padding: "10px 24px", borderRadius: 999, background: GREEN, boxShadow: `0 0 40px ${GREEN}88`, opacity: io(f, 76, 84) }}>
          <CheckMark p={io(f, 78, 86)} size={28} />minted, block 134,286,745
        </div>
      </div>
      <Sub text="The QR on the image leads to its proof." total={90} />
    </AbsoluteFill>
  );
};

const CardScene: React.FC<{ line: string; sub?: string; total: number }> = ({ line, sub }) => {
  const f = useCurrentFrame();
  const words = line.split(" ");
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", gap: 26 }}>
      <div style={{ display: "flex", gap: 30 }}>
        {words.map((w, i) => {
          const o = io(f, 2 + i * 3, 12 + i * 3);
          return <div key={i} style={{ opacity: o, transform: `translateY(${(1 - o) * 26}px)`, filter: `blur(${(1 - o) * 8}px)` }}><Serif text={w} size={110} /></div>;
        })}
      </div>
      {sub ? <div style={{ opacity: io(f, 14, 26) }}><Italic text={sub} size={50} /></div> : null}
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame();
  const land = io(f, 0, 22);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: land, transform: `scale(${0.7 + 0.3 * land})`, transformOrigin: "960px 290px" }}><ChromeBurst size={330} y={290} /></AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 492, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <div style={{ opacity: io(f, 8, 24), transform: `translateY(${(1 - io(f, 8, 24)) * 22}px)` }}><Serif text="One brand. Every post. Proven." accent="Proven." size={120} /></div>
        <div style={{ opacity: io(f, 18, 34) }}><Italic text="A brand studio for teams that post every day." size={50} /></div>
        <div style={{ display: "flex", gap: 14, marginTop: 22, opacity: io(f, 28, 44) }}><Chip text="lumeo.technology/studio" dot /><Chip text={`CA ${CA}`} /></div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- the script, in beats ---------- */

type Motion = { kind: "hook" | "wall" | "kit" | "stack" | "formats" | "checks" | "qr" | "end" };
type CardS = { kind: "card"; line: string; sub?: string };
type Scene = (Rec | Motion | CardS) & { beats: number; cut?: boolean; sfx?: Sfx[] };

const A = (file: string) => `demo2/${file}`;
const SCENES: Scene[] = [
  { kind: "hook", beats: 8, sfx: [{ f: 0, s: "riser", v: 0.32 }, { f: 2, s: "whoosh", v: 0.25 }, { f: 60, s: "boom", v: 0.85 }] },
  { kind: "kit", beats: 8, sfx: [4, 16, 21, 26, 31, 40, 46].map((f) => ({ f, s: "tick", v: 0.28 })).concat([{ f: 60, s: "whoosh", v: 0.35 }, { f: 90, s: "lock", v: 0.3 }]) },
  {
    kind: "rec", beats: 6, file: A("v-ai.mp4"), frames: 871, from: 5.6, rate: 1.75, url: "lumeo.technology/studio", sub: "Write one sentence about your news.",
    keys: [[5.6, 0.857, 0.39, 2.5], [9.6, 0.857, 0.41, 2.5], [10.8, 0.857, 0.45, 2.3]],
    rings: [{ t0: 9.3, t1: 10.9, x: 0.748, y: 0.467, w: 0.218, h: 0.05, color: C.ember }],
    typing: [5.75, 8.0], sounds: [{ t: 10.73, s: "click", v: 0.5 }],
  },
  {
    kind: "rec", beats: 6, file: A("v-ai.mp4"), frames: 871, from: 20.8, rate: 2.0, url: "lumeo.technology/studio", sub: "Lumeo's AI art director answers with three directions.",
    keys: [[20.8, 0.855, 0.58, 2.1], [24.9, 0.855, 0.74, 2.1], [25.5, 0.855, 0.74, 2.1], [26.2, 0.38, 0.21, 2.5]],
    rings: [{ t0: 26.1, t1: 27.0, x: 0.275, y: 0.115, w: 0.215, h: 0.18, color: C.ember }],
    sounds: [{ t: 25.31, s: "click", v: 0.5 }, { t: 25.6, s: "whoosh", v: 0.2 }],
  },
  { kind: "stack", beats: 8, sfx: [16, 40, 64, 88].map((f) => ({ f, s: "flip", v: 0.5 })) },
  { kind: "formats", beats: 8, sfx: [24, 54, 84].map((f) => ({ f, s: "flip", v: 0.45 })) },
  { kind: "checks", beats: 8, sfx: TICKS.map((f) => ({ f, s: "tick", v: 0.38 })).concat([{ f: 6, s: "scan", v: 0.12 }, { f: 100, s: "lock", v: 0.45 }]) },
  {
    kind: "rec", beats: 5, file: "b9-autofix.mp4", frames: 527, from: 12.2, rate: 1.1, url: "lumeo.technology/design", sub: "In Design, Auto-fix puts a broken frame back on brand.",
    keys: [[12.2, 0.45, 0.74, 2.0], [13.1, 0.45, 0.74, 2.0], [14.0, 0.45, 0.72, 1.9]],
    rings: [{ t0: 13.3, t1: 15.0, x: 0.285, y: 0.645, w: 0.34, h: 0.15, color: GREEN }],
    sounds: [{ t: 12.8, s: "click", v: 0.45 }, { t: 13.25, s: "lock", v: 0.3 }],
  },
  { kind: "wall", beats: 6, sfx: [{ f: 0, s: "whoosh", v: 0.35 }] },
  { kind: "card", beats: 4, line: "When the news is onchain,", sub: "the proof travels with the post." },
  {
    kind: "rec", beats: 4, file: A("v-tx.mp4"), frames: 449, from: 5.3, rate: 1.6, url: "lumeo.technology/try", sub: "Paste a Robinhood Chain transaction.",
    keys: [[5.3, 0.22, 0.31, 2.6], [7.5, 0.22, 0.31, 2.6], [8.3, 0.19, 0.42, 2.4]],
    sounds: [{ t: 5.49, s: "click", v: 0.45 }, { t: 8.2, s: "click", v: 0.5 }], typing: [5.6, 6.3],
  },
  {
    kind: "rec", beats: 6, cut: true, file: A("v-tx.mp4"), frames: 449, from: 9.75, rate: 1.4, url: "lumeo.technology/try", sub: "The exact figure comes from the chain, with a proof QR.",
    keys: [[9.75, 0.66, 0.51, 1.5], [10.5, 0.55, 0.51, 2.3], [12.0, 0.55, 0.51, 2.3], [12.7, 0.856, 0.676, 2.7]],
    rings: [{ t0: 10.4, t1: 12.2, x: 0.425, y: 0.46, w: 0.25, h: 0.085, color: C.ember }, { t0: 12.6, t1: 14.0, x: 0.827, y: 0.622, w: 0.064, h: 0.112, color: GREEN }],
    sounds: [{ t: 10.45, s: "tick", v: 0.3 }, { t: 12.65, s: "tick", v: 0.3 }],
  },
  { kind: "qr", beats: 6, sfx: [{ f: 34, s: "scan", v: 0.35 }, { f: 72, s: "lock", v: 0.5 }].concat(Array.from({ length: 7 }, (_, i) => ({ f: 52 + i * 2, s: "key", v: 0.12 }))) },
  {
    kind: "rec", beats: 6, file: A("v-proof.mp4"), frames: 268, from: 4.45, rate: 1.2, url: "lumeo.technology/p", sub: "Anyone who scans it sees the transaction read again.",
    keys: [[4.45, 0.42, 0.4, 1.7], [5.1, 0.33, 0.53, 2.5], [6.4, 0.33, 0.53, 2.5], [7.1, 0.44, 0.69, 2.7]],
    rings: [{ t0: 5.1, t1: 6.6, x: 0.252, y: 0.495, w: 0.15, h: 0.075, color: C.ember }, { t0: 7.0, t1: 8.2, x: 0.376, y: 0.68, w: 0.142, h: 0.04, color: GREEN }],
  },
  {
    kind: "rec", beats: 6, file: A("v-check.mp4"), frames: 847, from: 19.9, rate: 1.0, url: "lumeo.technology/check", sub: "Drop the image on /check, and it matches the chain.",
    keys: [[19.9, 0.3, 0.7, 1.8], [20.5, 0.3, 0.7, 1.8], [21.1, 0.775, 0.82, 2.4]],
    rings: [{ t0: 20.95, t1: 23.0, x: 0.634, y: 0.768, w: 0.281, h: 0.115, color: GREEN }],
    sounds: [{ t: 20.65, s: "lock", v: 0.45 }],
  },
  {
    kind: "rec", beats: 6, cut: true, file: A("v-check.mp4"), frames: 847, from: 24.4, rate: 1.0, url: "lumeo.technology/check", sub: "Change one digit, and Lumeo catches it.",
    keys: [[24.4, 0.21, 0.68, 2.3], [25.4, 0.21, 0.68, 2.3], [26.0, 0.775, 0.84, 2.4]],
    rings: [{ t0: 24.9, t1: 25.7, x: 0.1, y: 0.632, w: 0.25, h: 0.09, color: RED }, { t0: 26.0, t1: 27.5, x: 0.634, y: 0.768, w: 0.281, h: 0.176, color: RED }],
    sounds: [{ t: 24.88, s: "deny", v: 0.5 }],
  },
  { kind: "card", beats: 4, line: "Wherever you work.", sub: "Studio, Design, the desktop app and 3D video." },
  {
    kind: "rec", beats: 4, file: "b25-taskbar.mp4", frames: 1020, from: 5.0, rate: 2.0, url: "Lumeo · desktop app", sub: "Install it as an app, with Studio and Design on the taskbar.",
    keys: [[5.0, 0.7, 0.74, 2.0], [9.0, 0.76, 0.8, 2.3]],
  },
  {
    kind: "rec", beats: 5, file: "design-3d.mp4", frames: 150, from: 0.3, rate: 1.6, url: "lumeo.technology/design", sub: "Export any frame as a 3D video.",
    keys: [[0.3, 0.5, 0.5, 1.0], [4.3, 0.5, 0.5, 1.12]],
  },
  { kind: "card", beats: 4, line: "Coming next:", sub: "what you ship becomes a post on its own." },
  { kind: "end", beats: 10, sfx: [{ f: 0, s: "boom", v: 0.7 }] },
];

const LENS = SCENES.map((s) => s.beats * BEAT);
const STARTS = LENS.reduce<number[]>((a, _, i) => [...a, i === 0 ? 0 : a[i - 1] + LENS[i - 1]], []);
export const DEMO2_FRAMES = STARTS[STARTS.length - 1] + LENS[LENS.length - 1];
const preOf = (i: number) => (i > 0 && !SCENES[i].cut ? OV : 0);
const postOf = (i: number) => (i < SCENES.length - 1 && !SCENES[i + 1].cut ? OV : 0);

/** Soft cuts: the outgoing scene blurs and lifts away while the next one settles in, both centered on the beat. */
const Shell: React.FC<{ pre: number; post: number; total: number; children: React.ReactNode }> = ({ pre, post, total, children }) => {
  const f = useCurrentFrame();
  const a = pre ? io(f, 0, pre * 2) : 1;
  const b = post ? 1 - io(f, total - post * 2, total, 0, 1, Easing.in(Easing.quad)) : 1;
  const o = Math.min(a, b);
  const flash = pre ? 0 : Math.max(0, 1 - f / 4) * 0.1;
  return (
    <AbsoluteFill style={{ opacity: o, filter: o < 1 ? `blur(${(1 - o) * 10}px)` : undefined, transform: `scale(${a < 1 ? 1.04 - 0.04 * a : b < 1 ? 0.97 + 0.03 * b : 1})` }}>
      {children}
      {flash > 0 ? <AbsoluteFill style={{ background: `rgba(255,240,228,${flash})` }} /> : null}
    </AbsoluteFill>
  );
};

const render = (s: Scene, total: number, pre: number, idx: number) => {
  switch (s.kind) {
    case "rec": return <RecView r={s} total={total} pre={pre} idx={idx} />;
    case "card": return <CardScene line={s.line} sub={s.sub} total={total} />;
    case "hook": return <Hook />;
    case "wall": return <Marquee />;
    case "kit": return <KitAssemble />;
    case "stack": return <KitStack />;
    case "formats": return <FormatMorph />;
    case "checks": return <SixChecks />;
    case "qr": return <QrScan />;
    case "end": return <End />;
  }
};

export const Demo2: React.FC = () => (
  <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
    <Ground2 />
    <Bokeh />
    {SCENES.map((s, i) => {
      const pre = preOf(i), post = postOf(i), total = pre + LENS[i] + post;
      const own: Sfx[] = (s.sfx ?? []).map((x) => ({ ...x, f: x.f + pre }));
      const rec: Sfx[] = s.kind === "rec" ? recSounds(s, pre, total) : [];
      const cutSound: Sfx[] = i === 0 ? [] : s.cut ? [{ f: 0, s: "click", v: 0.28 }] : s.kind === "card" || s.kind === "end" ? [{ f: 0, s: "whoosh", v: 0.3 }] : [];
      return (
        <Sequence key={i} from={STARTS[i] - pre} durationInFrames={total}>
          <Shell pre={pre} post={post} total={total}>{render(s, total, pre, i)}</Shell>
          <Sounds list={[...own, ...rec, ...cutSound]} />
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
