import { contrast, hexToRgb, luminance, rgbToHex, type RGB } from "./color.ts";
import type { FontKey } from "./kit.ts";

/**
 * A kit from your link (update 39): what a website's own HTML and CSS say about its brand, read without a browser.
 * Pure: the server fetches (safe-fetch.ts), these functions read. Nothing here is stored.
 *
 * - logos: header SVG or <img> with "logo", apple-touch-icon, manifest icons, og:image, favicon, ranked;
 * - colors: exact values from theme-color, the manifest, CSS custom properties, body, button and link rules;
 * - type: Google Fonts links, @font-face and font-family stacks, mapped to the three faces Lumeo loads;
 * - name and voice: title, description and main headings, with a short tone hint.
 */

// ---- HTML ------------------------------------------------------------------------------------------------------

export type Tag = { name: string; attrs: Record<string, string>; at: number };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…", middot: "·", copy: "©", reg: "®", trade: "™" };
export const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
const clean = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** Every start tag with its attributes (names lowercased), in order. Comments, scripts and templates are skipped. */
export function tagsOf(html: string): Tag[] {
  const out: Tag[] = [];
  const re = /<!--[\s\S]*?-->|<(script|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/g;
  for (let m; (m = re.exec(html));) {
    if (!m[2]) continue;
    const attrs: Record<string, string> = {};
    const ar = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    for (let a; (a = ar.exec(m[3] ?? ""));) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? "");
    out.push({ name: m[2].toLowerCase(), attrs, at: m.index });
  }
  return out;
}

