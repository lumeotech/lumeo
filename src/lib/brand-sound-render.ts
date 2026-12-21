import { random } from "./brand-material.ts";
import type { Note, Score } from "./brand-sound.ts";

/**
 * Plays a brand sound's score (brand-sound.ts) into samples. Every instrument is worked out here, so there is no
 * recording in it that belongs to someone: struck glass and felt piano are sums of ringing partials, the string is a
 * delay line with a pluck in it, pads are saws under a moving filter. Then one room for all of them, a loudness
 * target and a limiter. Pure, so the page, the WAV, the MP4 and the tests get the same samples.
 *
 * A loop is played twice into its own tail and the second round is kept: its first sample follows its last.
 */
export const SR = 48000;
export type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
/** Loudness each sound is brought to (LUFS), and the level no sample passes. The notification is short, so it goes by its peak. */
export const LOUD = { logo: -16, loop: -17 } as const, CEILING = 0.84, TICK_PEAK = 0.5;

const TAU = Math.PI * 2, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const secs = (s: number) => Math.max(1, Math.round(s * SR));

/** Adds a partial that starts at zero and rings out: `t60` seconds to fall by 60 dB. */
function ring(out: Float32Array, f: number, amp: number, t60: number) {
  if (f > SR * 0.42 || amp < 1e-5) return;
  const r = 10 ** (-3 / (t60 * SR)), w = (TAU * f) / SR, a = 2 * r * Math.cos(w), b = r * r, n = Math.min(out.length, secs(t60 * 1.4));
  let y1 = 0, y2 = -amp * Math.sin(w) / r;
  for (let i = 0; i < n; i++) { out[i] += y1; const y = a * y1 - b * y2; y2 = y1; y1 = y; }
}

/** A state-variable filter: feed it samples, read low, band or high. */
function svf(q: number) {
  let s1 = 0, s2 = 0, g = 0, k = 1 / q, a = 0;
  const self = {
    low: 0, band: 0, high: 0,
    set(f: number) { g = Math.tan(Math.PI * Math.min(0.45, f / SR)); a = 1 / (1 + g * (g + k)); return self; },
    run(x: number) { const v3 = x - s2, v1 = a * (s1 + g * v3), v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; self.low = v2; self.band = v1 * k; self.high = x - k * v1 - v2; return self; },
  };
  return self;
}

/** A little filtered noise at the start of a strike: the felt or the mallet touching. */
function touch(out: Float32Array, rnd: () => number, f: number, amp: number, dur: number) {
  const s = svf(0.9).set(f), n = Math.min(out.length, secs(dur * 6));
  for (let i = 0; i < n; i++) out[i] += s.run(rnd() * 2 - 1).band * amp * Math.exp(-i / (dur * SR)) * Math.min(1, i / 40);
}

