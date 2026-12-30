import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { crc32 } from "node:zlib";
import { DECK } from "../src/lib/vinyl-deck.ts";
import { BLOCK, loudOf, byHand, grooveSvg, packTune, readTune, STEP, withDpi, cut, DISC, dressOf, readVinylLink, vinylLink, grooveAt, grooveNear, LABEL, LAST, needleAngle, POST, ARM, press, radiusAt, RIM, sampleAt, soundAt, spinAt, strobe, trackStart, TURN, wiggleAt } from "../src/lib/vinyl.ts";

const RATE = 48000, tone = (hz: number, secs: number) => Float32Array.from({ length: secs * RATE }, (_, i) => Math.sin((i / RATE) * Math.PI * 2 * hz));
const waves = [tone(60, 15.4), tone(220, 14.2), tone(441, 15), tone(97, 14.8)], side = cut(waves.map((w) => w.length));

test("vinyl: time to place on the side and back, all the way in", () => {
  assert.ok(RIM < DISC && LAST > LABEL);
  assert.equal(radiusAt(side, 0), RIM);
  assert.ok(Math.abs(radiusAt(side, side.total) - LAST) < 1e-9);
  for (let i = 0; i <= 5000; i++) {
    const n = (side.total * i) / 5000;
    assert.ok(Math.abs(sampleAt(side, radiusAt(side, n)) - n) < 1e-3, `${n}`);
    assert.ok(Math.abs(grooveNear(side, radiusAt(side, n), n / TURN) - n) < 1e-3, `${n}`);
  }
});

test("vinyl: the groove never crosses itself, not even with every neighbor swinging toward it", () => {
  for (let n = 0; n < side.total - TURN; n += 1009) {
    const gap = radiusAt(side, n) - radiusAt(side, n + TURN);
    assert.ok(gap > 2 * side.swing + 2 * side.half, `${n}: ${gap}`);
    assert.ok(Math.hypot(...grooveAt(side, waves, n)) - side.half > Math.hypot(...grooveAt(side, waves, n + TURN)) + side.half);
  }
});

test("vinyl: the wiggle is the samples, in the right track and at the right moment", () => {
  waves.forEach((w, t) => {
    const from = trackStart(side, t);
    for (const i of [0, 1, 4711, w.length - 1, w.length + 5]) {
      assert.deepEqual(soundAt(side, from + i), { track: t, at: i % w.length });
      assert.ok(Math.abs(wiggleAt(side, waves, from + i) - side.swing * w[i % w.length]) < 1e-9);
      const [x, y] = grooveAt(side, waves, from + i);
      assert.ok(Math.abs(Math.hypot(x, y) - radiusAt(side, from + i) - side.swing * w[i % w.length]) < 1e-6);
    }
  });
  assert.equal(soundAt(side, 10), null);
  assert.equal(soundAt(side, side.total + 1), null);
  // Pressing keeps the wave's shape and its place, at full swing.
  const p = press(waves[1], waves[1].map((v) => v * 0.2)), w = waves[1];
  for (let i = 0; i < 4000; i += 7) assert.ok(Math.abs(p[i] - w[i]) < 0.01, `${i}`);
});

test("vinyl: the needle stands on the arm's arc and the disc turns the played groove under it", () => {
  for (const r of [RIM, 100, LAST]) { const a = needleAngle(r); assert.ok(Math.abs(Math.hypot(POST[0] - r * Math.cos(a), POST[1] - r * Math.sin(a)) - ARM) < 1e-9); }
  const n = trackStart(side, 2) + 12345, [x, y] = grooveAt(side, waves, n), s = spinAt(side, n), a = Math.atan2(y, x) + s, b = needleAngle(radiusAt(side, n));
  assert.ok(Math.abs(Math.sin(a - b)) < 1e-6 && Math.cos(a - b) > 0);
});

