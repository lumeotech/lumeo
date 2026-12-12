import type { FontKey } from "./kit.ts";
import { mockBackground, qrModule, type BgStyle, type Fx, type GradientLayer, type Layer, type Layout } from "./layout.ts";
import { markTransform } from "./pattern.ts";
import { qrFor, qrPathD } from "./qr.ts";
import { notoCssUrl, notoFamiliesOf, svgText, withScriptFallback } from "./scripts.ts";

/**
 * A layout as a standalone SVG document: the same plan the studio draws, with the palette background, the logo (when
 * one is given) and the kit typefaces from Google Fonts. Pure string building, so it runs on the server and in tests.
 */

export const FONT_STACK: Record<FontKey, string> = {
  display: "'Bricolage Grotesque', 'Inter', sans-serif",
  text: "'Instrument Sans', 'Inter', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
};
const FONTS_CSS = "@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700;800&family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => (Math.round(v * 100) / 100).toString();

function gradientDef(x: GradientLayer, id: string) {
  const stops = x.stops.map(([o, a]) => `<stop offset="${n(o)}" stop-color="${x.color}" stop-opacity="${n(a)}"/>`).join("");
  if (x.dir === "r") return `<radialGradient id="${id}">${stops}</radialGradient>`;
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${x.dir === "x" ? 1 : 0}" y2="${x.dir === "y" ? 1 : 0}">${stops}</linearGradient>`;
}

/** Defs a layer's effects need (update 37): its drop shadow filter and its color sweep. */
export function fxDefs(x: Layer, id: string): string {
  const fx = "fx" in x ? x.fx : undefined;
  let out = "";
  if (fx?.shadow) {
    const s = fx.shadow;
    out += `<filter id="${id}s" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="${n(s.dy)}" stdDeviation="${n(s.blur / 2)}" flood-color="${s.color}" flood-opacity="${n(s.alpha)}"/></filter>`;
  }
  const sweep = x.type === "fill" ? x.sweep : x.type === "text" ? x.block.sweep : undefined;
  if (sweep) out += `<linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="0">${sweep.map((c, i) => `<stop offset="${n(sweep.length > 1 ? i / (sweep.length - 1) : 0)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  return out;
}

/** Wraps a layer's markup in its turn and shadow. */
export function fxWrap(inner: string, fx: Fx | undefined, id: string): string {
  if (!inner || !fx || (!fx.rotate?.deg && !fx.shadow)) return inner;
  const t = fx.rotate?.deg ? ` transform="rotate(${n(fx.rotate.deg)} ${n(fx.rotate.cx)} ${n(fx.rotate.cy)})"` : "";
  const f = fx.shadow ? ` filter="url(#${id}s)"` : "";
  return `<g${t}${f}>${inner}</g>`;
}

const strokeAttrs = (fx: Fx | undefined) => (fx?.stroke ? ` stroke="${fx.stroke.color}" stroke-width="${n(fx.stroke.width)}" stroke-opacity="${n(fx.stroke.opacity)}"` : "");

function paint(x: Layer, id: string, logoHref: string | null): string {
  return fxWrap(paintBare(x, id, logoHref), "fx" in x ? x.fx : undefined, id);
}

function paintBare(x: Layer, id: string, logoHref: string | null): string {
  if (x.type === "fill") {
    if (x.hidden) return "";
    const r = x.rect;
    const fill = x.sweep ? `url(#${id}w)` : x.color, st = strokeAttrs(x.fx);
    return x.shape === "circle"
      ? `<ellipse cx="${n(r.x + r.w / 2)}" cy="${n(r.y + r.h / 2)}" rx="${n(r.w / 2)}" ry="${n(r.h / 2)}" fill="${fill}" fill-opacity="${n(x.opacity)}"${st}/>`
      : `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" rx="${n(x.radius)}" fill="${fill}" fill-opacity="${n(x.opacity)}"${st}/>`;
  }
  if (x.type === "gradient") return `<rect x="${n(x.rect.x)}" y="${n(x.rect.y)}" width="${n(x.rect.w)}" height="${n(x.rect.h)}" fill="url(#${id})"/>`;
  if (x.type === "image") {
    const r = x.rect, clip = `${id}c`;
    return `<clipPath id="${clip}"><rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" rx="${n(x.radius)}"/></clipPath><image href="${esc(x.src)}" x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" preserveAspectRatio="xMidYMid slice" opacity="${n(x.opacity)}" clip-path="url(#${clip})"/>${x.fx?.stroke ? `<rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" rx="${n(x.radius)}" fill="none"${strokeAttrs(x.fx)}/>` : ""}`;
  }
  if (x.type === "path") return x.hidden ? "" : `<path d="${esc(x.d)}" fill="${x.fill ?? "none"}" fill-opacity="${n(x.fillOpacity)}" stroke="${x.stroke ?? "none"}" stroke-width="${n(x.strokeWidth)}" stroke-linecap="round" stroke-linejoin="round" opacity="${n(x.opacity)}"/>`;
  if (x.type === "logo") {
    const pose = x.mark ? ` opacity="${n(x.mark.opacity)}" transform="${markTransform({ ...x, mark: x.mark })}"` : "";
    return logoHref ? `<image href="${esc(logoHref)}" x="${n(x.rect.x)}" y="${n(x.rect.y)}" width="${n(x.rect.w)}" height="${n(x.rect.h)}" preserveAspectRatio="xMidYMid meet"${pose}/>` : "";
  }
  if (x.type === "qr") {
    if (x.hidden) return "";
    const m = qrModule(x), r = x.rect;
    return `<g><rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" rx="${n(m)}" fill="${x.light}"/><path transform="translate(${n(r.x)} ${n(r.y)}) scale(${n(m)})" d="${qrPathD(qrFor(x.data))}" fill="${x.dark}" shape-rendering="crispEdges"/></g>`;
  }
  if (x.type === "text") {
    if (x.hidden) return "";
    const b = x.block, t = svgText(b);
    const spans = t.lines.map((ln) => `<tspan x="${n(ln.x)}" y="${n(ln.y)}">${esc(ln.text)}</tspan>`).join("");
    const family = withScriptFallback(FONT_STACK[b.font], b.lines.map((ln) => ln.text).join(" "));
    return `<text fill="${b.sweep ? `url(#${id}w)` : b.color}" font-size="${n(b.size)}" font-weight="${b.weight}" letter-spacing="${n(t.letterSpacing)}em" text-anchor="${t.anchor}" font-family="${esc(family)}">${spans}</text>`;
  }
  return "";
}

export function layoutToSvg(l: Layout, opts: { palette: string[]; style?: BgStyle; seed?: number; logoHref?: string | null }): string {
  const back = l.usesBackground ? mockBackground(opts.palette, l.width, l.height, opts.seed ?? 3, opts.style ?? "glow") : [];
  const all = [...back, ...l.layers];
  const defs = all.map((x, i) => (x.type === "gradient" ? gradientDef(x, `g${i}`) : "") + fxDefs(x, `g${i}`)).join("");
  const body = all.map((x, i) => paint(x, `g${i}`, opts.logoHref ?? null)).join("");
  // The Noto family of each script on the visual (update 34), imported only when that script is there.
  const noto = notoCssUrl(notoFamiliesOf(l.layers.flatMap((x) => (x.type === "text" && !x.hidden ? x.block.lines.map((ln) => ln.text) : []))));
  const css = noto ? `${FONTS_CSS}@import url('${noto}');` : FONTS_CSS;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.width} ${l.height}" width="${l.width}" height="${l.height}"><defs><style><![CDATA[${css}]]></style>${defs}</defs>${body}</svg>`;
}
