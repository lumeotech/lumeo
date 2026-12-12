import assert from "node:assert/strict";
import { test } from "node:test";
import { planCard, type CardSpec } from "../src/lib/cards.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { ETH, TOPIC, USDG, WETH, type RawLog, type RawTx, type Trade } from "../src/lib/pnl.ts";
import { byToken, parseWrapped, sentBlocks, swapOf, swapUsdE6, tally, tokensOf, usdExact, usdShort, wrappedPath, wrappedSpec, yearPnl, type WrappedFigures } from "../src/lib/wrapped.ts";

const ME = "0x1111111111111111111111111111111111111111";
const POOL = "0x2222222222222222222222222222222222222222";
const FRIEND = "0x3333333333333333333333333333333333333333";
const TOKEN = "0x4444444444444444444444444444444444444444";
const OTHER = "0x5555555555555555555555555555555555555555";
const pad = (a: string) => `0x${a.replace(/^0x/, "").padStart(64, "0")}`;
const num = (v: bigint) => v.toString(16).padStart(64, "0");
const transfer = (token: string, from: string, to: string, v: bigint): RawLog => ({ address: token, topics: [TOPIC.transfer, pad(from), pad(to)], data: `0x${num(v)}` });
const E18 = 10n ** 18n;
let n = 0;
const tx = (logs: RawLog[], o: Partial<RawTx> = {}): RawTx => ({ hash: `0x${(++n).toString(16).padStart(64, "0")}`, block: 100 + n, index: 0, time: 1_780_000_000 + n * 3600, from: ME, value: 0n, gasWei: 0n, logs, ...o });
const trade = (o: Partial<Trade>): Trade => ({ tx: `0x${(++n).toString(16).padStart(64, "a")}`, block: 100 + n, index: 0, time: 1_780_000_000 + n * 60, wallet: ME, side: "buy", token: TOKEN, tokenRaw: E18, quote: ETH, quoteRaw: E18, gasWei: 0n, pool: null, ...o });

test("nonce search: finds every block the wallet sent from, with its count, in far fewer reads than blocks", async () => {
  const sent = new Map<number, number>([[3, 1], [4, 2], [9_999, 1], [500_000, 3], [500_001, 1], [999_998, 1]]);
  const nonceAt = (b: number) => [...sent].reduce((s, [k, v]) => s + (k <= b ? v : 0), 0);
  let reads = 0;
  const got = await sentBlocks(async (b) => { reads++; return nonceAt(b); }, 0, 1_000_000, 0, nonceAt(1_000_000), { concurrency: 3 });
  assert.deepEqual(got, [...sent].sort((a, b) => a[0] - b[0]));
  assert.ok(reads < 200, `${reads} reads`);
  // From a block already read (the browser's cache), only the blocks after it are searched.
  assert.deepEqual(await sentBlocks(async (b) => nonceAt(b), 500_000, 1_000_000, nonceAt(500_000), nonceAt(1_000_000)), [[500_001, 1], [999_998, 1]]);
  assert.deepEqual(await sentBlocks(async () => 0, 0, 1000, 0, 0), []);
  await assert.rejects(sentBlocks(async () => 9, 0, 1000, 0, 2), /out of order/);
});

test("swaps: a buy, a sell, ETH for USDG and one token for another count; transfers, wraps and liquidity do not", () => {
  const buy = swapOf(tx([transfer(USDG, ME, POOL, 250_000_000n), transfer(TOKEN, POOL, ME, 1000n * E18)]));
  assert.equal(buy?.side, "buy");
  assert.equal(buy?.quote, USDG);
  const ethBuy = swapOf(tx([transfer(TOKEN, POOL, ME, 5n * E18)], { value: E18 / 2n }));
  assert.equal(ethBuy?.quote, ETH);
  assert.equal(ethBuy?.quoteRaw, E18 / 2n);
  const sell = swapOf(tx([transfer(TOKEN, ME, POOL, 300n * E18), transfer(WETH, POOL, FRIEND, E18), transfer(WETH, FRIEND, "0x0000000000000000000000000000000000000000", E18)]));
  assert.equal(sell?.side, "sell");
  const ethForUsdg = swapOf(tx([transfer(USDG, POOL, ME, 3_100_000_000n)], { value: E18 }));
  assert.deepEqual([ethForUsdg?.token, ethForUsdg?.quote], [USDG, ETH]);
  const aForB = swapOf(tx([transfer(TOKEN, ME, POOL, 10n * E18), transfer(OTHER, POOL, ME, 7n * E18)]))!;
  assert.deepEqual(tokensOf(aForB).sort(), [OTHER, TOKEN].sort());

  assert.equal(swapOf(tx([transfer(TOKEN, ME, FRIEND, 10n * E18)])), null, "a transfer to a friend");
  assert.equal(swapOf(tx([transfer(WETH, "0x0000000000000000000000000000000000000000", ME, E18)], { value: E18 })), null, "a wrap");
  assert.equal(swapOf(tx([transfer(TOKEN, ME, POOL, 10n * E18), transfer(WETH, ME, POOL, E18)])), null, "adding liquidity");
  assert.equal(swapOf(tx([transfer(TOKEN, POOL, ME, 10n * E18), transfer(WETH, POOL, ME, E18)])), null, "removing liquidity");
  assert.equal(swapOf(tx([])), null, "an approval");
});

