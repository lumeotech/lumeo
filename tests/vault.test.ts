import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEAD, EPOCH_SECONDS, MAX_HOLDERS, accrue, checkRule, closeEpoch, epochAt, epochEnd, ruleFor, ruleInForce, ruleMessage, sharesFrom, splitBudget, splitPools,
  type HolderState,
} from "../src/lib/vault.ts";

const G = 1_800_000_000;
const T = (n: number) => BigInt(n) * 10n ** 18n;
const A = "0x" + "a".repeat(40);
const B = "0x" + "b".repeat(40);
const C = "0x" + "c".repeat(40);
const W = "0x" + "e".repeat(40);
const POOL = "0x" + "f".repeat(40);
const noContracts = () => false;

test("epochs are 6 hours from genesis", () => {
  assert.equal(epochEnd(G, 0), G + EPOCH_SECONDS);
  assert.equal(epochAt(G, G + EPOCH_SECONDS - 1), 0);
  assert.equal(epochAt(G, G + EPOCH_SECONDS), 1);
});

test("balance x seconds, and a wallet that dips under the minimum does not qualify", () => {
  const start = new Map<string, HolderState>([
    [A, { balance: T(100), since: G, accum: 0n, min: T(100) }],
    [B, { balance: T(100), since: G, accum: 0n, min: T(100) }],
  ]);
  const s = accrue(start, [
    { address: B, delta: -T(60), t: G + 3600 }, // B drops to 40 for a while
    { address: B, delta: T(60), t: G + 7200 },
  ]);
  const { rows, next } = closeEpoch(s, epochEnd(G, 0), T(50));
  assert.deepEqual(rows.map((r) => r.address), [A]);
  assert.equal(rows[0].accum, T(100) * BigInt(EPOCH_SECONDS));
  // carried into the next epoch: accum reset, lowest = current balance
  assert.deepEqual(next.get(B), { balance: T(100), since: epochEnd(G, 0), accum: 0n, min: T(100) });
  assert.equal(start.get(B)!.balance, T(100), "input state is not changed");
});

test("a wallet that buys during the epoch starts at 0 and can't qualify until the next one", () => {
  const s = accrue(new Map(), [{ address: C, delta: T(1000), t: G + 60 }]);
  assert.equal(closeEpoch(s, epochEnd(G, 0), T(1)).rows.length, 0);
  const { next } = closeEpoch(s, epochEnd(G, 0), T(1));
  const e1 = closeEpoch(next, epochEnd(G, 1), T(1));
  assert.equal(e1.rows[0].address, C);
});

test("no minimum: nobody qualifies", () => {
  const s = new Map<string, HolderState>([[A, { balance: T(5), since: G, accum: 0n, min: T(5) }]]);
  assert.equal(closeEpoch(s, epochEnd(G, 0), 0n).rows.length, 0);
});

test("excluded addresses and contracts are skipped; whitelisted wallets weigh multiplier x minimum", () => {
  const min = T(10);
  const full = min * BigInt(EPOCH_SECONDS);
  const shares = sharesFrom({
    rows: [
      { address: POOL, accum: full * 100n },
      { address: DEAD, accum: full * 50n },
      { address: A, accum: full * 3n },
      { address: B, accum: full * 6n },
    ],
    minimum: min,
    multiplier: 5,
    whitelist: [W, B],
    exclude: [],
    isContract: (a) => a === POOL,
  });
  // B holds 6x minimum (more than the 5x whitelist weight): keeps its own, marked whitelisted; W gets 5x.
  assert.deepEqual(
    shares.map((s) => [s.address, s.weight / full, s.whitelisted]),
    [[B, 6n, true], [W, 5n, true], [A, 3n, false]],
  );
  const zero = sharesFrom({ rows: [{ address: A, accum: full }], minimum: min, multiplier: 0, whitelist: [W], exclude: [], isContract: noContracts });
  assert.deepEqual(zero.map((s) => s.address), [A], "multiplier 0 leaves the whitelist out");
});

test("at most 500 shares, highest first", () => {
  const rows = Array.from({ length: 600 }, (_, i) => ({ address: "0x" + i.toString(16).padStart(40, "0"), accum: BigInt(1000 - i) }));
  const shares = sharesFrom({ rows, minimum: 1n, multiplier: 1, whitelist: [W], exclude: [], isContract: noContracts });
  assert.equal(shares.length, MAX_HOLDERS);
  assert.ok(shares[0].weight >= shares[MAX_HOLDERS - 1].weight);
});

