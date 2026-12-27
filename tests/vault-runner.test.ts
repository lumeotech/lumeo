import assert from "node:assert/strict";
import { test } from "node:test";
import { EPOCH_SECONDS, type HolderState } from "../src/lib/vault.ts";
import { Meter, runTick, type BlockRef, type EpochState, type NvdaVault, type Rule, type Transfer, type VaultChain, type VaultStore } from "../src/server/vault/runner.ts";

// A chain with one block every 60 s from genesis - 1 h, so epoch 0 ends at block 360 + 60.
const G = 1_800_000_000;
const STEP = 60;
const T0 = G - 3600;
const timeOf = (b: bigint) => T0 + Number(b) * STEP;
const blockOf = (t: number) => BigInt(Math.floor((t - T0) / STEP));
const D = 10n ** 18n;
const A = "0x" + "a".repeat(40);
const B = "0x" + "b".repeat(40);
const C = "0x" + "c".repeat(40);
const W = "0x" + "e".repeat(40);
const POOL = "0x" + "f".repeat(40);
const ZERO = "0x" + "0".repeat(40);

class MemChain implements VaultChain {
  logs: Transfer[] = [];
  budget = 1000n * D;
  paid: { epoch: number; holders: string[]; amounts: bigint[] }[] = [];
  swaps = 0;
  failPay = 0;
  meter: Meter;
  constructor(meter: Meter) {
    this.meter = meter;
  }
  private call(n = 1) {
    this.meter.spend(n);
  }
  send(block: number, from: string, to: string, tokens: number) {
    this.logs.push({ block: BigInt(block), index: this.logs.length, from, to, value: BigInt(tokens) * D });
  }
  async genesis() {
    this.call();
    return G;
  }
  async blockAt(t: number, _after: BlockRef | null) {
    this.call(20);
    const block = blockOf(t);
    return { block, t: timeOf(block) };
  }
  async transfers(from: bigint, to: bigint, _maxCalls: number) {
    this.call(2);
    const logs = this.logs.filter((l) => l.block >= from && l.block <= to);
    return { logs, times: new Map(logs.map((l) => [l.block, timeOf(l.block)])), to };
  }
  async lumeoDecimals() {
    this.call();
    return 18;
  }
  async isContract(addresses: string[]) {
    this.call();
    return new Map(addresses.map((a) => [a, a === POOL]));
  }
  async whitelist() {
    this.call();
    return [W];
  }
  async epochBudget() {
    this.call();
    return this.budget;
  }
  async distributed(epoch: number) {
    this.call();
    return this.paid.some((p) => p.epoch === epoch);
  }
  async swapAll() {
    this.call(10);
    this.swaps++;
    return { skipped: "QUOTER_V2 not set" };
  }
  async distribute(epoch: number, holders: string[], amounts: bigint[]) {
    this.call(10);
    if (this.failPay > 0) {
      this.failPay--;
      throw new Error("rpc down");
    }
    this.paid.push({ epoch, holders, amounts });
    return "0xtx" + epoch;
  }
  async excluded() {
    return [];
  }
}

class MemStore implements VaultStore {
  meta: { epoch: number | null; block: bigint | null; anchor: BlockRef | null } = { epoch: null, block: null, anchor: null };
  epochs = new Map<number, EpochState>();
  wallets = new Map<string, HolderState>();
  flags = new Map<string, boolean>();
  ruleList: Rule[] = [];
  meter: Meter;
  constructor(meter: Meter) {
    this.meter = meter;
  }
  private call() {
    this.meter.spend();
  }
  async cursor() {
    this.call();
    return { ...this.meta };
  }
  async epoch(e: number) {
    this.call();
    return structuredClone(this.epochs.get(e) ?? {});
  }
  async saveEpoch(e: number, s: EpochState) {
    this.call();
    this.epochs.set(e, structuredClone(s));
  }
  async holders(addresses: string[] | "all") {
    this.call();
    const list = addresses === "all" ? [...this.wallets.keys()] : addresses;
    return new Map(list.filter((a) => this.wallets.has(a)).map((a) => [a, { ...this.wallets.get(a)! }]));
  }
  async saveIndex(changed: Map<string, HolderState>, block: bigint) {
    this.call();
    for (const [a, s] of changed) this.wallets.set(a, { ...s });
    this.meta.block = block;
  }
  async saveClose(e: number, s: EpochState, next: Map<string, HolderState>, anchor: BlockRef) {
    this.call();
    this.wallets = new Map([...next].map(([a, h]) => [a, { ...h }]));
    this.epochs.set(e, structuredClone(s));
    this.meta.anchor = anchor;
    this.meta.block = anchor.block;
    this.meta.epoch = e;
  }
  async finish(e: number, s: EpochState) {
    this.call();
    this.epochs.set(e, structuredClone(s));
    this.meta.epoch = e + 1;
  }
  async contractFlags(addresses: string[]) {
    this.call();
    return new Map(addresses.filter((a) => this.flags.has(a)).map((a) => [a, this.flags.get(a)!]));
  }
  async saveContractFlags(flags: Map<string, boolean>) {
    this.call();
    for (const [a, v] of flags) this.flags.set(a, v);
  }
  async rules() {
    this.call();
    return this.ruleList;
  }
}