type Ctx = { bright: number; rnd: () => number };
/** One side of a struck or plucked note; `side` is -1 or 1 and detunes the two sides against each other. */
function strike(kind: "display" | "text" | "mono", midi: number, v: number, dur: number, side: number, { bright, rnd }: Ctx): Float32Array {
  const f = hz(midi) * 2 ** ((side * 0.6) / 1200), high = Math.max(0.35, Math.min(1.4, 440 / f) ** 0.5), out = new Float32Array(secs(Math.min(5, dur + 1.2)));
  if (kind === "display") {
    // A tuned bar: the partials of glass and vibraphone, and a rounder body an instant longer than the shine.
    const open = 0.45 + bright * 0.75;
    for (const [ratio, amp, t] of [[1, 0.62, 2.6], [1.0035, 0.2, 2.2], [2, 0.09, 1.2], [2.756, 0.13 * open, 0.85], [4.0, 0.17 * open, 1.0], [5.404, 0.09 * open * v, 0.42], [8.933, 0.05 * open * v, 0.18], [13.34, 0.022 * open * v, 0.09]]) ring(out, f * ratio, amp * v, t * high);
    touch(out, rnd, 2600 + 2600 * bright, 0.16 * v * open, 0.0035);
  } else if (kind === "text") {
    // Two strings a hair apart, stretched like a real one, struck at a seventh of their length by soft felt.
    const felt = 900 + 2600 * bright * v + f * 1.2;
    for (let n = 1; n <= 16; n++) {
      const fn = f * n * Math.sqrt(1 + 0.00042 * n * n), amp = (Math.abs(Math.sin((n * Math.PI) / 7.3)) / n ** 0.7) * Math.exp(-(fn - f) / felt), t = (4.6 * high) / (1 + 0.28 * n);
      ring(out, fn, amp * v * 0.62, t * 0.55); ring(out, fn * 1.00055, amp * v * 0.42, t);
    }
    ring(out, 96, 0.05 * v, 0.14); ring(out, 173, 0.035 * v, 0.1);
    touch(out, rnd, 900, 0.07 * v, 0.006);
  } else {
    // A burst of noise goes round a delay as long as the string and loses its edge on every pass.
    const damp = 0.5 - 0.32 * bright * (0.6 + 0.4 * v), len = SR / f - damp, size = Math.ceil(len) + 2, line = new Float32Array(size), t60 = Math.min(4.2, 3.2 * high), keep = 10 ** (-3 / (t60 * f));
    let low = 0, lower = 0, mean = 0;
    // Dulled twice: a finger or a soft pick, not a spike.
    const soft = 0.22 + 0.3 * bright * v;
    for (let i = -size; i < size; i++) { low += (rnd() * 2 - 1 - low) * soft; lower += (low - lower) * soft; if (i >= 0) { line[i] = lower; mean += lower / size; } }
    const pick = Math.max(2, Math.round(size * 0.21)), raw = line.map((s) => s - mean), whole = Math.floor(len), frac = len - whole;
    let power = 0;
    for (let i = 0; i < size; i++) { line[i] = raw[i] - 0.8 * raw[(i + pick) % size]; power += line[i] ** 2; }
    const level = (0.62 * v) / Math.sqrt(power / size + 1e-9), rise = secs(0.0015);
    let at = 0, before = 0;
    for (let i = 0; i < out.length; i++) {
      const a = line[(at - whole + size * 2) % size], b = line[(at - whole - 1 + size * 2) % size], s = a + (b - a) * frac;
      out[i] = s * level * Math.min(1, i / rise);
      line[at] = keep * (s * (1 - damp) + before * damp); before = s;
      at = (at + 1) % size;
    }
    ring(out, f, 0.14 * v, 0.9); ring(out, 210, 0.06 * v, 0.09);
  }
  // Let go: what still rings after the note's length is damped, not cut.
  const from = secs(dur);
  for (let i = from; i < out.length; i++) out[i] *= Math.exp(-(i - from) / (0.16 * SR)) * Math.min(1, (out.length - i) / 600);
  return out;
}

/** The step of a saw, rounded so it does not fold back as noise. */
const blep = (p: number, d: number) => { if (p < d) { const t = p / d; return t + t - t * t - 1; } if (p > 1 - d) { const t = (p - 1) / d; return t * t + t + t + 1; } return 0; };

