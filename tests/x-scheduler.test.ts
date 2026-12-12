import assert from "node:assert/strict";
import { test } from "node:test";
import { afterError, backoffMs, canceled, cleanPosts, DEFAULT_GAP_MS, edited, fromWibInput, HOUR, MAX_TRIES, newItem, nextDue, suggestSlot, toWibInput, type XItem } from "../src/lib/x-queue.ts";
import { houseWarnings, X_LIMIT, xLength } from "../src/lib/x-text.ts";
import { xApi } from "../src/server/x/api.ts";
import { authorizeUrl, challengeOf, needsRefresh, open, pkcePair, seal, stateOk, STATE_TTL_MS, type XConfig } from "../src/server/x/oauth.ts";
import { accessToken, runXTick } from "../src/server/x/runner.ts";
import { callback, change, connect, disconnect, isFail, mediaChunk, queue, CHUNK_BYTES } from "../src/server/x/service.ts";
import { memoryStore, type XStore } from "../src/server/x/store.ts";
import { mockX } from "./helpers/x-mock.ts";

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).map((_, i) => i * 7)));
const CA = "0x5be717bedbd31be918e7ba830da24b851055454d";
const cfg: XConfig = { clientId: "cid", clientSecret: "csecret", tokenKey: KEY, redirectUri: "https://lumeo.test/api/x/callback", authorizeUrl: "https://x.com/i/oauth2/authorize", apiBase: "https://api.x.test" };
const T0 = Date.parse("2026-12-12T13:00:00Z"); // 20:00 WIB

// ---------- character counter ----------

test("counter: plain text counts 1 per char, URLs 23, emoji and CJK 2", () => {
  assert.equal(xLength("hello"), 5);
  assert.equal(xLength("see https://lumeo.technology/studio?x=1"), 4 + 23);
  assert.equal(xLength("lumeo.technology"), 23);
  assert.equal(xLength("go to lumeo.technology."), 6 + 23 + 1);
  assert.equal(xLength("👍"), 2);
  assert.equal(xLength("👨‍👩‍👧"), 2, "a ZWJ family is one emoji");
  assert.equal(xLength("日本"), 4);
  assert.equal(xLength("café"), 4);
  assert.equal(xLength("a".repeat(X_LIMIT)), X_LIMIT);
});

// ---------- house-rule warnings ----------

test("warnings: URL and CA in the main post, hashtags and emoji anywhere; replies may hold links and the CA", () => {
  const rules = (posts: string[]) => houseWarnings(posts, CA).map((w) => `${w.post}:${w.rule}`);
  assert.deepEqual(rules(["Brand in the browser.", `CA ${CA} https://lumeo.technology`]), []);
  assert.deepEqual(rules(["Try lumeo.technology now", "ok"]), ["0:url"]);
  assert.deepEqual(rules([`CA: ${CA.toUpperCase().replace("0X", "0x")}`]), ["0:ca"]);
  assert.deepEqual(rules(["Shipping #buildinpublic", "nice 🚀"]), ["0:hashtag", "1:emoji"]);
  assert.deepEqual(rules(["Item #1 and C# are not tags", "x"]), [], "a number or C# is not a hashtag");
  assert.deepEqual(rules(["a".repeat(281)]), ["0:length"]);
});

// ---------- PKCE and state ----------

test("PKCE: S256 challenge matches RFC 7636's example, verifiers are fresh, the URL carries every param", async () => {
  assert.equal(await challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  const a = await pkcePair(), b = await pkcePair();
  assert.notEqual(a.verifier, b.verifier);
  assert.match(a.verifier, /^[A-Za-z0-9_-]{43}$/);
  const u = new URL(authorizeUrl(cfg, "st", a.challenge));
  assert.equal(u.origin + u.pathname, "https://x.com/i/oauth2/authorize");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("code_challenge"), a.challenge);
  assert.equal(u.searchParams.get("scope"), "tweet.read tweet.write users.read media.write offline.access");
  assert.equal(u.searchParams.get("redirect_uri"), cfg.redirectUri);
});

