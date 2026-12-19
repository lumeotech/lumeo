import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { C, MONO, io } from "./Ad";
import { CA } from "./Demo";
import { Rec, type View } from "./EverySize";
import { ALL, Grid, INK, PAPER, SOFT, Type } from "./HolderFilm";
import { pop } from "./IdlexCollab";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * A week of posts from one brief: 26 s, 16:9. Write > A week of posts on the live /design editor, recorded in one take
 * by scripts/record-size-week.mjs (public/size-week/week.mp4 and the ZIP the live site gave, not committed). The brief is
 * Lumeo's own week (13-19 December, from the commits), and the AI on the live server wrote the week from it. Its own
 * look: house paper, a week sheet with seven empty days as the problem, the recording in a wide window over a ruled
 * footer with the chapter and headline, a cut that drops the next scene like a calendar page, the ZIP's own file list, and a calendar sheet as the end card. 120 BPM (lumeo-every-channel.wav):
 * every cut on a beat of 15 frames.
 */
const T = { open: 120, brief: 135, week: 165, again: 135, zip: 120, end: 105 };
export const WEEK_FRAMES = Object.values(T).reduce((a, b) => a + b, 0);
const FLIP = 16, CARD = "#FFFDF8", LINE = "rgba(20,18,17,.12)";
const DAYS = [["mon", 21, "the-news", "The news"], ["tue", 22, "one-number", "One number"], ["wed", 23, "how-it-works", "How it works"], ["thu", 24, "from-the-team", "From the team"], ["fri", 25, "a-detail", "A detail"], ["sat", 26, "recap", "Recap"], ["sun", 27, "try-it", "Try it"]] as const;
const sun: React.CSSProperties = { backgroundImage: ALL, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };
const rise = (f: number, d: number): React.CSSProperties => ({ opacity: io(f, d, d + 12), transform: `translateY(${(1 - io(f, d, d + 18)) * 24}px)` });

