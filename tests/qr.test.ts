import assert from "node:assert/strict";
import { test } from "node:test";
import jsQRModule from "jsqr";
import { bestSvg, parseRequest, planRequest } from "../src/lib/api/v1.ts";
import { proofTxFromQr, qrHost, regionsFor } from "../src/lib/check.ts";
import { contrast } from "../src/lib/color.ts";
import { autoFix, editables, moveLayer, recheck } from "../src/lib/edit.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type ColorRole, type Kit } from "../src/lib/kit.ts";
import { planLayouts, qrLayerOf, qrModule, type Layout, type QrLayer } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { proofLine, proofUrl } from "../src/lib/proof.ts";
import { QUIET, capacity, encodeQr, qrRuns, type Ecc, type QrMatrix } from "../src/lib/qr.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { layoutToSvg } from "../src/lib/svg.ts";

// jsqr is CommonJS; under Node's ESM loader the function can sit on .default.
const jsQR = ((jsQRModule as unknown as { default?: typeof jsQRModule }).default ?? jsQRModule) as typeof jsQRModule;

const TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const URL_ = proofUrl(TX);

/** A grey image of W × H with the code drawn at (ox, oy), `px` pixels a module, quiet zone included. */
function raster(m: QrMatrix, px: number, opts: { W?: number; H?: number; ox?: number; oy?: number; noise?: number; seed?: number } = {}) {
  const side = (m.size + 2 * QUIET) * px;
  const W = opts.W ?? side + 40, H = opts.H ?? side + 40, ox = opts.ox ?? 20, oy = opts.oy ?? 20;
  let s = opts.seed ?? 7;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const g = new Float32Array(W * H);
  for (let i = 0; i < g.length; i++) g[i] = opts.noise ? 40 + rnd() * 180 : 128; // a busy scene around the tile
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) g[(oy + y) * W + ox + x] = 240; // the light tile
  for (const [x, y, w] of qrRuns(m)) for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < w * px; dx++) g[(oy + y * px + dy) * W + ox + x * px + dx] = 20;
  if (opts.noise) for (let i = 0; i < g.length; i++) g[i] += (rnd() - 0.5) * opts.noise;
  return { g, W, H };
}

/** A 1600 × 900-like scene: smooth glows (like Lumeo's backgrounds) and a little pixel noise. */
type Img = { g: Float32Array; W: number; H: number };
function scene(W: number, H: number, seed: number, noise: number): Img {
  let s = seed;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
  const blobs = Array.from({ length: 5 }, () => [rnd() * W, rnd() * H, 100 + rnd() * 300, rnd() * 200 - 60]);
  const g = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 30;
    for (const [cx, cy, r, a] of blobs) v += a * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
    g[y * W + x] = v + (rnd() - 0.5) * noise;
  }
  return { g, W, H };
}

/** The light tile with the code on it, `px` pixels a module, quiet zone included. */
function stamp(img: Img, m: QrMatrix, px: number, ox: number, oy: number, light = 240, dark = 20) {
  const side = (m.size + 2 * QUIET) * px;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) img.g[(oy + y) * img.W + ox + x] = light;
  for (const [x, y, w] of qrRuns(m)) for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < w * px; dx++) img.g[(oy + y * px + dy) * img.W + ox + x * px + dx] = dark;
}

/** Scaling like a screenshot: a box filter when shrinking, bilinear when enlarging; optionally a crop. */
function resample(img: Img, k: number, x0 = 0, y0 = 0, w0 = img.W, h0 = img.H): Img {
  const w = Math.round(w0 * k), h = Math.round(h0 * k);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // box filter when shrinking (like a browser/phone), bilinear when enlarging
    const sx = x0 + (x + 0.5) / k - 0.5, sy = y0 + (y + 0.5) / k - 0.5;
    if (k < 1) {
      const r = 0.5 / k; let sum = 0, n = 0;
      for (let yy = Math.max(y0, Math.floor(sy - r + 0.5)); yy <= Math.min(y0 + h0 - 1, Math.floor(sy + r + 0.5)); yy++)
        for (let xx = Math.max(x0, Math.floor(sx - r + 0.5)); xx <= Math.min(x0 + w0 - 1, Math.floor(sx + r + 0.5)); xx++) { sum += img.g[yy * img.W + xx]; n++; }
      out[y * w + x] = sum / n;
    } else {
      const cx = Math.min(x0 + w0 - 1.001, Math.max(x0, sx)), cy = Math.min(y0 + h0 - 1.001, Math.max(y0, sy));
      const xi = Math.floor(cx), yi = Math.floor(cy), fx = cx - xi, fy = cy - yi;
      const a = img.g[yi * img.W + xi], b = img.g[yi * img.W + xi + 1], c = img.g[(yi + 1) * img.W + xi], d = img.g[(yi + 1) * img.W + xi + 1];
      out[y * w + x] = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
    }
  }
  return { g: out, W: w, H: h };
}

