import { blend, contrast, hexToRgb, luminance, type RGB } from "../color.ts";
import { formatById } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { fxBounds, logoLost, lostLogo, type Check, type ImageLayer, type Layer, type Layout, type Rect } from "../layout.ts";
import { OWN_RULES, ownRulesCheck, ruleMisses } from "../own-rules.ts";
import { flattenFrame, inflate, qrColors } from "./flatten.ts";
import { isDeviceKey } from "./devices.ts";
import { fillsFrame, isMaterialKey } from "./materials.ts";
import {
  absRect, ancestors, hasPaint, insideRect, overlaps, rootFrameOf, safeOf, type ChainSource, type Doc, type FrameNode, type Node, type Paint, type TextNode,
} from "./model.ts";
import { addNode, inAutoLayout, makeNode, moveNodes, reorder, reparent, resizeNode, updateNode } from "./ops.ts";

/**
 * The six brand checks of the studio, run live on every top-level frame of a design: Logo integrity, Clear space,
 * Color accuracy, Text contrast, Safe area and Text limits. They run on the frame's flattened Layout (what gets
 * exported). Text contrast is measured from what is really under the text, sampled across its box; an image or an
 * empty (transparent) frame counts as unknown, so both black and white are tried there. Each failed check names the
 * layers that cause it, for the canvas highlight and for Auto-fix.
 */

export type DesignCheck = Check & { nodes: string[] };
export type FrameReport = { frame: string; checks: DesignCheck[]; pass: boolean; passed: number };

const pass = (name: string, detail: string, onFail: Check["onFail"] = "re-plan"): DesignCheck => ({ name, pass: true, detail, onFail, nodes: [] });
const fail = (name: string, detail: string, nodes: string[], onFail: Check["onFail"] = "re-plan"): DesignCheck => ({ name, pass: false, detail, onFail, nodes });

const shortSide = (f: FrameNode) => Math.min(f.w, f.h);
/** The smallest type a frame may carry, so text stays readable in the feed. */
export const minTextSize = (f: FrameNode) => Math.max(11, Math.round(shortSide(f) * 0.018));
export const headlineLimit = (f: FrameNode) => (f.format ? formatById(f.format)?.maxChars ?? 64 : 80);

// ---- what is under a point -------------------------------------------------------------------------------------

function gradientAlpha(x: Extract<Layer, { type: "gradient" }>, px: number, py: number): number {
  const r = x.rect;
  let t: number;
  if (x.dir === "x") t = (px - r.x) / r.w;
  else if (x.dir === "y") t = (py - r.y) / r.h;
  else t = Math.hypot((px - (r.x + r.w / 2)) / (r.w / 2), (py - (r.y + r.h / 2)) / (r.h / 2));
  if (t < 0 || t > 1) return x.dir === "r" ? 0 : t < 0 ? x.stops[0][1] : x.stops[x.stops.length - 1][1];
  for (let i = 1; i < x.stops.length; i++) {
    const [o1, a1] = x.stops[i - 1], [o2, a2] = x.stops[i];
    if (t <= o2) return o2 === o1 ? a2 : a1 + ((t - o1) / (o2 - o1)) * (a2 - a1);
  }
  return x.stops[x.stops.length - 1][1];
}

const covers = (x: Layer, px: number, py: number) => {
  if (!("rect" in x)) return false;
  const r = x.rect;
  if (x.type === "fill" && x.shape === "circle") return ((px - r.x - r.w / 2) / (r.w / 2)) ** 2 + ((py - r.y - r.h / 2) / (r.h / 2)) ** 2 <= 1;
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
};

/** The color at a point below layer `below`, with every unknown pixel (image, logo, transparent canvas) set to `unknown`. */
function colorUnder(layers: Layer[], below: number, px: number, py: number, unknown: RGB): RGB {
  let c: RGB = unknown;
  for (let i = 0; i < below; i++) {
    const x = layers[i];
    if (("hidden" in x && x.hidden) || !covers(x, px, py)) continue;
    if (x.type === "fill") c = blend(hexToRgb(x.color), c, x.opacity);
    else if (x.type === "gradient") c = blend(hexToRgb(x.color), c, gradientAlpha(x, px, py));
    else if (x.type === "image") c = blend(unknown, c, x.opacity);
    else if (x.type === "logo") c = unknown;
    else if (x.type === "qr") c = hexToRgb(x.light);
  }
  return c;
}

