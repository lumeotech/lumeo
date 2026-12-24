import assert from "node:assert/strict";
import { test } from "node:test";
import type { Loop, Pt } from "../src/lib/neon.ts";
import { LEVEL, makeSound, MOTIONS, outlines, RATE, reach, readScopeLink, readWav, route, scopeLink, trip, tripSamples, wav16, type Sound } from "../src/lib/scope.ts";

const N = 256;
const maskOf = (fill: (x: number, y: number) => boolean) => Uint8Array.from({ length: N * N }, (_, i) => (fill(i % N, (i / N) | 0) ? 1 : 0));
/** A sharp L, a ring (so one hole) and a dot: corners, curves and three jumps. */
const MARK = maskOf((x, y) => (x > 30 && x < 60 && y > 30 && y < 210) || (x > 30 && x < 120 && y > 180 && y < 210) || (Math.hypot(x - 175, y - 90) < 55 && Math.hypot(x - 175, y - 90) > 30) || Math.hypot(x - 180, y - 195) < 18);

const toLine = (p: Pt, a: Pt, b: Pt) => { const dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + dx * u - p.x, a.y + dy * u - p.y); };
const toLoops = (p: Pt, loops: Loop[]) => Math.min(...loops.flatMap((l) => l.map((a, i) => toLine(p, a, l[(i + 1) % l.length]))));
const back = (s: Sound) => { const r = readWav(wav16(s).buffer); assert.ok(typeof r !== "string", String(r)); return r; };

test("scope: a saved WAV reads back as the logo's outline", () => {
  const { loops } = outlines(MARK, N, N), routed = route(loops).loops;
  assert.equal(loops.length, 4);
  for (const hz of [50, 75, 100]) {
    const n = tripSamples(hz), read = back(makeSound(routed, hz, "still", 1)), pts = Array.from({ length: n }, (_, i) => ({ x: read.left[i], y: read.right[i] }));
    // The sound is centred on its own average and scaled: undo that with the trip's own numbers, taken from the boxes.
    const box = (p: Pt[]) => ({ x: Math.min(...p.map((q) => q.x)), y: Math.min(...p.map((q) => q.y)), w: Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)) }), a = box(loops.flat()), b = box(pts), k = a.w / b.w;
    const drawn = pts.map((p) => ({ x: (p.x - b.x) * k + a.x, y: (p.y - b.y) * k + a.y }));
    // Every point of the outline has the beam pass by it, within 2% of the logo's reach (3% at the highest pitch, with half the samples).
    const close = hz === 100 ? 0.03 : 0.02, path: Loop[] = [drawn], worst = Math.max(...loops.flat().map((p) => toLoops(p, path)));
    assert.ok(worst < close, `${hz} Hz: outline point ${worst.toFixed(4)} away from the beam`);
    // And the beam is only off the outline while it jumps: a handful of samples per jump.
    const off = drawn.filter((p) => toLoops(p, loops) > close).length;
    assert.ok(off <= loops.length * 5, `${hz} Hz: ${off} samples off the outline`);
  }
});

test("scope: every sound stays in range, is centred, and its end meets its start", () => {
  const routed = route(outlines(MARK, N, N).loops).loops;
  for (const motion of MOTIONS) {
    const s = makeSound(routed, 60, motion);
    assert.ok(Math.abs(s.left.length / RATE - 8) < 0.02);
    assert.ok(reach(s) <= LEVEL + 1e-6);
    const step = (i: number, j: number) => Math.hypot(s.left[i] - s.left[j], s.right[i] - s.right[j]), n = tripSamples(60);
    // The step over the loop point is like the same step one trip later.
    assert.ok(Math.abs(step(s.left.length - 1, 0) - step(n - 1, n)) < 0.01, motion);
    assert.ok(Math.abs(s.left.reduce((a, b) => a + b, 0) / s.left.length) < 1e-3);
  }
  const turned = makeSound(routed, 60, "rotate"), still = makeSound(routed, 60, "still"), half = turned.left.length / 2;
  const at = Math.floor(half / tripSamples(60)) * tripSamples(60);
  assert.ok(Math.abs(turned.left[at] + still.left[0]) < 0.02, "half way round it is upside down");
});

test("scope: jumps are short, and the filter keeps them from ringing past the logo", () => {
  const { loops } = outlines(MARK, N, N), r = route(loops);
  const naive = loops.reduce((s, l, i) => s + Math.hypot(l[0].x - loops[(i + 1) % loops.length][0].x, l[0].y - loops[(i + 1) % loops.length][0].y), 0);
  assert.ok(r.jump < naive);
  const one = trip(r.loops, 640), slow = one.map((p, i) => Math.hypot(p.x - one[(i + 1) % 640].x, p.y - one[(i + 1) % 640].y)).sort((a, b) => a - b);
  assert.equal(one.length, 640);
  assert.ok(slow[Math.floor(640 * 0.95)] < slow[320] * 1.5, "nearly every step is the same length, so the line is evenly bright");
});

