import React from "react";
import { AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Backdrop, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { Card, Chip, Eyebrow, Floor, Scene, Shot, Stage, Tick, Words } from "./Teaser";
import { KITS, Visual, plan } from "./Visual";
import { EndCard, Glyph, GlyphTile, Label, Panel, Para } from "./LaunchKit";

/**
 * "Live AI": the X post for Lumeo's AI features going live through OpenRouter, 28 s at 30 fps, 16:9.
 * Features as they are in src/lib/ai.ts: the AI art director (one rough line in, three directions out, figures kept
 * exactly) and the editor's AI assistant (review, suggestions, requests; colors, type and logo locked). The directions
 * on screen are drawn by the site's own layout engine; the editor shot is a real capture. Product only: no token.
 */

export const AI_FPS = 30;
export const AI_FRAMES = 850;
const S = { hook: [0, 112], director: [102, 280], assist: [372, 230], privacy: [592, 130], end: [712, 138] } as const;

const IDEA = "we shipped orbit 2.0, sync is 40% faster";

/* ---------- 1. hook ---------- */

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dot = 0.55 + 0.45 * Math.abs(Math.sin(frame / 9));
  const s = spring({ frame: frame - 40, fps, config: { damping: 16, stiffness: 100 } });
  return (
    <Scene len={S.hook[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 30, perspective: 900 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, opacity: io(frame, 0, 14) }}>
            <span style={{ width: 16, height: 16, borderRadius: 99, background: C.green, opacity: dot, boxShadow: `0 0 18px ${C.green}` }} />
            <Label t={1} color={C.green}>Lumeo Studio · update</Label>
          </div>
          <Words text={"Live AI is on."} at={6} size={170} align="center" accent={["Live", "AI"]} />
          <div style={{ opacity: s, transform: `translateY(${(1 - s) * 20}px)` }}>
            <Chip t={1} style={{ fontSize: 26, padding: "14px 28px" }}>Claude, through OpenRouter</Chip>
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/* ---------- 2. AI art director ---------- */

const DIRECTIONS = [
  { tag: "The news", headline: "Orbit 2.0 is live", line: "Orbit 2.0 is live: sync is 40% faster", variant: "stack", mood: "cool night glow" },
  { tag: "The benefit", headline: "Sync is 40% faster", line: "Sync is 40% faster: Orbit 2.0", variant: "center", mood: "calm deep blue" },
  { tag: "The invite", headline: "Try Orbit 2.0 today", line: "Try Orbit 2.0 today: sync is 40% faster", variant: "panel", mood: "bright green dawn" },
];

const Director: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const typed = IDEA.slice(0, Math.max(0, Math.floor((frame - 20) * 1.1)));
  const caret = frame < 70 || Math.floor(frame / 8) % 2 === 0;
  const think = frame > 62 && frame < 92;
  return (
    <Scene len={S.director[1]}>
      <div style={{ position: "absolute", left: 110, top: 0, bottom: 0, width: 640, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, perspective: 800 }}>
        <Eyebrow n="01" label="AI art director" at={4} />
        <Words text={"One rough line in.\nThree directions out."} at={10} size={74} accent={["Three", "directions"]} />
        <Para t={io(frame, 34, 52)} width={560}>Each with a headline, a layout and a background mood. Every number stays exactly as you wrote it.</Para>
      </div>
      <div style={{ position: "absolute", left: 780, right: 90, top: 250, display: "flex", flexDirection: "column", gap: 26 }}>
        {/* The prompt box. */}
        <Panel style={{ padding: "22px 28px", display: "flex", alignItems: "center", gap: 18, opacity: io(frame, 6, 20) }}>
          <Glyph name="star" size={30} color="#FF8A5C" />
          <span style={{ fontFamily: MONO, fontSize: 28, color: C.cream, whiteSpace: "nowrap" }}>
            {typed}<span style={{ opacity: caret ? 1 : 0, color: C.ember }}>▍</span>
          </span>
          <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 18, letterSpacing: "0.12em", color: think ? C.green : "#6E6963", textTransform: "uppercase" }}>
            {think ? "thinking" : frame >= 92 ? "3 directions" : "describe"}
          </span>
        </Panel>
        <div style={{ display: "flex", gap: 20 }}>
          {DIRECTIONS.map((d, i) => {
            const s = spring({ frame: frame - 94 - i * 12, fps, config: { damping: 16, stiffness: 90 } });
            return (
              <div key={d.tag} style={{ flex: 1, opacity: Math.min(1, s * 1.3), transform: `translateY(${(1 - s) * 60}px)` }}>
                <Panel glow={i === 0} style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
                  <span style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.16em", color: "#FF8A5C", textTransform: "uppercase" }}>{d.tag}</span>
                  <div style={{ borderRadius: 12, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.1)" }}>
                    <Visual layout={plan(KITS.orbit, "post-16x9", d.line, d.variant, 5 + i)} kit={KITS.orbit} seed={5 + i} />
                  </div>
                  <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 28, letterSpacing: "-0.03em", color: C.cream, lineHeight: 1.05 }}>{d.headline}</span>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontFamily: MONO, fontSize: 15, color: "#A29D95", padding: "4px 10px", borderRadius: 8, background: "rgba(255,255,255,.05)" }}>{d.variant}</span>
                    <span style={{ fontFamily: MONO, fontSize: 15, color: "#A29D95", padding: "4px 10px", borderRadius: 8, background: "rgba(255,255,255,.05)" }}>{d.mood}</span>
                  </div>
                </Panel>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 22, color: C.green, opacity: io(frame, 150, 166) }}>
          <Tick s={io(frame, 152, 168)} size={28} />"2.0" and "40%" kept as written
        </div>
      </div>
    </Scene>
  );
};