const textOf = (html: string, tag: string, max: number) => {
  const out: string[] = [];
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}\\s*>`, "gi");
  for (let m; (m = re.exec(html)) && out.length < max;) { const t = clean(m[1]); if (t) out.push(t); }
  return out;
};

/** The <svg>…</svg> that starts at `at`, nested <svg> included, or null. */
function svgAt(html: string, at: number): string | null {
  const re = /<svg\b|<\/svg\s*>/gi;
  re.lastIndex = at;
  let depth = 0;
  for (let m; (m = re.exec(html));) {
    depth += m[0][1] === "/" ? -1 : 1;
    if (depth === 0) return html.slice(at, re.lastIndex);
  }
  return null;
}

export type LogoRef = { label: string; score: number } & ({ url: string } | { svg: string; aspect: number });

const SVG_MAX = 200_000;
const hasLogoWord = (a: Record<string, string>) => /logo|brand|wordmark/i.test([a.class, a.id, a.alt, a.src, a["aria-label"], a.title, a["data-src"]].join(" "));

/** The aspect of an SVG from its width and height, else its viewBox; 1 when neither is set. */
export function svgAspect(svg: string): number {
  const open = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  const w = parseFloat(/\swidth\s*=\s*["']?([\d.]+)(?!%)/i.exec(open)?.[1] ?? ""), h = parseFloat(/\sheight\s*=\s*["']?([\d.]+)(?!%)/i.exec(open)?.[1] ?? "");
  if (w > 0 && h > 0) return w / h;
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(open);
  return vb && +vb[1] > 0 && +vb[2] > 0 ? +vb[1] / +vb[2] : 1;
}

/**
 * A button's icon rather than a logo: the X mark (a link to the profile), an icon library's glyph, or a generic line
 * icon (menu, arrow, search) drawn in the text color on a 24-unit grid or smaller. Also one painted by the page's own
 * utility classes (fill-none, stroke-current): on its own it would come out as a black shape, not the logo.
 */
export function isUiIcon(svg: string): boolean {
  if (/18\.244 2\.25h3\.308|18\.901 1\.153h3\.68/i.test(svg)) return true;
  const open = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? "";
  if (/\b(lucide|heroicon|feather|tabler-icon|bi bi-|ph ph-)/i.test(open)) return true;
  if (/class=["'][^"']*\b(fill-none|stroke-current)\b/i.test(open)) return true;
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(open);
  return !!vb && Math.max(+vb[1], +vb[2]) <= 24 && /fill=["']none["']/i.test(svg) && /stroke=["']currentColor["']/i.test(svg) && !/(fill|stroke)=["'](?!none|currentColor)/i.test(svg);
}

/** An inline SVG made standalone (its own namespace), or null when it cannot stand alone (sprites) or is too large. */
export function standaloneSvg(svg: string): string | null {
  if (svg.length > SVG_MAX || svg.length < 60 || /<use\b/i.test(svg) || /<(script|foreignObject)\b/i.test(svg)) return null;
  return /^<svg\b[^>]*\sxmlns\s*=/i.test(svg) ? svg : svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
}

export type Page = {
  url: string;
  name: string;
  description: string | null;
  headings: string[];
  themeColors: string[];
  /** The theme the page opens in, by its own <html> attributes; null when it does not say. */
  theme?: "light" | "dark" | null;
  stylesheets: string[];
  inlineCss: string;
  manifest: string | null;
  googleFonts: string[];
  logos: LogoRef[];
};

const IS_DARK = /(^|[^a-z])dark([^a-z]|$)/i, IS_LIGHT = /(^|[^a-z])light([^a-z]|$)/i;
const abs = (href: string, base: URL) => { try { const u = new URL(href, base); return /^https?:$/.test(u.protocol) ? u.toString() : null; } catch { return null; } };
const sizeOf = (s: string | undefined) => Math.max(0, ...(s ?? "").split(/\s+/).map((x) => parseInt(x, 10) || 0));

/** The site's name: og:site_name, application-name, else the title part that matches the host, else the title's first part. */
export function siteName(meta: Record<string, string>, title: string, host: string): string {
  const pick = meta["og:site_name"] || meta["application-name"] || meta["apple-mobile-web-app-title"];
  if (pick?.trim()) return pick.trim().slice(0, 40);
  const root = host.replace(/^www\./, "").split(".")[0].toLowerCase();
  const parts = title.split(/\s+[|·•–—:-]\s+/).map((p) => p.trim()).filter(Boolean);
  const named = parts.find((p) => p.toLowerCase().replace(/[^a-z0-9]/g, "") === root.replace(/[^a-z0-9]/g, "")) ?? parts.find((p) => p.toLowerCase().includes(root));
  const name = named ?? (parts.length > 1 ? [...parts].sort((a, b) => a.length - b.length)[0] : parts[0]) ?? root;
  return (name || root).slice(0, 40);
}

/** Everything the HTML itself says: name, voice, theme colors, stylesheets, manifest, Google Fonts and logo candidates. */
export function readPage(html: string, base: URL): Page {
  const tags = tagsOf(html);
  const meta: Record<string, string> = {};
  const themes: { hex: string; media: string }[] = [], stylesheets: string[] = [], googleFonts: string[] = [], logos: LogoRef[] = [];
  let manifest: string | null = null;
  for (const t of tags) {
    const a = t.attrs;
    if (t.name === "meta") {
      const key = (a.property || a.name || "").toLowerCase();
      if (key && a.content != null && !(key in meta)) meta[key] = a.content;
      // Not msapplication-TileColor: it is nearly always the favicon generator's default (#DA532C), not the brand.
      if (key === "theme-color" && a.content) { const c = parseColor(a.content); if (c) themes.push({ hex: c, media: (a.media ?? "").toLowerCase() }); }
    }
    if (t.name !== "link" || !a.href) continue;
    const rel = (a.rel ?? "").toLowerCase().split(/\s+/), href = abs(a.href, base);
    if (!href) continue;
    if (rel.includes("stylesheet")) {
      if (/fonts\.googleapis\.com/.test(href)) googleFonts.push(...googleFamilies(href));
      else if (stylesheets.length < 8) stylesheets.push(href);
    }
    if (rel.includes("manifest")) manifest ??= href;
    if (rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed")) logos.push({ url: href, label: "App icon", score: 62 + Math.min(8, sizeOf(a.sizes) / 30) });
    else if (rel.includes("icon")) {
      const svg = /svg/.test(a.type ?? "") || /\.svg(\?|$)/i.test(href);
      logos.push({ url: href, label: svg ? "Site icon (SVG)" : "Site icon", score: svg ? 58 : 30 + Math.min(20, sizeOf(a.sizes) / 10) });
    } else if (rel.includes("mask-icon")) logos.push({ url: href, label: "Pinned-tab icon", score: 34 });
  }
  for (const m of html.matchAll(/@import\s+(?:url\()?["']?([^"')\s;]+)/gi)) if (/fonts\.googleapis\.com/.test(m[1])) googleFonts.push(...googleFamilies(m[1]));
  if (meta["og:image"]) { const u = abs(meta["og:image"], base); if (u) logos.push({ url: u, label: "Share image", score: 28 }); }

  // Logos in the page: the header's first SVG or image, and any SVG or image that says "logo".
  const headerStart = html.search(/<header\b/i), navStart = html.search(/<nav\b/i);
  const top = headerStart >= 0 ? headerStart : navStart;
  const topEnd = top >= 0 ? (html.slice(top).search(/<\/(header|nav)\s*>/i) + top) : -1;
  let headerSvg = false, headerImg = false, elsewhere = 0; // elsewhere: "logo" images outside the header, often customer logos, at most 2
  for (const t of tags) {
    const inTop = top >= 0 && t.at >= top && t.at < topEnd;
    const near = html.slice(Math.max(0, t.at - 400), t.at);
    const logoish = hasLogoWord(t.attrs) || /<a\b[^>]*(logo|brand|home)[^>]*>\s*(<[^>]+>\s*)?$/i.test(near) || /<a\b[^>]*href=["']\/["'][^>]*>\s*(<[^>]+>\s*)?$/i.test(near);
    if (!inTop && elsewhere >= 2) continue;
    if (t.name === "svg" && (logoish || (inTop && !headerSvg))) {
      const raw = svgAt(html, t.at), svg = raw && standaloneSvg(raw);
      const w = parseFloat(t.attrs.width ?? ""), h = parseFloat(t.attrs.height ?? "");
      if (inTop) headerSvg = true;
      if (!svg || isUiIcon(svg) || (!logoish && w > 0 && h > 0 && Math.max(w, h) <= 24)) continue; // menu and search icons
      if (!inTop) elsewhere++;
      logos.push({ svg, aspect: svgAspect(svg), label: inTop ? "Header logo (SVG)" : "Logo (SVG)", score: (logoish ? 88 : 72) + (inTop ? 10 : 0) });
    }
    if (t.name === "img" && (logoish || (inTop && !headerImg))) {
      const src = t.attrs.src && !t.attrs.src.startsWith("data:image/gif") ? t.attrs.src : t.attrs["data-src"];
      const u = src && (src.startsWith("data:image/") ? src : abs(src, base));
      if (inTop) headerImg = true;
      if (!u) continue;
      if (!inTop) elsewhere++;
      logos.push({ url: u, label: inTop ? "Header logo" : "Logo image", score: (logoish ? 84 : 66) + (inTop ? 10 : 0) });
    }
  }
  if (!logos.some((l) => "url" in l && /favicon/.test(l.url))) logos.push({ url: new URL("/favicon.ico", base).toString(), label: "Favicon", score: 15 });

  const title = clean(textOf(html, "title", 1)[0] ?? meta["og:title"] ?? "");
  const description = (meta.description || meta["og:description"] || "").replace(/\s+/g, " ").trim().slice(0, 240) || null;
  const headings = [...textOf(html, "h1", 2), ...textOf(html, "h2", 6)].filter((h) => h.length >= 4 && h.length <= 120).slice(0, 4);
  const inlineCss = textOf(html, "style", 30).join("\n") + "\n" + [...html.matchAll(/\sstyle\s*=\s*"([^"]{0,400})"/gi)].slice(0, 200).map((m) => `[inline]{${decodeEntities(m[1])}}`).join("\n");
  // Keep the strongest reference per URL, best first.
  const seen = new Set<string>();
  const ranked = logos.sort((a, b) => b.score - a.score).filter((l) => { const k = "url" in l ? l.url : l.svg; if (seen.has(k)) return false; seen.add(k); return true; });
  const root = tags.find((t) => t.name === "html")?.attrs ?? {};
  const says = [root.class, root.style, ...Object.keys(root).filter((k) => /theme|mode|scheme/.test(k)).map((k) => root[k])].join(" ");
  const theme = IS_DARK.test(says) ? "dark" : IS_LIGHT.test(says) ? "light" : null;
  // A bar color per theme: the one for the theme the page opens in (light, unless it says dark).
  const own = themes.filter((t) => !t.media.includes(theme === "dark" ? "light" : "dark"));
  const themeColors = (own.length ? own : themes).map((t) => t.hex);
  return { url: base.toString(), name: siteName(meta, title, base.hostname), description, headings, themeColors, theme, stylesheets, inlineCss, manifest, googleFonts: [...new Set(googleFonts)], logos: ranked };
}

/** Icons in a web app manifest, largest first, plus its colors. */
export function readManifest(text: string, base: URL): { icons: LogoRef[]; theme: string | null; background: string | null } {
  try {
    const m = JSON.parse(text) as { icons?: { src?: string; sizes?: string; purpose?: string }[]; theme_color?: string; background_color?: string };
    const icons = (Array.isArray(m.icons) ? m.icons : [])
      .filter((i) => typeof i.src === "string" && !/monochrome/.test(i.purpose ?? ""))
      .map((i) => ({ url: abs(i.src!, base), size: sizeOf(i.sizes) }))
      .filter((i): i is { url: string; size: number } => !!i.url)
      .sort((a, b) => b.size - a.size).slice(0, 1)
      .map((i) => ({ url: i.url, label: "App icon (manifest)", score: 56 + Math.min(6, i.size / 100) }));
    return { icons, theme: parseColor(m.theme_color ?? ""), background: parseColor(m.background_color ?? "") };
  } catch {
    return { icons: [], theme: null, background: null };
  }
}

// ---- colors ----------------------------------------------------------------------------------------------------

const hsl = (h: number, s: number, l: number): RGB => {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
};
const oklab = (L: number, a: number, b: number): RGB => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const g = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
  return [g(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), g(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), g(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
};
const num = (s: string, scale = 1) => (s.endsWith("%") ? (parseFloat(s) / 100) * scale : parseFloat(s));
const hue = (s: string) => { const v = parseFloat(s); return /turn$/.test(s) ? v * 360 : /rad$/.test(s) ? (v * 180) / Math.PI : v; };

/**
 * One CSS color as an opaque #RRGGBB, or null (translucent, a keyword other than white or black, or not a color).
 * Reads hex, rgb(), hsl(), oklch(), oklab(), and the bare "H S% L%" channels some design systems keep in variables.
 */
export function parseColor(v: string): string | null {
  const s = v.trim().toLowerCase().replace(/\s*!important$/, "");
  if (s === "white" || s === "#fff") return "#FFFFFF";
  if (s === "black") return "#000000";
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    if (h.length === 8 && parseInt(h.slice(6), 16) < 250) return null;
    return `#${h.slice(0, 6).toUpperCase()}`;
  }
  m = /^(rgba?|hsla?|oklch|oklab)\(\s*([^)]*)\)$/.exec(s);
  let parts: string[], fn: string;
  if (m) { fn = m[1]; parts = m[2].split(/[\s,/]+/).filter(Boolean); }
  else if (/^-?[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%$/.test(s)) { fn = "hsl"; parts = s.split(/\s+/); }
  else return null;
  if (parts.length < 3 || parts.slice(0, 3).some((p) => !/^-?[\d.]+(%|deg|turn|rad)?$/.test(p))) return null;
  if (parts[3] !== undefined && num(parts[3]) < 0.98) return null;
  let rgb: RGB;
  if (fn.startsWith("rgb")) rgb = [num(parts[0], 255), num(parts[1], 255), num(parts[2], 255)];
  else if (fn.startsWith("hsl")) rgb = hsl(hue(parts[0]), num(parts[1].endsWith("%") ? parts[1] : `${parts[1]}%`), num(parts[2].endsWith("%") ? parts[2] : `${parts[2]}%`));
  else if (fn === "oklch") { const L = num(parts[0]), C = num(parts[1], 0.4), H = (hue(parts[2]) * Math.PI) / 180; rgb = oklab(L, C * Math.cos(H), C * Math.sin(H)); }
  else rgb = oklab(num(parts[0]), num(parts[1], 0.4), num(parts[2], 0.4));
  if (rgb.some((x) => !Number.isFinite(x))) return null;
  return rgbToHex(rgb.map((x) => Math.max(0, Math.min(255, x))) as RGB);
}

