import React, { useMemo } from "react";
import { AbsoluteFill, Audio, spring, staticFile, useCurrentFrame } from "remotion";
import type { CardSpec } from "../../src/lib/cards.ts";
import { kitFromStored } from "../../src/lib/design/kits.ts";
import { formatById } from "../../src/lib/formats.ts";
import { planLayouts } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { C, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";
import { IdlexDot, LIME, LumeoDot, P, StatsBadge } from "./IdlexBadges";
import { CELL, hash } from "./Motion3D";
import { Post } from "./RecapMotion";
import { Eyebrow, Ground, LIGHT } from "./StyleStudy";
import kitFile from "../../brand/x/idlex-collab/kit/idlex.lumeo-kit.json";

/**
 * Lumeo × Idlex, second cut (12 Dec 2026), in the quieter style of brand/x/STYLE-premium-study.md: paper with a faint
 * pixel grid, a numbered mono eyebrow on every scene, Bricolage at 500 with the second line in a brand gradient (sunset
 * for Lumeo, lime for Idlex), one glow per scene and dark product cards. The style holds and the layout changes: a
 * centered lockup, a split, a top-left build, a flow across the top, a card with a source column, a left-aligned end card.
 * The cuts change too: a blur push, a sunset pixel wipe, a slide, a lime pixel wipe, a zoom through.
 * The music is original (scripts/collab-music.mjs, 120 BPM): one bar is 60 frames, every cut is on a downbeat and every
 * entrance on a beat. The stats card draws stats.json, the post is the site's engine in the Idlex kit, the CA shows only
 * on the end card. 16:9, 34 s.
 * Render: npx remotion render src/index-idlex.tsx LumeoXIdlexCollab ../brand/video/lumeo-x-idlex-v2.mp4 --codec h264 --crf 18 --config=remotion.site.config.js
 */

export const COLLAB_FPS = 30;
const BEAT = 15, BAR = 60;
const STARTS = [0, 2, 4, 7, 10, 13].map((b) => b * BAR);
export const COLLAB_FRAMES = 17 * BAR;
type Cut = "blur" | "sunset" | "push" | "lime" | "zoom";
const CUTS: Cut[] = ["blur", "sunset", "push", "lime", "zoom"];

const INK = P.ink, SOFT = "#6F6A63", MUTED = "#9A948B", DARK = "#141211";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const BOTH = `linear-gradient(100deg, ${C.ember}, ${C.rose} 40%, #A6E23A 70%, #5E9410)`;
export const grad = (g: string): React.CSSProperties => ({ backgroundImage: g, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent" });
export const SHADOW = "0 60px 120px -50px rgba(40,25,15,.40), 0 0 0 1px rgba(20,18,17,.06)";
export const DARK_CARD: React.CSSProperties = { background: DARK, borderRadius: 24, boxShadow: "0 50px 100px -40px rgba(20,12,8,.55)" };
export const WHITE_CARD: React.CSSProperties = { background: "#FFFFFF", borderRadius: 24, boxShadow: SHADOW };

export const pop = (f: number, at: number, damping = 16) => spring({ frame: f - at, fps: COLLAB_FPS, config: { damping, stiffness: 120 } });
/** Rises in from below with a little blur, on a beat. */
export const up = (f: number, at: number, dist = 36): React.CSSProperties => {
  const t = pop(f, at);
  return { opacity: Math.min(1, t * 1.4), transform: `translateY(${(1 - t) * dist}px)`, filter: `blur(${(1 - Math.min(1, t)) * 8}px)` };
};
/** A slow drift so a held frame never sits dead still. */
export const drift = (f: number, k = 1) => `translate(${Math.sin(f / 90) * 6 * k}px, ${Math.cos(f / 110) * 5 * k}px)`;

/* ---------- type ---------- */

/** First line word by word in ink; second line sweeps in, in its gradient. */
export const Head: React.FC<{ f: number; a: string; b: string; g: string; at: number; size?: number; align?: "left" | "center" }> = ({ f, a, b, g, at, size = 124, align = "left" }) => {
  const sweep = io(f, at + 10, at + 34);
  return (
    <div style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap", textAlign: align }}>
      <div>{a.split(" ").map((w, i) => <span key={i} style={{ display: "inline-block", marginRight: "0.24em", ...up(f, at + i * 3, size * 0.4) }}>{w}</span>)}</div>
      <div style={{ display: "inline-block", ...grad(g), paddingBottom: size * 0.12, paddingRight: "0.06em", clipPath: `inset(-20% ${(1 - sweep) * 100}% -20% 0)`, transform: `translateY(${(1 - sweep) * size * 0.18}px)` }}>{b}</div>
    </div>
  );
};

export const Label: React.FC<{ children: React.ReactNode; color?: string; style?: React.CSSProperties }> = ({ children, color = MUTED, style }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 18, letterSpacing: "0.16em", color, textTransform: "uppercase", ...style }}>{children}</span>
);

const Tick: React.FC<{ on: number }> = ({ on }) => (
  <span style={{ width: 28, height: 28, borderRadius: 99, background: `rgba(134,204,35,${0.18 * on})`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <svg width="16" height="16" viewBox="0 0 24 24" style={{ opacity: on }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={P.lime} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

/** One soft glow that breathes with the kick once the drums are in. */
const Glow: React.FC<{ at: [number, number]; lime?: boolean; global: number }> = ({ at: [x, y], lime, global }) => {
  const kick = global >= 2 * BAR && global < 15 * BAR ? Math.exp(-((global % BEAT) / BEAT) * 5) : 0;
  const a = 0.15 + kick * 0.04;
  const c = lime ? `rgba(134,204,35,${a})` : `rgba(255,107,53,${a})`, c2 = lime ? `rgba(94,148,16,${a * 0.4})` : `rgba(224,52,140,${a * 0.45})`;
  return <AbsoluteFill style={{ background: `radial-gradient(34% 46% at ${x}% ${y}%, ${c}, ${c2} 55%, transparent 75%)` }} />;
};

type SceneProps = { f: number; g: number };

/* ---------- 00 lockup: centered, the two marks meet on the beat ---------- */

const Lockup: React.FC<SceneProps> = ({ f, g }) => {
  const l = pop(f, BEAT, 14), r = pop(f, BEAT * 2, 14);
  return (
    <AbsoluteFill>
      <Glow at={[50, 48]} global={g} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + f * 0.0003})` }}>
        <div style={up(f, 2)}><Eyebrow n="00" label="COLLAB · 12 DEC 2026" /></div>
        <div style={{ display: "flex", alignItems: "center", gap: 0, margin: "54px 0 40px", height: 170 }}>
          <div style={{ transform: `translateX(${(1 - l) * -260}px) rotate(${(1 - l) * -90}deg)`, opacity: Math.min(1, l * 2) }}><LumeoDot size={160} grow={io(f, BEAT, BEAT * 3)} /></div>
          <div style={{ transform: `translateX(${(1 - r) * 260 - 26}px) rotate(${(1 - r) * 90}deg)`, opacity: Math.min(1, r * 2) }}><IdlexDot size={160} fly={io(f, BEAT * 2, BEAT * 4)} /></div>
        </div>
        <div style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 150, letterSpacing: "-0.05em", color: INK, display: "flex", gap: 40, alignItems: "baseline" }}>
          <span style={up(f, BEAT * 3, 60)}>Lumeo</span>
          <span style={{ color: MUTED, fontSize: 96, ...up(f, BEAT * 3 + 5, 60) }}>×</span>
          <span style={up(f, BEAT * 3 + 10, 60)}>Idlex</span>
        </div>
        <div style={{ display: "flex", gap: 34, marginTop: 30, ...up(f, BEAT * 5) }}>
          <Label color={SOFT}>lumeo.technology</Label><Label>·</Label><Label color={SOFT}>idlex.network</Label>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 01 two teams: title left, two dark cards stacked right ---------- */

const ProductCard: React.FC<{ f: number; at: number; dot: React.ReactNode; name: string; line: string; tilt: number }> = ({ f, at, dot, name, line, tilt }) => {
  const t = pop(f, at, 15);
  return (
    <div style={{ ...DARK_CARD, width: 720, padding: "30px 34px", display: "flex", alignItems: "center", gap: 28, opacity: Math.min(1, t * 1.5), transform: `perspective(2000px) translateX(${(1 - t) * 220}px) rotateY(${tilt + (1 - t) * -18}deg)` }}>
      {dot}
      <div>
        <div style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 56, letterSpacing: "-0.035em", color: C.cream, lineHeight: 1 }}>{name}</div>
        <div style={{ marginTop: 12 }}><Label color="#A29D95">{line}</Label></div>
      </div>
    </div>
  );
};

const SameTeam: React.FC<SceneProps> = ({ f, g }) => (
  <AbsoluteFill>
    <Glow at={[72, 50]} global={g} />
    <div style={{ position: "absolute", left: 128, top: 330, display: "flex", flexDirection: "column", gap: 44 }}>
      <div style={up(f, 0)}><Eyebrow n="01" label="TWO TEAMS" /></div>
      <Head f={f} a="Two teams." b="One collab." g={BOTH} at={4} />
    </div>
    <div style={{ position: "absolute", left: 1040, top: 250, display: "flex", flexDirection: "column", gap: 30, transform: drift(f) }}>
      <ProductCard f={f} at={BEAT} dot={<LumeoDot size={110} />} name="Lumeo" line="Brand studio · teams that post daily" tilt={-6} />
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginLeft: 88, ...up(f, BEAT * 2 + 8, 14) }}>
        <span style={{ width: 2, height: 46, background: `linear-gradient(${C.ember}, ${P.lime})` }} />
        <Label color={SOFT}>Working together</Label>
      </div>
      <ProductCard f={f} at={BEAT * 3} dot={<IdlexDot size={110} />} name="Idlex" line="GPU network · Robinhood Chain" tilt={-6} />
    </div>
  </AbsoluteFill>
);

/* ---------- 02 brand kit: title top left, a link becomes four chips, the engine's post on the right ---------- */

const KIT = kitFromStored(kitFile as Parameters<typeof kitFromStored>[0]);
const NAMES = ["Ground", "Primary", "Text", "Accent"];
const URL_TEXT = "idlex.network";

const KitScene: React.FC<SceneProps> = ({ f, g }) => {
  const layout = useMemo(() => {
    const ls = planLayouts(KIT, formatById("square")!, parseAnnouncement("Idlex × Lumeo: Lumeo now renders on Idlex"), 3, {});
    return ls.find((x) => x.pass)!;
  }, []);
  const typed = URL_TEXT.slice(0, Math.max(0, Math.floor((f - 24) * 0.7)));
  const read = io(f, 52, 60);
  const post = pop(f, BEAT * 7, 18);
  return (
    <AbsoluteFill>
      <Glow at={[74, 56]} lime global={g} />
      <div style={{ position: "absolute", left: 128, top: 104, display: "flex", flexDirection: "column", gap: 38 }}>
        <div style={up(f, 0)}><Eyebrow n="02" label="BRAND KIT" /></div>
        <Head f={f} a="One link in." b="Idlex's kit out." g={LIME} at={4} size={108} />
      </div>
      {/* the link field */}
      <div style={{ position: "absolute", left: 128, top: 520, width: 820, ...WHITE_CARD, borderRadius: 18, padding: "22px 26px", display: "flex", alignItems: "center", gap: 18, ...up(f, BEAT) }}>
        <Label>Link</Label>
        <span style={{ flex: 1, fontFamily: MONO, fontSize: 32, color: INK }}>{typed}<span style={{ opacity: f < 60 && Math.floor(f / 8) % 2 ? 1 : 0, color: C.ember }}>|</span></span>
        <span style={{ display: "flex", alignItems: "center", gap: 10, opacity: read }}><Tick on={read} /><Label color={P.deep}>Kit read</Label></span>
      </div>
      {/* four chips, one per beat */}
      <div style={{ position: "absolute", left: 128, top: 650, width: 820, ...DARK_CARD, padding: "26px 26px 22px", display: "flex", gap: 18, ...up(f, BEAT * 4 - 4) }}>
        {KIT.colors.map((c, i) => {
          const t = pop(f, BEAT * 4 + i * 6, 13);
          return (
            <div key={c.value} style={{ flex: 1, opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * -40}px)` }}>
              <div style={{ height: 120, borderRadius: 16, background: c.value, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.1)" }} />
              <div style={{ marginTop: 14, fontFamily: TEXT, fontWeight: 600, fontSize: 22, color: C.cream }}>{NAMES[i]}</div>
              <div style={{ fontFamily: MONO, fontSize: 17, color: "#A29D95" }}>{c.value}</div>
            </div>
          );
        })}
      </div>
      {/* the engine's post in the kit */}
      <div style={{ position: "absolute", left: 1150, top: 250, opacity: Math.min(1, post * 1.5), transform: `perspective(2400px) rotateY(${-14 + post * 6 + Math.sin(f / 60) * 1.5}deg) rotateX(${4 + (1 - post) * 10}deg) translateY(${(1 - post) * 80}px)` }}>
        <Post kit={KIT} layout={layout} width={620} radius={22} shadow={SHADOW} />
        <div style={{ marginTop: 22, ...up(f, BEAT * 8) }}><Label color={SOFT}>Drawn by Lumeo · in the Idlex kit</Label></div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 03 render: a flow across the top, title bottom left ---------- */

