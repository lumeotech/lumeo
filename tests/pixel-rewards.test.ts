import { test } from "node:test";
import assert from "node:assert/strict";
import { nodeDrawing, planRound, readyRound, type Drawing, type Plan } from "../src/lib/pixel-rewards.ts";
import { payTick, type RewardChain, type RoundDone } from "../src/server/pixel-rewards/run.ts";

const T = 10n ** 18n;
const rules = { minReward: 100n * T, maxReward: 500n * T, hourlyCap: 300_000n * T, minHolding: 3_000_000n * T };
const team = ["0x00000000000000000000000000000000000000a1", "0x00000000000000000000000000000000000000a2", "0x00000000000000000000000000000000000000a3"];
const holder = "0x00000000000000000000000000000000000000b1", small = "0x00000000000000000000000000000000000000b2";
const pics = (wallet: string, n: number, tag = wallet): Drawing[] => Array.from({ length: n }, (_, i) => ({ id: `${tag}-${i}`, wallet, thumb: null }));
const amountOf = (p: Plan, w: string) => p.amounts[p.wallets.indexOf(w as `0x${string}`)];

test("holders get their own draws; one team picture pays every team wallet the same draw", () => {
  const p = planRound(7, [...pics(holder, 3), ...pics(team[0], 1), ...pics(small, 2)], rules, team, (w) => w === holder, 10n ** 30n);
  const teamDraw = amountOf(p, team[0]);
  assert.ok(teamDraw >= 100n * T && teamDraw <= 500n * T && teamDraw % T === 0n);
  for (const w of team) assert.equal(amountOf(p, w), teamDraw);
  assert.deepEqual(team.map((w) => p.jobs[p.wallets.indexOf(w as `0x${string}`)]), [1n, 0n, 0n]);
  const h = amountOf(p, holder);
  assert.ok(h >= 300n * T && h <= 1500n * T);
  assert.equal(p.wallets.includes(small as `0x${string}`), false, "below the minimum: left out");
  assert.equal(p.total, h + 3n * teamDraw);
  // Every credit is within what the contract allows: own jobs x max, team jobs x max for team wallets.
  p.wallets.forEach((w, i) => assert.ok(p.amounts[i] <= (team.includes(w) ? 1n : p.jobs[i]) * rules.maxReward));
});

test("no team pictures: team wallets are not listed; same inputs give the same plan", () => {
  const d = pics(holder, 2);
  const a = planRound(1, d, rules, team, () => true, 10n ** 30n), b = planRound(1, d, rules, team, () => true, 10n ** 30n);
  assert.deepEqual(a.wallets, [holder]);
  assert.deepEqual(a, b);
  assert.notEqual(planRound(2, d, rules, team, () => true, 10n ** 30n).seed, a.seed);
});

test("scaled down to the hourly cap or the pool, whichever is smaller", () => {
  const d = [...pics(holder, 10), ...pics(team[1], 5)];
  const pool = 1_000n * T, p = planRound(3, d, rules, team, () => true, pool);
  assert.ok(p.total <= pool && p.total > pool - 10n);
  const empty = planRound(3, d, rules, team, () => true, 0n);
  assert.equal(empty.total, 0n);
});

function fakes(drawn: Drawing[], opts: { credited?: boolean; room?: bigint } = {}) {
  const saved: RoundDone[] = [], sent: number[] = [];
  const chain: RewardChain = {
    genesis: async () => 0,
    credited: async () => !!opts.credited,
    rules: async () => rules,
    team: async () => team,
    balances: async (ws) => new Map(ws.map((w) => [w, w === holder ? rules.minHolding : 0n])),
    available: async () => opts.room ?? 10n ** 30n,
    credit: async (r) => (sent.push(r), `0xtx${r}`),
  };
  const store = {
    last: async () => (saved.length ? saved[saved.length - 1].round : null),
    save: async (r: RoundDone) => { saved.push(r); },
    drawings: async (from: Date) => (from.getTime() === 3 * 3600_000 ? drawn : []),
  };
  return { chain, store, saved, sent };
}

test("the tick starts at the newest ready hour, then carries on hour by hour", async () => {
  const now = 6 * 3600 + 10; // hours 0..4 have ended at least an hour ago
  assert.equal(readyRound(0, now), 4);
  const f = fakes(pics(holder, 2));
  assert.deepEqual((await payTick(f.chain, f.store, now)).map((r) => r.round), [4]);
  assert.deepEqual(f.sent, []);
  assert.deepEqual(await payTick(f.chain, f.store, now + 3600), [{ round: 5, drawings: 0, wallets: 0, total: "0", tx: null }]);
});

test("an hour with pictures is credited once; an already credited or unfunded hour sends nothing", async () => {
  const f = fakes(pics(holder, 2));
  await f.store.save({ round: 2, drawings: 0, wallets: 0, total: "0", tx: null });
  const [r] = await payTick(f.chain, f.store, 6 * 3600, 1);
  assert.equal(r.round, 3);
  assert.equal(r.tx, "0xtx3");
  assert.deepEqual(f.sent, [3]);
  for (const opts of [{ credited: true }, { room: 0n }]) {
    const g = fakes(pics(holder, 2), opts);
    await g.store.save({ round: 2, drawings: 0, wallets: 0, total: "0", tx: null });
    const [x] = await payTick(g.chain, g.store, 6 * 3600, 1);
    assert.equal(x.tx, null);
    assert.deepEqual(g.sent, []);
  }
});

test("a GPU node job counts for the node owner only while the network has it verified", () => {
  const job = { id: "0xjob", status: "verified", pay_node: "0x14884F8870A9C46A385770841DE776F87F9C4DEE" };
  assert.deepEqual(nodeDrawing(job, "0xsha"), { id: "0xjob", wallet: "0x14884f8870a9c46a385770841de776f87f9c4dee", thumb: "0xsha" });
  assert.equal(nodeDrawing({ ...job, status: "disputed" }, null), null);
  assert.equal(nodeDrawing({ ...job, pay_node: null }, null), null);
  assert.equal(nodeDrawing({ ...job, pay_node: "nope" }, null), null);
  assert.equal(nodeDrawing(null, null), null);
});