/** What is under a layer's box, sampled on a grid: at each point, the color over black and over white where it is unknown. */
function samplesUnder(l: Layout, index: number, box: Rect): [RGB, RGB][] {
  return Array.from({ length: 28 }, (_, n) => {
    const px = box.x + box.w * (0.04 + (0.92 * (n % 7)) / 6), py = box.y + box.h * (0.12 + (0.76 * Math.floor(n / 7)) / 3);
    return [colorUnder(l.layers, index, px, py, [0, 0, 0]), colorUnder(l.layers, index, px, py, [255, 255, 255])];
  });
}

/** The lowest contrast of `color` text over everything under its box (both unknown extremes). */
export function worstContrastUnder(l: Layout, index: number, box: Rect, color: string): number {
  const fg = hexToRgb(color);
  return Math.min(...samplesUnder(l, index, box).flat().map((under) => contrast(fg, under)));
}

/** A text's worst contrast: for a color sweep, the worst of every color in it (each part of the words must read). */
export function textContrast(l: Layout, i: number): number {
  const x = l.layers[i];
  if (x.type !== "text") return Infinity;
  return Math.min(...(x.block.sweep ?? [x.block.color]).map((c) => worstContrastUnder(l, i, x.block.box, c)));
}

// ---- the six checks --------------------------------------------------------------------------------------------