/** A background resolving from big pixels to smooth, the way a render arrives. */
const Developing: React.FC<{ t: number; w: number; h: number }> = ({ t, w, h }) => {
  const n = 16, cw = w / n, rows = Math.ceil(h / cw);
  const smooth = `radial-gradient(80% 100% at 20% 10%, rgba(166,226,58,.9), transparent 60%), radial-gradient(90% 100% at 100% 100%, rgba(255,107,53,.75), transparent 60%), #10140C`;
  return (
    <div style={{ position: "relative", width: w, height: h, borderRadius: 14, overflow: "hidden", background: "#10140C" }}>
      <div style={{ position: "absolute", inset: 0, background: smooth, opacity: io(t, 0.55, 1) }} />
      <svg width={w} height={h} style={{ position: "absolute", inset: 0, opacity: 1 - io(t, 0.6, 1) }}>
        {Array.from({ length: n * rows }, (_, k) => {
          const c = k % n, r = Math.floor(k / n), on = hash(k, 3) < t * 1.2;
          const lime = 1 - (c / n + r / rows) / 2;
          return on ? <rect key={k} x={c * cw} y={r * cw} width={cw - 1} height={cw - 1} fill={lime > 0.5 ? "#86CC23" : C.ember} opacity={0.25 + 0.6 * hash(k, 9)} /> : null;
        })}
      </svg>
    </div>
  );
};