test("tally: counts, the most-traded token (ties to the first traded), days, first swap and months", () => {
  const day = (d: number, h = 0) => Date.UTC(2026, 4, d, h) / 1000; // May
  const swaps = [
    trade({ token: OTHER, time: day(14, 1) }), trade({ token: TOKEN, time: day(14, 9) }), trade({ token: OTHER, time: day(20) }),
    trade({ token: TOKEN, time: Date.UTC(2026, 11, 1) / 1000 }), trade({ token: USDG, quote: ETH, time: Date.UTC(2026, 3, 30, 20) / 1000 }),
  ];
  const t = tally(swaps);
  assert.equal(t.swaps, 5);
  assert.equal(t.tokens, 3);
  assert.deepEqual(t.top, { token: OTHER, count: 2 });
  assert.equal(t.days, 4);
  assert.equal(t.first, Date.UTC(2026, 3, 30, 20) / 1000);
  assert.deepEqual(t.months, [1, 3, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(tally([]).top, null);
});

test("dollars: USDG exactly, ETH at the block's price, nothing for a token-for-token swap", () => {
  assert.equal(swapUsdE6(trade({ quote: USDG, quoteRaw: 123_450_000n }), null), 123_450_000n);
  assert.equal(swapUsdE6(trade({ token: USDG, tokenRaw: 99_000_000n, quote: ETH }), null), 99_000_000n);
  assert.equal(swapUsdE6(trade({ quote: ETH, quoteRaw: E18 / 4n }), 3_200_000_000n), 800_000_000n);
  assert.equal(swapUsdE6(trade({ quote: ETH }), null), null);
  assert.equal(swapUsdE6(trade({ quote: OTHER }), 3_200_000_000n), null);
  assert.equal(usdShort(48_210_990_000n), "$48,210");
  assert.equal(usdShort(482_199_000_000n), "$482.1K");
  assert.equal(usdShort(1_249_999_000_000n), "$1.24M");
  assert.equal(usdShort(1_204_530_000n, true), "+$1,204");
  assert.equal(usdExact(1_933_400_000n), "+$1,933.40");
  assert.equal(usdExact(-5_009_999n), "-$5.00");
});

test("best token: realized PnL per token, and none when a sell has no buy before it", () => {
  const buys = [trade({ side: "buy", tokenRaw: 100n * E18, quote: USDG, quoteRaw: 100_000_000n }), trade({ side: "sell", tokenRaw: 100n * E18, quote: USDG, quoteRaw: 150_000_000n })];
  const groups = byToken([...buys, trade({ token: USDG, quote: ETH })]);
  assert.deepEqual([...groups.keys()], [TOKEN], "USDG itself has no PnL");
  assert.equal(yearPnl(groups.get(TOKEN)!)!.net, 50_000_000n);
  assert.equal(yearPnl([trade({ side: "sell", quote: USDG }), trade({ side: "buy", quote: USDG })]), null);
});

const FIG: WrappedFigures = {
  wallet: "0x8eca6af7341a56c1eb6438389091799a10a3e832", to: 136_073_643, toTime: 1_797_050_000, sent: 251, swaps: 1204, tokens: 37,
  top: { symbol: "PUNCH", count: 312 }, days: 63, first: Date.UTC(2026, 4, 14) / 1000, months: [0, 4, 21, 38, 52, 61, 77, 94, 65],
  volumeE6: 48_210_550_000n, unpriced: 0, best: { symbol: "PUNCH", usdE6: 1_204_530_000n },
};
const LIGHT: Kit = { ...SAMPLE_KIT, name: "Paper", colors: [{ role: "ground", value: "#F6F2EA" }, { role: "accent", value: "#E4572E" }, { role: "text", value: "#14110F" }] };
const passes = (spec: CardSpec, what: string) => {
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const id of ["post-16x9", "square", "story"] as const) {
    const ls = planCard(kit, formatById(id)!, spec);
    assert.ok(ls.length >= 1 && ls.every((l) => l.pass), `${what} ${kit.name} ${id}: ${ls.map((l) => l.variant + " " + l.checks.filter((c) => !c.pass).map((c) => c.detail).join(";")).join(" | ") || "no layout"}`);
  }
};

test("the card: figures, proof QR to the same year, and the six checks in every format", () => {
  const s = wrappedSpec(FIG);
  assert.equal(s.hero, "1,204");
  assert.equal(s.sub, "swaps · most traded: PUNCH, 312x");
  assert.deepEqual(s.tiles!.map((t) => `${t.label}=${t.value}`), ["Tokens traded=37", "Volume=$48,210", "Days trading=63", "Best: PUNCH=+$1,204"]);
  assert.equal(s.footer, "0x8eca…e832 · first swap May 14, 2026");
  assert.deepEqual(s.chart!.series, [4, 21, 38, 52, 61, 77, 94, 65], "starts at the first month with a swap");
  assert.equal(s.proof.qr, "https://lumeo.technology/p/wrapped?w=0x8eca6af7341a56c1eb6438389091799a10a3e832&b=136073643");
  assert.deepEqual(parseWrapped(new URLSearchParams(wrappedPath(FIG.wallet, FIG.to).split("?")[1])), { wallet: FIG.wallet, to: FIG.to });
  assert.equal(parseWrapped(new URLSearchParams("w=0x12&b=5")), null);
  assert.equal(parseWrapped(new URLSearchParams(`w=${FIG.wallet}&b=-1`)), null);
  passes(s, "wrapped");
  // What cannot be read is left off, never guessed.
  const bare = wrappedSpec({ ...FIG, swaps: 1, volumeE6: null, unpriced: 2, best: null, top: { symbol: "PUNCH", count: 1 }, months: [0, 0, 0, 0, 0, 0, 0, 0, 1] });
  assert.deepEqual(bare.tiles!.map((t) => t.label), ["Tokens traded", "Days trading"]);
  assert.equal(bare.sub, "swap · most traded: PUNCH, 1x");
  assert.equal(bare.chart, null, "one month is not a chart");
  passes(bare, "wrapped without volume and best");
});
