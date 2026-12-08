import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMATS } from "../src/lib/formats.ts";
import { SAMPLE_KIT, palette } from "../src/lib/kit.ts";
import { planLayouts, qrLayerOf, qrModule } from "../src/lib/layout.ts";
import { MOTION_PRESETS, VIDEO_FPS, VIDEO_SECONDS, settled } from "../src/lib/motion.ts";
import { HOLD, REST_POSE, STAGE, atRest, cameraDistance, cardFrame, fitCard, poseAt, restAt, stageColors } from "../src/lib/motion3d.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { proofLine, proofUrl } from "../src/lib/proof.ts";

const TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const layoutsFor = (line: string, qr = false) =>
  FORMATS.map((f) => planLayouts(SAMPLE_KIT, f, f.text ? parseAnnouncement(line) : null, 3, qr ? { proof: proofLine(TX), qr: proofUrl(TX) } : {}).find((l) => l.pass)!).filter(Boolean);

test("the stage is 16:9 full HD and one world unit is one pixel at rest", () => {
  assert.equal(STAGE.width / STAGE.height, 16 / 9);
  const D = cameraDistance();
  // A point on the resting card at (X, Y, 0) lands X pixels right of the centre: NDC = X / (D tan(fov/2) aspect).
  const half = D * Math.tan((STAGE.fov * Math.PI) / 360);
  assert.ok(Math.abs(half - STAGE.height / 2) < 1e-9);
});

test("every format fits the stage on whole, even pixels, with room for the edge", () => {
  for (const f of FORMATS) {
    const c = fitCard(f.width, f.height);
    assert.equal(c.width % 2, 0, f.id);
    assert.equal(c.height % 2, 0, f.id);
    assert.ok(Number.isInteger(c.left) && Number.isInteger(c.top), `${f.id}: card edges on whole pixels`);
    assert.ok(c.width <= STAGE.width * 0.8 && c.height <= STAGE.height * 0.84, `${f.id}: ${c.width} × ${c.height}`);
    assert.ok(c.width >= STAGE.width * 0.78 || c.height >= STAGE.height * 0.82, `${f.id}: uses the room it has`);
    // Aspect kept within a pixel.
    assert.ok(Math.abs(c.width / c.height - f.width / f.height) < 2 / c.height, `${f.id}: aspect`);
  }
});

test("rounded corners only touch the background: they stay inside the safe margin", () => {
  for (const l of layoutsFor("Weekend update: v2 is live", true)) {
    const c = fitCard(l.width, l.height);
    const margin = Math.min(l.safe.x, l.safe.y, l.width - l.safe.x - l.safe.w, l.height - l.safe.y - l.safe.h) * c.scale;
    assert.ok(c.radius < margin, `${l.format}: radius ${c.radius} vs margin ${margin.toFixed(1)}`);
  }
});

test("the proof QR stays scannable in the resting frame: at least 2 px per module", () => {
  const withQr = layoutsFor("Weekend update: v2 is live", true).filter((l) => qrLayerOf(l));
  assert.ok(withQr.length >= 6, "the text formats carry a QR");
  for (const l of withQr) {
    const m = qrModule(qrLayerOf(l)!) * fitCard(l.width, l.height).scale;
    assert.ok(m >= 2, `${l.format}: ${m.toFixed(2)} px per module`);
  }
});

test("the card rests, exactly, for the last 1.6 s of every clip, and its layers have settled by then", () => {
  for (const s of VIDEO_SECONDS) {
    assert.ok(s - restAt(s) >= HOLD - 1e-9, `${s} s: hold ${s - restAt(s)}`);
    for (let i = Math.ceil(restAt(s) * VIDEO_FPS); i < s * VIDEO_FPS; i++) assert.ok(atRest(poseAt(i / VIDEO_FPS, s)), `${s} s, frame ${i}`);
    assert.ok(!atRest(poseAt(restAt(s) - 1 / VIDEO_FPS, s)), "still moving just before");
    for (const l of layoutsFor("Community call this Friday", true))
      for (const p of MOTION_PRESETS) {
        const f = cardFrame(l, p, restAt(s), s);
        assert.ok(settled(f), `${l.format} ${p} ${s} s: layers not settled when the card lands`);
        assert.deepEqual(f.bg, { scale: 1, dx: 0, dy: 0 }, "no background drift on the card");
      }
  }
});

test("the flight is smooth: small steps frame to frame, landing without a jolt", () => {
  for (const s of VIDEO_SECONDS) {
    let prev = poseAt(0, s);
    const n = s * VIDEO_FPS;
    for (let i = 1; i <= n; i++) {
      const p = poseAt(i / VIDEO_FPS, s);
      // The opening frames cover the most depth: the card arrives from far away.
      const dzMax = i < 10 ? 260 : 120;
      assert.ok(Math.abs(p.z - prev.z) < dzMax, `${s} s frame ${i}: dz ${(p.z - prev.z).toFixed(1)}`);
      for (const k of ["rx", "ry", "rz"] as const) assert.ok(Math.abs(p[k] - prev[k]) < 0.06, `${s} s frame ${i}: ${k} step`);
      assert.ok(Math.abs(p.y - prev.y) < 8, `${s} s frame ${i}: y step`);
      prev = p;
    }
    // The last frame before rest is already within a pixel and a tiny angle of it.
    const last = poseAt(restAt(s) - 1 / VIDEO_FPS, s);
    assert.ok(Math.abs(last.z) < 0.5 && Math.abs(last.y) < 0.5 && Math.abs(last.ry) < 0.002 && Math.abs(last.rx) < 0.002, JSON.stringify(last));
  }
});

test("the opening: the card fades in from depth, turned; the light sweep happens in flight only", () => {
  for (const s of VIDEO_SECONDS) {
    const first = poseAt(0, s);
    assert.equal(first.alpha, 0);
    assert.ok(first.z < -2000 && Math.abs(first.ry) > 0.5);
    let swept = false;
    for (let i = 0; i < s * VIDEO_FPS; i++) {
      const p = poseAt(i / VIDEO_FPS, s);
      if (p.sweepStrength > 0) swept = true;
      if (i / VIDEO_FPS >= restAt(s)) assert.equal(p.sweepStrength, 0);
    }
    assert.ok(swept, `${s} s: a light sweep`);
  }
  assert.deepEqual({ ...poseAt(99, 5) }, { ...REST_POSE });
});

test("stage colors come from the kit: ground, then the most saturated other color", () => {
  const c = stageColors(palette(SAMPLE_KIT), "#0B0A0A");
  assert.deepEqual([c.ground, c.glow, c.edge, c.light], ["#0B0A0A", "#FF6B35", "#FF6B35", false]);
  assert.equal(c.glow2, "#F4F1EA");
  const one = stageColors(["#F4F1EA"], "#f4f1ea");
  assert.deepEqual([one.ground, one.glow, one.glow2, one.light], ["#F4F1EA", "#F4F1EA", "#F4F1EA", true]);
});
