import assert from "node:assert/strict";
import { test } from "node:test";
import { TOKEN, closeRound, drawReward, keccakText, leafOf, rootOf, walletBound, type FormatRule, type Hex, type PostReceipt } from "../src/lib/rewards.ts";

const S = `0x${"a".repeat(64)}` as Hex;
const P = `0x${"1".repeat(64)}` as Hex;
const W = `0x${"b".repeat(40)}` as Hex;
const O = `0x${"c".repeat(64)}` as Hex;
const T = (n: number) => BigInt(n) * TOKEN;

// Example rules for tests only; real amounts are not decided.
const RULES: FormatRule[] = [
  { name: "x-banner", min: T(10), max: T(20) },
  { name: "post-16x9", min: T(20), max: T(40) },
  { name: "token-logo", min: 0n, max: 0n }, // switched off
];
const LIMITS = { hourlyCap: T(1_000), walletCap: T(300), minHolding: T(100) };
const id = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as Hex;
const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as Hex;
const receipt = (n: number, w: Hex, format: string, round = 7n): PostReceipt => ({ postId: id(n), wallet: w, format, outputHash: O, round });

test("hashes match Solidity (values from Foundry cast)", () => {
  assert.equal(keccakText(""), "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
  // cast keccak $(cast abi-encode "f(bytes32,bytes32,string)" S P "x-banner") = 0xdc6d…749d, mod 11 = 9
  assert.equal(drawReward(S, P, "x-banner", T(10), T(20)), T(19));
  assert.equal(leafOf({ postId: P, wallet: W, format: "x-banner", outputHash: O, round: 7n }), "0x7ad70d2a8c864f62347cfc3f6988eda287251cc70faf8483acc6401589804aed");
});

test("draws stay in range, are whole tokens, and depend on post and format", () => {
  for (let i = 0; i < 200; i++) {
    const d = drawReward(S, id(i), "post-16x9", T(20), T(40));
    assert.ok(d >= T(20) && d <= T(40));
    assert.equal(d % TOKEN, 0n);
  }
  assert.equal(drawReward(S, P, "x-banner", 0n, 0n), 0n);
  assert.equal(drawReward(S, P, "x-banner", T(5), T(5)), T(5));
  const a = Array.from({ length: 50 }, (_, i) => drawReward(S, id(i), "x-banner", T(10), T(20)));
  assert.ok(new Set(a).size > 5, "draws vary from post to post");
  assert.throws(() => drawReward(S, P, "x-banner", T(3), T(2)));
});

test("Merkle root is order independent and zero for no posts", () => {
  const leaves = [1, 2, 3, 4, 5].map((n) => leafOf(receipt(n, W, "x-banner")));
  assert.equal(rootOf(leaves), rootOf([...leaves].reverse()));
  assert.equal(rootOf([]), `0x${"00".repeat(32)}`);
  assert.equal(rootOf([leaves[0]]), leaves[0]);
});

test("closing a quiet hour: draws summed per wallet, off formats and other hours ignored, small holders skipped", () => {
  const a = wallet(1), b = wallet(2), small = wallet(3);
  const rs = [receipt(1, a, "x-banner"), receipt(2, a, "post-16x9"), receipt(3, b, "post-16x9"), receipt(4, b, "token-logo"), receipt(5, small, "x-banner"), receipt(6, a, "x-banner", 6n)];
  const hold = (w: Hex) => (w === small ? T(99) : T(1_000));
  const out = closeRound(7n, rs, RULES, LIMITS, T(5_000), hold);
  assert.equal(out.seed, rootOf(rs.filter((r) => r.round === 7n).map(leafOf)));
  assert.equal(out.scaled, false);
  assert.equal(out.skipped, 1);
  assert.equal(out.credits.length, 2);
  const ca = out.credits.find((c) => c.wallet === a)!;
  assert.deepEqual(ca.posts, [1n, 1n, 0n]);
  assert.equal(ca.amount, drawReward(out.seed, id(1), "x-banner", T(10), T(20)) + drawReward(out.seed, id(2), "post-16x9", T(20), T(40)));
  for (const c of out.credits) assert.ok(c.amount <= walletBound(c.posts, RULES, LIMITS.walletCap));
});

test("busy hour: wallet cap first, then every wallet scaled evenly to the hourly cap, never above the contract bounds", () => {
  const rs: PostReceipt[] = [];
  let n = 0;
  for (let w = 1; w <= 6; w++) for (let k = 0; k < 12; k++) rs.push(receipt(++n, wallet(w), "post-16x9"));
  const out = closeRound(7n, rs, RULES, LIMITS, T(5_000), () => T(1_000));
  assert.equal(out.scaled, true); // 6 wallets × 300 cap = 1,800 > 1,000
  const total = out.credits.reduce((s, c) => s + c.amount, 0n);
  assert.ok(total <= LIMITS.hourlyCap);
  for (const c of out.credits) {
    assert.ok(c.amount <= LIMITS.walletCap);
    assert.ok(c.amount <= walletBound(c.posts, RULES, LIMITS.walletCap));
  }
});

test("the pool, when smaller than the hourly cap, is the budget", () => {
  const rs = [1, 2, 3].map((k) => receipt(k, wallet(1), "post-16x9"));
  const out = closeRound(7n, rs, RULES, LIMITS, T(30), () => T(1_000));
  assert.equal(out.scaled, true);
  assert.ok(out.credits[0].amount <= T(30));
});
