import assert from "node:assert/strict";
import { test } from "node:test";
import { balanced, BV_FORMATS, BV_KEY_FRAMES, BV_SAMPLE, BV_TEMPLATES, BV_TIMELINE, partnerFrom, planBrandVideo, sampleFor, updateItems } from "../src/lib/brand-video.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const ROLES = ["ground", "accent", "text", "extra"] as const;
const starter = (id: string): Kit => {
  const s = STARTER_KITS.find((k) => k.id === id)!;
  return { ...SAMPLE_KIT, name: s.name, logo: { src: s.logo.src, aspect: s.logo.aspect }, colors: s.colors.map((value, i) => ({ role: ROLES[i], value })), type: { display: s.display, text: s.body } };
};
const kits = [SAMPLE_KIT, ...STARTER_KITS.map((s) => starter(s.id))];
const words = (p: ReturnType<typeof planBrandVideo>, scene: "intro" | "message" | "end") => p.scenes[scene].texts.map((t) => t.lines.map((l) => l.text).join(" ")).join(" ");

test("every template passes every check in every format, in the sample kit and every starter kit", () => {
  for (const kit of kits) for (const template of BV_TEMPLATES) for (const f of BV_FORMATS) {
    const p = planBrandVideo(kit, { template, sentence: sampleFor(template, kit.name), format: f.id });
    assert.equal(p.pass, true, `${kit.name} ${template} ${f.id}: ${p.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
    assert.deepEqual([p.width, p.height], [f.width, f.height]);
  }
});

test("16:9 is full HD by default, with square and story", () => {
  assert.equal(BV_FORMATS[0].id, "16x9");
  assert.deepEqual(BV_FORMATS.map((f) => [f.width, f.height]), [[1920, 1080], [1080, 1080], [1080, 1920]]);
});

test("key frames sit where the scene has settled, clear of both pixel wipes", () => {
  // a wipe starts covering 22 frames before its middle and is gone 26 frames after it
  for (const k of BV_KEY_FRAMES) for (const w of [BV_TIMELINE.wipe1, BV_TIMELINE.wipe2]) assert.ok(k.frame < w - 22 || k.frame > w + 26, `frame ${k.frame} is inside the wipe at ${w}`);
  assert.ok(BV_KEY_FRAMES.every((k) => k.frame < BV_TIMELINE.frames));
});

test("the logo is the kit's own file at its own proportions in every scene", () => {
  const kit = { ...SAMPLE_KIT, logo: { src: "data:image/png;base64,AAAA", aspect: 3.2 } };
  for (const template of BV_TEMPLATES) {
    const p = planBrandVideo(kit, { template, sentence: BV_SAMPLE[template], format: "16x9" });
    for (const s of Object.values(p.scenes)) for (const l of s.logos.filter((x) => x.role === "kit")) {
      assert.equal(l.src, kit.logo.src);
      assert.ok(Math.abs(l.rect.w / l.rect.h - 3.2) < 0.01);
    }
  }
});

test("figures stay exactly as written: the number reveal shows the figure as typed and the sentence keeps it", () => {
  const p = planBrandVideo(SAMPLE_KIT, { template: "stat", sentence: "Holders passed 12,400 this week", format: "square" });
  const fig = p.scenes.message.texts.find((t) => t.role === "figure")!;
  assert.equal(fig.lines.map((l) => l.text).join(""), "12,400");
  assert.ok(words(p, "message").includes("Holders passed 12,400 this week"));
  assert.equal(p.checks.find((c) => c.name === "Figures")!.pass, true);
});

test("a number reveal without a number is refused with a reason", () => {
  const p = planBrandVideo(SAMPLE_KIT, { template: "stat", sentence: "Community call on Friday", format: "16x9" });
  assert.equal(p.pass, false);
  assert.match(p.error ?? "", /needs a number/);
});

test("a low-contrast kit fails the contrast check instead of exporting", () => {
  const kit: Kit = { ...SAMPLE_KIT, colors: [{ role: "ground", value: "#777777" }, { role: "accent", value: "#7A7A7A" }, { role: "text", value: "#808080" }] };
  const p = planBrandVideo(kit, { template: "announcement", sentence: BV_SAMPLE.announcement, format: "16x9" });
  assert.equal(p.checks.find((c) => c.name === "Contrast")!.pass, false);
  assert.equal(p.pass, false);
});

test("the accent only carries words when it reads on the ground and its glows", () => {
  const p = planBrandVideo(starter("midnight"), { template: "announcement", sentence: "Orbit 2.0 is live: sync is 40% faster", format: "16x9" });
  const two = p.scenes.message.texts.find((t) => t.role === "headline-2");
  assert.ok(two, "a short headline is split into two lines");
  assert.equal(two!.color, "#3DDC97");
});

test("own rules: the handle and disclaimer ride on the end card, banned words fail", () => {
  const own = { banned: ["moon"], disclaimer: "Not financial advice.", handle: "orbit", minLogo: 0 };
  const kit: Kit = { ...SAMPLE_KIT, rules: { ...SAMPLE_KIT.rules, own } };
  const ok = planBrandVideo(kit, { template: "update", sentence: BV_SAMPLE.update, format: "story" });
  assert.equal(ok.pass, true, ok.checks.filter((c) => !c.pass).map((c) => c.detail).join("; "));
  assert.ok(words(ok, "end").includes("@orbit") && words(ok, "end").includes("Not financial advice."));
  const bad = planBrandVideo(kit, { template: "announcement", sentence: "Orbit 2.0 is live: we go to the moon", format: "16x9" });
  assert.equal(bad.checks.find((c) => c.name === "Own rules")!.pass, false);
});

test("collab: a partner logo sits on its tile at its own proportions; without one the name stands in", () => {
  const withLogo = planBrandVideo(SAMPLE_KIT, { template: "collab", sentence: BV_SAMPLE.collab, format: "16x9", partner: { name: "Nova", logo: { src: "data:image/svg+xml,x", aspect: 2 } } });
  const tile = withLogo.scenes.intro.logos.find((l) => l.role === "partner")!;
  assert.ok(tile.tile && Math.abs(tile.rect.w / tile.rect.h - 2) < 0.01);
  assert.equal(withLogo.pass, true);
  const named = planBrandVideo(SAMPLE_KIT, { template: "collab", sentence: BV_SAMPLE.collab, format: "16x9" });
  assert.ok(words(named, "intro").includes("Nova"));
  assert.match(planBrandVideo(SAMPLE_KIT, { template: "collab", sentence: "Big news today", format: "16x9" }).error ?? "", /partner/);
});

test("helpers: update items, the partner from a sentence, balanced two-line headlines", () => {
  assert.deepEqual(updateItems("faster exports, dark mode, and a new API"), ["faster exports", "dark mode", "a new API"]);
  assert.deepEqual(updateItems("12,400 holders; 3 new chains"), ["12,400 holders", "3 new chains"]);
  assert.equal(partnerFrom("Orbit × Nova: one wallet", "Orbit"), "Nova");
  assert.equal(partnerFrom("Nova x Orbit go live", "Orbit"), "Nova");
  assert.equal(partnerFrom("No partner here", "Orbit"), "");
  assert.deepEqual(balanced("Orbit 2.0 is live", "display", -0.045), ["Orbit 2.0", "is live"]);
  assert.equal(balanced("Live now", "display", 0), null);
});
