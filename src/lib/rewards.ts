import { keccak_256 } from "@noble/hashes/sha3.js";

/**
 * Creator rewards, off-chain half (DRAFT, planned; nothing is live and no amounts are decided). This is the reference
 * for what the distributor does each hour and what anyone can recompute to check a credit against LumeoRewards:
 *
 *   1. Receipts: every verified post of the hour (paid with credits, all six brand checks passed) becomes a leaf.
 *   2. Seed: the Merkle root of the hour's leaves (OpenZeppelin-compatible, sorted pairs), published on-chain.
 *   3. Draw: each post draws a whole-token reward between its format's min and max from keccak(seed, postId, format).
 *   4. Limits: a wallet's draws are summed and capped at the wallet cap; wallets below the minimum holding are left out;
 *      if the hour's total is above min(hourly cap, pool), every wallet is scaled down evenly.
 *
 * The contract re-checks the bounds of step 4 (Σ posts × max per wallet, wallet cap, hourly cap, pool), so a wrong or
 * dishonest distributor can never credit more than the rules allow.
 */

export type Hex = `0x${string}`;
export type PostReceipt = { postId: Hex; wallet: Hex; format: string; outputHash: Hex; round: bigint };
export type FormatRule = { name: string; min: bigint; max: bigint }; // wei, as LumeoRewards.rulesTable returns
export type Limits = { hourlyCap: bigint; walletCap: bigint; minHolding: bigint };
export type Credit = { wallet: Hex; amount: bigint; posts: bigint[] };

export const TOKEN = 10n ** 18n;

const hexToBytes = (h: string) => {
  const s = h.startsWith("0x") ? h.slice(2) : h;
  if (s.length % 2 || /[^0-9a-f]/i.test(s)) throw new Error(`not hex: ${h.slice(0, 20)}`);
  return Uint8Array.from(s.match(/../g) ?? [], (b) => parseInt(b, 16));
};
const bytesToHex = (b: Uint8Array): Hex => `0x${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
/** One 32-byte ABI word: a bytes32 as is, an address or uint left-padded. */
const word = (v: Hex | bigint) => {
  const out = new Uint8Array(32);
  if (typeof v === "bigint") {
    if (v < 0n || v >= 1n << 256n) throw new Error("uint out of range");
    out.set(hexToBytes(v.toString(16).padStart(64, "0")));
  } else {
    const b = hexToBytes(v);
    if (b.length > 32) throw new Error("word too long");
    out.set(b, 32 - b.length);
  }
  return out;
};

export const keccak = (b: Uint8Array): Hex => bytesToHex(keccak_256(b));
export const keccakText = (s: string): Hex => keccak(new TextEncoder().encode(s));

/** abi.encode(bytes32, bytes32, string), as Solidity lays it out. */
function encodeDraw(seed: Hex, postId: Hex, format: string) {
  const data = new TextEncoder().encode(format);
  const padded = new Uint8Array(Math.ceil(data.length / 32) * 32);
  padded.set(data);
  return concat(word(seed), word(postId), word(96n), word(BigInt(data.length)), padded);
}

/** Leaf of one post receipt: keccak256(keccak256(abi.encode(postId, wallet, outputHash, round, keccak256(format)))). */
export function leafOf(r: PostReceipt): Hex {
  const inner = keccak(concat(word(r.postId), word(r.wallet), word(r.outputHash), word(r.round), word(keccakText(r.format))));
  return keccak(hexToBytes(inner));
}

const lt = (a: Hex, b: Hex) => BigInt(a) < BigInt(b);
const hashPair = (a: Hex, b: Hex) => (lt(a, b) ? keccak(concat(hexToBytes(a), hexToBytes(b))) : keccak(concat(hexToBytes(b), hexToBytes(a))));

/** OpenZeppelin-compatible Merkle root (sorted leaves, sorted pairs); zero for no leaves. */
export function rootOf(leaves: Hex[]): Hex {
  if (leaves.length === 0) return `0x${"00".repeat(32)}`;
  let level = [...leaves].sort((a, b) => (lt(a, b) ? -1 : lt(b, a) ? 1 : 0));
  while (level.length > 1) {
    const next: Hex[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? hashPair(level[i], level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}

/** A post's reward: a whole number of tokens between min and max, from keccak256(abi.encode(seed, postId, format)). */
export function drawReward(seed: Hex, postId: Hex, format: string, min: bigint, max: bigint): bigint {
  if (max === 0n) return 0n;
  if (min > max) throw new Error("min above max");
  const lo = min / TOKEN, hi = max / TOKEN;
  const h = BigInt(keccak(encodeDraw(seed, postId, format)));
  return (lo + (h % (hi - lo + 1n))) * TOKEN;
}

/**
 * Closes one hour: seed, draws, per-wallet cap, eligibility and even scaling. `holding(wallet)` is the wallet's $LUMEO
 * balance (read from chain by the distributor); `pool` is LumeoRewards.available(). Receipts of other rounds or of a
 * format that is off this hour are ignored. Every credit satisfies the contract's bounds.
 */
export function closeRound(round: bigint, receipts: PostReceipt[], rules: FormatRule[], limits: Limits, pool: bigint, holding: (wallet: Hex) => bigint) {
  const mine = receipts.filter((r) => r.round === round);
  const seed = rootOf(mine.map(leafOf));
  const ids = new Map(rules.map((f, i) => [f.name, i]));
  const byWallet = new Map<string, { wallet: Hex; drawn: bigint; posts: bigint[] }>();
  for (const r of mine) {
    const i = ids.get(r.format);
    if (i === undefined || rules[i].max === 0n) continue;
    const key = r.wallet.toLowerCase();
    const w = byWallet.get(key) ?? { wallet: r.wallet, drawn: 0n, posts: rules.map(() => 0n) };
    w.drawn += drawReward(seed, r.postId, r.format, rules[i].min, rules[i].max);
    w.posts[i] += 1n;
    byWallet.set(key, w);
  }
  const eligible = [...byWallet.values()].filter((w) => holding(w.wallet) >= limits.minHolding);
  const capped = eligible.map((w) => ({ ...w, amount: w.drawn > limits.walletCap ? limits.walletCap : w.drawn }));
  const total = capped.reduce((s, w) => s + w.amount, 0n);
  const budget = limits.hourlyCap < pool ? limits.hourlyCap : pool;
  const scaled = total > budget;
  const credits: Credit[] = capped
    .map((w) => ({ wallet: w.wallet, amount: scaled ? (w.amount * budget) / total : w.amount, posts: w.posts }))
    .filter((c) => c.amount > 0n);
  return { round, seed, credits, drawn: total, scaled, skipped: byWallet.size - eligible.length };
}

/** The contract's per-wallet bound, Σ posts[f] × max[f], capped by the wallet cap. For checking a credit offline. */
export function walletBound(posts: bigint[], rules: FormatRule[], walletCap: bigint) {
  const b = posts.reduce((s, n, i) => s + n * (rules[i]?.max ?? 0n), 0n);
  return b > walletCap ? walletCap : b;
}
