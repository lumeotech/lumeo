/**
 * The demo track of /live: sixteen bars of house at 124 BPM, synthesized here note by note, so it is Lumeo's own (no
 * samples, no licensed music). It builds, drops out for two bars and comes back, so every part of a scene gets its
 * turn, and its end runs into its start. Pure: the left and right channels, peak 0.86.
 */
export const DEMO_BPM = 124, DEMO_BARS = 16;
export const DEMO_SECONDS = (DEMO_BARS * 4 * 60) / DEMO_BPM;

export function demoTrack(sr = 44100): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const beat = 60 / DEMO_BPM, n = Math.round(DEMO_SECONDS * sr), L = new Float32Array(n), R = new Float32Array(n), TAU = Math.PI * 2;
  const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
  let seed = 7;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648);
  const made = new Map<string, Float32Array>();
  /** Adds a sound at beat `at`, `dur` seconds long and made once per `key`; what rings past the end wraps to the start, as the track loops. */
  const play = (key: string, at: number, dur: number, v: number, pan: number, f: (t: number) => number) => {
    const from = Math.round(at * beat * sr), len = Math.round(dur * sr), l = v * (1 - Math.max(0, pan)), r = v * (1 + Math.min(0, pan));
    let s = made.get(key);
    if (!s) made.set(key, (s = Float32Array.from({ length: len }, (_, i) => f(i / sr) * Math.min(1, (len - i) / 300))));
    for (let i = 0; i < len; i++) { const k = (from + i) % n; L[k] += s[i] * l; R[k] += s[i] * r; }
  };

  const kick = (at: number) => { let ph = 0; play("kick", at, 0.32, 0.62, 0, (t) => { ph += (46 + 190 * Math.exp(-t * 45)) / sr; return Math.tanh(Math.sin(TAU * ph) * 2.2) * Math.exp(-t * 8.5); }); };
  const clap = (at: number, v = 1) => { let y = 0, z = 0; play("clap", at, 0.24, 0.42 * v, 0.1, (t) => { const x = noise(); y += (x - y) * 0.42; z += (y - z) * 0.09; return (y - z) * (Math.exp(-t * 20) + 0.7 * Math.exp(-Math.abs(t - 0.018) * 260)); }); };
  const hat = (at: number, v: number, long = false) => { let y = 0; play(`hat${long}`, at, long ? 0.2 : 0.06, 0.3 * v, -0.25, (t) => { const x = noise(); y += (x - y) * 0.55; return (x - y) * Math.exp(-t * (long ? 17 : 75)); }); };
  const bass = (at: number, m: number, len: number) => { const f = hz(m); let low = 0; play(`bass${m}/${len}`, at, len * beat, 0.27, 0, (t) => { const saw = 2 * ((f * t) % 1) - 1; low += (saw - low) * (0.03 + 0.12 * Math.exp(-t * 14)); return Math.tanh(low * 1.8 + 0.5 * Math.sin(TAU * f * t)) * Math.min(1, t * 400); }); };
  const stab = (at: number, notes: number[], v: number) => notes.forEach((m, k) => {
    const f = hz(m); let low = 0;
    play(`stab${m}`, at, 0.42, 0.052 * v, (k / 3) * 1.2 - 0.6, (t) => { const s = 2 * ((f * 1.004 * t) % 1) - 1 + 2 * ((f * 0.996 * t + 0.3) % 1) - 1; low += (s - low) * (0.05 + 0.4 * Math.exp(-t * 11)); return low * Math.exp(-t * 7) * Math.min(1, t * 500); });
  });
  /** One bar of a held chord; under the kick it dips on every beat. */
  const pad = (at: number, notes: number[], v: number, ducked: boolean) => notes.forEach((m, k) => {
    const f = hz(m), dur = 4 * beat;
    play(`pad${m}${ducked}`, at, dur, 0.032 * v, (k / 3) * 1.4 - 0.7, (t) => (Math.sin(TAU * f * 1.003 * t) + Math.sin(TAU * f * 0.997 * t) + 0.35 * Math.sin(TAU * f * 2 * t)) * Math.min(1, t * 6, (dur - t) * 6) * (ducked ? 0.25 + 0.75 * Math.min(1, (t % beat) / (beat * 0.55)) : 1));
  });
  const lead = (at: number, m: number, v: number) => { const f = hz(m); for (const [late, g, pan] of [[0, 1, 0.2], [0.75, 0.4, -0.6], [1.5, 0.18, 0.6]]) play(`lead${m}`, at + late, 0.7, 0.13 * v * g, pan, (t) => Math.sin(TAU * f * t + 1.6 * Math.exp(-t * 9) * Math.sin(TAU * f * 3 * t)) * Math.exp(-t * 5) * Math.min(1, t * 700)); };
  const rise = (at: number, beats: number) => { let y = 0; const dur = beats * beat; play("rise", at, dur, 0.16, 0, (t) => { const k = t / dur, x = noise(); y += (x - y) * (0.04 + 0.5 * k * k); return (x - y) * k * k; }); };

  // F minor: Fm9, Db maj7, Ab, Eb. The root, then the chord.
  const CHORDS: [number, number[]][] = [[41, [60, 63, 67, 68]], [37, [60, 61, 65, 68]], [44, [60, 63, 65, 68]], [39, [58, 63, 65, 67]]];
  const TUNE: [number, number][] = [[0, 84], [0.75, 80], [1.5, 79], [2.5, 75], [3.25, 77], [4, 80], [5.5, 79], [6.25, 75], [7, 72]];
  for (let bar = 0; bar < DEMO_BARS; bar++) {
    const at = bar * 4, [root, notes] = CHORDS[Math.floor(bar / 2) % 4], quiet = bar === 8 || bar === 9, full = bar >= 10;
    pad(at, notes, quiet ? 1.7 : 1, !quiet);
    if (!quiet) for (let b = 0; b < 4; b++) kick(at + b);
    if (bar >= 2 && !quiet) { clap(at + 1); clap(at + 3); }
    if (bar >= 4 && !quiet) for (let b = 0; b < 4; b++) { hat(at + b + 0.5, 1, true); hat(at + b + 0.25, 0.5); hat(at + b + 0.75, 0.6); }
    if (bar >= 2 && !quiet) for (const [b, m, len] of [[0.5, 0, 0.4], [1.5, 0, 0.4], [1.75, 12, 0.2], [2.5, 0, 0.4], [3.5, 7, 0.4]]) bass(at + b, root + m, len);
    if (!quiet) for (const [b, v] of [[0, 1], [0.75, 0.7], [1.5, 0.9], [2.75, 0.8], [3.5, 0.6]]) stab(at + b, notes.map((m) => m + (full ? 12 : 0)), (bar < 4 ? 0.8 : 1) * v);
    if (bar % 2 === 0 && (full || quiet || bar >= 6)) for (const [b, m] of TUNE) lead(at + b, m, quiet ? 0.8 : 1);
    // The roll into the drop.
    if (bar === 9) { rise(at - 4, 8); for (let b = 2; b < 4; b += b < 3 ? 0.5 : 0.25) clap(at + b, 0.35 + b * 0.13); }
  }
  let peak = 1e-6;
  for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] * 1.25); R[i] = Math.tanh(R[i] * 1.25); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  for (let i = 0; i < n; i++) { L[i] *= 0.86 / peak; R[i] *= 0.86 / peak; }
  return [L, R];
}
