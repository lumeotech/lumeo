import assert from "node:assert/strict";
import { test } from "node:test";
import { handleMcp, imageUrl, queryToArgs, toV1Body, type McpDeps } from "../src/lib/api/mcp.ts";
import { parseRequest, planRequest } from "../src/lib/api/v1.ts";
import type { HubKit } from "../src/lib/hub.ts";
import { AskError, type Answer } from "../src/lib/brand-check.ts";

const HUB: HubKit = { name: "Orbit", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA", "#5B8CFF"], useExtra: false, display: "display", body: "mono", logo: { src: "", aspect: 1, name: "" } };
const ANSWER: Answer = {
  ask: { kind: "ticker", symbol: "ORB" }, tone: "good", title: "One contract uses $ORB", detail: "It is named on its own website (orbit.xyz).", checkedAt: "2026-12-13T00:00:00Z",
  tokens: [{ token: "0x" + "a1".repeat(20), name: "Orbit", symbol: "ORB", verdict: "named", why: "The token lists orbit.xyz.", website: "orbit.xyz", x: "orbit", xOnSite: true, unread: false, hub: true }],
};
const deps: McpDeps = { origin: "https://lumeo.test", hubKit: async (s) => (s === "orbit" ? HUB : null), brandCheck: async (q) => { if (q !== "$ORB") throw new AskError("Paste a contract."); return ANSWER; } };
const rpc = (method: string, params?: unknown, id: number | undefined = 1) => handleMcp({ jsonrpc: "2.0", id, method, params }, deps);
const call = async (name: string, args: Record<string, unknown>) => (await rpc("tools/call", { name, arguments: args }))!.result as { content: { text: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };

test("initialize names the server and agrees on a protocol version", async () => {
  const r = (await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }))!.result as Record<string, unknown>;
  assert.equal(r.protocolVersion, "2025-06-18");
  assert.deepEqual(r.capabilities, { tools: {} });
  assert.equal((r.serverInfo as { name: string }).name, "lumeo");
  const odd = (await rpc("initialize", { protocolVersion: "1999-01-01" }))!.result as { protocolVersion: string };
  assert.equal(odd.protocolVersion, "2025-11-25", "an unknown version gets the newest one we speak");
});

test("notifications get no reply, unknown methods and tools are JSON-RPC errors", async () => {
  assert.equal(await handleMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, deps), null);
  assert.equal((await rpc("nope"))!.error!.code, -32601);
  assert.equal((await rpc("tools/call", { name: "nope" }))!.error!.code, -32602);
  assert.equal((await handleMcp([{ jsonrpc: "2.0", id: 1, method: "ping" }], deps))!.error!.code, -32600);
  assert.deepEqual((await rpc("ping"))!.result, {});
});

test("check_brand answers with the verdict and the contract; a bad question comes back as a tool error", async () => {
  const r = await call("check_brand", { query: "$ORB" });
  assert.match(r.content[0].text, /One contract uses \$ORB[\s\S]*0xa1a1[\s\S]*safety check or advice to buy/);
  assert.equal((r.structuredContent as { tone: string }).tone, "good");
  assert.deepEqual([(await call("check_brand", {})).isError, (await call("check_brand", {})).content[0].text], [true, "Paste a contract."]);
});

test("tools/list has the four tools, each with an object schema", async () => {
  const { tools } = (await rpc("tools/list"))!.result as { tools: { name: string; inputSchema: { type: string } }[] };
  assert.deepEqual(tools.map((t) => t.name), ["list_kits", "make_post", "check_post", "check_brand"]);
  for (const t of tools) assert.equal(t.inputSchema.type, "object");
});

test("list_kits lists kits, templates and formats", async () => {
  const r = await call("list_kits", {});
  const s = r.structuredContent as { kits: { id: string }[]; templates: unknown[]; formats: unknown[] };
  assert.ok(s.kits.some((k) => k.id === "midnight"));
  assert.ok(s.templates.length >= 5 && s.formats.length >= 5);
  assert.match(r.content[0].text, /midnight/);
});

