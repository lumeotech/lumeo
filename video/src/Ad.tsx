import React from "react";
import { AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadText } from "@remotion/google-fonts/InstrumentSans";
import { loadFont as loadMono } from "@remotion/google-fonts/JetBrainsMono";

/**
 * Lumeo ad, 25 s at 30 fps. No crypto wording, no network names: a brand kit goes in, on-brand visuals come out.
 * One set of scenes serves 16:9 and 1:1: everything sits in a centred 1000 px column, only the light beams use the width.
 */
export const AD_FPS = 30;
export const AD_FRAMES = 750;

export const DISPLAY = loadDisplay("normal", { weights: ["700", "800"], subsets: ["latin"] }).fontFamily;
export const TEXT = loadText("normal", { weights: ["500", "600"], subsets: ["latin"] }).fontFamily;
export const MONO = loadMono("normal", { weights: ["400", "500"], subsets: ["latin"] }).fontFamily;

export const C = { ink: "#0B0A0A", card: "#141211", cream: "#F4F1EA", muted: "#8F8A83", amber: "#FFB627", ember: "#FF6B35", rose: "#E0348C", violet: "#7B3FE4", green: "#3DDC97" };
const SUNSET = `linear-gradient(120deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
export const EASE = Easing.bezier(0.16, 1, 0.3, 1);
export const io = (f: number, a: number, b: number, from = 0, to = 1) => interpolate(f, [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE });

// Scene timing (frames). Each scene overlaps the next by a short crossfade.
const S = {
  hook: [0, 100],
  intro: [92, 110],
  prompt: [194, 140],
  render: [326, 140],
  checks: [458, 104],
  formats: [554, 100],
  end: [646, 104],
} as const;

/* ---------- shared pieces ---------- */

/**
 * Background in the website's palette, made smooth: one wide sunset band glows from the top and a softer violet one from
 * the bottom. Each is a single horizontal gradient faded by an eased mask, so colors blend with no separate blobs. A
 * faint dither keeps the video encoder from banding the dark falloff. The faint dot grid matches the site.
 */
export const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  const d = (1 - Math.cos((frame / AD_FPS) * ((2 * Math.PI) / 12))) / 2;
  const bloom = interpolate(frame, [0, 20, 96, 190, 630, 680, 750], [0.55, 1, 1, 0.82, 0.82, 1, 1], { extrapolateRight: "clamp" });
  const top = "radial-gradient(62% 100% at 50% 0%, #000 0%, rgba(0,0,0,.88) 16%, rgba(0,0,0,.66) 32%, rgba(0,0,0,.42) 48%, rgba(0,0,0,.22) 64%, rgba(0,0,0,.08) 80%, transparent 100%)";
  const bottom = "radial-gradient(70% 100% at 50% 100%, #000 0%, rgba(0,0,0,.7) 22%, rgba(0,0,0,.38) 46%, rgba(0,0,0,.14) 70%, transparent 100%)";
  const dots = "radial-gradient(75% 75% at 50% 45%, #000 25%, transparent 100%)";
  return (
    <AbsoluteFill>
      <div style={{
        position: "absolute", left: "-10%", right: "-10%", top: 0, height: height * (0.78 + 0.05 * d), opacity: 0.62 * bloom,
        backgroundImage: `linear-gradient(90deg, ${C.ember} 0%, ${C.rose} 50%, ${C.violet} 100%)`,
        backgroundSize: "140% 100%", backgroundPosition: `${20 + 60 * d}% 0%`, WebkitMaskImage: top, maskImage: top,
      }} />
      <div style={{
        position: "absolute", left: "-10%", right: "-10%", bottom: 0, height: height * 0.5, opacity: 0.3 * bloom,
        backgroundImage: `linear-gradient(90deg, ${C.violet}, ${C.rose} 55%, ${C.violet})`, WebkitMaskImage: bottom, maskImage: bottom,
      }} />
      <AbsoluteFill style={{ backgroundImage: "radial-gradient(rgba(244,241,234,.08) 1.5px, transparent 1.5px)", backgroundSize: "22px 22px", WebkitMaskImage: dots, maskImage: dots }} />
      <Dither />
    </AbsoluteFill>
  );
};

/** A barely visible noise tile that breaks up banding in the dark gradients after video compression. */
const Dither: React.FC = () => {
  const seed = Math.floor(useCurrentFrame() / 3) % 4;
  return (
    <AbsoluteFill style={{ opacity: 0.05, mixBlendMode: "overlay" }}>
      <svg width="100%" height="100%">
        <defs>
          <filter id={`dn${seed}`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves={1} seed={seed} stitchTiles="stitch" /></filter>
          <pattern id={`dp${seed}`} width="200" height="200" patternUnits="userSpaceOnUse"><rect width="200" height="200" filter={`url(#dn${seed})`} /></pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#dp${seed})`} />
      </svg>
    </AbsoluteFill>
  );
};

