import { hexToRgb } from "./color.ts";
import { colorOf, textPair, type Kit } from "./kit.ts";

/**
 * Makes a brand's own material (prototype). Nothing is picked from a list of looks: the brand is read into a vibe (its
 * mark's shape, its colors, its type, its words), the vibe weighs the building blocks, and the seed draws one recipe
 * from them. Same kit, words and seed: same recipe. Pure.
 */
export const AXES = ["energy", "order", "play", "luxe", "nature", "tech"] as const;
export type Axis = (typeof AXES)[number];
/** Each axis from -1 to 1. `order`: 1 is straight and gridded, -1 is curved and free. */
export type Vibe = Record<Axis, number>;

export const FORMS = ["folds", "engraving", "pebbles", "terraces", "blocks", "pins", "weave", "facets", "reeds", "ripples"] as const;
export type Form = (typeof FORMS)[number];
export const SOLIDS = ["beads", "ribbon", "discs", "tubes", "cubes"] as const;
export type Solid = (typeof SOLIDS)[number];

export type Recipe = {
  form: Form | Solid;
  name: string;
  /** A flat sheet drawn by a shader. */
  sheet?: { form: Form; scale: number; warp: number; stretch: number; angle: number; relief: number; micro: 0 | 1 | 2 | 3 };
  /** Objects along one closed path in real 3D. */
  solid?: { form: Solid; turns: number; spread: number; depth: number; size: number; twist: number; run: { size: number; kind: 0 | 1 | 2 }[] };
  gloss: number; metal: number; grain: number;
  /** How much of the kit's second color shows, 0 to 0.5. */
  second: number;
  /** Corner softness of the board's shapes, 0 square to 1 round. */
  round: number;
};

const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));

/** The same seed always gives the same numbers (mulberry32). */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hashText = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619), 2166136261) >>> 0;

/** Words that say something about a vibe, in English and Indonesian. Matched at the start of a word. */
const WORDS: [RegExp, Partial<Vibe>][] = [
  [/\b(calm|quiet|slow|gentle|soft|peace|zen|serene|tenang|kalem|lembut|damai|santai)/, { energy: -1, order: -0.3 }],
  [/\b(bold|loud|fast|energy|energetic|power|wild|hype|fire|rush|degen|berani|cepat|kuat|liar|heboh|keras)/, { energy: 1 }],
  [/\b(minimal|clean|simple|precise|exact|swiss|grid|sharp|structured|rapi|bersih|tegas|presisi|simpel)/, { order: 1, energy: -0.3 }],
  [/\b(organic|fluid|flow|curv|liquid|wave|mengalir|cair|lentur)/, { order: -1, nature: 0.4 }],
  [/\b(fun|play|toy|kid|cute|happy|joy|candy|meme|silly|game|lucu|seru|ceria|main|anak|imut)/, { play: 1, energy: 0.3 }],
  [/\b(serious|formal|bank|legal|corporate|serius|resmi)/, { play: -1, order: 0.6 }],
  [/\b(lux|premium|elegan|gold|silk|fashion|jewel|classy|refined|mewah|anggun|emas|eksklusif)/, { luxe: 1 }],
  [/\b(raw|cheap|street|punk|grunge|diy|jalanan)/, { luxe: -0.8, energy: 0.6 }],
  [/\b(natur|earth|forest|ocean|plant|leaf|stone|wood|farm|coffee|tea|alam|hutan|laut|daun|batu|kayu|tani|kopi|teh|bumi)/, { nature: 1, tech: -0.4 }],
  [/\b(tech|code|data|chain|ai|robot|machine|engineer|protocol|digital|compute|cyber|future|server|teknologi|mesin|masa depan)/, { tech: 1, order: 0.4 }],
  [/\b(craft|hand|wool|knit|fabric|textile|paper|rajut|kain|tenun|batik|kertas|kerajinan)/, { nature: 0.7, tech: -0.8, luxe: 0.2 }],
];