test("state: exact match, one use, under 10 minutes", async () => {
  assert.equal(stateOk({ state: "abc", at: T0 }, "abc", T0 + 1000), true);
  assert.equal(stateOk({ state: "abc", at: T0 }, "abd", T0), false);
  assert.equal(stateOk({ state: "abc", at: T0 }, "abc", T0 + STATE_TTL_MS + 1), false);
  assert.equal(stateOk(null, "abc", T0), false);
  assert.equal(stateOk({ state: "abc", at: T0 }, null, T0), false);

  const store = memoryStore();
  const x = mockX();
  const { url } = await connect(store, cfg, T0);
  const state = new URL(url).searchParams.get("state")!;
  const forged = await callback(store, xApi(cfg, x.fetch), cfg, new URLSearchParams({ state: "forged", code: "good-code" }), T0);
  assert.equal(isFail(forged) && forged.status, 403);
  const ok = await callback(store, xApi(cfg, x.fetch), cfg, new URLSearchParams({ state, code: "good-code" }), T0 + 1000);
  assert.deepEqual(ok, { username: "lumeotech" });
  const replay = await callback(store, xApi(cfg, x.fetch), cfg, new URLSearchParams({ state, code: "good-code" }), T0 + 2000);
  assert.equal(isFail(replay) && replay.status, 403, "a state works once");
  const tokenCall = x.calls.find((c) => c.path === "/2/oauth2/token")!;
  assert.equal(tokenCall.auth, `Basic ${btoa("cid:csecret")}`);
  assert.match(tokenCall.body, /code_verifier=[A-Za-z0-9_-]{43}/);
});

// ---------- tokens ----------

test("tokens are stored encrypted, and refreshed (rotated) before they run out", async () => {
  const sealed = await seal("secret-token", KEY);
  assert.ok(!sealed.includes("secret-token"));
  assert.notEqual(sealed, await seal("secret-token", KEY), "fresh IV each time");
  assert.equal(await open(sealed, KEY), "secret-token");
  await assert.rejects(open(sealed, btoa(String.fromCharCode(...new Uint8Array(32)))));

  const store = memoryStore();
  const x = mockX();
  const api = xApi(cfg, x.fetch);
  const { url } = await connect(store, cfg, T0);
  await callback(store, api, cfg, new URLSearchParams({ state: new URL(url).searchParams.get("state")!, code: "good-code" }), T0);
  const acct = (await store.account())!;
  assert.ok(!JSON.stringify(acct).includes("access-1") && !JSON.stringify(acct).includes("refresh-1"));

  assert.equal(await accessToken(store, api, acct, KEY, Date.now()), "access-1", "still fresh: no refresh");
  assert.equal(x.refreshes, 0);
  assert.equal(needsRefresh(acct, acct.expiresAt - 60_000), true);
  assert.equal(await accessToken(store, api, acct, KEY, acct.expiresAt), "access-2");
  const after = (await store.account())!;
  assert.equal(await open(after.refreshEnc!, KEY), "refresh-2", "the rotated refresh token is kept");
});

// ---------- queue state machine ----------

const item = (over: Partial<XItem> = {}): XItem => ({ ...newItem("i1", "idem-0001", T0, [{ text: "hi", media: [] }], T0 - HOUR), ...over });

test("queue: edit and cancel only before posting; a failed item edits back to the queue", () => {
  assert.equal(typeof edited(item({ status: "posting" }), { runAt: T0 }, T0), "string");
  assert.equal(typeof canceled(item({ status: "posted" }), T0), "string");
  assert.equal((canceled(item(), T0) as XItem).status, "canceled");
  const back = edited(item({ status: "failed", attempts: 5, error: "x" }), { runAt: T0 + HOUR }, T0) as XItem;
  assert.equal(back.status, "queued");
  assert.equal(back.attempts, 0);
  assert.equal(back.nextTryAt, T0 + HOUR);
  const half = item({ status: "failed", progress: { tweetIds: ["1"], media: {} } });
  assert.equal(typeof edited(half, { posts: [{ text: "new", media: [] }] }, T0), "string", "a started thread keeps its text");
});

test("queue: retries back off, stop after MAX_TRIES, and never retry what may have posted", () => {
  assert.deepEqual([1, 2, 3, 4].map(backoffMs), [5, 15, 45, 135].map((m) => m * 60_000));
  let i = item({ status: "posting" });
  for (let k = 1; k < MAX_TRIES; k++) {
    i = afterError(i, "503", T0, { retry: true });
    assert.equal(i.status, "queued");
    assert.equal(i.nextTryAt, T0 + backoffMs(k));
    i = { ...i, status: "posting" };
  }
  assert.equal(afterError(i, "503", T0, { retry: true }).status, "failed");
  assert.equal(afterError(item(), "timeout", T0, { retry: false }).status, "failed");
  assert.equal(afterError(item(), "429", T0, { retry: true, retryAfterMs: HOUR }).nextTryAt, T0 + HOUR, "X's retry-after wins when longer");
});

