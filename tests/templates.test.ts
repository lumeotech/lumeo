import assert from "node:assert/strict";
import { test } from "node:test";
import { auditImage, AUDIT_FORMATS } from "../src/lib/audit.ts";
import { layoutToFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { emptyDoc } from "../src/lib/design/model.ts";
import { editables } from "../src/lib/edit.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { palette, SAMPLE_KIT, type ColorRole, type Kit } from "../src/lib/kit.ts";
import { BG_LABEL, BG_STYLES, mockBackground, planLayouts, qrLayerOf, statFigure, TEXT_VARIANTS, VARIANT_LABEL, type Layout } from "../src/lib/layout.ts";
import { MAX_TEXT, parseAnnouncement } from "../src/lib/parse.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { POST_TEMPLATES } from "../src/lib/templates.ts";
import { rasterize } from "./helpers/raster.ts";

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const asKit = (s: (typeof STARTER_KITS)[number]): Kit => ({
  ...SAMPLE_KIT, name: s.name, logo: { src: s.logo.src, aspect: s.logo.aspect },
  colors: s.colors.map((value, i) => ({ role: ROLES[i], value })), type: { display: s.display, text: s.body },
});
const KITS: Kit[] = [SAMPLE_KIT, ...STARTER_KITS.map(asKit)];
const TEXT_FORMATS = FORMATS.filter((f) => f.text);
const NEW = ["float", "badge", "quote", "stat"] as const;
const SIX = ["Logo integrity", "Clear space", "Color accuracy", "Text contrast", "Safe area", "Text limits"];
const LINES = [
  "Version 2.0 is live: exports are 40% faster", "Community call: this Friday at 17:00 UTC", "The docs are live", "Weekend update: v2 is live",
  ...POST_TEMPLATES.map((t) => t.sentence),
];
const why = (l: Layout) => l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ");

test("the new layouts (floating card, badge, quote, big number) pass all six checks for every kit, format and sentence", () => {
  for (const kit of KITS) for (const f of TEXT_FORMATS) for (const line of LINES) {
    const ls = planLayouts(kit, f, parseAnnouncement(line), 3);
    for (const v of NEW) {
      const l = ls.find((x) => x.variant === v);
      const where = `${kit.name} ${f.id} ${v} "${line}"`;
      if (v === "stat" && !statFigure(parseAnnouncement(line))) { assert.equal(l, undefined, `${where}: no number, no big-number layout`); continue; }
      if (v !== "stat") assert.ok(l, `${where}: planned`);
      if (!l) continue;
      assert.deepEqual(l.checks.map((c) => c.name), SIX, where);
      assert.ok(l.pass, `${where}: ${why(l)}`);
    }
  }
});

test("with the proof QR on, every layout keeps the code and every check passes", () => {
  const tx = `0x${"ab".repeat(32)}`;
  for (const kit of KITS) for (const f of TEXT_FORMATS) for (const line of ["Version 2.0 is live: exports are 40% faster", "Weekend update: v2 is live"]) {
    for (const l of planLayouts(kit, f, parseAnnouncement(line), 3, { proof: `Checked on Robinhood Chain: lumeo.technology/p/${tx}`, qr: `https://lumeo.technology/p/${tx}` })) {
      const where = `${kit.name} ${f.id} ${l.variant}`;
      assert.ok(l.pass, `${where}: ${why(l)}`);
      assert.ok(qrLayerOf(l), `${where}: has the QR`);
    }
  }
});

test("every template is laid out with its own layout, passing, in every kit and every text format", () => {
  for (const t of POST_TEMPLATES) for (const kit of KITS) for (const f of TEXT_FORMATS) {
    const l = planLayouts(kit, f, parseAnnouncement(t.sentence), 7).find((x) => x.variant === t.variant);
    assert.ok(l, `${t.id} ${kit.name} ${f.id}: ${t.variant} planned`);
    assert.ok(l.pass, `${t.id} ${kit.name} ${f.id}: ${why(l)}`);
  }
});

test("templates are short, unique and plain", () => {
  assert.ok(POST_TEMPLATES.length >= 8);
  assert.equal(new Set(POST_TEMPLATES.map((t) => t.id)).size, POST_TEMPLATES.length);
  assert.equal(new Set(POST_TEMPLATES.map((t) => t.name)).size, POST_TEMPLATES.length);
  for (const t of POST_TEMPLATES) {
    assert.ok(t.sentence.length <= MAX_TEXT && parseAnnouncement(t.sentence).support, `${t.id}: headline and supporting line`);
    assert.ok(BG_STYLES.includes(t.style) && TEXT_VARIANTS.includes(t.variant), t.id);
    assert.doesNotMatch(`${t.name} ${t.note} ${t.sentence}`, /\p{Extended_Pictographic}|burn|holder|idlex|token/iu, t.id);
  }
  for (const v of [...TEXT_VARIANTS, "mark"] as const) assert.ok(VARIANT_LABEL[v], v);
  assert.deepEqual(Object.keys(BG_LABEL).sort(), [...BG_STYLES].sort());
});

test("the big number is a real quantity from the sentence, kept exactly as typed", () => {
  const fig = (s: string) => statFigure(parseAnnouncement(s));
  assert.equal(fig("Version 2.0 is live: exports are 40% faster"), "40%");
  assert.equal(fig("1,000 members: thank you for building with us"), "1,000");
  assert.equal(fig("Weekly recap: 3 fixes and 1 new feature"), "3");
  assert.equal(fig("Weekend update: v2 is live"), null, "part of a word");
  assert.equal(fig("Community call: this Friday at 17:00 UTC"), null, "a clock time");
  assert.equal(fig("Episode 03: the studio tour"), null, "a numbered item");
  const l = planLayouts(SAMPLE_KIT, formatById("square")!, parseAnnouncement("Exports are 40% faster: same kit, same checks"), 1).find((x) => x.variant === "stat")!;
  const label = l.layers.find((x) => x.type === "text" && x.block.role === "label");
  const head = l.layers.find((x) => x.type === "text" && x.block.role === "headline");
  assert.ok(label?.type === "text" && head?.type === "text");
  assert.equal(label.block.lines[0].text, "40%");
  assert.ok(label.block.size >= head.block.size * 1.25, "the number leads");
});

test("the badge uses the sentence's own short lead, or a plain word when there is none", () => {
  const sq = formatById("square")!;
  const words = (l: Layout) => l.layers.flatMap((x) => (x.type === "text" ? [`${x.block.role}:${x.block.lines.map((ln) => ln.text).join(" ")}`] : []));
  const a = planLayouts(SAMPLE_KIT, sq, parseAnnouncement("Weekend update: v2 is live"), 1).find((x) => x.variant === "badge")!;
  assert.deepEqual(words(a), ["label:WEEKEND UPDATE", "headline:v2 is live"]);
  const b = planLayouts(SAMPLE_KIT, sq, parseAnnouncement("Community call this Friday"), 1).find((x) => x.variant === "badge")!;
  assert.deepEqual(words(b)[0], "label:EVENT");
  // A badge whose accent cannot carry the label is drawn outlined: the label keeps the kit's own text pair.
  const pale: Kit = { ...SAMPLE_KIT, colors: [{ role: "ground", value: "#0B0A0A" }, { role: "accent", value: "#8A6A5A" }, { role: "text", value: "#F4F1EA" }] };
  const c = planLayouts(pale, sq, parseAnnouncement("Weekend update: v2 is live"), 1).find((x) => x.variant === "badge")!;
  assert.ok(c.pass, why(c));
  assert.equal(c.layers.filter((x) => x.type === "fill" && x.radius > 0 && x.color === "#0B0A0A").length, 1, "outlined badge");
});

test("a template's label is locked in the studio editor; headline and logo stay editable", () => {
  const l = planLayouts(SAMPLE_KIT, formatById("post-16x9")!, parseAnnouncement("Weekend update: v2 is live"), 1).find((x) => x.variant === "badge")!;
  const kinds = editables(l).map((e) => e.kind);
  assert.ok(kinds.includes("headline") && kinds.includes("logo"));
  assert.ok(!kinds.includes("label" as never));
});

test("every new layout becomes a design frame that passes the design checks, in every X format", () => {
  for (const id of AUDIT_FORMATS) for (const line of ["Version 2.0 is live: exports are 40% faster", "Weekend update: v2 is live"]) {
    for (const l of planLayouts(SAMPLE_KIT, formatById(id)!, parseAnnouncement(line), 1).filter((x) => (NEW as readonly string[]).includes(x.variant))) {
      const { doc, id: fid } = layoutToFrame(emptyDoc(), SAMPLE_KIT, l, { x: 0, y: 0 }, { scene: "grid" });
      const rep = checkFrame(doc, SAMPLE_KIT, fid);
      assert.equal(rep.pass, true, `${id} ${l.variant}: ${rep.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    }
  }
});

test("every background is built from the kit palette only, the same for the same seed", () => {
  const pal = palette(STARTER_KITS.map(asKit)[2]);
  for (const style of BG_STYLES) for (const f of TEXT_FORMATS) {
    const a = mockBackground(pal, f.width, f.height, 5, style);
    assert.deepEqual(a, mockBackground(pal, f.width, f.height, 5, style), style);
    assert.ok(a.length >= 2 && a.length < 100, `${style} ${f.id}: ${a.length} layers`);
    for (const x of a) {
      assert.ok(x.type === "fill" || x.type === "gradient" || x.type === "path" || (x.type === "logo" && !!x.mark), style);
      if (x.type === "logo") continue; // a logo pattern's tile: the kit's own file, checked in identity.test.ts
      if (x.type === "path") {
        for (const c of [x.fill, x.stroke]) if (c) assert.ok(pal.includes(c.toUpperCase()), `${style}: ${c} is a kit color`);
        continue;
      }
      if (x.type !== "fill" && x.type !== "gradient") continue;
      assert.ok(pal.includes(x.color.toUpperCase()), `${style}: ${x.color} is a kit color`);
      assert.ok([x.rect.x, x.rect.y, x.rect.w, x.rect.h].every(Number.isFinite) && x.rect.w > 0 && x.rect.h > 0, style);
    }
  }
});

test("rendered to pixels, the new layouts on every background pass the brand audit's six checks", () => {
  const kits = [SAMPLE_KIT, ...STARTER_KITS.map(asKit)];
  for (const [k, kit] of kits.entries()) for (const id of AUDIT_FORMATS) {
    const f = formatById(id)!;
    for (const l of planLayouts(kit, f, parseAnnouncement("Version 2.0 is live: exports are 40% faster"), 3).filter((x) => (NEW as readonly string[]).includes(x.variant))) {
      // Every background across the kits, without running every pair.
      const style = BG_STYLES[(k + (TEXT_VARIANTS as readonly string[]).indexOf(l.variant)) % BG_STYLES.length];
      const r = rasterize(l, palette(kit), style, 3, 0.2);
      const a = auditImage(r.px, r.ocr, r.logo ? { box: r.logo, score: 1 } : null, kit);
      const bad = a.checks.filter((c) => c.status === "fail");
      assert.equal(a.format.id, id);
      assert.deepEqual(a.checks.map((c) => c.name), SIX);
      assert.equal(bad.length, 0, `${kit.name} ${id} ${l.variant} on ${style}: ${bad.map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
    }
  }
});
