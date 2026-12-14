import { blend, contrast, hexToRgb } from "./color.ts";
import { FORMATS } from "./formats.ts";
import { colorOf, palette, textPair, type FontKey, type Kit } from "./kit.ts";
import { badgeWord, logoCheck, measure, wrap, type Check, type Rect } from "./layout.ts";
import { OWN_RULES, textRuleMisses } from "./own-rules.ts";
import { FIGURE, parseAnnouncement } from "./parse.ts";
import { balanced, BV_FORMATS, GLOW_ALPHA, updateItems, type BvFormatId, type BvLine, type BvLogo, type BvText } from "./brand-video.ts";

/**
 * Brand video series (update 49b). A team sets up a series once: its template, its kit, its pace and its transition.
 * After that every video in the series only fills slots (a kicker, a two-line headline, proof rows, a takeaway, the end
 * card), and everything else is locked: every slot has a fixed box and a fixed ladder of sizes, every scene a fixed
 * duration, every move the same curve. Text that is too long steps down the ladder or is refused with a reason; it is
 * never reflowed into another layout. So two videos of one series put every box in the same place at the same frame,
 * which `lockId` sums up and the tests compare.
 */

export const SERIES_TEMPLATES = ["data-update"] as const;
export type SeriesTemplate = (typeof SERIES_TEMPLATES)[number];
export const SERIES_TEMPLATE_LABEL: Record<SeriesTemplate, string> = { "data-update": "Data update" };

/** Frames per scene (title, proof, takeaway, end) at 30 fps. */
export const PACES = {
  standard: { label: "Standard, 16 s", scenes: [120, 170, 100, 90] },
  brisk: { label: "Brisk, 12 s", scenes: [90, 120, 80, 70] },
} as const;
export type Pace = keyof typeof PACES;
export const TRANSITIONS = { pixel: "Pixel wipe", sweep: "Color sweep" } as const;
export type Transition = keyof typeof TRANSITIONS;

export type Series = { id: string; name: string; template: SeriesTemplate; kitId: string; pace: Pace; transition: Transition };

export const SCENES = ["title", "proof", "takeaway", "end"] as const;
export type SceneId = (typeof SCENES)[number];

/** Where a proof row's value came from: typed in, taken word for word from the sentence, or read from a source. */
export type RowFrom = "typed" | "sentence" | "read";
export type ProofRow = { label: string; value: string; href: string | null; from: RowFrom };
export type Slots = { kicker: string; line1: string; line2: string; source: string; rows: ProofRow[]; takeaway: string; url: string; ca: string };
export const MIN_ROWS = 3, MAX_ROWS = 4;
export const SLOT_MAX = { kicker: 40, line: 40, source: 48, label: 36, value: 24, takeaway: 120, url: 40, ca: 64 } as const;

/** The motion every scene shares: when its blocks start rising, how far apart, for how long. The composition reads these. */
export const MOTION = { lead: 6, delay: 4, stagger: 8, lineStagger: 4, dur: 24 } as const;
/** A transition covers the frame from 22 frames before a cut and is gone 26 frames after it. */
export const WIPE = { before: 22, after: 26 } as const;

export type Timeline = { frames: number; scenes: { id: SceneId; from: number; to: number; key: number }[]; cuts: number[] };

export function timeline(pace: Pace): Timeline {
  const d = PACES[pace].scenes;
  let at = 0;
  const scenes = SCENES.map((id, i) => {
    const from = at;
    at += d[i];
    // The key frame: late in the scene, after every entrance, before the next transition begins.
    return { id, from, to: at, key: i < SCENES.length - 1 ? at - WIPE.before - 6 : at - 8 };
  });
  return { frames: at, scenes, cuts: scenes.slice(1).map((s) => s.from) };
}