test("queue: due order, posts check, WIB input and the 20:00-23:00 WIB suggestion", () => {
  const a = item({ id: "a", runAt: T0 + 1 }), b = item({ id: "b", runAt: T0 }), later = item({ id: "c", runAt: T0 + HOUR });
  assert.equal(nextDue([a, b, later], T0 + 10)?.id, "b");
  assert.equal(nextDue([item({ status: "queued", nextTryAt: T0 + HOUR })], T0), null, "waits out its backoff");
  assert.equal(nextDue([item({ status: "posting", leaseUntil: T0 - 1 })], T0)?.id, "i1", "a dead lease is picked up again");
  assert.equal(typeof cleanPosts([]), "string");
  assert.equal(typeof cleanPosts([{ text: "", media: [] }]), "string");
  assert.equal(typeof cleanPosts([{ text: "x", media: ["../etc"] }]), "string");
  assert.deepEqual(cleanPosts([{ text: "a\r\nb", media: [] }]), [{ text: "a\nb", media: [] }]);
  assert.equal(fromWibInput("2026-12-12T20:00"), T0);
  assert.equal(toWibInput(T0), "2026-12-12T20:00");
  assert.equal(fromWibInput("tonight"), null);
  // 19:00 WIB now: first slot is 20:00 WIB today; with that taken and a 3 h gap, 23:00 WIB.
  assert.equal(suggestSlot([], T0 - HOUR, DEFAULT_GAP_MS), T0);
  assert.equal(suggestSlot([item({ runAt: T0 })], T0 - HOUR, DEFAULT_GAP_MS), T0 + 3 * HOUR);
});

// ---------- the local flow, X mocked ----------

async function connected(x = mockX()) {
  const store = memoryStore();
  const api = xApi(cfg, x.fetch);
  const { url } = await connect(store, cfg, Date.now());
  await callback(store, api, cfg, new URLSearchParams({ state: new URL(url).searchParams.get("state")!, code: "good-code" }), Date.now());
  return { store, api, x };
}
const tick = (store: XStore, api: ReturnType<typeof xApi>, now: number, budget = 25_000) =>
  runXTick({ store, api, tokenKey: KEY, now: () => now, sleep: async () => {}, waitBudgetMs: budget });

async function upload(store: XStore, id: string, mime: string, size: number) {
  for (let i = 0; i * CHUNK_BYTES < size; i++) {
    const len = Math.min(CHUNK_BYTES, size - i * CHUNK_BYTES);
    const r = await mediaChunk(store, { id, mime, size, index: i }, new Uint8Array(len).fill(i + 1), Date.now());
    assert.ok(!isFail(r), JSON.stringify(r));
  }
}

test("flow: connect, attach a PNG, queue a thread, the cron posts it in order with the link in the reply", async () => {
  const { store, api, x } = await connected();
  await upload(store, "media-png-1", "image/png", 1000);
  const now = Date.now();
  const body = { idem: "compose-0001", runAt: now + HOUR, posts: [{ text: "Brand in the browser.", media: ["media-png-1"] }, { text: "https://lumeo.technology", media: [] }] };
  const queued = (await queue(store, body, now, "item-1")) as XItem;
  assert.equal(queued.status, "queued");

  assert.deepEqual(await tick(store, api, now), { idle: "nothing due" }, "not yet");
  const out = await tick(store, api, now + HOUR);
  assert.deepEqual(out, { posted: ["1000", "1001"], itemId: "item-1" });
  assert.deepEqual(x.tweets, [
    { id: "1000", text: "Brand in the browser.", media: ["m1"], replyTo: undefined },
    { id: "1001", text: "https://lumeo.technology", media: undefined, replyTo: "1000" },
  ]);
  const done = (await store.item("item-1"))!;
  assert.equal(done.status, "posted");
  assert.deepEqual(done.progress.tweetIds, ["1000", "1001"]);
  assert.equal(await store.media("media-png-1"), null, "media is deleted once posted");
  assert.ok(x.calls.every((c) => !c.path.startsWith("/2/") || c.path.startsWith("/2/oauth2") || c.auth === "Bearer access-1"));
  assert.deepEqual(await tick(store, api, now + 2 * HOUR), { idle: "nothing due" }, "never posts twice");
});