export type Hint = "ground" | "accent" | "text" | "extra";
export type FoundColor = { hex: string; from: "theme-color" | "manifest" | "css" | "pixels"; label: string; weight: number; hint: Hint | null };

/** The rules of some CSS: comments removed, innermost blocks only (rules inside @media come out as plain rules). */
export function rulesOf(css: string): { sel: string; decls: [string, string][] }[] {
  const out: { sel: string; decls: [string, string][] }[] = [];
  const s = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of s.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const decls = m[2].split(";").map((d) => { const i = d.indexOf(":"); return i > 0 ? [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()] as [string, string] : null; }).filter((d): d is [string, string] => !!d && !!d[1]);
    if (decls.length) out.push({ sel: m[1].trim().toLowerCase(), decls });
  }
  return out;
}

/** The page itself (`html`, `body.dark`), not something inside it (`html .panel`). */
const ROOT_SEL = /(^|,)\s*(:root|html|body|:host)(?![\w-])[^\s,>+~]*\s*(,|$)/;
/** Interface states, not brand: an error red or a border gray never becomes a kit color. */
const STATE_VAR = /destructive|danger|error|warning|success|info|positive|negative|muted|border|ring|input|shadow|overlay|chart|sidebar|selection|scrollbar|disabled/;
/** Numbers going up or down, as trading apps name them: a price color, not the brand. */
const PRICE_VAR = /(^|-)(up|down|gain|loss|profit|bull|bullish|bear|bearish|buy|sell|long|short|warn|err|ok|alert|invalid|critical|caution|notice|star|rating)($|-)/;
const PRICE_SEL = /\.(up|down|gain|loss|pos|neg|green|red|buy|sell|bull|bear|err|warn|ok)(?![\w-])/;
/** Colors of a wallet popup, toast or slider the site embeds, not of the site. */
const WIDGET_VAR = /^--(rk|w3m|wui|privy|relay|toastify|swiper|zd|dynamic|onboard|ck)-/;
const PALETTE_VAR = /^--(color-)?[a-z]+-\d{2,3}$/;
const UTILITY_SEL = /\.(bg|text|border|fill|stroke|from|to|via|ring|outline|decoration|shadow|accent|caret)-[a-z]+-\d{2,3}\b/;
const varName = (n: string): Hint | null =>
  /.-(foreground|fg)$/.test(n) ? null : /secondary|tertiary/.test(n) ? "extra" : /primary|brand|accent|main|highlight|cta|theme/.test(n) ? "accent"
    : /foreground|(^|-)fg($|-)|(^|-)text($|-)|(^|-)ink($|-)|body-color/.test(n) ? "text" : /background|(^|-)bg($|-)|surface|canvas|(^|-)base($|-)|page/.test(n) ? "ground" : null;

