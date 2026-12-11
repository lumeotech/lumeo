import type { FormatId } from "./formats.ts";
import type { BgStyle } from "./layout.ts";
import type { AutoLayout, FontRole, FrameNode, Node, Paint, Stroke, Weight } from "./design/model.ts";
import { PHOTO_SLOT, SLOT_NAME, type MyTemplate, type Room, type SlotRole } from "./my-templates.ts";

/**
 * Lumeo's ad templates (update 37), drawn like the product sites teams admire: a header with the logo and the kit's
 * name, a medium-weight headline with the supporting line right under it (a second tone in the accent when set large), a solid button for the
 * link, thin guide lines, and either crisp ribbons in the kit's colors running off the edge or the team's own product
 * shot, large and turned, running off the frame. No glows, no fake app screens: the photo slot is where a real
 * screenshot goes in Design. They are templates like a team's own (src/lib/my-templates.ts), so Design, Studio and the
 * account treat them the same way. Text stacks use auto layout, so a longer headline pushes what is under it down.
 * Fixed words only ever say the kit's name ({brand}); everything else comes from the sentence.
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

  rect(parent: string | null, o: Box & Fx & { fill: Paint; radius?: number; sweep?: boolean }) {
    return this.add(parent, { type: "rect", name: o.name ?? "Rectangle", x: o.x, y: o.y, w: o.w, h: o.h, ...this.fx(o), fill: o.fill, radius: o.radius ?? 0, ...(o.sweep ? { sweep: true } : {}) });
  }

  /** A thin line: a rule under the header, or a guide down the page. */
  line(parent: string | null, box: Box, opacity = 0.1) {
    return this.rect(parent, { ...box, fill: "text", opacity, name: box.w > box.h ? "Rule" : "Guide" });
  }

  /**
   * Ribbons: long turned bands in the kit's colors (accent, the accent sweep, the second color) running off the frame,
   * centred on `cx`. Each is a plain layer, so a team can recolor, move or delete it.
   */
  ribbons(cx: number, cy: number, o: { turn?: number; widths?: number[]; gap?: number } = {}) {
    const widths = o.widths ?? [110, 190, 140, 230, 120];
    const paints: { fill: Paint; sweep?: boolean; opacity: number }[] = [
      { fill: "accent", sweep: true, opacity: 0.95 }, { fill: "accent", opacity: 1 }, { fill: "extra", opacity: 0.9 }, { fill: "accent", sweep: true, opacity: 0.8 }, { fill: "extra", sweep: true, opacity: 0.7 },
    ];
    const h = 1500, gap = o.gap ?? 0;
    let x = cx - (widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1)) / 2;
    widths.forEach((w, i) => {
      this.rect(null, { x, y: cy - h / 2, w, h, rotate: o.turn ?? -22, ...paints[i % paints.length], name: "Ribbon" });
      x += w + gap;
    });
  }

  /** The team's own picture: a large card for a real screenshot, with a hairline and a soft shadow. */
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
      size: o.size, weight: o.weight ?? (font === "display" ? 600 : font === "mono" ? 500 : 400), color: o.color ?? "text", align: o.align ?? "start",
      lineHeight: o.lh ?? (font === "display" ? 1.06 : 1.35), letterSpacing: o.ls ?? (font === "display" ? -0.025 : 0),
      role: o.role ?? (font === "display" ? "headline" : "body"), ...(o.w ? {} : { autoWidth: true }),
    });
    if (o.room) this.room[id] = o.room;
    return id;
  }

  /** The header: the logo and the kit's name, as on a product site (a row, so a wide logo pushes the name along). */
  masthead(parent: string | null, x: number, y: number, o: { logo?: number; size?: number; color?: Paint } = {}) {
    const row = this.frame(parent, { x, y, w: 10, h: 10, name: "Header", layout: { dir: "row", gap: Math.round((o.logo ?? 34) * 0.62), align: "center" } });
    this.logo(row, 0, 0, o.logo ?? 34);
    this.text(row, { text: "{brand}", size: o.size ?? 28, font: "body", weight: 600, color: o.color });
    return row;
  }

  /** The link as a solid button in the text color (the kit's surest pair with the ground). Left out with its button when the sentence has no link. */
  button(parent: string | null, x: number, y: number, o: { size?: number; fill?: Paint; color?: Paint } = {}) {
    const size = o.size ?? 24;
    const b = this.frame(parent, { x, y, w: 10, h: 10, name: "Link", fill: o.fill ?? "text", radius: Math.round(size * 0.4), layout: { dir: "row", pad: Math.round(size * 0.7), align: "center" } });
    this.text(b, { text: "your.link", size, font: "body", weight: 600, color: o.color ?? "ground", slot: "link" });
    return b;
  }

  done(id: string, name: string, format: FormatId, fill: Paint | null, scene: BgStyle | null = null): MyTemplate {
    return { v: 2, id, name, format, fill, scene, nodes: this.nodes, children: this.children, room: this.room, created: 0, source: "lumeo" };
  }
}

