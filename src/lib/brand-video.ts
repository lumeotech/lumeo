import { blend, contrast, hexToRgb } from "./color.ts";
import { FORMATS } from "./formats.ts";
import { colorOf, palette, textPair, type FontKey, type Kit } from "./kit.ts";
import { fit, logoCheck, measure, statFigure, wrap, type Check, type Rect } from "./layout.ts";
import { OWN_RULES, textRuleMisses } from "./own-rules.ts";
import { parseAnnouncement } from "./parse.ts";

/**
 * Brand video (update 49): a kit and one sentence become a short motion video, drawn with Remotion in the browser.
 * This file is the pure half: it places every word and logo of each scene at rest, and runs the brand checks on those
 * key frames (the moments every scene has settled), so the video that plays and exports is the one that was checked.
 * The animation (src/components/brand-video) only moves things into these places; it never changes a word, a figure
 * or the logo file.
 */

export const BV_FPS = 30;
export const BV_TEMPLATES = ["announcement", "stat", "update", "collab"] as const;
export type BvTemplate = (typeof BV_TEMPLATES)[number];
export const BV_LABEL: Record<BvTemplate, string> = { announcement: "Announcement", stat: "Number reveal", update: "Update", collab: "Collab" };
export const BV_SAMPLE: Record<BvTemplate, string> = {
  announcement: "Orbit 2.0 is live: sync is 40% faster",
  stat: "Holders passed 12,400 this week",
  update: "Weekend update: faster exports, dark mode, and a new API",
  collab: "Orbit × Nova: one wallet for both apps",
};

/** A sample sentence in the kit's own name ("Orbit" stands for it). */
export const sampleFor = (t: BvTemplate, kitName: string) => BV_SAMPLE[t].replace("Orbit", kitName.trim() || "Orbit");

export type BvFormatId = "16x9" | "square" | "story";
const SAFE_OF: Record<BvFormatId, string> = { "16x9": "post-16x9", square: "square", story: "story" };
export const BV_FORMATS: { id: BvFormatId; label: string; width: number; height: number }[] = [
  { id: "16x9", label: "16:9", width: 1920, height: 1080 },
  { id: "square", label: "Square", width: 1080, height: 1080 },
  { id: "story", label: "Story 9:16", width: 1080, height: 1920 },
];

/** The timeline, in frames at 30 fps: intro, pixel wipe, message, pixel wipe, end card. 9 s in all. */
export const BV_TIMELINE = { frames: 270, wipe1: 72, wipe2: 206, intro: 0, message: 72, end: 206 } as const;
/** The key frames the checks run on: each scene once everything in it has come to rest. */
export const BV_KEY_FRAMES = [
  { frame: 46, scene: "intro" },
  { frame: 178, scene: "message" },
  { frame: 262, scene: "end" },
] as const;
export type BvSceneId = (typeof BV_KEY_FRAMES)[number]["scene"];

/** Glows behind the scenes: kit colors at this opacity at most. The contrast check counts them in. */
export const GLOW_ALPHA = 0.2;
/** The partner's logo sits on a white tile: a partner mark is drawn for light grounds far more often than dark ones. */
export const PARTNER_TILE = "#FFFFFF";

export type BvLine = { text: string; x: number; y: number };
export type BvText = { role: string; lines: BvLine[]; size: number; lh: number; ls: number; font: FontKey; weight: number; color: string; box: Rect; mono?: boolean };
export type BvLogo = { role: "kit" | "partner"; src: string; aspect: number; rect: Rect; tile: Rect | null };
/** A tick in front of an update item, a shape in the accent color. */
export type BvTick = { x: number; y: number; d: number };
export type BvScene = { texts: BvText[]; logos: BvLogo[]; ticks: BvTick[]; cross: BvText | null };
export type Partner = { name: string; logo: { src: string; aspect: number } | null };
export type BvInput = { template: BvTemplate; sentence: string; format: BvFormatId; partner?: Partner | null };