/** Resolves var(--x) (two levels deep, fallbacks included) inside a value. */
function resolveVars(v: string, vars: Map<string, string>, depth = 0): string {
  if (depth > 2 || !v.includes("var(")) return v;
  return resolveVars(v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_, n: string, fb?: string) => vars.get(n) ?? fb ?? ""), vars, depth + 1);
}

/**
 * The colors a site states exactly, weighted by where they appear: theme-color and the manifest, named custom
 * properties (primary, brand, background, foreground…), the body, buttons and links, then every other use.
 */
export function readColors(page: Pick<Page, "themeColors" | "theme">, css: string[], manifest: { theme: string | null; background: string | null } | null): FoundColor[] {
  const found = new Map<string, FoundColor & { votes: Record<string, number> }>();
  const add = (hex: string | null, from: FoundColor["from"], label: string, weight: number, hint: Hint | null) => {
    if (!hex) return;
    const f = found.get(hex) ?? { hex, from, label, weight: 0, hint: null, votes: {} };
    if (weight > (f.votes._best ?? 0)) { f.label = label; f.from = from; f.votes._best = weight; }
    f.weight += weight;
    if (hint) f.votes[hint] = (f.votes[hint] ?? 0) + weight;
    found.set(hex, f);
  };
  // A neutral theme-color is the page itself (a dark or light bar), a vivid one the brand.
  page.themeColors.forEach((c) => add(c, "theme-color", "theme-color", 40, isVivid(c) ? "accent" : "ground"));
  if (manifest) { add(manifest.theme, "manifest", "manifest theme", 30, manifest.theme && !isVivid(manifest.theme) ? "ground" : "accent"); add(manifest.background, "manifest", "manifest background", 15, "ground"); }

  const rules = css.flatMap(rulesOf);
  const vars = new Map<string, string>();
  // The values of the theme the page opens in first, then the plain ones; the other theme's last.
  const [own, other] = page.theme === "dark" ? [/dark/, IS_LIGHT] : [page.theme ? IS_LIGHT : null, /dark/];
  const late = (sel: string) => (own?.test(sel) ? 0 : other.test(sel) ? 2 : 1);
  const states = new Set<string>(), named = new Set<string>();
  for (const r of [...rules].sort((a, b) => late(a.sel) - late(b.sel))) for (const [p, v] of r.decls) if (p.startsWith("--") && !vars.has(p)) vars.set(p, v);
  for (const [name, raw] of vars) {
    const hex = parseColor(resolveVars(raw, vars));
    if (!hex || WIDGET_VAR.test(name)) continue;
    if (STATE_VAR.test(name) || PRICE_VAR.test(name.slice(2))) { if (isVivid(hex)) states.add(hex); continue; }
    const hint = varName(name.slice(2));
    if (!PALETTE_VAR.test(name)) named.add(hex);
    // A utility palette (--color-orange-400, Tailwind) lists colors a site may use, not its brand.
    add(hex, "css", name, hint ? (/(^|-)(primary|brand)/.test(name) ? 26 : 18) : PALETTE_VAR.test(name) ? 0.1 : 2, hint);
  }
  for (const r of rules) {
    if ((page.theme !== "dark" && /dark/.test(r.sel)) || STATE_VAR.test(r.sel) || PRICE_SEL.test(r.sel)) continue;
    const root = ROOT_SEL.test(r.sel), button = /button|\.btn|cta|\[type=.?submit|primary/.test(r.sel), link = /(^|[\s,>])a(\b|:|$)/.test(r.sel);
    for (const [p, v] of r.decls) {
      if (p.startsWith("--")) continue;
      const val = resolveVars(v, vars);
      const bg = p === "background-color" || p === "background", fg = p === "color";
      if (!bg && !fg && p !== "border-color" && p !== "fill") continue;
      const hex = parseColor(bg && p === "background" ? val.split(/\s+(?![^(]*\))/).find((x) => parseColor(x)) ?? "" : val);
      if (root && bg) add(hex, "css", `${r.sel.split(",")[0]} background`, 22, "ground");
      else if (root && fg) add(hex, "css", `${r.sel.split(",")[0]} text`, 22, "text");
      else if (button && bg) add(hex, "css", "button background", 16, "accent");
      else if (link && fg) add(hex, "css", "link color", 5, "accent");
      else add(hex, "css", `${p} in ${r.sel.slice(0, 30)}`, UTILITY_SEL.test(r.sel) ? 0.1 : 1, null);
    }
  }
  return [...found.values()]
    .map(({ votes, ...f }) => { const best = (Object.entries(votes).filter(([k]) => k !== "_best").sort((a, b) => b[1] - a[1])[0]?.[0] ?? null) as Hint | null; return { ...f, hint: best }; })
    // A state's color stays only when the site also names it, or fills a button with it, as its own.
    .filter((f) => f.hint || named.has(f.hex) || !states.has(f.hex))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 24);
}

