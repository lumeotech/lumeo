import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, deflateSync } from "node:zlib";
import { luminance } from "../src/lib/color.ts";
import { CREW_MAX, crewLink, FACE, gradeInks, gradeLut, gradePixels, headerFaces, readCrewLink, readTag, tagPng, WALL_MAX, wallPlan } from "../src/lib/crew.ts";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "../src/lib/game/link.ts";

const ORIGIN = "https://lumeo.technology";
const KIT = ["#101014", "#FF7A1A", "#F5F1EA"];

test("crew: a ready-made kit joins by id with the crew's name in the address", () => {
  const u = new URL(crewLink(ORIGIN, { id: "starter_x", crew: "Acme core team" }));
  assert.equal(u.pathname, "/crew");
  assert.deepEqual(readCrewLink(u.search, u.hash), { kit: "starter_x", crew: "Acme core team", packed: null });
  assert.equal(new URL(crewLink(ORIGIN, { id: "starter_x", crew: "" })).searchParams.has("c"), false);
  assert.deepEqual(readCrewLink("", ""), { kit: null, crew: "", packed: null });
  assert.equal(readCrewLink(`?kit=a&c=${"x".repeat(80)}`, "").crew.length, CREW_MAX);
});

test("crew: an own kit travels packed in /play's format, its title is the crew", () => {
  const logo: Pixels = { w: 32, h: 32, rgba: new Uint8ClampedArray(32 * 32 * 4).fill(255) };
  const game = cleanGame({ name: "Acme", title: "Acme builders", message: "", url: "", colors: KIT, display: "display", body: "text", scene: null })!;
  const packed = encodeGame(game, fitLogo(() => logo).bytes), u = new URL(crewLink(ORIGIN, { packed }));
  const read = readCrewLink(u.search, u.hash);
  assert.equal(read.packed, packed);
  assert.equal(decodeGame(read.packed!)!.game.title, "Acme builders");
});

test("crew: the grade's ramp only gets lighter, for dark, light and loud kits", () => {
  for (const kit of [KIT, ["#F5F1EA", "#FFE500", "#111111"], ["#0B3D2E", "#2FD27F"], ["#FFFFFF", "#000000"], ["#777777"]]) {
    const lut = gradeLut(kit);
    let last = -1;
    for (let i = 0; i < 256; i += 15) {
      const l = luminance([lut[i * 3], lut[i * 3 + 1], lut[i * 3 + 2]]);
      assert.ok(l >= last - 0.02, `${kit} at ${i}`);
      last = l;
    }
    const { dark, light } = gradeInks(kit);
    assert.ok(luminance(light) - luminance(dark) > 0.3, `${kit} has room between its ends`);
  }
});

/** A square "photo": a face-sized disc of one grey on a ground of another, everything scaled by `light`. */
function photo(side: number, light: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const dx = (x / side - FACE.cx) / FACE.rx, dy = (y / side - FACE.cy) / FACE.ry, face = dx * dx + dy * dy < 0.6, v = (face ? 150 + ((x * 7 + y * 3) % 60) : 60) * light;
    px.set([v, v * 0.9, v * 0.8, 255], (y * side + x) * 4);
  }
  return px;
}

test("crew: a dim photo and a bright photo come out with the same light", () => {
  const lut = gradeLut(KIT), side = 120, dim = photo(side, 0.45), bright = photo(side, 1.3);
  gradePixels(dim, side, side, lut); gradePixels(bright, side, side, lut);
  const mean = (px: Uint8ClampedArray) => { let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (px.length / 4) / 3; };
  assert.ok(Math.abs(mean(dim) - mean(bright)) < 6, `${mean(dim)} vs ${mean(bright)}`);
  // Every pixel is now one of the grade's colors.
  const inks = new Set(Array.from({ length: 256 }, (_, i) => `${lut[i * 3]},${lut[i * 3 + 1]},${lut[i * 3 + 2]}`));
  for (let i = 0; i < dim.length; i += 4 * 37) assert.ok(inks.has(`${dim[i]},${dim[i + 1]},${dim[i + 2]}`));
  assert.equal(dim[3], 255);
});

