import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptAlt, acceptCaptions, CAPTION_MAX, figuresMatch, plainAlt, visualText } from "../src/lib/caption.ts";

const v = visualText("91,435,455.49 LUMEO burned", "Sent to the burn address, so they can never move again");

test("the figures captions may use are the ones printed on the visual", () => {
  assert.deepEqual(v.figures, ["91,435,455.49"]);
  assert.deepEqual(visualText("Version 2.0 is live", "Exports are 40% faster").figures, ["2.0", "40%"]);
});

test("a caption keeps only the visual's figures, character for character", () => {
  assert.ok(figuresMatch("91,435,455.49 LUMEO went to the burn address.", v.figures));
  assert.ok(figuresMatch("Tokens burned for good. Check it on the explorer.", v.figures), "no figure at all is fine");
  for (const bad of ["91.4M LUMEO burned.", "91,435,455 LUMEO burned.", "91435455.49 LUMEO burned.", "Over 90,000,000 burned.", "91,435,455.49 LUMEO burned, 2% of supply.", "91,435,455.49 $LUMEO burned."]) {
    assert.ok(!figuresMatch(bad, v.figures), bad);
  }
});

test("captions that break the figure rule, the length or the voice are dropped; at most three stay", () => {
  const kept = acceptCaptions(v.figures, [
    { angle: "The news", text: "91,435,455.49 LUMEO burned: sent to the burn address, so they can never move again." },
    { angle: "Rounded", text: "91.4M LUMEO burned." },
    { angle: "Hashtag", text: "91,435,455.49 LUMEO burned #crypto" },
    { angle: "Emoji", text: "91,435,455.49 LUMEO burned 🔥" },
    { angle: "Too long", text: `91,435,455.49 LUMEO burned. ${"a".repeat(CAPTION_MAX)}` },
    { angle: "Same again", text: "91,435,455.49 LUMEO burned: sent to the burn address, so they can never move again." },
    { angle: "Why", text: "Those 91,435,455.49 LUMEO can never move again." },
  ]);
  assert.deepEqual(kept.map((c) => c.angle), ["The news", "Why"]);
  assert.equal(acceptCaptions(v.figures, Array.from({ length: 6 }, (_, i) => ({ angle: `A${i}`, text: `Option ${"abcdef"[i]} of the burn.` }))).length, 3);
});

test("alt text: the model's when it keeps the figures, else a plain one from the visual's words", () => {
  const plain = plainAlt(v.headline, v.support, { brand: "Lumeo", format: "Post image", proof: true });
  assert.equal(plain, "Lumeo post image with the brand logo. Text: 91,435,455.49 LUMEO burned. Sent to the burn address, so they can never move again. A QR code and a short proof line link to the transaction on the explorer.");
  assert.deepEqual(acceptAlt("A dark post image reading 91,435,455.49 LUMEO burned.", v.figures, plain), { alt: "A dark post image reading 91,435,455.49 LUMEO burned.", written: true });
  assert.deepEqual(acceptAlt("A dark post image reading 91.4 million LUMEO burned.", v.figures, plain), { alt: plain, written: false });
  assert.equal(plainAlt("The docs are live", null), "Post image with the brand logo. Text: The docs are live.");
});
