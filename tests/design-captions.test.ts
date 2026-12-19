import assert from "node:assert/strict";
import { test } from "node:test";
import { captionCheck, captionLook, captionZone, fixCaptions, frameCaption, withCaptionChecks } from "../src/lib/design/caption-look.ts";
import { CAPTION_PLACES, CAPTION_STYLES, captionSeconds, captionTrack, cleanCaptions, newCaptions, nudgeWord, retext, speechParts, spread, syllables, voiceWords, wordsOf, type Captions, type Speech } from "../src/lib/design/captions.ts";
import { checkAll } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { makeLanguages } from "../src/lib/design/languages.ts";
import { addMaterial } from "../src/lib/design/materials.ts";
import { emptyDoc, insideRect, overlaps, absRect, type Doc, type FrameNode, type TextNode } from "../src/lib/design/model.ts";
import { addNode, makeNode, updateNode } from "../src/lib/design/ops.ts";
import { adaptToAll, sizePlan } from "../src/lib/design/sizes.ts";
import { emptyPlan, timeline, type VideoPlan } from "../src/lib/design/timeline.ts";
import type { FormatId } from "../src/lib/formats.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const K = SAMPLE_KIT;
const FORMATS: FormatId[] = ["post-16x9", "square", "instagram-portrait", "story"];

/** One frame with a headline a third of the way down and the logo in its corner. */
function design(format: FormatId, words = "Ship the brand, then the product.", captions: Partial<Captions> = {}): { d: Doc; frame: string; text: string; logo: string } {
  let d = emptyDoc();
  const f = makeNode(K, { type: "frame", format }, 0, 0, null) as FrameNode;
  d = addNode(d, K, f);
  const t = { ...makeNode(K, { type: "text", w: f.w * 0.7 }, f.w * 0.1, f.h * 0.34, f.id), text: words, size: 64 } as TextNode;
  d = addNode(d, K, t);
  const logo = makeNode(K, { type: "logo", w: 90 }, f.w * 0.1, f.h * 0.15, f.id);
  d = addNode(d, K, logo);
  return { d: { ...d, video: { ...emptyPlan(), captions: { ...newCaptions(), ...captions } } }, frame: f.id, text: t.id, logo: logo.id };
}
const track = (d: Doc, speech: Speech | null = null) => { const { scenes } = timeline(d, d.video); return { scenes, t: captionTrack(d, d.video, scenes, speech) }; };

test("words: split on spaces, a lone sign stays with its word, Chinese and Japanese split without spaces", () => {
  assert.deepEqual(wordsOf("Lumeo  × GPU nodes").map((w) => w.text), ["Lumeo ×", "GPU", "nodes"]);
  const ja = wordsOf("ブランドを守る");
  assert.ok(ja.length > 1 && ja.slice(1).every((w) => w.glue));
  assert.equal(ja.map((w) => w.text).join(""), "ブランドを守る");
  assert.deepEqual(wordsOf("   "), []);
});

test("syllables: longer words take longer, initials are spelled, figures go by digits", () => {
  assert.equal(syllables("brand"), 1);
  assert.equal(syllables("market"), 2);
  assert.equal(syllables("GPU"), 3);
  assert.ok(syllables("communication") >= 5);
  assert.ok(syllables("4,812") > syllables("48"));
  assert.ok(syllables("한국어") === 3);
});

test("spread: words fill the time in order, with a breath after a sentence", () => {
  const ws = spread(wordsOf("Ship it now. Then tell everyone"), 1, 5);
  assert.equal(ws[0].start, 1);
  assert.ok(Math.abs(ws.at(-1)!.end - 5) < 1e-9);
  for (let i = 1; i < ws.length; i++) assert.ok(ws[i].start >= ws[i - 1].end - 1e-9);
  assert.ok(ws[3].start - ws[2].end > 0.2, "a pause after the full stop");
  assert.ok(Math.abs(ws[1].start - ws[0].end) < 1e-9, "none inside the sentence");
});

