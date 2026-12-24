import { boundsOf, loopLength, simplify, traceMask, type Loop, type Pt } from "./neon.ts";
import { round } from "./stencil.ts";

/**
 * /scope: a logo as a stereo sound that draws it on an oscilloscope in XY mode (left = x, right = y, up is positive).
 * The logo's outlines are put in an order with short jumps between them, walked at an even speed as one closed trip, and
 * that trip is repeated 50 to 100 times a second. Then the WAV, a reader for any WAV, and the share link. Pure, no browser.
 */

export const RATE = 48000;
/** How long the saved loop is, in seconds: about this, cut to whole trips so it repeats without a click. */
export const SECONDS = 8;
/** The furthest any sample gets from the middle, as a share of full scale. */
export const LEVEL = 0.7;
export const HZ_MIN = 50, HZ_MAX = 100;
const MAX_LOOPS = 40;

export type Sound = { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer>; rate: number };

/**
 * A mask's outlines round (0, 0), y up, no point further than 1 from it. Outlines too short to read on a screen are left
 * out, and counted.
 */
export function outlines(mask: ArrayLike<number>, w: number, h: number): { loops: Loop[]; dropped: number } {
  const all = traceMask(mask, w, h).map((l) => simplify(round(l, 0.75), 0.5)).filter((l) => l.length >= 3).sort((a, b) => loopLength(b) - loopLength(a));
  const total = all.reduce((s, l) => s + loopLength(l), 0), kept = all.filter((l, i) => i < MAX_LOOPS && loopLength(l) >= total * 0.01);
  const b = boundsOf(kept), cx = b.x + b.w / 2, cy = b.y + b.h / 2, far = Math.max(1e-6, ...kept.flat().map((p) => Math.hypot(p.x - cx, p.y - cy)));
  return { loops: kept.map((l) => l.map((p) => ({ x: (p.x - cx) / far, y: (cy - p.y) / far }))), dropped: all.length - kept.length };
}

const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** The same loop with a point at least every `step` along it, so a jump can leave from anywhere. */
const dense = (l: Loop, step: number): Loop => l.flatMap((a, i) => {
  const b = l[(i + 1) % l.length], n = Math.max(1, Math.ceil(gap(a, b) / step));
  return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
});

/**
 * The loops in drawing order, each turned to start where the beam comes in. A loop ends where it started, so only that
 * one point matters: nearest loop first, then each loop's point is moved to where the jump in and the jump out are shortest.
 */
export function route(loops: Loop[]): { loops: Loop[]; jump: number } {
  const left = loops.map((l) => dense(l, 0.05)), order: { l: Loop; at: number }[] = [];
  if (!left.length) return { loops: [], jump: 0 };
  order.push({ l: left.shift()!, at: 0 });
  while (left.length) {
    let best = { d: Infinity, k: 0, from: 0, to: 0 };
    const last = order[order.length - 1], open = order.length === 1;
    left.forEach((l, k) => l.forEach((p, to) => {
      // The first loop has no jump in yet, so it may be left from any of its points.
      for (let from = open ? 0 : last.at; from < (open ? last.l.length : last.at + 1); from++) { const d = gap(last.l[from], p); if (d < best.d) best = { d, k, from, to }; }
    }));
    last.at = best.from;
    order.push({ l: left.splice(best.k, 1)[0], at: best.to });
  }
  const n = order.length, spot = (i: number) => order[(i + n) % n].l[order[(i + n) % n].at];
  if (n > 1) for (let pass = 0; pass < 8; pass++) for (let i = 0; i < n; i++) {
    let best = Infinity, at = order[i].at;
    order[i].l.forEach((p, k) => { const d = gap(spot(i - 1), p) + gap(p, spot(i + 1)); if (d < best) { best = d; at = k; } });
    order[i].at = at;
  }
  return { loops: order.map(({ l, at }) => [...l.slice(at), ...l.slice(0, at)]), jump: n > 1 ? order.reduce((s, _, i) => s + gap(spot(i), spot(i + 1)), 0) : 0 };
}

/** Samples a loop runs on past its own start before the beam jumps, so the filter does not leave a gap there. */
const OVERLAP = 2;