/** The site's moving sunset text (text-sunset-live). */
export const sunsetText = (frame: number): React.CSSProperties => ({
  backgroundImage: `linear-gradient(90deg, ${C.amber}, ${C.ember} 17%, ${C.rose} 34%, ${C.violet} 50%, ${C.rose} 66%, ${C.ember} 83%, ${C.amber})`,
  backgroundSize: "200% 100%", backgroundPosition: `${(frame * 0.5) % 200}% 50%`, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent",
});

/** The Lumeo mark: twelve rays. `grow` draws the rays out from the centre, one after another. */
export const Burst: React.FC<{ size: number; grow?: number; color?: string; spin?: number }> = ({ size, grow = 1, color, spin = 0 }) => {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" style={{ overflow: "visible", transform: `rotate(${spin}deg)` }}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="103.5" y1="0" x2="920.5" y2="0">
          <stop offset="0" stopColor={C.amber} /><stop offset="0.34" stopColor={C.ember} /><stop offset="0.68" stopColor={C.rose} /><stop offset="1" stopColor={C.violet} />
        </linearGradient>
      </defs>
      <g stroke={color ?? `url(#${id})`} strokeWidth={73.1} strokeLinecap="round">
        {Array.from({ length: 12 }, (_, k) => {
          const p = Math.max(0, Math.min(1, grow * 1.55 - k * 0.045));
          if (p <= 0) return null;
          const a = (k * Math.PI) / 6, r0 = 172, r1 = r0 + (369.8 - r0) * p;
          return <line key={k} x1={512 + r0 * Math.cos(a)} y1={512 + r0 * Math.sin(a)} x2={512 + r1 * Math.cos(a)} y2={512 + r1 * Math.sin(a)} />;
        })}
      </g>
    </svg>
  );
};

export const Wordmark: React.FC<{ size: number; style?: React.CSSProperties }> = ({ size, style }) => (
  <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.045em", color: C.cream, lineHeight: 1, ...style }}>lumeo</span>
);

/** Two-tone line in the Raycast manner: a white statement, then a muted follow-up. Words rise in one by one. */
const TwoTone: React.FC<{ a: string; b?: string; size: number; at?: number; align?: "center" | "left" }> = ({ a, b, size, at = 0, align = "center" }) => {
  const frame = useCurrentFrame();
  const fit = useFit();
  const groups = [a, b].filter(Boolean).map((g, gi) => ({ dim: gi === 1, words: (g as string).split(" ") }));
  let n = 0;
  return (
    // Each half stays on one line; the halves wrap as units, so no word is left alone on a line.
    <div style={{ width: useColumn(), textAlign: align, fontFamily: DISPLAY, fontWeight: 700, fontSize: size * fit, lineHeight: 1.1, letterSpacing: "-0.03em" }}>
      {groups.map((g, gi) => {
        if (g.dim) {
          const t = io(frame, at + n * 2.2, at + n * 2.2 + 18);
          return <span key={gi} style={{ display: "inline-block", whiteSpace: "nowrap", opacity: t, transform: `translateY(${(1 - t) * 0.45}em)`, filter: `blur(${(1 - t) * 8}px)`, ...sunsetText(frame) }}>{g.words.join(" ")}</span>;
        }
        return (
          <span key={gi} style={{ display: "inline-block", whiteSpace: "nowrap" }}>
            {g.words.map((w) => {
              const i = n++;
              const t = io(frame, at + i * 2.2, at + i * 2.2 + 16);
              return <span key={i} style={{ display: "inline-block", marginRight: "0.24em", color: C.cream, opacity: t, transform: `translateY(${(1 - t) * 0.45}em)`, filter: `blur(${(1 - t) * 8}px)` }}>{w}</span>;
            })}
          </span>
        );
      })}
    </div>
  );
};

/** Text scale: 1 on 16:9, smaller on 1:1 so the wide lines still fit. Column: the width text may use. */
const useFit = () => Math.min(1, (useVideoConfig().width - 120) / 1300);
const useColumn = () => Math.min(1600, useVideoConfig().width - 120);

