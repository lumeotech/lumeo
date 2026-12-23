import { displayFigure, exactUnits, txUrl } from "./agent.ts";
import type { CardSpec } from "./cards.ts";
import { utcDate, type RpcLog } from "./chart.ts";

/**
 * The Idlex stats card (Lumeo × Idlex collab): the Stats card drawn from Idlex's own contracts on Robinhood Chain,
 * plus two figures from the Idlex API that are marked as such. Every figure keeps its source (a transaction, a
 * contract's events, or an API route) so the card's QR can lead to all of them. Pure: the reads are in
 * readIdlexLogs (chain-read's call) and the API fetch is the caller's.
 */

export const IDLEX = {
  chainId: 4663,
  credits: "0xb1037657e9bd6a589ec5743f93e4af39da26a67e",
  rewards: "0xf5304d4a2aa557d535ba671a81695a7f5d8a18e5",
  vault: "0x7ef6c1c8e60e93dbb7332572fa912d32ef551c8c",
  ledger: "0x0d03d80729837fbcfe720bd70879254fa4771cfb",
  token: "0x524988ccc8d7a23566e2fffb24b1b07e5aa2f134",
  /** No Idlex contract has a log before this block (Idlex's own proof checker starts here). */
  fromBlock: 116_295_000,
  api: "https://www.idlex.network/api/network",
} as const;

/** keccak256 of each event signature (checked in tests/idlex-stats.test.ts). */
export const TOPIC = {
  DepositedUsdg: "0xe19ca70442e3c550554706676e5e7697f5de425999f96aec03c0ac81d1394efe",
  DepositedIdlex: "0x8cea07e8c33db45b6afe40376a72ce0efa7feb2ac14314d11a877526b92611d0",
  JobCharged: "0xdca044c67e45381771289c607f0f3677e3b42716c907bd668fa29a9596d2f672",
  Settled: "0x659c2abf93ec4fd11187cfd5f160f91aeffb0983e04297c8961b861cba2d0dbc",
  Credited: "0xf432ef2356c0375ce74f7035f98bf601040d0824de3f2d5797b79c7f13eb1318",
  Claimed: "0xf7a40077ff7a04c7e61f6f26fb13774259ddf1b6bce9ecf26a8276cdd3992683",
  Distributed: "0x111fc853aa68ca36b7b835743bcf2e6adb597374a1520d20bf6c97630c5b0bde",
  Swapped: "0x3a9a9f34f5831e9c8ecb66ab3aa308b2ff31eaca434615f6c9cadc656a9af71c",
  Sealed: "0xaa8ecdfe2163ad2068b9e3e776aa8abab92a32236e079fec8f4d5ed7af799056",
} as const;

export type IdlexLog = RpcLog & { address: string; transactionHash: string; logIndex: string };

const word = (data: string, i: number) => BigInt(`0x${data.slice(2 + 64 * i, 66 + 64 * i) || "0"}`);
const isAt = (l: IdlexLog, address: string, topic: string) => !l.removed && l.address.toLowerCase() === address && l.topics[0]?.toLowerCase() === topic;
const order = (a: IdlexLog, b: IdlexLog) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex));

export type Latest = { tx: string; block: number } | null;
export type IdlexTotals = {
  /** ProofLedger Sealed: one Merkle root of verified-job receipts per 6-hour epoch. */
  seals: { epochs: number; jobs: bigint; perEpoch: { epoch: number; count: number }[]; latest: Latest };
  /** ComputeCredits: paid deposits, charged jobs and settlements to the Holder Vault. */
  deposits: { usdg: bigint; idlex: bigint; count: number; latest: Latest };
  charged: { jobs: number; credits: bigint; latest: Latest };
  settled: { epochs: number; jobs: bigint; credits: bigint; toVaultUsdg: bigint; toVaultIdlex: bigint; latest: Latest };
  /** NodeRewardsV2: hourly $IDLEX credits to node owners, and their claims. */
  credited: { rounds: number; jobs: bigint; amount: bigint; latest: Latest };
  claimed: { count: number; amount: bigint; latest: Latest };
  /** HolderVault: payouts to holders in NVDA (stock token), and the swaps that bought it. */
  distributed: { epochs: number; nvda: bigint; latest: Latest };
  swapped: { count: number; nvdaOut: bigint; latest: Latest };
  blocks: { from: number; to: number };
};

