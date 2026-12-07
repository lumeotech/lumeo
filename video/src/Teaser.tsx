import React from "react";
import { AbsoluteFill, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FORMATS, type FormatId } from "../../src/lib/formats.ts";
import { Backdrop, Burst, C, DISPLAY, MONO, TEXT, Wordmark, io, sunsetText } from "./Ad";
import { KITS, Visual, plan, slices, type TeaserKit } from "./Visual";

/**
 * Lumeo Studio teaser, 32 s at 30 fps. Features only: no token, no ticker, no prices. 3D comes from CSS perspective
 * (cards on a ring, an exploded layer stack, a curved wall of formats, a dealt deck); 2D from kinetic type, a check
 * ring and UI chips. Every visual on screen is planned by the site's own layout engine; the UI shots are real
 * captures of the studio (scripts/capture-teaser.mjs).
 */
export const TEASER_FPS = 30;
export const TEASER_FRAMES = 960;

const S = {
  cosmos: [0, 116],
  title: [104, 92],
  kit: [184, 124],
  ai: [296, 140],
  layers: [424, 156],
  checks: [568, 108],
  formats: [664, 120],
  batch: [772, 104],
  end: [864, 96],
} as const;

const ease = Easing.bezier(0.22, 1, 0.36, 1);
const lerp = (f: number, a: number, b: number, from: number, to: number, e = ease) => interpolate(f, [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });

/* ---------- shared pieces ---------- */

/** A receding floor grid that drifts slowly, so every scene sits in a space. */
export const Floor: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ perspective: 900, perspectiveOrigin: "50% 30%", overflow: "hidden", opacity: 0.55 }}>
      <div style={{
        position: "absolute", left: "-60%", right: "-60%", top: "58%", height: "120%", transform: "rotateX(76deg)", transformOrigin: "50% 0%",
        backgroundImage: "linear-gradient(rgba(244,241,234,.09) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(244,241,234,.09) 1.5px, transparent 1.5px)",
        backgroundSize: "120px 120px", backgroundPosition: `0px ${(frame * 2.2) % 120}px`,
        WebkitMaskImage: "linear-gradient(180deg, #000 0%, rgba(0,0,0,.6) 40%, transparent 85%)", maskImage: "linear-gradient(180deg, #000 0%, rgba(0,0,0,.6) 40%, transparent 85%)",
      }} />
    </AbsoluteFill>
  );
};

/** Fades a scene in and out with a slight push, so cuts feel like camera moves. */
export const Scene: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const frame = useCurrentFrame();
  const t = Math.min(io(frame, 0, 14), io(frame, len - 12, len, 1, 0));
  return <AbsoluteFill style={{ opacity: t, transform: `scale(${0.97 + 0.03 * t})`, filter: t < 1 ? `blur(${(1 - t) * 8}px)` : undefined }}>{children}</AbsoluteFill>;
};

/** Words that rise in one by one; `accent` words get the moving sunset. */
export const Words: React.FC<{ text: string; at: number; size: number; accent?: string[]; weight?: number; color?: string; align?: "left" | "center"; lh?: number }> = ({ text, at, size, accent = [], weight = 800, color = C.cream, align = "left", lh = 1.02 }) => {
  const frame = useCurrentFrame();
  const lines = text.split("\n");
  let n = 0;
  return (
    <div style={{ fontFamily: DISPLAY, fontWeight: weight, fontSize: size, letterSpacing: "-0.04em", lineHeight: lh, color, textAlign: align }}>
      {lines.map((line, li) => (
        <div key={li}>
          {line.split(" ").map((w, wi) => {
            const i = n++;
            const t = io(frame, at + i * 2.4, at + i * 2.4 + 16);
            const hot = accent.includes(w.replace(/[.,]/g, ""));
            return <span key={wi} style={{ display: "inline-block", marginRight: "0.24em", opacity: t, transform: `translateY(${(1 - t) * 0.5}em) rotateX(${(1 - t) * 60}deg)`, filter: `blur(${(1 - t) * 6}px)`, ...(hot ? sunsetText(frame) : {}) }}>{w}</span>;
          })}
        </div>
      ))}
    </div>
  );
};

