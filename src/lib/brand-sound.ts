import { hashText, random } from "./brand-material.ts";
import { hexToRgb, hsl, luminance } from "./color.ts";
import { colorOf, textPair, type FontKey, type Kit } from "./kit.ts";

/**
 * Brand sound: a kit turned into a sonic logo, a notification and a loop to put under videos. This file is the
 * composer: which notes, when, how hard. brand-sound-render.ts plays the score. Pure: the same kit, mood and seed
 * always give the same score.
 *
 * The rules, each one line on the page: the accent's hue picks the key, a dark background makes it minor, the display
 * font picks the instrument, and the logo's outline, read left to right, is the melody.
 */
export type SoundKind = "logo" | "tick" | "loop";
export const SOUND_KINDS: SoundKind[] = ["logo", "tick", "loop"];

export type MoodId = "calm" | "bright" | "bold" | "playful";
export type Mood = {
  id: MoodId; name: string;
  /** Tempo range of the loop, and its bars: always about 15 seconds. */
  bpm: [number, number]; bars: 4 | 8;
  /** When the logo sound's last note lands, in seconds. */
  lands: [number, number];
  /** The middle of the melody (MIDI), room size 0 to 1, and how hard the hits are, 0 to 1. */
  mid: number; room: number; punch: number;
};
export const MOODS: Mood[] = [
  { id: "calm", name: "Calm", bpm: [61, 67], bars: 4, lands: [1.15, 1.35], mid: 67, room: 1, punch: 0.15 },
  { id: "bright", name: "Bright", bpm: [122, 128], bars: 8, lands: [0.9, 1.05], mid: 74, room: 0.6, punch: 0.5 },
  { id: "bold", name: "Bold", bpm: [120, 126], bars: 8, lands: [0.95, 1.1], mid: 65, room: 0.7, punch: 1 },
  { id: "playful", name: "Playful", bpm: [126, 132], bars: 8, lands: [0.75, 0.9], mid: 76, room: 0.35, punch: 0.6 },
];
export const moodOf = (id: MoodId) => MOODS.find((m) => m.id === id)!;

export const KEYS = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const INSTRUMENTS: Record<FontKey, string> = { display: "glass mallets", text: "felt piano", mono: "a plucked string" };

export type Traits = {
  /** Pitch class of the key, 0 = C. */
  key: number; minor: boolean;
  /** How open the tone is, 0 to 1. */
  bright: number;
  instrument: FontKey;
  /** The logo's top edge in 16 columns from left to right, 0 to 1, or null when the outline is level. */
  outline: number[] | null;
  /** 1: the mark is all straight edges, -1: all curves. */
  order: number;
  /** The kit's own number, so two kits with the same traits still part ways. */
  id: number;
};

/** The top edge of a shape (n × n, 1 inside) in 16 columns of its own box. Null when it is level, as a square's is. */
export function outlineOf(mask: Uint8Array, n: number): number[] | null {
  const tops = new Array<number>(n).fill(-1);
  let x0 = n, x1 = -1, y0 = n, y1 = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (mask[y * n + x]) {
    if (tops[x] < 0) tops[x] = y;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < x0 || y1 === y0) return null;
  const w = x1 - x0 + 1, cols = Array.from({ length: 16 }, (_, c) => {
    const part = tops.slice(x0 + Math.floor((c * w) / 16), Math.max(x0 + Math.floor(((c + 1) * w) / 16), x0 + Math.floor((c * w) / 16) + 1)).filter((v) => v >= 0);
    return part.length ? (y1 - part.reduce((a, b) => a + b, 0) / part.length) / (y1 - y0) : -1;
  });
  // A gap between two letters takes the height before it.
  cols.forEach((v, i) => { if (v < 0) cols[i] = i ? cols[i - 1] : cols.find((u) => u >= 0)!; });
  const lo = Math.min(...cols), hi = Math.max(...cols);
  return hi - lo < 0.12 ? null : cols.map((v) => (v - lo) / (hi - lo));
}

