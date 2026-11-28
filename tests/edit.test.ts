import assert from "node:assert/strict";
import { test } from "node:test";
import { editables, moveLayer, recheck, scaleLayer, snap } from "../src/lib/edit.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

const f = formatById("post-16x9")!;
const p = parseAnnouncement("Weekend update: v2 is live");
const planned = planLayouts(SAMPLE_KIT, f, p, 1).find((l) => l.variant === "stack")!;
const ed = editables(planned);
const logo = ed.find((e) => e.kind === "logo")!;
const head = ed.find((e) => e.kind === "headline")!;

test("an unedited layout keeps passing after a recheck", () => {
  const r = recheck(SAMPLE_KIT, f, p, planned, planned);
  assert.equal(r.pass, true, r.checks.filter((c) => !c.pass).map((c) => c.detail).join("; "));
});

test("moving the headline out of the safe area fails the safe-area check", () => {
  const moved = recheck(SAMPLE_KIT, f, p, planned, moveLayer(planned, head.index, f.width, 0));
  assert.equal(moved.pass, false);
  assert.equal(moved.checks.find((c) => c.name === "Safe area")!.pass, false);
});

test("moving the logo onto the headline breaks its clear space", () => {
  const dx = head.rect.x - logo.rect.x, dy = head.rect.y - logo.rect.y;
  const moved = recheck(SAMPLE_KIT, f, p, planned, moveLayer(planned, logo.index, dx, dy));
  assert.equal(moved.checks.find((c) => c.name === "Clear space")!.pass, false);
});

test("scaling keeps the logo's own ratio and scales text size", () => {
  const s = scaleLayer(planned, logo.index, 1.5);
  const r = editables(s).find((e) => e.kind === "logo")!.rect;
  assert.ok(Math.abs(r.w / r.h - logo.rect.w / logo.rect.h) < 1e-9);
  const t = scaleLayer(planned, head.index, 0.8);
  const before = planned.layers[head.index], after = t.layers[head.index];
  assert.ok(before.type === "text" && after.type === "text" && Math.abs(after.block.size - before.block.size * 0.8) < 1e-9);
});

test("snapping pulls a rect onto the nearest safe-area edge", () => {
  const r = { x: planned.safe.x + 6, y: planned.safe.y + 200, w: 100, h: 50 };
  const s = snap(planned, r, 10);
  assert.equal(s.dx, -6);
  assert.equal(s.guideX, planned.safe.x);
});
