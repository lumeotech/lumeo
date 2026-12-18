import assert from "node:assert/strict";
import { test } from "node:test";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { emptyDoc, type Doc, type FrameNode, type Node, type TextNode } from "../src/lib/design/model.ts";
import { musicBed } from "../src/lib/design/music.ts";
import { addNode, makeNode } from "../src/lib/design/ops.ts";
import {
  MIN_HOLD, REST, atRest, cleanPlan, defaultMotion, emptyPlan, linePoses, pixelCells, poseAt, sceneAt, sceneFrame, scenesOf, timeline, tracksOf, videoSizeFor, motionsOf,
  type VideoPlan,
} from "../src/lib/design/timeline.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const K = SAMPLE_KIT;
function design(frames: { format?: "post-16x9" | "square" | "story"; words?: string }[]): { d: Doc; ids: string[]; texts: string[]; logos: string[] } {
  let d = emptyDoc();
  const ids: string[] = [], texts: string[] = [], logos: string[] = [];
  frames.forEach((f, i) => {
    const fr = makeNode(K, { type: "frame", format: f.format ?? "post-16x9" }, i * 2000, 0, null) as FrameNode;
    d = addNode(d, K, fr);
    d = addNode(d, K, makeNode(K, { type: "rect", w: 400, h: 200, fill: "accent" }, 100, 100, fr.id));
    const t = { ...makeNode(K, { type: "text" }, 120, 400, fr.id), text: f.words ?? "Ship the brand", size: 80 } as TextNode;
    d = addNode(d, K, t);
    const logo = makeNode(K, { type: "logo" }, 1300, 60, fr.id);
    d = addNode(d, K, logo);
    ids.push(fr.id); texts.push(t.id); logos.push(logo.id);
  });
  return { d, ids, texts, logos };
}

test("every frame of the design plays in order as a scene, and only frames of the first one's shape", () => {
  const { d, ids } = design([{}, { format: "square" }, {}]);
  assert.deepEqual(scenesOf(d, undefined).map((s) => s.frame), [ids[0], ids[2]]);
  assert.deepEqual(scenesOf(d, undefined, ids[1]).map((s) => s.frame), [ids[1]], "starting from the square frame plays the square frames");
  const plan: VideoPlan = { ...emptyPlan(), scenes: [{ frame: ids[2], seconds: 3, transition: "pixel" }, { frame: "gone", seconds: null, transition: "fade" }] };
  assert.deepEqual(scenesOf(d, plan).map((s) => s.frame), [ids[2]], "the plan's own list, without frames that are gone");
});

