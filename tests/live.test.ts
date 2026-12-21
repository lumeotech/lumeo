import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_BPM, DEMO_SECONDS, demoTrack } from "../src/lib/live/demo.ts";
import { BANDS, BASS, BEAT_GAP, FLASH, FLASH_GAP, FLOW, HIGH, HISTORY, HIT, LOUD, MID, RATE, SINCE, STRIDE, WINDOW, analyse, bandHz, calm, clipOf, createListener, frameAt, historyAt, spectrum, tempo } from "../src/lib/live/sound.ts";

const SR = 44100;
const make = (seconds: number, f: (t: number) => number) => Float32Array.from({ length: Math.round(seconds * SR) }, (_, i) => f(i / SR));
const sine = (hz: number, v = 0.5) => (t: number) => Math.sin(2 * Math.PI * hz * t) * v;
/** A drum machine: a falling sine on every beat. */
const kicks = (bpm: number, v = 0.8) => (t: number) => { const k = t % (60 / bpm); return Math.sin(2 * Math.PI * (50 * k + 3 * (1 - Math.exp(-k * 40)))) * Math.exp(-k * 12) * v; };

test("spectrum: a tone reads in its own bin, at about its own strength", () => {
  const win = Float32Array.from({ length: WINDOW }, (_, i) => Math.sin((2 * Math.PI * 64 * i) / WINDOW) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW)));
  const p = spectrum(win, new Float32Array(WINDOW / 2)), top = p.indexOf(Math.max(...p));
  assert.equal(top, 64);
  assert.ok(Math.abs(Math.sqrt(p[64]) - 1) < 0.02, String(p[64]));
});

test("bass, middle and highs each answer to their own part of the sound", () => {
  for (const [hz, want] of [[80, BASS], [800, MID], [8000, HIGH]] as const) {
    const f = frameAt(analyse(make(2, sine(hz)), SR), 1);
    for (const k of [BASS, MID, HIGH]) if (k === want) assert.ok(f[k] > 0.9, `${hz} Hz: ${f[k]}`); else assert.ok(f[k] < 0.15, `${hz} Hz leaks into ${k}: ${f[k]}`);
    const bands = [...f.slice(8)], top = bands.indexOf(Math.max(...bands));
    assert.ok(bandHz(top - 1) <= hz && bandHz(top + 2) >= hz, `${hz} Hz lights band ${top}`);
  }
  assert.equal(8 + BANDS, STRIDE);
});

test("beats: every kick of a drum machine is found once, on time, at its tempo", () => {
  for (const bpm of [90, 124, 150]) {
    const { beats, bpm: heard } = analyse(make(12, kicks(bpm)), SR), gap = 60 / bpm, want = Math.floor(12 / gap);
    assert.ok(Math.abs(beats.length - want) <= 1, `${bpm} BPM: ${beats.length} of ${want}`);
    // Around its own moment: never more than two video frames early or late.
    for (const b of beats.slice(1)) { const off = Math.abs(b - Math.round(b / gap) * gap); assert.ok(off < 0.05, `${bpm} BPM: beat at ${b} is ${off} s off`); }
    assert.ok(heard !== null && Math.abs(heard - bpm) <= 2, `${bpm} BPM heard as ${heard}`);
  }
});

test("beats: silence, hiss and a steady tone have none, and silence does not move", () => {
  let seed = 1;
  const hiss = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648) * 0.2;
  assert.deepEqual(analyse(make(4, () => 0), SR).beats, []);
  assert.ok(analyse(make(6, hiss), SR).beats.length <= 1);
  assert.ok(analyse(make(6, sine(220)), SR).beats.length <= 1);
  const still = frameAt(analyse(make(2, () => 0), SR), 1);
  for (const k of [LOUD, BASS, MID, HIGH, FLASH]) assert.equal(still[k], 0);
  // A very faint room hum is still silence.
  assert.equal(frameAt(analyse(make(2, sine(100, 0.0005)), SR), 1)[LOUD], 0);
});

test("a quiet recording moves as much as a loud one", () => {
  const loud = analyse(make(8, kicks(120, 0.8)), SR), quiet = analyse(make(8, kicks(120, 0.05)), SR);
  assert.equal(loud.beats.length, quiet.beats.length);
  assert.ok(Math.abs(Math.max(...[1, 2, 3, 4].map((t) => frameAt(loud, t + 0.03)[BASS])) - Math.max(...[1, 2, 3, 4].map((t) => frameAt(quiet, t + 0.03)[BASS]))) < 0.1);
});

