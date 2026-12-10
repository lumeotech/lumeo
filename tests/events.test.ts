import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanEvent, MAX_BYTES } from "../src/lib/events.ts";

/** What the studio sends after a download (src/components/Studio.tsx), at its largest. */
const studio = () => ({
  v: 1, kind: "download", format: "post-16x9", variants: ["stack", "center", "panel", "stack", "center", "panel", "stack", "center"],
  shown: Array.from({ length: 8 }, () => Array.from({ length: 12 }, () => 0.123456789012345)),
  chosen: 2, edited: true, edits: Array.from({ length: 8 }, () => ({ kind: "headline", dx: -0.0123456789, dy: 0.0234567891, k: 1.123456789 })),
  fonts: ["display", "text"], colors: 4, textLength: 120, figures: 2,
});

test("events: what the studio sends is kept, and fits the size cap", () => {
  const e = studio();
  assert.deepEqual(cleanEvent(e), e);
  assert.ok(JSON.stringify(e).length < MAX_BYTES, `${JSON.stringify(e).length} bytes`);
  const all = { v: 1, kind: "download-all", formats: ["post-16x9", "square"], fonts: ["display", "text"], colors: 3, textLength: 40 };
  assert.deepEqual(cleanEvent(all), all);
  assert.equal(typeof cleanEvent({ ...e, edits: [{ kind: "logo", dx: null, dy: 0, k: null }] }), "object", "an Infinity sent as null");
});

test("events: every field has a type and a size; filler is refused", () => {
  const e = studio();
  const bad: Record<string, unknown>[] = [
    { ...e, fonts: ["x".repeat(3500), "y".repeat(3500)] },
    { ...e, fonts: ["display", "text", "mono"] },
    { ...e, colors: "z".repeat(500) },
    { ...e, colors: 99 },
    { ...e, textLength: 1.5 },
    { ...e, figures: "2" },
    { ...e, chosen: 40 },
    { ...e, edited: "yes" },
    { ...e, variants: ["stack", "<script>"] },
    { ...e, formats: ["post-16x9", "nope"] },
    { ...e, shown: [["0.1"]] },
    { ...e, edits: [{ kind: "logo", dx: 0, dy: 0, k: 1, note: "x".repeat(900) }] },
    { ...e, edits: [{ kind: "x".repeat(40), dx: 0, dy: 0, k: 1 }] },
    { ...e, extra: 1 },
    { ...e, v: 2 },
    { ...e, kind: "page-view" },
  ];
  for (const b of bad) assert.equal(typeof cleanEvent(b), "string", JSON.stringify(b).slice(0, 80));
  for (const b of [null, [], "x", 1]) assert.equal(typeof cleanEvent(b), "string");
});
