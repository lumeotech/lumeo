import assert from "node:assert/strict";
import { test } from "node:test";
import { X_GIF, buildPalette, estimateFrames, estimateGif, exportName, gifAdvice, gifDelays, gifSize, gifWriter, lzw } from "../src/lib/design/gif.ts";
import { STICKERS, STICKER_SECONDS, TELEGRAM, animatedWebp, lostOn, stickerBox, stickerPose } from "../src/lib/design/sticker.ts";

/** A plain LZW decoder, written from the GIF89a spec, to read back what the encoder wrote. */
function unlzw(data: Uint8Array, min: number): number[] {
  const clear = 1 << min, out: number[] = [];
  let dict: number[][] = [], size = min + 1, prev: number[] | null = null, acc = 0, bits = 0, at = 0;
  const reset = () => { dict = Array.from({ length: clear + 2 }, (_, i) => [i]); size = min + 1; prev = null; };
  reset();
  for (;;) {
    while (bits < size) { assert.ok(at < data.length, "the stream ends with its end code"); acc |= data[at++] << bits; bits += 8; }
    const code = acc & ((1 << size) - 1);
    acc >>>= size; bits -= size;
    if (code === clear) { reset(); continue; }
    if (code === clear + 1) return out;
    const e: number[] = code < dict.length ? dict[code] : [...prev!, prev![0]];
    for (const v of e) out.push(v); // an entry can be thousands long: no spread into push
    if (prev && dict.length < 4096) { dict.push([...prev, e[0]]); if (dict.length === 1 << size && size < 12) size++; }
    prev = e;
  }
}

/** Reads a GIF into full RGBA frames, as a browser would show them. */
function read(gif: Uint8Array) {
  const u16 = (i: number) => gif[i] | (gif[i + 1] << 8), width = u16(6), height = u16(8), depth = (gif[10] & 7) + 1;
  assert.equal(String.fromCharCode(...gif.subarray(0, 6)), "GIF89a");
  const table = gif.subarray(13, 13 + (3 << depth));
  let i = 13 + (3 << depth), loop = false, gce = { dispose: 0, delay: 0, clear: -1 };
  let screen = new Uint8Array(width * height * 4);
  const frames: { px: Uint8Array; delay: number }[] = [];
  const blocks = () => { const out: number[] = []; while (gif[i]) { const n = gif[i++]; for (let k = 0; k < n; k++) out.push(gif[i++]); } i++; return Uint8Array.from(out); };
  while (gif[i] !== 0x3b) {
    if (gif[i] === 0x21) {
      const label = gif[i + 1]; i += 2;
      if (label === 0xf9) { gce = { dispose: (gif[i + 1] >> 2) & 7, delay: u16(i + 2), clear: gif[i + 1] & 1 ? gif[i + 4] : -1 }; blocks(); }
      else { loop ||= label === 0xff; blocks(); }
      continue;
    }
    assert.equal(gif[i], 0x2c);
    const [x, y, w, h] = [u16(i + 1), u16(i + 3), u16(i + 5), u16(i + 7)], min = gif[i + 10];
    i += 11;
    const px = unlzw(blocks(), min);
    assert.equal(px.length, w * h);
    px.forEach((v, k) => { if (v !== gce.clear) screen.set([table[v * 3], table[v * 3 + 1], table[v * 3 + 2], 255], ((y + ((k / w) | 0)) * width + x + (k % w)) * 4); });
    frames.push({ px: screen.slice(), delay: gce.delay });
    if (gce.dispose === 2) screen = new Uint8Array(width * height * 4);
  }
  return { width, height, loop, frames };
}

const picture = (w: number, h: number, at: (x: number, y: number) => number[]) => {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(x, y); out.set([...c, c.length < 4 ? 255 : 0].slice(0, 4), (y * w + x) * 4); }
  return out;
};

test("LZW reads back what it wrote: runs, noise past the 4096-code restart, every code size", () => {
  let s = 1;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 16);
  for (const min of [2, 4, 8]) for (const n of [1, 2, 300, 5000, 40_000]) {
    const noise = Uint8Array.from({ length: n }, () => rnd() % (1 << min)), runs = Uint8Array.from({ length: n }, (_, i) => ((i / 97) | 0) % (1 << min));
    for (const px of [noise, runs, new Uint8Array(n)]) assert.deepEqual(unlzw(lzw(px, min), min), [...px]);
  }
  // Every length near the points where codes grow a bit, where an off-by-one hides.
  for (let n = 1; n < 1100; n++) { const px = Uint8Array.from({ length: n }, () => rnd() & 3); assert.deepEqual(unlzw(lzw(px, 2), 2), [...px], `${n} pixels`); }
});