export type BvPlan = {
  template: BvTemplate;
  sentence: string;
  width: number;
  height: number;
  fps: number;
  frames: number;
  ground: string;
  text: string;
  accent: string;
  extra: string;
  scenes: Record<BvSceneId, BvScene>;
  /** The six checks named as on cards, plus the figures and, for a kit with them, its own rules. */
  checks: Check[];
  pass: boolean;
  /** A reason the sentence cannot make this template at all (no number for a number reveal), else null. */
  error: string | null;
};

const r1 = (v: number) => Math.round(v * 10) / 10;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

/** Items of an update: the sentence split at ";", ", ", " and ", " & " or " · " (never inside "12,400"), at most 4. */
export function updateItems(text: string): string[] {
  const parts = text.split(/\s*;\s*|,\s+(?:and\s+)?|\s+(?:and|&|·|\+)\s+/i).map((s) => s.trim()).filter(Boolean);
  return parts.length > 4 ? [...parts.slice(0, 3), parts.slice(3).join(", ")] : parts;
}

/** Partner name of a collab: the field, else the other side of "A × B" / "A x B" in the sentence. */
export function partnerFrom(sentence: string, kitName: string): string {
  const m = sentence.match(/^(.+?)\s+[×xX]\s+([^:,.!?—–-]+)/);
  if (!m) return "";
  const [a, b] = [m[1].trim(), m[2].trim()], me = kitName.trim().toLowerCase();
  return me && b.toLowerCase().startsWith(me) && a.toLowerCase() !== me ? a : b;
}

/** A headline of three words or more as two lines of near-equal width, the second never a lone short word; else null. */
export function balanced(text: string, font: FontKey, ls: number): [string, string] | null {
  const words = text.split(" ");
  if (words.length < 3) return null;
  let best: [string, string] | null = null, cost = Infinity;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(" "), b = words.slice(k).join(" ");
    if (b.length < 6) continue;
    const w = Math.max(measure(a, 1, font, ls), measure(b, 1, font, ls));
    if (w < cost) { cost = w; best = [a, b]; }
  }
  return best;
}

type Ctx = { kit: Kit; W: number; H: number; safe: Rect; text: string; accent: string; display: FontKey; body: FontKey; problems: string[] };

/** A block of text fitted in a box: left-aligned at x, or centered on cx. A text that cannot fit is reported. */
function block(c: Ctx, role: string, text: string, box: { x: number; y: number; w: number; h: number }, o: { start: number; min: number; maxLines: number; lh: number; ls?: number; font: FontKey; weight: number; color?: string; center?: boolean; mono?: boolean }): BvText {
  const ls = o.ls ?? 0;
  const got = fit(text, box, { start: o.start, min: o.min, maxLines: o.maxLines, lh: o.lh, font: o.font, ls });
  if (!got) c.problems.push(`"${text.length > 40 ? text.slice(0, 40) + "…" : text}" does not fit`);
  const size = got?.size ?? o.min;
  const lines = got?.lines ?? wrap(text, size, box.w, o.font, ls);
  return place(role, lines, size, box.x, box.y, box.w, { ...o, ls, color: o.color ?? c.text });
}

function place(role: string, lines: string[], size: number, x: number, y: number, w: number, o: { lh: number; ls: number; font: FontKey; weight: number; color: string; center?: boolean; mono?: boolean }): BvText {
  const widths = lines.map((l) => measure(l, size, o.font, o.ls));
  const out = lines.map((t, i) => ({ text: t, x: r1(o.center ? x + (w - widths[i]) / 2 : x), y: r1(y + i * size * o.lh) }));
  const left = Math.min(...out.map((l) => l.x)), widest = Math.max(...widths);
  return { role, lines: out, size, lh: o.lh, ls: o.ls, font: o.font, weight: o.weight, color: o.color, mono: o.mono, box: { x: left, y, w: widest, h: lines.length * size * o.lh } };
}

