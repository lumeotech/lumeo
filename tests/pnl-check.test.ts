import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pnlTradesFromQr } from "../src/lib/check.ts";
import type { OcrLine } from "../src/lib/figure-read.ts";
import { claimsOf, figuresOf, howFar, judgePnl, positionOf, showFigure, type ChainFigures } from "../src/lib/pnl-check.ts";
import { verifiedWords } from "../src/lib/pnl-card.ts";
import { computePnl, decodeTrade, ETH, pnlUrl, TOPIC, type RawTx, type Trade } from "../src/lib/pnl.ts";

// Two real trades on Robinhood Chain (read once, kept as a fixture): one wallet buys PUNCH with ETH, then sells part.
const TXS: RawTx[] = JSON.parse(readFileSync(new URL("./fixtures/pnl-check/punch-trades.json", import.meta.url), "utf8"), (_k, v) => (typeof v === "string" && /^\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v));
const WALLET = TXS[0].from, TOKEN = "0xe82c6fe034b92bd8f652554fbe8af9eb3938c278";
const PUNCH = { address: TOKEN, symbol: "PUNCH", decimals: 18 }, ETH_ASSET = { address: ETH, symbol: "ETH", decimals: 18 };

/** An OCR line from words laid left to right on one row: [text, confidence] pairs, `h` pixels tall at height `y`. */
function line(y: number, h: number, ...words: [string, number][]): OcrLine {
  let x = 40;
  return { words: words.map(([text, confidence]) => { const w = text.length * h * 0.55; const bbox = { x0: x, y0: y, x1: x + w, y1: y + h }; x += w + h * 0.4; return { text, confidence, bbox }; }) };
}
/** What a figure pass reads at the same spot: the digits only (it is told to read nothing else). */
const digitsAt = (l: OcrLine, i: number, text: string, confidence = 90): OcrLine => ({ words: [{ text, confidence, bbox: l.words[i].bbox }] });

function card() {
  const trades = TXS.map((t) => decodeTrade(t, TOKEN));
  const pnl = computePnl(trades);
  const words = verifiedWords({ pnl, token: PUNCH, quote: ETH_ASSET, usdE6: 4_750_000n, series: [], hashes: trades.map((t) => t.tx) });
  const f = figuresOf(pnl, ETH_ASSET, 1400, true, null, { pct: words.pct, pnl: words.pnl, usd: words.usd });
  return { pnl, words, f };
}

test("the real PUNCH trades read as the card prints them", () => {
  const { words, f } = card();
  assert.equal(words.pct, "+3.33%");
  assert.equal(words.pnl, "+0.0033");
  assert.equal(words.usd, "+$4.75");
  assert.equal(f.pct, 3.33);
  assert.equal(f.quote, "ETH");
});

test("claims: percents and amounts with a currency, never bare numbers", () => {
  const cs = claimsOf([
    line(100, 120, ["+3.33%", 92]),
    line(260, 40, ["+0.0033", 88], ["ETH", 90], ["·", 60], ["≈", 50], ["+$4.75", 85]),
    line(340, 24, ["Entry", 90], ["0.0000002167", 90], ["Exit", 90], ["0.0000002239", 88], ["Held", 90], ["3d", 80], ["4h", 80]),
    line(400, 24, ["PnL", 90], ["−12.5", 80], ["%", 80], ["$1.2K", 70], ["1,204.53", 80], ["USDG", 80]),
  ]);
  const show = cs.map((c) => `${c.kind}:${c.sign}:${c.value}:${c.unit}`);
  assert.deepEqual(show, ["pct:1:3.33:null", "amount:1:0.0033:ETH", "amount:1:4.75:USD", "pct:-1:12.5:null", "amount:0:1200:USD", "amount:0:1204.53:USD"]);
  assert.ok(cs[0].height > cs[1].height, "the headline is the tallest");
});

