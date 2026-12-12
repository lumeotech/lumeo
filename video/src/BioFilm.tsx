import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from "remotion";
import { planSeries } from "../../src/lib/brand-series.ts";
import { C, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { Coin, Frame, Label, PixelWipe, SUNSET, SUNSET_STOPS, Tick, type From } from "./HubFilm";
import { P } from "./IdlexBadges";
import { DARK_CARD, SHADOW, WHITE_CARD, grad, pop, up } from "./IdlexCollab";
import { LUMEO, LUMEO_UPDATES, U49 } from "./series-data";
import { Frame as SeriesFrame } from "./SeriesIntro";
import { LIGHT, Ground } from "./StyleStudy";
import wrappedPost from "../../brand/x/wrapped/wrapped-post.png";
import wrappedStory from "../../brand/x/wrapped/wrapped-story.png";

/**
 * The Lumeo bio film (12 Dec 2026): "Brand in the browser. Pixels on shared GPUs. One brand, every visual." in the house
 * style the owner picked (the Hub film's frame: the object across the top, a hairline, the title bottom left, the facts
 * with their sources bottom right), with chapters of its own.
 *
 * Chapter 03, Pixels on shared GPUs, only exists when a real partner job is passed in (`job`, read from the Idlex
 * Explorer). Without one the film skips it and never says the GPU line: on 12 Dec production was still in mock mode
 * with no GPUNODE_* secrets and 0 Lumeo jobs, so "lumeo-bio-no-gpu.mp4" is the cut that can ship.
 * Figures: 13 formats (src/lib/formats.ts), 14 languages (src/lib/translate.ts), 6 checks (src/lib/audit.ts), the kit
 * as POST /api/kit/from-link read lumeo.technology on 12 Dec, Wrapped cards from brand/x/wrapped (real wallets).
 * Music: scripts/bio-music.mjs <bars> (120 BPM, one bar = 60 frames, every cut on a downbeat).
 * Render: see index-bio-film.tsx.
 */

export const BIO_FPS = 30;
const BEAT = 15, BAR = 60;
const INK = P.ink, SOFT = "#6F6A63", CARD_MUTED = "#B3AEA6", AMBER = "#F5C451";

/** A verified partner job as the Idlex Explorer shows it. Pass only a real one. */
export type GpuJob = { id: string; date: string; model: string; upscale?: string; seconds: number; node?: string; image: string; explorer: string };
export type BioProps = { job: GpuJob | null };

/** Chapter lengths in bars; the GPU chapter only with a job. */
export const bioBars = (job: GpuJob | null) => [3, 5, 5, ...(job ? [3] : []), 3];
export const bioFrames = (job: GpuJob | null) => bioBars(job).reduce((a, b) => a + b, 0) * BAR;

type S = { f: number; g: number; job: GpuJob | null };
const typed = (text: string, f: number, at: number, speed = 1) => text.slice(0, Math.max(0, Math.floor((f - at) * speed)));
const Caret: React.FC<{ f: number; on: boolean }> = ({ f, on }) => <span style={{ opacity: on && Math.floor(f / 8) % 2 === 0 ? 1 : 0, color: C.ember }}>|</span>;
const Chip: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ display: "inline-block", padding: "6px 12px", borderRadius: 8, background: "#1E1B19", fontFamily: TEXT, fontWeight: 500, fontSize: 17, color: "#E4DFD7", whiteSpace: "nowrap", ...style }}>{children}</span>
);

/* ---------- 00 the bio ---------- */

const LINES = [
  { n: "01", text: "Brand in the browser.", gpu: false },
  { n: "03", text: "Pixels on shared GPUs.", gpu: true },
  { n: "02", text: "One brand, every visual.", gpu: false },
];

