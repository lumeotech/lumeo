import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { FORMATS } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type ColorRole, type Kit } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { cleanKit } from "../src/lib/studio-store.ts";

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const LINES = ["Version 2.0 is live: exports are 40% faster", "Community call: this Friday at 17:00 UTC", "The docs are live"];

const asKit = (s: (typeof STARTER_KITS)[number]): Kit => ({
  ...SAMPLE_KIT, name: s.name, logo: { src: s.logo.src, aspect: s.logo.aspect },
  colors: s.colors.map((value, i) => ({ role: ROLES[i], value })), type: { display: s.display, text: s.body },
});

test("there are three to five ready-made kits with unique ids and names", () => {
  assert.ok(STARTER_KITS.length >= 3 && STARTER_KITS.length <= 5);
  assert.equal(new Set(STARTER_KITS.map((k) => k.id)).size, STARTER_KITS.length);
  assert.equal(new Set(STARTER_KITS.map((k) => k.name)).size, STARTER_KITS.length);
});

test("every ready-made kit is a valid stored kit with its own mark on disk", () => {
  for (const s of STARTER_KITS) {
    const k = cleanKit({ id: `kit_${s.id}`, name: s.name, colors: s.colors, useExtra: true, logo: s.logo, display: s.display, body: s.body }, SAMPLE_KIT.logo as never);
    assert.ok(k, s.id);
    assert.equal(k!.logo.src, s.logo.src, `${s.id}: the logo is kept`);
    const file = `public${s.logo.src}`;
    assert.ok(existsSync(file), file);
    assert.match(readFileSync(file, "utf8"), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.ok(contrast(s.colors[2], s.colors[0]) >= 4.5, `${s.id}: text on ground is readable`);
  }
});

test("every ready-made kit passes all six checks in every format", () => {
  for (const s of STARTER_KITS) {
    const kit = asKit(s);
    for (const f of FORMATS) {
      for (const line of f.text ? LINES : [""]) {
        const ls = planLayouts(kit, f, f.text ? parseAnnouncement(line) : null, 3);
        const best = ls.find((l) => l.pass);
        assert.ok(best, `${s.id} / ${f.id} / ${line}`);
        assert.ok(best!.checks.length >= 4);
        assert.ok(best!.checks.every((c) => c.pass));
      }
    }
  }
});

test("the API takes a ready-made kit by id, and fields sent alongside it win", async () => {
  const { parseRequest, planRequest, ApiError } = await import("../src/lib/api/v1.ts");
  const r = parseRequest({ kit: "midnight", format: "post-16x9", text: "The docs are live" });
  assert.deepEqual(r.colors, STARTER_KITS[0].colors.map((c) => c.toUpperCase()));
  assert.equal(r.logoObj?.url, "https://lumeo.technology/kits/midnight.svg");
  assert.ok(planRequest(r).layouts[0].pass);
  const own = parseRequest({ kit: "midnight", format: "post-16x9", text: "The docs are live", colors: ["#000000", "#FFFFFF", "#FFFFFF"] });
  assert.equal(own.colors[0], "#000000");
  assert.throws(() => parseRequest({ kit: "nope", format: "post-16x9", text: "x" }), ApiError);
});
