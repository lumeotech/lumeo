import React from "react";
import { AbsoluteFill, Audio, Img, Loop, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { ALL, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * One design, every size: 25.2 s, 16:9. Export > Every size on the live /design editor, recorded in one take by
 * scripts/record-size-week.mjs (public/size-week/sizes.mp4 and the ZIP the live site gave, not committed). Its own look:
 * a violet-ink ground, a problem told by a post forced into the wrong shapes, the recording on the left with the words
 * in a column on the right, a cut that grows the next scene out of a frame changing shape (9:16, 1:1, 16:9), the four
 * MP4s from the downloaded ZIP side by side, and an end card set beside the four shapes. 100 BPM (lumeo-design-demo.wav):
 * every cut is on a beat of 18 frames.
 */
export const FPS = 30;
const T = { open: 108, make: 144, update: 162, zip: 108, files: 126, end: 108 };
export const EVERY_SIZE_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const WIPE = 16, GROUND = "#120C1A", CREAM = C.cream, MUTE = "#9C93A8";
const SIZES = [["1x1", 1, 1], ["4x5", 4, 5], ["9x16", 9, 16], ["16x9", 16, 9]] as const;
const sun: React.CSSProperties = { backgroundImage: ALL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };

/** View = [frame it is reached by, x, y, width] in the 1920 x 1080 recording; the camera eases from one to the next. */
export type View = [at: number, x: number, y: number, w: number];
/** A stretch of a recording, played at `rate` from second `from`, seen through a camera that moves between views. */
export const Rec: React.FC<{ src: string; from: number; rate: number; frames: number; w: number; h: number; views: View[] }> = ({ src, from, rate, frames, w, h, views }) => {
  const f = useCurrentFrame();
  let [, x, y, vw] = views[0];
  for (const [at, tx, ty, tw] of views.slice(1)) { const t = io(f, at, at + 22); x += (tx - x) * t; y += (ty - y) * t; vw += (tw - vw) * t; }
  const s = w / vw, start = Math.round(from * FPS);
  return (
    <div style={{ position: "relative", width: w, height: h, overflow: "hidden", background: "#0B0A0A" }}>
      <OffthreadVideo src={staticFile(src)} trimBefore={start} trimAfter={start + Math.ceil(frames * rate) + 4} playbackRate={rate} muted
        style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, transformOrigin: "0 0", transform: `scale(${s}) translate(${-x}px, ${-y}px)` }} />
    </div>
  );
};

const rise = (f: number, d: number): React.CSSProperties => ({ opacity: io(f, d, d + 12), transform: `translateY(${(1 - io(f, d, d + 18)) * 24}px)` });
/** A ratio drawn as a crisp outline, `h` px tall. */
const Shape: React.FC<{ r: readonly [number, number]; h: number; color: string; fill?: string }> = ({ r, h, color, fill = "transparent" }) => (
  <div style={{ width: (h * r[0]) / r[1], height: h, border: `2px solid ${color}`, borderRadius: 4, background: fill, boxSizing: "border-box" }} />
);

/** Frame 0 is the thumbnail: the post already forced into three wrong shapes. From frame 22 the coin turns and the shapes strain. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), strain = io(f, 24, 44), H = 400;
  const wrong: [string, number, number, "fill" | "cover", string][] = [["1:1", 1, 1, "fill", "Stretched"], ["4:5", 4, 5, "cover", "Cropped"], ["9:16", 9, 16, "fill", "Squashed"]];
  return (
    <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
      <At x={96} y={86}>
        <Type size={112} color={CREAM}>Every feed wants a new size.</Type>
        <Type size={112} sun={ALL}>Stretch it and it breaks.</Type>
      </At>
      <div style={{ position: "absolute", left: 96, top: 520, display: "flex", alignItems: "flex-end", gap: 44 }}>
        {wrong.map(([label, a, b, fit, what], i) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ width: (H * a) / b, height: H, borderRadius: 10, overflow: "hidden", outline: `3px solid ${C.rose}`, outlineOffset: 6, transform: fit === "fill" ? `scaleX(${1 - strain * 0.04 * (i + 1)})` : undefined, transformOrigin: "50% 100%" }}>
              <Img src={staticFile("size-week/sizes/my-first-design-16x9.png")} style={{ width: "100%", height: "100%", objectFit: fit, objectPosition: "62% 50%" }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 24, letterSpacing: "0.06em", color: CREAM }}>
              <span style={{ width: 14, height: 14, background: C.rose }} />{label} · {what.toUpperCase()}
            </div>
          </div>
        ))}
      </div>
      <Coin f={f} x={1530} y={735} size={235} lean={-0.6} loses={false} glow="rgba(123,63,228,.45)" />
    </AbsoluteFill>
  );
};

/** The cut: the next scene grows out of a frame that changes shape on the way, 9:16 to 1:1 to the full 16:9. */
const Reframe: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), p = io(f, 0, WIPE);
  const ratio = p < 0.45 ? 9 / 16 + (1 - 9 / 16) * (p / 0.45) : 1 + (16 / 9 - 1) * ((p - 0.45) / 0.55);
  const h = 300 + (1080 - 300) * p, w = Math.min(1920, h * ratio), l = (1920 - w) / 2, t = (1080 - h) / 2;
  if (p >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `inset(${t}px ${l}px ${t}px ${l}px round ${24 * (1 - p)}px)` }}>{children}</AbsoluteFill>
      <div style={{ position: "absolute", left: l - 3, top: t - 3, width: w + 6, height: h + 6, borderRadius: 24 * (1 - p) + 3, border: `3px solid ${C.ember}`, boxShadow: "0 0 30px rgba(255,107,53,.6)" }} />
    </AbsoluteFill>
  );
};