test("make_post returns an image link and six passing checks; the link redraws that layout", async () => {
  const r = await call("make_post", { text: "Orbit 2.0 is live: sync is 40% faster", kit: "midnight", format: "square" });
  assert.ok(!r.isError, r.content[0].text);
  const s = r.structuredContent as { image: string; layout: string; checks: { pass: boolean }[] };
  assert.equal(s.checks.length, 6);
  assert.ok(s.checks.every((c) => c.pass));
  const u = new URL(s.image);
  assert.equal(u.origin + u.pathname, "https://lumeo.test/api/v1/image");
  assert.equal(u.searchParams.get("layout"), s.layout);
  assert.match(r.content[0].text, /Image: https:\/\/lumeo\.test\/api\/v1\/image\?/);
  // What GET /api/v1/image does with the link: the same layout, passing, figures intact.
  const { body } = await toV1Body(queryToArgs(u.searchParams), deps);
  const l = planRequest(parseRequest({ ...body, include: ["svg"] })).layouts.find((x) => x.id === s.layout)!;
  assert.ok(l.pass && l.svg!.includes("40%"));
});

test("make_post uses a Hub's own kit and a template's sentence", async () => {
  const r = await call("make_post", { hub: "orbit", template: "release" });
  assert.ok(!r.isError, r.content[0].text);
  const s = r.structuredContent as { image: string; parsed: { headline: string } };
  assert.match(s.parsed.headline, /New release/);
  const q = new URL(s.image).searchParams;
  assert.equal(q.get("hub"), "orbit");
  assert.equal(q.get("colors"), null, "the hub is looked up again, its colors are not copied into the link");
  const own = await call("make_post", { text: "Weekend update: v2 is live", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"] });
  assert.equal(new URL((own.structuredContent as { image: string }).image).searchParams.get("colors"), "0E1B3D,3DDC97,F2F5FA");
});

test("bad input comes back as a tool error that says what to send", async () => {
  assert.match((await call("make_post", { text: "Hello" })).content[0].text, /give a kit/);
  assert.match((await call("make_post", { text: "Hello", hub: "missing" })).content[0].text, /no published Lumeo Hub/);
  assert.match((await call("make_post", { text: "Hello", kit: "midnight", hub: "orbit" })).content[0].text, /kit or hub, not both/);
  assert.match((await call("make_post", { text: "Hello", kit: "nope" })).content[0].text, /kit: one of/);
  assert.equal((await call("make_post", { text: "Hello", kit: "nope" })).isError, true);
});

test("check_post reports how many layouts pass and why the others fail", async () => {
  const r = await call("check_post", { text: "Orbit 2.0 is live: sync is 40% faster", kit: "paper" });
  const s = r.structuredContent as { passing: number; layouts: { pass: boolean; checks: unknown[] }[] };
  assert.ok(s.passing >= 1);
  assert.ok(s.layouts.every((l) => l.checks.length === 6));
  assert.match(r.content[0].text, /of \d+ layouts pass all six checks/);
  // Low contrast colors: nothing passes, and make_post refuses to hand out an image.
  const grey = { text: "Orbit 2.0 is live", colors: ["#777777", "#787878", "#797979"] };
  assert.equal(((await call("check_post", grey)).structuredContent as { passing: number }).passing, 0);
  const made = await call("make_post", grey);
  assert.equal(made.isError, true);
  assert.match(made.content[0].text, /no image was made/);
});

test("imageUrl and queryToArgs round-trip the fields", () => {
  const u = new URL(imageUrl("https://x.test", { text: "A: b", format: "story", kit: "neon", style: "mesh", seed: 5 }, null, "story-stack-5"));
  assert.deepEqual(queryToArgs(u.searchParams), { text: "A: b", format: "story", kit: "neon", style: "mesh", seed: 5 });
});

test("every refusal names the failed check, also when the words fit no layout at all", async () => {
  const long = "We are opening our new office in Austin, Texas next month and hiring engineers, designers and support leads for every team we have today";
  const cases: [string, string, RegExp][] = [
    ["The new mobile app is open to every workspace on the free plan", "x-banner", /- Text limits: FAIL \(headline 62\/48 characters\)$/],
    [long, "x-banner", /- Text limits: FAIL \(headline 136\/48 characters\)$/],
    ["W".repeat(30), "square", /- Text limits: FAIL \(headline 30\/48 characters, but the words are too wide to fit at a readable size\)$/],
  ];
  for (const [text, format, reason] of cases) {
    const made = await call("make_post", { text, kit: "midnight", format });
    assert.equal(made.isError, true);
    assert.match(made.content[0].text, reason);
    assert.match((await call("check_post", { text, kit: "midnight", format })).content[0].text, reason);
  }
});