/* ---------- 3. AI assistant in the editor ---------- */

const Assist: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 6, fps, config: { damping: 18, stiffness: 70 } });
  return (
    <Scene len={S.assist[1]}>
      <div style={{ position: "absolute", left: 120, top: 0, bottom: 0, width: 620, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, perspective: 800 }}>
        <Eyebrow n="02" label="AI assistant" at={4} />
        <Words text={"Review. Suggest.\nApply."} at={10} size={84} accent={["Apply"]} />
        <Para t={io(frame, 34, 52)} width={580}>It scores your design, suggests fixes and moves layers when you ask. Every suggestion is checked again before you apply it.</Para>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {["Review my design", "Ask for a change", "Fix what fails"].map((t, i) => <Chip key={t} t={io(frame, 60 + i * 10, 74 + i * 10)} style={{ fontSize: 20, padding: "10px 18px" }}>{t}</Chip>)}
        </div>
      </div>
      <Stage perspective={1800} origin="70% 50%">
        <Card x={420} y={10} z={-120} ry={-16 + (1 - s) * -20} w={1080} opacity={s} glow>
          <Shot src="editor-ai.png" w={1080} />
        </Card>
      </Stage>
    </Scene>
  );
};

/* ---------- 4. what it sees ---------- */

const Privacy: React.FC = () => {
  const frame = useCurrentFrame();
  const rows: [boolean, string][] = [[true, "Your words"], [true, "The layout's geometry"], [false, "Your logo file"], [false, "Your color values"]];
  return (
    <Scene len={S.privacy[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 36, perspective: 800 }}>
          <Words text={"Your brand stays yours."} at={4} size={96} align="center" accent={["yours"]} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 560px)", gap: 18 }}>
            {rows.map(([sent, t], i) => {
              const k = io(frame, 24 + i * 8, 40 + i * 8);
              return (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 18, padding: "20px 24px", borderRadius: 18, background: "rgba(20,18,17,.85)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.1)", opacity: k, transform: `translateY(${(1 - k) * 18}px)` }}>
                  <GlyphTile name={sent ? "eye" : "lock"} size={52} tone={sent ? "ember" : "green"} />
                  <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: C.cream }}>{t}</span>
                  <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 17, letterSpacing: "0.1em", color: sent ? "#A29D95" : C.green, textTransform: "uppercase" }}>{sent ? "sent" : "never sent"}</span>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

export const LaunchAI: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.hook[0]} durationInFrames={S.hook[1]}><Hook /></Sequence>
    <Sequence from={S.director[0]} durationInFrames={S.director[1]}><Director /></Sequence>
    <Sequence from={S.assist[0]} durationInFrames={S.assist[1]}><Assist /></Sequence>
    <Sequence from={S.privacy[0]} durationInFrames={S.privacy[1]}><Privacy /></Sequence>
    <Sequence from={S.end[0]}><EndCard line="Try Live AI in the studio." accent={["Live", "AI"]} chip="lumeo.technology/studio" note="Follow @lumeotechnology for what ships next" /></Sequence>
  </AbsoluteFill>
);