/** Fades a scene in and out over its own span, with a slight lift and blur. */
const Scene: React.FC<{ len: number; children: React.ReactNode }> = ({ len, children }) => {
  const frame = useCurrentFrame();
  const t = Math.min(io(frame, 0, 12), io(frame, len - 10, len, 1, 0));
  return <AbsoluteFill style={{ opacity: t, transform: `scale(${0.985 + 0.015 * t})`, filter: t < 1 ? `blur(${(1 - t) * 6}px)` : undefined, alignItems: "center", justifyContent: "center" }}>{children}</AbsoluteFill>;
};

/** A dark glass window, like a launcher panel. */
const Glass: React.FC<{ w: number; h?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ w, h, style, children }) => (
  <div style={{
    width: w, height: h, borderRadius: 22, backgroundColor: "#131110", backgroundImage: "radial-gradient(70% 90% at 100% 0%, rgba(255,107,53,.18), transparent 60%), radial-gradient(60% 80% at 0% 100%, rgba(123,63,228,.22), transparent 65%)",
    boxShadow: "0 0 0 1px rgba(255,255,255,.1), 0 40px 120px rgba(0,0,0,.55)", overflow: "hidden", position: "relative", ...style,
  }}>{children}</div>
);

const Keycap: React.FC<{ children: React.ReactNode; size?: number; lit?: number }> = ({ children, size = 44, lit = 0 }) => (
  <div style={{
    width: size, height: size, borderRadius: size * 0.26, display: "grid", placeItems: "center", color: C.cream, fontFamily: MONO, fontSize: size * 0.36,
    background: lit ? `linear-gradient(180deg, rgba(255,107,53,${0.35 * lit}), rgba(224,52,140,${0.25 * lit})), #2a2523` : "linear-gradient(180deg, #34302d, #221f1d)",
    boxShadow: `inset 0 1px 0 rgba(255,255,255,.14), 0 0 0 1px rgba(255,255,255,.06), 0 6px 14px rgba(0,0,0,.45)${lit ? `, 0 0 ${24 * lit}px rgba(255,107,53,${0.5 * lit})` : ""}`,
  }}>{children}</div>
);

const Tick: React.FC<{ s: number; size?: number }> = ({ s, size = 26 }) => (
  <svg width={size} height={size} viewBox="-13 -13 26 26" style={{ transform: `scale(${s})` }}>
    <circle r="12" fill={C.green} />
    <path d="M-5 0.5 L-1.5 4 L5.5 -3.5" fill="none" stroke={C.ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="20" strokeDashoffset={20 * (1 - Math.min(1, s))} />
  </svg>
);

/* ---------- scenes ---------- */

/** 1. Hook. The second line arrives scattered ("off-brand") and snaps into line. */
const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const snap = io(frame, 58, 80);
  const fit = useFit();
  const word = "off-brand.";
  return (
    <Scene len={S.hook[1]}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <TwoTone a="Every post needs a visual." size={96} at={4} />
        <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 96 * fit, whiteSpace: "nowrap", letterSpacing: "-0.03em", lineHeight: 1.08, color: C.muted, opacity: io(frame, 26, 40) }}>
          Most come out{" "}
          {snap > 0.98 ? <span style={{ display: "inline-block", ...sunsetText(frame) }}>{word}</span> : <span style={{ display: "inline-block" }}>
            {word.split("").map((ch, i) => {
              const r = Math.sin(i * 12.9898) * 43758.5453, rnd = r - Math.floor(r);
              const off = 1 - snap;
              return (
                <span key={i} style={{
                  display: "inline-block", color: snap > 0.98 ? C.cream : C.muted,
                  transform: `translate(${(rnd - 0.5) * 60 * off}px, ${(rnd - 0.3) * 70 * off}px) rotate(${(rnd - 0.5) * 50 * off}deg)`,
                  
                }}>{ch}</span>
              );
            })}
          </span>}
        </div>
      </div>
    </Scene>
  );
};

/** 2. The mark draws itself, the wordmark slides out, then the promise. */
const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const grow = io(frame, 4, 40);
  const slide = spring({ frame: frame - 30, fps, config: { damping: 200 } });
  return (
    <Scene len={S.intro[1]}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 64 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28 * slide }}>
          <Burst size={180} grow={grow} spin={(1 - grow) * -60} />
          <div style={{ width: 440 * slide, overflow: "hidden", opacity: slide }}><Wordmark size={150} style={{ display: "block", transform: `translateX(${(1 - slide) * -40}px)` }} /></div>
        </div>
        <TwoTone a="One brand kit." b="Every visual, on-brand." size={64} at={48} />
      </div>
    </Scene>
  );
};

