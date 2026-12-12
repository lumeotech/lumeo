import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptDraft, draftSlots, planSeries, timeline, MOTION, PACES, SCENES, WIPE, type Series, type Slots } from "../src/lib/brand-series.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const LUMEO: Kit = { ...SAMPLE_KIT, logo: { src: "/lumeo-logo-on-dark.svg", aspect: 901 / 320 }, colors: [...SAMPLE_KIT.colors, { role: "extra", value: "#E0348C" }] };
const SERIES: Series = { id: "s", name: "Lumeo updates", template: "data-update", kitId: "lumeo", pace: "standard", transition: "pixel" };
const END = { url: "lumeo.technology", ca: "0x5be717bedbd31be918e7ba830da24b851055454d" };
const A: Slots = { kicker: "Lumeo · Update 48", line1: "One post,", line2: "every feed.", source: "Lumeo API · /api/v1/formats", rows: [{ label: "Post formats in the studio", value: "13", href: "https://lumeo.technology/api/v1/formats", from: "read" }, { label: "New this update", value: "5", href: null, from: "typed" }, { label: "Checks on every post", value: "7", href: null, from: "typed" }], takeaway: "Pick All formats and download every size in one ZIP, each with its receipt.", ...END };
const B: Slots = { kicker: "Lumeo · Update 46", line1: "Lumeo inside", line2: "your AI assistant.", source: "Lumeo API · /api/mcp", rows: [{ label: "Tools for assistants", value: "3", href: "https://lumeo.technology/docs#mcp", from: "typed" }, { label: "Tool calls an hour, no key", value: "300", href: null, from: "typed" }, { label: "MCP protocol version", value: "2025-11-25", href: null, from: "typed" }, { label: "Tests", value: "9", href: null, from: "typed" }], takeaway: "Ask your assistant for a post and it comes back checked against your kit.", url: "", ca: "" };
const failed = (p: ReturnType<typeof planSeries>) => p.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`);

test("two different updates of one series share every box, duration and transition", () => {
  for (const f of ["16x9", "square", "story"] as const) {
    const a = planSeries(LUMEO, SERIES, A, f), b = planSeries(LUMEO, SERIES, B, f);
    assert.deepEqual(failed(a), [], f);
    assert.deepEqual(failed(b), [], f);
    assert.deepEqual(a.timeline, b.timeline);
    for (const id of SCENES) assert.deepEqual(a.scenes[id].boxes, b.scenes[id].boxes, `${f} ${id}`);
    assert.equal(a.lockId, b.lockId);
    // Same text sizes where both have the slot: only the words differ.
    assert.equal(a.scenes.title.texts[1].size, b.scenes.title.texts[1].size);
  }
  // Another pace or transition is another series.
  assert.notEqual(planSeries(LUMEO, { ...SERIES, pace: "brisk" }, A).lockId, planSeries(LUMEO, SERIES, A).lockId);
  assert.notEqual(planSeries(LUMEO, { ...SERIES, transition: "sweep" }, A).lockId, planSeries(LUMEO, SERIES, A).lockId);
});

test("the timeline: four scenes, key frames after every entrance and clear of the transitions", () => {
  for (const pace of Object.keys(PACES) as (keyof typeof PACES)[]) {
    const t = timeline(pace);
    assert.equal(t.frames, PACES[pace].scenes.reduce((s, d) => s + d, 0));
    assert.deepEqual(t.scenes.map((s) => s.id), [...SCENES]);
    t.scenes.forEach((s, i) => {
      const at = s.from === 0 ? 0 : s.from + MOTION.lead;
      // The last block of each scene has risen (every line of it) before the key frame.
      for (const slots of [A, B]) {
        const texts = planSeries(LUMEO, { ...SERIES, pace }, slots).scenes[s.id].texts;
        const last = Math.max(...texts.map((x) => x.order * MOTION.stagger + (x.lines.length - 1) * MOTION.lineStagger));
        assert.ok(at + MOTION.delay + last + MOTION.dur <= s.key, `${pace} ${s.id}`);
      }
      assert.ok(i === 0 || s.key - s.from > WIPE.after);
      assert.ok(i === t.scenes.length - 1 ? s.key < s.to : s.to - s.key > WIPE.before);
    });
  }
  assert.equal(timeline("standard").frames, 480); // 16 s at 30 fps
});

test("too long steps down the size ladder, then is refused with a reason, never reflowed", () => {
  const base = planSeries(LUMEO, SERIES, A);
  const longer = planSeries(LUMEO, SERIES, { ...A, line2: "every feed you post to." });
  assert.equal(longer.pass, true);
  assert.ok(longer.scenes.title.texts[2].size < base.scenes.title.texts[2].size);
  assert.equal(longer.scenes.title.texts[2].lines.length, 1);
  assert.deepEqual(longer.scenes.title.boxes, base.scenes.title.boxes);
  const tooLong = planSeries(LUMEO, SERIES, { ...A, line2: "every feed you post to, from X to Farcaster." });
  assert.equal(tooLong.pass, false);
  assert.match(failed(tooLong).join(), /Headline line 2 is too long for this series: cut about \d+ characters/);
  assert.equal(tooLong.lockId, base.lockId);
  assert.match(failed(planSeries(LUMEO, SERIES, { ...A, takeaway: A.takeaway.repeat(3) })).join(), /takeaway is too long/);
});

test("slots are typed: row count, labels, links, CA", () => {
  assert.match(failed(planSeries(LUMEO, SERIES, { ...A, rows: A.rows.slice(0, 2) })).join(), /3 or 4 rows; this one has 2/);
  assert.match(failed(planSeries(LUMEO, SERIES, { ...A, rows: [...A.rows, { label: "", value: "1", href: null, from: "typed" }] })).join(), /Row 4 needs both/);
  assert.match(failed(planSeries(LUMEO, SERIES, { ...A, rows: [{ ...A.rows[0], href: "javascript:alert(1)" }, ...A.rows.slice(1)] })).join(), /not a web link/);
  assert.match(failed(planSeries(LUMEO, SERIES, { ...A, ca: "0x123" })).join(), /not a contract address/);
  assert.match(failed(planSeries(LUMEO, SERIES, { ...A, kicker: "" })).join(), /Write a kicker/);
});

test("values are drawn exactly as entered; the logo is the kit's file", () => {
  const p = planSeries(LUMEO, SERIES, B);
  const values = p.scenes.proof.texts.filter((t) => t.slot.startsWith("value")).map((t) => t.lines[0].text);
  assert.deepEqual(values, ["3", "300", "2025-11-25", "9"]);
  for (const id of SCENES) for (const l of p.scenes[id].logos) { assert.equal(l.src, LUMEO.logo.src); assert.ok(Math.abs(l.rect.w / l.rect.h - 901 / 320) < 0.01); }
  // Line 2 takes the accent; the takeaway card is the accent to the extra, its words the color that reads on both.
  assert.equal(p.scenes.title.texts[2].color, "#FF6B35");
  assert.deepEqual(p.scenes.takeaway.card, ["#FF6B35", "#E0348C"]);
  assert.equal(p.scenes.takeaway.texts[1].color, "#0B0A0A");
});

test("own rules and contrast still apply", () => {
  const ruled: Kit = { ...LUMEO, rules: { ...LUMEO.rules, own: { banned: ["moon"], disclaimer: "", handle: "", minLogo: 0 } } };
  assert.match(failed(planSeries(ruled, SERIES, { ...A, takeaway: "Straight to the moon." })).join(), /moon/);
  // A mid-tone accent nothing reads on: the card falls back to the kit's text color, never an off-kit color.
  const mid: Kit = { ...LUMEO, colors: [{ role: "ground", value: "#0B0A0A" }, { role: "accent", value: "#777777" }, { role: "text", value: "#F4F1EA" }] };
  const m = planSeries(mid, SERIES, A);
  assert.deepEqual(failed(m), []);
  assert.deepEqual(m.scenes.takeaway.card, ["#F4F1EA"]);
  // A kit whose colors never read on each other is refused.
  const dim: Kit = { ...LUMEO, colors: [{ role: "ground", value: "#333333" }, { role: "accent", value: "#444444" }, { role: "text", value: "#555555" }] };
  assert.match(failed(planSeries(dim, SERIES, A)).join(), /Contrast/);
});

test("every starter kit gives a passing series video", () => {
  for (const s of STARTER_KITS) {
    const kit: Kit = { ...SAMPLE_KIT, name: s.name, logo: s.logo, colors: s.colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as const)[i], value })), type: { display: s.display, text: s.body } };
    const p = planSeries(kit, SERIES, A);
    assert.deepEqual(failed(p), [], s.id);
    assert.deepEqual(failed(p).filter((x) => /Slots|Safe area|Clear space|Logo|Figures/.test(x)), [], s.id);
  }
});

test("one sentence drafts the slots; an AI draft keeps only values from the sentence", () => {
  const d = draftSlots("Orbit 2.0 is live: sync is 40% faster, 3 new chains and 12,400 holders", "Orbit");
  assert.deepEqual(d.rows.map((r) => r.value), ["40%", "3", "12,400"]);
  assert.ok(d.rows.every((r) => r.from === "sentence"));
  assert.equal(`${d.line1} ${d.line2}`, "Orbit 2.0 is live");
  const sentence = "Update 48: 13 formats, 5 new";
  const { slots, dropped } = acceptDraft(sentence, { kicker: "Update 48", line1: "One post,", line2: "every feed.", rows: [{ label: "Formats", value: "13" }, { label: "New", value: "5" }, { label: "Faster", value: "2x" }], takeaway: "Now 14 formats." });
  assert.deepEqual(slots.rows.map((r) => r.value), ["13", "5"]);
  assert.equal(slots.takeaway, "");
  assert.equal(dropped.length, 2);
});
