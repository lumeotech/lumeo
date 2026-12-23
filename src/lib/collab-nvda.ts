/**
 * The Lumeo × Idlex collab NVDA pot, planned off-chain (nothing is deployed). It works exactly like Idlex's Holder
 * Vault payout:
 *
 *   - Contract: a second HolderVault, the same bytecode as Idlex's. The owner picks its funding token at deploy
 *     (constructor `idlex_`: $IDLEX or $LUMEO). swapToNvda turns that token and USDG into NVDA held by the vault.
 *   - Who gets NVDA each 6-hour epoch: wallets whose $LUMEO never dropped under the epoch's holder minimum for the
 *     whole epoch, weighted by balance x seconds held, plus Lumeo's whitelisted wallets.
 *   - Holder minimum and whitelist multiplier: the signed LumeoVault rule in force for the epoch (src/lib/vault.ts,
 *     `ruleInForce`). The owner changes it by signing a new rule; it applies from the next epoch, as on Idlex. Nothing
 *     here hard-codes a minimum.
 *   - Holder index: the LumeoVault distributor already indexes $LUMEO from LUMEO_START_BLOCK and closes every epoch
 *     with the qualifying rows (src/server/vault/runner.ts, `EpochState.closed`). This plan reads those rows; it never
 *     re-reads the chain.
 *   - Whitelist weight, chosen to match Idlex's team devices: each wallet on LumeoVault.whitelist() (at most 10) counts
 *     as `multiplier` minimum holders for the whole epoch, whatever it holds; one that also qualifies as a holder gets
 *     the larger of the two, never both. Multiplier 0 leaves the whitelist out.
 *   - Budget and split: the vault's NVDA x maxPayoutBps (20% at deploy); each share gets budget x weight / total,
 *     rounded down, as Idlex does. Dust stays in the vault.
 *   - More than 500 wallets: distribute() runs once per epoch with at most 500, so it can't be split across calls.
 *     As on Idlex, the top 500 by weight are paid; `left` counts who qualified but did not fit, so it can be flagged.
 *
 * Pure: the caller reads the chain and the store. Contracts, keys, swaps and payouts stay with the owner.
 */
import { DEAD, MAX_HOLDERS, MAX_WHITELIST, sharesFrom, splitBudget, ZERO, type Address } from "./vault.ts";

const BPS = 10_000n;
/** HolderVault.maxPayoutBps at deploy: one epoch may pay out at most 20% of the vault's NVDA. */
export const DEFAULT_MAX_PAYOUT_BPS = 2_000;
export type FundingToken = "IDLEX" | "LUMEO";

const bps = (v: number, name: string) => {
  if (!Number.isInteger(v) || v < 0 || v > 10_000) throw new Error(`${name} must be a whole number from 0 to 10000, got ${v}.`);
  return BigInt(v);
};

export type LumeoJob = { id: string; idlexDrawn: bigint };
/**
 * bonusBps: the part of the $IDLEX drawn per Lumeo job that is the collab bonus. whitelistBps: the part of that bonus
 * meant for the NVDA pot; the rest is for node owners' $LUMEO rewards (Idlex's side). The owner sets both.
 * The result is in $IDLEX units. For a pot funded in $LUMEO, how much $LUMEO that is stays the owner's call.
 */
export function bonusOf(jobs: LumeoJob[], split: { bonusBps: number; whitelistBps: number }) {
  const b = bps(split.bonusBps, "bonusBps"), w = bps(split.whitelistBps, "whitelistBps");
  const seen = new Map<string, bigint>();
  for (const j of jobs) {
    if (j.idlexDrawn < 0n) throw new Error(`Job ${j.id} has a negative $IDLEX amount.`);
    seen.set(j.id, j.idlexDrawn);
  }
  const idlexDrawn = [...seen.values()].reduce((s, v) => s + v, 0n);
  const bonus = (idlexDrawn * b) / BPS;
  const toPot = (bonus * w) / BPS;
  return { jobs: seen.size, idlexDrawn, bonus, toPot, toNodes: bonus - toPot };
}

/** What distribute() may send this epoch: the vault's NVDA x maxPayoutBps (HolderVault's own cap). */
export const epochBudget = (vaultNvda: bigint, maxPayoutBps = DEFAULT_MAX_PAYOUT_BPS) => {
  if (vaultNvda < 0n) throw new Error("NVDA amounts cannot be negative.");
  return (vaultNvda * bps(maxPayoutBps, "maxPayoutBps")) / BPS;
};

/** The epoch as the LumeoVault distributor closed it: its rule and the qualifying rows ([address, balance x seconds]). */
export type ClosedEpoch = { minimum: string; multiplier: number; rows: [string, string][] };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function epochPlan(input: {
  epoch: number;
  closed: ClosedEpoch;
  /** LumeoVault.whitelist(). */
  whitelist: readonly string[];
  /** Never paid: the collab vault, LumeoVault, the tokens, the router and any configured extras. */
  exclude: readonly string[];
  isContract: (address: string) => boolean;
  vaultNvda: bigint;
  maxPayoutBps?: number;
}) {
  const { epoch, closed } = input;
  if (!Number.isSafeInteger(epoch) || epoch < 0) throw new Error(`Bad epoch: ${epoch}`);
  if (input.whitelist.length > MAX_WHITELIST) throw new Error(`LumeoVault allows at most ${MAX_WHITELIST} whitelisted wallets; got ${input.whitelist.length}.`);
  for (const a of [...input.whitelist, ...closed.rows.map(([r]) => r)]) if (!ADDRESS.test(a)) throw new Error(`Not a wallet address: ${a}`);
  const minimum = BigInt(closed.minimum);
  const rows = closed.rows.map(([address, accum]) => ({ address, accum: BigInt(accum) }));
  const whitelist = input.whitelist.map((a) => a.toLowerCase());
  const shares = sharesFrom({ rows, minimum, multiplier: closed.multiplier, whitelist, exclude: input.exclude, isContract: input.isContract });
  const budget = epochBudget(input.vaultNvda, input.maxPayoutBps);
  const paid = splitBudget(budget, shares);

  // Everyone who qualified: holders that are people and not excluded, plus whitelisted wallets not already among them.
  const skip = new Set([ZERO, DEAD, ...input.exclude].map((a) => a.toLowerCase()));
  const holders = rows.filter((r) => !skip.has(r.address.toLowerCase()) && !input.isContract(r.address.toLowerCase()));
  const held = new Set(holders.map((r) => r.address.toLowerCase()));
  const extra = closed.multiplier > 0 && minimum > 0n ? whitelist.filter((a) => !held.has(a)).length : 0;
  return {
    epoch, budget, minimum, multiplier: closed.multiplier,
    paid,
    /** Qualified but not paid this epoch: past the 500 places (or a share that rounded to 0). */
    left: Math.max(0, holders.length + extra - paid.length),
    full: holders.length + extra > MAX_HOLDERS,
    call: { epoch: BigInt(epoch), holders: paid.map((p) => p.address as Address), amounts: paid.map((p) => p.amount) },
  };
}

/** A wallet view may show only the connected wallet's own amount, never anyone else's or the totals. */
export const amountFor = (plan: { paid: { address: string; amount: bigint }[] }, wallet: string) =>
  plan.paid.find((p) => p.address.toLowerCase() === wallet.toLowerCase())?.amount ?? 0n;
