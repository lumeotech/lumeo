import "server-only";
import { createPublicClient, decodeEventLog, defineChain, fallback, http, parseAbi, parseAbiItem, type Address, type Hex } from "viem";
import { AGENT_CHAIN, exactUnits, kindOf, type ChainEvent, type TokenInfo } from "@/lib/agent";
import { isFinal } from "@/lib/tx-cache";

/**
 * Read-only Robinhood Chain access for the agent: token details, the burn and mint Transfers of one transaction, and
 * the burns and mints of a token in a block range. No keys, no writes. RPCs are tried in order: AGENT_RPC_URL,
 * CHAIN_RPC_URL, the chain's public RPC, then a public mirror. Log queries go in steps of LOG_STEP blocks, the most
 * the free public endpoints accept.
 */

const RPCS = [process.env.AGENT_RPC_URL, process.env.CHAIN_RPC_URL, "https://rpc.mainnet.chain.robinhood.com", "https://robinhood.drpc.org"]
  .filter((u): u is string => !!u && /^https:\/\//.test(u))
  .filter((u, i, a) => a.indexOf(u) === i);

export const LOG_STEP = 100n;
/** At most this many blocks per watch call (about 100 seconds of chain time); the studio catches up over polls. */
export const MAX_SCAN = 1000n;

const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const ERC20 = parseAbi(["function decimals() view returns (uint8)", "function symbol() view returns (string)", "function name() view returns (string)"]);

const client = () =>
  createPublicClient({
    chain: defineChain({ id: AGENT_CHAIN.id, name: AGENT_CHAIN.name, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: RPCS } } }),
    transport: fallback(RPCS.map((u) => http(u, { timeout: 6_000, retryCount: 0 }))),
  });

const tokenCache = new Map<string, TokenInfo>();

export async function tokenInfo(address: string): Promise<TokenInfo> {
  const key = address.toLowerCase();
  const hit = tokenCache.get(key);
  if (hit) return hit;
  const c = client();
  const a = address as Address;
  const [decimals, symbol, name] = await Promise.all([
    c.readContract({ address: a, abi: ERC20, functionName: "decimals" }),
    c.readContract({ address: a, abi: ERC20, functionName: "symbol" }).catch(() => ""),
    c.readContract({ address: a, abi: ERC20, functionName: "name" }).catch(() => ""),
  ]);
  const info = { address: a, name: String(name).slice(0, 60), symbol: String(symbol).slice(0, 20), decimals: Number(decimals) };
  tokenCache.set(key, info);
  return info;
}

type RawLog = { address: string; data: Hex; topics: [Hex, ...Hex[]] | []; transactionHash: string | null; blockNumber: bigint | null; logIndex: number | null };

async function toEvents(logs: RawLog[], only?: string): Promise<ChainEvent[]> {
  const out: ChainEvent[] = [];
  for (const l of logs) {
    if (only && l.address.toLowerCase() !== only.toLowerCase()) continue;
    let args: { from: string; to: string; value: bigint };
    try {
      args = decodeEventLog({ abi: [TRANSFER], data: l.data, topics: l.topics as [Hex, ...Hex[]] }).args as typeof args;
    } catch {
      continue;
    }
    const kind = kindOf(args.from, args.to);
    if (!kind || args.value <= 0n) continue;
    let token: TokenInfo;
    try { token = await tokenInfo(l.address); } catch (e) {
      if (isFinal(e)) continue; // not an ERC-20 we can read
      throw e; // a busy or slow RPC: fail the read rather than return (and cache) a partial answer
    }
    out.push({
      id: `${l.transactionHash}:${l.logIndex}`, kind, token, tx: String(l.transactionHash), block: Number(l.blockNumber), logIndex: Number(l.logIndex),
      from: args.from, to: args.to, raw: args.value.toString(), exact: exactUnits(args.value, token.decimals),
    });
  }
  return out;
}

/** The burns and mints in one transaction (any ERC-20 in it, or only `token` when given). */
export async function eventsInTx(tx: string, token?: string): Promise<ChainEvent[]> {
  const r = await client().getTransactionReceipt({ hash: tx as Hex });
  if (r.status !== "success") return [];
  return toEvents(r.logs as RawLog[], token);
}

export const headBlock = () => client().getBlockNumber();

/** One transaction's burns and mints with its block and the block's time (unix seconds). Three to five reads. */
export async function txWithTime(tx: string): Promise<{ events: ChainEvent[]; block: number; time: number | null; ok: boolean }> {
  const c = client();
  const r = await c.getTransactionReceipt({ hash: tx as Hex });
  const block = Number(r.blockNumber);
  const time = await c.getBlock({ blockNumber: r.blockNumber }).then((b) => Number(b.timestamp)).catch(() => null);
  if (r.status !== "success") return { events: [], block, time, ok: false };
  return { events: await toEvents(r.logs as RawLog[]), block, time, ok: true };
}

/** The burns and mints of `token` from `from` to `to` (inclusive), scanned in LOG_STEP steps. */
export async function eventsInRange(token: string, from: bigint, to: bigint): Promise<ChainEvent[]> {
  const c = client();
  const logs: RawLog[] = [];
  for (let a = from; a <= to; a += LOG_STEP) {
    const b = a + LOG_STEP - 1n < to ? a + LOG_STEP - 1n : to;
    // One query per step for every Transfer of the token; toEvents keeps only burns and mints.
    logs.push(...((await c.getLogs({ address: token as Address, event: TRANSFER, fromBlock: a, toBlock: b })) as unknown as RawLog[]));
  }
  return toEvents(logs);
}
