import assert from "node:assert/strict";
import { test } from "node:test";
import { briefFor, displayFigure, draftFor, exactUnits, figuresOk, kindOf, mergeQueue, type ChainEvent } from "../src/lib/agent.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

const DEAD = "0x000000000000000000000000000000000000dEaD";
const ZERO = "0x0000000000000000000000000000000000000000";
const WALLET = "0x57AB602Dd3221ad5913d0b0CfcBBBEA51Cdbe6D7";
const token = { address: "0x5be717bedbd31be918e7ba830da24b851055454d", name: "Lumeo", symbol: "LUMEO", decimals: 18 };
// The real burn: tx 0x8181…bd13 on Robinhood Chain, 91435455491427345059578471 base units.
const burn: ChainEvent = { id: "0x8181:0", kind: "burn", token, tx: "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13", block: 132269773, logIndex: 0, from: WALLET, to: DEAD, raw: "91435455491427345059578471", exact: exactUnits("91435455491427345059578471", 18) };

test("amounts are exact: every decimal kept, nothing rounded", () => {
  assert.equal(burn.exact, "91435455.491427345059578471");
  assert.equal(exactUnits("1000000000000000000", 18), "1");
  assert.equal(exactUnits("5", 18), "0.000000000000000005");
  assert.equal(exactUnits("1230", 0), "1230");
});

test("the visual's figure is cut, never rounded up, with separators", () => {
  assert.equal(displayFigure(burn.exact), "91,435,455.49");
  assert.equal(displayFigure("0.999"), "0.99");
  assert.equal(displayFigure("1000000"), "1,000,000");
  assert.equal(displayFigure("12.30"), "12.3");
});

test("burns go to the zero or dead address; mints come from zero; anything else is not drafted", () => {
  assert.equal(kindOf(WALLET, DEAD), "burn");
  assert.equal(kindOf(WALLET, ZERO), "burn");
  assert.equal(kindOf(ZERO, WALLET), "mint");
  assert.equal(kindOf(WALLET, WALLET), null);
  assert.equal(kindOf(ZERO, DEAD), null);
});

test("the burn becomes the owner's own figure, in a sentence the studio parses, and passes the guard", () => {
  const { figure, text } = briefFor(burn);
  assert.equal(figure, "91,435,455.49");
  const p = parseAnnouncement(text);
  assert.equal(p.headline, "91,435,455.49 LUMEO burned");
  assert.deepEqual(p.figures, ["91,435,455.49"]);
  const d = draftFor(burn)!;
  assert.equal(d.status, "waiting");
  assert.equal(d.text, text);
});

test("the figure guard refuses a draft with any number that is not the event's", () => {
  assert.equal(figuresOk("91,435,455.49 LUMEO burned: 10% of supply", "91,435,455.49"), false);
  assert.equal(figuresOk("Tokens burned today", "91,435,455.49"), false);
  assert.equal(figuresOk("91,435,455.49 LUMEO burned", "91,435,455.49"), true);
});

test("symbols are cleaned before they reach a headline", () => {
  assert.match(briefFor({ ...burn, token: { ...token, symbol: "<b>$X!</b>" } }).text, /^91,435,455\.49 bXb burned/);
  assert.match(briefFor({ ...burn, token: { ...token, symbol: "" } }).text, /^91,435,455\.49 tokens burned/);
});

test("the queue keeps each event once, newest first", () => {
  const a = draftFor(burn)!;
  const b = draftFor({ ...burn, id: "x:1", block: burn.block + 5 })!;
  const q = mergeQueue(mergeQueue([], [a]), [a, b]);
  assert.deepEqual(q.map((d) => d.id), ["x:1", "0x8181:0"]);
});
