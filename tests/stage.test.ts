import assert from "node:assert/strict";
import { test } from "node:test";
import { countdown, DEFAULT_SETUP, readSetup, sceneForKey, secondsUntil, setupQuery, STAGE_LIMITS, type Setup } from "../src/lib/stage.ts";

test("a setup goes into a link and comes back the same", () => {
  const s: Setup = { kit: "starter_neon", pack: null, scene: "brb", look: "glass", name: "Ana from Lumeo", topic: "Shipping the stage, live & unscripted?", at: "20:30", clear: true, hear: "mic" };
  assert.deepEqual(readSetup(setupQuery(s)), s);
  assert.deepEqual(readSetup(`?${setupQuery(s)}`), s);
  const packed = { ...DEFAULT_SETUP, pack: "1.abc_-9.XyZ-_0" };
  assert.deepEqual(readSetup(setupQuery(packed)), packed);
});

test("the default setup makes an empty query, and an empty query the default", () => {
  assert.equal(setupQuery(DEFAULT_SETUP), "");
  assert.deepEqual(readSetup(""), DEFAULT_SETUP);
});

test("anything off in a link falls back instead of showing", () => {
  const s = readSetup("kit=../evil&pack=<svg>&scene=party&look=fire&at=25:00&bg=red&hear=speaker");
  assert.deepEqual(s, DEFAULT_SETUP);
  const long = readSetup(`name=${"a".repeat(200)}&topic=${encodeURIComponent("line\u202eone\nline two")}`);
  assert.equal(long.name.length, STAGE_LIMITS.name);
  assert.equal(long.topic, "line one line two");
  assert.equal(readSetup(`pack=1.${"a".repeat(6000)}.b`).pack, null);
});

test("the countdown runs to the next start time, and a start just gone reads as now", () => {
  const at = (h: number, m: number, s = 0) => new Date(2026, 11, 22, h, m, s);
  assert.equal(secondsUntil("20:30", at(20, 25)), 300);
  assert.equal(secondsUntil("20:30", at(20, 29, 59)), 1);
  assert.equal(secondsUntil("20:30", at(20, 30)), 0);
  assert.equal(secondsUntil("20:30", at(21, 0)), 0);
  assert.equal(secondsUntil("00:10", at(23, 50)), 1200);
  assert.equal(secondsUntil("", at(20, 0)), null);
  assert.equal(secondsUntil("7:5", at(20, 0)), null);
});

test("countdown text", () => {
  assert.equal(countdown(0), "0:00");
  assert.equal(countdown(4.2), "0:05");
  assert.equal(countdown(300), "5:00");
  assert.equal(countdown(3845), "1:04:05");
});

test("keys 1 to 4 pick the scenes in order", () => {
  assert.deepEqual(["1", "2", "3", "4", "5", "a"].map(sceneForKey), ["soon", "live", "brb", "end", null, null]);
});