export function checkFrame(d: Doc, kit: Kit, frameId: string): FrameReport {
  const { layout: l, owners, frame } = flattenFrame(d, kit, frameId);
  const node = (i: number) => (owners[i] ? d.nodes[owners[i]!] : null);
  const idx = (t: Layer["type"]) => l.layers.map((x, i) => (x.type === t ? i : -1)).filter((i) => i >= 0);
  const texts = idx("text"), logos = idx("logo"), qrs = idx("qr");
  // The kit's own material is a background, like a drawn one; any other picture has to keep clear of the logo.
  // So is a brand material layer (materials.ts), which is drawn in the kit's colors.
  const images = idx("image").filter((i) => { const src = (l.layers[i] as ImageLayer).src; return isDeviceKey(src) || (!src.startsWith("/materials/") && !isMaterialKey(src)); });
  // A turned layer counts with the box it really covers (update 37).
  const rectOf = (i: number) => { const x = l.layers[i]; return x.type === "text" ? fxBounds(inkBox(x), x.fx) : fxBounds((x as Extract<Layer, { rect: Rect }>).rect, "fx" in x ? x.fx : undefined); };
  const checks: DesignCheck[] = [];

  // 1. Logo integrity: the kit file at the kit's own ratio.
  const bent = logos.filter((i) => Math.abs(rectOf(i).w / rectOf(i).h - kit.logo.aspect) > kit.logo.aspect * 0.01);
  // Lost on what is under it: over a picture nobody can tell, so only a ground that hides it either way counts.
  const under = logos.map((i) => ({ i, lost: samplesUnder(l, i, rectOf(i)).filter((s) => s.every((c) => logoLost(kit.logo.ink, c))) })).filter((x) => x.lost.length > 14);
  checks.push(bent.length
    ? fail("Logo integrity", "the logo is stretched off the kit's ratio", bent.map((i) => owners[i]!), "discard")
    : under.length ? fail("Logo integrity", lostLogo(luminance(under[0].lost[0][0]) < 0.18), under.map((x) => owners[x.i]!), "discard")
    : pass("Logo integrity", logos.length ? `kit file at its own ratio ${kit.logo.aspect.toFixed(2)}, not redrawn` : "no logo in this frame (the kit file is the only logo allowed)", "discard"));

  // 2. Clear space: no text, picture, code or other logo inside a logo's clear space; no text over the proof QR.
  const clearBad = new Set<string>();
  let clearWhy = "";
  for (const li of logos) {
    const r = rectOf(li), clear = inflate(r, kit.rules.logoClearSpace * r.h);
    for (const i of [...texts, ...qrs, ...images, ...logos]) {
      if (i === li || !overlaps(rectOf(i), clear)) continue;
      clearBad.add(owners[i]!);
      clearWhy ||= `${l.layers[i].type === "text" ? "text" : l.layers[i].type === "qr" ? "the proof QR" : l.layers[i].type === "image" ? (node(i)?.type === "device" ? "a device" : "an image") : "another logo"} enters the logo's clear space`;
    }
  }
  for (const qi of qrs) for (const ti of texts) if (overlaps(rectOf(ti), rectOf(qi))) { clearBad.add(owners[ti]!); clearWhy ||= "text covers the proof QR"; }
  for (const [a, b] of textOverlaps(l, owners)) { clearBad.add(a); clearBad.add(b); clearWhy ||= "two text layers overlap"; }
  checks.push(clearBad.size ? fail("Clear space", clearWhy, [...clearBad]) : pass("Clear space", logos.length ? `${kit.rules.logoClearSpace} × logo height kept clear` : "nothing to keep clear"));

  // 3. Color accuracy: every paint is a role this kit has, so every flat area is an exact kit value.
  const off: string[] = [];
  for (const id of [frameId, ...descendantsOf(d, frameId)]) {
    const n = d.nodes[id];
    if (n.hidden) continue;
    for (const p of paintsOf(n)) if (!hasPaint(kit, p)) { off.push(id); break; }
  }
  checks.push(off.length
    ? fail("Color accuracy", `${off.length} layer${off.length > 1 ? "s use a color" : " uses a color"} this kit does not have`, off, "discard")
    : pass("Color accuracy", "every color is an exact kit value", "discard"));

  // 4. Text contrast, from what is really under each text block (and the QR's own pair).
  let low: { id: string; ratio: number } | null = null;
  const lowIds: string[] = [];
  for (const i of texts) {
    const x = l.layers[i];
    if (x.type !== "text") continue;
    const r = textContrast(l, i);
    if (r < kit.rules.minTextContrast) { lowIds.push(owners[i]!); if (!low || r < low.ratio) low = { id: owners[i]!, ratio: r }; }
  }
  const qc = qrColors(kit);
  if (qrs.length && qc.ratio < 3) lowIds.push(...qrs.map((i) => owners[i]!));
  // A shape or picture painted over text hides it, whatever is under it.
  const covered: { cover: string; text: string }[] = [];
  for (const i of texts) {
    const x = l.layers[i];
    if (x.type !== "text") continue;
    for (let j = i + 1; j < l.layers.length; j++) {
      const y = l.layers[j];
      const strength = y.type === "fill" || y.type === "image" ? y.opacity : y.type === "gradient" ? Math.max(...y.stops.map((s) => s[1])) : 0;
      if (strength > 0.15 && owners[j] && owners[j] !== owners[i] && overlaps(rectOf(j), x.block.box)) covered.push({ cover: owners[j]!, text: owners[i]! });
    }
  }
  // Text that does not read over a material layer painted under it.
  const busy: { text: string; material: string }[] = [];
  for (const i of texts) {
    const x = l.layers[i];
    if (x.type !== "text" || !lowIds.includes(owners[i]!)) continue;
    // From the words down: the first material met is the one they sit on, and a solid shape under all of them hides the rest.
    for (let j = i - 1; j >= 0; j--) {
      const y = l.layers[j];
      if (y.type === "fill" && y.shape === "rect" && y.opacity >= 0.9 && insideRect(x.block.box, rectOf(j), 1)) break;
      if (y.type === "image" && isMaterialKey(y.src) && y.opacity > 0.15 && owners[j] && overlaps(rectOf(j), x.block.box)) { busy.push({ text: owners[i]!, material: owners[j]! }); break; }
    }
  }
  if (covered.length) {
    const c = d.nodes[covered[0].cover];
    checks.push(fail("Text contrast", `"${c?.name ?? "a layer"}" covers text`, [...new Set(covered.flatMap((x) => [x.cover, x.text]))], "scrim"));
  } else if (busy.length) {
    // A material is busy by design: no kit color reads over every part of it, so the text needs a scrim or the material moves.
    const t = d.nodes[busy[0].text] as TextNode, m = d.nodes[busy[0].material];
    checks.push(fail("Text contrast", `"${t.text.slice(0, 24)}" sits on the ${m?.type === "device" ? m.name : `busy ${m?.name ?? "material"}`}: give it a scrim or move the ${m?.type === "device" ? "device" : "material"}`, [...new Set(busy.flatMap((x) => [x.text, x.material]))], "scrim"));
  } else if (lowIds.length) {
    const t = low ? d.nodes[low.id] as TextNode : null;
    checks.push(fail("Text contrast", low ? `"${(t?.text ?? "").slice(0, 24)}" is ${low.ratio.toFixed(2)}:1 over what is under it (kit minimum ${kit.rules.minTextContrast}:1)` : "the kit's text and ground are too close for the proof QR to scan", lowIds, "scrim"));
  } else if (texts.length) {
    const min = Math.min(...texts.map((i) => { const x = l.layers[i]; return x.type === "text" ? textContrast(l, i) : Infinity; }));
    checks.push(pass("Text contrast", `lowest ${min.toFixed(2)}:1, measured under every text (kit minimum ${kit.rules.minTextContrast}:1)`, "scrim"));
  } else checks.push(pass("Text contrast", "no text in this frame", "scrim"));

  // 5. Safe area: text, logo and proof QR inside the frame's safe area.
  const safe = safeOf(frame);
  const outside = [...texts, ...logos, ...qrs].filter((i) => !insideRect(rectOf(i), safe, 1));
  checks.push(outside.length
    ? fail("Safe area", `${labelOf(node(outside[0]))} outside the safe area`, outside.map((i) => owners[i]!))
    : pass("Safe area", frame.format ? "text, logo and proof QR inside the format's safe area" : "text, logo and proof QR inside the safe area (5% margin)"));

  // 6. Text limits: the headline fits the format's limit; no type below the readable minimum; chain figures intact.
  const limit = headlineLimit(frame), min = minTextSize(frame);
  const heads = texts.map((i) => node(i) as TextNode).filter((t) => t?.role === "headline");
  const long = heads.filter((t) => t.text.replace(/\s+/g, " ").trim().length > limit);
  const tiny = texts.map((i) => node(i) as TextNode).filter((t) => t && t.size < min - 0.01);
  const tampered = texts.map((i) => node(i) as TextNode).filter((t) => t?.source && !figureIntact(t.text, t.source));
  if (tampered.length) checks.push(fail("Text limits", "a figure read from the chain was changed", tampered.map((t) => t.id), "discard"));
  else if (long.length) checks.push(fail("Text limits", `headline ${long[0].text.trim().length}/${limit} characters`, long.map((t) => t.id), "discard"));
  else if (tiny.length) checks.push(fail("Text limits", `type below ${min} px is too small to read in the feed`, tiny.map((t) => t.id), "discard"));
  else checks.push(pass("Text limits", heads.length ? `headline ${Math.max(...heads.map((t) => t.text.trim().length))}/${limit} characters, type ${min} px or larger` : `type ${min} px or larger`, "discard"));

  // 7. The team's own rules (update 40), when the kit has any. Auto-fix repairs the safe ones (the line, the logo size).
  const own = ownRulesCheck(kit, l);
  if (own) checks.push({ ...own, nodes: own.pass ? [] : texts.map((i) => owners[i]).filter((x): x is string => !!x) });

  const passed = checks.filter((c) => c.pass).length;
  return { frame: frameId, checks, pass: passed === checks.length, passed };
}

