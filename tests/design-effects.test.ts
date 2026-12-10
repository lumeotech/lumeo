import assert from "node:assert/strict";
import { test } from "node:test";
import { AD_TEMPLATES } from "../src/lib/ad-templates.ts";
import { autoFixFrame, checkFrame } from "../src/lib/design/checks.ts";
import { cleanNode } from "../src/lib/design/file.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { emptyDoc, type FrameNode, type Node, type TextNode } from "../src/lib/design/model.ts";
import { addNode, makeNode } from "../src/lib/design/ops.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";
import { fxBounds, type Layer } from "../src/lib/layout.ts";
import { slotOf, templateLayout, templateToFrame } from "../src/lib/my-templates.ts";
import { layoutToSvg } from "../src/lib/svg.ts";

const LIGHT: Kit = { ...SAMPLE_KIT, name: "Orbit", colors: [{ role: "ground", value: "#F5F2EC" }, { role: "accent", value: "#7C3AED" }, { role: "text", value: "#141211" }, { role: "extra", value: "#C0267A" }] };

function frameWith(...make: ((frame: string) => Node)[]) {
  const f = makeNode(SAMPLE_KIT, { type: "frame", format: "post-16x9" }, 0, 0, null) as FrameNode;
  let d = addNode(emptyDoc(), SAMPLE_KIT, f);
  for (const m of make) d = addNode(d, SAMPLE_KIT, m(f.id));
  return { d, id: f.id };
}

test("effects become layer effects: a turn about the centre, a shadow in the kit's darkest color, an outline, the sweep", () => {
  const { d, id } = frameWith((p) => ({ ...makeNode(SAMPLE_KIT, { type: "rect", w: 400, h: 200, fill: "ground" }, 300, 200, p), rotate: -3, shadow: 0.8, stroke: { paint: "text", width: 2, opacity: 0.1 }, sweep: true } as Node));
  const rect = flattenFrame(d, SAMPLE_KIT, id).layout.layers.find((x) => x.type === "fill" && x.rect.w === 400) as Extract<Layer, { type: "fill" }>;
  assert.deepEqual(rect.fx?.rotate, { deg: -3, cx: 500, cy: 300 });
  assert.equal(rect.fx?.shadow?.color, "#0B0A0A");
  assert.ok(rect.fx!.shadow!.blur > 8 && rect.fx!.shadow!.alpha > 0.2);
  assert.deepEqual(rect.fx?.stroke, { color: "#F4F1EA", width: 2, opacity: 0.1 });
  assert.deepEqual(rect.sweep, ["#FF6B35", "#F4F1EA"], "a three-color kit sweeps accent into text");
  const b = fxBounds(rect.rect, rect.fx);
  assert.ok(b.w > 400 && b.h > 200, "a turned rect covers a larger box");
});

test("a turning card turns what is in it about its own centre; the logo moves with it but stays upright", () => {
  const f = makeNode(SAMPLE_KIT, { type: "frame", format: "post-16x9" }, 0, 0, null) as FrameNode;
  let d = addNode(emptyDoc(), SAMPLE_KIT, f);
  const card = { ...makeNode(SAMPLE_KIT, { type: "frame", w: 600, h: 400, fill: "ground" }, 500, 200, f.id), rotate: 10 } as FrameNode;
  d = addNode(d, SAMPLE_KIT, card);
  d = addNode(d, SAMPLE_KIT, makeNode(SAMPLE_KIT, { type: "text", text: "Inside", size: 40, w: 300 }, 20, 20, card.id));
  d = addNode(d, SAMPLE_KIT, makeNode(SAMPLE_KIT, { type: "logo", w: 40 }, 20, 300, card.id));
  const { layers } = flattenFrame(d, SAMPLE_KIT, f.id).layout;
  const text = layers.find((x) => x.type === "text") as Extract<Layer, { type: "text" }>;
  assert.deepEqual(text.fx?.rotate, { deg: 10, cx: 800, cy: 400 }, "the card's centre is the pivot");
  const logo = layers.find((x) => x.type === "logo") as Extract<Layer, { type: "logo" }>;
  assert.equal(logo.rect.w, 40);
  assert.notEqual(Math.round(logo.rect.x), 520, "the logo moved with the turn");
  assert.equal("fx" in logo, false, "the logo itself is never drawn at an angle");
});