const Node: React.FC<{ f: number; at: number; x: number; children: React.ReactNode; light?: boolean; w?: number }> = ({ f, at, x, children, light, w = 440 }) => (
  <div style={{ position: "absolute", left: x, top: 150, width: w, ...(light ? WHITE_CARD : DARK_CARD), padding: "26px 28px", ...up(f, at, 50) }}>{children}</div>
);

const Flow: React.FC<{ f: number; from: number; x0: number; x1: number }> = ({ f, from, x0, x1 }) => {
  const t = io(f, from, from + 20), p = ((f - from) / 26) % 1;
  return (
    <div style={{ position: "absolute", left: x0, top: 330, width: (x1 - x0) * t, height: 2, background: "rgba(20,18,17,.2)" }}>
      {t >= 1 ? <span style={{ position: "absolute", left: `${p * 100}%`, top: -5, width: 12, height: 12, borderRadius: 99, background: P.lime, boxShadow: "0 0 16px rgba(134,204,35,.9)" }} /> : null}
    </div>
  );
};

const Render: React.FC<SceneProps> = ({ f, g }) => {
  const dev = io(f, BEAT * 3, BEAT * 7);
  return (
    <AbsoluteFill>
      <Glow at={[50, 30]} lime global={g} />
      <Node f={f} at={0} x={128}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}><LumeoDot size={46} /><Label color="#A29D95">Lumeo studio</Label></div>
        <div style={{ marginTop: 22, fontFamily: TEXT, fontWeight: 600, fontSize: 30, color: C.cream }}>Background, please</div>
        <div style={{ marginTop: 10, fontFamily: MONO, fontSize: 19, color: "#A29D95" }}>model sd15 · post 16:9</div>
      </Node>
      <Flow f={f} from={BEAT} x0={568} x1={720} />
      <Node f={f} at={BEAT * 2} x={720} w={520}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}><IdlexDot size={46} /><Label color="#A29D95">Idlex node</Label><span style={{ flex: 1 }} /><Label color={P.lime}>{dev < 1 ? "rendering" : "done"}</Label></div>
        <div style={{ marginTop: 20 }}><Developing t={dev} w={464} h={150} /></div>
      </Node>
      <Flow f={f} from={BEAT * 7} x0={1240} x1={1352} />
      <Node f={f} at={BEAT * 8} x={1352} light>
        <Label>Idlex Explorer</Label>
        {["Job · sd15", "Sealed onchain", "Paid at market price"].map((s, i) => (
          <div key={s} style={{ display: "flex", alignItems: "center", gap: 12, marginTop: i ? 10 : 18 }}>
            <Tick on={io(f, BEAT * 8 + 8 + i * 6, BEAT * 8 + 14 + i * 6)} />
            <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 25, color: INK }}>{s}</span>
          </div>
        ))}
      </Node>
      <div style={{ position: "absolute", left: 128, top: 590, display: "flex", flexDirection: "column", gap: 40 }}>
        <div style={up(f, 4)}><Eyebrow n="03" label="RENDERED ON IDLEX" /></div>
        <Head f={f} a="Every background," b="an Idlex job." g={LIME} at={8} />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 04 stats: a one-line title, the sources in a column, the card counting up on the right ---------- */

