import { encodeAbiParameters, keccak256 } from "viem";
import { isTxHash } from "./agent.ts";
import { call, tokenMeta } from "./chain-read.ts";
import { computePnl, decodeTrade, ETH, ETH_USD_POOLS, inferToken, PnlError, POOL_MANAGER, USDG, type Asset, type Pnl, type PoolRef, type RawTx } from "./pnl.ts";

/**
 * Reads for the verified PnL card (update 31), made in the visitor's own browser from Robinhood Chain's public RPC: no
 * Lumeo server in between, nothing stored. Each trade is one transaction (its receipt, value, gas and block time);
 * the price line is the trade's own pool read at past blocks; dollars come from USDG itself or from the deepest
 * WETH/USDG pool at the last sell's block.
 */

const hex = (n: number) => `0x${n.toString(16)}`;
type RpcTx = { from: string; value: string; blockNumber: string | null; transactionIndex: string };
type RpcReceipt = { status: string; gasUsed: string; effectiveGasPrice: string; blockNumber: string; logs: { address: string; topics: string[]; data: string; removed?: boolean }[] };

const txCache = new Map<string, RawTx>();

export async function readTx(hash: string, signal?: AbortSignal): Promise<RawTx> {
  const h = hash.toLowerCase();
  const hit = txCache.get(h);
  if (hit) return hit;
  const [t, r] = await Promise.all([call<RpcTx | null>("eth_getTransactionByHash", [h], signal), call<RpcReceipt | null>("eth_getTransactionReceipt", [h], signal)]);
  if (!t || !r || !t.blockNumber) throw new PnlError(`Transaction ${h.slice(0, 10)}… was not found on Robinhood Chain (yet).`);
  if (r.status !== "0x1") throw new PnlError(`Transaction ${h.slice(0, 10)}… failed on the chain, so it traded nothing.`);
  const block = Number(BigInt(r.blockNumber));
  const b = await call<{ timestamp: string } | null>("eth_getBlockByNumber", [hex(block), false], signal);
  const out: RawTx = {
    hash: h, block, index: Number(BigInt(t.transactionIndex)), time: b ? Number(BigInt(b.timestamp)) : 0, from: t.from.toLowerCase(), value: BigInt(t.value),
    gasWei: BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice ?? "0x0"), logs: r.logs.filter((l) => !l.removed).map((l) => ({ address: l.address, topics: l.topics, data: l.data })),
  };
  txCache.set(h, out);
  return out;
}

/** How much of a token a wallet holds now (latest block), in the token's smallest unit. */
export async function holdingOf(token: string, wallet: string, signal?: AbortSignal): Promise<bigint> {
  return BigInt(await call<string>("eth_call", [{ to: token, data: `0x70a08231${wallet.slice(2).toLowerCase().padStart(64, "0")}` }, "latest"], signal));
}

export async function asset(address: string, signal?: AbortSignal): Promise<Asset> {
  if (address === ETH) return { address: ETH, symbol: "ETH", decimals: 18 };
  const m = await tokenMeta(address, signal);
  return { address: m.address, symbol: m.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 12) || "token", decimals: m.decimals };
}

const ethCall = (to: string, data: string, block: number, signal?: AbortSignal) => call<string>("eth_call", [{ to, data }, hex(block)], signal);
const word = (h: string, i = 0) => BigInt(`0x${h.slice(2 + 64 * i, 2 + 64 * (i + 1)) || "0"}`);
const Q96 = 2 ** 96;

/** The pool's price of the token at a block, in the pool's other token (a float: the line's shape, not a figure). */
async function poolPrice(pool: PoolRef, token: string, block: number, signal?: AbortSignal): Promise<number | null> {
  try {
    if (pool.kind === "v4") {
      const slot = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [pool.id as `0x${string}`, 6n]));
      const v = word(await ethCall(POOL_MANAGER, `0x1e2eaeaf${slot.slice(2)}`, block, signal));
      const sqrt = Number(v & ((1n << 160n) - 1n)) / Q96;
      if (!sqrt) return null;
      const p = sqrt * sqrt; // currency1 per currency0
      return pool.tokenIsCurrency1 ? 1 / p : p;
    }
    const t0 = `0x${(await ethCall(pool.address, "0x0dfe1681", block, signal)).slice(-40)}`.toLowerCase();
    if (pool.kind === "v3") {
      const sqrt = Number(word(await ethCall(pool.address, "0x3850c7bd", block, signal))) / Q96;
      if (!sqrt) return null;
      return t0 === token ? sqrt * sqrt : 1 / (sqrt * sqrt);
    }
    const r = await ethCall(pool.address, "0x0902f1ac", block, signal);
    const [r0, r1] = [Number(word(r, 0)), Number(word(r, 1))];
    if (!r0 || !r1) return null;
    return t0 === token ? r1 / r0 : r0 / r1;
  } catch { return null; }
}

