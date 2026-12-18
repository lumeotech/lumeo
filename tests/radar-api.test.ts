import assert from "node:assert/strict";
import { test } from "node:test";
import { cardOf } from "../src/lib/radar-card.ts";
import { checkedAfter, CHECK_WINDOW_MS, decodeCursor, encodeCursor, feedPage, MAX_BATCH, parseFeed, parseTokens, resultOf, type Result } from "../src/lib/radar-api.ts";
import type { Checked, Launch, Verdict } from "../src/lib/radar.ts";

const tok = (n: number) => "0x" + n.toString(16).padStart(40, "0");
const NOW = new Date("2026-12-18T12:00:00.000Z");
const row = (n: number, v: Verdict | null, checkedAt: string | null, over: Partial<Checked> = {}): Checked => ({
  token: tok(n), name: `Coin ${n}`, symbol: `C${n}`, logo: null, x: `coin${n}`, site: null, deployer: null, at: "2026-12-18T11:00:00.000Z", via: "pons", verdict: v, checkedAt, ...over,
});
const none = new Map<string, Launch>();
const copy = (n: number, twin = 1): Verdict => ({ call: "copycat", text: "Same logo as $C1 (0x0000…0001), launched earlier by another wallet.", twin: tok(twin) });

test("parseTokens: one or many contracts, lowercased, no repeats, up to 20", () => {
  assert.deepEqual(parseTokens(tok(255).toUpperCase().replace("0X", "0x"), null), { tokens: [tok(255)] });
  assert.deepEqual(parseTokens(null, `${tok(1)}, ${tok(2)},${tok(1)}`), { tokens: [tok(1), tok(2)] });
  assert.deepEqual(parseTokens(tok(3), `${tok(1)},${tok(2)}`), { tokens: [tok(3), tok(1), tok(2)] });
  const many = Array.from({ length: MAX_BATCH }, (_, i) => tok(i + 1));
  assert.equal("tokens" in parseTokens(null, many.join(",")), true);
  assert.match((parseTokens(null, [...many, tok(99)].join(",")) as { error: string }).error, /Up to 20/);
  assert.equal("tokens" in parseTokens(null, [...many, many[0]].join(",")), true, "repeats count once");
  for (const bad of [null, "", " , ", "0x123", "hello", tok(1) + "zz", "0x" + "g".repeat(40)]) assert.ok("error" in parseTokens(bad, null), String(bad));
});

test("resultOf: unknown, pending and checked are told apart, and unknown is never a call", () => {
  const unknown = resultOf(tok(1), null, none, NOW);
  assert.equal(unknown.status, "unknown");
  assert.equal(unknown.call, null);
  assert.equal(unknown.label, null);
  assert.equal(unknown.launchedAt, null);
  assert.match(unknown.reason, /not known yet/);
  const pending = resultOf(tok(2), row(2, null, null), none, NOW);
  assert.equal(pending.status, "pending");
  assert.equal(pending.call, null);
  assert.equal(pending.checkedAt, null);
  assert.equal(pending.ageSeconds, 3600);
  assert.match(pending.reason, /not known yet/);
  // A launch the radar will never check (past its two days) is unknown, not pending forever.
  const old = resultOf(tok(3), row(3, null, null, { at: new Date(NOW.getTime() - CHECK_WINDOW_MS - 1000).toISOString() }), none, NOW);
  assert.equal(old.status, "unknown");
  assert.equal(old.call, null);
  const checked = resultOf(tok(4), row(4, { call: "unclear", text: "It lists no X account and no website." }, "2026-12-18T11:05:00.000Z"), none, NOW);
  assert.equal(checked.status, "checked");
  assert.equal(checked.call, "unconfirmed");
  assert.equal(checked.label, "Not confirmed");
  assert.equal(checked.checkedAt, "2026-12-18T11:05:00.000Z");
  assert.equal(checked.ageSeconds, 3300);
  assert.equal(checked.radarUrl, `https://lumeo.technology/radar?t=${tok(4)}`);
});

