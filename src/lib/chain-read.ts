import { bucketize, decodeAbiString, decodeTransfer, steps, TRANSFER_TOPIC, validSpec, type ChartData, type ChartMetric, type ChartSpec, type RpcLog, type TokenMeta, type TransferLog } from "./chart.ts";
import { MAX_CANDIDATES, TOP_N, topWallets } from "./data-cards.ts";

/**
 * Reads for the onchain chart card (update 22), made in the visitor's own browser, straight from Robinhood Chain's
 * public RPC endpoints: no Lumeo server in between, so the Worker spends no CPU on them, and anyone can see where the
 * figures come from. A read either returns every log of the range or fails: a step that keeps failing fails the
 * whole read, never a chart with a gap in it.
 */

const RPCS = ["https://robinhood.drpc.org", "https://rpc.mainnet.chain.robinhood.com"];
const CONCURRENCY = 6;
/** Stay this many blocks behind the head, so a log not yet served by one endpoint is not missed. */
const BEHIND = 30;

let id = 0;
export async function call<T>(method: string, params: unknown[], signal?: AbortSignal, prefer = 0): Promise<T> {
  let last: unknown = null;
  for (let i = 0; i < RPCS.length; i++) {
    const url = RPCS[(prefer + i) % RPCS.length];
    // The free mirror answers "rate limit" to a burst: wait and ask it again before moving on.
    for (let tries = 0; ; tries++) {
      try {
        const res = await fetch(url, {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000),
        });
        const j = (await res.json().catch(() => ({ error: { message: `HTTP ${res.status}` } }))) as { result?: T; error?: { message?: string } };
        if (j.error || j.result === undefined) throw new Error(j.error?.message ?? `no result from ${new URL(url).host}`);
        return j.result;
      } catch (e) {
        if (signal?.aborted) throw e;
        last = e;
        if (tries < 5 && /rate limit|HTTP 429|too many/i.test(String((e as Error)?.message))) { await new Promise((r) => setTimeout(r, 500 * 2 ** tries)); continue; }
        break;
      }
    }
  }
  throw last instanceof Error ? last : new Error("The chain could not be reached.");
}

const hex = (n: number) => `0x${n.toString(16)}`;

export async function headBlock(signal?: AbortSignal): Promise<number> {
  return Number(BigInt(await call<string>("eth_blockNumber", [], signal))) - BEHIND;
}

export async function blockTime(n: number, signal?: AbortSignal): Promise<number> {
  const b = await call<{ timestamp: string } | null>("eth_getBlockByNumber", [hex(n), false], signal);
  if (!b) throw new Error(`Block ${n} is not there yet.`);
  return Number(BigInt(b.timestamp));
}

export async function tokenMeta(address: string, signal?: AbortSignal): Promise<TokenMeta> {
  const ask = (data: string) => call<string>("eth_call", [{ to: address, data }, "latest"], signal);
  let decimals: number;
  try {
    const d = await ask("0x313ce567");
    decimals = Number(BigInt(d));
  } catch {
    throw new Error("That address is not a token on Robinhood Chain (it has no decimals()).");
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) throw new Error("That token reports an impossible number of decimals.");
  const [symbol, name] = await Promise.all([ask("0x95d89b41").then(decodeAbiString).catch(() => ""), ask("0x06fdde03").then(decodeAbiString).catch(() => "")]);
  return { address: address.toLowerCase(), symbol: symbol.slice(0, 20), name: name.slice(0, 60), decimals };
}

/** The spec for the last `blocks` blocks of the chain. */
export async function latestSpec(token: string, blocks: number, metric: ChartMetric, buckets: number, signal?: AbortSignal): Promise<ChartSpec> {
  const to = await headBlock(signal);
  return { token: token.toLowerCase(), from: to - blocks + 1, to, buckets, metric };
}

/** Every Transfer log of the token in the spec's blocks, then the chart. `onProgress` gets 0–1. */
export async function readChart(spec: ChartSpec, opts: { onProgress?: (p: number) => void; signal?: AbortSignal } = {}): Promise<ChartData> {
  const r = await readTransfers(spec, opts);
  return { spec, token: r.token, time: r.time, ...bucketize(spec, r.logs) };
}

/** Every Transfer log of the token in the spec's blocks, with the token and the blocks' times (cards, update 32). */
export async function readTransfers(spec: ChartSpec, opts: { onProgress?: (p: number) => void; signal?: AbortSignal } = {}): Promise<{ token: TokenMeta; time: { from: number; to: number }; logs: TransferLog[] }> {
  if (!validSpec(spec)) throw new Error("That chart link is not valid.");
  const [token, tFrom, tTo] = await Promise.all([tokenMeta(spec.token, opts.signal), blockTime(spec.from, opts.signal), blockTime(spec.to, opts.signal)]);
  const ranges = steps(spec);
  const logs: TransferLog[] = [];
  let next = 0, done = 0;
  const worker = async () => {
    while (next < ranges.length) {
      const [a, b] = ranges[next++];
      let got: RpcLog[] | null = null;
      for (let attempt = 0; attempt < 3 && !got; attempt++) {
        try {
          got = await call<RpcLog[]>("eth_getLogs", [{ address: spec.token, fromBlock: hex(a), toBlock: hex(b), topics: [TRANSFER_TOPIC] }], opts.signal, attempt);
        } catch (e) {
          if (opts.signal?.aborted || attempt === 2) throw e;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
      for (const l of got!) { const t = decodeTransfer(l); if (t) logs.push(t); }
      opts.onProgress?.(++done / ranges.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ranges.length) }, () => worker()));
  return { token, time: { from: tFrom, to: tTo }, logs };
}

/** Which of these addresses are contracts (pools, routers) at the given block. A wallet that only points to smart-account code (EIP-7702, 0xef0100…) is still someone's wallet. */
export async function contractsAmong(addresses: string[], block: number, signal?: AbortSignal): Promise<Set<string>> {
  const out = new Set<string>();
  await Promise.all(addresses.map(async (a) => {
    const code = await call<string>("eth_getCode", [a, hex(block)], signal);
    if (code && code !== "0x" && !code.toLowerCase().startsWith("0xef0100")) out.add(a.toLowerCase());
  }));
  return out;
}

/** The wallets that received the most: down the ranked list, a batch at a time, until there are enough of them. */
export async function topReceivers(ranked: { address: string; amount: bigint }[], block: number, signal?: AbortSignal) {
  const contracts = new Set<string>();
  let looked = 0;
  while (looked < Math.min(ranked.length, MAX_CANDIDATES) && topWallets(ranked.slice(0, looked), contracts).length < TOP_N) {
    for (const a of await contractsAmong(ranked.slice(looked, looked + 40).map((x) => x.address), block, signal)) contracts.add(a);
    looked = Math.min(ranked.length, looked + 40);
  }
  return { top: topWallets(ranked.slice(0, looked), contracts), looked, contracts: contracts.size };
}