const FORMATS = [
  { name: "X banner", size: "1500 × 500", glyph: "3:1" },
  { name: "Post image", size: "16 : 9", glyph: "16:9" },
  { name: "Square post", size: "1 : 1", glyph: "1:1" },
  { name: "Page header", size: "3 : 1", glyph: "3:1" },
  { name: "Logo mark", size: "1 : 1", glyph: "◎" },
];

/** 3. One line typed into a launcher panel; the formats list appears and X banner is chosen. */
const Prompt: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const text = "Weekend update banner, bold, warm tones";
  const typed = text.slice(0, Math.floor(Math.max(0, frame - 22) * 1.15));
  const caret = Math.floor(frame / 8) % 2 === 0 || typed.length < text.length;
  const pick = io(frame, 96, 108);
  const enter = io(frame, 112, 118) - io(frame, 122, 130);
  return (
    <Scene len={S.prompt[1]}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 44 }}>
        <TwoTone a="Type one line." b="Pick your formats." size={60} at={2} />
        <Glass w={960}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "26px 30px", borderBottom: "1px solid rgba(255,255,255,.07)" }}>
            <Burst size={34} />
            <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, color: typed ? C.cream : C.muted, flex: 1, whiteSpace: "nowrap" }}>
              {typed || "Describe your visual…"}
              <span style={{ display: "inline-block", width: 3, height: 32, marginLeft: 3, verticalAlign: -5, background: C.ember, opacity: caret ? 1 : 0 }} />
            </div>
            <Keycap size={46} lit={enter}>↵</Keycap>
          </div>
          <div style={{ padding: "14px 14px 18px" }}>
            <div style={{ fontFamily: MONO, fontSize: 15, letterSpacing: "0.14em", color: C.muted, padding: "6px 16px 10px" }}>FORMATS</div>
            {FORMATS.map((f, i) => {
              const t = spring({ frame: frame - 62 - i * 4, fps, config: { damping: 200 } });
              const active = i === 0 ? pick : 0;
              return (
                <div key={f.name} style={{
                  display: "flex", alignItems: "center", gap: 18, padding: "12px 16px", borderRadius: 14, opacity: t, transform: `translateY(${(1 - t) * 16}px)`,
                  background: `rgba(255,255,255,${0.065 * active})`, boxShadow: active ? `inset 0 0 0 1px rgba(255,255,255,${0.08 * active})` : undefined,
                }}>
                  <Keycap size={42} lit={active}>{f.glyph}</Keycap>
                  <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 25, color: C.cream, flex: 1 }}>{f.name}</span>
                  <span style={{ fontFamily: MONO, fontSize: 18, color: C.muted }}>{f.size}</span>
                </div>
              );
            })}
          </div>
        </Glass>
      </div>
    </Scene>
  );
};

