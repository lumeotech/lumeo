import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync, strToU8 } from "fflate";
import { cleanSide, decodeCollab, encodeCollab, inkOn, mergePalette, type Collab } from "../src/lib/collab.ts";
import { contrast } from "../src/lib/color.ts";
import { packLogo, to64, type Pixels } from "../src/lib/game/link.ts";

const dot = (): Pixels => {
  const w = 24, h = 24, rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; if ((x - 12) ** 2 + (y - 12) ** 2 < 80) rgba.set([255, 90, 20, 255], i * 4); }
  return { w, h, rgba };
};
const own: Collab = {
  a: { name: "Orbit", colors: ["#0B1020", "#3B82F6", "#F5F7FF"], hub: null },
  b: { name: "Lumeo", colors: ["#141211", "#FF6A1A"], hub: null },
  style: "split", line: "Partners, starting today",
};

test("collab: a link round-trips both sides, the style and the line", () => {
  const logo = packLogo(dot(), 16);
  const back = decodeCollab(`#${encodeCollab(own, { a: logo, b: logo })}`)!;
  assert.deepEqual(back.collab, own);
  assert.equal(back.logos.a!.w, 24);
  assert.deepEqual([...back.logos.b!.rgba.slice(12 * 24 * 4 + 48, 12 * 24 * 4 + 52)], [255, 90, 20, 255]);
});

test("collab: a Hub side carries no picture and takes its logo from the Hub", () => {
  const c: Collab = { ...own, b: { ...own.b, hub: "lumeo" } };
  const link = encodeCollab(c, { a: packLogo(dot(), 16), b: packLogo(dot(), 16) });
  assert.match(link, /\.$/);
  const back = decodeCollab(link)!;
  assert.equal(back.collab.b.hub, "lumeo");
  assert.equal(back.logos.b, null);
});

test("collab: broken, cut or hostile links are refused", () => {
  const good = encodeCollab(own, { a: packLogo(dot(), 16), b: packLogo(dot(), 16) });
  assert.equal(decodeCollab(good.slice(0, good.length - 30)), null, "a cut picture");
  assert.equal(decodeCollab(good.replace(/\.[\w-]+$/, ".")), null, "a side with neither Hub nor logo");
  assert.equal(decodeCollab("c1.!!.."), null);
  assert.equal(decodeCollab("c1." + "a".repeat(9001) + ".."), null);
  const words = (v: unknown) => `c1.${to64(deflateSync(strToU8(JSON.stringify(v))))}..`;
  assert.equal(decodeCollab(words([0, "x", ["A", "red", "a"], ["B", "000000FFFFFF", "b"]])), null, "colors that are not hex");
  assert.equal(decodeCollab(words([0, "x", ["A", "000000", "a"], ["B", "000000FFFFFF", "b"]])), null, "one color only");
  const odd = decodeCollab(words([9, "<script>\u202e", ["A\u0000B", "000000FFFFFF", "Not A Slug!"], ["B", "000000FFFFFF", "ok-hub"]]));
  assert.equal(odd, null, "a bad slug leaves side A with no logo");
  const fine = decodeCollab(words([9, "hi\u202ethere", ["A\u0000B", "000000FFFFFF", "a-hub"], ["B", "000000FFFFFF", "ok-hub"]]))!;
  assert.equal(fine.collab.style, "coins", "an unknown style falls back");
  assert.equal(fine.collab.line, "hi there");
  assert.equal(fine.collab.a.name, "A B");
});

test("collab: cleanSide keeps 2 to 4 hex colors and only a real slug", () => {
  assert.equal(cleanSide({ name: "x", colors: ["#000000"] }), null);
  assert.equal(cleanSide({ name: "x", colors: ["#000000", "#ffffff", "#111111", "#222222", "#333333"] }), null);
  assert.deepEqual(cleanSide({ name: "", colors: ["#00ff00", "#ffffff"], hub: "../api" }), { name: "Partner", colors: ["#00FF00", "#FFFFFF"], hub: null });
});

test("collab: the merged palette keeps two colors of each brand", () => {
  const p = mergePalette(own.a.colors, own.b.colors);
  assert.deepEqual(p.map((s) => s.from), ["a", "a", "b", "b"]);
  assert.deepEqual(p.map((s) => s.hex), ["#0B1020", "#3B82F6", "#FF6A1A", "#141211"]);
});

test("collab: two brands that share a color still give colors you can tell apart", () => {
  const p = mergePalette(["#000000", "#2563EB", "#FFFFFF", "#22C55E"], ["#000000", "#2563EB", "#FFFFFF", "#F59E0B"]);
  assert.equal(new Set(p.map((s) => s.hex)).size, 4);
  assert.equal(p[2].hex, "#F59E0B", "B's extra stands in for the blue A already has");
  // A brand with nothing else keeps its color rather than borrowing one.
  const same = mergePalette(["#000000", "#2563EB"], ["#000000", "#2563EB"]);
  assert.deepEqual(same.map((s) => s.hex), ["#000000", "#2563EB", "#2563EB", "#000000"]);
});

test("collab: the ink reads on both grounds", () => {
  assert.equal(inkOn(["#0B1020", "#141211"]), "#FFFFFF");
  assert.equal(inkOn(["#F5F5F0", "#FFE600"]), "#0B0B0F");
  // A brand's own text color wins when it reads better than white or black.
  assert.equal(inkOn(["#3B82F6"], ["#FFFFFF", "#0B0B0F", "#0A1A3A"]), "#0B0B0F");
  assert.ok(contrast(inkOn(["#0B1020"], ["#F5F7FF", "#141211"]), "#0B1020") > 15);
});
