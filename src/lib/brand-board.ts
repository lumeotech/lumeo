import { blend, contrast, hexToRgb, luminance, rgbToHex, type RGB } from "./color.ts";
import { colorOf, textPair, type FontKey, type Kit } from "./kit.ts";
import { fit, measure, wrap, type Rect } from "./layout.ts";

/**
 * Brand board (prototype): six tiles of one brand, tied together by one material. Pure: this says what goes where, the
 * browser draws it (components/brand-board). Every color comes from the kit, the logo is only ever placed whole on a
 * plate of the kit's background, and words sit on a calm area the material never enters.
 */
export const BOARD_W = 2400;
export const BOARD_H = 1350;

/** Where a window looks at the material: `at` picks a place on it, `zoom` how close, `turn` the angle (radians). */
export type Look = { at: number; zoom: number; turn: number; shift?: [number, number] };
/** A part of the window kept in the plain background color, fading out over `feather`. Window coordinates. */
export type Calm = { rect: Rect; feather: number };
export type Glyph = "ring" | "bars" | "play" | "grid" | "moon" | "wave" | "dot" | "list";
export type Item =
  | { k: "mat"; rect: Rect; radius: number; look: Look; calm?: Calm }
  | { k: "box"; rect: Rect; radius: number; color: string; alpha?: number; shadow?: number; stroke?: string }
  | { k: "text"; text: string; x: number; y: number; w: number; size: number; font: FontKey; weight: number; ls: number; color: string; anchor: "start" | "middle" }
  | { k: "glyph"; rect: Rect; glyph: Glyph; color: string }
  | { k: "logo"; rect: Rect };
export type TileId = "logo" | "screen" | "icon" | "tagline" | "deck" | "posters";
/** Items are in board coordinates and clipped to the tile. */
export type Tile = { id: TileId; name: string; rect: Rect; ground: string; items: Item[] };
export type BoardPlan = { width: number; height: number; radius: number; background: string; tiles: Tile[]; colors: MaterialColors };
export type BoardWords = { sentence: string; sample: boolean };

/** The material's colors, all mixed from the kit. */
export type MaterialColors = { ground: string; floor: string; deep: string; base: string; light: string; extra: string; isLight: boolean };

const mix = (a: string, b: string, t: number) => rgbToHex(blend(hexToRgb(b), hexToRgb(a), t) as RGB);
const lum = (hex: string) => luminance(hexToRgb(hex));

export function materialColors(kit: Kit): MaterialColors {
  const { text, ground } = textPair(kit);
  const base = colorOf(kit, "accent") ?? text, extra = colorOf(kit, "extra") ?? base;
  const [dark, pale] = lum(text) < lum(ground) ? [text, ground] : [ground, text];
  // A light kit's shadows stay in the accent's own hue: near-black folds on a white board read as dirt.
  const isLight = lum(ground) > 0.4;
  return { ground, floor: mix(base, dark, isLight ? 0.58 : 0.95), deep: mix(base, dark, isLight ? 0.3 : 0.74), base, light: mix(base, pale, 0.72), extra, isLight };
}

const inset = (r: Rect, d: number): Rect => ({ x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d });

/** The largest rect of the logo's own proportions inside `box`, centred, with the kit's clear space around it. */
export function logoIn(kit: Kit, box: Rect): Rect {
  const c = 2 * kit.rules.logoClearSpace, a = kit.logo.aspect;
  const h = Math.min(box.h / (1 + c), box.w / (a + c));
  return { x: box.x + (box.w - h * a) / 2, y: box.y + (box.h - h) / 2, w: h * a, h };
}

