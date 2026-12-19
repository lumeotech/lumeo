import { contrast } from "../color.ts";
import { formatById, type FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { measure, type Rect } from "../layout.ts";
import { parseAnnouncement } from "../parse.ts";
import { nextSpot } from "./adapt.ts";
import { autoFixFrame, checkFrame } from "./checks.ts";
import { kindOf, materialName } from "./materials.ts";
import {
  emptyDoc, fontOf, hasPaint, newNodeId, paintHex, safeOf, sweepPaints, textHeight, textLines,
  type Doc, type FontRole, type FrameNode, type MaterialAngle, type MaterialLook, type Node, type Paint, type TextNode, type Weight,
} from "./model.ts";
import { deleteNodes, normalize } from "./ops.ts";
import { emptyPlan, type Enter, type Motion, type Music, type Scene, type Transition, type VideoPlan } from "./timeline.ts";

/**
 * Video templates: designs whose timeline is already filled in. Each is two to four frames made of what the editor
 * has (materials, the kit logo, kit type, plates in kit colors) with a motion for every layer, so once added it is an
 * ordinary design: every layer, length and transition can be changed, and the MP4 comes from the same player.
 *
 * A scene is written once and laid out for any format, so "Every size" places it natively in 9:16, 1:1 and 4:5
 * (videoCopy). Layer ids carry the template, the copy and the layer's name ("vt-launch-k3x9q2-1-title"), which is how
 * the words panel finds a template's words again, also in a file opened later. Nothing else is stored.
 */

export type VideoTemplateId = "launch" | "countdown" | "milestone" | "partnership" | "feature";
/** The partner's logo, and the kit color it stands on (the one it shows on). */
export type Partner = { src: string; aspect: number; on: Paint };
export type Values = { text: Record<string, string>; partner?: Partner | null };
/** `in` is the layer that shows the words: scene index and layer name. */
export type Field = { id: string; label: string; max: number; in: [number, string]; date?: true };
export type VideoTemplate = {
  id: VideoTemplateId; name: string; note: string; fields: Field[]; music: Music; partner?: true;
  /** The scene that stands for the template when nothing moves. */
  poster: number;
  sample: (kit: Kit, now: Date) => Record<string, string>;
  scenes: { name: string; transition: Transition; /** A short scene's length; the rest go by their words. */ seconds?: number; draw: (s: Stage) => void }[];
};

/** The sample kit is called "Lumeo sample"; on a video the brand is Lumeo. */
const brandOf = (kit: Kit) => kit.name.replace(/ sample$/i, "").slice(0, 24);

// ---- dates -----------------------------------------------------------------------------------------------------

const DAY = 86_400_000;
const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
/** "2026-12-31" to "December 31, 2026", and back. Both in the person's own calendar, never through a time zone. */
export const dateWords = (iso: string) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
};
export const isoOf = (words: string) => {
  const d = new Date(words.replace(/\s+/g, " "));
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Whole days from today to a date, counted on the calendar; null when there is no date or it has passed. */
export function daysLeft(iso: string, now: Date): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso);
  if (!m) return null;
  const n = Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - utc(now)) / DAY);
  return n < 0 ? null : n;
}

// ---- the stage: one scene being laid out -------------------------------------------------------------------------

type Say = { max: number; at: number; enter?: Enter; font?: FontRole; weight?: Weight; color?: Paint; lh?: number; /** No line wraps. */ one?: boolean; sweep?: boolean };
type Line = Say & { key: string; text: string; /** Most of the area's height this line may take. */ share?: number };
type Put = { node: Node; motion: Motion };

const m = (enter: Enter, at: number): Motion => ({ enter, at, exit: null });

class Stage {
  puts: Put[] = [];
  fill: Paint = "ground";
  W: number; H: number; S: Rect; u: number; wide: boolean; tall: boolean;
  kit: Kit; v: Values; now: Date; private idOf: (key: string) => string; private frame: string;
  constructor(kit: Kit, v: Values, now: Date, frame: FrameNode, idOf: (key: string) => string) {
    this.kit = kit; this.v = v; this.now = now; this.frame = frame.id; this.idOf = idOf;
    this.W = frame.w; this.H = frame.h; this.S = safeOf(frame); this.u = Math.min(frame.w, frame.h);
    this.wide = frame.w / frame.h > 1.25; this.tall = frame.h / frame.w > 1.5;
  }
  get brand() { return brandOf(this.kit); }
  t(id: string) { return this.v.text[id] ?? ""; }

