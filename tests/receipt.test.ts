import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { makeReceipt, sha256Hex, shortHash, verifyReceipt } from "../src/lib/receipt.ts";

const bytes = new TextEncoder().encode("a rendered file, byte for byte");
const blob = new Blob([bytes], { type: "image/png" });
const layout = { id: "post-16x9-stack-3", variant: "stack", format: "post-16x9", width: 1600, height: 900, checks: [{ name: "Text contrast", pass: true }] };

test("the receipt hash is the same SHA-256 that sha256sum prints for the file", async () => {
  const r = await makeReceipt({ file: "a.png", blob, layout, kit: { name: "Midnight", colors: ["#0d1b2a", "#3DDC97", "#F2F5FA"], logoSrc: "/kits/midnight.svg" }, background: { source: "drawn", style: "glow", seed: 3 }, now: new Date("2026-12-08T00:00:00Z") });
  assert.equal(r.sha256, createHash("sha256").update(bytes).digest("hex"));
  assert.equal(r.bytes, bytes.length);
  assert.equal(r.type, "image/png");
  assert.deepEqual(r.kit.colors, ["#0D1B2A", "#3DDC97", "#F2F5FA"]);
  assert.equal(r.kit.logoSha256, await sha256Hex("/kits/midnight.svg"));
  assert.equal(r.created, "2026-12-08T00:00:00.000Z");
  assert.ok(!JSON.stringify(r).includes("midnight.svg\""), "the logo itself is not in the receipt");
});

test("a file verifies against its receipt; one changed byte does not", async () => {
  const r = await makeReceipt({ file: "a.png", blob, layout, kit: { name: "k", colors: [], logoSrc: null }, background: { source: "gpu", job: null, sha256: null } });
  assert.equal(await verifyReceipt(r, bytes), true);
  const changed = bytes.slice(); changed[3] ^= 1;
  assert.equal(await verifyReceipt(r, changed), false);
  assert.match(shortHash(r.sha256), /^[0-9a-f]{8}…[0-9a-f]{8}$/);
});