/**
 * How straight a mark is, from its pixels (RGBA, square): 1 when its edges run along a few fixed directions, -1 when
 * they turn evenly through every angle, as a circle's do.
 */
export function markOrder(rgba: Uint8ClampedArray | number[], n: number): number {
  const at = (x: number, y: number) => { const i = (y * n + x) * 4, a = rgba[i + 3] / 255; return a * (0.35 + (0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]) / 392); };
  const bins = new Array<number>(18).fill(0);
  let total = 0;
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
    const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
    const m = Math.hypot(gx, gy);
    if (m < 0.4) continue;
    bins[Math.round((((Math.atan2(gy, gx) * 180) / Math.PI + 360) % 180) / 10) % 18] += m;
    total += m;
  }
  if (!total) return 0;
  const top = [...bins].sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0) / total;
  // Two of eighteen directions hold 11% of a circle's edge and nearly all of a square's.
  return clamp((top - 0.16) / 0.3 - 0.6);
}

function hsl(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: !d ? 0 : d / (1 - Math.abs(2 * l - 1)), c: d, l };
}
const near = (h: number, to: number, width: number) => Math.max(0, 1 - Math.abs(((h - to + 540) % 360) - 180) / width);

/** The brand read as a vibe. `typed` is what the person wrote about it: it outweighs everything read from the kit. */
export function readVibe(kit: Kit, o: { sentence?: string; typed?: string; markOrder?: number } = {}): Vibe {
  const { ground } = textPair(kit), a = hsl(colorOf(kit, "accent") ?? ground), e = hsl(colorOf(kit, "extra") ?? colorOf(kit, "accent") ?? ground), g = hsl(ground);
  const light = g.l > 0.6, mono = kit.type.display === "mono" || kit.type.text === "mono", colored = a.c > 0.15;
  const clash = colored && e.c > 0.15 ? Math.abs(((a.h - e.h + 540) % 360) - 180) / 180 : 0;
  const v: Vibe = {
    energy: (a.c - 0.75) * 1.1 + clash * 0.3,
    order: (o.markOrder ?? 0) * 0.9 + (mono ? 0.25 : 0),
    play: colored ? near(a.h, 330, 50) * 0.7 + near(a.h, 50, 25) * 0.3 + (light ? 0.1 : -0.1) + (a.l > 0.6 ? 0.1 : 0) : -0.5,
    luxe: (light ? -0.1 : 0.2) + (colored ? near(a.h, 43, 14) * 0.5 : 0.35) + (a.c < 0.5 ? 0.2 : -0.1),
    nature: colored ? near(a.h, 125, 60) * 0.6 + near(a.h, 25, 20) * 0.25 + (g.c > 0.06 && g.h > 20 && g.h < 190 ? 0.3 : 0) - 0.2 : -0.2,
    tech: (mono ? 0.6 : 0) + (colored ? near(a.h, 205, 45) * 0.4 : 0.35) + (light ? 0 : 0.1) - 0.1,
  };
  const add = (text: string, weight: number) => {
    for (const [re, d] of WORDS) if (re.test(text.toLowerCase())) for (const k of AXES) v[k] += (d[k] ?? 0) * weight;
  };
  add(`${kit.name} ${o.sentence ?? ""}`, 0.5);
  if (o.typed?.trim()) {
    for (const k of AXES) v[k] *= 0.35;
    add(o.typed, 1.1);
  }
  for (const k of AXES) v[k] = clamp(v[k]);
  return v;
}

