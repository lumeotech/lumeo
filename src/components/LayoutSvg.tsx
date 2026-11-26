"use client";

import type { Layer, Layout } from "@/lib/layout";
import { FONT_VAR, backgroundLayers } from "./render";

function Fill({ x }: { x: Extract<Layer, { type: "fill" }> }) {
  if (x.shape === "circle") {
    return <ellipse cx={x.rect.x + x.rect.w / 2} cy={x.rect.y + x.rect.h / 2} rx={x.rect.w / 2} ry={x.rect.h / 2} fill={x.color} fillOpacity={x.opacity} />;
  }
  return <rect x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} rx={x.radius} fill={x.color} fillOpacity={x.opacity} />;
}

/** Preview of one layout plan as SVG, at the format's real coordinates and scaled to fit its box. */
export default function LayoutSvg({ layout: l, logoSrc, bg, showGuides = false, label }: {
  layout: Layout;
  logoSrc: string;
  bg: { imageUrl: string | null; palette: string[]; seed: number };
  showGuides?: boolean;
  label: string;
}) {
  const back = backgroundLayers(l, bg);
  return (
    <svg viewBox={`0 0 ${l.width} ${l.height}`} role="img" aria-label={label} xmlns="http://www.w3.org/2000/svg">
      {back === "image"
        ? <image href={bg.imageUrl!} x={0} y={0} width={l.width} height={l.height} preserveAspectRatio="xMidYMid slice" />
        : back.map((x, i) => x.type === "fill" && <Fill key={`b${i}`} x={x} />)}
      {l.layers.map((layer, i) => {
        if (layer.type === "fill") return <Fill key={i} x={layer} />;
        if (layer.type === "logo") {
          const r = layer.rect;
          return <image key={i} href={logoSrc} x={r.x} y={r.y} width={r.w} height={r.h} preserveAspectRatio="xMidYMid meet" />;
        }
        if (layer.type === "text") {
          const b = layer.block;
          return (
            <text key={i} fill={b.color} fontSize={b.size} fontWeight={b.weight} letterSpacing={`${b.letterSpacing}em`}
              textAnchor={b.anchor === "middle" ? "middle" : "start"} style={{ fontFamily: `var(${FONT_VAR[b.font]})` }}>
              {b.lines.map((ln, j) => <tspan key={j} x={ln.x} y={ln.y}>{ln.text}</tspan>)}
            </text>
          );
        }
        return null;
      })}
      {showGuides && (
        <g fill="none" strokeWidth={Math.max(2, l.width / 500)} strokeDasharray="12 8">
          <rect x={l.safe.x} y={l.safe.y} width={l.safe.w} height={l.safe.h} stroke="#22c55e" />
          <rect x={l.logoClear.x} y={l.logoClear.y} width={l.logoClear.w} height={l.logoClear.h} stroke="#f43f5e" />
        </g>
      )}
    </svg>
  );
}