const SOURCES = ["ProofLedger", "NodeRewardsV2", "HolderVault", "Idlex API *"];

const Stats: React.FC<SceneProps & { spec: CardSpec }> = ({ f, g, spec }) => {
  const t = pop(f, BEAT, 18);
  return (
    <AbsoluteFill>
      <Glow at={[66, 60]} lime global={g} />
      <div style={{ position: "absolute", left: 128, top: 92, display: "flex", alignItems: "baseline", gap: 40 }}>
        <div style={up(f, 0)}><Eyebrow n="04" label="STATS CARD" /></div>
      </div>
      <div style={{ position: "absolute", left: 128, top: 150, fontFamily: LIGHT, fontWeight: 500, fontSize: 76, letterSpacing: "-0.04em", color: INK, whiteSpace: "nowrap", ...up(f, 4) }}>
        Every figure has <span style={grad(LIME)}>a source.</span>
      </div>
      <div style={{ position: "absolute", left: 128, top: 360, display: "flex", flexDirection: "column", gap: 22 }}>
        <Label>Read from</Label>
        {SOURCES.map((s, i) => (
          <div key={s} style={{ display: "flex", alignItems: "center", gap: 12, ...up(f, BEAT * 2 + i * BEAT, 20) }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: i < 3 ? P.lime : MUTED }} />
            <span style={{ fontFamily: MONO, fontSize: 22, color: INK }}>{s}</span>
          </div>
        ))}
        <div style={{ marginTop: 10, ...up(f, BEAT * 6, 20) }}><Label color={SOFT}>Robinhood Chain</Label></div>
      </div>
      <div style={{ position: "absolute", left: 500, top: 280, width: 1300, height: 703, opacity: Math.min(1, t * 1.5), transform: `perspective(2600px) translateY(${(1 - t) * 140}px) rotateX(${(1 - t) * 18}deg) rotateY(${-3 + Math.sin(f / 70)}deg)` }}>
        <StatsBadge spec={spec} wide t={io(f, BEAT + 4, BEAT * 6)} bars={io(f, BEAT + 8, BEAT * 7)} />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 05 end: left-aligned tagline, links and CA; the two marks on the right ---------- */

const End: React.FC<SceneProps> = ({ f, g }) => {
  const a = pop(f, BEAT * 3, 14), b = pop(f, BEAT * 4, 14);
  const bob = (k: number) => Math.sin((f + k) / 24) * 8;
  return (
    <AbsoluteFill>
      <Glow at={[78, 46]} global={g} />
      <div style={{ position: "absolute", left: 128, top: 210, display: "flex", flexDirection: "column", gap: 46 }}>
        <div style={up(f, 0)}><Eyebrow n="05" label="LUMEO × IDLEX" /></div>
        <div style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: 132, lineHeight: 1.04, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>
          <div style={up(f, 4, 50)}>Designed in <span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>Lumeo.</span></div>
          <div style={up(f, BEAT + 4, 50)}>Rendered on <span style={{ ...grad(LIME), paddingRight: "0.05em" }}>Idlex.</span></div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 128, bottom: 112, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", gap: 14, ...up(f, BEAT * 5) }}>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: C.cream, background: INK, padding: "14px 26px", borderRadius: 14 }}>lumeo.technology</span>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: INK, background: "#FFFFFF", boxShadow: `inset 0 0 0 2px ${P.lime}`, padding: "14px 26px", borderRadius: 14 }}>idlex.network</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, ...up(f, BEAT * 6) }}>
          <Label color={SOFT}>CA</Label>
          <span style={{ fontFamily: MONO, fontSize: 21, color: INK }}>{CA}</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1330, top: 330 }}>
        <div style={{ position: "absolute", transform: `translate(${(1 - a) * 200}px, ${bob(0)}px) rotate(${(1 - a) * 120}deg)`, opacity: Math.min(1, a * 2) }}><LumeoDot size={250} /></div>
        <div style={{ position: "absolute", left: 170, top: 150, transform: `translate(${(1 - b) * 200}px, ${bob(30)}px) rotate(${(1 - b) * -120}deg)`, opacity: Math.min(1, b * 2) }}><IdlexDot size={250} /></div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- cuts ---------- */

/** Squares in a brand gradient cover the frame toward the cut and clear after it; `from` is the corner they start in. */
export const PixelWipe: React.FC<{ f: number; at: number; stops: string[]; from: "tl" | "br" }> = ({ f, at, stops, from }) => {
  if (f < at - 16 || f > at + 20) return null;
  const cover = io(f, at - 16, at - 1), reveal = io(f, at + 1, at + 20);
  const cols = 1920 / CELL, rows = Math.ceil(1080 / CELL), cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let d = (c / cols + r / rows) / 2;
    if (from === "br") d = 1 - d;
    d += (hash(r * cols + c, 7) - 0.5) * 0.08;
    const s = Math.min(1, Math.max(0, (cover - d * 0.6) / 0.4)) * (1 - Math.min(1, Math.max(0, (reveal - d * 0.6) / 0.4)));
    if (s <= 0.02) continue;
    const z = (CELL + 1) * s;
    cells.push(<rect key={r * cols + c} x={c * CELL + (CELL - z) / 2} y={r * CELL + (CELL - z) / 2} width={z} height={z} rx={s > 0.95 ? 0 : 4} fill={`url(#pw${at})`} />);
  }
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs><linearGradient id={`pw${at}`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={1920} y2={1080}>{stops.map((s, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={s} />)}</linearGradient></defs>
      {cells}
    </svg>
  );
};

/** Ease in and out (cubic), for the slide: both scenes visibly travel instead of snapping. */
export const slide = (f: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (f - a) / (b - a))); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

