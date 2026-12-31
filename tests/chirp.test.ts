import assert from "node:assert/strict";
import { test } from "node:test";
import { BYTES_MAX, cleanName, decodeLogo, Ear, encodeLogo, frame, NAME_MAX, NOTES, protect, readPart, repair, secondsOf, sing, SYM, wav, type Heard } from "../src/lib/chirp.ts";
import { CURVE, SMOOTH, tinyLength, type Shape, type TinyLogo } from "../src/lib/tiny.ts";

const RATE = 48000;
/** Numbers that look random and are the same every run. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const p = (x: number, y: number, r = 0) => ({ x, y, r });
/** A bar, a half ring and a foot in three colors: 39 bytes, four seconds. */
const mark: TinyLogo = { w: 56, h: 72, layers: [
  { color: "#FF4A2B", shapes: [[p(0, 0), p(22, 0), p(22, 72), p(0, 72)]] },
  { color: "#2E46FF", shapes: [[p(26, 0, CURVE), p(50, 24, CURVE | SMOOTH), p(26, 48)], [p(26, 14, CURVE), p(36, 24, CURVE | SMOOTH), p(26, 34)]] },
  { color: "#FFB400", shapes: [[p(26, 52), p(44, 52), p(56, 72), p(26, 72)]] },
] };
const bytes = encodeLogo(mark, "Ruvo");
/** A longer message: two colors of rough stars. */
const star = (rnd: () => number): Shape => Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 2 * Math.PI, r = 30 + rnd() * 60; return p(Math.round(96 + Math.cos(a) * r), Math.round(96 + Math.sin(a) * r), Math.floor(rnd() * 4)); });
const long = (() => { const rnd = dice(4); return encodeLogo({ w: 192, h: 192, layers: ["#0A7D55", "#F2C14E"].map((color) => ({ color, shapes: [star(rnd), star(rnd)] })) }, "Nordlo"); })();

type Sound = Float32Array<ArrayBuffer>;
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function pass(x: Sound, hz: number, high: boolean, rate = RATE): Sound {
  const w = (2 * Math.PI * hz) / rate, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, q = (high ? 1 + c : 1 - c) / 2, out = new Float32Array(x.length);
  for (let i = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0; i < x.length; i++) { const y = (q * x[i] + (high ? -2 : 2) * q * x1 + q * x2 + 2 * c * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] = y; }
  return out;
}
const power = (x: Sound) => x.reduce((s, v) => s + v * v, 0) / x.length;
/** Only what lies in the band of the notes, which is where a level is measured. */
const inBand = (x: Sound) => pass(pass(x, 800, true), 7500, false);
/** White noise `db` decibels under the notes (above them when negative), measured in their own band. */
function noisy(x: Sound, notes: Sound, db: number, rnd: () => number): Sound {
  const n = Float32Array.from(x, () => gauss(rnd)), k = Math.sqrt(power(inBand(notes)) / power(inBand(n)) / 10 ** (db / 10));
  return x.map((v, i) => v + n[i] * k);
}
/** A room that rings for `rt` seconds; its echoes together are `drr` decibels weaker than the direct sound. */
function room(x: Sound, rt: number, drr: number, rnd: () => number): Sound {
  const taps: [number, number][] = [], out = new Float32Array(x.length + Math.round(rt * RATE)); let e = 0;
  for (let i = 190; i < rt * RATE * 0.7; i += 1 + Math.floor(rnd() * 120)) { const g = gauss(rnd) * Math.exp((-6.9 * i) / RATE / rt); taps.push([i, g]); e += g * g; }
  out.set(x);
  for (const [i, g] of taps) { const k = g * Math.sqrt(10 ** (-drr / 10) / e); for (let j = 0; j < x.length; j++) out[i + j] += x[j] * k; }
  return out;
}
/** Played by a device whose clock runs `k` times as fast. */
const warp = (x: Sound, k: number): Sound => Float32Array.from({ length: Math.floor(x.length / k) }, (_, i) => { const at = i * k, a = Math.floor(at), f = at - a, [y0, y1, y2, y3] = [a - 1, a, a + 1, a + 2].map((j) => x[j] ?? 0); return y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0))); });
const within = (x: Sound, lead: number, after = 0.4): Sound => { const out = new Float32Array(Math.round((lead + after) * RATE) + x.length); out.set(x, Math.round(lead * RATE)); return out; };
function hear(x: Sound, rate = RATE, seen?: (h: Heard) => void): Heard { const ear = new Ear(rate); for (let i = 0; i < x.length; i += 2048) { const h = ear.push(x.subarray(i, i + 2048)); seen?.(h); if (h.state === "done") return h; } return ear.now; }
const same = (h: Heard, want = bytes) => h.state === "done" && !!h.part && Buffer.compare(encodeLogo(h.part.logo, h.part.name), want) === 0;
/** In how many of `n` tries the exact logo came out. */
const tries = (n: number, make: (rnd: () => number) => Sound, want = bytes) => { let ok = 0; for (let i = 0; i < n; i++) if (same(hear(make(dice(i + 1))), want)) ok++; return ok; };
const clear = sing(bytes, RATE);

