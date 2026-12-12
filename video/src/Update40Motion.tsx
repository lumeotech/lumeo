import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame } from "remotion";
import { autoFix, recheck } from "../../src/lib/edit.ts";
import { FORMATS } from "../../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { OWN_RULES } from "../../src/lib/own-rules.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { C, DISPLAY, MONO, TEXT, Wordmark, io } from "./Ad";
import { Burst3D, CA } from "./Demo";
import { Post, groupsOf, only } from "./RecapMotion";
import { Card, GLASS, Grid, Label, Pill, Stage, Stream, Subtitle, Tick, ease, sx, sy, typed, useBox, type V3 } from "./Update46Motion";

/**
 * Update 40, your own rules as a seventh check, as a dark 3D motion explainer in the look of Update46Motion (the
 * owner pointed at it on 12 Dec): the pixel grid, glossy glass tiles in three.js around the chrome mark, particles,
 * dark cards tilted in perspective, the engine's post splitting into its layers, one subtitle per scene.
 * Everything on screen comes from the site's code: the sample kit with the rules typed in the video, the layout engine's
 * post for "Weekend update: v2 sends exports to the moon" with its seven checks and their reasons, the same post with
 * the word changed, and the editor's Auto-fix result (checked again, 7 of 7). Silent, 16:9, 33 s. CA on the end card only.
 * Render: npx remotion render src/index-40m.tsx Update40Motion ../brand/video/lumeo-update-40-motion.mp4 --codec h264 --crf 18 --gl=angle --config=remotion.site.config.js
 */

const CREAM = C.cream, MUTED = "#8F8A83", RED = "#FF5A4E";

/* ---------- the real posts ---------- */
const RULES = { banned: ["moon", "guaranteed", "100x"], disclaimer: "Not financial advice", handle: "", minLogo: 0 };
const KIT: Kit = { ...SAMPLE_KIT, logo: { ...SAMPLE_KIT.logo, src: staticFile("teaser/lumeo-icon.svg") }, rules: { ...SAMPLE_KIT.rules, own: RULES } };
const POST16 = FORMATS.find((x) => x.id === "post-16x9")!;
const stack = (line: string) => {
  const p = parseAnnouncement(line);
  const ls = planLayouts(KIT, POST16, p, 3);
  return { p, l: ls.find((l) => l.variant === "stack") ?? ls[0] };
};
const BAD = stack("Weekend update: v2 sends exports to the moon").l;
const WORD = stack("Weekend update: v2 sends exports to every channel");
const FIXED = recheck(KIT, POST16, WORD.p, WORD.l, autoFix(KIT, POST16, WORD.p, WORD.l, WORD.l));
const ownOf = (l: typeof BAD) => l.checks.find((c) => c.name === OWN_RULES)!;
const REASONS = ownOf(BAD).detail.split("; ");
const GROUPS = groupsOf(FIXED).map((g) => ({ ...g, name: g.name === "Figure and words" ? "Words + the line" : g.name }));

/* ---------- three.js ---------- */

/** The checks as a ring of glass tiles around the chrome mark; `seven` (0 to 1) makes room for the seventh tile. */
const Ring: React.FC<{ f: number; pos: V3; s: number; ok: number; seven: number; bad?: number; tilt?: number }> = ({ f, pos, s, ok, seven, bad = 0, tilt = 1.2 }) => {
  const tile = useBox(0.7, 0.7, 0.7, 0.14);
  const count = 6 + seven;
  return (
    <group position={pos} scale={s}>
      <group scale={0.36} rotation={[0, 0, f / 160]}><Burst3D frame={f} /></group>
      <group rotation={[tilt, 0, 0]}>
        <mesh><torusGeometry args={[2.7, 0.018, 12, 160]} /><meshStandardMaterial color={CREAM} emissive={CREAM} emissiveIntensity={0.25} /></mesh>
        <group rotation={[0, 0, f / 90]}>
          {Array.from({ length: 7 }, (_, i) => {
            const own = i === 6;
            const a = (i * Math.PI * 2) / count;
            const green = i < ok;
            const red = own && bad > 0 && !green;
            const color = green ? C.green : red ? RED : own ? C.ember : GLASS.color;
            return (
              <mesh key={i} geometry={tile} position={[Math.cos(a) * 2.7, Math.sin(a) * 2.7, own ? (1 - seven) * 3 : 0]} rotation={[f / 50, f / 40 + i, 0]} scale={own ? seven : 1}>
                <meshPhysicalMaterial {...GLASS} color={color} emissive={color} emissiveIntensity={green ? 0.45 : red ? 0.5 + 0.35 * Math.sin(f / 5) * bad : own ? 0.5 : 0} />
              </mesh>
            );
          })}
        </group>
      </group>
    </group>
  );
};