test("a Lumeo card: the honest screenshot matches, the edited one does not, a blurry one can't be verified", () => {
  const { f } = card();
  const hero = line(100, 120, ["+3.33%", 91]), sub = line(260, 40, ["+0.0033", 88], ["ETH", 90], ["·", 60], ["≈", 50], ["+$4.75", 85]);
  const honest = judgePnl([hero, sub, digitsAt(hero, 0, "3.33"), digitsAt(hero, 0, "3.33", 70)], f);
  assert.equal(honest.kind, "match");
  assert.deepEqual(honest.checks.map((c) => [c.figure, c.status]), [["return", "match"], ["pnl", "match"], ["usd", "match"]]);

  // One digit changed in the headline, the real QR kept: two figure passes read the new digits.
  const edited = line(100, 120, ["+8.33%", 64]);
  const fake = judgePnl([edited, sub, digitsAt(edited, 0, "8.33"), digitsAt(edited, 0, "8.33", 75)], f);
  assert.equal(fake.kind, "mismatch");
  const ret = fake.checks.find((c) => c.figure === "return")!;
  assert.equal(ret.status, "mismatch");
  assert.equal(showFigure(ret.read, "%"), "+8.33%");
  assert.equal(howFar(ret), "5 points more");

  // A single unsure reading of something else is not enough to call it wrong.
  const blurry = judgePnl([line(100, 120, ["+3.38%", 55])], f);
  assert.equal(blurry.kind, "unverified");
  assert.equal(blurry.checks[0].status, "unsure");

  // A loss sign on a gain, read surely.
  const flipped = judgePnl([line(100, 120, ["-3.33%", 93]), digitsAt(hero, 0, "3.33")], f);
  assert.equal(flipped.kind, "mismatch");
  assert.equal(howFar(flipped.checks[0]), "a loss where the chain shows a gain");

  assert.equal(judgePnl([line(300, 30, ["gm", 90])], f).kind, "unverified");
});

test("real OCR of a Lumeo card (tesseract in a browser): the honest one matches, the edited one does not", () => {
  // Captured on /check from the PUNCH card and from a copy drawn with "+83.33%", "+0.0833" and "+$118.75" and the real
  // QR. The honest hero reads "13.33%" (its + taken for a 1) and its "$4.75" reads "84.75" in the digit passes.
  const ocr = JSON.parse(readFileSync(new URL("./fixtures/pnl-check/card-ocr.json", import.meta.url), "utf8")) as { real: OcrLine[]; edited: OcrLine[] };
  const { f } = card();
  const real = judgePnl(ocr.real, f);
  assert.equal(real.kind, "match");
  assert.deepEqual(real.checks.map((c) => [c.figure, c.status]), [["return", "match"], ["pnl", "match"]]);
  const edited = judgePnl(ocr.edited, f);
  assert.equal(edited.kind, "mismatch");
  assert.deepEqual(edited.checks.map((c) => [c.figure, c.status, showFigure(c.read, c.unit)]), [["return", "mismatch", "+83.33%"], ["pnl", "mismatch", "+0.0833 ETH"], ["usd", "unsure", "+$118.75"]]);
  assert.equal(howFar(edited.checks[1]), "25.2 times the chain's");
});

const figures = (o: Partial<ChainFigures> = {}): ChainFigures => ({ quote: "ETH", pct: 9.01, pctGross: 9.02, pnl: 0.0178, pnlGross: 0.0179, usd: 25.58, cost: 0.198, complete: true, why: null, ...o });

