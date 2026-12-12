import { exactUnits } from "./agent.ts";
import { SITE } from "./proof.ts";

/**
 * The verified PnL card (update 31): what a wallet made or lost on a token, worked out from its own trades on Robinhood
 * Chain. The trades are transactions; each one's effect on the wallet is read from the transaction itself (its
 * Transfer logs, the ETH it sent, the ETH a router unwrapped for it, or the swap a V4 pool reported), so no index of
 * the wallet's history is needed and anyone can read the same transactions again from the card's QR.
 *
 * All amounts are integers in the token's smallest unit (BigInt), so no figure is ever rounded in the maths; figures
 * are cut toward zero only when printed ("never more than what happened"). This module is pure and tested.
 */

export const WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73";
/** Global Dollar (USDG), the dollar stablecoin of Robinhood Chain's main pools. */
export const USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168";
export const ETH = "eth";
/** Uniswap V4 PoolManager on Robinhood Chain. */
export const POOL_MANAGER = "0x8366a39cc670b4001a1121b8f6a443a643e40951";
/** WETH/USDG pools (V3); the deepest one at the sell's block prices ETH in dollars. */
export const ETH_USD_POOLS = [
  "0x52e65b17fb6e5ba00ed806f37afcd2daa50271ca", "0x7615926023bb149f36095645c2a81dc367d39750", "0x16679e2ac1a798865ecf1c1639e67693ddb1c220",
  "0xfae65eaa11943f45e83d5b45dc7a7c801c51bfb0", "0x69bfaf19c9f377bb306a89aed9f6b07e2c1a8d9a", "0x8132252bd65e7c03f7b57739e1db1c58d6ee792f",
];

export const TOPIC = {
  transfer: "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
  deposit: "0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c",
  withdrawal: "0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65",
  swapV2: "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822",
  swapV3: "0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67",
  swapV4: "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f",
} as const;

/** At most this many trades on one card: their hashes must fit the proof QR. */
export const MAX_TRADES = 4;

export type RawLog = { address: string; topics: string[]; data: string };
/** A mined transaction as the reader hands it over: sender, value, gas paid, time and logs. */
export type RawTx = { hash: string; block: number; index: number; time: number; from: string; value: bigint; gasWei: bigint; logs: RawLog[] };
/** The pool a trade went through, for the price line: a V2 pair, a V3 pool, or a V4 pool id in the PoolManager. */
export type PoolRef = { kind: "v2" | "v3"; address: string } | { kind: "v4"; id: string; tokenIsCurrency1: boolean };
export type Trade = { tx: string; block: number; index: number; time: number; wallet: string; side: "buy" | "sell"; token: string; tokenRaw: bigint; quote: string; quoteRaw: bigint; gasWei: bigint; pool: PoolRef | null };
export type Asset = { address: string; symbol: string; decimals: number };

const low = (s: string) => s.toLowerCase();
const addrOfTopic = (t: string) => `0x${t.slice(-40)}`.toLowerCase();
const word = (data: string, i: number) => data.slice(2 + i * 64, 2 + (i + 1) * 64);
const int256 = (h: string) => { const v = BigInt(`0x${h}`); return v >= 1n << 255n ? v - (1n << 256n) : v; };
const abs = (v: bigint) => (v < 0n ? -v : v);
/** WETH counts as ETH: a trade paid in either is a trade in ETH. */
export const quoteKey = (a: string) => (low(a) === WETH || a === ETH ? ETH : low(a));

export class PnlError extends Error {}

/** Every ERC-20 Transfer in the logs, as signed changes of the wallet's balances. */
export function walletDeltas(logs: RawLog[], wallet: string): Map<string, bigint> {
  const out = new Map<string, bigint>();
  const me = low(wallet);
  for (const l of logs) {
    if (low(l.topics[0] ?? "") !== TOPIC.transfer || l.topics.length !== 3 || !/^0x[0-9a-fA-F]{64}$/.test(l.data)) continue;
    const from = addrOfTopic(l.topics[1]), to = addrOfTopic(l.topics[2]), v = BigInt(l.data), t = low(l.address);
    if (from === me) out.set(t, (out.get(t) ?? 0n) - v);
    if (to === me) out.set(t, (out.get(t) ?? 0n) + v);
  }
  for (const [k, v] of out) if (v === 0n) out.delete(k);
  return out;
}

