import assert from "node:assert/strict";
import { test } from "node:test";
import { colorsOf, CRUMB, decide, diceAt, halve, healLink, paceOf, pieces, planOf, readHealLink, rightShare, step, steps, whole, wipe, type Body, type Plan } from "../src/lib/heal.ts";
import { contrast } from "../src/lib/color.ts";
import { markOf } from "../src/lib/logo-mark.ts";

const N = 480, COLORS = ["#2A17B8", "#FFF0D2", "#FF3E86"];
/** `paint` gives the color of a point from -1 to 1, or -1 for none. */
function plan(paint: (x: number, y: number) => number): Plan {
  const rgba = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = paint((x + 0.5) / (N / 2) - 1, (y + 0.5) / (N / 2) - 1); if (c >= 0) rgba.set([...[1, 3, 5].map((k) => parseInt(COLORS[c].slice(k, k + 2), 16)), 255], (y * N + x) * 4); }
  return planOf(markOf({ w: N, h: N, rgba }, COLORS))!;
}
const LOGOS: Record<string, Plan> = {
  /** Letters of a word: a cut along a slant shakes one of them loose. */
  word: plan((x, y) => (Math.abs(y) < 0.2 && [-0.8, -0.4, 0, 0.4, 0.8].some((c) => Math.abs(x - c) < 0.15 && !(Math.abs(x - c) < 0.05 && y > -0.05)) ? 2 : -1)),
  /** A P of a bar and a ball on a disc, three colors. */
  disc: plan((x, y) => (Math.hypot(x - 0.16, y + 0.24) < 0.42 ? 2 : Math.abs(x + 0.24) < 0.2 && Math.abs(y) < 0.66 ? 1 : Math.hypot(x, y) < 0.98 ? 0 : -1)),
  /** Twelve loose rays, like Lumeo's own mark. */
  rays: plan((x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) / (Math.PI / 6), k = Math.round(a); return r > 0.42 && r < 0.96 && Math.abs(Math.sin((a - k) * (Math.PI / 6)) * r) < 0.085 ? (k + 12) % 3 : -1; }),
  /** A thin ring with a line through it. */
  thin: plan((x, y) => (Math.abs(Math.hypot(x, y) - 0.92) < 0.045 || (Math.abs(y) < 0.045 && Math.abs(x) < 0.7) ? 0 : -1)),
  /** An angular S. */
  steps: plan((x, y) => (Math.abs(x) < 0.8 && Math.abs(y) < 0.95 && !(x > -0.3 && y > -0.6 && y < -0.18) && !(x < 0.3 && y < 0.6 && y > 0.18) ? 2 : -1)),
};
const grow = (b: Body, p: Plan, seed = 1) => { let n = 0; while (b.awake) { step(b, p, 0, seed); assert.ok(++n < 3000, "it never comes to rest"); } return n; };
/** Keeps each cell with the given chance. */
const thinned = (p: Plan, keep: (i: number, k: number) => boolean) => { const b = whole(p); p.places.forEach((i, k) => { if (!keep(i, k)) { b.cells[i] = 0; b.live--; } }); b.awake = true; return b; };