/**
 * One trip round every outline in `n` samples, at an even speed, with one sample's time for each jump. A short filter
 * (a Gaussian about half a sample wide) takes the top off the spectrum: corners keep their shape and jumps do not ring.
 * The trip is centred on its own average, as a sound card would do anyway, and scaled to LEVEL.
 */
export function trip(routed: Loop[], n: number): Pt[] {
  if (!routed.length) return [];
  const over = routed.length > 1 ? OVERLAP : 0, lens = routed.map((l) => loopLength(l)), total = lens.reduce((a, b) => a + b, 0), room = n - over * routed.length;
  const count = lens.map((l) => Math.max(6, Math.floor((l / total) * room)));
  // What rounding left over, or what the smallest loops took, comes from the longest.
  count[lens.indexOf(Math.max(...lens))] += room - count.reduce((a, b) => a + b, 0);
  const pts: Pt[] = [];
  routed.forEach((l, k) => {
    let i = 0, done = 0;
    for (let j = 0; j < count[k] + over; j++) {
      const want = (lens[k] * (j % count[k])) / count[k];
      if (j % count[k] === 0) { i = 0; done = 0; }
      for (;;) {
        const a = l[i], b = l[(i + 1) % l.length], d = gap(a, b);
        if (done + d >= want || i === l.length - 1) { const u = d ? Math.min(1, (want - done) / d) : 0; pts.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }); break; }
        done += d; i++;
      }
    }
  });
  const tap = [-2, -1, 0, 1, 2].map((k) => Math.exp(-(k * k) / (2 * 0.55 * 0.55))), sum = tap.reduce((a, b) => a + b, 0), N = pts.length;
  const soft = pts.map((_, i) => tap.reduce((s, t, k) => { const p = pts[(i + k - 2 + N) % N]; return { x: s.x + (p.x * t) / sum, y: s.y + (p.y * t) / sum }; }, { x: 0, y: 0 }));
  const mx = soft.reduce((s, p) => s + p.x, 0) / N, my = soft.reduce((s, p) => s + p.y, 0) / N, far = Math.max(1e-6, ...soft.map((p) => Math.hypot(p.x - mx, p.y - my)));
  return soft.map((p) => ({ x: ((p.x - mx) / far) * LEVEL, y: ((p.y - my) / far) * LEVEL }));
}

export const MOTIONS = ["still", "rotate", "wobble"] as const;
export type Motion = (typeof MOTIONS)[number];
export const MOTION_NAME: Record<Motion, string> = { still: "Still", rotate: "Rotate", wobble: "Wobble" };

export const tripSamples = (hz: number) => Math.round(RATE / hz);

/** The whole sound: the trip over and over, turned a little further each sample when it moves. Its end meets its start. */
export function makeSound(routed: Loop[], hz: number, motion: Motion, seconds = SECONDS): Sound {
  const one = trip(routed, tripSamples(hz)), n = one.length, L = n * Math.max(1, Math.round((seconds * RATE) / Math.max(1, n))), left = new Float32Array(n ? L : 0), right = new Float32Array(n ? L : 0);
  for (let i = 0; i < left.length; i++) {
    const p = one[i % n], a = (2 * Math.PI * i) / L, turn = motion === "rotate" ? -a : motion === "wobble" ? 0.16 * Math.sin(a * 4) : 0, wide = motion === "wobble" ? 0.86 + 0.14 * Math.cos(a * 6) : 1;
    const c = Math.cos(turn), s = Math.sin(turn), x = p.x * wide;
    left[i] = x * c - p.y * s; right[i] = x * s + p.y * c;
  }
  return { left, right, rate: RATE };
}

/** 16-bit stereo WAV. */
export function wav16({ left, right, rate }: Sound): Uint8Array<ArrayBuffer> {
  const n = left.length, v = new DataView(new ArrayBuffer(44 + n * 4)), text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, n * 4, true);
  const to16 = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, to16(left[i]), true); v.setInt16(46 + i * 4, to16(right[i]), true); }
  return new Uint8Array(v.buffer);
}

/** The most of a file that is read, in seconds: plenty to see what it draws. */
export const READ_SECONDS = 60;