test("a logo becomes a few bytes and comes back exactly, about as small as /tiny's text", () => {
  const back = decodeLogo(bytes)!;
  assert.equal(back.name, "Ruvo"); assert.deepEqual(encodeLogo(back.logo, back.name), bytes); assert.equal(bytes.length, 39);
  assert.ok(encodeLogo(mark).length <= Math.ceil(((tinyLength(mark) - 11) * Math.log2(62)) / 8) + 3);
});
test("the first bytes already say the first lines, and never something that later turns out wrong", () => {
  const whole = decodeLogo(bytes)!; let last = 0;
  for (let n = 0; n <= bytes.length; n++) {
    const part = readPart(bytes.subarray(0, n));
    assert.ok(part.points >= last); last = part.points;
    part.logo.layers.forEach((l, i) => { assert.equal(l.color, whole.logo.layers[i].color); l.shapes.forEach((s, j) => assert.deepEqual(s, whole.logo.layers[i].shapes[j].slice(0, s.length))); });
  }
  assert.ok(readPart(bytes.subarray(0, 20)).points >= 5 && last === 14);
});
test("check bytes repair six wrong bytes in a block, or twelve when it is known which", () => {
  const rnd = dice(3);
  for (let t = 0; t < 400; t++) {
    const data = Uint8Array.from({ length: 24 }, () => rnd() * 256), word = protect(data, 12), known = Math.floor(rnd() * 13), wrong = known + Math.floor((12 - known) / 2), at = Array.from({ length: 36 }, (_, i) => i).sort(() => rnd() - 0.5).slice(0, wrong);
    for (const i of at) word[i] ^= 1 + Math.floor(rnd() * 255);
    assert.ok(repair(word, 12, at.slice(0, known)) >= 0); assert.deepEqual(word.slice(0, 24), data);
  }
});
test("four seconds for a typical logo, 160 bits a second on the air", () => {
  assert.ok(Math.abs(secondsOf(frame(bytes).length) - 3.99) < 0.01); assert.equal(8 / SYM, 160);
  assert.ok(clear.every((v) => Math.abs(v) < 0.99)); assert.ok(NOTES[0] >= 880 && NOTES[15] < 7100);
});
test("heard clean, at 48, 44.1 and 16 kHz, loud and gentle, and drawn while it plays", () => {
  for (const rate of [48000, 44100, 16000]) for (const tone of ["clear", "gentle"] as const) assert.ok(same(hear(sing(bytes, rate, tone), rate)), `${rate} ${tone}`);
  const grew: number[] = []; hear(clear, RATE, (h) => grew.push(h.part?.points ?? 0));
  assert.ok(new Set(grew).size > 8, "the logo grows in steps");
});
test("noise three decibels louder than the notes, and one that is far too loud", () => {
  assert.equal(tries(8, (r) => noisy(within(clear, 0.3 + r()), clear, -3, r)), 8);
  assert.ok(tries(6, (r) => noisy(within(clear, 0.3 + r()), clear, -13, r)) === 0);
});
test("a room that rings for half a second", () => assert.ok(tries(6, (r) => within(room(clear, 0.5, 3, r), r())) >= 5));
test("a phone's speaker, a clock off by 0.02 and by 0.1 percent, and another sample rate at the other end", () => {
  assert.ok(same(hear(pass(pass(within(clear, 0.2), 700, true), 6000, false))));
  const song = sing(long, RATE);
  for (const k of [1.0002, 0.9998, 1.001]) assert.ok(same(hear(warp(within(song, 0.2), k)), long), `${k}`);
  assert.ok(same(hear(warp(within(clear, 0.2), 48000 / 44100), 44100)));
});
test("whoever starts to listen in the middle gets it from the next playing", () => {
  const twice = new Float32Array(clear.length * 2 + 24000); twice.set(clear); twice.set(clear, clear.length + 24000);
  for (const from of [0.05, 0.4, 2, 3.5]) assert.ok(same(hear(twice.slice(Math.round(from * RATE)))), `${from} s late`);
});
test("a hole that one playing cannot close is closed by the next", () => {
  // Two seconds of a passing truck, in another place each time.
  const spoil = (x: Sound, from: number, r: () => number) => x.map((v, i) => (i > from * RATE && i < (from + 1.1) * RATE ? v * 0.05 + gauss(r) * 0.4 : v)), r = dice(9), a = spoil(clear, 0.9, r), b = spoil(clear, 2.7, r);
  assert.equal(hear(within(a, 0.2)).state, "missed"); assert.equal(hear(within(b, 0.2)).state, "missed");
  const both = new Float32Array(a.length + b.length + 20000); both.set(a); both.set(b, a.length + 20000);
  assert.ok(same(hear(within(both, 0.2))));
});
test("nothing comes out of noise, and nothing but plain letters and numbers out of a stranger's bytes", () => {
  const r = dice(21); assert.equal(hear(Float32Array.from({ length: RATE * 8 }, () => gauss(r) * 0.3)).state, "listening");
  assert.equal(cleanName("<b>\u202eevil\u0000\n  name</b>".padEnd(80, "x")).length <= NAME_MAX, true); assert.ok(!/[\u202e\u0000\n]/.test(cleanName("a\u202e\u0000\nb")));
  const rnd = dice(8); let shapes = 0;
  for (let t = 0; t < 3000; t++) { const got = decodeLogo(Uint8Array.from({ length: 1 + Math.floor(rnd() * BYTES_MAX) }, () => rnd() * 256)); if (!got) continue; shapes++; assert.ok(got.logo.layers.length <= 4 && got.logo.layers.every((l) => /^#[0-9A-F]{6}$/.test(l.color) && l.shapes.length <= 64 && l.shapes.every((s) => s.length <= 130 && s.every((q) => q.x >= 0 && q.y >= 0 && q.x <= got.logo.w && q.y <= got.logo.h)))); }
  assert.ok(shapes < 3000);
  assert.throws(() => frame(new Uint8Array(BYTES_MAX + 1)));
});
test("the WAV holds the same sound", () => {
  const file = wav(clear, RATE), v = new DataView(file.buffer);
  assert.equal(file.length, 44 + clear.length * 2); assert.equal(v.getUint32(24, true), RATE);
  assert.ok(same(hear(Float32Array.from({ length: clear.length }, (_, i) => v.getInt16(44 + i * 2, true) / 32768))));
});
