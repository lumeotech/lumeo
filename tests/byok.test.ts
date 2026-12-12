import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { aiPost, byok, challengeOf, connect, disconnect, finishConnect, setModel } from "../src/lib/byok.ts";

const g = globalThis as Record<string, unknown>;
const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
type Call = { url: string; init?: { headers?: Record<string, string>; body?: string } };
let calls: Call[], answer: (c: Call) => Response;
const ok = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
const direction = (headline: string) => ({ name: "Plain", headline, support: null, variant: "stack", mood: "calm", why: "Short." });
const reply = (headlines: string[], cost = 0.0102) => ok({ usage: { cost }, choices: [{ message: { content: JSON.stringify({ directions: headlines.map(direction) }) } }] });

beforeEach(() => {
  calls = [];
  g.window = new EventTarget(); g.localStorage = box(); g.sessionStorage = box();
  g.location = { origin: "https://lumeo.test", pathname: "/design", href: "" };
  g.fetch = async (url: string, init?: Call["init"]) => { calls.push({ url, init }); return answer({ url, init }); };
});
async function connected() {
  await connect();
  const q = new URL((g.location as { href: string }).href).searchParams;
  answer = () => ok({ key: "sk-or-test" });
  return { q, back: await finishConnect(`?code=abc&state=${q.get("state")}`) };
}

test("connecting uses PKCE and returns to the page it started from", async () => {
  assert.equal(await challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"); // RFC 7636, appendix B
  const { q, back } = await connected();
  assert.equal(q.get("code_challenge_method"), "S256");
  const sent = JSON.parse(calls[0].init!.body!);
  assert.equal(await challengeOf(sent.code_verifier), q.get("code_challenge"));
  assert.equal(back, "/design");
  assert.equal(byok()!.key, "sk-or-test");
});

test("a code this tab did not ask for is refused and never sent", async () => {
  await connect();
  await assert.rejects(finishConnect("?code=abc&state=someone-else"), /did not start/);
  await assert.rejects(finishConnect("?code=abc&state="), /did not start/);
  assert.equal(calls.length, 0);
  assert.equal(byok(), null);
});

test("the key goes to OpenRouter only, with the chosen model, and the real cost adds up", async () => {
  await connected();
  setModel("anthropic/claude-haiku-5.5");
  calls = [];
  answer = () => reply(["Season 2 is open"]);
  const r = await aiPost("brief", { idea: "Season 2 is open with 40 quests", format: "post-16x9" });
  assert.equal(r.status, 200);
  assert.deepEqual(calls.map((c) => c.url), ["https://openrouter.ai/api/v1/chat/completions"]);
  assert.equal(calls[0].init!.headers!.authorization, "Bearer sk-or-test");
  assert.equal(JSON.parse(calls[0].init!.body!).model, "anthropic/claude-haiku-5.5");
  await aiPost("brief", { idea: "Season 2 is open with 40 quests", format: "post-16x9" });
  const b = byok()!;
  assert.equal(b.calls, 2);
  assert.ok(Math.abs(b.usd - 0.0204) < 1e-9);
});

test("a changed number is refused in the browser too, and its cost still counts", async () => {
  await connected();
  answer = () => reply(["Season 2 has 400 quests"]);
  const r = await aiPost("brief", { idea: "Season 2 is open with 40 quests", format: "post-16x9" });
  assert.equal(r.status, 422);
  assert.equal(byok()!.last, 0.0102);
});

test("without a key, or after disconnecting, the request goes to Lumeo", async () => {
  await connected();
  disconnect();
  calls = [];
  answer = () => ok({ directions: [] });
  await aiPost("brief", { idea: "x" });
  assert.deepEqual(calls.map((c) => c.url), ["/api/ai/brief"]);
});