export const Eyebrow: React.FC<{ n: string; label: string; at?: number }> = ({ n, label, at = 0 }) => {
  const frame = useCurrentFrame();
  const t = io(frame, at, at + 14);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, opacity: t, transform: `translateX(${(1 - t) * -20}px)`, fontFamily: MONO, fontSize: 22, letterSpacing: "0.16em", color: "#FF8A5C", textTransform: "uppercase" }}>
      <span style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 999, background: "rgba(255,107,53,.14)", boxShadow: "inset 0 0 0 1px rgba(255,107,53,.4)", fontSize: 16, letterSpacing: 0 }}>{n}</span>{label}
    </div>
  );
};

export const Body: React.FC<{ text: string; at: number }> = ({ text, at }) => {
  const frame = useCurrentFrame();
  const t = io(frame, at, at + 18);
  return <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, lineHeight: 1.4, color: "#A29D95", maxWidth: 620, opacity: t, transform: `translateY(${(1 - t) * 14}px)` }}>{text}</div>;
};

/** A left column of copy for feature scenes. */
const Copy: React.FC<{ n: string; label: string; title: string; accent: string[]; body: string }> = ({ n, label, title, accent, body }) => (
  <div style={{ position: "absolute", left: 130, top: 0, bottom: 0, width: 700, display: "flex", flexDirection: "column", justifyContent: "center", gap: 30, perspective: 800 }}>
    <Eyebrow n={n} label={label} at={4} />
    <Words text={title} at={10} size={86} accent={accent} />
    <Body text={body} at={30} />
  </div>
);

/** A 3D stage: children are positioned around the centre point (x, y in px, z toward the camera). */
export const Stage: React.FC<{ children: React.ReactNode; perspective?: number; origin?: string; style?: React.CSSProperties }> = ({ children, perspective = 1700, origin = "50% 45%", style }) => (
  <AbsoluteFill style={{ perspective, perspectiveOrigin: origin, ...style }}>
    <div style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, transformStyle: "preserve-3d" }}>{children}</div>
  </AbsoluteFill>
);

export const Card: React.FC<{ x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; w: number; opacity?: number; glow?: boolean; children: React.ReactNode; style?: React.CSSProperties }> = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, w, opacity = 1, glow, children, style }) => (
  <div style={{
    position: "absolute", left: 0, top: 0, width: w, opacity, transformStyle: "preserve-3d", backfaceVisibility: "hidden",
    transform: `translate(-50%, -50%) translate3d(${x}px, ${y}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`, ...style,
  }}>
    <div style={{ borderRadius: 18, overflow: "hidden", boxShadow: `0 0 0 1px rgba(255,255,255,.12), 0 40px 90px -30px rgba(0,0,0,.85)${glow ? ", 0 30px 120px -20px rgba(255,107,53,.55)" : ""}` }}>{children}</div>
  </div>
);

export const Chip: React.FC<{ children: React.ReactNode; t: number; tone?: "green" | "plain" | "hot"; style?: React.CSSProperties }> = ({ children, t, tone = "plain", style }) => (
  <div style={{
    display: "inline-flex", alignItems: "center", gap: 10, whiteSpace: "nowrap", padding: "12px 22px", borderRadius: 999, fontFamily: MONO, fontSize: 22, opacity: t, transform: `translateY(${(1 - t) * 16}px) scale(${0.9 + 0.1 * t})`,
    color: tone === "green" ? C.green : tone === "hot" ? "#fff" : C.cream,
    background: tone === "green" ? "rgba(61,220,151,.14)" : tone === "hot" ? "linear-gradient(135deg,#ffb627,#ff6b35 45%,#e0348c)" : "rgba(20,18,17,.85)",
    boxShadow: tone === "plain" ? "0 0 0 1px rgba(255,255,255,.14)" : tone === "green" ? "0 0 0 1px rgba(61,220,151,.35)" : "0 12px 40px -10px rgba(255,107,53,.7)", ...style,
  }}>{children}</div>
);