function setup(limit = 1000) {
  const meter = new Meter(limit);
  const chain = new MemChain(meter);
  const store = new MemStore(meter);
  return { meter, chain, store };
}
const tick = (s: ReturnType<typeof setup>, now: number, limit = 1000) => {
  s.meter.used = 0;
  s.meter.limit = limit;
  return runTick({ chain: s.chain, store: s.store, meter: s.meter, now, startBlock: 1n });
};
const endOf = (e: number) => G + (e + 1) * EPOCH_SECONDS;

test("nothing runs before an epoch has ended; the bootstrap starts every wallet at epoch 0", async () => {
  const s = setup();
  s.chain.send(10, ZERO, A, 100); // minted before genesis
  s.chain.send(20, A, B, 40);
  const r = await tick(s, G + 100);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.steps.filter((x) => !x.startsWith("index")), ["-1:target", "-1:close", "-1:done"]);
  assert.equal(r.epoch, 0);
  assert.equal(r.more, false);
  assert.deepEqual(s.store.wallets.get(A), { balance: 60n * D, since: G, accum: 0n, min: 60n * D });
  assert.equal(s.store.wallets.get(ZERO), undefined, "a mint takes nothing from the zero address");
  assert.equal(s.chain.paid.length, 0);
});

test("a whole epoch: index, close with the signed rule, swap, split with the whitelist, pay", async () => {
  const s = setup();
  s.chain.send(10, ZERO, A, 100);
  s.chain.send(11, ZERO, B, 100);
  s.chain.send(12, ZERO, POOL, 1000);
  s.store.ruleList = [{ fromEpoch: 0, minLumeo: 50, multiplier: 4 }];
  // During epoch 0: B dips under the minimum, C buys in.
  const mid = Number(blockOf(G + 3600));
  s.chain.send(mid, B, POOL, 80);
  s.chain.send(mid + 1, POOL, B, 80);
  s.chain.send(mid + 2, POOL, C, 500);
  const r = await tick(s, endOf(0) + 120);
  assert.equal(r.error, undefined, r.error);
  assert.ok(r.steps.includes("0:pay") && r.steps.includes("0:done"), r.steps.join(" "));
  assert.equal(s.chain.swaps, 1);
  const e0 = s.store.epochs.get(0)!;
  // Only A held >= 50 all epoch (the pool is a contract, B dipped, C bought in). W counts as 4 x 50 = 200 x epoch.
  assert.deepEqual(e0.closed!.rows.map(([a]) => a), [POOL, A]);
  assert.deepEqual(e0.split!.paid.map(([a, , w]) => [a, w]), [[W, 1], [A, 0]]);
  const [w, a] = e0.split!.paid.map(([, amount]) => BigInt(amount));
  assert.equal(w, 2n * a, "the whitelisted wallet weighs 4 x 50 = 200, twice what A holds all epoch");
  assert.ok(w + a <= 1000n * D);
  assert.deepEqual(s.chain.paid[0].holders, [W, A]);
  assert.equal(e0.done, true);
  assert.equal(s.store.meta.epoch, 1);
  // Next epoch: C and B now qualify too (they held all of epoch 1).
  const r1 = await tick(s, endOf(1) + 120);
  assert.equal(r1.error, undefined, r1.error);
  assert.equal(s.chain.paid.length, 2);
  assert.deepEqual(new Set(s.chain.paid[1].holders), new Set([A, B, C, W]));
});

test("no signed rule: the launch rule applies, at least 2,000,000 $LUMEO all epoch", async () => {
  const s = setup();
  s.chain.send(10, ZERO, A, 1_999_999);
  s.chain.send(11, ZERO, B, 2_000_000);
  const r = await tick(s, endOf(0) + 120);
  assert.equal(r.error, undefined, r.error);
  const e0 = s.store.epochs.get(0)!;
  assert.equal(e0.closed!.minimum, (2_000_000n * D).toString());
  assert.equal(e0.closed!.multiplier, 1);
  assert.deepEqual(e0.closed!.rows.map(([a]) => a), [B], "one token under the minimum does not qualify");
  assert.equal(s.chain.paid.length, 1);
  assert.ok(s.chain.paid[0].holders.includes(B));
  assert.ok(!s.chain.paid[0].holders.includes(A));
});

