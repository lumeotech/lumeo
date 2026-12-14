import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptDirections, acceptOps, keepsFigures, sentenceOf } from "../src/lib/ai-guard.ts";
import { applyOps, editables } from "../src/lib/edit.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

const f = formatById("x-banner")!;
const src = "We shipped version 2.0 and cut export time by 40% for 1,200 teams";

test("figures must be kept exactly, never invented", () => {
  assert.ok(keepsFigures(src, "Version 2.0: 40% faster exports"));
  assert.ok(keepsFigures(src, "1200 teams, 40% faster"));
  assert.equal(keepsFigures(src, "Version 3.0 is here"), false);
  assert.equal(keepsFigures(src, "50% faster exports"), false);
});

test("directions that change numbers or overflow the format are dropped", () => {
  const ds = acceptDirections(src, f, [
    { name: "News", headline: "Version 2.0 is live", support: "40% faster exports", variant: "stack", mood: "warm", why: "x" },
    { name: "Wrong", headline: "Version 2.5 is live", support: null, variant: "center", mood: "calm", why: "x" },
    { name: "Long", headline: "A".repeat(f.maxChars + 1), support: null, variant: "panel", mood: "x", why: "x" },
  ]);
  assert.deepEqual(ds.map((d) => d.name), ["News"]);
  assert.equal(sentenceOf(ds[0]), "Version 2.0 is live: 40% faster exports");
});

test("edit operations outside their bounds are rejected", () => {
  const ok = acceptOps([
    { target: "logo", action: "move", dx: 0.1, dy: 0, k: null, align: null },
    { target: "logo", action: "move", dx: 3, dy: 0, k: null, align: null },
    { target: "headline", action: "scale", dx: null, dy: null, k: 5, align: null },
    { target: "headline", action: "align", dx: null, dy: null, k: null, align: "center" },
  ]);
  assert.equal(ok.length, 2);
});

test("align snaps a layer to the safe area", () => {
  const post = formatById("post-16x9")!;
  const l = planLayouts(SAMPLE_KIT, post, parseAnnouncement("Weekend update: v2 is live"), 1).find((x) => x.variant === "stack")!;
  const out = applyOps(l, [{ target: "logo", action: "align", dx: null, dy: null, k: null, align: "right" }]);
  const r = editables(out).find((e) => e.kind === "logo")!.rect;
  assert.ok(Math.abs(r.x + r.w - (l.safe.x + l.safe.w)) < 1e-6);
});

test("logo colors: dominant clusters and a readable starting kit", async () => {
  const { dominantColors, suggestKit } = await import("../src/lib/palette-extract.ts");
  const { contrast } = await import("../src/lib/color.ts");
  const px: number[] = [];
  for (let i = 0; i < 600; i++) px.push(14, 27, 61, 255);   // navy
  for (let i = 0; i < 300; i++) px.push(61, 220, 151, 255); // mint
  for (let i = 0; i < 100; i++) px.push(0, 0, 0, 0);       // transparent, ignored
  const cs = dominantColors(new Uint8ClampedArray(px), 3);
  assert.ok(cs.length >= 2);
  const kit = suggestKit(cs);
  assert.equal(kit.length, 3);
  assert.ok(contrast(kit[2], kit[0]) >= 4.5);
});

test("logo colors: a black logo gets a light ground, a blue one keeps its blue, and nothing of Lumeo's comes along", async () => {
  const { logoKit } = await import("../src/lib/palette-extract.ts");
  const { contrast } = await import("../src/lib/color.ts");
  const black = logoKit([{ hex: "#111111", share: 1 }]);
  assert.ok(contrast("#111111", black[0]) > 10 && contrast(black[2], black[0]) >= 4.5);
  assert.equal(black[1], "#111111");
  const blue = logoKit([{ hex: "#1F6FEB", share: 1 }]);
  assert.equal(blue[1], "#1F6FEB");
  assert.equal(blue.length, 4);
  const white = logoKit([{ hex: "#FFFFFF", share: 1 }]);
  assert.ok(contrast("#FFFFFF", white[0]) > 10);
  // A dark plate with a bright mark keeps the plate's color as the ground.
  assert.equal(logoKit([{ hex: "#112233", share: 0.7 }, { hex: "#FFAA00", share: 0.3 }])[0], "#112233");
  for (const kit of [black, blue, white]) assert.ok(!kit.includes("#FF6B35") && !kit.includes("#7B3FE4"));
});

test("assistant suggestions: rewrites keep numbers and fit, colors must be kit roles", async () => {
  const { acceptSuggestions } = await import("../src/lib/ai-guard.ts");
  const base = { why: "x", ops: [], headline: null, support: null, headlineColor: null };
  const out = acceptSuggestions(src, f, [
    { ...base, title: "ok", headline: "Version 2.0, 40% faster" },
    { ...base, title: "bad number", headline: "Version 3.0 is out" },
    { ...base, title: "color", headlineColor: "accent" },
    { ...base, title: "empty" },
  ], ["ground", "accent", "text"]);
  assert.deepEqual(out.map((s) => s.title), ["ok", "color"]);
});
