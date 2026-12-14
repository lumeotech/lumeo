import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { planBrandVideo } from "../src/lib/brand-video.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { emptyDoc } from "../src/lib/design/model.ts";
import { addNode, makeNode } from "../src/lib/design/ops.ts";
import { addShape, recheck } from "../src/lib/edit.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import type { LogoInk } from "../src/lib/kit.ts";
import { kitHealth } from "../src/lib/kit-library.ts";
import { logoLost, planLayouts, type Layout } from "../src/lib/layout.ts";
import { logoInk, logoKit } from "../src/lib/palette-extract.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { planPoster, planPosts } from "../src/lib/poster.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { cleanKit } from "../src/lib/studio-store.ts";
import { CHECK_NAMES } from "../src/lib/trust.ts";

const starter = (id: string, ink?: LogoInk) => {
  const s = STARTER_KITS.find((x) => x.id === id)!;
  return kitFromStored({ name: s.name, colors: s.colors, useExtra: true, logo: { ...s.logo, ...(ink ? { ink } : {}) }, display: s.display, body: s.body });
};
/** A 96 x 96 logo drawn by a function from a point to a color, or null where it is transparent. */
const draw = (at: (x: number, y: number) => string | null): LogoInk => {
  const px = new Uint8ClampedArray(96 * 96 * 4);
  for (let i = 0; i < 96 * 96; i++) {
    const c = at(i % 96, Math.floor(i / 96));
    if (c) px.set([...[1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)), 255], i * 4);
  }
  return logoInk(px, 96, 96);
};
const bar = (x: number, y: number) => (x > 30 && x < 60) || (y > 60 && y < 80 && x > 30);
const mark = (color: string) => draw((x, y) => (bar(x, y) ? color : null));
const p = parseAnnouncement("Version 2.0 is live: exports are 40% faster"), post = formatById("post-16x9")!;
const logoOf = (l: Pick<Layout, "checks">) => l.checks.find((c) => c.name === "Logo integrity")!;

test("a dark logo on a dark ground fails Logo integrity everywhere, still six checks, and says how to fix it", () => {
  const kit = starter("midnight", mark("#111111"));
  for (const l of [...planPosts(kit, post, p, 1), planPoster(kit, post, p, 1)!, planPoster(kit, post, p, 1, null, false, "cast.png")!]) {
    assert.deepEqual(l.checks.map((c) => c.name), [...CHECK_NAMES]);
    assert.equal(l.pass, false);
    assert.deepEqual(l.checks.filter((c) => !c.pass).map((c) => c.name), ["Logo integrity"], l.variant);
    assert.match(logoOf(l).detail, /lighter background.*light version of the logo/);
  }
  assert.equal(kitHealth(kit).failures[0].check, "Logo integrity");
  assert.equal(planBrandVideo(kit, { template: "announcement", sentence: "Version 2.0 is live", format: "16x9" }).checks.find((c) => c.name === "Logo")!.pass, false);
  // The same logo reads on a light kit; a token logo can still stand on a light color of the dark one.
  assert.ok(planPosts(starter("signal", mark("#111111")), post, p, 1)[0].pass);
  const token = planLayouts(kit, FORMATS.find((f) => !f.text)!, null, 1);
  assert.deepEqual(token.map((l) => l.pass), [false, true, true]);
});

test("a light logo on a light ground fails and asks for a darker one", () => {
  const l = planPosts(starter("paper", mark("#FFFFFF")), post, p, 1)[0];
  assert.equal(l.pass, false);
  assert.match(logoOf(l).detail, /darker background.*dark version of the logo/);
  assert.ok(planPosts(starter("midnight", mark("#FFFFFF")), post, p, 1)[0].pass);
});

