import assert from "node:assert/strict";
import { test } from "node:test";
import { displayFigure } from "../src/lib/agent.ts";
import { MISMATCH_CONFIDENCE, figureValue, judge, numericText, readingsOf, showValue, type OcrLine, type OcrWord, type Reading } from "../src/lib/figure-read.ts";

const FIG = "91,435,455.49";
const word = (text: string, x0: number, y0: number, w: number, h: number, confidence = 92): OcrWord => ({ text, confidence, bbox: { x0, y0, x1: x0 + w, y1: y0 + h } });
const reading = (text: string, y0: number, h: number, confidence = 92, x0 = 100): Reading => {
  const [r] = readingsOf([{ words: [word(text, x0, y0, text.length * h * 0.5, h, confidence)] }]);
  assert.ok(r, `no reading for ${text}`);
  return r;
};

test("figures are compared by value under Lumeo's own format", () => {
  assert.equal(figureValue("91,435,455.49"), "91435455.49");
  assert.equal(figureValue("91.435.455.49"), "91435455.49", "commas read as dots still match");
  assert.equal(figureValue("91,435,455.4"), "91435455.4");
  assert.equal(figureValue("1,000,000"), "1000000");
  assert.equal(figureValue("1.000.000"), "1000000");
  assert.equal(figureValue("2.50"), "2.5");
  assert.equal(figureValue("9,143,545,549"), "9143545549", "moved separators give another value");
  assert.equal(figureValue("91435,455.49"), "91435455.49", "a dropped comma does not change the value");
  assert.equal(figureValue("91435455.49"), "91435455.49");
  assert.equal(figureValue("91,435,455"), "91435455", "dropped decimals are another value");
  assert.equal(figureValue("91,435,455.491"), "91435455491", "three digits after the last separator: a thousands group");
  // Every figure displayFigure prints reads back as its own value.
  for (const exact of ["91435455.491427345059578471", "1000000", "0.5", "12.0", "7", "123456789012.09"]) {
    const v = figureValue(displayFigure(exact));
    assert.equal(v && showValue(v), displayFigure(exact), exact);
  }
});

test("lookalike letters become digits only inside numbers", () => {
  assert.equal(numericText("9l,435,455.49"), "91,435,455.49");
  assert.equal(numericText("91,435,4S5.49:"), "91,435,455.49");
  assert.equal(numericText("(91,435,455.49)"), "91,435,455.49");
  assert.equal(numericText("LUMEO"), null);
  assert.equal(numericText("so"), null, "no digit at all");
  assert.equal(numericText("0x81813c19"), null, "transaction hashes are not figures");
  assert.equal(numericText("burned"), null);
});

test("one figure split by the OCR is joined again; the proof line's hash is ignored", () => {
  const lines: OcrLine[] = [
    { words: [word("91,435,", 100, 200, 300, 90), word("455.49", 410, 200, 260, 90), word("LUMEO", 700, 200, 300, 90)] },
    { words: [word("Checked", 100, 800, 80, 14), word("lumeo.technology/p/0x8181…bd13", 190, 800, 300, 14)] },
  ];
  const rs = readingsOf(lines);
  assert.equal(rs.length, 1);
  assert.equal(rs[0].value, "91435455.49");
  assert.equal(rs[0].height, 90);
  // A wide gap keeps two numbers apart.
  const two = readingsOf([{ words: [word("12", 0, 0, 40, 40), word("345", 400, 0, 60, 40)] }]);
  assert.deepEqual(two.map((r) => r.value), ["12", "345"]);
});

test("an honest image matches; a doctored figure does not", () => {
  assert.equal(judge([reading(FIG, 200, 90)], FIG).kind, "match");
  const fake = judge([reading("97,435,455.49", 200, 90)], FIG);
  assert.equal(fake.kind, "mismatch");
  assert.equal(fake.kind === "mismatch" && showValue(fake.read.value), "97,435,455.49");
  assert.equal(judge([reading("9,143,545,549", 200, 90)], FIG).kind, "mismatch", "separators moved");
  assert.equal(judge([reading("91,435,455", 200, 90)], FIG).kind, "mismatch", "decimals dropped");
});

test("a small copy of the right figure does not clear a doctored headline", () => {
  const v = judge([reading("97,435,455.49", 200, 90), reading(FIG, 700, 18)], FIG);
  assert.equal(v.kind, "mismatch");
});

test("two passes of the same spot: any pass that reads the figure counts", () => {
  const v = judge([reading("91,435,455.40", 200, 90, 70), reading(FIG, 202, 88, 90)], FIG);
  assert.equal(v.kind, "match");
});

test("one unsure read never says 'does not match'; two passes that agree do", () => {
  const one = judge([reading("97,435,455.49", 200, 90, 40)], FIG);
  assert.equal(one.kind, "unsure");
  // The doctored example as the OCR reads it: the page pass and a line pass agree, both at low confidence.
  const two = judge([reading("97435", 200, 90, 39), reading("97435,455.49", 195, 140, 40)], FIG);
  assert.equal(two.kind, "unsure", "the split page reading is 97435 alone: not the same value");
  const agree = judge([reading("97435,455.49", 200, 90, 39), reading("97435455.49", 190, 130, 41)], FIG);
  assert.equal(agree.kind, "mismatch");
  assert.equal(agree.kind === "mismatch" && showValue(agree.read.value), "97,435,455.49");
  // The honest example: the figure read at least as often as anything else.
  assert.equal(judge([reading("91435,455.49", 200, 90, 91), reading("91435455.49", 190, 130, 73), reading("91435455.40", 192, 128, 30)], FIG).kind, "match");
  assert.equal(judge([], FIG).kind, "none");
  assert.equal(judge([reading("91,435,455.49", 200, 90, 10)], FIG).kind, "unsure", "noise only");
  assert.ok(MISMATCH_CONFIDENCE >= 80);
});
