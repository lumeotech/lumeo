import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { chainVisuals, labelled, type VisualFacts } from "../src/lib/chain-visuals.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import type { Layout, Rect } from "../src/lib/layout.ts";

const facts: VisualFacts = {
  token: "0x39dbed3a2bd333467115de45665cc57f813c4571", name: "Pons", symbol: "PONS", site: "ponsfamily.com", line: "Pons on Robinhood Chain",
  market: { pair: "0x1", dex: "uniswap", url: "https://dexscreener.com", liquidityUsd: 1_376_802, volume24hUsd: 508_857, trades24h: 3046, pairCreatedAt: null, checkedAt: "2026-12-12T14:20:00Z" },
};
const kit = (colors: string[], aspect = 1): Kit => ({ ...SAMPLE_KIT, logo: { src: "x.png", aspect }, colors: colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as const)[i], value })) });
const texts = (l: Layout) => l.layers.flatMap((x) => (x.type === "text" ? [x.block] : []));
const within = (r: Rect, l: Layout) => r.x >= 0 && r.y >= 0 && r.x + r.w <= l.width + 1 && r.y + r.h <= l.height + 1;

test("the set: five visuals, four without market figures, the same for the same token", () => {
  const set = chainVisuals(kit(["#F5F5F7", "#00C805", "#0C1500"]), facts);
  assert.deepEqual(set.map((v) => v.label), ["Post", "Story", "Square", "Market card", "X banner"]);
  assert.deepEqual(set, chainVisuals(kit(["#F5F5F7", "#00C805", "#0C1500"]), facts));
  assert.deepEqual(chainVisuals(kit(["#F5F5F7", "#00C805", "#0C1500"]), { ...facts, market: null }).map((v) => v.label), ["Post", "Story", "Square", "X banner"]);
  const other = chainVisuals(kit(["#F5F5F7", "#00C805", "#0C1500"]), { ...facts, token: "0x020bfc650a365f8bb26819deaabf3e21291018b4" });
  assert.notDeepEqual(set[0].layout.layers, other[0].layout.layers, "the token picks the shapes");
});

test("the market card shows the pool's figures as read, with bars to one scale", () => {
  const card = chainVisuals(kit(["#0B0A0A", "#FF6B35", "#F4F1EA"]), facts)[3].layout, said = texts(card).flatMap((b) => b.lines.map((l) => l.text)).join(" ");
  for (const s of ["$508,857", "$1,376,802", "3,046 trades in 24 hours", "DEX Screener, Dec 12, 2026"]) assert.ok(said.includes(s), s);
  const bars = card.layers.flatMap((x) => (x.type === "fill" && x.radius === 13 && x.opacity === 1 ? [x.rect.w] : []));
  assert.ok(Math.abs(bars[0] / bars[1] - 508_857 / 1_376_802) < 0.001);
});

test("words stay in the frame and the logo keeps its proportions, with long names, other scripts and wide logos", () => {
  for (const name of ["Pons", "The Extremely Long Project Name of Robinhood Chain", "富贵", "A"]) for (const aspect of [1, 5.2, 0.4]) {
    for (const { label, layout } of chainVisuals(kit(["#071A4D", "#E0765D", "#FFFFFF", "#8FB4DD"], aspect), { ...facts, name, symbol: name.slice(0, 20), line: `${name} on Robinhood Chain` })) {
      if (label !== "Square") for (const b of texts(layout)) assert.ok(within(b.box, layout), `${label}: "${b.lines[0].text}" leaves the frame`);
      assert.ok(texts(layout).length > 0);
      for (const x of layout.layers) if (x.type === "logo") assert.ok(Math.abs(x.rect.w / x.rect.h - aspect) < 1e-6, `${label}: logo stretched`);
    }
  }
});

test("words on the ground and in the label pill read at 4.5:1, whatever the accent", () => {
  for (const accent of ["#FFEE00", "#00C805", "#7A7A7A", "#3B007E", "#FF4F12"]) {
    const { layout } = chainVisuals(kit(["#FFFFFF", accent, "#111111"]), facts)[0], [label, ...rest] = texts(layout);
    assert.ok(contrast(label.color, accent) >= 4.5, accent);
    for (const b of rest) assert.ok(contrast(b.color, "#FFFFFF") >= 4.5);
  }
});

test("a downloaded example says who made it, under the unchanged visual, however long the project's name", () => {
  for (const name of ["Pons", "The Extremely Long Project Name of Robinhood Chain, Second Edition".slice(0, 60), "富贵"]) for (const { label, layout } of chainVisuals(kit(["#F5F5F7", "#00C805", "#0C1500"]), facts)) {
    const l = labelled(layout, name), said = texts(l).at(-1)!;
    assert.deepEqual(l.layers.slice(0, layout.layers.length), layout.layers);
    assert.ok(l.height > layout.height && l.width === layout.width);
    assert.match(said.lines[0].text, /^Example by Lumeo, not from /, label);
    assert.ok(within(said.box, l) && said.box.y >= layout.height, label);
  }
});
