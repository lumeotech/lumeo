import assert from "node:assert/strict";
import { test } from "node:test";
import { BOX, BALL, CHUTE, clawLink, COUNT, emptyMachine, fingersOn, KEYS, LINES, lineIn, newMachine, play, pour, readClawLink, settle, step, targets, THICK, toyOf, tryAt, under, type Input, type LogoToy, type Machine } from "../src/lib/claw.ts";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";

/** A mark drawn by a rule, on 0 to 100 both ways; the rule gives a color's number or -1. */
function draw(rule: (x: number, y: number) => number, colors = ["#E63C1E", "#143CDC"]): Mark {
  const n = 400, rgba = new Uint8ClampedArray(n * n * 4), rgb = colors.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = rule((x + 0.5) / 4, (y + 0.5) / 4); if (c >= 0) rgba.set([...rgb[c], 255], (y * n + x) * 4); }
  return markOf({ w: n, h: n, rgba }, colors);
}
const from = (x: number, y: number) => Math.hypot(x - 50, y - 50);
const MARKS: Record<string, Mark> = {
  E: draw((x, y) => (x < 25 || y < 18 || y > 82 || (y > 41 && y < 59 && x < 85) ? 0 : -1)),
  ring: draw((x, y) => (from(x, y) < 50 && from(x, y) > 34 ? 0 : -1)),
  rays: draw((x, y) => { const a = Math.atan2(y - 50, x - 50), r = from(x, y), k = (Math.round(a / (Math.PI / 6)) * Math.PI) / 6; return r > 20 && r < 50 && Math.abs(r * Math.sin(a - k)) < 4.5 ? 0 : -1; }),
  word: draw((x, y) => (y > 40 && y < 60 && x % 34 < 22 ? 0 : -1)),
};
const TOYS = Object.fromEntries(Object.entries(MARKS).map(([k, m]) => [k, toyOf(m)!])) as Record<string, LogoToy>;
/** How far any toy still in the machine is outside of it. */
function outside(m: Machine) {
  let worst = 0;
  for (let i = 0; i < m.n; i++) if (!m.out[i]) { const r = m.kind[i] ? BALL : THICK, [x, y, z] = m.p.slice(i * 3, i * 3 + 3), chute = x < CHUTE.x && z > CHUTE.z; worst = Math.max(worst, Math.abs(x) + r - BOX.x, Math.abs(z) + r - BOX.z, (chute ? -CHUTE.deep : 0) + r - y); }
  return worst;
}

test("claw: every logo becomes one solid toy that fits the claw, and no logo gives none", () => {
  for (const [name, t] of Object.entries(TOYS)) { assert.ok(t.shape.n >= 3 && t.shape.n <= 22, name); assert.ok(t.shape.wide > 3 && t.shape.wide < 8.5, `${name} ${t.shape.wide}`); assert.ok(t.inks.length >= 1 && t.core.length >= 1, name); }
  assert.equal(toyOf(draw(() => -1)), null);
});

test("claw: the heap comes to rest inside the box, and stays exactly where it is", () => {
  for (const t of Object.values(TOYS)) {
    const m = newMachine(7, t);
    assert.equal(m.n, COUNT);
    assert.ok(outside(m) < 0.3, `${outside(m)}`);
    const was = m.p.slice();
    for (let i = 0; i < 360; i++) step(m, 0);
    assert.deepEqual(m.p, was);
  }
});

test("claw: the same seed and keys give the same game, another seed another heap", () => {
  const keys: Input[] = [], a = newMachine(3, TOYS.E), i = targets(a)[0], got = tryAt(a, a.p[i * 3], a.p[i * 3 + 2], undefined, keys), b = play(newMachine(3, TOYS.E), keys, a.tick);
  assert.deepEqual(b.p, a.p); assert.deepEqual(b.q, a.q); assert.deepEqual(b.won, got);
  assert.notDeepEqual(newMachine(4, TOYS.E).p, newMachine(3, TOYS.E).p);
});

test("claw: a drop well aimed wins often enough, and nothing leaves the box but through the chute", () => {
  let won = 0, tries = 0, worst = 0;
  for (const t of Object.values(TOYS)) for (let seed = 1; seed <= 4; seed++) {
    const m = newMachine(seed, t);
    for (let k = 0; k < 4; k++) { const i = targets(m)[0]; won += tryAt(m, m.p[i * 3], m.p[i * 3 + 2], (s) => { worst = Math.max(worst, outside(s)); }).length ? 1 : 0; tries++; assert.equal(m.claw.phase, "steer"); }
  }
  console.log(`won ${won} of ${tries} well-aimed tries; a toy was never more than ${worst.toFixed(2)} cm into a wall`);
  assert.ok(won / tries > 0.3 && won / tries < 0.85, `${won} of ${tries}`);
  assert.ok(worst < 1, `${worst}`);
});

