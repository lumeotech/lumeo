import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { FORMATS } from "../../src/lib/formats.ts";
import { planLayouts, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { Burst, C, MONO, TEXT } from "./Ad";
import { CELL, hash } from "./Motion3D";
import { Post, starter } from "./RecapMotion";

/**
 * Two example stills for brand/x/STYLE-premium-study.md (12 Dec 2026): the light ad look made quieter. Paper with the
 * faint pixel grid, one soft sunset glow, a numbered mono eyebrow, a lighter two-line headline whose second line carries
 * the sunset, and dark real-UI objects with concrete values. Every post is drawn by the site's layout engine, and the
 * check values are the engine's own for that post. 1920 x 1080.
 * Render: npx remotion still src/index-style-study.tsx StudyChecks ../brand/x/style-study/study-checks.png --config=remotion.site.config.js
 */

const W = 1920, H = 1080;
export const LIGHT = loadDisplay("normal", { weights: ["500", "600"], subsets: ["latin"] }).fontFamily;
const PAPER = "#F5F2EC", INK = "#141211", SOFT = "#6F6A63", MUTED = "#9A948B", CARD = "#141211";
const SUNSET = `linear-gradient(100deg, ${C.amber}, ${C.ember} 34%, ${C.rose} 68%, ${C.violet})`;
const sunset: React.CSSProperties = { backgroundImage: SUNSET, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };
const SHADOW = "0 60px 120px -50px rgba(40,25,15,.40), 0 0 0 1px rgba(20,18,17,.06)";

const KIT = starter("midnight");
const SENTENCE = "Orbit 2.0 is live: sync is 40% faster";
const plan = (id: string): Layout => {
  const ls = planLayouts(KIT, FORMATS.find((f) => f.id === id)!, parseAnnouncement(SENTENCE), 3);
  return ls.find((l) => l.variant === "stack" && l.pass) ?? ls.find((l) => l.pass)!;
};

/** Paper, the faint pixel grid, and one glow. */
export const Ground: React.FC<{ glow?: [number, number] }> = ({ glow }) => {
  const cols = W / CELL, rows = Math.ceil(H / CELL), cells: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c;
    cells.push(<rect key={k} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} rx={3} fill={INK} opacity={hash(k) > 0.97 ? 0.032 : 0.016} />);
  }
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <svg width={W} height={H}>{cells}</svg>
      {glow ? <AbsoluteFill style={{ background: `radial-gradient(34% 46% at ${glow[0]}% ${glow[1]}%, rgba(255,107,53,.16), rgba(224,52,140,.07) 55%, transparent 75%)` }} /> : null}
      <AbsoluteFill style={{ background: "radial-gradient(80% 80% at 50% 45%, transparent 55%, rgba(236,230,221,.85) 100%)" }} />
    </AbsoluteFill>
  );
};

/** "02 ─── BRAND CHECKS": chapter number in ink, a hairline, the label in ember. */
export const Eyebrow: React.FC<{ n: string; label: string }> = ({ n, label }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.2em" }}>
    <span style={{ color: INK }}>{n}</span>
    <span style={{ width: 72, height: 1.5, background: "rgba(20,18,17,.25)" }} />
    <span style={{ color: C.ember }}>{label}</span>
  </div>
);