test("a logo on its own plate never fails for the color of its mark or its plate", () => {
  const disc = (x: number, y: number) => Math.hypot(x - 47.5, y - 47.5) < 46;
  const square = (x: number, y: number) => x > 8 && x < 88 && y > 8 && y < 88;
  for (const inside of [disc, square]) for (const [plate, on] of [["#FFFFFF", "#111111"], ["#111111", "#FFFFFF"]]) {
    const ink = draw((x, y) => (!inside(x, y) ? null : bar(x, y) ? on : plate));
    assert.deepEqual(ink, []);
    for (const id of ["midnight", "mono", "signal"]) assert.ok(planPosts(starter(id, ink), post, p, 1)[0].pass, `${id} ${plate}`);
  }
  // A plain black disc, and a black mark on a nearly black plate, have nothing that shows.
  for (const ink of [draw((x, y) => (disc(x, y) ? "#111111" : null)), draw((x, y) => (!disc(x, y) ? null : bar(x, y) ? "#0A0A0A" : "#161616"))]) assert.ok(logoLost(ink, "#0D1B2A"));
});

test("half of the logo decides: a black word with a small orange dot is lost on black, and its own kit shows it", () => {
  const ink = draw((x, y) => (x > 80 && y > 80 ? "#FF6B35" : bar(x, y) ? "#111111" : null));
  assert.ok(logoLost(ink, "#0B0A0A") && !logoLost(ink, "#FFFFFF"));
  for (const i of [ink, mark("#111111"), mark("#FFFFFF"), [{ hex: "#111111", share: 0.7 }, { hex: "#FFAA00", share: 0.3 }]]) assert.ok(!logoLost(i, logoKit(i, 4.5, true)[0]));
});

test("every ready-made mark shows on its own ground", () => {
  for (const s of STARTER_KITS) {
    const hex = [...new Set(readFileSync(`public${s.logo.src}`, "utf8").match(/#[0-9A-F]{6}\b/gi))];
    const kit = starter(s.id, hex.map((h) => ({ hex: h.toUpperCase(), share: 1 / hex.length })));
    for (const f of FORMATS) assert.ok(planPosts(kit, f, f.text ? p : null, 1)[0].pass, `${s.id} ${f.id}`);
  }
});

test("kits saved before keep working, the colors travel with a kit, and malformed ones are dropped", () => {
  assert.ok(planPosts(starter("midnight"), post, p, 1)[0].pass);
  const raw = (ink?: unknown) => cleanKit({ name: "A", colors: ["#000000", "#FF6B35", "#FFFFFF"], logo: { src: "/a.svg", aspect: 1, name: "a", ...(ink ? { ink } : {}) } }, { src: "/b.svg", aspect: 1, name: "b" })!.logo;
  assert.deepEqual(raw(), { src: "/a.svg", aspect: 1, name: "a" });
  assert.deepEqual(raw([{ hex: "#abcdef", share: 1 }]).ink, [{ hex: "#ABCDEF", share: 1 }]);
  assert.deepEqual(raw([]).ink, []);
  for (const bad of ["x", [null], [{ hex: "red", share: 1 }], [{ hex: "#000000", share: "1" }], [{ hex: "#000000", share: 2 }]]) assert.equal(raw(bad).ink, undefined);
});

test("in the editor a light shape behind a dark logo brings it back, and Design measures what is under the logo", () => {
  const kit = starter("midnight", mark("#111111")), l = planLayouts(kit, post, p, 1).find((x) => x.variant === "stack")!;
  assert.equal(logoOf(recheck(kit, post, p, l, l)).pass, false);
  const r = l.layers.find((x) => x.type === "logo")!.rect;
  const { layout } = addShape(l, "rect", { x: r.x - 10, y: r.y - 10, w: r.w + 20, h: r.h + 20 }, "#F2F5FA");
  assert.ok(logoOf(recheck(kit, post, p, l, layout)).pass);

  for (const [fill, pass] of [["ground", false], ["text", true], [null, true]] as const) {
    const frame = makeNode(kit, { type: "frame", w: 1200, h: 675, fill }, 0, 0, null);
    let d = addNode(emptyDoc(), kit, frame);
    d = addNode(d, kit, makeNode(kit, { type: "logo", w: 120 }, 100, 100, frame.id));
    assert.equal(logoOf(checkFrame(d, kit, frame.id)).pass, pass, String(fill));
  }
});