test("a scene shows its own words, then the typed line, and an emptied line shows none", () => {
  const { d, frame } = design("story");
  assert.equal(track(d).t[0].words.map((w) => w.text).join(" "), "Ship the brand, then the product.");
  const typed = design("story", undefined, { lines: {} });
  typed.d.video!.captions!.lines[typed.frame] = { text: "We shipped" };
  assert.deepEqual(track(typed.d).t[0].words.map((w) => w.text), ["We", "shipped"]);
  d.video!.captions!.lines[frame] = { text: "" };
  assert.equal(track(d).t[0].words.length, 0);
  assert.equal(frameCaption(d, K, frame), null);
});

test("a scene is as long as its captions need, and the words stay inside it", () => {
  const long = Array.from({ length: 26 }, () => "reliable").join(" ");
  const { d, frame } = design("square", "Hi there");
  d.video!.captions!.lines[frame] = { text: long };
  const { scenes, t } = track(d);
  assert.ok(captionSeconds(d, d.video, frame) > 5 && scenes[0].seconds >= Math.min(12, captionSeconds(d, d.video, frame)) - 0.25);
  assert.ok(t[0].words.every((w) => w.start >= 0 && w.end <= scenes[0].seconds));
});

test("with a voice-over the words follow its speech, and a typed line or a translation takes the time of the words it replaces", () => {
  const { d, frame } = design("post-16x9");
  const voice = { url: "/api/compute/output?u=x", text: "Ship the brand, then the product.", voice: "af_heart" as const };
  const plan: VideoPlan = { ...d.video!, voice, scenes: [{ frame, seconds: 6, transition: "cut" }] };
  const said = track({ ...d, video: plan }, [[0.2, 2.6]]).t[0].words;
  assert.ok(Math.abs(said[0].start - 0.5) < 1e-9, "speech starts 0.2 s into audio that starts at 0.3 s");
  assert.ok(Math.abs(said.at(-1)!.end - 2.9) < 1e-9);
  const same = { ...plan, captions: { ...plan.captions!, lines: { [frame]: { text: "Ship the BRAND, then the product!" } } } };
  assert.deepEqual(track({ ...d, video: same }, [[0.2, 2.6]]).t[0].words.map((w) => w.start), said.map((w) => w.start), "a corrected word keeps its time");
  const other = { ...plan, captions: { ...plan.captions!, lines: { [frame]: { text: "Lanza la marca" } } } };
  const ws = track({ ...d, video: other }, [[0.2, 2.6]]).t[0].words;
  assert.equal(ws.length, 3);
  assert.ok(Math.abs(ws[0].start - 0.5) < 1e-9 && Math.abs(ws[2].end - 2.9) < 1e-9);
  assert.equal(voiceWords("A × B", null)[1].text, "and", "the words are the spoken ones");
});

test("speech: the audio's quiet head, tail and pauses are found, a short gap between sounds is not a pause", () => {
  const a = new Float32Array(1000);
  for (let i = 250; i < 700; i++) if (!(i > 300 && i < 350) && !(i > 450 && i < 620)) a[i] = i % 2 ? 0.5 : -0.5;
  assert.deepEqual(speechParts(a, 1000), [[0.25, 0.451], [0.62, 0.7]]);
  assert.deepEqual(speechParts(new Float32Array(500), 1000), [[0, 0.5]]);
});

test("the voice's pauses pin the commas and full stops; when they do not match, the words spread evenly", () => {
  const text = "Ship the brand, then the product. It stays yours.";
  const at = (speech: Speech) => Object.fromEntries(voiceWords(text, speech).map((w) => [w.text, w.start - 0.3]));
  const all = at([[0, 1], [1.4, 2.4], [3.3, 4.5]]);
  assert.ok(Math.abs(all.then - 1.4) < 1e-9 && Math.abs(all.It - 3.3) < 1e-9);
  const stop = at([[0, 2.2], [3, 4.2]]);
  assert.ok(Math.abs(stop.It - 3) < 1e-9, "only the full stop was heard");
  const odd = at([[0, 0.05], [1, 4]]);
  assert.ok(odd.It > 1 && odd.It < 4 && odd.Ship === 0, "a click before the speech is not a sentence");
  const ws = voiceWords(text, [[0, 1], [1.4, 2.4], [3.3, 4.5]]);
  for (let i = 1; i < ws.length; i++) assert.ok(ws[i].start >= ws[i - 1].end - 1e-9);
});

