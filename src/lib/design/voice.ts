import type { Suggestion } from "../ai-guard.ts";
import type { LayoutSummary } from "../ai-tasks.ts";
import { contrast } from "../color.ts";
import type { FormatId } from "../formats.ts";
import type { Kit } from "../kit.ts";
import { checkFrame, minTextSize } from "./checks.ts";
import { frameCopy } from "./languages.ts";
import { absRect, descendants, hasPaint, paintHex, safeOf, unionRect, type Doc, type FrameNode, type Node, type Paint, type TextNode } from "./model.ts";
import { addNode, inAutoLayout, makeNode, moveNodes, topLevel, updateNode } from "./ops.ts";
import { adaptFrame } from "./sizes.ts";

/**
 * Talk to edit (/design): one spoken or typed sentence becomes one change to a frame. The parser knows the common
 * requests ("make the headline bigger", "move the logo to the top right", "add a line that says ..."); anything else
 * goes to the editor's AI assistant (/api/ai/assist) and its first suggestion is applied the same way. Every change is
 * an ordinary document edit, so it is one undo step, and colors stay kit roles: the model cannot hold anything else.
 */

export type Target = "headline" | "support" | "logo" | "button" | "selection";
export type Spot = "top" | "bottom" | "left" | "right" | "center" | "middle";
export type VoiceCommand =
  | { kind: "undo" } | { kind: "redo" } | { kind: "fix" }
  | { kind: "scale"; target: Target; k: number }
  | { kind: "color"; target: Target; paint: Paint }
  | { kind: "move"; target: Target; to: Spot[] }
  | { kind: "nudge"; target: Target; dx: number; dy: number }
  | { kind: "hide"; target: Target }
  | { kind: "add"; text: string; as: "line" | "button" }
  | { kind: "say"; target: "headline" | "support"; text: string }
  | { kind: "format"; format: FormatId };

const TARGETS: [Target, RegExp][] = [
  ["support", /\b(supporting line|support line|sub ?title|sub ?heading|sub ?head(?:line)?|tag ?line|second line|small text|body text|description)\b/],
  ["headline", /\b(headline|heading|title|big text|main text|main line)\b/],
  ["logo", /\b(logo|brand mark|mark)\b/],
  ["button", /\b(button|pill|cta|call to action|badge|chip)\b/],
];
const targetIn = (s: string): Target => TARGETS.find(([, re]) => re.test(s))?.[0] ?? "selection";

const FORMATS: [FormatId, RegExp][] = [
  ["story", /\b(story|stories|vertical|reel|9 ?(?:by|x|:) ?16)\b/],
  ["instagram-portrait", /\b(portrait|4 ?(?:by|x|:) ?5)\b/],
  ["square", /\b(square|1 ?(?:by|x|:) ?1)\b/],
  ["post-16x9", /\b(landscape|wide ?screen|16 ?(?:by|x|:) ?9|post image)\b/],
  ["x-banner", /\b((?:x|twitter) banner|banner)\b/],
  ["link-preview", /\b(link preview|link card)\b/],
];

const PAINTS: [Paint, RegExp][] = [
  ["accent", /\b(accent|brand colou?r|main colou?r|primary)\b/],
  ["extra", /\b(extra|secondary|second colou?r|third colou?r)\b/],
  ["ground", /\b(background colou?r|ground)\b/],
  ["text", /\b(text colou?r)\b/],
];

