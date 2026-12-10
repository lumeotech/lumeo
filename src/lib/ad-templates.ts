import type { FormatId } from "./formats.ts";
import type { BgStyle } from "./layout.ts";
import type { AutoLayout, Fade, FontRole, FrameNode, Node, Paint, Stroke, TextNode, Weight } from "./design/model.ts";
import { PHOTO_SLOT, SLOT_NAME, type MyTemplate, type Room, type SlotRole } from "./my-templates.ts";

/**
 * Lumeo's ad templates (update 37): the light ad look of Lumeo's own videos and stills (a spaced mono kicker with the
 * logo, a huge headline whose last words take the kit's color sweep, a lifted app window with a mini version of the
 * post inside, a floating card, a dark link pill) as Design templates in any kit's roles. They are templates like a
 * team's own (src/lib/my-templates.ts), so Design, Studio and the account treat them the same way, and they are the
 * reference a team's own post is shown next to. Text stacks use auto layout, so a longer headline pushes the lines
 * under it down instead of running into them. Fixed words only ever say the kit's name ({brand}); everything else
 * comes from the sentence.
 */

type Fx = { rotate?: number; shadow?: number; stroke?: Stroke; opacity?: number; name?: string };
type Box = { x: number; y: number; w: number; h: number };

/** Builds one template's node tree in paint order. */
class Build {
  nodes: Record<string, Node> = {};
  children: string[] = [];
  room: Record<string, Room> = {};
  private k = 0;

  private add(parent: string | null, n: Record<string, unknown>): string {
    const id = `a${this.k++}`;
    this.nodes[id] = { ...n, id, parent } as unknown as Node;
    if (parent) (this.nodes[parent] as FrameNode).children.push(id);
    else this.children.push(id);
    return id;
  }

  private fx(o: Fx) {
    return { opacity: o.opacity ?? 1, ...(o.rotate ? { rotate: o.rotate } : {}), ...(o.shadow ? { shadow: o.shadow } : {}), ...(o.stroke ? { stroke: o.stroke } : {}) };
  }

  /** A card (a frame with a fill), or with `layout` a stack that places its children. */
  frame(parent: string | null, o: Box & Fx & { fill?: Paint | null; radius?: number; layout?: Partial<AutoLayout> }) {
    const layout = o.layout ? { dir: "column", gap: 0, pad: 0, align: "start", hug: true, ...o.layout } as AutoLayout : null;
    return this.add(parent, {
      type: "frame", name: o.name ?? (layout ? "Stack" : "Card"), x: o.x, y: o.y, w: o.w, h: o.h, ...this.fx(o), format: null, fill: o.fill ?? null, scene: null, seed: 1,
      radius: o.radius ?? 0, layout, children: [],
    });
  }

  shape(parent: string | null, type: "rect" | "ellipse", o: Box & Fx & { fill: Paint; radius?: number; fade?: Fade; sweep?: boolean }) {
    return this.add(parent, { type, name: o.name ?? (type === "rect" ? "Rectangle" : "Ellipse"), x: o.x, y: o.y, w: o.w, h: o.h, ...this.fx(o), fill: o.fill, radius: o.radius ?? 0, ...(o.fade ? { fade: o.fade } : {}), ...(o.sweep ? { sweep: true } : {}) });
  }

  /** A soft glow in a kit color (a radial fade). */
  glow(parent: string | null, o: Box & { fill: Paint; strength?: number }) {
    const a = o.strength ?? 0.5;
    return this.shape(parent, "ellipse", { ...o, name: "Glow", fade: { dir: "r", stops: [[0, a], [0.45, a * 0.4], [0.8, a * 0.08], [1, 0]] } });
  }

  logo(parent: string | null, x: number, y: number, w: number) {
    return this.add(parent, { type: "logo", name: "Logo", x, y, w, h: w, opacity: 1 });
  }