  /** The kit color that reads best on a plate of `on`, and how well. */
  ink(on: Paint): { paint: Paint; ratio: number } {
    const ground = paintHex(this.kit, on);
    return this.kit.colors.map((c) => ({ paint: c.role, ratio: contrast(c.value, ground) })).sort((a, b) => b.ratio - a.ratio)[0];
  }
  /** The first of these colors that words can stand on in this kit. */
  plate(...want: Paint[]): Paint { return want.find((p) => hasPaint(this.kit, p) && this.ink(p).ratio >= this.kit.rules.minTextContrast) ?? "ground"; }

  private put(key: string, name: string, r: Rect, rest: object, motion: Motion) {
    this.puts.push({ node: { id: this.idOf(key), name, parent: this.frame, x: r.x, y: r.y, w: r.w, h: r.h, opacity: 1, ...rest } as Node, motion });
  }
  box(key: string, r: Rect, fill: Paint, motion: Motion, o: { radius?: number; round?: boolean } = {}) {
    this.put(key, "Plate", r, { type: o.round ? "ellipse" : "rect", fill, radius: o.radius ?? 0 }, motion);
  }
  mat(key: string, r: Rect, look: MaterialLook, seed: number, motion: Motion, angle: MaterialAngle = "front") {
    this.put(key, materialName(look), r, { type: "material", look, seed, radius: 0, ...(kindOf(look) === "logo3d" ? { angle } : {}) }, motion);
  }
  /** The kit logo whole inside `r`, at its own ratio. */
  logo(key: string, r: Rect, at: number, align: "start" | "middle" = "middle") {
    const w = Math.min(r.w, r.h * this.kit.logo.aspect), h = w / this.kit.logo.aspect;
    this.put(key, "Logo", { x: align === "start" ? r.x : r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }, { type: "logo" }, m("draw", at));
  }
  /** The partner's logo, or their name in the kit's type until there is one. A made-up mark never stands in for it. */
  partner(key: string, r: Rect, at: number) {
    const p = this.v.partner;
    if (!p) { this.lines(r, [{ key, text: this.t("partner"), max: r.h * 0.5, at, enter: "fade", font: "body", weight: 700, color: this.ink(this.partnerPlate).paint, one: true }], "middle", "middle"); return; }
    const w = Math.min(r.w, r.h * p.aspect), h = w / p.aspect;
    this.put(key, "Partner logo", { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }, { type: "image", src: p.src, radius: 0 }, m("draw", at));
  }
  get partnerPlate(): Paint { return this.v.partner?.on ?? "text"; }

  private node(key: string, text: string, size: number, r: Rect, o: Say, align: "start" | "middle"): TextNode {
    const font = o.font ?? "display";
    const t: TextNode = {
      id: this.idOf(key), name: key === "title" ? "Headline" : key[0].toUpperCase() + key.slice(1), parent: this.frame, x: r.x, y: r.y, w: r.w, h: 0, opacity: 1, type: "text", text, font, size,
      weight: o.weight ?? (font === "display" ? 800 : 500), color: o.color ?? this.ink(this.fill).paint, align, lineHeight: o.lh ?? (font === "display" ? 1.02 : 1.3), letterSpacing: font === "display" ? -0.02 : 0,
      role: font === "display" ? "headline" : "body", ...(o.sweep ? { sweep: true } : {}),
    };
    return { ...t, h: textHeight(t, textLines(this.kit, t).length) };
  }
  /** The largest type (up to o.max) at which the words fit the box, no word broken. */
  private fit(key: string, text: string, r: Rect, o: Say, align: "start" | "middle"): TextNode {
    for (let size = o.max; ; size *= 0.96) {
      const t = this.node(key, text, size, r, o, align), ls = textLines(this.kit, t);
      if (size < 8 || (t.h <= r.h && (!o.one || ls.length === t.text.split("\n").length) && ls.every((l) => measure(l, size, fontOf(this.kit, t.font), t.letterSpacing) <= r.w))) return t;
    }
  }
  /** Lines of text one under the other, sized to the area and placed at its top, middle or bottom. Empty lines are left out. */
  lines(area: Rect, list: Line[], v: "top" | "middle" | "bottom" = "middle", align: "start" | "middle" = "start") {
    const shown = list.filter((l) => l.text.trim()), n = shown.length;
    if (!n) return;
    const gap = this.u * 0.035, room = area.h - gap * (n - 1);
    const ts = shown.map((l) => this.fit(l.key, l.text, { ...area, h: room * (n === 1 ? 1 : l.share ?? 1 / n) }, l, align));
    // Space above the first capital and below the last baseline is not seen, so the block is placed by its letters.
    const total = ts.reduce((s, t) => s + t.h, 0) + gap * (n - 1);
    let y = v === "top" ? area.y : v === "bottom" ? area.y + area.h - total : area.y + (area.h - total) / 2;
    ts.forEach((t, i) => { this.puts.push({ node: { ...t, y }, motion: m(shown[i].enter ?? "rise", shown[i].at) }); y += t.h + gap; });
  }
  /** Whether words may carry the kit's color sweep on this ground: every color in it has to read. */
  sweeps(on: Paint) { return sweepPaints(this.kit).every((p) => contrast(paintHex(this.kit, p), paintHex(this.kit, on)) >= this.kit.rules.minTextContrast); }
}

