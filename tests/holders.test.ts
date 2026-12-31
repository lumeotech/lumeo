import assert from "node:assert/strict";
import { test } from "node:test";
import { earlyOpen, HOLDER_MIN, isHolder, PAPA_EXTRA, PAPA_MIN, type Poll } from "../src/lib/holders.ts";
import { extraUse, papaExtra, testWallets, view, vote, type Deps, type Vote, type VoteStore } from "../src/server/holders/service.ts";

const E18 = 10n ** 18n, MIN = BigInt(HOLDER_MIN) * E18;
const A = `0x${"a".repeat(40)}`, B = `0x${"b".repeat(40)}`, C = `0x${"c".repeat(40)}`;
const poll: Poll = { id: "p1", question: "Next?", closesAt: "2026-12-21T15:00:00Z", options: [{ id: "x", label: "X", note: "" }, { id: "y", label: "Y", note: "" }] };
const CLOSE = Date.parse(poll.closesAt);

function setup(balances: Record<string, bigint>) {
  const votes = new Map<string, Vote>(), results = new Map<string, Record<string, number>>();
  const store: VoteStore = {
    votes: async () => [...votes.values()], put: async (_p, v) => { votes.set(v.wallet, v); },
    result: async (p) => results.get(p) ?? null, putResult: async (p, c) => { if (!results.has(p)) results.set(p, c); },
  };
  const s = { now: CLOSE - 1000, down: false, balances };
  const d: Deps = { store, poll, now: () => s.now, balances: async (w) => { if (s.down) throw new Error("rpc"); return w.map((x) => s.balances[x] ?? 0n); } };
  return { s, d };
}

test("the minimum is exactly 1,000,000 $LUMEO", () => {
  assert.ok(isHolder(MIN));
  assert.ok(!isHolder(MIN - 1n));
});

test("early access opens for holders at release and for everyone 7 days later", () => {
  const at = "2026-12-15T00:00:00Z", t = Date.parse(at), day = 86_400_000;
  assert.equal(earlyOpen(at, true, t - 1), false);
  assert.equal(earlyOpen(at, true, t), true);
  assert.equal(earlyOpen(at, false, t + 7 * day - 1), false);
  assert.equal(earlyOpen(at, false, t + 7 * day), true);
});

test("only holders vote, once each, and a second vote replaces the first", async () => {
  const { d } = setup({ [A]: MIN, [B]: MIN - 1n });
  assert.deepEqual(await vote(A, "x", d), { ok: true });
  assert.deepEqual(await vote(A, "y", d), { ok: true });
  assert.equal((await vote(B, "x", d) as { status: number }).status, 403);
  assert.equal((await vote(A, "z", d) as { status: number }).status, 400);
  const v = await view(A, d);
  assert.deepEqual(v.poll.counts, { x: 0, y: 1 });
  assert.equal(v.poll.mine, "y");
  assert.equal(v.holder, true);
});

test("tokens passed on after voting count once, and the result then stays fixed", async () => {
  const { s, d } = setup({ [A]: MIN, [C]: MIN });
  await vote(A, "x", d);
  s.balances = { [B]: MIN, [C]: MIN }; // A sent its tokens to B
  await vote(B, "x", d);
  await vote(C, "y", d);
  s.now = CLOSE;
  assert.equal((await vote(C, "x", d) as { status: number }).status, 409);
  assert.deepEqual((await view(null, d)).poll.counts, { x: 1, y: 1 });
  s.balances = {};
  assert.deepEqual((await view(null, d)).poll.counts, { x: 1, y: 1 });
});

test("when the chain can't be read nobody gets access, no vote is taken and no result is written", async () => {
  const { s, d } = setup({ [A]: MIN });
  await vote(A, "x", d);
  s.down = true;
  assert.equal((await vote(A, "y", d) as { status: number }).status, 503);
  const open = await view(A, d);
  assert.equal(open.holder, false);
  assert.equal(open.tokens, null);
  s.now = CLOSE;
  assert.equal((await view(null, d)).poll.counts, null);
  s.down = false;
  assert.deepEqual((await view(null, d)).poll.counts, { x: 1, y: 0 });
});

