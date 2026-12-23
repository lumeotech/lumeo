/**
 * Guess the logo (/guess): one Robinhood Chain Hub logo a day, the same for everyone, shown hidden and revealed a step
 * per wrong guess. Pure: the list comes from /api/map (no market figures), the drawing is in src/components/guess.
 */
import { searchHubs, type MapHub } from "./map.ts";

export const MAX_GUESSES = 6;
/** Day 1 is the launch day; days turn at 00:00 UTC so everyone has the same puzzle. */
const DAY_ONE = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;

export const dayNumber = (now: Date) => Math.floor((now.getTime() - DAY_ONE) / DAY) + 1;
export const msToNextDay = (now: Date) => DAY - ((now.getTime() - DAY_ONE) % DAY + DAY) % DAY;

/** FNV-1a, 32 bit: small, stable everywhere. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** Pages that can be a puzzle: Robinhood Chain Hub pages with a logo. */
export const guessPool = (hubs: MapHub[]) => hubs.filter((h) => h.kind === "chain" && h.logo);

const rank = (pool: MapHub[], day: number) => [...pool].sort((a, b) => hash(`${day}:${b.slug}`) - hash(`${day}:${a.slug}`) || a.slug.localeCompare(b.slug));

/**
 * The day's puzzle and its stand-ins, best first (a stand-in is used only when a logo does not load, which fails the
 * same way for everyone). Highest hash of day and token wins, so a page joining or leaving the list moves the pick only
 * when it is that page; yesterday's logo never comes back the next day.
 */
export function dailyOrder(pool: MapHub[], day: number): MapHub[] {
  const today = rank(pool, day), yesterday = rank(pool, day - 1)[0]?.slug;
  return today.length > 1 && today[0].slug === yesterday ? [...today.slice(1), today[0]] : today;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
/** A guess is right when it names the page, however it is spelled or spaced (two pages can share a name). */
export const isRight = (guess: string, answer: Pick<MapHub, "name">) => !!guess && norm(guess) === norm(answer.name);

/** Names to pick from as you type: each name once, by name only. */
export function suggest(hubs: MapHub[], query: string, limit = 8): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (const h of searchHubs(hubs.filter((x) => x.kind === "chain").map((x) => ({ ...x, slug: "", domain: "" })), query)) {
    const k = norm(h.name);
    if (k && !seen.has(k)) { seen.add(k); out.push(h.name); }
    if (out.length >= limit) break;
  }
  return out;
}

// ---- reveal ------------------------------------------------------------------------------------------------------

/** How the logo is shown: shape alone, shape with its inks named, blocks of its own colors, then real parts. */
export type Reveal = { stage: "silhouette" | "colors" | "parts" | "full"; inks: boolean; tiles: number };
export const TILES = 4; // 4 x 4 parts
export const STEP_NAMES = ["Shape", "Inks", "Blocks", "¼ parts", "½ parts", "¾ parts"] as const;

export function revealFor(wrong: number, over: boolean): Reveal {
  if (over) return { stage: "full", inks: true, tiles: TILES * TILES };
  const w = Math.max(0, Math.min(wrong, MAX_GUESSES - 1));
  if (w === 0) return { stage: "silhouette", inks: false, tiles: 0 };
  if (w === 1) return { stage: "silhouette", inks: true, tiles: 0 };
  if (w === 2) return { stage: "colors", inks: true, tiles: 0 };
  return { stage: "parts", inks: true, tiles: (w - 2) * 4 };
}

/**
 * Which parts open first: those that hold some of the logo, in an order fixed by the page (the same for everyone),
 * then the empty ones. `cover` is how much of each tile is logo, 0 to 1.
 */
/**
 * Whether a logo can be the puzzle: a wordmark (far wider or taller than it is deep) would spell its own name, and a bare
 * plate (the mark fills nearly all of its box) shows nothing in its shape. `fill` is the share of its box the mark covers.
 */
export const playable = (w: number, h: number, fill: number) => w / h <= 2.4 && h / w <= 2.4 && fill < 0.9;

export function tileOrder(cover: number[], seed: string): number[] {
  const key = (i: number) => hash(`${seed}:${i}`);
  return cover.map((c, i) => i).sort((a, b) => Number(cover[b] > 0.02) - Number(cover[a] > 0.02) || key(a) - key(b));
}

/**
 * Which pixels are logo (1) and which are ground (0). A logo with see-through parts goes by alpha; a flat one by
 * distance from its corners' color.
 */
export function logoMask(px: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const m = new Uint8Array(w * h);
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  if (corners.some((i) => px[i * 4 + 3] < 200)) {
    for (let i = 0; i < w * h; i++) m[i] = px[i * 4 + 3] >= 128 ? 1 : 0;
    return m;
  }
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + px[i * 4 + c], 0) / 4);
  for (let i = 0; i < w * h; i++) {
    const d = Math.abs(px[i * 4] - bg[0]) + Math.abs(px[i * 4 + 1] - bg[1]) + Math.abs(px[i * 4 + 2] - bg[2]);
    m[i] = d > 60 ? 1 : 0;
  }
  return m;
}

const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");
/** The logo's main inks, most used first: logo pixels grouped by color, each group's average. */
export function logoInks(px: Uint8ClampedArray, mask: Uint8Array, n = 4): string[] {
  const groups = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const s = groups.get(k) ?? [0, 0, 0, 0];
    s[0] += r; s[1] += g; s[2] += b; s[3]++;
    groups.set(k, s);
  }
  const total = [...groups.values()].reduce((t, s) => t + s[3], 0);
  return [...groups.values()].filter((s) => s[3] >= total * 0.03).sort((a, b) => b[3] - a[3]).slice(0, n)
    .map(([r, g, b, c]) => `#${hex(r / c)}${hex(g / c)}${hex(b / c)}`);
}

/** Share text: the guesses as a plain grid, never the answer. "" in guesses is a skip. */
export function shareText(day: number, guesses: string[], answer: Pick<MapHub, "name">): string {
  const won = guesses.some((g) => isRight(g, answer));
  const row = Array.from({ length: MAX_GUESSES }, (_, i) => (i >= guesses.length ? "·" : isRight(guesses[i], answer) ? "■" : "□")).join(" ");
  return `Lumeo logo guess #${day}  ${won ? guesses.length : "X"}/${MAX_GUESSES}\n${row}\nlumeo.technology/guess`;
}

// ---- streak ------------------------------------------------------------------------------------------------------

export type Stats = { played: number; wins: number; streak: number; best: number; last: number | null };
export const NO_STATS: Stats = { played: 0, wins: 0, streak: 0, best: 0, last: null };

/** Stats after finishing day `day`. A win the day after the last game played adds to the streak; a loss ends it. */
export function nextStats(s: Stats, day: number, won: boolean): Stats {
  if (s.last !== null && s.last >= day) return s; // already counted
  const streak = won ? (s.last === day - 1 ? s.streak + 1 : 1) : 0;
  return { played: s.played + 1, wins: s.wins + Number(won), streak, best: Math.max(s.best, streak), last: day };
}

/** The streak as it stands today: it lapses when yesterday went unplayed. */
export const liveStreak = (s: Stats, day: number) => (s.last !== null && s.last >= day - 1 ? s.streak : 0);
