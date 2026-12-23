import type { TransferLog } from "./chart.ts";
import { BURNS } from "./data-cards.ts";

/**
 * Holder mosaic: a token's holders drawn as the brand's logo (or a word), one dot per wallet. Pure: the chain reads
 * are in holder-mosaic-read.ts, the mask is drawn in the browser (components/design/MosaicPanel.tsx).
 *
 * Only addresses and order leave this file: never a balance, an amount or a price. A wallet is a holder when what it
 * received minus what it sent is above zero over the logs read. Over the token's whole history that is its balance;
 * over a recent window it is a lower bound, so a wallet counted is always a real holder (some quiet ones are missed).
 */

/** Never more dots than this: past it, the most recently active holders are drawn and the layer says so. */
export const MAX_DOTS = 1200;
/** Never fewer cells than this, so a token with a handful of holders still reads as the shape (empty cells are faint). */
export const MIN_CELLS = 200;

/** `first` and `last`: the order of the wallet's first incoming and its last transfer in the logs (bigger is later). */
export type Holder = { address: string; first: number; last: number };

/** The current holders over the logs (in chain order), oldest first. Burn addresses and the token itself are left out. */
export function holderSet(logs: TransferLog[], token: string): Holder[] {
  const t = token.toLowerCase();
  const net = new Map<string, bigint>(), first = new Map<string, number>(), last = new Map<string, number>();
  logs.forEach((l, i) => {
    if (l.value === 0n) return;
    for (const [a, d] of [[l.from, -l.value], [l.to, l.value]] as const) {
      net.set(a, (net.get(a) ?? 0n) + d);
      last.set(a, i);
    }
    if (!first.has(l.to)) first.set(l.to, i);
  });
  const out: Holder[] = [];
  for (const [address, v] of net) if (v > 0n && !BURNS.has(address) && address !== t && first.has(address)) out.push({ address, first: first.get(address)!, last: last.get(address)! });
  return out.sort((a, b) => a.first - b.first);
}

/**
 * At most `cap` holders, oldest first. Past the cap the most recently active ones are kept; `keep` (the signed-in
 * wallet) is kept when it holds at all, in place of the least recent one.
 */
export function pickHolders(holders: Holder[], cap = MAX_DOTS, keep?: string | null): { picked: Holder[]; capped: boolean } {
  if (holders.length <= cap) return { picked: holders, capped: false };
  const recent = [...holders].sort((a, b) => b.last - a.last).slice(0, cap);
  const k = keep?.toLowerCase();
  if (k && !recent.some((h) => h.address === k)) { const mine = holders.find((h) => h.address === k); if (mine) recent[cap - 1] = mine; }
  return { picked: recent.sort((a, b) => a.first - b.first), capped: true };
}

/** A shape as a bitmap: `on[y * w + x]` is 1 inside it. */
export type Mask = { w: number; h: number; on: Uint8Array };

/** A seeded shuffle (mulberry32), so the same token fills its shape in the same order every time. */
function shuffle<T>(xs: T[], seed: number): T[] {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export const seedOf = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/**
 * Dot centres on a square grid inside the shape, at least `want` of them (the finest grid that gets there, tried
 * from coarse to fine), in a seeded fill order. `cells` are [x, y] pairs as shares of the mask's width and height;
 * `dot` is a dot's radius as a share of the width. Empty when the shape is empty.
 */
export function maskCells(mask: Mask, want: number, seed = 1): { cells: number[]; dot: number } {
  const area = mask.on.reduce((s, v) => s + v, 0);
  if (!area) return { cells: [], dot: 0 };
  const grid = (step: number) => {
    const pts: [number, number][] = [];
    for (let y = step / 2; y < mask.h; y += step) for (let x = step / 2; x < mask.w; x += step) if (mask.on[Math.floor(y) * mask.w + Math.floor(x)]) pts.push([x, y]);
    return pts;
  };
  let step = Math.sqrt(area / Math.max(1, want)) * 1.25, pts = grid(step);
  // shortcut: a shape thinner than one mask pixel per dot cannot hold `want`; stop at a 1 px grid and draw what fits.
  while (pts.length < want && step > 1) { step = Math.max(1, step * 0.96); pts = grid(step); }
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  return { cells: shuffle(pts, seed).flatMap(([x, y]) => [r4(x / mask.w), r4(y / mask.h)]), dot: r4((step * 0.42) / mask.w) };
}

/** How many cells a layer for `n` holders gets. */
export const cellsWanted = (n: number) => Math.max(MIN_CELLS, Math.min(MAX_DOTS, n));

/** The signed-in wallet as the layer may print it: "0x…a3d6". */
export const shortWallet = (a: string) => `0x…${a.slice(-4).toLowerCase()}`;

/** One SVG path of circles: the dots `from` to `to` (exclusive) of the cells, laid in a box. */
export function dotsPath(cells: number[], dot: number, box: { x: number; y: number; w: number; h: number }, from: number, to: number): string {
  const r = dot * box.w, f = (v: number) => Math.round(v * 10) / 10;
  let d = "";
  for (let i = from; i < Math.min(to, cells.length / 2); i++) {
    const cx = box.x + cells[2 * i] * box.w, cy = box.y + cells[2 * i + 1] * box.h;
    d += `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
  }
  return d;
}

export type MosaicFields = { cells: number[]; dot: number; filled: number; you: number | null; capped: boolean; holders: number };

/**
 * A layer's dots for a holder set: one filled dot per holder, oldest first, so a new holder fills a new cell and the
 * others stay where they were. The cells of `prev` are kept while they still hold everyone; past that the shape is
 * laid out again. `wallet` is the signed-in wallet: its dot is `you` when it holds.
 */
export function mosaicFields(holders: Holder[], mask: Mask, token: string, wallet: string | null, prev?: Pick<MosaicFields, "cells" | "dot">): MosaicFields {
  const { picked, capped } = pickHolders(holders, MAX_DOTS, wallet);
  const n = picked.length;
  const grid = prev && prev.cells.length / 2 >= n ? prev : maskCells(mask, cellsWanted(n), seedOf(token));
  const filled = Math.min(n, grid.cells.length / 2), w = wallet?.toLowerCase();
  const you = w ? picked.findIndex((h) => h.address === w) : -1;
  return { cells: grid.cells, dot: grid.dot, filled, you: you >= 0 && you < filled ? you : null, capped, holders: holders.length };
}
