import assert from "node:assert/strict";
import test from "node:test";
import { planFrame } from "../src/lib/design/adapt.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { commit, startHistory, undo } from "../src/lib/design/history.ts";
import { frameCopy } from "../src/lib/design/languages.ts";
import { descendants, emptyDoc, safeOf, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { applySuggestion, applyVoice, assistBody, cleanWords, parseVoice, recognizerOf, targetIds, voiceFrame, type VoiceCommand } from "../src/lib/design/voice.ts";
import { SAMPLE_KIT as kit } from "../src/lib/kit.ts";
import { TEXT_VARIANTS } from "../src/lib/layout.ts";

const post = () => planFrame(emptyDoc("Quests"), kit, "Season 2 is open: 40 new quests", "post-16x9", { variant: "stack", strict: true, seed: 7 })!;
const ok = (r: ReturnType<typeof applyVoice>) => { assert.ok("doc" in r, "error" in r ? r.error : ""); return r; };
const run = (d: Doc, id: string, said: string) => ok(applyVoice(d, kit, id, parseVoice(said)!));

test("the six example sentences parse to what they say", () => {
  assert.deepEqual(parseVoice("make the headline bigger"), { kind: "scale", target: "headline", k: 1.25 });
  assert.deepEqual(parseVoice("Use our accent color on the button."), { kind: "color", target: "button", paint: "accent" });
  assert.deepEqual(parseVoice("move the logo to the top right"), { kind: "move", target: "logo", to: ["top", "right"] });
  assert.deepEqual(parseVoice("add a line that says launch on friday"), { kind: "add", text: "Launch on Friday", as: "line" });
  assert.deepEqual(parseVoice("make it a story"), { kind: "format", format: "story" });
  assert.deepEqual(parseVoice("undo that"), { kind: "undo" });
});

test("the ways people say the same thing", () => {
  const cases: [string, VoiceCommand | null][] = [
    ["Please make the title a lot larger", { kind: "scale", target: "headline", k: 1.5 }],
    ["shrink the logo a little", { kind: "scale", target: "logo", k: 0.9 }],
    ["make the supporting line smaller", { kind: "scale", target: "support", k: 0.8 }],
    ["make it bigger", { kind: "scale", target: "selection", k: 1.25 }],
    ["twice as big", { kind: "scale", target: "selection", k: 2 }],
    ["put the logo in the bottom left corner", { kind: "move", target: "logo", to: ["bottom", "left"] }],
    ["center the headline", null],
    ["move the headline to the center", { kind: "move", target: "headline", to: ["center", "middle"] }],
    ["move the logo to the top center", { kind: "move", target: "logo", to: ["top", "center"] }],
    ["move the logo up a bit", { kind: "nudge", target: "logo", dx: 0, dy: -1 }],
    ["nudge it right a little bit, move it", { kind: "nudge", target: "selection", dx: 1, dy: 0 }],
    ["make the headline the accent color", { kind: "color", target: "headline", paint: "accent" }],
    ["paint the button in the secondary colour", { kind: "color", target: "button", paint: "extra" }],
    ["add a button that says join now", { kind: "add", text: "Join now", as: "button" }],
    ["write: \"mint opens at noon\"", { kind: "add", text: "Mint opens at noon", as: "line" }],
    ["add a line that says make it a story", { kind: "add", text: "Make it a story", as: "line" }],
    ["change the headline to Season 3 is live", { kind: "say", target: "headline", text: "Season 3 is live" }],
    ["the subtitle should say 50 new quests", { kind: "say", target: "support", text: "50 new quests" }],
    ["change the headline to the accent color", { kind: "color", target: "headline", paint: "accent" }],
    ["turn this into a square", { kind: "format", format: "square" }],
    ["story", { kind: "format", format: "story" }],
    ["make it 9 by 16", { kind: "format", format: "story" }],
    ["make it a banner", { kind: "format", format: "x-banner" }],
    ["fix it", { kind: "fix" }],
    ["go back", { kind: "undo" }],
    ["redo", { kind: "redo" }],
    ["remove the supporting line", { kind: "hide", target: "support" }],
    ["give it a moodier feel", null],
    ["", null],
  ];
  for (const [said, want] of cases) assert.deepEqual(parseVoice(said), want, said);
});

test("spoken words are tidied before they go on the frame", () => {
  assert.equal(cleanWords("launch on friday."), "Launch on Friday");
  assert.equal(cleanWords("  “doors open in march”  "), "Doors open in March");
});

test("bigger headline: one change, inside the safe area, and undo brings it back", () => {
  const p = post(), before = frameCopy(p.doc, p.id).headline!;
  const r = run(p.doc, p.id, "make the headline bigger");
  const after = frameCopy(r.doc, p.id).headline!;
  assert.ok(after.size > before.size * 1.05, `${after.size} vs ${before.size}`);
  const f = r.doc.nodes[p.id] as FrameNode, s = safeOf(f);
  assert.ok(after.x >= s.x - 0.5 && after.x + after.w <= s.x + s.w + 0.5, "stays inside the safe area");
  assert.match(r.did, /^Headline \d+% bigger(, as far as the brand checks allow)?\.$/);
  assert.equal(checkFrame(r.doc, kit, p.id).passed, checkFrame(p.doc, kit, p.id).passed, "no check that passed fails now");
  const h = commit(startHistory(p.doc), r.doc, null, "Voice: make the headline bigger");
  assert.equal(undo(h).present, p.doc);
});

test("growing never breaks a check that passed, and stops with a reason when there is no room left", () => {
  const p = post(), passed = checkFrame(p.doc, kit, p.id).passed;
  let d = p.doc, last: ReturnType<typeof applyVoice> | null = null;
  for (let i = 0; i < 12; i++) {
    last = applyVoice(d, kit, p.id, { kind: "scale", target: "headline", k: 2 });
    if (!("doc" in last)) break;
    d = last.doc;
    assert.equal(checkFrame(d, kit, p.id).passed, passed, `step ${i}`);
  }
  assert.ok(last && "error" in last && /cannot get bigger here without failing|already fills/.test(last.error), JSON.stringify(last));
});

test("the logo moves to the top right corner of the safe area", () => {
  const p = post(), r = run(p.doc, p.id, "move the logo to the top right");
  const [id] = targetIds(r.doc, p.id, "logo"), n = r.doc.nodes[id], s = safeOf(r.doc.nodes[p.id] as FrameNode);
  assert.ok(Math.abs(n.y - s.y) < 0.5 && Math.abs(n.x + n.w - (s.x + s.w)) < 0.5);
});

test("a button is added in the kit's accent, its words in the kit color that reads best on it, and recolored by voice", () => {
  const p = post();
  assert.ok("error" in applyVoice(p.doc, kit, p.id, parseVoice("use our accent color on the button")!), "no button yet");
  const a = run(p.doc, p.id, "add a button that says join now");
  const ids = targetIds(a.doc, p.id, "button");
  assert.equal(ids.length, 2);
  const pill = a.doc.nodes[ids[0]] as { fill: string }, word = a.doc.nodes[ids[1]] as TextNode;
  assert.equal(pill.fill, "accent");
  assert.equal(word.text, "Join now");
  assert.equal(checkFrame(a.doc, kit, p.id).passed, checkFrame(p.doc, kit, p.id).passed, "the button found a spot that breaks no check");
  const b = run(a.doc, p.id, "make the button the text color");
  assert.equal((b.doc.nodes[ids[0]] as { fill: string }).fill, "text");
  assert.equal((b.doc.nodes[ids[1]] as TextNode).color, "ground");
  // Moving the button moves its words with it.
  const c = run(b.doc, p.id, "move the button to the bottom left");
  assert.equal(c.doc.nodes[ids[1]].x - c.doc.nodes[ids[0]].x, b.doc.nodes[ids[1]].x - b.doc.nodes[ids[0]].x);
});

test("a new line goes under the words, in the kit's body face, and the checks still run", () => {
  const p = post(), r = run(p.doc, p.id, "add a line that says launch on friday");
  const line = descendants(r.doc, p.id).map((id) => r.doc.nodes[id]).find((n): n is TextNode => n.type === "text" && n.text === "Launch on Friday")!;
  assert.ok(line);
  assert.equal(line.font, "body");
  assert.ok(["ground", "accent", "text", "extra"].includes(line.color));
  assert.equal(checkFrame(r.doc, kit, p.id).passed, checkFrame(p.doc, kit, p.id).passed, "the line found a spot that breaks no check");
});

test("make it a story adds a linked story copy; the same size twice is refused", () => {
  const p = post(), r = run(p.doc, p.id, "make it a story");
  const id = r.select![0], f = r.doc.nodes[id] as FrameNode;
  assert.equal(f.format, "story");
  assert.equal(f.size?.of, p.id);
  assert.ok("error" in applyVoice(r.doc, kit, id, { kind: "format", format: "story" }));
});

test("the logo cannot be recolored and a kit without an extra color says so", () => {
  const p = post();
  assert.match((applyVoice(p.doc, kit, p.id, { kind: "color", target: "logo", paint: "accent" }) as { error: string }).error, /kit's own file/);
  assert.match((applyVoice(p.doc, kit, p.id, { kind: "color", target: "headline", paint: "extra" }) as { error: string }).error, /no extra color/);
});

test("new words for the headline keep its place", () => {
  const p = post(), before = frameCopy(p.doc, p.id).headline!;
  const r = run(p.doc, p.id, "change the headline to Season 3 is live");
  const after = frameCopy(r.doc, p.id).headline!;
  assert.equal(after.text, "Season 3 is live");
  assert.equal(after.id, before.id);
  assert.equal(after.x, before.x);
});

test("the frame a sentence acts on and the AI request for the rest", () => {
  const p = post();
  assert.equal(voiceFrame(p.doc, null), p.id);
  assert.equal(voiceFrame(emptyDoc(), null), null);
  const b = assistBody(p.doc, kit, p.id, "give it a moodier feel")!;
  assert.equal(b.layout.format, "post-16x9");
  assert.deepEqual(b.layout.items.map((i) => i.kind).sort(), ["headline", "logo", "support"]);
  assert.deepEqual(b.roles, ["ground", "accent", "text"]);
  const r = ok(applySuggestion(p.doc, kit, p.id, { title: "Give the headline the accent", why: "", ops: [{ target: "logo", action: "align", dx: null, dy: null, k: null, align: "top" }], headline: null, support: null, headlineColor: "accent" }));
  assert.equal(frameCopy(r.doc, p.id).headline!.color, "accent");
  assert.equal(r.did, "Give the headline the accent.");
  assert.ok("error" in applySuggestion(p.doc, kit, p.id, { title: "Nothing", why: "", ops: [], headline: null, support: null, headlineColor: null }));
});

test("the page names who hears the voice", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  assert.equal(recognizerOf(chrome, true)?.vendor, "Google");
  assert.equal(recognizerOf(chrome + " Edg/131.0.0.0", true)?.vendor, "Microsoft");
  assert.equal(recognizerOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", true)?.vendor, "Apple");
  assert.equal(recognizerOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1", true)?.vendor, "Apple");
  assert.equal(recognizerOf(chrome, false), null);
  assert.match(recognizerOf(chrome, true)!.note, /stores no audio/);
});

test("on every layout and size, a spoken edit either keeps every passing check or changes nothing and says why", () => {
  const says = ["add a line that says launch on friday", "add a button that says join now", "make the headline bigger", "make the logo smaller", "move the logo to the top right"];
  for (const format of ["post-16x9", "square", "story"] as const) for (const variant of TEXT_VARIANTS) {
    const p = planFrame(emptyDoc("Q"), kit, "Season 2 is open: 40 new quests", format, { variant, strict: true, seed: 7 });
    if (!p) continue;
    const base = checkFrame(p.doc, kit, p.id).passed;
    for (const s of says) {
      const r = applyVoice(p.doc, kit, p.id, parseVoice(s)!, []);
      if ("error" in r) assert.ok(r.error.length > 10, `${format} ${variant} ${s}`);
      else assert.equal(checkFrame(r.doc, kit, p.id).passed, base, `${format} ${variant} ${s}`);
    }
  }
});

test("a move onto the words is not made, and the strip says which check it would fail", () => {
  const p = post(), r = applyVoice(p.doc, kit, p.id, parseVoice("move the logo to the bottom left")!);
  assert.ok("error" in r && /would fail .*nothing changed/.test(r.error), JSON.stringify(r));
});

test("longer headline words are set smaller until the checks pass", () => {
  const p = post(), big = run(p.doc, p.id, "make the headline much bigger");
  const r = run(big.doc, p.id, "change the headline to Season 3 is live for everyone today");
  assert.equal(frameCopy(r.doc, p.id).headline!.text, "Season 3 is live for everyone today");
  assert.equal(checkFrame(r.doc, kit, p.id).passed, checkFrame(p.doc, kit, p.id).passed);
});