/** The instruments before the room: what goes to the speakers, and what goes into the room. */
export function perform(score: Score): { dry: Stereo; wet: Stereo } {
  const loop = score.kind === "loop", n = secs(score.seconds), make = (): Stereo => [new Float32Array(n), new Float32Array(n)], dry = make(), wet = make();
  const { bright, instrument } = score.traits, { punch } = score.mood, rnd = random(score.traits.id ^ score.seed);
  /** Mixes one side in; past the end of a loop it goes on at the loop's start. */
  const put = (ch: 0 | 1, at: number, buf: Float32Array, gain: number, send: number) => {
    const i0 = Math.round(at * SR), d = dry[ch], w = wet[ch];
    for (let i = 0; i < buf.length; i++) {
      let k = i0 + i;
      if (k >= n) { if (!loop) break; k %= n; }
      const s = buf[i] * gain; d[k] += s; w[k] += s * send;
    }
  };
  /** Equal power, so a note keeps its loudness wherever it stands. */
  const sides = (pan: number): [number, number] => [Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2, Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2];
  // Everything held gives way for a moment when the kick lands.
  const kicks = score.notes.filter((x) => x.voice === "kick").map((x) => x.at), duck = new Float32Array(n).fill(1);
  if (loop) for (const at of kicks) for (let i = 0, k = secs(0.26), i0 = Math.round(at * SR); i < k; i++) { const j = (i0 + i) % n, u = i / k; duck[j] = Math.min(duck[j], 1 - 0.6 * punch * (1 - u) ** 1.6 * Math.min(1, i / 120)); }

  // Both sides start from the same touch, so they never cancel each other on one speaker.
  const struck = (x: Note, open: number, gain: number, send: number) => { const s = sides(x.pan); for (const m of x.midi) { const touch = rnd() * 1e9; for (const c of [0, 1] as const) put(c, x.at, strike(instrument, m, x.v, x.dur, c ? 1 : -1, { bright: open, rnd: random(touch) }), gain * s[c], send); } };
  const play: Record<Note["voice"], (x: Note) => void> = {
    lead: (x) => { struck(x, bright, 0.5, 0.42); },
    // The same instrument, further back.
    soft: (x) => { struck(x, bright * 0.55, 0.34, 0.6); },
    pad: (x) => {
      const len = secs(x.dur), attack = secs(Math.min(loop ? 0.5 : x.v > 0.9 ? 0.05 : 0.45, x.dur / 3)), release = secs(Math.min(0.9, x.dur / 2)), level = (0.052 * x.v) / Math.sqrt(x.midi.length / 4), top = 500 + 2600 * bright;
      const i0 = Math.round(x.at * SR);
      for (const ch of [0, 1] as const) {
        const buf = new Float32Array(len), saws = x.midi.flatMap((m, i) => [-9, 0, 8].map((c) => ({ p: rnd(), d: hz(m) * 2 ** ((c + (ch ? 1.7 : -1.7) + i * 0.4) / 1200) / SR })));
        const a = svf(0.6), b = svf(0.75);
        for (let i = 0; i < len; i++) {
          let s = 0;
          for (const o of saws) { o.p += o.d; if (o.p >= 1) o.p -= 1; s += 2 * o.p - 1 - blep(o.p, o.d); }
          // The filter opens with the chord and closes again; two in a row keep the top smooth.
          if (i % 32 === 0) { const u = i / SR, f = top * (loop ? 0.75 + 0.25 * Math.sin((Math.PI * i) / len) : 0.45 + 0.75 * Math.exp(-u * 1.8) * Math.min(1, u / 0.06)); a.set(f); b.set(f * 1.25); }
          s = b.run(a.run(s).low).low;
          const env = Math.min(1, i / attack) * Math.min(1, (len - i) / release);
          buf[i] = s * env * env * (3 - 2 * env) * (loop ? duck[(i0 + i) % n] : 1);
        }
        put(ch, x.at, buf, level * (loop ? 0.95 : 0.85), 0.55);
      }
    },
    bass: (x) => {
      const f = hz(x.midi[0]), len = secs(x.dur + 0.08), buf = new Float32Array(len), attack = secs(0.012), release = secs(Math.min(0.12, x.dur / 3)), lp = svf(0.7), i0 = Math.round(x.at * SR);
      for (let i = 0; i < len; i++) {
        const t = i / SR, p = TAU * f * t;
        if (i % 32 === 0) lp.set(f * 3 + 900 * bright * Math.exp(-t * 6));
        // Its second and third partial carry it on a phone, where the first is not heard.
        const s = Math.tanh((Math.sin(p) + 0.42 * Math.sin(2 * p) + 0.22 * Math.sin(3 * p)) * 1.3);
        buf[i] = lp.run(s).low * Math.min(1, i / attack) * Math.min(1, (len - i) / release) * (0.75 + 0.25 * Math.exp(-t * 4)) * Math.exp(-t * (loop ? 0.4 : 1.1)) * (loop ? duck[(i0 + i) % n] : 1);
      }
      for (const c of [0, 1] as const) put(c, x.at, buf, (loop ? 0.2 : 0.28) * x.v, 0.03);
    },
    shine: (x) => {
      // Two slow beating sines a note, above everything, mostly room.
      for (const [i, m] of x.midi.entries()) for (const ch of [0, 1] as const) {
        const f = hz(m), len = secs(x.dur), buf = new Float32Array(len), d = f * 2 ** (((ch ? 5 : -5) + i * 2) / 1200), at = Math.min(0.12, x.dur / 4);
        for (let k = 0; k < len; k++) { const t = k / SR, u = t / x.dur; buf[k] = (Math.sin(TAU * f * t) + Math.sin(TAU * d * t)) * Math.min(1, t / at) ** 2 * (1 - u) ** 2; }
        put(ch, x.at, buf, (0.07 * x.v * sides(x.pan)[ch]) / (1 + i * 0.6), 1.1);
      }
    },
    boom: (x) => {
      const len = secs(x.dur), buf = new Float32Array(len), f = hz(x.midi[0]);
      let p = 0;
      for (let i = 0; i < len; i++) { const t = i / SR; p += (TAU * (f + 74 * Math.exp(-t * 26))) / SR; buf[i] = Math.tanh(Math.sin(p) * 1.5) * Math.exp(-t * 4.2) * Math.min(1, i / 90) * Math.min(1, (len - i) / 900); }
      put(0, x.at, buf, 0.36 * x.v, 0.08); put(1, x.at, buf, 0.36 * x.v, 0.08);
    },
    air: (x) => {
      // Breath in before the landing: noise that climbs and stops where the chord starts.
      const len = secs(x.dur);
      for (const ch of [0, 1] as const) {
        const buf = new Float32Array(len), f = svf(1.6);
        for (let i = 0; i < len; i++) { const u = i / len; if (i % 32 === 0) f.set(500 + 5200 * u * u); buf[i] = f.run(rnd() * 2 - 1).band * u ** 3 * Math.min(1, (len - i) / 700); }
        put(ch, x.at, buf, 0.2 * x.v, 0.7);
      }
    },
    kick: (x) => {
      const len = secs(x.dur), buf = new Float32Array(len);
      let p = 0;
      for (let i = 0; i < len; i++) { const t = i / SR; p += (TAU * (47 + 120 * Math.exp(-t * 34) + 260 * Math.exp(-t * 260))) / SR; buf[i] = Math.tanh(Math.sin(p) * 1.9) * Math.exp(-t * 8.5) * Math.min(1, i / 30) * Math.min(1, (len - i) / 400); }
      for (const c of [0, 1] as const) put(c, x.at, buf, (0.3 + 0.14 * punch) * x.v, 0.02);
    },
    hat: (x) => {
      const len = secs(x.dur * 4), buf = new Float32Array(len), f = svf(0.8).set(7800), [l, r] = sides(x.pan);
      for (let i = 0; i < len; i++) buf[i] = f.run(rnd() * 2 - 1).high * Math.exp(-i / (x.dur * 0.55 * SR)) * Math.min(1, i / 24) * Math.min(1, (len - i) / 200);
      put(0, x.at, buf, 0.26 * x.v * l, 0.12); put(1, x.at, buf, 0.26 * x.v * r, 0.12);
    },
    clap: (x) => {
      // Four hands that do not quite meet, then the room.
      for (const ch of [0, 1] as const) {
        const len = secs(0.3), buf = new Float32Array(len), f = svf(1.1).set(1500), g = svf(0.8).set(900);
        for (let i = 0; i < len; i++) { const t = i / SR; let e = 0.55 * Math.exp(-Math.max(0, t - 0.03) * 24) * (t > 0.03 ? 1 : 0); for (const h of [0, 0.011, 0.021]) if (t >= h) e = Math.max(e, Math.exp(-(t - h) * 260)); buf[i] = g.run(f.run(rnd() * 2 - 1).band).high * e * Math.min(1, i / 16) * Math.min(1, (len - i) / 300); }
        put(ch, x.at, buf, 1.3 * x.v, 0.3);
      }
    },
    tock: (x) => {
      const buf = new Float32Array(secs(0.25)), [l, r] = sides(x.pan), f = hz(x.midi[0]);
      ring(buf, f, 0.6, 0.11); ring(buf, f * 1.52, 0.3, 0.07); ring(buf, f * 2.41, 0.2, 0.04);
      touch(buf, rnd, 2400, 0.4, 0.002);
      put(0, x.at, buf, 0.7 * x.v * l, 0.25); put(1, x.at, buf, 0.7 * x.v * r, 0.25);
    },
  };
  for (const x of score.notes) play[x.voice](x);
  return { dry, wet };
}