/** `round` softens every corner (0 square, 1 round); `seed` picks one of the 48 ways the tiles can be arranged. */
export function planBoard(kit: Kit, words: BoardWords, { round = 0.6, seed = 0 }: { round?: number; seed?: number } = {}): BoardPlan {
  const rr = (v: number) => Math.round(v * (0.22 + round * 1.1));
  const { text: ink, ground } = textPair(kit);
  const colors = materialColors(kit);
  const accent = colors.base;
  // Quieter words, unless the kit's own pair only just passes.
  const faint = mix(ink, ground, 0.3), muted = contrast(faint, ground) >= kit.rules.minTextContrast ? faint : ink;
  // The button takes the accent only when the kit has a color that reads on it.
  const onAccent = contrast(ink, accent) >= contrast(ground, accent) ? ink : ground;
  const button = contrast(onAccent, accent) >= kit.rules.minTextContrast ? { fill: accent, text: onAccent } : { fill: ink, text: ground };
  const sample = words.sample ? "Sample text" : null;

  const lines = (text: string, box: Rect, o: { start: number; min: number; maxLines: number; lh?: number; color?: string; anchor?: "start" | "middle"; weight?: number; font?: FontKey }): { items: Item[]; bottom: number } => {
    const font = o.font ?? kit.type.display, lh = o.lh ?? 1.04, ls = font === "display" ? -0.035 : 0;
    // A long name or sentence takes more lines and a smaller size before it would leave its box.
    const f = fit(text, box, { start: o.start, min: o.min, maxLines: o.maxLines, lh, font, ls }) ?? fit(text, box, { start: o.min * 1.4, min: o.min * 0.4, maxLines: o.maxLines + 2, lh, font, ls });
    const size = f?.size ?? (o.min * 0.98 * box.w) / measure(text, o.min, font, ls);
    let rows = f?.lines ?? [text];
    // Even lines: narrow the box while the words still take the same number of lines.
    for (let w = box.w * 0.95; rows.length > 1; w *= 0.95) {
      const next = wrap(text, size, w, font, ls);
      if (next.length !== rows.length || next.some((t) => measure(t, size, font, ls) > w)) break;
      rows = next;
    }
    return {
      items: rows.map((t, i): Item => ({ k: "text", text: t, x: o.anchor === "middle" ? box.x + box.w / 2 : box.x, y: box.y + size * (0.82 + i * lh), w: box.w, size, font, weight: o.weight ?? 700, ls, color: o.color ?? ink, anchor: o.anchor ?? "start" })),
      bottom: box.y + size * (0.82 + (rows.length - 1) * lh) + size * 0.25,
    };
  };
  const label = (t: string, x: number, y: number, w: number, color = muted, size = 15, anchor: "start" | "middle" = "start"): Item =>
    ({ k: "text", text: t.toUpperCase(), x, y, w, size, font: "mono", weight: 500, ls: 0.08, color, anchor });
  const bar = (x: number, y: number, w: number, h: number, a: number): Item => ({ k: "box", rect: { x, y, w, h }, radius: h / 2, color: ink, alpha: a });

  const M = 36, G = 24, [c1, c2, c3] = [512, 768, 1000];
  const order = [[0, 1, 2], [2, 1, 0], [1, 0, 2], [2, 0, 1], [1, 2, 0], [0, 2, 1]][seed % 6], cols = [c1, c2, c3], x = [0, 0, 0];
  order.reduce((at, c) => ((x[c] = at), at + cols[c] + G), M);
  // Two tiles share a column; which one is on top is the seed's choice too.
  const stack = (c: number, top: number): [Rect, Rect] => {
    const flip = (Math.floor(seed / 6) >> c) & 1, rest = BOARD_H - 2 * M - G - top;
    return [{ x: x[c], y: flip ? M + rest + G : M, w: cols[c], h: top }, { x: x[c], y: flip ? M : M + top + G, w: cols[c], h: rest }];
  };
  const [logoAt, iconAt] = stack(0, 560), [screenAt, taglineAt] = stack(1, 850), [deckAt, postersAt] = stack(2, 562);
  const R = { logo: logoAt, icon: iconAt, screen: screenAt, tagline: taglineAt, deck: deckAt, posters: postersAt };

  // Logo: the material frames a plain plate, and the mark sits on the plate.
  const plate = inset(R.logo, 54);
  const logo: Item[] = [
    { k: "mat", rect: R.logo, radius: 0, look: { at: 0.06, zoom: 1, turn: 0.5 } },
    { k: "box", rect: plate, radius: rr(30), color: ground, shadow: 0.28 },
    { k: "logo", rect: logoIn(kit, inset(plate, 4)) },
  ];

  // Product screen: a phone that runs off the tile. Only the sentence is words; the rest is blank interface.
  const pw = 456, px = R.screen.x + (c2 - pw) / 2, py = R.screen.y + 92, ph = 860, s = 26, ix = px + s, iw = pw - 2 * s;
  const head = lines(words.sentence, { x: ix + 4, y: py + 440, w: iw - 8, h: 124 }, { start: 46, min: 20, maxLines: 3 });
  const cta = head.bottom + 68;
  const screen: Item[] = [
    { k: "mat", rect: R.screen, radius: 0, look: { at: 0.3, zoom: 0.8, turn: -0.35 } },
    { k: "box", rect: { x: px, y: py, w: pw, h: ph }, radius: 24 + rr(40), color: ground, shadow: 0.45, stroke: mix(ground, ink, 0.22) },
    { k: "logo", rect: logoIn(kit, { x: ix - 8, y: py + 26, w: 68 * Math.max(1, kit.logo.aspect), h: 68 }) },
    label("Sample screen", ix + iw - 150, py + 65, 150, muted, 14),
    { k: "mat", rect: { x: ix, y: py + 108, w: iw, h: 296 }, radius: rr(34), look: { at: 0.62, zoom: 1.5, turn: 0.9 } },
    ...head.items,
    bar(ix + 4, head.bottom + 20, iw * 0.82, 11, 0.2), bar(ix + 4, head.bottom + 42, iw * 0.56, 11, 0.2),
    { k: "box", rect: { x: ix, y: cta + 14, w: iw, h: 68 }, radius: Math.min(34, rr(38)), color: button.fill },
    { k: "text", text: "Continue", x: ix + iw / 2, y: cta + 55, w: iw, size: 23, font: kit.type.text, weight: 600, ls: 0, color: button.text, anchor: "middle" },
  ];

  // App icon: the mark on its plate in the middle of a home screen of blank, neutral icons.
  const cell = 188, gap = 34, gx = R.icon.x + c1 / 2 - cell * 1.5 - gap, gy = R.icon.y + R.icon.h / 2 - cell * 1.5 - gap;
  const glyphs: Glyph[] = ["ring", "bars", "moon", "list", "dot", "grid", "wave", "play", "ring"];
  const icon: Item[] = [{ k: "mat", rect: R.icon, radius: 0, look: { at: 0.48, zoom: 0.9, turn: 0.2 } }];
  glyphs.forEach((glyph, i) => {
    if (i === 4) return;
    const r = { x: gx + (i % 3) * (cell + gap), y: gy + Math.floor(i / 3) * (cell + gap), w: cell, h: cell };
    icon.push({ k: "box", rect: r, radius: 12 + rr(38), color: mix(ground, ink, colors.isLight ? 0.05 : 0.13), alpha: 0.93 }, { k: "glyph", rect: inset(r, 60), glyph, color: mix(ground, ink, 0.45) });
  });
  const mine = { x: gx + cell + gap - 24, y: gy + cell + gap - 24, w: cell + 48, h: cell + 48 };
  icon.push({ k: "box", rect: mine, radius: 16 + rr(48), color: ground, shadow: 0.5 }, { k: "logo", rect: logoIn(kit, inset(mine, 2)) });

  // Tagline: the sentence on plain background, the material rising at the bottom like a horizon.
  const T = R.tagline;
  const tag = lines(words.sentence, { x: T.x + 48, y: T.y + (sample ? 68 : 52), w: c2 - 96, h: sample ? 176 : 190 }, { start: 92, min: 30, maxLines: 3 });
  const tagline: Item[] = [
    { k: "mat", rect: T, radius: 0, look: { at: 0.74, zoom: 1, turn: 0.1, shift: [0.1, 0.3] }, calm: { rect: { x: 0, y: 0, w: c2, h: 244 }, feather: 130 } },
    ...tag.items,
  ];

  // Deck cover: words left, material right.
  const D = R.deck;
  const title = lines(kit.name, { x: D.x + 56, y: D.y + 196, w: 420, h: 130 }, { start: 128, min: 40, maxLines: 1 });
  const under = lines(words.sentence, { x: D.x + 58, y: title.bottom + 16, w: 390, h: 100 }, { start: 30, min: 18, maxLines: 3, lh: 1.28, weight: 500, font: kit.type.text, color: muted });
  const deck: Item[] = [
    { k: "mat", rect: D, radius: 0, look: { at: 0.19, zoom: 0.8, turn: 0.35, shift: [0.27, 0] }, calm: { rect: { x: 0, y: 0, w: 480, h: 562 }, feather: 300 } },
    { k: "logo", rect: logoIn(kit, { x: D.x + 30, y: D.y + 30, w: 104 * Math.max(1, kit.logo.aspect), h: 104 }) },
    ...title.items, ...under.items,
    label("Deck cover · sample", D.x + 58, D.y + D.h - 52, 300),
  ];

  // Posters: the material whole, as a disc, and as a band.
  const P = R.posters, w = 282, h = 501, pg = 30, p0 = P.x + (c3 - 3 * w - 2 * pg) / 2, card = mix(ground, ink, colors.isLight ? 0.08 : 0.11);
  const at = [0, 1, 2].map((i): Rect => ({ x: p0 + i * (w + pg), y: P.y + (i === 1 ? 126 : 66), w, h }));
  const frame = (r: Rect, color: string): Item => ({ k: "box", rect: r, radius: rr(20), color, shadow: 0.35 });
  const small = { x: at[0].x + 22, y: at[0].y + h - 118, w: 96, h: 96 };
  const say = lines(words.sentence, { x: at[1].x + 26, y: at[1].y + (sample ? 56 : 34), w: w - 52, h: 160 }, { start: 50, min: 20, maxLines: 4 });
  const word = lines(kit.name, { x: at[2].x + 26, y: at[2].y + h - 112, w: w - 52, h: 80 }, { start: 76, min: 26, maxLines: 1, color: ground });
  const posters: Item[] = [
    frame(at[0], ground), { k: "mat", rect: at[0], radius: rr(20), look: { at: 0.88, zoom: 1.15, turn: 1.2 } },
    { k: "box", rect: small, radius: rr(26), color: ground }, { k: "logo", rect: logoIn(kit, small) },
    frame(at[1], ground), ...say.items, { k: "mat", rect: { x: at[1].x + 26, y: at[1].y + h - 26 - 230, w: 230, h: 230 }, radius: round > 0.42 ? 115 : rr(20), look: { at: 0.4, zoom: 1.5, turn: 0.4 } },
    frame(at[2], ink), { k: "mat", rect: { x: at[2].x, y: at[2].y, w, h: 344 }, radius: rr(20), look: { at: 0.55, zoom: 0.95, turn: -0.8 } }, ...word.items,
  ];
  if (sample) {
    tagline.push(label(sample, T.x + 50, T.y + 46, 200, muted, 13));
    posters.push(label(sample, at[1].x + 28, at[1].y + 36, 200, muted, 12));
  }

  const tile = (id: TileId, name: string, items: Item[], bg = ground): Tile => ({ id, name, rect: R[id], ground: bg, items });
  return {
    width: BOARD_W, height: BOARD_H, radius: rr(30), background: mix(ground, ink, colors.isLight ? 0.06 : 0.05), colors,
    tiles: [tile("logo", "Logo", logo), tile("screen", "Product screen", screen), tile("icon", "App icon", icon), tile("tagline", "Tagline", tagline), tile("deck", "Deck cover", deck), tile("posters", "Posters", posters, card)],
  };
}

/** Packs windows side by side on shelves, so one WebGL pass can draw them all. Sizes in pixels. */
export function packAtlas(sizes: { w: number; h: number }[], width: number): { at: { x: number; y: number }[]; width: number; height: number } {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b].h - sizes[a].h);
  const at: { x: number; y: number }[] = [];
  let x = 0, y = 0, shelf = 0, used = 0;
  const limit = Math.max(width, ...sizes.map((z) => z.w));
  for (const i of order) {
    if (x + sizes[i].w > limit) { x = 0; y += shelf; shelf = 0; }
    at[i] = { x, y };
    x += sizes[i].w;
    used = Math.max(used, x);
    shelf = Math.max(shelf, sizes[i].h);
  }
  return { at, width: used, height: y + shelf };
}

/**
 * When /board went live: holders have it from then, everyone else EARLY_DAYS later (holders.ts). It must match the day
 * of the real deploy. A full time, because a bare date means midnight UTC, which is 07:00 in Jakarta.
 */
export const BOARD_RELEASED = "2026-12-13T00:00:00+07:00";
