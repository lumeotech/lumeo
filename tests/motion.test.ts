import assert from "node:assert/strict";
import { test } from "node:test";
import { formatById, FORMATS } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { planPosts } from "../src/lib/poster.ts";
import { MOTION_PRESETS, VIDEO_SECONDS, frameAt, introLength, schedule, settled } from "../src/lib/motion.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

const layoutsFor = (line: string) => FORMATS.map((f) => planLayouts(SAMPLE_KIT, f, f.text ? parseAnnouncement(line) : null, 3).find((l) => l.pass)!).filter(Boolean);

test("every format settles into the checked layout well before the shortest clip ends", () => {
  for (const l of layoutsFor("Weekend update: v2 is live")) {
    assert.ok(introLength(l) < VIDEO_SECONDS[0] - 2, `${l.format}: intro ${introLength(l).toFixed(2)} s`);
    for (const p of MOTION_PRESETS) {
      assert.ok(settled(frameAt(l, p, introLength(l), VIDEO_SECONDS[0])), `${l.format} ${p} is not at rest after the intro`);
      assert.ok(settled(frameAt(l, p, VIDEO_SECONDS[0], VIDEO_SECONDS[0])), `${l.format} ${p} is not at rest at the end`);
    }
  }
});

test("the first frame shows the background only: text and logo enter later", () => {
  for (const l of layoutsFor("Community call this Friday")) {
    for (const p of MOTION_PRESETS) {
      const f = frameAt(l, p, 0, 5);
      l.layers.forEach((x, i) => {
        if (x.type === "logo") assert.equal(f.layers[i].alpha, 0, `${l.format} ${p}: logo visible at 0`);
        if (x.type === "text") for (const line of f.lines[i]!) assert.ok(line.alpha === 0 || line.wipe === 0, `${l.format} ${p}: text visible at 0`);
      });
    }
  }
});

test("the headline enters before the supporting line, line by line", () => {
  const l = layoutsFor("Weekend update: v2 is live").find((x) => x.format === "post-16x9")!;
  const plan = schedule(l);
  const head = l.layers.findIndex((x) => x.type === "text" && x.block.role === "headline");
  const sup = l.layers.findIndex((x) => x.type === "text" && x.block.role === "support");
  assert.ok(head >= 0 && sup >= 0);
  const hs = plan[head].lines!, ss = plan[sup].lines!;
  for (let j = 1; j < hs.length; j++) assert.ok(hs[j] > hs[j - 1]);
  assert.ok(ss[0] > hs.at(-1)!);
});

test("the background drifts slowly and stays covered (scale above 1 for the whole clip)", () => {
  const l = layoutsFor("Weekend update: v2 is live")[0];
  for (const t of [0, 2.5, 5]) {
    const { bg } = frameAt(l, "rise", t, 5);
    assert.ok(bg.scale >= 1.04 && bg.scale <= 1.09);
    // The drift never uncovers an edge: the scaled overflow on each side exceeds the offset.
    assert.ok(((bg.scale - 1) * l.width) / 2 >= Math.abs(bg.dx));
    assert.ok(((bg.scale - 1) * l.height) / 2 >= Math.abs(bg.dy));
  }
});

test("a poster: the scene is there from the first frame, and the coin comes in as one piece", () => {
  const [l] = planPosts(SAMPLE_KIT, formatById("post-16x9")!, parseAnnouncement("v2 is live: exports are 3x faster"), 3);
  const coin = l.layers.findIndex((x) => x.type === "gradient"), solid = l.layers.map((x, i) => [x.type, i] as const).filter(([t]) => t !== "text").map(([, i]) => i);
  assert.ok(l.variant === "poster" && coin > 0);
  for (const preset of MOTION_PRESETS) {
    const f = frameAt(l, preset, 0.3, 5);
    for (const i of solid) assert.deepEqual(f.layers[i], i < coin ? f.layers[0] : f.layers[coin], `${preset} ${i}`);
    assert.ok(f.layers[0].alpha === 1 && f.layers[0].dy === 0 && f.layers[coin].alpha === 1 && f.layers[coin].dy > 0);
    assert.ok(settled(frameAt(l, preset, introLength(l), 5)));
  }
});