function dec(img: Img) {
  const rgba = new Uint8ClampedArray(img.W * img.H * 4);
  for (let i = 0; i < img.g.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = img.g[i]; rgba[i * 4 + 3] = 255; }
  return jsQR(rgba, img.W, img.H)?.data ?? null;
}

/** What /check does: the whole image, then each region at its scale; the first code wins. */
function check(img: Img) {
  for (const r of regionsFor(img.W, img.H)) if (dec(resample(img, r.scale, r.x, r.y, r.w, r.h)) === URL_) return true;
  return false;
}
/** A 16:9 post with the code in its bottom-right safe corner, as a phone or desktop shows it at `k` of its size. */
function screenshot(px: number, k: number, seed: number) {
  const m = encodeQr(URL_), W = 1600, H = 900, side = (m.size + 2 * QUIET) * px;
  const img = scene(W, H, seed, 12);
  stamp(img, m, px, W - 96 - side, H - 72 - side);
  const shot = resample(img, k);
  for (let i = 0; i < shot.g.length; i++) shot.g[i] += ((i * 2654435761) % 17) - 8; // mild noise after scaling (compression)
  return shot;
}

function decode({ g, W, H }: { g: Float32Array; W: number; H: number }) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < g.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g[i]; rgba[i * 4 + 3] = 255; }
  return jsQR(rgba, W, H)?.data ?? null;
}

const kitFrom = (s: (typeof STARTER_KITS)[number]): Kit => ({
  ...SAMPLE_KIT, name: s.name, colors: s.colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as ColorRole[])[i], value })), type: { display: s.display, text: s.body },
});
const KITS = [SAMPLE_KIT, ...STARTER_KITS.map(kitFrom)];
const sentence = parseAnnouncement("91,435,455.49 LUMEO burned: Sent to the burn address on Robinhood Chain");

// ---- encoder -----------------------------------------------------------------------------------------------------

test("the proof URL is a version 6 code (41 × 41) at level M", () => {
  const m = encodeQr(URL_);
  assert.equal(URL_.length, 93);
  assert.equal(m.version, 6);
  assert.equal(m.size, 41);
  assert.equal(m.ecc, "M");
  assert.deepEqual(encodeQr(URL_).dark, m.dark, "deterministic");
});

test("every version 1-40 at every level decodes back to its text with an independent decoder", () => {
  for (const ecc of ["L", "M", "Q", "H"] as Ecc[]) {
    for (let v = 1; v <= 40; v++) {
      const n = capacity(v, ecc);
      const text = Array.from({ length: n }, (_, i) => "lumeo/0123456789-abcdef:"[(i * 7 + v) % 24]).join("");
      const m = encodeQr(text, ecc);
      assert.equal(m.version, v, `${ecc} v${v}: ${n} bytes is exactly version ${v}`);
      // jsQR's own table puts one version 23 alignment centre at 74, not 78; level L has too little correction to read past that.
      if (ecc === "L" && v === 23) continue;
      assert.equal(decode(raster(m, 4)), text, `${ecc} v${v}`);
    }
  }
});

test("UTF-8 and short texts round trip too", () => {
  for (const t of ["a", "https://lumeo.technology/check", "Ünïcødé ✓ text"]) assert.equal(decode(raster(encodeQr(t), 3)), t);
});

test("too much text for version 40 is refused", () => {
  assert.equal(capacity(40, "L"), 2953);
  assert.throws(() => encodeQr("x".repeat(capacity(40, "L") + 1), "L"), /do not fit/);
});

test("the proof code reads from a phone screenshot of the feed, and from a small desktop one through /check's regions", () => {
  for (const seed of [1, 2]) {
    assert.equal(dec(screenshot(4, 0.8, seed)), URL_, "whole frame at 80%");
    assert.ok(check(screenshot(4, 0.67, seed)), "4 px modules at 67% (a phone screenshot of a 16:9 post)");
    assert.ok(check(screenshot(4, 0.45, seed)), "4 px modules at 45% (about 1.8 px a module)");
    assert.ok(check(screenshot(3, 0.67, seed)), "3 px modules (banners) at 67%");
  }
});

// ---- layout ------------------------------------------------------------------------------------------------------

const overlaps = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const insideR = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