/** What each building block is good at, in axis order: energy, order, play, luxe, nature, tech. */
const FITS: Record<Form | Solid, number[]> = {
  folds: [0.4, -0.6, 0, 0.8, 0.1, -0.4],
  engraving: [0.1, 0, -0.4, 0.8, 0.1, 0.2],
  pebbles: [0.3, -0.2, 0.1, -0.2, 0.9, -0.3],
  terraces: [-0.4, -0.3, 0.3, 0, 0.8, -0.1],
  blocks: [0.3, 0.9, 0.1, -0.2, -0.6, 0.8],
  pins: [0.2, 0.6, 0.8, -0.3, -0.3, 0.3],
  weave: [-0.5, 0.5, 0, 0.2, 0.7, -0.5],
  facets: [0.7, 0.5, 0, 0.3, -0.2, 0.4],
  reeds: [-0.2, 0.7, -0.3, 0.6, -0.5, 0.5],
  ripples: [-0.5, -0.5, 0.1, 0.2, 0.8, 0.2],
  beads: [0, -0.5, 0.9, 0, 0.4, -0.6],
  ribbon: [0.7, -0.5, 0.3, 0.5, -0.1, -0.2],
  discs: [0.1, 0.3, 0, 0.7, -0.2, 0.5],
  tubes: [0.6, -0.1, 0.8, -0.2, -0.4, 0.4],
  cubes: [0.5, 0.8, 0.6, -0.3, -0.5, 0.6],
};

/** The building blocks, best fit for the vibe first; the seed shuffles near ties. */
export function rankForms(v: Vibe, rnd: () => number, loose = 0.5): (Form | Solid)[] {
  const score = (f: Form | Solid) => AXES.reduce((s, k, i) => s + v[k] * FITS[f][i], 0);
  return ([...FORMS, ...SOLIDS] as (Form | Solid)[]).map((f) => ({ f, s: score(f) + (rnd() - 0.5) * 2 * loose })).sort((a, b) => b.s - a.s).map((x) => x.f);
}

const FORM_NAME: Record<Form | Solid, string> = { folds: "pleats", engraving: "engraving", pebbles: "cut stone", terraces: "cut layers", blocks: "blocks", pins: "pins", weave: "weave", facets: "facets", reeds: "reeded glass", ripples: "raked rings", beads: "beads", ribbon: "ribbon", discs: "discs", tubes: "tubes", cubes: "cubes" };

/** `typed` is the person's own words again: they change the numbers and the order of takes, not only the vibe. */
export function makeRecipe(kit: Kit, v: Vibe, seed: number, typed = ""): Recipe {
  // The kit's own colors and name are in the draw, so two brands with one vibe still part ways.
  const brand = hashText(kit.name + kit.colors.map((c) => c.value).join() + typed);
  // Each take moves to the next best form for this vibe, so takes in a row never look alike; the numbers are new too.
  const form = rankForms(v, random(brand | 0), 0.3)[(Math.max(1, seed) - 1) % 6], rnd = random((brand ^ Math.imul(seed, 2654435761)) | 0);
  const r = (a: number, b: number) => a + (b - a) * rnd();
  const lean = (base: number, spread: number) => clamp(base + r(-spread, spread), 0, 1);
  const gloss = lean(0.42 + v.luxe * 0.25 + v.tech * 0.15 + v.play * 0.1 - v.nature * 0.3, 0.18);
  const metal = lean(0.22 + v.luxe * 0.4 + v.tech * 0.2 - v.nature * 0.35 - v.play * 0.25, 0.2);
  const grain = lean(0.3 + v.nature * 0.3 - v.tech * 0.2 - v.luxe * 0.1, 0.15);
  const finish = metal > 0.55 ? (gloss > 0.5 ? "Polished" : "Brushed") : gloss > 0.6 ? "Glossy" : gloss > 0.38 ? "Satin" : grain > 0.45 ? "Grained" : "Matte";
  const base = { form, name: `${finish} ${FORM_NAME[form]}`, gloss, metal, grain, second: clamp(0.2 + v.play * 0.14 + v.energy * 0.1 + r(-0.06, 0.1), 0.08, 0.45), round: clamp(0.6 - v.order * 0.5 + v.play * 0.25, 0.08, 1) };
  if ((SOLIDS as readonly string[]).includes(form)) {
    const kinds = [0, 1, 0, 2] as const, n = 3 + Math.floor(rnd() * 6);
    return { ...base, solid: {
      form: form as Solid, turns: 3 + Math.floor(rnd() * 3), spread: r(0.8, 1.5), depth: r(2.6, 4.8), size: r(0.8, 1.3) * (1 + v.energy * 0.2), twist: r(0.4, 1.6),
      run: Array.from({ length: n }, (_, i) => ({ size: r(0.35, 1), kind: i === 0 ? 0 : kinds[Math.floor(rnd() * 4)] })),
    } };
  }
  // Forms made of lines, pleats or domes stay clean; a tooth on top of them shimmers.
  const clean = form === "folds" || form === "engraving" || form === "reeds" || form === "ripples" || form === "pins";
  return { ...base, sheet: {
    form: form as Form, scale: r(0.75, 1.4) * (1 - v.energy * 0.15), warp: clamp(0.55 - v.order * 0.4 + r(-0.15, 0.2), 0.05, 1), stretch: form === "pins" || form === "blocks" ? 1 : r(0.75, 1.35), angle: v.order > 0.35 ? (rnd() < 0.6 ? 0 : Math.PI / 4) : r(-0.8, 0.8),
    relief: clamp(0.5 + v.energy * 0.2 + r(-0.2, 0.25), 0.2, 1), micro: clean || rnd() < 0.35 ? 0 : v.nature > 0.2 ? 3 : v.order > 0.2 ? (rnd() < 0.5 ? 1 : 2) : 1,
  } };
}

