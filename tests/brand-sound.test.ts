import assert from "node:assert/strict";
import { test } from "node:test";
import { compose, explain, isTaken, KEYS, MOODS, moodOf, outlineOf, readTraits, scaleOf, SOUND_KINDS, type Traits } from "../src/lib/brand-sound.ts";
import { CEILING, LOUD, loudness, peakOf, perform, render, SR, TICK_PEAK, wav } from "../src/lib/brand-sound-render.ts";
import { kitChoices } from "../src/lib/design/kits.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const ARCH = Array.from({ length: 16 }, (_, i) => Math.sin(((i + 0.5) / 16) * Math.PI));
const kits = kitChoices(null).map((c) => c.kit), traits = (over: Partial<Traits> = {}): Traits => ({ ...readTraits(SAMPLE_KIT, { outline: ARCH, order: 0.3 }), ...over });
/** A shape drawn as text: # is inside. */
const mask = (rows: string[]) => { const n = rows.length; return [Uint8Array.from(rows.join("").split("").map((c) => (c === "#" ? 1 : 0))), n] as const; };

test("the same kit, mood and seed give the same notes, and a new seed gives others", () => {
  for (const mood of MOODS) for (const kind of SOUND_KINDS) assert.deepEqual(compose(traits(), mood, kind, 3), compose(traits(), mood, kind, 3));
  const takes = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(compose(traits(), moodOf("bright"), "logo", i + 1).notes)));
  assert.equal(takes.size, 12);
  assert.deepEqual(render(compose(traits(), moodOf("playful"), "tick", 2)), render(compose(traits(), moodOf("playful"), "tick", 2)));
});

test("every note of every take is in the kit's key, in range, and ends at home", () => {
  for (const kit of kits) for (const outline of [ARCH, ARCH.map((v) => 1 - v), null]) for (const order of [-0.8, 0.9]) {
    const t = readTraits(kit, { outline, order }), scale = scaleOf(t), triad = [0, t.minor ? 3 : 4, 7].map((s) => (s + t.key) % 12);
    for (const mood of MOODS) for (let seed = 1; seed <= 6; seed++) for (const kind of SOUND_KINDS) {
      const s = compose(t, mood, kind, seed);
      for (const n of s.notes) {
        assert.ok(n.at >= 0 && n.at < s.seconds && n.dur > 0 && n.v > 0 && n.v <= 1, `${mood.id} ${kind} ${seed}: ${JSON.stringify(n)}`);
        if (["lead", "soft", "pad", "bass", "shine", "boom"].includes(n.voice)) for (const m of n.midi) { assert.ok(scale.includes(m % 12), `${KEYS[m % 12]} in ${KEYS[t.key]}`); assert.ok(m >= 28 && m <= 110, String(m)); }
      }
      assert.ok(s.melody.length >= 3 && s.melody.length <= 5);
      assert.ok(triad.includes(s.melody.at(-1)! % 12));
      assert.ok(!isTaken(s.melody));
      assert.ok(s.hits.length && s.hits.every((h) => h.x > 0 && h.x < 1) && s.hits.some((h) => h.land));
    }
  }
});

test("the lengths are the three on the page", () => {
  for (const mood of MOODS) for (let seed = 1; seed <= 8; seed++) {
    const of = (k: "logo" | "tick" | "loop") => compose(traits(), mood, k, seed).seconds;
    assert.equal(of("logo"), 3);
    assert.ok(of("tick") < 1);
    const loop = of("loop");
    assert.ok(loop > 14 && loop < 16, `${mood.id} ${loop}`);
    // Whole frames at 30 a second and whole samples, so picture and sound close together.
    assert.ok(Math.abs(loop * 30 - Math.round(loop * 30)) < 1e-9 && Math.abs(loop * SR - Math.round(loop * SR)) < 1e-6);
  }
});

test("the rules: hue is the key, the ground is major or minor, the font is the instrument, the outline is the way up", () => {
  const of = (accent: string, ground: string, text: string) => readTraits({ ...SAMPLE_KIT, colors: [{ role: "ground", value: ground }, { role: "accent", value: accent }, { role: "text", value: text }] }, { outline: ARCH, order: 0 });
  assert.equal(KEYS[of("#FF0000", "#000000", "#FFFFFF").key], "C");
  assert.equal(KEYS[of("#00FF00", "#000000", "#FFFFFF").key], "E");
  assert.equal(of("#00FF00", "#FFFFFF", "#000000").minor, false);
  assert.equal(of("#00FF00", "#000000", "#FFFFFF").minor, true);
  assert.equal(readTraits({ ...SAMPLE_KIT, type: { display: "mono", text: "text" } }, { outline: null, order: 0 }).instrument, "mono");
  // A logo that climbs starts lower than it peaks, in every take.
  const climb = Array.from({ length: 16 }, (_, i) => i / 15);
  for (let seed = 1; seed <= 20; seed++) { const m = compose(traits({ outline: climb }), moodOf("calm"), "logo", seed).melody; assert.ok(m[0] < Math.max(...m.slice(1)), m.join()); }
  assert.match(explain(traits({ outline: climb }), SAMPLE_KIT)[2].says, /climbs/);
  assert.match(explain(traits(), SAMPLE_KIT)[2].says, /rises, then falls/);
  assert.match(explain(traits({ outline: null }), SAMPLE_KIT)[2].says, /level/);
});

