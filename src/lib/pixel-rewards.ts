import { drawReward, keccakText, leafOf, rootOf, type Hex } from "./rewards.ts";

/**
 * Pixel share rewards, off-chain half: what the distributor credits for one hour of drawings, and what anyone holding
 * the hour's receipts can recompute. The contract (PixelRewards) checks the bounds again.
 *
 *   1. Receipts: every picture of the hour that was drawn and not disputed becomes a leaf (job id, wallet, thumbnail).
 *   2. Seed: the Merkle root of the hour's leaves, published with the credit.
 *   3. Draw: each picture draws a whole-token reward between the hour's min and max from (seed, job id).
 *   4. Holders get the sum of their own draws, when they hold the hour's minimum. Whitelisted team wallets are paid as
 *      one: each gets the sum of the draws of every picture a team wallet drew that hour.
 *   5. When the hour's total is above min(hourly cap, the pool's free $LUMEO), every amount is scaled down evenly.
 */
export const ROUND_SECONDS = 3600;
/** An hour is credited this long after it ends, so a check drawn a few minutes later can still take a picture back. */
export const SETTLE_SECONDS = 3600;
/** The contract takes at most this many wallets in one credit. */
export const MAX_BATCH = 500;
const FORMAT = "pixel";

export type Drawing = { id: string; wallet: string; thumb: string | null };

/**
 * A Lumeo job a GPU node ran counts as one drawing for the node owner (the wallet the network pays), while the network
 * still has it verified. The contract applies the same rules: the owner must hold the hour's minimum $LUMEO.
 */
export function nodeDrawing(job: { id: string; status: string; pay_node?: string | null } | null, sha: string | null): Drawing | null {
  const w = job?.pay_node?.toLowerCase();
  return job?.status === "verified" && w && /^0x[0-9a-f]{40}$/.test(w) ? { id: job.id, wallet: w, thumb: sha } : null;
}
export type RoundRules = { minReward: bigint; maxReward: bigint; hourlyCap: bigint; minHolding: bigint };
export type Plan = { seed: Hex; wallets: Hex[]; amounts: bigint[]; jobs: bigint[]; total: bigint; drawings: number };

/** The newest round that has ended at least SETTLE_SECONDS ago (-1 before that). */
export const readyRound = (genesis: number, now: number) => Math.floor((now - SETTLE_SECONDS - genesis) / ROUND_SECONDS) - 1;
export const roundStart = (genesis: number, round: number) => genesis + round * ROUND_SECONDS;

/** One hour's credit. `eligible` says whether a (non-team) wallet holds the minimum; `room` is the pool's free $LUMEO. */
export function planRound(round: number, drawings: Drawing[], rules: RoundRules, team: string[], eligible: (wallet: string) => boolean, room: bigint): Plan {
  const teamSet = new Set(team.map((w) => w.toLowerCase()));
  const rows = drawings.map((d) => ({ ...d, wallet: d.wallet.toLowerCase(), postId: keccakText(d.id) }));
  const seed = rootOf(rows.map((d) => leafOf({ postId: d.postId, wallet: d.wallet as Hex, format: FORMAT, outputHash: keccakText(d.thumb ?? ""), round: BigInt(round) })));
  const own = new Map<string, { amount: bigint; jobs: bigint }>();
  let teamSum = 0n, teamJobs = 0n;
  for (const d of rows) {
    const v = drawReward(seed, d.postId, FORMAT, rules.minReward, rules.maxReward);
    const o = own.get(d.wallet) ?? { amount: 0n, jobs: 0n };
    own.set(d.wallet, { amount: o.amount + v, jobs: o.jobs + 1n });
    if (teamSet.has(d.wallet)) { teamSum += v; teamJobs += 1n; }
  }
  // Team wallets are listed whenever the team drew, even with 0 own jobs: the contract sums their jobs into the team's bound.
  const credits = [
    ...[...own].filter(([w]) => !teamSet.has(w) && eligible(w)).map(([w, o]) => ({ wallet: w, ...o })),
    ...(teamJobs > 0n ? [...teamSet].map((w) => ({ wallet: w, amount: teamSum, jobs: own.get(w)?.jobs ?? 0n })) : []),
  ];
  const sum = credits.reduce((s, c) => s + c.amount, 0n);
  const cap = rules.hourlyCap < room ? rules.hourlyCap : room;
  if (sum > cap) for (const c of credits) c.amount = sum === 0n ? 0n : (c.amount * cap) / sum;
  // shortcut: past 500 wallets in one hour the smallest holder credits are dropped; split the credit in two calls then.
  const kept = credits.filter((c) => c.amount > 0n || teamSet.has(c.wallet)).sort((a, b) => Number(teamSet.has(b.wallet)) - Number(teamSet.has(a.wallet)) || (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0)).slice(0, MAX_BATCH);
  return {
    seed,
    wallets: kept.map((c) => c.wallet as Hex),
    amounts: kept.map((c) => c.amount),
    jobs: kept.map((c) => c.jobs),
    total: kept.reduce((s, c) => s + c.amount, 0n),
    drawings: rows.length,
  };
}
