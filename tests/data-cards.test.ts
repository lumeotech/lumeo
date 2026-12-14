import assert from "node:assert/strict";
import { test } from "node:test";
import { planCard, type CardSpec } from "../src/lib/cards.ts";
import { bucketize, type ChartData, type ChartSpec, type TransferLog } from "../src/lib/chart.ts";
import { countdownSpec, daysLeft, halfChange, leaderboardSpec, milestoneSpec, MILESTONE_EXAMPLE, parseTop, recapSpec, RECAP_EXAMPLE, receivedBy, statsSpec, topPath, topWallets, COUNTDOWN_EXAMPLE } from "../src/lib/data-cards.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { NOT_CHECKED } from "../src/lib/pnl.ts";

const LIGHT: Kit = { ...SAMPLE_KIT, name: "Paper", colors: [{ role: "ground", value: "#F6F2EA" }, { role: "accent", value: "#E4572E" }, { role: "text", value: "#14110F" }] };
const TOKEN = "0x00000000000000000000000000000000000000aa";
const A = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const E18 = 10n ** 18n;

function data(metric: ChartSpec["metric"], logs: TransferLog[]): ChartData {
  const spec: ChartSpec = { token: TOKEN, from: 1000, to: 1999, buckets: 12, metric };
  return { spec, token: { address: TOKEN, symbol: "ORBIT", name: "Orbit", decimals: 18 }, time: { from: 1_765_000_000, to: 1_765_003_600 }, ...bucketize(spec, logs) };
}
const LOGS: TransferLog[] = Array.from({ length: 60 }, (_, i) => ({ block: 1000 + i * 16, from: A(1), to: A(100 + (i % 7)), value: BigInt(i + 1) * E18 }));

const passes = (spec: CardSpec, what: string) => {
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const id of ["post-16x9", "square", "story"] as const) {
    const ls = planCard(kit, formatById(id)!, spec);
    assert.ok(ls.length >= 1 && ls.every((l) => l.pass), `${what} ${kit.name} ${id}: ${ls.map((l) => l.variant + " " + l.checks.filter((c) => !c.pass).map((c) => c.detail).join(";")).join(" | ") || "no layout"}`);
  }
};

test("stats: the second half against the first, for counts that add up", () => {
  const d = data("transfers", LOGS);
  const ch = halfChange(d)!;
  assert.ok(Math.abs(ch - 0) < 25, String(ch));
  assert.equal(halfChange(data("addresses", LOGS)), null);
  assert.equal(halfChange(data("volume", [])), null);
  const v = data("volume", LOGS);
  assert.ok(halfChange(v)! > 100, "later transfers are bigger, so volume grows");
  const s = statsSpec(v);
  assert.equal(s.hero, "1,830");
  assert.match(s.sub!, /^ORBIT moved · \+\d+(\.\d+)?% in the second half$/);
  assert.equal(s.subSignal, "gain");
  assert.equal(s.chart!.kind, "bars");
  assert.match(s.proof.qr!, /^https:\/\/lumeo\.technology\/chart\?t=0x/);
  passes(s, "stats");
});

test("leaderboard: biggest receivers, burns, the token and contracts left out, at most five", () => {
  const logs: TransferLog[] = [
    { block: 1, from: A(1), to: A(2), value: 5n * E18 }, { block: 2, from: A(1), to: A(2), value: 5n * E18 },
    { block: 3, from: A(1), to: A(3), value: 20n * E18 }, { block: 4, from: A(1), to: "0x0000000000000000000000000000000000000000", value: 99n * E18 },
    { block: 5, from: A(1), to: TOKEN, value: 50n * E18 }, { block: 6, from: A(1), to: A(4), value: 1n }, { block: 7, from: A(1), to: A(5), value: 0n },
    ...[6, 7, 8, 9].map((n) => ({ block: 8, from: A(1), to: A(n), value: BigInt(n) * E18 })),
  ];
  const ranked = receivedBy(logs, TOKEN);
  assert.deepEqual(ranked.slice(0, 2).map((r) => [r.address, r.amount]), [[A(3), 20n * E18], [A(2), 10n * E18]]);
  assert.ok(!ranked.some((r) => r.address === TOKEN || r.address === A(5)));
  const top = topWallets(ranked, new Set([A(3)]));
  assert.equal(top.length, 5);
  assert.equal(top[0].address, A(2));
  const s = leaderboardSpec({ token: TOKEN, from: 1000, to: 1999 }, { address: TOKEN, symbol: "ORBIT", name: "Orbit", decimals: 18 }, { from: 1_765_000_000, to: 1_765_003_600 }, top);
  assert.equal(s.hero, "Top 5");
  assert.deepEqual(s.rows![0], { rank: "1", who: "0x0000…0002", value: "10" });
  assert.equal(s.proof.qr, `https://lumeo.technology${topPath({ token: TOKEN, from: 1000, to: 1999 })}`);
  passes(s, "leaderboard");
  assert.deepEqual(parseTop(new URLSearchParams(`t=${TOKEN}&a=1000&b=1999`)), { token: TOKEN, from: 1000, to: 1999 });
  assert.equal(parseTop(new URLSearchParams(`t=${TOKEN}&a=0&b=40000`)), null);
  assert.equal(parseTop(new URLSearchParams(`t=nope&a=1&b=2`)), null);
});