/* ---------- HTML pieces ---------- */
const Cross: React.FC = () => (
  <span style={{ width: 26, height: 26, flexShrink: 0, borderRadius: 99, background: RED, display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 14px rgba(255,90,78,.5)" }}>
    <svg width={13} height={13} viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#0B0A0A" strokeWidth="4" strokeLinecap="round" /></svg>
  </span>
);
const field = (on: boolean): React.CSSProperties => ({ marginTop: 8, height: 54, padding: "0 18px", display: "flex", alignItems: "center", borderRadius: 10, background: "#0B0A0A", boxShadow: `0 0 0 1.5px ${on ? C.amber : "rgba(244,241,234,.14)"}`, fontFamily: TEXT, fontSize: 24, color: CREAM });
const caret = (f: number, on: boolean) => (on && Math.floor(f / 8) % 2 ? "▍" : "");

/** An engine post in perspective; `from` crossfades over the previous layout. */
const Tilted: React.FC<{ layouts: { l: typeof BAD; o: number }[]; x: number; y: number; w: number; o: number; turn: number }> = ({ layouts, x, y, w, o, turn }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: (w * 9) / 16, opacity: o, perspective: 2400 }}>
      <div style={{ position: "relative", width: w, height: (w * 9) / 16, transform: `rotateY(${turn + Math.sin(f / 60) * 1.5}deg) rotateX(${4 + (1 - o) * 12}deg) translateY(${(1 - o) * 40}px)` }}>
        {layouts.map(({ l, o: lo }, i) => lo > 0 ? <div key={i} style={{ position: "absolute", inset: 0, opacity: lo }}><Post kit={KIT} layout={l} width={w} radius={16} shadow="0 50px 120px rgba(0,0,0,.6), 0 0 0 1px rgba(244,241,234,.12)" /></div> : null)}
      </div>
    </div>
  );
};

/* ---------- scenes (absolute frames) ---------- */
const S = { rules: [0, 340], why: [340, 600], fix: [600, 860], end: [860, 1000] } as const;
export const UPDATE_40_MOTION_FRAMES = S.end[1];
const fade = (f: number, [a, b]: readonly [number, number]) => io(f, a, a + 12) * io(f, b - 12, b, 1, 0);

const FIELDS: [string, string, number][] = [
  ["Banned words", RULES.banned.join(", "), 168],
  ["Line every post carries", RULES.disclaimer, 214],
  ["Handle to mention", "@yourteam", 252],
  ["Logo min. width", "12 %", 276],
];

