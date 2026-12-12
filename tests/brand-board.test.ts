import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { logoIn, packAtlas, planBoard, type Item } from "../src/lib/brand-board.ts";
import { AXES, FORMS, makeRecipe, markOrder, random, rankForms, readVibe, SOLIDS, untangle } from "../src/lib/brand-material.ts";
import { contrast } from "../src/lib/color.ts";
import { SAMPLE_KIT, type ColorRole, type Kit } from "../src/lib/kit.ts";
import { measure, type Rect } from "../src/lib/layout.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const KITS: Kit[] = [SAMPLE_KIT, ...STARTER_KITS.map((k) => ({ ...SAMPLE_KIT, name: k.name, logo: { src: k.logo.src, aspect: k.logo.aspect }, colors: k.colors.map((value, i) => ({ role: ROLES[i], value })), type: { display: k.display, text: k.body } }))];
/** Kits people really make: a long name, a very wide or tall logo, colors that barely pass together. */
const HARD: Kit[] = [
  { ...SAMPLE_KIT, name: "International Brotherhood of Unbreakable Teams", logo: { src: "/x.png", aspect: 8 }, type: { display: "mono", text: "mono" } },
  { ...SAMPLE_KIT, name: "SupercalifragilisticexpialidociousNetwork", logo: { src: "/x.png", aspect: 0.2 } },
  { ...SAMPLE_KIT, name: "株式会社サンプル", colors: [{ role: "ground", value: "#FFFFFF" }, { role: "accent", value: "#FFE600" }, { role: "text", value: "#767676" }] },
];
const LINES = ["One brand, every visual.", "GM", "Version 2.0 is live today, with exports that are 40% faster for every team"];
const inside = (a: Rect, b: Rect, e = 0.5) => a.x >= b.x - e && a.y >= b.y - e && a.x + a.w <= b.x + b.w + e && a.y + a.h <= b.y + b.h + e;
type Text = Extract<Item, { k: "text" }>;
const box = (t: Text): Rect => { const w = measure(t.text, t.size, t.font, t.ls); return { x: t.anchor === "middle" ? t.x - w / 2 : t.x, y: t.y - t.size * 0.8, w, h: t.size }; };

test("every kit and line: words stay in their tile, on a calm plain color that passes the kit's contrast", () => {
  for (const kit of [...KITS, ...HARD]) for (const sentence of LINES) for (const seed of [0, 5, 23, 47]) for (const tile of planBoard(kit, { sentence, sample: true }, { seed, round: (seed % 4) / 3 }).tiles) {
    tile.items.forEach((x, i) => {
      if (x.k !== "text") return;
      const r = box(x), at = `${kit.name} · ${tile.id} · ${x.text}`;
      assert.ok(inside(r, tile.rect, 2), `${at}: outside its tile`);
      assert.ok(r.w <= x.w + 1, `${at}: wider than its box`);
      // What the words sit on: the last box or material window under them.
      const under = tile.items.slice(0, i).findLast((b) => (b.k === "box" || b.k === "mat") && r.x < b.rect.x + b.rect.w && b.rect.x < r.x + r.w && r.y < b.rect.y + b.rect.h && b.rect.y < r.y + r.h);
      let color = tile.ground;
      if (under?.k === "mat") {
        assert.ok(under.calm, `${at}: on the moving material`);
        const c = { ...under.calm.rect, x: under.calm.rect.x + under.rect.x, y: under.calm.rect.y + under.rect.y };
        assert.ok(inside(r, c, 2), `${at}: leaves the calm area`);
      } else if (under?.k === "box") { color = under.color; assert.equal(under.alpha ?? 1, 1, `${at}: on a see-through box`); }
      assert.ok(contrast(x.color, color) >= kit.rules.minTextContrast, `${at}: ${contrast(x.color, color).toFixed(2)}`);
    });
  }
});