test("resultOf: every call, with the reason the /radar page and the widget show, and the original as data", () => {
  const twin: Launch = { token: tok(1), name: "First Coin", symbol: "C1", logo: null, x: "first", site: "https://first.example", deployer: null, at: "2026-12-18T10:00:00.000Z", via: "pons" };
  const c = resultOf(tok(5), row(5, copy(5), "2026-12-18T11:05:00.000Z"), new Map([[tok(1), twin]]), NOW);
  assert.equal(c.call, "copycat");
  assert.equal(c.reason, "Same logo as $C1");
  assert.deepEqual(c.original, { kind: "launch", token: tok(1), name: "First Coin", ticker: "C1", x: "first", site: "https://first.example" });
  const brand = resultOf(tok(6), row(6, { call: "copycat", text: "t", brand: { token: tok(9), name: "Acme" } }, "2026-12-18T11:05:00.000Z"), none, NOW);
  assert.equal(brand.reason, "Uses Acme's name");
  assert.deepEqual(brand.original, { kind: "hub_brand", token: tok(9), name: "Acme", ticker: null, x: null, site: null });
  const lifted = resultOf(tok(7), row(7, { call: "lifted", text: "t", handle: "acme" }, "2026-12-18T11:05:00.000Z"), none, NOW);
  assert.equal(lifted.call, "lifted");
  assert.equal(lifted.reason, "Logo is @acme's picture");
  assert.deepEqual(lifted.original, { kind: "x_account", token: null, name: null, ticker: null, x: "acme", site: null });
  const official = resultOf(tok(8), row(8, { call: "official", text: "t", handle: "coin8" }, "2026-12-18T11:05:00.000Z"), none, NOW);
  assert.equal(official.call, "official");
  assert.equal(official.reason, "@coin8 posts this contract");
  assert.equal(official.original, null);
  // The widget's card says the same thing, word for word.
  for (const r of [row(5, copy(5), "2026-12-18T11:05:00.000Z"), row(6, { call: "copycat", text: "t", brand: { token: tok(9), name: "Acme" } }, "x"), row(7, { call: "lifted", text: "t", handle: "acme" }, "x"), row(8, { call: "official", text: "t", handle: "coin8" }, "x")]) {
    const card = cardOf("x", r, new Map([[tok(1), twin]]));
    assert.ok(card.found);
    assert.equal(resultOf(r.token, r, new Map([[tok(1), twin]]), NOW).reason, card.reason);
  }
});

test("resultOf: no safe word, no money or economics words, in any answer", () => {
  const all: Result[] = [resultOf(tok(1), null, none, NOW), resultOf(tok(2), row(2, null, null), none, NOW), resultOf(tok(3), row(3, copy(3), "2026-12-18T11:05:00.000Z"), none, NOW), resultOf(tok(4), row(4, { call: "official", text: "t" }, "2026-12-18T11:05:00.000Z"), none, NOW)];
  assert.doesNotMatch(JSON.stringify(all), /\bsafe\b|\bsecure\b|\btrusted\b|price|market ?cap|volume|\bbuy\b|\bsell\b|chart|vault|payout|\bpool\b/i);
  assert.deepEqual(all.map((r) => r.call), [null, null, "copycat", "official"]);
});

test("cursor: it round-trips, and anything else is refused", () => {
  const c = { at: "2026-12-18T11:05:00.000Z", token: tok(7) };
  assert.deepEqual(decodeCursor(encodeCursor(c)), c);
  assert.match(encodeCursor(c), /^[A-Za-z0-9_-]+$/);
  for (const bad of ["", "abc", "!!!", btoa("2026-12-18T11:05:00.000Z|0x12"), btoa("nope|" + tok(1)), btoa(`2026-12-18T11:05:00.000Z|${tok(1)}|x`), "a".repeat(200)]) assert.equal(decodeCursor(bad), null, bad);
});