const full = (s: Stage): Rect => ({ x: 0, y: 0, w: s.W, h: s.H });
/** The part of `r` inside the safe area, with some air. */
const inner = (s: Stage, r: Rect, pad = s.u * 0.06): Rect => {
  const x = Math.max(r.x + (r.x > 1 ? pad : 0), s.S.x), y = Math.max(r.y + (r.y > 1 ? pad : 0), s.S.y);
  return { x, y, w: Math.min(r.x + r.w - (r.x + r.w < s.W - 1 ? pad : 0), s.S.x + s.S.w) - x, h: Math.min(r.y + r.h - (r.y + r.h < s.H - 1 ? pad : 0), s.S.y + s.S.h) - y };
};
/** Two parts of the frame: side by side on a wide one, one over the other on a tall one. */
const split = (s: Stage, at: number): [Rect, Rect] => (s.wide
  ? [{ x: 0, y: 0, w: s.S.x + s.S.w * at, h: s.H }, { x: s.S.x + s.S.w * at, y: 0, w: s.W - s.S.x - s.S.w * at, h: s.H }]
  : [{ x: 0, y: 0, w: s.W, h: s.S.y + s.S.h * at }, { x: 0, y: s.S.y + s.S.h * at, w: s.W, h: s.H - s.S.y - s.S.h * at }]);

