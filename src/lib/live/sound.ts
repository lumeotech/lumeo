/**
 * What a scene of /live hears, sixty times a second: how loud the bass, middle and highs are, 32 bands from low to
 * high, and the beats. One listener serves everything: a song is heard once, ahead of time, so the preview and the
 * exported video read the same numbers at the same moment; the microphone is heard as it comes in. Pure: no Web Audio.
 */
export const RATE = 60, BANDS = 32, WINDOW = 2048;
/** Where each number of a frame sits; the bands follow. */
export const LOUD = 0, BASS = 1, MID = 2, HIGH = 3, SINCE = 4, HIT = 5, FLASH = 6, FLOW = 7, STRIDE = 8 + BANDS;
/** No two beats closer than this (seconds), and no two flashes: under three a second (WCAG 2.3.1). */
export const BEAT_GAP = 0.21, FLASH_GAP = 0.4;

export type Track = { data: Float32Array<ArrayBuffer>; /** Seconds. */ length: number; /** Beat times in seconds. */ beats: number[]; /** The song's beats a minute, or null when it has no steady one. */ bpm: number | null };

/** In-place radix-2 FFT of a real window; returns the power of each bin up to half the rate. */
export function spectrum(win: ArrayLike<number>, out: Float32Array, re = new Float64Array(win.length), im = new Float64Array(win.length)): Float32Array {
  const n = win.length;
  for (let i = 0, j = 0; i < n; i++) {
    re[j] = win[i]; im[j] = 0;
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, cr = Math.cos(a), ci = Math.sin(a), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let k = i; k < i + half; k++) {
        const r = re[k + half] * wr - im[k + half] * wi, m = re[k + half] * wi + im[k + half] * wr;
        re[k + half] = re[k] - r; im[k + half] = im[k] - m; re[k] += r; im[k] += m;
        const t = wr * cr - wi * ci; wi = wr * ci + wi * cr; wr = t;
      }
    }
  }
  const scale = (4 / n) ** 2; // a full-scale sine under a Hann window reads about 1
  for (let i = 0; i < n / 2; i++) out[i] = (re[i] * re[i] + im[i] * im[i]) * scale;
  return out;
}

const LOW = 40, TOP = 14000;
/** The frequency where band i starts (a fraction is fine): even steps to the ear, from 40 Hz to 14 kHz. */
export const bandHz = (i: number) => LOW * (TOP / LOW) ** (i / BANDS);
const HANN = Float32Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW));
const fall = (dt: number, tau: number) => Math.exp(-dt / tau);
const PAST = 54, BACK = 2;

export type Listener = { /** Hears a window of samples, `dt` seconds after the last one, and writes the frame at `out[at…]`. True on a beat. */ hear: (win: ArrayLike<number>, dt: number, out: Float32Array, at?: number) => boolean; /** Forgets everything but how loud this sound gets. */ restart: () => void };