/** One text slot as drawn: a BvText with its entrance order (0 first). `fill` is a gradient in kit colors. */
export type SeriesText = BvText & { order: number; slot: string; fill?: string[]; align: "left" | "right" | "center" };
export type SeriesScene = { texts: SeriesText[]; logos: BvLogo[]; rules: Rect[]; card: string[] | null; boxes: Record<string, Rect> };
export type SeriesPlan = {
  series: Series;
  width: number;
  height: number;
  fps: number;
  frames: number;
  ground: string;
  text: string;
  accent: string;
  extra: string;
  /** The accent line's fill and the takeaway card: the kit's accent to its extra when both read, else the accent. */
  sunset: string[];
  timeline: Timeline;
  scenes: Record<SceneId, SeriesScene>;
  /** Same for every video of the series in this format: boxes, timings and the transition, hashed. */
  lockId: string;
  checks: Check[];
  /** Why a slot was refused, one line per slot, each starting with the slot's name. */
  reasons: string[];
  pass: boolean;
};

const r1 = (v: number) => Math.round(v * 10) / 10;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Rect, b: Rect) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const SAFE_OF: Record<BvFormatId, string> = { "16x9": "post-16x9", square: "square", story: "story" };

/** A short stable hash (FNV-1a) of the locked parts of a plan. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/** The largest size on the ladder at which every text fits the width on one line, or null. */
function step(texts: string[], ladder: number[], w: number, font: FontKey, ls: number) {
  return ladder.find((s) => texts.every((t) => measure(t, s, font, ls) <= w)) ?? null;
}

/** About how many characters to cut so `text` fits `w` at `size`. */
function over(text: string, size: number, w: number, font: FontKey, ls: number) {
  const each = measure(text, size, font, ls) / Math.max(1, [...text].length);
  return Math.max(1, Math.ceil((measure(text, size, font, ls) - w) / each));
}

/** A single line in a fixed box: left, right or centered inside it, top-aligned. */
function line(slot: string, text: string, box: Rect, size: number, o: { font: FontKey; weight: number; ls: number; lh: number; color: string; align: SeriesText["align"]; order: number; fill?: string[]; mono?: boolean }): SeriesText {
  const w = measure(text, size, o.font, o.ls);
  const x = o.align === "left" ? box.x : o.align === "right" ? box.x + box.w - w : box.x + (box.w - w) / 2;
  const lines: BvLine[] = text ? [{ text, x: r1(x), y: r1(box.y) }] : [];
  return { role: slot, slot, lines, size, lh: o.lh, ls: o.ls, font: o.font, weight: o.weight, color: o.color, mono: o.mono, box: { x, y: box.y, w, h: size * o.lh }, order: o.order, align: o.align, fill: o.fill };
}

function http(u: string) {
  try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.hostname.replace(/^www\./, "") : null; } catch { return null; }
}

