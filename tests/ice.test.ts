import assert from "node:assert/strict";
import { test } from "node:test";
import { blockOf, cleanFreeze, countdown, DENSITY, DEPTH, gone, iceLink, lastsAt, momentAt, momentIn, puddleEdge, readIceLink, sayMoment, sight, toLogo, untilNext, waterOf } from "../src/lib/ice.ts";
import { markOf } from "../src/lib/logo-mark.ts";

// A ring with a bar through it: a hole, a corner and a thin part.
const S = 300, rgba = new Uint8ClampedArray(S * S * 4);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = Math.hypot(x - 150, y - 150); if ((r < 148 && r > 90) || Math.abs(x - 150) < 20) rgba.set([20, 60, 200, 255], (y * S + x) * 4); }
const block = blockOf(markOf({ w: S, h: S, rgba }, ["#143CC8"]));

test("whole at the start, gone at the end, and not a moment before", () => {
  assert.deepEqual(momentAt(block, 0), { level: 0, melted: 0, sunk: 0, puddle: 0 });
  assert.equal(momentAt(block, 1).melted, 1);
  assert.equal(momentAt(block, 1).level, 1);
  assert.ok(momentAt(block, 0.999).melted < 1);
  const a = Date.UTC(2026, 11, 30, 10), b = Date.UTC(2027, 0, 1, 14);
  assert.equal(gone(a, b, a - 5), 0); assert.equal(gone(a, b, b), 1); assert.equal(gone(a, b, b + 9e9), 1); assert.ok(gone(a, b, b - 1) < 1);
});
test("the ice never grows back", () => {
  let last = momentAt(block, 0);
  for (let i = 1; i <= 2000; i++) { const m = momentAt(block, i / 2000); assert.ok(m.level >= last.level && m.melted >= last.melted && m.puddle >= last.puddle && m.sunk >= last.sunk, `step ${i}`); last = m; }
});
test("corners go before edges, edges before faces, the logo's skin last", () => {
  const { half: x, tall: y, thick: z } = block, in_ = 0.05;
  const corner = lastsAt(block, -x + in_, y - in_, z - in_), edge = lastsAt(block, -x + in_, y * 0.5, z - in_), face = lastsAt(block, -x + in_, y * 0.5, 0);
  assert.ok(corner < edge && edge < face, `${corner} ${edge} ${face}`);
  assert.ok(lastsAt(block, 0, block.tall / 2, block.deep + 0.004) > 0.9);
});
test("melting is quickest when the surface is biggest", () => {
  const lost = (t: number) => momentAt(block, t + 0.05).melted - momentAt(block, t).melted;
  assert.ok(lost(0.05) > lost(0.85) * 1.2);
});
test("the puddle holds what has melted", () => {
  // The ice left at a moment, counted afresh at random points, against the puddle's area times its depth.
  const N = 400000; let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const t of [0.2, 0.5, 0.8]) {
    const m = momentAt(block, t);
    let left = 0, all = 0;
    for (let i = 0; i < N; i++) { const x = (2 * rnd() - 1) * block.half, y = rnd() * block.tall, z = (2 * rnd() - 1) * block.thick; if (toLogo(block, x, y, z) <= 0) continue; const v = lastsAt(block, x, y, z); if (v > 0) { all++; if (v > m.level) left++; } }
    let area = 0;
    for (let i = 0; i < 4000; i++) area += (0.5 * (m.puddle * puddleEdge((i / 4000) * 2 * Math.PI)) ** 2 * 2 * Math.PI) / 4000;
    const water = ((all - left) / N) * 4 * block.half * block.tall * block.thick * DENSITY;
    assert.ok(Math.abs(area * DEPTH - waterOf(block, m.melted)) < 1e-6);
    assert.ok(Math.abs(area * DEPTH - water) / water < 0.02, `${t}: ${area * DEPTH} for ${water}`);
  }
});
test("the clock reads in the two units that matter", () => {
  assert.equal(countdown(2 * 864e5 + 4 * 36e5), "2d 04h"); assert.equal(countdown(3 * 36e5 + 9 * 6e4), "3h 09m"); assert.equal(countdown(125e3), "2m 05s"); assert.equal(countdown(-1), "0m 00s");
});
test("one moment, said in every time zone", () => {
  const t = momentIn("2027-01-01", "09:00", "America/New_York");
  assert.equal(t, Date.UTC(2027, 0, 1, 14));
  assert.equal(momentIn("2027-01-01", "15:00", "Europe/Berlin"), t);
  assert.match(sayMoment(t, "America/New_York"), /^Fri, Jan 1, 2027(,| at) 9:00 AM EST$/);
  assert.match(sayMoment(t, "Asia/Tokyo"), /^Fri, Jan 1, 2027(,| at) 11:00 PM/);
  // Summer time, the hour that does not exist, and half-hour zones.
  assert.equal(momentIn("2027-07-01", "09:00", "America/New_York"), Date.UTC(2027, 6, 1, 13));
  assert.equal(momentIn("2027-03-14", "02:30", "America/New_York"), Date.UTC(2027, 2, 14, 7, 30));
  assert.equal(momentIn("2027-01-01", "00:00", "Asia/Kolkata"), Date.UTC(2026, 11, 31, 18, 30));
  assert.ok(Number.isNaN(momentIn("", "09:00", "UTC")));
});
test("a link brings back the same freeze, and a broken one none", () => {
  const f = { start: Date.UTC(2026, 11, 30, 10), end: Date.UTC(2027, 0, 1, 14), words: "Doors open & go" }, u = new URL(iceLink("https://lumeo.technology", f, { packed: "abc-_1" })), back = readIceLink(u.search, u.hash);
  assert.deepEqual(back, { freeze: f, kit: null, packed: "abc-_1" });
  assert.equal(readIceLink(new URL(iceLink("https://x.y", f, { id: "lumeo" })).search, "").kit, "lumeo");
  assert.equal(readIceLink("?from=zz&to=!!", "").freeze, null);
  assert.equal(cleanFreeze({ ...f, end: f.start }), null);
  assert.equal(cleanFreeze({ ...f, words: "  " })?.words, "Out now.");
});
test("a new picture is due exactly when the clock or the ice has moved, and at the end", () => {
  const start = Date.UTC(2026, 11, 30, 10);
  for (const long of [6e4, 36e5 + 5e3, 52 * 36e5, 366 * 864e5]) for (let i = 0; i < 400; i++) {
    const f = { start, end: start + long }, now = start + Math.floor(((i * 0.618034) % 1) * long), wait = untilNext(f, now);
    assert.ok(wait >= 1 && now + wait <= f.end, `${long} ${i} ${wait}`);
    if (wait > 2) assert.equal(sight(f, now + Math.floor(wait) - 1), sight(f, now));
    assert.notEqual(sight(f, now + Math.ceil(wait) + 1), sight(f, now));
  }
  assert.equal(untilNext({ start, end: start + 6e4 }, start + 6e4), Infinity);
  // A week's melt: a few hundred pictures in all, not sixty a second.
  let n = 0; for (let t = start; t < start + 7 * 864e5; t += Math.ceil(untilNext({ start, end: start + 7 * 864e5 }, t))) n++;
  assert.ok(n < 7000, String(n));
});
