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
