import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { SCENES, readyScene, sceneFor, sceneJob } from "../src/lib/background.ts";
import { depthOf } from "../src/lib/finish.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { planPosts } from "../src/lib/poster.ts";

test("the sentence picks the scene, and nothing of the sentence is in the job", () => {
  const says = { "We passed 10,000 holders": "peaks", "We partnered with Acme": "canyon", "Roadmap for spring": "stairs", "Our contracts are audited": "agate", "Community call on Friday": "dunes", "Staking is live: lock once": "wave", "Hello there": "wave" };
  for (const [text, scene] of Object.entries(says)) {
    assert.equal(sceneFor(text), scene, text);
    assert.doesNotMatch(sceneJob(sceneFor(text), "sd15", 1).prompt, /holders|Acme|spring|contracts|Friday|Staking/);
  }
});

test("a scene job is a square within the network's limits, the same for the same seed", () => {
  for (const s of SCENES) {
    const j = sceneJob(s.id, "sd15", 5);
    assert.deepEqual(j, sceneJob(s.id, "sd15", 5));
    assert.ok(j.width === 768 && j.height === 768 && j.steps <= 30 && j.prompt.length < 1000 && j.negative.length < 500);
  }
});

test("a GPU scene stands behind the poster's coin and the poster still passes its checks", () => {
  const p = planPosts(SAMPLE_KIT, formatById("post-16x9")!, parseAnnouncement("Staking is live"), 1, { scene: "blob:scene" })[0];
  assert.equal(p.variant, "poster");
  assert.ok(p.layers.some((x) => x.type === "image" && x.src === "blob:scene"));
  assert.ok(p.checks.every((c) => c.pass));
});

test("the depth map averages each part of the picture", () => {
  const w = 48, h = 24, d = depthOf(Float32Array.from({ length: w * h }, (_, i) => (i % w < w / 2 ? 0 : 1)), w, h);
  assert.ok(d[0] === 0 && d[23] === 1 && d.at(-1) === 1);
});

test("every kept render is a file with its job, the sentence picks the first and each variation the next, the seventh none", () => {
  const ids = [1, 2, 3, 4, 5, 6].map((seed) => readyScene("We partnered with Acme", seed)!.id);
  assert.equal(ids[0], "canyon");
  assert.equal(new Set(ids).size, SCENES.length);
  assert.equal(readyScene("We partnered with Acme", 7), null);
  assert.equal(readyScene("We partnered with Acme", 8)!.id, "canyon");
  for (const s of SCENES) assert.ok(existsSync(`public/scenes/${s.id}.webp`) && /^0x[0-9a-f]{64}$/.test(s.job));
});

test("a logo on its own plate fills the coin's face, and the poster still passes", () => {
  const p = parseAnnouncement("Staking is live"), f = formatById("post-16x9")!, width = (ink?: []) => {
    const l = planPosts({ ...SAMPLE_KIT, logo: { ...SAMPLE_KIT.logo, ink } }, f, p, 1, { scene: "blob:scene" })[0], x = l.layers.find((y) => y.type === "logo");
    assert.equal(l.variant, "poster");
    return x?.type === "logo" ? x.rect.w : 0;
  };
  assert.ok(width([]) > width() * 1.5);
});