export function readTraits(kit: Kit, mark: { outline: number[] | null; order: number }): Traits {
  const { ground } = textPair(kit), accent = colorOf(kit, "accent") ?? textPair(kit).text, [h, s] = hsl(hexToRgb(accent));
  // Neighbours on the color wheel are a fifth apart, so two close oranges sound related. Red is C; a grey has no hue and is C too.
  const step = s < 0.08 ? 0 : Math.round(h / 30) % 12;
  return {
    key: (step * 7) % 12, minor: luminance(hexToRgb(ground)) < 0.4,
    bright: Math.min(1, 0.25 + s * 0.45 + luminance(hexToRgb(accent)) * 0.4),
    instrument: kit.type.display, outline: mark.outline, order: mark.order,
    id: hashText(kit.name + kit.colors.map((c) => c.value).join()),
  };
}

// ---- the score ------------------------------------------------------------------------------------------------

export type Voice = "lead" | "soft" | "pad" | "bass" | "shine" | "boom" | "air" | "kick" | "hat" | "clap" | "tock";
/** `at` and `dur` in seconds, `v` 0 to 1, `pan` -1 to 1. Pads carry all their notes, so one filter opens over the chord. */
export type Note = { voice: Voice; at: number; dur: number; midi: number[]; v: number; pan: number };
/** A moment the logo answers to: `x` is where on the logo the note was read, 0 to 1; `land` is the chord it all lands on. */
export type Hit = { at: number; x: number; v: number; land: boolean };
export type Score = { kind: SoundKind; seconds: number; notes: Note[]; hits: Hit[]; traits: Traits; mood: Mood; seed: number; melody: number[] };

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
/** The five notes of each scale that never clash with its chords. */
const FIVE = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10] };
export const scaleOf = (t: Pick<Traits, "key" | "minor">) => (t.minor ? MINOR : MAJOR).map((s) => (s + t.key) % 12);

/** Interval patterns of well-known brand sounds. A melody that contains one is thrown away and drawn again. */
const TAKEN = [[5, -5, 7], [9, -4], [0, 0, 4, -4], [2, 2, 5, -2], [-2, -8, 2], [-2, -9, 2], [2, -4, -12, 7]];
export const isTaken = (melody: number[]) => {
  const steps = melody.slice(1).map((m, i) => m - melody[i]);
  return TAKEN.some((t) => steps.some((_, i) => t.every((v, k) => steps[i + k] === v)));
};

/** Beats of the notes before the landing, as parts of the way there. Straight marks take even ones, round marks lean. */
const EVEN: Record<number, number[][]> = { 3: [[0, 0.5], [0, 0.25]], 4: [[0, 0.25, 0.5], [0, 0.5, 0.75], [0, 1 / 3, 2 / 3]], 5: [[0, 0.25, 0.5, 0.75], [0, 0.125, 0.25, 0.5], [0, 0.25, 0.375, 0.5]] };
const LEAN: Record<number, number[][]> = { 3: [[0, 0.375], [0, 0.625]], 4: [[0, 0.375, 0.75], [0, 0.375, 0.5], [0, 0.25, 0.625]], 5: [[0, 0.1875, 0.375, 0.75], [0, 0.25, 0.375, 0.625], [0, 0.375, 0.5, 0.75]] };

