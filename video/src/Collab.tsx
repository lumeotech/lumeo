import React, { useId, useMemo } from "react";
import { AbsoluteFill, Easing, Img, Sequence, interpolate, random, staticFile, useCurrentFrame } from "remotion";
import { planCard, type CardSpec } from "../../src/lib/cards.ts";
import { FORMATS } from "../../src/lib/formats.ts";
import type { Kit } from "../../src/lib/kit.ts";
import { planLayouts, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import LayoutSvg from "../../src/components/LayoutSvg";
import { Burst, C, DISPLAY, MONO, TEXT, io } from "./Ad";
import { CA } from "./Demo";

/**
 * Collab announcement template: one 16:9 video, about 18 to 20 s, silent, pure motion graphics in the light ad look.
 * Swap the props for each collab (see video/COLLAB.md). Scenes: sparks that gather into the host's mark, the
 * "Host × Partner" lockup, a hero, then a line sweep in the gradient into the end card with the CA chip. The subtitle
 * lines run along the bottom from the hero to the sweep.
 * - hero "kit" (Lumeo as host): the partner's kit fills in as Lumeo builds it from a link, a post draws itself in that
 *   kit, then the same post in three X formats. Every post is drawn by the site's own layout engine (src/lib/layout.ts
 *   and src/components/LayoutSvg) in the partner's kit, so it is real Lumeo output.
 * - hero "merge": the two brands' color fields slide in, meet at a seam and settle into one co-branded card.
 * Render with the site config: npx remotion render src/index-collab.tsx Collab out.mp4 --props=collab.json --config=remotion.site.config.js
 */

export type Brand = {
  name: string;
  /** A file under public/ (or under --public-dir). Without one the host is drawn with the Lumeo mark. */
  logo?: string;
  /** Colors of the brand's field in the merge hero, and the tile behind its logo. */
  ground?: string;
  text?: string;
  /** Site or handle label, e.g. "lumeo.technology". */
  url?: string;
};

export type CollabProps = {
  /** The brand on the left, whose video this is. Defaults to Lumeo. */
  host?: Brand & { ca?: string; tagline?: string };
  partnerName: string;
  /** A file under public/, e.g. "collab/partner-logo.svg". Drawn on the partner's ground color. */
  partnerLogo: string;
  /** Width over height of the logo (1 for a square mark). */
  logoAspect?: number;
  /** The partner's kit: ground (background), accent (primary), text, and an optional extra. Text must read on ground. */
  partnerColors: { ground: string; accent: string; text: string; extra?: string };
  /** 2 to 4 subtitle lines, shown one per beat. */
  lines: string[];
  /** A label for the partner's site or handle, e.g. "partner.example". Typed into the link field and shown on the end card. */
  partnerUrl?: string;
  /** "kit" (Lumeo's kit from a link and its posts) or "merge" (two brands meet). Defaults to "kit". */
  hero?: "kit" | "merge";
  /** The four stops of the accent gradient (headline, sparks, sweep, CA chip). Defaults to Lumeo's sunset. */
  palette?: [string, string, string, string];
  /** The sentence the Lumeo post is drawn from (hero "kit"). */
  post?: string;
  /** The end card's second line, in the gradient. */
  endLine?: string;
  /** A Lumeo card (src/lib/cards.ts) drawn in the partner's kit; the formats beat then shows it instead of the post. */
  card?: CardSpec;
};

export const COLLAB_FPS = 30;

const INK = "#141211";
const SOFT = "#6F6A63";
const PAPER = "#F5F2EC";
const RULE = "rgba(20,18,17,.14)";
const SHADOW = "0 60px 140px -50px rgba(40,25,15,.38), 0 0 0 1px rgba(20,18,17,.06)";
const SHADOW_SM = "0 18px 40px -18px rgba(40,25,15,.22), 0 0 0 1px rgba(20,18,17,.06)";
const FONT_VARS = { "--font-display": DISPLAY, "--font-text": TEXT, "--font-jetbrains": MONO } as React.CSSProperties;

const LUMEO: NonNullable<CollabProps["host"]> = { name: "Lumeo", ground: C.ink, text: C.cream, url: "lumeo.technology", ca: CA, tagline: "A brand studio for teams posting daily." };
const hostOf = (p: CollabProps) => p.host ?? LUMEO;
const palOf = (p: CollabProps) => p.palette ?? [C.amber, C.ember, C.rose, C.violet];
const gradOf = (p: CollabProps) => { const [a, b, c, d] = palOf(p); return `linear-gradient(100deg, ${a}, ${b} 34%, ${c} 68%, ${d})`; };
const gradText = (p: CollabProps): React.CSSProperties => ({ backgroundImage: gradOf(p), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" });
const rgba = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

/* ---------- the partner's kit and real engine posts ---------- */

const ROLES = ["ground", "accent", "text", "extra"] as const;
const kitOf = (p: CollabProps): Kit => ({
  version: 1, name: p.partnerName, ticker: "", logo: { src: staticFile(p.partnerLogo), aspect: p.logoAspect ?? 1 },
  colors: [p.partnerColors.ground, p.partnerColors.accent, p.partnerColors.text, p.partnerColors.extra].filter((v): v is string => !!v).map((value, i) => ({ role: ROLES[i], value })),
  type: { display: "display", text: "text" }, rules: { logoClearSpace: 0.5, minTextContrast: 4.5 },
});
const postOf = (p: CollabProps) => p.post ?? `${p.partnerName} × Lumeo: Every post, on brand`;
const plan = (kit: Kit, format: string, line: string): Layout => {
  const ls = planLayouts(kit, FORMATS.find((x) => x.id === format)!, parseAnnouncement(line), 3, {});
  return ls.find((l) => l.pass) ?? ls[0];
};
const planOf = (kit: Kit, format: string, p: CollabProps): Layout => {
  if (!p.card) return plan(kit, format, postOf(p));
  const ls = planCard(kit, FORMATS.find((x) => x.id === format)!, p.card);
  return ls.find((l) => l.pass) ?? ls[0];
};

const Post: React.FC<{ kit: Kit; layout: Layout; width: number; css?: (cls: string) => string; radius?: number; shadow?: string }> = ({ kit, layout, width, css, radius = 20, shadow }) => {
  const cls = "p" + useId().replace(/:/g, "");
  return (
    <div className={cls} style={{ width, borderRadius: radius, overflow: "hidden", boxShadow: shadow, ...FONT_VARS }}>
      {css ? <style>{css(cls)}</style> : null}
      <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={{ imageUrl: null, palette: kit.colors.map((c) => c.value), seed: 3, style: "glow" }} label={`${kit.name} post`} />
    </div>
  );
};

/* ---------- pieces ---------- */

const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties; dur?: number }> = ({ at, children, style, dur = 26 }) => {
  const f = useCurrentFrame();
  const t = io(f, at, at + dur);
  return <div style={{ opacity: t, transform: `translateY(${(1 - t) * 34}px)`, filter: `blur(${(1 - t) * 8}px)`, ...style }}>{children}</div>;
};

const Mono: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.14em", color: SOFT, textTransform: "uppercase", ...style }}>{children}</span>
);

/** A logo on its own ground, so a light or dark mark always reads. Without a logo: the Lumeo mark. */
const Tile: React.FC<{ logo?: string; ground?: string; size: number; shadow?: boolean }> = ({ logo, ground, size, shadow = true }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.24, background: ground ?? C.ink, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: shadow ? SHADOW_SM : undefined, overflow: "hidden" }}>
    {logo ? <Img src={staticFile(logo)} style={{ maxWidth: size * 0.7, maxHeight: size * 0.7 }} /> : <Burst size={size * 0.66} />}
  </div>
);
const HostTile: React.FC<{ p: CollabProps; size: number; shadow?: boolean }> = ({ p, size, shadow }) => <Tile logo={hostOf(p).logo} ground={hostOf(p).ground} size={size} shadow={shadow} />;
const PartnerTile: React.FC<{ p: CollabProps; size: number; shadow?: boolean }> = ({ p, size, shadow }) => <Tile logo={p.partnerLogo} ground={p.partnerColors.ground} size={size} shadow={shadow} />;