// ---- the templates -----------------------------------------------------------------------------------------------

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: "launch", name: "Launch", note: "Your logo in chrome, then the news", music: "pulse", poster: 0,
    fields: [
      { id: "open", label: "Opening line", max: 32, in: [0, "open"] }, { id: "title", label: "Headline", max: 48, in: [1, "title"] },
      { id: "line", label: "Supporting line", max: 110, in: [1, "line"] }, { id: "end", label: "Last words", max: 32, in: [2, "end"] },
    ],
    sample: (k) => ({ open: `New from ${brandOf(k)}`, title: `${brandOf(k)} is open to everyone`, line: "Come in and have a look around.", end: "Out now" }),
    scenes: [
      { name: "opening", transition: "cut", draw: (s) => {
        s.mat("look", full(s), "chrome", 24, m("zoom", 0), "turned");
        // A small lower third from the left edge, beside the mark and not over it.
        if (!s.t("open").trim()) return;
        const h = s.u * (s.wide ? 0.22 : 0.15), r = { x: 0, y: s.S.y + s.S.h - h, w: s.S.x + s.S.w * (s.wide ? 0.21 : 0.62), h };
        s.box("plate", r, "ground", m("draw", 0.6));
        s.lines(inner(s, r, s.u * 0.035), [{ key: "open", text: s.t("open"), max: s.u * 0.07, at: 1.1, enter: "type" }]);
      } },
      { name: "headline", transition: "slide", draw: (s) => {
        const [a, b] = s.wide ? split(s, 0.62) : split(s, 0.4).reverse();
        s.mat("look", b, "twist", 33, m("draw", 0.1));
        s.lines(inner(s, a), [{ key: "title", text: s.t("title"), max: s.u * 0.17, at: 0.5, enter: "type", share: 0.7 }, { key: "line", text: s.t("line"), max: s.u * 0.05, at: 1.7, font: "body", share: 0.3 }]);
      } },
      { name: "end card", transition: "slide", draw: (s) => {
        const [a, b] = split(s, s.wide ? 0.46 : s.tall ? 0.5 : 0.58), r = inner(s, b), side = Math.min(r.h * 0.3, s.u * 0.16);
        s.mat("look", a, "chrome", 5, m("zoom", 0));
        s.box("plate", b, "ground", m("draw", 0.2));
        s.logo("logo", { ...r, h: side }, 0.8, "start");
        s.lines({ ...r, y: r.y + side * 1.6, h: r.h - side * 1.6 }, [{ key: "end", text: s.t("end"), max: s.u * 0.2, at: 1.2, enter: "type" }], "bottom");
      } },
    ],
  },
  {
    id: "countdown", name: "Countdown", note: "Pick a date, it counts the days", music: "pulse", poster: 0,
    fields: [{ id: "title", label: "What is coming", max: 48, in: [1, "title"] }, { id: "date", label: "Date", max: 10, in: [2, "date"], date: true }, { id: "end", label: "Last words", max: 48, in: [2, "end"] }],
    sample: (_, now) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 12); return { title: "Mainnet opens", date: isoOf(d.toDateString()), end: "Save the date" }; },
    scenes: [
      { name: "days left", transition: "cut", draw: (s) => {
        const n = daysLeft(s.t("date"), s.now), p = Math.min(s.S.w, s.S.h) * (s.wide ? 0.9 : 0.86), r = { x: s.S.x + (s.S.w - p) / 2, y: s.S.y + (s.S.h - p) / 2, w: p, h: p };
        s.mat("look", full(s), "tiles", 47, m("zoom", 0));
        s.box("plate", r, "ground", m("scale", 0.15), { radius: p * 0.07 });
        s.lines({ x: r.x + p * 0.1, y: r.y + p * 0.08, w: p * 0.8, h: p * 0.84 }, [
          { key: "days", text: n ? String(n) : "Today", max: p * 0.62, at: 0.5, enter: "scale", one: true, share: 0.78 },
          { key: "label", text: n ? (n === 1 ? "day to go" : "days to go") : "", max: p * 0.1, at: 1, font: "body", weight: 600, one: true, share: 0.22 },
        ], "middle", "middle");
      } },
      { name: "what", transition: "slide", seconds: 3, draw: (s) => {
        s.fill = s.plate("accent", "extra", "text");
        const h = s.H * (s.tall ? 0.34 : 0.26), a = { x: 0, y: 0, w: s.W, h: s.H - h };
        s.mat("look", { x: 0, y: s.H - h, w: s.W, h }, "tiles", 12, m("rise", 0));
        s.lines(inner(s, a), [{ key: "title", text: s.t("title"), max: s.u * 0.26, at: 0.4, enter: "type" }], "top");
      } },
      { name: "the date", transition: "cut", draw: (s) => {
        const e = s.S.y * 0.62, side = s.u * 0.13, gap = s.u * 0.05;
        s.mat("top", { x: 0, y: 0, w: s.W, h: e }, "tiles", 12, m("zoom", 0));
        s.mat("bottom", { x: 0, y: s.H - e, w: s.W, h: e }, "tiles", 12, m("zoom", 0));
        s.logo("logo", { x: s.S.x, y: s.S.y + gap * 0.6, w: s.S.w, h: side }, 0.3);
        const y = s.S.y + gap * 1.6 + side;
        s.lines({ x: s.S.x, y, w: s.S.w, h: s.S.y + s.S.h - y }, [
          { key: "date", text: dateWords(s.t("date")).replace(", ", ",\n"), max: s.u * 0.2, at: 0.7, enter: "type", one: true, share: 0.76 }, { key: "end", text: s.t("end"), max: s.u * 0.055, at: 1.6, font: "body", share: 0.24 },
        ], "middle", "middle");
      } },
    ],
  },
  {
    id: "milestone", name: "Milestone", note: "One number, and where it comes from", music: "air", poster: 0,
    fields: [
      { id: "number", label: "Number", max: 16, in: [0, "number"] }, { id: "what", label: "Of what", max: 48, in: [0, "what"] },
      { id: "source", label: "Source", max: 80, in: [0, "source"] }, { id: "end", label: "Last words", max: 48, in: [1, "end"] },
    ],
    sample: () => ({ number: "10,000", what: "holders", source: "Source: say where this number comes from", end: "Thank you for being here" }),
    scenes: [
      { name: "the number", transition: "cut", draw: (s) => {
        const h = s.H * (s.tall ? 0.44 : 0.28), r = inner(s, { x: 0, y: h, w: s.W, h: s.H - h }, s.u * 0.03);
        s.mat("look", { x: 0, y: 0, w: s.W, h }, "silk", 47, m("zoom", 0));
        s.lines(r, [
          { key: "number", text: s.t("number"), max: s.u * 0.6, at: 0.5, enter: "type", one: true, share: 0.7, sweep: s.sweeps("ground") },
          { key: "what", text: s.t("what"), max: s.u * 0.09, at: 1.4, weight: 700, share: 0.18 },
          { key: "source", text: s.t("source"), max: s.u * 0.032, at: 1.9, enter: "fade", font: "mono", share: 0.12 },
        ], "bottom");
      } },
      { name: "thank you", transition: "fade", draw: (s) => {
        const w = s.wide ? s.S.w * 0.64 : s.S.w, h = s.S.h * (s.wide ? 0.78 : s.tall ? 0.5 : 0.7), r = { x: s.S.x + (s.S.w - w) / 2, y: s.S.y + (s.S.h - h) / 2, w, h }, side = Math.min(w, h) * 0.24, pad = Math.min(w, h) * 0.12;
        s.mat("look", full(s), "silk", 12, m("zoom", 0));
        s.box("plate", r, "ground", m("rise", 0.2));
        s.logo("logo", { x: r.x + pad, y: r.y + pad, w: w - 2 * pad, h: side }, 0.7);
        const y = r.y + pad + side * 1.5;
        s.lines({ x: r.x + pad, y, w: w - 2 * pad, h: r.y + h - pad - y }, [{ key: "end", text: s.t("end"), max: s.u * 0.125, at: 1.1 }], "middle", "middle");
      } },
    ],
  },
  {
    id: "partnership", name: "Partnership", note: "Two logos, side by side", music: "air", partner: true, poster: 0,
    fields: [{ id: "partner", label: "Partner's name", max: 22, in: [1, "title"] }, { id: "line", label: "What you do together", max: 110, in: [1, "line"] }, { id: "end", label: "Last words", max: 48, in: [2, "end"] }],
    sample: () => ({ partner: "Partner", line: "One release, made by both teams.", end: "Live today" }),
    scenes: [
      { name: "two logos", transition: "cut", draw: (s) => {
        // Two plates that meet in the middle, with the glass around them.
        const { x, y, w, h } = s.S, [a, b]: Rect[] = s.wide ? [{ x, y, w: w / 2, h }, { x: x + w / 2, y, w: w / 2, h }] : [{ x, y, w, h: h / 2 }, { x, y: y + h / 2, w, h: h / 2 }];
        const pad = s.u * 0.09, d = s.u * 0.12, sx = s.wide ? b.x : x + w / 2, sy = s.wide ? y + h / 2 : b.y, on = s.plate("accent", "extra", s.partnerPlate === "text" ? "ground" : "text");
        s.mat("look", full(s), "glass", 47, m("zoom", 0));
        s.box("plate", a, "ground", m("draw", 0.1));
        s.box("half", b, s.partnerPlate, m("draw", 0.3));
        // Each logo in the middle of its half, small enough that the × at the seam stays out of the kit logo's clear space.
        const middle = (r: Rect) => {
          const i = inner(s, r, pad), reach = (s.wide ? i.w / 2 + pad : i.h / 2 + pad) - d * 0.35, h = Math.min(i.h, s.u * 0.42, s.wide ? reach / (s.kit.logo.aspect / 2 + s.kit.rules.logoClearSpace) : reach / (0.5 + s.kit.rules.logoClearSpace));
          return { x: i.x, w: i.w, y: i.y + (i.h - h) / 2, h };
        };
        s.logo("logo", middle(a), 0.7);
        s.partner("partner", middle(b), 1);
        s.box("seam", { x: sx - d / 2, y: sy - d / 2, w: d, h: d }, on, m("scale", 1.4), { round: true });
        s.lines({ x: sx - d * 0.3, y: sy - d * 0.42, w: d * 0.6, h: d * 0.8 }, [{ key: "times", text: "×", max: d * 0.66, at: 1.5, enter: "scale", color: s.ink(on).paint }], "middle", "middle");
      } },
      { name: "together", transition: "slide", draw: (s) => {
        const r = s.wide ? { x: 0, y: s.H * 0.44, w: s.S.x + s.S.w * 0.8, h: s.H * 0.56 } : { x: 0, y: s.H * (s.tall ? 0.5 : 0.42), w: s.W, h: s.H * (s.tall ? 0.5 : 0.58) };
        s.mat("look", full(s), "orbit", 12, m("zoom", 0));
        s.box("plate", r, "ground", m("draw", 0.3));
        s.lines(inner(s, r), [
          { key: "title", text: s.t("partner").trim() ? `${s.brand} × ${s.t("partner")}` : s.brand, max: s.u * 0.15, at: 0.8, enter: "type", share: 0.64 },
          { key: "line", text: s.t("line"), max: s.u * 0.052, at: 1.7, font: "body", share: 0.36 },
        ]);
      } },
      { name: "end card", transition: "slide", draw: (s) => {
        s.fill = s.plate("accent", "extra", "ground");
        const h = s.H * (s.tall ? 0.36 : 0.34), y = s.H - h, mid = s.S.x + s.S.w / 2, pad = s.u * 0.05;
        const a = { x: 0, y, w: mid, h }, b = { x: mid, y, w: s.W - mid, h };
        s.box("left", a, "ground", m("rise", 0.1));
        s.box("right", b, s.partnerPlate, m("rise", 0.25));
        s.logo("logo", inner(s, a, pad), 0.7);
        s.partner("partner", inner(s, b, pad), 0.9);
        s.lines(inner(s, { x: 0, y: 0, w: s.W, h: y }), [{ key: "end", text: s.t("end"), max: s.u * 0.24, at: 0.6, enter: "type" }], "middle");
      } },
    ],
  },
  {
    id: "feature", name: "Feature drop", note: "New thing, what it does, try it", music: "pulse", poster: 1,
    fields: [
      { id: "open", label: "Opening line", max: 32, in: [0, "open"] }, { id: "title", label: "Feature", max: 48, in: [1, "title"] },
      { id: "line", label: "What it does", max: 110, in: [2, "line"] }, { id: "end", label: "Last words", max: 32, in: [3, "end"] },
    ],
    sample: (k) => ({ open: `New in ${brandOf(k)}`, title: "Scheduled posts", line: "Pick a time and the post goes out while you sleep.", end: "Try it today" }),
    scenes: [
      { name: "opening", transition: "cut", seconds: 3.5, draw: (s) => {
        const on = s.plate("accent", "extra", "text"), h = s.H * (s.tall ? 0.26 : 0.38), r = { x: 0, y: (s.H - h) / 2, w: s.W, h };
        s.mat("look", full(s), "pillars", 12, m("zoom", 0));
        s.box("plate", r, on, m("draw", 0.15));
        s.lines(inner(s, r, s.u * 0.04), [{ key: "open", text: s.t("open"), max: s.u * 0.22, at: 0.5, enter: "type", color: s.ink(on).paint }]);
      } },
      { name: "feature", transition: "pixel", seconds: 3, draw: (s) => {
        const h = s.H * (s.tall ? 0.46 : 0.4);
        s.mat("look", { x: 0, y: 0, w: s.W, h }, "pixels", 47, m("fade", 0));
        s.lines(inner(s, { x: 0, y: h, w: s.W, h: s.H - h }, s.u * 0.04), [{ key: "title", text: s.t("title"), max: s.u * 0.24, at: 0.4, enter: "type" }], "bottom");
      } },
      { name: "what it does", transition: "pixel", draw: (s) => {
        const [a, b] = s.wide ? split(s, 0.34) : split(s, 0.42);
        s.mat("look", a, "pillars", 47, m("draw", 0.1));
        s.lines(inner(s, b), [{ key: "line", text: s.t("line"), max: s.u * 0.098, at: 0.5, font: "body", weight: 600, lh: 1.16 }]);
      } },
      { name: "end card", transition: "pixel", draw: (s) => {
        const w = s.wide ? s.S.x + s.S.w * 0.62 : s.W, h = s.wide ? s.H : s.H * 0.5, r = { x: 0, y: s.H - h, w, h }, i = inner(s, r, s.u * 0.07), side = s.u * (s.wide || s.tall ? 0.13 : 0.08);
        s.fill = s.plate("accent", "extra", "text");
        s.mat("look", full(s), "pixels", 12, m("zoom", 0));
        s.box("plate", r, s.fill, m("draw", 0.1));
        s.box("chip", { x: i.x, y: i.y, w: side * 1.9 * Math.max(1, s.kit.logo.aspect), h: side * 1.9 }, "ground", m("scale", 0.5), { radius: side * 0.42 });
        s.logo("logo", { x: i.x + side * 0.45, y: i.y + side * 0.45, w: side * 1.9 * Math.max(1, s.kit.logo.aspect) - side * 0.9, h: side }, 0.8);
        s.lines({ ...i, y: i.y + side * 2.3, h: i.h - side * 2.3 }, [{ key: "end", text: s.t("end"), max: s.u * 0.17, at: 1, enter: "type" }], "bottom");
      } },
    ],
  },
];

