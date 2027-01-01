import assert from "node:assert/strict";
import { test } from "node:test";
import { BG_STYLES, mockBackground } from "../src/lib/layout.ts";
import { setAnchor, editables } from "../src/lib/edit.ts";
import { formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { cleanKit, decodeShare, encodeShare, kitFile, MAX_KITS, openStarter, parseKitFile, readStore, takeKits, validLogo, type Doc, type Store, type StoredKit } from "../src/lib/studio-store.ts";

const logo = { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" };
const kit: StoredKit = { id: "kit_a", name: "Orbit", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA", "#7B3FE4"], useExtra: false, logo, display: "display", body: "text" };
const doc: Doc = { text: "Weekend update: v2 is live", formatId: "post-16x9", style: "glow" };

test("a kit survives export and import, with a new id", () => {
  const back = parseKitFile(kitFile(kit), logo)!;
  assert.equal(back.name, "Orbit");
  assert.deepEqual(back.colors, kit.colors);
  assert.notEqual(back.id, kit.id);
  assert.equal(parseKitFile("{}", logo), null);
  assert.equal(parseKitFile("not json", logo), null);
});

test("untrusted kits are refused or repaired", () => {
  assert.equal(cleanKit({ colors: ["red", "#000000", "#FFFFFF"] }, logo), null);
  const k = cleanKit({ colors: ["#000000", "#ff6b35", "#ffffff"], logo: { src: "https://evil.example/x.png", aspect: 1, name: "x" }, display: "comic" }, logo)!;
  assert.equal(k.logo.src, logo.src);
  assert.equal(k.display, "display");
  assert.equal(k.colors.length, 4);
  assert.equal(validLogo({ src: "javascript:alert(1)", aspect: 1, name: "x" }), false);
  assert.equal(validLogo({ src: "data:image/svg+xml;base64,AAAA", aspect: 1, name: "x" }), true);
});

test("the store migrates a version-1 kit and falls back to defaults on bad data", () => {
  const legacy = JSON.stringify({ colors: kit.colors, useExtra: true, logo, display: "mono", body: "text", text: "Hello", formatId: "square" });
  const s = readStore(null, legacy, { kit, doc });
  assert.equal(s.kits.length, 1);
  assert.equal(s.kits[0].display, "mono");
  assert.equal(s.doc.formatId, "square");
  assert.equal(readStore("{bad", null, { kit, doc }).kits[0].id, "kit_a");
});

test("a share link round-trips and never carries a logo", () => {
  const frag = encodeShare({ colors: kit.colors, useExtra: true, display: "display", body: "mono", text: "Orbit 2.0 is live: 40% faster", formatId: "story", style: "mesh", seed: 7 });
  assert.ok(!/[+/=]/.test(frag));
  const s = decodeShare(frag)!;
  assert.equal(s.text, "Orbit 2.0 is live: 40% faster");
  assert.equal(s.formatId, "story");
  assert.equal(s.style, "mesh");
  assert.equal(s.seed, 7);
  assert.ok(!("logo" in s));
  assert.equal(decodeShare("garbage"), null);
});

test("every background style uses only kit colors and starts with the ground", () => {
  const pal = ["#0B0A0A", "#FF6B35", "#F4F1EA", "#7B3FE4"];
  for (const st of BG_STYLES) {
    const ls = mockBackground(pal, 1600, 900, 3, st);
    assert.ok(ls.length >= 2, st);
    assert.ok(ls[0].type === "fill" && ls[0].color === pal[0], st);
    for (const x of ls) if (x.type === "fill" || x.type === "gradient") assert.ok(pal.includes(x.color), `${st} ${x.color}`);
    for (const x of ls) if (x.type === "path") for (const col of [x.fill, x.stroke]) assert.ok(col === null || pal.includes(col), `${st} ${col}`);
    assert.deepEqual(ls, mockBackground(pal, 1600, 900, 3, st));
  }
});

test("text alignment moves the lines, not the box", () => {
  const f = formatById("post-16x9")!;
  const l = planLayouts(SAMPLE_KIT, f, parseAnnouncement("Weekend update: v2 is live"), 1).find((x) => x.variant === "stack")!;
  const head = editables(l).find((e) => e.kind === "headline")!;
  const out = setAnchor(l, head.index, "middle");
  const x = out.layers[head.index];
  assert.ok(x.type === "text" && x.block.anchor === "middle" && Math.abs(x.block.lines[0].x - (head.rect.x + head.rect.w / 2)) < 1e-6);
  assert.deepEqual(editables(out).find((e) => e.kind === "headline")!.rect, head.rect);
});

test("a ready-made kit opened from a link joins the library once, keeps the others, and never overfills it", () => {
  const starter = { name: "Neon", colors: ["#120B2E", "#FF3D9A", "#F5F3FF", "#00E5FF"], logo: { src: "/kits/neon.svg", aspect: 1, name: "neon.svg" }, display: "display" as const, body: "mono" as const };
  const start = { kits: [kit], activeId: kit.id, doc };
  const one = openStarter(start, starter);
  assert.deepEqual(one.kits.map((k) => k.name), ["Orbit", "Neon"]);
  assert.equal(one.activeId, one.kits[1].id);
  assert.equal(openStarter({ ...one, activeId: kit.id }, starter).activeId, one.kits[1].id);
  assert.equal(openStarter(one, starter).kits.length, 2);
  // An edited copy is the person's own kit: it is left alone and the ready-made one is added beside it.
  const edited = { ...one, kits: [kit, { ...one.kits[1], colors: ["#000000", ...one.kits[1].colors.slice(1)] }] };
  assert.equal(openStarter(edited, starter).kits.length, 3);
  const full = { ...start, kits: Array.from({ length: MAX_KITS }, (_, i) => ({ ...kit, id: `kit_${i}` })) };
  assert.equal(openStarter(full, starter), full);
});

test("an open Studio takes the account's kits, keeps its sample kit and its words, and stays on the kit it had open", () => {
  const kit = (id: string): StoredKit => ({ id, name: id, colors: ["#111111", "#ffffff", "#ff0000"], useExtra: false, logo: { src: "/l.svg", aspect: 1, name: "l.svg" }, display: "display", body: "text" });
  const doc = { text: "Typed just now", formatId: "square", style: "glow" } as Store["doc"];
  const written: Store = { kits: [kit("a"), kit("b")], activeId: "b", doc: { ...doc, text: "older" } };
  const fromSample = takeKits({ kits: [kit("sample")], activeId: "sample", doc }, written, "sample");
  assert.deepEqual(fromSample.kits.map((k) => k.id), ["sample", "a", "b"]);
  assert.equal(fromSample.activeId, "sample");
  assert.equal(fromSample.doc.text, "Typed just now");
  const fromOwn = takeKits({ kits: [kit("a")], activeId: "a", doc }, written, "sample");
  assert.deepEqual([fromOwn.kits.map((k) => k.id), fromOwn.activeId], [["a", "b"], "a"]);
  assert.equal(takeKits({ kits: [kit("gone")], activeId: "gone", doc }, written, "sample").activeId, "b");
  const full = Array.from({ length: MAX_KITS }, (_, i) => kit(`k${i}`));
  assert.equal(takeKits({ kits: [kit("sample")], activeId: "sample", doc }, { ...written, kits: full, activeId: "k0" }, "sample").kits.length, MAX_KITS);
});