test("idempotency: the same compose sent twice files one item; two ticks can't both claim it", async () => {
  const { store, api, x } = await connected();
  const now = Date.now();
  const body = { idem: "compose-0002", runAt: now, posts: [{ text: "once", media: [] }] };
  const a = (await queue(store, body, now, "item-a")) as XItem;
  const b = (await queue(store, body, now, "item-b")) as XItem;
  assert.equal(a.id, b.id);
  assert.equal((await store.items(10)).length, 1);
  assert.equal(await store.claim(a.id, now, now + 60_000), true);
  assert.equal(await store.claim(a.id, now, now + 60_000), false, "the lease holds");
  assert.deepEqual(await tick(store, api, now), { idle: "nothing due" });
  assert.equal(x.tweets.length, 0);
});

test("video: chunked upload, waits for processing across ticks, then posts", async () => {
  const { store, api, x } = await connected(mockX({ processingPolls: 3 }));
  const size = CHUNK_BYTES * 2 + 10;
  await upload(store, "media-mp4-1", "video/mp4", size);
  const now = Date.now();
  await queue(store, { idem: "compose-0003", runAt: now, posts: [{ text: "update", media: ["media-mp4-1"] }] }, now, "vid");
  const first = await tick(store, api, now, 1500); // budget for one poll only
  assert.deepEqual(first, { waiting: "X is still processing media-mp4-1", itemId: "vid" });
  assert.equal(x.calls.filter((c) => c.path.endsWith("/append")).map((c) => c.body).join(","), "form:0,form:1,form:2");
  assert.equal((await store.item("vid"))!.status, "posting");
  assert.deepEqual(await tick(store, api, now + 10_000), { idle: "nothing due" }, "lease not over yet");
  const second = await tick(store, api, now + 60_000);
  assert.deepEqual(second, { posted: ["1000"], itemId: "vid" });
  assert.equal(x.calls.filter((c) => c.path === "/2/media/upload/initialize").length, 1, "uploaded once");
  assert.match(x.calls.find((c) => c.path === "/2/media/upload/initialize")!.body, /"media_category":"tweet_video"/);
});

test("errors: 503 on media retries with backoff; a post with no answer fails without retry; a thread resumes", async () => {
  const { store, api, x } = await connected();
  const now = Date.now();
  await upload(store, "media-png-2", "image/png", 500);
  await queue(store, { idem: "compose-0004", runAt: now, posts: [{ text: "a", media: ["media-png-2"] }, { text: "b", media: [] }] }, now, "e1");

  x.fail["POST /2/media/upload/initialize"] = { status: 503, times: 1 };
  const r1 = await tick(store, api, now);
  assert.ok("error" in r1);
  let it = (await store.item("e1"))!;
  assert.equal(it.status, "queued");
  assert.equal(it.nextTryAt, now + backoffMs(1));

  // Main post goes out, the reply gets no answer: failed, and not retried by itself.
  x.fail["POST /2/tweets"] = { status: 0, times: 0 };
  let posts = 0;
  const realFetch = x.fetch;
  const flaky = (async (u: RequestInfo | URL, init?: RequestInit) => (String(u).endsWith("/2/tweets") && ++posts === 2 ? Promise.reject(new TypeError("socket hang up")) : realFetch(u, init))) as typeof fetch;
  const api2 = xApi(cfg, flaky);
  const r2 = await tick(store, api2, it.nextTryAt);
  assert.ok("error" in r2 && /Not retried/.test(r2.error));
  it = (await store.item("e1"))!;
  assert.equal(it.status, "failed");
  assert.deepEqual(it.progress.tweetIds, ["1000"]);
  assert.deepEqual(await tick(store, api, it.nextTryAt + HOUR), { idle: "nothing due" }, "failed stays failed");

  // The owner checks the profile and presses Retry: only the reply posts, as a reply to the main post.
  const back = await change(store, { action: "retry", id: "e1" }, now);
  assert.equal((back as XItem).status, "queued");
  const r3 = await tick(store, api, Date.now() + HOUR);
  assert.ok("posted" in r3);
  assert.deepEqual(x.tweets.map((t) => [t.text, t.replyTo]), [["a", undefined], ["b", "1000"]]);
});

