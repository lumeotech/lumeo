// The three marble drops of IdeaReplyFilm.tsx, worked out once with the site's own engine (src/lib/marbles.ts) and saved
// as compact positions. The fall, the count, the background marble and the rule that colors a marble by the spot it
// lands on are the engine's; the script stops if one position differs from what the page would work out for the same
// settings. The film adds one thing the page does not have: when the marbles are at rest the floor opens in two leaves,
// and the same engine runs on. The last file is the same engine with 60 marbles, for the empty tray of the end card.
// Run: node scripts/idea-reply-bake.mjs
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import * as site from "../../src/lib/marbles.ts";
import { markOf } from "../../src/lib/logo-mark.ts";

const LIB = new URL("../../src/lib/", import.meta.url), OUT = new URL("../public/idea-reply/", import.meta.url);
export const OPEN = 66, SWING = 26, LEAF = 0.012; // engine frames after the floor lets go, frames the leaves swing for
const swap = (s, from, to) => { if (s.split(from).length !== 2) throw new Error("the engine has changed, look again: " + from); return s.replace(from, to); };
let code = readFileSync(new URL("marbles.ts", LIB), "utf8").replace(/from "\.\/(.+?)"/g, (_, f) => `from "${new URL(f, LIB)}"`);
code = swap(code, "n = marbleCount(look)", "n = globalThis.FEW ?? marbleCount(look)");
code = swap(code, "Math.ceil((1 - y0) / cell) + 1", "Math.ceil((2.3 - y0) / cell) + 1");
code = swap(code, "MAX_SECONDS = 14", "MAX_SECONDS = 17");
code = swap(code, "let live = 0, frames = 0, still = 0;", "let live = 0, frames = 0, still = 0, opened = -1;");
code = swap(code, "if (y[i] > 1 - r) wall(i, 0, -1, y[i] - 1 + r);", `if (opened < 0) { if (y[i] > 1 - r) wall(i, 0, -1, y[i] - 1 + r); }
        else if (y[i] > 1 - r * 2) for (const side of [0, 1]) {
          const w = Math.min(1, (f - opened + s / SUB) / ${SWING}) ** 2 * 1.5, px = side ? a - x[i] : x[i], py = y[i] - 1 - ${LEAF}, u = Math.min(a / 2, Math.max(0, px * Math.cos(w) + py * Math.sin(w)));
          const dx = px - u * Math.cos(w), dy = py - u * Math.sin(w), q = dx * dx + dy * dy, reach = r + ${LEAF};
          if (q < reach * reach) { const l = Math.sqrt(q) || 1e-9; wall(i, (side ? -dx : dx) / l, dy / l, reach - l); }
        }`);
code = swap(code, "live === n && t > last + 0.6 ? 0.985", "opened < 0 && live === n && t > last + 0.6 ? 0.985");
code = swap(code, "if (still > 12) break;", "");
code = swap(code, "if (f > (last + 5) * FPS) break;", `if (opened < 0 && (still > 12 || f > (last + 5) * FPS)) { if (globalThis.FEW) break; opened = f + 1; globalThis.REST = frames; } if (opened >= 0 && f >= opened + ${OPEN}) break;`);
const tmp = join(tmpdir(), `idea-reply-engine-${process.pid}.ts`);
writeFileSync(tmp, code);
const film = await import(pathToFileURL(tmp));
rmSync(tmp);

