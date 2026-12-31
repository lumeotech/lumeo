import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast } from "../src/lib/color.ts";
import { clipOf, fieldsOf, frameAt, gifOf, noiseLink, pairsOf, readAt, readNoiseLink, SIZES, SPEEDS, type Grid, type SizeId, type SpeedId } from "../src/lib/noise.ts";

const G: Grid = { cols: 80, rows: 45 }, N = G.cols * G.rows;
const shape = (inside: (x: number, y: number) => boolean) => Uint8Array.from({ length: N }, (_, i) => (inside((i % G.cols) - 40 + 0.5, ((i / G.cols) | 0) - 22) ? 1 : 0));
const LOGOS: Record<string, Uint8Array> = {
  disc: shape((x, y) => Math.hypot(x, y) < 18),
  ring: shape((x, y) => Math.abs(Math.hypot(x, y) - 14) < 4),
  H: shape((x, y) => Math.abs(y) < 18 && Math.abs(x) < 17 && (Math.abs(x) > 7 || Math.abs(y) < 5)),
  slash: shape((x, y) => Math.abs(y) < 19 && Math.abs(x + y * 0.7) < 6),
  stripes: shape((x, y) => Math.abs(y) < 18 && Math.abs(x) < 24 && ((x + 48) % 8) < 4),
};
/** Every pair of neighbors, and whether the outline runs between them. */
const pairs = (m: Uint8Array) => { const on: [number, number][] = [], off: [number, number][] = []; for (let i = 0; i < N; i++) for (const j of [(i + 1) % G.cols ? i + 1 : N, i + G.cols]) if (j < N) (m[i] === m[j] ? off : on).push([i, j]); return { on, off }; };
/** How far a count of fair flips is from the middle, in standard deviations. */
const z = (ones: number, n: number) => (ones - n / 2) / Math.sqrt(n / 4);

test("in one frame every tile shows a flip of its own, whatever the logo", () => {
  for (const m of Object.values(LOGOS)) for (let c = 0; c < G.cols; c += 1 / 3) assert.equal(new Set(Array.from(m, (v, i) => readAt(G, v, i % G.cols, (i / G.cols) | 0, c))).size, N);
});

test("over 4,000 frames the logo leaves no trace: color inside and outside, neighbors, and pairs across the outline", () => {
  // 4000 of each logo, 20,000 in all, were run once and came out the same; that takes half a minute.
  const EACH = 800;
  let n = 0;
  for (const [name, m] of Object.entries(LOGOS)) {
    const { on, off } = pairs(m), sum: Record<string, [number, number]> = { inside: [0, 0], outside: [0, 0], "across the outline": [0, 0], "other neighbors": [0, 0] }, add = (k: string, a: number, b: number) => { sum[k][0] += a; sum[k][1] += b; }, big: Record<string, number> = {};
    for (let seed = 1; seed <= EACH; seed++, n++) {
      const f = frameAt(fieldsOf(G, seed * 7919), m, (seed * 13) % 80 + (seed % 3) / 3), area = m.reduce((a, b) => a + b, 0);
      let i1 = 0, o1 = 0;
      for (let i = 0; i < N; i++) if (m[i]) i1 += f[i]; else o1 += f[i];
      add("inside", i1, area); add("outside", o1, N - area);
      const same = (p: [number, number][]) => p.reduce((a, [i, j]) => a + (f[i] === f[j] ? 1 : 0), 0), a = same(on), b = same(off);
      add("across the outline", a, on.length); add("other neighbors", b, off.length);
      if (Math.abs(z(a, on.length)) > 1.96) big[name] = (big[name] ?? 0) + 1;
    }
    for (const [k, [a, b]] of Object.entries(sum)) { console.log(`${name.padEnd(8)}${k.padEnd(20)}${((a / b) * 100).toFixed(3)}%  z ${z(a, b).toFixed(2)}`); assert.ok(Math.abs(z(a, b)) < 4, `${name}, ${k}`); }
    // One frame in twenty is past 1.96 when nothing but chance is at work.
    assert.ok(Math.abs(big[name] / EACH - 0.05) < 0.03, `${name}: ${big[name]}`);
  }
  assert.equal(n, 5 * EACH);
});