/**
 * The safe repairs of the team's own rules: the kit's line goes at the end of the lowest body text (or the lowest
 * text), and a logo under the minimum width grows to it. Banned words and the handle are left to the person.
 */
function ownRulesFix(d: Doc, kit: Kit, frameId: string): Doc {
  let out = d;
  const own = kit.rules.own!;
  const frame = out.nodes[frameId] as FrameNode;
  const inFrame = descendantsOf(out, frameId).map((id) => out.nodes[id]).filter((n) => !n.hidden);
  for (const m of ruleMisses(own, flattenFrame(out, kit, frameId).layout)) {
    if (m.rule === "disclaimer") {
      const texts = inFrame.filter((n): n is TextNode => n.type === "text" && !n.source);
      const low = (n: TextNode) => absRect(out, n.id).y + absRect(out, n.id).h;
      const t = [...texts.filter((n) => n.role === "body"), ...texts].sort((a, b) => Number(b.role === "body") - Number(a.role === "body") || low(b) - low(a))[0];
      if (t) {
        // The longer line gets the room to the safe area's right edge, so it adds a line rather than a column.
        const fr = absRect(out, frameId), sa = safeOf(frame), r = absRect(out, t.id);
        const now = t.text.trim();
        const w = Math.max(t.w, fr.x + sa.x + sa.w - r.x);
        out = updateNode(out, kit, t.id, { text: `${now}${/[.!?]$/.test(now) ? "" : "."} ${own.disclaimer}`, w } as Partial<TextNode>);
      }
    }
    if (m.rule === "logo") {
      const w = (own.minLogo / 100) * frame.w * 1.001;
      for (const n of inFrame) if (n.type === "logo" && n.w < w) out = updateNode(out, kit, n.id, { w, h: w / kit.logo.aspect });
    }
  }
  return out;
}

