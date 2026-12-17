import assert from "node:assert/strict";
import { test } from "node:test";
import type { Answer } from "../src/lib/brand-check.ts";
import { readThumb, thumbsAgree, THUMB, writeThumb, type PixelInput } from "../src/lib/pixels.ts";
import { PIXELS_A_DAY, TASTE_A_DAY } from "../src/lib/points.ts";
import { pairKey, tasteScore } from "../src/lib/taste.ts";
import { watchKey, type WatchRow } from "../src/lib/watch.ts";
import { parseAsk as askOf } from "../src/lib/brand-check.ts";
import { claim, finish, queue, tick, type JobRow, type Library, type PixelDeps, type PixelStore } from "../src/server/pixels/service.ts";
import { judge, nextPair, type TasteStore } from "../src/server/taste/service.ts";
import { decide, report, type WatchStore } from "../src/server/watch/service.ts";

const A = "0x" + "a".repeat(40), B = "0x" + "b".repeat(40);

function points() {
  const m = new Map<string, { wallet: string; n: number; at: number }>();
  return {
    m,
    add: async (ref: string, wallet: string, n: number) => { if (!m.has(ref)) m.set(ref, { wallet, n, at: Date.now() }); },
    take: async (ref: string) => { m.delete(ref); },
    since: async (wallet: string) => [...m.values()].filter((p) => p.wallet === wallet).length,
    of: (wallet: string) => [...m.values()].filter((p) => p.wallet === wallet).reduce((s, p) => s + p.n, 0),
  };
}

test("thumbnails: a round trip, small GPU differences agree, a different picture does not", () => {
  const a = new Uint8Array(THUMB * THUMB * 3).map((_, i) => (i * 7) % 256), near = a.map((v) => Math.min(255, v + 6)), far = a.map((v) => 255 - v);
  const s = writeThumb(a);
  assert.match(s, /^[A-Za-z0-9_-]{256}$/);
  assert.deepEqual(readThumb(s), a);
  assert.equal(readThumb("short"), null);
  assert.ok(thumbsAgree(a, near));
  assert.ok(!thumbsAgree(a, far));
  assert.ok(!thumbsAgree(a, a.slice(3)));
});

test("taste: holders only, one vote a pair, points stop after the daily cap, pairs not judged come next", async () => {
  const votes: { wallet: string; pair: string }[] = [];
  const store: TasteStore = {
    sample: async () => ["c_d1", "d2", "d3", "d4"],
    judged: async (w, ps) => new Set(votes.filter((v) => v.wallet === w && ps.includes(v.pair)).map((v) => v.pair)),
    visible: async (ids) => ids.filter((i) => i !== "gone").length,
    put: async (wallet, a, b) => (votes.some((v) => v.wallet === wallet && v.pair === pairKey(a, b)) ? false : (votes.push({ wallet, pair: pairKey(a, b) }), true)),
    votesSince: async (w) => votes.filter((v) => v.wallet === w).length,
  };
  const p = points(), d = { store, access: async (w: string) => w === A, award: p.add };
  assert.deepEqual(await judge(B, "d1", "d2", d), { ok: false, status: 403, error: "Taste votes are for holders: 1,000,000 $LUMEO in the signed-in wallet." });
  assert.equal((await judge(A, "d1", "d1", d)).ok, false);
  assert.equal((await judge(A, "d1", "gone", d) as { status: number }).status, 404);
  assert.deepEqual(await judge(A, "c_d1", "d2", d), { ok: true, counted: true, points: 1 });
  assert.deepEqual(await judge(A, "d2", "c_d1", d), { ok: true, counted: false, points: 0 });
  assert.deepEqual(await nextPair(A, store), ["d3", "d4"]);
  for (let i = 0; i < TASTE_A_DAY + 2; i++) votes.push({ wallet: A, pair: `x${i}` });
  assert.deepEqual(await judge(A, "d3", "d4", d), { ok: true, counted: true, points: 0 });
  assert.equal(p.of(A), 1);
  assert.ok(tasteScore(40, 50) > tasteScore(2, 2));
});

