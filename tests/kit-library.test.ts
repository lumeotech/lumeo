import assert from "node:assert/strict";
import { test } from "node:test";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { designFile } from "../src/lib/design/file.ts";
import { emptyDoc } from "../src/lib/design/model.ts";
import { HEALTH_FORMATS, importIntoStore, kitHealth, storedKits, libraryFile, mergeKits, parseKitImport, sameKit, searchKits, storedKitHealth, storeSize } from "../src/lib/kit-library.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { kitFile, MAX_KITS, readStore, type StoredKit } from "../src/lib/studio-store.ts";

const LOGO = { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" };
const kit = (id: string, name: string, colors = ["#0D1B2A", "#3DDC97", "#F2F5FA", "#5B8CFF"]): StoredKit =>
  ({ id, name, colors, useExtra: false, logo: LOGO, display: "display", body: "text" });

test("a library file holds every kit and comes back as the same kits with fresh ids", () => {
  const kits = [kit("kit_a", "Client A"), kit("kit_b", "Client B", ["#F6F1E7", "#D9480F", "#1C1917", "#2B59C3"])];
  const back = parseKitImport(libraryFile(kits), LOGO)!;
  assert.equal(back.length, 2);
  back.forEach((k, i) => { assert.ok(sameKit(k, kits[i])); assert.notEqual(k.id, kits[i].id); });
  assert.doesNotMatch(libraryFile(kits), /"id"/, "ids stay on the device");
});

test("one import takes a kit file, a library file or a .lumeo design file, and refuses anything else", () => {
  assert.equal(parseKitImport(kitFile(kit("kit_a", "Client A")), LOGO)!.length, 1);
  const design = designFile(emptyDoc("x"), { name: "From design", colors: ["#0D1B2A", "#3DDC97", "#F2F5FA"], useExtra: false, logo: LOGO, display: "display", body: "text" });
  assert.equal(parseKitImport(design, LOGO)![0].name, "From design");
  assert.equal(parseKitImport("{}", LOGO), null);
  assert.equal(parseKitImport("not json", LOGO), null);
  assert.equal(parseKitImport(JSON.stringify({ lumeoKitLibrary: 1, kits: [{ name: "bad", colors: ["red"] }, kit("x", "Good")] }), LOGO)!.length, 1, "invalid entries skipped");
});

test("merging skips identical kits, renames name clashes and keeps ids unique", () => {
  const have = [kit("kit_a", "Client A")];
  const m = mergeKits(have, [kit("kit_a", "Client A"), kit("kit_a", "client a", ["#000000", "#FF0000", "#FFFFFF", "#7B3FE4"]), kit("kit_c", "Client C")]);
  assert.equal(m.duplicates, 1);
  assert.deepEqual(m.added.map((k) => k.name), ["client a (2)", "Client C"]);
  assert.equal(new Set(m.kits.map((k) => k.id)).size, m.kits.length);
  assert.equal(m.kits.length, 3);
});

test("the library keeps up to 40 kits and refuses what would not fit in browser storage", () => {
  const many = Array.from({ length: 45 }, (_, i) => kit(`k${i}`, `Client ${i}`, ["#0D1B2A", "#3DDC97", "#F2F5FA", `#5B8C${(i + 16).toString(16).toUpperCase().padStart(2, "0")}`]));
  const m = mergeKits([], many);
  assert.equal(MAX_KITS, 40);
  assert.equal(m.kits.length, 40);
  assert.equal(m.refused, 5);
  assert.equal(m.reason, "limit");
  const big = { ...kit("big", "Big logo"), logo: { src: `data:image/png;base64,${"A".repeat(1_400_000)}`, aspect: 1, name: "big.png" } };
  const s = mergeKits([], [big, { ...big, name: "Big 2", colors: ["#111111", "#3DDC97", "#F2F5FA", "#5B8CFF"] }, { ...big, name: "Big 3", colors: ["#222222", "#3DDC97", "#F2F5FA", "#5B8CFF"] }, { ...big, name: "Big 4", colors: ["#333333", "#3DDC97", "#F2F5FA", "#5B8CFF"] }]);
  assert.equal(s.kits.length, 3);
  assert.equal(s.reason, "size");
  assert.ok(storeSize(s.kits) < 4_500_000);
  // the store keeps 40 kits when it reads them back
  assert.equal(readStore(JSON.stringify({ kits: m.kits, activeId: "k3", doc: {} }), null, { kit: kit("s", "S"), doc: { text: "", formatId: "post-16x9", style: "glow" } }).kits.length, 40);
});

test("/design imports into the studio's library and the studio opens on the new kit", () => {
  const first = importIntoStore(null, [kit("x", "Client X")]);
  const s1 = JSON.parse(first.raw);
  assert.deepEqual(s1.kits.map((k: StoredKit) => k.name), ["Lumeo sample", "Client X"]);
  assert.equal(s1.activeId, first.merge.added[0].id);
  const again = importIntoStore(first.raw, [kit("y", "Client X")]);
  assert.equal(again.merge.duplicates, 1);
  assert.equal(JSON.parse(again.raw).activeId, s1.activeId, "nothing new: the active kit stays");
  assert.deepEqual(storedKits(first.raw).map((k) => k.name), ["Lumeo sample", "Client X"]);
});

test("search finds kits by name, case ignored", () => {
  const kits = [kit("a", "Acme Corp"), kit("b", "Nova Labs"), kit("c", "acme events")];
  assert.deepEqual(searchKits(kits, "ACME").map((k) => k.id), ["a", "c"]);
  assert.equal(searchKits(kits, "  ").length, 3);
});

test("every ready-made kit is healthy: six checks pass in all five X formats", () => {
  for (const s of STARTER_KITS) {
    const h = kitHealth(kitFromStored({ name: s.name, colors: s.colors, useExtra: true, logo: s.logo, display: s.display, body: s.body }));
    assert.equal(h.passed, HEALTH_FORMATS.length, `${s.id}: ${JSON.stringify(h.failures)}`);
    assert.deepEqual(h.failures, []);
  }
});

test("a kit whose colors cannot carry readable text fails, and says which check", () => {
  const h = storedKitHealth(kit("grey", "Grey", ["#767676", "#7A7A7A", "#787878", "#777777"]));
  assert.ok(h.passed < h.total);
  assert.ok(h.failures.length > 0);
  assert.ok(h.failures.every((f) => f.check && f.detail && f.format));
  assert.ok(h.failures.some((f) => /contrast/i.test(f.check)), JSON.stringify(h.failures));
});