/**
 * The box a text's letters take, measured as the layout engine measures its plans: from 0.8 × the type size above
 * the first baseline to 0.2 × below the last. The editing box is a little taller (room for accents and descenders),
 * so the checks use this one: a plan that passed in the engine passes here, and the line spacing around a text
 * never counts as the text itself.
 */
function inkBox(x: Extract<Layer, { type: "text" }>): Rect {
  const s = x.block.size, b = x.block.box, ls = x.block.lines;
  if (!ls.length) return b;
  const top = ls[0].y - s * 0.8, bottom = ls[ls.length - 1].y + s * 0.2;
  return { x: b.x, y: top, w: b.w, h: Math.max(1, bottom - top) };
}

/** Pairs of text layers (owner ids) whose letters overlap: one text written over another. */
export function textOverlaps(l: Layout, owners: (string | null)[]): [string, string][] {
  const out: [string, string][] = [];
  const ts = l.layers.flatMap((x, i) => (x.type === "text" && owners[i] ? [{ id: owners[i]!, r: inkBox(x) }] : []));
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    if (ts[i].id !== ts[j].id && overlaps(ts[i].r, ts[j].r)) out.push([ts[i].id, ts[j].id]);
  }
  return out;
}

export const figureIntact =(text: string, s: ChainSource) => (s.kind === "figure" ? text.includes(s.figure) : text.includes("lumeo.technology/p/"));

const labelOf = (n: Node | null) => (!n ? "a layer" : n.type === "text" ? "text" : n.type === "logo" ? "the logo" : n.type === "qr" ? "the proof QR" : n.name);

function descendantsOf(d: Doc, id: string): string[] {
  const n = d.nodes[id];
  return n?.type === "frame" ? n.children.flatMap((c) => [c, ...descendantsOf(d, c)]) : [];
}

function paintsOf(n: Node): Paint[] {
  if (n.type === "frame") return [...(n.fill ? [n.fill] : []), ...(n.stroke ? [n.stroke.paint] : [])];
  if (n.type === "rect" || n.type === "ellipse") return n.stroke ? [n.fill, n.stroke.paint] : [n.fill];
  if (n.type === "text") return [n.color];
  if (n.type === "device" || n.type === "mosaic") return [n.paint];
  return [];
}

/** Reports for every top-level frame. */
export const checkAll = (d: Doc, kit: Kit): Record<string, FrameReport> =>
  Object.fromEntries(d.roots.filter((id) => d.nodes[id]?.type === "frame").map((id) => [id, checkFrame(d, kit, id)]));

// ---- Auto-fix --------------------------------------------------------------------------------------------------

/** The node to move for `id`: itself, or the auto-layout frame that places it. */
function mover(d: Doc, id: string): string {
  let cur = id;
  while (inAutoLayout(d, cur)) cur = d.nodes[cur].parent!;
  return cur;
}

/** Moves (and if needed shrinks) a node so its box lies inside `area` (canvas coordinates). */
function fitInto(d: Doc, kit: Kit, id: string, area: Rect): Doc {
  let out = d;
  const m = mover(out, id);
  let r = absRect(out, m);
  const n = out.nodes[m];
  if (r.w > area.w || r.h > area.h) {
    const k = Math.min(area.w / r.w, area.h / r.h) * 0.98;
    if (n.type === "text") out = updateNode(out, kit, m, { w: Math.min(n.w, area.w), size: r.h > area.h ? n.size * k : n.size });
    else out = resizeNode(out, kit, m, { x: n.x, y: n.y, w: n.w * k, h: n.h * k }, { scaleText: true });
    r = absRect(out, m);
    if (out.nodes[m].type === "text" && r.h > area.h) out = updateNode(out, kit, m, { size: (out.nodes[m] as TextNode).size * (area.h / r.h) * 0.98 });
    r = absRect(out, m);
  }
  const nx = Math.min(Math.max(r.x, area.x), area.x + area.w - r.w), ny = Math.min(Math.max(r.y, area.y), area.y + area.h - r.h);
  return moveNodes(out, kit, [m], nx - r.x, ny - r.y);
}