test("the outline is the top edge from left to right", () => {
  const stairs = outlineOf(...mask(["...#", "..##", ".###", "####"]))!;
  assert.equal(stairs.length, 16);
  assert.ok(stairs[0] === 0 && stairs[15] === 1 && stairs.every((v, i) => !i || v >= stairs[i - 1]));
  assert.equal(outlineOf(...mask(["####", "####", "####", "####"])), null);
  assert.equal(outlineOf(...mask(["....", "....", "....", "...."])), null);
});

test("a melody of a known brand is never used", () => {
  assert.ok(isTaken([61, 66, 61, 68]) && isTaken([67, 76, 72]) && !isTaken([60, 64, 67]));
});

for (const instrument of ["display", "text", "mono"] as const) test(`finished sounds on ${instrument}: at their loudness, never clipped, no dead air, a clean end`, () => {
  for (const mood of [moodOf("calm"), moodOf("bold")]) for (const kind of ["logo", "tick"] as const) {
    const s = compose(traits({ instrument }), mood, kind, 1), a = render(s), [l, r] = a;
    assert.equal(l.length, Math.round(s.seconds * SR));
    assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite));
    assert.ok(peakOf(a) <= (kind === "tick" ? TICK_PEAK : CEILING) + 1e-4, `${peakOf(a)}`);
    if (kind === "logo") assert.ok(Math.abs(loudness(a) - LOUD.logo) < 1, `${loudness(a)}`);
    // It starts at once and ends in silence.
    const loud = (from: number, to: number) => Math.max(...l.slice(from * SR, to * SR).map(Math.abs));
    assert.ok(loud(0, 0.25) > 0.05);
    assert.ok(loud(s.seconds - 0.004, s.seconds) < 1e-3 && Math.abs(l[0]) < 1e-3);
  }
});

test("the loop closes: its last sample leads into its first", () => {
  const s = compose(traits(), moodOf("bright"), "loop", 1), a = render(s);
  assert.ok(peakOf(a) <= CEILING + 1e-4);
  assert.ok(Math.abs(loudness(a) - LOUD.loop) < 1, `${loudness(a)}`);
  for (const c of a) {
    const near = Array.from({ length: 400 }, (_, i) => Math.abs(c[c.length - 401 + i] - c[c.length - 400 + i])), seam = Math.abs(c[0] - c[c.length - 1]);
    assert.ok(seam <= Math.max(...near) * 1.5 + 1e-4, `seam ${seam} against ${Math.max(...near)}`);
    // No hole at the seam: the room is still full when it starts again.
    const rms = (from: number) => Math.sqrt(c.slice(from, from + 2400).reduce((x, y) => x + y * y, 0) / 2400);
    assert.ok(rms(0) > 0.01 && rms(c.length - 2400) > 0.01);
  }
});

test("a WAV is 24 bits, two channels, 48 kHz", async () => {
  const v = new DataView(await wav([Float32Array.of(0, 1, -1), Float32Array.of(0.5, 0, 0)]).arrayBuffer());
  assert.equal(v.byteLength, 44 + 18);
  assert.deepEqual([v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true)], [2, 48000, 24, 18]);
  const at = (i: number) => (v.getInt8(44 + i * 3 + 2) << 16) | v.getUint16(44 + i * 3, true);
  assert.deepEqual([at(0), at(1), at(2), at(4)], [0, 4194304, 8388607, -8388607]);
});

test("every instrument is in tune, and its two sides do not cancel on one speaker", () => {
  for (const instrument of ["display", "text", "mono"] as const) for (const midi of [55, 67, 79, 91]) {
    const score = { ...compose(traits({ instrument }), moodOf("calm"), "logo", 1), notes: [{ voice: "lead" as const, at: 0, dur: 2, midi: [midi], v: 0.8, pan: 0 }] };
    const [l, r] = perform(score).dry, n = 32768, from = 2400, one = l.map((v, i) => (v + r[i]) / 2);
    // Where the energy near the note is highest, in cents from the note.
    const at = (cents: number) => { const w = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12 + cents / 1200)) / SR; let a = 0, b = 0; for (let i = 0; i < n; i++) { const h = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) * one[from + i]; a += h * Math.cos(w * i); b += h * Math.sin(w * i); } return Math.hypot(a, b); };
    const scan = Array.from({ length: 21 }, (_, i) => (i - 10) * 4), best = scan.reduce((x, c) => (at(c) > at(x) ? c : x));
    assert.ok(Math.abs(best) <= 8, `${instrument} ${midi}: ${best} cents off`);
    const power = (x: Float32Array) => x.reduce((q, v) => q + v * v, 0);
    assert.ok(power(one) > 0.7 * power(l), `${instrument} ${midi} loses its level in mono`);
  }
});
