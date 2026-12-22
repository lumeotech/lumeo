import assert from "node:assert/strict";
import { test } from "node:test";
import { bonusOf, checkWhitelist, epochPlan, MAX_WALLETS, splitByWeight } from "../src/lib/collab-nvda.ts";

const E18 = 10n ** 18n;
const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const A = wallet(1), B = wallet(2), C = wallet(3);

test("bonusOf: half the $IDLEX is the bonus, split between the vault and node owners", () => {
  const r = bonusOf([{ id: "j1", idlexDrawn: 10n * E18 }, { id: "j2", idlexDrawn: 6n * E18 }], { bonusBps: 5_000, whitelistBps: 6_000 });
  assert.equal(r.jobs, 2);
  assert.equal(r.idlexDrawn, 16n * E18);
  assert.equal(r.bonus, 8n * E18);
  assert.equal(r.toVault, 48n * E18 / 10n);
  assert.equal(r.toVault + r.toNodes, r.bonus);
});

test("bonusOf: a job listed twice counts once", () => {
  const r = bonusOf([{ id: "j1", idlexDrawn: 4n }, { id: "j1", idlexDrawn: 4n }], { bonusBps: 10_000, whitelistBps: 10_000 });
  assert.equal(r.jobs, 1);
  assert.equal(r.toVault, 4n);
});

test("bonusOf: rejects bad shares and negative amounts", () => {
  assert.throws(() => bonusOf([], { bonusBps: 10_001, whitelistBps: 0 }), /bonusBps/);
  assert.throws(() => bonusOf([], { bonusBps: 5_000, whitelistBps: 0.5 }), /whitelistBps/);
  assert.throws(() => bonusOf([{ id: "x", idlexDrawn: -1n }], { bonusBps: 5_000, whitelistBps: 5_000 }), /negative/);
});

test("splitByWeight: amounts add up exactly and the leftover goes to the largest remainders", () => {
  const m = checkWhitelist([{ wallet: A }, { wallet: B }, { wallet: C }]);
  assert.deepEqual(splitByWeight(10n, m), [4n, 3n, 3n]);
  const w = checkWhitelist([{ wallet: A, weight: 1 }, { wallet: B, weight: 2 }]);
  assert.deepEqual(splitByWeight(10n, w), [3n, 7n]);
  for (const total of [0n, 1n, 999n, 123_456_789n * E18 + 7n]) assert.equal(splitByWeight(total, m).reduce((s, a) => s + a, 0n), total);
});

test("checkWhitelist: rejects empty, duplicate (any case), zero, malformed, bad weights and too many wallets", () => {
  assert.throws(() => checkWhitelist([]), /empty/);
  assert.throws(() => checkWhitelist([{ wallet: `0x${"ab".repeat(20)}` }, { wallet: `0x${"AB".repeat(20)}` }]), /twice/);
  assert.throws(() => checkWhitelist([{ wallet: wallet(0) }]), /Not a wallet/);
  assert.throws(() => checkWhitelist([{ wallet: "0x123" }]), /Not a wallet/);
  assert.throws(() => checkWhitelist([{ wallet: A, weight: 0 }]), /Weight/);
  assert.throws(() => checkWhitelist(Array.from({ length: MAX_WALLETS + 1 }, (_, i) => ({ wallet: wallet(i + 1) }))), /at most 500/);
  assert.equal(checkWhitelist([{ wallet: `0x${"AB".repeat(20)}` }])[0].wallet, `0x${"ab".repeat(20)}`);
});

test("epochPlan: pays the epoch's NVDA when it fits under the cap", () => {
  const p = epochPlan({ epoch: 140, nvda: 3n * E18, vaultNvda: 20n * E18, whitelist: [{ wallet: A }, { wallet: B }, { wallet: C }] });
  assert.equal(p.cap, 4n * E18);
  assert.equal(p.pay, 3n * E18);
  assert.equal(p.carry, 0n);
  assert.deepEqual(p.payouts.map((x) => x.amount), [E18, E18, E18]);
  assert.deepEqual(p.call, { epoch: 140n, holders: [A, B, C], amounts: [E18, E18, E18] });
});

test("epochPlan: the 20% cap holds the rest back as carry", () => {
  const p = epochPlan({ epoch: 1, nvda: 10n * E18, vaultNvda: 10n * E18, whitelist: [{ wallet: A }] });
  assert.equal(p.pay, 2n * E18);
  assert.equal(p.carry, 8n * E18);
  assert.equal(p.call.amounts[0], 2n * E18);
  assert.equal(epochPlan({ epoch: 1, nvda: 10n, vaultNvda: 10n, maxPayoutBps: 5_000, whitelist: [{ wallet: A }] }).pay, 5n);
});

test("epochPlan: rejects a bad epoch or negative NVDA", () => {
  assert.throws(() => epochPlan({ epoch: -1, nvda: 1n, vaultNvda: 1n, whitelist: [{ wallet: A }] }), /epoch/);
  assert.throws(() => epochPlan({ epoch: 1, nvda: -1n, vaultNvda: 1n, whitelist: [{ wallet: A }] }), /negative/);
});
