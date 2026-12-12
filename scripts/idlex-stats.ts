// Reads the Idlex stats card's figures: every event of Idlex's four contracts on Robinhood Chain (through Lumeo's
// chain-read), plus /api/network/state and /checks from the Idlex API. Writes brand/x/idlex-collab/stats.json (the
// card spec the video and the stills draw) and stats-sources.md (every figure with its source; the card's QR).
// Usage: node --experimental-strip-types scripts/idlex-stats.ts
// Where local DNS is filtered, pin the official RPC host: RPC_IP=104.20.46.209 node --experimental-strip-types ...
import { writeFileSync } from "node:fs";
import { call } from "../src/lib/chain-read.ts";
import { IDLEX, idlexStatsSpec, readIdlexLogs, sourcesOf, totalsOf, type IdlexApi } from "../src/lib/idlex-stats.ts";

if (process.env.RPC_IP) {
  const { Agent, setGlobalDispatcher } = await import("undici");
  const ip = process.env.RPC_IP;
  const dns = await import("node:dns");
  setGlobalDispatcher(new Agent({ connect: { lookup: (host: string, opts: { all?: boolean }, cb: (e: null, a: unknown, f?: number) => void) => (host === "rpc.mainnet.chain.robinhood.com" ? cb(null, opts.all ? [{ address: ip, family: 4 }] : ip, 4) : dns.lookup(host, opts as never, cb as never)) } as never }));
}

const OUT = "brand/x/idlex-collab";
const rpc = <T>(method: string, params: unknown[]) => call<T>(method, params, undefined, 1); // the official endpoint first: it allows wide log ranges
const head = Number(BigInt(await rpc<string>("eth_blockNumber", []))) - 30;
const block = await rpc<{ timestamp: string }>("eth_getBlockByNumber", [`0x${head.toString(16)}`, false]);
const time = Number(BigInt(block.timestamp));
const blocks = { from: IDLEX.fromBlock, to: head };
const logs = await readIdlexLogs(blocks, rpc);

const get = async (path: string) => { const r = await fetch(`${IDLEX.api}/${path}`, { headers: { accept: "application/json" } }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
const [state, checks] = await Promise.all([get("state"), get("checks")]);
const api: IdlexApi = {
  state: { totals: { verified: state.totals.verified, nodes: state.totals.nodes }, nodes: state.nodes.map((n: { online: boolean; caps: string[] }) => ({ online: n.online, caps: n.caps })) },
  checks: { models: checks.models.map((m: { model: string; verified: number }) => ({ model: m.model, verified: m.verified })) },
  at: Math.floor(Date.now() / 1000),
};

const totals = totalsOf(logs, blocks);
const spec = idlexStatsSpec(totals, api, time);
const sources = sourcesOf(totals, api);
const big = (_: string, v: unknown) => (typeof v === "bigint" ? v.toString() : v);
writeFileSync(`${OUT}/stats.json`, JSON.stringify({ readAt: new Date(time * 1000).toISOString(), blocks, logs: logs.length, totals, api, spec, sources }, big, 2) + "\n");

const md = [
  "# Idlex stats card: every figure and its source",
  "",
  `Read ${new Date(time * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC from Robinhood Chain (chain id ${IDLEX.chainId}), blocks ${blocks.from.toLocaleString("en-US")} to ${blocks.to.toLocaleString("en-US")}, and from the Idlex API.`,
  "Onchain figures are sums of the contracts' own events; the link is the latest transaction behind each one, and the note links every event. Figures marked \"Idlex API\" come from the Idlex API, not from the chain.",
  "",
  "| Figure | Value | Source | Link | How |",
  "|---|---|---|---|---|",
  ...sources.map((s) => `| ${s.figure} | ${s.value} | ${s.kind} | ${s.link} | ${s.note} |`),
  "",
  "Contracts: ComputeCredits " + IDLEX.credits + ", NodeRewardsV2 " + IDLEX.rewards + ", HolderVault " + IDLEX.vault + ", ProofLedger " + IDLEX.ledger + ", $IDLEX " + IDLEX.token + ".",
  "Idlex's contracts are unaudited.",
  "",
  "Read again: `node --experimental-strip-types scripts/idlex-stats.ts` (code: src/lib/idlex-stats.ts).",
  "",
].join("\n");
writeFileSync(`${OUT}/stats-sources.md`, md);
console.log(JSON.stringify({ logs: logs.length, spec }, big, 2));