/** How scene `i` looks at global frame `f`, given the cut into it and the cut out of it. */
const sceneStyle = (i: number, f: number): React.CSSProperties | null => {
  const start = STARTS[i], end = STARTS[i + 1] ?? COLLAB_FRAMES;
  const inCut = i ? CUTS[i - 1] : null, outCut = i < CUTS.length ? CUTS[i] : null;
  const pre = inCut === "push" ? 14 : inCut === "blur" || inCut === "zoom" ? 6 : 0;
  const post = outCut === "push" ? 14 : outCut === "blur" ? 8 : outCut === "zoom" ? 4 : 0;
  if (f < start - pre || f >= end + post) return null;
  let o = 1, s = 1, x = 0, b = 0;
  if (inCut === "blur" || inCut === "zoom") { const t = io(f, start - 6, start + 12); o *= t; s *= (inCut === "zoom" ? 0.92 : 0.97) + (inCut === "zoom" ? 0.08 : 0.03) * t; b += (1 - t) * 12; }
  if (inCut === "push") x += 1920 * (1 - slide(f, start - 14, start + 14));
  if (outCut === "blur") { const t = io(f, end - 12, end + 6); o *= 1 - t; s *= 1 + 0.05 * t; b += t * 12; }
  if (outCut === "zoom") { const t = io(f, end - 14, end + 2); o *= 1 - t; s *= 1 + 0.4 * t; b += t * 16; }
  if (outCut === "push") x -= 1920 * slide(f, end - 14, end + 14);
  return { opacity: o, transform: `translateX(${x}px) scale(${s})`, filter: b > 0.2 ? `blur(${b}px)` : undefined };
};

