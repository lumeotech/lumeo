import { isAddress } from "./agent.ts";
import { figuresOf, positionOf, type ChainFigures, type Position } from "./pnl-check.ts";
import { asset, ethUsdE6, readTx } from "./pnl-read.ts";
import { ETH, signedUnits, TOPIC, USDG, type Asset } from "./pnl.ts";

/**
 * /check for a PnL screenshot that is not a Lumeo card (update 42): a wallet's trades of one token in a recent window,
 * read in the visitor's browser. There is no index of a wallet's history on Robinhood Chain, so the window's Transfer
 * logs are read range by range from Daybreak, a keyless public RPC that answers 2,000 blocks a query and 20 queries a
 * batch (the free mirrors stop at 100 blocks). It is the same endpoint as CHAIN_RPC_URL in wrangler.jsonc.
 */

const LOGS_RPC = "https://robinhood.daybreak-rpc.network";
const STEP = 2000, BEHIND = 30;
export const PER_BATCH = 20;
// Daybreak answers about four queries a second over time: an hour reads at once, 24 hours takes a few minutes.
export const WINDOWS = [{ hours: 1, label: "hour" }, { hours: 6, label: "6 hours" }, { hours: 24, label: "24 hours" }] as const;
/** More transactions than this in a window is a bot or a market maker, not a PnL screenshot. */
export const MAX_TXS = 40;

export type Rpc = { method: string; params: unknown[] };
const hex = (n: number) => `0x${n.toString(16)}`;
const pad = (a: string) => `0x${a.slice(2).toLowerCase().padStart(64, "0")}`;
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

/** One JSON-RPC batch to Daybreak, waiting and trying again (up to six times) when it says "rate limited". */
export async function batch<T>(calls: Rpc[], signal?: AbortSignal): Promise<T[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(LOGS_RPC, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(calls.map((c, id) => ({ jsonrpc: "2.0", id, ...c }))),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
    });
    const j = (await res.json().catch(() => null)) as { id: number; result?: T; error?: { code?: number; message?: string } }[] | { error?: { code?: number } } | null;
    const limited = res.status === 429 || (Array.isArray(j) ? j.some((x) => x.error?.code === -32005) : j?.error?.code === -32005);
    if (limited && attempt < 6) {
      await sleep(Math.min(12_000, Number(res.headers.get("retry-after")) * 1000 || 1000 * 2 ** attempt), signal);
      continue;
    }
    if (!Array.isArray(j)) throw new Error("The chain's log reader did not answer. Try again in a minute.");
    return [...j].sort((a, b) => a.id - b.id).map((x) => {
      if (x.error || x.result === undefined) throw new Error(x.error?.message ?? "The chain's log reader gave no answer.");
      return x.result;
    });
  }
}

export type WalletRead = {
  token: Asset; quote: Asset | null; position: Position; figures: ChainFigures | null;
  /** Blocks read, and the window's label ("24 hours"). */
  from: number; to: number; window: string;
};

/** Every trade of `token` by `wallet` in the last `hours`, the position they make, and the chain's PnL figures. */
export async function readWallet(wallet: string, token: string, hours: number, opts: { signal?: AbortSignal; onStep?: (s: string) => void } = {}): Promise<WalletRead> {
  const { signal, onStep } = opts;
  if (!isAddress(wallet)) throw new Error("The wallet is a 0x address of 42 characters.");
  if (!isAddress(token)) throw new Error("The token is its contract address: 0x and 40 hex characters. A ticker can be copied by any token.");
  const label = WINDOWS.find((w) => w.hours === hours)?.label ?? `${hours} hours`;
  onStep?.("Reading the token…");
  const [tokenAsset, [headHex]] = await Promise.all([asset(token.toLowerCase(), signal), batch<string>([{ method: "eth_blockNumber", params: [] }], signal)]);
  const to = Number(BigInt(headHex)) - BEHIND;
  // Blocks per second from the last 200,000 blocks, so the window is the asked hours of chain time. The balance at the
  // window's end is read now: Daybreak keeps the state of recent blocks only, and the scan can take minutes.
  const [a, b, endHex] = await batch<{ timestamp: string } | null | string>([
    { method: "eth_getBlockByNumber", params: [hex(to), false] }, { method: "eth_getBlockByNumber", params: [hex(to - 200_000), false] },
    { method: "eth_call", params: [{ to: token, data: `0x70a08231${pad(wallet).slice(2)}` }, hex(to)] },
  ], signal) as [{ timestamp: string } | null, { timestamp: string } | null, string];
  const rate = a && b ? 200_000 / Math.max(1, Number(BigInt(a.timestamp)) - Number(BigInt(b.timestamp))) : 10;
  const from = Math.max(0, to - Math.round(hours * 3600 * rate));

  const calls: Rpc[] = [];
  for (let s = from; s <= to; s += STEP) {
    const e = Math.min(to, s + STEP - 1);
    for (const topics of [[TOPIC.transfer, pad(wallet)], [TOPIC.transfer, null, pad(wallet)]]) calls.push({ method: "eth_getLogs", params: [{ address: token, fromBlock: hex(s), toBlock: hex(e), topics }] });
  }
  const hashes = new Set<string>();
  for (let i = 0; i < calls.length; i += PER_BATCH) {
    onStep?.(`Reading the wallet's moves of ${tokenAsset.symbol}: ${Math.round((i / calls.length) * 100)}%`);
    const got = await batch<{ transactionHash: string; removed?: boolean }[]>(calls.slice(i, i + PER_BATCH), signal);
    for (const logs of got) for (const l of logs) if (!l.removed) hashes.add(l.transactionHash.toLowerCase());
    if (hashes.size > MAX_TXS) throw new Error(`This wallet moved ${tokenAsset.symbol} more than ${MAX_TXS} times in the last ${label}: that is a bot or a market maker, not one trade to check.`);
  }

  onStep?.(`Reading ${hashes.size} transaction${hashes.size === 1 ? "" : "s"}…`);
  const list = [...hashes];
  const txs = [];
  for (let i = 0; i < list.length; i += 4) txs.push(...(await Promise.all(list.slice(i, i + 4).map((h) => readTx(h, signal)))));
  const units = (raw: bigint) => `${signedUnits(raw, tokenAsset.decimals, 4, false)} ${tokenAsset.symbol}`;
  const position = positionOf(wallet, token, txs, BigInt(endHex), { window: `last ${label}`, units });

  let quote: Asset | null = null, figures: ChainFigures | null = null;
  if (position.pnl) {
    onStep?.("Reading the price…");
    const p = position.pnl;
    quote = await asset(p.quote, signal);
    let usdPerQuote: number | null = null;
    if (p.quote === USDG) usdPerQuote = 1;
    else if (p.quote === ETH) {
      const lastSell = [...p.trades].reverse().find((t) => t.side === "sell")!;
      const usd = await ethUsdE6(lastSell.block, signal).catch(() => null);
      usdPerQuote = usd ? Number(usd.perEthE6) / 1e6 : null;
    }
    figures = figuresOf(p, quote, usdPerQuote, position.complete, position.why);
  }
  return { token: tokenAsset, quote, position, figures, from, to, window: label };
}