test("a test wallet gets access and can vote without the tokens, and its vote is never counted", async () => {
  const { s, d } = setup({ [A]: MIN });
  d.testers = testWallets(` ${B.toUpperCase().replace("0X", "0x")}, nonsense`);
  assert.deepEqual([...d.testers], [B]);
  await vote(A, "x", d);
  assert.deepEqual(await vote(B, "y", d), { ok: true });
  const v = await view(B, d);
  assert.deepEqual([v.holder, v.testing, v.poll.mine], [true, true, "y"]);
  assert.deepEqual(v.poll.counts, { x: 1, y: 0 });
  assert.equal((await vote(C, "y", d) as { status: number }).status, 403);
  assert.equal((await view(A, d)).testing, false);
  s.now = CLOSE;
  assert.deepEqual((await view(null, d)).poll.counts, { x: 1, y: 0 });
});

test("only a holder gets the extra AI use, and never when the chain can't be read", async () => {
  const { s, d } = setup({ [A]: MIN, [B]: MIN - 1n });
  let left = 1;
  const take = () => left-- > 0;
  assert.equal(await extraUse(null, d.balances, take), false);
  assert.equal(await extraUse(B, d.balances, take), false);
  assert.equal(left, 1, "nobody else uses it up");
  assert.equal(await extraUse(A, d.balances, take), true);
  assert.equal(await extraUse(A, d.balances, take), false, "the extra runs out too");
  s.down = true; left = 1;
  assert.equal(await extraUse(A, d.balances, take), false);
});

test("Paparazzi partner tier: 1M $PAPA adds PAPA_EXTRA free renders a day, under it adds none, and it stacks with $LUMEO", async () => {
  const P = BigInt(PAPA_MIN) * E18;
  assert.equal(PAPA_MIN * 1000, 1_000_000_000, "0.1% of the 1B supply");
  const papa: Record<string, bigint> = { [A]: P, [B]: P - 1n, [C]: P };
  const lumeo: Record<string, bigint> = { [C]: MIN };
  const read = (m: Record<string, bigint>) => async (w: string[]) => w.map((x) => m[x] ?? 0n);
  assert.equal(await papaExtra(A, read(papa)), PAPA_EXTRA);
  assert.equal(await papaExtra(B, read(papa)), 0);
  assert.equal(await papaExtra(null, read(papa)), 0);
  assert.equal(await papaExtra(A, async () => { throw new Error("rpc"); }), 0, "a chain that can't be read gives no extra");
  assert.equal(await papaExtra(C, read(papa)), PAPA_EXTRA);
  assert.equal(await extraUse(C, read(lumeo), () => true), true, "a wallet with both keeps the $LUMEO AI perk");

  // The route adds the extra to the visitor's daily count: A files base + extra renders, B only the base.
  const { visitorLimits, fileBackground, memoryJobStore } = await import("../src/server/compute/jobs.ts");
  const { backgroundJob } = await import("../src/lib/background.ts");
  const { formatById } = await import("../src/lib/formats.ts");
  let n = 0;
  const d = { store: memoryJobStore(), now: () => new Date("2027-01-01T12:00:00Z"), net: { submit: async () => ({ jobId: `0x${(++n).toString(16).padStart(64, "0")}`, status: "queued" }), job: async () => ({ status: "running", outputUrl: null, note: null }), output: async () => new Uint8Array() } };
  const renders = async (wallet: string) => {
    const free = visitorLimits({});
    free.perTeam += await papaExtra(wallet, read(papa));
    let filed = 0;
    while ((await fileBackground(d, backgroundJob(["#000000", "#ffffff"], formatById("post-16x9")!, "sd15", n + 1000), `visitor:${wallet}`, free)).kind === "filed") filed++;
    return filed;
  };
  assert.equal(await renders(A), visitorLimits({}).perTeam + PAPA_EXTRA);
  assert.equal(await renders(B), visitorLimits({}).perTeam);
});