export const Tick: React.FC<{ s: number; size?: number }> = ({ s, size = 34 }) => (
  <svg width={size} height={size} viewBox="-13 -13 26 26" style={{ transform: `scale(${Math.max(0, s)})`, flexShrink: 0 }}>
    <circle r="12" fill={C.green} />
    <path d="M-5 0.5 L-1.5 4 L5.5 -3.5" fill="none" stroke={C.ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** A UI capture in a floating glass frame. */
export const Shot: React.FC<{ src: string; w: number; h?: number; fit?: "cover" | "contain"; pos?: string }> = ({ src, w, h, fit = "cover", pos = "top left" }) => (
  <div style={{ width: w, height: h, background: "#121010", borderRadius: 18, overflow: "hidden" }}>
    <Img src={staticFile(`teaser/${src}`)} style={{ display: "block", width: "100%", height: h ? "100%" : "auto", objectFit: fit, objectPosition: pos }} />
  </div>
);

/* ---------- scenes ---------- */

const COSMOS: { k: TeaserKit; f: FormatId; line: string }[] = [
  { k: KITS.orbit, f: "x-banner", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.fern, f: "square", line: "Harvest market this Saturday" },
  { k: KITS.lumeo, f: "post-16x9", line: "The docs are live: how Lumeo keeps one brand" },
  { k: KITS.nova, f: "story", line: "Season two starts today" },
  { k: KITS.orbit, f: "link-preview", line: "We are hiring designers" },
  { k: KITS.fern, f: "post-16x9", line: "New menu: autumn edition" },
  { k: KITS.nova, f: "square", line: "Live set this Friday" },
  { k: KITS.lumeo, f: "linkedin-banner", line: "One brand. Every visual." },
  { k: KITS.orbit, f: "token-logo", line: "" },
  { k: KITS.fern, f: "story", line: "Open studio, 10 to 4" },
];

export const cardW = (f: FormatId, base = 360) => {
  const fm = FORMATS.find((x) => x.id === f)!;
  const r = fm.width / fm.height;
  return r >= 1 ? Math.min(base * 1.25, base * Math.sqrt(r)) : base * 0.62;
};

/** 1. A ring of real visuals turning in space; the camera pulls in. */
const Cosmos: React.FC = () => {
  const frame = useCurrentFrame();
  const R = 820;
  const spin = frame * 0.42 - 20;
  const dolly = lerp(frame, 0, 110, -1300, -420);
  return (
    <Scene len={S.cosmos[1]}>
      <Stage perspective={1500} origin="50% 55%">
        <div style={{ position: "absolute", transformStyle: "preserve-3d", transform: `translateY(110px) translateZ(${dolly}px) rotateX(-6deg) rotateY(${spin}deg)` }}>
          {COSMOS.map((c, i) => {
            const a = (i / COSMOS.length) * 360;
            const y = Math.sin(i * 1.7) * 110 + Math.sin(frame / 30 + i) * 12;
            const l = plan(c.k, c.f, c.line, undefined, 3 + i);
            return (
              <div key={i} style={{ position: "absolute", transformStyle: "preserve-3d", transform: `rotateY(${a}deg) translateZ(${R}px) translateY(${y}px)` }}>
                <Card w={cardW(c.f)}><Visual layout={l} kit={c.k} seed={3 + i} /></Card>
              </div>
            );
          })}
        </div>
      </Stage>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 96, perspective: 800 }}>
        <div style={{ textAlign: "center", textShadow: "0 8px 40px rgba(0,0,0,.6)" }}>
          <Words text="Every post needs a visual." at={14} size={78} align="center" />
          <Words text="Every visual needs your brand." at={44} size={78} align="center" accent={["your", "brand"]} />
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/** 2. Title. */
const Title: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 2, fps, config: { damping: 200 } });
  return (
    <Scene len={S.title[1]}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1200 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34, transform: `rotateX(${(1 - s) * 35}deg) translateZ(${(1 - s) * -300}px)`, opacity: s }}>
          <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
            <Burst size={150} grow={io(frame, 0, 30)} spin={(1 - io(frame, 0, 30)) * -90} />
            <Wordmark size={150} />
          </div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 104, letterSpacing: "-0.045em", lineHeight: 1, ...sunsetText(frame) }}>Studio</div>
          <Body text="On-brand visuals, made in your browser." at={26} />
          <Chip t={io(frame, 40, 56)}><span style={{ width: 10, height: 10, borderRadius: 99, background: C.amber, boxShadow: "0 0 12px #ffb627" }} />Preview · now open</Chip>
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