const Open: React.FC<S> = ({ f, g, job }) => {
  const c = pop(f, 4, 15);
  const lines = LINES.filter((l) => !l.gpu || job);
  return (
    <Frame f={f} g={g} glow={50} n="00" label="LUMEO" a="Everything Lumeo does," b="in one bio." facts={<><Label color={INK}>Lumeo's bio on X</Label><Label>12 Dec 2026</Label></>}>
      <div style={{ position: "absolute", left: 360, right: 360, top: 70, ...WHITE_CARD, borderRadius: 28, padding: "40px 54px", ...up(f, 2, 40) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={104} turn={(1 - c) * -200 + Math.sin(f / 40) * 10} grow={io(f, 4, 40)} /></div>
          <div>
            <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 58, letterSpacing: "-0.035em", color: INK, lineHeight: 1 }}>Lumeo</div>
            <div style={{ marginTop: 8, fontFamily: MONO, fontSize: 22, color: SOFT }}>lumeo.technology</div>
          </div>
        </div>
        <div style={{ marginTop: 34, display: "flex", flexDirection: "column", gap: 16 }}>
          {lines.map((l, i) => (
            <div key={l.n} style={{ display: "flex", alignItems: "baseline", gap: 22, ...up(f, BEAT * 2 + i * BEAT * 2, 24) }}>
              <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, color: C.ember, width: 34 }}>{l.n}</span>
              <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 52, letterSpacing: "-0.03em", color: INK }}>{l.text}</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 01 brand in the browser: a kit read from a link, then locked ---------- */

// What POST /api/kit/from-link returned for lumeo.technology on 12 Dec 2026 (24 colors found; four shown).
const READ = [
  { hex: "#0B0A0A", from: "theme-color" },
  { hex: "#FFFFFF", from: "body background" },
  { hex: "#FF8B1A", from: "--color-orange-400" },
  { hex: "#FF667F", from: "--color-rose-400" },
];
const LOCKED = LUMEO.colors.map((c) => [c.role[0].toUpperCase() + c.role.slice(1), c.value] as const);

const Browser: React.FC<S> = ({ f, g }) => {
  const read = pop(f, BEAT * 3, 16), lock = pop(f, BEAT * 10, 16), locked = io(f, BEAT * 13, BEAT * 14);
  const link = typed("lumeo.technology", f, BEAT, 1.2);
  return (
    <Frame f={f} g={g} glow={40} n="01" label="BRAND IN THE BROWSER" a="Brand in" b="the browser." facts={<><Label color={INK}>Read from lumeo.technology</Label><Label>12 Dec 2026 · nothing to install</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 40, width: 1000, ...DARK_CARD, padding: "30px 34px", ...up(f, 2, 40) }}>
        <Label color={CARD_MUTED} style={{ fontSize: 18 }}>A kit from your link</Label>
        <div style={{ marginTop: 14, display: "flex", gap: 14 }}>
          <div style={{ flex: 1, background: "#221F1D", borderRadius: 12, padding: "14px 18px", fontFamily: MONO, fontSize: 26, color: C.cream, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08)" }}>{link}<Caret f={f} on={f < BEAT * 3} /></div>
          <div style={{ borderRadius: 12, background: C.cream, color: INK, fontFamily: TEXT, fontWeight: 600, fontSize: 22, padding: "0 26px", display: "flex", alignItems: "center", transform: `scale(${f >= BEAT * 2 + 10 && f < BEAT * 2 + 16 ? 0.96 : 1})` }}>Read</div>
        </div>
        <div style={{ marginTop: 22, display: "flex", gap: 20, opacity: Math.min(1, read * 1.5), transform: `translateY(${(1 - read) * 30}px)` }}>
          <div style={{ width: 250, borderRadius: 16, background: "#1E1B19", padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ height: 110, borderRadius: 10, background: "#0B0A0A", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Img src={staticFile("series/lumeo-logo-on-dark.svg")} style={{ height: 52, width: 52 * 901 / 320 }} />
            </div>
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: C.cream }}>Header logo</span>
            <span style={{ fontFamily: MONO, fontSize: 16, color: AMBER }}>from the page's SVG</span>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            {READ.map((c, i) => (
              <div key={c.hex} style={{ display: "flex", alignItems: "center", gap: 14, ...up(f, BEAT * 4 + i * 5, 16) }}>
                <span style={{ width: 34, height: 34, borderRadius: 8, background: c.hex, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18)" }} />
                <span style={{ fontFamily: MONO, fontSize: 20, color: C.cream, width: 110 }}>{c.hex}</span>
                <span style={{ fontFamily: MONO, fontSize: 18, color: AMBER }}>from {c.from}</span>
              </div>
            ))}
            <div style={{ marginTop: 6, display: "flex", gap: 10, ...up(f, BEAT * 6, 16) }}>
              <Chip>Bricolage Grotesque · headline</Chip><Chip>Instrument Sans · body</Chip>
            </div>
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1170, top: 70, width: 622, ...WHITE_CARD, borderRadius: 24, padding: "30px 34px", opacity: Math.min(1, lock * 1.5), transform: `translateZ(${(1 - lock) * -260}px) translateY(${(1 - lock) * 40}px)` }}>
        <Label style={{ fontSize: 18 }}>Lumeo's kit</Label>
        <div style={{ marginTop: 18, display: "flex", gap: 12 }}>
          {LOCKED.map(([role, hex]) => (
            <div key={role} style={{ flex: 1 }}>
              <div style={{ height: 74, borderRadius: 12, background: hex, boxShadow: "inset 0 0 0 1px rgba(20,18,17,.12)" }} />
              <div style={{ marginTop: 8, fontFamily: TEXT, fontWeight: 600, fontSize: 18, color: INK }}>{role}</div>
              <div style={{ fontFamily: MONO, fontSize: 15, color: SOFT }}>{hex}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          {["Runs in your browser", "Nothing to install"].map((t, i) => (
            <div key={t} style={{ display: "flex", alignItems: "center", gap: 12 }}><Tick on={io(f, BEAT * 11 + i * 6, BEAT * 11 + i * 6 + 8)} /><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 22, color: INK }}>{t}</span></div>
          ))}
        </div>
        <div style={{ marginTop: 20, borderRadius: 14, padding: "14px 18px", display: "flex", alignItems: "center", gap: 12, background: `rgba(20,18,17,${0.04 + 0.9 * locked})` }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={locked > 0.5 ? C.cream : INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 21, color: locked > 0.5 ? C.cream : INK }}>{locked > 0.5 ? "Locked once. Every visual uses it." : "Lock kit"}</span>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 02 one brand, every visual ---------- */

const FORMAT_NAMES = ["X banner", "Post image", "Square post", "Story", "Link preview", "LinkedIn banner", "LinkedIn post", "Instagram portrait", "Farcaster embed", "Discord banner", "Telegram post", "Page header", "Logo mark"];
const LANG_NAMES = ["English", "Indonesian", "Spanish", "Portuguese", "French", "German", "Turkish", "Vietnamese", "Japanese", "Korean", "Chinese", "Hindi", "Thai", "Arabic"];
const CHECK_NAMES = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];

