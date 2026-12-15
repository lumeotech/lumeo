import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { HouseSchema, problemsOf, timesOf } from "../src/lib/house-film.ts";

const example = HouseSchema.parse(JSON.parse(readFileSync("brand/video/house/example.json", "utf8")));

test("the example film fits and its shot is a known asset", () => {
  assert.deepEqual(problemsOf(example, ["help-films/backup-wall.png"]), []);
  assert.deepEqual(timesOf(example), { said: 392, end: 446, wipes: [62, 172, 282, 392] });
});

test("words that would run off screen, cards without a source and unknown shots are reported", () => {
  const bad = structuredClone(example);
  bad.open.a = "A headline far too long for the opening";
  bad.scenes[1].cards[0].source = " ";
  bad.scenes[0].shot = "made-up.png";
  const found = problemsOf(bad, ["help-films/backup-wall.png"]);
  assert.equal(found.length, 3);
  assert.match(found.join("\n"), /Opening line one.*\n.*shot must be.*\n.*needs a source/s);
});