/** 3. Brand kit: the real kit panel tilts in; its colors lift out as spheres. */
const Kit: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - 6, fps, config: { damping: 18, stiffness: 70 } });
  const colors = ["#0E1B3D", "#3DDC97", "#F2F5FA"];
  return (
    <Scene len={S.kit[1]}>
      <Copy n="01" label="Brand kit" title={"Set your brand\nonce."} accent={["once"]} body="Logo, colors and typefaces, saved as a kit. Keep several brands side by side." />
      <Stage perspective={1600}>
        <Card x={430 + (1 - enter) * 500} y={10} z={0} ry={-22 + (1 - enter) * -30} rx={6} w={380} glow>
          <Shot src="kit.png" w={380} />
        </Card>
        {colors.map((c, i) => {
          const t = spring({ frame: frame - 40 - i * 7, fps, config: { damping: 11, stiffness: 90 } });
          const float = Math.sin((frame + i * 20) / 16) * 8;
          return (
            <div key={c} style={{ position: "absolute", transformStyle: "preserve-3d", transform: `translate3d(${150 - i * 26}px, ${-150 + i * 130 + float}px, ${t * 220}px)`, opacity: Math.min(1, t * 1.5) }}>
              <div style={{ width: 96, height: 96, marginLeft: -48, marginTop: -48, borderRadius: 999, background: `radial-gradient(circle at 32% 30%, rgba(255,255,255,.65), ${c} 42%, ${c} 62%, rgba(0,0,0,.55) 100%)`, boxShadow: `0 30px 50px -20px rgba(0,0,0,.8), 0 0 40px -8px ${c}` }} />
              <div style={{ position: "absolute", right: 64, top: -14, fontFamily: MONO, fontSize: 22, color: C.cream, whiteSpace: "nowrap", opacity: io(frame, 52 + i * 7, 64 + i * 7) }}>{c}</div>
            </div>
          );
        })}
        <div style={{ position: "absolute", transform: "translate3d(300px, 320px, 160px)" }}>
          <Chip t={io(frame, 70, 86)} tone="green">✓ contrast 15.5 : 1</Chip>
        </div>
      </Stage>
    </Scene>
  );
};

const DIRECTIONS = [
  { name: "The news", headline: "Orbit 2.0 is live", support: "sync is 40% faster" },
  { name: "The benefit", headline: "Sync in less time", support: "40% faster in 2.0" },
  { name: "The invite", headline: "Try Orbit 2.0", support: "now 40% faster" },
];

/** 4. AI art director: a typed idea fans out into three directions; one becomes the visual. */
const Ai: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const idea = "we shipped orbit 2.0, sync is 40% faster";
  const typed = idea.slice(0, Math.floor(Math.max(0, frame - 26) * 1.6));
  const pick = lerp(frame, 92, 116, 0, 1);
  const visual = plan(KITS.orbit, "post-16x9", "Orbit 2.0 is live: sync is 40% faster", "center");
  return (
    <Scene len={S.ai[1]}>
      <Copy n="02" label="AI art director" title={"Describe it.\nGet three\ndirections."} accent={["three"]} body="Your words in, three on-brand directions out. Numbers are kept exactly as you wrote them." />
      <Stage perspective={1500}>
        <div style={{ position: "absolute", transform: `translate3d(${470}px, -300px, 40px)`, opacity: io(frame, 14, 26) * (1 - pick) }}>
          <div style={{ width: 640, marginLeft: -320, display: "flex", alignItems: "center", gap: 14, padding: "20px 26px", borderRadius: 22, background: "rgba(20,18,17,.92)", boxShadow: "0 0 0 1px rgba(255,107,53,.45), 0 20px 60px -20px rgba(0,0,0,.8)", fontFamily: TEXT, fontSize: 28, color: C.cream }}>
            <span style={{ color: C.ember, fontSize: 30 }}>✦</span>{typed}<span style={{ width: 3, height: 32, background: C.ember, opacity: Math.floor(frame / 8) % 2 ? 1 : 0.2 }} />
          </div>
        </div>
        {DIRECTIONS.map((d, i) => {
          const t = spring({ frame: frame - 58 - i * 6, fps, config: { damping: 16, stiffness: 80 } });
          const sel = i === 0;
          const x = 470 + (i - 1) * 300 * t;
          const away = sel ? 0 : pick;
          return (
            <Card key={d.name} x={sel ? x + (470 - x) * pick : x} y={20 + (sel ? -20 * pick : 0)} z={(i === 1 ? 40 : 0) + (sel ? 160 * pick : -400 * away)} ry={(i - 1) * -16 * t * (1 - (sel ? pick : 0))} rx={4} w={300} opacity={Math.min(1, t * 1.4) * (1 - away) * (sel ? 1 - pick : 1)}>
              <div style={{ padding: 26, background: "linear-gradient(180deg, #1d1918, #141211)", height: 250, display: "flex", flexDirection: "column", gap: 12 }}>
                <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.14em", color: "#FF8A5C", textTransform: "uppercase" }}>{d.name}</span>
                <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, lineHeight: 1.02, letterSpacing: "-0.03em", color: C.cream }}>{d.headline}</span>
                <span style={{ fontFamily: TEXT, fontSize: 22, color: "#A29D95" }}>{d.support}</span>
              </div>
            </Card>
          );
        })}
        <Card x={470} y={0} z={lerp(frame, 100, 124, -200, 60)} rx={lerp(frame, 100, 124, 20, 4)} ry={lerp(frame, 100, 124, -20, -10)} w={720} opacity={lerp(frame, 100, 116, 0, 1)} glow>
          <Visual layout={visual} kit={KITS.orbit} />
        </Card>
      </Stage>
    </Scene>
  );
};

