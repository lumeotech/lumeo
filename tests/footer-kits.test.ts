import assert from "node:assert/strict";
import { test } from "node:test";
import { FOOTER_KITS, footerContrast, footerCss, footerGlow } from "../src/lib/footer-kits.ts";

test("footer: every kit keeps its text at 7:1 or better, with its glow on", () => {
  assert.equal(FOOTER_KITS.length, 5);
  for (const k of FOOTER_KITS) {
    const g = footerGlow(k.colors);
    assert.ok(g > 0.1 && g <= 0.5, `${k.id} glow ${g}`);
    assert.ok(footerContrast(k.colors, g) >= 7, k.id);
    assert.ok(footerCss().includes(`[value="${k.id}"]:checked){--kit-ground:${k.colors[0]}`), k.id);
  }
});

test("footer: a kit whose own text cannot reach 7:1 gets no glow", () => {
  assert.equal(footerGlow(["#777777", "#FF0000", "#FFFFFF", "#0000FF"]), 0);
});
