import type { Kit, OwnRules } from "./kit.ts";
import type { Check, Layout } from "./layout.ts";
import { joinLines, unspaced } from "./scripts.ts";

/**
 * Update 40: a team's own rules as the seventh check. One check over what a post shows (its visible text and its logo),
 * shared by the studio's plans, the editor's re-check and Auto-fix, and Design frames. A missing disclaimer and a logo
 * under the minimum can be repaired by Auto-fix; a banned word or a missing handle is the writer's call, so it is only
 * flagged.
 */

export const OWN_RULES = "Own rules";
export const MAX_BANNED = 30;
export const MAX_MIN_LOGO = 40; // % of the post's width; the engine caps a logo at 40% of the safe width anyway

export type RuleMiss = { rule: "banned" | "disclaimer" | "handle" | "logo"; detail: string };

const norm = (s: string) => s.normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Rules from storage, a kit file or an account, cleaned; null when every rule is off. */
export function cleanOwnRules(v: unknown): OwnRules | null {
  const o = (v ?? {}) as Partial<Record<keyof OwnRules, unknown>>;
  const banned = [...new Set((Array.isArray(o.banned) ? o.banned : []).map((w) => str(w, 40)).filter(Boolean))].slice(0, MAX_BANNED);
  const disclaimer = str(o.disclaimer, 80);
  const handle = str(o.handle, 30).replace(/^@+/, "").replace(/[^\w.]/g, "");
  const n = Number(o.minLogo);
  const minLogo = Number.isFinite(n) ? Math.round(Math.min(MAX_MIN_LOGO, Math.max(0, n))) : 0;
  return banned.length || disclaimer || handle || minLogo ? { banned, disclaimer, handle, minLogo } : null;
}

/** Banned words, written as "moon, guaranteed, 100x" (commas or new lines between them). */
export const parseBanned = (s: string) => s.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);

/** A whole word or phrase, any case. Letters or digits on either side mean it is part of another word ("moonlight"). */
function hasPhrase(text: string, phrase: string): boolean {
  const p = norm(phrase);
  if (!p) return false;
  // Chinese, Japanese and Thai have no spaces between words, so there a phrase counts wherever it appears.
  if (unspaced([...p][0]) || unspaced([...p].at(-1)!)) return text.includes(p);
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc(p)}(?![\\p{L}\\p{N}])`, "u").test(text);
}

/** The visible text of a layout (every text block, wrapped lines joined back) and the width of its logo. */
function readLayout(l: Layout): { text: string; logoW: number | null } {
  const texts: string[] = [];
  let logoW: number | null = null;
  for (const x of l.layers) {
    if (x.type === "text" && !x.hidden) texts.push(joinLines(x.block.lines.map((ln) => ln.text)));
    if (x.type === "logo") logoW = Math.max(logoW ?? 0, x.rect.w);
  }
  return { text: norm(texts.join(" ")), logoW };
}

/** Every rule this layout breaks, in the order the check reports them. */
export function ruleMisses(rules: OwnRules, l: Layout): RuleMiss[] {
  const { text, logoW } = readLayout(l);
  return missesIn(rules, text, logoW, l.width);
}

/** The same rules over visible text that is not a layout (a brand video's key frames, each line joined back). */
export const textRuleMisses = (rules: OwnRules, texts: string[][], logoW: number | null, width: number) =>
  missesIn(rules, norm(texts.map(joinLines).join(" ")), logoW, width);

function missesIn(rules: OwnRules, text: string, logoW: number | null, width: number): RuleMiss[] {
  const own = cleanOwnRules(rules);
  if (!own) return [];
  const out: RuleMiss[] = [];
  const hits = own.banned.filter((w) => hasPhrase(text, w));
  if (hits.length) out.push({ rule: "banned", detail: `uses ${hits.map((w) => `"${w}"`).join(", ")}, which this kit bans` });
  // A post without words (the logo mark) has no line to carry a disclaimer or a handle.
  const line = own.disclaimer.replace(/[.!]+$/, "");
  if (text && line && !text.includes(norm(line))) out.push({ rule: "disclaimer", detail: `the line "${own.disclaimer}" is missing` });
  if (text && own.handle && !new RegExp(`@${esc(own.handle.toLowerCase())}(?![\\w])`).test(text)) out.push({ rule: "handle", detail: `@${own.handle} is not mentioned` });
  if (own.minLogo && logoW !== null && logoW < (own.minLogo / 100) * width - 0.5) {
    out.push({ rule: "logo", detail: `the logo is ${Math.round((logoW / width) * 100)}% of the width, the kit's minimum is ${own.minLogo}%` });
  }
  return out;
}

/** The seventh check, or null for a kit without own rules (it then keeps its six). */
export function ownRulesCheck(kit: Kit, l: Layout): Check | null {
  const own = cleanOwnRules(kit.rules.own);
  if (!own) return null;
  const misses = ruleMisses(own, l);
  if (misses.length) {
    const fixable = misses.every((m) => m.rule === "disclaimer" || m.rule === "logo");
    return { name: OWN_RULES, pass: false, onFail: fixable ? "re-plan" : "discard", detail: misses.map((m) => m.detail).join("; ") };
  }
  const held = [
    own.banned.length ? "no banned words" : "",
    own.disclaimer ? `"${own.disclaimer}" included` : "",
    own.handle ? `@${own.handle} mentioned` : "",
    own.minLogo ? `logo at least ${own.minLogo}% wide` : "",
  ].filter(Boolean);
  return { name: OWN_RULES, pass: true, onFail: "re-plan", detail: held.join(", ") };
}

/** A layout with the seventh check added (and its pass recounted); unchanged for a kit without own rules. */
export function withOwnRules(kit: Kit, l: Layout): Layout {
  const c = ownRulesCheck(kit, l);
  if (!c) return l;
  const checks = [...l.checks.filter((x) => x.name !== OWN_RULES), c];
  return { ...l, checks, pass: checks.every((x) => x.pass) };
}
