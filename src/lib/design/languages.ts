import type { Kit } from "../kit.ts";
import { measure } from "../layout.ts";
import { isLang, LANGS, langRtl, type LangId, type Words } from "../translate.ts";
import { autoFixFrame, checkFrame, minTextSize } from "./checks.ts";
import { descendants, fontOf, safeOf, type Doc, type FrameNode, type TextNode } from "./model.ts";
import { duplicateNodes, updateNode, updateNodes } from "./ops.ts";

/**
 * One visual in several languages (update 24), in /design: the selected frame is copied once per language, its words
 * are swapped, and the six checks run on each copy. When a copy fails, Auto-fix runs (it moves and resizes, never
 * rewrites words); what is still failing after that is reported per language, so the person shortens that line.
 * Text read from the chain (a figure or the proof line) is never translated or touched.
 */

/**
 * The texts that say something of their own: not the big quote mark, and not a big number repeated from the sentence
 * next to it. Both are larger than the headline, so going by size alone took them for the words.
 */
export const spokenTexts = (texts: TextNode[]) => texts.filter((t) => /[\p{L}\p{N}]/u.test(t.text)
  && (t.role === "headline" || !texts.some((o) => o !== t && o.size < t.size && o.text.length > t.text.length && o.text.includes(t.text.trim()))));

/** The pill a badge's word sits in (two rectangles when it is outlined), or nothing for any other text. */
const pillOf = (d: Doc, t: TextNode) => Object.values(d.nodes).filter((n) => n.type === "rect" && n.parent === t.parent && !n.hidden && n.h < t.size * 3 && n.radius >= n.h * 0.4
  && n.x < t.x + 1 && n.x + n.w > t.x + t.w - 1 && n.y < t.y + 1 && n.y + n.h > t.y + t.h - 1).map((n) => n.id);

/** The frame's words as one headline and one supporting line: its two largest free texts (chain text excluded). */
export function frameCopy(d: Doc, frameId: string): { headline: TextNode | null; support: TextNode | null } {
  const texts = spokenTexts(descendants(d, frameId).map((id) => d.nodes[id]).filter((n): n is TextNode => n.type === "text" && !n.hidden && !n.source))
    .sort((a, b) => b.size - a.size);
  const headline = texts.find((t) => t.role === "headline") ?? texts[0] ?? null;
  const support = texts.find((t) => t !== headline) ?? null;
  return { headline, support };
}

export const frameWordsOf = (d: Doc, frameId: string): Words | null => {
  const c = frameCopy(d, frameId);
  return c.headline ? { headline: c.headline.text.replace(/\s+/g, " ").trim(), support: c.support?.text.replace(/\s+/g, " ").trim() || null } : null;
};

export type LangResult = { lang: LangId; id: string; pass: boolean; fixed: string[]; shrunk: number; failing: { name: string; detail: string }[] };

/**
 * A copy of the frame per language, in a column under the source (the source stays as it is), each named
 * "<frame> · ID", checked and, if needed, auto-fixed.
 */
