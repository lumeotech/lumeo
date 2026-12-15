import React, { useMemo } from "react";
import { AbsoluteFill, Img, staticFile, type CalculateMetadataFunction } from "remotion";
import { HouseSchema, OPEN, SCENE, problemsOf, timesOf, type House } from "@/lib/house-film";
import { C, MONO, io } from "./Ad";
import { ALL, Grid, INK, Type } from "./HolderFilm";
import { Tick } from "./HubFilm";
import { pop } from "./IdlexCollab";
import { Head, Said, film, shadow, Stand, type Cue } from "./SceneFilms";
import { At, Coin } from "./SceneOpenings";
import { LIGHT } from "./StyleStudy";

/**
 * The house film, drawn from props (src/lib/house-film.ts) that the director writes from a brief: the coin opening that
 * says the problem, one to three scenes, the closing line on a shader, then the end card with the CA. The styling rules
 * live here once, so a brief can change the words and the pictures but not the look. Times in thirtieths.
 */
type Ground = House["open"]["ground"];
const GROUND: Record<Ground, { bg: string; a: string; b?: string; dark: boolean }> = {
  ink: { bg: "#0B0A0A", a: C.cream, dark: true },
  navy: { bg: "#0A0F2E", a: C.cream, b: C.amber, dark: true },
  violet: { bg: C.violet, a: C.cream, b: C.amber, dark: true },
  ember: { bg: C.ember, a: INK, b: "#FFFFFF", dark: false },
  yellow: { bg: "#FFD23F", a: INK, b: "#B3261E", dark: false },
};
const PILLS = [C.ember, C.amber, C.rose];
/** Rough width of a Bricolage 500 character at size 1, enough to pick a size that keeps a line on screen. */
const EM = 0.5;
const fit = (text: string, room: number, max: number) => Math.min(max, Math.floor(room / (Math.max(1, text.length) * EM)));

