import { test } from "node:test";
import assert from "node:assert/strict";
import { activeBuilders, changesUrl, clean, tokenOf } from "../src/lib/hey.ts";

const ev = (slug: string, at: string, more: Record<string, unknown> = {}) => ({
  op: "upsert", countsAsBuilding: true, occurredAt: at, project: { slug, name: slug.toUpperCase() }, summary: `ship of ${slug} at ${at}`,
  evidence: [{ url: `https://github.com/${slug}/app` }], ...more,
});

test("activeBuilders groups counted ships by project, most ships then newest first", () => {
  const out = activeBuilders([
    ev("orbit", "2026-12-10T00:00:00Z"),
    ev("orbit", "2026-12-15T00:00:00Z", { summaryCurrent: "v2.0 | now" }),
    ev("arrow", "2026-12-17T00:00:00Z"),
    ev("lumeo", "2026-12-17T00:00:00Z"),
    ev("quiet", "2026-12-16T00:00:00Z", { countsAsBuilding: undefined }),
    { id: "x", op: "retract", recordedAt: "2026-12-17T00:00:00Z" },
    ev("Bad Slug", "2026-12-16T00:00:00Z"),
    ev("undated", "never"),
  ], ["lumeo"]);
  assert.deepEqual(out.map((b) => [b.slug, b.ships]), [["orbit", 2], ["arrow", 1]]);
  assert.equal(out[0].lastShip, "2026-12-15T00:00:00Z");
  assert.equal(out[0].latest, "v2.0 now"); // the newest ship's words, made table-safe
  assert.equal(out[0].page, "https://heyresearch.xyz/project/orbit");
});

test("activeBuilders keeps only https evidence links", () => {
  const [b] = activeBuilders([ev("orbit", "2026-12-15T00:00:00Z", { evidence: [{ url: "javascript:alert(1)" }] })]);
  assert.equal(b.evidence, null);
});

test("clean strips control and markup characters and caps the length", () => {
  assert.equal(clean("a\n<b>|`c`\u0007"), "a b c");
  assert.equal(clean("x".repeat(120), 10).length, 10);
});

test("tokenOf reads a Robinhood Chain token only", () => {
  const addr = "0x5Be717BedBd31BE918E7bA830dA24b851055454d";
  assert.equal(tokenOf({ identity: { token: { chainId: 4663, contractAddress: addr } } }), addr.toLowerCase());
  assert.equal(tokenOf({ identity: { token: { chainId: 8453, contractAddress: addr } } }), null);
  assert.equal(tokenOf({ identity: { token: { chainId: 4663, contractAddress: "0xnope" } } }), null);
  assert.equal(tokenOf(null), null);
});

test("changesUrl asks for Robinhood Chain build events and pages back with before", () => {
  const u = new URL(changesUrl(new Date("2026-12-04T00:00:00Z"), "YzIuMQ=="));
  assert.equal(u.origin + u.pathname, "https://heyresearch.xyz/api/changes");
  assert.equal(u.searchParams.get("chain"), "4663");
  assert.equal(u.searchParams.get("domain"), "build");
  assert.equal(u.searchParams.get("since"), "2026-12-04T00:00:00.000Z");
  assert.equal(u.searchParams.get("before"), "YzIuMQ==");
});
