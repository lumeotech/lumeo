/**
 * The live parts of the home page: a sentence laid out in a ready-made kit by the same engine Studio uses, and where
 * the six checks point on that post.
 */
import { kitFromStored } from "./design/kits.ts";
import { formatById, type FormatId } from "./formats.ts";
import type { Kit } from "./kit.ts";
import type { Layout, Rect } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { planPosts } from "./poster.ts";
import { STARTER_KITS } from "./starter-kits.ts";

export const HOME_KITS: { id: string; name: string; colors: string[]; kit: Kit }[] = ["midnight", "paper", "neon", "forest", "sunset"].map((id) => {
  const s = STARTER_KITS.find((k) => k.id === id)!;
  return { id, name: s.name, colors: s.colors, kit: kitFromStored({ ...s, useExtra: true }) };
});

export const HERO_LINE = "v2 is live: exports are 3x faster";
/** A post image's headline limit. */
export const MAX_HERO_TEXT = formatById("post-16x9")!.maxChars;
export const HOME_SEED = 3;

/** One post in four of the languages Lumeo offers, written by hand. */
export const QUEST_LINES = [
  { lang: "English", line: "Season 2 is open: 40 new quests" },
  { lang: "Indonesian", line: "Musim 2 dibuka: 40 misi baru" },
  { lang: "Spanish", line: "Abre la temporada 2: 40 misiones nuevas" },
  { lang: "Japanese", line: "シーズン2開幕: 新クエスト40個" },
];

/** The layout Studio would show first. */
export function planPost(kit: Kit, line: string, format: FormatId = "post-16x9"): Layout | null {
  return planPosts(kit, formatById(format)!, parseAnnouncement(line), HOME_SEED)[0] ?? null;
}

/** The hero canvas and the 16:9 post on it, in canvas units. */
export const CANVAS = { w: 870, h: 470 };
export const POST: Rect = { x: 182, y: 92, w: 506, h: 284.625 };
const GAP = 40, EDGE = 40;

export type Callout = { name: string; side: "l" | "r"; y: number; to: [number, number]; box?: Rect };

/** One label per check, beside the post and level with the part it points at; labels on a side never overlap. */
export function checkCallouts(l: Layout): Callout[] {
  const s = POST.w / l.width;
  const map = (r: Rect): Rect => ({ x: POST.x + r.x * s, y: POST.y + r.y * s, w: r.w * s, h: r.h * s });
  const logo = l.layers.find((x) => x.type === "logo");
  const bar = l.layers.find((x) => x.type === "fill" && x.rect.h < l.height * 0.02);
  const largest = l.layers.flatMap((x) => (x.type === "text" ? [x.block] : [])).sort((a, b) => b.size - a.size)[0];
  const clear = map(l.logoClear), safe = map(l.safe);
  const logoAt = logo?.type === "logo" ? map(logo.rect) : clear;
  const head = largest ? map(largest.box) : safe;
  const barAt = bar?.type === "fill" ? map(bar.rect) : head;
  // The poster has its logo on the right, on a coin in the kit's accent.
  const face = l.layers.find((x) => x.type === "fill" && x.shape === "circle" && !!x.sweep), coin = face?.type === "fill" ? map(face.rect) : clear;
  const out: Callout[] = l.variant === "poster" ? [
    { name: "Safe area", side: "l", y: 0, to: [safe.x, safe.y + safe.h * 0.15], box: safe },
    { name: "Text contrast", side: "l", y: 0, to: [head.x, head.y + head.h / 2] },
    { name: "Text limits", side: "l", y: 0, to: [head.x, head.y + head.h] },
    { name: "Color accuracy", side: "r", y: 0, to: [coin.x + coin.w * 0.83, coin.y + coin.h * 0.12] },
    { name: "Logo integrity", side: "r", y: 0, to: [logoAt.x + logoAt.w, logoAt.y + logoAt.h / 2] },
    { name: "Clear space", side: "r", y: 0, to: [clear.x + clear.w, clear.y + clear.h], box: clear },
  ] : [
    { name: "Logo integrity", side: "l", y: 0, to: [logoAt.x, logoAt.y + logoAt.h / 2] },
    { name: "Clear space", side: "l", y: 0, to: [clear.x, clear.y + clear.h], box: clear },
    { name: "Color accuracy", side: "l", y: 0, to: [barAt.x, barAt.y + barAt.h / 2] },
    { name: "Text contrast", side: "l", y: 0, to: [head.x, head.y + head.h / 2] },
    { name: "Text limits", side: "r", y: 0, to: [head.x + head.w, head.y + head.h * 0.3] },
    { name: "Safe area", side: "r", y: 0, to: [safe.x + safe.w, safe.y + safe.h * 0.8], box: safe },
  ];
  for (const side of ["l", "r"] as const) {
    const g = out.filter((c) => c.side === side).sort((a, b) => a.to[1] - b.to[1]);
    let prev = -Infinity;
    for (const c of g) prev = c.y = Math.max(c.to[1], prev + GAP);
    // Centre the group on its targets, inside the canvas.
    const drift = g.reduce((n, c) => n + c.y - c.to[1], 0) / g.length;
    const up = Math.max(Math.min(drift, g[0].y - EDGE), prev - (CANVAS.h - EDGE));
    for (const c of g) c.y -= up;
  }
  return out;
}
