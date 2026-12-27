/**
 * LumeoVault distributor job (DRAFT: nothing is deployed). Run by the Cron Trigger through /api/vault/tick. Mirrors the
 * GpuNode epoch-chain flow: each ended 6-hour epoch goes through the same steps, in order, and every step is saved as
 * soon as it is done, so a failed or interrupted tick is simply picked up by the next one and a finished step never
 * runs twice.
 *
 *   1. target    the last block of the epoch (`chain.blockAt(end)`).
 *   2. index     $LUMEO Transfer logs up to that block, applied in chain order to each wallet's balance x seconds.
 *                Saved chunk by chunk together with the block cursor, so a tick can stop half way.
 *   3. close     the epoch's rule (minimum, multiplier; the launch rule of 2,000,000 $LUMEO until one is signed) closes
 *                the epoch: the qualifying rows are stored on the
 *                epoch and every wallet starts the next epoch from its current balance.
 *   4. swap      the vault's USDG and $LUMEO are swapped to the payout token (tokenized AMD), before the budget is read.
 *   5. split     whitelist, contract check, budget = LumeoVault.epochBudget(); the split is saved BEFORE anything is
 *                sent, so a retry sends exactly the same amounts.
 *   6. pay       LumeoVault.distribute(epoch, holders, amounts), unless the split is empty or the epoch is already paid.
 *   7. nvda      the same epoch for the Lumeo NVDA vault (HolderVault), when one is configured: the same holders and
 *                whitelist with the same weights, budget = the NVDA it holds x its maxPayoutBps, split saved before
 *                HolderVault.distribute(epoch + offset, ...) is sent. Its epochs run on their own genesis, aligned to
 *                the same 6-hour boundaries, so its epoch number is this one plus a fixed offset.
 *
 * Epoch -1 is the bootstrap: everything before epoch 0 is indexed, then every wallet starts epoch 0 with the balance it
 * had then. It closes with no minimum and never pays anyone.
 *
 * Workers Free allows 50 outgoing calls per request. The chain and the store count every call on the shared `Meter`;
 * the runner only starts a step when enough calls are left, and otherwise ends the tick with `more: true`.
 *
 * No I/O of its own: the chain and the store are interfaces (viem + D1 in production, in memory in the tests).
 */
import {
  EPOCH_SECONDS, MAX_HOLDERS, RULE, accrue, closeEpoch, epochEnd, ruleInForce, sharesFrom, splitBudget, splitPools, type BalanceChange, type HolderState,
} from "../../lib/vault.ts";

export type Transfer = { block: bigint; index: number; from: string; to: string; value: bigint };
export type Rule = { multiplier: number; minLumeo: number; fromEpoch: number };
export type BlockRef = { block: bigint; t: number };

export interface VaultChain {
  /** LumeoVault.genesis(): the start of epoch 0. */
  genesis(): Promise<number>;
  /** The last block whose timestamp is <= t, searching from `after` (a block known to be at or before it) when given. */
  blockAt(t: number, after: BlockRef | null): Promise<BlockRef>;
  /**
   * $LUMEO Transfer logs in [from, to], with the timestamp of each block they are in. When that would take more than
   * `maxCalls` requests the range is cut short at a block boundary: `to` is where it actually ended (always >= from).
   */
  transfers(from: bigint, to: bigint, maxCalls: number): Promise<{ logs: Transfer[]; times: Map<bigint, number>; to: bigint }>;
  lumeoDecimals(): Promise<number>;
  /** Which addresses are contracts (pools); EIP-7702 delegated wallets are people, not contracts. */
  isContract(addresses: string[]): Promise<Map<string, boolean>>;
  whitelist(): Promise<string[]>;
  /** LumeoVault.epochBudget(): the payout token held by the vault x maxPayoutBps. */
  epochBudget(): Promise<bigint>;
  distributed(epoch: number): Promise<boolean>;
  /** Swaps the vault's USDG and $LUMEO to the payout token; returns tx hashes by input token, or why it was skipped. */
  swapAll(): Promise<Record<string, string>>;
  distribute(epoch: number, holders: string[], amounts: bigint[]): Promise<string>;
  /** Addresses that never count as holders: the vault, the token, the router and any extra ones configured. */
  excluded(): Promise<string[]>;
}