test("brand watch: the brand's own is clean, a copycat waits, the second reporter is told, caught pays the first once", async () => {
  const rows = new Map<string, WatchRow>();
  const store: WatchStore = {
    byKey: async (k) => [...rows.values()].find((r) => r.key === k) ?? null,
    add: async (r) => ([...rows.values()].some((x) => x.key === r.key) ? false : (rows.set(r.id, r), true)),
    since: async (w) => [...rows.values()].filter((r) => r.wallet === w).length,
    list: async (s) => [...rows.values()].filter((r) => r.status === s),
    mine: async (w) => [...rows.values()].filter((r) => r.wallet === w),
    decide: async (id, s) => { const r = rows.get(id); if (!r) return null; r.status = s; return r; },
  };
  const answer = (tone: Answer["tone"]): Answer => ({ ask: { kind: "x", handle: "x" }, tone, title: tone === "good" ? "This is Orbit's own" : "Nothing proves this is Orbit's", detail: "d", tokens: [], checkedAt: "" });
  const p = points();
  let id = 0;
  const d = { store, check: async (q: string) => answer(q.includes("real") ? "good" : "unsure"), award: p.add, id: () => `r${++id}` };
  assert.equal((await report(A, "@orbit_real", d) as { state: string }).state, "clean");
  const first = await report(A, "https://x.com/Orbit_Airdrop", d);
  assert.ok(first.ok && first.state === "open" && first.row?.key === "x:orbit_airdrop");
  const again = await report(B, "@orbit_airdrop", d);
  assert.ok(again.ok && again.state === "known" && again.row?.wallet === A);
  assert.equal((await report(A, "not a thing at all", d)).ok, false);
  assert.equal((await decide("r1", "maybe", d)).ok, false);
  await decide("r1", "caught", d);
  await decide("r1", "caught", d);
  assert.equal(p.of(A), 50);
  assert.equal(p.of(B), 0);
  assert.equal(watchKey(askOf("0x" + "C".repeat(40)) as never), `token:0x${"c".repeat(40)}`);
});

function pixelStore() {
  const m = new Map<string, JobRow>();
  let t = 0;
  const store: PixelStore = {
    add: async (j) => { m.set(j.id, { ...j, status: "queued", wallet: null, thumb: null, at: String(++t).padStart(4, "0") }); },
    claim: async (w) => { const j = [...m.values()].find((x) => x.status === "queued" && (!x.checkOf || m.get(x.checkOf)?.wallet !== w)); if (!j) return null; j.status = "running"; j.wallet = w; return { ...j }; },
    get: async (id) => (m.get(id) ? { ...m.get(id)! } : null),
    finish: async (id, w, thumb) => { const j = m.get(id); if (!j || j.wallet !== w || j.status !== "running") return null; j.status = "done"; j.thumb = thumb; return { ...j }; },
    setStatus: async (ids, s) => { for (const id of ids) m.get(id)!.status = s; },
    forget: async (id) => { const j = m.get(id)!; j.chat = null; },
    expire: async () => [...m.values()].filter((j) => j.status === "queued").map((j) => (j.status = "failed", { ...j })),
    toGpu: async (id, gpu) => { Object.assign(m.get(id)!, { status: "gpu", gpu }); },
    onGpu: async () => [...m.values()].filter((j) => j.status === "gpu").map((j) => ({ ...j })),
    doneSince: async () => 0,
    mine: async () => ({ total: 0, rows: [] }),
    status: async () => ({ queued: [...m.values()].filter((j) => j.status === "queued").length, sharers: 0, doneToday: 0 }),
  };
  return { m, store };
}