/** Plans one video of a series: every slot in its locked box, the checks on each scene's key frame. Pure. */
export function planSeries(kit: Kit, series: Series, slots: Slots, format: BvFormatId = "16x9"): SeriesPlan {
  const fmt = BV_FORMATS.find((f) => f.id === format) ?? BV_FORMATS[0];
  const W = fmt.width, H = fmt.height;
  const sa = FORMATS.find((f) => f.id === SAFE_OF[fmt.id])!.safe;
  const S: Rect = { x: sa.left * W, y: sa.top * H, w: W * (1 - sa.left - sa.right), h: H * (1 - sa.top - sa.bottom) };
  const k = S.w / 1690; // sizes are designed for the 16:9 safe width and scale with it
  const L = (ladder: number[]) => ladder.map((v) => Math.round(v * k));
  const pair = textPair(kit), ground = pair.ground, ink = pair.text;
  const accent = colorOf(kit, "accent") ?? ink, extra = colorOf(kit, "extra") ?? accent;
  const min = kit.rules.minTextContrast;
  const worst = (fg: string) => Math.min(contrast(fg, ground), ...[accent, extra].map((g) => contrast(hexToRgb(fg), blend(hexToRgb(g), hexToRgb(ground), GLOW_ALPHA))));
  const sunset = worst(accent) >= min ? (extra !== accent && worst(extra) >= min ? [accent, extra] : [accent]) : [ink];
  // The takeaway card: the accent to the extra, else the accent, the extra or the text color alone, the first that a kit
  // color reads on at the kit's minimum; its words take that color. If none does, the contrast check refuses it.
  const inkOn = (stops: string[]) => [ground, ink, ...palette(kit)].map((c) => ({ c, r: Math.min(...stops.map((s) => contrast(c, s))) })).sort((a, b) => b.r - a.r)[0];
  const cards = [[accent, extra], [accent], [extra], [ink]].map((c) => [...new Set(c)]);
  const card = cards.find((c) => inkOn(c).r >= min) ?? cards[0];
  const cardInk = inkOn(card);
  const reasons: string[] = [];
  const tooLong = (name: string, text: string, ladder: number[], w: number, font: FontKey, ls: number) => reasons.push(`${name} is too long for this series: cut about ${over(text, ladder[ladder.length - 1], w, font, ls)} characters`);
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const sl = { ...slots, kicker: clean(slots.kicker).toUpperCase(), line1: clean(slots.line1), line2: clean(slots.line2), source: clean(slots.source).toUpperCase(), takeaway: clean(slots.takeaway), url: clean(slots.url), ca: clean(slots.ca), rows: slots.rows.map((r) => ({ ...r, label: clean(r.label), value: r.value.trim(), href: r.href?.trim() || null })).filter((r) => r.label || r.value) };

  /* ---------- the locked grid ---------- */
  const logoH = Math.round(56 * k), aspect = kit.logo.aspect || 1;
  const logoW = Math.min(logoH * aspect, logoH * 3);
  const topLogo: BvLogo = { role: "kit", src: kit.logo.src, aspect, rect: { x: S.x, y: S.y, w: logoW, h: logoW / aspect }, tile: null };
  const kickLadder = L([28, 24, 20]), kickLH = 1.25;
  const kickX = S.x + logoW + kit.rules.logoClearSpace * topLogo.rect.h + 14 * k;
  const kickBox: Rect = { x: kickX, y: S.y + (topLogo.rect.h - kickLadder[0] * kickLH) / 2, w: S.x + S.w - kickX, h: kickLadder[0] * kickLH };
  const kickCardBox: Rect = { ...kickBox, x: S.x, w: S.w };
  const headLadder = L([156, 136, 118, 100]), headLH = 1.04, headLS = -0.045;
  const headW = S.w * (W > H ? 0.9 : 1);
  const h1Box: Rect = { x: S.x, y: S.y + S.h * 0.34, w: headW, h: headLadder[0] * headLH };
  const h2Box: Rect = { ...h1Box, y: h1Box.y + headLadder[0] * headLH };
  const tableTop = S.y + S.h * 0.24, rowH = (S.y + S.h - tableTop) / MAX_ROWS;
  const labLadder = L([44, 38, 32]), valLadder = L([76, 64, 54]), srcSize = Math.round(26 * k);
  const labW = S.w * 0.52, valW = S.w * 0.44;
  const rowBox = (i: number) => {
    const top = tableTop + i * rowH;
    return {
      label: { x: S.x, y: top + rowH * 0.5 - labLadder[0] * 0.95, w: labW, h: labLadder[0] * 1.2 },
      src: { x: S.x, y: top + rowH * 0.5 + labLadder[0] * 0.35, w: labW, h: srcSize * 1.3 },
      value: { x: S.x + S.w - valW, y: top + (rowH - valLadder[0] * 1.1) / 2, w: valW, h: valLadder[0] * 1.1 },
      rule: { x: S.x, y: top + rowH - 1, w: S.w, h: 1 },
    };
  };
  const takeLadder = L([96, 84, 72, 62]), takeLH = 1.12;
  const takeBox: Rect = { x: S.x, y: S.y + S.h * 0.28, w: S.w * (W > H ? 0.86 : 1), h: S.h * 0.62 };
  const endLogoH = Math.round(180 * k);
  const endLogoW = Math.min(endLogoH * aspect, S.w * 0.5);
  const endLogo: BvLogo = { role: "kit", src: kit.logo.src, aspect, rect: { x: (W - endLogoW) / 2, y: S.y + S.h * 0.3, w: endLogoW, h: endLogoW / aspect }, tile: null };
  const urlLadder = L([40, 34, 28]);
  const urlBox: Rect = { x: S.x, y: endLogo.rect.y + endLogo.rect.h + kit.rules.logoClearSpace * endLogo.rect.h + 16 * k, w: S.w, h: urlLadder[0] * 1.3 };
  const caLadder = L([26, 22, 19]);
  const caBox: Rect = { x: S.x, y: urlBox.y + urlBox.h + 26 * k, w: S.w, h: caLadder[0] * 1.3 + 24 * k };
  const ownBox: Rect = { x: S.x + S.w * 0.08, y: caBox.y + caBox.h + 26 * k, w: S.w * 0.84, h: Math.round(24 * k) * 1.35 * 2 + 30 * k };

  /* ---------- scene 1: kicker, then the headline on two lines ---------- */
  if (!sl.kicker) reasons.push("Write a kicker, the small label on top");
  if (!sl.line1 || !sl.line2) reasons.push("Write both headline lines; the second is drawn in the accent");
  const kick = (text: string, box: Rect, color: string, name = "The kicker") => {
    const s = step([text], kickLadder, box.w, "mono", 0.16);
    if (s === null && text) tooLong(name, text, kickLadder, box.w, "mono", 0.16);
    return line("kicker", text, box, s ?? kickLadder[kickLadder.length - 1], { font: "mono", weight: 500, ls: 0.16, lh: kickLH, color, align: "left", order: 0, mono: true });
  };
  const hs = step([sl.line1, sl.line2], headLadder, headW, kit.type.display, headLS);
  if (hs === null) for (const [n, t] of [["Headline line 1", sl.line1], ["Headline line 2", sl.line2]] as const) if (measure(t, headLadder[headLadder.length - 1], kit.type.display, headLS) > headW) tooLong(n, t, headLadder, headW, kit.type.display, headLS);
  const hSize = hs ?? headLadder[headLadder.length - 1];
  const head = { font: kit.type.display, weight: 800, ls: headLS, lh: headLH, align: "left" as const };
  const title: SeriesScene = {
    logos: [topLogo], rules: [], card: null,
    texts: [
      kick(sl.kicker, kickBox, ink),
      line("line1", sl.line1, h1Box, hSize, { ...head, color: ink, order: 1 }),
      line("line2", sl.line2, h2Box, hSize, { ...head, color: sunset[0], fill: sunset.length > 1 ? sunset : undefined, order: 2 }),
    ],
    boxes: { logo: topLogo.rect, kicker: kickBox, line1: h1Box, line2: h2Box },
  };

  /* ---------- scene 2: the proof table ---------- */
  if (sl.rows.length < MIN_ROWS || sl.rows.length > MAX_ROWS) reasons.push(`A proof table has ${MIN_ROWS} or ${MAX_ROWS} rows; this one has ${sl.rows.length}`);
  sl.rows.forEach((r, i) => {
    if (!r.label || !r.value) reasons.push(`Row ${i + 1} needs both a label and a value`);
    if (r.href && !http(r.href)) reasons.push(`Row ${i + 1}'s source is not a web link`);
  });
  const rows = sl.rows.slice(0, MAX_ROWS);
  const ls_ = step(rows.map((r) => r.label), labLadder, labW, kit.type.text, -0.01);
  const vs = step(rows.map((r) => r.value), valLadder, valW, kit.type.display, -0.03);
  if (ls_ === null) rows.forEach((r, i) => { if (measure(r.label, labLadder[labLadder.length - 1], kit.type.text, -0.01) > labW) tooLong(`Row ${i + 1}'s label`, r.label, labLadder, labW, kit.type.text, -0.01); });
  if (vs === null) rows.forEach((r, i) => { if (measure(r.value, valLadder[valLadder.length - 1], kit.type.display, -0.03) > valW) tooLong(`Row ${i + 1}'s value`, r.value, valLadder, valW, kit.type.display, -0.03); });
  const proofTexts: SeriesText[] = [kick(sl.source || sl.kicker, kickBox, ink, sl.source ? "The source label" : "The kicker")];
  const proofBoxes: Record<string, Rect> = { logo: topLogo.rect, kicker: kickBox };
  const rules: Rect[] = [];
  for (let i = 0; i < MAX_ROWS; i++) {
    const b = rowBox(i);
    Object.assign(proofBoxes, { [`label${i}`]: b.label, [`value${i}`]: b.value, [`src${i}`]: b.src });
    const r = rows[i];
    if (!r) continue;
    rules.push(b.rule);
    proofTexts.push(line(`label${i}`, r.label, b.label, ls_ ?? labLadder[labLadder.length - 1], { font: kit.type.text, weight: 500, ls: -0.01, lh: 1.2, color: ink, align: "left", order: 1 + i }));
    proofTexts.push(line(`value${i}`, r.value, b.value, vs ?? valLadder[valLadder.length - 1], { font: kit.type.display, weight: 800, ls: -0.03, lh: 1.1, color: ink, align: "right", order: 1 + i }));
    const host = r.href ? http(r.href) : null;
    if (host) proofTexts.push(line(`src${i}`, `↗ ${host}`.slice(0, 44), b.src, srcSize, { font: "mono", weight: 400, ls: 0.04, lh: 1.3, color: ink, align: "left", order: 1 + i, mono: true }));
  }
  const proof: SeriesScene = { logos: [topLogo], rules, card: null, texts: proofTexts, boxes: proofBoxes };

  /* ---------- scene 3: one takeaway on the full-bleed card ---------- */
  if (!sl.takeaway) reasons.push("Write the takeaway, one sentence");
  let tSize: number | null = null, tLines: string[] = [];
  for (const s of takeLadder) {
    const ls = wrap(sl.takeaway, s, takeBox.w, kit.type.display, -0.03);
    if (ls.length <= 3 && ls.length * s * takeLH <= takeBox.h && ls.every((l) => measure(l, s, kit.type.display, -0.03) <= takeBox.w)) { tSize = s; tLines = ls; break; }
  }
  if (tSize === null && sl.takeaway) reasons.push(`The takeaway is too long for this series: keep it to three lines (about ${Math.floor(sl.takeaway.length * 0.8)} characters or fewer)`);
  const tS = tSize ?? takeLadder[takeLadder.length - 1];
  if (!tLines.length && sl.takeaway) tLines = wrap(sl.takeaway, tS, takeBox.w, kit.type.display, -0.03);
  const takeText: SeriesText = { role: "takeaway", slot: "takeaway", lines: tLines.map((t, i) => ({ text: t, x: r1(takeBox.x), y: r1(takeBox.y + i * tS * takeLH) })), size: tS, lh: takeLH, ls: -0.03, font: kit.type.display, weight: 800, color: cardInk.c, box: { x: takeBox.x, y: takeBox.y, w: Math.max(0, ...tLines.map((l) => measure(l, tS, kit.type.display, -0.03))), h: tLines.length * tS * takeLH }, order: 1, align: "left" };
  const takeaway: SeriesScene = { logos: [], rules: [], card, texts: [kick(sl.kicker, kickCardBox, cardInk.c), takeText], boxes: { kicker: kickCardBox, takeaway: takeBox } };

  /* ---------- scene 4: the end card ---------- */
  const own = kit.rules.own;
  const endTexts: SeriesText[] = [];
  const center = (slot: string, text: string, box: Rect, ladder: number[], o: { font: FontKey; weight: number; ls: number; lh: number; color: string; order: number; mono?: boolean }) => {
    const s = step([text], ladder, box.w, o.font, o.ls);
    if (s === null) tooLong(slot === "url" ? "The link" : "The contract address", text, ladder, box.w, o.font, o.ls);
    endTexts.push(line(slot, text, box, s ?? ladder[ladder.length - 1], { ...o, align: "center" }));
  };
  if (sl.url) center("url", sl.url, urlBox, urlLadder, { font: "mono", weight: 500, ls: 0.02, lh: 1.3, color: sunset[0], order: 1, mono: true });
  if (sl.url && !http(`https://${sl.url.replace(/^https?:\/\//, "")}`)) reasons.push("The link is not a web address");
  if (sl.ca && !/^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(sl.ca)) reasons.push("The CA is not a contract address (0x… or a Solana address)");
  if (sl.ca) center("ca", sl.ca, { ...caBox, y: caBox.y + 12 * k, h: caLadder[0] * 1.3 }, caLadder, { font: "mono", weight: 500, ls: 0.02, lh: 1.3, color: ink, order: 2, mono: true });
  const ownLines = [own?.handle ? `@${own.handle.replace(/^@+/, "")}` : "", own?.disclaimer?.trim() ?? ""].filter(Boolean).join("  ·  ");
  if (ownLines) {
    const s = Math.round(24 * k), ls = wrap(ownLines, s, ownBox.w, kit.type.text, 0).slice(0, 2);
    endTexts.push({ role: "own", slot: "own", lines: ls.map((t, i) => ({ text: t, x: r1(ownBox.x + (ownBox.w - measure(t, s, kit.type.text, 0)) / 2), y: r1(ownBox.y + i * s * 1.35) })), size: s, lh: 1.35, ls: 0, font: kit.type.text, weight: 400, color: ink, box: { x: ownBox.x, y: ownBox.y, w: ownBox.w, h: ls.length * s * 1.35 }, order: 3, align: "center" });
  }
  const end: SeriesScene = { logos: [endLogo], rules: [], card: null, texts: endTexts, boxes: { logo: endLogo.rect, url: urlBox, ca: caBox, own: ownBox } };

  const scenes = { title, proof, takeaway, end };
  const tl = timeline(series.pace);
  const lockId = hash(JSON.stringify({ t: series.template, tr: series.transition, f: format, tl, b: SCENES.map((id) => scenes[id].boxes) }));
  const checks = checksFor(kit, scenes, tl, S, { W, ground, ink, cardInk: cardInk.c, card, worst, min, reasons: [...new Set(reasons)], slots: sl });
  return { series, width: W, height: H, fps: 30, frames: tl.frames, ground, text: ink, accent, extra, sunset, timeline: tl, scenes, lockId, checks, reasons: [...new Set(reasons)], pass: checks.every((c) => c.pass) };
}

