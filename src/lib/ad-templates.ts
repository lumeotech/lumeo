import type { FormatId } from "./formats.ts";
import type { BgStyle } from "./layout.ts";
import type { AutoLayout, FontRole, FrameNode, Node, Paint, Stroke, Weight } from "./design/model.ts";
import { PHOTO_SLOT, SLOT_NAME, type MyTemplate, type Room, type SlotRole } from "./my-templates.ts";

/**
 * Lumeo's ad templates (update 37), set like print: a masthead with the logo and the kit's name over a rule, big type
 * on an asymmetric grid, hairline rules between parts, and the accent as solid blocks and bars (no glows, no gradients,
 * no fake app screens). The accent block is the photo slot: empty it reads as a color field, and a team's own picture
 * (a screenshot, a product shot) takes its place in Design. They are templates like a team's own
 * (src/lib/my-templates.ts), so Design, Studio and the account treat them the same way. Text stacks use auto layout,
 * so a longer headline pushes what is under it down. Fixed words only ever say the kit's name ({brand}); everything
 * else comes from the sentence.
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

  rect(parent: string | null, o: Box & Fx & { fill: Paint; radius?: number }) {
    return this.add(parent, { type: "rect", name: o.name ?? "Rectangle", x: o.x, y: o.y, w: o.w, h: o.h, ...this.fx(o), fill: o.fill, radius: o.radius ?? 0 });
  }

  /** A rule across the grid, as in print. */
  rule(parent: string | null, x: number, y: number, w: number, o: { h?: number; fill?: Paint; opacity?: number } = {}) {
    return this.rect(parent, { x, y, w, h: o.h ?? 2, fill: o.fill ?? "text", opacity: o.opacity ?? 1, name: "Rule" });
  }

  /** The accent block that is also the photo slot: a color field until a picture takes its place. */
  photo(parent: string | null, box: Box, o: Fx & { fill?: Paint; radius?: number } = {}) {
    return this.rect(parent, { ...box, ...o, fill: o.fill ?? "accent", name: PHOTO_SLOT });
  }

  logo(parent: string | null, x: number, y: number, w: number) {
    return this.add(parent, { type: "logo", name: "Logo", x, y, w, h: w, opacity: 1 });
  }

  text(parent: string | null, o: { x?: number; y?: number; w?: number; text: string; size: number; font?: FontRole; weight?: Weight; color?: Paint; align?: "start" | "middle"; lh?: number; ls?: number; slot?: Exclude<SlotRole, "fixed">; room?: Room; role?: "headline" | "body" } & Fx) {
    const font = o.font ?? "display";
    const id = this.add(parent, {
      type: "text", name: o.slot ? SLOT_NAME[o.slot] : o.name ?? "Text", x: o.x ?? 0, y: o.y ?? 0, w: o.w ?? o.size * 4, h: o.size * 1.2, ...this.fx(o), text: o.text, font,
      size: o.size, weight: o.weight ?? (font === "display" ? 800 : font === "mono" ? 500 : 400), color: o.color ?? "text", align: o.align ?? "start",
      lineHeight: o.lh ?? (font === "display" ? 1 : 1.35), letterSpacing: o.ls ?? (font === "display" ? -0.03 : 0),
      role: o.role ?? (font === "display" ? "headline" : "body"), ...(o.w ? {} : { autoWidth: true }),
    });
    if (o.room) this.room[id] = o.room;
    return id;
  }

  /** The masthead: the logo and the kit's name, in the body face (a row, so a wide logo pushes the name along). */
  masthead(parent: string | null, x: number, y: number, o: { logo?: number; size?: number; color?: Paint } = {}) {
    const row = this.frame(parent, { x, y, w: 10, h: 10, name: "Masthead", layout: { dir: "row", gap: Math.round((o.logo ?? 34) * 0.62), align: "center" } });
    this.logo(row, 0, 0, o.logo ?? 34);
    this.text(row, { text: "{brand}", size: o.size ?? 26, font: "body", weight: 600, color: o.color });
    return row;
  }

  /** The link: a short accent bar and the address in mono. Left out with its bar when the sentence has no link. */
  link(parent: string | null, x: number, y: number, o: { size?: number; color?: Paint } = {}) {
    const row = this.frame(parent, { x, y, w: 10, h: 10, name: "Link", layout: { dir: "row", gap: 14, align: "center" } });
    this.rect(row, { x: 0, y: 0, w: 32, h: 5, fill: "accent", name: "Bar" });
    this.text(row, { text: "your.link", size: o.size ?? 24, font: "mono", color: o.color, slot: "link" });
    return row;
  }

  done(id: string, name: string, format: FormatId, fill: Paint | null, scene: BgStyle | null = null): MyTemplate {
    return { v: 2, id, name, format, fill, scene, nodes: this.nodes, children: this.children, room: this.room, created: 0, source: "lumeo" };
  }
}

