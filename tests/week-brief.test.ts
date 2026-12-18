import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWeek, pickVariant, redoDay, variantOf, weekCsv, weekDays, weekFiles, weekOf, weekTexts } from "../src/lib/design/calendar.ts";
import { checkAll } from "../src/lib/design/checks.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { emptyDoc, type FrameNode } from "../src/lib/design/model.ts";
import { acceptDay, acceptWeek, ANGLES, weekChunks, fitPost, opener, parseBrief, plainDay, tidyPost, weekRequest, type WeekAnswer } from "../src/lib/design/week-brief.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const kit = SAMPLE_KIT;
const BRIEF = "Orbit v2 is live\nSwaps settle in 1.2 seconds\n4,812 wallets joined the beta\nFees drop to 0.05%\nThe docs have a five minute start";
const plainWeek = () => ANGLES.map((_, i) => plainDay(BRIEF, i, 64));

test("a brief splits into what ships and its facts, by line or by sentence", () => {
  assert.deepEqual(parseBrief(BRIEF), { what: "Orbit v2 is live", facts: ["Swaps settle in 1.2 seconds", "4,812 wallets joined the beta", "Fees drop to 0.05%", "The docs have a five minute start"] });
  assert.deepEqual(parseBrief("Orbit v2 is live. Fees drop to 0.05%. 3 new pools."), { what: "Orbit v2 is live", facts: ["Fees drop to 0.05%", "3 new pools"] });
});

test("the plain week: seven days, every figure the brief's, no two posts open alike, all fit X", () => {
  const days = plainWeek();
  assert.equal(days.length, 7);
  assert.equal(new Set(days.map((d) => opener(d.posts[0].text))).size, 7);
  for (const d of days) {
    assert.ok(d.posts[0].text.length <= 240 && !/[—–]/.test(d.posts[0].text));
    for (const t of [d.sentence, d.posts[0].text]) assert.ok(t.match(/[\d.,%]+/g)?.every((n) => BRIEF.includes(n.replace(/[.,]$/, ""))) ?? true, t);
  }
  assert.match(days[1].sentence, /1\.2 seconds/, "One number picks a fact with a figure");
  assert.equal(fitPost(`${"word ".repeat(60)}end`).length <= 240, true);
  assert.match(fitPost(`Intro. ${"Swaps settle in 1.2 seconds. ".repeat(9)}`), /1\.2 seconds\.$/, "never cut inside a figure");
});

test("variety rule: the wanted layout unless a neighbour has it, then the best other passing one", () => {
  assert.equal(pickVariant("stat", ["stack", "stat"], ["badge"]), "stat");
  assert.equal(pickVariant("stat", ["stack", "stat"], ["stat"]), "stack");
  assert.equal(pickVariant("stat", ["center", "stack"], ["center"]), "stack", "no stat layout without a number");
  assert.equal(pickVariant("stack", [], []), null);
});

test("a built week: seven passing frames, never the same layout twice in a row, post and alt on each", () => {
  const days = weekOf("2026-12-21").map((day, i) => ({ day, draft: plainWeek()[i] }));
  const r = buildWeek(emptyDoc(), kit, days, "post-16x9", { seed: 5, brand: "Orbit" });
  assert.deepEqual(r.failed, []);
  assert.equal(r.ids.length, 7);
  for (let i = 1; i < r.variants.length; i++) assert.notEqual(r.variants[i], r.variants[i - 1]);
  assert.ok(new Set(r.variants).size >= 4, "a mix of layouts");
  const reports = checkAll(r.doc, kit);
  assert.ok(r.ids.every((id) => reports[id].pass), "every day passes the six checks");
  const f = r.doc.nodes[r.ids[0]] as FrameNode;
  assert.equal(f.name, "Mon 21 Dec · The news");
  assert.match(f.alt!, /^Orbit post image with the brand logo\. Text: /);
  assert.deepEqual(weekDays(r.doc).map((w) => w.video), [null, null, null, null, null, null, null]);
  // Posts and alt text survive save and open.
  const back = parseDesign(designFile(r.doc))!.doc.nodes[r.ids[0]] as FrameNode;
  assert.deepEqual([back.posts, back.alt], [f.posts, f.alt]);
});

test("redoing one day leaves the others untouched and avoids its neighbours' layouts", () => {
  const days = weekOf("2026-12-21").map((day, i) => ({ day, draft: plainWeek()[i] }));
  const r = buildWeek(emptyDoc(), kit, days, "post-16x9", { seed: 9 });
  const others = r.ids.filter((_, i) => i !== 3).map((id) => JSON.stringify(r.doc.nodes[id]));
  const redo = redoDay(r.doc, kit, r.ids[3], { angle: 3, sentence: "Fees drop to 0.05%", posts: [{ lang: "en", text: "Fees are now 0.05%." }], ai: true })!;
  assert.ok(redo && !redo.doc.nodes[r.ids[3]]);
  assert.deepEqual(r.ids.filter((_, i) => i !== 3).map((id) => JSON.stringify(redo.doc.nodes[id])), others);
  const f = redo.doc.nodes[redo.id] as FrameNode;
  assert.equal(f.day, "2026-12-24");
  assert.equal(f.posts![0].text, "Fees are now 0.05%.");
  const v = variantOf(redo.doc, kit, redo.id);
  assert.ok(v && v !== r.variants[2] && v !== r.variants[4]);
});