  text(parent: string | null, o: { x?: number; y?: number; w?: number; text: string; size: number; font?: FontRole; weight?: Weight; color?: Paint; align?: "start" | "middle"; lh?: number; ls?: number; sweep?: boolean; slot?: Exclude<SlotRole, "fixed">; room?: Room; role?: "headline" | "body" } & Fx) {
    const font = o.font ?? "display";
    const id = this.add(parent, {
      type: "text", name: o.slot ? SLOT_NAME[o.slot] : o.name ?? "Text", x: o.x ?? 0, y: o.y ?? 0, w: o.w ?? o.size * 4, h: o.size * 1.2, ...this.fx(o), text: o.text, font,
      size: o.size, weight: o.weight ?? (font === "display" ? 800 : font === "mono" ? 500 : 400), color: o.color ?? "text", align: o.align ?? "start",
      lineHeight: o.lh ?? (font === "display" ? 1 : 1.35), letterSpacing: o.ls ?? (font === "display" ? -0.03 : font === "mono" ? 0.04 : 0),
      role: o.role ?? (font === "display" ? "headline" : "body"), ...(o.w ? {} : { autoWidth: true }), ...(o.sweep ? { sweep: true } : {}),
    });
    if (o.room) this.room[id] = o.room;
    return id;
  }

  /** The logo with the kit's name beside it, spaced in mono: the kicker over a headline. */
  kicker(parent: string | null, x: number, y: number, logo: number, size: number, gap: number) {
    const row = this.frame(parent, { x, y, w: 10, h: 10, name: "Kicker", layout: { dir: "row", gap, align: "center" } });
    this.logo(row, 0, 0, logo);
    this.text(row, { text: "{BRAND}", size, font: "mono", ls: 0.28, weight: 500 });
    return row;
  }

  /** The dark link pill (only drawn when the sentence has a link). */
  pill(parent: string | null, size: number) {
    const p = this.frame(parent, { x: 0, y: 0, w: 10, h: 10, name: "Link pill", fill: "text", radius: size * 0.55, layout: { dir: "row", pad: size * 0.55 } });
    this.text(p, { text: "your.link", size, font: "mono", color: "ground", slot: "link" });
    return p;
  }

  /** Skeleton rows: a dot and a bar each, as an app's list (no words, so nothing is claimed). */
  rows(parent: string, x: number, y: number, w: number, n: number, step: number, opts: { highlight?: number; tile?: boolean } = {}) {
    const lens = [0.62, 0.48, 0.7, 0.4, 0.56, 0.66];
    for (let i = 0; i < n; i++) {
      const ry = y + i * step;
      if (opts.tile) this.shape(parent, "rect", { x, y: ry, w, h: step * 0.78, fill: "text", opacity: 0.05, radius: 12, name: "Row" });
      if (opts.highlight === i) this.shape(parent, "rect", { x, y: ry, w, h: step * 0.78, fill: "accent", opacity: 0.12, radius: 12, name: "Row" });
      const d = step * 0.26;
      this.shape(parent, "ellipse", { x: x + 16, y: ry + step * 0.39 - d / 2, w: d, h: d, fill: "accent", sweep: true, name: "Dot" });
      this.shape(parent, "rect", { x: x + 16 + d + 14, y: ry + step * 0.39 - 5, w: (w - d - 46) * lens[i % lens.length], h: 10, fill: "text", opacity: 0.22, radius: 5, name: "Bar" });
    }
  }

  /** An app window: title bar with the logo and the kit's name, window dots, a divider. Returns the card. */
  window(parent: string | null, box: Box, o: { rotate?: number; shadow?: number } = {}) {
    const win = this.frame(parent, { ...box, name: "Window", fill: "ground", radius: 26, rotate: o.rotate, shadow: o.shadow ?? 0.85, stroke: { paint: "text", width: 2, opacity: 0.1 } });
    this.logo(win, 26, 22, 28);
    this.text(win, { x: 70, y: 24, text: "{brand}", size: 22, font: "body", weight: 600 });
    for (let i = 0; i < 3; i++) this.shape(win, "ellipse", { x: box.w - 92 + i * 22, y: 30, w: 12, h: 12, fill: "text", opacity: 0.2, name: "Window dot" });
    this.shape(win, "rect", { x: 0, y: 72, w: box.w, h: 2, fill: "text", opacity: 0.08, name: "Divider" });
    return win;
  }