/** A flat mark drawn as pixels: `at(x, y)` names the color at a point, or nothing. */
const draw = (w, h, at) => { const k = 900 / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k), rgba = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = at((x + 0.5) / k, (y + 0.5) / k); if (c) rgba.set([1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(255), (y * W + x) * 4); } return { w: W, h: H, rgba }; };
const TOMATO = "#E2301A", LEMON = "#FFD21A", WHITE = "#FFFFFF", CORAL = "#FF5A3C", COBALT = "#1C46E4";
const dee = (x, y, top, d, w) => y >= top && y < top + d && x >= 0 && (x < w - d / 2 || Math.hypot(x - w + d / 2, y - top - d / 2) < d / 2);
const vee = (x, y) => { const k = Math.abs(x - 0.5) + y * 0.36; return k < 0.5 && k > 0.24; };
const MARKS = {
  // a B made of two Ds
  b: { look: { shape: "square", size: "medium", course: "pegs", seed: 7 }, colors: [TOMATO, COBALT], img: draw(0.74, 1, (x, y) => (dee(x, y, 0, 0.46, 0.66) ? TOMATO : dee(x, y, 0.5, 0.5, 0.74) ? COBALT : null)) },
  // a W made of two Vs that cross
  w: { look: { shape: "wide", size: "medium", course: "pegs", seed: 3 }, colors: [LEMON, WHITE, CORAL], img: draw(1.62, 1, (x, y) => { const p = vee(x, y), q = vee(x - 0.62, y); return p && q ? CORAL : p ? LEMON : q ? WHITE : null; }) },
  // an O that calls out: a ring and an exclamation mark
  o: { look: { shape: "wide", size: "medium", course: "pegs", seed: 12 }, colors: [COBALT, TOMATO], img: draw(1.46, 1, (x, y) => { const r = Math.hypot(x - 0.5, y - 0.5); if (r < 0.5 && r > 0.23) return COBALT; const p = Math.abs(x - 1.31); return (p < 0.15 && y < 0.62 && (y > 0.15 || Math.hypot(p, y - 0.15) < 0.15) && (y < 0.47 || Math.hypot(p, y - 0.47) < 0.15)) || Math.hypot(p, y - 0.845) < 0.15 ? TOMATO : null; }) },
};
const Q = 8000; // saved steps in one height of the window: a tenth of a pixel
mkdirSync(OUT, { recursive: true });
/** Every marble's place in the first frame, then how far it moved, frame after frame; zipped. */
const save = (name, drop) => {
  const { n, frames, track } = drop, out = new Int16Array(n * 2 * frames), q = (k) => (track[k] ? Math.round((track[k] / site.SCALE - 1) * Q) : -9999);
  for (let k = 0; k < out.length; k++) out[k] = q(k) - (k < n * 2 ? 0 : q(k - n * 2));
  const z = gzipSync(Buffer.from(out.buffer), { level: 9 });
  writeFileSync(new URL(`${name}.bin`, OUT), z);
  return z.length;
};
const meta = {};
for (const [name, m] of Object.entries(MARKS)) {
  const real = site.simulate(m.look), mark = markOf(m.img, m.colors), { color, bolder } = site.colorMarbles(real, mark, m.look.shape), drop = film.simulate(m.look), rest = globalThis.REST;
  if (rest !== real.frames || real.track.some((v, k) => v !== drop.track[k])) throw new Error(`${name}: not the page's own fall`);
  // when marbles land, for the music: the first frame a marble comes down to under a fifth of its fastest fall
  const n = drop.n, land = new Array(Math.ceil(rest / 4)).fill(0);
  for (let i = 0; i < n; i++) { let top = 0; for (let f = 1; f < rest; f++) { const v = drop.track[(f * n + i) * 2 + 1] - drop.track[((f - 1) * n + i) * 2 + 1]; if (!drop.track[((f - 1) * n + i) * 2]) continue; if (v > top) top = v; const y = drop.track[(f * n + i) * 2 + 1] / site.SCALE - 1; if (y > 0.02 && v < top * 0.2) { land[(f / 4) | 0]++; break; } } }
  meta[name] = { look: m.look, a: site.SHAPES[m.look.shape].a, n, d: drop.d, rest, frames: drop.frames, colors: mark.colors, neutral: site.neutralFor(mark.colors), color: String.fromCharCode(...[...color].map((c) => 66 + c)), land, bars: site.courseBars("pegs", site.SHAPES[m.look.shape].a) };
  console.log(name, n, "marbles at rest after", (rest / 60).toFixed(2), "s, bolder", bolder, meta[name].colors, meta[name].neutral, (save(name, drop) / 1e6).toFixed(1), "MB");
}
globalThis.FEW = 60;
const few = film.simulate({ ...MARKS.b.look, seed: 21 });
meta.few = { ...meta.b, n: few.n, rest: few.frames, frames: few.frames, land: [], color: "A".repeat(60) };
console.log("few", few.frames, save("few", few));
writeFileSync(new URL("drops.json", OUT), JSON.stringify(meta));