export function createListener(sampleRate: number): Listener {
  const cut = new Float32Array(WINDOW), power = new Float32Array(WINDOW / 2), re = new Float64Array(WINDOW), im = new Float64Array(WINDOW);
  const bin = (hz: number) => Math.min(WINDOW / 2 - 1, (hz * WINDOW) / sampleRate);
  // Total power between two frequencies, cutting bins where a narrow low band falls inside one.
  const between = (from: number, to: number) => {
    const a = bin(from), b = bin(to);
    let sum = 0;
    for (let i = Math.floor(a); i <= Math.floor(b); i++) sum += power[i] * (Math.min(b, i + 1) - Math.max(a, i));
    return sum;
  };
  const edges = Array.from({ length: BANDS + 1 }, (_, i) => bandHz(i));
  const GROUPS = [[40, 170], [250, 2200], [4200, 14000]] as const;
  const raw = new Float32Array(BANDS), env = new Float32Array(BANDS + 4), past = Array.from({ length: BACK }, () => new Float32Array(BANDS)), flux = new Float32Array(PAST);
  let top = 0, tops = [0, 0, 0], loudest = 0, strongest = 0, since = 9, hit = 0, flashAgo = 9, flashHit = 0, flow = 0, n = 0;
  // How loud a sound gets: up at once, down by half in twenty seconds, so a quiet verse stays quieter than its chorus.
  const peak = (was: number, now: number, dt: number) => Math.max(now, was * fall(dt, 29));
  const follow = (i: number, v: number, dt: number, down: number) => (env[i] = v > env[i] ? v + (env[i] - v) * fall(dt, 0.012) : v + (env[i] - v) * fall(dt, down));

  return {
    restart() { env.fill(0); past.forEach((p) => p.fill(0)); flux.fill(0); since = 9; hit = 0; flashAgo = 9; flashHit = 0; flow = 0; n = 0; },
    hear(win, dt, out, at = 0) {
      let sum = 0;
      for (let i = 0; i < WINDOW; i++) { sum += win[i] * win[i]; cut[i] = win[i] * HANN[i]; }
      const rms = Math.sqrt(sum / WINDOW);
      spectrum(cut, power, re, im);
      // Music gets quieter as it gets higher; the tilt evens that out, so highs move as much as bass.
      for (let i = 0; i < BANDS; i++) raw[i] = Math.sqrt(between(edges[i], edges[i + 1])) * (edges[i] / 200) ** 0.35;
      loudest = peak(loudest, rms, dt);
      top = peak(top, raw.reduce((a, b) => Math.max(a, b), 0), dt);
      const heard = rms > 0.0015, floor = Math.max(top, 0.004);
      out[at + LOUD] = follow(BANDS, heard ? Math.min(1, rms / Math.max(loudest, 0.01)) : 0, dt, 0.25);
      GROUPS.forEach(([a, b], k) => {
        const v = Math.sqrt(between(a, b)) * (a / 200) ** 0.35;
        tops[k] = peak(tops[k], v, dt);
        // A group that is missing from the sound (a voice has no bass) stays still instead of being turned up.
        out[at + BASS + k] = follow(BANDS + 1 + k, heard ? Math.min(1, v / Math.max(tops[k], floor * 0.2)) ** 1.3 : 0, dt, [0.16, 0.2, 0.09][k]);
      });
      for (let i = 0; i < BANDS; i++) out[at + 8 + i] = follow(i, heard ? Math.min(1, raw[i] / floor) ** 0.75 : 0, dt, 0.14);

      // A beat is a sudden rise across the bands, bass first, that stands out from the last second.
      let rise = 0;
      const before = past[n % BACK];
      for (let i = 0; i < BANDS; i++) {
        const now = Math.log1p((raw[i] / floor) * 12);
        rise += Math.max(0, now - before[i]) * (edges[i] < 180 ? 3 : 0.6);
        before[i] = now;
      }
      const known = Math.min(n, PAST);
      let mean = 0, spread = 0;
      for (let i = 0; i < known; i++) mean += flux[i] / known;
      for (let i = 0; i < known; i++) spread += (flux[i] - mean) ** 2 / known;
      flux[n % PAST] = rise;
      n++;
      strongest = Math.max(rise, strongest * fall(dt, 6));
      since += dt; flashAgo += dt;
      const beat = heard && since >= BEAT_GAP && rise > 4 && rise > mean + 1.6 * Math.sqrt(spread) && rise > strongest * 0.32;
      if (beat) {
        since = 0; hit = Math.min(1, 0.35 + 0.65 * (rise / strongest));
        if (flashAgo >= FLASH_GAP) { flashAgo = 0; flashHit = hit; }
      }
      flow += dt * (0.25 + 0.9 * out[at + LOUD] + 0.6 * out[at + BASS]);
      out[at + SINCE] = since; out[at + HIT] = hit; out[at + FLASH] = flashHit * Math.exp(-flashAgo * 6); out[at + FLOW] = flow;
      return beat;
    },
  };
}