test("the logo is whole: its own proportions and clear space, on a solid plate of the kit's background", () => {
  for (const aspect of [1, 2.8, 0.6]) {
    const kit = { ...SAMPLE_KIT, logo: { src: "x", aspect } }, b = { x: 10, y: 20, w: 300, h: 200 }, l = logoIn(kit, b), pad = l.h * kit.rules.logoClearSpace;
    assert.ok(Math.abs(l.w / l.h - aspect) < 1e-9);
    assert.ok(inside({ x: l.x - pad, y: l.y - pad, w: l.w + 2 * pad, h: l.h + 2 * pad }, b));
    for (const t of planBoard(kit, { sentence: "GM", sample: false }).tiles) t.items.forEach((x, i) => {
      if (x.k !== "logo") return;
      assert.ok(Math.abs(x.rect.w / x.rect.h - aspect) < 1e-9);
      const under = t.items.slice(0, i).findLast((b) => (b.k === "box" || b.k === "mat") && inside(x.rect, b.rect));
      assert.ok(under && (under.k === "box" ? (under.alpha ?? 1) === 1 : under.k === "mat" && under.calm && inside(x.rect, { ...under.calm.rect, x: under.rect.x, y: under.rect.y })), `${t.id}: the logo is on the material`);
    });
  }
});

test("sample words are marked, the owner's own are not", () => {
  const marks = (sample: boolean) => planBoard(SAMPLE_KIT, { sentence: "Hello there", sample }).tiles.flatMap((t) => t.items).filter((x) => x.k === "text" && x.text === "SAMPLE TEXT").length;
  assert.equal(marks(true), 2);
  assert.equal(marks(false), 0);
});

test("atlas windows never overlap", () => {
  const sizes = planBoard(SAMPLE_KIT, { sentence: "GM", sample: false }).tiles.flatMap((t) => t.items).filter((x) => x.k === "mat").map((x) => ({ w: x.rect.w, h: x.rect.h }));
  const a = packAtlas(sizes, 2400);
  sizes.forEach((s, i) => {
    assert.ok(a.at[i].x + s.w <= a.width && a.at[i].y + s.h <= a.height);
    for (let j = 0; j < i; j++) assert.ok(a.at[i].x >= a.at[j].x + sizes[j].w || a.at[j].x >= a.at[i].x + s.w || a.at[i].y >= a.at[j].y + sizes[j].h || a.at[j].y >= a.at[i].y + s.h);
  });
});

test("three.js and the board load on /board only, and only for those who can use it", () => {
  const src = readFileSync(new URL("../src/components/brand-board/BrandBoard.tsx", import.meta.url), "utf8"), gate = readFileSync(new URL("../src/components/brand-board/BoardGate.tsx", import.meta.url), "utf8");
  assert.match(gate, /dynamic\(\(\) => import\("\.\/BrandBoard"\)/);
  assert.doesNotMatch(gate, /from "\.\/(BrandBoard|stage|draw)"/);
  assert.match(src, /import type \{ Stage \} from "\.\/stage"/);
  assert.match(src, /await import\("\.\/stage"\)/);
  assert.doesNotMatch(readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8"), /brand-board/i);
});

test("every arrangement fills the board without overlaps", () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 48; seed++) {
    const { tiles, width, height } = planBoard(SAMPLE_KIT, { sentence: "GM", sample: false }, { seed });
    tiles.forEach((t, i) => {
      assert.ok(inside(t.rect, { x: 36, y: 36, w: width - 72, h: height - 72 }));
      for (const u of tiles.slice(0, i)) assert.ok(t.rect.x >= u.rect.x + u.rect.w || u.rect.x >= t.rect.x + t.rect.w || t.rect.y >= u.rect.y + u.rect.h || u.rect.y >= t.rect.y + t.rect.h, `${seed}: ${t.id} over ${u.id}`);
    });
    seen.add(JSON.stringify(tiles.map((t) => t.rect)));
  }
  assert.equal(seen.size, 48);
});

/** A mark drawn as pixels with soft edges: `out` is the distance outside its outline, in pixels. */
const pixels = (out: (x: number, y: number) => number, n = 64) => Uint8ClampedArray.from({ length: n * n * 4 }, (_, i) => { const p = i >> 2; return 255 * Math.max(0, Math.min(1, 0.5 - out((p % n) - n / 2, Math.floor(p / n) - n / 2))); });

