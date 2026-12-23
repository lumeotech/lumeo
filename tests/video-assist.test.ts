import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptShorter, SHORT_MAX, shorterJob, spoken, voiceJob } from "../src/lib/video-assist.ts";

test("video assist: the voice reads the sentence, links out and × as and, Latin only", () => {
  assert.equal(spoken("Orbit × Lumeo ship v2 https://orbit.xyz today"), "Orbit and Lumeo ship v2 today");
  const j = voiceJob("Exports are 40% faster", "af_heart", 7);
  assert.ok(!("error" in j));
  assert.deepEqual(j.params, { model: "kokoro-82m", text: "Exports are 40% faster", voice: "af_heart", speed: 1.1, seed: 7 });
  assert.ok("error" in voiceJob("   ", "af_heart", 1));
  assert.ok("error" in voiceJob("出口快了 40%", "af_heart", 1));
});

test("video assist: the shorter-sentence job names the template's length and shape", () => {
  const j = shorterJob("collab", "Orbit × Lumeo: posts in your kit, rendered on GPU nodes, starting today for every team");
  assert.ok(!("error" in j));
  assert.equal(j.params.model, "qwen2.5-3b");
  assert.match(j.params.system, /at most 80 characters/);
  assert.match(j.params.system, /Name × Name/);
  assert.ok("error" in shorterJob("stat", ""));
});

test("video assist: a shorter sentence is offered only with the same figures, shorter and within the template", () => {
  const src = "Exports are now 40% faster for 1,200 teams, with the same kit and the same six checks before download";
  assert.deepEqual(acceptShorter("stat", src, '"Exports 40% faster for 1,200 teams"\n'), { text: "Exports 40% faster for 1,200 teams" });
  assert.ok("refused" in acceptShorter("stat", src, "Exports 45% faster for 1,200 teams")); // changed
  assert.ok("refused" in acceptShorter("stat", src, "Exports 40% faster for every team")); // dropped
  assert.ok("refused" in acceptShorter("stat", src, "Exports 40% faster for 1,200 teams in 3 days")); // added
  assert.ok("refused" in acceptShorter("stat", src, "")); // empty
  assert.ok("refused" in acceptShorter("stat", src, "x".repeat(SHORT_MAX.stat + 1)));
  assert.ok("refused" in acceptShorter("announcement", "Ship small", "Ship small today")); // not shorter
});
