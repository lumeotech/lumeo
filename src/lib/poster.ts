import { coin, context, motif, rect, say } from "./chain-visuals.ts";
import { contrast } from "./color.ts";
import type { Format } from "./formats.ts";
import { palette, type Kit } from "./kit.ts";
import { clearSpaceCheck, logoCheck, planLayouts, safeAreaCheck, type Check, type Layout, type Rect, type TextBlock } from "./layout.ts";
import { materialOf } from "./materials.ts";
import { withOwnRules } from "./own-rules.ts";
import type { Parsed } from "./parse.ts";
import { rank } from "./ranker.ts";
import { isRtl } from "./scripts.ts";

/**
 * The poster look (first in Studio; `look: "poster"` in API v1 and the MCP tools): one sentence in the flat, crisp style of the
 * Hub's project pages, with the kit's logo on a coin over a field of the accent. It shares the Hub's drawing code
 * (chain-visuals.ts) but runs the same six checks as the studio's layouts, so a poster can fail and be refused. The kit
 * and the seed pick the pattern: the same request always gives the same picture.
 */

/** The logo's diagonal in coin radii. At 1, the logo with its clear space (twice its size) is as wide as the coin. */
const MARK = 1;

const union = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};

/** Eight hex digits from the kit's colors and the seed (FNV-1a), in the place a project's token has on the Hub. */
function pick(kit: Kit, seed: number): string {
  let h = 0x811c9dc5;
  for (const ch of `${palette(kit).join()}:${seed}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `0x${h.toString(16).padStart(8, "0")}`;
}

/**
 * One poster with its six checks, or null when the words do not fit at a readable size (nothing is cut or left out).
 * `material` is a picture for the field (a scene, or materials.ts); without it the field is the accent with a flat pattern. With `scene`
 * the picture gets half the poster and the coin is smaller. `cast` is a picture of a solid object, the
 * logo (cast.ts) or a product (shot.ts): it fills that half in place of the coin, and the logo file itself stands flat above the words.
 */
export function planPoster(kit: Kit, f: Format, p: Parsed, seed: number, material: string | null = null, scene = false, cast: string | null = null): Layout | null {
  const token = pick(kit, seed), kind = (parseInt(token.slice(2), 16) >>> 8) % 4, c = context(kit, { token }, f.id, 0), { width: W, height: H } = f;
  const safe: Rect = { x: W * f.safe.left, y: H * f.safe.top, w: W * (1 - f.safe.left - f.safe.right), h: H * (1 - f.safe.top - f.safe.bottom) }, right = safe.x + safe.w, bottom = safe.y + safe.h;
  // Where the field, the coin and the words go: side by side on wide formats, stacked on the others. On profile
  // banners the field takes the corner the avatar covers.
  let field: Rect, plain: Rect, cx: number, cy: number, r: number, words: Rect;
  if (W / H > 1.2) {
    const banner = f.safe.left > 0.2;
    r = Math.min(H * (banner ? 0.36 : 0.29), W * 0.17);
    cx = banner ? right - r * 0.8 : W - Math.max(r * 1.62, W - right + r * 0.7);
    cy = H * 0.49;
    if ((scene || cast) && !banner) { r = Math.min(H * 0.2, W * 0.12); cx = W * 0.74; }
    field = banner ? { x: 0, y: 0, w: safe.x - W * 0.04, h: H } : scene || cast ? { x: W * 0.48, y: 0, w: W * 0.52, h: H } : { x: cx - r * 0.58, y: 0, w: W - cx + r * 0.58, h: H };
    plain = banner ? { x: field.w, y: 0, w: W - field.w, h: H } : { x: 0, y: 0, w: field.x, h: H };
    words = { x: safe.x, y: safe.y, w: ((scene || cast) && !banner ? field.x : cx - r) - W * 0.03 - safe.x, h: safe.h };
  } else {
    const cut = safe.y + safe.h * 0.6;
    r = Math.min(W * (scene ? 0.2 : 0.31), (cut - safe.y) * (scene ? 0.3 : 0.46));
    cx = W * 0.5; cy = scene ? safe.y + (cut - safe.y) * 0.5 : cut - r * 1.06;
    field = { x: 0, y: 0, w: W, h: cut };
    plain = { x: 0, y: cut, w: W, h: H - cut };
    words = { x: safe.x, y: cut + H * 0.035, w: safe.w, h: bottom - cut - H * 0.035 };
  }
  if (cast) {
    // The object is the middle half of its picture, which is laid larger than the field so that the object fills it.
    const s = Math.max(field.w, field.h, Math.min(field.w, field.h) * 1.5);
    c.out.push({ type: "image", rect: { x: field.x + field.w / 2 - s / 2, y: field.y + field.h / 2 - s / 2, w: s, h: s }, src: cast, radius: 0, opacity: 1 });
  } else if (material) c.out.push({ type: "image", rect: { x: field.x - 2, y: field.y - 2, w: field.w + 4, h: field.h + 4 }, src: material, radius: 0, opacity: 1 }); // 2 px under the plain part, so no hairline shows between them
  else { rect(c, field, c.accent); motif(c, field, c.accent, kind); }
  rect(c, plain, c.ground); // after the pattern, so the field keeps a clean edge
  if (kit.logo.src && cast) {
    const a = kit.logo.aspect, side = Math.min(W, H) * 0.12, w = a >= 1 ? Math.min(side * Math.sqrt(a), words.w * 0.5) : side * a, h = w / a, gap = kit.rules.logoClearSpace * h, wide = W / H > 1.2;
    // On the tall formats the logo lies on the picture, so it brings its own piece of the ground, as large as its clear space.
    if (!wide) c.out.push({ type: "fill", shape: "rect", rect: { x: safe.x - gap, y: safe.y - gap, w: w + gap * 2, h: h + gap * 2 }, color: c.ground, opacity: 1, radius: gap * 0.8 });
    c.out.push({ type: "logo", rect: { x: wide ? words.x : safe.x, y: safe.y, w, h } });
    if (wide) words = { ...words, y: words.y + h + gap, h: words.h - h - gap };
  } else if (kit.logo.src) coin(c, cx, cy, r, r * 0.17, r * 0.13, c.accent, kit.logo.ink?.length === 0 ? 1.64 : MARK); // a logo on its own plate fills the face

  const align = isRtl(`${p.headline} ${p.support ?? ""}`) ? "end" as const : "start" as const, blocks: TextBlock[] = [];
  const write = (role: "headline" | "support", text: string, box: Rect, o: Parameters<typeof say>[3]) => {
    const n = c.out.length;
    say(c, text, box, { ...o, align });
    const x = c.out[n];
    if (x?.type !== "text") return false;
    x.block = { ...x.block, role, ...(align === "end" ? { dir: "rtl" as const } : {}) };
    return blocks.push(x.block) > 0;
  };
  const short = Math.min(W, H), small = Math.max(short * 0.055, 22), room = p.support ? small * 3.4 : 0;
  if (!write("headline", p.headline, { ...words, h: words.h - room }, { size: short * (W / H > 1.2 ? 0.23 : 0.18), min: short * 0.058, lines: 5, color: c.text, valign: W / H > 1.2 ? "bottom" : "top" })) return null;
  if (p.support) {
    const top = blocks[0].box.y + blocks[0].box.h + small * 0.6;
    if (!write("support", p.support, { x: words.x, y: top, w: words.w, h: small * 2.8 }, { size: small, min: small * 0.8, lines: 2, font: kit.type.text, color: c.text })) return null;
  }

  // The same six checks, in the same order and under the same names, as the studio's layouts (checksFor in layout.ts).
  const logos = c.out.flatMap((x) => (x.type === "logo" ? [x.rect] : [])), logo = logos[0] ?? { x: cx, y: cy, w: 0, h: 0 }, gap = kit.rules.logoClearSpace * logo.h;
  const clear: Rect = { x: logo.x - gap, y: logo.y - gap, w: logo.w + 2 * gap, h: logo.h + 2 * gap }, text = union(blocks.map((b) => b.box)), own = new Set(palette(kit));
  const whole = logos.every((l) => Math.abs(l.w / l.h / kit.logo.aspect - 1) < 0.01), exact = [c.ground, c.accent, c.text].every((v) => own.has(v.toUpperCase()));
  const ratio = contrast(c.text, c.ground), n = p.headline.length;
  const checks: Check[] = [
    whole ? logoCheck(kit, c.ground) : { name: "Logo integrity", pass: false, onFail: "discard", detail: `the logo is off its own ratio ${kit.logo.aspect.toFixed(2)}` },
    clearSpaceCheck(kit, blocks.map((b) => b.box), clear, null),
    { name: "Color accuracy", pass: exact, onFail: "discard", detail: cast ? "ground and words use exact kit values" : `ground, ${material ? "coin" : "color field"} and words use exact kit values; shading is mixed from them` },
    { name: "Text contrast", pass: ratio >= kit.rules.minTextContrast, onFail: "scrim", detail: `${ratio.toFixed(2)}:1 on the flat kit ground (kit minimum ${kit.rules.minTextContrast}:1)` },
    safeAreaCheck(safe, logo, text, null),
    { name: "Text limits", pass: n <= f.maxChars, onFail: "discard", detail: `headline ${n}/${f.maxChars} characters` },
  ];
  return { id: `${f.id}-poster-${seed}`, variant: "poster", format: f.id, width: W, height: H, ground: c.ground, usesBackground: false, layers: c.out, safe, logoClear: clear, checks, pass: checks.every((x) => x.pass) };
}

/**
 * The layouts Studio and the home page offer for a post, best first: the poster when it passes, with the given cast or scene
 * or the kit's ready picture when there is one, then the engine's layouts as ranked. A poster has no place for a proof line or code.
 */
export function planPosts(kit: Kit, f: Format, p: Parsed | null, seed: number, opts: { proof?: string | null; qr?: string | null; scene?: string | null; cast?: string | null } = {}): Layout[] {
  const ranked = rank(planLayouts(kit, f, p, seed, opts));
  const picture = opts.scene ?? (kit.scene ? null : materialOf(kit, seed));
  const make = (half: boolean) => { const l = p && f.text && !opts.proof && !opts.qr ? planPoster(kit, f, p, seed, picture, half, opts.cast) : null; return l && withOwnRules(kit, l); };
  // The picture takes half the poster, and less of it when the words need more room.
  const first = make(!!picture), poster = !first?.pass && picture && !opts.cast ? make(false) : first;
  return poster?.pass ? [poster, ...ranked] : ranked;
}