test("scene length comes from the words, never shorter than the entrances plus a moment at rest", () => {
  const short = design([{ words: "Hi" }]), long = design([{ words: Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ") }]);
  const a = timeline(short.d, undefined).scenes[0], b = timeline(long.d, undefined).scenes[0];
  assert.ok(b.seconds > a.seconds, `${b.seconds} > ${a.seconds}`);
  assert.ok(a.seconds >= 2.5 && b.seconds <= 12);
  const plan: VideoPlan = { ...emptyPlan(), scenes: [{ frame: short.ids[0], seconds: 1, transition: "cut" }] };
  const t = timeline(short.d, plan).scenes[0];
  assert.ok(t.seconds >= t.enterEnd + MIN_HOLD - 1e-9, "a set length too short for the entrances is lengthened");
});

test("scenes follow one another, and a transition runs at the start of the next scene", () => {
  const { d, ids } = design([{}, {}]);
  const plan: VideoPlan = { ...emptyPlan(), scenes: [{ frame: ids[0], seconds: 4, transition: "slide" }, { frame: ids[1], seconds: 5, transition: "fade" }] };
  const { scenes, total } = timeline(d, plan);
  assert.equal(scenes[0].transition, "cut", "the first scene has nothing to come from");
  assert.equal(scenes[1].start, 4);
  assert.equal(total, 9);
  assert.deepEqual(sceneAt(scenes, 1), { index: 0, local: 1, from: null, p: 1 });
  const mid = sceneAt(scenes, 4.25)!;
  assert.equal(mid.index, 1); assert.equal(mid.from, 0); assert.ok(mid.p > 0 && mid.p < 1);
  assert.equal(sceneAt(scenes, 4.6)!.from, null, "fade is over after half a second");
  assert.equal(sceneAt(scenes, 99)!.index, 1);
});

test("defaults: shapes, the logo drawn in, then the words; each layer at rest once its entrance is over", () => {
  const { d, ids, texts, logos } = design([{}]);
  const m = defaultMotion(d, ids[0]);
  assert.equal(m[logos[0]].enter, "draw");
  assert.ok(m[texts[0]].at > m[logos[0]].at);
  assert.equal(tracksOf(d, ids[0]).length, 3);
  const n = d.nodes[texts[0]];
  assert.equal(poseAt(n, m[texts[0]], 0, 9, 50).alpha, 0);
  assert.equal(poseAt(n, m[texts[0]], 3, 9, 50), REST);
  const exiting = poseAt(n, { ...m[texts[0]], exit: "rise" }, 8.9, 8.5, 50);
  assert.ok(exiting.alpha < 1 && exiting.dy < 0, "an exit rises and fades out");
});

test("type on: each line wipes in by its share of the letters; draw wipes the logo", () => {
  const { d, texts } = design([{}]);
  const n = d.nodes[texts[0]];
  const m = { enter: "type" as const, at: 0, exit: null };
  const at = (t: number) => linePoses(n, m, ["Ship the", "brand"], t, 99, 50);
  assert.deepEqual(at(0).map((p) => p.alpha), [0, 0]);
  const half = at(0.1);
  assert.ok(half[0].wipe > 0 && half[0].wipe < 1 && half[1].alpha === 0, "the first line types before the second");
  assert.ok(at(5).every((p) => p === REST));
  const draw = poseAt(d.nodes[texts[0]], { enter: "draw", at: 0, exit: null }, 0.3, 99, 50);
  assert.ok(draw.wipe < 1);
});

test("the motion frame matches the flattened layers, and is the checked frame at rest", () => {
  const { d, ids } = design([{ words: "Two lines of words for the frame here" }]);
  const flat = flattenFrame(d, K, ids[0]);
  const scene = timeline(d, undefined).scenes[0], ms = motionsOf(d, undefined, ids[0]);
  const start = sceneFrame(d, scene, ms, flat.layout, flat.owners, 0);
  assert.equal(start.layers.length, flat.layout.layers.length);
  assert.ok(!atRest(start));
  assert.ok(atRest(sceneFrame(d, scene, ms, flat.layout, flat.owners, scene.enterEnd + 0.01)), "every scene comes to rest");
  assert.equal(start.layers[0], REST, "the frame's own fill stays put");
});

test("a plan only takes a text's presets where they fit: type on for text, draw for the logo", () => {
  const { d, ids, logos } = design([{}]);
  const plan: VideoPlan = { ...emptyPlan(), motion: { [logos[0]]: { enter: "type", at: 0, exit: null } } };
  assert.equal(motionsOf(d, plan, ids[0])[logos[0]].enter, "rise");
});

test("video size: 1920 × 1080 for 16:9, 1080 square, 1080 × 1920 story", () => {
  assert.deepEqual(videoSizeFor(1600, 900), { width: 1920, height: 1080 });
  assert.deepEqual(videoSizeFor(1080, 1080), { width: 1080, height: 1080 });
  assert.deepEqual(videoSizeFor(1080, 1920), { width: 1080, height: 1920 });
  assert.deepEqual(videoSizeFor(1500, 500), { width: 1920, height: 640 });
});

test("pixel wipe cells go left to right with a scatter, and are the same every time", () => {
  const a = pixelCells(1920, 1080), b = pixelCells(1920, 1080);
  assert.deepEqual(a.at, b.at);
  assert.equal(a.rows, 14);
  const col = (c: number) => Array.from({ length: a.rows }, (_, r) => a.at[r * a.cols + c]).reduce((s, x) => s + x, 0) / a.rows;
  assert.ok(col(0) < col(a.cols - 1));
  assert.ok([...a.at].every((x) => x >= 0 && x < 1));
});

test("files: the plan is saved and read back, bad fields are dropped, and an old file opens without one", () => {
  const { d, ids, texts } = design([{}, {}]);
  const plan: VideoPlan = {
    v: 1, music: "pulse", voice: { url: "/api/compute/output?u=https%3A%2F%2Fexample.org%2Fa.wav", text: "Ship it", voice: "af_heart" },
    scenes: [{ frame: ids[1], seconds: 4, transition: "pixel" }, { frame: ids[0], seconds: null, transition: "cut" }],
    motion: { [texts[0]]: { enter: "type", at: 0.5, exit: "fade" } },
  };
  const back = parseDesign(designFile({ ...d, video: plan }))!.doc;
  assert.deepEqual(back.video, plan);
  assert.equal(parseDesign(designFile(d))!.doc.video, undefined, "a design without a video opens as before");
  const bad = cleanPlan({ v: 1, music: "loud", voice: { url: "https://elsewhere.example/a.mp3", text: "x", voice: "af_heart" }, scenes: [{ frame: texts[0], seconds: 3 }], motion: { [texts[0]]: { enter: "explode", at: 1 }, nope: { enter: "fade", at: 1 } } }, back.nodes as Record<string, Node>)!;
  assert.deepEqual(bad, { v: 1, scenes: null, motion: {}, music: "none", voice: null }, "a remote voice, a layer as a scene and unknown presets are dropped");
  assert.equal(cleanPlan({ v: 2 }, back.nodes), null, "an unknown plan version is left out");
});

test("music beds are as long as the video, never clip, and hit on scene starts", () => {
  const sr = 8000;
  for (const kind of ["pulse", "air"] as const) {
    const [l, r] = musicBed(kind, 6, [0, 3], sr);
    assert.equal(l.length, 6 * sr);
    let peak = 0, bad = 0;
    for (let i = 0; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); if (!Number.isFinite(l[i])) bad++; }
    assert.equal(bad, 0);
    assert.ok(Math.abs(peak - 0.8) < 1e-3, `${kind} peak ${peak}`);
  }
});
