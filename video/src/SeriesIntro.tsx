import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Freeze, Img, staticFile, useCurrentFrame } from "remotion";
import { SeriesVideo } from "../../src/components/brand-video/SeriesVideo";
import { acceptDraft, planSeries, type SeriesPlan, type Slots } from "../../src/lib/brand-series.ts";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { DARK_CARD, Head, Label, PixelWipe, SHADOW, drift, grad, pop, slide, up } from "./IdlexCollab";
import { LUMEO, LUMEO_UPDATES, U46, U48, U49 } from "./series-data";
import { Eyebrow, Ground, LIGHT } from "./StyleStudy";

/**
 * The intro film for brand video series (update 49b), after the launch film the owner pointed to: a quiet open on the
 * mark, one hero moment, numbered chapters with the title on the left and the product on the right, soft cuts with the
 * sunset pixel wipe only between some chapters, and a short end card. The look is Lumeo's own quiet style
 * (brand/x/STYLE-premium-study.md): paper with the faint grid, Bricolage at 500 with line 2 in sunset, one glow per scene,
 * dark product cards. The product is real: every video frame is SeriesVideo drawn from planSeries with Lumeo's own
 * updates, the panels carry the Studio's own labels, the AI row is dropped by acceptDraft and the checks are the plan's.
 * Music: scripts/series-music.mjs, 120 BPM, one bar = 60 frames, cuts on downbeats. 16:9, 48 s.
 * Render: npx remotion render src/index-series-intro.tsx SeriesIntro ../brand/video/lumeo-brand-video-series.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const INTRO_FPS = 30;
const BEAT = 15, BAR = 60;
const STARTS = [0, 2, 6, 9, 12, 15, 18, 21].map((b) => b * BAR);
export const INTRO_FRAMES = 24 * BAR;
type Cut = "blur" | "sunset" | "zoom";
const CUTS: Cut[] = ["blur", "sunset", "blur", "sunset", "blur", "sunset", "zoom"];

const INK = "#141211", SOFT = "#6F6A63", CARD_MUTED = "#A29D95", FIELD = "#221F1D", RED = "#F2777A";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
const plan = (s: Slots): SeriesPlan => planSeries(LUMEO, LUMEO_UPDATES, s);

type P = { f: number };

/* ---------- pieces ---------- */

/** One soft sunset glow behind the scene's object. */
const Glow: React.FC<{ at: [number, number] }> = ({ at: [x, y] }) => (
  <AbsoluteFill style={{ background: `radial-gradient(34% 46% at ${x}% ${y}%, rgba(255,107,53,.15), rgba(224,52,140,.07) 55%, transparent 75%)` }} />
);