test("the split never exceeds the budget and follows the weights", () => {
  const split = splitBudget(T(20), [
    { address: A, weight: 3n, whitelisted: false },
    { address: B, weight: 1n, whitelisted: false },
    { address: C, weight: 0n, whitelisted: false },
  ]);
  assert.deepEqual(split.map((s) => [s.address, s.amount]), [[A, T(15)], [B, T(5)]]);
  const odd = splitBudget(10n, [{ address: A, weight: 1n, whitelisted: false }, { address: B, weight: 2n, whitelisted: false }]);
  assert.ok(odd.reduce((a, s) => a + s.amount, 0n) <= 10n);
  assert.deepEqual(splitBudget(0n, [{ address: A, weight: 1n, whitelisted: false }]), []);
});

test("signed rule: wording, limits, next epoch only, latest one applies", () => {
  assert.equal(
    ruleMessage(2, 8, "2026-12-07T10:00:00.000Z", 50_000),
    "Lumeo Holder Vault: from epoch 8, wallets holding at least 50000 LUMEO all epoch qualify, and each whitelisted wallet counts as 2x that minimum (issued 2026-12-07T10:00:00.000Z)",
  );
  assert.equal(checkRule({ multiplier: 2, minLumeo: 2_000_000, fromEpoch: 8 }, 7), null);
  assert.equal(checkRule({ multiplier: 2, minLumeo: 5_000_000, fromEpoch: 8 }, 7), null);
  assert.match(checkRule({ multiplier: 1001, minLumeo: 2_000_000, fromEpoch: 8 }, 7)!, /multiplier/);
  assert.match(checkRule({ multiplier: 1, minLumeo: 0, fromEpoch: 8 }, 7)!, /minLumeo/);
  assert.match(checkRule({ multiplier: 1, minLumeo: 1_999_999, fromEpoch: 8 }, 7)!, /floor/, "no rule under 2,000,000");
  assert.match(checkRule({ multiplier: 1, minLumeo: 2_000_000, fromEpoch: 7 }, 7)!, /after the one running/);
  const rules = [{ fromEpoch: 3, m: 1 }, { fromEpoch: 8, m: 2 }];
  assert.equal(ruleFor(rules, 2), null);
  assert.equal(ruleFor(rules, 7)!.m, 1);
  assert.equal(ruleFor(rules, 8)!.m, 2);
});

test("the launch rule (2,000,000 $LUMEO, 1x) decides every epoch before the first signed rule", () => {
  assert.deepEqual(ruleInForce([], 0), { multiplier: 1, minLumeo: 2_000_000, fromEpoch: 0 });
  const signed = [{ fromEpoch: 5, minLumeo: 3_000_000, multiplier: 2 }];
  assert.deepEqual(ruleInForce(signed, 4), { multiplier: 1, minLumeo: 2_000_000, fromEpoch: 0 });
  assert.deepEqual(ruleInForce(signed, 5), { multiplier: 2, minLumeo: 3_000_000, fromEpoch: 5 });
});

test("two pools: whitelisted wallets share their part equally, holders split the rest by weight", () => {
  const shares = [
    { address: A, weight: 300n, whitelisted: false },
    { address: B, weight: 100n, whitelisted: false },
    { address: W, weight: 999n, whitelisted: true },
    { address: C, weight: 1n, whitelisted: true },
  ];
  const paid = splitPools(10_000n, shares, 8000);
  const by = Object.fromEntries(paid.map((p) => [p.address, p.amount]));
  assert.equal(by[W], 4000n);
  assert.equal(by[C], 4000n);
  assert.equal(by[A], 1500n);
  assert.equal(by[B], 500n);
  assert.ok(paid.reduce((a, p) => a + p.amount, 0n) <= 10_000n);
  // nobody whitelisted: their pool stays in the vault, holders still get only their part
  assert.equal(splitPools(10_000n, shares.slice(0, 2), 8000).reduce((a, p) => a + p.amount, 0n), 2000n);
  assert.throws(() => splitPools(1n, shares, 10_001));
});