/** 1: six checks around the mark; then the rules card fills in and a seventh tile joins the ring. */
const RulesScene: React.FC = () => {
  const f = useCurrentFrame();
  const slide = ease((f - 130) / 40);
  const RX = 3.9 * slide, RY = 0.1;
  const ok = Math.min(6, Math.floor(io(f, 20, 96) * 6.999));
  const seven = ease((f - 290) / 30);
  return (
    <AbsoluteFill style={{ opacity: io(f, S.rules[1] - 12, S.rules[1], 1, 0) }}>
      <Stage><Ring f={f} pos={[RX, RY, 0]} s={0.95} ok={ok} seven={seven} /></Stage>
      <Label x={sx(RX)} y={sy(RY - 2.45)} text={seven > 0.5 ? "SEVEN BRAND CHECKS" : "SIX BRAND CHECKS"} o={1} color={seven > 0.5 ? CREAM : MUTED} />
      <div style={{ position: "absolute", left: sx(RX) - 150, top: sy(RY + 2.75), width: 300, textAlign: "center" }}><Pill text="7TH CHECK: YOUR RULES" o={io(f, 300, 316)} /></div>
      <Card x={170} y={130} w={820} h={700} o={io(f, 142, 162)} tilt={9} head={["BRAND KIT · LUMEO SAMPLE", "YOUR RULES"]}>
        <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 38, color: CREAM, margin: "16px 0 8px" }}>Your rules</div>
        {FIELDS.map(([label, value, at]) => {
          const on = f >= at && f < at + value.length / 0.7 + 8;
          return (
            <div key={label} style={{ marginTop: 16 }}>
              <div style={{ fontFamily: TEXT, fontSize: 20, color: MUTED }}>{label}</div>
              <div style={field(on)}>{typed(value, f, at, 0.7)}{caret(f, on)}</div>
            </div>
          );
        })}
      </Card>
    </AbsoluteFill>
  );
};

/** 2: the post fails the seventh check, and the reasons travel to the card. */
const WhyScene: React.FC = () => {
  const f = useCurrentFrame() + S.why[0];
  const fail = io(f, 440, 456);
  return (
    <AbsoluteFill style={{ opacity: fade(f, S.why) }}>
      <Tilted layouts={[{ l: BAD, o: 1 }]} x={1000} y={210} w={800} o={io(f, 346, 368)} turn={-14} />
      <Stage>
        <Stream f={f} a={[1.6, -0.6, 0.6]} c={[-0.2, -3.2, 1.6]} b={[-2.2, -1.9, 0.4]} p={io(f, 452, 470) * (1 - io(f, 576, 590))} color={RED} />
      </Stage>
      <div style={{ position: "absolute", left: 1000, top: 150, width: 800, textAlign: "center" }}><Pill text={`USES "MOON" · NO "NOT FINANCIAL ADVICE"`} o={fail} /></div>
      <Card x={130} y={140} w={760} h={720} o={io(f, 352, 372)} tilt={9} head={["STACK LAYOUT", "POST IMAGE · 16:9"]}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 18, margin: "14px 0 18px" }}>
          <span style={{ fontFamily: MONO, fontSize: 96, lineHeight: 1, color: CREAM }}>6<span style={{ color: MUTED }}>/7</span></span>
          <span style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.18em", color: MUTED }}>CHECKS PASS</span>
        </div>
        {BAD.checks.map((c, i) => {
          const own = c.name === OWN_RULES;
          const show = io(f, 372 + i * 6, 384 + i * 6);
          return (
            <div key={c.name} style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "8px 0", borderTop: "1px solid rgba(244,241,234,.07)", opacity: show }}>
              {c.pass ? <Tick ok /> : <span style={{ opacity: 0.4 + 0.6 * fail }}><Cross /></span>}
              <div>
                <div style={{ fontFamily: TEXT, fontWeight: own ? 600 : 500, fontSize: 23, color: CREAM }}>{c.name}</div>
                {own && <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4, opacity: fail }}>
                  {REASONS.map((r, k) => <span key={r} style={{ fontFamily: MONO, fontSize: 17, color: RED, opacity: io(f, 470 + k * 14, 484 + k * 14) }}>{r}</span>)}
                </div>}
              </div>
            </div>
          );
        })}
      </Card>
    </AbsoluteFill>
  );
};