/** The Lumeo NVDA vault (HolderVault): same holders and epoch boundaries, its own genesis, budget and payout. */
export interface NvdaVault {
  genesis(): Promise<number>;
  /** NVDA held x maxPayoutBps / 10,000: exactly what one epoch may pay. */
  budget(): Promise<bigint>;
  distributed(epoch: number): Promise<boolean>;
  distribute(epoch: number, holders: string[], amounts: bigint[]): Promise<string>;
  /** Addresses that never count as holders here: the NVDA vault and the tokens and router it uses. */
  excluded(): Promise<string[]>;
}

/** What one epoch has done so far. Stored as JSON on the epoch's row; amounts are decimal strings. */
export type EpochState = {
  target?: { block: string; t: number };
  closed?: { minimum: string; multiplier: number; fromBlock: string; toBlock: string; rows: [string, string][] };
  swaps?: Record<string, string>;
  /** The public record of the split: its inputs and the exact amounts sent ([address, amount, whitelisted]). */
  split?: { budget: string; minimum: string; multiplier: number; whitelist: string[]; paid: [string, string, 0 | 1][] };
  tx?: string;
  /** The NVDA vault's payout for this epoch: its own epoch number, budget and exact split, then its tx. */
  nvda?: { epoch: number; budget: string; paid: [string, string, 0 | 1][]; tx?: string };
  done?: boolean;
  error?: string;
};

export interface VaultStore {
  /**
   * The epoch being worked on (null before the first tick), the last indexed block, and the anchor: the last block of
   * the last closed epoch with its time (the next epoch's index starts after it, and `blockAt` searches from it).
   */
  cursor(): Promise<{ epoch: number | null; block: bigint | null; anchor: BlockRef | null }>;
  epoch(e: number): Promise<EpochState>;
  saveEpoch(e: number, s: EpochState): Promise<void>;
  holders(addresses: string[] | "all"): Promise<Map<string, HolderState>>;
  /** Writes the changed wallets and the new block cursor together (one transaction). */
  saveIndex(changed: Map<string, HolderState>, block: bigint): Promise<void>;
  /** Replaces every wallet with `next`, stores the epoch state and sets the anchor (one transaction). */
  saveClose(e: number, s: EpochState, next: Map<string, HolderState>, anchor: BlockRef): Promise<void>;
  /** Stores the finished epoch and moves the cursor to the next one (one transaction). */
  finish(e: number, s: EpochState): Promise<void>;
  contractFlags(addresses: string[]): Promise<Map<string, boolean>>;
  saveContractFlags(flags: Map<string, boolean>): Promise<void>;
  rules(): Promise<Rule[]>;
}

/** Counts outgoing calls against the per-request limit. */
export class Meter {
  used = 0;
  limit: number;
  constructor(limit: number) {
    this.limit = limit;
  }
  spend(n = 1) {
    this.used += n;
  }
  get left() {
    return this.limit - this.used;
  }
}

/** JSON-RPC calls per batched request and addresses per contract check, so one check is one request. VAULT_RPC_BATCH
 *  lowers it for an RPC that refuses big batches. */
export const RPC_BATCH = Number(process.env.VAULT_RPC_BATCH || "100");
/** Blocks per getLogs call. VAULT_LOG_CHUNK lowers it for an RPC with a smaller getLogs range. */
export const LOG_CHUNK = BigInt(process.env.VAULT_LOG_CHUNK || "50000");
/** Seconds after an epoch's end before it is closed: the chain's clock can trail a little. */
export const END_LAG_SECONDS = 60;
/** Calls that must be left before a step starts. A tx (simulate, nonce, gas, send, receipt polling) needs the most. */
export const NEEDS = { target: 40, index: 6, close: 4, swap: 30, split: 12, pay: 25 };
/** NVDA_FIRST_EPOCH: the NVDA vault's first epoch to pay (in its own numbering); earlier ones are marked "before vault". */
export type NvdaInput = { vault: NvdaVault; firstEpoch: number; whitelistBps?: number };

class OutOfCalls extends Error {}

export type TickResult = { epoch: number | null; steps: string[]; more: boolean; error?: string };

/**
 * One tick: works on the oldest unfinished ended epoch, then the next, until the calls run out or the next epoch has
 * not ended. `startBlock` is where the index begins on the very first tick (the block $LUMEO was deployed in).
 */
