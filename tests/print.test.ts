import assert from "node:assert/strict";
import { test } from "node:test";
import { strFromU8, unzipSync } from "fflate";
import { build, cleanSpec, closed, logoField, logoGrid, MAGNET, OBJECTS, PRESETS, stl, thicken, thinParts, threeMf, trace, type Mesh, type Spec } from "../src/lib/print.ts";

/** Coverage samples for logoGrid, from a test in mm relative to the logo box's centre (rows top to bottom). */
function coverage(s: Spec, inside: (x: number, y: number, w: number) => boolean): Float32Array {
  const g = logoGrid(s), W = g.nx + 1, out = new Float32Array(W * (g.ny + 1));
  for (let r = 0; r <= g.ny; r++) for (let i = 0; i < W; i++) out[r * W + i] = inside(-g.w / 2 + i * g.cell, g.h / 2 - r * g.cell, g.w) ? 1 : 0;
  return out;
}
/** A ring with a bar across it and a dot inside each half: outlines, holes and islands in holes. */
const ringLogo = (x: number, y: number, w: number) => {
  const r = Math.hypot(x, y) / w;
  return (r > 0.36 && r < 0.48) || (Math.abs(y) < w * 0.05 && r < 0.4) || Math.hypot(x, Math.abs(y) - w * 0.2) < w * 0.07;
};
const spec = (object: Spec["object"], o: Partial<Spec> = {}) => cleanSpec({ object, ...o });
const max = (a: number[]) => a.reduce((m, v) => Math.max(m, v), -Infinity), min = (a: number[]) => a.reduce((m, v) => Math.min(m, v), Infinity);
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

/** Joins vertices that sit at the same spot, as a slicer reading an STL does. */
function weld(xyz: number[][]): Mesh {
  const ids = new Map<string, number>(), pos: number[] = [], tri: number[] = [];
  for (const p of xyz) {
    const k = p.map((v) => v.toFixed(5)).join(",");
    if (!ids.has(k)) { ids.set(k, pos.length / 3); pos.push(...p); }
    tri.push(ids.get(k)!);
  }
  return { pos, tri };
}

for (const object of OBJECTS) {
  test(`print: the ${object} is closed solids and the sizes it was asked for`, () => {
    const s = spec(object), m = build(s, logoField(s, coverage(s, ringLogo)));
    assert.ok(m.bodies.length >= 2);
    for (const b of m.bodies) {
      const c = closed(b.mesh);
      assert.ok(c.closed, `${object} ${b.part} is not closed`);
      assert.ok(c.volume > 0, `${object} ${b.part} faces point in`);
    }
    assert.ok(m.checks.find((c) => c.id === "closed")!.ok);
    const base = m.bodies[0].mesh, xs = base.pos.filter((_, i) => i % 3 === 0), zs = base.pos.filter((_, i) => i % 3 === 2);
    near(max(xs) - min(xs), s.size, 0.02, `${object} width`);
    near(max(zs), s.base, 1e-9, `${object} base height`);
    const logo = m.bodies.find((b) => b.part === "logo")!.mesh, lz = logo.pos.filter((_, i) => i % 3 === 2);
    near(min(lz), s.base, 1e-9, "logo sits on the base");
    near(max(lz), s.base + s.raise, 1e-9, "logo height");
    if (object !== "sign") near(m.size[2], s.base + s.raise, 1e-9, "total height");
    // Caps from the outlines, not one per grid cell: a small file.
    assert.ok(m.triangles < 12000, `${object}: ${m.triangles} triangles`);
  });
}

test("print: a coaster's base holds the volume of its disc, a magnet's less its pocket", () => {
  const c = spec("coaster", { size: 90, base: 4 }), mc = build(c, logoField(c, coverage(c, ringLogo)));
  near(closed(mc.bodies[0].mesh).volume, Math.PI * 45 * 45 * 4, Math.PI * 45 * 45 * 4 * 0.002, "coaster volume");
  const g = spec("magnet", { size: 50, base: 4.5 }), mg = build(g, logoField(g, coverage(g, ringLogo)));
  const want = Math.PI * 25 * 25 * 4.5 - Math.PI * (MAGNET.pocketD / 2) ** 2 * MAGNET.pocketT;
  near(closed(mg.bodies[0].mesh).volume, want, want * 0.003, "magnet volume");
  assert.ok(mg.checks.find((x) => x.label === "Above the magnet")!.ok);
  assert.equal(build(spec("magnet", { base: 3.5 }), logoField(spec("magnet", { base: 3.5 }), coverage(spec("magnet", { base: 3.5 }), ringLogo))).checks.find((x) => x.label === "Above the magnet")!.ok, false);
});