const Opening: React.FC<{ f: number; o: House["open"] }> = ({ f, o }) => {
  const g = GROUND[o.ground], left = o.coin === "left", size = fit(o.a.length > o.b.length ? o.a : o.b, 1040, 168), gray = io(f, 24, 38);
  // The words and the claims sit as one block, centred on the coin's height.
  const words = size * 2.32, top = (1080 - words - (o.claims.length ? 50 + o.claims.length * 130 - 22 : 0)) / 2, x = left ? 800 : 96;
  return (
    <AbsoluteFill style={{ background: g.bg, overflow: "hidden" }}>
      <Grid dark={g.dark} />
      <AbsoluteFill style={{ background: g.bg, opacity: 0.9 }} />
      <Coin f={f} x={left ? 430 : 1490} y={540} size={300} lean={left ? -0.7 : -0.35} glow={g.dark ? "rgba(255,120,40,.35)" : "rgba(60,20,0,.5)"} />
      <At x={x} y={top}>
        <Type size={size} color={g.a}>{o.a}</Type>
        {g.b ? <Type size={size} color={g.b}>{o.b}</Type> : <Type size={size} sun={ALL}>{o.b}</Type>}
      </At>
      <div style={{ position: "absolute", left: x, top: top + words + 50, display: "flex", flexDirection: "column", gap: 22 }}>
        {o.claims.map((c, i) => (
          <span key={c} style={{ alignSelf: "flex-start", display: "flex", gap: 28, alignItems: "center", padding: "18px 40px", borderRadius: 99, background: gray > 0.5 ? (g.dark ? "#3B332F" : "rgba(20,18,17,.35)") : g.dark ? PILLS[i] : INK, color: g.dark && gray < 0.5 ? INK : C.cream, fontFamily: LIGHT, fontWeight: 600, fontSize: 52, letterSpacing: "-0.03em", whiteSpace: "nowrap", boxShadow: "0 24px 44px -18px rgba(0,0,0,.5)", transform: `translateX(${Math.sin(Math.PI * io(f, 24 + i * 3, 34 + i * 3)) * 14}px)` }}>
            {c}<span style={{ opacity: gray, fontSize: 60 }}>?</span>
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

type Scene = House["scenes"][number];
type S = { f: number; t: number; s: Scene };

const Cards: React.FC<S> = ({ f, t, s }) => {
  const w = 480, gap = 70, x0 = (1920 - s.cards.length * w - (s.cards.length - 1) * gap) / 2;
  return (
    <>{s.cards.map((c, i) => (
      <Stand key={i} f={t} at={4 + i * 8} x={x0 + i * (w + gap)} y={320} w={w} h={540} turn={(s.cards.length - 1) / 2 - i + Math.sin(f / 28) * 2}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 40, background: "#141211", boxShadow: shadow, padding: 46, boxSizing: "border-box", fontFamily: LIGHT, color: C.cream }}>
          <div style={{ fontSize: 42, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{c.label}</div>
          <div style={{ position: "absolute", left: 46, bottom: 104, fontSize: fit(c.value, 400, 190), fontWeight: 600, letterSpacing: "-0.06em", color: PILLS[i], whiteSpace: "nowrap" }}>{c.value}</div>
          <div style={{ position: "absolute", left: 46, right: 46, bottom: 44, fontFamily: MONO, fontSize: 22, color: "#B3AEA6", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.source}</div>
        </div>
      </Stand>
    ))}</>
  );
};

const Steps: React.FC<S> = ({ f, t, s }) => (
  <Stand f={t} at={2} x={360} y={290} w={1200} h={120 + s.steps.length * 109 - 44} turn={-3 + Math.sin(f / 30) * 2}>
    <div style={{ position: "absolute", inset: 0, borderRadius: 40, background: "#FFFFFF", boxShadow: shadow, padding: "60px 70px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 44 }}>
      {s.steps.map((line, i) => {
        const on = io(t, 20 + i * 16, 30 + i * 16);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 40, opacity: 0.35 + 0.65 * on }}>
            <span style={{ display: "inline-flex", transform: "scale(1.7)" }}><Tick on={on} /></span><span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 56, letterSpacing: "-0.02em", color: INK, whiteSpace: "nowrap" }}>{line}</span>
          </div>
        );
      })}
    </div>
  </Stand>
);

const Shot: React.FC<S> = ({ f, t, s }) => (
  <Stand f={t} at={-4} x={340} y={250} w={1240} h={740} turn={-3 + t / 26 + Math.sin(f / 40)}>
    <Img src={staticFile(s.shot!)} style={{ display: "block", width: "100%", borderRadius: 26, boxShadow: shadow }} />
  </Stand>
);

const KIND = { cards: Cards, steps: Steps, shot: Shot };
const Body: React.FC<{ f: number; h: House }> = ({ f, h }) => {
  const { said } = timesOf(h);
  if (f >= said) return <Said f={f - said} src={`shader:${h.said.shader}`} a={h.said.a} b={h.said.b} />;
  const i = Math.min(h.scenes.length - 1, Math.floor((f - OPEN) / SCENE)), s = h.scenes[i], t = f - OPEN - i * SCENE, Kind = KIND[s.kind];
  return (
    <AbsoluteFill><Grid />
      <Head f={f} at={OPEN + i * SCENE + 4} a={s.a} b={s.b} size={fit(`${s.a} ${s.b}`, 1640, 112)} />
      <Kind f={f} t={t} s={s} />
    </AbsoluteFill>
  );
};

/** The sounds under each scene; film() adds the opening's turn and a whoosh under every wipe. */
const cuesOf = (h: House): Cue[] => h.scenes.flatMap((s, i): Cue[] => {
  const at = OPEN + i * SCENE;
  if (s.kind === "cards") return s.cards.map((_, k): Cue => ["tick", at + 12 + k * 8, 0.4]);
  if (s.kind === "steps") return s.steps.map((_, k): Cue => ["tick", at + 22 + k * 16, 0.4]);
  return [["click", at + 30, 0.5]];
});

const build = (h: House) => film(timesOf(h).end, timesOf(h).wipes, cuesOf(h), ({ f }) => <Opening f={f} o={h.open} />, ({ f }) => <Body f={f} h={h} />);

export const HouseFilm: React.FC<House> = (h) => {
  const Film = useMemo(() => build(h).film, [h]);
  return <Film />;
};

/** Refuses props that do not fit before a frame is drawn; the length follows the scene count. */
export const houseMetadata: CalculateMetadataFunction<House> = ({ props }) => {
  const h = HouseSchema.parse(props), problems = problemsOf(h);
  if (problems.length) throw new Error(`The house film does not fit:\n${problems.join("\n")}`);
  return { durationInFrames: build(h).frames };
};