test("out of calls: the tick stops between steps and the next ticks finish without redoing any", async () => {
  const s = setup();
  for (let i = 0; i < 30; i++) s.chain.send(10 + i, ZERO, i % 2 ? A : B, 100);
  s.store.ruleList = [{ fromEpoch: 0, minLumeo: 1, multiplier: 1 }];
  const seen: string[] = [];
  let r;
  let ticks = 0;
  do {
    r = await tick(s, endOf(0) + 120, 45);
    assert.equal(r.error, undefined, r.error);
    seen.push(...r.steps);
    ticks++;
  } while (r.more && ticks < 20);
  assert.ok(ticks > 1, "needed more than one tick");
  assert.ok(s.store.epochs.get(0)!.done);
  for (const step of ["0:target", "0:close", "0:swap", "0:split", "0:pay"]) assert.equal(seen.filter((x) => x === step).length, 1, step);
  assert.equal(s.chain.swaps, 1);
  assert.equal(s.chain.paid.length, 1);
});

test("a failed payment is retried with exactly the same split, and never sent twice", async () => {
  const s = setup();
  s.chain.send(10, ZERO, A, 100);
  s.store.ruleList = [{ fromEpoch: 0, minLumeo: 1, multiplier: 1 }];
  s.chain.failPay = 1;
  const r = await tick(s, endOf(0) + 120);
  assert.match(r.error!, /rpc down/);
  const split = structuredClone(s.store.epochs.get(0)!.split);
  assert.equal(s.store.epochs.get(0)!.error, "rpc down");
  s.chain.budget = 5n * D; // the vault changed meanwhile: the saved split is still the one sent
  const r2 = await tick(s, endOf(0) + 400);
  assert.equal(r2.error, undefined);
  assert.deepEqual(s.store.epochs.get(0)!.split, split);
  assert.equal(s.store.epochs.get(0)!.error, undefined);
  assert.equal(s.chain.paid.length, 1);
  assert.deepEqual(s.chain.paid[0].amounts, split!.paid.map(([, amount]) => BigInt(amount)));
  // Already paid on chain (e.g. the receipt was lost): marked "already", not sent again.
  s.store.meta.epoch = 0;
  s.store.epochs.set(0, { ...s.store.epochs.get(0)!, tx: undefined, done: undefined });
  await tick(s, endOf(0) + 500);
  assert.equal(s.store.epochs.get(0)!.tx, "already");
  assert.equal(s.chain.paid.length, 1);
});

class MemNvda implements NvdaVault {
  gen = G - 2 * EPOCH_SECONDS; // its epoch = LumeoVault epoch + 2
  held = 100n * D;
  bps = 100n;
  paid: { epoch: number; holders: string[]; amounts: bigint[] }[] = [];
  failPay = 0;
  async genesis() {
    return this.gen;
  }
  async budget() {
    return (this.held * this.bps) / 10_000n;
  }
  async distributed(epoch: number) {
    return this.paid.some((p) => p.epoch === epoch);
  }
  async distribute(epoch: number, holders: string[], amounts: bigint[]) {
    if (this.failPay > 0) {
      this.failPay--;
      throw new Error("nvda rpc down");
    }
    this.paid.push({ epoch, holders, amounts });
    return "0xnvda" + epoch;
  }
  async excluded() {
    return [];
  }
}

