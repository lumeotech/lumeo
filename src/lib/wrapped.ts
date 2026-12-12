import type { CardSpec, Tile } from "./cards.ts";
import { computePnl, decodeTrade, ETH, NOT_ADVICE, PnlError, shortAddr, USDG, walletDeltas, WETH, type Pnl, type RawTx, type Trade } from "./pnl.ts";
import { SITE } from "./proof.ts";

/**
 * "Your 2026 on Robinhood Chain, wrapped": one wallet's year of swaps as a card. Robinhood Chain has no index of a
 * wallet's history, and a log scan of the whole chain is days of queries, so the reader finds the wallet's own
 * transactions through its nonce: the count of transactions it has sent, which an archive node answers at any block.
 * Splitting the year in halves wherever the nonce grows finds every block the wallet sent from in a few thousand reads.
 * Each of those transactions is then read like a PnL card's trade. The chain's first block is from 30 April 2026, so
 * its history up to the year's end is the year. Pure: the reader lives in wrapped-read.ts, the page in src/app.
 */

export const YEAR = 2026;
/** 1 January 2027, 00:00 UTC: a block at or after this is next year's. */
export const YEAR_END = Date.UTC(YEAR + 1, 0, 1) / 1000;
/** More sent transactions than this is a bot's year, not one person's: the read would take many minutes. */
export const MAX_SENT = 1500;
/** Global Dollar's decimals: a USDG amount in its smallest unit is already dollars × 10^6. */
export const USDG_DECIMALS = 6;
/** Bars on the card: swaps per month, April (the chain's first day) to December. */
export const FIRST_MONTH = 3;

/** [block, transactions the wallet sent in it], in block order. */
export type Sent = [number, number][];

/** Runs `fn` over `items` with at most `n` running at once. */
export async function mapLimit<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

/**
 * Every block in (lo, hi] where the wallet's nonce grows, and by how much. `nonceAt(b)` is the nonce after block b.
 * Each round halves every interval that holds a change, all of them at once; an interval whose two ends agree holds
 * none and is dropped. About log2(blocks / txs) reads per transaction.
 */
export async function sentBlocks(nonceAt: (block: number) => Promise<number>, lo: number, hi: number, nLo: number, nHi: number, opts: { concurrency?: number; onFound?: (n: number) => void } = {}): Promise<Sent> {
  if (nHi < nLo) throw new Error("The chain answered a smaller nonce for a later block.");
  const out: Sent = [];
  let found = 0;
  let level: [number, number, number, number][] = nHi > nLo ? [[lo, hi, nLo, nHi]] : [];
  while (level.length) {
    const next: typeof level = [];
    await mapLimit(level, opts.concurrency ?? 16, async ([a, b, na, nb]) => {
      if (b - a === 1) { out.push([b, nb - na]); found += nb - na; opts.onFound?.(found); return; }
      const m = Math.floor((a + b) / 2), nm = await nonceAt(m);
      if (nm < na || nm > nb) throw new Error("The chain answered a nonce out of order; try again in a minute.");
      if (nm > na) next.push([a, m, na, nm]);
      if (nb > nm) next.push([m, b, nm, nb]);
    });
    level = next;
  }
  return out.sort((x, y) => x[0] - y[0]);
}

const QUOTES = new Set([WETH, USDG]);

/**
 * A transaction as a swap by its sender, or null when it is something else (a transfer, an approval, a wrap, adding or
 * removing liquidity). A swap gives one token and gets another back, ETH included; WETH and USDG are the quote side
 * when the other side is any other token. Read with the PnL card's own decoder.
 */
export function swapOf(t: RawTx): Trade | null {
  const moved = [...walletDeltas(t.logs, t.from).keys()];
  const tokens = moved.filter((a) => !QUOTES.has(a));
  // ETH for USDG (or back): USDG is the thing traded, ETH the quote. A wrap or unwrap alone moves WETH only.
  const pick = tokens.length ? tokens[0] : moved.includes(USDG) ? USDG : null;
  if (!pick || tokens.length > 2) return null;
  try {
    const tr = decodeTrade(t, pick);
    return tr.quoteRaw > 0n && tr.tokenRaw > 0n ? tr : null;
  } catch (e) {
    if (e instanceof PnlError) return null;
    throw e;
  }
}

/** The tokens a swap traded: its token, and its quote too when that is another token (not ETH or USDG). */
export const tokensOf = (s: Trade) => (s.quote === ETH || s.quote === USDG ? [s.token] : [s.token, s.quote]);

/** What the swaps add up to without prices: counts, the most-traded token, days, the first swap and the months. */
export function tally(swaps: Trade[]) {
  const per = new Map<string, number>();
  for (const s of swaps) for (const t of tokensOf(s)) per.set(t, (per.get(t) ?? 0) + 1);
  // Most swaps first; a tie goes to the token traded first, so the same swaps always name the same token.
  const firstSeen = new Map<string, number>();
  swaps.forEach((s, i) => { for (const t of tokensOf(s)) if (!firstSeen.has(t)) firstSeen.set(t, i); });
  const top = [...per].sort((a, b) => b[1] - a[1] || firstSeen.get(a[0])! - firstSeen.get(b[0])!)[0] ?? null;
  const days = new Set(swaps.map((s) => Math.floor(s.time / 86400)));
  const months = Array.from({ length: 12 - FIRST_MONTH }, () => 0);
  for (const s of swaps) { const m = new Date(s.time * 1000).getUTCMonth() - FIRST_MONTH; if (m >= 0) months[m]++; }
  return { swaps: swaps.length, tokens: per.size, top: top && { token: top[0], count: top[1] }, days: days.size, first: swaps.length ? Math.min(...swaps.map((s) => s.time)) : null, months };
}