test("a logo becomes a few thousand cells, all of them joined", () => {
  for (const [name, p] of Object.entries(LOGOS)) {
    assert.ok(p.places.length > 1500 && p.places.length < 5600, `${name}: ${p.places.length}`);
    assert.equal(pieces(whole(p), p.W).length, 1, name);
    assert.ok(p.joins < p.places.length * 0.1, `${name}: ${p.joins} joining cells`);
  }
  assert.equal(LOGOS.disc.joins, 0); assert.equal(LOGOS.rays.parts, 12); assert.equal(LOGOS.thin.parts, 2);
});
test("only the six neighbors count: whatever happens elsewhere, a slot does the same", () => {
  const p = LOGOS.disc, D = steps(p.W);
  for (let t = 0; t < 300; t++) {
    const a = thinned(p, (i) => diceAt(t, i, 5) < 0.55), i = p.places[Math.floor(diceAt(t, 1, 6) * p.places.length)], near = new Set([i, ...D.map((d) => i + d)]);
    a.cells[i] = 0;
    const b = { ...a, cells: a.cells.map((v, j) => (near.has(j) ? v : diceAt(t, j, 8) < 0.5 ? 0 : p.places[Math.floor(diceAt(t, j, 9) * p.places.length)] + 1)), born: a.born.slice(), from: a.from.slice() };
    step(a, p, 0, t); step(b, p, 0, t);
    assert.equal(a.cells[i], b.cells[i]);
  }
});
test("a cell learns its place from its neighbors, not from where it lies: a seed that believes something else grows the logo around that", () => {
  const p = LOGOS.steps, shift = 2 * p.W - 1, wide: Plan = { ...p, H: p.H + 8, at: new Int8Array(p.W * (p.H + 8)).fill(-1) }, b = whole(wide);
  wide.at.set(p.at);
  b.cells.fill(0); const seed = p.places[p.places.length >> 1]; b.cells[seed + shift] = seed + 1; b.live = 1; b.awake = true;
  grow(b, wide);
  const right = p.places.filter((i) => b.cells[i + shift] === i + 1).length;
  assert.equal(right, p.places.length); assert.equal(b.live, p.places.length);
});
test("neighbors that contradict each other grow nothing, and the plan is where it stops", () => {
  const p = LOGOS.disc, D = steps(p.W), i = p.places[900], near = D.map((d) => i + d + 1);
  assert.equal(decide(near, D, p.at, 0), i + 1);
  assert.equal(decide(near.map((v, k) => (k ? v : v + 5)), D, p.at, 0), 0);
  assert.equal(decide([0, 0, 0, 0, 0, 0], D, p.at, 0), 0);
  const edge = p.at.findIndex((v, j) => v < 0 && p.at[j + 1] >= 0);
  assert.equal(decide([edge + 2, 0, 0, 0, 0, 0], D, p.at, 0), 0);
});
test("cut in two, each piece grows into the whole logo, and so do their pieces", () => {
  for (const [name, p] of Object.entries(LOGOS)) for (const turn of [-0.24, 0.5, 1.4]) {
    const b = whole(p), c = Math.cos(turn), s = Math.sin(turn);
    wipe(b, p, -c, -s, c, s, 0.8 * p.pitch);
    const two = pieces(b, p.W).slice(0, 2);
    assert.equal(two.length, 2, name);
    for (const half of two) {
      assert.ok(half.live < p.places.length * 0.75);
      grow(half, p); assert.equal(rightShare(half, p), 1, `${name} ${turn}`); assert.equal(half.live, p.places.length);
    }
  }
});
test("one cell is enough, wherever it sits, and none is not", () => {
  for (const [name, p] of Object.entries(LOGOS)) {
    for (let t = 0; t < 12; t++) { const one = Math.floor(diceAt(t, 2) * p.places.length), b = thinned(p, (_, k) => k === one), n = grow(b, p, t); assert.equal(rightShare(b, p), 1, `${name} from cell ${one}`); assert.ok(n < 700, `${n} steps`); }
    const none = thinned(p, () => false); grow(none, p); assert.equal(none.live, 0);
  }
});
test("holes and 50 to 99% of the cells lost at random all close again", () => {
  for (const [name, p] of Object.entries(LOGOS)) {
    for (const lost of [0.5, 0.9, 0.99]) for (let t = 0; t < 4; t++) { const b = thinned(p, (i, k) => k === 7 || diceAt(t, i, 3) > lost); grow(b, p, t); assert.equal(rightShare(b, p), 1, `${name}, ${lost} lost`); }
    const b = whole(p); let gone = 0;
    for (let t = 0; t < 6; t++) { const x = diceAt(t, 4) - 0.5, y = diceAt(t, 5) - 0.5; gone += wipe(b, p, x, y, x, y, 0.13); }
    assert.ok(gone > 50); grow(b, p); assert.equal(rightShare(b, p), 1, name);
  }
});
test("a cut through the middle is found that leaves two real halves", () => {
  for (const [name, p] of Object.entries(LOGOS)) for (let turn = 0; turn < 4; turn++) {
    const b = whole(p), line = halve(b, p, turn); assert.ok(line, name); assert.equal(b.live, p.places.length, "looking cuts nothing");
    wipe(b, p, ...line, 0.8 * p.pitch); const [one, two, third] = pieces(b, p.W);
    assert.ok(!third || third.live < CRUMB, `${name} ${turn}: a third piece of ${third?.live}`);
    assert.ok(one.live + two.live > 0.7 * p.places.length && two.live > 0.15 * p.places.length, `${name} ${turn}: ${one.live} and ${two.live}`);
  }
});
test("a ring of rays is joined all the way round: the same few cells at every ray", () => {
  const p = LOGOS.rays, sides = new Array(12).fill(0);
  p.places.forEach((i, k) => { if (p.at[i] === p.colors.length) sides[Math.floor(((Math.atan2(p.mid[k * 2 + 1], p.mid[k * 2]) / Math.PI / 2 + 1) % 1) * 12)]++; });
  assert.ok(sides.every((n) => n > 0), sides.join(" "));
});
test("the ground stands out from every color of the logo", () => {
  for (const tiles of [["#FFB020", "#FF6A1A", "#FF3E86", "#7A3DFF"], ["#111111"], ["#FFFFFF"], ["#FFFFFF", "#111111"], COLORS, ["#00A86B", "#F5F5F5"]]) {
    const c = colorsOf(tiles, tiles); for (const t of tiles) assert.ok(contrast(c.ground, t) > 1.45, `${c.ground} under ${t}`);
    assert.notEqual(c.glow, c.ground);
  }
});
test("a link carries the logo, the brush and the speed, and nonsense in it falls back", () => {
  const l = new URL(healLink("https://lumeo.technology", { id: "nova" }, { brush: "wide", speed: "slow" }));
  assert.deepEqual(readHealLink(l.search, l.hash), { kit: "nova", packed: null, brush: "wide", speed: "slow" });
  assert.equal(healLink("https://x.y", { packed: "abc" }, { brush: "thin", speed: "normal" }), "https://x.y/heal#abc");
  assert.deepEqual(readHealLink("?brush=toString&speed=9", ""), { kit: null, packed: null, brush: "thin", speed: "normal" });
});
test("every logo takes about the same time to mend", () => { for (const p of Object.values(LOGOS)) { const n = paceOf(p); assert.ok(n >= 22 && n <= 110, String(n)); } });