export function makeLanguages(d: Doc, kit: Kit, frameId: string, items: { lang: LangId; words: Words }[]): { doc: Doc; results: LangResult[] } {
  const src = d.nodes[frameId] as FrameNode;
  const copy = frameCopy(d, frameId);
  const pill = copy.support ? pillOf(d, copy.support) : [];
  let out = d;
  const results: LangResult[] = [];
  // Below whatever already sits under the source (earlier language copies included), one copy after another.
  const below = (doc: Doc) => Math.max(src.y + src.h, ...doc.roots.map((r) => doc.nodes[r]).filter((n) => n.x < src.x + src.w && n.x + n.w > src.x && n.y >= src.y).map((n) => n.y + n.h));
  for (const it of items) {
    const dup = duplicateNodes(out, kit, [frameId], { x: 0, y: below(out) + 160 - src.y });
    out = dup.doc;
    const id = dup.ids[0];
    out = updateNode(out, kit, id, { name: `${src.name.replace(/ · [A-Z]{2}$/, "")} · ${it.lang.toUpperCase()}` });
    // The copy's text layers are found again by position in the tree (same order as the source).
    const kids = descendants(out, id);
    const map = new Map(descendants(d, frameId).map((x, k) => [x, kids[k]]));
    if (copy.headline) out = updateNode(out, kit, map.get(copy.headline.id)!, { text: it.words.headline } as Partial<TextNode>);
    if (copy.support) {
      const cid = map.get(copy.support.id)!, pills = pill.map((x) => map.get(x)!);
      // A badge is written in capitals, and its pill is as wide as its word (up to the safe area).
      const caps = pill.length > 0 && copy.support.text === copy.support.text.toUpperCase(), said = it.words.support ?? "", text = caps ? said.toLocaleUpperCase(it.lang) : said;
      out = updateNode(out, kit, cid, { text, ...(text ? {} : { hidden: true }) } as Partial<TextNode>);
      if (pills.length && !text) out = updateNodes(out, kit, pills, { hidden: true });
      else if (pills.length) {
        const s = copy.support, wide = (x: string) => measure(x, s.size, fontOf(kit, s.font), s.letterSpacing), safe = safeOf(src);
        const room = safe.x + safe.w - Math.max(...pills.map((x) => out.nodes[x].x + out.nodes[x].w));
        const dw = Math.min(wide(text) - wide(s.text), Math.max(0, room));
        for (const x of [...pills, cid]) out = updateNode(out, kit, x, { w: out.nodes[x].w + dw });
      }
    }
    // Right to left (update 34): left-aligned words of the source read flush right, so the headline and the
    // supporting line are given one right edge (the further of the two) and each sits against it.
    if (langRtl(it.lang)) {
      const badge = pill.map((x) => map.get(x)!);
      const ids = [copy.headline, badge.length ? null : copy.support].filter((t): t is TextNode => !!t && t.align === "start").map((t) => map.get(t.id)!).filter((cid) => !(out.nodes[cid] as TextNode).hidden);
      const right = Math.max(...[...ids, ...badge].map((cid) => out.nodes[cid].x + out.nodes[cid].w));
      // A badge moves to the right end as a whole, its word centred in it.
      if (badge.length && copy.support?.align === "start") {
        const outer = out.nodes[badge[0]], dx = right - outer.x - outer.w;
        for (const x of badge) out = updateNode(out, kit, x, { x: out.nodes[x].x + dx });
        out = updateNode(out, kit, map.get(copy.support.id)!, { x: outer.x + dx, w: outer.w, align: "middle", autoWidth: false } as Partial<TextNode>);
      }
      for (const cid of ids) out = updateNode(out, kit, cid, { autoWidth: false, w: right - out.nodes[cid].x } as Partial<TextNode>);
    }
    // Fit first: a translation that wraps onto more lines than the original steps down in size until it takes no
    // more height than the original did, so the copy keeps the source's arrangement.
    const minSize = minTextSize(out.nodes[id] as FrameNode);
    let fitted = 0;
    for (const t of [copy.headline, copy.support]) {
      if (!t) continue;
      const cid = map.get(t.id)!;
      for (let step = 0; step < 24; step++) {
        const n = out.nodes[cid] as TextNode;
        if (n.hidden || n.h <= t.h + 0.5 || n.size * 0.96 < minSize) break;
        out = updateNode(out, kit, cid, { size: n.size * 0.96 } as Partial<TextNode>);
      }
      fitted = Math.max(fitted, 1 - (out.nodes[cid] as TextNode).size / t.size);
    }
    const before = checkFrame(out, kit, id);
    if (before.pass) { results.push({ lang: it.lang, id, pass: true, fixed: [], shrunk: Math.round(fitted * 100), failing: [] }); continue; }
    out = autoFixFrame(out, kit, id);
    let after = checkFrame(out, kit, id);
    // Longer words than the source can still crowd the logo or each other: then the translated text steps down
    // 8% at a time (never below the readable minimum) and Auto-fix runs again.
    const words = [copy.headline, copy.support].filter((t): t is TextNode => !!t).map((t) => map.get(t.id)!);
    const min = minSize;
    let k = 1;
    for (let step = 0; step < 5 && !after.pass; step++) {
      const next = k * 0.92;
      if (words.some((w) => ((out.nodes[w] as TextNode).size / k) * next < min)) break;
      for (const w of words) { const t = out.nodes[w] as TextNode; out = updateNode(out, kit, w, { size: (t.size / k) * next } as Partial<TextNode>); }
      k = next;
      out = autoFixFrame(out, kit, id);
      after = checkFrame(out, kit, id);
    }
    const fixed = before.checks.filter((c) => !c.pass && after.checks.find((a) => a.name === c.name)?.pass).map((c) => c.name);
    results.push({ lang: it.lang, id, pass: after.pass, fixed, shrunk: Math.round((1 - (1 - fitted) * k) * 100), failing: after.checks.filter((c) => !c.pass).map((c) => ({ name: c.name, detail: c.detail })) });
  }
  return { doc: out, results };
}

const LANG_SUFFIX = / · ([A-Z]{2})$/;

/**
 * The source frame and its language copies (update 34), for "Download every language": the copies are the frames
 * named "<source> · XX" with XX a language Lumeo offers, in the order of LANGS. Works from the source or any copy.
 */
export function languageSet(d: Doc, frameId: string): { lang: LangId | null; id: string }[] {
  const f = d.nodes[frameId];
  if (f?.type !== "frame") return [];
  const base = f.name.replace(LANG_SUFFIX, "");
  const roots = d.roots.map((id) => d.nodes[id]).filter((n): n is FrameNode => n?.type === "frame");
  const source = roots.find((n) => n.name === base) ?? (f.name === base ? f : null);
  const copies = roots.flatMap((n) => {
    const m = n.name.startsWith(`${base} · `) ? LANG_SUFFIX.exec(n.name) : null;
    const lang = m?.[1].toLowerCase();
    return lang && isLang(lang) && n.name === `${base} · ${m![1]}` ? [{ lang, id: n.id }] : [];
  });
  // The newest copy per language wins: making a language again adds a new copy under the others, so the lowest one.
  const latest = new Map<LangId, string>();
  for (const c of copies) { const was = latest.get(c.lang); if (!was || d.nodes[c.id].y > d.nodes[was].y) latest.set(c.lang, c.id); }
  const order = (l: LangId) => LANGS.findIndex((x) => x.id === l);
  return [...(source ? [{ lang: null, id: source.id }] : []), ...[...latest].sort((a, b) => order(a[0]) - order(b[0])).map(([lang, id]) => ({ lang, id }))];
}