  /** A mini version of the post inside a window: the headline and its end on a dark panel with a glow. */
  miniPost(parent: string, box: Box, size: number, at: "top" | "bottom" = "bottom") {
    const panel = this.frame(parent, { ...box, name: "Mini post", fill: "text", radius: 18 });
    // The glow stays inside the panel: a layer that reaches over text counts as covering it.
    this.glow(panel, { x: box.w * 0.3, y: 0, w: box.w * 0.7, h: box.h * 0.75, fill: "accent", strength: 0.7 });
    this.logo(panel, 24, 24, 26);
    const stack = this.frame(panel, { x: 24, y: at === "top" ? 24 + 26 + 13 + 18 : box.h - size * 2.7 - 24, w: 10, h: 10, name: "Mini headline", layout: { dir: "column" } });
    this.text(stack, { w: box.w - 48, text: "Your headline", size, color: "ground", slot: "headline", room: { w: box.w - 48, h: size * 1.25 } });
    this.text(stack, { w: box.w - 48, text: "here.", size, color: "accent", slot: "headlineEnd", room: { w: box.w - 48, h: size * 1.25 } });
    return panel;
  }

  done(id: string, name: string, format: FormatId, fill: Paint | null, scene: BgStyle | null = null): MyTemplate {
    return { v: 2, id, name, format, fill, scene, nodes: this.nodes, children: this.children, room: this.room, created: 0, source: "lumeo" };
  }
}

const outline = (paint: Paint, opacity: number, width = 2): Stroke => ({ paint, width, opacity });

/** Launch window: kicker, headline with a swept end, supporting line and link on the left; the app window on the right. */
function launchWindow(): MyTemplate {
  const b = new Build();
  b.glow(null, { x: 700, y: 240, w: 1100, h: 900, fill: "accent", strength: 0.32 });
  const win = b.window(null, { x: 880, y: 170, w: 630, h: 430 }, { rotate: -2 });
  b.miniPost(win, { x: 24, y: 94, w: 372, h: 312 }, 34);
  b.rows(win, 416, 94, 190, 5, 62, { tile: true });
  const float = b.frame(null, { x: 1236, y: 548, w: 290, h: 214, name: "Floating card", fill: "ground", radius: 20, rotate: 2.5, shadow: 1, stroke: outline("text", 0.1) });
  b.shape(float, "rect", { x: 22, y: 24, w: 86, h: 10, fill: "text", opacity: 0.25, radius: 5, name: "Bar" });
  b.rows(float, 10, 52, 270, 3, 52, { highlight: 0 });
  const stack = b.frame(null, { x: 96, y: 150, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 28 } });
  b.kicker(stack, 0, 0, 30, 20, 18);
  const head = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Headline", layout: { dir: "column" } });
  b.text(head, { w: 740, text: "Your news,", size: 104, lh: 0.98, slot: "headline", room: { w: 740, h: 320 } });
  b.text(head, { w: 740, text: "here.", size: 104, lh: 0.98, sweep: true, color: "accent", slot: "headlineEnd", room: { w: 740, h: 130 } });
  b.text(stack, { w: 620, text: "One line that says what changed and why it matters.", size: 30, font: "body", slot: "body", room: { w: 620, h: 130 } });
  b.pill(stack, 24);
  return b.done("ad_launch_window", "Launch window", "post-16x9", "ground");
}