function checksFor(kit: Kit, scenes: Record<SceneId, SeriesScene>, tl: Timeline, safe: Rect, c: { W: number; ground: string; ink: string; cardInk: string; card: string[]; worst: (fg: string) => number; min: number; reasons: string[]; slots: Slots }): Check[] {
  const key = (id: SceneId) => tl.scenes.find((s) => s.id === id)!.key;
  const note = `on frames ${tl.scenes.map((s) => s.key).join(", ")}`;
  const fail = (name: string, detail: string, onFail: Check["onFail"] = "re-plan"): Check => ({ name, pass: false, onFail, detail });
  const out: Check[] = [];

  const badLogo = SCENES.find((id) => scenes[id].logos.some((l) => l.src !== kit.logo.src || Math.abs(l.rect.w / l.rect.h - (kit.logo.aspect || 1)) > 0.01));
  const shows = logoCheck(kit, c.ground);
  out.push(badLogo ? fail("Logo", `the logo is changed on frame ${key(badLogo)}`, "discard") : !shows.pass ? fail("Logo", shows.detail, "discard") : { name: "Logo", pass: true, onFail: "discard", detail: `the kit's own file, at its own proportions, ${note}` });

  const clearMiss = SCENES.find((id) => scenes[id].logos.some((l) => {
    const pad = kit.rules.logoClearSpace * l.rect.h;
    const zone = { x: l.rect.x - pad, y: l.rect.y - pad, w: l.rect.w + 2 * pad, h: l.rect.h + 2 * pad };
    return scenes[id].texts.some((t) => t.lines.length && overlaps(t.box, zone));
  }));
  out.push(clearMiss ? fail("Clear space", `text enters the logo's clear space on frame ${key(clearMiss)}`) : { name: "Clear space", pass: true, onFail: "re-plan", detail: `${kit.rules.logoClearSpace} × logo height kept clear ${note}` });

  const kitColors = new Set(palette(kit));
  const used = SCENES.flatMap((id) => [...scenes[id].texts.flatMap((t) => [t.color, ...(t.fill ?? [])]), ...(scenes[id].card ?? [])]);
  const odd = [...new Set(used.map((x) => x.toUpperCase()).filter((x) => !kitColors.has(x)))];
  out.push(odd.length ? fail("Colors", `${odd.join(", ")} is not in the kit`, "discard") : { name: "Colors", pass: true, onFail: "discard", detail: `only the kit's ${kitColors.size} colors` });

  // Contrast: words on the ground and its glows, and words on the takeaway card against each of its stops.
  const ratios = SCENES.flatMap((id) => scenes[id].texts.filter((t) => t.lines.length).flatMap((t) => (scenes[id].card ? c.card.map((s) => ({ id, t, r: contrast(t.color, s) })) : (t.fill ?? [t.color]).map((f) => ({ id, t, r: c.worst(f) })))));
  const low = ratios.sort((a, b) => a.r - b.r)[0];
  out.push(low && low.r < c.min ? fail("Contrast", `${low.t.slot} is ${low.r.toFixed(1)}:1 on frame ${key(low.id)}, the kit asks for ${c.min}:1`) : { name: "Contrast", pass: true, onFail: "re-plan", detail: `every word at least ${(low?.r ?? 21).toFixed(1)}:1, the takeaway card included (kit minimum ${c.min}:1)` });

  const outId = SCENES.find((id) => [...scenes[id].texts.filter((t) => t.lines.length).map((t) => t.box), ...scenes[id].logos.map((l) => l.rect)].some((r) => !inside(r, safe)));
  out.push(outId ? fail("Safe area", `something leaves the safe area on frame ${key(outId)}`) : { name: "Safe area", pass: true, onFail: "re-plan", detail: `words and logos inside the safe area ${note}` });

  out.push(c.reasons.length ? fail("Slots", c.reasons.join("; ")) : { name: "Slots", pass: true, onFail: "re-plan", detail: "every slot filled and in its locked box, on its size ladder" });

  // Figures: each row value is drawn exactly as entered, and the headline and takeaway keep their figures.
  const drawn = (slot: string) => SCENES.flatMap((id) => scenes[id].texts.filter((t) => t.slot === slot).map((t) => t.lines.map((l) => l.text).join(" ")))[0] ?? "";
  const rows = c.slots.rows.slice(0, MAX_ROWS);
  const bad = rows.findIndex((r, i) => drawn(`value${i}`) !== r.value);
  const figs = [...`${c.slots.line1} ${c.slots.line2} ${c.slots.takeaway}`.matchAll(FIGURE)].map((m) => m[0].trim()).filter((f) => /\d|\$/.test(f));
  const shown = `${drawn("line1")} ${drawn("line2")} ${drawn("takeaway")}`;
  const lost = figs.filter((f) => !shown.includes(f));
  out.push(bad >= 0 || lost.length ? fail("Figures", bad >= 0 ? `row ${bad + 1}'s value is not drawn as entered` : `${lost.join(", ")} is not shown as written`, "discard") : { name: "Figures", pass: true, onFail: "discard", detail: `${rows.length} values${figs.length ? ` and ${figs.length} figures` : ""} drawn exactly as entered` });

  if (kit.rules.own && (kit.rules.own.banned.length || kit.rules.own.disclaimer || kit.rules.own.handle || kit.rules.own.minLogo)) {
    const all = SCENES.flatMap((id) => scenes[id].texts.map((t) => t.lines.map((l) => l.text)));
    const misses = textRuleMisses(kit.rules.own, all, scenes.end.logos[0]?.rect.w ?? null, c.W);
    out.push(misses.length ? fail(OWN_RULES, misses.map((m) => m.detail).join("; "), "discard") : { name: OWN_RULES, pass: true, onFail: "re-plan", detail: "the kit's own rules hold on every frame checked" });
  }
  return out;
}