test("the export: post.txt, post-<lang>.txt and alt.txt per day, and week.csv with post, languages, alt and video", () => {
  const r = buildWeek(emptyDoc(), kit, [{ day: "2026-12-21", draft: { angle: 0, sentence: "Orbit v2 is live", posts: [{ lang: "en", text: "=Orbit v2 is live, with \"fast\" swaps" }, { lang: "es", text: "Orbit v2 ya está aquí" }], ai: true } }], "square", { seed: 2 });
  const { files } = weekFiles(r.doc, checkAll(r.doc, kit));
  assert.deepEqual(weekTexts(r.doc, files).map((t) => t.path), ["2026-12-21-mon/post.txt", "2026-12-21-mon/post-es.txt", "2026-12-21-mon/alt.txt"]);
  const csv = weekCsv(r.doc, files).trim().split("\n");
  assert.equal(csv[0], "date,weekday,file,format,words,post,post_es,alt,video");
  assert.match(csv[1], /,"'=Orbit v2 is live, with ""fast"" swaps",Orbit v2 ya está aquí,Square post with the brand logo\. Text: Orbit v2 is live\. NEW\.,$/, "the badge layout prints NEW, so the alt says it");
});

const answer = (posts: string[], headline = "Orbit v2 is live"): WeekAnswer => ({ days: [{ angle: 0, headline, support: null, posts: posts.map((text, i) => ({ lang: i ? "es" : "en", text })) }] });
const o = { langs: ["en" as const], maxChars: 64, tags: false, openers: new Set<string>() };

test("figure guard: a day whose image or post changes, rounds or adds a number is replaced by the plain day", () => {
  assert.ok(acceptDay(BRIEF, answer(["4,812 wallets are already in."]).days[0], o));
  assert.equal(acceptDay(BRIEF, answer(["About 4.8k wallets are already in."]).days[0], o), null);
  assert.equal(acceptDay(BRIEF, answer(["4812 wallets are already in."]).days[0], o), null);
  assert.equal(acceptDay(BRIEF, answer(["Orbit v2 is live."], "Orbit v3 is live").days[0], o), null);
  const two = { angle: 1, headline: "Swaps settle in 1.2 seconds", support: "4,812 wallets joined the beta", posts: [{ lang: "en", text: "Swaps settle in 1.2 seconds." }] };
  assert.equal(acceptDay(BRIEF, two, o), null, "One number carries one figure");
  assert.ok(acceptDay(BRIEF, { ...two, support: "Orbit v2 is live" }, o));
  const w = acceptWeek(BRIEF, [0, 1], answer(["Swaps in 1 second now."]), { langs: ["en"], maxChars: 64, tags: false });
  assert.equal(w.dropped, 2);
  assert.deepEqual(w.days.map((d) => d.ai), [false, false]);
});

test("voice guard: openers, emoji, hashtags, dashes, slogan closers, languages", () => {
  assert.equal(acceptDay(BRIEF, answer(["Orbit v2 is live. Swaps settle in 1.2 seconds."]).days[0], { ...o, openers: new Set([opener("Orbit V2 shipped today")]) }), null);
  assert.equal(acceptDay(BRIEF, answer(["Orbit v2 is live 🚀"]).days[0], o), null);
  const long = acceptDay(BRIEF, answer([`Orbit v2 is live. ${"Swaps settle in 1.2 seconds. ".repeat(9)}`]).days[0], o)!;
  assert.ok(long.posts[0].text.length <= 240 && long.posts[0].text.endsWith("seconds."), "a long post is cut at a sentence end");
  assert.equal(acceptDay(BRIEF, answer(["Orbit v2 is live #DeFi"]).days[0], o), null);
  assert.ok(acceptDay(BRIEF, answer(["Orbit v2 is live #DeFi"]).days[0], { ...o, tags: true }));
  assert.equal(tidyPost("Orbit v2 is live — swaps settle in 1.2 seconds. The future is here."), "Orbit v2 is live, swaps settle in 1.2 seconds.");
  assert.equal(tidyPost("Fees drop to 0.05%. Want in?"), "Fees drop to 0.05%. Want in?");
  assert.equal(acceptDay(BRIEF, answer(["Orbit v2 is live."]).days[0], { ...o, langs: ["en", "es"] }), null, "a language missing");
  assert.ok(acceptDay(BRIEF, answer(["Orbit v2 is live.", "Orbit v2 ya está aquí."]).days[0], { ...o, langs: ["en", "es"] }));
});

test("a week request is checked before any AI call", () => {
  assert.ok("error" in weekRequest({ brief: "short", angles: [0], langs: ["en"] }));
  assert.ok("error" in weekRequest({ brief: BRIEF, angles: [9], langs: ["en"] }));
  assert.ok("error" in weekRequest({ brief: BRIEF, angles: [0], langs: ["en", "es", "pt", "fr"] }));
  const r = weekRequest({ brief: BRIEF, angles: [0, 0, 6], langs: ["en", "xx"], maxChars: 48, keep: ["a"] });
  assert.ok(!("error" in r) && r.angles.length === 2 && r.langs.length === 1 && r.maxChars === 48);
});

test("the week goes to the AI in parts that fit its time limit", () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  assert.deepEqual(weekChunks(all, 1), [[0, 1, 2, 3], [4, 5, 6]]);
  assert.deepEqual(weekChunks(all, 3), [[0, 1], [2, 3], [4, 5], [6]]);
  assert.deepEqual(weekChunks([4], 2), [[4]]);
});