/** 5. Layers: the visual opens up into its layers in 3D, then settles into the editor. */
const Layers: React.FC = () => {
  const frame = useCurrentFrame();
  const l = plan(KITS.orbit, "post-16x9", "Orbit 2.0 is live: sync is 40% faster", "stack");
  const parts = slices(l, KITS.orbit);
  const open = Math.min(lerp(frame, 8, 46, 0, 1), lerp(frame, 96, 120, 1, 0));
  const tilt = Math.min(lerp(frame, 0, 34, 0, 1), lerp(frame, 100, 124, 1, 0));
  const toEditor = lerp(frame, 112, 136, 0, 1);
  const W = 720;
  return (
    <Scene len={S.layers[1]}>
      <Copy n="03" label="Editor" title={"Built in layers.\nEdited like a\ndesign tool."} accent={["layers"]} body="Move, resize, align and retype. Shapes in kit colors, guides, undo and shortcuts." />
      <Stage perspective={1800} origin="70% 45%">
        <div style={{ position: "absolute", transformStyle: "preserve-3d", transform: `translate3d(460px, ${90 * tilt}px, 0) rotateX(${54 * tilt}deg) rotateZ(${-30 * tilt}deg)`, opacity: 1 - toEditor }}>
          {parts.map((p, i) => (
            <div key={p.name} style={{ position: "absolute", left: -W / 2, top: (-W * 9) / 16 / 2, width: W, transformStyle: "preserve-3d", transform: `translateZ(${i * 92 * open}px)` }}>
              <div style={{ borderRadius: 14, overflow: "hidden", boxShadow: open > 0.05 ? `0 0 0 2px rgba(255,255,255,${0.1 + 0.25 * open})` : "none", background: i === 0 ? undefined : `rgba(255,255,255,${0.02 * open})` }}>
                <Visual layout={l} kit={KITS.orbit} layers={p.layers} />
              </div>
              <div style={{ position: "absolute", right: -20, top: 18, transform: "translateX(100%)", fontFamily: MONO, fontSize: 26, color: i === parts.length - 1 ? "#FF8A5C" : C.cream, opacity: open, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 28, height: 2, background: "rgba(255,255,255,.5)" }} />{p.name}
              </div>
            </div>
          ))}
        </div>
        <Card x={430} y={10} z={lerp(frame, 112, 140, -300, 0)} ry={-14} rx={5} w={940} opacity={toEditor} glow>
          <Shot src="editor.png" w={940} h={529} />
        </Card>
      </Stage>
    </Scene>
  );
};

const CHECKS = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];