test("milestone and recap: the maker's numbers, marked as typed, no QR", () => {
  const m = milestoneSpec(MILESTONE_EXAMPLE);
  assert.ok(!("error" in m));
  if ("error" in m) return;
  assert.equal(m.hero, "10,000");
  assert.equal(m.sub, "holders · +18.2% vs last week");
  assert.equal(m.proof.line, NOT_CHECKED);
  assert.equal(m.proof.qr, null);
  passes(m, "milestone");
  const down = milestoneSpec({ ...MILESTONE_EXAMPLE, now: "900", before: "1000" });
  assert.ok(!("error" in down) && down.subSignal === "loss" && down.sub!.endsWith("-10% vs last week"));
  assert.ok("error" in milestoneSpec({ ...MILESTONE_EXAMPLE, now: "lots" }));
  const r = recapSpec(RECAP_EXAMPLE);
  assert.ok(!("error" in r));
  if ("error" in r) return;
  assert.equal(r.tiles!.length, 4);
  passes(r, "recap");
  assert.ok("error" in recapSpec({ ...RECAP_EXAMPLE, tiles: [{ label: "One", value: "1" }] }));
});

test("countdown: days left in UTC calendar days; a past date is refused", () => {
  const now = new Date("2026-12-10T21:00:00Z");
  assert.equal(daysLeft(new Date("2026-12-11T01:00:00Z"), now), 1);
  assert.equal(daysLeft(new Date("2026-12-10T23:00:00Z"), now), 0);
  const c = countdownSpec(COUNTDOWN_EXAMPLE(now), now);
  assert.ok(!("error" in c));
  if ("error" in c) return;
  assert.equal(c.hero, "3 days");
  assert.deepEqual(c.tiles!.map((t) => t.value), ["Sun 13 Dec", "18:00 UTC"]);
  passes(c, "countdown");
  assert.ok("error" in countdownSpec({ project: "x", event: "y", at: "2026-12-01T10:00" }, now));
  assert.ok("error" in countdownSpec({ project: "x", event: "y", at: "soon" }, now));
});

test("top receivers: smart-account wallets count as wallets, and the search goes on past a page of contracts", async () => {
  const { topReceivers } = await import("../src/lib/chain-read.ts");
  const at = (n: number) => `0x${n.toString(16).padStart(40, "0")}`, real = globalThis.fetch;
  // The first 45 receivers are contracts, then plain wallets and EIP-7702 ones in turn.
  globalThis.fetch = (async (_: unknown, init: RequestInit) => {
    const n = parseInt(JSON.parse(String(init.body)).params[0], 16);
    return new Response(JSON.stringify({ result: n <= 45 ? "0x6080" : n % 2 ? "0x" : `0xef0100${"ab".repeat(20)}` }));
  }) as typeof fetch;
  try {
    const r = await topReceivers(Array.from({ length: 120 }, (_, i) => ({ address: at(i + 1), amount: BigInt(1000 - i) })), 1);
    assert.deepEqual(r.top.map((x) => x.address), [46, 47, 48, 49, 50].map(at));
    assert.deepEqual([r.looked, r.contracts], [80, 45]);
  } finally { globalThis.fetch = real; }
});