test("a mark's shape is read from its pixels: a square is straight, a circle is not, an empty file is neither", () => {
  const square = markOrder(pixels((x, y) => Math.max(Math.abs(x), Math.abs(y)) - 18), 64), circle = markOrder(pixels((x, y) => Math.hypot(x, y) - 20), 64);
  assert.ok(square > 0.8, String(square));
  assert.ok(circle < -0.4, String(circle));
  assert.equal(markOrder(pixels(() => 9), 64), 0);
});

test("materials are made from the brand: repeatable, different per brand and per take, inside their ranges", () => {
  const first = new Set<string>();
  for (const kit of KITS) {
    const v = readVibe(kit, { markOrder: 0 });
    for (const k of AXES) assert.ok(v[k] >= -1 && v[k] <= 1);
    const takes = [1, 2, 3, 4, 5, 6].map((n) => makeRecipe(kit, v, n));
    assert.deepEqual(takes, [1, 2, 3, 4, 5, 6].map((n) => makeRecipe(kit, v, n)));
    assert.equal(new Set(takes.map((t) => t.form)).size, 6, `${kit.name}: a form came back within six takes`);
    for (const t of takes) {
      assert.ok(!!t.sheet !== !!t.solid);
      for (const x of [t.gloss, t.metal, t.grain, t.round]) assert.ok(x >= 0 && x <= 1);
    }
    first.add(takes[0].form);
  }
  assert.ok(first.size >= 5, `the kits open on only ${first.size} forms`);
});

test("every form is somebody's best fit, and typed words outweigh the kit", () => {
  const still = () => 0.5, best = new Set<string>(), rnd = random(7);
  for (let i = 0; i < 4000; i++) best.add(rankForms(Object.fromEntries(AXES.map((k) => [k, rnd() * 2 - 1])) as never, still, 0)[0]);
  assert.deepEqual([...FORMS, ...SOLIDS].filter((f) => !best.has(f)), []);
  const top = (typed: string) => rankForms(readVibe(SAMPLE_KIT, { typed, markOrder: -0.5 }), still, 0).slice(0, 3);
  assert.ok(top("precise tech grid").includes("blocks"));
  assert.ok(top("tenang dan alami, seperti laut").includes("ripples"));
  assert.ok(top("mewah, elegan").includes("folds"));
  assert.ok(top("fun and playful").some((f) => f === "beads" || f === "tubes"));
  const far = readVibe(SAMPLE_KIT, { typed: "calm" });
  assert.ok(far.energy < -0.5);
});

test("a path that runs through itself is pulled apart without moving far", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rnd = random(seed), turns = 3 + (seed % 3), phase = rnd() * 6;
    const path = Array.from({ length: 400 }, (_, i): [number, number, number] => { const a = (i / 400) * Math.PI * 2; return [Math.cos(a * turns) * (2.8 + Math.sin(a + phase)), Math.sin(a * turns) * (2.6 + Math.cos(a * 2)), Math.sin(a * 2 + phase)]; });
    const out = untangle(path, 0.8);
    let least = 9;
    for (let i = 0; i < 400; i++) for (let j = i + 40; j < 400 && i + 400 - j >= 40; j++) least = Math.min(least, Math.hypot(...out[i].map((x, k) => x - out[j][k])));
    assert.ok(least > 0.72, `${seed}: ${least.toFixed(2)}`);
    assert.deepEqual(out, untangle(path, 0.8));
  }
});

test("no blobs: no radial glow, and the second color only ever takes whole pieces", () => {
  const stage = readFileSync("src/components/brand-board/stage.ts", "utf8"), draw = readFileSync("src/components/brand-board/draw.ts", "utf8");
  assert.doesNotMatch(draw, /createRadialGradient/);
  assert.doesNotMatch(stage, /exp\(-dot/);
  // Every form names its pieces with a hash in w; -1 (one seamless sheet) is what used to bring the soft color clouds.
  const forms = stage.slice(stage.indexOf("const SURFACE"), stage.indexOf("const sheetShader"));
  const ends = forms.split("\n").filter((x) => x.includes("return vec4("));
  assert.equal(ends.length, FORMS.length);
  for (const x of ends) { assert.doesNotMatch(x, /-1\.0\);/); assert.match(x, /(hash\(.*\)|lane)\);/); }
});