test("flashes: never three in one second, however fast the drums are", () => {
  const { data, beats } = analyse(make(10, kicks(280)), SR), starts: number[] = [];
  for (let f = 1; f < data.length / STRIDE; f++) if (data[f * STRIDE + FLASH] > data[(f - 1) * STRIDE + FLASH] + 0.05) starts.push(f / RATE);
  assert.ok(starts.length > 5);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= FLASH_GAP - 1.5 / RATE, `${starts[i - 1]} then ${starts[i]}`);
  for (let i = 1; i < beats.length; i++) assert.ok(beats[i] - beats[i - 1] >= BEAT_GAP - 1e-6);
  assert.ok(1 / FLASH_GAP < 3);
});

test("the demo track: its tempo and its kicks are heard, it rests for two bars, and it loops without a click", () => {
  const [l, r] = demoTrack(SR), mono = l.map((v, i) => (v + r[i]) / 2), track = analyse(mono, SR), beat = 60 / DEMO_BPM;
  assert.ok(Math.abs(track.length - DEMO_SECONDS) < 0.01);
  assert.ok(track.bpm !== null && Math.abs(track.bpm - DEMO_BPM) <= 1, String(track.bpm));
  const kicks = Array.from({ length: 64 }, (_, i) => i).filter((i) => i < 32 || i >= 40);
  const found = kicks.filter((i) => track.beats.some((b) => Math.abs(b - i * beat) < 0.06));
  assert.ok(found.length >= kicks.length * 0.9, `${found.length} of ${kicks.length} kicks`);
  const mean = (k: number, a: number, b: number) => { let s = 0, n = 0; for (let t = a; t < b; t += 1 / RATE) { s += frameAt(track, t)[k]; n++; } return s / n; };
  assert.ok(mean(BASS, 33 * beat, 37 * beat) < mean(BASS, 41 * beat, 45 * beat) * 0.5, "the break has no bass");
  assert.ok(mean(HIGH, 41 * beat, 56 * beat) > mean(HIGH, 0, 7 * beat) * 1.5, "the drop has more highs than the opening");
  assert.ok(l.every((v) => Math.abs(v) <= 0.861));
  assert.ok(Math.abs(l[0] - l[l.length - 1]) < 0.1, "the end meets the start");
});

test("frameAt: between two frames, but a beat's clock never reads halfway back to zero", () => {
  const track = analyse(make(4, kicks(120)), SR), beat = track.beats[3], before = frameAt(track, beat - 1 / RATE);
  for (const k of [0.25, 0.75]) { const s = frameAt(track, beat - 1 / RATE + k / RATE)[SINCE]; assert.ok(s === 0 || Math.abs(s - before[SINCE]) < 1e-6, String(s)); }
  assert.deepEqual([...frameAt(track, 99)], [...frameAt(track, 4)]);
  assert.ok(frameAt(track, 3)[FLOW] > frameAt(track, 2)[FLOW]);
});

test("the microphone's listener and a song's hear the same beats", () => {
  const sound = make(6, kicks(110)), ear = createListener(SR), out = new Float32Array(STRIDE);
  let n = 0;
  for (let f = 0; f < 6 * RATE; f++) { const end = Math.round((f / RATE) * SR); if (ear.hear(Float32Array.from({ length: WINDOW }, (_, i) => sound[end - WINDOW + i] ?? 0), 1 / RATE, out)) n++; }
  assert.ok(Math.abs(n - analyse(sound, SR).beats.length) <= 1, String(n));
});

test("tempo needs a steady beat; history reads backwards; calm drops the flash; a clip stays inside its song", () => {
  assert.equal(tempo([0, 1, 2]), null);
  assert.equal(tempo([0, 0.31, 0.95, 1.2, 2.1, 2.45, 3.6, 3.85, 4.9, 5.1]), null);
  const track = analyse(make(3, (t) => (t > 2 ? sine(80)(t) : 0)), SR), h = historyAt(track, 2.5);
  assert.equal(h.length, HISTORY * 2);
  assert.ok(h[0] > 0.8 && h[60 * 2] === 0);
  const f = Float32Array.from({ length: STRIDE }, () => 1), c = calm(f);
  assert.equal(c[FLASH], 0);
  assert.ok(c[BASS] < 0.5 && c[HIT] < 0.5);
  assert.deepEqual(clipOf(100, 90, 30), { from: 70, seconds: 30 });
  assert.deepEqual(clipOf(12, 5, 30), { from: 0, seconds: 12 });
  assert.deepEqual(clipOf(100, 20, 60), { from: 20, seconds: 60 });
});
