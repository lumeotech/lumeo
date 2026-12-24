/**
 * Holder vault, off-chain half (DRAFT: nothing is deployed). The reference for what the distributor does after each
 * 6-hour epoch before it calls LumeoVault.distribute, and for what anyone can recompute to check a payout. Same rules
 * as the GpuNode Holder Vault:
 *
 *   1. Holding: $LUMEO balance x seconds held, per wallet, from the token's Transfer events (`accrue`, `closeEpoch`).
 *      A wallet qualifies only if its balance never dropped under the epoch's holder minimum during the whole epoch,
 *      so buying just before the close doesn't count. New wallets start the epoch at 0.
 *   2. Who counts (`sharesFrom`): the zero and burn addresses, the vault and other excluded addresses, and contracts
 *      (pools; EIP-7702 delegated wallets are people and do count) are left out; the top 500 holders.
 *   3. Whitelist: each wallet on LumeoVault.whitelist() (at most 10) counts as `multiplier` minimum holders for the
 *      whole epoch, whatever it holds. A whitelisted wallet that also qualifies as a holder gets the larger of the two,
 *      never both. Multiplier 0 leaves the whitelist out.
 *   4. Split (`splitBudget`): budget = the vault's payout token x maxPayoutBps (LumeoVault.epochBudget); each share
 *      gets budget x weight / total weight, rounded down. The split is saved before anything is sent, so a retry sends
 *      exactly the same amounts.
 *
 * The holder minimum and the multiplier are one public rule, signed by a LumeoVault admin (`ruleMessage`), that only
 * applies from the epoch after the one running. Until the first rule is signed, the launch rule applies: at least
 * 2,000,000 $LUMEO all epoch, whitelist 1x (`LAUNCH_RULE`, `ruleInForce`). 2,000,000 is also the floor: a signed rule
 * can raise the minimum, never lower it (`checkRule`).
 */

export type Address = `0x${string}`;

export const EPOCH_SECONDS = 6 * 60 * 60;
export const MAX_HOLDERS = 500;
export const MAX_WHITELIST = 10;
export const RULE = { defaultMultiplier: 1, maxMultiplier: 1000, maxMinLumeo: 100_000_000, signatureTtlSeconds: 600 };
/** The holder minimum at launch (whole $LUMEO), in force until the first signed rule, and the floor: no rule goes lower. */
export const LAUNCH_MIN_LUMEO = 2_000_000;
export const LAUNCH_RULE = { multiplier: RULE.defaultMultiplier, minLumeo: LAUNCH_MIN_LUMEO, fromEpoch: 0 } as const;
export const ZERO: Address = "0x0000000000000000000000000000000000000000";
export const DEAD: Address = "0x000000000000000000000000000000000000dead";

/** One wallet's running state: balance, the time of its last change, balance x seconds so far, lowest balance. */
export type HolderState = { balance: bigint; since: number; accum: bigint; min: bigint };
/** One balance change, in chain order (block, then log index). `t` is the block time in seconds. */
export type BalanceChange = { address: string; delta: bigint; t: number };

const key = (a: string) => a.toLowerCase();

/** Epoch `e` covers [genesis + e x 6h, genesis + (e + 1) x 6h). */
export const epochStart = (genesis: number, e: number) => genesis + e * EPOCH_SECONDS;
export const epochEnd = (genesis: number, e: number) => genesis + (e + 1) * EPOCH_SECONDS;
export const epochAt = (genesis: number, t: number) => (t < genesis ? 0 : Math.floor((t - genesis) / EPOCH_SECONDS));

/**
 * Applies balance changes in order: accrues balance x seconds since each wallet's last change, applies the change and
 * tracks the lowest balance of the epoch. A wallet seen for the first time starts at 0 (it can't qualify this epoch).
 * Returns a new map; `state` is not changed.
 */
export function accrue(state: ReadonlyMap<string, HolderState>, changes: readonly BalanceChange[]): Map<string, HolderState> {
  const out = new Map([...state].map(([a, s]) => [a, { ...s }]));
  for (const c of changes) {
    const a = key(c.address);
    const s = out.get(a) ?? { balance: 0n, since: c.t, accum: 0n, min: 0n };
    s.accum += s.balance * BigInt(Math.max(0, Math.round(c.t - s.since)));
    s.balance += c.delta;
    s.since = c.t;
    if (s.balance < s.min) s.min = s.balance;
    out.set(a, s);
  }
  return out;
}

/**
 * Closes the epoch at `end`: accrues every wallet to the end, returns the qualifying rows (accum > 0 and lowest balance
 * >= minimum, highest first) and the state to carry into the next epoch (accum reset, lowest balance = balance).
 */
export function closeEpoch(state: ReadonlyMap<string, HolderState>, end: number, minimum: bigint) {
  const rows: { address: string; accum: bigint }[] = [];
  const next = new Map<string, HolderState>();
  for (const [a, s] of state) {
    const accum = s.accum + s.balance * BigInt(Math.max(0, Math.round(end - s.since)));
    if (minimum > 0n && accum > 0n && s.min >= minimum) rows.push({ address: a, accum });
    next.set(a, { balance: s.balance, since: end, accum: 0n, min: s.balance });
  }
  rows.sort((x, y) => (x.accum === y.accum ? 0 : x.accum > y.accum ? -1 : 1));
  return { rows, next };
}

export type Share = { address: string; weight: bigint; whitelisted: boolean };

