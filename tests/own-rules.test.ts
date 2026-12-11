import assert from "node:assert/strict";
import { test } from "node:test";
import { autoFix, editables, recheck, retext, scaleLayer } from "../src/lib/edit.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type Kit, type OwnRules } from "../src/lib/kit.ts";
import { kitHealth } from "../src/lib/kit-library.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { cleanOwnRules, OWN_RULES, ruleMisses } from "../src/lib/own-rules.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { cleanKit, kitFile, parseKitFile } from "../src/lib/studio-store.ts";

const f = formatById("post-16x9")!;
const withRules = (own: Partial<OwnRules>): Kit => ({ ...SAMPLE_KIT, rules: { ...SAMPLE_KIT.rules, own: { banned: [], disclaimer: "", handle: "", minLogo: 0, ...own } } });
const plan = (kit: Kit, line: string) => planLayouts(kit, f, parseAnnouncement(line), 1);
const ownCheck = (l: { checks: { name: string }[] }) => l.checks.find((c) => c.name === OWN_RULES) as { pass: boolean; detail: string } | undefined;

test("a kit without own rules keeps its six checks", () => {
  for (const l of plan(SAMPLE_KIT, "Weekend update: v2 is live")) {
    assert.equal(l.checks.length, 6);
    assert.equal(ownCheck(l), undefined);
  }
});

test("own rules are the seventh check, and a banned word fails it with the reason", () => {
  const kit = withRules({ banned: ["moon", "guaranteed"] });
  const ls = plan(kit, "Weekend update: we go to the Moon");
  assert.ok(ls.length);
  for (const l of ls) {
    assert.equal(l.checks.length, 7);
    assert.equal(l.checks[6].name, OWN_RULES);
    assert.equal(l.pass, false);
    assert.match(ownCheck(l)!.detail, /"moon", which this kit bans/);
  }
  // Part of another word does not count.
  assert.ok(plan(kit, "Weekend update: moonlight mode is live").some((l) => l.pass));
});

test("a missing disclaimer and a missing handle fail; present ones pass", () => {
  const kit = withRules({ disclaimer: "Not financial advice.", handle: "@lumeo" });
  const bad = plan(kit, "Weekend update: v2 is live")[0];
  assert.match(ownCheck(bad)!.detail, /"Not financial advice\." is missing/);
  assert.match(ownCheck(bad)!.detail, /@lumeo is not mentioned/);
  const good = plan(kit, "v2 is live with @Lumeo. Not financial advice");
  assert.ok(good.some((l) => l.pass), good.map((l) => ownCheck(l)?.detail).join(" | "));
  assert.equal(ownCheck(good.find((l) => l.pass)!)!.pass, true);
});