const moveY = (t: BvText, dy: number): BvText => ({ ...t, lines: t.lines.map((l) => ({ ...l, y: r1(l.y + dy) })), box: { ...t.box, y: t.box.y + dy } });
const moveLogo = (l: BvLogo, dy: number): BvLogo => ({ ...l, rect: { ...l.rect, y: l.rect.y + dy }, tile: l.tile && { ...l.tile, y: l.tile.y + dy } });

/** The kit's logo at height h (narrower when a wide mark would pass maxW), never stretched. */
function kitLogo(c: Ctx, x: number, y: number, h: number, maxW: number): BvLogo {
  const a = c.kit.logo.aspect || 1;
  const w = Math.min(h * a, maxW);
  return { role: "kit", src: c.kit.logo.src, aspect: a, rect: { x, y, w, h: w / a }, tile: null };
}

/** The small logo and kit name at the top of a message scene. */
function eyebrow(c: Ctx, center = false): { logo: BvLogo; name: BvText | null; bottom: number } {
  const h = 64;
  const logo = kitLogo(c, c.safe.x, c.safe.y, h, h * 3);
  const gap = c.kit.rules.logoClearSpace * logo.rect.h + 10;
  const nameX = logo.rect.x + logo.rect.w + gap;
  const name = c.kit.name.trim()
    ? block(c, "eyebrow", c.kit.name.trim().toUpperCase(), { x: nameX, y: c.safe.y + (logo.rect.h - 30 * 1.2) / 2, w: c.safe.x + c.safe.w - nameX, h: 40 }, { start: 30, min: 18, maxLines: 1, lh: 1.2, ls: 0.16, font: "mono", weight: 500, mono: true })
    : null;
  if (center && name) {
    const total = name.box.x + name.box.w - logo.rect.x, dx = (c.W - total) / 2 - logo.rect.x;
    return { logo: { ...logo, rect: { ...logo.rect, x: logo.rect.x + dx } }, name: { ...name, lines: name.lines.map((l) => ({ ...l, x: r1(l.x + dx) })), box: { ...name.box, x: name.box.x + dx } }, bottom: c.safe.y + logo.rect.h };
  }
  return { logo, name, bottom: c.safe.y + logo.rect.h };
}

/** Puts a stack of blocks (texts and logos) in the vertical middle of [top, bottom]. */
function centerStack<T extends { texts: BvText[]; logos: BvLogo[]; ticks: BvTick[]; cross?: BvText | null }>(s: T, top: number, bottom: number): T {
  const ys = [...s.texts.map((t) => [t.box.y, t.box.y + t.box.h]), ...s.logos.map((l) => [(l.tile ?? l.rect).y, (l.tile ?? l.rect).y + (l.tile ?? l.rect).h]), ...(s.cross ? [[s.cross.box.y, s.cross.box.y + s.cross.box.h]] : [])];
  const lo = Math.min(...ys.map((y) => y[0])), hi = Math.max(...ys.map((y) => y[1]));
  const dy = Math.max(0, (bottom - top - (hi - lo)) / 2) + top - lo;
  return { ...s, texts: s.texts.map((t) => moveY(t, dy)), logos: s.logos.map((l) => moveLogo(l, dy)), ticks: s.ticks.map((t) => ({ ...t, y: t.y + dy })), cross: s.cross ? moveY(s.cross, dy) : s.cross };
}