test("crew: a flat photo does not blow up into noise", () => {
  const lut = gradeLut(KIT), px = new Uint8ClampedArray(40 * 40 * 4).fill(128);
  gradePixels(px, 40, 40, lut);
  assert.ok(px.every((v, i) => i % 4 === 3 || v === px[i % 4]));
});

test("crew: the wall fits everyone inside the frame without overlaps, last row centred", () => {
  for (const [W, H] of [[1920, 1080], [1080, 1080]]) {
    for (let n = 1; n <= WALL_MAX; n++) {
      const p = wallPlan(n, W, H);
      assert.equal(p.cells.length, n);
      for (const c of p.cells) {
        assert.ok(c.cx - p.r >= p.pad - 1 && c.cx + p.r <= W - p.pad + 1, `${W}x${H} n=${n} x`);
        assert.ok(c.cy - p.r > p.title.y && c.cy + p.r * 1.7 <= H - p.pad + 1, `${W}x${H} n=${n} y`);
      }
      for (const a of p.cells) for (const b of p.cells) if (a !== b) assert.ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) >= p.r * 2, `${W}x${H} n=${n} overlap`);
      const rows = [...new Set(p.cells.map((c) => c.cy))], last = p.cells.filter((c) => c.cy === rows[rows.length - 1]);
      assert.ok(Math.abs((last[0].cx + last[last.length - 1].cx) / 2 - W / 2) < 1);
    }
  }
  assert.ok(wallPlan(3, 1920, 1080).r > wallPlan(12, 1920, 1080).r);
  assert.equal(wallPlan(40, 1920, 1080).cells.length, WALL_MAX);
});

test("crew: the header's faces stay out of the corner X's profile picture covers", () => {
  for (let n = 1; n <= WALL_MAX; n++) for (const f of headerFaces(n)) {
    assert.ok(f.cx - f.r >= 1500 * 0.36 - 1 && f.cx + f.r <= 1500 && f.cy + f.r <= 500, `n=${n}`);
  }
});

/** The smallest real PNG: 1 × 1, one red pixel. */
function png(): Uint8Array {
  const crc = (b: Uint8Array) => crc32(b);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer);
    v.setUint32(0, data.length); out.set(new TextEncoder().encode(type), 4); out.set(data, 8); v.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer);
  v.setUint32(0, 1); v.setUint32(4, 1); ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.from([0, 255, 0, 0]))), chunk("IEND", new Uint8Array())];
  return Uint8Array.from(parts.flatMap((p) => [...p]));
}

test("crew: a profile picture carries its name, role and crew to the lead's wall", () => {
  const plain = png(), tagged = tagPng(plain, { name: "Sam Rivera", role: "Community", crew: "Acme builders" });
  assert.deepEqual(readTag(tagged), { name: "Sam Rivera", role: "Community", crew: "Acme builders" });
  assert.equal(readTag(plain), null);
  assert.equal(readTag(new Uint8Array([1, 2, 3])), null);
  // Still a PNG that ends in IEND, and the tag's checksum is right (a strict reader would drop it otherwise).
  assert.deepEqual([...tagged.subarray(tagged.length - 8, tagged.length - 4)], [73, 69, 78, 68]);
  const at = plain.length - 12, view = new DataView(tagged.buffer), len = view.getUint32(at);
  assert.equal(view.getUint32(at + 8 + len), crc32(tagged.subarray(at + 4, at + 8 + len)));
  // Words are cleaned on the way in and out.
  assert.equal(readTag(tagPng(plain, { name: `Sam${"\u0000"}\n  R`, role: "x".repeat(99), crew: "" }))!.name, "Sam R");
  assert.throws(() => tagPng(new Uint8Array(30), { name: "", role: "", crew: "" }));
});