/**
 * A swap's size in dollars (6 decimals): its USDG side exactly, or its ETH side at `perEthE6` (dollars per ETH at the
 * swap's block). Null when neither side is USDG or ETH, or the ETH price could not be read.
 */
export function swapUsdE6(s: Trade, perEthE6: bigint | null): bigint | null {
  if (s.token === USDG) return s.tokenRaw;
  if (s.quote === USDG) return s.quoteRaw;
  if (s.quote === ETH) return perEthE6 === null ? null : (s.quoteRaw * perEthE6) / 10n ** 18n;
  return null;
}

/** Each token's swaps in order, for its realized PnL (USDG itself has none: it is the dollar). */
export function byToken(swaps: Trade[]): Map<string, Trade[]> {
  const m = new Map<string, Trade[]>();
  for (const s of swaps) if (s.token !== USDG && (s.quote === ETH || s.quote === USDG)) m.set(s.token, [...(m.get(s.token) ?? []), s]);
  return m;
}

/** A token's realized PnL over the year, as the PnL card works it out; null when it cannot be (no sell, a sell of tokens not bought here, mixed quotes). */
export function yearPnl(trades: Trade[]): Pnl | null {
  try { return computePnl(trades, Infinity); } catch (e) { if (e instanceof PnlError) return null; throw e; }
}

export type WrappedFigures = {
  wallet: string;
  /** The last block read, and its time. */
  to: number; toTime: number;
  /** Transactions the wallet sent this year, and how many were swaps. */
  sent: number; swaps: number;
  tokens: number;
  top: { symbol: string; count: number } | null;
  days: number; first: number | null; months: number[];
  /** Dollars traded (6 decimals); null when a swap's dollar size could not be read, with how many. */
  volumeE6: bigint | null; unpriced: number;
  /** The token with the biggest realized gain in dollars; null when none closed in profit or none could be priced. */
  best: { symbol: string; usdE6: bigint } | null;
};

const group = (n: number) => n.toLocaleString("en-US");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayText = (t: number) => { const d = new Date(t * 1000); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };

/** Dollars short enough for a tile, cut toward zero: "$912", "$48,210", "$482.1K", "$1.24M". */
export function usdShort(e6: bigint, sign = false): string {
  const neg = e6 < 0n, d = Number((neg ? -e6 : e6) / 1_000_000n);
  const body = d >= 1e6 ? `${Math.trunc(d / 1e4) / 100}M` : d >= 1e5 ? `${Math.trunc(d / 100) / 10}K` : group(d);
  return `${neg ? "-" : sign && e6 > 0n ? "+" : ""}$${body}`;
}

export const wrappedPath = (wallet: string, to: number) => `/p/wrapped?w=${wallet.toLowerCase()}&b=${to}`;
export const wrappedUrl = (wallet: string, to: number) => `${SITE}${wrappedPath(wallet, to)}`;

export function parseWrapped(q: URLSearchParams): { wallet: string; to: number } | null {
  const w = (q.get("w") ?? "").toLowerCase(), b = Number(q.get("b"));
  if (!/^0x[0-9a-f]{40}$/.test(w) || !Number.isSafeInteger(b) || b < 1) return null;
  return { wallet: w, to: b };
}

/** The card: the year's swaps, the most-traded token, then tokens, dollars traded, days and the best token. */
export function wrappedSpec(f: WrappedFigures): CardSpec {
  // Bars from the month of the first swap (the empty months before it say nothing); one month alone is no chart.
  const months = f.months.slice(Math.max(0, f.months.findIndex((m) => m > 0)));
  const tiles: Tile[] = [
    { label: "Tokens traded", value: group(f.tokens) },
    ...(f.volumeE6 !== null ? [{ label: "Volume", value: usdShort(f.volumeE6) }] : []),
    { label: "Days trading", value: group(f.days) },
    ...(f.best ? [{ label: `Best: ${f.best.symbol}`, value: usdShort(f.best.usdE6, true), signal: "gain" as const }] : []),
  ];
  return {
    kicker: `${YEAR} on Robinhood Chain · Wrapped`,
    hero: group(f.swaps),
    sub: `swap${f.swaps === 1 ? "" : "s"}${f.top ? ` · most traded: ${f.top.symbol}, ${group(f.top.count)}x` : ""}`,
    chart: months.length >= 2 ? { kind: "bars", series: months } : null,
    tiles,
    footer: [shortAddr(f.wallet), f.first ? `first swap ${dayText(f.first)}` : null].filter(Boolean).join(" · "),
    proof: { line: `Checked on Robinhood Chain: lumeo.technology/p/wrapped · to block ${group(f.to)}`, qr: wrappedUrl(f.wallet, f.to) },
    disclaimer: NOT_ADVICE,
  };
}

/** Signed dollars for the proof page: "+$1,204.53". */
export function usdExact(e6: bigint): string {
  const cents = (e6 < 0n ? -e6 : e6) / 10_000n; // cut toward zero, like every figure
  return `${e6 < 0n ? "-" : e6 > 0n ? "+" : ""}$${(cents / 100n).toLocaleString("en-US")}.${String(cents % 100n).padStart(2, "0")}`;
}