/** The kit paint with the best worst-case contrast for a text, and that ratio. */
function bestTextPaint(d: Doc, kit: Kit, frameId: string, id: string): { paint: Paint; ratio: number } {
  let best = { paint: (d.nodes[id] as TextNode).color, ratio: 0 };
  for (const c of kit.colors) {
    const trial = updateNode(d, kit, id, { color: c.role } as Partial<TextNode>);
    const { layout, owners } = flattenFrame(trial, kit, frameId);
    const i = owners.indexOf(id);
    const x = layout.layers[i];
    if (x?.type !== "text") continue;
    const r = worstContrastUnder(layout, i, x.block.box, x.block.color);
    if (r > best.ratio) best = { paint: c.role, ratio: r };
  }
  return best;
}

/**
 * Repairs what fails without changing what the person meant: colors the kit lacks go to the nearest kit role,
 * layers come back inside the safe area (shrinking only if too big), text and pictures leave the logo's clear space,
 * text takes the kit color that reads best over what is under it (or gets a kit-ground scrim when none does), and
 * type below the minimum grows to it. Runs a few rounds; the words themselves are left to the person or the AI.
 */
export function autoFixFrame(d: Doc, kit: Kit, frameId: string): Doc {
  let out = d;
  for (let round = 0; round < 6; round++) {
    const rep = checkFrame(out, kit, frameId);
    if (rep.pass) return out;
    const frame = out.nodes[frameId] as FrameNode;
    const fr = absRect(out, frameId), s = safeOf(frame);
    const safe = { x: fr.x + s.x, y: fr.y + s.y, w: s.w, h: s.h };
    // Geometry first (safe area, clear space, sizes); contrast is measured only once the layers are where they stay.
    const ORDER = ["Color accuracy", "Logo integrity", "Text limits", "Safe area", "Clear space", "Text contrast"];
    const failing = rep.checks.filter((x) => !x.pass).sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
    const moved = failing.some((c) => c.name === "Safe area" || c.name === "Clear space" || c.name === "Text limits" || c.name === OWN_RULES);
    for (const c of failing) {
      if (c.name === "Text contrast" && moved) continue;
      if (c.name === "Color accuracy") {
        for (const id of c.nodes) {
          const n = out.nodes[id];
          const fix = (p: Paint): Paint => (hasPaint(kit, p) ? p : p === "extra" ? "accent" : p === "accent" ? "text" : "ground");
          if (n.type === "frame" && n.fill) out = updateNode(out, kit, id, { fill: fix(n.fill) } as Partial<FrameNode>);
          if (n.type === "rect" || n.type === "ellipse") out = updateNode(out, kit, id, { fill: fix(n.fill) } as Partial<Node>);
          if (n.type === "text") out = updateNode(out, kit, id, { color: fix(n.color) } as Partial<TextNode>);
          if (n.type === "device" || n.type === "mosaic") out = updateNode(out, kit, id, { paint: fix(n.paint) } as Partial<Node>);
        }
      }
      if (c.name === OWN_RULES && kit.rules.own) out = ownRulesFix(out, kit, frameId);
      if (c.name === "Logo integrity") for (const id of c.nodes) out = updateNode(out, kit, id, { h: out.nodes[id].w / kit.logo.aspect });
      if (c.name === "Safe area") for (const id of c.nodes) out = fitInto(out, kit, id, safe);
      if (c.name === "Clear space") out = separateTexts(clearSpaceFix(out, kit, frameId, c.nodes, safe), kit, frameId, safe);
      if (c.name === "Text contrast") {
        // A material block under text moves off it when there is room in the frame; a background stays and the text gets a scrim.
        const mats = c.nodes.filter((id) => out.nodes[id]?.type === "material" || out.nodes[id]?.type === "device");
        if (mats.length) {
          const before = out;
          for (const id of mats) out = moveMaterialOff(out, kit, frameId, id, c.nodes.filter((t) => out.nodes[t]?.type === "text"));
          if (out !== before) continue;
        }
        // A device with nowhere to go belongs under the words; once it is there, the words get the scrim.
        const order = flattenFrame(out, kit, frameId).owners, firstText = Math.min(...c.nodes.filter((id) => out.nodes[id]?.type === "text").map((id) => order.indexOf(id)));
        const covers = c.nodes.filter((id) => out.nodes[id] && out.nodes[id].type !== "text" && out.nodes[id].type !== "material" && (out.nodes[id].type !== "device" || order.indexOf(id) > firstText));
        if (covers.length) {
          // Layers over text go right under the text they cover (or to the back of their own frame).
          const texts = c.nodes.filter((id) => out.nodes[id]?.type === "text");
          for (const id of covers) {
            const parent = out.nodes[id].parent;
            const sib = texts.find((t) => out.nodes[t].parent === parent);
            if (sib) {
              const kids = (parent ? (out.nodes[parent] as FrameNode).children : out.roots).filter((k) => k !== id);
              out = reparent(out, kit, id, parent, kids.indexOf(sib));
            } else out = reorder(out, kit, [id], "back");
          }
          continue;
        }
        for (const id of c.nodes) {
          if (out.nodes[id]?.type !== "text") continue;
          // A color sweep that does not read turns into one kit color first.
          if ((out.nodes[id] as TextNode).sweep) {
            out = updateNode(out, kit, id, { sweep: false } as Partial<TextNode>);
            // Its own color alone may read: then it keeps it.
            if (!checkFrame(out, kit, frameId).checks.find((x) => x.name === "Text contrast")?.nodes?.includes(id)) continue;
          }
          const best = bestTextPaint(out, kit, frameId, id);
          if (best.ratio >= kit.rules.minTextContrast) out = updateNode(out, kit, id, { color: best.paint } as Partial<TextNode>);
          else out = addScrim(out, kit, frameId, id);
        }
      }
      if (c.name === "Text limits") {
        const min = minTextSize(frame);
        for (const id of c.nodes) {
          const t = out.nodes[id];
          if (t?.type === "text" && t.size < min) out = updateNode(out, kit, id, { size: min });
        }
      }
    }
  }
  return out;
}

