/**
 * How X shows a visual in the timeline, for the preview before export (update 20).
 *
 * X publishes no crop rules and third-party guides disagree, so these are the cautious common ones:
 * - a single image in a post is shown whole between 2:1 wide and 3:4 tall; outside that the feed shows the middle at
 *   the limit and a tap opens the whole image; the "ALT" label sits over the lower left when the image has alt text;
 * - a link card (link preview) is 1.91:1 with the site's domain as a label over the lower left;
 * - a profile header (X banner) is 3:1 with the profile photo over the lower left.
 * Sizes of the labels are X's web timeline in CSS px, as fractions of the image shown.
 */
import type { Layout, Rect } from "./layout";

/** A box as fractions (0-1) of the whole image. */
export type Frac = { x0: number; y0: number; x1: number; y1: number };
export type XView = "post" | "card" | "header";
export type Cover = { name: string; box: Frac; round: boolean };
export type XPlacement = {
  view: XView;
  /** The part of the image the timeline shows. */
  crop: Frac;
  cropped: boolean;
  /** What X draws over the image. */
  covers: Cover[];
  /** Shown width / height in the timeline (CSS px). */
  shownW: number;
  shownH: number;
  note: string;
};
export type Mark = { label: string; box: Frac };

export const X_WIDEST = 2;
export const X_TALLEST = 3 / 4;
export const X_CARD = 1.91;
export const X_HEADER = 3;
/** Width of an image in the web timeline, and of the profile header. */
export const X_FEED_W = 516;
export const X_HEADER_W = 600;
/** Share of a mark that may be cut or covered before it counts (anti-aliasing, a letter's edge). */
export const MARK_SLACK = 0.03;

const FULL: Frac = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** The middle of a w × h image at a ratio between `tallest` and `widest`. */
export function middle(w: number, h: number, tallest: number, widest: number): Frac {
  const r = w / h;
  if (r > widest + 1e-6) { const f = widest / r; return { x0: (1 - f) / 2, y0: 0, x1: (1 + f) / 2, y1: 1 }; }
  if (r < tallest - 1e-6) { const f = r / tallest; return { x0: 0, y0: (1 - f) / 2, x1: 1, y1: (1 + f) / 2 }; }
  return FULL;
}

/** Width in px of the domain label X draws on a link card. */
export const domainLabelW = (domain: string) => 16 + domain.length * 6.6;

/** Turns a box in px of the shown image into fractions of the whole image. */
function onImage(crop: Frac, shownW: number, shownH: number, x: number, y: number, w: number, h: number): Frac {
  const sx = (crop.x1 - crop.x0) / shownW, sy = (crop.y1 - crop.y0) / shownH;
  return { x0: crop.x0 + x * sx, y0: crop.y0 + y * sy, x1: crop.x0 + (x + w) * sx, y1: crop.y0 + (y + h) * sy };
}

export function xPlacement(format: string, width: number, height: number, opts: { alt?: boolean; domain?: string } = {}): XPlacement {
  if (format === "x-banner") {
    const crop = middle(width, height, X_HEADER, X_HEADER);
    const shownW = X_HEADER_W, shownH = X_HEADER_W / X_HEADER;
    // The photo: 134 px, 16 px from the left, half of it over the header's bottom edge.
    const d = 134;
    const photo = onImage(crop, shownW, shownH, 16, shownH - d / 2, d, d / 2);
    return { view: "header", crop, cropped: crop !== FULL, covers: [{ name: "profile photo", box: photo, round: true }], shownW, shownH,
      note: "Shown on your profile at 3:1, with your profile photo over the lower left." };
  }
  if (format === "link-preview") {
    const crop = middle(width, height, X_CARD, X_CARD);
    const shownW = X_FEED_W, shownH = X_FEED_W / X_CARD;
    const domain = opts.domain || "yoursite.com";
    const label = onImage(crop, shownW, shownH, 12, shownH - 12 - 20, domainLabelW(domain), 20);
    return { view: "card", crop, cropped: false, covers: [{ name: "link domain", box: label, round: false }], shownW, shownH,
      note: "Shown as a link card at 1.91:1, with the site's domain over the lower left." };
  }
  const crop = middle(width, height, X_TALLEST, X_WIDEST);
  const shownW = X_FEED_W, shownH = X_FEED_W * (crop.y1 - crop.y0) * height / ((crop.x1 - crop.x0) * width);
  const covers: Cover[] = opts.alt ? [{ name: "ALT label", box: onImage(crop, shownW, shownH, 12, shownH - 12 - 20, 34, 20), round: false }] : [];
  const cropped = crop !== FULL;
  const tall = crop.y0 > 0;
  return { view: "post", crop, cropped, covers, shownW, shownH,
    note: cropped ? `The feed shows the middle ${tall ? "3:4" : "2:1"} of this image; a tap opens the whole of it.` : "Shown whole in the feed." };
}

const frac = (r: Rect, w: number, h: number): Frac => ({ x0: r.x / w, y0: r.y / h, x1: (r.x + r.w) / w, y1: (r.y + r.h) / h });
const short = (s: string) => (s.length > 32 ? s.slice(0, 31).trimEnd() + "…" : s);

/** What must stay in view: the text, the logo and the proof QR. */
export function marksOf(l: Layout): Mark[] {
  const marks: Mark[] = [];
  for (const layer of l.layers) {
    if (layer.type === "text" && !layer.hidden && layer.block.lines.length) {
      const text = layer.block.lines.map((x) => x.text).join(" ").replace(/\s+/g, " ").trim();
      if (text) marks.push({ label: `“${short(text)}”`, box: frac(layer.block.box, l.width, l.height) });
    } else if (layer.type === "logo") marks.push({ label: "The logo", box: frac(layer.rect, l.width, l.height) });
    else if (layer.type === "qr" && !layer.hidden) marks.push({ label: "The proof QR", box: frac(layer.rect, l.width, l.height) });
  }
  return marks;
}

function inside(b: Frac, x: number, y: number, round: boolean): boolean {
  if (!round) return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  // A circle cover is the top half of a circle whose box is the whole photo: its centre sits on the box's bottom edge.
  const cx = (b.x0 + b.x1) / 2, rx = (b.x1 - b.x0) / 2, ry = b.y1 - b.y0;
  return ((x - cx) / rx) ** 2 + ((y - b.y1) / ry) ** 2 <= 1;
}

/** Share of a mark's area (sampled on a 20 × 20 grid) for which `test` holds. */
function share(m: Frac, test: (x: number, y: number) => boolean): number {
  let n = 0;
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) if (test(m.x0 + ((i + 0.5) / 20) * (m.x1 - m.x0), m.y0 + ((j + 0.5) / 20) * (m.y1 - m.y0))) n++;
  return n / 400;
}

/** What X cuts off or covers: one sentence per mark. */
export function cropIssues(p: XPlacement, marks: Mark[]): string[] {
  const out: string[] = [];
  for (const m of marks) {
    const cut = share(m.box, (x, y) => !inside(p.crop, x, y, false));
    if (cut > MARK_SLACK) { out.push(`${m.label} is cut off in the ${p.view === "header" ? "header" : "feed"}${cut < 0.999 ? ` (${Math.round(cut * 100)} % of it)` : ""}.`); continue; }
    for (const c of p.covers) {
      if (share(m.box, (x, y) => inside(c.box, x, y, c.round)) > MARK_SLACK) { out.push(`${m.label} sits under the ${c.name}.`); break; }
    }
  }
  return out;
}