test("every kit and text format gets the proof QR in every layout, and every check still passes", () => {
  for (const kit of KITS) {
    const colors = kit.colors.map((c) => c.value.toUpperCase());
    for (const f of FORMATS.filter((x) => x.text)) {
      const ls = planLayouts(kit, f, sentence, 3, { proof: proofLine(TX), qr: URL_ });
      assert.ok(ls.length >= 6, `${kit.name} ${f.id}: every layout`);
      for (const l of ls) {
        const where = `${kit.name} ${f.id} ${l.variant}`;
        assert.ok(l.pass, `${where}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
        const q = qrLayerOf(l);
        assert.ok(q, `${where}: has a QR`);
        assert.equal(q.data, URL_);
        assert.ok(insideR(q.rect, l.safe), `${where}: QR inside the safe area`);
        assert.ok(!overlaps(q.rect, l.logoClear), `${where}: QR outside the logo's clear space`);
        for (const x of l.layers) if (x.type === "text") assert.ok(!overlaps(q.rect, x.block.box), `${where}: ${x.block.role} clear of the QR`);
        const mod = qrModule(q);
        assert.ok(Number.isInteger(mod) && mod >= 3, `${where}: whole-pixel modules of at least 3 px (${mod})`);
        assert.equal(q.rect.w, q.rect.h);
        assert.ok(colors.includes(q.dark.toUpperCase()) && colors.includes(q.light.toUpperCase()), `${where}: kit colors only`);
        assert.ok(contrast(q.dark, q.light) >= 3, `${where}: dark on light, readable`);
        assert.ok(l.checks.find((c) => c.name === "Clear space")!.detail.includes("proof QR"));
      }
    }
  }
});

test("a 16:9 post gets 4 px modules; nothing changes without a transaction or with the QR off", () => {
  const f = formatById("post-16x9")!;
  const [l] = planLayouts(SAMPLE_KIT, f, sentence, 3, { proof: proofLine(TX), qr: URL_ });
  assert.equal(qrModule(qrLayerOf(l)!), 4);
  const plain = planLayouts(SAMPLE_KIT, f, sentence, 3, { proof: proofLine(TX) });
  assert.ok(plain.every((x) => !qrLayerOf(x)));
  assert.deepEqual(planLayouts(SAMPLE_KIT, f, sentence, 3, { proof: proofLine(TX), qr: null }), plain);
  assert.ok(planLayouts(SAMPLE_KIT, formatById("token-logo")!, null, 3, { qr: URL_ }).every((x) => !qrLayerOf(x)), "a logo mark has no QR");
});

test("a kit whose text and ground are too close gets no QR rather than an unreadable one", () => {
  const kit: Kit = { ...SAMPLE_KIT, colors: [{ role: "ground", value: "#777777" }, { role: "text", value: "#8A8A8A" }], rules: { ...SAMPLE_KIT.rules, minTextContrast: 1 } };
  const ls = planLayouts(kit, formatById("square")!, sentence, 3, { qr: URL_ });
  assert.ok(ls.length > 0 && ls.every((l) => !qrLayerOf(l)));
});

test("the SVG draws the tile and the code, and the code in it decodes to the proof URL", () => {
  const [l] = planLayouts(SAMPLE_KIT, formatById("post-16x9")!, sentence, 3, { proof: proofLine(TX), qr: URL_ });
  const q = qrLayerOf(l)!;
  const svg = layoutToSvg(l, { palette: ["#0B0A0A", "#FF6A3D", "#F4F1EA"] });
  assert.match(svg, new RegExp(`<rect x="${q.rect.x}" y="${q.rect.y}" width="${q.rect.w}" height="${q.rect.h}" rx="4" fill="${q.light}"/>`));
  const d = /<path transform="translate\(([\d.]+) ([\d.]+)\) scale\((\d+)\)" d="([^"]+)" fill="([^"]+)"/.exec(svg);
  assert.ok(d, "a path for the modules");
  assert.equal(d[5], q.dark);
  // Rebuild the matrix from the path's runs and decode it: what the SVG draws is the proof URL.
  const size = encodeQr(URL_).size;
  const dark = new Array(size * size).fill(false);
  for (const [, x, y, w] of d[4].matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let k = 0; k < Number(w); k++) dark[(Number(y) - QUIET) * size + Number(x) - QUIET + k] = true;
  assert.equal(decode(raster({ ...encodeQr(URL_), dark }, 3)), URL_);
});

// ---- editor ------------------------------------------------------------------------------------------------------

test("the editor flags text moved over the QR and Auto-fix moves it back", () => {
  const f = formatById("post-16x9")!;
  const planned: Layout = planLayouts(SAMPLE_KIT, f, sentence, 3, { proof: proofLine(TX), qr: URL_ }).find((l) => l.variant === "stack")!;
  assert.ok(recheck(SAMPLE_KIT, f, sentence, planned, planned).pass);
  const q = qrLayerOf(planned)!;
  const head = editables(planned).find((e) => e.kind === "headline")!;
  const moved = moveLayer(planned, head.index, q.rect.x - head.rect.x, q.rect.y - head.rect.y);
  const r = recheck(SAMPLE_KIT, f, sentence, planned, moved);
  const clear = r.checks.find((c) => c.name === "Clear space")!;
  assert.equal(clear.pass, false);
  assert.match(clear.detail, /proof QR/);
  const fixed = recheck(SAMPLE_KIT, f, sentence, planned, autoFix(SAMPLE_KIT, f, sentence, planned, moved));
  assert.ok(fixed.pass, fixed.checks.filter((c) => !c.pass).map((c) => c.detail).join("; "));

  const logo = editables(planned).find((e) => e.kind === "logo")!;
  const logoMoved = moveLayer(planned, logo.index, q.rect.x - logo.rect.x, q.rect.y - logo.rect.y);
  assert.equal(recheck(SAMPLE_KIT, f, sentence, planned, logoMoved).checks.find((c) => c.name === "Clear space")!.pass, false);
  assert.ok(recheck(SAMPLE_KIT, f, sentence, planned, autoFix(SAMPLE_KIT, f, sentence, planned, logoMoved)).pass);
  assert.ok(editables(planned).every((e) => planned.layers[e.index].type !== "qr"), "the QR itself is locked");
});

// ---- /check ------------------------------------------------------------------------------------------------------

test("/check follows only a lumeo.technology proof link with a full transaction hash", () => {
  assert.equal(proofTxFromQr(URL_), TX);
  assert.equal(proofTxFromQr(` ${URL_}/ `), TX);
  assert.equal(proofTxFromQr(URL_.replace("https://", "https://www.").replace(TX, TX.toUpperCase().replace("0X", "0x"))), TX);
  for (const bad of [
    URL_.replace("https:", "http:"), URL_.replace("lumeo.technology", "lumeo.technology.example.com"), URL_.replace("lumeo.technology", "evil.com"),
    `${URL_}?x=1`, `${URL_}#a`, URL_.replace("https://", "https://user@"), URL_.replace("lumeo.technology", "lumeo.technology:8443"),
    "https://lumeo.technology/p/0x1234", "https://lumeo.technology/x/" + TX, "https://lumeo.technology/p/" + TX + "/extra", "javascript:alert(1)", "not a url", TX,
  ]) assert.equal(proofTxFromQr(bad), null, bad);
  assert.equal(qrHost("https://example.com/a?b"), "example.com");
  assert.equal(qrHost("WIFI:S:net;;"), null);
});

test("/check looks at the whole image first, then the corners, at a readable scale", () => {
  const rs = regionsFor(1600, 900);
  assert.deepEqual(rs[0], { x: 0, y: 0, w: 1600, h: 900, scale: 1 });
  assert.ok(rs.some((r) => r.x + r.w === 1600 && r.y + r.h === 900), "bottom right");
  assert.ok(rs.some((r) => r.x + r.w === 1600 && r.y === 0), "top right");
  for (const r of rs) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1600 && r.y + r.h <= 900);
  assert.ok(regionsFor(4000, 3000)[0].scale < 0.5, "big photos are scaled down");
  assert.ok(regionsFor(400, 300)[0].scale > 1, "small crops are enlarged");
});

// ---- API v1 ------------------------------------------------------------------------------------------------------

test("API v1 draws the QR when the route asks for it, and refuses a non-boolean proofQr", () => {
  const base = { kit: "midnight", format: "post-16x9", text: "91,435,455.49 LUMEO burned" };
  const withQr = bestSvg({ ...parseRequest(base), proofText: proofLine(TX), proofQrUrl: URL_ })!;
  assert.match(withQr.svg, /shape-rendering="crispEdges"/);
  assert.doesNotMatch(bestSvg({ ...parseRequest(base), proofText: proofLine(TX), proofQrUrl: null })!.svg, /crispEdges/);
  const plan = planRequest({ ...parseRequest({ ...base, include: ["plan"] }), proofQrUrl: URL_ });
  assert.ok(plan.layouts.every((l) => l.plan!.layers.some((x): x is QrLayer => x.type === "qr")));
  assert.throws(() => parseRequest({ ...base, proofQr: "no" }), /proofQr: true or false/);
  assert.equal(parseRequest({ ...base, proofQr: false }).proofQr, false);
});