/** A collab lockup: the kit's mark, a ×, and the partner's logo on its tile (or the partner's name), centered at y. */
function lockup(c: Ctx, partner: Partner, y: number, t: number): { logos: BvLogo[]; texts: BvText[]; cross: BvText } {
  const gap = Math.max(c.kit.rules.logoClearSpace * t, 36) + 12;
  const crossSize = t * 0.42;
  const mine = kitLogo(c, 0, y, t, t * 1.6);
  const theirs: BvLogo | null = partner.logo ? (() => {
    const a = partner.logo.aspect || 1, pad = t * 0.16, inner = t - 2 * pad;
    const w = Math.min(inner * a, t * 1.6 - 2 * pad), h = w / a;
    return { role: "partner", src: partner.logo.src, aspect: a, rect: { x: 0, y: y + (t - h) / 2, w, h }, tile: { x: 0, y, w: w + 2 * pad, h: t } };
  })() : null;
  const nameT = theirs ? null : block(c, "partner", partner.name, { x: 0, y: y + t * 0.2, w: Math.min(c.safe.w * 0.5, t * 2.4), h: t * 0.6 }, { start: t * 0.36, min: 28, maxLines: 1, lh: 1.1, ls: -0.03, font: c.display, weight: 800 });
  const theirW = theirs ? theirs.tile!.w : nameT!.box.w;
  const total = mine.rect.w + gap + crossSize * 0.6 + gap + theirW;
  let x = (c.W - total) / 2;
  const logos: BvLogo[] = [{ ...mine, rect: { ...mine.rect, x, y: y + (t - mine.rect.h) / 2 } }];
  x += mine.rect.w + gap;
  const cross = place("cross", ["×"], crossSize, x, y + (t - crossSize * 1.1) / 2, crossSize * 0.6, { lh: 1.1, ls: 0, font: "text", weight: 400, color: c.accent });
  x += crossSize * 0.6 + gap;
  const texts: BvText[] = [];
  if (theirs) logos.push({ ...theirs, rect: { ...theirs.rect, x: x + (theirs.tile!.w - theirs.rect.w) / 2 }, tile: { ...theirs.tile!, x } });
  else texts.push({ ...nameT!, lines: nameT!.lines.map((l) => ({ ...l, x: r1(x) })), box: { ...nameT!.box, x } });
  if (total > c.safe.w) c.problems.push("the logos are too wide for this format together");
  return { logos, texts, cross };
}

