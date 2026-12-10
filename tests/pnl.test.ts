import assert from "node:assert/strict";
import { test } from "node:test";
import { computePnl, decodeTrade, decodeTrades, encodeTrades, ETH, heldText, inferToken, pctText, PnlError, POOL_MANAGER, priceText, signedUnits, TOPIC, USDG, WETH, type RawLog, type RawTx, type Trade } from "../src/lib/pnl.ts";

const ME = "0x1111111111111111111111111111111111111111";
const POOL = "0x2222222222222222222222222222222222222222";
const ROUTER = "0x3333333333333333333333333333333333333333";
const TOKEN = "0x4444444444444444444444444444444444444444";
const ZERO = "0x0000000000000000000000000000000000000000";
const pad = (a: string) => `0x${a.replace(/^0x/, "").padStart(64, "0")}`;
const num = (v: bigint) => { const n = v < 0n ? (1n << 256n) + v : v; return n.toString(16).padStart(64, "0"); };
const transfer = (token: string, from: string, to: string, v: bigint): RawLog => ({ address: token, topics: [TOPIC.transfer, pad(from), pad(to)], data: `0x${num(v)}` });
const E18 = 10n ** 18n;
let n = 0;
const tx = (logs: RawLog[], o: Partial<RawTx> = {}): RawTx => ({ hash: `0x${(++n).toString(16).padStart(64, "0")}`, block: 100 + n, index: 0, time: 1_700_000_000 + n * 3600, from: ME, value: 0n, gasWei: 0n, logs, ...o });
const trade = (side: "buy" | "sell", tokenRaw: bigint, quoteRaw: bigint, o: Partial<Trade> = {}): Trade =>
  ({ tx: `0x${(++n).toString(16).padStart(64, "a")}`, block: 100 + n, index: 0, time: 1_700_000_000 + n * 60, wallet: ME, side, token: TOKEN, tokenRaw, quote: ETH, quoteRaw, gasWei: 0n, pool: null, ...o });

test("decoding: a buy paid in USDG, a buy paid with ETH value, a sell unwrapped to ETH, a V4 sell to native ETH", () => {
  const usdgBuy = decodeTrade(tx([transfer(USDG, ME, POOL, 250_000_000n), transfer(TOKEN, POOL, ME, 1000n * E18), { address: POOL, topics: [TOPIC.swapV3, pad(ROUTER), pad(ME)], data: "0x" }]), TOKEN);
  assert.equal(usdgBuy.side, "buy");
  assert.equal(usdgBuy.quote, USDG);
  assert.equal(usdgBuy.quoteRaw, 250_000_000n);
  assert.deepEqual(usdgBuy.pool, { kind: "v3", address: POOL });

  const ethBuy = decodeTrade(tx([transfer(WETH, ZERO, ROUTER, E18 / 2n), transfer(WETH, ROUTER, POOL, E18 / 2n), transfer(TOKEN, POOL, ME, 500n * E18)], { value: E18 / 2n }), TOKEN);
  assert.equal(ethBuy.quote, ETH);
  assert.equal(ethBuy.quoteRaw, E18 / 2n, "the ETH sent, not the WETH wrapped and sent on as well");

  const wethSell = decodeTrade(tx([transfer(TOKEN, ME, POOL, 300n * E18), transfer(WETH, POOL, ROUTER, 4n * E18 / 10n), { address: WETH, topics: [TOPIC.withdrawal, pad(ROUTER)], data: `0x${num(4n * E18 / 10n)}` }]), TOKEN);
  assert.equal(wethSell.side, "sell");
  assert.equal(wethSell.quote, ETH);
  assert.equal(wethSell.quoteRaw, 4n * E18 / 10n);

  // Robinhood Chain's WETH reports an unwrap as a Transfer to the zero address, without a Withdrawal event.
  const burnSell = decodeTrade(tx([transfer(WETH, POOL, ROUTER, 3557463899830702n), transfer(TOKEN, ME, POOL, 7n * E18), transfer(WETH, ROUTER, ZERO, 3557463899830702n)]), TOKEN);
  assert.equal(burnSell.quoteRaw, 3557463899830702n);

  // Like a real V4 trade on Robinhood Chain: the token goes to the PoolManager and the ETH comes back without a log.
  const v4 = decodeTrade(tx([{ address: POOL_MANAGER, topics: [TOPIC.swapV4, pad("ab".repeat(32)), pad(ROUTER)], data: `0x${num(168462409733203436n)}${num(-5825378126242668998639936n)}${"0".repeat(64 * 4)}` }, transfer(TOKEN, ME, POOL_MANAGER, 5825378126242668998639936n)]), TOKEN);
  assert.equal(v4.side, "sell");
  assert.equal(v4.quoteRaw, 168462409733203436n);
  assert.deepEqual(v4.pool, { kind: "v4", id: `0x${"ab".repeat(32)}`, tokenIsCurrency1: true });

  assert.throws(() => decodeTrade(tx([transfer(TOKEN, POOL, ME, 5n)]), TOKEN), PnlError, "a buy with nothing paid is not read as free");
  assert.throws(() => decodeTrade(tx([transfer(USDG, ME, POOL, 1n)]), TOKEN), /does not move this token/);
  assert.equal(inferToken([tx([transfer(WETH, ME, POOL, 1n), transfer(TOKEN, POOL, ME, 9n)]), tx([transfer(TOKEN, ME, POOL, 9n), transfer(WETH, POOL, ME, 2n)])]), TOKEN);
});