test("the palette keeps the kit's flat colors exactly and follows a ramp closely", () => {
  const px = picture(320, 180, (x, y) => (y < 60 ? [0x11, 0x18, 0x27] : y < 90 ? [0xff, 0x7a, 0x1a] : [x % 256, (x * 2 + y) % 256, y]));
  const p = buildPalette([px]);
  assert.ok(p.colors.length <= 255);
  assert.ok(p.colors.slice(0, p.exact).includes(0x111827) && p.colors.slice(0, p.exact).includes(0xff7a1a));
  const gif = gifWriter(320, 180, p); gif.add(px, 8);
  const out = read(gif.finish()).frames[0].px;
  let off = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (i < 320 * 90 * 4) assert.deepEqual([...out.subarray(i, i + 3)], [...px.subarray(i, i + 3)], "a flat brand area is untouched");
    else off += Math.abs(out[i] - px[i]) + Math.abs(out[i + 1] - px[i + 1]) + Math.abs(out[i + 2] - px[i + 2]);
  }
  assert.ok(off / (320 * 90 * 3) < 9, `average error ${off / (320 * 90 * 3)}`);
  assert.deepEqual(buildPalette([new Uint8ClampedArray(16)]).colors, [0], "nothing visible still gives a palette");
  assert.equal(buildPalette([picture(4, 1, (x) => [x, 0, 0])]).colors.length, 4, "few colors are all kept");
});

test("a small logo keeps its colors beside a large soft background, over many frames", () => {
  const W = 608, H = 1080, logo = (x: number, y: number) => x >= 40 && x < 100 && y >= 80 && y < 100;
  const px = picture(W, H, (x, y) => (logo(x, y) ? [255 - 2 * (x - 40), 3 * (x - 40), 4 * (x - 40)] : [20 + (x * 90) / W, 10 + (y * 60) / H, 10 + ((x + y) * 50) / (W + H)]));
  const g = gifWriter(W, H, buildPalette(Array(17).fill(px)));
  g.add(px, 8);
  const out = read(g.finish()).frames[0].px;
  let off = 0;
  for (let y = 80; y < 100; y++) for (let x = 40; x < 100; x++) for (let c = 0; c < 3; c++) off += Math.abs(out[(y * W + x) * 4 + c] - px[(y * W + x) * 4 + c]);
  assert.ok(off / 3600 < 6, `average error ${off / 3600}`);
});

test("a GIF plays every frame as drawn, loops, and lengthens a held frame instead of storing it again", () => {
  const frame = (x0: number) => picture(40, 30, (x, y) => (x >= x0 && x < x0 + 8 && y > 4 && y < 12 ? [255, 120, 0] : [10, 20, 40]));
  const list = [frame(0), frame(5), frame(5), frame(5), frame(20)], delays = gifDelays(5, 12);
  const g = gifWriter(40, 30, buildPalette(list));
  list.forEach((f, i) => g.add(f, delays[i]));
  const out = read(g.finish());
  assert.equal(out.loop, true);
  assert.deepEqual([out.width, out.height, out.frames.length], [40, 30, 3]);
  [list[0], list[1], list[4]].forEach((f, i) => assert.deepEqual([...out.frames[i].px], [...f]));
  assert.deepEqual(out.frames.map((f) => f.delay), [delays[0], delays[1] + delays[2] + delays[3], delays[4]]);
});

test("a see-through GIF clears each frame before the next, and an empty moment is empty", () => {
  const dot = (x0: number) => picture(20, 10, (x, y) => (x >= x0 && x < x0 + 4 && y < 5 ? [0, 200, 90] : [0, 0, 0, 0]));
  const list = [dot(0), dot(30), dot(9)], g = gifWriter(20, 10, buildPalette(list), { transparent: true });
  list.forEach((f) => g.add(f, 5));
  const out = read(g.finish());
  assert.equal(out.frames.length, 3);
  list.forEach((f, i) => assert.deepEqual([...out.frames[i].px], [...f]));
});

test("sizes, times and names", () => {
  assert.deepEqual(gifSize(1920, 1080, 800), { width: 800, height: 450 });
  assert.deepEqual(gifSize(1080, 1920, 800), { width: 608, height: 1080 }, "a story stays inside what X takes");
  for (const fps of [10, 12, 15]) { const d = gifDelays(fps * 7, fps); assert.equal(d.reduce((a, b) => a + b, 0), 700); assert.ok(d.every((x) => x >= 6)); }
  assert.equal(exportName("Lumeo sample", { width: 800, height: 450 }, "video", "gif"), "lumeo-sample-800x450-video.gif");
  assert.equal(exportName("日本", { width: 1, height: 1 }, "video", "gif"), "kit-1x1-video.gif");
});