/** Plans the video: each scene at rest, and the checks on those key frames. Pure; the same inputs give the same plan. */
export function planBrandVideo(kit: Kit, input: BvInput): BvPlan {
  const fmt = BV_FORMATS.find((f) => f.id === input.format) ?? BV_FORMATS[0];
  const W = fmt.width, H = fmt.height;
  const s = FORMATS.find((f) => f.id === SAFE_OF[fmt.id])!.safe;
  const safe: Rect = { x: s.left * W, y: s.top * H, w: W * (1 - s.left - s.right), h: H * (1 - s.top - s.bottom) };
  const pair = textPair(kit);
  const accent = colorOf(kit, "accent") ?? pair.text, extra = colorOf(kit, "extra") ?? accent;
  const ground = pair.ground;
  // The text color must read on the ground and on the glows that drift over it.
  const worst = (fg: string) => Math.min(contrast(fg, ground), ...[accent, extra].map((g) => contrast(hexToRgb(fg), blend(hexToRgb(g), hexToRgb(ground), GLOW_ALPHA))));
  const min = kit.rules.minTextContrast;
  const strong = worst(accent) >= min ? accent : pair.text; // the accent carries words only where it reads
  const c: Ctx = { kit, W, H, safe, text: pair.text, accent, display: kit.type.display, body: kit.type.text, problems: [] };
  const sentence = input.sentence.replace(/\s+/g, " ").trim();
  let error: string | null = null;
  let parsed = { headline: sentence, support: null as string | null, figures: [] as string[] };
  try { parsed = parseAnnouncement(sentence); } catch (e) { error = (e as Error).message.replace(/^text: /, ""); }
  const partner: Partner = { name: (input.partner?.name ?? "").trim() || partnerFrom(sentence, kit.name), logo: input.partner?.logo ?? null };
  const wide = W > H, tall = H > W;
  const empty = (): BvScene => ({ texts: [], logos: [], ticks: [], cross: null });

  /* ---------- intro: the mark (or the lockup) alone ---------- */
  let intro = empty();
  if (input.template === "collab") {
    const l = lockup(c, partner, 0, wide ? 240 : 220);
    intro = centerStack({ ...l, ticks: [] }, safe.y, safe.y + safe.h);
  } else {
    const logo = kitLogo(c, 0, 0, 220, safe.w * 0.6);
    logo.rect.x = (W - logo.rect.w) / 2;
    const texts = kit.name.trim() ? [block(c, "name", kit.name.trim(), { x: safe.x, y: logo.rect.h + kit.rules.logoClearSpace * logo.rect.h + 16, w: safe.w, h: 110 }, { start: 84, min: 36, maxLines: 1, lh: 1.15, ls: -0.03, font: c.display, weight: 800, center: true })] : [];
    intro = centerStack({ texts, logos: [logo], ticks: [], cross: null }, safe.y, safe.y + safe.h);
  }

  /* ---------- message: the sentence, in the template's own way ---------- */
  let message = empty();
  if (!error) {
    const head = parsed.headline, sup = parsed.support;
    if (input.template === "announcement") {
      const eb = eyebrow(c);
      const top = eb.bottom + 70, w = safe.w * (wide ? 0.86 : 1);
      const hBox = { x: safe.x, y: top, w, h: (safe.y + safe.h - top) * (sup ? 0.62 : 1) };
      const hOpts = { start: wide ? 150 : 140, min: 56, maxLines: tall ? 5 : 3, lh: 1.02, ls: -0.045, font: c.display, weight: 800 };
      let h1 = block(c, "headline", head, hBox, hOpts);
      // PremiumAd's huge two-line headline: a short one that fits on one line is split into two balanced lines instead.
      const two = h1.lines.length === 1 ? balanced(head, c.display, hOpts.ls) : null;
      if (two) {
        const size = Math.floor(Math.min(wide ? 190 : 150, hBox.w / Math.max(...two.map((l) => measure(l, 1, c.display, hOpts.ls))), hBox.h / (2 * hOpts.lh)));
        if (size > h1.size) h1 = place("headline", two, size, hBox.x, hBox.y, hBox.w, { ...hOpts, color: c.text });
      }
      // ...and its last line in the accent, when the accent reads on the ground.
      const n = h1.lines.length, lineH = h1.size * h1.lh;
      const lines = n > 1 ? [{ ...h1, lines: h1.lines.slice(0, -1), box: { ...h1.box, h: (n - 1) * lineH } }, { ...h1, role: "headline-2", color: strong, lines: h1.lines.slice(-1), box: { ...h1.box, y: h1.box.y + (n - 1) * lineH, h: lineH } }] : [h1];
      const texts = [...lines];
      if (sup) {
        const y = h1.box.y + h1.box.h + 40;
        texts.push(block(c, "support", sup, { x: safe.x, y, w: safe.w * (wide ? 0.7 : 1), h: safe.y + safe.h - y }, { start: Math.min(52, h1.size * 0.45), min: 26, maxLines: 3, lh: 1.3, font: c.body, weight: 500 }));
      }
      message = centerStack({ texts, logos: [], ticks: [], cross: null }, top, safe.y + safe.h);
      message = { ...message, texts: [...(eb.name ? [eb.name] : []), ...message.texts], logos: [eb.logo] };
    } else if (input.template === "stat") {
      const fig = statFigure(parsed);
      if (!fig) error = "A number reveal needs a number in the sentence, like 40% or 12,400.";
      else {
        const eb = eyebrow(c, !wide);
        const top = eb.bottom + 60;
        const figT = block(c, "figure", fig, { x: safe.x, y: top, w: safe.w, h: (safe.y + safe.h - top) * 0.55 }, { start: wide ? 340 : 300, min: 110, maxLines: 1, lh: 1.0, ls: -0.03, font: c.display, weight: 800, color: strong, center: !wide });
        const y = figT.box.y + figT.box.h + 36;
        const label = block(c, "label", sentence, { x: safe.x, y, w: safe.w * (wide ? 0.8 : 1), h: safe.y + safe.h - y }, { start: wide ? 60 : 58, min: 28, maxLines: 3, lh: 1.2, ls: -0.01, font: c.body, weight: 600, center: !wide });
        message = centerStack({ texts: [figT, label], logos: [], ticks: [], cross: null }, top, safe.y + safe.h);
        message = { ...message, texts: [...(eb.name ? [eb.name] : []), ...message.texts], logos: [eb.logo] };
      }
    } else if (input.template === "update") {
      const eb = eyebrow(c);
      const top = eb.bottom + 60;
      const items = updateItems(sup ?? head);
      const texts: BvText[] = [];
      let y = top;
      if (sup) {
        const t = block(c, "title", head, { x: safe.x, y, w: safe.w * (wide ? 0.86 : 1), h: (safe.y + safe.h - y) * 0.36 }, { start: wide ? 110 : 100, min: 48, maxLines: 2, lh: 1.04, ls: -0.04, font: c.display, weight: 800 });
        texts.push(t);
        y = t.box.y + t.box.h + 50;
      }
      const avail = safe.y + safe.h - y;
      const rowGap = 28;
      // One size for every item: the largest at which each wraps into two lines and all rows fit.
      let size = wide ? 64 : 60, rows: string[][] = [];
      const textW = (sz: number) => safe.w - sz * 0.9 - 28;
      for (; size >= 28; size = Math.floor(size * 0.94)) {
        rows = items.map((it) => wrap(it, size, textW(size), c.body, -0.01));
        const fitsW = rows.every((ls) => ls.length <= 2 && ls.every((l) => measure(l, size, c.body, -0.01) <= textW(size)));
        if (fitsW && rows.reduce((a, ls) => a + ls.length * size * 1.22, 0) + rowGap * (rows.length - 1) <= avail) break;
      }
      if (size < 28) { c.problems.push("the update items do not fit"); size = 28; }
      const ticks: BvTick[] = [];
      for (const ls of rows) {
        const d = size * 0.9;
        ticks.push({ x: safe.x, y: y + (size * 1.22 - d) / 2, d });
        texts.push(place("item", ls, size, safe.x + d + 28, y, textW(size), { lh: 1.22, ls: -0.01, font: c.body, weight: 600, color: c.text }));
        y += ls.length * size * 1.22 + rowGap;
      }
      message = centerStack({ texts, logos: [], ticks, cross: null }, top, safe.y + safe.h);
      message = { ...message, texts: [...(eb.name ? [eb.name] : []), ...message.texts], logos: [eb.logo] };
    } else {
      if (!partner.name && !partner.logo) error = "Name the partner (or write \"You × Partner\" in the sentence).";
      else {
        const l = lockup(c, partner, safe.y, wide ? 150 : 140);
        const y = safe.y + (wide ? 150 : 140) + 80;
        const h1 = block(c, "headline", head, { x: safe.x, y, w: safe.w, h: (safe.y + safe.h - y) * (sup ? 0.6 : 1) }, { start: wide ? 120 : 110, min: 48, maxLines: tall ? 4 : 2, lh: 1.04, ls: -0.04, font: c.display, weight: 800, center: true });
        const texts = [...l.texts, h1];
        if (sup) {
          const sy = h1.box.y + h1.box.h + 34;
          texts.push(block(c, "support", sup, { x: safe.x + safe.w * (wide ? 0.12 : 0), y: sy, w: safe.w * (wide ? 0.76 : 1), h: safe.y + safe.h - sy }, { start: 52, min: 26, maxLines: 3, lh: 1.3, font: c.body, weight: 500, color: strong === accent ? accent : c.text, center: true }));
        }
        message = centerStack({ texts, logos: l.logos, ticks: [], cross: l.cross }, safe.y, safe.y + safe.h);
      }
    }
  }

  /* ---------- end card: the mark, the name, and the kit's handle and disclaimer ---------- */
  const own = kit.rules.own;
  const handle = own?.handle?.replace(/^@+/, "").trim();
  const endTexts: BvText[] = [];
  const logo = kitLogo(c, 0, 0, 200, safe.w * 0.6);
  logo.rect.x = (W - logo.rect.w) / 2;
  let ey = logo.rect.h + kit.rules.logoClearSpace * logo.rect.h + 16;
  const title = input.template === "collab" && partner.name ? `${kit.name.trim()} × ${partner.name}` : kit.name.trim();
  if (title) { const t = block(c, "name", title, { x: safe.x, y: ey, w: safe.w, h: 100 }, { start: 76, min: 34, maxLines: 1, lh: 1.15, ls: -0.03, font: c.display, weight: 800, center: true }); endTexts.push(t); ey = t.box.y + t.box.h + 22; }
  if (handle) { const t = block(c, "handle", `@${handle}`, { x: safe.x, y: ey, w: safe.w, h: 60 }, { start: 36, min: 22, maxLines: 1, lh: 1.25, ls: 0.04, font: "mono", weight: 500, color: strong, center: true, mono: true }); endTexts.push(t); ey = t.box.y + t.box.h + 34; }
  if (own?.disclaimer?.trim()) endTexts.push(block(c, "disclaimer", own.disclaimer.trim(), { x: safe.x + safe.w * 0.08, y: ey, w: safe.w * 0.84, h: 90 }, { start: 26, min: 18, maxLines: 2, lh: 1.35, font: c.body, weight: 400, center: true }));
  const end = centerStack({ texts: endTexts, logos: [logo], ticks: [], cross: null }, safe.y, safe.y + safe.h);

  const scenes = { intro, message, end };
  const checks = error ? [{ name: "Sentence", pass: false, onFail: "discard" as const, detail: error }] : checksFor(kit, { ...c, ground, strong, worst }, scenes, parsed.figures, input.template === "stat" ? statFigure(parsed) : null);
  return {
    template: input.template, sentence, width: W, height: H, fps: BV_FPS, frames: BV_TIMELINE.frames,
    ground, text: pair.text, accent, extra, scenes, checks, pass: checks.every((x) => x.pass), error,
  };
}