/** The token a set of trades is about: the one whose balance moved in every one of them. */
export function inferToken(txs: RawTx[]): string {
  const sets = txs.map((t) => new Set([...walletDeltas(t.logs, t.from).keys()]));
  const common = [...(sets[0] ?? [])].filter((a) => sets.every((s) => s.has(a)));
  const notQuote = common.filter((a) => a !== WETH && a !== USDG);
  if (notQuote.length === 1) return notQuote[0];
  if (common.length === 1) return common[0];
  if (!common.length) throw new PnlError("These transactions do not trade one token in common. Paste the buy and the sell of one token, from one wallet.");
  throw new PnlError("These transactions move several tokens; Lumeo cannot tell which one the trade is about.");
}

/** ETH that moved in a transaction without a Transfer log: sent as value, wrapped or unwrapped by WETH, or settled by a V4 pool. */
function nativeLeg(t: RawTx, side: "buy" | "sell", tokenRaw: bigint): bigint | null {
  if (side === "buy" && t.value > 0n) return t.value;
  const weth = t.logs.filter((l) => low(l.address) === WETH);
  // A WETH contract may announce one wrap or unwrap twice (Deposit/Withdrawal and a Transfer from/to the zero address;
  // Robinhood Chain's WETH sends only the Transfer), so the larger sum counts, never both.
  const sum = (ls: RawLog[]) => ls.reduce((s, l) => s + (l.data.length >= 66 ? BigInt(`0x${word(l.data, 0)}`) : 0n), 0n);
  if (side === "sell") {
    const withdrawals = sum(weth.filter((l) => low(l.topics[0]) === TOPIC.withdrawal));
    const burns = sum(weth.filter((l) => low(l.topics[0]) === TOPIC.transfer && l.topics.length === 3 && /^0x0{64}$/.test(l.topics[2])));
    const out = withdrawals > burns ? withdrawals : burns;
    if (out > 0n) return out;
  } else {
    // WETH made inside the trade (wrapped for it): the Deposit event, or a Transfer from the zero address.
    const deposits = sum(weth.filter((l) => low(l.topics[0]) === TOPIC.deposit));
    const mints = sum(weth.filter((l) => low(l.topics[0]) === TOPIC.transfer && l.topics.length === 3 && /^0x0{64}$/.test(l.topics[1])));
    const made = deposits > mints ? deposits : mints;
    if (made > 0n) return made;
  }
  // A V4 pool that pairs the token with native ETH: ETH is currency0 (address zero sorts first), amounts are the swapper's.
  const v4 = t.logs.filter((l) => low(l.address) === POOL_MANAGER && low(l.topics[0]) === TOPIC.swapV4);
  if (v4.length === 1) {
    const a0 = int256(word(v4[0].data, 0)), a1 = int256(word(v4[0].data, 1));
    const ethLeg = side === "buy" ? (a0 < 0n ? -a0 : null) : a0 > 0n ? a0 : null;
    if (ethLeg && abs(a1) > 0n && tokenRaw > 0n) return ethLeg;
  }
  return null;
}

function poolOf(t: RawTx, token: string, quote: string): PoolRef | null {
  const touched = new Set<string>();
  for (const l of t.logs) {
    if (low(l.address) !== token || low(l.topics[0] ?? "") !== TOPIC.transfer || l.topics.length !== 3) continue;
    touched.add(addrOfTopic(l.topics[1])).add(addrOfTopic(l.topics[2]));
  }
  for (const l of t.logs) {
    const k = low(l.topics[0] ?? "");
    if ((k === TOPIC.swapV2 || k === TOPIC.swapV3) && touched.has(low(l.address))) return { kind: k === TOPIC.swapV2 ? "v2" : "v3", address: low(l.address) };
  }
  const v4 = t.logs.find((l) => low(l.address) === POOL_MANAGER && low(l.topics[0] ?? "") === TOPIC.swapV4);
  if (v4) return { kind: "v4", id: low(v4.topics[1]), tokenIsCurrency1: quote === ETH || BigInt(token) > BigInt(quote) };
  return null;
}