test("scope: specks are left out and an empty mask makes no sound", () => {
  const speck = MARK.slice(); speck[5 * N + 5] = 1;
  const o = outlines(speck, N, N);
  assert.equal(o.loops.length, 4); assert.equal(o.dropped, 1);
  const none = outlines(new Uint8Array(N * N), N, N);
  assert.equal(none.loops.length, 0);
  assert.equal(makeSound(route(none.loops).loops, 75, "still").left.length, 0);
});

test("scope: many small pieces still fit one trip", () => {
  const grid = maskOf((x, y) => x % 40 > 12 && x % 40 < 30 && y % 40 > 12 && y % 40 < 30), { loops, dropped } = outlines(grid, N, N);
  assert.ok(loops.length <= 40 && loops.length + dropped === 49);
  assert.equal(trip(route(loops).loops, tripSamples(100)).length, 480);
});

test("scope: the WAV reader takes other formats and says why it refuses", () => {
  const s: Sound = { left: Float32Array.from([0, 0.5, -0.5]), right: Float32Array.from([1, 0, -1]), rate: 44100 };
  const make = (kind: number, bits: number, channels = 2, extra = "") => {
    const b = bits / 8, n = 3, skip = extra ? 8 + 6 : 0, v = new DataView(new ArrayBuffer(44 + skip + n * b * channels)), t = (at: number, x: string) => [...x].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    t(0, "RIFF"); t(8, "WAVE"); let at = 12;
    if (extra) { t(at, extra); v.setUint32(at + 4, 5, true); at += 14; }
    t(at, "fmt "); v.setUint32(at + 4, 16, true); v.setUint16(at + 8, kind, true); v.setUint16(at + 10, channels, true); v.setUint32(at + 12, 44100, true); v.setUint16(at + 20, b * channels, true); v.setUint16(at + 22, bits, true);
    t(at + 24, "data"); v.setUint32(at + 28, n * b * channels, true);
    for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) {
      const x = c ? s.right[i] : s.left[i], p = at + 32 + (i * channels + c) * b;
      if (kind === 3) v.setFloat32(p, x, true); else if (bits === 8) v.setUint8(p, Math.round(x * 127) + 128); else if (bits === 24) { const q = Math.round(x * 8388607); v.setUint16(p, q & 65535, true); v.setInt8(p + 2, q >> 16); } else v.setInt32(p, Math.round(x * 2147483647), true);
    }
    return v.buffer;
  };
  for (const [kind, bits] of [[1, 8], [1, 24], [1, 32], [3, 32]]) {
    const r = readWav(make(kind, bits, 2, "LIST"));
    assert.ok(typeof r !== "string", `${kind}/${bits}: ${r}`);
    assert.equal(r.rate, 44100);
    s.left.forEach((x, i) => { assert.ok(Math.abs(r.left[i] - x) < 0.01); assert.ok(Math.abs(r.right[i] - s.right[i]) < 0.01); });
  }
  assert.match(String(readWav(make(1, 24, 1))), /mono/);
  assert.match(String(readWav(make(2, 8))), /cannot be read/);
  assert.match(String(readWav(new ArrayBuffer(3))), /not a WAV/);
  assert.match(String(readWav(wav16(s).buffer.slice(0, 30))), /not complete/);
});

test("scope: broken WAV files never throw", () => {
  const good = wav16(makeSound(route(outlines(MARK, N, N).loops).loops, 100, "still", 0.05));
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let k = 0; k < 1500; k++) {
    const b = good.slice(0, k % 3 ? good.length : rnd(good.length));
    for (let j = 0; j < 4; j++) if (b.length) b[rnd(Math.min(b.length, 60))] = rnd(256);
    const r = readWav(b.buffer);
    if (typeof r !== "string") { assert.equal(r.left.length, r.right.length); assert.ok(r.left.every((x) => x >= -1 && x <= 1)); }
  }
});

test("scope: the link carries the kit and the settings, and falls back on nonsense", () => {
  const url = new URL(scopeLink("https://lumeo.technology", { hz: 66, motion: "rotate", beam: "kit" }, { id: "neon" }));
  assert.deepEqual(readScopeLink(url.search, url.hash), { hz: 66, motion: "rotate", beam: "kit", kit: "neon", packed: null });
  const own = new URL(scopeLink("https://lumeo.technology", { hz: 50, motion: "still", beam: "green" }, { packed: "1.ab.cd" }));
  assert.equal(readScopeLink(own.search, own.hash).packed, "1.ab.cd");
  assert.deepEqual(readScopeLink("?hz=9000&motion=x&beam=y", ""), { hz: 75, motion: "still", beam: "green", kit: null, packed: null });
});