/** The brand checks, each run on every key frame; a check passes when it holds on all of them. */
function checksFor(kit: Kit, c: Ctx & { ground: string; strong: string; worst: (fg: string) => number }, scenes: Record<BvSceneId, BvScene>, figures: string[], fig: string | null): Check[] {
  const at = (scene: BvSceneId) => BV_KEY_FRAMES.find((k) => k.scene === scene)!.frame;
  const keyNote = `on frames ${BV_KEY_FRAMES.map((k) => k.frame).join(", ")}`;
  const ids = BV_KEY_FRAMES.map((k) => k.scene);
  const fail = (name: string, detail: string, onFail: Check["onFail"] = "re-plan"): Check => ({ name, pass: false, onFail, detail });
  const out: Check[] = [];

  // Logo: the kit's own file at its own aspect, never redrawn or stretched.
  const badLogo = ids.flatMap((id) => scenes[id].logos.filter((l) => l.role === "kit" && (l.src !== kit.logo.src || Math.abs(l.rect.w / l.rect.h - (kit.logo.aspect || 1)) > 0.01)).map(() => id));
  const shows = logoCheck(kit, c.ground);
  out.push(badLogo.length ? fail("Logo", `the logo is changed on frame ${at(badLogo[0])}`, "discard") : !shows.pass ? fail("Logo", shows.detail, "discard") : { name: "Logo", pass: true, onFail: "discard", detail: `the kit's own file, at its own proportions, ${keyNote}` });

  // Clear space: no text inside the logo's clear space (and none over a partner tile).
  const clearMiss = ids.find((id) => scenes[id].logos.some((l) => {
    const pad = kit.rules.logoClearSpace * l.rect.h, r = l.tile ?? l.rect;
    const zone = { x: r.x - pad, y: r.y - pad, w: r.w + 2 * pad, h: r.h + 2 * pad };
    return [...scenes[id].texts, ...(scenes[id].cross ? [scenes[id].cross!] : [])].some((t) => overlaps(t.box, zone));
  }));
  out.push(clearMiss ? fail("Clear space", `text enters the logo's clear space on frame ${at(clearMiss)}`) : { name: "Clear space", pass: true, onFail: "re-plan", detail: `${kit.rules.logoClearSpace} × logo height kept clear ${keyNote}` });

  // Colors: every text, tick and glow is a kit color; the only other color is the partner's white tile.
  const kitColors = new Set(palette(kit));
  const used = ids.flatMap((id) => [...scenes[id].texts.map((t) => t.color), ...(scenes[id].cross ? [scenes[id].cross!.color] : [])]);
  const odd = [...new Set(used.map((x) => x.toUpperCase()).filter((x) => !kitColors.has(x)))];
  out.push(odd.length ? fail("Colors", `${odd.join(", ")} is not in the kit`, "discard") : { name: "Colors", pass: true, onFail: "discard", detail: `only the kit's ${kitColors.size} colors${ids.some((id) => scenes[id].logos.some((l) => l.tile)) ? ", and a white tile behind the partner's logo" : ""}` });

  // Contrast: every word against the ground and the glows over it.
  const texts = ids.flatMap((id) => scenes[id].texts.map((t) => ({ id, t })));
  const low = texts.map(({ id, t }) => ({ id, t, r: t.lines.length ? c.worst(t.color) : 99 })).sort((a, b) => a.r - b.r)[0];
  const minR = kit.rules.minTextContrast;
  out.push(low && low.r < minR ? fail("Contrast", `${low.t.role} is ${low.r.toFixed(1)}:1 on frame ${at(low.id)}, the kit asks for ${minR}:1`) : { name: "Contrast", pass: true, onFail: "re-plan", detail: `every word at least ${(low?.r ?? 21).toFixed(1)}:1 on the ground and its glows (kit minimum ${minR}:1)` });

  // Safe area: words and logos stay inside the format's safe area.
  const outId = ids.find((id) => [...scenes[id].texts.map((t) => t.box), ...scenes[id].logos.map((l) => l.tile ?? l.rect)].some((r) => !inside(r, c.safe)));
  out.push(outId ? fail("Safe area", `something leaves the safe area on frame ${at(outId)}`) : { name: "Safe area", pass: true, onFail: "re-plan", detail: `words and logos inside the safe area ${keyNote}` });

  // Text: every block fits its box at a readable size.
  out.push(c.problems.length ? fail("Text", c.problems[0]) : { name: "Text", pass: true, onFail: "re-plan", detail: "every line fits at a readable size" });

  // Figures: each number in the sentence appears exactly as written on the message frame (the label keeps the sentence).
  const shown = scenes.message.texts.map((t) => t.lines.map((l) => l.text).join(" ")).join(" ");
  const lost = figures.filter((f) => !shown.includes(f));
  const figOk = !lost.length && (!fig || scenes.message.texts.some((t) => t.role === "figure" && t.lines.map((l) => l.text).join(" ") === fig));
  out.push(figOk ? { name: "Figures", pass: true, onFail: "discard", detail: figures.length ? `${figures.map((f) => `"${f}"`).join(", ")} shown exactly as written` : "no figures in the sentence" } : fail("Figures", lost.length ? `${lost.map((f) => `"${f}"`).join(", ")} is not shown as written` : "the number is not shown as written", "discard"));

  // The kit's own rules over every word the video shows; the end card's logo counts for the minimum logo size.
  if (kit.rules.own) {
    const all = ids.flatMap((id) => scenes[id].texts.map((t) => t.lines.map((l) => l.text)));
    const endLogo = scenes.end.logos.find((l) => l.role === "kit");
    const misses = textRuleMisses(kit.rules.own, all, endLogo ? endLogo.rect.w : null, c.W);
    const has = kit.rules.own.banned.length || kit.rules.own.disclaimer || kit.rules.own.handle || kit.rules.own.minLogo;
    if (has) out.push(misses.length ? fail(OWN_RULES, misses.map((m) => m.detail).join("; "), "discard") : { name: OWN_RULES, pass: true, onFail: "re-plan", detail: "the kit's own rules hold on every frame checked" });
  }
  return out;
}