const Tag: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ position: "absolute", left: 14, bottom: 14, fontFamily: MONO, fontWeight: 500, fontSize: 15, letterSpacing: "0.1em", textTransform: "uppercase", color: C.cream, background: "rgba(11,10,10,.78)", padding: "6px 10px", borderRadius: 8 }}>{children}</span>
);

const Every: React.FC<S> = ({ f, g }) => {
  const plan = useMemo(() => planSeries(LUMEO, LUMEO_UPDATES, U49), []);
  const sentence = typed("Update 49: brand videos now come in series.", f, BEAT, 1.6);
  const shown = (at: number) => { const t = pop(f, at, 16); return { opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -260}px) translateY(${(1 - t) * 40}px)` }; };
  const group = (title: string, items: string[], at: number) => (
    <div style={{ ...up(f, at, 16) }}>
      <Label color={CARD_MUTED} style={{ fontSize: 16 }}>{title}</Label>
      <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 7 }}>
        {items.map((t, i) => <span key={t} style={{ opacity: io(f, at + i * 1.5, at + i * 1.5 + 6) }}><Chip>{t}</Chip></span>)}
      </div>
    </div>
  );
  return (
    <Frame f={f} g={g} glow={55} n="02" label="ONE BRAND, EVERY VISUAL" a="One brand," b="every visual." facts={<><Label color={INK}>13 formats · 14 languages · 6 checks</Label><Label>Lumeo Studio · 12 Dec 2026</Label></>}>
      <div style={{ position: "absolute", left: 128, top: 20, width: 720, ...DARK_CARD, padding: "26px 30px", display: "flex", flexDirection: "column", gap: 20, ...up(f, 2, 40) }}>
        <div style={{ background: "#221F1D", borderRadius: 12, padding: "14px 18px", fontFamily: TEXT, fontSize: 24, color: C.cream, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.08)", minHeight: 30 }}>{sentence}<Caret f={f} on={sentence.length < 43} /></div>
        {group("13 formats", FORMAT_NAMES, BEAT * 4)}
        {group("14 languages", LANG_NAMES, BEAT * 6)}
        {group("6 checks on every visual", CHECK_NAMES, BEAT * 8)}
      </div>
      <div style={{ position: "absolute", left: 900, top: 20, display: "flex", gap: 22 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ position: "relative", ...shown(BEAT * 3) }}><SeriesFrame p={plan} frame={92} w={500} radius={16} /><Tag>Series video · 16:9</Tag></div>
          <div style={{ position: "relative", borderRadius: 16, overflow: "hidden", boxShadow: "0 50px 100px -40px rgba(20,12,8,.55)", ...shown(BEAT * 5) }}>
            <Img src={wrappedPost} style={{ width: 500, height: 500 * 9 / 16, display: "block" }} /><Tag>Wrapped card · 16:9</Tag>
          </div>
        </div>
        <div style={{ position: "relative", borderRadius: 16, overflow: "hidden", boxShadow: "0 50px 100px -40px rgba(20,12,8,.55)", height: 2 * 500 * 9 / 16 + 18, ...shown(BEAT * 7) }}>
          <Img src={wrappedStory} style={{ height: 2 * 500 * 9 / 16 + 18, width: (2 * 500 * 9 / 16 + 18) * 9 / 16, display: "block" }} /><Tag>Wrapped · 9:16</Tag>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- 03 pixels on shared GPUs: only with a real, verified partner job ---------- */

const Gpu: React.FC<S> = ({ f, g, job }) => {
  if (!job) return null;
  const t = pop(f, 4, 16);
  return (
    <Frame f={f} g={g} glow={50} n="03" label="PIXELS ON SHARED GPUS" a="Pixels on" b="shared GPUs." facts={<><Label color={INK}>Idlex Explorer · partner job</Label><Label>{job.date}</Label></>}>
      <div style={{ position: "absolute", left: 210, right: 210, top: 40, ...DARK_CARD, padding: "34px 40px", display: "flex", gap: 40, opacity: Math.min(1, t * 1.5), transform: `translateZ(${(1 - t) * -300}px) rotateX(${(1 - t) * 14}deg)` }}>
        <Img src={staticFile(job.image)} style={{ width: 420, height: 420, objectFit: "cover", borderRadius: 16 }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
          <span style={{ alignSelf: "flex-start", padding: "8px 16px", borderRadius: 999, background: "#2A2210", boxShadow: "inset 0 0 0 1.5px rgba(245,196,81,.45)", fontFamily: TEXT, fontWeight: 600, fontSize: 22, color: AMBER }}>Partner job · Lumeo (unpaid)</span>
          <span style={{ fontFamily: MONO, fontSize: 24, color: C.cream }}>job {job.id}</span>
          {[["Model", job.model], ...(job.upscale ? [["Upscale", job.upscale]] : []), ["Time", `${job.seconds} s`], ...(job.node ? [["Node", job.node]] : [])].map(([k, v], i) => (
            <div key={k} style={{ display: "flex", gap: 18, alignItems: "baseline", ...up(f, BEAT + i * 6, 16) }}>
              <span style={{ fontFamily: TEXT, fontSize: 22, color: CARD_MUTED, width: 120 }}>{k}</span>
              <span style={{ fontFamily: MONO, fontSize: 24, color: C.cream }}>{v}</span>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 12, ...up(f, BEAT * 4, 16) }}><Tick on={1} /><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: C.cream }}>Verified on the Explorer</span></div>
          <span style={{ fontFamily: MONO, fontSize: 18, color: AMBER }}>{job.explorer}</span>
        </div>
      </div>
    </Frame>
  );
};

/* ---------- end: the wordmark, the URL pill, the CA ---------- */

const End: React.FC<S> = ({ f, g, job }) => {
  const c = pop(f, 4, 15);
  return (
    <Frame f={f} g={g} glow={50} n={job ? "04" : "03"} label="LUMEO" a="Lock your brand once." b="Post it everywhere." facts={<>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 14, padding: "8px 20px 8px 8px", borderRadius: 999, background: "#FFFFFF", boxShadow: `inset 0 0 0 1.5px ${P.hair}, 0 20px 40px -22px rgba(70,45,25,.35)` }}>
        <span style={{ fontFamily: MONO, fontWeight: 600, fontSize: 18, letterSpacing: "0.14em", color: C.cream, background: SUNSET, padding: "7px 14px", borderRadius: 999 }}>$LUMEO CA</span>
        <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{CA}</span>
      </span>
    </>}>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
          <div style={{ opacity: Math.min(1, c * 2) }}><Coin kind="lumeo" size={130} turn={(1 - c) * -200 + Math.sin(f / 36) * 12} /></div>
          <span style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 140, letterSpacing: "-0.05em", color: INK, ...up(f, 10, 50) }}>lumeo</span>
        </div>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 40, color: C.cream, background: INK, padding: "20px 36px", borderRadius: 18, boxShadow: SHADOW, ...up(f, BEAT * 2, 30) }}>lumeo.technology</span>
      </div>
    </Frame>
  );
};

/* ---------- the film ---------- */

const WIPES: From[] = ["tl", "c", "br", "l"];

export const LumeoBioFilm: React.FC<BioProps> = ({ job }) => {
  const f = useCurrentFrame();
  const scenes = job ? [Open, Browser, Every, Gpu, End] : [Open, Browser, Every, End];
  const bars = bioBars(job), total = bioFrames(job);
  const starts = bars.map((_, i) => bars.slice(0, i).reduce((a, b) => a + b, 0) * BAR);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {scenes.map((Scene, i) => {
        const start = starts[i], end = starts[i + 1] ?? total;
        return f >= start && f < end ? <AbsoluteFill key={i}><Scene f={f - start} g={f} job={job} /></AbsoluteFill> : null;
      })}
      {starts.slice(1).map((at, i) => <PixelWipe key={at} f={f} at={at} stops={SUNSET_STOPS} from={WIPES[i]} />)}
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, total - 20, total - 4) }} />
      <Audio src={staticFile(`audio/lumeo-bio-${total / BAR}.wav`)} />
    </AbsoluteFill>
  );
};