/** Moves text, pictures and codes out of a logo's clear space: the shortest way that stays in the safe area. */
function clearSpaceFix(d: Doc, kit: Kit, frameId: string, ids: string[], safe: Rect): Doc {
  let out = d;
  const { layout, owners } = flattenFrame(out, kit, frameId);
  const fr = absRect(out, frameId);
  const clears = layout.layers.flatMap((x, i) => (x.type === "logo" ? [{ id: owners[i]!, r: inflate(x.rect, kit.rules.logoClearSpace * x.rect.h) }] : []))
    .map((c) => ({ ...c, r: { ...c.r, x: c.r.x + fr.x, y: c.r.y + fr.y } }));
  const qrRects = layout.layers.flatMap((x) => (x.type === "qr" ? [{ ...x.rect, x: x.rect.x + fr.x, y: x.rect.y + fr.y }] : []));
  for (const id of ids) {
    if (out.nodes[id]?.type === "logo" && !clears.some((c) => c.id !== id && overlaps(absRect(out, id), c.r))) continue;
    const m = mover(out, id);
    for (const block of [...clears.filter((c) => c.id !== id).map((c) => c.r), ...(out.nodes[id]?.type === "text" ? qrRects : [])]) {
      const r = absRect(out, m);
      if (!overlaps(r, block)) continue;
      const moves = [
        { dx: 0, dy: block.y + block.h + 1 - r.y }, { dx: 0, dy: block.y - 1 - (r.y + r.h) },
        { dx: block.x + block.w + 1 - r.x, dy: 0 }, { dx: block.x - 1 - (r.x + r.w), dy: 0 },
      ].filter((v) => insideRect({ ...r, x: r.x + v.dx, y: r.y + v.dy }, safe, 1)).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
      if (moves.length) out = moveNodes(out, kit, [m], moves[0].dx, moves[0].dy);
      else if (out.nodes[m].type === "text") out = updateNode(out, kit, m, { size: (out.nodes[m] as TextNode).size * 0.9 });
      else out = resizeNode(out, kit, m, { ...out.nodes[m], w: out.nodes[m].w * 0.9, h: out.nodes[m].h * 0.9 });
    }
  }
  return out;
}

/**
 * Pulls apart texts written over each other: of the moves that end the overlap and stay in the safe area (either
 * text, up, down, left or right), the shortest; moving the upper text up wins a tie, so the reading order stays.
 * When nothing fits, the upper text gets smaller.
 */