test("PnL: a win with fees in ETH, its return and its prices", () => {
  const p = computePnl([trade("buy", 1000n * E18, E18, { gasWei: 10n ** 15n }), trade("sell", 1000n * E18, 3n * E18 / 2n, { gasWei: 10n ** 15n })]);
  assert.equal(p.gross, E18 / 2n);
  assert.equal(p.gasWei, 2n * 10n ** 15n);
  assert.equal(p.net, E18 / 2n - 2n * 10n ** 15n, "gas comes off the PnL when the trades are in ETH");
  assert.equal(pctText(p.bps100), "+49.80%");
  assert.equal(signedUnits(p.net, 18, 4), "+0.498");
  assert.equal(priceText(p.cost, 18, p.bought, 18), "0.001");
  assert.equal(heldText(p.closed - p.opened), "1m");
});

test("PnL: a loss, cut toward zero so it never reads smaller than it was", () => {
  const p = computePnl([trade("buy", 3n * E18, 1_000_000_000n, { quote: USDG }), trade("sell", 3n * E18, 666_666_666n, { quote: USDG, gasWei: 10n ** 15n })]);
  assert.equal(p.net, -333_333_334n, "gas is not taken from a USDG PnL: it is paid in ETH and shown apart");
  assert.equal(p.gasInQuote, false);
  assert.equal(signedUnits(p.net, 6), "-333.33");
  assert.equal(pctText(p.bps100), "-33.33%");
});

test("PnL: partial sells realize their share of the average cost; the rest is still held", () => {
  const p = computePnl([
    trade("buy", 100n, 1000n), trade("buy", 100n, 3000n), // average cost 20 a token
    trade("sell", 50n, 1500n), // cost 1000, +500
    trade("sell", 50n, 500n), // cost 1000, -500
  ]);
  assert.equal(p.costOfSold, 2000n);
  assert.equal(p.proceeds, 2000n);
  assert.equal(p.net, 0n);
  assert.equal(p.held, 100n);
  assert.equal(pctText(p.bps100), "0.00%");
});

test("PnL: decimals of both sides are kept exactly", () => {
  // 6-decimal quote, 9-decimal token: bought 2.5 tokens for 10 USDG, sold them for 12.345678 USDG.
  const p = computePnl([trade("buy", 2_500_000_000n, 10_000_000n, { quote: USDG }), trade("sell", 2_500_000_000n, 12_345_678n, { quote: USDG })]);
  assert.equal(signedUnits(p.net, 6), "+2.34");
  assert.equal(pctText(p.bps100), "+23.45%");
  assert.equal(priceText(p.cost, 6, p.bought, 9), "4");
  assert.equal(priceText(p.proceeds, 6, p.sold, 9), "4.938");
  assert.equal(priceText(1n, 18, 1_000_000n * E18, 18), "0.000000000000000000000001");
});

test("PnL: a sell with no buy, or selling more than was bought, is refused", () => {
  assert.throws(() => computePnl([trade("sell", 5n, 9n), trade("sell", 5n, 9n)]), /no buy/);
  assert.throws(() => computePnl([trade("sell", 5n, 9n), trade("buy", 5n, 9n)]), /sells more than the buys before it/);
  assert.throws(() => computePnl([trade("buy", 5n, 9n), trade("sell", 6n, 9n)]), /sells more than/);
  assert.throws(() => computePnl([trade("buy", 5n, 9n), trade("sell", 5n, 9n, { wallet: POOL })]), /different wallets/);
  assert.throws(() => computePnl([trade("buy", 5n, 9n), trade("sell", 5n, 9n, { quote: USDG })]), /paid in different tokens/);
  assert.throws(() => computePnl([trade("buy", 5n, 9n)]), /at least one buy and one sell/);
});

test("the proof link packs up to four trades into a QR-sized code", () => {
  const hashes = [1, 2, 3, 4].map((i) => `0x${String(i).repeat(64)}`);
  for (const k of [2, 3, 4]) assert.deepEqual(decodeTrades(encodeTrades(hashes.slice(0, k))), hashes.slice(0, k));
  assert.equal(encodeTrades(hashes).length, 171);
  assert.equal(decodeTrades("abc"), null);
  assert.equal(decodeTrades(encodeTrades(hashes.slice(0, 1))), null, "one trade is not a PnL");
});