/** 6. Six checks: a ring fills segment by segment while each rule ticks. */
const Checks: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const passed = CHECKS.filter((_, i) => frame > 26 + i * 8).length;
  const r = 120, c = 2 * Math.PI * r, gap = 10, seg = c / 6 - gap;
  return (
    <Scene len={S.checks[1]}>
      <Copy n="04" label="Brand checks" title={"Six checks\nbefore anything\nships."} accent={["Six"]} body="Logo, clear space, color, contrast, safe area and text length. Auto-fix repairs what fails." />
      <AbsoluteFill style={{ left: 980, right: 120, flexDirection: "row", alignItems: "center", gap: 60 }}>
        <div style={{ position: "relative", width: 300, height: 300, flexShrink: 0 }}>
          <svg width="300" height="300" viewBox="-150 -150 300 300">
            <g transform="rotate(-90)">
              {CHECKS.map((_, i) => (
                <circle key={i} r={r} fill="none" strokeWidth="18" strokeLinecap="round" stroke={i < passed ? C.green : "rgba(255,255,255,.08)"} strokeDasharray={`${seg} ${c - seg}`} strokeDashoffset={-i * (seg + gap)} style={{ filter: i < passed ? "drop-shadow(0 0 10px rgba(61,220,151,.6))" : undefined }} />
              ))}
            </g>
          </svg>
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>
            <div>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, color: C.cream, lineHeight: 1 }}>{passed}<span style={{ color: "#6f6a63" }}>/6</span></div>
              <div style={{ fontFamily: MONO, fontSize: 18, letterSpacing: "0.14em", color: passed === 6 ? C.green : "#8f8a83" }}>{passed === 6 ? "ON BRAND" : "CHECKING"}</div>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {CHECKS.map((name, i) => {
            const s = spring({ frame: frame - 26 - i * 8, fps, config: { damping: 12, stiffness: 160 } });
            return (
              <div key={name} style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 22px", borderRadius: 16, background: "rgba(20,18,17,.9)", boxShadow: "0 0 0 1px rgba(255,255,255,.08)", opacity: Math.min(1, 0.3 + s), transform: `translateX(${(1 - Math.min(1, s)) * 30}px)` }}>
                <Tick s={s} />
                <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: C.cream }}>{name}</span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Scene>
  );
};

const WALL: { k: TeaserKit; f: FormatId; line: string }[] = [
  { k: KITS.orbit, f: "story", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.orbit, f: "square", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.orbit, f: "x-banner", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.orbit, f: "post-16x9", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.orbit, f: "link-preview", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.orbit, f: "linkedin-banner", line: "Orbit 2.0 is live: sync is 40% faster" },
  { k: KITS.orbit, f: "dex-header", line: "Orbit 2.0 is live" },
  { k: KITS.orbit, f: "token-logo", line: "" },
];

/** 7. Formats: one sentence becomes every format, on a curved wall that turns. */
const Formats: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const R = 1600;
  const step = 13;
  const spin = lerp(frame, 0, S.formats[1], 26, -26, Easing.inOut(Easing.cubic));
  return (
    <Scene len={S.formats[1]}>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 96, perspective: 800 }}>
        <Eyebrow n="05" label="Eight formats" at={4} />
        <div style={{ marginTop: 24 }}><Words text="One sentence. Every format." at={10} size={84} align="center" accent={["Every", "format"]} /></div>
      </AbsoluteFill>
      <Stage perspective={1400} origin="50% 40%">
        <div style={{ position: "absolute", transformStyle: "preserve-3d", transform: `translate3d(0, 100px, ${-R + 300}px) rotateY(${spin}deg)` }}>
          {WALL.map((c, i) => {
            const a = (i - (WALL.length - 1) / 2) * step;
            const t = spring({ frame: frame - 12 - i * 4, fps, config: { damping: 18, stiffness: 70 } });
            const l = plan(c.k, c.f, c.line, undefined, 5 + i);
            return (
              <div key={c.f} style={{ position: "absolute", transformStyle: "preserve-3d", transform: `rotateY(${a}deg) translateZ(${R + (1 - t) * -900}px)`, opacity: Math.min(1, t * 1.3) }}>
                <Card w={cardW(c.f, 300)}><Visual layout={l} kit={c.k} seed={5 + i} /></Card>
                <div style={{ position: "absolute", left: 0, top: 0, transform: `translate(-50%, ${cardW(c.f, 300) / (FORMATS.find((x) => x.id === c.f)!.width / FORMATS.find((x) => x.id === c.f)!.height) / 2 + 26}px)`, fontFamily: MONO, fontSize: 18, color: "#A29D95", whiteSpace: "nowrap" }}>
                  {FORMATS.find((x) => x.id === c.f)!.name}
                </div>
              </div>
            );
          })}
        </div>
      </Stage>
    </Scene>
  );
};