export const videoTemplate = (id: string) => VIDEO_TEMPLATES.find((t) => t.id === id) ?? null;

// ---- building ----------------------------------------------------------------------------------------------------

type Built = { frames: FrameNode[]; nodes: Record<string, Node>; scenes: Scene[]; motion: Record<string, Motion> };

/** Every scene of a template in a format, its frames in a row from (0, 0). `tag` names the copy. Pure and repeatable. */
function build(kit: Kit, t: VideoTemplate, tag: string, v: Values, format: FormatId, now: Date): Built {
  const f = formatById(format)!, out: Built = { frames: [], nodes: {}, scenes: [], motion: {} };
  t.scenes.forEach((sc, i) => {
    const id = `vt-${t.id}-${tag}-${i}`;
    const frame: FrameNode = { id, name: `${t.name}: ${sc.name}`, parent: null, x: i * (f.width + 120), y: 0, w: f.width, h: f.height, opacity: 1, type: "frame", format, fill: "ground", scene: null, seed: 1, radius: 0, layout: null, children: [] };
    const s = new Stage(kit, v, now, frame, (key) => `${id}-${key}`);
    sc.draw(s);
    frame.fill = s.fill;
    frame.children = s.puts.map((p) => p.node.id);
    out.frames.push(frame);
    out.nodes[id] = frame;
    for (const p of s.puts) { out.nodes[p.node.id] = p.node; out.motion[p.node.id] = p.motion; }
    out.scenes.push({ frame: id, seconds: sc.seconds ?? null, transition: sc.transition });
  });
  return out;
}