/** Sums every event of the four Idlex contracts in the logs; anything else is ignored. */
export function totalsOf(logs: IdlexLog[], blocks: { from: number; to: number }): IdlexTotals {
  const sorted = [...logs].sort(order);
  const at = (a: string, t: string) => sorted.filter((l) => isAt(l, a, t));
  const last = (ls: IdlexLog[]): Latest => (ls.length ? { tx: ls[ls.length - 1].transactionHash, block: Number(BigInt(ls[ls.length - 1].blockNumber)) } : null);
  const sum = (ls: IdlexLog[], i: number) => ls.reduce((s, l) => s + word(l.data, i), 0n);

  const sealed = at(IDLEX.ledger, TOPIC.Sealed);
  const perEpoch = sealed.map((l) => ({ epoch: Number(BigInt(l.topics[1])), count: Number(word(l.data, 1)) })).sort((a, b) => a.epoch - b.epoch);
  const usdg = at(IDLEX.credits, TOPIC.DepositedUsdg), idl = at(IDLEX.credits, TOPIC.DepositedIdlex);
  const charged = at(IDLEX.credits, TOPIC.JobCharged), settled = at(IDLEX.credits, TOPIC.Settled);
  const credited = at(IDLEX.rewards, TOPIC.Credited), claimed = at(IDLEX.rewards, TOPIC.Claimed);
  const dist = at(IDLEX.vault, TOPIC.Distributed), swaps = at(IDLEX.vault, TOPIC.Swapped);
  return {
    seals: { epochs: sealed.length, jobs: sum(sealed, 1), perEpoch, latest: last(sealed) },
    deposits: { usdg: sum(usdg, 0), idlex: sum(idl, 0), count: usdg.length + idl.length, latest: last([...usdg, ...idl].sort(order)) },
    charged: { jobs: charged.length, credits: sum(charged, 0), latest: last(charged) },
    settled: { epochs: settled.length, jobs: sum(settled, 0), credits: sum(settled, 1), toVaultUsdg: sum(settled, 2), toVaultIdlex: sum(settled, 3), latest: last(settled) },
    credited: { rounds: credited.length, jobs: sum(credited, 2), amount: sum(credited, 3), latest: last(credited) },
    claimed: { count: claimed.length, amount: sum(claimed, 0), latest: last(claimed) },
    distributed: { epochs: dist.length, nvda: sum(dist, 1), latest: last(dist) },
    swapped: { count: swaps.length, nvdaOut: sum(swaps, 1), latest: last(swaps) },
    blocks,
  };
}

/** The two Idlex API answers the card uses (GET /api/network/state and /api/network/checks), cut to what it reads. */
export type IdlexApi = {
  state: { totals: { verified: string; nodes: string }; nodes: { online: boolean; caps: string[] }[] };
  checks: { models: { model: string; verified: number }[] };
  /** When the API was read (unix seconds). */
  at: number;
};

export type Source = { figure: string; value: string; kind: "onchain" | "Idlex API" | "Lumeo API"; link: string; note: string };

const group = (n: number | bigint) => n.toLocaleString("en-US");
const units = (v: bigint, decimals: number, places = 0) => displayFigure(exactUnits(v, decimals), places);
const events = (address: string) => `https://robin.etherscan.io/address/${address}#events`;

/** Each figure with where it can be checked: the latest transaction and the contract's events, or the API route. */
export function sourcesOf(t: IdlexTotals, api: IdlexApi): Source[] {
  const chain = (figure: string, value: string, latest: Latest, address: string, what: string): Source =>
    ({ figure, value, kind: "onchain", link: latest ? txUrl(latest.tx) : events(address), note: `${what}; every event: ${events(address)}` });
  return [
    chain("Jobs sealed in ProofLedger", group(t.seals.jobs), t.seals.latest, IDLEX.ledger, `sum of Sealed(count) over ${t.seals.epochs} epochs`),
    chain("Epochs sealed", group(t.seals.epochs), t.seals.latest, IDLEX.ledger, "Sealed events"),
    chain("$IDLEX credited to node owners", units(t.credited.amount, 18), t.credited.latest, IDLEX.rewards, `sum of Credited(amount) over ${t.credited.rounds} hourly rounds`),
    chain("Jobs in those credits", group(t.credited.jobs), t.credited.latest, IDLEX.rewards, "sum of Credited(jobs)"),
    chain("$IDLEX claimed by node owners", units(t.claimed.amount, 18), t.claimed.latest, IDLEX.rewards, `sum of Claimed(amount), ${t.claimed.count} claims`),
    chain("NVDA paid to $IDLEX holders", units(t.distributed.nvda, 18, 2), t.distributed.latest, IDLEX.vault, `sum of Distributed(nvda) over ${t.distributed.epochs} epoch payouts (the NVDA token has 18 decimals)`),
    chain("Paid jobs settled to the Holder Vault", group(t.settled.jobs), t.settled.latest, IDLEX.credits, `sum of Settled(jobs) over ${t.settled.epochs} settlements`),
    chain("USDG settled to the Holder Vault", units(t.settled.toVaultUsdg, 6, 2), t.settled.latest, IDLEX.credits, "sum of Settled(toVaultUsdg)"),
    ...apiSources(api),
  ];
}