export async function runTick(input: {
  chain: VaultChain; store: VaultStore; meter: Meter; now: number; startBlock: bigint; nvda?: NvdaInput;
  /** LumeoVault's own payout is off: no swap and no distribute, its epochs close with tx "off". The NVDA payout goes on. */
  payoutOff?: boolean;
}): Promise<TickResult> {
  const { chain, store, meter, now } = input;
  const steps: string[] = [];
  const need = (n: number) => {
    if (meter.left < n) throw new OutOfCalls();
  };
  let e: number | null = null;
  try {
    const g = await chain.genesis();
    let offset = 0;
    if (input.nvda) {
      const gap = g - (await input.nvda.vault.genesis());
      if (gap % EPOCH_SECONDS !== 0) throw new Error(`NVDA vault epochs are not aligned to LumeoVault epochs (genesis gap ${gap} s)`);
      offset = gap / EPOCH_SECONDS;
    }
    for (;;) {
      const cur = await store.cursor();
      e = cur.epoch ?? -1;
      const end = epochEnd(g, e);
      if (now < end + END_LAG_SECONDS) return { epoch: e, steps, more: false };
      const s = await store.epoch(e);

      if (!s.target) {
        need(NEEDS.target);
        const b = await chain.blockAt(end, cur.anchor);
        s.target = { block: b.block.toString(), t: b.t };
        await store.saveEpoch(e, s);
        steps.push(`${e}:target`);
      }

      if (!s.closed) {
        const target = BigInt(s.target.block);
        const first = cur.anchor ? cur.anchor.block + 1n : input.startBlock;
        await indexTo(input, cur.block ?? first - 1n, target, steps);
        need(NEEDS.close);
        const rule = e < 0 ? null : ruleInForce(await store.rules(), e);
        const minimum = rule ? BigInt(rule.minLumeo) * 10n ** BigInt(await chain.lumeoDecimals()) : 0n;
        const multiplier = rule ? rule.multiplier : RULE.defaultMultiplier;
        const { rows, next } = closeEpoch(await store.holders("all"), end, minimum);
        s.closed = {
          minimum: minimum.toString(), multiplier, fromBlock: first.toString(), toBlock: target.toString(),
          // Contracts and excluded addresses are only dropped at the split; keep enough rows to still fill 500 after it.
          rows: rows.slice(0, 2000).map((r) => [r.address, r.accum.toString()]),
        };
        // Wallets with nothing left are dropped: they start again at 0 when they receive $LUMEO.
        for (const [a, h] of next) if (h.balance === 0n) next.delete(a);
        await store.saveClose(e, s, next, { block: target, t: s.target.t });
        steps.push(`${e}:close`);
      }

      if (e >= 0 && !s.swaps && !input.payoutOff) {
        need(NEEDS.swap);
        s.swaps = await chain.swapAll();
        await store.saveEpoch(e, s);
        steps.push(`${e}:swap`);
      }

      if (e >= 0 && !s.split) {
        need(NEEDS.split);
        const minimum = BigInt(s.closed.minimum);
        const whitelist = (await chain.whitelist()).map((a) => a.toLowerCase());
        const budget = input.payoutOff ? 0n : await chain.epochBudget();
        const paid = input.payoutOff ? [] : splitBudget(budget, await sharesOf(input, s.closed, whitelist, await chain.excluded()));
        s.split = {
          budget: budget.toString(), minimum: minimum.toString(), multiplier: s.closed.multiplier, whitelist,
          paid: paid.map((p) => [p.address, p.amount.toString(), p.whitelisted ? 1 : 0]),
        };
        await store.saveEpoch(e, s);
        steps.push(`${e}:split`);
      }

      if (e >= 0 && !s.tx) {
        const paid = s.split!.paid;
        if (input.payoutOff) s.tx = "off"; // also for a split saved before it was turned off
        else if (paid.length === 0) s.tx = "none";
        else {
          need(NEEDS.pay);
          s.tx = (await chain.distributed(e)) ? "already" : await chain.distribute(e, paid.map(([a]) => a), paid.map(([, amount]) => BigInt(amount)));
        }
        await store.saveEpoch(e, s);
        steps.push(`${e}:pay`);
      }

      if (e >= 0 && input.nvda && !s.nvda?.tx) {
        const { vault, firstEpoch, whitelistBps } = input.nvda;
        const ne = e + offset;
        if (ne < firstEpoch) s.nvda = { epoch: ne, budget: "0", paid: [], tx: "before vault" };
        else {
          if (!s.nvda) {
            need(NEEDS.split);
            const exclude = [...(await chain.excluded()), ...(await vault.excluded())];
            const shares = await sharesOf(input, s.closed, s.split!.whitelist, exclude);
            const budget = await vault.budget();
            const paid = whitelistBps === undefined ? splitBudget(budget, shares) : splitPools(budget, shares, whitelistBps);
            s.nvda = { epoch: ne, budget: budget.toString(), paid: paid.map((p) => [p.address, p.amount.toString(), p.whitelisted ? 1 : 0]) };
            await store.saveEpoch(e, s);
            steps.push(`${e}:nvda-split`);
          }
          const paid = s.nvda.paid;
          if (paid.length === 0) s.nvda.tx = "none";
          else {
            need(NEEDS.pay);
            s.nvda.tx = (await vault.distributed(ne)) ? "already" : await vault.distribute(ne, paid.map(([a]) => a), paid.map(([, amount]) => BigInt(amount)));
          }
        }
        await store.saveEpoch(e, s);
        steps.push(`${e}:nvda-pay`);
      }

      s.done = true;
      delete s.error;
      await store.finish(e, s);
      steps.push(`${e}:done`);
    }
  } catch (err) {
    if (err instanceof OutOfCalls) return { epoch: e, steps, more: true };
    const error = String((err as Error)?.message ?? err).slice(0, 500);
    if (e !== null) {
      try {
        await store.saveEpoch(e, { ...(await store.epoch(e)), error });
      } catch {
        // the error is still returned below
      }
    }
    // An RPC that is busy or drops the call is asked again in the same cron run; what was indexed so far is saved.
    return { epoch: e, steps, more: /Status: (429|5\d\d)|exceeds defined limit|HTTP request failed|took too long/.test(error), error };
  }
}