/** A series video drawn at `w` px wide, held on `frame` (the real composition, frozen or advancing). */
export const Frame: React.FC<{ p: SeriesPlan; frame: number; w: number; radius?: number; boxes?: number }> = ({ p, frame, w, radius = 18, boxes = 0 }) => {
  const k = w / 1920;
  const b = p.scenes.title.boxes;
  return (
    <div style={{ width: w, height: w * 9 / 16, borderRadius: radius, overflow: "hidden", position: "relative", boxShadow: "0 50px 100px -40px rgba(20,12,8,.55)" }}>
      <div style={{ width: 1920, height: 1080, transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute", ...FONT_VARS }}>
        <Freeze frame={Math.max(0, Math.min(p.frames - 1, Math.round(frame)))}><SeriesVideo plan={p} /></Freeze>
        {boxes > 0 && ["kicker", "line1", "line2"].map((id) => (
          <div key={id} style={{ position: "absolute", left: b[id].x, top: b[id].y, width: b[id].w, height: b[id].h, outline: `3px dashed rgba(255,182,39,${0.9 * boxes})`, outlineOffset: 6, borderRadius: 4 }} />
        ))}
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode; note?: React.ReactNode; mono?: boolean }> = ({ label, children, note, mono }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
    <span style={{ fontFamily: TEXT, fontSize: 17, color: CARD_MUTED }}>{label}</span>
    <div style={{ background: FIELD, borderRadius: 10, padding: "12px 16px", fontFamily: mono ? MONO : TEXT, fontSize: mono ? 21 : 24, color: C.cream, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08)", minHeight: 30 }}>{children}</div>
    {note}
  </div>
);

const Caret: React.FC<{ f: number; on: boolean }> = ({ f, on }) => <span style={{ opacity: on && Math.floor(f / 8) % 2 === 0 ? 1 : 0, color: C.ember }}>|</span>;
const typed = (text: string, f: number, at: number, speed = 0.9) => text.slice(0, Math.max(0, Math.floor((f - at) * speed)));

const Tick: React.FC<{ on: number; size?: number }> = ({ on, size = 26 }) => (
  <span style={{ width: size, height: size, borderRadius: 99, background: `rgba(61,220,151,${0.18 * on})`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" style={{ opacity: on }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={C.green} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

const Lock: React.FC<{ size?: number; color?: string }> = ({ size = 20, color = C.cream }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
);

/** The title column every chapter shares: eyebrow, then two lines, line 2 in sunset. */
const Title: React.FC<P & { n: string; label: string; a: string; b: string; top?: number }> = ({ f, n, label, a, b, top = 360 }) => (
  <div style={{ position: "absolute", left: 128, top, display: "flex", flexDirection: "column", gap: 44 }}>
    <div style={up(f, 0)}><Eyebrow n={n} label={label} /></div>
    <Head f={f} a={a} b={b} g={SUNSET} at={4} size={104} />
  </div>
);

/* ---------- 00 open: the mark alone, then the wordmark ---------- */

const LOGO_H = 170, LOGO_W = LOGO_H * 901 / 320, BURST = 0.3; // the burst sits in the left 30% of the logo file

const Open: React.FC<P> = ({ f }) => {
  const dot = pop(f, 4, 14), word = io(f, BEAT * 3, BEAT * 5 + 6);
  const shift = (1 - word) * (LOGO_W / 2 - (LOGO_W * BURST) / 2); // keep what is shown centered while the wordmark opens
  return (
    <AbsoluteFill>
      <Glow at={[50, 50]} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `translateX(${shift}px) scale(${0.7 + 0.3 * dot})`, opacity: Math.min(1, dot * 2), clipPath: `inset(-10% ${(1 - word) * (100 - BURST * 100)}% -10% 0)` }}>
          <Img src={staticFile("series/lumeo-logo.svg")} style={{ height: LOGO_H, width: LOGO_W, display: "block" }} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 01 hero: three updates fall into one stack, the boxes line up ---------- */

const Hero: React.FC<P> = ({ f }) => {
  const plans = useMemo(() => [plan(U46), plan(U48), plan(U49)], []);
  const land = (i: number) => slide(f, BEAT * 2 + i * 6, BEAT * 8 + i * 6);
  const boxes = io(f, BEAT * 9, BEAT * 11);
  return (
    <AbsoluteFill>
      <Glow at={[70, 50]} />
      <Title f={f} n="00" label="INTRODUCING SERIES" a="Your updates," b="one format." />
      <div style={{ position: "absolute", left: 1010, top: 250, transform: drift(f), perspective: 2600 }}>
        {plans.map((p, i) => {
          const t = land(i), spread = (2 - i) * (1 - t);
          const tx = spread * 70 + (1 - t) * 120, ty = -spread * 90 + (1 - t) * 40, rz = (1 - t) * (i - 1) * 7;
          const shown = Math.min(1, pop(f, BEAT * 2 + i * 6) * 1.6);
          return (
            <div key={i} style={{ position: "absolute", left: 0, top: 0, opacity: shown, transform: `translate(${tx}px, ${ty}px) rotateY(${-12 + 8 * t}deg) rotateZ(${rz}deg)` }}>
              <Frame p={p} frame={92} w={780} boxes={i === 2 ? boxes : 0} />
            </div>
          );
        })}
        <div style={{ position: "absolute", left: 0, top: 470, display: "flex", gap: 14, alignItems: "center", ...up(f, BEAT * 10) }}>
          <Lock size={18} color={SOFT} /><Label color={SOFT} style={{ whiteSpace: "nowrap" }}>Updates 46, 48 and 49 · one layout</Label>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 02 set it once: the series card locks ---------- */

const Pill: React.FC<{ on: boolean; children: React.ReactNode; locked: number }> = ({ on, children, locked }) => (
  <span style={{ flex: 1, textAlign: "center", padding: "12px 0", borderRadius: 12, fontFamily: TEXT, fontWeight: 600, fontSize: 21, background: on ? C.cream : "transparent", color: on ? INK : CARD_MUTED, boxShadow: on ? "none" : "inset 0 0 0 1px rgba(255,255,255,.12)", opacity: on ? 1 : 1 - 0.55 * locked }}>{children}</span>
);

const SetUp: React.FC<P> = ({ f }) => {
  const card = pop(f, BEAT, 16), press = BEAT * 7, locked = io(f, press + 2, press + 14);
  const push = f >= press && f < press + 6 ? 0.97 : 1;
  return (
    <AbsoluteFill>
      <Glow at={[72, 50]} />
      <Title f={f} n="01" label="SET UP ONCE" a="Set it once." b="Post it daily." />
      <div style={{ position: "absolute", left: 1040, top: 170, width: 700, ...DARK_CARD, padding: "34px 36px", display: "flex", flexDirection: "column", gap: 24, opacity: Math.min(1, card * 1.5), transform: `perspective(2200px) translateY(${(1 - card) * 80}px) rotateY(${-5 + Math.sin(f / 70)}deg)` }}>
        <Label color={CARD_MUTED}>New series · Lumeo kit</Label>
        <Field label="Series name"><span>{typed("Lumeo updates", f, BEAT * 2)}</span><Caret f={f} on={f > BEAT * 2 && f < BEAT * 4} /></Field>
        <Field label="Template"><span>Data update: title, proof table, takeaway, end card</span></Field>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontFamily: TEXT, fontSize: 17, color: CARD_MUTED }}>Pace</span>
          <div style={{ display: "flex", gap: 10 }}><Pill on={f > BEAT * 4} locked={locked}>Standard, 16 s</Pill><Pill on={false} locked={locked}>Brisk, 12 s</Pill></div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontFamily: TEXT, fontSize: 17, color: CARD_MUTED }}>Transition</span>
          <div style={{ display: "flex", gap: 10 }}><Pill on={f > BEAT * 5} locked={locked}>Pixel wipe</Pill><Pill on={false} locked={locked}>Color sweep</Pill></div>
        </div>
        <div style={{ position: "relative", height: 58 }}>
          <div style={{ position: "absolute", inset: 0, borderRadius: 99, background: C.cream, color: INK, fontFamily: TEXT, fontWeight: 600, fontSize: 22, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${push})`, opacity: 1 - locked }}>Create series</div>
          <div style={{ position: "absolute", inset: 0, borderRadius: 14, background: "rgba(61,220,151,.1)", display: "flex", alignItems: "center", gap: 14, padding: "0 18px", opacity: locked }}>
            <Lock size={22} color={C.green} />
            <span style={{ fontFamily: TEXT, fontSize: 20, color: C.cream }}>Locked: Data update · Standard, 16 s · Pixel wipe</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 03 fill the slots: words change, the boxes stay ---------- */

const Slots_: React.FC<P> = ({ f }) => {
  const at1 = BEAT * 2, at2 = BEAT * 6;
  const l1 = "One post,", short = "every feed.", long = "every feed you post to.";
  // "every feed." is typed, then it grows into "every feed you post to." and steps down the ladder.
  const shown = f < at2 ? typed(short, f, at1 + 10) : long.slice(0, short.length - 1 + Math.max(0, Math.floor((f - at2) * 0.8)));
  const slots: Slots = { ...U48, line1: typed(l1, f, at1 - 12) || " ", line2: shown || " " };
  const p = useMemo(() => plan(slots), [slots.line1, slots.line2]);
  const size = p.scenes.title.texts[2].size;
  const card = pop(f, BEAT, 16);
  return (
    <AbsoluteFill>
      <Glow at={[72, 40]} />
      <Title f={f} n="02" label="SLOTS" a="Fill the slots." b="Nothing moves." />
      <div style={{ position: "absolute", left: 1000, top: 130, transform: drift(f, 0.6), opacity: Math.min(1, card * 1.5) }}>
        <Frame p={p} frame={92} w={800} boxes={io(f, BEAT * 3, BEAT * 4)} />
        <div style={{ marginTop: 26, width: 800, ...DARK_CARD, padding: "26px 30px", display: "flex", flexDirection: "column", gap: 18, transform: `translateY(${(1 - card) * 60}px)` }}>
          <Field label="Headline, line 1"><span>{slots.line1}</span></Field>
          <Field label="Headline, line 2 (in your accent)" note={
            <span style={{ fontFamily: MONO, fontSize: 17, color: size < 156 ? C.amber : CARD_MUTED }}>{size < 156 ? `Too long for 156 px: steps down to ${size} px, same box` : `156 px, the top of the ladder`}</span>
          }><span>{slots.line2}</span><Caret f={f} on={f > at1 && f < BEAT * 11} /></Field>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 04 figures: the AI's invented row is dropped ---------- */

const SENTENCE = "Update 48: 13 formats, 5 new, and 7 checks on every post";
const DRAFT = { kicker: "Lumeo · Update 48", line1: "One post,", line2: "every feed.", takeaway: "", rows: [
  { label: "Post formats", value: "13" }, { label: "New this update", value: "5" }, { label: "Checks on every post", value: "7" }, { label: "Faster exports", value: "2x" },
] };

const Figures: React.FC<P> = ({ f }) => {
  const kept = useMemo(() => acceptDraft(SENTENCE, DRAFT).slots.rows.map((r) => r.value), []);
  const card = pop(f, BEAT, 16), sent = typed(SENTENCE, f, BEAT, 2);
  return (
    <AbsoluteFill>
      <Glow at={[72, 52]} />
      <Title f={f} n="03" label="FIGURES" a="Numbers stay" b="exactly yours." />
      <div style={{ position: "absolute", left: 1020, top: 190, width: 760, ...DARK_CARD, padding: "32px 34px", display: "flex", flexDirection: "column", gap: 22, opacity: Math.min(1, card * 1.5), transform: `perspective(2200px) translateY(${(1 - card) * 80}px) rotateY(${-5 + Math.sin(f / 70)}deg)` }}>
        <Field label="Fill the slots from one sentence"><span>{sent}</span><Caret f={f} on={sent.length < SENTENCE.length} /></Field>
        <Label color={CARD_MUTED} style={{ ...up(f, BEAT * 4, 12), fontSize: 16 }}>AI draft · proof rows</Label>
        {DRAFT.rows.map((r, i) => {
          const at = BEAT * 4 + 6 + i * 8, ok = kept.includes(r.value), cut = io(f, BEAT * 7, BEAT * 8);
          return (
            <div key={r.label} style={{ display: "flex", alignItems: "center", gap: 16, paddingBottom: 14, borderBottom: "1px solid rgba(255,255,255,.08)", ...up(f, at, 18), opacity: ok ? Math.min(1, pop(f, at) * 1.4) : Math.min(1, pop(f, at) * 1.4) * (1 - 0.45 * cut) }}>
              {ok ? <Tick on={io(f, at + 18, at + 26)} /> : <span style={{ width: 26, height: 26, borderRadius: 99, background: `rgba(242,119,122,${0.2 * cut})`, color: RED, display: "inline-flex", alignItems: "center", justifyContent: "center", fontFamily: MONO, fontSize: 16, opacity: cut }}>×</span>}
              <span style={{ flex: 1, fontFamily: TEXT, fontWeight: 600, fontSize: 26, color: C.cream, textDecoration: ok ? "none" : cut > 0.5 ? "line-through" : "none" }}>{r.label}</span>
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, color: ok ? C.cream : RED, textDecoration: ok ? "none" : cut > 0.5 ? "line-through" : "none" }}>{r.value}</span>
            </div>
          );
        })}
        <span style={{ fontFamily: MONO, fontSize: 18, color: RED, opacity: io(f, BEAT * 8, BEAT * 9) }}>"2x" is not in your sentence · row dropped</span>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 05 checks: four key frames, every check ---------- */

const Checks: React.FC<P> = ({ f }) => {
  const p = useMemo(() => plan(U49), []);
  const keys = p.timeline.scenes.map((s) => s.key);
  const scan = io(f, BEAT * 2, BEAT * 7);
  return (
    <AbsoluteFill>
      <Glow at={[72, 48]} />
      <Title f={f} n="04" label="CHECKS" a="Every frame," b="checked." />
      <div style={{ position: "absolute", left: 1000, top: 200, width: 800, transform: drift(f, 0.5) }}>
        <div style={{ display: "flex", gap: 16 }}>
          {keys.map((k, i) => {
            const done = scan * keys.length > i + 0.6;
            return (
              <div key={k} style={{ display: "flex", flexDirection: "column", gap: 10, ...up(f, BEAT + i * 5, 24) }}>
                <div style={{ borderRadius: 10, boxShadow: done ? `0 0 0 3px ${C.green}` : `0 0 0 1px rgba(20,18,17,.1)`, overflow: "hidden" }}><Frame p={p} frame={k} w={188} radius={10} /></div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}><Tick on={done ? 1 : 0} size={22} /><Label color={SOFT} style={{ fontSize: 15 }}>Frame {k}</Label></div>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 26, ...DARK_CARD, padding: "26px 30px", display: "flex", flexDirection: "column", gap: 13, ...up(f, BEAT * 2, 40) }}>
          <Label color={CARD_MUTED} style={{ fontSize: 15 }}>Checked on frames {keys.join(", ")}</Label>
          {p.checks.map((c, i) => {
            const on = io(f, BEAT * 3 + i * 6, BEAT * 3 + i * 6 + 8);
            return (
              <div key={c.name} style={{ display: "flex", alignItems: "flex-start", gap: 12, opacity: 0.35 + 0.65 * on }}>
                <Tick on={on} size={24} />
                <span style={{ fontFamily: TEXT, fontSize: 19, color: C.cream, lineHeight: 1.3 }}><b style={{ fontWeight: 600 }}>{c.name}</b> <span style={{ color: CARD_MUTED }}>{c.detail}</span></span>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 06 two updates, one look: both play in sync ---------- */

const Together: React.FC<P> = ({ f }) => {
  const plans = useMemo(() => [plan(U48), plan(U46)], []);
  const t = 30 + f; // through the title, the pixel wipe and into the proof table, frame for frame
  return (
    <AbsoluteFill>
      <Glow at={[50, 60]} />
      <div style={{ position: "absolute", left: 128, top: 110, display: "flex", alignItems: "baseline", gap: 44 }}>
        <div style={up(f, 0)}><Eyebrow n="05" label="ONE LOOK" /></div>
      </div>
      <div style={{ position: "absolute", left: 128, top: 168, fontFamily: LIGHT, fontWeight: 500, fontSize: 92, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap", ...up(f, 4) }}>
        Two updates. <span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>One look.</span>
      </div>
      <div style={{ position: "absolute", left: 128, top: 380, display: "flex", gap: 64 }}>
        {plans.map((p, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", gap: 22, ...up(f, BEAT + i * 6, 50) }}>
            <Frame p={p} frame={t} w={800} />
            <div style={{ display: "flex", gap: 22, alignItems: "center" }}>
              <Label color={INK}>Update {i ? 46 : 48}</Label>
              <Label color={SOFT}>frame {Math.min(p.frames - 1, Math.round(t))}</Label>
              <span style={{ flex: 1 }} />
              <Lock size={18} color={SOFT} /><Label color={SOFT}>lock {p.lockId}</Label>
            </div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 07 end: mark and wordmark, the pill, the CA ---------- */

const End: React.FC<P> = ({ f }) => (
  <AbsoluteFill>
    <Glow at={[50, 44]} />
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
      <div style={up(f, 2, 40)}><Img src={staticFile("series/lumeo-logo.svg")} style={{ height: 130, width: 130 * 901 / 320, display: "block" }} /></div>
      <div style={{ marginTop: 46, fontFamily: LIGHT, fontWeight: 500, fontSize: 84, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap", ...up(f, BEAT, 40) }}>
        Brand video, <span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>in series.</span>
      </div>
      <div style={{ marginTop: 44, ...up(f, BEAT * 2) }}>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: C.cream, background: INK, padding: "16px 30px", borderRadius: 14, boxShadow: SHADOW }}>lumeo.technology/studio</span>
      </div>
      <div style={{ marginTop: 30, display: "flex", alignItems: "center", gap: 14, padding: "10px 20px", borderRadius: 99, background: "rgba(20,18,17,.05)", boxShadow: "inset 0 0 0 1px rgba(20,18,17,.1)", ...up(f, BEAT * 3) }}>
        <Label color={SOFT} style={{ fontSize: 16 }}>CA</Label>
        <span style={{ fontFamily: MONO, fontSize: 20, color: INK }}>{CA}</span>
      </div>
    </AbsoluteFill>
  </AbsoluteFill>
);

/* ---------- cuts ---------- */

/** How scene `i` looks at global frame `f`: soft blur cuts, a zoom into the end, and plain cuts under the pixel wipes. */
const sceneStyle = (i: number, f: number): React.CSSProperties | null => {
  const start = STARTS[i], end = STARTS[i + 1] ?? INTRO_FRAMES;
  const inCut = i ? CUTS[i - 1] : null, outCut = i < CUTS.length ? CUTS[i] : null;
  const pre = inCut === "blur" || inCut === "zoom" ? 6 : 0, post = outCut === "blur" ? 8 : outCut === "zoom" ? 4 : 0;
  if (f < start - pre || f >= end + post) return null;
  let o = 1, s = 1, b = 0;
  if (inCut === "blur" || inCut === "zoom") { const t = io(f, start - 6, start + 12); o *= t; s *= (inCut === "zoom" ? 0.92 : 0.97) + (inCut === "zoom" ? 0.08 : 0.03) * t; b += (1 - t) * 12; }
  if (outCut === "blur") { const t = io(f, end - 12, end + 6); o *= 1 - t; s *= 1 + 0.05 * t; b += t * 12; }
  if (outCut === "zoom") { const t = io(f, end - 14, end + 2); o *= 1 - t; s *= 1 + 0.4 * t; b += t * 16; }
  return { opacity: o, transform: `scale(${s})`, filter: b > 0.2 ? `blur(${b}px)` : undefined };
};

export const SeriesIntro: React.FC = () => {
  const f = useCurrentFrame();
  const scenes = [Open, Hero, SetUp, Slots_, Figures, Checks, Together, End];
  const stops = ["#FFD9A0", C.amber, C.ember, C.rose, C.violet];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {scenes.map((S, i) => {
        const st = sceneStyle(i, f);
        return st ? <AbsoluteFill key={i} style={st}><S f={f - STARTS[i]} /></AbsoluteFill> : null;
      })}
      {CUTS.map((c, i) => (c === "sunset" ? <PixelWipe key={i} f={f} at={STARTS[i + 1]} stops={stops} from={i % 4 === 1 ? "tl" : "br"} /> : null))}
      <AbsoluteFill style={{ background: "#F5F2EC", opacity: io(f, INTRO_FRAMES - 24, INTRO_FRAMES - 4) }} />
      <Audio src={staticFile("audio/lumeo-series.wav")} />
    </AbsoluteFill>
  );
};

export const INTRO_STILLS = { open: 100, hero: STARTS[1] + 220, setup: STARTS[2] + 160, slots: STARTS[3] + 160, figures: STARTS[4] + 150, checks: STARTS[5] + 150, together: STARTS[6] + 150, end: STARTS[7] + 120 };