/** The melody and its rhythm. The outline gives the way up and down in every take; the seed gives the count and the beat. */
function motif(t: Traits, mood: Mood, seed: number) {
  const five = t.minor ? FIVE.minor : FIVE.major, note = (deg: number) => 60 + t.key + 12 * Math.floor(deg / 5) + five[((deg % 5) + 5) % 5];
  for (let turn = 0; ; turn++) {
    const rnd = random((t.id ^ Math.imul(seed + turn * 7919 + MOODS.indexOf(mood) * 104729, 2654435761)) | 0), count = 3 + Math.floor(rnd() * 3);
    // A level logo has no way up or down of its own: the kit's number draws one.
    const own = random(t.id), outline = t.outline ?? Array.from({ length: 4 }, own).flatMap((v) => [v, v, v, v]);
    const reach = 4 + Math.floor(rnd() * 2), degs = Array.from({ length: count }, (_, i) => Math.round(outline[Math.min(15, Math.floor(((i + 0.5) * 16) / count))] * reach));
    // The same note twice is a figure, three times is a doorbell.
    for (let i = 2; i < count; i++) if (degs[i] === degs[i - 1] && degs[i] === degs[i - 2]) degs[i - 1] += rnd() < 0.5 ? 1 : -1;
    if (degs[0] === degs[1] && rnd() < 0.7) degs[0] -= 1;
    // It ends at home: on the nearest root, third or fifth.
    const ends = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].filter((d) => [0, t.minor ? 1 : 2, 3].includes(((d % 5) + 5) % 5));
    const last = degs[count - 1], prev = degs[count - 2];
    degs[count - 1] = ends.map((d) => ({ d, far: Math.abs(d - last) + (d === prev ? 1.5 : 0) + (((d % 5) + 5) % 5 === 0 ? 0 : 0.4) })).sort((a, b) => a.far - b.far)[0].d;
    const beats = (t.order > 0.1 ? EVEN : LEAN)[count], beat = beats[Math.floor(rnd() * beats.length)];
    // Whatever the key, the melody stands in the mood's own octave.
    const sung = degs.map(note), up = 12 * Math.round((mood.mid - sung.reduce((a, b) => a + b, 0) / count) / 12), melody = sung.map((m) => m + up);
    if (isTaken(melody) && turn < 40) continue;
    return { melody, beat: [...beat, 1], rnd };
  }
}

/** Four or five notes on a step of the scale, kept together around `mid` so chords move as little as they can. */
function chord(t: Traits, step: number, mid: number, size = 4): number[] {
  const scale = t.minor ? MINOR : MAJOR, steps = [0, 2, 4, step % 7 === 6 || (!t.minor && step === 4) ? 5 : 6, 8].slice(0, size);
  return steps.map((d) => {
    const pc = (t.key + scale[(step + d) % 7]) % 12;
    return mid - 6 + ((pc - ((mid - 6) % 12) + 12) % 12);
  }).sort((a, b) => a - b);
}
/** The root of a step, low. */
const root = (t: Traits, step: number, low = 33) => low + ((t.key + (t.minor ? MINOR : MAJOR)[step] - (low % 12) + 24) % 12);

