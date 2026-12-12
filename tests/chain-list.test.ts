import assert from "node:assert/strict";
import { test } from "node:test";
import type { ListItem } from "../src/lib/chain-hub.ts";
import { ALL, choose, familyOf, PAGE, readQuery, writeQuery, type Query } from "../src/lib/chain-list.ts";

const NOW = Date.parse("2026-12-13T00:00:00Z"), DAY = 86_400_000;
const item = (symbol: string, o: Partial<ListItem> & { liq?: number; vol?: number; days?: number } = {}): ListItem => ({
  token: "0x" + symbol.toLowerCase().padEnd(40, "0"), name: symbol, symbol, claimed: false, hasLogo: true, colors: ["#FFFFFF", "#00C805", "#111111", ""], face: "display", x: null, listedAt: new Date(NOW - (o.days ?? 30) * DAY).toISOString(),
  market: { pair: "", dex: "", url: "", liquidityUsd: o.liq ?? 10_000, volume24hUsd: o.vol ?? 1, trades24h: 20, pairCreatedAt: NOW - (o.days ?? 30) * DAY, checkedAt: "" }, ...o,
});
const names = (v: Partial<Query>, all: ListItem[]) => choose(all, { ...ALL, ...v }, NOW).map((p) => p.symbol);

test("a view survives its address, and an address anyone typed is checked", () => {
  const v: Query = { view: "table", q: "pons & co", kit: true, x: true, fresh: true, claimed: true, liquidity: 50_000, color: "green", sort: "new", show: PAGE * 3 };
  assert.deepEqual(readQuery(writeQuery(v)), v);
  assert.equal(writeQuery(ALL), "", "the default view has a clean address");
  assert.deepEqual(readQuery("?view=x&min=7&color=beige&sort=price&show=abc&kit=yes"), ALL);
  assert.equal(readQuery("?show=999999").show, 600);
  assert.equal(readQuery("?show=-5").show, PAGE);
});

test("filters combine, and search reads the name, ticker, X handle and contract", () => {
  const all = [item("AAA", { x: "aaa_x", liq: 90_000, vol: 5 }), item("BBB", { x: "bbb", liq: 60_000, vol: 9, days: 2 }), item("CCC", { hasLogo: false, colors: [], vol: 7 }), item("DDD", { x: "ddd", market: null })];
  assert.deepEqual(names({}, all), ["BBB", "CCC", "AAA", "DDD"], "most traded first, no figures last");
  assert.deepEqual(names({ x: true, liquidity: 50_000 }, all), ["BBB", "AAA"]);
  assert.deepEqual(names({ x: true, liquidity: 50_000, fresh: true }, all), ["BBB"]);
  assert.deepEqual(names({ kit: true, sort: "liquidity" }, all), ["AAA", "BBB", "DDD"]);
  assert.deepEqual(names({ color: "green", claimed: true }, all), []);
  assert.deepEqual(names({ sort: "new" }, all)[0], "BBB");
  for (const q of ["$aaa", "@AAA_x", "0xaaa"]) assert.deepEqual(names({ q }, all), ["AAA"], q);
});

test("a brand's color family is its accent's; a site without a color is black and white, one not read has none", () => {
  const f = (accent: string) => familyOf(["#FFFFFF", accent, "#111111", ""]);
  assert.deepEqual(["#E5383B", "#FF2D55", "#FF6B35", "#E9C964", "#CCFF00", "#00C805", "#55F2E7", "#3B7DF0", "#8B5CF6", "#F36DD0", "#888888", ""].map(f),
    ["red", "red", "orange", "yellow", "green", "green", "teal", "blue", "purple", "pink", "mono", "mono"]);
  assert.equal(familyOf([]), null);
});
