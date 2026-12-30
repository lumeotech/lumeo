import assert from "node:assert/strict";
import { test } from "node:test";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";
import { ARCH, BALL, botKeys, dressOf, energyOf, FLIP, HZ, KEYS, LANE, MID, newGame, pinballLink, play, readPinballLink, SIZE, step, tableOf, type Game, type Input, type Table } from "../src/lib/pinball.ts";
import { contrast } from "../src/lib/color.ts";

/** A mark drawn by a rule, on 0 to 100 both ways; the rule gives a color's number or -1. */
function draw(rule: (x: number, y: number) => number, colors = ["#E63C1E", "#143CDC"]): Mark {
  const n = 400, rgba = new Uint8ClampedArray(n * n * 4), rgb = colors.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = rule((x + 0.5) / 4, (y + 0.5) / 4); if (c >= 0) rgba.set([...rgb[c], 255], (y * n + x) * 4); }
  return markOf({ w: n, h: n, rgba }, colors);
}
const from = (x: number, y: number) => Math.hypot(x - 50, y - 50);
const MARKS: Record<string, Mark> = {
  // A cup, a box with shelves, a closed ring, a flat top, a funnel, twelve thin rays, two colors with a gap between.
  U: draw((x, y) => (y < 60 ? x < 25 || x > 75 : Math.hypot(x - 50, y - 60) < 50 && Math.hypot(x - 50, y - 60) > 25 && y < 100) ? 0 : -1),
  E: draw((x, y) => (x < 25 || y < 18 || y > 82 || (y > 41 && y < 59 && x < 85) ? 0 : -1)),
  ring: draw((x, y) => (from(x, y) < 50 && from(x, y) > 34 ? 0 : -1)),
  slab: draw(() => 0),
  V: draw((x, y) => (Math.abs(Math.abs(x - 50) - (100 - y) / 2.2) < 8 ? 0 : -1)),
  rays: draw((x, y) => { const a = Math.atan2(y - 50, x - 50), r = from(x, y), k = (Math.round(a / (Math.PI / 6)) * Math.PI) / 6; return r > 20 && r < 50 && Math.abs(r * Math.sin(a - k)) < 4.5 ? 0 : -1; }),
  halves: draw((x, y) => (from(x, y) > 48 ? -1 : x < 44 ? 0 : x > 58 ? 1 : -1)),
};
const TABLES = Object.fromEntries(Object.entries(MARKS).map(([k, m]) => [k, tableOf(m)!])) as Record<string, Table>;
/** How deep the ball is in the nearest wall. */
const deepIn = (t: Table, g: Game) => t.segs.reduce((most, s) => { const dx = s.bx - s.ax, dy = s.by - s.ay, k = Math.min(1, Math.max(0, ((g.x - s.ax) * dx + (g.y - s.ay) * dy) / (dx * dx + dy * dy || 1))); return Math.max(most, BALL + s.t - Math.hypot(g.x - s.ax - k * dx, g.y - s.ay - k * dy)); }, 0);
/** Whether a point is inside one of the logo's own parts. */
const inPart = (t: Table, x: number, y: number) => t.parts.some((p) => { let c = false; for (const l of p.loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; });

test("pinball: every logo gives a table with something to collect, and open lanes on both sides", () => {
  for (const [name, t] of Object.entries(TABLES)) {
    assert.ok(t.parts.length >= 3 && t.parts.length <= 14, `${name} has ${t.parts.length} parts`);
    for (const l of [...t.parts.flatMap((p) => p.loops), ...t.covers]) for (const [x, y] of l) assert.ok(x > 2 * BALL + 3.3 && x < LANE.x - LANE.half - 2 * BALL - 3 && y > 24 && y < 62, `${name} reaches ${x}, ${y}`);
    for (let i = 0; i < t.parts.length; i++) assert.ok(t.segs.some((s) => s.part === i), `${name}: nothing can hit part ${i}`);
  }
  assert.equal(TABLES.rays.parts.length, 12);
  assert.equal(TABLES.halves.parts.length >= 3, true);
  assert.equal(tableOf(draw((x, y) => (Math.hypot(x - 50, y - 50) < -1 ? 0 : -1))), null);
});

test("pinball: the same keys give the same game, to the last digit", () => {
  const keys: Input[] = [[0, KEYS.plunger], [70, 0]];
  for (let i = 0; i < 80; i++) keys.push([200 + i * 37, i % 3]);
  const a = play(TABLES.E, keys, HZ * 40), b = play(TABLES.E, keys, HZ * 40);
  assert.deepEqual(a, b);
  assert.ok(a.score > 0);
  assert.notDeepEqual(play(TABLES.E, [[0, KEYS.plunger], [71, 0], ...keys.slice(2)], HZ * 40), a);
});

test("pinball: a ball gains nothing on its own, only from a flipper, a bumper, a slingshot or the shove", () => {
  for (const [name, t] of Object.entries(TABLES)) for (let s = 0; s < 6; s++) {
    // No keys but the plunger: whatever goes up is a kick, and those are told.
    const g = newGame(t); let last = Infinity;
    while (g.phase !== "lost" && g.tick < HZ * 60) {
      const flying = g.phase === "play"; last = flying ? energyOf(g) : Infinity;
      step(t, g, g.tick < 20 + s * 16 ? KEYS.plunger : 0);
      if (flying && g.phase === "play" && !g.hits.some((h) => ["part", "sling", "nudge", "full"].includes(h.kind))) assert.ok(energyOf(g) <= last + 1e-6, `${name}: ${last} grew to ${energyOf(g)} at ${g.x}, ${g.y}`);
    }
  }
});

test("pinball: nothing goes through a wall, at any speed", () => {
  for (const [name, t] of Object.entries(TABLES)) for (let s = 0; s < 120; s++) {
    // Thrown at full speed in every direction from the open part above the flippers.
    const g = newGame(t), a = (s / 120) * Math.PI * 2; Object.assign(g, { phase: "play", x: MID, y: 66, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, open: false });
    for (let i = 0; i < 240 && g.phase === "play"; i++) {
      step(t, g, i % 50 < 25 ? 3 : 0);
      if (g.phase !== "play") break;
      assert.ok(g.x > 0 && (g.x < LANE.x || g.y < LANE.top) && g.y > 0, `${name}: out at ${g.x}, ${g.y}`);
      assert.ok(g.y > ARCH.y || Math.hypot(g.x - ARCH.x, g.y - ARCH.y) < ARCH.r - BALL + 0.35, `${name}: through the arch at ${g.x}, ${g.y}`);
      assert.ok(!inPart(t, g.x, g.y), `${name}: inside the logo at ${g.x}, ${g.y}`);
      if (g.y < FLIP.y - 8) assert.ok(deepIn(t, g) < 0.4, `${name}: ${deepIn(t, g)} deep at ${g.x}, ${g.y}`);
    }
  }
});

test("pinball: no logo keeps a ball: put down anywhere, it comes out by itself", () => {
  for (const [name, t] of Object.entries(TABLES)) for (let x = 2; x < LANE.x - 2.2; x += 1.9) for (let y = 14; y < 70; y += 2.3) {
    const g = newGame(t); Object.assign(g, { phase: "play", x, y, open: false });
    if (inPart(t, x, y) || deepIn(t, g) > 0 || t.parts.some((p) => p.loops.flat().some(([a, b]) => Math.hypot(a - x, b - y) < BALL))) continue;
    // Spots shut in behind a cover are not on the way of any ball.
    if (t.covers.some((l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; })) continue;
    while (g.phase === "play" && g.tick < HZ * 90) step(t, g, 0);
    assert.notEqual(g.phase, "play", `${name}: still there from ${x.toFixed(1)}, ${y.toFixed(1)}: ${g.x}, ${g.y}`);
  }
});

test("pinball: lighting every part pays, raises the multiplier and starts again; three balls make a game", () => {
  const t = TABLES.halves, g = newGame(t); let full = 0;
  for (let i = 0; i < HZ * 900 && g.phase !== "over"; i++) { const was = g.mult, lit = g.lit.filter(Boolean).length; step(t, g, botKeys(g, 0.6)); if (g.hits.some((h) => h.kind === "full")) { full++; assert.ok(g.mult === Math.min(6, was + 1) && lit === t.parts.length - 1 && !g.lit.some(Boolean)); } }
  assert.ok(full > 0); assert.equal(g.phase, "over"); assert.equal(g.ball, 3);
  const done = g.score; for (let i = 0; i < 300; i++) step(t, g, 7);
  assert.equal(g.score, done);
  assert.ok(g.y > SIZE.h);
});

test("pinball: a link brings back the table and the score to beat, and a broken score is no score", () => {
  const back = (u: string) => { const l = new URL(u); return readPinballLink(l.search, l.hash); };
  assert.deepEqual(back(pinballLink("https://lumeo.technology", { id: "lumeo" }, 48210)), { kit: "lumeo", packed: null, beat: 48210 });
  assert.deepEqual(back(pinballLink("https://lumeo.technology", { packed: "abc_-9" })), { kit: null, packed: "abc_-9", beat: 0 });
  for (const v of ["-5", "1e9", "12.5", "999999999", "x"]) assert.equal(readPinballLink(`?beat=${v}`, "").beat, 0);
});

test("pinball: every part of a logo stands out from the playfield, and the stripes from each other", () => {
  for (const brand of [["#FFB627", "#FF6B35", "#F0479E", "#7B4DFF"], ["#E63C1E"], ["#111111"], ["#FFFFFF"], ["#1447E0", "#FFC81E"], ["#663399", "#FFCC00"], ["#00A35A", "#FFFFFF"], ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"]]) {
    const d = dressOf(brand, brand.slice(0, 2));
    for (const c of brand.slice(0, 2)) assert.ok(contrast(c, d.ground) > 1.3, `${brand}: ${c} on ${d.ground}`);
    assert.ok(contrast(d.a, d.b) > 1.1 && contrast(d.a, d.ground) > 1.2, `${brand}: ${JSON.stringify(d)}`);
    assert.ok(contrast(d.ink, d.light) > 9);
  }
});