test("told the two logos it could be, a matched filter is at chance from one frame and always right from two", () => {
  // The best a single frame allows: compare how alike neighbors are along each of the two outlines, and each inside's color.
  const names = Object.keys(LOGOS);
  let one = 0, two = 0, n = 0;
  for (let seed = 1; seed <= 4000; seed++, n++) {
    const A = LOGOS[names[seed % 5]], B = LOGOS[names[(seed + 1 + (seed % 4)) % 5]], F = fieldsOf(G, seed * 104729), c = seed % 80, f = frameAt(F, A, c), g = frameAt(F, A, c + 1);
    const cut = (m: Uint8Array) => { const { on } = P.get(m)!; return on.reduce((a, [i, j]) => a + (f[i] === f[j] ? 1 : -1), 0) / Math.sqrt(on.length); };
    if (cut(A) > cut(B)) one++;
    // Two frames: under the right logo every tile's neighbor in the first frame is where the second says it went.
    const fit = (m: Uint8Array) => { let k = 0; for (let i = 0; i < N; i++) { const from = m[i] ? i - 1 : i + 1; if (from >= 0 && from < N) k += f[from] === g[i] ? 1 : 0; } return k; };
    if (fit(A) > fit(B)) two++;
  }
  console.log(`one frame ${((one / n) * 100).toFixed(1)}%, two frames ${((two / n) * 100).toFixed(1)}% of ${n}`);
  assert.ok(Math.abs(z(one, n)) < 4 && two === n);
});
const P = new Map(Object.values(LOGOS).map((m) => [m, pairs(m)]));

test("the picture stays as bright, and a frame changes few tiles at once", () => {
  const F = fieldsOf(G, 3), m = LOGOS.H;
  let last = frameAt(F, m, 0), up = 0, lo = N, hi = 0;
  for (let k = 1; k <= 240; k++) { const f = frameAt(F, m, k / 3), ones = f.reduce((a, b) => a + b, 0); up = Math.max(up, f.reduce((a, v, i) => a + (v && !last[i] ? 1 : 0), 0) / N); lo = Math.min(lo, ones); hi = Math.max(hi, ones); last = f; }
  console.log(`tiles that brighten in one frame: at most ${(up * 100).toFixed(1)}%; bright share ${((lo / N) * 100).toFixed(1)} to ${((hi / N) * 100).toFixed(1)}%`);
  assert.ok(up < 0.12 && hi / lo < 1.1);
});

test("it loops after as many steps as the picture is wide", () => { const F = fieldsOf(G, 9); assert.deepEqual(frameAt(F, LOGOS.ring, 7), frameAt(F, LOGOS.ring, 7 + G.cols)); });

test("a saved clip is whole loops, and its frames fall on every turn of the rows", () => {
  for (const size of Object.keys(SIZES) as SizeId[]) for (const speed of Object.keys(SPEEDS) as SpeedId[]) {
    const c = clipOf(size, speed), g = gifOf(size, speed), frames = c.seconds * c.fps, F = fieldsOf(c.grid, 4), m = new Uint8Array(c.grid.cols * c.grid.rows).fill(1, 0, 900);
    assert.ok(Math.abs(frames - Math.round(frames)) < 1e-6 && c.seconds >= 5 && c.seconds < 30, `${size} ${speed}: ${c.seconds}`);
    assert.deepEqual(frameAt(F, m, (Math.round(frames) / c.fps) * c.rate), frameAt(F, m, 0));
    assert.ok(Number.isInteger(c.grid.cols) && Number.isInteger(c.grid.rows) && g.width <= 640);
    // No frame shows a tile's flip twice at the clip's own times either.
    for (const f of [0, 7, 101]) assert.equal(new Set(Array.from(m, (v, i) => readAt(c.grid, v, i % c.grid.cols, (i / c.grid.cols) | 0, (f / c.fps) * c.rate))).size, m.length);
  }
});

test("a link brings back the setup, and a broken one falls back or says so", () => {
  const s = { size: "large", speed: "fast", colors: ["#2A16C8", "#FF8A1F"], word: "" } as const, back = (u: string) => { const l = new URL(u); return readNoiseLink(l.search, l.hash); };
  assert.deepEqual(back(noiseLink("https://x.y", { ...s, colors: [...s.colors] }, { id: "starter_a" })), { size: "large", speed: "fast", colors: [...s.colors], word: "", kit: "starter_a", packed: null });
  assert.equal(back(noiseLink("https://x.y", { ...s, colors: null, word: "50% ñ" }, { packed: "1.a.b" })).word, "50% ñ");
  assert.equal(back(noiseLink("https://x.y", { ...s, colors: null }, { packed: "1.a.b" })).packed, "1.a.b");
  assert.deepEqual(readNoiseLink("?size=huge&speed=constructor&colors=000000-010101", "#word=%E0%A4%A"), { size: null, speed: "medium", colors: null, word: null, kit: null, packed: null });
  assert.equal(readNoiseLink("", "#word=" + encodeURIComponent("a very long word")).word, "a ver");
});

test("color pairs are far enough apart, the brand's own first", () => {
  assert.deepEqual(pairsOf(["#0B0A0A", "#FF6B35", "#F4F1EA"])[0].includes("#FF6B35"), true);
  for (const c of [["#FFFFFF"], ["#777777", "#7A7A7A"], ["#101010", "#0A0A0A", "#111122"], []]) for (const [a, b] of pairsOf(c)) assert.ok(contrast(a, b) >= 2.2);
});
