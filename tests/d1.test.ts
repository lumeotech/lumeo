import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { LEASE_SECONDS, type PixelInput } from "../src/lib/pixels.ts";
import type { HolderState } from "../src/lib/vault.ts";
import { pixelsOn, remember } from "../src/server/d1/pixels.ts";
import { pointsOn } from "../src/server/d1/points.ts";
import { roundsOn } from "../src/server/d1/rounds.ts";
import { sessionsOn } from "../src/server/d1/sessions.ts";
import type { D1, Row, Stmt } from "../src/server/d1/sql.ts";
import { addRuleOn, recordOn, vaultOn } from "../src/server/d1/vault.ts";
import { Meter } from "../src/server/vault/runner.ts";

/** The D1 calls the stores make, on SQLite in memory with the real tables (db/d1). */
function fakeD1() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of readdirSync("db/d1").sort()) sqlite.exec(readFileSync(`db/d1/${f}`, "utf8"));
  const make = (sql: string, args: unknown[] = []): Stmt & { run(): void } => ({
    bind: (...v) => { assert.ok(v.length <= 100 && v.every((x) => x === null || ["string", "number"].includes(typeof x)), "D1 takes at most 100 strings, numbers or nulls"); return make(sql, v); },
    all: async () => ({ results: sqlite.prepare(sql).all(...(args as string[])) as Row[] }),
    run: () => { sqlite.prepare(sql).run(...(args as string[])); },
  });
  const db: D1 = {
    prepare: (sql) => make(sql),
    batch: async (list) => { sqlite.exec("begin"); try { for (const s of list) (s as ReturnType<typeof make>).run(); sqlite.exec("commit"); } catch (e) { sqlite.exec("rollback"); throw e; } },
  };
  return { db, sqlite };
}
const A = "0x" + "a".repeat(40), B = "0x" + "b".repeat(40), C = "0x" + "c".repeat(40);
const input: PixelInput = { kind: "scene", scene: "shader:x:1", colors: ["#000000"], name: "Orbit", logo: null };

test("d1 sign-in: a nonce works once and in time, a session ends, signing out drops it", async () => {
  const s = sessionsOn(fakeD1().db), now = Date.now();
  await s.putNonce("n1", now + 1000);
  await s.putNonce("n2", now + 1000);
  assert.equal(await s.takeNonce("n1", now), true);
  assert.equal(await s.takeNonce("n1", now), false);
  assert.equal(await s.takeNonce("n2", now + 2000), false);
  await s.putSession("h", await s.accountFor(A), now + 1000);
  assert.deepEqual(await s.session("h", now), { accountId: A, wallet: A });
  assert.equal(await s.session("h", now + 1001), null);
  await s.dropSession("h");
  assert.equal(await s.session("h", now), null);
});

test("d1 points: one award per ref, taken back, counted by kind and by day", async () => {
  const { db, sqlite } = fakeD1(), p = pointsOn(db);
  assert.equal(await p.add("pixel", "j1", A, 5), true);
  assert.equal(await p.add("pixel", "j1", B, 5), false);
  await p.add("taste", "t1", A, 1);
  await p.add("watch", "w1", B, 50);
  assert.deepEqual(await p.of(A), { wallet: A, total: 6, pixel: 5, watch: 0, taste: 1 });
  assert.deepEqual((await p.board(10)).map((r) => [r.wallet, r.total]), [[B, 50], [A, 6]]);
  assert.equal((await p.board(1)).length, 1);
  assert.equal(await p.since(A, "pixel", new Date(Date.now() - 1000)), 1);
  sqlite.exec("update points set at = 5 where ref = 'j1'");
  assert.equal(await p.since(A, "pixel", new Date(Date.now() - 1000)), 0);
  assert.equal((await p.board(10, new Date(1000))).find((r) => r.wallet === A)?.total, 1);
  await p.take("pixel", "j1");
  assert.equal((await p.of(A)).total, 1);
  assert.equal((await p.of(C)).total, 0);
});

test("d1 queue: oldest first, checks last and never by the wallet that drew it, a lapsed lease goes to someone else", async () => {
  const { db, sqlite } = fakeD1(), q = pixelsOn(db);
  const add = (id: string, checkOf: string | null = null) => q.add({ id, kind: "scene", input, chat: checkOf ? null : "c", replyTo: checkOf ? null : 7, checkOf });
  await add("k", "a"); await add("a"); await add("b");
  sqlite.exec("update pixel_jobs set at = case id when 'k' then 1 when 'a' then 2 else 3 end");
  const a = await q.claim(A);
  assert.deepEqual([a?.id, a?.status, a?.wallet, a?.input, a?.replyTo], ["a", "running", A, input, 7]);
  assert.equal((await q.claim(A))?.id, "b");
  assert.equal(await q.claim(A), null, "only a check of its own picture is left");
  assert.equal((await q.claim(B))?.id, "k");
  assert.equal(await q.finish("a", B, "t"), null);
  assert.equal((await q.finish("a", A, "t"))?.thumb, "t");
  assert.equal(await q.finish("a", A, "t"), null, "only once");
  sqlite.prepare("update pixel_jobs set claimed_at = ? where id = 'b'").run(Date.now() - LEASE_SECONDS * 1000 - 1);
  assert.equal((await q.claim(C))?.id, "b");
  assert.equal(await q.finish("b", A, "t"), null);
  assert.deepEqual(await q.status(), { queued: 0, sharers: 3, doneToday: 1 });
  const mine = await q.mine(A, 5);
  assert.deepEqual([mine.total, mine.rows[0].brand, mine.rows[0].check, mine.rows[0].status], [1, "Orbit", false, "done"]);
  assert.equal(await q.doneSince(new Date(Date.now() - 1000)), 1);
  await q.forget("a");
  assert.equal((await q.get("a"))?.chat, null);
  assert.deepEqual((await q.expire(1)).map((j) => j.id).sort(), ["b", "k"]);
  await q.toGpu("b", "gpu1");
  assert.deepEqual((await q.onGpu()).map((j) => [j.id, j.gpu]), [["b", "gpu1"]]);
  await q.setStatus(["a", "k"], "disputed");
  assert.equal((await q.get("k"))?.status, "disputed");
});