test("checks see turned layers as they are drawn, and every color of a sweep must read", () => {
  // A text right at the safe edge passes; turned, its corners leave the safe area.
  const at = (rotate: number) => frameWith((p) => ({ ...makeNode(SAMPLE_KIT, { type: "text", text: "Edge of the safe area", size: 60, w: 1400 }, 98, 74, p), rotate } as Node));
  const flat0 = at(0), turned = at(4);
  assert.ok(checkFrame(flat0.d, SAMPLE_KIT, flat0.id).checks.find((c) => c.name === "Safe area")!.pass);
  assert.equal(checkFrame(turned.d, SAMPLE_KIT, turned.id).checks.find((c) => c.name === "Safe area")!.pass, false);
  // On a light kit an accent sweep into a pale extra does not read on the pale ground; Auto-fix makes it one color.
  const PALE: Kit = { ...LIGHT, colors: [...LIGHT.colors.slice(0, 3), { role: "extra", value: "#F2D9E6" }] };
  const f = makeNode(PALE, { type: "frame", format: "post-16x9" }, 0, 0, null) as FrameNode;
  let d = addNode(emptyDoc(), PALE, f);
  const t = { ...makeNode(PALE, { type: "text", text: "Swept words", size: 90, w: 900, color: "accent" }, 120, 300, f.id), sweep: true } as TextNode;
  d = addNode(d, PALE, t);
  const contrast = checkFrame(d, PALE, f.id).checks.find((c) => c.name === "Text contrast")!;
  assert.equal(contrast.pass, false);
  const fixed = autoFixFrame(d, PALE, f.id);
  assert.ok(checkFrame(fixed, PALE, f.id).pass);
  assert.equal((fixed.nodes[t.id] as TextNode).sweep, false);
});

test("the SVG export draws the turn, the shadow, the outline and the sweep", () => {
  const { d, id } = frameWith(
    (p) => ({ ...makeNode(SAMPLE_KIT, { type: "rect", w: 400, h: 200, fill: "ground" }, 300, 200, p), rotate: -3, shadow: 0.8, stroke: { paint: "text", width: 2, opacity: 0.1 } } as Node),
    (p) => ({ ...makeNode(SAMPLE_KIT, { type: "text", text: "Swept", size: 80, w: 600, color: "accent" }, 120, 500, p), sweep: true } as Node),
  );
  const svg = layoutToSvg(flattenFrame(d, SAMPLE_KIT, id).layout, { palette: ["#0B0A0A"] });
  assert.match(svg, /transform="rotate\(-3 500 300\)"/);
  assert.match(svg, /<feDropShadow [^>]*flood-color="#0B0A0A"/);
  assert.match(svg, /stroke="#F4F1EA" stroke-width="2" stroke-opacity="0.1"/);
  assert.match(svg, /<text fill="url\(#g\d+w\)"/);
  assert.match(svg, /<stop offset="0" stop-color="#FF6B35"\/><stop offset="1" stop-color="#F4F1EA"\/>/);
});

test("stored effects are checked: turn and shadow in range, outlines in kit roles, mono type", () => {
  const n = cleanNode("a1", { type: "rect", name: "Card", x: 0, y: 0, w: 10, h: 10, fill: "ground", rotate: 900, shadow: 3, stroke: { paint: "text", width: 99, opacity: 2 }, sweep: true })!;
  assert.deepEqual([n.rotate, n.shadow, (n as { stroke?: unknown }).stroke, (n as { sweep?: boolean }).sweep], [180, 1, { paint: "text", width: 40, opacity: 1 }, true]);
  assert.equal((cleanNode("a2", { type: "rect", fill: "ground", stroke: { paint: "#FF0000", width: 2 } }) as { stroke?: unknown }).stroke, undefined, "an outline is a kit role or nothing");
  assert.equal((cleanNode("a3", { type: "text", text: "x", font: "mono" }) as TextNode).font, "mono");
  assert.equal((cleanNode("a4", { type: "text", text: "x", font: "comic" }) as TextNode).font, "display");
});

test("the ad templates pass the six checks in a dark and a light kit, in their format and adapted, and only ever say the kit's name", () => {
  for (const kit of [SAMPLE_KIT, LIGHT]) for (const t of AD_TEMPLATES) {
    for (const s of ["Orbit 2.0 is live: faster sync for every team orbit.xyz/v2", "Weekend update: three fixes and a new export", "1,000 members joined this week"]) {
      const made = templateToFrame(emptyDoc(), kit, t, s, { x: 0, y: 0 })!;
      const rep = checkFrame(made.doc, kit, made.id);
      assert.ok(rep.pass, `${kit.name} ${t.id} "${s}": ${rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    }
    for (const f of ["square", "story", "x-banner"] as const) {
      const l = templateLayout(t, kit, "Orbit 2.0 is live: faster sync for every team", f)!;
      assert.ok(l.pass, `${kit.name} ${t.id} in ${f}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    }
    for (const n of Object.values(t.nodes)) {
      if (n.type === "text" && slotOf(n) === "fixed") assert.match(n.text, /^\{(brand|BRAND)\}$/, `${t.id}: fixed words are only the kit's name`);
    }
  }
});

test("a link pill only appears when the sentence has a link", () => {
  const t = AD_TEMPLATES[0];
  const names = (s: string) => { const m = templateToFrame(emptyDoc(), SAMPLE_KIT, t, s, { x: 0, y: 0 })!; return Object.values(m.doc.nodes).map((n) => n.name); };
  assert.ok(names("Orbit 2.0 is live orbit.xyz").includes("Link pill"));
  assert.equal(names("Orbit 2.0 is live").includes("Link pill"), false);
});