/** 3: the word is changed by hand, then Auto-fix adds the line; the post splits into its layers and lands at 7 of 7. */
const FixScene: React.FC = () => {
  const f = useCurrentFrame() + S.fix[0];
  const swap = io(f, 630, 646);
  const fixed = io(f, 724, 736);
  const ok = fixed > 0.5 ? 7 : 6;
  const RX = -4.3, RY = -0.4;
  // the fixed post lifts into its layers, then lands flat again
  const PW = 740, PX = 900, PY = 270;
  const out = io(f, 740, 772) * (1 - io(f, 804, 830));
  const n = GROUPS.length;
  const lift = (k: number) => io(f, 742 + (n - k) * 5, 770 + (n - k) * 5) * (1 - io(f, 800 + k * 4, 826 + k * 4));
  const TILT = 46 * out, TURN = -14 + (-8 + Math.sin(f / 46) * 2) * out, GAP = 80, D = 2600;
  return (
    <AbsoluteFill style={{ opacity: fade(f, S.fix) }}>
      <Stage>
        <Ring f={f} pos={[RX, RY, 0]} s={0.8 * ease((f - 604) / 30)} ok={ok} seven={1} bad={1 - fixed} tilt={1.25} />
        <Stream f={f} a={[-2.6, 0.8, 0.8]} c={[-0.6, 2.6, 1.6]} b={[0.4, 1.2, 0.4]} p={io(f, 700, 716) * (1 - io(f, 742, 754))} color={C.amber} />
      </Stage>
      <div style={{ position: "absolute", left: sx(RX) - 300, top: sy(RY) - 330, width: 600, textAlign: "center", opacity: io(f, 612, 628) }}>
        <div style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.2em", color: MUTED, marginBottom: 14 }}>BRAND CHECKS PASSED</div>
        <div style={{ fontFamily: MONO, fontSize: 110, lineHeight: 1, color: fixed > 0.5 ? C.green : CREAM, textShadow: "0 10px 40px rgba(0,0,0,.7)" }}>{ok} / 7</div>
      </div>
      <div style={{ position: "absolute", left: sx(RX) - 200, top: sy(RY) - 400, width: 400, textAlign: "center" }}>
        <Pill text="FLAGGED, NEVER REWRITTEN" o={io(f, 610, 624) * (1 - io(f, 690, 700))} />
      </div>
      <div style={{ position: "absolute", left: sx(RX) - 200, top: sy(RY) - 400, width: 400, textAlign: "center" }}>
        <Pill text="AUTO-FIX" o={io(f, 700, 712)} />
      </div>
      {/* The post: moon, then the new word typed by the writer, then the Auto-fix result in its layers. */}
      {fixed < 1 && <Tilted layouts={[{ l: BAD, o: 1 - swap }, { l: WORD.l, o: swap }]} x={PX} y={PY} w={PW} o={io(f, 602, 620) * (1 - fixed)} turn={-14} />}
      {fixed > 0 && (
        <div style={{ position: "absolute", left: PX, top: PY, width: PW, height: (PW * 9) / 16, perspective: D, opacity: fixed }}>
          <div style={{ position: "relative", width: PW, height: (PW * 9) / 16, transformStyle: "preserve-3d", transform: `translateY(${70 * out}px) rotateX(${4 + TILT}deg) rotateY(${TURN}deg)` }}>
            {GROUPS.map((g, k) => {
              const z = k * GAP * lift(k), glass = k ? lift(k) : 0;
              return (
                <div key={g.name} style={{ position: "absolute", inset: 0, transform: `translateZ(${z}px)` }}>
                  <div style={{ position: "absolute", inset: 0, borderRadius: 16, background: `rgba(20,14,12,${0.45 * glass})`, boxShadow: `inset 0 0 0 1.5px rgba(244,241,234,${0.35 * glass})` }} />
                  <div style={{ position: "absolute", inset: 0 }}><Post kit={KIT} layout={FIXED} width={PW} css={only(g.li)} radius={16} shadow={k === 0 ? "0 50px 120px rgba(0,0,0,.6), 0 0 0 1px rgba(244,241,234,.12)" : undefined} /></div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div style={{ position: "absolute", left: PX, top: PY + (PW * 9) / 16 + 46, width: PW, display: "flex", justifyContent: "center", gap: 14, opacity: io(f, 812, 826) }}>
        {["No banned words", "\"Not financial advice\" included"].map((t) => (
          <span key={t} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: TEXT, fontSize: 22, color: CREAM }}><Tick ok />{t}</span>
        ))}
      </div>
      <div style={{ position: "absolute", left: PX, top: PY - 70, width: PW, textAlign: "center", fontFamily: MONO, fontSize: 17, letterSpacing: "0.2em", color: MUTED, opacity: io(f, 612, 628) * (1 - io(f, 736, 746)) }}>
        {swap > 0.5 ? "THE WRITER CHANGES THE WORD" : "THE BANNED WORD"}
      </div>
      {GROUPS.map((g, k) => (
        <div key={g.name} style={{ position: "absolute", left: PX + PW + 20, top: PY + 330 - k * 74 - 40 * out, opacity: io(f, 756 + k * 6, 770 + k * 6) * (1 - io(f, 798, 810)), display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 44, height: 1.5, background: CREAM, opacity: 0.5 }} />
          <span style={{ fontFamily: MONO, fontSize: 16, letterSpacing: "0.16em", color: k === GROUPS.length - 1 ? C.amber : CREAM, whiteSpace: "nowrap" }}>{g.name.toUpperCase()}</span>
        </div>
      ))}
    </AbsoluteFill>
  );
};

/** 4: the chrome mark, the URL and the CA. */
const EndScene: React.FC = () => {
  const f = useCurrentFrame() + S.end[0];
  return (
    <AbsoluteFill style={{ opacity: io(f, S.end[0], S.end[0] + 12), alignItems: "center" }}>
      <Stage>
        <group position={[0, 2.0, 0]} scale={0.8 * ease((f - 864) / 40)} rotation={[0, 0, (1 - ease((f - 864) / 50)) * -2.4]}>
          <group scale={0.42}><Burst3D frame={f} /></group>
        </group>
      </Stage>
      <div style={{ position: "absolute", top: 480, opacity: io(f, 886, 904) }}><Wordmark size={104} /></div>
      <div style={{ position: "absolute", top: 640, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: io(f, 904, 920) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#0B0A0A", background: CREAM, padding: "12px 26px", borderRadius: 14 }}>lumeo.technology/studio</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "rgba(20,18,17,.95)", boxShadow: "0 0 0 1px rgba(244,241,234,.16)" }}>
          <span style={{ padding: "5px 12px", borderRadius: 999, background: `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`, fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
          <span style={{ fontFamily: MONO, fontSize: 19, color: CREAM }}>{CA}</span>
        </span>
      </div>
    </AbsoluteFill>
  );
};

export const Update40Motion: React.FC = () => (
  <AbsoluteFill style={{ background: "#0B0A0A", fontFamily: DISPLAY }}>
    <Grid />
    <Sequence durationInFrames={S.rules[1]}><RulesScene /></Sequence>
    <Sequence from={S.why[0]} durationInFrames={S.why[1] - S.why[0]}><WhyScene /></Sequence>
    <Sequence from={S.fix[0]} durationInFrames={S.fix[1] - S.fix[0]}><FixScene /></Sequence>
    <Sequence from={S.end[0]}><EndScene /></Sequence>
    <Subtitle text="Every Lumeo post already passes six brand checks." from={14} to={124} />
    <Subtitle text="Now your team can write its own rules." from={136} to={222} />
    <Subtitle text="Banned words, a line every post carries, a handle, a logo size." from={230} to={328} />
    <Subtitle text="Every post runs them as a seventh check." from={346} to={452} />
    <Subtitle text="If one fails, it tells you why." from={462} to={590} />
    <Subtitle text="Banned words get flagged. The new word is yours." from={606} to={692} />
    <Subtitle text="Auto-fix adds the missing line and grows a small logo." from={702} to={850} />
    <Subtitle text="Your rules, on every post." from={876} to={1000} />
  </AbsoluteFill>
);
