import assert from "node:assert/strict";
import test from "node:test";
import { planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { emptyDoc, paintHex, type LogoNode } from "../src/lib/design/model.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { colorPairs, findLogo, fitLogo, plainAround, rebrandDoc, recolor, type Pixels } from "../src/lib/rebrand.ts";

const NEW: Kit = {
  ...SAMPLE_KIT, name: "Northwind",
  logo: { src: "/new.svg", aspect: 3 },
  colors: [{ role: "ground", value: "#F6F1E7" }, { role: "accent", value: "#2B59C3" }, { role: "text", value: "#1C1917" }],
  type: { display: "text", text: "mono" },
};
const FOUR: Kit = { ...SAMPLE_KIT, colors: [...SAMPLE_KIT.colors, { role: "extra", value: "#7B3FE4" }] };

test("colors map by role, and a role the new kit lacks takes its nearest", () => {
  assert.deepEqual(colorPairs(FOUR, NEW), [
    { role: "ground", from: "#0B0A0A", to: "#F6F1E7" },
    { role: "accent", from: "#FF6B35", to: "#2B59C3" },
    { role: "text", from: "#F4F1EA", to: "#1C1917" },
    { role: "extra", from: "#7B3FE4", to: "#2B59C3" },
  ]);
});

test("a logo keeps its area and its corner, at the new ratio", () => {
  const room = { w: 1600, h: 900 };
  const corner = fitLogo({ x: 1440, y: 60, w: 100, h: 100 }, room, 4);
  assert.equal(Math.round(corner.w * corner.h), 10000);
  assert.equal(Math.round(corner.w / corner.h), 4);
  assert.equal(Math.round(corner.x + corner.w), 1540, "right edge held");
  assert.equal(Math.round(corner.y), 60, "top edge held");
  const mid = fitLogo({ x: 750, y: 400, w: 100, h: 100 }, room, 0.5);
  assert.equal(Math.round(mid.x + mid.w / 2), 800);
  assert.equal(Math.round(mid.y + mid.h / 2), 450);
  const big = fitLogo({ x: 0, y: 0, w: 600, h: 600 }, { w: 700, h: 700 }, 4);
  assert.ok(big.w <= 630.01, "never wider than 90% of its frame");
});

test("a saved design moves to the new kit: logo refitted, roles untouched, checks still pass on the logo", () => {
  const made = planFrame(emptyDoc("Quests"), SAMPLE_KIT, "Season 2 is open: 40 new quests", "post-16x9", { variant: "stack", strict: true, seed: 7 })!;
  const logos = Object.values(made.doc.nodes).filter((n): n is LogoNode => n.type === "logo");
  assert.ok(logos.length, "the planned post has a logo");
  const out = rebrandDoc(made.doc, NEW);
  for (const old of logos) {
    const now = out.nodes[old.id];
    assert.ok(Math.abs(now.w / now.h - 3) < 1e-6);
    assert.ok(Math.abs(now.w * now.h - old.w * old.h) < 1 || now.w * now.h < old.w * old.h, "same area unless it would not fit");
  }
  for (const n of Object.values(out.nodes)) {
    const was = made.doc.nodes[n.id];
    if (n.type === "text" && was.type === "text") assert.equal(n.color, was.color);
  }
  assert.equal(paintHex(NEW, "ground"), "#F6F1E7");
  const logo = checkFrame(out, NEW, made.id).checks.find((c) => c.name === "Logo integrity")!;
  assert.ok(logo.pass, logo.detail);
  assert.equal(made.doc.nodes[logos[0].id].w, logos[0].w, "the old design is not changed");
});

const px = (w: number, h: number, f: (x: number, y: number) => [number, number, number, number]): Pixels => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(f(x, y), (y * w + x) * 4);
  return { data, w, h };
};
const get = (p: Pixels, x: number, y: number) => Array.from(p.data.slice((y * p.w + x) * 4, (y * p.w + x) * 4 + 3));

test("picture colors: kit colors and the edges between them move; a photo patch on the ground stays", () => {
  const G = [11, 10, 10], T = [244, 241, 234], grey = [128, 126, 122];
  // Ground, a one-pixel soft edge, text; and a grey patch that only touches the ground.
  const img = px(40, 10, (x, y) => (x < 10 ? [...G, 255] : x === 10 ? [128, 126, 122, 255] : x < 20 ? [...T, 255] : x < 30 ? [...G, 255] : y > 3 && y < 7 && x > 32 && x < 37 ? [...grey, 255] : [...G, 255]) as [number, number, number, number]);
  const share = recolor(img.data, img.w, img.h, colorPairs(SAMPLE_KIT, NEW));
  assert.deepEqual(get(img, 2, 2), [246, 241, 231]);
  assert.deepEqual(get(img, 15, 2), [28, 25, 23]);
  const edge = get(img, 10, 2);
  assert.ok(edge[0] > 120 && edge[0] < 150, `edge is a mix: ${edge}`);
  assert.deepEqual(get(img, 34, 5), grey, "the patch that only meets the ground is left");
  assert.ok(share > 0.9 && share < 1);
});

test("finds the old logo in a picture, and tells a plain ground from a busy one", () => {
  // A ring logo: solid orange with a see-through hole.
  const logo = px(40, 40, (x, y) => ((x - 20) ** 2 + (y - 20) ** 2 < 100 ? [0, 0, 0, 0] : [255, 107, 53, 255]));
  const img = px(240, 135, (x, y) => (x >= 180 && x < 210 && y >= 12 && y < 42 ? (((x - 195) ** 2 + (y - 27) ** 2 < 56 ? [11, 10, 10, 255] : [255, 107, 53, 255])) : x < 60 && y > 80 ? [255, 107, 53, 255] : [11, 10, 10, 255]));
  const f = findLogo(img, logo, 1)!;
  assert.ok(f, "found");
  assert.ok(Math.abs(f.x - 180) <= 2 && Math.abs(f.y - 12) <= 2 && Math.abs(f.w - 30) <= 3, JSON.stringify(f));
  assert.deepEqual(plainAround(img, f), [11, 10, 10]);
  const busy = px(60, 60, (x) => [x * 4, 0, 0, 255]);
  assert.equal(plainAround(busy, { x: 20, y: 20, w: 20, h: 20 }), null);
  assert.equal(findLogo(px(120, 80, () => [11, 10, 10, 255]), logo, 1), null, "no logo on a plain ground");
});