export type CollabProps = { spec: CardSpec };

export const LumeoXIdlexCollab: React.FC<CollabProps> = ({ spec }) => {
  const f = useCurrentFrame();
  const scenes = [Lockup, SameTeam, KitScene, Render, (p: SceneProps) => <Stats {...p} spec={spec} />, End];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground />
      {scenes.map((S, i) => {
        const st = sceneStyle(i, f);
        return st ? <AbsoluteFill key={i} style={st}><S f={f - STARTS[i]} g={f} /></AbsoluteFill> : null;
      })}
      <PixelWipe f={f} at={STARTS[2]} stops={["#FFD9A0", C.amber, C.ember, C.rose, C.violet]} from="tl" />
      <PixelWipe f={f} at={STARTS[4]} stops={["#E4F7B8", "#A6E23A", P.lime, "#5E9410", P.deep]} from="br" />
      <AbsoluteFill style={{ background: P.paper, opacity: io(f, COLLAB_FRAMES - 24, COLLAB_FRAMES - 4) }} />
      <Audio src={staticFile("audio/lumeo-x-idlex.wav")} />
    </AbsoluteFill>
  );
};

export const COLLAB_STILLS = { lockup: 100, team: STARTS[1] + 100, kit: STARTS[2] + 160, render: STARTS[3] + 160, stats: STARTS[4] + 150, end: STARTS[5] + 150 };
