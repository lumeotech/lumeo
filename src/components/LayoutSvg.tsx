"use client";

import { useEffect, useId, useState } from "react";
import { qrModule, type Fx, type GradientLayer, type Layer, type Layout } from "@/lib/layout";
import { qrFor, qrPathD } from "@/lib/qr";
import { cn } from "@/lib/utils";
import { markTransform } from "@/lib/pattern";
import { svgText, withScriptFallback } from "@/lib/scripts";
import { FONT_VAR, backgroundLayers, type Background } from "./render";
import { loadScriptFonts } from "./script-fonts";

const strokeProps = (fx: Fx | undefined) => (fx?.stroke ? { stroke: fx.stroke.color, strokeWidth: fx.stroke.width, strokeOpacity: fx.stroke.opacity } : {});

/** A layer's effects (update 37): turned about its pivot and casting its shadow. */
function FxG({ fx, id, children }: { fx: Fx | undefined; id: string; children: React.ReactNode }) {
  if (!fx || (!fx.rotate?.deg && !fx.shadow)) return <>{children}</>;
  return <g transform={fx.rotate?.deg ? `rotate(${fx.rotate.deg} ${fx.rotate.cx} ${fx.rotate.cy})` : undefined} filter={fx.shadow ? `url(#${id}s)` : undefined}>{children}</g>;
}

function FxDefs({ x, id }: { x: Layer; id: string }) {
  const fx = "fx" in x ? x.fx : undefined;
  const sweep = x.type === "fill" ? x.sweep : x.type === "text" ? x.block.sweep : undefined;
  return (
    <>
      {fx?.shadow && (
        <filter id={`${id}s`} x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx={0} dy={fx.shadow.dy} stdDeviation={fx.shadow.blur / 2} floodColor={fx.shadow.color} floodOpacity={fx.shadow.alpha} />
        </filter>
      )}
      {sweep && <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="0">{sweep.map((c, i) => <stop key={i} offset={sweep.length > 1 ? i / (sweep.length - 1) : 0} stopColor={c} />)}</linearGradient>}
    </>
  );
}

function Paint({ x, id }: { x: Layer; id: string }) {
  if (x.type === "fill") {
    const fill = x.sweep ? `url(#${id}w)` : x.color;
    if (x.shape === "circle") {
      return <ellipse cx={x.rect.x + x.rect.w / 2} cy={x.rect.y + x.rect.h / 2} rx={x.rect.w / 2} ry={x.rect.h / 2} fill={fill} fillOpacity={x.opacity} {...strokeProps(x.fx)} />;
    }
    return <rect x={x.rect.x} y={x.rect.y} width={x.rect.w} height={x.rect.h} rx={x.radius} fill={fill} fillOpacity={x.opacity} {...strokeProps(x.fx)} />;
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
  // Brand materials (Design) are drawn by code: a small copy of each stands in here.
  const mats = [...new Set(l.layers.flatMap((x) => (x.type === "image" && x.src.startsWith("material:") ? [x.src] : [])))].join("\n");
  const [matUrls, setMatUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!mats) return;
    let live = true;
    void import("./design/material-render").then((m) => Promise.all(mats.split("\n").map((k) => m.materialThumb(k, logoSrc).then((u) => [k, u] as const, () => null))))
      .then((r) => { if (live) setMatUrls(Object.fromEntries(r.filter((x) => x !== null))); });
    return () => { live = false; };
  }, [mats, logoSrc]);
  const back = backgroundLayers(l, bg);
  const all: Layer[] = [...(back === "image" ? [] : back), ...l.layers];
  const gid = (i: number) => `g${uid}-${i}`;
  const backN = back === "image" ? 0 : back.length;
  const draw = (layer: Layer, i: number) => {
    if (layer.type === "fill" || layer.type === "gradient") return <FxG key={i} fx={layer.fx} id={gid(i)}><Paint x={layer} id={gid(i)} /></FxG>;
    if (layer.type === "image") {
      const r = layer.rect, href = layer.src.startsWith("material:") ? matUrls[layer.src] : layer.src;
      if (!href) return null;
      return (
        // Keyed by its source: while a new picture loads, the old brand's one must not stay in its place.
        <FxG key={layer.src.slice(-60)} fx={layer.fx} id={gid(i)}>
          <clipPath id={`${gid(i)}c`}><rect x={r.x} y={r.y} width={r.w} height={r.h} rx={layer.radius} /></clipPath>
          <image href={href} x={r.x} y={r.y} width={r.w} height={r.h} opacity={layer.opacity} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${gid(i)}c)`} />
          {layer.fx?.stroke && <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={layer.radius} fill="none" {...strokeProps(layer.fx)} />}
        </FxG>
      );
    }
    if (layer.type === "path") {
      return <path key={i} d={layer.d} fill={layer.fill ?? "none"} fillOpacity={layer.fillOpacity} stroke={layer.stroke ?? "none"} strokeWidth={layer.strokeWidth} strokeLinecap="round" strokeLinejoin="round" opacity={layer.opacity} />;
    }
    if (layer.type === "logo") {
      const r = layer.rect;
      return <image key={logoSrc.slice(-60)} href={logoSrc} x={r.x} y={r.y} width={r.w} height={r.h} preserveAspectRatio="xMidYMid meet" {...(layer.mark ? { opacity: layer.mark.opacity, transform: markTransform({ ...layer, mark: layer.mark }) } : {})} />;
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
        <FxG key={i} fx={layer.fx} id={gid(i)}><text fill={b.sweep ? `url(#${gid(i)}w)` : b.color} fontSize={b.size} fontWeight={b.weight} letterSpacing={`${t.letterSpacing}em`}
          textAnchor={t.anchor} style={{ fontFamily: withScriptFallback(`var(${FONT_VAR[b.font]})`, words) }}>
          {t.lines.map((ln, j) => <tspan key={j} x={ln.x} y={ln.y}>{ln.text}</tspan>)}
        </text></FxG>
      );
    }
    return null;
  };
  return (
    <svg viewBox={`0 0 ${l.width} ${l.height}`} role="img" aria-label={label} xmlns="http://www.w3.org/2000/svg" className={cn("block h-auto w-full", className)}>
      <defs>{all.map((x, i) => <g key={i}>{x.type === "gradient" && <Grad x={x} id={gid(i)} />}<FxDefs x={x} id={gid(i)} /></g>)}</defs>
      {back === "image" && <image href={bg.imageUrl!} x={0} y={0} width={l.width} height={l.height} preserveAspectRatio="xMidYMid slice" />}
      {all.map((layer, i) => {
        if ("hidden" in layer && layer.hidden) return null;
        // Each plan layer in its own group, tagged so motion (CardMotion) can find it; background layers are not tagged.
        return i < backN ? <g key={i}>{draw(layer, i)}</g> : <g key={i} data-li={i - backN}>{draw(layer, i)}</g>;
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