/** One transaction as a trade of `token` by its sender: what came in, what went out, and the gas. */
export function decodeTrade(t: RawTx, token: string): Trade {
  token = low(token);
  const wallet = low(t.from);
  const deltas = walletDeltas(t.logs, wallet);
  const d = deltas.get(token) ?? 0n;
  if (d === 0n) throw new PnlError(`Transaction ${t.hash.slice(0, 10)}… does not move this token in or out of its sender's wallet.`);
  const side = d > 0n ? "buy" : "sell";
  const tokenRaw = abs(d);
  const other = [...deltas].filter(([a, v]) => a !== token && (side === "buy" ? v < 0n : v > 0n));
  let quote: string, quoteRaw: bigint;
  if (other.length > 1) throw new PnlError(`Transaction ${t.hash.slice(0, 10)}… pays with more than one token; Lumeo reads single trades.`);
  if (other.length === 1) {
    [quote, quoteRaw] = [quoteKey(other[0][0]), abs(other[0][1])];
  } else {
    const eth = nativeLeg(t, side, tokenRaw);
    if (eth === null) throw new PnlError(`Lumeo could not find what transaction ${t.hash.slice(0, 10)}… ${side === "buy" ? "paid" : "received"} for the token.`);
    [quote, quoteRaw] = [ETH, eth];
  }
  return { tx: low(t.hash), block: t.block, index: t.index, time: t.time, wallet, side, token, tokenRaw, quote, quoteRaw, gasWei: t.gasWei, pool: poolOf(t, token, quote) };
}

export type Pnl = {
  wallet: string; token: string; quote: string;
  bought: bigint; sold: bigint; held: bigint;
  /** Quote paid for all buys, the part of it that the sold tokens cost (average cost), and what the sells brought. */
  cost: bigint; costOfSold: bigint; proceeds: bigint;
  /** Realized PnL in the quote: proceeds minus the cost of what was sold, then gas when the quote is ETH. */
  gross: bigint; gasWei: bigint; net: bigint; gasInQuote: boolean;
  /** Return on the cost of what was sold, in hundredths of a percent, cut toward zero. */
  bps100: bigint;
  opened: number; closed: number; trades: Trade[];
};

/**
 * Realized PnL of a set of trades, at average cost: each sell takes the average cost of the position it sells from,
 * so a partial sell realizes only its part. A sell before any buy (or selling more than was bought) is refused:
 * Lumeo cannot know what those tokens cost.
 */
export function computePnl(trades: Trade[], max = MAX_TRADES): Pnl {
  if (trades.length < 2) throw new PnlError("Paste at least one buy and one sell.");
  // /check reads every trade in a window and passes Infinity; a card stays at MAX_TRADES (they must fit its QR).
  if (trades.length > max) throw new PnlError(`At most ${max} trades fit on one card.`);
  if (new Set(trades.map((t) => t.tx)).size !== trades.length) throw new PnlError("The same transaction is in the list twice.");
  const [first] = trades;
  if (trades.some((t) => t.wallet !== first.wallet)) throw new PnlError("These trades come from different wallets. A PnL card is one wallet's own trades.");
  if (trades.some((t) => t.token !== first.token)) throw new PnlError("These trades are in different tokens.");
  if (trades.some((t) => t.quote !== first.quote)) throw new PnlError("These trades are paid in different tokens, so their PnL cannot be added up.");
  const ordered = [...trades].sort((a, b) => a.block - b.block || a.index - b.index);
  if (!ordered.some((t) => t.side === "buy")) throw new PnlError("There is no buy among these trades: a sell alone has no cost to compare with.");
  if (!ordered.some((t) => t.side === "sell")) throw new PnlError("There is no sell among these trades: PnL is realized when tokens are sold.");
  let pos = 0n, posCost = 0n, bought = 0n, sold = 0n, cost = 0n, costOfSold = 0n, proceeds = 0n, gasWei = 0n;
  for (const t of ordered) {
    gasWei += t.gasWei;
    if (t.side === "buy") { pos += t.tokenRaw; posCost += t.quoteRaw; bought += t.tokenRaw; cost += t.quoteRaw; continue; }
    if (t.tokenRaw > pos) throw new PnlError(`The sell in ${t.tx.slice(0, 10)}… sells more than the buys before it bought. Add the missing buy.`);
    const c = (posCost * t.tokenRaw) / pos;
    posCost -= c; pos -= t.tokenRaw; costOfSold += c; sold += t.tokenRaw; proceeds += t.quoteRaw;
  }
  const gross = proceeds - costOfSold;
  const gasInQuote = first.quote === ETH;
  const net = gasInQuote ? gross - gasWei : gross;
  const bps100 = costOfSold > 0n ? (net * 10_000n) / costOfSold : 0n;
  return {
    wallet: first.wallet, token: first.token, quote: first.quote, bought, sold, held: pos, cost, costOfSold, proceeds, gross, gasWei, net, gasInQuote, bps100,
    opened: ordered.find((t) => t.side === "buy")!.time, closed: [...ordered].reverse().find((t) => t.side === "sell")!.time, trades: ordered,
  };
}