/** One room: four short echoes smear the sound, then eight delays feed each other and darken as they fall. */
function room([l, r]: Stereo, size: number, bright: number): Stereo {
  const n = l.length, out: Stereo = [new Float32Array(n), new Float32Array(n)], t60 = 0.7 + 1.5 * size, scale = 0.72 + 0.5 * size, pre = secs(0.012 + 0.014 * size);
  const lens = [1433, 1801, 1987, 2131, 2557, 2969, 3271, 3517].map((x) => Math.round(x * scale)), lines = lens.map((x) => new Float32Array(x)), at = lens.map(() => 0), dark = new Float64Array(8), v = new Float64Array(8);
  const keep = lens.map((x) => 10 ** ((-3 * x) / (t60 * SR))), damp = 0.5 - 0.28 * bright;
  const smear = [[241, 419, 587, 773], [263, 397, 613, 743]].map((ds) => ds.map((d) => ({ b: new Float32Array(d), i: 0 })));
  const cut = [svf(0.7).set(210), svf(0.7).set(210)];
  for (let i = 0; i < n; i++) {
    const x = [0, 0];
    for (const c of [0, 1]) {
      let s = i >= pre ? cut[c].run((c ? r : l)[i - pre]).high : 0;
      for (const a of smear[c]) { const y = a.b[a.i], w = s + 0.6 * y; a.b[a.i] = w; a.i = (a.i + 1) % a.b.length; s = y - 0.6 * w; }
      x[c] = s;
    }
    let sum = 0;
    for (let k = 0; k < 8; k++) { dark[k] += (lines[k][at[k]] - dark[k]) * (1 - damp); v[k] = dark[k] * keep[k]; sum += v[k]; }
    sum *= 0.25;
    for (let k = 0; k < 8; k++) { lines[k][at[k]] = v[k] - sum + x[k % 2]; at[k] = (at[k] + 1) % lens[k]; }
    out[0][i] = (v[0] - v[2] + v[4] - v[6] + 0.4 * (v[1] - v[5])) * 0.4;
    out[1][i] = (v[1] - v[3] + v[5] - v[7] + 0.4 * (v[2] - v[4])) * 0.4;
  }
  return out;
}