/** A display size that keeps `text` within `width` (about 0.56 em per character in Bricolage at 800). */
const fit = (text: string, width: number, max: number) => Math.min(max, width / (0.56 * Math.max(1, text.length)));

const FADE = 18;
const Scene: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const f = useCurrentFrame();
  const a = io(f, 0, FADE + 6), b = io(f, len - FADE, len);
  return <AbsoluteFill style={{ opacity: a * (1 - b), filter: `blur(${(1 - a) * 10 + b * 10}px)`, transform: `scale(${1.025 - 0.025 * a + 0.02 * b})` }}>{children}</AbsoluteFill>;
};

/* ---------- 1. sparks gather into the mark ---------- */

const SPARKS = Array.from({ length: 72 }, (_, i) => ({
  x: random(`x${i}`) * 1920, y: random(`y${i}`) * 1080, a: random(`a${i}`) * Math.PI * 2, r: 110 + random(`r${i}`) * 300,
  s: 3 + random(`s${i}`) * 8, d: random(`d${i}`) * 18, tw: random(`t${i}`) * 6, star: i % 6 === 0,
}));

const Intro: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const pal = palOf(p);
  const q = io(f, 40, 66);
  const mark = io(f, 34, 70);
  const host = hostOf(p);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(${18 + 20 * mark}% ${26 + 26 * mark}% at 50% 50%, ${rgba(pal[1], 0.1 + 0.16 * mark)}, transparent 70%)` }} />
      {SPARKS.map((s, i) => {
        const c = pal[i % 4];
        const pr = io(f, s.d, s.d + 46);
        const r = s.r * (1 - 0.85 * q);
        const x = interpolate(pr, [0, 1], [s.x, 960 + Math.cos(s.a + f / 60) * r]);
        const y = interpolate(pr, [0, 1], [s.y, 540 + Math.sin(s.a + f / 60) * r]);
        const o = io(f, s.d, s.d + 12) * (0.55 + 0.45 * Math.sin(f / 5 + s.tw)) * (1 - q);
        return s.star ? (
          <svg key={i} width={s.s * 4} height={s.s * 4} viewBox="-10 -10 20 20" style={{ position: "absolute", left: x - s.s * 2, top: y - s.s * 2, opacity: o, transform: `rotate(${f * 2}deg)` }}>
            <path d="M0 -10 L2 -2 L10 0 L2 2 L0 10 L-2 2 L-10 0 L-2 -2 Z" fill={c} />
          </svg>
        ) : (
          <div key={i} style={{ position: "absolute", left: x - s.s / 2, top: y - s.s / 2, width: s.s, height: s.s, borderRadius: 99, background: c, opacity: o, boxShadow: `0 0 ${s.s * 2.5}px ${c}` }} />
        );
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        {host.logo ? (
          <div style={{ opacity: io(f, 34, 50), transform: `scale(${0.6 + 0.4 * mark}) rotate(${(1 - mark) * -30}deg)` }}><HostTile p={p} size={200} /></div>
        ) : (
          <div style={{ opacity: io(f, 34, 46), transform: `scale(${0.8 + 0.2 * mark})` }}><Burst size={220} grow={mark} spin={(1 - mark) * -40} /></div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- 2. the lockup ---------- */

const Lockup: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const host = hostOf(p);
  const rule = io(f, 6, 50);
  const l = io(f, 4, 34), r = io(f, 12, 42), x = io(f, 18, 34);
  const size = Math.min(fit(host.name, 560, 110), fit(p.partnerName, 560, 110));
  const urls = [host.url, p.partnerUrl].filter(Boolean).join("   ·   ");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + f * 0.0004})` }}>
      <div style={{ position: "absolute", top: 330, left: 960 - 760 * rule, width: 1520 * rule, height: 1.5, background: RULE }} />
      <div style={{ position: "absolute", top: 750, left: 960 - 760 * rule, width: 1520 * rule, height: 1.5, background: RULE }} />
      <Rise at={2} style={{ position: "absolute", top: 268 }}><Mono style={{ color: INK }}>A {host.name} collab</Mono></Rise>
      <div style={{ display: "flex", alignItems: "center", gap: 46 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 30, opacity: l, transform: `translateX(${(1 - l) * -80}px)`, filter: `blur(${(1 - l) * 8}px)` }}>
          <HostTile p={p} size={140} />
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.05em", color: INK, whiteSpace: "nowrap" }}>{host.name}</span>
        </div>
        <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 96, ...gradText(p), opacity: x, transform: `scale(${0.4 + 0.6 * x}) rotate(${(1 - x) * 90}deg)`, display: "inline-block" }}>×</span>
        <div style={{ display: "flex", alignItems: "center", gap: 30, opacity: r, transform: `translateX(${(1 - r) * 80}px)`, filter: `blur(${(1 - r) * 8}px)` }}>
          <PartnerTile p={p} size={140} />
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.05em", color: INK, whiteSpace: "nowrap" }}>{p.partnerName}</span>
        </div>
      </div>
      {urls ? <Rise at={30} style={{ position: "absolute", top: 784 }}><Mono>{urls}</Mono></Rise> : null}
    </AbsoluteFill>
  );
};