const DAYS = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december)\b/gi;
/** Words as they go on the frame: quotes and a trailing full stop dropped, the first letter and day and month names capitalized. */
export function cleanWords(raw: string): string {
  const s = raw.trim().replace(/^["'“‘]+|["'”’]+$/g, "").replace(/[.]+$/, "").replace(/\s+/g, " ").trim();
  const t = s.replace(DAYS, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/** One sentence to a command, or null when it is not one the parser knows (then the AI gets it). */
export function parseVoice(input: string): VoiceCommand | null {
  const raw = input.replace(/\s+/g, " ").trim().replace(/^(?:hey lumeo|okay|ok|please|now|and|then|can you|could you)[, ]+/i, "").replace(/[, ]+please[.!?]*$/i, "");
  const s = raw.toLowerCase().replace(/[.!?]+$/, "").trim();
  if (!s) return null;

  if (/^(undo|go back|take (?:that|it) back|revert|never ?mind|cancel that|change it back)\b/.test(s)) return { kind: "undo" };
  if (/^(redo|bring it back|do it again)\b/.test(s)) return { kind: "redo" };

  // New words come before anything else, so "add a line that says make it a story" adds that line.
  const add = raw.match(/^(?:add|write|put|insert|type)\b\s*(?:a |an |another |one more )?(?:new )?(line|text|caption|sentence|words?|subtitle|tagline|text box|button|cta|call to action)?\s*(?:that |which )?(?:says|saying|reads|reading|with the words|with|:)\s+(.+)$/i);
  if (add && cleanWords(add[2])) return { kind: "add", text: cleanWords(add[2]), as: /button|cta|call to action/i.test(add[1] ?? "") ? "button" : "line" };
  const say = raw.match(/^(?:change|set|make|rewrite|replace)\s+(?:the |our )?(.+?)\s+(?:to say|so it says|to read|to|with|:)\s+(.+)$/i)
    ?? raw.match(/^(?:the |our )?(.+?)\s+(?:should say|should read|says)\s+(.+)$/i);
  if (say) {
    const t = targetIn(say[1].toLowerCase());
    if ((t === "headline" || t === "support") && !/^(?:the |our )?(?:accent|primary|brand|extra|secondary|text|background)\b/i.test(say[2])) return { kind: "say", target: t, text: cleanWords(say[2]) };
  }

  for (const [format, re] of FORMATS) {
    if (re.test(s) && (/^(?:make|turn|change|convert|resize|switch|reformat)\s+(?:it|this|that|the (?:frame|design|post|visual|whole thing))\b/.test(s) || /\b(?:as|into|for|to) an? /.test(s) || /^(?:an? )?\S+(?: \S+)?(?: size| format| version)?$/.test(s))) return { kind: "format", format };
  }

  if (/\b(auto ?-?fix|fix (?:it|this|that|everything|the (?:checks|frame|design))|make it pass|make it on brand)\b/.test(s)) return { kind: "fix" };

  const target = targetIn(s);
  const paint = PAINTS.find(([, re]) => re.test(s))?.[0];
  if (paint && /\b(use|make|paint|colou?r|turn|set|change|switch|put|give|apply)\b/.test(s)) return { kind: "color", target, paint };

  if (/^(remove|delete|hide|drop|get rid of|lose)\b/.test(s) && target !== "selection") return { kind: "hide", target };

  if (/\b(move|put|place|send|push|shift|drag|align|bring|stick|pin)\b/.test(s)) {
    const bit = /\b(a bit|a little|a touch|slightly|some)\b/.test(s);
    const up = /\bup(?:wards?)?\b/.test(s), down = /\bdown(?:wards?)?\b/.test(s);
    if (bit || ((up || down) && !/\b(top|bottom|corner)\b/.test(s))) {
      const dx = /\bleft\b/.test(s) ? -1 : /\bright\b/.test(s) ? 1 : 0, dy = up ? -1 : down ? 1 : 0;
      if (dx || dy) return { kind: "nudge", target, dx, dy };
    }
    const to: Spot[] = [];
    if (/\b(top|upper)\b/.test(s)) to.push("top");
    if (/\b(bottom|lower)\b/.test(s)) to.push("bottom");
    if (/\bleft\b/.test(s)) to.push("left");
    if (/\bright\b/.test(s)) to.push("right");
    if (/\b(cent(?:er|re)|middle)\b/.test(s)) {
      if (!to.some((x) => x === "left" || x === "right")) to.push("center");
      if (!to.some((x) => x === "top" || x === "bottom")) to.push("middle");
    }
    if (to.length) return { kind: "move", target, to };
  }

  const much = /\b(much|a lot|way|really|lots|huge)\b/.test(s), bit = /\b(a bit|a little|a touch|slightly)\b/.test(s);
  if (/\b(twice as (?:big|large)|double)\b/.test(s)) return { kind: "scale", target, k: 2 };
  if (/\b(half the size|half as big|halve)\b/.test(s)) return { kind: "scale", target, k: 0.5 };
  if (/\b(bigger|larger|enlarge|grow|increase|bump(?: it)? up|scale (?:it )?up|more prominent|louder|stand out)\b/.test(s)) return { kind: "scale", target, k: much ? 1.5 : bit ? 1.1 : 1.25 };
  if (/\b(smaller|shrink|reduce|tinier|scale (?:it )?down|less prominent|quieter)\b/.test(s)) return { kind: "scale", target, k: much ? 0.65 : bit ? 0.9 : 0.8 };
  return null;
}

// ---- applying ----------------------------------------------------------------------------------------------------

const WHAT: Record<Target, string> = { headline: "headline", support: "supporting line", logo: "logo", button: "button", selection: "selection" };
export type VoiceResult = { doc: Doc; did: string; select?: string[] } | { error: string };

/** The frame a sentence acts on: the one in the selection, else the first frame on the canvas. */
export function voiceFrame(d: Doc, focus: string | null): string | null {
  if (focus && d.nodes[focus]?.type === "frame") return focus;
  return d.roots.find((id) => d.nodes[id]?.type === "frame") ?? null;
}

/** A pill: a rounded shape about one line of type tall. */
const isPill = (n: Node, f: FrameNode) => (n.type === "rect" || n.type === "ellipse") && !n.hidden && n.h <= f.h * 0.2 && n.w <= f.w * 0.8 && n.w > n.h && n.radius >= Math.min(n.w, n.h) * 0.3;
/** The words that sit on a shape. */
const wordsOn = (d: Doc, shape: Node) => Object.values(d.nodes).filter((t): t is TextNode => t.type === "text" && !t.hidden && t.parent === shape.parent
  && t.x >= shape.x - 1 && t.y >= shape.y - 1 && t.x + t.w <= shape.x + shape.w + 1 && t.y + t.h <= shape.y + shape.h + 1).map((t) => t.id);

/** The layers a target names in a frame: a button is its shape and the words on it. */
export function targetIds(d: Doc, frameId: string, target: Target, selection: string[] = []): string[] {
  const f = d.nodes[frameId] as FrameNode, inside = descendants(d, frameId);
  if (target === "selection") {
    const sel = selection.filter((id) => id !== frameId && inside.includes(id));
    return sel.length ? sel : targetIds(d, frameId, "headline");
  }
  if (target === "headline" || target === "support") { const c = frameCopy(d, frameId)[target]; return c ? [c.id] : []; }
  const nodes = inside.map((id) => d.nodes[id]);
  if (target === "logo") return nodes.filter((n) => n.type === "logo" && !n.hidden).slice(0, 1).map((n) => n.id);
  const shape = nodes.find((n) => n.name === "Button" && !n.hidden) ?? [...nodes].reverse().find((n) => isPill(n, f));
  return shape ? [shape.id, ...wordsOn(d, shape)] : [];
}

/** The frame a layer is measured in: its own parent frame. */
const parentFrame = (d: Doc, id: string) => d.nodes[d.nodes[id]?.parent ?? ""] as FrameNode | undefined;

/** The kit color that reads best on a fill. */
function bestOn(kit: Kit, fill: Paint): Paint {
  const bg = paintHex(kit, fill);
  return kit.colors.map((c) => c.role).filter((r) => r !== fill).sort((a, b) => contrast(paintHex(kit, b), bg) - contrast(paintHex(kit, a), bg))[0] ?? "text";
}

type Anchor = "center" | "top" | "bottom";

/**
 * Scales layers together. "top" grows them downward and moves the layers below down by as much, "bottom" the other
 * way, so the lines under a bigger headline make room for it. The result is held inside the safe area.
 */
function scaleIds(d: Doc, kit: Kit, ids: string[], k: number, anchor: Anchor = "center"): Doc {
  const f = parentFrame(d, ids[0]);
  if (!f) return d;
  const rs = ids.map((id) => d.nodes[id]), box = unionRect(rs)!;
  const safe = safeOf(f);
  const kk = Math.min(k, Math.max(1, Math.min(safe.w / box.w, safe.h / box.h)));
  // Words that read from the left edge keep that edge.
  const cx = rs.every((n) => n.type === "text" && n.align === "start") ? box.x : box.x + box.w / 2, cy = anchor === "top" ? box.y : anchor === "bottom" ? box.y + box.h : box.y + box.h / 2;
  let out = d;
  if (anchor !== "center") {
    const grow = box.h * (kk - 1), others = f.children.filter((id) => !ids.includes(id) && !d.nodes[id].hidden);
    const pushed = others.filter((id) => { const n = d.nodes[id]; return anchor === "top" ? n.y >= box.y + box.h - 1 : n.y + n.h <= box.y + 1; });
    out = moveNodes(out, kit, pushed, 0, anchor === "top" ? grow : -grow);
  }
  for (const n of rs) {
    const x = cx + (n.x - cx) * kk, y = cy + (n.y - cy) * kk;
    if (n.type === "text") out = updateNode(out, kit, n.id, { x, y, w: n.w * kk, size: n.size * kk });
    else out = updateNode(out, kit, n.id, { x, y, w: n.w * kk, h: n.h * kk, ...(n.type === "rect" || n.type === "ellipse" ? { radius: n.radius * kk } : {}) });
  }
  const now = unionRect(ids.map((id) => out.nodes[id]))!;
  const nx = Math.min(Math.max(now.x, safe.x), Math.max(safe.x, safe.x + safe.w - now.w)), ny = Math.min(Math.max(now.y, safe.y), Math.max(safe.y, safe.y + safe.h - now.h));
  return moveNodes(out, kit, ids, nx - now.x, ny - now.y);
}

/** After a layer changed height, the layers that were under it move by as much, so they keep their gap. */
function settle(o: Doc, was: Doc, kit: Kit, id: string): Doc {
  const a = was.nodes[id], b = o.nodes[id], f = parentFrame(o, id);
  if (!f) return o;
  const below = f.children.filter((c) => c !== id && !o.nodes[c].hidden && was.nodes[c] && was.nodes[c].y >= a.y + a.h - 1);
  return moveNodes(o, kit, below, 0, b.y + b.h - (a.y + a.h));
}

function moveTo(d: Doc, kit: Kit, ids: string[], to: Spot[]): Doc {
  const f = parentFrame(d, ids[0]);
  if (!f) return d;
  const s = safeOf(f), r = unionRect(ids.map((id) => d.nodes[id]))!;
  const x = to.includes("left") ? s.x : to.includes("right") ? s.x + s.w - r.w : to.includes("center") ? s.x + (s.w - r.w) / 2 : r.x;
  const y = to.includes("top") ? s.y : to.includes("bottom") ? s.y + s.h - r.h : to.includes("middle") ? s.y + (s.h - r.h) / 2 : r.y;
  let out = moveNodes(d, kit, ids, x - r.x, y - r.y);
  // A line set to the left or right reads from that edge.
  for (const id of ids) {
    const n = out.nodes[id];
    if (n.type === "text" && ids.length === 1 && (to.includes("left") || to.includes("right") || to.includes("center"))) out = updateNode(out, kit, id, { align: to.includes("center") ? "middle" : "start" });
  }
  return out;
}

/** The names of the checks a frame fails. */
const failingIn = (d: Doc, kit: Kit, frameId: string) => checkFrame(d, kit, frameId).checks.filter((c) => !c.pass).map((c) => c.name);

/** The checks a frame passes, for the line under the strip. */
export function checkLine(d: Doc, kit: Kit, frameId: string): string {
  const r = checkFrame(d, kit, frameId), bad = r.checks.filter((c) => !c.pass).map((c) => c.name);
  return bad.length ? `${r.passed}/${r.checks.length} checks: ${bad.join(", ")} fails. Say "fix it".` : `${r.passed}/${r.checks.length} checks pass.`;
}

/** Holds a change to the kit: one that fails a brand check the frame passed before is not made, and says which. */
function guarded(d: Doc, kit: Kit, frameId: string, r: VoiceResult): VoiceResult {
  if ("error" in r) return r;
  const before = new Set(failingIn(d, kit, frameId)), broke = failingIn(r.doc, kit, frameId).filter((n) => !before.has(n));
  return broke.length ? { error: `That would fail ${broke.join(" and ")}, so nothing changed. Do it by hand if you mean it.` } : r;
}

/**
 * Applies one command to a frame. A change that would fail a brand check the frame passes is not made (a new size is
 * a new frame, checked on its own). Undo, redo and fix are the editor's own actions and are not handled here.
 */
export function applyVoice(d: Doc, kit: Kit, frameId: string, cmd: VoiceCommand, selection: string[] = []): VoiceResult {
  const r = edit(d, kit, frameId, cmd, selection);
  return cmd.kind === "format" ? r : guarded(d, kit, frameId, r);
}

function edit(d: Doc, kit: Kit, frameId: string, cmd: VoiceCommand, selection: string[]): VoiceResult {
  const f = d.nodes[frameId];
  if (f?.type !== "frame") return { error: "Add a frame first: pick a size on the canvas." };
  if (cmd.kind === "undo" || cmd.kind === "redo" || cmd.kind === "fix") return { error: "That one is the editor's own." };

  if (cmd.kind === "format") {
    if (f.format === cmd.format) return { error: "This frame is already that size." };
    const r = adaptFrame(d, kit, frameId, cmd.format);
    return { doc: r.doc, did: `Made a ${(r.doc.nodes[r.id] as FrameNode).name.toLowerCase()} from ${f.name}, linked to it.`, select: [r.id] };
  }

  if (cmd.kind === "add") {
    const safe = safeOf(f), copy = frameCopy(d, frameId), texts = descendants(d, frameId).map((id) => d.nodes[id]).filter((n) => n.parent === frameId && n.type === "text" && !n.hidden);
    const size = Math.max(minTextSize(f), Math.round(copy.support?.size ?? f.h * 0.04));
    const left = copy.headline?.parent === frameId ? Math.max(safe.x, copy.headline.x) : safe.x;
    // The new layers, laid out from (left, 0); where they go down the frame is picked below.
    let made: Node[];
    if (cmd.as === "button") {
      const fill: Paint = hasPaint(kit, "accent") ? "accent" : "text";
      const word = makeNode(kit, { type: "text", text: cmd.text, font: "body", weight: 700, role: "body", size, color: bestOn(kit, fill) }, 0, 0, frameId) as TextNode;
      const h = Math.round(size * 2.4), w = Math.min(safe.w, Math.round(word.w + size * 2.4));
      made = [{ ...makeNode(kit, { type: "rect", w, h, fill }, left, 0, frameId), name: "Button", radius: h / 2 } as Node, { ...word, name: "Button label", x: left + (w - word.w) / 2, y: (h - word.h) / 2 }];
    } else {
      const node = { ...makeNode(kit, { type: "text", text: cmd.text, font: "body", weight: 500, role: "body", size, color: copy.support?.color ?? "text", w: Math.max(size * 4, safe.x + safe.w - left) }, left, 0, frameId), name: "Line" } as TextNode;
      if (copy.headline?.align === "middle") node.align = "middle";
      made = [node];
    }
    const h = Math.max(...made.map((n) => n.y + n.h)), gap = size * 0.8;
    const edges = (o: Doc) => texts.length ? { top: Math.min(...texts.map((t) => o.nodes[t.id].y)), bottom: Math.max(...texts.map((t) => o.nodes[t.id].y + o.nodes[t.id].h)) } : { top: safe.y + gap, bottom: safe.y - gap };
    const over = Math.max(0, edges(d).bottom + gap + h - (safe.y + safe.h));
    // Where the new layers may go, in order: under the words; above them; under them with the words moved up; under
    // them with the headline a little smaller to make room. The first spot that breaks no passing check wins; with none,
    // nothing is added and the person hears why.
    const head = copy.headline?.parent === frameId ? copy.headline : null;
    const bases: { doc: Doc; note: string }[] = [{ doc: d, note: "" }];
    if (over) bases.push({ doc: moveNodes(d, kit, texts.map((t) => t.id), 0, -over), note: "" });
    const need = over || h + gap;
    for (const more of [1, 1.3, 1.7, 2.2]) if (head && (head.h - need * more) / head.h >= 0.5) bases.push({ doc: scaleIds(d, kit, [head.id], (head.h - need * more) / head.h, "top"), note: " The headline got smaller to make room." });
    const spots = bases.flatMap((b, i) => { const e = edges(b.doc); return [{ ...b, y: e.bottom + gap }, ...(i ? [] : [{ ...b, y: e.top - gap - h }])]; });
    const place = (s: { doc: Doc; y: number }) => made.reduce((o, n) => addNode(o, kit, { ...n, y: n.y + s.y } as Node), s.doc);
    const before = new Set(failingIn(d, kit, frameId));
    const fits = spots.filter((s) => s.y >= safe.y - 0.5 && s.y + h <= safe.y + safe.h + 0.5);
    const won = fits.find((s) => failingIn(place(s), kit, frameId).every((n) => before.has(n)));
    if (!won) return { error: `No room for ${cmd.as === "button" ? "a button" : "another line"} here without breaking a brand check. Try "make the headline smaller" first, or "make it a story".` };
    return { doc: place(won), did: (cmd.as === "button" ? `Added a button that says "${cmd.text}".` : `Added a line: "${cmd.text}".`) + won.note, select: [made[0].id] };
  }

  if (cmd.kind === "say") {
    const t = frameCopy(d, frameId)[cmd.target];
    if (!t) return { error: `This frame has no ${WHAT[cmd.target]}.` };
    if (t.source) return { error: "That line was read from the chain, so its words stay as they are." };
    const said = updateNode(d, kit, t.id, { text: cmd.text }), before = new Set(failingIn(d, kit, frameId));
    // Longer words may not fit at the old size: they are set smaller, step by step, until every passing check passes.
    for (const k of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
      const o = settle(updateNode(said, kit, t.id, { size: t.size * k }), d, kit, t.id);
      if (failingIn(o, kit, frameId).every((n) => before.has(n))) return { doc: o, did: `The ${WHAT[cmd.target]} now says "${cmd.text}"${k < 1 ? ", set smaller to fit" : ""}.`, select: [t.id] };
    }
    return { doc: said, did: `The ${WHAT[cmd.target]} now says "${cmd.text}".`, select: [t.id] };
  }

  const ids = targetIds(d, frameId, cmd.target, selection);
  if (!ids.length) return { error: cmd.target === "button" ? `This frame has no button. Say "add a button that says Join now".` : `This frame has no ${WHAT[cmd.target]}.` };
  const name = cmd.target === "selection" ? (ids.length === 1 ? d.nodes[ids[0]].name.toLowerCase() : `${ids.length} layers`) : WHAT[cmd.target];
  if (topLevel(d, ids).some((id) => d.nodes[id].locked)) return { error: `The ${name} is locked. Unlock it first.` };
  if (cmd.kind !== "color" && cmd.kind !== "hide" && ids.some((id) => inAutoLayout(d, id))) return { error: `The ${name} sits in auto layout, which places it. Move its group instead.` };

  if (cmd.kind === "color") {
    if (!hasPaint(kit, cmd.paint)) return { error: `This kit has no ${cmd.paint} color.` };
    const lead = d.nodes[ids[0]];
    if (lead.type === "logo") return { error: "The logo stays the kit's own file, in its own colors." };
    let out = d;
    if (lead.type === "text") out = updateNode(out, kit, lead.id, { color: cmd.paint, sweep: false });
    else if (lead.type === "rect" || lead.type === "ellipse") {
      out = updateNode(out, kit, lead.id, { fill: cmd.paint, sweep: false, fade: null });
      // The words on a shape take the kit color that reads best on its new fill.
      for (const id of ids.slice(1)) out = updateNode(out, kit, id, { color: bestOn(kit, cmd.paint) });
    } else if (lead.type === "frame") out = updateNode(out, kit, lead.id, { fill: cmd.paint });
    else return { error: `A ${lead.type} keeps its own colors.` };
    return { doc: out, did: `The ${name} is in the kit's ${cmd.paint} color now.`, select: [lead.id] };
  }

  if (cmd.kind === "hide") return { doc: ids.reduce((o, id) => updateNode(o, kit, id, { hidden: true }), d), did: `Hid the ${name}.`, select: [] };

  if (cmd.kind === "nudge") {
    const pf = parentFrame(d, ids[0]);
    const step = (pf ? Math.min(pf.w, pf.h) : 1000) * 0.05;
    return { doc: moveNodes(d, kit, ids, cmd.dx * step, cmd.dy * step), did: `Moved the ${name} a little ${cmd.dy < 0 ? "up" : cmd.dy > 0 ? "down" : cmd.dx < 0 ? "left" : "right"}.`, select: ids.slice(0, 1) };
  }

  if (cmd.kind === "move") {
    const out = moveTo(d, kit, ids, cmd.to);
    const where = cmd.to.includes("center") && cmd.to.includes("middle") ? "the center" : `the ${cmd.to.map((x) => (x === "middle" || x === "center" ? "middle" : x)).join(" ")}`;
    return { doc: out, did: `Moved the ${name} to ${where} of the safe area.`, select: ids.slice(0, 1) };
  }

  // A size change may not break a brand check that passed: try growing from the middle, downward and upward (the
  // lines around it make room), then smaller steps, and keep the first that every passing check still passes.
  const failing = (o: Doc) => failingIn(o, kit, frameId);
  const before = new Set(failing(d));
  const ratio = (o: Doc) => unionRect(ids.map((id) => o.nodes[id]))!.w / unionRect(ids.map((id) => d.nodes[id]))!.w;
  let out: Doc | null = null, broke: string[] = [];
  for (let i = 0; i < 6 && !out; i++) {
    const k = 1 + (cmd.k - 1) * (1 - i / 6);
    for (const a of ["center", "top", "bottom"] as Anchor[]) {
      const o = scaleIds(d, kit, ids, k, a);
      if (Math.abs(ratio(o) - 1) < 0.01) continue;
      const bad = failing(o).filter((n) => !before.has(n));
      if (!bad.length) { out = o; break; }
      if (!broke.length) broke = bad;
    }
  }
  const more = cmd.k > 1 ? "bigger" : "smaller";
  if (!out) return { error: broke.length ? `The ${name} cannot get ${more} here without failing ${broke.join(" and ")}.` : `The ${name} already fills the safe area.` };
  const k = ratio(out), short = Math.abs(k - cmd.k) > 0.02;
  return { doc: out, did: `${name[0].toUpperCase() + name.slice(1)} ${Math.round(Math.abs(k - 1) * 100)}% ${more}${short ? ", as far as the brand checks allow" : ""}.`, select: ids.slice(0, 1) };
}

// ---- the AI for the rest -------------------------------------------------------------------------------------------

const KIND_OF: Record<"headline" | "support" | "logo", Target> = { headline: "headline", support: "support", logo: "logo" };

/** The request body /api/ai/assist takes for one frame, or null for a free-size frame (the assistant needs a format). */
export function assistBody(d: Doc, kit: Kit, frameId: string, instruction: string) {
  const f = d.nodes[frameId];
  if (f?.type !== "frame" || !f.format) return null;
  const at = absRect(d, frameId);
  const rel = (id: string) => { const r = absRect(d, id); return { x: r.x - at.x, y: r.y - at.y, w: r.w, h: r.h }; };
  const items = (Object.keys(KIND_OF) as (keyof typeof KIND_OF)[]).flatMap((kind) => targetIds(d, frameId, KIND_OF[kind]).slice(0, 1).map((id) => ({ kind, rect: rel(id) })));
  const copy = frameCopy(d, frameId);
  const layout: LayoutSummary = { format: f.format, width: f.w, height: f.h, safe: safeOf(f), textZone: null, items };
  return {
    intent: "ask" as const, instruction: instruction.slice(0, 200), layout,
    checks: checkFrame(d, kit, frameId).checks.map(({ name, pass, detail }) => ({ name, pass, detail })),
    copy: { headline: copy.headline?.text ?? "", support: copy.support?.text ?? null },
    roles: kit.colors.map((c) => c.role),
  };
}

/** The assistant's suggestion as edits on the frame, through the same moves as the spoken commands. */
export function applySuggestion(d: Doc, kit: Kit, frameId: string, s: Suggestion): VoiceResult {
  const f = d.nodes[frameId] as FrameNode;
  let out = d;
  for (const op of s.ops) {
    const ids = targetIds(out, frameId, KIND_OF[op.target]);
    if (!ids.length || ids.some((id) => inAutoLayout(out, id) || out.nodes[id].locked)) continue;
    if (op.action === "move" && op.dx !== null && op.dy !== null) out = moveNodes(out, kit, ids, op.dx * f.w, op.dy * f.h);
    if (op.action === "scale" && op.k !== null) out = scaleIds(out, kit, ids, op.k);
    if (op.action === "align" && op.align) out = moveTo(out, kit, ids, [op.align]);
  }
  const copy = frameCopy(out, frameId);
  if (s.headline && copy.headline && !copy.headline.source) out = updateNode(out, kit, copy.headline.id, { text: s.headline });
  if (s.support && copy.support && !copy.support.source) out = updateNode(out, kit, copy.support.id, { text: s.support });
  if (s.headlineColor && copy.headline && hasPaint(kit, s.headlineColor)) out = updateNode(out, kit, copy.headline.id, { color: s.headlineColor, sweep: false });
  if (out === d) return { error: "The assistant had nothing it could change for that." };
  return guarded(d, kit, frameId, { doc: out, did: s.title.replace(/[.]$/, "") + "." });
}

/** Who turns speech into words in this browser, for the line on the page. Null: the browser has no recognizer. */
export function recognizerOf(ua: string, has: boolean): { vendor: string; note: string } | null {
  if (!has) return null;
  // Every browser on an iPhone or iPad is Safari underneath, recognizer included.
  const vendor = /iPhone|iPad|iPod/.test(ua) ? "Apple" : /Edg\//.test(ua) ? "Microsoft" : /OPR\/|Opera/.test(ua) ? "Opera's speech service" : /SamsungBrowser/.test(ua) ? "Samsung" : /Chrome\//.test(ua) || /CriOS/.test(ua) ? "Google" : /Safari\//.test(ua) ? "Apple" : "your browser's maker";
  const note = vendor === "Apple"
    ? "Safari turns speech into words with Apple's recognizer, on this device where it can and on Apple's servers where it cannot."
    : `This browser sends your voice to ${vendor} to turn it into words.`;
  return { vendor, note: `${note} Lumeo gets only the words and stores no audio.` };
}