test("claw: a toy goes up only while a finger touches it or a toy that a finger touches", () => {
  const m = newMachine(3, TOYS.ring), i = targets(m)[0]; let alone = 0, held = 0;
  tryAt(m, m.p[i * 3], m.p[i * 3 + 2], (s) => { if (s.claw.phase !== "up") return; for (let k = 0; k < s.n; k++) if (!s.out[k] && s.p[k * 3 + 1] > 27) { const on = fingersOn(s, k); held += on ? 1 : 0; alone += !on && s.v[k * 3 + 1] > 15 && !Array.from({ length: s.touch.n }, (_, c) => c).some((c) => (s.touch.a[c] === k || s.touch.b[c] === k) && s.touch.jn[c] > 0) ? 1 : 0; } });
  assert.ok(alone <= held * 0.1, `${alone} of ${held}`);
});

test("claw: the carriage stops at the ends of its rails", () => {
  const m = newMachine(1, TOYS.E);
  for (let i = 0; i < 400; i++) step(m, KEYS.right | KEYS.back);
  assert.ok(m.claw.x < BOX.x - 5 && m.claw.z > -BOX.z + 5);
});

test("claw: the link brings back the logo, the seed and the lines, and cuts what it should not carry", () => {
  const lines = ["You found the launch date", "Ça marche 日本", "<b>bold</b>", "  two   spaces ", "x".repeat(90), "a sixth"], link = clawLink("https://lumeo.technology", "1.abc-_.DEF", { seed: 4711, lead: 2, lines }), got = readClawLink(new URL(link).hash);
  assert.equal(new URL(link).search, "");
  assert.equal(got.packed, "1.abc-_.DEF"); assert.equal(got.setup!.seed, 4711); assert.equal(got.setup!.lead, 2);
  assert.deepEqual(got.setup!.lines, [...lines.slice(0, 3), "two spaces", "x".repeat(LINES.long)]);
  assert.equal(lineIn(got.setup!, 6), lines[1]); assert.equal(lineIn({ lines: [] }, 3), "");
  for (const bad of ["", "#", "#1.a.b~%%%", "#1.a.b~AAAA", "#1.a.b~" + "A".repeat(5000)]) assert.equal(readClawLink(bad).setup, null);
});

test("claw: the landing mark lies on the toy below, and the claw comes down there", () => {
  const m = newMachine(6, TOYS.ring), i = targets(m)[0]; let mark = { y: 0, toy: -1, off: 9 }, x = 0, z = 0, low = 99, side = 0;
  tryAt(m, m.p[i * 3], m.p[i * 3 + 2], (s) => { if (s.claw.phase === "steer" && !s.won.length && s.tick < 1500 && low > 90) { mark = under(s); x = s.claw.x; z = s.claw.z; } else if (s.claw.phase === "down") { low = Math.min(low, s.claw.p[1]); if (s.claw.p[1] > mark.y + 12) side = Math.hypot(s.claw.p[0] - x, s.claw.p[2] - z); } });
  assert.equal(mark.toy, i); assert.ok(mark.off < 0.6, `${mark.off}`);
  for (let seed = 1; seed < 7; seed++) {
    const w = newMachine(seed, TOYS.ring);
    for (let x = -21; x <= 21; x += 2) for (let z = -7; z <= 7; z += 2) { w.claw.x = x; w.claw.z = z; const s = settle(w); if (x < -13 && z > -1) { assert.deepEqual([s.x, s.z], [x, z]); continue; } w.claw.x = s.x; w.claw.z = s.z; assert.equal(under(w).toy, s.toy); if (s.toy >= 0) assert.deepEqual(settle(w), s); }
  }
  assert.ok(mark.y > m.p[1] - 20 && mark.y < BOX.h && side < 1.5, `${mark.y} ${side}`);
});

test("claw: a heap that falls a little at a time ends up exactly like one that falls in one go", () => {
  for (const [kind, seed] of [["ring", 3], ["E", 11]] as const) {
    const a = newMachine(seed, TOYS[kind]), b = emptyMachine(seed, TOYS[kind]); let n = 1; while (!pour(b, n)) n = (n % 7) + 1;
    assert.deepEqual([b.p, b.q, b.kind, b.tick], [a.p, a.q, a.kind, a.tick]);
    const i = targets(a)[0], x = a.p[i * 3], z = a.p[i * 3 + 2]; assert.deepEqual(tryAt(b, x, z), tryAt(a, x, z)); assert.deepEqual(b.p, a.p);
  }
});