test("parseFeed: calls, limit and since, with their defaults and limits", () => {
  const q = (s: string) => parseFeed(new URLSearchParams(s));
  assert.deepEqual(q(""), { calls: ["official", "lifted", "copycat", "unclear"], limit: 50, since: null });
  assert.deepEqual(q("calls=copycat,lifted&limit=10&since=now"), { calls: ["copycat", "lifted"], limit: 10, since: "now" });
  assert.deepEqual((q("calls=unconfirmed,unclear") as { calls: string[] }).calls, ["unclear"]);
  assert.equal((q("limit=500") as { limit: number }).limit, 100);
  assert.equal((q("limit=0") as { limit: number }).limit, 1);
  const c = { at: "2026-12-18T11:05:00.000Z", token: tok(7) };
  assert.deepEqual((q(`since=${encodeCursor(c)}`) as { since: unknown }).since, c);
  for (const bad of ["calls=safe", "limit=abc", "limit=-1", "since=garbage"]) assert.ok("error" in q(bad), bad);
});

test("feed: polling with the cursor sees every launch once, also for ties and for a launch checked late", () => {
  const T = (m: number, s = 0) => `2026-12-18T12:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.000Z`;
  const v: Verdict = { call: "copycat", text: "t", twin: tok(1) };
  // 1, 2, 3 checked in the same tick (same time): the contract breaks the tie. 4 was launched before 1 but checked after.
  const store: Checked[] = [row(2, v, T(0)), row(1, v, T(0)), row(3, v, T(0)), row(9, { call: "official", text: "t" }, T(0, 1))];
  const seen: string[] = [];
  let cursor: ReturnType<typeof decodeCursor> = { at: "2026-12-18T00:00:00.000Z", token: tok(0) }; // a bot that started before any of them
  const poll = (limit: number, calls = ["copycat" as const]) => {
    const rows = checkedAfter(store, cursor, [...calls], limit), page = feedPage(rows, none, limit, cursor);
    seen.push(...page.items.map((i) => i.token));
    cursor = decodeCursor(page.nextCursor!) ?? cursor;
    return page;
  };
  const p1 = poll(2);
  assert.equal(p1.items.length, 2);
  assert.equal(p1.hasMore, true);
  store.push(row(4, v, T(1)), row(5, v, T(1)));
  store.push(row(0, v, T(2), { at: "2026-12-18T09:00:00.000Z" }));
  while (poll(2).hasMore) { /* drain */ }
  const idle = poll(2);
  assert.equal(idle.items.length, 0);
  assert.equal(idle.hasMore, false);
  assert.deepEqual(decodeCursor(idle.nextCursor!), cursor, "no news: the cursor stays where it was");
  assert.deepEqual(seen, [tok(1), tok(2), tok(3), tok(4), tok(5), tok(0)], "in the order they were checked");
  assert.equal(new Set(seen).size, seen.length, "no launch twice");
  assert.equal(seen.length, 6, "no launch lost");
});

test("feed: without a cursor it starts at the newest, and the answer has no age so a quiet poll is the same body", () => {
  const v: Verdict = { call: "copycat", text: "t" };
  const store = Array.from({ length: 5 }, (_, i) => row(i + 1, v, `2026-12-18T12:0${i}:00.000Z`));
  const rows = checkedAfter(store, null, ["copycat"], 3);
  assert.deepEqual(rows.map((r) => r.token), [tok(3), tok(4), tok(5)]);
  const page = feedPage(rows, none, 3, null);
  assert.equal(page.hasMore, true);
  assert.ok(page.items.every((i) => !("ageSeconds" in i)));
  assert.equal(checkedAfter(store, null, ["official"], 3).length, 0, "other calls are left out");
  assert.deepEqual(feedPage([], none, 3, null), { items: [], nextCursor: null, hasMore: false });
});