test("vinyl: the strobe stops on a crest", () => {
  const from = trackStart(side, 0);
  for (const n of [9000, 20011, 33333]) { const at = strobe(side, waves, from + n); assert.ok(Math.abs(at - from - n) <= 421); assert.ok(wiggleAt(side, waves, at) > side.swing * 0.98); }
});

test("vinyl: a link keeps the record, and the sleeve stands off from its logo", () => {
  const tune = { seed: 7, traits: { key: 5, minor: true, bright: 0.61, instrument: "mono" as const, outline: Array.from({ length: 16 }, (_, i) => i / 15), order: -0.25, id: 4294967295 } }, c = { style: "splatter" as const, title: "Side one & more", tracks: ["A", "", "Été = 3 + #1", ""], tune: readTune(packTune(tune)) }, url = new URL(vinylLink("https://x.y", { packed: "abc" }, c));
  assert.deepEqual(readVinylLink(url.search, url.hash), { ...c, kit: null, packed: "abc" });
  assert.deepEqual(readVinylLink("?vinyl=gold&kit=a", ""), { style: "solid", title: "", tracks: ["", "", "", ""], tune: null, kit: "a", packed: null });
  assert.ok(c.tune && c.tune.traits.id === 4294967295 && c.tune.seed === 7 && c.tune.traits.outline!.every((v, i) => Math.abs(v - i / 15) < 1e-3));
  // Packed twice it stays the same, so the maker and the one who opens the link hear one sound.
  assert.equal(packTune(c.tune), packTune(readTune(packTune(c.tune))!));
  for (const bad of ["", "x", "12.1.100.0.0.0.a.1", "5.1.100.0.zz.0.a.1", "5.1.2000.0.0.0.a.1", "5.1.100.0.0.0.zzzzzzz.1", "5.1.100.0.0.0.a.0"]) assert.equal(readTune(bad), null, bad);
  for (const [colors, logo] of [[["#0B0A0A", "#FF6B35", "#F4F1EA"], ["#FF6B35", "#E0348C"]], [["#FFFFFF"], ["#FFFFFF"]], [["#111111", "#111111"], ["#111111"]]]) {
    const d = dressOf(colors, logo);
    assert.ok(logo.every((l) => contrast(l, d.ground) >= 2), JSON.stringify(d));
    assert.ok(contrast(d.ink, d.ground) >= 4.5);
    assert.notEqual(d.vinyl[0], d.vinyl[1]);
  }
});

/** The deck's own code, run without a browser: what comes out, sample by sample. */
type Deck = { port: { onmessage: (e: { data: object }) => void; postMessage: () => void }; pos: number; process: (i: null, o: Float32Array[][]) => boolean };
function deck(sounds: Float32Array[]) {
  let make: new (o: object) => Deck;
  class Base { port = { onmessage: () => {}, postMessage: () => {} }; }
  new Function("registerProcessor", "AudioWorkletProcessor", DECK)((_: string, c: new (o: object) => Deck) => { make = c; }, Base);
  const d = new make!({ processorOptions: { segs: side.segs, loops: side.loops, total: side.total } }), send = (data: object) => d.port.onmessage({ data });
  sounds.forEach((w, track) => send({ put: { track, sound: [w, w] } }));
  const run = (blocks: number, each?: (i: number) => void) => { const all = new Float32Array(blocks * 128); for (let i = 0; i < blocks; i++) { each?.(i); const o = [new Float32Array(128), new Float32Array(128)]; d.process(null, [o]); all.set(o[0], i * 128); } return all; };
  return { d, send, run };
}
const hz = (x: Float32Array) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 !== x[i] < 0) n++; return (n / 2 / x.length) * RATE; };

test("vinyl: the deck plays the groove as it is, and is silent until the needle is down", () => {
  const { d, send, run } = deck(waves), from = trackStart(side, 1);
  assert.ok(run(20).every((v) => v === 0));
  send({ pos: from + 1000, rate: 1 });
  assert.ok(run(200).every((v) => v === 0));
  send({ down: true });
  run(200);
  const at = d.pos, out = run(100);
  for (let i = 0; i < out.length; i += 11) { const n = at + i + 1 - from; assert.ok(Math.abs(out[i] - Math.sin((n / RATE) * Math.PI * 2 * 220)) < 0.01, `${i}`); }
});