/**
 * The epoch's shares from the qualifying rows: excluded addresses and contracts are skipped, the top 500 holders are
 * kept, then each whitelisted wallet is weighted as `multiplier` minimum holders for the whole epoch (or keeps its own
 * holding if that is larger). Sorted by weight, at most 500 (the contract's batch limit).
 */
export function sharesFrom(input: {
  rows: readonly { address: string; accum: bigint }[];
  minimum: bigint;
  multiplier: number;
  whitelist: readonly string[];
  exclude: readonly string[];
  isContract: (address: string) => boolean;
}): Share[] {
  const skip = new Set([ZERO, DEAD, ...input.exclude].map(key));
  const out: Share[] = [];
  for (const r of input.rows) {
    const a = key(r.address);
    if (skip.has(a) || input.isContract(a)) continue;
    out.push({ address: a, weight: r.accum, whitelisted: false });
    if (out.length === MAX_HOLDERS) break;
  }
  if (input.multiplier > 0 && input.minimum > 0n) {
    const weight = input.minimum * BigInt(EPOCH_SECONDS) * BigInt(input.multiplier);
    for (const w of input.whitelist.slice(0, MAX_WHITELIST)) {
      const a = key(w);
      const held = out.find((o) => o.address === a);
      if (held) {
        if (weight > held.weight) held.weight = weight;
        held.whitelisted = true;
      } else out.push({ address: a, weight, whitelisted: true });
    }
  }
  out.sort((x, y) => (x.weight === y.weight ? 0 : x.weight > y.weight ? -1 : 1));
  return out.slice(0, MAX_HOLDERS);
}

/** Splits `budget` by weight, rounded down; shares that round to 0 are left out. The sum never exceeds `budget`. */
export function splitBudget(budget: bigint, shares: readonly Share[]) {
  const total = shares.reduce((a, s) => a + s.weight, 0n);
  if (total === 0n || budget === 0n) return [];
  return shares
    .map((s) => ({ address: s.address as Address, amount: (budget * s.weight) / total, whitelisted: s.whitelisted }))
    .filter((s) => s.amount > 0n);
}

/**
 * Splits `budget` into two pools: `whitelistBps` / 10,000 shared equally by the whitelisted wallets, the rest by weight
 * among the other holders. A pool with nobody in it pays nothing (it stays in the vault for a later epoch).
 */
export function splitPools(budget: bigint, shares: readonly Share[], whitelistBps: number) {
  if (!Number.isInteger(whitelistBps) || whitelistBps < 0 || whitelistBps > 10_000) throw new Error(`whitelist share must be 0 to 10000 bps, got ${whitelistBps}`);
  const wl = shares.filter((s) => s.whitelisted).map((s) => ({ ...s, weight: 1n }));
  const rest = shares.filter((s) => !s.whitelisted);
  const wlBudget = (budget * BigInt(whitelistBps)) / 10_000n;
  return [...splitBudget(wlBudget, wl), ...splitBudget(budget - wlBudget, rest)];
}

/** The exact one-line text a LumeoVault admin signs to set the holder minimum and the whitelist multiplier. */
/** The line a LumeoVault admin signs to read the payout record: the record is not public (owner decision 2026-12-08). */
export const recordMessage = (vault: string, issuedAt: string) =>
  `Lumeo Holder Vault: read the payout record of ${vault.toLowerCase()} (issued ${issuedAt})`;

export const ruleMessage = (multiplier: number, fromEpoch: number, issuedAt: string, minLumeo: number) =>
  `Lumeo Holder Vault: from epoch ${fromEpoch}, wallets holding at least ${minLumeo} LUMEO all epoch qualify, and each whitelisted wallet counts as ${multiplier}x that minimum (issued ${issuedAt})`;

/** Checks a proposed rule before it is signed or stored. Returns the problem, or null when it is valid. */
export function checkRule(r: { multiplier: unknown; minLumeo: unknown; fromEpoch: unknown }, currentEpoch: number): string | null {
  const whole = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
  if (!whole(r.multiplier, 0, RULE.maxMultiplier)) return `multiplier must be a whole number from 0 to ${RULE.maxMultiplier}`;
  if (!whole(r.minLumeo, LAUNCH_MIN_LUMEO, RULE.maxMinLumeo)) return `minLumeo must be a whole number of LUMEO from ${LAUNCH_MIN_LUMEO} (the floor) to ${RULE.maxMinLumeo}`;
  if (r.fromEpoch !== currentEpoch + 1) return "a rule only applies from the epoch after the one running";
  return null;
}

/** The signed rule for epoch `e`: the latest accepted rule with fromEpoch <= e, or none. */
export function ruleFor<R extends { fromEpoch: number }>(rules: readonly R[], e: number): R | null {
  let best: R | null = null;
  for (const r of rules) if (r.fromEpoch <= e && (!best || r.fromEpoch >= best.fromEpoch)) best = r;
  return best;
}

/** The rule that decides epoch `e`: its signed rule, or the launch rule (2,000,000 $LUMEO, 1x) before any is signed. */
export function ruleInForce(rules: readonly { multiplier: number; minLumeo: number; fromEpoch: number }[], e: number) {
  const r = ruleFor(rules, e);
  return r ? { multiplier: r.multiplier, minLumeo: r.minLumeo, fromEpoch: r.fromEpoch } : { ...LAUNCH_RULE };
}