test("the NVDA vault pays the same holders and whitelist each epoch, within its cap, from its first epoch", async () => {
  const s = setup();
  const nvda = new MemNvda();
  s.chain.send(10, ZERO, A, 100);
  s.chain.send(11, ZERO, B, 300);
  s.store.ruleList = [{ fromEpoch: 0, minLumeo: 50, multiplier: 1 }];
  const run = (now: number) => {
    s.meter.used = 0;
    return runTick({ chain: s.chain, store: s.store, meter: s.meter, now, startBlock: 1n, nvda: { vault: nvda, firstEpoch: 3 } });
  };
  const r0 = await run(endOf(0) + 120);
  assert.equal(r0.error, undefined, r0.error);
  assert.deepEqual(s.store.epochs.get(0)!.nvda, { epoch: 2, budget: "0", paid: [], tx: "before vault" });
  assert.equal(nvda.paid.length, 0);

  nvda.failPay = 1;
  const r1 = await run(endOf(1) + 120);
  assert.match(r1.error!, /nvda rpc down/);
  const split = structuredClone(s.store.epochs.get(1)!.nvda);
  assert.equal(split!.epoch, 3);
  assert.equal(split!.budget, (1n * D).toString(), "1% of the 100 NVDA held");
  nvda.held = 500n * D; // more NVDA came in: the saved split is still the one sent
  const r2 = await run(endOf(1) + 400);
  assert.equal(r2.error, undefined, r2.error);
  assert.deepEqual(s.store.epochs.get(1)!.nvda!.paid, split!.paid);
  assert.equal(s.store.epochs.get(1)!.nvda!.tx, "0xnvda3");
  assert.equal(nvda.paid.length, 1);
  const [p] = nvda.paid;
  assert.deepEqual(new Set(p.holders), new Set([A, B, W]), "the same holders and whitelist as the LumeoVault split");
  assert.deepEqual(new Set(p.holders), new Set(s.chain.paid[1].holders));
  const total = p.amounts.reduce((a, x) => a + x, 0n);
  assert.ok(total <= 1n * D);
  const amt = (w: string) => p.amounts[p.holders.indexOf(w)];
  assert.equal(amt(B), 3n * amt(A), "weighted by $LUMEO held all epoch");
  assert.equal(s.chain.paid.length, 2, "the LumeoVault is paid once per epoch all the same");
});

test("LumeoVault's payout turned off: a stuck epoch and the next ones pass without a transaction, and the NVDA payout stays the same", async () => {
  const play = async (off: boolean) => {
    const s = setup(), nvda = new MemNvda();
    s.chain.send(10, ZERO, A, 100);
    s.chain.send(11, ZERO, B, 300);
    s.store.ruleList = [{ fromEpoch: 0, minLumeo: 50, multiplier: 1 }];
    const run = (now: number, payoutOff: boolean) => {
      s.meter.used = 0;
      return runTick({ chain: s.chain, store: s.store, meter: s.meter, now, startBlock: 1n, payoutOff, nvda: { vault: nvda, firstEpoch: 2, whitelistBps: 5_000 } });
    };
    if (off) {
      s.chain.failPay = 1;
      assert.match((await run(endOf(0) + 120, false)).error!, /rpc down/);
      assert.equal(nvda.paid.length, 0, "the stuck LumeoVault epoch holds NVDA back");
    }
    const swaps = s.chain.swaps;
    for (const now of [endOf(0) + 400, endOf(1) + 120, endOf(1) + 400]) assert.equal((await run(now, off)).error, undefined);
    return { s, nvda, swapped: s.chain.swaps - swaps };
  };
  const on = await play(false), off = await play(true);
  assert.equal(on.s.chain.paid.length, 2);
  assert.deepEqual([off.s.chain.paid.length, off.swapped], [0, 0]);
  assert.deepEqual([0, 1].map((e) => [off.s.store.epochs.get(e)!.tx, off.s.store.epochs.get(e)!.done]), [["off", true], ["off", true]]);
  assert.equal(off.nvda.paid.length, 2);
  assert.deepEqual(off.nvda.paid, on.nvda.paid);
});

test("NVDA vault epochs that do not line up with LumeoVault epochs stop the tick with a clear error", async () => {
  const s = setup();
  const nvda = new MemNvda();
  nvda.gen = G - 100;
  s.meter.used = 0;
  const r = await runTick({ chain: s.chain, store: s.store, meter: s.meter, now: endOf(0) + 120, startBlock: 1n, nvda: { vault: nvda, firstEpoch: 0 } });
  assert.match(r.error!, /not aligned/);
});

test("a busy RPC (429) keeps what was indexed and asks for another tick, which finishes the epoch once", async () => {
  const s = setup(), real = s.chain.transfers.bind(s.chain);
  s.chain.send(10, ZERO, A, 5_000_000);
  s.chain.transfers = async () => { throw new Error("Request exceeds defined limit.\n\nStatus: 429\nDetails: too many concurrent requests"); };
  const busy = await tick(s, endOf(0) + 120);
  assert.match(busy.error!, /429/);
  assert.equal(busy.more, true);
  s.chain.transfers = real;
  const r = await tick(s, endOf(0) + 120);
  assert.equal(r.error, undefined);
  assert.ok(s.store.epochs.get(0)!.done && !s.store.epochs.get(0)!.error);
  assert.equal(s.chain.paid.length, 1);
});
