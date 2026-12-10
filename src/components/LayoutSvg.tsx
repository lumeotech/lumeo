"use client";

import { useEffect, useId } from "react";
import { qrModule, type GradientLayer, type Layer, type Layout } from "@/lib/layout";
import { qrFor, qrPathD } from "@/lib/qr";
import { cn } from "@/lib/utils";
import { svgText, withScriptFallback } from "@/lib/scripts";
import { FONT_VAR, backgroundLayers, type Background } from "./render";
import { loadScriptFonts } from "./script-fonts";

function Paint({ x, id }: { x: Layer; id: string }) {
  if (x.type === "fill") {
    if (x.shape === "circle") {
      return <ellipse cx={x.rect.x + x.rect.w / 2} cy={x.rect.y + x.rect.h / 2} rx={x.rect.w / 2} ry={x.rect.h / 2} fill={x.color} fillOpacity={x.opacity} />;
    }
    return <rect x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} rx={x.radius} fill={x.color} fillOpacity={x.opacity} />;
  }
  if (x.type === "gradient") return <rect x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} fill={`url(#${id})`} />;
  return null;
}

function Grad({ x, id }: { x: GradientLayer; id: string }) {
  if (x.dir === "r") {
    return <radialGradient id={id}>{x.stops.map(([o, a], i) => <stop key={i} offset={o} stopColor={x.color} stopOpacity={a} />)}</radialGradient>;
  }
  return (
    <linearGradient id={id} x1="0" y1="0" x2={x.dir === "x" ? "1" : "0"} y2={x.dir === "y" ? "1" : "0"}>
      {x.stops.map(([o, a], i) => <stop key={i} offset={o} stopColor={x.color} stopOpacity={a} />)}
    </linearGradient>
  );
}

/** Preview of one layout plan as SVG, at the format's real coordinates and scaled to fit its box. */
export default function LayoutSvg({ layout: l, logoSrc, bg, showGuides = false, label, className }: {
  layout: Layout;
  logoSrc: string;
  bg: Background;
  showGuides?: boolean;
  label: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  // A script the kit faces do not draw brings in its Noto family (update 34); Latin text loads nothing.
  const words = l.layers.flatMap((x) => (x.type === "text" && !x.hidden ? [x.block.lines.map((ln) => ln.text).join(" ")] : [])).join("\n");
  useEffect(() => { void loadScriptFonts(words.split("\n")); }, [words]);
  const back = backgroundLayers(l, bg);
  const all: Layer[] = [...(back === "image" ? [] : back), ...l.layers];
  const gid = (i: number) => `g${uid}-${i}`;
  return (
    <svg viewBox={`0 0 ${l.width} ${l.height}`} role="img" aria-label={label} xmlns="http://www.w3.org/2000/svg" className={cn("block h-auto w-full", className)}>
      <defs>{all.map((x, i) => x.type === "gradient" && <Grad key={i} x={x} id={gid(i)} />)}</defs>
      {back === "image" && <image href={bg.imageUrl!} x={0} y={0} width={l.width} height={l.height} preserveAspectRatio="xMidYMid slice" />}
      {all.map((layer, i) => {
        if ("hidden" in layer && layer.hidden) return null;
        if (layer.type === "fill" || layer.type === "gradient") return <Paint key={i} x={layer} id={gid(i)} />;
        if (layer.type === "image") {
          const r = layer.rect;
          return (
            <g key={i}>
              <clipPath id={`${gid(i)}c`}><rect x={r.x} y={r.y} width={r.w} height={r.h} rx={layer.radius} /></clipPath>
              <image href={layer.src} x={r.x} y={r.y} width={r.w} height={r.h} opacity={layer.opacity} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${gid(i)}c)`} />
            </g>
          );
        }
        if (layer.type === "path") {
          return <path key={i} d={layer.d} fill={layer.fill ?? "none"} fillOpacity={layer.fillOpacity} stroke={layer.stroke ?? "none"} strokeWidth={layer.strokeWidth} strokeLinecap="round" strokeLinejoin="round" opacity={layer.opacity} />;
        }
        if (layer.type === "logo") {
          const r = layer.rect;
          return <image key={i} href={logoSrc} x={r.x} y={r.y} width={r.w} height={r.h} preserveAspectRatio="xMidYMid meet" />;
        }
        if (layer.type === "qr") {
          const r = layer.rect, m = qrModule(layer);
          return (
            <g key={i}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={m} fill={layer.light} />
              <path transform={`translate(${r.x} ${r.y}) scale(${m})`} d={qrPathD(qrFor(layer.data))} fill={layer.dark} shapeRendering="crispEdges" />
            </g>
          );
        }
        if (layer.type === "text") {
          const b = layer.block, t = svgText(b), words = b.lines.map((ln) => ln.text).join(" ");
          return (
            <text key={i} fill={b.color} fontSize={b.size} fontWeight={b.weight} letterSpacing={`${t.letterSpacing}em`}
              textAnchor={t.anchor} style={{ fontFamily: withScriptFallback(`var(${FONT_VAR[b.font]})`, words) }}>
              {t.lines.map((ln, j) => <tspan key={j} x={ln.x} y={ln.y}>{ln.text}</tspan>)}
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