test("d1 queue: the day's count is read again only after its time is up, by any store that shares it", async () => {
  const { db } = fakeD1(), t = { now: 0 }, daily = remember(300_000, () => t.now), done = async () => (await pixelsOn(db, daily).status()).doneToday;
  const draw = async (id: string) => { const q = pixelsOn(db); await q.add({ id, kind: "scene", input, chat: null, replyTo: null, checkOf: null }); await q.claim(A); await q.finish(id, A, "t"); };
  await draw("a");
  assert.equal(await done(), 1);
  await draw("b");
  t.now = 299_999;
  assert.equal(await done(), 1);
  t.now = 300_000;
  assert.equal(await done(), 2);
});

test("d1 rounds: an hour's pictures are its points rows with their thumbnail, plus the GPU nodes' ones", async () => {
  const { db, sqlite } = fakeD1(), node = { id: "gpu", wallet: C, thumb: null }, r = roundsOn(db, async () => [node]);
  assert.equal(await r.last(), null);
  await pixelsOn(db).add({ id: "j1", kind: "scene", input, chat: null, replyTo: null, checkOf: null });
  sqlite.exec("update pixel_jobs set thumb = 'th'");
  const p = pointsOn(db);
  await p.add("pixel", "j1", A, 5); await p.add("pixel", "j2", B, 5); await p.add("taste", "t", B, 1);
  sqlite.exec("update points set at = case ref when 'j2' then 2000 else 1500 end");
  assert.deepEqual(await r.drawings(new Date(1000), new Date(2000)), [{ id: "j1", wallet: A, thumb: "th" }, node]);
  const row = { round: 4, drawings: 1, wallets: 1, total: "5", tx: "0x1" };
  await r.save(row); await r.save({ ...row, tx: null });
  assert.equal(await r.last(), 4);
  assert.equal(sqlite.prepare("select tx from pixel_rounds").get()?.tx, "0x1");
});

test("d1 vault: index, close and finish keep exact amounts, move the cursor and count one call each", async () => {
  const { db } = fakeD1(), meter = new Meter(50), v = vaultOn(db, meter), big = 2n ** 200n + 1n;
  const s = (balance: bigint): HolderState => ({ balance, since: 100, accum: balance * 3n, min: 0n });
  assert.deepEqual(await v.cursor(), { epoch: null, block: null, anchor: null });
  await v.saveIndex(new Map([[A, s(big)], [B, s(0n)]]), 9007199254740993n);
  await v.saveIndex(new Map([[B, s(7n)]]), 9007199254740994n);
  assert.equal(meter.used, 3);
  assert.deepEqual((await v.holders([A])).get(A), s(big));
  assert.equal((await v.holders("all")).size, 2);
  const state = { target: { block: "12", t: 5 }, closed: { minimum: "1", multiplier: 1, fromBlock: "1", toBlock: "12", rows: [[A, big.toString()]] as [string, string][] } };
  await v.saveClose(3, state, new Map([[C, s(1n)]]), { block: 12n, t: 5 });
  assert.deepEqual([...(await v.holders("all")).keys()], [C]);
  assert.deepEqual(await v.cursor(), { epoch: 3, block: 12n, anchor: { block: 12n, t: 5 } });
  await v.finish(3, { ...state, done: true });
  assert.deepEqual(await v.cursor(), { epoch: 4, block: 12n, anchor: { block: 12n, t: 5 } });
  assert.deepEqual(await v.epoch(3), { ...state, done: true });
  assert.deepEqual(await v.epoch(4), {});
  await v.saveContractFlags(new Map([[A, true], [B, false]]));
  assert.deepEqual([...(await v.contractFlags([A, B, C]))], [[A, true], [B, false]]);
  const rule = { multiplier: 1, minLumeo: 2_500_000, fromEpoch: 2, issuedAt: "2026-12-01T00:00:00Z", signer: A, message: "m", signature: "0x1" };
  assert.deepEqual([await addRuleOn(db, rule), await addRuleOn(db, rule)], [true, false]);
  assert.deepEqual(await v.rules(), [{ multiplier: 1, minLumeo: 2_500_000, fromEpoch: 2 }]);
  assert.deepEqual((await recordOn(db, 5)).epochs.map((e) => [e.epoch, (e.state as { done?: boolean }).done]), [[3, true]]);
});