test("nudging a word moves it and the words after it, in order and inside the scene; editing keeps the nudges around the edit", () => {
  const { d, frame } = design("story");
  const { scenes, t } = track(d), before = t[0].words, sec = scenes[0].seconds;
  const at = (nudge: number[], text?: string) => { d.video!.captions!.lines[frame] = { ...(text === undefined ? {} : { text }), nudge }; return track(d).t[0].words; };
  const moved = at(nudgeWord(before, undefined, 2, 0.2, sec));
  assert.ok(Math.abs(moved[1].start - before[1].start) < 1e-9);
  for (const k of [2, 3, 5]) assert.ok(Math.abs(moved[k].start - before[k].start - 0.2) < 2e-3);
  const early = at(nudgeWord(before, undefined, 3, -9, sec));
  assert.ok(early[3].start > early[2].start, "never before the word it follows");
  const late = at(nudgeWord(before, undefined, 0, 99, sec));
  assert.ok(late.every((w, i) => w.end <= sec && (!i || w.start > late[i - 1].start)));
  assert.deepEqual(retext({ nudge: [0, 0.1, 0, 0.3] }, "a b c d", "a b x y d").nudge, [0, 0.1, 0, 0, 0.3]);
  assert.deepEqual(retext(undefined, "a b", "a c"), { text: "a c" });
});

test("placement: every style and place stays in the safe area of every size, and 9:16 clears the apps' own controls", () => {
  for (const format of FORMATS) for (const style of CAPTION_STYLES) for (const place of CAPTION_PLACES) {
    const { d, frame } = design(format, "Every post, card and video on brand, from one kit with internationalization built in.", { style, place });
    const f = d.nodes[frame] as FrameNode, x = frameCaption(d, K, frame)!;
    assert.ok(insideRect(x.box, captionZone(f), 1), `${format} ${style} ${place}`);
    assert.ok(x.size >= Math.min(f.w, f.h) * 0.04, `${format} ${style}: ${x.size} px`);
    assert.equal(x.chunks.flatMap((c) => c.words).length, wordsOf("Every post, card and video on brand, from one kit with internationalization built in.").length, "no word is lost");
    assert.ok(x.chunks.every((c, i) => c.to > c.from && (!i || c.from >= x.chunks[i - 1].to - 1e-9)));
    if (style === "pop") assert.ok(x.chunks.every((c) => c.words.length <= 2));
  }
  const story = design("story").d, f = story.nodes[story.roots[0]] as FrameNode, z = captionZone(f);
  assert.ok(z.y + z.h <= f.h * 0.75 && z.x >= f.w * 0.12);
});

test("placement: captions move clear of the words and the logo when there is room", () => {
  const { d, frame, text } = design("post-16x9", undefined, { place: "middle" });
  const x = frameCaption(d, K, frame)!, t = absRect(d, text);
  assert.ok(x.covers.length || !overlaps(x.box, { ...t, h: t.h * 0.8 }));
  // A headline over the whole middle: the check names it, Auto-fix takes another place in this frame only.
  const big = updateNode(d, K, text, { y: 300, size: 150, w: 1300 } as Partial<TextNode>);
  const c = captionCheck(big, K, frame)!;
  assert.equal(c.pass, false);
  assert.ok(c.nodes.includes(text));
  const fixed = fixCaptions(big, K, frame);
  assert.ok(captionCheck(fixed, K, frame)!.pass, captionCheck(fixed, K, frame)!.detail);
  assert.equal(fixed.video!.captions!.place, "middle");
  assert.ok(fixed.video!.captions!.places[frame]);
});