/* ---------- one sentence → slots ---------- */

const figuresOf = (s: string) => [...s.matchAll(FIGURE)].map((m) => m[0].trim()).filter((f) => /\d|\$/.test(f));
const normFig = (f: string) => f.replace(/\s+/g, "").replace(/,/g, "").toLowerCase();
/** Every figure in `out` appears in `source` (spaces and thousands separators ignored). */
export const keepsSourceFigures = (source: string, out: string) => { const ok = new Set(figuresOf(source).map(normFig)); return figuresOf(out).every((f) => ok.has(normFig(f))); };

export const emptySlots = (): Slots => ({ kicker: "", line1: "", line2: "", source: "", rows: [], takeaway: "", url: "", ca: "" });

/**
 * Slots drafted from one sentence without AI: the kicker from the kit name and the kind of news, the headline split
 * in two, one row per part of the sentence that carries a figure (the figure exactly as typed is the value), and the
 * support line as the takeaway. A starting point the writer edits.
 */
export function draftSlots(sentence: string, kitName: string): Slots {
  const p = parseAnnouncement(sentence);
  const two = balanced(p.headline, "display", -0.045);
  const items = updateItems(p.support ?? p.headline);
  const rows: ProofRow[] = [];
  for (const it of items) {
    const f = figuresOf(it)[0];
    if (!f || rows.length >= MAX_ROWS) continue;
    const label = it.replace(f, "").replace(/\s+/g, " ").replace(/^(is|are|at|to|by|of|now)\s+|\s+(is|are|at|to|by|of|now)$/gi, "").trim();
    rows.push({ label: label ? label[0].toUpperCase() + label.slice(1) : "Figure", value: f, href: null, from: "sentence" });
  }
  return {
    ...emptySlots(),
    kicker: `${kitName.trim() || "Update"} · ${badgeWord(sentence)}`.toUpperCase().slice(0, SLOT_MAX.kicker),
    line1: two ? two[0] : p.headline,
    line2: two ? two[1] : "",
    rows,
    takeaway: p.support ? p.support[0].toUpperCase() + p.support.slice(1) : "",
  };
}

