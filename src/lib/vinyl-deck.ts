/**
 * The sound of the deck, for an AudioWorklet: it plays the side from wherever the needle is, at whatever speed the disc
 * turns, back as well as forward. It runs on the sound thread, sample by sample, so a scratch follows the hand and never
 * clicks. While a hand holds the disc it runs after `want`, the sample the hand has brought under the needle.
 */
export type DeckMessage = { pos?: number; want?: number; rate?: number; held?: boolean; down?: boolean; close?: boolean; put?: { track: number; sound: Float32Array[] } };

/** The hand can turn the disc this many times faster than the motor before the needle falls behind. */
export const FASTEST = 8;
export const DECK = `registerProcessor("deck", class extends AudioWorkletProcessor {
  constructor(o) {
    super(); Object.assign(this, o.processorOptions, { sounds: [], pos: 0, want: 0, rate: 0, aim: 0, held: false, level: 0, down: false, tick: 0, gone: false, on: 0 });
    this.port.onmessage = ({ data: d }) => {
      if (d.pos !== undefined) this.pos = this.want = d.pos;
      if (d.want !== undefined) this.want = d.want;
      if (d.rate !== undefined) this.aim = d.rate;
      if (d.held !== undefined) { this.held = d.held; if (d.held && d.want === undefined) this.want = this.pos; }
      if (d.down !== undefined) this.down = d.down;
      if (d.put) this.sounds[d.put.track] = d.put.sound;
      if (d.close) this.gone = true;
    };
  }
  seg() { const s = this.segs; let i = this.on; while (i && this.pos < s[i].from) i--; while (i < s.length - 1 && this.pos >= s[i + 1].from) i++; this.on = i; return s[i]; }
  process(_, [out]) {
    const L = out[0], R = out[1] || out[0], n = L.length;
    for (let i = 0; i < n; i++) {
      const go = this.held ? Math.max(-${FASTEST}, Math.min(${FASTEST}, (this.want - this.pos) / 1100)) : this.aim;
      this.rate += (go - this.rate) * (this.held ? 0.02 : 0.0008);
      this.pos = Math.max(0, Math.min(this.total, this.pos + this.rate));
      this.level += ((this.down ? Math.min(1, Math.abs(this.rate) * 2.2) : 0) - this.level) * 0.004;
      const g = this.seg(), s = g.track < 0 ? null : this.sounds[g.track];
      if (!s || this.level < 1e-4 || this.pos >= this.total) { L[i] = R[i] = 0; continue; }
      const m = this.loops[g.track], x = (this.pos - g.from) % m, k = Math.floor(x), f = x - k, a = (k + m - 1) % m, b = k % m, c = (k + 1) % m, d = (k + 2) % m;
      for (let e = 0; e < 2; e++) { const w = s[e], A = w[a], B = w[b], C = w[c], D = w[d]; (e ? R : L)[i] = this.level * (B + 0.5 * f * (C - A + f * (2 * A - 5 * B + 4 * C - D + f * (3 * (B - C) + D - A)))); }
    }
    if ((this.tick += n) > 700) { this.tick = 0; this.port.postMessage([this.pos, this.rate]); }
    return !this.gone;
  }
});`;