/** The composed X banner: scene, logo and headline. `noise` 1→0 shows the denoise; `layout` brings the brand layers in. */
const Banner: React.FC<{ w: number; noise: number; layout: number; guide: number; seed: number }> = ({ w, noise, layout, guide, seed }) => {
  const h = w / 3;
  return (
    <div style={{ width: w, height: h, borderRadius: 18, overflow: "hidden", position: "relative", background: SUNSET }}>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(40% 80% at 78% 30%, rgba(255,182,39,.55), transparent 70%), radial-gradient(50% 90% at 20% 110%, rgba(123,63,228,.6), transparent 70%)` }} />
      <svg width={w} height={h} style={{ position: "absolute", inset: 0, opacity: noise }}>
        <defs>
          <filter id={`bn${seed}`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} /><feColorMatrix values="1.7 0 0 0 -0.35  0 1.7 0 0 -0.35  0 0 1.7 0 -0.35  0 0 0 0 1" /></filter>
          <pattern id={`bp${seed}`} width="240" height="240" patternUnits="userSpaceOnUse"><rect width="240" height="240" filter={`url(#bn${seed})`} /></pattern>
        </defs>
        <rect width={w} height={h} fill={`url(#bp${seed})`} />
      </svg>
      <div style={{ position: "absolute", left: w * 0.06, top: h * 0.14, display: "flex", alignItems: "center", gap: w * 0.012, opacity: io(layout, 0, 0.5), transform: `translateY(${(1 - io(layout, 0, 0.5)) * -14}px)` }}>
        <div style={{ width: w * 0.07, height: w * 0.07, borderRadius: w * 0.016, background: C.ink, display: "grid", placeItems: "center" }}><Burst size={w * 0.05} /></div>
        <Wordmark size={w * 0.04} />
      </div>
      <div style={{ position: "absolute", left: w * 0.06, bottom: h * 0.16, fontFamily: DISPLAY, fontWeight: 800, fontSize: w * 0.085, letterSpacing: "-0.045em", lineHeight: 0.95, color: C.cream, textShadow: "0 4px 30px rgba(40,10,30,.25)", opacity: io(layout, 0.3, 0.9), transform: `translateY(${(1 - io(layout, 0.3, 0.9)) * 24}px)` }}>
        Weekend update
      </div>
      <div style={{ position: "absolute", left: w * 0.04, top: h * 0.1, right: w * 0.04, bottom: h * 0.1, border: "2px dashed rgba(255,255,255,.75)", borderRadius: 8, opacity: guide }} />
    </div>
  );
};

/** 4. The background renders step by step, then the brand layers land inside the safe area. */
const Render: React.FC = () => {
  const frame = useCurrentFrame();
  const step = Math.round(interpolate(frame, [16, 84], [1, 25], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }));
  const noise = interpolate(step, [1, 25], [1, 0]);
  const layout = io(frame, 88, 118);
  const guide = io(frame, 84, 94) - io(frame, 118, 130);
  const done = step >= 25;
  return (
    <Scene len={S.render[1]}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 44 }}>
        <TwoTone a="Rendered on GPU nodes." b="Composed in your browser." size={60} at={2} />
        <Glass w={960} style={{ padding: 30 }}>
          <Banner w={900} noise={noise} layout={layout} guide={guide} seed={frame % 7} />
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 24, fontFamily: MONO, fontSize: 19, color: C.muted }}>
            <span style={{ color: done ? C.green : C.cream }}>{done ? (layout > 0.9 ? "composed · inside safe area" : "render done") : "rendering on a GPU node"}</span>
            <div style={{ flex: 1, height: 6, borderRadius: 3, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
              <div style={{ width: `${(step / 25) * 100}%`, height: "100%", background: `linear-gradient(90deg, ${C.amber}, ${C.rose})` }} />
            </div>
            <span>step {String(step).padStart(2, "0")}/25</span>
          </div>
        </Glass>
      </div>
    </Scene>
  );
};

const CHECKS = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];

/** 5. Six brand checks tick in under the finished banner. */
const Checks: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const passed = CHECKS.filter((_, i) => frame > 24 + i * 7).length;
  return (
    <Scene len={S.checks[1]}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40 }}>
        <TwoTone a="Checked before it ships." size={60} at={2} />
        <Banner w={720} noise={0} layout={1} guide={0} seed={0} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 300px)", gap: 14 }}>
          {CHECKS.map((c, i) => {
            const s = spring({ frame: frame - 24 - i * 7, fps, config: { damping: 12, stiffness: 160 } });
            return (
              <div key={c} style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 18px", borderRadius: 16, background: "#141211", boxShadow: "0 0 0 1px rgba(255,255,255,.1)", opacity: Math.min(1, s * 1.4) }}>
                <Tick s={s} />
                <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 23, color: C.cream }}>{c}</span>
              </div>
            );
          })}
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.08em", color: passed === 6 ? C.green : C.muted }}>{passed}/6 CHECKS PASS</div>
      </div>
    </Scene>
  );
};

/** A small on-brand frame for the formats spread. */
const FormatCard: React.FC<{ w: number; h: number; kind: "wide" | "post" | "square" | "logo" }> = ({ w, h, kind }) => (
  <div style={{ width: w, height: h, borderRadius: 14, overflow: "hidden", position: "relative", background: kind === "logo" ? C.ink : SUNSET, boxShadow: "0 0 0 1px rgba(255,255,255,.1), 0 24px 60px rgba(0,0,0,.5)" }}>
    {kind !== "logo" && <div style={{ position: "absolute", inset: 0, background: "radial-gradient(45% 80% at 80% 25%, rgba(255,182,39,.5), transparent 70%), radial-gradient(55% 90% at 15% 110%, rgba(123,63,228,.55), transparent 70%)" }} />}
    {kind === "logo" ? (
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><Burst size={Math.min(w, h) * 0.62} /></div>
    ) : (
      <>
        <div style={{ position: "absolute", left: "7%", top: kind === "wide" ? "14%" : "9%" }}><Burst size={Math.min(w, h) * (kind === "wide" ? 0.26 : 0.18)} color={C.cream} /></div>
        <div style={{ position: "absolute", left: "7%", bottom: kind === "wide" ? "16%" : "11%", width: "52%", height: Math.min(w, h) * 0.1, borderRadius: 6, background: C.cream }} />
        <div style={{ position: "absolute", left: "7%", bottom: `calc(${kind === "wide" ? "16%" : "11%"} + ${Math.min(w, h) * 0.15}px)`, width: "34%", height: Math.min(w, h) * 0.1, borderRadius: 6, background: "rgba(244,241,234,.85)" }} />
      </>
    )}
  </div>
);