test("another app's screenshot: close is a match, far is a mismatch only when the window holds the whole position", () => {
  // Apps count fees differently: 9.3% against the chain's 9.01% is the same trade.
  assert.equal(judgePnl([line(100, 80, ["+9.3%", 90])], figures()).kind, "match");
  // 3.33% against 9.01%: different, but not clearly (a partial sell, another method): can't verify.
  const part = judgePnl([line(100, 80, ["+3.33%", 95])], figures());
  assert.equal(part.kind, "unverified");
  assert.match(part.reason!, /differ from the chain's, but not clearly/);
  // +240% against +9.01%: clearly not what the chain shows.
  const big = judgePnl([line(100, 80, ["+240%", 95])], figures());
  assert.equal(big.kind, "mismatch");
  assert.equal(howFar(big.checks[0]), "230.99 points more");
  // The same claim when older buys are outside the window: never "doesn't match".
  const partial = judgePnl([line(100, 80, ["+240%", 95])], figures({ complete: false, why: "The wallet already held some before." }));
  assert.equal(partial.kind, "unverified");
  assert.equal(partial.reason, "The wallet already held some before.");
  // A gain where the chain shows a loss.
  const sign = judgePnl([line(100, 80, ["+45.2%", 95])], figures({ pct: -38, pctGross: -37.9, pnl: -0.07, pnlGross: -0.069, usd: -100 }));
  assert.equal(sign.kind, "mismatch");
  // Dollars: $2,500 against the chain's $25.58 is about 98 times.
  const usd = judgePnl([line(100, 80, ["+$2,500", 95])], figures());
  assert.equal(usd.kind, "mismatch");
  assert.equal(howFar(usd.checks[0]), "97.7 times the chain's");
});

test("position from a window: complete when the wallet started with none and only traded", () => {
  const bought = decodeTrade(TXS[0], TOKEN).tokenRaw, sold = decodeTrade(TXS[1], TOKEN).tokenRaw;
  const units = (raw: bigint) => `${raw} PUNCH`;
  const p = positionOf(WALLET, TOKEN, TXS, bought - sold, { window: "last 6 hours", units });
  assert.equal(p.start, 0n);
  assert.equal(p.buys, 1);
  assert.equal(p.sells, 1);
  assert.ok(p.complete);
  assert.equal(p.pnl!.bps100, card().pnl.bps100);

  const older = positionOf(WALLET, TOKEN, TXS, bought - sold + 5n, { window: "last 6 hours", units });
  assert.equal(older.complete, false);
  assert.match(older.why!, /already held 5 PUNCH before the last 6 hours/);

  // Someone else sends the wallet tokens: not a trade of its own.
  const pad = (a: string) => `0x${a.slice(2).padStart(64, "0")}`;
  const gift: RawTx = { ...TXS[0], hash: `0x${"ab".repeat(32)}`, block: TXS[1].block + 5, from: "0x9999999999999999999999999999999999999999", value: 0n, logs: [{ address: TOKEN, topics: [TOPIC.transfer, pad("0x9999999999999999999999999999999999999999"), pad(WALLET)], data: `0x${(7n).toString(16).padStart(64, "0")}` }] };
  const moved = positionOf(WALLET, TOKEN, [...TXS, gift], bought - sold + 7n, { window: "last 6 hours", units });
  assert.equal(moved.moves.length, 1);
  assert.equal(moved.complete, false);
  assert.match(moved.why!, /One move/);

  const none = positionOf(WALLET, TOKEN, [], 0n, { window: "last hour", units });
  assert.match(none.why!, /did not trade this token in the last hour/);

  const buyOnly = positionOf(WALLET, TOKEN, [TXS[0]], bought, { window: "last hour", units });
  assert.match(buyOnly.why!, /no sell in the window/);
});

test("a PnL card's QR gives its trades; other codes give nothing", () => {
  const hashes = TXS.map((t) => t.hash);
  assert.deepEqual(pnlTradesFromQr(pnlUrl(hashes)), hashes);
  assert.equal(pnlTradesFromQr(pnlUrl(hashes).replace("lumeo.technology", "lumeo.technology.evil.com")), null);
  assert.equal(pnlTradesFromQr(`${pnlUrl(hashes)}?x=1`), null);
  assert.equal(pnlTradesFromQr("https://lumeo.technology/p/pnl/abc"), null);
});

test("the card keeps its four-trade limit; /check lifts it", () => {
  const t = (side: "buy" | "sell", i: number): Trade => ({ tx: `0x${String(i).padStart(64, "0")}`, block: i, index: 0, time: i, wallet: WALLET, side, token: TOKEN, tokenRaw: 10n, quote: ETH, quoteRaw: side === "buy" ? 10n : 12n, gasWei: 0n, pool: null });
  const five = [t("buy", 1), t("buy", 2), t("buy", 3), t("sell", 4), t("sell", 5)];
  assert.throws(() => computePnl(five), /At most 4/);
  assert.equal(computePnl(five, Infinity).sold, 20n);
});