/* ---------- 3a. hero "kit": the kit from a link, then a post in it ---------- */

const SWATCH_NAMES = ["Background", "Primary", "Text", "Accent"];

const KitHero: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const kit = useMemo(() => kitOf(p), [p]);
  const l = useMemo(() => plan(kit, "post-16x9", postOf(p)), [kit, p]);
  const url = p.partnerUrl ?? p.partnerName;
  const typed = url.slice(0, Math.round(url.length * io(f, 14, 46)));
  const press = io(f, 50, 56) * (1 - io(f, 56, 64));
  const draw = 112;
  const css = (c: string) => {
    const rules = [`.${c} svg > g:not([data-li]){opacity:${io(f, draw, draw + 24)}}`];
    l.layers.forEach((x, i) => {
      const at = draw + 10 + i * 6, t = io(f, at, at + 20);
      const wipe = x.type === "text" ? `clip-path:inset(-20% ${(1 - t) * 100}% -20% 0);` : "";
      rules.push(`.${c} svg > g[data-li="${i}"]{transform-box:fill-box;transform-origin:center;opacity:${t};transform:translateY(${(1 - t) * 24}px) scale(${0.96 + 0.04 * t});${wipe}}`);
    });
    return rules.join("");
  };
  return (
    <>
      <Rise at={2} style={{ position: "absolute", left: 120, top: 96, display: "flex", gap: 14 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 24, color: INK, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(255,107,53,.55)", padding: "10px 20px 10px 14px", borderRadius: 12 }}><Burst size={26} />Kit from a link</span>
        <span style={{ fontFamily: MONO, fontSize: 24, color: SOFT, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)", padding: "10px 20px", borderRadius: 12 }}>Lumeo × {p.partnerName}</span>
      </Rise>
      {/* the link field */}
      <Rise at={6} style={{ position: "absolute", left: 120, top: 190, display: "flex", alignItems: "center", gap: 14, padding: "12px 12px 12px 28px", width: 700, borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM }}>
        <span style={{ flex: 1, fontFamily: MONO, fontSize: 30, color: INK, whiteSpace: "nowrap", overflow: "hidden" }}>{typed}<span style={{ display: "inline-block", width: 3, height: 30, marginLeft: 2, verticalAlign: "-5px", background: C.ember, opacity: f < 50 && Math.floor(f / 12) % 2 ? 1 : 0.1 }} /></span>
        <span style={{ padding: "12px 24px", borderRadius: 999, background: INK, color: "#F4F1EA", fontFamily: TEXT, fontWeight: 600, fontSize: 24, transform: `scale(${1 - press * 0.06})` }}>Build my kit</span>
      </Rise>
      {/* the kit filling in */}
      <div style={{ position: "absolute", left: 120, top: 300, width: 700, padding: 34, borderRadius: 28, background: "#FFFFFF", boxShadow: SHADOW, opacity: io(f, 56, 76), transform: `translateY(${(1 - io(f, 56, 80)) * 40}px)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ transform: `scale(${io(f, 68, 84)})` }}><PartnerTile p={p} size={88} /></div>
          <div>
            <Mono style={{ fontSize: 17 }}>Kit from {url}</Mono>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fit(p.partnerName, 500, 48), letterSpacing: "-0.04em", color: INK, whiteSpace: "nowrap" }}>{p.partnerName}</div>
          </div>
        </div>
        <div style={{ marginTop: 26, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          {kit.colors.map((c, i) => {
            const t = io(f, 78 + i * 7, 92 + i * 7);
            return (
              <div key={c.role} style={{ display: "flex", alignItems: "center", gap: 14, opacity: t, transform: `scale(${0.9 + 0.1 * t})` }}>
                <span style={{ width: 52, height: 52, borderRadius: 99, background: c.value, boxShadow: "0 0 0 1.5px rgba(20,18,17,.14)" }} />
                <div>
                  <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 24, color: INK }}>{SWATCH_NAMES[i]}</div>
                  <div style={{ fontFamily: MONO, fontSize: 19, color: SOFT }}>{c.value.toUpperCase()}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 24, paddingTop: 20, borderTop: `1.5px solid ${RULE}`, display: "flex", gap: 28, opacity: io(f, 104, 120) }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 28, color: INK }}>Bricolage Grotesque</span>
          <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: INK }}>Instrument Sans</span>
        </div>
      </div>
      {/* the post, drawn layer by layer in the partner's kit */}
      <Rise at={draw - 6} style={{ position: "absolute", left: 900, top: 230 }}>
        <div style={{ transform: `perspective(2600px) rotateY(${-10 + 6 * io(f, draw, 190)}deg) rotateX(4deg)` }}>
          <Post kit={kit} layout={l} width={900} css={css} shadow={SHADOW} />
        </div>
      </Rise>
      {l.pass ? (
        <Rise at={draw + 64} style={{ position: "absolute", left: 1500, top: 742 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "12px 24px 12px 14px", borderRadius: 999, background: "#FFFFFF", boxShadow: SHADOW_SM, fontFamily: TEXT, fontWeight: 600, fontSize: 26, color: INK }}>
            <span style={{ width: 28, height: 28, borderRadius: 99, background: C.green, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="17" height="17" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            6/6 brand checks
          </span>
        </Rise>
      ) : null}
    </>
  );
};

const FORMAT_ROW = [
  { id: "story", label: "Story · 9:16", w: 320 },
  { id: "square", label: "Square · 1:1", w: 460 },
  { id: "post-16x9", label: "Post · 16:9", w: 760 },
];

const Formats: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const kit = useMemo(() => kitOf(p), [p]);
  const ls = useMemo(() => FORMAT_ROW.map((x) => planOf(kit, x.id, p)), [kit, p]);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 120, height: 720, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 50 }}>
      {FORMAT_ROW.map((x, i) => (
        <Rise key={x.id} at={6 + i * 8} dur={30} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ transform: `translateY(${Math.sin((f + i * 20) / 30) * 5}px)` }}>
            <Post kit={kit} layout={ls[i]} width={x.w} radius={18} shadow={SHADOW} />
          </div>
          <Mono style={{ color: INK, fontSize: 20 }}>{x.label}</Mono>
        </Rise>
      ))}
    </div>
  );
};

/* ---------- 3b. hero "merge": two color fields meet and become one card ---------- */

/** The two brands as one card: the host's field on the left, the partner's on the right, a gradient seam between. */
const CoCard: React.FC<{ p: CollabProps; w: number; slide?: number; seam?: number; names?: number }> = ({ p, w, slide = 1, seam = 1, names = 1 }) => {
  const host = hostOf(p);
  const h = w * 0.56, half = w / 2, logo = w * 0.2;
  const side = (left: boolean) => {
    const ground = left ? host.ground ?? C.ink : p.partnerColors.ground;
    const text = left ? host.text ?? C.cream : p.partnerColors.text;
    const name = left ? host.name : p.partnerName;
    return (
      <div style={{ position: "absolute", top: 0, width: half, height: h, left: left ? -(1 - slide) * 1400 : half + (1 - slide) * 1400, background: ground, borderRadius: left ? `${w * 0.045}px 0 0 ${w * 0.045}px` : `0 ${w * 0.045}px ${w * 0.045}px 0`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: w * 0.04 }}>
        {left ? <HostTile p={p} size={logo} shadow={false} /> : <PartnerTile p={p} size={logo} shadow={false} />}
        <span style={{ opacity: names, transform: `translateY(${(1 - names) * 20}px)`, fontFamily: DISPLAY, fontWeight: 800, fontSize: fit(name, half * 0.8, w * 0.075), letterSpacing: "-0.04em", color: text, whiteSpace: "nowrap" }}>{name}</span>
      </div>
    );
  };
  return (
    <div style={{ position: "relative", width: w, height: h, boxShadow: slide > 0.98 ? SHADOW : undefined, borderRadius: w * 0.045 }}>
      {side(true)}{side(false)}
      <div style={{ position: "absolute", left: half - w * 0.004, top: h * (0.5 - seam / 2), width: w * 0.008, height: h * seam, background: `linear-gradient(180deg, ${palOf(p).join(", ")})`, borderRadius: 99 }} />
    </div>
  );
};

const MergeHero: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const slide = io(f, 4, 56), seam = io(f, 50, 78), names = io(f, 70, 96);
  const settle = io(f, 110, 160);
  const scale = 1 - 0.28 * settle;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ marginTop: -110, transform: `perspective(2600px) scale(${scale}) rotateX(${8 * settle}deg) rotateZ(${-2 * settle}deg) translateY(${Math.sin(f / 40) * 6 * settle}px)` }}>
        <CoCard p={p} w={1500} slide={slide} seam={seam} names={names} />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 4. line sweep ---------- */

const SWEEP = 44;
const Sweep: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const pal = palOf(p);
  // the band fully covers the frame around its midpoint, where the end card cuts in beneath it
  const left = interpolate(f, [0, SWEEP], [-3600, 2100], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const line = (dx: number, w: number, c: string) => <div style={{ position: "absolute", left: dx, top: 0, bottom: 0, width: w, background: c }} />;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: -240, height: 1560, left, width: 3400, transform: "skewX(-14deg)" }}>
        <div style={{ position: "absolute", inset: 0, background: gradOf(p) }} />
        {line(3400 + 36, 22, pal[3])}{line(3400 + 84, 10, pal[2])}{line(3400 + 120, 4, pal[1])}
        {line(-58, 22, pal[0])}{line(-104, 10, pal[1])}{line(-140, 4, pal[2])}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 5. end card ---------- */

const End: React.FC<{ p: CollabProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const host = hostOf(p);
  const merge = p.hero === "merge";
  const kit = useMemo(() => kitOf(p), [p]);
  const l = useMemo(() => (merge ? null : plan(kit, "post-16x9", postOf(p))), [kit, p, merge]);
  const a = `${host.name} × ${p.partnerName}`, b = p.endLine ?? "On brand, together.";
  const size = Math.min(fit(a, 1700, 150), fit(b, 1700, 150));
  const W = 760, H = (W * 9) / 16;
  return (
    <>
      <div style={{ position: "absolute", left: 112, top: 130, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.0, letterSpacing: "-0.05em", whiteSpace: "nowrap" }}>
        <Rise at={10} dur={30}><div style={{ color: INK }}>{a}</div></Rise>
        <Rise at={18} dur={30}><div style={{ ...gradText(p), paddingBottom: 24 }}>{b}</div></Rise>
      </div>
      <div style={{ position: "absolute", left: 120, bottom: 96, display: "flex", flexDirection: "column", gap: 18 }}>
        {host.tagline ? <Rise at={30}><span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 36, color: INK }}>{host.tagline}</span></Rise> : null}
        <Rise at={38} style={{ display: "flex", gap: 14 }}>
          {host.url ? <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: "#F4F1EA", background: INK, padding: "14px 26px", borderRadius: 14 }}>{host.url}</span> : null}
          {p.partnerUrl ? <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: INK, boxShadow: "0 0 0 1.5px rgba(20,18,17,.18)", padding: "14px 26px", borderRadius: 14 }}>{p.partnerUrl}</span> : null}
        </Rise>
        {host.ca ? (
          <Rise at={46}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "6px 18px 6px 6px", borderRadius: 999, background: "#FFFFFF", boxShadow: "0 0 0 1.5px rgba(20,18,17,.12)" }}>
              <span style={{ padding: "5px 12px", borderRadius: 999, background: gradOf(p), fontFamily: MONO, fontWeight: 500, fontSize: 17, letterSpacing: "0.12em", color: "#fff" }}>CA</span>
              <span style={{ fontFamily: MONO, fontSize: 19, color: INK }}>{host.ca}</span>
            </span>
          </Rise>
        ) : null}
      </div>
      <Rise at={20} dur={36} style={{ position: "absolute", left: 1060, top: 460, width: W, height: H, perspective: 2600 }}>
        <div style={{ transform: `rotateY(${-14 + Math.sin(f / 50) * 2}deg) rotateX(6deg) translateY(${Math.sin(f / 40) * 6}px)` }}>
          {l ? <Post kit={kit} layout={l} width={W} radius={20} shadow={SHADOW} /> : <CoCard p={p} w={W} />}
        </div>
      </Rise>
    </>
  );
};

/* ---------- subtitles ---------- */

/** One line per beat, centred at the bottom; the words rise in, the line fades out before the next. */
const Subtitles: React.FC<{ lines: string[]; len: number }> = ({ lines, len }) => {
  const f = useCurrentFrame();
  const beat = len / lines.length;
  const i = Math.min(lines.length - 1, Math.floor(f / beat));
  const g = f - i * beat;
  const out = io(g, beat - 12, beat);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 930, display: "flex", justifyContent: "center", gap: "0.28em", fontFamily: TEXT, fontWeight: 600, fontSize: 46, color: INK, letterSpacing: "-0.01em", opacity: 1 - out }}>
      {lines[i].split(" ").map((w, k) => {
        const t = io(g, k * 2.5, k * 2.5 + 16);
        return <span key={k} style={{ display: "inline-block", opacity: t, transform: `translateY(${(1 - t) * 18}px)`, filter: `blur(${(1 - t) * 6}px)` }}>{w}</span>;
      })}
    </div>
  );
};

/* ---------- timeline ---------- */

const LEN = { intro: 75, lockup: 105, hero: 210, formats: 105, merge: 240, end: 150 };
const timeline = (p: CollabProps) => {
  const lockup = LEN.intro - FADE;
  const hero = lockup + LEN.lockup - FADE;
  const formats = hero + LEN.hero - FADE;
  const end = p.hero === "merge" ? hero + LEN.merge : formats + LEN.formats; // a hard cut, hidden under the sweep
  return { lockup, hero, formats, end, frames: end + LEN.end };
};
export const collabFrames = (p: CollabProps) => timeline(p).frames;
/** Frames for stills: the lockup settled, the hero mid-way, the end card settled. */
export const collabStills = (p: CollabProps) => { const t = timeline(p); return { lockup: t.lockup + 60, hero: t.hero + (p.hero === "merge" ? 100 : 150), end: t.frames - 20 }; };

export const Collab: React.FC<CollabProps> = (p) => {
  const t = timeline(p);
  const pal = palOf(p);
  const sub = { from: t.hero + 20, len: t.end - 14 - (t.hero + 20) };
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(42% 55% at 72% 98%, ${rgba(pal[1], 0.26)}, transparent 70%), radial-gradient(38% 50% at 96% 76%, ${rgba(pal[2], 0.18)}, transparent 70%), radial-gradient(30% 40% at 30% 102%, ${rgba(pal[0], 0.2)}, transparent 70%)` }} />
      <Sequence durationInFrames={LEN.intro}><Scene len={LEN.intro}><Intro p={p} /></Scene></Sequence>
      <Sequence from={t.lockup} durationInFrames={LEN.lockup}><Scene len={LEN.lockup}><Lockup p={p} /></Scene></Sequence>
      {p.hero === "merge" ? (
        <Sequence from={t.hero} durationInFrames={LEN.merge}><Scene len={LEN.merge}><MergeHero p={p} /></Scene></Sequence>
      ) : (
        <>
          <Sequence from={t.hero} durationInFrames={LEN.hero}><Scene len={LEN.hero}><KitHero p={p} /></Scene></Sequence>
          <Sequence from={t.formats} durationInFrames={LEN.formats}><Scene len={LEN.formats}><Formats p={p} /></Scene></Sequence>
        </>
      )}
      <Sequence from={t.end}><End p={p} /></Sequence>
      <Sequence from={sub.from} durationInFrames={sub.len}><Subtitles lines={p.lines} len={sub.len} /></Sequence>
      <Sequence from={t.end - SWEEP / 2} durationInFrames={SWEEP}><Sweep p={p} /></Sequence>
    </AbsoluteFill>
  );
};