/** The first two channels of a WAV (8, 16, 24 or 32-bit PCM, or 32-bit float), or a line saying why it cannot be drawn. */
export function readWav(file: ArrayBuffer): Sound | string {
  const v = new DataView(file), tag = (at: number) => (at + 4 <= v.byteLength ? String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)) : "");
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return "That is not a WAV file.";
  let fmt: { kind: number; channels: number; rate: number; block: number; bits: number } | null = null, data: { at: number; size: number } | null = null;
  for (let at = 12; at + 8 <= v.byteLength && !data; ) {
    const id = tag(at), size = v.getUint32(at + 4, true), body = at + 8;
    if (id === "fmt " && body + 16 <= v.byteLength) {
      let kind = v.getUint16(body, true);
      if (kind === 0xfffe && size >= 40 && body + 26 <= v.byteLength) kind = v.getUint16(body + 24, true);
      fmt = { kind, channels: v.getUint16(body + 2, true), rate: v.getUint32(body + 4, true), block: v.getUint16(body + 12, true), bits: v.getUint16(body + 14, true) };
    }
    if (id === "data") data = { at: body, size: Math.min(size, v.byteLength - body) };
    at = body + size + (size & 1);
  }
  if (!fmt || !data) return "This WAV file is not complete.";
  const { kind, channels, rate, block, bits } = fmt, bytes = bits / 8, float = kind === 3 && bits === 32;
  if (!float && !(kind === 1 && [8, 16, 24, 32].includes(bits))) return "This kind of WAV cannot be read here. Save it as 16-bit PCM and try again.";
  if (channels < 1 || channels > 32 || block !== channels * bytes || rate < 8000 || rate > 192000) return "This WAV file is damaged.";
  if (channels < 2) return "This WAV is mono. XY mode needs stereo: the left channel is x and the right one is y.";
  const n = Math.min(Math.floor(data.size / block), READ_SECONDS * rate), left = new Float32Array(n), right = new Float32Array(n);
  if (!n) return "This WAV file has no sound in it.";
  const read = (at: number) => {
    const x = float ? v.getFloat32(at, true) : bits === 8 ? (v.getUint8(at) - 128) / 128 : bits === 16 ? v.getInt16(at, true) / 32767 : bits === 24 ? (v.getUint16(at, true) | (v.getInt8(at + 2) << 16)) / 8388607 : v.getInt32(at, true) / 2147483647;
    return Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
  };
  for (let i = 0; i < n; i++) { left[i] = read(data.at + i * block); right[i] = read(data.at + i * block + bytes); }
  return { left, right, rate };
}

/** The furthest a sound gets from the middle, so the screen can show it as big as fits. */
export function reach({ left, right }: Sound): number {
  let far = 0;
  for (let i = 0; i < left.length; i++) far = Math.max(far, left[i] * left[i] + right[i] * right[i]);
  return Math.sqrt(far);
}

export const BEAMS = ["green", "kit"] as const;
export type Beam = (typeof BEAMS)[number];
export const BEAM_NAME: Record<Beam, string> = { green: "Green", kit: "Kit color" };

type Look = { hz: number; motion: Motion; beam: Beam };

/** The share link: a ready-made kit by its id, or an own one packed after the # in /play's format. */
export function scopeLink(origin: string, look: Look, kit: { id: string } | { packed: string }): string {
  const q = new URLSearchParams({ hz: String(look.hz), motion: look.motion, beam: look.beam });
  if ("packed" in kit) return `${origin}/scope?${q}#${kit.packed}`;
  q.set("kit", kit.id);
  return `${origin}/scope?${q}`;
}

/** What a /scope address asks for; anything it does not know falls back to the defaults. */
export function readScopeLink(search: string, hash: string): Look & { kit: string | null; packed: string | null } {
  const q = new URLSearchParams(search), hz = Math.round(Number(q.get("hz"))), motion = q.get("motion") as Motion, beam = q.get("beam") as Beam, packed = hash.replace(/^#/, "");
  return {
    hz: hz >= HZ_MIN && hz <= HZ_MAX ? hz : 75,
    motion: MOTIONS.includes(motion) ? motion : "still",
    beam: BEAMS.includes(beam) ? beam : "green",
    kit: q.get("kit") || null,
    packed: packed.length > 1 ? packed : null,
  };
}