/** Frame 0 is the thumbnail: next week's sheet, seven empty days. From frame 22 the coin turns and the cursor waits. */
const Opening: React.FC = () => {
  const f = useCurrentFrame(), blink = f >= 22 && Math.floor(f / 12) % 2 === 0;
  return (
    <AbsoluteFill>
      <Grid />
      <At x={96} y={80}>
        <Type size={118}>Seven posts a week.</Type>
        <Type size={118} sun={ALL}>Each from a blank page.</Type>
      </At>
      <Coin f={f} x={1660} y={250} size={190} lean={-0.4} loses={false} glow="rgba(20,18,17,.35)" />
      <div style={{ position: "absolute", left: 96, top: 470, width: 1728, height: 540, borderRadius: 20, background: CARD, boxShadow: "0 0 0 1px rgba(20,18,17,.08), 0 40px 80px -40px rgba(20,18,17,.45)", overflow: "hidden" }}>
        <div style={{ height: 14, background: ALL }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", height: 526 }}>
          {DAYS.map(([d, n], i) => (
            <div key={d} style={{ borderLeft: i ? `1px solid ${LINE}` : undefined, padding: "26px 22px", display: "flex", flexDirection: "column", gap: 22 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", fontFamily: MONO, color: SOFT }}>
                <span style={{ fontSize: 22, letterSpacing: "0.12em" }}>{d.toUpperCase()}</span><span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 44, color: INK, letterSpacing: "-0.04em" }}>{n}</span>
              </div>
              <div style={{ height: 120, borderRadius: 10, border: "2px dashed rgba(20,18,17,.2)" }} />
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {[1, 0.8, 0.55].map((w) => <div key={w} style={{ width: `${w * 100}%`, height: 12, borderRadius: 6, background: "rgba(20,18,17,.08)" }} />)}
              </div>
              <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 8, fontFamily: MONO, fontSize: 19, color: "#A39D95" }}>
                {i === 0 && <span style={{ width: 3, height: 26, background: blink ? C.ember : "transparent" }} />}0/240
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", right: 96, top: 430, fontFamily: MONO, fontSize: 20, color: SOFT, letterSpacing: "0.06em" }}>WEEK OF DEC 21</div>
    </AbsoluteFill>
  );
};

/** The cut: the next scene drops in like a calendar page turned over its top edge. */
const Page: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), p = io(f, 0, FLIP);
  if (p >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: "50% 0%" }}>
      <AbsoluteFill style={{ transformOrigin: "50% 0%", transform: `rotateX(${(1 - p) * 96}deg)`, boxShadow: "0 30px 60px rgba(20,18,17,.35)", backfaceVisibility: "hidden" }}>
        {children}
        <AbsoluteFill style={{ background: `rgba(20,18,17,${0.45 * (1 - p)})` }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The house footer: a rule, the chapter and kicker, a two-line headline, captions on the right and the week as seven ticks. */
const Footer: React.FC<{ n: number; kicker: string; a: string; b: string; notes: string[]; lit: number }> = ({ n, kicker, a, b, notes, lit }) => {
  const f = useCurrentFrame();
  return (
    <>
      <div style={{ position: "absolute", left: 96, right: 96, top: 712, height: 1, background: "rgba(20,18,17,.2)", transformOrigin: "0 0", transform: `scaleX(${io(f, 2, 22)})` }} />
      <div style={{ position: "absolute", left: 96, top: 738, fontFamily: MONO, fontWeight: 500, fontSize: 24, letterSpacing: "0.14em", color: C.ember, ...rise(f, 4) }}>{String(n).padStart(2, "0")} · {kicker.toUpperCase()}</div>
      <At x={90} y={780}>
        <div style={rise(f, 7)}><Type size={92}>{a}</Type></div>
        <div style={rise(f, 11)}><Type size={92} sun={ALL}>{b}</Type></div>
      </At>
      <div style={{ position: "absolute", right: 96, top: 738, display: "flex", gap: 8, ...rise(f, 6) }}>
        {DAYS.map(([d], i) => <span key={d} style={{ width: 40, height: 8, borderRadius: 2, background: i < lit ? C.ember : "rgba(20,18,17,.14)" }} />)}
      </div>
      <div style={{ position: "absolute", right: 96, bottom: 66, textAlign: "right", fontFamily: MONO, fontSize: 21, lineHeight: 1.6, color: SOFT, ...rise(f, 18) }}>
        {notes.map((t) => <div key={t}>{t}</div>)}
      </div>
    </>
  );
};

/** The live recording in a wide window across the top. */
const Window: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 2, 18));
  return <div style={{ position: "absolute", left: 96, top: 64, borderRadius: 16, overflow: "hidden", boxShadow: "0 0 0 1px rgba(20,18,17,.1), 0 40px 80px -40px rgba(20,18,17,.55)", opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 30}px)` }}>{children}</div>;
};

type Ch = { n: number; kicker: string; a: string; b: string; notes: string[]; lit: number; from: number; rate: number; frames: number; views: View[] };
const Chapter: React.FC<Ch> = ({ n, kicker, a, b, notes, lit, ...clip }) => (
  <AbsoluteFill>
    <Grid />
    <Window><Rec src="size-week/week.mp4" w={1728} h={610} {...clip} /></Window>
    <Footer n={n} kicker={kicker} a={a} b={b} notes={notes} lit={lit} />
  </AbsoluteFill>
);

/** The download, then what the ZIP held: a folder per day and week.csv. */
const Zip: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Grid />
      <Window><Rec src="size-week/week.mp4" w={720} h={610} from={60} rate={1} frames={T.zip} views={[[0, 1180, 300, 740]]} /></Window>
      <div style={{ position: "absolute", left: 856, top: 64, width: 968, height: 610, borderRadius: 16, background: INK, padding: "28px 34px", boxSizing: "border-box", fontFamily: MONO, color: C.cream, boxShadow: "0 40px 80px -40px rgba(20,18,17,.55)", ...rise(f, 30) }}>
        <div style={{ fontSize: 19, letterSpacing: "0.12em", color: "#9C968E" }}>THE WEEK'S ZIP · 29 FILES</div>
        <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 9 }}>
          {DAYS.map(([d, n, slug], i) => (
            <div key={d} style={{ display: "flex", gap: 18, fontSize: 22, alignItems: "baseline", opacity: io(f, 36 + i * 3, 44 + i * 3) }}>
              <span style={{ width: 238, color: C.amber }}>2026-12-{n}-{d}/</span>
              <span style={{ color: "#CFC9C1" }}>01-{slug}.png · post.txt · post-es.txt · alt.txt</span>
            </div>
          ))}
          <div style={{ marginTop: 14, fontSize: 24, opacity: io(f, 62, 72) }}><span style={sun}>week.csv</span></div>
          <div style={{ fontSize: 17, lineHeight: 1.5, color: "#9C968E", opacity: io(f, 66, 76) }}>date, weekday, file, format, words, post, post_es, alt, video</div>
          <div style={{ fontSize: 17, lineHeight: 1.5, color: "#CFC9C1", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", opacity: io(f, 70, 80) }}>2026-12-22, Tue, 2026-12-22-tue/01-one-number.png, Post image, …</div>
        </div>
      </div>
      <Footer n={4} kicker="Download" a="Download the week:" b="a ZIP plus week.csv." lit={7} notes={["A folder per day: picture, post in each language, alt text", "week.csv lists what goes out when"]} />
    </AbsoluteFill>
  );
};

const End: React.FC = () => {
  const f = useCurrentFrame(), p = Math.min(1, pop(f, 3, 18));
  return (
    <AbsoluteFill>
      <Grid />
      <div style={{ position: "absolute", left: 360, top: 120, width: 1200, height: 840, borderRadius: 26, background: CARD, overflow: "hidden", boxShadow: "0 0 0 1px rgba(20,18,17,.08), 0 60px 110px -50px rgba(20,18,17,.55)", opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 40}px)` }}>
        <div style={{ height: 96, background: ALL, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 48px", fontFamily: MONO, fontSize: 26, letterSpacing: "0.14em", color: "#fff" }}>
          <span>A WEEK OF POSTS</span><span>FROM ONE BRIEF</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 38, paddingTop: 96 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 24, fontFamily: LIGHT, fontWeight: 500, fontSize: 150, letterSpacing: "-0.06em", color: INK, lineHeight: 1, ...rise(f, 6) }}>
            lumeo<span style={{ fontFamily: MONO, fontSize: 84, letterSpacing: 0, color: C.ember }}>/ design</span>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: SOFT, letterSpacing: "0.06em", ...rise(f, 12) }}>Write &gt; A week of posts</div>
          <div style={{ padding: "18px 40px", borderRadius: 99, background: INK, color: C.cream, fontFamily: MONO, fontSize: 38, ...rise(f, 18) }}>lumeo.technology/design</div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 26px 8px 8px", borderRadius: 999, background: INK, ...rise(f, 26) }}>
            <span style={{ padding: "6px 14px", borderRadius: 999, background: ALL, fontFamily: MONO, fontWeight: 500, fontSize: 20, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
            <span style={{ fontFamily: MONO, fontSize: 26, color: C.cream }}>{CA}</span>
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 60, display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderTop: `1px solid ${LINE}` }}>
          {DAYS.map(([d], i) => <span key={d} style={{ display: "grid", placeItems: "center", borderLeft: i ? `1px solid ${LINE}` : undefined, fontFamily: MONO, fontSize: 19, letterSpacing: "0.1em", color: f > 30 + i * 3 ? C.ember : "#A39D95" }}>{d.toUpperCase()}</span>)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Where each chapter starts in the take and how fast it plays (seconds from public/size-week/week.json). */
const CLIP = {
  brief: { from: 0.3, rate: 2.55, views: [[0, 30, 150, 1400], [90, 30, 290, 1400]] as View[] },
  week: { from: 37.2, rate: 1.75, views: [[0, 0, 330, 1920], [50, 0, 400, 1500], [110, 0, 330, 1920]] as View[] },
  again: { from: 47.3, rate: 2.8, views: [[0, 0, 330, 1920], [25, 640, 380, 1150]] as View[] },
};

export const WeekOfPosts: React.FC<{ music?: boolean }> = ({ music = true }) => {
  let at = 0;
  const seq = (len: number, node: React.ReactNode, first = false) => {
    const from = at; at += len;
    return <Sequence key={from} from={from} durationInFrames={len + FLIP}>{first ? node : <Page>{node}</Page>}</Sequence>;
  };
  let c = 0;
  const cuts = Object.values(T).slice(0, -1).map((len) => (c += len));
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {music && <Audio src={staticFile("audio/lumeo-every-channel.wav")} volume={(t) => 0.8 * Math.min(1, (WEEK_FRAMES - t) / 30)} />}
      {music && cuts.map((x) => <Sequence key={x} from={x} layout="none"><Audio src={staticFile("v2/sfx/flip.wav")} volume={0.3} /></Sequence>)}
      {seq(T.open, <Opening />, true)}
      {seq(T.brief, <Chapter n={1} kicker="The brief" a="One brief in:" b="what ships, plus facts." lit={0} frames={T.brief} {...CLIP.brief}
        notes={["Lumeo's own week, 13-19 Dec, typed in", "Posts in English and Spanish"]} />)}
      {seq(T.week, <Chapter n={2} kicker="The week" a="Seven days out," b="your numbers kept." lit={7} frames={T.week} {...CLIP.week}
        notes={["Each day: picture, post in EN and ES, alt text", "Written by the AI in about 26 s · 7/7 pass"]} />)}
      {seq(T.again, <Chapter n={3} kicker="Write again" a="Write one day again." b="The other six stay." lit={7} frames={T.again} {...CLIP.again}
        notes={["Wednesday rewritten in about 12 s", "Same angle, new words, numbers kept"]} />)}
      {seq(T.zip, <Zip />)}
      {seq(T.end, <End />)}
    </AbsoluteFill>
  );
};
