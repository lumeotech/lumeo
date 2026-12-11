import assert from "node:assert/strict";
import { test } from "node:test";
import { workerSize } from "../src/lib/background.ts";
import { FORMATS } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

test("every text format plans at least two passing layouts for a short and a two-part sentence", () => {
  for (const line of ["Community call this Friday", "Weekend update: v2 is live"]) {
    const p = parseAnnouncement(line);
    for (const f of FORMATS.filter((x) => x.text)) {
      const ls = planLayouts(SAMPLE_KIT, f, p, 3);
      const pass = ls.filter((l) => l.pass);
      assert.ok(pass.length >= 2, `${f.id} "${line}": ${ls.map((l) => `${l.variant}:${l.checks.filter((c) => !c.pass).map((c) => c.name).join("+") || "ok"}`).join(", ")}`);
    }
  }
});

test("background job sizes stay inside the model limits for every format", () => {
  for (const f of FORMATS) for (const m of ["sdxl", "sd15"] as const) {
    const s = workerSize(f, m);
    assert.ok(s.width % 64 === 0 && s.height % 64 === 0, `${f.id} ${m}`);
    assert.ok(s.width >= 256 && s.height >= 256 && s.width <= 1024 && s.height <= 1024, `${f.id} ${m} ${s.width}x${s.height}`);
  }
});

test("update 48: one post re-laid for every channel, each inside its own safe area and passing all six checks", async () => {
  const { rank } = await import("../src/lib/ranker.ts");
  const channels = ["linkedin-post", "instagram-portrait", "farcaster", "discord-banner", "telegram-post"];
  for (const id of channels) assert.ok(FORMATS.some((f) => f.id === id), id);
  const sizes = new Set(FORMATS.map((f) => `${f.width}x${f.height}`));
  assert.ok(["1200x627", "1080x1350", "1200x800", "960x540"].every((s) => sizes.has(s)));
  for (const line of ["Weekend update: v2 is live", "Orbit 2.0 is live: sync is 40% faster for every team"]) {
    const p = parseAnnouncement(line);
    // The Studio's "All formats" pick per format; the ZIP holds every one that passes, so all must pass.
    for (const f of FORMATS.filter((x) => x.text)) for (const proof of [null, "Proof: lumeo.technology/p/abc123"]) {
      const l = rank(planLayouts(SAMPLE_KIT, f, p, 3, { proof }))[0];
      assert.ok(l?.pass, `${f.id} "${line}" proof=${!!proof}: ${l?.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
      assert.equal(l.checks.length, 6, f.id);
      assert.deepEqual([l.width, l.height], [f.width, f.height]);
      const s = { x: f.width * f.safe.left, y: f.height * f.safe.top, r: f.width * (1 - f.safe.right), b: f.height * (1 - f.safe.bottom) };
      for (const t of l.layers) if (t.type === "text" && !t.hidden && t.block.role === "headline") {
        const b = t.block.box;
        assert.ok(b.x >= s.x - 1 && b.y >= s.y - 1 && b.x + b.w <= s.r + 1 && b.y + b.h <= s.b + 1, `${f.id}: headline box outside the safe area`);
      }
    }
  }
});