test("pixel share: a holder draws a job, the chat gets the file, a second holder checks it, a mismatch takes the points back", async () => {
  const { m, store } = pixelStore(), p = points(), sent: string[] = [], said: string[] = [];
  let id = 0;
  const d: PixelDeps = { store, access: async (w) => w !== "0xnone", points: p, send: async (j, _f, caption) => (sent.push(`${j.chat}:${caption}`), true), say: async (j, h) => said.push(`${j.chat}:${h}`), id: () => `j${++id}`, random: () => 0 };
  const input: PixelInput = { kind: "scene", scene: "shader:orbit:3", colors: ["#101010", "#ff7a00"], name: "Orbit", logo: null };
  assert.deepEqual(await queue("scene", input, "-100", 5, d), { queued: 1, sharers: 0, doneToday: 0 });
  assert.equal((await claim("0xnone", d)).ok, false);
  const got = await claim(A, d);
  assert.ok(got.ok && got.job?.id === "j1" && !got.job.check);
  const t = writeThumb(new Uint8Array(192).fill(90)), other = writeThumb(new Uint8Array(192).fill(200));
  assert.equal((await finish(B, "j1", t, new Blob(["x"]), d)).ok, false);
  assert.deepEqual(await finish(A, "j1", t, new Blob(["x"]), d), { ok: true, points: 5 });
  assert.match(sent[0], /^-100:Scene, square in Orbit's scene, drawn by a holder's browser \(0xaaaa…aaaa\)/);
  assert.equal(m.get("j1")!.chat, null);
  assert.ok(m.get("j2")?.checkOf === "j1");
  assert.equal((await claim(A, d) as { job: unknown }).job, null);
  assert.equal((await claim(B, d) as { job: { check: boolean } }).job.check, true);
  assert.deepEqual(await finish(B, "j2", other, new Blob(["x"]), d), { ok: true, points: 0, agreed: false });
  assert.equal(m.get("j1")!.status, "disputed");
  assert.equal(p.of(A), 0);
  for (let i = 0; i < PIXELS_A_DAY; i++) p.m.set(`old${i}`, { wallet: B, n: 5, at: 0 });
  await queue("desktop", input, "-200", null, d);
  await claim(B, d);
  assert.equal((await finish(B, "j3", t, new Blob(["x"]), d) as { points: number }).points, 0);
  await queue("phone", input, "-300", null, d);
  assert.equal(await tick(d), 2); // the phone job and the check of the desktop one, which has no chat to tell
  assert.deepEqual(said.map((x) => x.split(":")[0]), ["-300"]);
  assert.match(said[0], /No holder's browser was free/);
});

test("pixel share: a job no holder took goes to a GPU node, and its picture reaches the chat with the receipt", async () => {
  const { m, store } = pixelStore(), sent: { chat: string | null; caption: string; type: string }[] = [], said: string[] = [];
  let id = 0, ready = false;
  const gpu = { file: async (j: JobRow) => (j.kind === "desktop" ? "0xgpu" : null), read: async () => (ready ? { done: true as const, file: new Blob([new Uint8Array([0x89, 0x50])], { type: "image/png" }), size: "1024 × 576", receipt: "https://gpu.example/explorer/job?id=0xgpu" } : { done: false as const }) };
  const d: PixelDeps = { gpu, store, access: async () => true, points: points(), send: async (j, f, caption) => (sent.push({ chat: j.chat, caption, type: f.type }), true), say: async (j, h) => said.push(`${j.chat}:${h}`), id: () => `g${++id}`, now: () => new Date("2026-12-15T10:00:00Z") };
  const input = (kind: PixelInput["kind"]): PixelInput => ({ kind, scene: "s", colors: ["#101010", "#ff7a00"], name: "Orbit", logo: null });
  await queue("desktop", input("desktop"), "-100", 1, d);
  await queue("intro", input("intro"), "-200", 2, d);
  for (const j of m.values()) j.at = "2026-12-15T09:50:00Z";
  await tick(d);
  assert.equal(m.get("g1")!.status, "gpu");
  assert.equal(m.get("g2")!.status, "failed", "an intro is drawn in a browser only");
  assert.equal(said.length, 1);
  assert.match(said[0], /^-200:.*Make it yourself/);
  await tick(d);
  assert.equal(sent.length, 0, "still drawing");
  ready = true;
  await tick(d);
  assert.equal(sent.length, 1);
  assert.match(sent[0].caption, /Desktop wallpaper in Orbit's colors, 1024 × 576\. No holder's browser was free, so a GPU node drew it\. Receipt: https:\/\/gpu\.example/);
  assert.equal(m.get("g1")!.status, "sent");
  assert.equal(m.get("g1")!.chat, null, "the chat is forgotten once the file is sent");
});

test("pixel share: a GPU node that never finishes is given up after half an hour", async () => {
  const { m, store } = pixelStore(), said: string[] = [];
  const d: PixelDeps = { gpu: { file: async () => "0xslow", read: async () => ({ done: false as const }) }, store, access: async () => true, points: points(), send: async () => true, say: async (j, h) => said.push(`${j.chat}:${h}`), id: () => "s1", now: () => new Date("2026-12-15T10:31:00Z") };
  await queue("scene", { kind: "scene", scene: "s", colors: ["#000000"], name: "Orbit", logo: null }, "-100", null, d);
  m.get("s1")!.at = "2026-12-15T10:25:00Z";
  await tick(d);
  assert.equal(m.get("s1")!.status, "gpu");
  m.get("s1")!.at = "2026-12-15T10:00:00Z";
  await tick(d);
  assert.equal(m.get("s1")!.status, "failed");
  assert.match(said[0], /Make it yourself/);
});

test("pixel share library: an empty queue gets a job for a Hub brand (or Lumeo), the picture is kept not sent, team wallets have no day cap", async () => {
  const { m, store } = pixelStore(), p = points(), sent: string[] = [], kept: string[] = [], dropped: string[] = [];
  let id = 0;
  const library: Library = {
    next: async () => ({ kind: "desktop", scene: "shader:orbit:40", colors: ["#101010", "#ff7a00"], name: "Orbit", logo: null, slug: "orbit" }),
    save: async (j, w) => (kept.push(`${j.input.slug}:${j.id}:${w}`), true),
    drop: async (i) => { dropped.push(i); },
  };
  const d: PixelDeps = { store, access: async () => true, points: p, library, team: (w) => w === A, send: async (j) => (sent.push(String(j.chat)), true), say: async () => undefined, id: () => `l${++id}`, random: () => 0 };
  for (let i = 0; i < PIXELS_A_DAY; i++) p.m.set(`old${i}`, { wallet: A, n: 5, at: 0 });
  const got = await claim(A, d);
  assert.ok(got.ok && got.job?.id === "l1" && got.job.input.slug === "orbit");
  const t = writeThumb(new Uint8Array(192).fill(90)), other = writeThumb(new Uint8Array(192).fill(200));
  assert.deepEqual(await finish(A, "l1", t, new Blob(["x"]), d), { ok: true, points: 5 }); // over the day's 20, but a team wallet
  assert.deepEqual(kept, [`orbit:l1:${A}`]);
  assert.deepEqual(sent, []);
  assert.ok(m.get("l2")?.checkOf === "l1"); // library pictures are checked like the rest
  await claim(B, d);
  assert.deepEqual(await finish(B, "l2", other, new Blob(["x"]), d), { ok: true, points: 0, agreed: false });
  assert.deepEqual(dropped, ["l1"]); // a picture that failed its check leaves the library
  const off = { ...d, library: undefined };
  assert.equal((await claim(B, off) as { job: unknown }).job, null);
});

test("pixel share library: a job keeps the brand's own colors, in a new order, on its own, darkest or lightest ground", async () => {
  const { vary } = await import("../src/lib/pixels.ts");
  const brand = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"], grounds = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const v = vary(brand);
    assert.deepEqual([...v].sort(), [...brand].sort());
    grounds.add(v[0]);
  }
  assert.deepEqual([...grounds].sort(), ["#0B0A0A", "#F4F1EA"]);
  assert.deepEqual(vary(["#123456"]), ["#123456"]);
});

test("gather intro: every dot starts outside the frame and has landed on the logo by the time it comes up", async () => {
  const { dotAt, dotsOf, gatherBox, FLY, LAST_START } = await import("../src/lib/intro-gather.ts");
  const size = 8, rgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) if (i % 3 === 0) rgba.set([255, 107, 53, 255], i * 4);
  const box = gatherBox(1920, 1080, true), dots = dotsOf(rgba, size, 1, box, 1920, 1080);
  assert.equal(dots.length, Math.ceil((size * size) / 3));
  for (const d of dots) {
    const [x0, y0] = dotAt(d, 0), [x, y] = dotAt(d, FLY + LAST_START);
    assert.ok(x0 < 0 || x0 > 1920 || y0 < 0 || y0 > 1080, "starts outside");
    assert.ok(Math.abs(x - d.fx) < 1e-6 && Math.abs(y - d.fy) < 1e-6, "landed");
    assert.ok(d.fx >= box.x && d.fx <= box.x + box.side && d.fy >= box.y && d.fy <= box.y + box.side);
  }
});