/** Hero below: tag chip and a two-line headline on top, a large tilted window running off the bottom, the call to action left. */
function heroBelow(): MyTemplate {
  const b = new Build();
  b.glow(null, { x: 820, y: 420, w: 1000, h: 800, fill: "accent", strength: 0.4 });
  const win = b.window(null, { x: 600, y: 470, w: 980, h: 560 }, { rotate: -2.5, shadow: 0.9 });
  b.miniPost(win, { x: 26, y: 96, w: 560, h: 300 }, 44, "top");
  b.rows(win, 610, 96, 340, 4, 64, { tile: true, highlight: 1 });
  const chip = b.frame(null, { x: 96, y: 76, w: 10, h: 10, name: "Tag chip", fill: "ground", radius: 12, stroke: outline("accent", 0.55), layout: { dir: "row", pad: 12, gap: 16, align: "center" } });
  b.logo(chip, 0, 0, 26);
  b.text(chip, { text: "{BRAND}", size: 22, font: "mono", ls: 0.12 });
  const head = b.frame(null, { x: 96, y: 150, w: 10, h: 10, name: "Headline", layout: { dir: "column" } });
  b.text(head, { w: 1300, text: "Your news,", size: 118, lh: 0.96, slot: "headline", room: { w: 1300, h: 150 } });
  b.text(head, { w: 1300, text: "here.", size: 118, lh: 0.96, sweep: true, color: "accent", slot: "headlineEnd", room: { w: 1300, h: 150 } });
  const cta = b.frame(null, { x: 96, y: 610, w: 10, h: 10, name: "Call to action", layout: { dir: "column", gap: 20 } });
  b.text(cta, { w: 440, text: "One line that says what changed.", size: 30, font: "body", weight: 600, slot: "body", room: { w: 440, h: 120 } });
  b.pill(cta, 24);
  return b.done("ad_hero_below", "Hero below", "post-16x9", "ground");
}

/** Big number: a huge figure in the sweep with its headline, and a receipt-like card beside it. */
function bigNumber(): MyTemplate {
  const b = new Build();
  b.glow(null, { x: -200, y: 300, w: 1200, h: 900, fill: "accent", strength: 0.3 });
  const card = b.frame(null, { x: 1010, y: 130, w: 470, h: 620, name: "Receipt card", fill: "ground", radius: 24, rotate: 2, shadow: 0.85, stroke: outline("text", 0.1) });
  b.logo(card, 30, 30, 30);
  b.text(card, { x: 76, y: 32, text: "{brand}", size: 22, font: "body", weight: 600 });
  b.shape(card, "rect", { x: 0, y: 88, w: 470, h: 2, fill: "text", opacity: 0.08, name: "Divider" });
  b.rows(card, 20, 112, 430, 6, 66, { tile: true, highlight: 2 });
  b.shape(card, "rect", { x: 30, y: 548, w: 410, h: 12, fill: "text", opacity: 0.08, radius: 6, name: "Track" });
  b.shape(card, "rect", { x: 30, y: 548, w: 300, h: 12, fill: "accent", sweep: true, radius: 6, name: "Progress" });
  const stack = b.frame(null, { x: 96, y: 120, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 26 } });
  b.kicker(stack, 0, 0, 30, 20, 18);
  b.text(stack, { w: 840, text: "+58%", size: 230, lh: 0.9, ls: -0.05, sweep: true, color: "accent", slot: "figure", room: { w: 840, h: 260 } });
  b.text(stack, { w: 780, text: "Your headline", size: 58, lh: 1.02, slot: "headline", room: { w: 780, h: 140 } });
  b.text(stack, { w: 680, text: "One line on where the number comes from.", size: 28, font: "body", slot: "body", room: { w: 680, h: 80 } });
  b.pill(stack, 22);
  return b.done("ad_big_number", "Big number", "post-16x9", "ground");
}

