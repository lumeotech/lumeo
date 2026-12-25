import { planRound, readyRound, roundStart, ROUND_SECONDS, type Drawing, type Plan, type RoundRules } from "../../lib/pixel-rewards.ts";

/** The chain side of the Pixel share credit, passed in so the tick is tested without a chain. */
export type RewardChain = {
  genesis(): Promise<number>;
  credited(round: number): Promise<boolean>;
  rules(round: number): Promise<RoundRules>;
  /** The whitelisted team wallets, checked against the contract. */
  team(): Promise<string[]>;
  balances(wallets: string[]): Promise<Map<string, bigint>>;
  /** $LUMEO in the pool that is not credited to anyone. */
  available(): Promise<bigint>;
  credit(round: number, plan: Plan): Promise<string>;
};
export type RoundDone = { round: number; drawings: number; wallets: number; total: string; tx: string | null };
export type RewardStore = {
  /** The newest round handled (credited or found empty), or null before the first. */
  last(): Promise<number | null>;
  save(r: RoundDone): Promise<void>;
  /** Pictures drawn and not disputed, done in [from, to). */
  drawings(from: Date, to: Date): Promise<Drawing[]>;
};

/**
 * One cron tick: credits the next ended hours, oldest first, at most `most` of them. It starts with the newest ready
 * hour, never earlier ones. An hour without pictures, or with nothing to pay (an empty pool), is saved without a
 * transaction. An hour the contract already credited (a crash after sending) is saved as is.
 */
/** Rounds credited per call; a full call may have more waiting. */
export const ROUNDS = 2;

export async function payTick(chain: RewardChain, store: RewardStore, now: number, most = ROUNDS): Promise<RoundDone[]> {
  const genesis = await chain.genesis(), ready = readyRound(genesis, now);
  if (ready < 0) return [];
  const last = await store.last(), first = last == null ? ready : last + 1, out: RoundDone[] = [];
  for (let r = first; r <= ready && out.length < most; r++) {
    const from = roundStart(genesis, r), drawings = await store.drawings(new Date(from * 1000), new Date((from + ROUND_SECONDS) * 1000));
    let done: RoundDone = { round: r, drawings: drawings.length, wallets: 0, total: "0", tx: null };
    if (drawings.length && !(await chain.credited(r))) {
      const [rules, team, room] = await Promise.all([chain.rules(r), chain.team(), chain.available()]);
      const teamSet = new Set(team.map((w) => w.toLowerCase()));
      const holders = [...new Set(drawings.map((d) => d.wallet.toLowerCase()))].filter((w) => !teamSet.has(w));
      const held = holders.length ? await chain.balances(holders) : new Map<string, bigint>();
      const plan = planRound(r, drawings, rules, team, (w) => (held.get(w) ?? 0n) >= rules.minHolding, room);
      if (plan.total > 0n) done = { ...done, wallets: plan.wallets.length, total: plan.total.toString(), tx: await chain.credit(r, plan) };
    }
    await store.save(done);
    out.push(done);
  }
  return out;
}