/** The words a template starts with: its samples, with the Write panel's sentence where it fits. Figures stay as typed. */
export function startValues(t: VideoTemplate, kit: Kit, sentence: string, now: Date): Values {
  const text = t.sample(kit, now), room = (id: string) => t.fields.find((f) => f.id === id)?.max ?? 0;
  const put = (id: string, s: string | null | undefined) => { if (s && s.length <= room(id)) text[id] = s; };
  let p: ReturnType<typeof parseAnnouncement> | null = null;
  try { p = parseAnnouncement(sentence); } catch { /* nothing written yet: the samples */ }
  if (p && t.id === "milestone") {
    // "10,000 holders: thank you": the figure, then the words after it.
    const fig = p.figures[0], after = fig ? p.headline.slice(p.headline.indexOf(fig) + fig.length).trim() : "";
    if (fig && p.headline.includes(fig)) { put("number", fig); put("what", after || p.headline); put("end", p.support); }
  } else if (p && t.id === "partnership") put("line", [p.headline, p.support].filter(Boolean).join(/[.!?]$/.test(p.headline) ? " " : ": "));
  else if (p) { put("title", p.headline); put("line", p.support); if (t.id === "countdown") put("end", p.support); }
  return { text, partner: null };
}

/** Puts a template on the canvas, to the right of what is there, as the design's video. The frames are checked, and fixed if this kit needs it. */
export function addVideoTemplate(d: Doc, kit: Kit, id: VideoTemplateId, v: Values, now: Date, tag = Math.random().toString(36).slice(2, 8).padEnd(6, "0")): { doc: Doc; frames: string[] } {
  const t = videoTemplate(id)!, b = build(kit, t, tag, v, "post-16x9", now), at = nextSpot(d);
  const nodes = { ...d.nodes, ...b.nodes };
  for (const f of b.frames) nodes[f.id] = { ...f, x: f.x + at.x, y: at.y };
  const old = d.video ?? emptyPlan(), video: VideoPlan = { ...old, scenes: b.scenes, motion: { ...old.motion, ...b.motion }, music: t.music, voice: null };
  let doc = normalize({ ...d, nodes, roots: [...d.roots, ...b.frames.map((f) => f.id)], video }, kit);
  for (const f of b.frames) if (!checkFrame(doc, kit, f.id).pass) doc = autoFixFrame(doc, kit, f.id);
  return { doc, frames: b.frames.map((f) => f.id) };
}