/** A take. `seed` starts at 1; "Another one" is the next number. */
export function compose(t: Traits, mood: Mood, kind: SoundKind, seed: number): Score {
  const { melody, beat, rnd } = motif(t, mood, seed), notes: Note[] = [], hits: Hit[] = [];
  const add = (voice: Voice, at: number, dur: number, midi: number | number[], v: number, pan = 0) => notes.push({ voice, at, dur, midi: [midi].flat(), v, pan });
  const count = melody.length, x = (i: number) => (i + 0.5) / count, pan = (i: number) => (x(i) - 0.5) * 0.9;
  const base = { kind, traits: t, mood, seed, melody };

  if (kind === "tick") {
    // The melody's way home, in a third of a second.
    const gap = 0.085 + rnd() * 0.03, up = melody[count - 1] < 72 ? 12 : 0;
    [count - 2, count - 1].forEach((n, i) => {
      add("lead", 0.01 + i * gap, 0.4, melody[n] + up, i ? 0.8 : 0.55, i ? 0.15 : -0.15);
      hits.push({ at: 0.01 + i * gap, x: x(n), v: i ? 0.8 : 0.5, land: i === 1 });
    });
    add("shine", 0.01 + gap, 0.5, melody[count - 1] + up + 12, 0.25);
    return { ...base, seconds: 0.8, notes, hits };
  }

  if (kind === "logo") {
    const start = 0.12, lands = start + mood.lands[0] + rnd() * (mood.lands[1] - mood.lands[0]), end = melody[count - 1];
    // Away from home, then home: the chord under the first notes is the fourth, or the seventh in minor.
    const away = t.minor ? (rnd() < 0.5 ? 6 : 5) : rnd() < 0.6 ? 3 : 4;
    melody.forEach((m, i) => {
      const at = start + beat[i] * (lands - start), v = i === count - 1 ? 1 : 0.62 + 0.12 * rnd() + (i === 0 ? 0.08 : 0);
      add("lead", at, i === count - 1 ? 2 : 1.1 - t.order * 0.35, m, v, pan(i) * (i === count - 1 ? 0 : 1));
      hits.push({ at, x: x(i), v, land: i === count - 1 });
    });
    add("pad", 0, lands + 0.1, chord(t, away, 60), 0.5 + 0.1 * (1 - mood.punch));
    add("bass", start, lands - start - 0.04, root(t, away), 0.42);
    add("air", 0, lands, 60, 0.35 + mood.punch * 0.4);
    // The landing: the whole chord under the last note, a low hit and a glint above.
    add("pad", lands - 0.02, 1.85, chord(t, 0, 62, 5), 1);
    add("bass", lands, 1.7, root(t, 0), 0.9);
    add("boom", lands, 1.2, root(t, 0), 0.35 + mood.punch * 0.65);
    chord(t, 0, end - 5, 3).filter((m) => end - m > 1).forEach((m, i) => add("soft", lands + 0.012 * (i + 1), 1.8, m, 0.55, i % 2 ? 0.45 : -0.45));
    add("shine", lands + 0.03, 1.8, [end + 12, end + 19], 0.55);
    return { ...base, seconds: 3, notes, hits };
  }

  // The loop: whole bars, and whole video frames at 30 a second, so sound and picture both close on themselves.
  const bpm = mood.bpm[0] + rnd() * (mood.bpm[1] - mood.bpm[0]), beats = mood.bars * 4, seconds = Math.round((beats * 60 * 30) / bpm) / 30, b = seconds / beats;
  const ways = t.minor ? [[0, 5, 2, 6], [0, 2, 6, 3], [0, 3, 5, 6], [0, 6, 5, 3]] : [[0, 4, 5, 3], [0, 5, 3, 4], [0, 2, 3, 4], [0, 3, 5, 4]];
  const way = ways[Math.floor(rnd() * ways.length)], span = beats / 4, calm = mood.id === "calm";
  const human = () => (rnd() - 0.5) * 0.006;
  // Each step of an arpeggio, in eighths: which note of the chord. Playful skips more, bold keeps running.
  const runs = calm ? [[0, 2, 1, 3]] : mood.id === "playful" ? [[0, -1, 2, 1, -1, 3, -1, 2], [0, 2, -1, 1, 3, -1, 2, -1]] : [[0, 2, 1, 3, 2, 1, 3, 2], [0, 1, 2, 3, 1, 2, 3, 1], [3, 1, 2, 0, 2, 1, 3, 2]];
  const run = runs[Math.floor(rnd() * runs.length)];
  way.forEach((step, k) => {
    const at = k * span * b, mid = chord(t, step, 62);
    add("pad", at, span * b + 0.35, mid, calm ? 0.95 : 0.7);
    // Bass: long under calm, eighths that leave room for the kick otherwise.
    if (calm) { add("bass", at, span * b * 0.96, root(t, step), 0.7); } else {
      for (let q = 0; q < span * 2; q++) if (q % 2 || mood.id !== "bold") if (!(mood.id === "playful" && q % 4 === 2)) add("bass", at + (q * b) / 2, b * (q % 2 ? 0.42 : 0.36), root(t, step) + (q % 8 === 7 ? 12 : 0), q % 2 ? 0.75 : 0.6);
      if (mood.id === "bold") add("bass", at, b * 0.9, root(t, step), 0.7);
    }
    const high = chord(t, step, mood.mid);
    for (let q = 0; q < span * 2; q++) {
      const n = run[q % run.length];
      if (n < 0) continue;
      const v = (q % 4 === 0 ? 0.42 : 0.28) + rnd() * 0.08, side = q % 2 ? 0.55 : -0.55, when = Math.max(0, at + (q * b) / 2 + human());
      add("soft", when, b, high[n] + (calm ? 0 : 12), v, side);
      // The echo, a dotted eighth later on the other side.
      if (q % 2 === 0) add("soft", when + b * 0.75, b * 0.7, high[n] + (calm ? 0 : 12), v * 0.38, -side);
    }
  });
  // The brand's melody says itself on the first and third chord; its last note moves to that chord.
  [0, 2].forEach((k) => {
    const at = k * span * b + (calm ? 0 : b), length = calm ? b * 3 : b * 3, end = chord(t, way[k], melody[count - 1]);
    melody.forEach((m, i) => {
      const last = i === count - 1, when = at + beat[i] * length, midi = last && k ? end.reduce((a, c) => (Math.abs(c - m) < Math.abs(a - m) ? c : a)) : m, v = last ? 0.9 : 0.7;
      add("lead", when, last ? b * 3 : b * 1.2, midi, v, pan(i) * 0.7);
      hits.push({ at: when, x: x(i), v, land: last });
    });
  });
  if (calm) {
    way.forEach((_, k) => add("shine", k * span * b, span * b, chord(t, way[k], 84)[k % 4], 0.3, k % 2 ? 0.4 : -0.4));
    for (let q = 1; q < beats * 2; q += 2) add("hat", (q * b) / 2 + human(), 0.09, 0, 0.16, q % 4 === 1 ? -0.4 : 0.4);
  } else {
    for (let q = 0; q < beats; q++) {
      if (mood.id !== "playful" || q % 4 === 0 || q % 4 === 2) add("kick", q * b, 0.4, 0, (mood.id === "bold" ? 1 : 0.8) * (q % 4 ? 0.92 : 1));
      if (mood.id === "playful" && q % 4 === 1) add("kick", (q + 0.5) * b, 0.35, 0, 0.6);
      if (q % 2 === 1) add(mood.id === "playful" ? "tock" : "clap", q * b, 0.25, 76, mood.id === "bold" ? 0.8 : 0.55, 0.05);
      for (let s = 0; s < 4; s++) if (mood.id === "bold" || s % 2 || rnd() < 0.25) add("hat", Math.max(0, (q + s / 4) * b + human()), s === 2 ? 0.12 : 0.05, 0, s === 2 ? 0.5 : 0.22 + rnd() * 0.12, s % 2 ? 0.35 : -0.25);
    }
  }
  hits.sort((p, q) => p.at - q.at);
  return { ...base, seconds, notes, hits };
}

/** What the page says the kit decided, one line each. */
export function explain(t: Traits, kit: Kit): { from: string; says: string }[] {
  const o = t.outline, half = (a: number, b: number) => (o ? o.slice(a, b).reduce((x, y) => x + y, 0) / (b - a) : 0), l = half(0, 5), m = half(5, 11), r = half(11, 16);
  const way = m > Math.max(l, r) + 0.08 ? "rises, then falls" : m < Math.min(l, r) - 0.08 ? "falls, then rises" : r > l + 0.08 ? "climbs" : l > r + 0.08 ? "steps down" : "moves up and down";
  return [
    { from: "Colors", says: `${colorOf(kit, "accent") ?? "Your main color"} is the key of ${KEYS[t.key]}. A ${t.minor ? "dark background makes it minor" : "light background makes it major"}.` },
    { from: "Display font", says: `It plays on ${INSTRUMENTS[t.instrument]}.` },
    { from: "Logo", says: o ? `Read left to right, its top edge ${way}, and so does the melody. ${t.order > 0.1 ? "Straight edges keep the beat even." : "Curves make the beat lean."}` : "Its top edge is level, so the kit's name and colors pick the melody." },
  ];
}