test("vinyl: a hand on the disc plays it back and on, at the hand's speed", () => {
  // A sound that rises all the way: played back it falls.
  const up = Float32Array.from({ length: 10 * RATE }, (_, i) => { const t = i / RATE; return Math.sin(Math.PI * 2 * (200 * t + 60 * t * t)); }), { d, send, run } = deck([up]), s = trackStart(side, 0);
  const pitch = (n: number) => 200 + (120 * (n - s)) / RATE;
  send({ pos: s + 4 * RATE, rate: 1, down: true }); run(100);
  for (const speed of [2, -1, -2.5, 0.5]) {
    let want = d.pos;
    send({ held: true, want });
    const push = () => { want += speed * 128; send({ want }); };
    run(60, push);
    const a = d.pos, out = run(80, push), b = d.pos;
    assert.ok(Math.abs((b - a) / (80 * 128) - speed) < 0.03, `${speed}: ${(b - a) / 10240}`);
    assert.ok(Math.abs(hz(out) / (pitch((a + b) / 2) * Math.abs(speed)) - 1) < 0.05, `${speed}: ${hz(out)}`);
  }
  // A hand that rests holds the disc still, and still is silent.
  run(400); const at = d.pos;
  assert.ok(run(100).every((v) => Math.abs(v) < 1e-3)); assert.ok(Math.abs(d.pos - at) < 1);
  send({ held: false, rate: 1 }); run(300); const go = d.pos; run(100); assert.ok(Math.abs((d.pos - go) / 12800 - 1) < 0.01);
});

test("vinyl: turning the disc by hand moves the groove under the needle by the same turn", () => {
  assert.ok(Math.abs(byHand(-Math.PI * 2) - TURN) < 1e-9);
  const n = trackStart(side, 1) + 5000, a = 0.02, moved = spinAt(side, n + byHand(a)) - spinAt(side, n);
  assert.ok(Math.abs(moved - a) < 1e-4);
});

test("vinyl: the drawn groove is the side at true size, wiggle and all", () => {
  const svg = grooveSvg(side, waves, "A & <b>"), paths = [...svg.matchAll(/<path d="M(-?\d+) (-?\d+)l([^"]+)"/g)];
  assert.ok(svg.includes("A &#38; &#60;b&#62;") && svg.includes('width="305mm"'));
  assert.equal(paths.length, side.segs.length);
  paths.forEach((p, k) => {
    const g = side.segs[k], d = p[3].match(/-?\d+/g)!.map(Number);
    let x = +p[1], y = +p[2];
    for (let i = 0; i < d.length / 2 - 1; i++) {
      x += d[i * 2]; y += d[i * 2 + 1];
      if (i % 97) continue;
      const n = g.from + (i + 1) * STEP, [gx, gy] = grooveAt(side, waves, n);
      // The 441 Hz tone loses a little height to the averaging; every point still lies in the groove.
      assert.ok(Math.hypot(x / 100 - gx, y / 100 + gy) < side.half, `${k} ${i}`);
    }
  });
});

test("vinyl: a picture carries its size in inches", () => {
  const png = new Uint8Array(60).map((_, i) => i), out = withDpi(png, 300), v = new DataView(out.buffer);
  assert.deepEqual([...out.subarray(0, 33), ...out.subarray(54)], [...png]);
  assert.equal(v.getUint32(41), 11811);
  assert.equal(v.getUint32(50), crc32(out.subarray(37, 50)));
});

test("vinyl: the loudness steps cover the whole wave, and a silent stretch reads as silent", () => {
  const w = new Float32Array(BLOCK * 3 + 10).fill(0.5, BLOCK, BLOCK * 2), loud = loudOf(w);
  assert.equal(loud.length, 4);
  assert.deepEqual([...loud], [0, 0.5, 0, 0]);
});