test("the planner keeps the kit's minimum logo width, and flags a layout with no room for it", () => {
  const kit = withRules({ minLogo: 20 });
  const ls = plan(kit, "Weekend update: v2 is live");
  for (const l of ls) {
    const logo = l.layers.find((x) => x.type === "logo") as { rect: { w: number } };
    const big = logo.rect.w >= f.width * 0.2 - 0.5;
    assert.equal(ownCheck(l)!.pass, big, `${l.variant}: ${ownCheck(l)!.detail}`);
    if (!big) assert.match(ownCheck(l)!.detail, /the kit's minimum is 20%/);
  }
  assert.ok(ls.find((l) => l.variant === "stack")!.pass);
});

test("the editor's re-check catches a shrunk logo and Auto-fix grows it back", () => {
  const kit = withRules({ minLogo: 12 });
  const planned = plan(kit, "Weekend update: v2 is live").find((l) => l.variant === "stack")!;
  assert.equal(planned.pass, true);
  const logo = editables(planned).find((e) => e.kind === "logo")!;
  const shrunk = scaleLayer(planned, logo.index, 0.5);
  assert.equal(ownCheck(recheck(kit, f, parseAnnouncement("Weekend update: v2 is live"), planned, shrunk))!.pass, false);
  const fixed = recheck(kit, f, parseAnnouncement("Weekend update: v2 is live"), planned, autoFix(kit, f, parseAnnouncement("Weekend update: v2 is live"), planned, shrunk));
  assert.equal(fixed.pass, true, fixed.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join("; "));
});

test("Auto-fix appends a missing disclaimer to the supporting line, and only flags a banned word", () => {
  const kit = withRules({ disclaimer: "Not financial advice" });
  const p = parseAnnouncement("Weekend update: v2 is live");
  for (const planned of plan(kit, "Weekend update: v2 is live")) {
    assert.equal(planned.pass, false);
    const out = autoFix(kit, f, p, planned, planned);
    const after = recheck(kit, f, p, planned, out);
    assert.equal(after.pass, true, `${planned.variant}: ${after.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
    const support = out.layers.find((x) => x.type === "text" && x.block.role === "support");
    if (support?.type === "text") assert.match(support.block.lines.map((l) => l.text).join(" "), /live\. Not financial advice$/);
  }

  const strict = withRules({ banned: ["live"] });
  const planned = plan(strict, "Weekend update: v2 is live")[0];
  const out = autoFix(strict, f, p, planned, planned);
  assert.equal(recheck(strict, f, p, planned, out).pass, false);
  assert.equal(ruleMisses(strict.rules.own!, out)[0].rule, "banned");
});

test("retyping the disclaimer away in the editor fails the check again", () => {
  const kit = withRules({ disclaimer: "Not financial advice" });
  const p = parseAnnouncement("Weekend update: v2 is live. Not financial advice");
  const planned = plan(kit, "Weekend update: v2 is live. Not financial advice").find((l) => l.pass)!;
  const support = editables(planned).find((e) => e.kind === "support")!;
  assert.equal(recheck(kit, f, p, planned, retext(planned, support.index, "v2 is live")).pass, false);
});

test("a post without words (the logo mark) is not held to text rules", () => {
  const kit = withRules({ disclaimer: "Not financial advice", handle: "lumeo" });
  const mark = planLayouts(kit, formatById("token-logo") ?? formatById("logo")!, null, 1);
  for (const l of mark) assert.equal(ownCheck(l)?.pass ?? true, true);
});

test("kit health judges the kit, not the team's rules for its own posts", () => {
  assert.equal(kitHealth(withRules({ disclaimer: "Not financial advice" })).passed, kitHealth(SAMPLE_KIT).passed);
});

test("rules are cleaned and saved with the kit (storage and kit file)", () => {
  assert.equal(cleanOwnRules({}), null);
  assert.equal(cleanOwnRules({ banned: ["", "  "], disclaimer: " ", handle: "@", minLogo: "x" }), null);
  assert.deepEqual(cleanOwnRules({ banned: ["moon", " moon ", 3, "100x"], disclaimer: "  Not   financial advice ", handle: "@@lumeo tech", minLogo: 99 }),
    { banned: ["moon", "100x"], disclaimer: "Not financial advice", handle: "lumeotech", minLogo: 40 });

  const logo = { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" };
  const stored = cleanKit({ id: "kit_a", name: "A", colors: ["#000000", "#FF6B35", "#FFFFFF"], rules: { banned: ["moon"], disclaimer: "", handle: "", minLogo: 0 } }, logo)!;
  assert.deepEqual(stored.rules, { banned: ["moon"], disclaimer: "", handle: "", minLogo: 0 });
  assert.equal("rules" in cleanKit({ name: "B", colors: ["#000000", "#FF6B35", "#FFFFFF"] }, logo)!, false);
  assert.deepEqual(parseKitFile(kitFile(stored), logo)!.rules, stored.rules);
});

test("Design frames run the seventh check, and Design's Auto-fix adds the line and grows the logo", async () => {
  const { planFrame } = await import("../src/lib/design/adapt.ts");
  const { autoFixFrame, checkFrame } = await import("../src/lib/design/checks.ts");
  const { emptyDoc } = await import("../src/lib/design/model.ts");
  const plain = planFrame(emptyDoc(), SAMPLE_KIT, "Weekend update: v2 is live", "post-16x9")!;
  assert.equal(checkFrame(plain.doc, SAMPLE_KIT, plain.id).checks.length, 6);

  const kit = withRules({ disclaimer: "Not financial advice" });
  const rep = checkFrame(plain.doc, kit, plain.id);
  assert.equal(rep.checks.length, 7);
  assert.equal(rep.pass, false);
  assert.match(rep.checks[6].detail, /"Not financial advice" is missing/);
  const fixed = checkFrame(autoFixFrame(plain.doc, kit, plain.id), kit, plain.id);
  assert.equal(fixed.pass, true, fixed.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join("; "));

  // A bigger logo is grown in place; the rest of the frame may then need the other fixes, so only the rule is asserted.
  const big = withRules({ minLogo: 12 });
  assert.equal(checkFrame(plain.doc, big, plain.id).pass, false);
  assert.equal(checkFrame(autoFixFrame(plain.doc, big, plain.id), big, plain.id).checks[6].pass, true);

  const banned = withRules({ banned: ["live"] });
  assert.equal(checkFrame(autoFixFrame(plain.doc, banned, plain.id), banned, plain.id).pass, false);
});
