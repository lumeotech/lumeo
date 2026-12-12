import React from "react";
import { staticFile } from "remotion";
import { FORMATS, type FormatId } from "../../src/lib/formats.ts";
import type { Kit } from "../../src/lib/kit.ts";
import { mockBackground, planLayouts, type BgStyle, type GradientLayer, type Layer, type Layout } from "../../src/lib/layout.ts";
import { parseAnnouncement } from "../../src/lib/parse.ts";
import { markTransform } from "../../src/lib/pattern.ts";
import { DISPLAY, MONO, TEXT } from "./Ad";

/**
 * Real Lumeo output for the teaser: layouts planned by the site's own layout engine (src/lib), drawn as SVG with the
 * same rules as the studio's preview. `part` draws one slice only (background, a shape, the logo or one text block),
 * which the teaser stacks in 3D to show how a visual is built.
 */

const FAMILY = { display: DISPLAY, text: TEXT, mono: MONO } as const;

export type TeaserKit = Kit & { bg: BgStyle };

const kit = (name: string, logo: string, colors: string[], bg: BgStyle, display: "display" | "text" | "mono" = "display"): TeaserKit => ({
  version: 1, name, ticker: "", logo: { src: staticFile(`teaser/${logo}`), aspect: 1 },
  colors: colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as const)[i], value })),
  type: { display, text: "text" }, rules: { logoClearSpace: 0.5, minTextContrast: 4.5 }, bg,
});

export const KITS = {
  lumeo: kit("Lumeo", "lumeo-icon.svg", ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], "glow"),
  orbit: kit("Orbit", "orbit-logo.svg", ["#0E1B3D", "#3DDC97", "#F2F5FA", "#5B7CFA"], "mesh"),
  fern: kit("Fern", "fern-logo.svg", ["#10261C", "#F5B841", "#F6F1E4", "#3FA66B"], "horizon"),
  nova: kit("Nova", "nova-logo.svg", ["#1B1030", "#FF4D8D", "#FFF4EC", "#8A5CF6"], "orbit"),
};

const cache = new Map<string, Layout>();

/** The engine's layout for a kit, format, sentence and variant (cached: the engine is deterministic). */
export function plan(k: TeaserKit, format: FormatId, line: string, variant?: string, seed = 3): Layout {
  const key = [k.name, format, line, variant, seed].join("|");
  const hit = cache.get(key);
  if (hit) return hit;
  const f = FORMATS.find((x) => x.id === format)!;
  const ls = planLayouts(k, f, f.text ? parseAnnouncement(line) : null, seed);
  const l = (variant ? ls.find((x) => x.variant === variant) : null) ?? ls.find((x) => x.pass) ?? ls[0];
  cache.set(key, l);
  return l;
}

let uid = 0;

function Grad({ x, id }: { x: GradientLayer; id: string }) {
  if (x.dir === "r") return <radialGradient id={id}>{x.stops.map(([o, a], i) => <stop key={i} offset={o} stopColor={x.color} stopOpacity={a} />)}</radialGradient>;
  return (
    <linearGradient id={id} x1="0" y1="0" x2={x.dir === "x" ? "1" : "0"} y2={x.dir === "y" ? "1" : "0"}>
      {x.stops.map(([o, a], i) => <stop key={i} offset={o} stopColor={x.color} stopOpacity={a} />)}
    </linearGradient>
  );
}

function Paint({ x, id, logo }: { x: Layer; id: string; logo: string }) {
  if (x.type === "fill") {
    if (x.shape === "circle") return <ellipse cx={x.rect.x + x.rect.w / 2} cy={x.rect.y + x.rect.h / 2} rx={x.rect.w / 2} ry={x.rect.h / 2} fill={x.color} fillOpacity={x.opacity} />;
    return <rect x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} rx={x.radius} fill={x.color} fillOpacity={x.opacity} />;
  }
  if (x.type === "gradient") return <rect x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} fill={`url(#${id})`} />;
  if (x.type === "logo") return <image href={logo} x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} preserveAspectRatio="xMidYMid meet" {...(x.mark ? { opacity: x.mark.opacity, transform: markTransform({ ...x, mark: x.mark }) } : {})} />;
  if (x.type === "text") {
    const b = x.block;
    return (
      <text fill={b.color} fontSize={b.size} fontWeight={b.weight} letterSpacing={`${b.letterSpacing}em`} textAnchor={b.anchor === "middle" ? "middle" : "start"} fontFamily={FAMILY[b.font]}>
        {b.lines.map((ln, j) => <tspan key={j} x={ln.x} y={ln.y}>{ln.text}</tspan>)}
      </text>
    );
  }
  return null;
}

/** The slices of a layout, bottom to top: background scene, then each layer of the plan. */
export function slices(l: Layout, k: TeaserKit, seed = 3): { name: string; layers: Layer[] }[] {
  const back = l.usesBackground ? mockBackground(k.colors.map((c) => c.value), l.width, l.height, seed, k.bg) : [];
  const out: { name: string; layers: Layer[] }[] = [];
  if (back.length) out.push({ name: "Background", layers: back });
  const scrims = l.layers.filter((x) => x.type === "fill" || x.type === "gradient");
  if (scrims.length) out.push({ name: "Scrim", layers: scrims });
  for (const x of l.layers) {
    if (x.type === "logo") out.push({ name: "Logo", layers: [x] });
    if (x.type === "text") out.push({ name: x.block.role === "headline" ? "Headline" : "Supporting line", layers: [x] });
  }
  return out;
}

/** One layout as SVG, whole or as a single slice. */
export const Visual: React.FC<{ layout: Layout; kit: TeaserKit; seed?: number; layers?: Layer[]; style?: React.CSSProperties; radius?: number }> = ({ layout: l, kit: k, seed = 3, layers, style, radius = 0 }) => {
  const id = React.useMemo(() => `v${++uid}`, []);
  const all = layers ?? [...(l.usesBackground ? mockBackground(k.colors.map((c) => c.value), l.width, l.height, seed, k.bg) : []), ...l.layers];
  return (
    <svg viewBox={`0 0 ${l.width} ${l.height}`} style={{ display: "block", width: "100%", height: "auto", borderRadius: radius, overflow: "hidden", ...style }}>
      <defs>{all.map((x, i) => (x.type === "gradient" ? <Grad key={i} x={x} id={`${id}-${i}`} /> : null))}</defs>
      {all.map((x, i) => <Paint key={i} x={x} id={`${id}-${i}`} logo={k.logo.src} />)}
    </svg>
  );
};
