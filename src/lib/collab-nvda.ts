/**
 * The collab bonus in NVDA, planned off-chain. For every Lumeo job on Idlex's GPU nodes, a share of the $IDLEX the
 * network draws is the collab bonus. Part of it goes to a second HolderVault (same code as Idlex's, funded in $IDLEX),
 * which swaps it to NVDA; after each 6-hour epoch that vault's distribute() pays Lumeo's whitelisted wallets.
 * This file only does the arithmetic: what goes to the vault, and each wallet's NVDA for one epoch, shaped as the
 * arguments distribute(epoch, holders, amounts) takes. Contracts, keys, swaps and payouts stay with the owner.
 * All amounts are token base units (bigint), so nothing is rounded away.
 */

const BPS = 10_000n;
/** HolderVault.MAX_BATCH: distribute() takes at most this many wallets, once per epoch. */
export const MAX_WALLETS = 500;
/** HolderVault.maxPayoutBps at deploy: one epoch may pay out at most 20% of the NVDA in the vault. */
export const DEFAULT_MAX_PAYOUT_BPS = 2_000;

export type LumeoJob = { id: string; idlexDrawn: bigint };
/**
 * bonusBps: the part of the $IDLEX drawn per Lumeo job that is the collab bonus.
 * whitelistBps: the part of that bonus that goes to the NVDA vault; the rest is for node owners' $LUMEO rewards
 * (Idlex's side). The owner sets both; there are no defaults on purpose.
 */
export type BonusSplit = { bonusBps: number; whitelistBps: number };

const bps = (v: number, name: string) => {
  if (!Number.isInteger(v) || v < 0 || v > 10_000) throw new Error(`${name} must be a whole number from 0 to 10000, got ${v}.`);
  return BigInt(v);
};

/** The epoch's collab bonus: what the NVDA vault receives and what is left for node owners. Each job counts once. */
export function bonusOf(jobs: LumeoJob[], split: BonusSplit) {
  const b = bps(split.bonusBps, "bonusBps"), w = bps(split.whitelistBps, "whitelistBps");
  const seen = new Map<string, bigint>();
  for (const j of jobs) {
    if (j.idlexDrawn < 0n) throw new Error(`Job ${j.id} has a negative $IDLEX amount.`);
    seen.set(j.id, j.idlexDrawn);
  }
  const idlexDrawn = [...seen.values()].reduce((s, v) => s + v, 0n);
  const bonus = (idlexDrawn * b) / BPS;
  const toVault = (bonus * w) / BPS;
  return { jobs: seen.size, idlexDrawn, bonus, toVault, toNodes: bonus - toVault };
}

/** One whitelisted wallet. Weight 1 unless set, like Idlex's whitelisted team devices. */
export type Member = { wallet: string; weight?: number };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function checkWhitelist(list: Member[]): { wallet: string; weight: bigint }[] {
  if (list.length === 0) throw new Error("The whitelist is empty.");
  if (list.length > MAX_WALLETS) throw new Error(`distribute() takes at most ${MAX_WALLETS} wallets an epoch; the whitelist has ${list.length}.`);
  const seen = new Set<string>();
  return list.map((m) => {
    if (!ADDRESS.test(m.wallet) || /^0x0{40}$/.test(m.wallet)) throw new Error(`Not a wallet address: ${m.wallet}`);
    const key = m.wallet.toLowerCase();
    if (seen.has(key)) throw new Error(`Listed twice: ${m.wallet}`);
    seen.add(key);
    const weight = m.weight ?? 1;
    if (!Number.isSafeInteger(weight) || weight < 1) throw new Error(`Weight must be a whole number of at least 1 for ${m.wallet}.`);
    return { wallet: key, weight: BigInt(weight) };
  });
}

/**
 * Splits `total` by weight. Floors first, then the units left over go one each to the largest remainders (ties to
 * the earlier wallet), so the amounts always add up to `total` exactly.
 */
export function splitByWeight(total: bigint, members: { wallet: string; weight: bigint }[]): bigint[] {
  const sum = members.reduce((s, m) => s + m.weight, 0n);
  const amounts = members.map((m) => (total * m.weight) / sum);
  let left = total - amounts.reduce((s, a) => s + a, 0n);
  const order = members.map((m, i) => ({ i, rem: (total * m.weight) % sum })).sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.i - b.i));
  for (const { i } of order) { if (left === 0n) break; amounts[i] += 1n; left -= 1n; }
  return amounts;
}

export type EpochInput = {
  epoch: number;
  /** NVDA meant for this epoch: what the swaps bought from the bonus, plus anything carried over. */
  nvda: bigint;
  /** The vault's NVDA balance when distribute() runs (the cap is a share of it). */
  vaultNvda: bigint;
  maxPayoutBps?: number;
  whitelist: Member[];
};

/**
 * One epoch's payout: each wallet's NVDA, kept within the vault's per-epoch cap. What the cap holds back is
 * `carry`, for the next epoch. `call` is exactly what distribute() takes.
 */
export function epochPlan({ epoch, nvda, vaultNvda, maxPayoutBps = DEFAULT_MAX_PAYOUT_BPS, whitelist }: EpochInput) {
  if (!Number.isSafeInteger(epoch) || epoch < 0) throw new Error(`Bad epoch: ${epoch}`);
  if (nvda < 0n || vaultNvda < 0n) throw new Error("NVDA amounts cannot be negative.");
  const max = bps(maxPayoutBps, "maxPayoutBps");
  const members = checkWhitelist(whitelist);
  const cap = (vaultNvda * max) / BPS;
  const pay = nvda < cap ? nvda : cap;
  const amounts = splitByWeight(pay, members);
  return {
    epoch, pay, cap, carry: nvda - pay,
    payouts: members.map((m, i) => ({ wallet: m.wallet, amount: amounts[i] })),
    call: { epoch: BigInt(epoch), holders: members.map((m) => m.wallet), amounts },
  };
}
