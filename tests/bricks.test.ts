import assert from "node:assert/strict";
import { test } from "node:test";
import { bricksLink, buildOf, checkBuild, FEWEST, matchColors, partsCsv, readBricksLink, partsOf, PER_STEP, SIZES, type Build } from "../src/lib/bricks.ts";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";

const INKS = ["#D8232A", "#1F5FD0", "#F6C21C"], rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function logo(at: (x: number, y: number) => number, w = 240, h = 240): Mark {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); if (c >= 0) rgba.set([...rgb(INKS[c]), 255], (y * w + x) * 4); }
  return markOf({ w, h, rgba }, INKS);
}
const r = (x: number, y: number) => Math.hypot(x - 120, y - 120);
const LOGOS: Record<string, Mark> = {
  disc: logo((x, y) => (r(x, y) < 120 ? 0 : -1)),
  ring: logo((x, y) => (x > 150 && y > 150 ? 1 : r(x, y) < 120 && r(x, y) > 62 ? 0 : -1)),
  rays: logo((x, y) => (r(x, y) > 50 && r(x, y) < 120 && Math.abs((((Math.atan2(y - 120, x - 120) / Math.PI) * 6 + 100.5) % 1) - 0.5) < 0.24 ? (x > 120 ? 1 : 2) : -1)),
  apart: logo((x) => (x < 90 ? 0 : x > 140 ? 2 : -1)),
  wide: logo((x, y) => (x % 120 < 80 && (y > 60 || x % 120 < 40) ? 1 : -1), 480, 120),
};
const builds: [string, Build][] = Object.entries(LOGOS).flatMap(([name, m]) => SIZES.map((s) => { const b = buildOf(m, s); assert.ok(b, name); return [`${name} ${s}`, b] as [string, Build]; }));

test("bricks: every stud of the logo is covered once, and every brick is held", () => {
  for (const [name, b] of builds) {
    const c = checkBuild(b);
    assert.ok(c.covered, `${name}: not covered`);
    assert.equal(c.overlaps, 0, name); assert.equal(c.loose, 0, name); assert.equal(c.groups, 1, name);
  }
});

test("bricks: a thin logo moves up to a bigger plate by itself, a full one keeps the plate asked for", () => {
  const plates = (name: string) => SIZES.map((s) => buildOf(LOGOS[name], s)!.plate);
  assert.deepEqual(plates("disc"), [24, 32, 48]);
  assert.deepEqual(plates("wide"), [48, 48, 48]);
  for (const [name, b] of builds) assert.ok(b.bricks.length >= FEWEST || b.plate === 48, `${name}: ${b.bricks.length}`);
});

test("bricks: joints miss the joints below them", () => {
  for (const [name, b] of builds) { const { stacked } = checkBuild(b); assert.ok(stacked < 0.3, `${name}: ${stacked.toFixed(2)}`); }
  const mean = builds.reduce((s, [, b]) => s + checkBuild(b).stacked, 0) / builds.length;
  assert.ok(mean < 0.15, mean.toFixed(2));
});

test("bricks: steps are small, in a buildable order, and use every brick once", () => {
  for (const [name, b] of builds) {
    assert.ok(checkBuild(b).ordered, name);
    assert.equal(b.steps[0].from, 0); assert.equal(b.steps.at(-1)!.to, b.bricks.length);
    b.steps.forEach((s, i) => { assert.ok(s.to > s.from && s.to - s.from <= PER_STEP, name); if (i) assert.equal(s.from, b.steps[i - 1].to); assert.ok(b.bricks.slice(s.from, s.to).every((k) => k.z === s.z)); });
  }
});

test("bricks: the parts list adds up, step by step and as a whole", () => {
  for (const [name, b] of builds) {
    const sum = (p: ReturnType<typeof partsOf>) => p.reduce((n, q) => n + q.count, 0), whole = partsOf(b);
    assert.equal(sum(whole), b.bricks.length, name);
    assert.equal(b.steps.reduce((n, s) => n + sum(partsOf(b, s.from, s.to)), 0), b.bricks.length);
    assert.equal(whole.reduce((n, p) => n + p.count * p.w * p.d, 0), b.tall.reduce((n, t) => n + t, 0));
    assert.ok(whole.filter((p) => p.w * p.d === 1).reduce((n, p) => n + p.count, 0) < b.bricks.length * 0.32, `${name}: too many single studs`);
  }
});

test("bricks: colors go to the nearest brick color, apart when they can be, and the distance is told", () => {
  const [red, near, white] = matchColors(["#C91A09", "#C5200F", "#FFFFFF"]);
  assert.deepEqual([red.name, red.off, white.name], ["Red", 0, "White"]);
  assert.equal(near.name, "Red");
  assert.ok(white.off > 0);
});

test("bricks: the same logo gives the same set; a logo with nothing left gives none", () => {
  assert.deepEqual(buildOf(LOGOS.ring, "small"), buildOf(LOGOS.ring, "small"));
  assert.equal(buildOf(logo((x, y) => (x < 3 ? 0 : y < 2 ? 0 : -1)), "small"), null);
});
test("bricks: the link comes back as it went, and the parts table has every brick", () => {
  for (const kit of [{ id: "ocean" }, { packed: "abc_123-X" }]) { const u = new URL(bricksLink("https://lumeo.technology", "large", kit)), r = readBricksLink(u.search, u.hash); assert.deepEqual(r, { size: "large", kit: "id" in kit ? kit.id : null, packed: "packed" in kit ? kit.packed : null }); }
  assert.equal(readBricksLink("?size=huge", "").size, "medium");
  const b = buildOf(LOGOS.ring)!, rows = partsCsv(b).trim().split("\r\n").slice(1).map((r) => r.split(","));
  assert.equal(rows.reduce((n, r) => n + Number(r[0]), 0), b.bricks.length + 1);
});
if (process.env.SHOW) for (const [name, b] of builds) console.log(name, b.bricks.length, b.steps.length, checkBuild(b).stacked.toFixed(2), partsOf(b).filter((p) => p.w * p.d === 1).reduce((n, p) => n + p.count, 0), b.plateColor.name, b.colors.map((c) => c.name + " " + c.off).join());
