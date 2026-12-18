import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, dayLabel, isDay, linesToWeek, nextMonday, planWeek, weekCsv, weekFiles, weekFrames, weekOf } from "../src/lib/design/calendar.ts";
import { adaptToAll } from "../src/lib/design/adapt.ts";
import { checkAll } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { emptyDoc, type FrameNode } from "../src/lib/design/model.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const kit = SAMPLE_KIT;

test("calendar days: adding days crosses months and years; next Monday; labels", () => {
  assert.equal(addDays("2026-12-28", 7), "2027-01-04");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.deepEqual(weekOf("2026-12-14").map(dayLabel), ["Mon 14 Dec", "Tue 15 Dec", "Wed 16 Dec", "Thu 17 Dec", "Fri 18 Dec", "Sat 19 Dec", "Sun 20 Dec"]);
  assert.equal(nextMonday(new Date(2026, 11, 9, 23, 30)), "2026-12-14"); // a Wednesday, late in the evening
  assert.equal(nextMonday(new Date(2026, 11, 14, 8)), "2026-12-14"); // a Monday is its own week
  assert.ok(isDay("2026-12-14"));
  assert.ok(!isDay("2026-02-30") && !isDay("14-12-2026") && !isDay(42));
});

test("lines from the batch fill the week in order, at most seven", () => {
  const w = linesToWeek("Weekend update: v2 is live\n\n  Community call this Friday \nA\nB\nC\nD\nE\nF\nG", "2026-12-14", "square");
  assert.equal(w.length, 7);
  assert.deepEqual(w.map((x) => x.text), ["Weekend update: v2 is live", "Community call this Friday", "A", "B", "C", "D", "E"]);
  assert.ok(w.every((x) => x.format === "square"));
  assert.equal(linesToWeek("Only Monday", "2026-12-14", "story")[1].text, "");
});

test("a planned week: one frame per filled day, tagged, passing, in a row; long text is named", () => {
  const plans = [
    { day: "2026-12-14", text: "Weekend update: v2 is live", format: "post-16x9" as const },
    { day: "2026-12-15", text: "", format: "post-16x9" as const },
    { day: "2026-12-16", text: "Community call this Friday", format: "square" as const },
    { day: "2026-12-17", text: "x".repeat(200), format: "story" as const },
    { day: "2026-12-18", text: "New release: faster exports for every format", format: "story" as const },
  ];
  const r = planWeek(emptyDoc(), kit, plans, { seed: 7 });
  assert.equal(r.ids.length, 3);
  assert.deepEqual(r.failed.map((f) => f.day), ["2026-12-17"]);
  const frames = r.ids.map((id) => r.doc.nodes[id] as FrameNode);
  assert.deepEqual(frames.map((f) => f.day), ["2026-12-14", "2026-12-16", "2026-12-18"]);
  assert.deepEqual(frames.map((f) => f.name), ["Mon 14 Dec · Post image", "Wed 16 Dec · Square post", "Fri 18 Dec · Story"]);
  for (let i = 1; i < frames.length; i++) assert.ok(frames[i].x >= frames[i - 1].x + frames[i - 1].w, "no frame on top of another");
  const reports = checkAll(r.doc, kit);
  assert.ok(r.ids.every((id) => reports[id].pass), "the engine's layouts pass every check");
});

test("the week survives save and open, and a frame made in every format keeps its day", () => {
  const r = planWeek(emptyDoc(), kit, [{ day: "2026-12-14", text: "Weekend update: v2 is live", format: "post-16x9" }], { seed: 3 });
  const opened = parseDesign(designFile(r.doc))!;
  const back = opened.doc.nodes[r.ids[0]] as FrameNode;
  assert.equal(back.day, "2026-12-14");
  const all = adaptToAll(opened.doc, kit, r.ids[0]);
  const days = weekFrames(all.doc);
  assert.equal(days.length, 1);
  assert.equal(days[0].ids.length, 5, "the source and its four other X formats share the day");
  // A broken day in a file is dropped, not kept.
  const raw = JSON.parse(designFile(r.doc));
  raw.doc.nodes[r.ids[0]].day = "2026-13-40";
  assert.equal((parseDesign(JSON.stringify(raw))!.doc.nodes[r.ids[0]] as FrameNode).day, undefined);
});

test("the week's ZIP: a folder per day, passing frames only, and a CSV that schedules it", () => {
  const r = planWeek(emptyDoc(), kit, linesToWeek("Weekend update: v2 is live\nCommunity call this Friday", "2026-12-14", "post-16x9"), { seed: 11 });
  const all = adaptToAll(r.doc, kit, r.ids[1], ["square"]);
  const reports = checkAll(all.doc, kit);
  reports[r.ids[0]] = { ...reports[r.ids[0]], pass: false };
  const { files, left } = weekFiles(all.doc, reports);
  assert.deepEqual(left, [r.ids[0]]);
  assert.deepEqual(files.map((f) => f.path), ["2026-12-15-tue/01-post-image.png", "2026-12-15-tue/02-square-post.png"]);
  const csv = weekCsv(all.doc, files).trim().split("\n");
  assert.equal(csv[0], "date,weekday,file,format,words,post,alt,video");
  assert.match(csv[1], /^2026-12-15,Tue,2026-12-15-tue\/01-post-image\.png,Post image,Community call this Friday/);
});