/** A template alone in a document of its own: the moving thumbnails. */
export const templateDoc = (kit: Kit, id: VideoTemplateId, v: Values, now: Date) => addVideoTemplate(emptyDoc(), kit, id, v, now, "thumb0").doc;

// ---- the words of a template already on the canvas ---------------------------------------------------------------

/** Which template (and which scene of it) a frame is, from its id. */
export function templateOf(frame: string | null | undefined): { t: VideoTemplate; tag: string; scene: number } | null {
  const x = /^vt-([a-z]+)-([a-z0-9]{6})-(\d)$/.exec(frame ?? ""), t = x && videoTemplate(x[1]);
  return t && +x[3] < t.scenes.length ? { t, tag: x[2], scene: +x[3] } : null;
}

/** The words a template on the canvas says now, read from its layers. */
export function valuesOf(d: Doc, kit: Kit, frame: string): Values | null {
  const x = templateOf(frame);
  if (!x) return null;
  const at = (scene: number, key: string) => d.nodes[`vt-${x.t.id}-${x.tag}-${scene}-${key}`];
  const text: Record<string, string> = {};
  for (const f of x.t.fields) {
    const n = at(...f.in), said = n?.type === "text" && !n.hidden ? n.text : "";
    const times = said.lastIndexOf(" × ");
    text[f.id] = f.date ? isoOf(said) : f.id === "partner" ? (times >= 0 ? said.slice(times + 3) : said === brandOf(kit) ? "" : said) : said;
  }
  const logo = at(0, "partner"), half = at(0, "half");
  return { text, partner: logo?.type === "image" ? { src: logo.src, aspect: logo.w / logo.h, on: half?.type === "rect" ? half.fill : "text" } : null };
}

/** A countdown whose number is not today's: it was made, or last filled in, on another day. */
export function countIsOld(d: Doc, kit: Kit, frame: string, now: Date): boolean {
  const x = templateOf(frame), v = x?.t.id === "countdown" ? valuesOf(d, kit, frame) : null, n = d.nodes[`vt-countdown-${x?.tag}-0-days`], left = v && daysLeft(v.text.date, now);
  return n?.type === "text" && left !== null && n.text !== (left ? String(left) : "Today");
}

const same = (a: unknown, b: unknown) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 0.6);

