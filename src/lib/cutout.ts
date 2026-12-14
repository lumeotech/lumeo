/**
 * Takes a picture's plain background out, so a brand's scene can stand behind the subject: most profile pictures drawn as
 * a set have one flat color there. Null when the background is not one color; a photo then keeps its own.
 */
const NEAR = 26;

/** `rgba` is changed in place: the background goes clear, and its color is taken out of the soft edge. */
export function cutGround(rgba: Uint8ClampedArray, w: number, h: number): boolean {
  // The frame without its bottom, where the shoulders are.
  const rim: number[] = [];
  for (let x = 0; x < w; x++) rim.push(x);
  for (let y = 1; y < h * 0.7; y++) rim.push(y * w, y * w + w - 1);
  if (rim.filter((i) => rgba[i * 4 + 3] < 16).length > rim.length * 0.6) return true; // it came cut out
  const count = new Map<number, number[]>();
  for (const i of rim) { const k = ((rgba[i * 4] >> 4) << 8) | ((rgba[i * 4 + 1] >> 4) << 4) | (rgba[i * 4 + 2] >> 4); count.set(k, [...(count.get(k) ?? []).slice(0, 63), i]); }
  const common = [...count.values()].sort((a, b) => b.length - a.length)[0];
  const ground = [0, 1, 2].map((c) => common.reduce((a, i) => a + rgba[i * 4 + c], 0) / common.length);
  const off = (i: number) => Math.hypot(rgba[i * 4] - ground[0], rgba[i * 4 + 1] - ground[1], rgba[i * 4 + 2] - ground[2]);
  if (rim.filter((i) => off(i) < NEAR).length < rim.length * 0.8) return false;
  const clear = new Uint8Array(w * h), at: number[] = [];
  const go = (i: number) => { if (!clear[i] && off(i) < NEAR) { clear[i] = 1; at.push(i); } };
  for (const i of rim) go(i);
  for (let x = 0; x < w; x++) go((h - 1) * w + x);
  while (at.length) { const i = at.pop()!, x = i % w; if (x > 0) go(i - 1); if (x < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < w * (h - 1)) go(i + w); }
  if (clear.reduce((a, b) => a + b, 0) > w * h * 0.97) return false; // nothing would be left
  // Two pixels next to the cleared part are a mix of the background and the subject just behind them: that gives each its share.
  let edge = [...clear.keys()].filter((i) => clear[i]);
  const mixed: number[] = [], was = rgba.slice();
  for (let ring = 0; ring < 2; ring++) {
    const next: number[] = [];
    for (const i of edge) { const x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !clear[j]) { clear[j] = 2; next.push(j); } }
    edge = next;
    for (const j of next) mixed.push(j);
  }
  const full = mixed.map((i) => {
    let best = i, far = off(i);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = (i % w) + dx, j = i + dy * w + dx; if (x >= 0 && x < w && j >= 0 && j < w * h && clear[j] !== 1 && off(j) > far) { far = off(j); best = j; } }
    return { best, share: off(i) / Math.max(far, 90) };
  });
  clear.forEach((v, i) => { if (v === 1) rgba[i * 4 + 3] = 0; });
  mixed.forEach((i, k) => {
    if (full[k].share > 0.97) return;
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = was[full[k].best * 4 + c];
    rgba[i * 4 + 3] = was[i * 4 + 3] * full[k].share;
  });
  return true;
}