// ---- type ------------------------------------------------------------------------------------------------------

const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[\w-]+|-apple-system|blinkmacsystemfont|segoe ui|helvetica neue|helvetica|arial|roboto|noto sans|ubuntu|cantarell|oxygen|apple color emoji|segoe ui emoji|segoe ui symbol|noto color emoji|emoji|math|inherit|initial|unset|var\(.*)$/i;

/** The family a font-family stack leads with, its next/font hash removed ("__Inter_d65c78" → "Inter"); generic and system faces skipped. */
export function leadFamily(stack: string): string | null {
  for (let f of stack.split(",")) {
    f = f.trim().replace(/^["']|["']$/g, "").trim();
    const nf = /^__(.+?)(?:_Fallback)?_[0-9a-f]{5,8}$/i.exec(f);
    if (nf) { if (/_Fallback_/i.test(f)) continue; f = nf[1].replace(/_/g, " "); }
    if (!f || GENERIC.test(f) || /fallback/i.test(f)) continue;
    return f.slice(0, 60);
  }
  return null;
}

/** Families named in a Google Fonts link (css and css2). */
export function googleFamilies(href: string): string[] {
  try {
    const u = new URL(href);
    return u.searchParams.getAll("family").flatMap((f) => f.split("|")).map((f) => f.split(":")[0].replace(/\+/g, " ").trim()).filter(Boolean);
  } catch { return []; }
}

const MONO = /mono|code|courier|consol|menlo|fira code|hack\b/i;
const NEUTRAL_SANS = /^(inter|inter variable|inter tight|geist|helvetica|arial|roboto|sf pro|open sans|lato|source sans|ibm plex sans|noto sans|nunito( sans)?|work sans|instrument sans|dm sans|manrope|public sans|figtree|plus jakarta sans|mulish|karla|rubik|outfit|onest|switzer|satoshi|general sans|graphik|aeonik|circular|proxima nova|avenir|segoe)/i;

/** A site face as one of Lumeo's three: mono faces to JetBrains Mono, neutral text sans to Instrument Sans, the rest (grotesques, serifs, display faces) to Bricolage Grotesque. */
export function lumeoFace(family: string | null, role: "headline" | "body"): FontKey {
  if (!family) return role === "headline" ? "display" : "text";
  if (MONO.test(family)) return "mono";
  if (role === "body") return "text";
  return NEUTRAL_SANS.test(family) ? "text" : "display";
}

export type FoundFonts = { families: string[]; headline: string | null; body: string | null; display: FontKey; text: FontKey };

/** The site's headline and body faces from its Google Fonts links, @font-face rules and font-family stacks. */
export function readFonts(css: string[], googleFonts: string[]): FoundFonts {
  const rules = css.flatMap(rulesOf);
  const vars = new Map<string, string>();
  for (const r of rules) for (const [p, v] of r.decls) if (p.startsWith("--") && !vars.has(p)) vars.set(p, v);
  const faces = new Set<string>(googleFonts);
  let body: string | null = null, headline: string | null = null;
  for (const r of rules) {
    const ff = r.decls.find(([p]) => p === "font-family")?.[1];
    if (!ff) continue;
    const fam = leadFamily(resolveVars(ff, vars));
    if (!fam) continue;
    if (r.sel.startsWith("@font-face") || r.sel === "") { faces.add(fam); continue; }
    faces.add(fam);
    if (!body && ROOT_SEL.test(r.sel)) body = fam;
    if (!headline && /(^|,)\s*h1\b|heading|display|title|hero/.test(r.sel)) headline = fam;
  }
  for (const [n, v] of vars) {
    const fam = /font/.test(n) ? leadFamily(resolveVars(v, vars)) : null;
    if (!fam) continue;
    if (!headline && /heading|display|title|headline/.test(n)) headline = fam;
    if (!body && /sans|body|text|base/.test(n)) body = fam;
  }
  body ??= [...faces].find((f) => !MONO.test(f)) ?? null;
  return { families: [...faces].slice(0, 8), headline: headline ?? body, body, display: lumeoFace(headline ?? body, "headline"), text: lumeoFace(body, "body") };
}

// ---- voice -----------------------------------------------------------------------------------------------------

/** A short, honest hint at how the site talks, from its description and headings. Null when there is too little to go on. */
export function toneHint(lines: string[]): string | null {
  const text = lines.join(". ");
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 5) return null;
  const units = lines.flatMap((l) => l.split(/[.!?]+\s/)).filter((l) => l.trim());
  const avg = words.length / Math.max(1, units.length);
  const you = (text.match(/\byou(r|rs)?\b/gi) ?? []).length, we = (text.match(/\b(we|our|us)\b/gi) ?? []).length;
  const out = [avg <= 9 ? "short, direct lines" : avg >= 18 ? "longer, explanatory lines" : "medium-length lines"];
  if (you > we && you > 0) out.push("talks to the reader (“you”)");
  else if (we > you) out.push("speaks as a team (“we”)");
  if (/!/.test(text)) out.push("upbeat");
  if (/\b(api|sdk|developers?|protocol|onchain|infrastructure|open[- ]source|cli)\b/i.test(text)) out.push("technical");
  const hint = out.join(", ");
  return hint[0].toUpperCase() + hint.slice(1) + ".";
}

// ---- an X profile ----------------------------------------------------------------------------------------------

export const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;

/** "@name", "x.com/name" or "twitter.com/name" (with or without https://) → the handle; null for anything else. */
export function xHandleOf(input: string): string | null {
  const s = input.trim();
  const at = /^@([A-Za-z0-9_]{1,15})$/.exec(s);
  if (at) return at[1];
  const m = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?(?:[?#].*)?$/i.exec(s);
  return m && !/^(home|explore|search|i|settings|login|signup|intent|share)$/i.test(m[1]) ? m[1] : null;
}

/** What X's public profile page shows without signing in: name, bio, avatar and banner. Null when none of it is there. */
export function readXProfile(html: string): { name: string | null; bio: string | null; avatar: string | null; banner: string | null } | null {
  const meta: Record<string, string> = {};
  for (const t of tagsOf(html)) if (t.name === "meta") { const k = (t.attrs.property || t.attrs.name || "").toLowerCase(); if (k && t.attrs.content && !(k in meta)) meta[k] = t.attrs.content; }
  const title = meta["og:title"] ?? "";
  const name = /^(.*?)\s*\(@[A-Za-z0-9_]{1,15}\)/.exec(title)?.[1]?.trim() || null;
  const pbs = (u: string | undefined) => (u && /^https:\/\/pbs\.twimg\.com\//.test(u) ? u : null);
  const avatar = pbs(meta["og:image"])?.replace(/_(normal|bigger|mini)\./, "_400x400.") ?? null;
  const banner = pbs(meta["twitter:image"]) && /profile_banners/.test(meta["twitter:image"]) ? meta["twitter:image"] : null;
  const bio = meta["og:description"]?.trim() || null;
  return name || avatar ? { name, bio, avatar, banner } : null;
}

// ---- the proposed kit ------------------------------------------------------------------------------------------

const sat = (hex: string) => { const [r, g, b] = hexToRgb(hex); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };
const dist = (a: string, b: string) => { const x = hexToRgb(a), y = hexToRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
export const isVivid = (hex: string) => sat(hex) > 0.35 && luminance(hexToRgb(hex)) > 0.05 && luminance(hexToRgb(hex)) < 0.9;

export type Proposal = { colors: [string, string, string, string]; useExtra: boolean };

/**
 * Four roles from the colors found: background (the site's own, else white), text (the site's, when it reads on the
 * background at minContrast, else the readable neutral), primary (the strongest vivid color: CSS before pixels) and
 * a second accent when the site has one.
 */
export function proposeKit(found: FoundColor[], minContrast = 4.5): Proposal {
  const byHint = (h: Hint) => found.filter((f) => f.hint === h);
  const neutrals = found.filter((f) => !isVivid(f.hex));
  const ground = byHint("ground").find((f) => !isVivid(f.hex))?.hex ?? neutrals.find((f) => { const l = luminance(hexToRgb(f.hex)); return l > 0.85 || l < 0.02; })?.hex ?? "#FFFFFF";
  const readable = (h: string) => contrast(h, ground) >= minContrast;
  const text = byHint("text").find((f) => !isVivid(f.hex) && readable(f.hex))?.hex
    ?? neutrals.filter((f) => readable(f.hex)).sort((a, b) => b.weight - a.weight)[0]?.hex
    ?? (contrast("#0B0A0A", ground) >= contrast("#F4F1EA", ground) ? "#0B0A0A" : "#F4F1EA");
  const vivid = found.filter((f) => isVivid(f.hex) && dist(f.hex, ground) > 60);
  // A color the site ties to its brand (primary, brand, accent, theme-color) beats the logo's pixels; the pixels beat colors with no role.
  const rank = (f: FoundColor) => f.weight + (f.hint === "accent" || f.from === "theme-color" || f.from === "manifest" ? 35 : 0) + sat(f.hex) * 10;
  // No vivid color anywhere: a soft one the site fills its buttons with (a mint, a sand) is still its own.
  const soft = found.filter((f) => f.hint === "accent" && sat(f.hex) > 0.15 && f.hex !== text && dist(f.hex, ground) > 60);
  const accent = [...(vivid.length ? vivid : soft)].sort((a, b) => rank(b) - rank(a))[0]?.hex ?? null;
  // A second brand color needs a role, the logo's pixels or several uses: one utility class (Tailwind's red) or a shade (--primary-light) is no evidence.
  const extra = accent ? vivid.filter((f) => !/^--.*-(light|dark|hover|active|press)$/.test(f.label) && (f.hint || f.from === "pixels" || f.weight >= 10) && dist(f.hex, accent) > 90 && f.hex !== text).sort((a, b) => rank(b) - rank(a))[0]?.hex ?? null : null;
  const fallbackAccent = luminance(hexToRgb(ground)) > 0.5 ? "#E8590C" : "#FF6B35";
  return { colors: [ground, accent ?? fallbackAccent, text, extra ?? "#7B3FE4"], useExtra: !!extra };
}
