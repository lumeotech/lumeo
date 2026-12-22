import assert from "node:assert/strict";
import { test } from "node:test";
import jsQRModule from "jsqr";
import { arLink, clampSize, clampTurn, clipType, drift, FINISHES, PHONE_LOGO_BYTES, readArLink, SIZE, swayAt } from "../src/lib/ar.ts";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "../src/lib/game/link.ts";
import { encodeQr, QUIET, qrRuns } from "../src/lib/qr.ts";

const jsQR = ((jsQRModule as unknown as { default?: typeof jsQRModule }).default ?? jsQRModule) as typeof jsQRModule;
const ORIGIN = "https://lumeo.technology";

/** A two-color logo: a ring with a bar through it, `side` pixels across. */
const logo = (side: number): Pixels => {
  const rgba = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const u = (x + 0.5) / side - 0.5, v = (y + 0.5) / side - 0.5, r = Math.hypot(u, v), ring = r < 0.46 && r > 0.3, bar = Math.abs(v) < 0.07 && Math.abs(u) < 0.4;
    if (ring || bar) rgba.set(bar ? [255, 122, 26, 255] : [245, 241, 234, 255], (y * side + x) * 4);
  }
  return { w: side, h: side, rgba };
};

/** Reads a QR code drawn `px` pixels a module, as a phone would read a screen. */
function scan(text: string, px: number) {
  const m = encodeQr(text, "L"), side = (m.size + 2 * QUIET) * px, W = side + 40, rgba = new Uint8ClampedArray(W * W * 4).fill(245);
  for (const [x, y, w] of qrRuns(m)) for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < w * px; dx++) { const i = ((20 + y * px + dy) * W + 20 + x * px + dx) * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = 15; }
  return { version: m.version, read: jsQR(rgba, W, W)?.data ?? null };
}

test("ar: a ready-made kit goes to the phone by its id, with the finish", () => {
  const link = arLink(ORIGIN, "holo", { id: "starter_midnight" }), u = new URL(link);
  assert.equal(link, "https://lumeo.technology/ar?look=holo&kit=starter_midnight");
  assert.deepEqual(readArLink(u.search, u.hash), { look: "holo", kit: "starter_midnight", packed: null });
  assert.ok(scan(link, 3).read === link);
});

test("ar: an own kit travels whole in the link, and its QR code reads back from a screen", () => {
  const game = cleanGame({ name: "Ring & Bar", colors: ["#0B0A0A", "#FF7A1A", "#F5F1EA", "#7B3FE4"], display: "display", body: "text", scene: "shader:silk:27" })!;
  const fit = fitLogo(logo, PHONE_LOGO_BYTES), link = arLink(ORIGIN, "liquid", { packed: encodeGame(game, fit.bytes) }), u = new URL(link);
  assert.ok(fit.bytes.length <= PHONE_LOGO_BYTES[1], `${fit.bytes.length} bytes`);
  const want = readArLink(u.search, u.hash);
  assert.equal(want.look, "liquid");
  const back = decodeGame(want.packed!)!;
  assert.deepEqual(back.game.colors, game.colors);
  assert.equal(back.game.name, "Ring & Bar");
  assert.ok(back.logo.w >= 64);
  // A code a phone can still read off a laptop screen at about 3 device pixels a module.
  const { version, read } = scan(link, 3);
  assert.ok(version <= 30, `version ${version} for ${link.length} characters`);
  assert.equal(read, link);
});

test("ar: an address with nothing or nonsense falls back to chrome and the page's own kit", () => {
  assert.deepEqual(readArLink("", ""), { look: "chrome", kit: null, packed: null });
  assert.deepEqual(readArLink("?look=<b>&kit=", "#"), { look: "chrome", kit: null, packed: null });
  for (const f of FINISHES) assert.equal(readArLink(`?look=${f}`, "").look, f);
  assert.equal(arLink(ORIGIN, "chrome", { id: "a b&c" }), "https://lumeo.technology/ar?look=chrome&kit=a%20b%26c");
});

test("ar: size and turn stay in range, whatever a slider or a pinch sends", () => {
  assert.equal(clampSize(9), SIZE.max);
  assert.equal(clampSize(0), SIZE.min);
  assert.equal(clampSize(Number.NaN), 1);
  assert.equal(clampTurn(-4), -1);
  assert.equal(clampTurn(Number.POSITIVE_INFINITY), 0);
  assert.equal(swayAt(3, 0.2, true), 0.2, "no sway for reduced motion");
  for (let t = 0; t < 20; t += 0.37) assert.ok(Math.abs(swayAt(t, 0.95, false)) <= 1);
});

test("ar: turning the phone moves the floating logo the other way, across north too", () => {
  const at = { alpha: 350, beta: 80, gamma: 0 };
  const left = drift(at, { alpha: 10, beta: 80, gamma: 0 }, 0, 10);
  assert.equal(Math.round(left.x), 200, "20° to the left, across 0°, slides it 200 px right");
  assert.ok(left.turn < 0);
  assert.equal(drift(at, { ...at, beta: 90 }, 0, 10).y, 100, "tilted up, it drops");
  assert.equal(drift(at, { ...at, gamma: 10 }, 90, 10).y, -100, "landscape uses the other tilt");
  const still = drift(at, at, 0, 10);
  assert.ok(!still.x && !still.y && !still.turn);
  assert.equal(drift(at, { ...at, alpha: at.alpha + 170 }, 0, 1).turn, -1, "never past its side");
});

test("ar: clips are MP4 where the browser records it, else WebM, else none", () => {
  assert.deepEqual(clipType((t) => t === "video/mp4"), { type: "video/mp4", ext: "mp4" });
  assert.deepEqual(clipType((t) => t.startsWith("video/webm")), { type: "video/webm;codecs=vp9", ext: "webm" });
  assert.equal(clipType(() => false), null);
});