test("gap: a new main post waits for the minimum gap after the last one", async () => {
  const { store, api } = await connected();
  const now = Date.now();
  await queue(store, { idem: "compose-0005", runAt: now, posts: [{ text: "one", media: [] }] }, now, "g1");
  await queue(store, { idem: "compose-0006", runAt: now, posts: [{ text: "two", media: [] }] }, now, "g2");
  assert.ok("posted" in (await tick(store, api, now)));
  const held = await tick(store, api, now + HOUR);
  assert.ok("held" in held && held.until === now + DEFAULT_GAP_MS);
  await store.setGapMs(HOUR / 2);
  assert.ok("posted" in (await tick(store, api, now + HOUR)), "the owner's gap applies");
});

test("service answers: an item is never mistaken for a failure", () => {
  assert.equal(isFail(newItem("i", "idem-0009", 0, [{ text: "x", media: [] }], 0)), false);
  assert.equal(isFail({ error: "no", status: 400 }), true);
});

test("edit and cancel through the service; a posting item can't change", async () => {
  const { store } = await connected();
  const now = Date.now();
  await queue(store, { idem: "compose-0007", runAt: now + HOUR, posts: [{ text: "draft", media: [] }] }, now, "c1");
  const e = (await change(store, { action: "edit", id: "c1", runAt: now + 2 * HOUR, posts: [{ text: "final", media: [] }] }, now)) as XItem;
  assert.equal(e.posts[0].text, "final");
  assert.equal(e.runAt, now + 2 * HOUR);
  await store.claim("c1", now + 3 * HOUR, now + 4 * HOUR);
  const refused = await change(store, { action: "cancel", id: "c1" }, now);
  assert.ok(isFail(refused) && refused.status === 409);
  const missing = await queue(store, { idem: "compose-0008", runAt: now, posts: [{ text: "x", media: ["not-uploaded-1"] }] }, now, "c2");
  assert.ok(isFail(missing));
  await upload(store, "media-mix-png", "image/png", 10);
  await upload(store, "media-mix-mp4", "video/mp4", 10);
  const mixed = await queue(store, { idem: "compose-0010", runAt: now, posts: [{ text: "x", media: ["media-mix-png", "media-mix-mp4"] }] }, now, "c3");
  assert.ok(isFail(mixed) && /one video/.test(mixed.error), "X takes no video next to images");
});

test("media chunks: type, size and chunk lengths are checked", async () => {
  const store = memoryStore();
  const bad = (h: Parameters<typeof mediaChunk>[1], len: number) => mediaChunk(store, h, new Uint8Array(len), 0).then((r) => isFail(r));
  assert.equal(await bad({ id: "media-0001", mime: "text/html", size: 10, index: 0 }, 10), true);
  assert.equal(await bad({ id: "media-0001", mime: "image/png", size: 6 * 1024 * 1024, index: 0 }, CHUNK_BYTES), true, "images up to 5 MB");
  assert.equal(await bad({ id: "media-0001", mime: "video/mp4", size: 49 * 1024 * 1024, index: 0 }, CHUNK_BYTES), true);
  assert.equal(await bad({ id: "media-0001", mime: "image/png", size: 10, index: 0 }, 9), true);
  assert.equal(await bad({ id: "media-0001", mime: "video/mp4", size: CHUNK_BYTES + 5, index: 1 }, 5), true, "chunk 0 first");
  assert.equal(await bad({ id: "media-0001", mime: "image/png", size: 10, index: 0 }, 10), false);
});

test("disconnect revokes both tokens at X and deletes them, even when X refuses", async () => {
  const { store, api, x } = await connected();
  const out = await disconnect(store, api, (s) => open(s, KEY));
  assert.deepEqual(x.revoked, ["refresh-1", "access-1"]);
  assert.equal(out.revoked, true);
  assert.equal(await store.account(), null);

  const two = await connected();
  two.x.fail["POST /2/oauth2/revoke"] = { status: 500, times: 2 };
  const out2 = await disconnect(two.store, two.api, (s) => open(s, KEY));
  assert.equal(out2.revoked, false);
  assert.equal(await two.store.account(), null, "deleted here anyway");
  assert.deepEqual(await tick(two.store, two.api, Date.now()), { idle: "X is not connected" });
});