/** The epoch's shares: its qualifying rows (contracts and `exclude` dropped, top 500) plus the whitelist. */
async function sharesOf(
  input: { chain: VaultChain; store: VaultStore; meter: Meter },
  closed: NonNullable<EpochState["closed"]>,
  whitelist: string[],
  exclude: string[],
) {
  const rows = closed.rows.map(([address, accum]) => ({ address, accum: BigInt(accum) }));
  const flags = await contractFlags(input, rows.map((r) => r.address));
  return sharesFrom({ rows, minimum: BigInt(closed.minimum), multiplier: closed.multiplier, whitelist, exclude, isContract: (a) => flags.get(a) === true });
}

/** Indexes blocks (after, to], chunk by chunk, saving each chunk with the cursor. Ends the tick when out of calls. */
async function indexTo(input: { chain: VaultChain; store: VaultStore; meter: Meter }, after: bigint, to: bigint, steps: string[]) {
  const { chain, store, meter } = input;
  let at = after;
  while (at < to) {
    if (meter.left < NEEDS.index) throw new OutOfCalls();
    const { logs, times, to: hi } = await chain.transfers(at + 1n, at + LOG_CHUNK < to ? at + LOG_CHUNK : to, meter.left - 3);
    logs.sort((x, y) => (x.block === y.block ? x.index - y.index : x.block < y.block ? -1 : 1));
    const changes: BalanceChange[] = [];
    for (const l of logs) {
      const t = times.get(l.block);
      if (t === undefined) throw new Error(`no timestamp for block ${l.block}`);
      // A mint has no sender to take from; a burn still leaves the sender (the zero address is never paid).
      if (BigInt(l.from) !== 0n) changes.push({ address: l.from, delta: -l.value, t });
      changes.push({ address: l.to, delta: l.value, t });
    }
    const touched = [...new Set(changes.map((c) => c.address.toLowerCase()))];
    const state = touched.length ? await store.holders(touched) : new Map<string, HolderState>();
    await store.saveIndex(accrue(state, changes), hi);
    steps.push(`index:${at + 1n}-${hi}:${logs.length}`);
    at = hi;
  }
}

/**
 * Contract flags for the rows, highest first: the store's cache, then the unknown ones on chain in groups of RPC_BATCH
 * (cached after each group), until enough non-contracts are known to fill the 500 places. Rows further down are left
 * unchecked: `sharesFrom` stops before reaching them.
 */
async function contractFlags(input: { chain: VaultChain; store: VaultStore; meter: Meter }, addresses: string[]) {
  const flags = await input.store.contractFlags(addresses);
  let people = 0;
  for (let i = 0; i < addresses.length && people < MAX_HOLDERS + 20; i += RPC_BATCH) {
    const group = addresses.slice(i, i + RPC_BATCH);
    const unknown = group.filter((a) => !flags.has(a));
    if (unknown.length) {
      if (input.meter.left < 4) throw new OutOfCalls();
      const found = await input.chain.isContract(unknown);
      await input.store.saveContractFlags(found);
      for (const [a, v] of found) flags.set(a, v);
    }
    people += group.filter((a) => flags.get(a) === false).length;
  }
  return flags;
}
