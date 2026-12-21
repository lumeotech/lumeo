/** What a brand's font is drawn from. Every number is on the scale the drawing uses; cleanSpec keeps them in range. */
export const DETAILS = ["none", "trap", "slice", "notch", "blade"] as const;
export type Detail = (typeof DETAILS)[number];
export type TypeSpec = {
  shape: "curve" | "cut";
  /** Stem of the capitals in thousandths of the font size. */
  weight: number;
  width: number;
  /** 0 one weight throughout, up to 0.8 hairline horizontals. */
  contrast: number;
  /** 0 round, 1 square. */
  square: number;
  /** 0 sharp corners, 1 fully round ends. */
  soft: number;
  xheight: number;
  /** How open round letters end: level, or across the stroke. */
  ends: "flat" | "square";
  a: "double" | "single";
  dots: "round" | "square";
  detail: Detail;
};

export type StyleId = "block" | "round" | "cut" | "contrast" | "wide";
export const STYLES: { id: StyleId; name: string; spec: TypeSpec }[] = [
  { id: "block", name: "Block", spec: { shape: "curve", weight: 158, width: 0.94, contrast: 0, square: 0.45, soft: 0, xheight: 0.74, ends: "flat", a: "double", dots: "square", detail: "trap" } },
  { id: "round", name: "Round", spec: { shape: "curve", weight: 128, width: 1.04, contrast: 0, square: 0, soft: 1, xheight: 0.72, ends: "square", a: "single", dots: "round", detail: "none" } },
  { id: "cut", name: "Cut", spec: { shape: "cut", weight: 138, width: 0.92, contrast: 0, square: 0.5, soft: 0, xheight: 0.75, ends: "flat", a: "double", dots: "square", detail: "blade" } },
  { id: "contrast", name: "Contrast", spec: { shape: "curve", weight: 142, width: 1, contrast: 0.78, square: 0, soft: 0, xheight: 0.68, ends: "flat", a: "double", dots: "round", detail: "none" } },
  { id: "wide", name: "Wide", spec: { shape: "curve", weight: 112, width: 1.5, contrast: 0, square: 0.85, soft: 0.12, xheight: 0.76, ends: "flat", a: "double", dots: "square", detail: "slice" } },
];

export const RANGE = { weight: [70, 190], width: [0.75, 1.5], contrast: [0, 0.8], square: [0, 1], soft: [0, 1], xheight: [0.66, 0.78] } as const;

const clamp = (n: unknown, lo: number, hi: number, or: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or);
const one = <T extends string>(v: unknown, of: readonly T[], or: T) => (of.includes(v as T) ? (v as T) : or);

/** Keeps a spec where its letters still hold: narrow letters cannot carry the heaviest stroke, and round ends need curves to sit on. */
export function cleanSpec(raw: Partial<TypeSpec> | null | undefined): TypeSpec {
  const r = raw ?? {}, d = STYLES[0].spec, n = (k: keyof typeof RANGE) => clamp(r[k], RANGE[k][0], RANGE[k][1], d[k]);
  const width = n("width"), soft = n("soft"), detail = one(r.detail, DETAILS, "none");
  return {
    shape: one(r.shape, ["curve", "cut"], d.shape), width, soft: detail === "slice" ? Math.min(soft, 0.35) : soft,
    weight: Math.round(Math.min(n("weight"), 150 + (width - 0.75) * 160, soft > 0.5 ? 150 : 999)),
    contrast: n("contrast"), square: Math.min(n("square"), soft > 0.5 ? 0.3 : 1), xheight: n("xheight"),
    ends: one(r.ends, ["flat", "square"], d.ends), a: one(r.a, ["double", "single"], d.a), dots: one(r.dots, ["round", "square"], d.dots), detail,
  };
}

/** How far "Another one" may take each style: ranges, and the signatures that suit it. */
const ROOM: Record<StyleId, { weight: [number, number]; width: [number, number]; contrast: [number, number]; square: [number, number]; details: Detail[]; a?: TypeSpec["a"][] }> = {
  block: { weight: [122, 182], width: [0.82, 1.18], contrast: [0, 0.12], square: [0.2, 0.9], details: ["trap", "none", "notch", "slice", "blade"] },
  round: { weight: [88, 150], width: [0.88, 1.28], contrast: [0, 0.2], square: [0, 0.28], details: ["none", "trap"], a: ["single", "double"] },
  cut: { weight: [92, 174], width: [0.8, 1.3], contrast: [0, 0.15], square: [0.1, 1], details: ["blade", "none", "notch", "slice", "trap"] },
  contrast: { weight: [104, 176], width: [0.86, 1.28], contrast: [0.6, 0.8], square: [0, 0.4], details: ["none", "blade", "notch"] },
  wide: { weight: [84, 172], width: [1.3, 1.5], contrast: [0, 0.2], square: [0.6, 1], details: ["slice", "none", "notch", "trap"] },
};

/** The same style drawn another way. Number 0 is the style as it starts; every other number always gives the same letters. */
export function another(style: StyleId, start: TypeSpec, n: number): TypeSpec {
  if (!n) return start;
  let a = Math.imul(n, 0x9e3779b1) ^ [...style].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193), 0x811c9dc5);
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = ROOM[style], within = ([lo, hi]: [number, number]) => Math.round((lo + (hi - lo) * next()) * 100) / 100, of = <T>(l: T[]) => l[Math.floor(next() * l.length)];
  return cleanSpec({ ...start, weight: within(r.weight), width: within(r.width), contrast: within(r.contrast), square: within(r.square), xheight: within([0.68, 0.77]), detail: of(r.details), a: r.a ? of(r.a) : start.a });
}
