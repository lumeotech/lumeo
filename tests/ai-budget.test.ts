import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_DAILY_DEFAULT, aiDailyLimit, memoryCounter, takeAiCall, type DayCounter } from "../src/lib/ai-budget.ts";

test("AI budget: one daily number for the deployment, from AI_DAILY_CALLS", () => {
  assert.equal(aiDailyLimit({}), AI_DAILY_DEFAULT);
  assert.equal(aiDailyLimit({ AI_DAILY_CALLS: "300" }), 300);
  assert.equal(aiDailyLimit({ AI_DAILY_CALLS: "0" }), 0);
  for (const bad of ["-1", "lots", "1.5", ""]) assert.equal(aiDailyLimit({ AI_DAILY_CALLS: bad }), AI_DAILY_DEFAULT, bad);
});

test("AI budget: calls stop at the limit whoever sends them, and start again the next UTC day", async () => {
  const shared = memoryCounter();
  const local = memoryCounter();
  const day1 = new Date("2026-12-10T10:00:00Z");
  let ok = 0;
  for (let i = 0; i < 50; i++) if (await takeAiCall(shared, local, 20, day1)) ok++;
  assert.equal(ok, 20);
  assert.equal(await takeAiCall(shared, local, 20, new Date("2026-12-11T00:00:01Z")), true);
  assert.equal(await takeAiCall(shared, local, 0, day1), false, "0 turns the AI off");
});

test("AI budget: without the database each instance still counts against the same number", async () => {
  const broken: DayCounter = async () => { throw new Error("db down"); };
  const local = memoryCounter();
  const day = new Date("2026-12-10T10:00:00Z");
  let ok = 0;
  for (let i = 0; i < 30; i++) if (await takeAiCall(broken, local, 10, day)) ok++;
  assert.equal(ok, 10);
  let ok2 = 0;
  const local2 = memoryCounter();
  for (let i = 0; i < 30; i++) if (await takeAiCall(null, local2, 10, day)) ok2++;
  assert.equal(ok2, 10);
});