/** 6. Every format at once: the frames fly in tilted and settle flat. */
const Formats: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const flat = io(frame, 10, 60);
  const cards: { x: number; y: number; w: number; h: number; kind: "wide" | "post" | "square" | "logo"; label: string; from: [number, number] }[] = [
    { x: -495, y: -200, w: 470, h: 157, kind: "wide", label: "X banner", from: [-300, -120] },
    { x: -495, y: -10, w: 470, h: 157, kind: "wide", label: "Page header", from: [-340, 160] },
    { x: 25, y: -200, w: 470, h: 264, kind: "post", label: "Post image", from: [320, -140] },
    { x: 25, y: 98, w: 150, h: 150, kind: "square", label: "Square", from: [120, 300] },
    { x: 199, y: 98, w: 150, h: 150, kind: "logo", label: "Logo mark", from: [360, 260] },
  ];
  return (
    <Scene len={S.formats[1]}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 70 }}>
        <TwoTone a="One brand." b="Every visual." size={84} at={4} />
        <div style={{ width: 1000, height: 470, position: "relative", perspective: 1800, transform: `scale(${useVideoConfig().width < 1400 ? 0.88 : 1})` }}>
          <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `rotateX(${(1 - flat) * 26}deg) rotateZ(${(1 - flat) * -8}deg) scale(${0.9 + 0.1 * flat})` }}>
            {cards.map((c, i) => {
              const t = spring({ frame: frame - 4 - i * 4, fps, config: { damping: 18, stiffness: 90 } });
              return (
                <div key={c.label} style={{ position: "absolute", left: 500 + c.x, top: 235 + c.y, opacity: Math.min(1, t * 1.3), transform: `translate(${c.from[0] * (1 - t)}px, ${c.from[1] * (1 - t)}px)` }}>
                  <div style={{ fontFamily: MONO, fontSize: 16, color: C.muted, marginBottom: 8, letterSpacing: "0.04em" }}>{c.label}</div>
                  <FormatCard w={c.w} h={c.h} kind={c.kind} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Scene>
  );
};

/** 7. End card. */
const End: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 4, fps, config: { damping: 200 } });
  const pill = io(frame, 46, 64);
  return (
    <Scene len={S.end[1] + 12}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 46 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26, transform: `scale(${0.9 + 0.1 * s})`, opacity: s }}>
          <Burst size={140} grow={io(frame, 2, 30)} />
          <Wordmark size={120} />
        </div>
        <TwoTone a="Brand kit in." b="On-brand visuals out." size={64} at={22} />
        <div style={{ opacity: pill, transform: `translateY(${(1 - pill) * 12}px)`, padding: "16px 30px", borderRadius: 999, fontFamily: MONO, fontSize: 26, color: C.cream, background: "rgba(20,18,17,.8)", boxShadow: "0 0 0 1px rgba(255,255,255,.12), inset 0 1px 0 rgba(255,255,255,.08)" }}>
          lumeo.technology
        </div>
      </div>
    </Scene>
  );
};

export const Ad: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <Sequence from={S.hook[0]} durationInFrames={S.hook[1]}><Hook /></Sequence>
    <Sequence from={S.intro[0]} durationInFrames={S.intro[1]}><Intro /></Sequence>
    <Sequence from={S.prompt[0]} durationInFrames={S.prompt[1]}><Prompt /></Sequence>
    <Sequence from={S.render[0]} durationInFrames={S.render[1]}><Render /></Sequence>
    <Sequence from={S.checks[0]} durationInFrames={S.checks[1]}><Checks /></Sequence>
    <Sequence from={S.formats[0]} durationInFrames={S.formats[1]}><Formats /></Sequence>
    <Sequence from={S.end[0]}><End /></Sequence>
  </AbsoluteFill>
);