test("print: the keychain's ring hole goes right through, the sign has a foot and stands", () => {
  const k = spec("keychain", { size: 40 }), mk = build(k, logoField(k, coverage(k, ringLogo)));
  // A hole is a second outline in the base: its own loop of walls, so more than one loop is traced.
  const ys = mk.bodies[0].mesh.pos.filter((_, i) => i % 3 === 1);
  assert.ok(max(ys) > 20 + 4, "the tab rises above the body");
  const s = spec("sign"), ms = build(s, logoField(s, coverage(s, ringLogo)));
  assert.equal(ms.bodies.filter((b) => b.part === "base").length, 2);
  assert.ok(ms.bodies.every((b) => b.stand), "every part knows where it stands");
  assert.ok(ms.checks.filter((c) => c.label.startsWith("Foot")).every((c) => c.ok));
});

test("print: diagonal-only touches and saddles still trace closed", () => {
  const s = spec("keychain"), m = build(s, logoField(s, coverage(s, (x, y) => (Math.floor(x / 0.5) + Math.floor(y / 0.5)) % 2 === 0 && Math.abs(x) < 6 && Math.abs(y) < 6)));
  assert.ok(m.bodies.every((b) => closed(b.mesh).closed));
});

test("print: the STL holds every triangle and stays closed once its corners are welded", () => {
  const s = spec("keychain"), m = build(s, logoField(s, coverage(s, ringLogo))), f = stl(m), d = new DataView(f.buffer);
  const n = d.getUint32(80, true);
  assert.equal(n, m.triangles);
  assert.equal(f.length, 84 + n * 50);
  const xyz: number[][] = [];
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) xyz.push([0, 1, 2].map((k) => d.getFloat32(84 + t * 50 + 12 + v * 12 + k * 4, true)));
  const c = closed(weld(xyz));
  assert.ok(c.closed, "STL is not watertight");
  const zs = xyz.map((p) => p[2]), xs = xyz.map((p) => p[0]);
  near(min(zs), 0, 1e-5, "on the bed");
  near(max(zs), s.base + s.raise, 1e-4, "STL height");
  near(max(xs) - min(xs), s.size, 0.02, "STL width");
});

test("print: the two-color 3MF keeps base and logo as separate, colored, closed objects", () => {
  const s = spec("coaster"), m = build(s, logoField(s, coverage(s, ringLogo)));
  const read = (two: boolean) => {
    const files = unzipSync(threeMf(m, "Acme coaster", two ? { base: "#101014", logo: "#ff7a1a" } : null));
    assert.ok(files["[Content_Types].xml"] && files["_rels/.rels"]);
    return strFromU8(files["3D/3dmodel.model"]);
  };
  const xml = read(true), objects = [...xml.matchAll(/<object id="(\d+)"[^>]*name="([^"]+)"[^>]*>(.*?)<\/object>/gs)];
  assert.deepEqual(objects.map((o) => o[2]), ["Base", "Logo"]);
  assert.match(xml, /displaycolor="#101014FF"/);
  assert.match(xml, /displaycolor="#FF7A1AFF"/);
  assert.equal([...xml.matchAll(/<item objectid=/g)].length, 2);
  for (const [, , , body] of objects) {
    const pos = [...body.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g)].flatMap((v) => [+v[1], +v[2], +v[3]]);
    const tri = [...body.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"\/>/g)].flatMap((v) => [+v[1], +v[2], +v[3]]);
    assert.ok(closed({ pos, tri }).closed);
  }
  const one = read(false);
  assert.equal([...one.matchAll(/<object /g)].length, 1);
  assert.doesNotMatch(one, /basematerials/);
  assert.match(one, /unit="millimeter"/);
});

test("print: lines thinner than the wall are found, sharp corners are not, and thickening fixes them", () => {
  const s = spec("coaster"), bar = (w: number) => logoField(s, coverage(s, (x, y) => Math.abs(y) < w / 2 && Math.abs(x) < 15));
  assert.ok(thinParts(bar(0.5), 0.8).area > 5, "a 0.5 mm line is thin");
  assert.equal(thinParts(bar(2), 0.8).area, 0, "a 2 mm bar with square corners is fine");
  const fixed = thicken(bar(0.5), 0.8);
  assert.equal(thinParts(fixed, 0.8).area, 0);
  const m = build(s, bar(0.5));
  assert.equal(m.checks.find((c) => c.id === "lines")!.ok, false);
  assert.ok(m.thin && m.thin.tri.length > 0);
  assert.equal(build(s, fixed).checks.find((c) => c.id === "lines")!.ok, true);
});

test("print: sizes are kept inside each object's limits", () => {
  assert.equal(cleanSpec({ object: "coaster", size: 500 }).size, PRESETS.coaster.size[2]);
  assert.equal(cleanSpec({ object: "keychain", size: Number.NaN }).size, PRESETS.keychain.size[0]);
  assert.equal(cleanSpec({ object: "magnet", wall: 9 }).wall, 1.6);
  assert.equal(trace({ nx: 4, ny: 4, h: 1, x0: 0, y0: 0, v: new Float32Array(25).fill(1) }).loops.length, 1, "a field full to its edge still gets an outline");
});