test("contrast: captions over a material fail the check, and Auto-fix puts a kit-ground panel behind them", () => {
  for (const style of CAPTION_STYLES) {
    const base = design("story", undefined, { style });
    assert.ok(captionCheck(base.d, K, base.frame)!.pass);
    const d = addMaterial(base.d, K, base.frame, { look: "silk", seed: 1 }, "background").doc;
    const c = captionCheck(d, K, base.frame)!;
    assert.equal(c.pass, false, style);
    assert.match(c.detail, /panel/);
    const fixed = fixCaptions(d, K, base.frame);
    assert.equal(fixed.video!.captions!.panel, true);
    assert.ok(captionCheck(fixed, K, base.frame)!.pass);
    const ink = frameCaption(fixed, K, base.frame)!.ink, kit = K.colors.map((x) => x.value);
    for (const hex of [ink.rest, ink.active, ink.pill, ink.panel]) assert.ok(hex === null || kit.includes(hex), `${hex} is a kit color`);
  }
});

test("the captions row joins the video's reports only: the PNG's report stays as it was", () => {
  const { d, frame } = design("story");
  const plain = checkAll(d, K), video = withCaptionChecks(d, K, plain);
  assert.equal(video[frame].checks.length, plain[frame].checks.length + 1);
  assert.equal(withCaptionChecks({ ...d, video: undefined }, K, plain), plain);
});

test("every size: the copies carry the source's line in their own safe area", () => {
  const { d, frame } = design("post-16x9");
  d.video!.captions!.lines[frame] = { text: "Four sizes, one line" };
  const made = adaptToAll(d, K, frame).doc;
  const copies = made.roots.filter((id) => id !== frame);
  assert.ok(copies.length >= 3);
  for (const id of copies) {
    const plan = sizePlan(made, made.video, id)!, { scenes } = timeline(made, plan, id), t = captionTrack(made, plan, scenes);
    assert.equal(t[0].text, "Four sizes, one line");
    const x = captionLook(made, K, plan.captions!, id, t[0].words, scenes[0].seconds)!;
    assert.ok(insideRect(x.box, captionZone(made.nodes[id] as FrameNode), 1));
  }
});

test("languages: the captions read the picked language's copy, and keep the scene's words where there is none", () => {
  const { d, frame } = design("story", "Ship the brand");
  const es = makeLanguages(d, K, frame, [{ lang: "es", words: { headline: "Lanza la marca", support: null } }]).doc;
  const plan = (lang: Captions["lang"]): Doc => ({ ...es, video: { ...es.video!, scenes: [{ frame, seconds: null, transition: "cut" }], captions: { ...newCaptions(), lang } } });
  assert.equal(track(plan(null)).t[0].text, "Ship the brand");
  assert.equal(track(plan("es")).t[0].text, "Lanza la marca");
  assert.equal(track(plan("pt")).t[0].text, "Ship the brand");
});

test("files: captions are saved and read back, a file from before them opens without any, bad fields are dropped", () => {
  const { d, frame } = design("story", undefined, { style: "karaoke", place: "top", panel: true, lang: "es" });
  d.video!.captions!.lines[frame] = { text: "Ship it", nudge: [0, 0.2] };
  d.video!.captions!.places[frame] = "middle";
  assert.deepEqual(parseDesign(designFile(d))!.doc.video, d.video);
  const { captions: _, ...old } = d.video!;
  const opened = parseDesign(designFile({ ...d, video: old }))!.doc;
  assert.deepEqual(opened.video, old);
  assert.ok(!("captions" in opened.video!));
  assert.equal(cleanCaptions({ ...newCaptions(), v: 2 }, d.nodes), null, "an unknown version is left out");
  const bad = cleanCaptions({ v: 1, style: "explode", place: "left", panel: "yes", lang: "xx", color: "#ff0000", lines: { [frame]: { text: 5, nudge: [1, "a", 99] }, gone: { text: "x" } }, places: { [frame]: "nowhere" } }, d.nodes);
  assert.deepEqual(bad, { ...newCaptions(), lines: { [frame]: { nudge: [1, 0, 30] } } });
});