/** The two strongest things the vibe says, in words ("geometric, high-energy"). */
export function vibeWords(v: Vibe): string {
  const say: Record<Axis, [string, string]> = { energy: ["high-energy", "calm"], order: ["geometric", "flowing"], play: ["playful", "serious"], luxe: ["refined", "raw"], nature: ["natural", "man-made"], tech: ["technical", "handmade"] };
  return [...AXES].sort((a, b) => Math.abs(v[b]) - Math.abs(v[a])).slice(0, 3).filter((k) => Math.abs(v[k]) > 0.12).map((k) => say[k][v[k] > 0 ? 0 : 1]).join(", ") || "neutral";
}

/** Moves a closed path of points away from itself until its passes are `gap` apart, mostly in depth, so it looks the same from the front. */
export function untangle(path: [number, number, number][], gap: number): [number, number, number][] {
  const n = path.length, p = path.map((q) => [...q] as [number, number, number]);
  const step = p.reduce((a, q, i) => a + Math.hypot(...q.map((x, k) => x - p[(i + 1) % n][k])), 0) / n, near = Math.ceil((gap * 2.2) / step);
  for (let round = 0; round < 160; round++) {
    // Soften first, so the path keeps no bend tighter than the pieces.
    if (round < 130) { const was = p.map((q) => [...q]); p.forEach((q, i) => q.forEach((x, k) => (q[k] = x * 0.6 + (was[(i + 1) % n][k] + was[(i + n - 1) % n][k]) * 0.2))); }
    let clear = true;
    for (let i = 0; i < n; i++) for (let j = i + near; j < n && i + n - j >= near; j++) {
      const a = p[i], b = p[j], dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= gap * gap) continue;
      clear = false;
      const wz = (dz || (i % 2 ? 0.01 : -0.01)) * 3, len = Math.hypot(dx, dy, wz) || 1, by = (gap * 1.04 - Math.sqrt(d2)) * 0.25;
      a[0] += (dx / len) * by; a[1] += (dy / len) * by; a[2] += (wz / len) * by;
      b[0] -= (dx / len) * by; b[1] -= (dy / len) * by; b[2] -= (wz / len) * by;
    }
    if (clear && round > 12) break;
  }
  return p;
}