type Ch = { n: number; kicker: string; a: string; b: string; notes: string[]; from: number; rate: number; frames: number; views: View[] };
/** Recording on the left, the words in a column on the right; the four shapes under the words light up one by one. */
const Chapter: React.FC<Ch> = ({ n, kicker, a, b, notes, ...clip }) => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 3, 20));
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <div style={{ position: "absolute", left: 64, top: 96, fontFamily: MONO, fontSize: 21, letterSpacing: "0.08em", color: MUTE, ...rise(f, 6) }}>LIVE · LUMEO.TECHNOLOGY/DESIGN · EXPORT &gt; EVERY SIZE</div>
      <div style={{ position: "absolute", left: 64, top: 140, borderRadius: 16, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.1), 0 50px 90px -30px rgba(0,0,0,.8)", transform: `scale(${0.96 + 0.04 * p})`, transformOrigin: "0 50%" }}>
        <Rec src="size-week/sizes.mp4" w={1260} h={709} {...clip} />
      </div>
      <div style={{ position: "absolute", left: 1372, top: 140, width: 500, display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.14em", color: C.ember, ...rise(f, 4) }}>{String(n).padStart(2, "0")} · {kicker.toUpperCase()}</div>
        <div style={{ marginTop: 26, ...rise(f, 8) }}><Type size={54} color={CREAM}>{a}</Type></div>
        <div style={rise(f, 12)}><Type size={54} sun={ALL}>{b}</Type></div>
        <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 16 }}>
          {notes.map((t, i) => <div key={t} style={{ fontFamily: MONO, fontSize: 22, lineHeight: 1.4, color: "#CFC8D8", ...rise(f, 20 + i * 5) }}>{t}</div>)}
        </div>
      </div>
      <div style={{ position: "absolute", left: 1372, top: 690, display: "flex", alignItems: "flex-end", gap: 18, ...rise(f, 16) }}>
        {SIZES.map(([id, x, y], i) => { const on = f > 24 + i * 7; return (
          <div key={id} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <Shape r={[x, y]} h={x > y ? 90 : 132} color={on ? C.ember : "rgba(255,255,255,.22)"} fill={on ? "rgba(255,107,53,.12)" : "transparent"} />
            <span style={{ fontFamily: MONO, fontSize: 18, color: on ? CREAM : MUTE }}>{x}:{y}</span>
          </div>
        ); })}
      </div>
    </AbsoluteFill>
  );
};

