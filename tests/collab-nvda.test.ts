import assert from "node:assert/strict";
import { test } from "node:test";
import { amountFor, bonusOf, epochBudget, epochPlan, type ClosedEpoch } from "../src/lib/collab-nvda.ts";
import { DEAD, EPOCH_SECONDS, MAX_HOLDERS } from "../src/lib/vault.ts";

const E18 = 10n ** 18n;
const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const A = wallet(1), B = wallet(2), C = wallet(3), POOL = wallet(9), VAULT = wallet(8), W1 = wallet(100), W2 = wallet(101);
const MIN = 1_000n * E18;
const held = (n: bigint) => (MIN * n * BigInt(EPOCH_SECONDS)).toString(); // n x the minimum for the whole epoch
const closed = (rows: [string, string][], multiplier = 1): ClosedEpoch => ({ minimum: MIN.toString(), multiplier, rows });
const none = () => false;

test("bonusOf: the collab bonus per Lumeo job, split between the NVDA pot and node owners, each job once", () => {
  const r = bonusOf([{ id: "j1", idlexDrawn: 10n * E18 }, { id: "j2", idlexDrawn: 6n * E18 }, { id: "j2", idlexDrawn: 6n * E18 }], { bonusBps: 5_000, whitelistBps: 6_000 });
  assert.equal(r.jobs, 2);
  assert.equal(r.bonus, 8n * E18);
  assert.equal(r.toPot, 48n * E18 / 10n);
  assert.equal(r.toPot + r.toNodes, r.bonus);
  assert.throws(() => bonusOf([], { bonusBps: 10_001, whitelistBps: 0 }), /bonusBps/);
  assert.throws(() => bonusOf([{ id: "x", idlexDrawn: -1n }], { bonusBps: 1, whitelistBps: 1 }), /negative/);
});

test("epochBudget: the vault's NVDA x maxPayoutBps, as HolderVault caps it", () => {
  assert.equal(epochBudget(100n * E18), 20n * E18);
  assert.equal(epochBudget(100n, 5_000), 50n);
  assert.throws(() => epochBudget(1n, 10_001), /maxPayoutBps/);
  assert.throws(() => epochBudget(-1n), /negative/);
});

test("epochPlan: holders weighted by balance x seconds, pools and excluded addresses left out", () => {
  const p = epochPlan({
    epoch: 140, closed: closed([[A, held(3n)], [POOL, held(50n)], [VAULT, held(9n)], [DEAD, held(9n)], [B, held(1n)]]), whitelist: [],
    exclude: [VAULT], isContract: (a) => a === POOL, vaultNvda: 100n * E18,
  });
  assert.equal(p.budget, 20n * E18);
  assert.deepEqual(p.paid.map((x) => [x.address, x.amount]), [[A, 15n * E18], [B, 5n * E18]]);
  assert.deepEqual(p.call, { epoch: 140n, holders: [A, B], amounts: [15n * E18, 5n * E18] });
  assert.equal(p.left, 0);
  assert.equal(p.full, false);
});

test("epochPlan: a whitelisted wallet counts as multiplier x the minimum for the whole epoch, or its own holding if larger", () => {
  const rows: [string, string][] = [[A, held(3n)], [W2, held(5n)]];
  const p = epochPlan({ epoch: 1, closed: closed(rows, 2), whitelist: [W1, W2], exclude: [], isContract: none, vaultNvda: 50n * E18 });
  // weights: W2 5 (own holding beats 2), A 3, W1 2 (multiplier 2, holds nothing) -> 10 units for a budget of 10 NVDA
  assert.deepEqual(p.paid.map((x) => [x.address, x.amount, x.whitelisted]), [[W2, 5n * E18, true], [A, 3n * E18, false], [W1, 2n * E18, true]]);
  // multiplier 0 leaves the whitelist out (W2 still counts as a holder)
  const off = epochPlan({ epoch: 1, closed: closed(rows, 0), whitelist: [W1, W2], exclude: [], isContract: none, vaultNvda: 50n * E18 });
  assert.deepEqual(off.paid.map((x) => x.address), [W2, A]);
});

test("epochPlan: no minimum yet means nobody qualifies, the whitelist included, as onchain", () => {
  const p = epochPlan({ epoch: 1, closed: { minimum: "0", multiplier: 1, rows: [] }, whitelist: [W1], exclude: [], isContract: none, vaultNvda: E18 });
  assert.deepEqual(p.paid, []);
  assert.deepEqual(p.call.holders, []);
});

test("epochPlan: past 500 wallets the top 500 by weight are paid and the rest are flagged", () => {
  const rows: [string, string][] = Array.from({ length: MAX_HOLDERS + 7 }, (_, i) => [wallet(1_000 + i), held(BigInt(1_000 - i))]);
  const p = epochPlan({ epoch: 3, closed: closed(rows), whitelist: [W1], exclude: [], isContract: none, vaultNvda: 1_000_000n * E18 });
  assert.equal(p.paid.length, MAX_HOLDERS);
  assert.equal(p.call.holders.length, MAX_HOLDERS);
  assert.equal(p.left, 8);
  assert.equal(p.full, true);
  assert.ok(p.paid.reduce((s, x) => s + x.amount, 0n) <= p.budget);
});

test("epochPlan: rejects a bad epoch, too many whitelisted wallets and malformed addresses", () => {
  const base = { closed: closed([]), exclude: [], isContract: none, vaultNvda: 1n };
  assert.throws(() => epochPlan({ ...base, epoch: -1, whitelist: [] }), /epoch/);
  assert.throws(() => epochPlan({ ...base, epoch: 1, whitelist: Array.from({ length: 11 }, (_, i) => wallet(i + 1)) }), /at most 10/);
  assert.throws(() => epochPlan({ ...base, epoch: 1, whitelist: ["0x123"] }), /Not a wallet/);
});

test("amountFor: a wallet sees only its own amount", () => {
  const p = epochPlan({ epoch: 1, closed: closed([[A, held(1n)], [B, held(1n)]]), whitelist: [], exclude: [], isContract: none, vaultNvda: 10n });
  assert.equal(amountFor(p, A.toUpperCase().replace("0X", "0x")), 1n);
  assert.equal(amountFor(p, C), 0n);
});
