import { coverInks, LEAVES, PAGE, pageInks, type Book, type Ink } from "@/lib/flipbook";
import type { Loop } from "@/lib/morph";
import { contrast } from "@/lib/color";

type Ctx = CanvasRenderingContext2D;
const path = (loops: Loop[], open = false) => { const p = new Path2D(); for (const l of loops) { l.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (!open) p.closePath(); } return p; };

/** Draws the shapes in the page's millimeters; the canvas is already scaled. */
export function paintInks(x: Ctx, inks: Ink[]) {
  x.lineCap = x.lineJoin = "round";
  for (const k of inks) {
    x.save();
    if (k.clip) x.clip(path(k.clip), "evenodd");
    if (k.line) { x.strokeStyle = k.color; x.lineWidth = k.line; x.stroke(path(k.loops, k.open)); } else { x.fillStyle = k.color; x.fill(path(k.loops), "evenodd"); }
    x.restore();
  }
}
/** The front of one leaf (0: the cover, 49: the back), filling the canvas, as the print has it. */
export function paintLeaf(x: Ctx, b: Book, leaf: number) {
  const card = leaf === 0 || leaf === LEAVES - 1, k = x.canvas.width / PAGE.w, ground = card ? b.cover : b.paper;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = ground;
  x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  x.setTransform(k, 0, 0, k, 0, 0);
  paintInks(x, card ? coverInks(b, leaf > 0) : pageInks(b, leaf - 1));
  if (!card) { x.fillStyle = contrast(ground, "#FFFFFF") > 3 ? "#FFFFFF" : "#5C6169"; x.font = "700 4px Helvetica, Arial, sans-serif"; x.fillText(String(leaf), 4, PAGE.h - 4); }
}