// ---- printing ----------------------------------------------------------------------------------------------------

const group = (w: string) => w.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** A signed amount cut toward zero to `places` decimals: "+1,204.53", "-0.0412". */
export function signedUnits(raw: bigint, decimals: number, places = 2, sign = true): string {
  const neg = raw < 0n;
  const [w, f = ""] = exactUnits(abs(raw), decimals).split(".");
  let frac = f.slice(0, places).replace(/0+$/, "");
  // Small amounts keep their first few significant digits instead of printing as 0.
  if (w === "0" && !frac && f) { const lead = f.match(/^0*/)![0].length; frac = f.slice(0, Math.min(lead + 3, f.length)).replace(/0+$/, ""); }
  const body = frac ? `${group(w)}.${frac}` : group(w);
  return `${neg ? "-" : sign && raw > 0n ? "+" : ""}${body}`;
}

/** The return as a signed percent with two decimals, cut toward zero: "+31.25%". */
export function pctText(bps100: bigint): string {
  const neg = bps100 < 0n, a = abs(bps100);
  return `${neg ? "-" : bps100 > 0n ? "+" : ""}${group(String(a / 100n))}.${String(a % 100n).padStart(2, "0")}%`;
}

/**
 * A price (quote per token) from raw amounts, as text with four significant digits, cut: "0.00004213", "1,820.5".
 * Prices are shown for the record; the card's headline figures are the PnL and the return.
 */
export function priceText(quoteRaw: bigint, quoteDecimals: number, tokenRaw: bigint, tokenDecimals: number): string {
  if (tokenRaw === 0n) return "0";
  const SCALE = 30;
  // price × 10^SCALE = quoteRaw × 10^(tokenDecimals + SCALE - quoteDecimals) / tokenRaw
  const e = tokenDecimals + SCALE - quoteDecimals;
  const scaled = e >= 0 ? (quoteRaw * 10n ** BigInt(e)) / tokenRaw : quoteRaw / (tokenRaw * 10n ** BigInt(-e));
  const s = exactUnits(scaled, SCALE);
  const [w, f = ""] = s.split(".");
  if (w !== "0") { const keep = Math.max(0, 4 - w.length); return `${group(w)}${keep && f.slice(0, keep).replace(/0+$/, "") ? `.${f.slice(0, keep).replace(/0+$/, "")}` : ""}`; }
  const lead = f.match(/^0*/)![0].length;
  return `0.${f.slice(0, lead + 4).replace(/0+$/, "") || "0"}`;
}

/** "3d 4h", "5h 12m", "42m", "under a minute". */
export function heldText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return h ? `${d}d ${h}h` : `${d}d`;
  if (h) return m ? `${h}h ${m}m` : `${h}h`;
  return m ? `${m}m` : "under a minute";
}

export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

// ---- proof link -------------------------------------------------------------------------------------------------

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** The trades' hashes packed into one short code (base64url of their bytes), so the proof link fits a QR. */
export function encodeTrades(hashes: string[]): string {
  const hex = hashes.map((h) => h.toLowerCase().replace(/^0x/, "")).join("");
  const bytes = hex.match(/../g)!.map((b) => parseInt(b, 16));
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2;
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

export function decodeTrades(code: string): string[] | null {
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
  const bytes: number[] = [];
  for (let i = 0; i < code.length; i += 4) {
    const part = code.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) n = (n << 6) | (k < part.length ? B64.indexOf(part[k]) : 0);
    const take = part.length === 4 ? 3 : part.length === 3 ? 2 : part.length === 2 ? 1 : 0;
    for (let k = 0; k < take; k++) bytes.push((n >> (16 - 8 * k)) & 255);
  }
  if (bytes.length === 0 || bytes.length % 32 !== 0 || bytes.length / 32 > MAX_TRADES || bytes.length / 32 < 2) return null;
  const hex = bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.match(/.{64}/g)!.map((h) => `0x${h}`);
}

export const pnlPath = (hashes: string[]) => `/p/pnl/${encodeTrades(hashes)}`;
export const pnlUrl = (hashes: string[]) => `${SITE}${pnlPath(hashes)}`;
export const pnlProofLine = (hashes: string[]) => `Checked on Robinhood Chain: lumeo.technology/p/pnl/${encodeTrades(hashes).slice(0, 6)}…`;
export const NOT_CHECKED = "Not checked onchain: typed by its maker";
export const NOT_ADVICE = "Not financial advice";