/** What the ZIP held: the four MP4s, each at its own shape and named as in the file, playing side by side. */
const Files: React.FC = () => {
  const f = useCurrentFrame(), H = 420;
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      <div style={{ position: "absolute", left: 96, top: 86, fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.14em", color: C.ember, ...rise(f, 4) }}>04 · IN THE ZIP</div>
      <At x={90} y={132}>
        <div style={rise(f, 6)}><Type size={84} color={CREAM}>A PNG and an MP4</Type></div>
        <div style={rise(f, 10)}><Type size={84} sun={ALL}>for every size.</Type></div>
      </At>
      <div style={{ position: "absolute", left: 0, right: 0, top: 438, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 24 }}>
        {(["9x16", "4x5", "1x1", "16x9"] as const).map((id, i) => {
          const [a, b] = id.split("x").map(Number), q = Math.min(1, pop(f, 8 + i * 5, 15));
          return (
            <div key={id} style={{ display: "flex", flexDirection: "column", gap: 16, opacity: Math.min(1, q * 1.5), transform: `translateY(${(1 - q) * 60}px)` }}>
              <div style={{ width: (H * a) / b, height: H, borderRadius: 10, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 40px 70px -30px rgba(0,0,0,.9)" }}>
                <Loop durationInFrames={90}><OffthreadVideo src={staticFile(`size-week/sizes/my-first-design-${id}.mp4`)} muted style={{ width: "100%", height: "100%" }} /></Loop>
              </div>
              <div style={{ fontFamily: MONO, fontSize: 19, lineHeight: 1.5, color: "#CFC8D8" }}>my-first-design-{id}.mp4<br /><span style={{ color: MUTE }}>my-first-design-{id}.png</span></div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", right: 96, bottom: 46, fontFamily: MONO, fontSize: 20, color: MUTE, letterSpacing: "0.04em", ...rise(f, 24) }}>The files from the ZIP the live site gave · plus post.txt</div>
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 3, 18));
  return (
    <AbsoluteFill style={{ background: GROUND, overflow: "hidden" }}>
      {/* the four shapes, nested and centered on one point, drawn in the sunset's four stops */}
      <div style={{ position: "absolute", left: 1390, top: 540 }}>
        {SIZES.map(([id, a, b], i) => {
          const h = a > b ? 420 : 640, w = (h * a) / b, q = Math.min(1, pop(f, 6 + i * 4, 16));
          return <div key={id} style={{ position: "absolute", left: -w / 2, top: -h / 2, width: w, height: h, border: `3px solid ${[C.amber, C.ember, C.rose, C.violet][i]}`, borderRadius: 8, opacity: q, transform: `scale(${0.8 + 0.2 * q})` }} />;
        })}
        <div style={{ position: "absolute", left: -150, top: -40, width: 300, textAlign: "center", fontFamily: MONO, fontSize: 22, color: MUTE, letterSpacing: "0.1em", opacity: io(f, 24, 36) }}>1:1 · 4:5 · 9:16 · 16:9</div>
      </div>
      <div style={{ position: "absolute", left: 110, top: 300, display: "flex", flexDirection: "column", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 150, letterSpacing: "-0.06em", color: CREAM, lineHeight: 1, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
          lumeo<span style={{ fontFamily: MONO, fontSize: 84, letterSpacing: 0, ...sun }}>/ design</span>
        </div>
        <div style={rise(f, 10)}><Type size={60} color={CREAM}>Export &gt; <span style={sun}>Every size.</span></Type></div>
        <div style={{ alignSelf: "flex-start", padding: "18px 40px", borderRadius: 99, background: CREAM, color: GROUND, fontFamily: MONO, fontSize: 38, ...rise(f, 16) }}>lumeo.technology/design</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, alignSelf: "flex-start", padding: "8px 26px 8px 8px", borderRadius: 999, background: "rgba(255,255,255,.08)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.14)", ...rise(f, 24) }}>
          <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 26, color: CREAM }}>{CA}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Where each chapter starts in the take and how fast it plays (seconds from public/size-week/sizes.json). */
const CLIP = {
  make: { from: 5.6, rate: 1.25, views: [[0, 0, 0, 1920], [18, 1060, 420, 860], [96, 90, 150, 1830]] as View[] },
  update: { from: 13.3, rate: 2.35, views: [[0, 170, 140, 1280], [92, 40, 60, 1880]] as View[] },
  zip: { from: 26.6, rate: 3.4, views: [[0, 1040, 500, 880]] as View[] },
};

export const EverySize: React.FC<{ music?: boolean }> = ({ music = true }) => {
  let at = 0;
  const seq = (len: number, node: React.ReactNode, first = false) => {
    const from = at; at += len;
    return <Sequence key={from} from={from} durationInFrames={len + WIPE}>{first ? node : <Reframe>{node}</Reframe>}</Sequence>;
  };
  const cuts = [T.open, T.open + T.make, T.open + T.make + T.update, T.open + T.make + T.update + T.zip, EVERY_SIZE_FRAMES - T.end];
  return (
    <AbsoluteFill style={{ background: GROUND }}>
      {music && <Audio src={staticFile("audio/lumeo-design-demo.wav")} volume={(t) => 0.8 * Math.min(1, (EVERY_SIZE_FRAMES - t) / 24)} />}
      {music && cuts.map((c) => <Sequence key={c} from={c - 6} layout="none"><Audio src={staticFile("v2/sfx/whoosh.wav")} volume={0.25} /></Sequence>)}
      {seq(T.open, <Opening />, true)}
      {seq(T.make, <Chapter n={1} kicker="Make" a="Pick the sizes." b="Each one reflowed." frames={T.make} {...CLIP.make}
        notes={["1:1, 4:5, 9:16 and 16:9", "Laid out again, not scaled", "Every size passes 6/6 checks"]} />)}
      {seq(T.update, <Chapter n={2} kicker="Update" a="Edit the original." b="Every size follows." frames={T.update} {...CLIP.update}
        notes={["Change the words once", "Update sizes pushes them", "to every linked copy"]} />)}
      {seq(T.zip, <Chapter n={3} kicker="Download" a="Download once." b="One ZIP, every size." frames={T.zip} {...CLIP.zip}
        notes={["A PNG per size, named by shape", "An MP4 per size, if you want it", "The post text, once"]} />)}
      {seq(T.files, <Files />)}
      {seq(T.end, <End />)}
    </AbsoluteFill>
  );
};