/** Beats a minute between 70 and 180, from the commonest gap between beats. Null when the gaps agree on nothing. */
export function tempo(beats: number[]): number | null {
  if (beats.length < 8) return null;
  const votes = new Map<number, number>();
  let all = 0;
  for (let i = 0; i < beats.length; i++) for (let k = 1; k <= 4 && i + k < beats.length; k++) {
    let bpm = 60 / (beats[i + k] - beats[i]);
    if (bpm < 20) continue;
    while (bpm < 70) bpm *= 2;
    while (bpm >= 180) bpm /= 2;
    const at = Math.round(bpm);
    // Neighbours count most: two and four beats apart would vote for half the tempo.
    all += 1 / k;
    for (const d of [-1, 0, 1]) votes.set(at + d, (votes.get(at + d) ?? 0) + (d ? 0.6 : 1) / k);
  }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] > all * 0.3 ? best[0] : null;
}

/** Hears a whole song (one channel). Each frame's window sits around its own moment, so motion lands on the sound and not after it. */
export function analyse(mono: Float32Array, sampleRate: number): Track {
  const length = mono.length / sampleRate, frames = Math.max(1, Math.ceil(length * RATE)), data = new Float32Array(frames * STRIDE), win = new Float32Array(WINDOW), ear = createListener(sampleRate), beats: number[] = [];
  const cut = (f: number) => {
    const from = Math.round((f / RATE) * sampleRate) - WINDOW / 2;
    for (let i = 0; i < WINDOW; i++) win[i] = mono[from + i] ?? 0;
    return win;
  };
  // Hear the first ten seconds once to learn how loud it gets, or the first quiet note would fill the screen.
  for (let f = 0; f < Math.min(frames, RATE * 10); f++) ear.hear(cut(f), 1 / RATE, data, f * STRIDE);
  ear.restart();
  for (let f = 0; f < frames; f++) if (ear.hear(cut(f), 1 / RATE, data, f * STRIDE)) beats.push(f / RATE);
  return { data, length, beats, bpm: tempo(beats) };
}

/** The frame at `t` seconds, between its two neighbours. */
export function frameAt(track: Pick<Track, "data">, t: number, out = new Float32Array(STRIDE)): Float32Array {
  const last = track.data.length / STRIDE - 1, x = Math.max(0, Math.min(last, t * RATE)), a = Math.floor(x), b = Math.min(last, a + 1), k = x - a, d = track.data;
  for (let i = 0; i < STRIDE; i++) out[i] = d[a * STRIDE + i] + (d[b * STRIDE + i] - d[a * STRIDE + i]) * k;
  // The clock since the beat jumps back to zero; halfway between two frames it is one or the other.
  const near = d[b * STRIDE + SINCE] < d[a * STRIDE + SINCE] ? (k < 0.5 ? a : b) : -1;
  if (near >= 0) for (const i of [SINCE, HIT, FLASH]) out[i] = d[near * STRIDE + i];
  return out;
}

/** Samples of the last few seconds' loudness and bass that the record scene cuts into its grooves; newest first. */
export const HISTORY = 256;
export function historyAt(track: Pick<Track, "data">, t: number, out = new Float32Array(HISTORY * 2)): Float32Array {
  const last = track.data.length / STRIDE - 1, x = Math.min(last, t * RATE);
  for (let i = 0; i < HISTORY; i++) {
    const f = Math.floor(x) - i;
    out[i * 2] = f < 0 ? 0 : track.data[f * STRIDE + LOUD];
    out[i * 2 + 1] = f < 0 ? 0 : track.data[f * STRIDE + BASS];
  }
  return out;
}

/** The calmer picture for people who asked their device for less motion: small moves, no flash. */
export function calm(frame: Float32Array): Float32Array {
  for (const i of [BASS, MID, HIGH, HIT]) frame[i] *= 0.3;
  for (let i = 8; i < STRIDE; i++) frame[i] *= 0.45;
  frame[FLASH] = 0; frame[FLOW] *= 0.25;
  return frame;
}

/** The part of a song a clip of `seconds` takes when the playhead is at `from`: whole when it can be, never past the end. */
export function clipOf(length: number, from: number, seconds: number): { from: number; seconds: number } {
  const s = Math.min(seconds, length);
  return { from: Math.max(0, Math.min(from, length - s)), seconds: s };
}
