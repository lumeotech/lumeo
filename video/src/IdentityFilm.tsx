import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from "remotion";
import { brandSheet, signalKit } from "../../src/lib/brand-sheet.ts";
import { planCard } from "../../src/lib/cards.ts";
import { formatById, type FormatId } from "../../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../../src/lib/kit.ts";
import { BG_LABEL, planLayouts, type BgStyle, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { isMarkTile, markPattern, markTileProblems, markTransform, PATTERN_LABEL, PATTERN_PRESETS, type MarkTile, type PatternPreset } from "../../src/lib/pattern.ts";
import { signalColors, signalPairs } from "../../src/lib/signal.ts";
import LayoutSvg from "../../src/components/LayoutSvg";
import { C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { DARK_CARD, Label, PixelWipe, SHADOW, drift, grad, pop, up } from "./IdlexCollab";
import { Eyebrow, Ground, LIGHT } from "./StyleStudy";

/**
 * The identity-tools film (logo pattern, brand sheet, Signal palette): the same styling rules as the series intro
 * (SeriesIntro.tsx, brand/x/STYLE-premium-study.md), on a layout of its own. Paper with the faint grid, a numbered mono
 * eyebrow, Bricolage at 500 with the second phrase in the sunset, one glow per scene, dark product cards, soft cuts with
 * the sunset pixel wipe between some chapters, an end card with the URL pill and the CA. Where the intro puts the title
 * left and the product right, every chapter here centres a one-line title at the top and one large object under it.
 * Everything shown is the product: patterns from markPattern, posts from planLayouts drawn by LayoutSvg, the brand sheet
 * as drawBrandSheet made it, Signal values from signalPairs, Studio's own labels.
 * Music: scripts/identity-music.mjs, 120 BPM, one bar = 60 frames, cuts on downbeats. 16:9, 48 s.
 * Render: npx remotion render src/index-identity-film.tsx IdentityFilm ../brand/video/lumeo-identity-tools.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const FILM_FPS = 30;
const BEAT = 15, BAR = 60;
const STARTS = [0, 2, 6, 9, 12, 16, 18, 21].map((b) => b * BAR);
export const FILM_FRAMES = 24 * BAR;
type Cut = "blur" | "sunset" | "zoom";
const CUTS: Cut[] = ["blur", "sunset", "blur", "sunset", "sunset", "blur", "zoom"];

const INK = "#141211", SOFT = "#6F6A63", CARD_MUTED = "#A29D95";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;
const MARK = staticFile("teaser/lumeo-icon.svg");
const LUMEO: Kit = { ...SAMPLE_KIT, ticker: "LUMEO", logo: { src: MARK, aspect: 1 }, colors: [...SAMPLE_KIT.colors, { role: "extra", value: "#7B3FE4" }] };
const PAL = LUMEO.colors.map((c) => c.value);
const LINE = "Version 2.0 is live: exports are 40% faster";

type P = { f: number };

/* ---------- pieces ---------- */

const Glow: React.FC<{ at: [number, number] }> = ({ at: [x, y] }) => (
  <AbsoluteFill style={{ background: `radial-gradient(34% 46% at ${x}% ${y}%, rgba(255,107,53,.15), rgba(224,52,140,.07) 55%, transparent 75%)` }} />
);

/** This film's title: the eyebrow and one line, centred at the top; the second phrase sweeps in, in the sunset. */
const Title: React.FC<P & { n: string; label: string; a: string; b: string }> = ({ f, n, label, a, b }) => {
  const sweep = io(f, 14, 38);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 92, display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
      <div style={up(f, 0)}><Eyebrow n={n} label={label} /></div>
      <div style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 96, lineHeight: 1.04, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>
        {a.split(" ").map((w, i) => <span key={i} style={{ display: "inline-block", marginRight: "0.24em", ...up(f, 4 + i * 3, 40) }}>{w}</span>)}
        <span style={{ display: "inline-block", ...grad(SUNSET), paddingBottom: 12, paddingRight: "0.06em", clipPath: `inset(-20% ${(1 - sweep) * 100}% -20% 0)` }}>{b}</span>
      </div>
    </div>
  );
};

/** A layout at `w` px wide, drawn by the site's own SVG preview. */
const Post: React.FC<{ l: Layout; w: number; style?: BgStyle; pal?: string[]; radius?: number; shadow?: boolean }> = ({ l, w, style, pal = PAL, radius = 18, shadow = true }) => (
  <div style={{ width: w, height: (w * l.height) / l.width, borderRadius: radius, overflow: "hidden", boxShadow: shadow ? "0 50px 100px -40px rgba(20,12,8,.55)" : undefined, ...FONT_VARS }}>
    <LayoutSvg layout={l} logoSrc={MARK} bg={{ imageUrl: null, palette: pal, seed: 3, style }} label="" />
  </div>
);

/** A pattern at full strength as a plain layout of its own size. */
const patternLayout = (preset: PatternPreset, w: number, h: number, seed = 3): Layout => ({
  id: preset, variant: "mark", format: "post-16x9", width: w, height: h, ground: PAL[0], usesBackground: false, layers: markPattern(PAL, w, h, seed, preset, false),
  safe: { x: 0, y: 0, w, h }, logoClear: { x: 0, y: 0, w: 0, h: 0 }, checks: [], pass: true,
});

const Tick: React.FC<{ on: number; size?: number }> = ({ on, size = 26 }) => (
  <span style={{ width: size, height: size, borderRadius: 99, background: `rgba(61,220,151,${0.18 * on})`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" style={{ opacity: on }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={C.green} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

const Chip: React.FC<{ on: boolean; children: React.ReactNode; dark?: boolean }> = ({ on, children, dark = true }) => (
  <span style={{ padding: "10px 20px", borderRadius: 99, fontFamily: TEXT, fontWeight: 600, fontSize: 20, whiteSpace: "nowrap",
    background: on ? (dark ? C.cream : INK) : "transparent", color: on ? (dark ? INK : C.cream) : dark ? CARD_MUTED : SOFT,
    boxShadow: on ? "none" : `inset 0 0 0 1px ${dark ? "rgba(255,255,255,.14)" : "rgba(20,18,17,.14)"}` }}>{children}</span>
);

/* ---------- open: the mark alone, then it tiles out into the pattern ---------- */

const Open: React.FC<P> = ({ f }) => {
  const tiles = useMemo(() => markPattern(PAL, 1920, 1080, 3, "tile", false).filter(isMarkTile), []);
  const dot = pop(f, 4, 14);
  return (
    <AbsoluteFill>
      <Glow at={[50, 50]} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {tiles.map((t, i) => {
          const d = Math.hypot(t.rect.x + t.rect.w / 2 - 960, t.rect.y + t.rect.h / 2 - 540) / 1100;
          const o = io(f, BEAT * 3 + d * 40, BEAT * 3 + d * 40 + 14) * 0.2;
          return o > 0 ? <image key={i} href={MARK} x={t.rect.x} y={t.rect.y} width={t.rect.w} height={t.rect.h} opacity={o} transform={markTransform(t)} preserveAspectRatio="xMidYMid meet" /> : null;
        })}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <Img src={MARK} style={{ width: 230, height: 230, transform: `scale(${0.6 + 0.4 * dot})`, opacity: Math.min(1, dot * 2) }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 01 pattern: the four presets on one big frame, one per bar ---------- */

const Pattern: React.FC<P> = ({ f }) => {
  const layouts = useMemo(() => PATTERN_PRESETS.map((p) => patternLayout(p, 1920, 1080)), []);
  const i = Math.min(3, Math.max(0, Math.floor((f - 24) / BAR)));
  const card = pop(f, BEAT, 16), change = io(f, 24 + i * BAR, 24 + i * BAR + 10);
  return (
    <AbsoluteFill>
      <Glow at={[50, 62]} />
      <Title f={f} n="01" label="PATTERN" a="Your mark," b="as a pattern." />
      <div style={{ position: "absolute", left: 0, right: 0, top: 312, display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
        <div style={{ position: "relative", width: 1040, height: 585, opacity: Math.min(1, card * 1.5), transform: `${drift(f, 0.5)} translateY(${(1 - card) * 60}px)` }}>
          {i > 0 && <div style={{ position: "absolute", inset: 0 }}><Post l={layouts[i - 1]} w={1040} radius={24} /></div>}
          <div style={{ position: "absolute", inset: 0, opacity: i > 0 ? change : 1, transform: `scale(${i > 0 ? 0.98 + 0.02 * change : 1})` }}><Post l={layouts[i]} w={1040} radius={24} /></div>
        </div>
        <div style={{ display: "flex", gap: 8, padding: 8, borderRadius: 99, background: INK, boxShadow: SHADOW, ...up(f, BEAT * 2) }}>
          {PATTERN_PRESETS.map((p, k) => <Chip key={p} on={k === i}>{PATTERN_LABEL[p]}</Chip>)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 02 whole mark: quarter turns and a mirror, and the check that holds it ---------- */

const POSES: MarkTile["mark"][] = [
  { turn: 0, flip: false, opacity: 1 }, { turn: 1, flip: false, opacity: 1 }, { turn: 2, flip: false, opacity: 1 }, { turn: 3, flip: false, opacity: 1 }, { turn: 0, flip: true, opacity: 1 },
];

const Whole: React.FC<P> = ({ f }) => {
  const tiles = useMemo(() => markPattern(PAL, 1920, 1080, 3, "tile", false), []);
  const count = tiles.filter(isMarkTile).length, problems = markTileProblems(tiles).length;
  const k = Math.min(POSES.length - 1, Math.max(0, Math.floor((f - 30) / 24)));
  const t = io(f, 30 + k * 24, 30 + k * 24 + 12);
  const cur = POSES[k];
  // Each beat a quarter turn on from the last; the last pose turns home and mirrors at once.
  const deg = k === 0 ? 0 : (k - 1) * 90 + 90 * t, sx = cur.flip ? 1 - 2 * t : 1;
  const tile: MarkTile = { type: "logo", rect: { x: 0, y: 0, w: 1, h: 1 }, mark: cur };
  const rows: [string, string][] = [["Square cell", `${count} of ${count} tiles`], ["Quarter turns, mirror", "0°, 90°, 180°, 270°"], ["Contain-fit", "the file's own proportions"]];
  const card = pop(f, BEAT, 16);
  return (
    <AbsoluteFill>
      <Glow at={[40, 62]} />
      <Title f={f} n="02" label="WHOLE MARK" a="Turned and mirrored." b="Never redrawn." />
      <div style={{ position: "absolute", left: 0, right: 0, top: 330, display: "flex", justifyContent: "center", gap: 48, alignItems: "center", opacity: Math.min(1, card * 1.5), transform: `translateY(${(1 - card) * 60}px)` }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, alignItems: "center" }}>
          <div style={{ width: 470, height: 470, ...DARK_CARD, position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", inset: 40, border: `3px dashed ${C.ember}`, borderRadius: 6, opacity: 0.85 }} />
            <Img src={MARK} style={{ width: 340, height: 340, transform: `rotate(${deg}deg) scaleX(${sx})` }} />
          </div>
          <span style={{ fontFamily: MONO, fontSize: 20, color: SOFT, opacity: 0.4 + 0.6 * t }}>{markTransform(tile).replace(/translate\([^)]*\) /, "").replace(/ translate\([^)]*\)$/, "")}</span>
        </div>
        <div style={{ width: 640, ...DARK_CARD, padding: "34px 36px", display: "flex", flexDirection: "column", gap: 20 }}>
          <Label color={CARD_MUTED} style={{ fontSize: 16 }}>Logo check · full tile, 1920 × 1080</Label>
          {rows.map(([a, b], i) => {
            const on = io(f, BEAT * 3 + i * 10, BEAT * 3 + i * 10 + 8);
            return (
              <div key={a} style={{ display: "flex", alignItems: "center", gap: 16, paddingBottom: 16, borderBottom: "1px solid rgba(255,255,255,.08)", opacity: 0.35 + 0.65 * on }}>
                <Tick on={on} />
                <span style={{ flex: 1, fontFamily: TEXT, fontWeight: 600, fontSize: 26, color: C.cream }}>{a}</span>
                <span style={{ fontFamily: MONO, fontSize: 20, color: CARD_MUTED }}>{b}</span>
              </div>
            );
          })}
          <div style={{ display: "flex", alignItems: "baseline", gap: 14, ...up(f, BEAT * 6) }}>
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, color: C.cream, lineHeight: 1 }}>{problems}</span>
            <span style={{ fontFamily: TEXT, fontSize: 22, color: CARD_MUTED }}>tiles stretched, skewed or recolored</span>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 03 posts: the pattern behind real posts, and their contrast ---------- */

const POSTS: { id: FormatId; style: BgStyle; h: number }[] = [
  { id: "post-16x9", style: "mark-tile", h: 430 }, { id: "square", style: "mark-closeup", h: 430 }, { id: "story", style: "mark-posneg", h: 430 },
];

const Posts: React.FC<P> = ({ f }) => {
  const ls = useMemo(() => POSTS.map((p) => planLayouts(LUMEO, formatById(p.id)!, parseAnnouncement(LINE), 3).find((l) => l.pass)!), []);
  return (
    <AbsoluteFill>
      <Glow at={[50, 64]} />
      <Title f={f} n="03" label="BEHIND POSTS" a="Behind the words," b="still readable." />
      <div style={{ position: "absolute", left: 0, right: 0, top: 340, display: "flex", justifyContent: "center", gap: 36, alignItems: "flex-start" }}>
        {POSTS.map((p, i) => {
          const l = ls[i], w = (p.h * l.width) / l.height;
          const ratio = /([\d.]+):1/.exec(l.checks.find((c) => c.name === "Text contrast")?.detail ?? "")?.[1] ?? "";
          return (
            <div key={p.id} style={{ display: "flex", flexDirection: "column", gap: 20, ...up(f, BEAT * 2 + i * 6, 50) }}>
              <div style={{ transform: drift(f + i * 40, 0.4) }}><Post l={l} w={w} style={p.style} /></div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, ...up(f, BEAT * 5 + i * 6) }}>
                <Tick on={io(f, BEAT * 5 + i * 6, BEAT * 5 + i * 6 + 10)} size={24} />
                <Label color={INK} style={{ fontSize: 16 }}>{BG_LABEL[p.style]}</Label>
                <Label color={SOFT} style={{ fontSize: 16 }}>{Number(ratio).toFixed(1)}:1</Label>
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 04 brand sheet: one page per kit, its sections in order ---------- */

const SHEET_W = 980;

const Sheet: React.FC<P> = ({ f }) => {
  const plan = useMemo(() => brandSheet(LUMEO, 3), []);
  const k = SHEET_W / plan.width, h = plan.height * k;
  // The header, then the five panels as drawn, each on a beat.
  const parts = [{ x: 0, y: 0, w: plan.width, h: 190 }, ...plan.boxes.filter((b) => b.alpha === 0.045).map((b) => b.rect)];
  const card = pop(f, BEAT, 16), src = staticFile("identity/brand-sheet.png");
  return (
    <AbsoluteFill>
      <Glow at={[50, 62]} />
      <Title f={f} n="04" label="BRAND SHEET" a="One kit." b="One sheet." />
      <div style={{ position: "absolute", left: (1920 - SHEET_W) / 2, top: 296, width: SHEET_W, height: h, borderRadius: 18, overflow: "hidden", background: PAL[0], boxShadow: "0 50px 100px -40px rgba(20,12,8,.55)", opacity: Math.min(1, card * 1.5), transform: `${drift(f, 0.4)} translateY(${(1 - card) * 60}px)` }}>
        {parts.map((r, i) => {
          const t = pop(f, BEAT * 2 + i * 10, 18);
          return (
            <div key={i} style={{ position: "absolute", left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k, overflow: "hidden", opacity: Math.min(1, t * 1.4), transform: `translateY(${(1 - t) * 18}px)` }}>
              <Img src={src} style={{ position: "absolute", left: -r.x * k, top: -r.y * k, width: SHEET_W, height: h, maxWidth: "none" }} />
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 296 + h + 26, display: "flex", justifyContent: "center", gap: 14, ...up(f, BEAT * 10) }}>
        <Chip on dark={false}>PNG · 2400 × 1700</Chip><Chip on={false} dark={false}>PDF · one page</Chip><Chip on={false} dark={false}>Pattern presets</Chip>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 05 Signal: black, white, grey and the kit's accent, every pair checked ---------- */

const Signal: React.FC<P> = ({ f }) => {
  const sc = useMemo(() => signalColors("#FF6B35"), []);
  const pairs = useMemo(() => signalPairs(sc), [sc]);
  const parts: [string, number, string, string][] = [
    [sc[0], 0.34, "Black · ground", "every pair passes"], [sc[3], 0.14, "Grey", `${pairs[2].ratio.toFixed(1)}:1 on black`],
    [sc[2], 0.3, "White", `${pairs[0].ratio.toFixed(1)}:1 on black`], [sc[1], 0.22, "Signal", `${pairs[1].ratio.toFixed(1)}:1 on black`],
  ];
  const W = 1400;
  return (
    <AbsoluteFill>
      <Glow at={[50, 60]} />
      <Title f={f} n="05" label="SIGNAL" a="Black, white, grey." b="One signal." />
      <div style={{ position: "absolute", left: (1920 - W) / 2, top: 380, width: W, height: 300, display: "flex", borderRadius: 24, overflow: "hidden", boxShadow: SHADOW }}>
        {parts.map(([color, share, name, note], i) => {
          const t = io(f, 10 + i * 7, 10 + i * 7 + 14), on = color === sc[2] || color === sc[1] ? "#0A0A0A" : "#FFFFFF";
          return (
            <div key={name} style={{ width: W * share * t, background: color, padding: t > 0.6 ? "26px 26px" : 0, display: "flex", flexDirection: "column", justifyContent: "space-between", overflow: "hidden", whiteSpace: "nowrap" }}>
              <Label color={on} style={{ fontSize: 16, opacity: 0.75 * io(f, 24 + i * 7, 34 + i * 7) }}>{name}</Label>
              <div style={{ opacity: io(f, 24 + i * 7, 34 + i * 7) }}>
                <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: on }}>{color}</div>
                <div style={{ fontFamily: MONO, fontSize: 18, color: on, opacity: 0.75, marginTop: 6 }}>{note}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 730, display: "flex", justifyContent: "center", gap: 30, ...up(f, BEAT * 4) }}>
        {[["Text on black", pairs[0]], ["Signal on black", pairs[1]], ["Black on signal", pairs[3]]].map(([n, p]) => (
          <span key={n as string} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Tick on={io(f, BEAT * 4, BEAT * 5)} size={24} /><Label color={INK} style={{ fontSize: 16 }}>{n as string}</Label>
            <Label color={SOFT} style={{ fontSize: 16 }}>{(p as { ratio: number }).ratio.toFixed(1)}:1</Label>
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 06 in Studio: the background row, the sheet and the Signal kit ---------- */

const STUDIO_STYLES: BgStyle[] = ["mark-tile", "mark-closeup", "mark-posneg", "mark-giant"];

const Studio: React.FC<P> = ({ f }) => {
  const post = useMemo(() => planLayouts(LUMEO, formatById("post-16x9")!, parseAnnouncement(LINE), 3).find((l) => l.pass)!, []);
  const story = useMemo(() => planCard(signalKit(LUMEO), formatById("story")!, { kicker: "LUMEO · SIGNAL", hero: "Live", sub: "the new release is out today", proof: { line: "", qr: null } }, 1).find((l) => l.pass)!, []);
  const i = Math.min(3, Math.max(0, Math.floor((f - BEAT * 2) / BEAT / 2)));
  const card = pop(f, BEAT / 2, 16);
  return (
    <AbsoluteFill>
      <Glow at={[50, 62]} />
      <Title f={f} n="06" label="IN STUDIO" a="In Studio," b="on every kit." />
      <div style={{ position: "absolute", left: (1920 - 1360) / 2, top: 300, width: 1360, ...DARK_CARD, padding: 30, display: "flex", gap: 30, opacity: Math.min(1, card * 1.5), transform: `translateY(${(1 - card) * 60}px)` }}>
        <div style={{ width: 300, display: "flex", flexDirection: "column", gap: 14 }}>
          <Label color={CARD_MUTED} style={{ fontSize: 15 }}>1 · Brand kit</Label>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, background: "#221F1D" }}>
            <Img src={MARK} style={{ width: 40, height: 40 }} /><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 22, color: C.cream }}>Lumeo</span>
          </div>
          {["Brand sheet", "Signal palette (as a new kit)"].map((b, k) => {
            const hit = io(f, BEAT * (8 + k * 2), BEAT * (8 + k * 2) + 6) * (1 - io(f, BEAT * (9 + k * 2), BEAT * (9 + k * 2) + 8));
            return <span key={b} style={{ padding: "12px 14px", borderRadius: 12, fontFamily: TEXT, fontSize: 18, color: hit > 0.3 ? C.cream : CARD_MUTED, boxShadow: `inset 0 0 0 1px rgba(255,255,255,${0.12 + 0.5 * hit})`, background: `rgba(255,107,53,${0.12 * hit})` }}>{b}</span>;
          })}
          <div style={{ marginTop: 10, alignSelf: "center", opacity: io(f, BEAT * 10, BEAT * 11) }}><Post l={story} w={170} pal={signalKit(LUMEO).colors.map((c) => c.value)} style="mark-posneg" radius={12} shadow={false} /></div>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "nowrap" }}>
            <Label color={CARD_MUTED} style={{ fontSize: 15, marginRight: 6 }}>Background</Label>
            {(["glow", "grid", ...STUDIO_STYLES] as BgStyle[]).map((s) => <Chip key={s} on={s === STUDIO_STYLES[i]}>{BG_LABEL[s]}</Chip>)}
          </div>
          <Post l={post} w={960} style={STUDIO_STYLES[i]} radius={14} shadow={false} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- end: mark and wordmark, the pill, the CA ---------- */

const End: React.FC<P> = ({ f }) => (
  <AbsoluteFill>
    <Glow at={[50, 44]} />
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
      <div style={up(f, 2, 40)}><Img src={staticFile("series/lumeo-logo.svg")} style={{ height: 130, width: (130 * 901) / 320, display: "block" }} /></div>
      <div style={{ marginTop: 46, fontFamily: LIGHT, fontWeight: 500, fontSize: 84, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap", ...up(f, BEAT, 40) }}>
        Your logo, <span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>as a system.</span>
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

const sceneStyle = (i: number, f: number): React.CSSProperties | null => {
  const start = STARTS[i], end = STARTS[i + 1] ?? FILM_FRAMES;
  const inCut = i ? CUTS[i - 1] : null, outCut = i < CUTS.length ? CUTS[i] : null;
  const pre = inCut === "blur" || inCut === "zoom" ? 6 : 0, post = outCut === "blur" ? 8 : outCut === "zoom" ? 4 : 0;
  if (f < start - pre || f >= end + post) return null;
  let o = 1, s = 1, b = 0;
  if (inCut === "blur" || inCut === "zoom") { const t = io(f, start - 6, start + 12); o *= t; s *= (inCut === "zoom" ? 0.92 : 0.97) + (inCut === "zoom" ? 0.08 : 0.03) * t; b += (1 - t) * 12; }
  if (outCut === "blur") { const t = io(f, end - 12, end + 6); o *= 1 - t; s *= 1 + 0.05 * t; b += t * 12; }
  if (outCut === "zoom") { const t = io(f, end - 14, end + 2); o *= 1 - t; s *= 1 + 0.4 * t; b += t * 16; }
  return { opacity: o, transform: `scale(${s})`, filter: b > 0.2 ? `blur(${b}px)` : undefined };
};

export const IdentityFilm: React.FC = () => {
  const f = useCurrentFrame();
  const scenes = [Open, Pattern, Whole, Posts, Sheet, Signal, Studio, End];
  const stops = ["#FFD9A0", C.amber, C.ember, C.rose, C.violet];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {scenes.map((S, i) => {
        const st = sceneStyle(i, f);
        return st ? <AbsoluteFill key={i} style={st}><S f={f - STARTS[i]} /></AbsoluteFill> : null;
      })}
      {CUTS.map((c, i) => (c === "sunset" ? <PixelWipe key={i} f={f} at={STARTS[i + 1]} stops={stops} from={i % 4 === 1 ? "tl" : "br"} /> : null))}
      <AbsoluteFill style={{ background: "#F5F2EC", opacity: io(f, FILM_FRAMES - 24, FILM_FRAMES - 4) }} />
      <Audio src={staticFile("audio/lumeo-identity.wav")} />
    </AbsoluteFill>
  );
};

export const FILM_STILLS = { open: 105, pattern: STARTS[1] + 200, whole: STARTS[2] + 150, posts: STARTS[3] + 150, sheet: STARTS[4] + 200, signal: STARTS[5] + 100, studio: STARTS[6] + 150, end: STARTS[7] + 120 };
