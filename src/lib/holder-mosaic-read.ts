import { decodeTransfer, TRANSFER_TOPIC, type RpcLog, type TokenMeta, type TransferLog } from "./chart.ts";
import { tokenMeta } from "./chain-read.ts";
import { holderSet, type Holder } from "./holder-mosaic.ts";
import { batch, PER_BATCH, type Rpc } from "./wallet-read.ts";

/**
 * Reads for the holder mosaic, made in the visitor's browser. First the token's whole history from Robinhood Chain's
 * own RPC, which answers millions of blocks a query for one address: that gives every current holder. When that RPC
 * cannot be reached (rate limited, or blocked on some networks) the last RECENT_HOURS are read from Daybreak, 2,000
 * blocks a query, and the layer says it shows the holders active in that window. A refresh reads only the blocks since
 * the last read, from Daybreak, and adds them to what is kept here for the session.
 */

const FULL_RPC = "https://rpc.mainnet.chain.robinhood.com";
const FULL_SPAN = 5_000_000, STEP = 2000, BEHIND = 30;
/** About ten blocks a second on Robinhood Chain (chart.ts). */
const BLOCKS_PER_HOUR = 36_000;
export const RECENT_HOURS = 6;

export type HolderRead = { token: TokenMeta; holders: Holder[]; mode: "all" | "recent"; block: number };
type Kept = { token: TokenMeta; logs: TransferLog[]; mode: "all" | "recent"; to: number };
const kept = new Map<string, Kept>();

const hex = (n: number) => `0x${n.toString(16)}`;
const logsCall = (token: string, a: number, b: number): Rpc => ({ method: "eth_getLogs", params: [{ address: token, fromBlock: hex(a), toBlock: hex(b), topics: [TRANSFER_TOPIC] }] });
const decode = (ls: RpcLog[]) => ls.map(decodeTransfer).filter((t): t is TransferLog => !!t);

async function head(signal?: AbortSignal) {
  const [h] = await batch<string>([{ method: "eth_blockNumber", params: [] }], signal);
  return Number(BigInt(h)) - BEHIND;
}

/** Transfer logs in [from, to] from Daybreak, a batch of 2,000-block queries at a time. `onProgress` gets 0–1. */
async function recentLogs(token: string, from: number, to: number, signal?: AbortSignal, onProgress?: (p: number) => void): Promise<TransferLog[]> {
  const calls: Rpc[] = [];
  for (let a = from; a <= to; a += STEP) calls.push(logsCall(token, a, Math.min(to, a + STEP - 1)));
  const out: TransferLog[] = [];
  for (let i = 0; i < calls.length; i += PER_BATCH) {
    for (const ls of await batch<RpcLog[]>(calls.slice(i, i + PER_BATCH), signal)) out.push(...decode(ls));
    onProgress?.(Math.min(1, (i + PER_BATCH) / calls.length));
  }
  return out;
}

/** The whole history from the chain's own RPC, in spans of FULL_SPAN blocks. Throws when any span fails. */
async function fullLogs(token: string, to: number, signal?: AbortSignal, onProgress?: (p: number) => void): Promise<TransferLog[]> {
  const out: TransferLog[] = [];
  for (let a = 0; a <= to; a += FULL_SPAN) {
    const res = await fetch(FULL_RPC, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...logsCall(token, a, Math.min(to, a + FULL_SPAN - 1)) }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
    });
    const j = (await res.json()) as { result?: RpcLog[]; error?: { message?: string } };
    if (!Array.isArray(j.result)) throw new Error(j.error?.message ?? `HTTP ${res.status}`);
    out.push(...decode(j.result));
    onProgress?.(Math.min(1, (a + FULL_SPAN) / to));
  }
  return out;
}

/** The token's current holders. A second call for the same token in the session reads only the new blocks. */
export async function readHolders(address: string, opts: { signal?: AbortSignal; onProgress?: (p: number) => void } = {}): Promise<HolderRead> {
  const token = address.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(token)) throw new Error("The token is its contract address: 0x and 40 hex characters.");
  const { signal, onProgress } = opts;
  const to = await head(signal);
  let k = kept.get(token);
  if (k && to > k.to) k = { ...k, logs: [...k.logs, ...(await recentLogs(token, k.to + 1, to, signal, onProgress))], to };
  if (!k) {
    const meta = await tokenMeta(token, signal);
    try {
      k = { token: meta, logs: await fullLogs(token, to, signal, onProgress), mode: "all", to };
    } catch (e) {
      if (signal?.aborted) throw e;
      onProgress?.(0);
      k = { token: meta, logs: await recentLogs(token, Math.max(0, to - RECENT_HOURS * BLOCKS_PER_HOUR + 1), to, signal, onProgress), mode: "recent", to };
    }
  }
  kept.set(token, k);
  return { token: k.token, holders: holderSet(k.logs, token), mode: k.mode, block: k.to };
}