const BATCH = ["Orbit 2.0 is live: sync is 40% faster", "Community call this Friday", "New: shared workspaces", "Roadmap for Q1 is out", "Weekend update: three fixes shipped", "Office hours every Tuesday"];

/** 8. Batch and export: a deck deals itself into a week of posts, then the export options pop. */
const Batch: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const chips = ["PNG", "JPG", "2×", "One ZIP", "Copy image", "Share link"];
  return (
    <Scene len={S.batch[1]}>
      <Copy n="06" label="Batch and export" title={"A week of\nposts in\none go."} accent={["week"]} body="One line per post. Download them all as one ZIP, in PNG or JPG, at 1× or 2×." />
      <Stage perspective={1600}>
        <div style={{ position: "absolute", transformStyle: "preserve-3d", transform: "translate3d(470px, -10px, 0) rotateX(16deg) rotateY(-14deg)" }}>
          {BATCH.map((line, i) => {
            const t = spring({ frame: frame - 6 - i * 5, fps, config: { damping: 16, stiffness: 90 } });
            const gx = ((i % 3) - 1) * 300, gy = (Math.floor(i / 3) - 0.5) * 185;
            const l = plan(KITS.orbit, "post-16x9", line, undefined, 3 + i);
            return (
              <Card key={i} x={gx * t} y={gy * t + (1 - t) * 260} z={(1 - t) * 400 + i * (1 - t) * 6} rz={(1 - t) * (i % 2 ? 12 : -12)} w={280} opacity={Math.min(1, t * 2)}>
                <Visual layout={l} kit={KITS.orbit} seed={3 + i} />
              </Card>
            );
          })}
        </div>
        <div style={{ position: "absolute", transform: "translate3d(430px, 330px, 100px)", display: "flex", gap: 12, marginLeft: -380, width: 760, flexWrap: "wrap", justifyContent: "center" }}>
          {chips.map((c, i) => <Chip key={c} t={io(frame, 50 + i * 4, 64 + i * 4)} tone={c === "One ZIP" ? "hot" : "plain"}>{c}</Chip>)}
        </div>
      </Stage>
    </Scene>
  );
};

/** 9. End card. */
const End: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: io(frame, 0, 14) }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 38, transform: `scale(${0.94 + 0.06 * s})`, opacity: s }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <Burst size={120} grow={io(frame, 2, 28)} />
          <Wordmark size={110} />
        </div>
        <div style={{ textAlign: "center", perspective: 800 }}>
          <Words text="One brand." at={12} size={96} align="center" />
          <Words text="Every visual." at={20} size={96} align="center" accent={["Every", "visual"]} />
        </div>
        <Chip t={io(frame, 40, 56)} tone="hot" style={{ fontSize: 28, padding: "16px 34px" }}>Try the studio · lumeo.technology/studio</Chip>
        <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: "0.12em", color: "#8f8a83", opacity: io(frame, 54, 70) }}>PREVIEW · RUNS IN YOUR BROWSER</div>
      </div>
    </AbsoluteFill>
  );
};

export const Teaser: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Floor />
    <Sequence from={S.cosmos[0]} durationInFrames={S.cosmos[1]}><Cosmos /></Sequence>
    <Sequence from={S.title[0]} durationInFrames={S.title[1]}><Title /></Sequence>
    <Sequence from={S.kit[0]} durationInFrames={S.kit[1]}><Kit /></Sequence>
    <Sequence from={S.ai[0]} durationInFrames={S.ai[1]}><Ai /></Sequence>
    <Sequence from={S.layers[0]} durationInFrames={S.layers[1]}><Layers /></Sequence>
    <Sequence from={S.checks[0]} durationInFrames={S.checks[1]}><Checks /></Sequence>
    <Sequence from={S.formats[0]} durationInFrames={S.formats[1]}><Formats /></Sequence>
    <Sequence from={S.batch[0]} durationInFrames={S.batch[1]}><Batch /></Sequence>
    <Sequence from={S.end[0]}><End /></Sequence>
  </AbsoluteFill>
);