export type SlotDraft = { kicker: string; line1: string; line2: string; rows: { label: string; value: string }[]; takeaway: string };

/**
 * An AI draft made safe: a row is kept only when its value appears word for word in the sentence (so a value is never
 * written by the AI), and the kicker, headline, labels and takeaway may only use figures the sentence has. Lengths are
 * capped to the slot limits. Returns the slots and what was dropped.
 */
export function acceptDraft(sentence: string, d: SlotDraft): { slots: Slots; dropped: string[] } {
  const dropped: string[] = [];
  const text = (name: string, s: string, max: number) => {
    const v = s.replace(/\s+/g, " ").trim().slice(0, max);
    if (v && !keepsSourceFigures(sentence, v)) { dropped.push(`${name} changed a figure`); return ""; }
    return v;
  };
  const rows: ProofRow[] = [];
  for (const r of d.rows.slice(0, MAX_ROWS)) {
    const value = r.value.trim();
    if (!value || !sentence.includes(value)) { dropped.push(`a row whose value "${value}" is not in the sentence`); continue; }
    const label = text("a row label", r.label, SLOT_MAX.label);
    if (label) rows.push({ label, value: value.slice(0, SLOT_MAX.value), href: null, from: "sentence" });
  }
  return { slots: { ...emptySlots(), kicker: text("the kicker", d.kicker, SLOT_MAX.kicker).toUpperCase(), line1: text("headline line 1", d.line1, SLOT_MAX.line), line2: text("headline line 2", d.line2, SLOT_MAX.line), rows, takeaway: text("the takeaway", d.takeaway, SLOT_MAX.takeaway) }, dropped };
}