/** The headline, the supporting line right under it (in the accent when it is set large, for a second tone), then the button: one stack. */
function words(b: Build, x: number, y: number, o: { w: number; size: number; body: number; color?: Paint; roomH?: number; gap?: number }) {
  const stack = b.frame(null, { x, y, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: o.gap ?? 40 } });
  const copy = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Copy", layout: { dir: "column", gap: Math.round(o.size * 0.25) } });
  b.text(copy, { w: o.w, text: "Your news, in one line.", size: o.size, color: o.color, slot: "headline", room: { w: o.w, h: o.roomH ?? o.size * 2.3 } });
  b.text(copy, { w: o.w, text: "One line that says what changed and why it matters.", size: o.body, font: o.body >= 40 ? "display" : "body", weight: o.body >= 40 ? 500 : 400, lh: o.body >= 40 ? 1.1 : 1.35, color: o.body >= 40 ? "accent" : o.color, slot: "body", role: "body", room: { w: o.w, h: o.body * 3.4 } });
  return stack;
}

/** Ribbon: a light page with guide lines, the words on the left and crisp ribbons in the kit's colors running off the right edge. */
function ribbon(): MyTemplate {
  const b = new Build();
  b.ribbons(1360, 450, { turn: -22 });
  b.line(null, { x: 96, y: 0, w: 2, h: 900 }, 0.08);
  b.line(null, { x: 0, y: 128, w: 1600, h: 2 }, 0.08);
  b.masthead(null, 150, 48);
  const s = words(b, 150, 250, { w: 780, size: 66, body: 50 });
  b.button(s, 0, 0);
  return b.done("ad_ribbon", "Ribbon", "post-16x9", "ground");
}

/** Product shot: the words up top, the team's screenshot large and turned, running off the bottom right, with the button in the header. */
function productShot(): MyTemplate {
  const b = new Build();
  b.photo(null, { x: 430, y: 470, w: 1360, h: 780 }, { fill: "accent", opacity: 0.14, radius: 22, rotate: -6, shadow: 0.8, stroke: { paint: "accent", width: 2, opacity: 0.35 } });
  b.line(null, { x: 0, y: 128, w: 1600, h: 2 }, 0.08);
  b.masthead(null, 150, 48);
  b.button(null, 1200, 44, { size: 22 });
  words(b, 150, 186, { w: 1100, size: 84, body: 30, gap: 0, roomH: 190 });
  return b.done("ad_product_shot", "Product shot", "post-16x9", "ground");
}

/** Two-tone: one big statement, the headline in the text color and the supporting line after it in a quieter tone, between guide lines. */
function twoTone(): MyTemplate {
  const b = new Build();
  b.line(null, { x: 96, y: 0, w: 2, h: 900 }, 0.08);
  b.line(null, { x: 1502, y: 0, w: 2, h: 900 }, 0.08);
  b.line(null, { x: 0, y: 128, w: 1600, h: 2 }, 0.08);
  b.masthead(null, 150, 48);
  const s = words(b, 150, 220, { w: 1280, size: 76, body: 76, roomH: 180 });
  b.button(s, 0, 0);
  return b.done("ad_two_tone", "Two-tone", "post-16x9", "ground");
}

/** Big number: the figure large in the accent, the headline and supporting line under it, and three ribbons on the right. */
function bigNumber(): MyTemplate {
  const b = new Build();
  b.ribbons(1450, 450, { turn: -22, widths: [100, 170, 120] });
  b.line(null, { x: 0, y: 128, w: 1600, h: 2 }, 0.08);
  b.masthead(null, 150, 48);
  const stack = b.frame(null, { x: 150, y: 190, w: 10, h: 10, name: "Words", layout: { dir: "column", gap: 28 } });
  b.text(stack, { w: 1000, text: "+58%", size: 240, lh: 0.95, ls: -0.05, weight: 600, color: "accent", slot: "figure", room: { w: 1000, h: 240 } });
  const copy = b.frame(stack, { x: 0, y: 0, w: 10, h: 10, name: "Copy", layout: { dir: "column", gap: 12 } });
  b.text(copy, { w: 900, text: "Your headline", size: 52, slot: "headline", room: { w: 900, h: 120 } });
  b.text(copy, { w: 900, text: "One line on where the number comes from.", size: 30, font: "body", slot: "body", room: { w: 900, h: 90 } });
  b.button(stack, 0, 0);
  return b.done("ad_big_number", "Big number", "post-16x9", "ground");
}

/** Color field: the words on the left, the right half a full-bleed field in the accent that takes the team's picture. */
function colorField(): MyTemplate {
  const b = new Build();
  b.photo(null, { x: 880, y: 0, w: 720, h: 900 });
  b.line(null, { x: 0, y: 128, w: 880, h: 2 }, 0.08);
  b.masthead(null, 150, 48);
  const s = words(b, 150, 250, { w: 640, size: 64, body: 30 });
  b.button(s, 0, 0);
  return b.done("ad_color_field", "Color field", "post-16x9", "ground");
}

/** The ad templates, in the order Design and Studio show them. */
export const AD_TEMPLATES: MyTemplate[] = [ribbon(), productShot(), twoTone(), bigNumber(), colorField()];
export const adTemplateById = (id: string) => AD_TEMPLATES.find((t) => t.id === id) ?? null;