/** The weighting of ITU-R BS.1770 at 48 kHz: how loud the ear takes each frequency. */
function weighted(x: Float32Array): Float32Array {
  let y = Float32Array.from(x);
  for (const [b0, b1, b2, a1, a2] of [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    y = y.map((s) => { const v = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = s; y2 = y1; y1 = v; return v; });
  }
  return y;
}
/** Integrated loudness in LUFS (BS.1770-4: blocks of 400 ms, quiet ones left out). */
export function loudness([l, r]: Stereo): number {
  const a = weighted(l), b = weighted(r), size = secs(0.4), hop = secs(0.1), power: number[] = [];
  for (let i = 0; i + size <= a.length; i += hop) { let s = 0; for (let k = i; k < i + size; k++) s += a[k] * a[k] + b[k] * b[k]; power.push(s / size); }
  const lufs = (p: number) => -0.691 + 10 * Math.log10(p + 1e-12), mean = (ps: number[]) => ps.reduce((x, y) => x + y, 0) / Math.max(1, ps.length);
  const loud = power.filter((p) => lufs(p) > -70), gate = lufs(mean(loud)) - 10;
  return lufs(mean(loud.filter((p) => lufs(p) > gate)));
}
export const peakOf = ([l, r]: Stereo) => { let p = 0; for (let i = 0; i < l.length; i++) p = Math.max(p, Math.abs(l[i]), Math.abs(r[i])); return p; };

/** Keeps every sample under `top`: it looks 6 ms ahead, so the level bends down before a peak and never clips it. */
function limit([l, r]: Stereo, top: number): Stereo {
  const n = l.length, look = secs(0.006), need = new Float32Array(n + look).fill(1), out: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) need[i] = Math.min(1, top / Math.max(top, Math.abs(l[i]), Math.abs(r[i])));
  for (let i = 1; i < n; i++) need[i] = Math.min(need[i], need[i - 1] + (1 - need[i - 1]) / (0.08 * SR));
  // The least gain needed in the next 6 ms, then its average over the last 6 ms: smooth, and never above what is needed.
  const least = new Float32Array(n), queue = new Int32Array(n + look);
  let head = 0, tail = 0;
  for (let j = 0; j < n + look - 1; j++) {
    while (tail > head && need[queue[tail - 1]] >= need[j]) tail--;
    queue[tail++] = j;
    const i = j - look + 1;
    if (i < 0) continue;
    while (queue[head] < i) head++;
    least[i] = need[queue[head]];
  }
  let sum = look * least[0];
  for (let i = 0; i < n; i++) { sum += least[i] - (i >= look ? least[i - look] : least[0]); const g = sum / look; out[0][i] = l[i] * g; out[1][i] = r[i] * g; }
  return out;
}