/** Centered: chip, centered headline with a swept end and the supporting line, a wide window rising from the bottom. */
function centered(): MyTemplate {
  const b = new Build();
  b.glow(null, { x: 300, y: 380, w: 1000, h: 760, fill: "accent", strength: 0.38 });
  const win = b.window(null, { x: 230, y: 556, w: 1140, h: 520 }, { shadow: 0.9 });
  b.miniPost(win, { x: 26, y: 96, w: 520, h: 290 }, 40);
  b.rows(win, 572, 96, 540, 4, 66, { tile: true, highlight: 0 });
  const stack = b.frame(null, { x: 96, y: 84, w: 1408, h: 450, name: "Words", layout: { dir: "column", gap: 22, align: "center", hug: false } });
  const chip = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Tag chip", fill: "ground", radius: 12, stroke: outline("accent", 0.55), layout: { dir: "row", pad: 12, gap: 16, align: "center" } });
  b.logo(chip, 0, 0, 26);
  b.text(chip, { text: "{BRAND}", size: 22, font: "mono", ls: 0.12 });
  b.text(stack, { w: 1300, text: "Your news,", size: 96, lh: 0.98, align: "middle", slot: "headline", room: { w: 1300, h: 115 } });
  b.text(stack, { w: 1300, text: "here.", size: 96, lh: 0.98, align: "middle", sweep: true, color: "accent", slot: "headlineEnd", room: { w: 1300, h: 115 } });
  b.text(stack, { w: 900, text: "One line that says what changed and why it matters.", size: 28, font: "body", align: "middle", slot: "body", room: { w: 900, h: 80 } });
  return b.done("ad_centered", "Centered", "post-16x9", "ground");
}

/** Dark screenshot: the kit's text color as the ground, words left, a tilted photo slot for a real screenshot right. */
function darkShot(): MyTemplate {
  const b = new Build();
  b.glow(null, { x: 760, y: -160, w: 1100, h: 900, fill: "accent", strength: 0.45 });
  b.shape(null, "rect", { x: 850, y: 150, w: 690, h: 560, fill: "ground", opacity: 0.06, radius: 26, rotate: -3, stroke: outline("ground", 0.16), shadow: 0.6, name: PHOTO_SLOT });
  const chip = b.frame(null, { x: 1180, y: 640, w: 10, h: 10, name: "Floating chip", fill: "ground", radius: 16, rotate: 3, shadow: 1, layout: { dir: "row", pad: 16, gap: 16, align: "center" } });
  b.shape(chip, "ellipse", { x: 0, y: 0, w: 20, h: 20, fill: "accent", sweep: true, name: "Dot" });
  b.text(chip, { text: "{brand}", size: 24, font: "body", weight: 600 });
  const stack = b.frame(null, { x: 96, y: 150, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 28 } });
  const k = b.kicker(stack, 0, 0, 30, 20, 18);
  (b.nodes[(b.nodes[k] as FrameNode).children[1]] as TextNode).color = "ground";
  const head = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Headline", layout: { dir: "column" } });
  b.text(head, { w: 700, text: "Your news,", size: 100, lh: 0.98, color: "ground", slot: "headline", room: { w: 700, h: 310 } });
  b.text(head, { w: 700, text: "here.", size: 100, lh: 0.98, sweep: true, color: "accent", slot: "headlineEnd", room: { w: 700, h: 125 } });
  b.text(stack, { w: 600, text: "One line that says what changed and why it matters.", size: 30, font: "body", color: "ground", slot: "body", room: { w: 600, h: 130 } });
  const pill = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Link pill", fill: "ground", radius: 13, layout: { dir: "row", pad: 13 } });
  b.text(pill, { text: "your.link", size: 24, font: "mono", slot: "link" });
  return b.done("ad_dark_shot", "Dark screenshot", "post-16x9", "text");
}

/** The ad templates, in the order Design and Studio show them. */
export const AD_TEMPLATES: MyTemplate[] = [launchWindow(), heroBelow(), bigNumber(), centered(), darkShot()];
export const adTemplateById = (id: string) => AD_TEMPLATES.find((t) => t.id === id) ?? null;