/**
 * New words for a template on the canvas. The template is laid out with the old words and with the new ones, and only
 * what differs between the two is changed, so a layer someone moved, recolored or deleted by hand stays that way.
 */
export function fillTemplate(d: Doc, kit: Kit, frame: string, next: Values, now: Date): Doc {
  const x = templateOf(frame), old = valuesOf(d, kit, frame);
  if (!x || !old) return d;
  const format = (d.nodes[frame] as FrameNode).format ?? "post-16x9";
  const was = build(kit, x.t, x.tag, old, format, now), will = build(kit, x.t, x.tag, next, format, now);
  const nodes = { ...d.nodes }, gone: string[] = [], motion: Record<string, Motion> = {};
  for (const f of will.frames) {
    const here = nodes[f.id];
    if (here?.type !== "frame") continue;
    const before = was.nodes[f.id] as FrameNode, kids = here.children.slice();
    gone.push(...before.children.filter((c) => !will.nodes[c] && nodes[c]));
    f.children.forEach((c, i) => {
      const a = was.nodes[c] as Node | undefined, b = will.nodes[c], cur = nodes[c];
      if (cur && cur.type === b.type) {
        const patch: Record<string, unknown> = {};
        // The count follows the calendar: filling a countdown again on another day counts again.
        if (b.type === "text" && cur.type === "text" && (c.endsWith("-days") || (c.endsWith("-label") && /^days? to go$/.test(cur.text)))) patch.text = b.text;
        for (const [k, v] of Object.entries(b)) {
          const av = (a as Record<string, unknown> | undefined)?.[k];
          // Words always follow the form; the rest only where nobody changed it.
          if (!same(v, av) && (k === "text" || same((cur as unknown as Record<string, unknown>)[k], av))) patch[k] = v;
        }
        nodes[c] = { ...cur, ...patch, ...(patch.text !== undefined && cur.hidden ? { hidden: false } : {}) } as Node;
      } else if (!a || cur) {
        // A layer these words bring in (a line that was empty, the partner's logo in place of their name).
        nodes[c] = b;
        motion[c] = will.motion[c];
        if (!cur) { const under = f.children.slice(0, i).reverse().find((p) => kids.includes(p)); kids.splice(under ? kids.indexOf(under) + 1 : 0, 0, c); }
      }
    });
    nodes[f.id] = { ...here, children: kids };
  }
  const doc = { ...d, nodes, ...(d.video ? { video: { ...d.video, motion: { ...d.video.motion, ...motion } } } : {}) };
  return gone.length ? deleteNodes(doc, kit, gone) : normalize(doc, kit);
}

// ---- every size --------------------------------------------------------------------------------------------------

const LOOKS = ["text", "color", "fill", "font", "weight", "look", "seed", "angle", "opacity", "hidden", "sweep", "src"] as const;

/**
 * A template's scene laid out for another format, as the template itself would be, under new ids. Words, colors and
 * materials changed by hand come along. Null when the frame is not a template scene, or when a layer in it was moved,
 * added or deleted: then the general reflow of sizes.ts takes over, which works from where things are.
 */
export function videoCopy(d: Doc, kit: Kit, frame: string, format: FormatId, now = new Date()): { frame: FrameNode; nodes: Record<string, Node>; ids: Record<string, string> } | null {
  const x = templateOf(frame), src = d.nodes[frame], v = x && valuesOf(d, kit, frame);
  if (!x || !v || src?.type !== "frame" || !src.format) return null;
  const was = build(kit, x.t, x.tag, v, src.format, now), will = build(kit, x.t, x.tag, v, format, now);
  const old = was.nodes[frame] as FrameNode;
  const near = (a: number, b: number, size: number) => Math.abs(a - b) <= size * 0.02;
  if (old.children.join() !== src.children.join()) return null;
  for (const c of src.children) {
    const a = was.nodes[c], b = d.nodes[c];
    if (!near(a.x, b.x, src.w) || !near(a.y, b.y, src.h) || !near(a.w, b.w, src.w)) return null;
  }
  const made = will.nodes[frame] as FrameNode, id = newNodeId(), ids: Record<string, string> = {}, nodes: Record<string, Node> = {};
  const children = made.children.map((c) => {
    const n = newNodeId(), cur = d.nodes[c] as unknown as Record<string, unknown>, a = was.nodes[c] as unknown as Record<string, unknown>, b = { ...will.nodes[c], id: n, parent: id } as unknown as Record<string, unknown>;
    for (const k of LOOKS) if (cur[k] !== undefined && cur[k] !== a[k]) b[k] = cur[k];
    nodes[n] = b as unknown as Node;
    ids[n] = c;
    return n;
  });
  return { frame: { ...made, id, fill: src.fill, children }, nodes, ids };
}
