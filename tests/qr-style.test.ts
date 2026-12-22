import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast, hexToRgb } from "../src/lib/color.ts";
import { alignments, codeFor, dataModules, inkProblems, logoHole, qrInks, QUIET_MODULES, quietInk, readCode, scene, stampPath, toSvg, verdict, type Box, type Inks, type Shape } from "../src/lib/qr-style.ts";
import type { QrMatrix } from "../src/lib/qr.ts";

const LINK = "https://lumeo.technology/hub/acme?ref=poster";
const INKS: Inks = { ground: "#F4F1EA", ink: "#0B0A0A", eye: "#1E3A8A" };
const measure = (t: string, size: number) => t.length * size * 0.6;

/** A ring with nothing at its middle: the worst case for a logo-shaped module. */
const RING = (() => {
  const n = 24, m = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot(x - 11.5, y - 11.5); m[y * n + x] = r > 7 && r < 11 ? 1 : 0; }
  return { m, n };
})();

/**
 * The code as an RGBA image, `px` pixels a module, each pixel the average of 3 × 3 samples (so small sizes blur as a
 * camera would). `hole` leaves the logo's square empty, like the page does.
 */
function raster(m: QrMatrix, px: number, shape: Shape, inks: Inks, hole: Box | null, dirt: ((x: number, y: number) => boolean) | null = null) {
  const side = Math.ceil((m.size + 2 * QUIET_MODULES) * px), rgba = new Uint8ClampedArray(side * side * 4);
  const dark = new Set(dataModules(m, hole).map(([x, y]) => y * 1000 + x)), g = hexToRgb(inks.ground), k = hexToRgb(inks.ink), e = hexToRgb(inks.eye);
  // Alignment patterns are drawn whole, as the page does; one under the logo stays hidden.
  const drawn = alignments(m).filter((b) => !hole || b.x + 5 <= hole.x || b.x >= hole.x + hole.side || b.y + 5 <= hole.y || b.y >= hole.y + hole.side);
  const eyeAt = (x: number, y: number) => {
    for (const [ox, oy] of [[0, 0], [m.size - 7, 0], [0, m.size - 7]]) {
      const a = x - ox, b = y - oy;
      if (a >= 0 && a < 7 && b >= 0 && b < 7) { const d = Math.max(Math.abs(a - 3.5), Math.abs(b - 3.5)); return d >= 2.5 || d < 1.5; }
    }
    return false;
  };
  const sample = (u: number, v: number) => {
    if (dirt?.(u, v)) return k;
    const x = u - QUIET_MODULES, y = v - QUIET_MODULES, cx = Math.floor(x), cy = Math.floor(y);
    if (eyeAt(x, y)) return e;
    const al = drawn.find((b) => x >= b.x && x < b.x + 5 && y >= b.y && y < b.y + 5);
    if (al) { const d = Math.max(Math.abs(x - al.x - 2.5), Math.abs(y - al.y - 2.5)); return d >= 1.5 || d < 0.5 ? k : g; }
    if (!dark.has(cy * 1000 + cx)) return g;
    const fx = x - cx, fy = y - cy;
    if (shape === "square") return k;
    if (shape === "round") return Math.hypot(fx - 0.5, fy - 0.5) < 0.46 ? k : g;
    const r = Math.hypot(fx - 0.5, fy - 0.5), ring = RING.m[Math.min(RING.n - 1, Math.floor(fy * RING.n)) * RING.n + Math.min(RING.n - 1, Math.floor(fx * RING.n))];
    return ring || r < 0.22 ? k : g;
  };
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const acc = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const c = sample((x + (i + 0.5) / 3) / px, (y + (j + 0.5) / 3) / px); acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; }
    const o = (y * side + x) * 4;
    rgba[o] = acc[0] / 9; rgba[o + 1] = acc[1] / 9; rgba[o + 2] = acc[2] / 9; rgba[o + 3] = 255;
  }
  return { rgba, side, code: { x: QUIET_MODULES * px, y: QUIET_MODULES * px, module: px, size: m.size } };
}

test("qr-style: a dark kit gets its darkest color on its lightest, eyes in the accent only where they read", () => {
  const lumeo = qrInks(["#0B0A0A", "#FF6B35", "#F4F1EA"], "#FF6B35");
  assert.deepEqual([lumeo.ground, lumeo.ink], ["#F4F1EA", "#0B0A0A"]);
  assert.equal(lumeo.eye, "#0B0A0A", "an orange this light is too faint for the corner eyes");
  assert.equal(qrInks(["#FFFFFF", "#1E3A8A", "#111827"], "#1E3A8A").eye, "#1E3A8A");
  // Two close colors: the ground falls back to white and the code to black.
  const soft = qrInks(["#9CA3AF", "#D1D5DB"], null);
  assert.ok(contrast(soft.ink, soft.ground) >= 4.5);
  assert.deepEqual(inkProblems(lumeo), []);
});

test("qr-style: light-on-dark and faint inks are named, not let through", () => {
  assert.match(inkProblems({ ground: "#0B0A0A", ink: "#F4F1EA", eye: "#F4F1EA" })[0], /lighter than its ground/);
  assert.match(inkProblems({ ground: "#FFFFFF", ink: "#A0A0A0", eye: "#000000" })[0], /2\.\d:1/);
  assert.match(inkProblems({ ground: "#FFFFFF", ink: "#000000", eye: "#C8C8C8" })[0], /corner eyes/);
});