/** `n` price samples evenly between two blocks (both included). Samples that cannot be read are left out. */
export async function priceSeries(pool: PoolRef, token: string, from: number, to: number, n = 24, signal?: AbortSignal): Promise<number[]> {
  const blocks = Array.from({ length: n }, (_, i) => Math.round(from + ((to - from) * i) / (n - 1)));
  const out = await Promise.all(blocks.map((b) => poolPrice(pool, token, b, signal)));
  return out.filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
}

/** USD (6 decimals) per 1 ETH at a block, from the WETH/USDG pool holding the most USDG then; null when none answers. */
export async function ethUsdE6(block: number, signal?: AbortSignal): Promise<{ perEthE6: bigint; pool: string } | null> {
  const pool = await deepestEthUsdPool(block, signal);
  if (!pool) return null;
  try { return { perEthE6: await ethUsdInPool(pool, block, signal), pool }; } catch { return null; }
}

/** The WETH/USDG pool holding the most USDG at a block; null when none answers. */
export async function deepestEthUsdPool(block: number, signal?: AbortSignal): Promise<string | null> {
  const balances = await Promise.all(ETH_USD_POOLS.map((p) => ethCall(USDG, `0x70a08231${p.slice(2).padStart(64, "0")}`, block, signal).then((h) => word(h)).catch(() => 0n)));
  const best = balances.reduce((bi, b, i) => (b > balances[bi] ? i : bi), 0);
  return balances[best] === 0n ? null : ETH_USD_POOLS[best];
}

/** USD (6 decimals) per 1 ETH in one WETH/USDG pool at a block. */
export async function ethUsdInPool(pool: string, block: number, signal?: AbortSignal): Promise<bigint> {
  const sqrt = word(await ethCall(pool, "0x3850c7bd", block, signal));
  // WETH (token0) sorts before USDG (token1): price = sqrt² / 2^192 USDG-units per wei; per ETH in 6-decimal dollars:
  return (sqrt * sqrt * 10n ** 18n) >> 192n;
}

export type PnlRead = { pnl: Pnl; token: Asset; quote: Asset; usdE6: bigint | null; usdNote: string | null; series: number[]; hashes: string[] };

/** Reads the trades, works out the PnL, and adds the price line and dollars where the chain has them. */
export async function readPnl(hashes: string[], opts: { signal?: AbortSignal; onStep?: (s: string) => void } = {}): Promise<PnlRead> {
  const clean = [...new Set(hashes.map((h) => h.trim().toLowerCase()).filter(Boolean))];
  if (clean.some((h) => !isTxHash(h))) throw new PnlError("Each trade is a transaction hash: 0x and 64 hex characters.");
  opts.onStep?.("Reading the trades from Robinhood Chain…");
  const txs = await Promise.all(clean.map((h) => readTx(h, opts.signal)));
  const tokenAddr = inferToken(txs);
  const pnl = computePnl(txs.map((t) => decodeTrade(t, tokenAddr)));
  opts.onStep?.("Reading the token and its price…");
  const [token, quote] = await Promise.all([asset(pnl.token, opts.signal), asset(pnl.quote, opts.signal)]);
  const firstBuy = pnl.trades.find((t) => t.side === "buy")!, lastSell = [...pnl.trades].reverse().find((t) => t.side === "sell")!;
  const pool = firstBuy.pool ?? lastSell.pool;
  const [series, usd] = await Promise.all([
    pool ? priceSeries(pool, pnl.token, firstBuy.block, lastSell.block, 24, opts.signal) : Promise.resolve([]),
    pnl.quote === USDG ? Promise.resolve(null) : pnl.quote === ETH ? ethUsdE6(lastSell.block, opts.signal) : Promise.resolve(null),
  ]);
  let usdE6: bigint | null = null, usdNote: string | null = null;
  if (pnl.quote === USDG) { usdE6 = pnl.net * 10n ** 6n / 10n ** BigInt(quote.decimals); usdNote = "in USDG"; }
  else if (usd) { usdE6 = (pnl.net * usd.perEthE6) / 10n ** 18n; usdNote = `at the ETH price of the WETH/USDG pool at block ${lastSell.block.toLocaleString("en-US")}`; }
  return { pnl, token, quote, usdE6, usdNote, series, hashes: pnl.trades.map((t) => t.tx) };
}