/** The figures read from the Idlex API, each with its route. Cheap enough to read on every page view. */
export function apiSources(api: IdlexApi): Source[] {
  const online = api.state.nodes.filter((n) => n.online).length;
  const sd15 = api.checks.models.find((m) => m.model === "sd15")?.verified ?? 0;
  return [
    { figure: "Verified jobs, all time", value: group(Number(api.state.totals.verified)), kind: "Idlex API", link: `${IDLEX.api}/state`, note: "totals.verified, from the Idlex API" },
    { figure: "Nodes online", value: group(online), kind: "Idlex API", link: `${IDLEX.api}/state`, note: "nodes[].online, from the Idlex API" },
    { figure: "sd15 images verified", value: group(sd15), kind: "Idlex API", link: `${IDLEX.api}/checks`, note: "models[sd15].verified, from the Idlex API" },
  ];
}

/** GET /api/network/status, cut to what /idlex reads. `level` is "ok" or "degraded". */
export type IdlexStatus = { level: string; gpusOnline: number; verified24h: number };

/** Reads the status answer defensively: anything missing or malformed gives null, never a made-up figure. */
export function parseStatus(j: unknown): IdlexStatus | null {
  const o = j as { level?: unknown; gpus?: { online?: unknown }; jobs?: { verified24h?: unknown } } | null;
  const gpus = Number(o?.gpus?.online), verified = Number(o?.jobs?.verified24h);
  if (typeof o?.level !== "string" || !Number.isSafeInteger(gpus) || gpus < 0 || !Number.isSafeInteger(verified) || verified < 0) return null;
  return { level: o.level, gpusOnline: gpus, verified24h: verified };
}

export const statusSources = (s: IdlexStatus): Source[] => [
  { figure: "GPU nodes online", value: group(s.gpusOnline), kind: "Idlex API", link: `${IDLEX.api}/status`, note: "gpus.online, from the Idlex API" },
  { figure: "Jobs verified, last 24 hours", value: group(s.verified24h), kind: "Idlex API", link: `${IDLEX.api}/status`, note: "jobs.verified24h, from the Idlex API" },
];

/** Token amounts paid or deposited. lumeo.technology shows none of them (no payout or pool figures on the site). */
export const PAYOUT_FIGURES: ReadonlySet<string> = new Set([
  "$IDLEX credited to node owners", "$IDLEX claimed by node owners", "NVDA paid to $IDLEX holders", "USDG settled to the Holder Vault",
]);
export const siteSources = (sources: Source[]) => sources.filter((s) => !PAYOUT_FIGURES.has(s.figure));

/** Where the card's QR leads: the list of every figure and its source, in Lumeo's public repo. */
export const SOURCES_URL = "https://github.com/lumeotech/lumeo/blob/main/brand/x/idlex-collab/stats-sources.md";
export const API_MARK = "* from the Idlex API, not onchain";

/**
 * The Stats card for Idlex: jobs sealed onchain as the figure, one bar per sealed epoch (the last 12), and tiles for
 * the rewards and payouts. API figures carry the card's "typed" star and the line that says where they come from.
 */
export function idlexStatsSpec(t: IdlexTotals, api: IdlexApi, time: number): CardSpec {
  const bars = t.seals.perEpoch.slice(-12).map((e) => e.count);
  const online = api.state.nodes.filter((n) => n.online).length;
  return {
    kicker: "Idlex · GPU network · Robinhood Chain",
    hero: group(t.seals.jobs),
    sub: `jobs sealed onchain in ${group(t.seals.epochs)} epochs`,
    chart: bars.length >= 2 ? { kind: "bars", series: bars } : null,
    tiles: [
      { label: "$IDLEX to nodes", value: units(t.credited.amount, 18) },
      { label: "NVDA to holders", value: units(t.distributed.nvda, 18, 2) },
      { label: "Nodes online", value: group(online), typed: true },
      { label: "Verified jobs", value: group(Number(api.state.totals.verified)), typed: true },
    ],
    footer: `ProofLedger, NodeRewardsV2, HolderVault · ${utcDate(time)}`,
    proof: { line: `Every figure's source: github.com/lumeotech/lumeo · blocks ${group(t.blocks.from)}–${group(t.blocks.to)}`, qr: SOURCES_URL },
    disclaimer: API_MARK,
  };
}

/**
 * Every log of the four contracts in the blocks. Robinhood Chain's RPC allows 10M blocks a query for one address
 * (100k for a list), so each contract is read on its own in 5M-block spans.
 */
export async function readIdlexLogs(blocks: { from: number; to: number }, call: <T>(method: string, params: unknown[]) => Promise<T>, span = 5_000_000): Promise<IdlexLog[]> {
  const out: IdlexLog[] = [];
  for (const address of [IDLEX.credits, IDLEX.rewards, IDLEX.vault, IDLEX.ledger]) for (let a = blocks.from; a <= blocks.to; a += span) {
    const b = Math.min(blocks.to, a + span - 1);
    out.push(...(await call<IdlexLog[]>("eth_getLogs", [{ address, fromBlock: `0x${a.toString(16)}`, toBlock: `0x${b.toString(16)}` }])));
  }
  return out;
}
