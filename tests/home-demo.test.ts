import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMATS } from "../src/lib/formats.ts";
import { CANVAS, checkCallouts, HERO_LINE, HOME_KITS, MAX_HERO_TEXT, planPost, POST, QUEST_LINES } from "../src/lib/home-demo.ts";
import { LANGS } from "../src/lib/translate.ts";

const TYPED = [HERO_LINE, "a", "GM", "Mainnet day: 1,204 blocks, zero downtime", "!!!", "متجرنا مفتوح الآن: ٤٠ مهمة", QUEST_LINES[3].line, "we just shipped the fastest way to swap tokens and it is open", "Orbit is live: trade in one tap on Robinhood Chain, lower fees"];

test("home: whatever is typed, every kit draws a post with six checks, and the labels stay readable", () => {
  assert.equal(planPost(HOME_KITS[0].kit, "W".repeat(MAX_HERO_TEXT)), null); // too wide to fit: the page says so and keeps the sample
  for (const k of HOME_KITS) for (const line of TYPED) {
    const l = planPost(k.kit, line);
    assert.ok(l, `${k.name}: ${line}`);
    const marks = checkCallouts(l);
    assert.deepEqual(marks.map((m) => m.name).sort(), l.checks.map((c) => c.name).sort());
    for (const m of marks) {
      assert.ok(m.y >= 20 && m.y <= CANVAS.h - 20, `${line}: ${m.name} label at ${m.y}`);
      assert.ok(m.to[0] >= POST.x - 1 && m.to[0] <= POST.x + POST.w + 1 && m.to[1] >= POST.y - 1 && m.to[1] <= POST.y + POST.h + 1, `${line}: ${m.name} points outside the post`);
    }
    for (const side of ["l", "r"]) {
      const ys = marks.filter((m) => m.side === side).map((m) => m.y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 39.9, `${line}: ${side} labels overlap`);
    }
  }
});

test("home: every sample on the page passes all six checks, and the language count is true", () => {
  for (const k of HOME_KITS) for (const line of [HERO_LINE, QUEST_LINES[0].line]) assert.ok(planPost(k.kit, line)!.pass, k.name);
  for (const f of ["x-banner", "square", "story"] as const) assert.ok(planPost(HOME_KITS[4].kit, QUEST_LINES[0].line, f)!.pass, f);
  for (const w of QUEST_LINES) {
    assert.ok(planPost(HOME_KITS[4].kit, w.line)!.pass, w.lang);
    assert.ok(LANGS.some((x) => x.name === w.lang), w.lang);
  }
  assert.equal(LANGS.length, 14);
});

test("layouts: the veil under the logo never ends in a hard line", () => {
  for (const f of FORMATS.filter((x) => x.text)) for (const k of HOME_KITS) {
    const l = planPost(k.kit, QUEST_LINES[0].line, f.id)!;
    for (const x of l.layers) if (x.type === "gradient") for (let i = 1; i < x.stops.length; i++) {
      const [[a, from], [b, to]] = [x.stops[i - 1], x.stops[i]];
      assert.ok(Math.abs(to - from) < 0.2 || b - a > 0.05, `${f.id}: ${from} to ${to} in ${(b - a).toFixed(3)}`);
    }
  }
});