function separateTexts(d: Doc, kit: Kit, frameId: string, safe: Rect): Doc {
  let out = d;
  for (let pass = 0; pass < 4; pass++) {
    const { layout, owners } = flattenFrame(out, kit, frameId);
    const pairs = textOverlaps(layout, owners);
    if (!pairs.length) return out;
    for (const [a, b] of pairs) {
      const ma = mover(out, a), mb = mover(out, b);
      if (ma === mb) continue;
      const ra = absRect(out, ma), rb = absRect(out, mb);
      const [up, down] = ra.y + ra.h / 2 <= rb.y + rb.h / 2 ? [ma, mb] : [mb, ma];
      const gap = Math.max(4, Math.min((out.nodes[a] as TextNode).size, (out.nodes[b] as TextNode).size) * 0.2);
      const moves: { id: string; dx: number; dy: number; cost: number }[] = [];
      for (const [m, o] of [[up, down], [down, up]]) {
        const r = absRect(out, m), q = absRect(out, o);
        for (const v of [
          { dx: 0, dy: q.y - gap - (r.y + r.h) }, { dx: 0, dy: q.y + q.h + gap - r.y },
          { dx: q.x - gap - (r.x + r.w), dy: 0 }, { dx: q.x + q.w + gap - r.x, dy: 0 },
        ]) {
          if (!insideRect({ ...r, x: r.x + v.dx, y: r.y + v.dy }, safe, 1)) continue;
          moves.push({ id: m, ...v, cost: Math.hypot(v.dx, v.dy) + (m === up && v.dy < 0 ? 0 : 1) });
        }
      }
      moves.sort((x, y) => x.cost - y.cost);
      if (moves.length) out = moveNodes(out, kit, [moves[0].id], moves[0].dx, moves[0].dy);
      else if (out.nodes[up].type === "text") out = updateNode(out, kit, up, { size: (out.nodes[up] as TextNode).size * 0.9 });
      break; // positions changed: measure again
    }
  }
  return out;
}

/**
 * Moves a material block clear of the texts it sits under, the shortest way that keeps it inside its frame. A
 * material that fills its frame, or has no room to go, stays where it is (the text then gets a scrim).
 */
function moveMaterialOff(d: Doc, kit: Kit, frameId: string, id: string, texts: string[]): Doc {
  const fr = absRect(d, frameId), r = absRect(d, id), m = mover(d, id);
  if (fillsFrame(r, fr) || m !== id) return d;
  const boxes = texts.map((t) => absRect(d, t)).filter((b) => overlaps(b, r));
  if (!boxes.length) return d;
  const u = { x: Math.min(...boxes.map((b) => b.x)), y: Math.min(...boxes.map((b) => b.y)), w: 0, h: 0 };
  u.w = Math.max(...boxes.map((b) => b.x + b.w)) - u.x; u.h = Math.max(...boxes.map((b) => b.y + b.h)) - u.y;
  const gap = 8;
  const moves = [
    { dx: u.x + u.w + gap - r.x, dy: 0 }, { dx: u.x - gap - (r.x + r.w), dy: 0 },
    { dx: 0, dy: u.y + u.h + gap - r.y }, { dx: 0, dy: u.y - gap - (r.y + r.h) },
  ].filter((v) => insideRect({ ...r, x: r.x + v.dx, y: r.y + v.dy }, fr, 1) && !texts.some((t) => overlaps(absRect(d, t), { ...r, x: r.x + v.dx, y: r.y + v.dy })))
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
  return moves.length ? moveNodes(d, kit, [id], moves[0].dx, moves[0].dy) : d;
}

/** A kit-ground panel right under a text block, with the text in the kit color that reads best on it. */
function addScrim(d: Doc, kit: Kit, frameId: string, id: string): Doc {
  const t = d.nodes[id] as TextNode;
  const pad = Math.max(8, t.size * 0.35);
  const parent = t.parent;
  const kids = parent ? (d.nodes[parent] as FrameNode).children : d.roots;
  if (parent && (d.nodes[parent] as FrameNode).layout) return d;
  const scrim = { ...makeNode(kit, { type: "rect", fill: "ground", w: t.w + 2 * pad, h: t.h + 2 * pad }, t.x - pad, t.y - pad, parent), name: "Scrim", radius: pad * 0.6, opacity: 0.92 };
  let out = addNode(d, kit, scrim, kids.indexOf(id));
  const best = bestTextPaint(out, kit, frameId, id);
  out = updateNode(out, kit, id, { color: best.paint } as Partial<TextNode>);
  return out;
}

/** Whether a node sits inside the given top-level frame (for the canvas highlight). */
export const inFrame = (d: Doc, id: string, frameId: string) => rootFrameOf(d, id) === frameId || ancestors(d, id).includes(frameId);