/** Front page: masthead over a rule, a big headline and its supporting line on the left, a narrow accent column (photo slot) on the right, the link under a second rule. */
function frontPage(): MyTemplate {
  const b = new Build();
  b.masthead(null, 96, 70);
  b.rule(null, 96, 136, 1408, { h: 3 });
  const stack = b.frame(null, { x: 96, y: 176, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 36 } });
  b.text(stack, { w: 1010, text: "Your news, in one line", size: 150, lh: 0.92, ls: -0.05, slot: "headline", room: { w: 1010, h: 420 } });
  b.text(stack, { w: 720, text: "One line that says what changed and why it matters.", size: 30, font: "body", slot: "body", room: { w: 720, h: 90 } });
  b.photo(null, { x: 1180, y: 180, w: 324, h: 470 });
  b.rule(null, 96, 760, 1408, { opacity: 0.3 });
  b.link(null, 1180, 790);
  return b.done("ad_front_page", "Front page", "post-16x9", "ground");
}

/** Color field: the words on the left, the right half a full-bleed accent field (photo slot). */
function colorField(): MyTemplate {
  const b = new Build();
  b.photo(null, { x: 860, y: 0, w: 740, h: 900 });
  b.masthead(null, 96, 80);
  const stack = b.frame(null, { x: 96, y: 250, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 34 } });
  b.text(stack, { w: 660, text: "Your news, in one line", size: 108, lh: 0.94, ls: -0.045, slot: "headline", room: { w: 660, h: 400 } });
  b.rule(stack, 0, 0, 120, { h: 6, fill: "accent" });
  b.text(stack, { w: 600, text: "One line that says what changed and why it matters.", size: 28, font: "body", slot: "body", room: { w: 600, h: 120 } });
  b.link(null, 96, 790);
  return b.done("ad_color_field", "Color field", "post-16x9", "ground");
}

/** Big number: the figure huge in the accent, then two columns under a rule: the headline, and the supporting line with the link. */
function bigNumber(): MyTemplate {
  const b = new Build();
  b.masthead(null, 96, 70);
  b.rule(null, 96, 136, 1408, { h: 3 });
  b.text(null, { x: 84, y: 168, w: 1420, text: "+58%", size: 330, lh: 0.88, ls: -0.06, color: "accent", slot: "figure", room: { w: 1420, h: 330 } });
  b.rule(null, 96, 560, 1408, { opacity: 0.3 });
  b.text(null, { x: 96, y: 596, w: 700, text: "Your headline", size: 56, lh: 1.02, slot: "headline", room: { w: 700, h: 190 } });
  const col = b.frame(null, { x: 880, y: 604, w: 10, h: 10, name: "Notes", layout: { dir: "column", gap: 26 } });
  b.text(col, { w: 620, text: "One line on where the number comes from.", size: 28, font: "body", slot: "body", room: { w: 620, h: 120 } });
  b.link(col, 0, 0);
  return b.done("ad_big_number", "Big number", "post-16x9", "ground");
}

/** Statement: the masthead and the link share the top rule, the headline runs the full width, a thick accent bar leads the supporting line right under it. */
function statement(): MyTemplate {
  const b = new Build();
  b.masthead(null, 96, 70);
  b.link(null, 1240, 78);
  b.rule(null, 96, 136, 1408, { h: 3 });
  const stack = b.frame(null, { x: 96, y: 196, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 64 } });
  b.text(stack, { w: 1408, text: "Your news, said in one big line", size: 180, lh: 0.9, ls: -0.055, slot: "headline", room: { w: 1408, h: 480 } });
  const row = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Supporting", layout: { dir: "row", gap: 44, align: "center" } });
  b.rect(row, { x: 0, y: 0, w: 150, h: 14, fill: "accent", name: "Bar" });
  b.text(row, { w: 820, text: "One line that says what changed and why it matters.", size: 30, font: "body", slot: "body", room: { w: 820, h: 90 } });
  return b.done("ad_statement", "Statement", "post-16x9", "ground");
}

/** Screen: the kit's text color as the ground, words in a narrow column, a large photo slot for a real screenshot. */
function screen(): MyTemplate {
  const b = new Build();
  b.photo(null, { x: 640, y: 96, w: 864, h: 708 }, { radius: 14 });
  b.masthead(null, 96, 96, { color: "ground" });
  b.rule(null, 96, 160, 480, { fill: "ground", opacity: 0.5 });
  const stack = b.frame(null, { x: 96, y: 210, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 30 } });
  b.text(stack, { w: 480, text: "Your news, in one line", size: 84, lh: 0.95, ls: -0.04, color: "ground", slot: "headline", room: { w: 480, h: 330 } });
  b.text(stack, { w: 470, text: "One line that says what changed and why it matters.", size: 26, font: "body", color: "ground", slot: "body", room: { w: 470, h: 140 } });
  b.link(null, 96, 760, { color: "ground" });
  return b.done("ad_screen", "Screen", "post-16x9", "text");
}

/** The ad templates, in the order Design and Studio show them. */
export const AD_TEMPLATES: MyTemplate[] = [frontPage(), colorField(), bigNumber(), statement(), screen()];
export const adTemplateById = (id: string) => AD_TEMPLATES.find((t) => t.id === id) ?? null;