test("the size estimate is close to the file, and says what to change over X's limits", () => {
  const W = 120, H = 80, n = 60;
  // Moves for half its length, then holds, as a scene does.
  const list = Array.from({ length: n }, (_, f) => { const t = Math.min(f, n / 2); return picture(W, H, (x, y) => ((x - t * 3) ** 2 + (y - 40) ** 2 < 400 ? [(x * 5) % 256, 90, (y * 3) % 256] : [12, 16, 30])); });
  const g = gifWriter(W, H, buildPalette(list));
  list.forEach((f) => g.add(f, 8));
  const real = g.finish().length, guess = estimateGif(W, H, n, list[0], estimateFrames(n).map((i) => [list[i - 1], list[i]]));
  assert.ok(Math.abs(guess / real - 1) < 0.25, `${guess} for ${real}`);
  assert.deepEqual(estimateFrames(1), []);
  assert.equal(estimateGif(W, H, 1, list[0], []), (() => { const one = gifWriter(W, H, buildPalette([list[0]])); one.add(list[0], 8); return one.finish().length; })());

  const base = { frames: 120, width: 800, seconds: 10, fps: 12 };
  assert.equal(gifAdvice({ ...base, bytes: X_GIF.bytes }), null);
  assert.match(gifAdvice({ ...base, bytes: 18_000_000 })!, /Try 640 px, or a video of 7 s or less/);
  assert.match(gifAdvice({ ...base, bytes: 90_000_000 })!, /Try a video of 1 s or less/);
  assert.match(gifAdvice({ ...base, bytes: 1, frames: 400 })!, /350.*29 s, or use 10 fps/);
});

test("stickers: every loop starts and ends at rest, inside the square, and within Telegram's length", () => {
  const rest = { scale: 1, from: 0, to: 1, band: 0, glint: null, turn: 0 };
  for (const k of STICKERS) {
    assert.ok(STICKER_SECONDS[k] <= TELEGRAM.seconds);
    assert.deepEqual(stickerPose(k, 0), rest);
    for (const aspect of [0.4, 1, 4]) for (let f = 0; f < 90; f++) {
      const p = stickerPose(k, (f / 90) * STICKER_SECONDS[k]), b = stickerBox(aspect);
      assert.ok(Math.abs(b.w / b.h - aspect) < 1e-9, "the logo keeps its own ratio");
      assert.ok(Math.max(b.w, b.h) * p.scale <= 512 && Math.abs(p.turn) <= 1 && p.from >= 0 && p.to <= 1);
    }
    const last = stickerPose(k, STICKER_SECONDS[k] - 1 / 30);
    assert.ok(Math.abs(last.scale - 1) < 0.02 && Math.abs(last.turn) < 0.1 && last.from === 0 && last.to > 0.95);
  }
  const ink = (hex: string) => [{ hex, share: 1 }];
  assert.deepEqual(lostOn(ink("#FFFFFF")), ["light"]);
  assert.deepEqual(lostOn(ink("#101820")), ["dark"]);
  assert.deepEqual(lostOn(ink("#FF6A00")), []);
});

test("the animated WebP keeps each picture's chunks, padded, in frames of the right size and time", () => {
  const still = (...chunks: [string, number[]][]) => {
    const body = chunks.flatMap(([n, d]) => [...Buffer.from(n), d.length, 0, 0, 0, ...d, ...(d.length & 1 ? [0] : [])]);
    return Uint8Array.from([...Buffer.from("RIFF"), body.length + 4, 0, 0, 0, ...Buffer.from("WEBP"), ...body]);
  };
  const out = Buffer.from(animatedWebp([{ ms: 40, still: still(["VP8X", Array(10).fill(9)], ["ALPH", [1, 2, 3]], ["VP8 ", [4, 5, 6, 7]]) }, { ms: 40, still: still(["VP8L", [8, 9]]) }], 512, 300));
  assert.equal(out.readUInt32LE(4), out.length - 8);
  const seen: string[] = [];
  for (let at = 12; at < out.length; ) {
    const name = out.toString("latin1", at, at + 4), size = out.readUInt32LE(at + 4);
    seen.push(name);
    if (name === "VP8X") assert.deepEqual([out[at + 8] & 0x12, out.readUIntLE(at + 12, 3), out.readUIntLE(at + 15, 3)], [0x12, 511, 299]);
    if (name === "ANMF") { assert.deepEqual([out.readUIntLE(at + 14, 3), out.readUIntLE(at + 17, 3), out.readUIntLE(at + 20, 3)], [511, 299, 40]); seen.push(out.toString("latin1", at + 24, at + 28)); }
    at += 8 + size + (size & 1);
  }
  assert.deepEqual(seen, ["VP8X", "ANIM", "ANMF", "ALPH", "ANMF", "VP8L"]);
  assert.throws(() => animatedWebp([{ ms: 40, still: Uint8Array.from(Buffer.from("not a webp picture at all")) }], 1, 1), /WebP/);
});