const Headline: React.FC<{ a: string; b: string; size?: number }> = ({ a, b, size = 128 }) => (
  <div style={{ fontFamily: LIGHT, fontWeight: 500, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>
    <div>{a}</div>
    <div style={{ ...sunset, paddingBottom: size * 0.12 }}>{b}</div>
  </div>
);

const Tick: React.FC = () => (
  <span style={{ width: 26, height: 26, borderRadius: 99, background: "rgba(61,220,151,.16)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <svg width="15" height="15" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={C.green} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

/** The value each check reports, shortened from the engine's own detail line. */
const short = (name: string, detail: string) => {
  const m = (re: RegExp) => detail.match(re)?.[0];
  switch (name) {
    case "Logo integrity": return `ratio ${m(/\d+\.\d+/) ?? "kept"}`;
    case "Clear space": return `${m(/^[\d.]+/) ?? ""} × logo`;
    case "Color accuracy": return "exact kit hex";
    case "Text contrast": return m(/[\d.]+:1/) ?? "pass";
    case "Safe area": return "inside";
    case "Text limits": return `${m(/\d+\/\d+/) ?? ""} chars`;
    default: return "pass";
  }
};

/** Still 1: a chapter frame. Title left, the engine's post right, its six checks on a dark card. */
export const StudyChecks: React.FC = () => {
  const l = useMemo(() => plan("post-16x9"), []);
  return (
    <AbsoluteFill>
      <Ground glow={[70, 52]} />
      <div style={{ position: "absolute", left: 128, top: 330, display: "flex", flexDirection: "column", gap: 44 }}>
        <Eyebrow n="02" label="BRAND CHECKS" />
        <Headline a="Every post," b="checked." />
        <div style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 30, lineHeight: 1.45, color: SOFT, maxWidth: 660 }}>
          Six checks on every layout, before you see it.
        </div>
      </div>
      <div style={{ position: "absolute", left: 930, top: 210 }}>
        <Post kit={KIT} layout={l} width={860} radius={22} shadow={SHADOW} />
      </div>
      <div style={{ position: "absolute", left: 860, top: 600, width: 470, padding: "26px 28px 18px", borderRadius: 22, background: CARD, boxShadow: "0 50px 100px -40px rgba(20,12,8,.55)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 16, letterSpacing: "0.16em", color: "#8F8A83", marginBottom: 12 }}>
          <span>CHECKS</span><span style={{ color: C.green }}>{l.checks.filter((c) => c.pass).length} / {l.checks.length}</span>
        </div>
        {l.checks.map((c) => (
          <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 14, padding: "9px 0", borderTop: "1px solid rgba(255,255,255,.07)" }}>
            <Tick />
            <span style={{ flex: 1, fontFamily: TEXT, fontWeight: 600, fontSize: 21, color: C.cream }}>{c.name}</span>
            <span style={{ fontFamily: MONO, fontSize: 17, color: "#A29D95" }}>{short(c.name, c.detail)}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Still 2: the same sentence, drawn by the engine in four of its formats, sized to scale. */
const ROW: { id: string; label: string; h: number }[] = [
  { id: "post-16x9", label: "Post image · 16:9", h: 300 },
  { id: "square", label: "Square · 1:1", h: 300 },
  { id: "story", label: "Story · 9:16", h: 300 },
  { id: "link-preview", label: "Link preview · 1200 × 630", h: 300 },
];

export const StudyFormats: React.FC = () => {
  const ls = useMemo(() => ROW.map((r) => plan(r.id)), []);
  return (
    <AbsoluteFill>
      <Ground glow={[50, 78]} />
      <div style={{ position: "absolute", left: 128, top: 110, display: "flex", flexDirection: "column", gap: 40 }}>
        <Eyebrow n="03" label="FORMATS" />
        <Headline a="One sentence in." b="13 formats out." size={118} />
      </div>
      <div style={{ position: "absolute", right: 128, top: 128, width: 520, fontFamily: TEXT, fontWeight: 500, fontSize: 28, lineHeight: 1.45, color: SOFT }}>
        <span style={{ fontFamily: MONO, fontSize: 18, letterSpacing: "0.14em", color: MUTED }}>THE SENTENCE</span>
        <div style={{ marginTop: 10, padding: "18px 22px", borderRadius: 16, background: "#FFFFFF", boxShadow: "0 18px 40px -18px rgba(40,25,15,.22), 0 0 0 1px rgba(20,18,17,.06)", color: INK, fontWeight: 600 }}>
          {SENTENCE}
        </div>
      </div>
      <div style={{ position: "absolute", left: 128, right: 128, top: 540, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        {ROW.map((r, i) => {
          const l = ls[i], w = Math.round((r.h * l.width) / l.height);
          return (
            <div key={r.id} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <Post kit={KIT} layout={l} width={w} radius={16} shadow={SHADOW} />
              <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: "0.06em", color: SOFT }}>{r.label}</span>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 128, bottom: 70, display: "flex", alignItems: "center", gap: 14 }}>
        <Burst size={30} />
        <span style={{ fontFamily: LIGHT, fontWeight: 600, fontSize: 30, letterSpacing: "-0.03em", color: INK }}>Lumeo</span>
      </div>
      <span style={{ position: "absolute", right: 128, bottom: 62, fontFamily: MONO, fontWeight: 500, fontSize: 24, color: C.cream, background: INK, padding: "12px 22px", borderRadius: 12 }}>lumeo.technology/studio</span>
    </AbsoluteFill>
  );
};