const twice = (x: Float32Array) => { const y = new Float32Array(x.length * 2); y.set(x); y.set(x, x.length); return y; };

/** The finished sound, two channels at 48 kHz. */
export function render(score: Score): Stereo {
  const loop = score.kind === "loop", { dry, wet } = perform(score), both = (s: Stereo): Stereo => (loop ? [twice(s[0]), twice(s[1])] : s);
  const d = both(dry), w = room(both(wet), score.kind === "tick" ? score.mood.room * 0.35 : score.mood.room, score.traits.bright), n = d[0].length, level = 0.55 + 0.35 * score.mood.room;
  let mix: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (const c of [0, 1] as const) {
    const low = svf(0.7).set(30);
    for (let i = 0; i < n; i++) mix[c][i] = low.run(d[c][i] + w[c][i] * level).high;
  }
  // A one-shot ends in silence, not in a cut.
  if (!loop) for (const c of mix) for (let i = 0, k = secs(score.kind === "logo" ? 0.7 : 0.25); i < k; i++) c[n - 1 - i] *= Math.sin(((Math.max(0, i - 240) / (k - 240)) * Math.PI) / 2) ** 2;
  if (score.kind === "tick") {
    const g = TICK_PEAK / peakOf(mix);
    return mix.map((c) => c.map((s) => s * g)) as Stereo;
  }
  // A touch of warmth on the peaks, then up to the target. What the limiter takes off is given back once.
  const part = (s: Stereo): Stereo => (loop ? [s[0].slice(n / 2), s[1].slice(n / 2)] : s);
  let g = 10 ** ((LOUD[score.kind] - loudness(part(mix))) / 20);
  const warm = (x: number) => (Math.abs(x) < 0.5 ? x : Math.sign(x) * (0.5 + 0.9 * Math.tanh((Math.abs(x) - 0.5) / 0.9)));
  let out = mix;
  for (let k = 0; k < 2; k++) {
    out = part(limit(mix.map((c) => c.map((s) => warm(s * g))) as Stereo, CEILING));
    g *= 10 ** (Math.min(2, LOUD[score.kind] - loudness(out)) / 20);
  }
  mix = out;
  return mix;
}

/** A WAV file, 24 bits at 48 kHz, as video editors expect it. */
export function wav([l, r]: Stereo): Blob {
  const n = l.length, bytes = new DataView(new ArrayBuffer(44 + n * 6)), text = (at: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); bytes.setUint32(4, 36 + n * 6, true); text(8, "WAVEfmt "); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 2, true);
  bytes.setUint32(24, SR, true); bytes.setUint32(28, SR * 6, true); bytes.setUint16(32, 6, true); bytes.setUint16(34, 24, true); text(36, "data"); bytes.setUint32(40, n * 6, true);
  for (let i = 0; i < n; i++) for (const [c, x] of [l[i], r[i]].entries()) { const v = Math.round(Math.max(-1, Math.min(1, x)) * 8388607), at = 44 + i * 6 + c * 3; bytes.setUint16(at, v & 65535, true); bytes.setInt8(at + 2, v >> 16); }
  return new Blob([bytes], { type: "audio/wav" });
}