test("qr-style: square, round and logo-shaped modules all read back, the logo hole included, at print and phone sizes", () => {
  const m = codeFor(LINK), hole = logoHole(m);
  assert.equal(m.ecc, "H");
  for (const shape of ["square", "round", "logo"] as Shape[]) for (const px of [24, 8, 3.5]) {
    const r = raster(m, px, shape, INKS, hole);
    assert.equal(readCode(r.rgba, r.side, r.side), LINK, `${shape} at ${px}px a module`);
    assert.equal(quietInk(r.rgba, r.side, r.code, INKS), 0);
  }
});

test("qr-style: the logo hole stays small enough for level H to carry", () => {
  for (const text of ["hi", LINK, "x".repeat(200)]) {
    const m = codeFor(text), hole = logoHole(m), all = dataModules(m, null).length, left = dataModules(m, hole).length;
    assert.ok(hole.side % 2 === 1 && hole.x === (m.size - hole.side) / 2);
    assert.ok(hole.side * hole.side <= m.size * m.size * 0.06, `hole of ${hole.side} on ${m.size}`);
    assert.ok(left < all);
  }
});

test("qr-style: the check catches what a scanner would choke on", () => {
  const m = codeFor(LINK);
  // A logo covering half the code: no decoder gets it back.
  const big = Math.round(m.size * 0.5) | 1, over = raster(m, 6, "square", INKS, { x: (m.size - big) / 2, y: (m.size - big) / 2, side: big });
  assert.equal(readCode(over.rgba, over.side, over.side), null);
  // A bar drawn through the quiet zone.
  const dirty = raster(m, 6, "square", INKS, null, (u, v) => v > 1.5 && v < 2.5 && u > 6 && u < 20);
  assert.ok(quietInk(dirty.rgba, dirty.side, dirty.code, INKS) > 0);
  const good = [{ by: "jsQR", got: LINK }];
  assert.equal(verdict(LINK, INKS, 0, good).ok, true);
  assert.equal(verdict(LINK, INKS, 3, good).ok, false, "dirty quiet zone");
  assert.equal(verdict(LINK, { ...INKS, ink: "#8A8A8A" }, 0, good).ok, false, "decoded, but too faint for many phones");
  assert.equal(verdict(LINK, INKS, 0, [{ by: "jsQR", got: "https://lumeo.technology" }]).ok, false, "read something else");
  assert.equal(verdict(LINK, INKS, 0, [{ by: "jsQR", got: null }]).ok, false);
  assert.equal(verdict(LINK, INKS, 0, []).ok, false, "nothing read it, so nothing passes");
});

test("qr-style: a ring-shaped logo still gets ink at each module's centre", () => {
  const d = stampPath(RING.m, RING.n)!;
  assert.match(d, /a0\.22 0\.22 0 1 1 0\.44 0/);
  assert.equal(stampPath(new Uint8Array(16), 4), null);
});

test("qr-style: layouts keep the code's quiet zone on its plate and write a clean SVG", () => {
  const m = codeFor(LINK), brand = { ground: "#0B0A0A", text: "#F4F1EA", accent: "#FF6B35", name: "Acme <Labs>" };
  const look = { shape: "logo" as Shape, inks: INKS, stamp: stampPath(RING.m, RING.n), logo: { aspect: 1 } };
  for (const layout of ["code", "sticker", "poster"] as const) for (const cta of ["", "Scan to join"]) {
    const sc = scene(layout, m, look, brand, cta, LINK, measure), q = QUIET_MODULES * sc.code.module, side = sc.code.size * sc.code.module;
    assert.ok(sc.code.x - q >= 0 && sc.code.y - q >= 0 && sc.code.x + side + q <= sc.w && sc.code.y + side + q <= sc.h, `${layout} "${cta}"`);
    assert.ok(Number.isInteger(sc.code.module) && sc.code.module >= 8);
    const plate = sc.ops.find((o) => o.k === "rect" && o.fill === INKS.ground && Math.abs(o.x - (sc.code.x - q)) < 0.01);
    assert.ok(plate, "the plate sits exactly on the quiet zone");
    const svg = toSvg(sc, "data:image/png;base64,AAA", { display: "Inter", body: "Inter" });
    assert.ok(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\""));
    assert.equal((svg.match(/<use /g) ?? []).length, dataModules(m, logoHole(m)).length + 3, "one per module, plus the three eyes");
    assert.ok(svg.includes(`<g fill="${INKS.eye}">`) && svg.includes(`fill-rule="evenodd"`), "eyes in their own ink, holes kept");
    if (layout === "poster") assert.ok(svg.includes("Acme &lt;Labs&gt;") && !svg.includes("<Labs>"));
    if (cta) assert.ok(svg.includes(">Scan to join</text>"));
  }
  const bare = scene("code", m, look, brand, "", LINK, measure);
  assert.equal(bare.w, (m.size + 2 * QUIET_MODULES) * bare.code.module);
});
