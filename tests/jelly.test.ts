import assert from "node:assert/strict";
import { test } from "node:test";
import { FIRM, jellyLink, jellyOf, readJellyLink, sheet, type Jelly } from "../src/lib/jelly.ts";
import { markOf } from "../src/lib/logo-mark.ts";

/** An L 200 pixels tall with a bar 60 wide. */
const ell = () => { const w = 160, h = 200, rgba = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 60 || y > 140) rgba.set([220, 20, 90, 255], (y * w + x) * 4); return markOf({ w, h, rgba }, ["#DC145A"]); };
const mark = ell(), make = (firm?: number, live = false) => jellyOf(mark, firm, live) as Jelly;
const drop = (j: Jelly) => { j.disc = { r: 0.17, half: 0.032, mass: 0.05, at: [-0.25, 0.8, 0.1], go: [0, 0, 0], spin: [3, 0, 1], turn: [1, 0, 0, 0, 0, -1, 0, 1, 0] }; };

test("a slap shakes it and it comes back to its own shape", () => {
  for (const firm of [0, 0.4, 1]) {
    const j = make(firm, firm !== 0.4); j.slap([1.5, -1.5, 0]);
    let most = 0;
    for (let i = 0; i < 30; i++) { j.advance(1 / 60); most = Math.max(most, j.stir()); }
    assert.ok(most > 0.01, `it moves: ${most}`);
    j.advance(6);
    assert.ok(j.stir() < 0.0005, `it settles at firmness ${firm}: ${j.stir()}`);
  }
});

test("its volume stays within a few percent", () => {
  const j = make(); j.slap([2, -2, 1]);
  let low = 9, high = 0;
  for (let i = 0; i < 240; i++) { j.advance(1 / 120); const v = j.volume(); low = Math.min(low, v); high = Math.max(high, v); }
  assert.ok(low > 0.95 && high < 1.05, `${low} to ${high}`);
});

test("a huge poke cannot break it", () => {
  for (const firm of [0, 1]) {
    const j = make(firm, firm === 1); j.poke([-0.2, 0.2, 0], [60, -60, 40], 0.3); j.slap([-30, 30, 0]);
    for (let i = 0; i < 60; i++) { j.advance(1 / 60); assert.ok(Number.isFinite(j.stir()) && j.stir() < 0.6, `stir ${j.stir()}`); }
    j.advance(6);
    assert.ok(j.stir() < 0.002, `back again: ${j.stir()}`);
  }
});

test("a coin bounces off it, and the same drop gives the same motion", () => {
  const run = () => { const j = make(); drop(j); let low = 9, after = 0; for (let i = 0; i < 90; i++) { j.advance(1 / 240); const y = j.disc!.at[1]; if (i < 45 && y < low) { low = y; after = y; } else after = Math.max(after, y); } return { j, low, after }; };
  const a = run(), b = run();
  assert.ok(a.low > 0.05 && a.low < a.j.mould.tall, `sinks into it, not through it: ${a.low}`);
  assert.ok(a.after > a.low + 0.1, `bounces from ${a.low} to ${a.after}`);
  assert.deepEqual(a.j.pos, b.j.pos); assert.deepEqual(a.j.disc, b.j.disc);
});

test("held and let go it springs back; the sheet is zero on the plate", () => {
  const j = make(0.4, true); j.hold([-0.2, 0.25, 0], [0.1, 0.3, 0]); j.advance(0.5);
  const pulled = j.stir(), s = sheet(j), [w, h] = s.size;
  assert.ok(pulled > 0.02, `${pulled}`);
  for (let z = 0; z < s.size[2]; z++) for (let x = 0; x < w; x++) assert.ok(Math.abs(s.data[z * h * w * 4 + x * 4]) < 1e-6);
  j.hold(null); j.advance(6);
  assert.ok(j.stir() < 0.0005);
});

test("the page's coarser jelly moves the same, survives anything and comes to rest", () => {
  for (const firm of [0, 0.4, 0.75]) {
    const a = make(firm), b = make(firm, true); a.slap([1.7, -3.4, 0.8]); b.slap([1.7, -3.4, 0.8]); a.advance(0.2); b.advance(0.2);
    assert.ok(Math.abs(a.stir() / b.stir() - 1) < 0.25, `${a.stir()} and ${b.stir()}`);
    b.poke([-0.2, 0.2, 0], [60, -60, 40], 0.3); b.slap([-30, 30, 0]); b.hold([0.1, 0.1, 0.3], [1.5, 1, -1]);
    for (let i = 0; i < 60; i++) { b.advance(1 / 60); assert.ok(b.stir() < 0.6); }
    b.hold(null); drop(b); b.disc!.fence = 0.62; b.advance(14);
    const d = b.disc!;
    assert.ok(b.stir() < 0.002 && Math.hypot(...d.go) < 0.05, `still again: ${b.stir()}, coin ${Math.hypot(...d.go)}`);
    assert.ok(Math.hypot(d.at[0], d.at[2]) < 0.7, "the coin stays on the plate");
  }
});

test("a link brings back the kit, the flavor and the firmness", () => {
  const u = new URL(jellyLink("https://x.test", { id: "lumeo" }, "clear", 75));
  assert.deepEqual(readJellyLink(u.search, u.hash), { kit: "lumeo", packed: null, flavor: "clear", firm: 75 });
  const p = new URL(jellyLink("https://x.test", { packed: "abc" }, "brand", FIRM));
  assert.equal(p.search, "");
  assert.deepEqual(readJellyLink(p.search, p.hash), { kit: null, packed: "abc", flavor: "brand", firm: FIRM });
  assert.equal(readJellyLink("?firm=999&flavor=mud", "").firm, 100);
  assert.equal(readJellyLink("?firm=-4&flavor=mud", "").firm, FIRM);
});
