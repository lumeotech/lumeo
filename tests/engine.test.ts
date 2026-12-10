import assert from "node:assert/strict";
import { test } from "node:test";
import { backgroundJob, listedMicroUsdg, workerSize } from "../src/lib/background.ts";
import { colorName, contrast, worstContrastOnScrim } from "../src/lib/color.ts";
import { FORMATS, formatById } from "../src/lib/formats.ts";
import { signGpuNodePayload, verifyGpuNodeSignature } from "../src/lib/gpunode-signature.ts";
import { SAMPLE_KIT, cleanPalette } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";

test("parse keeps figures exactly as typed", () => {
  const p = parseAnnouncement("Dev burn 03: 1,000,000 $SMPL");
  assert.equal(p.headline, "Dev burn 03");
  assert.equal(p.support, "1,000,000 $SMPL");
  assert.deepEqual(p.figures, ["03", "1,000,000", "$SMPL"]);
  assert.equal(parseAnnouncement("Node client is out.").support, null);
  assert.throws(() => parseAnnouncement("  "));
});

test("GpuNode prices match the listed SDXL and SD 1.5 rates", () => {
  assert.equal(listedMicroUsdg({ model: "sdxl", width: 1024, height: 1024, steps: 25 }), 12_000);
  assert.equal(listedMicroUsdg({ model: "sd15", width: 512, height: 512, steps: 20 }), 4_000);
  assert.equal(listedMicroUsdg({ model: "sdxl", width: 1024, height: 768, steps: 25 }), 9_000);
});

test("worker sizes stay inside GpuNode limits", () => {
  for (const f of FORMATS) {
    for (const m of ["sdxl", "sd15"] as const) {
      const s = workerSize(f, m);
      const [lo, hi] = m === "sdxl" ? [768, 1024] : [256, 768];
      for (const side of [s.width, s.height]) {
        assert.ok(side >= lo && side <= hi && side % 64 === 0, `${f.id} ${m} ${side}`);
      }
    }
  }
  assert.deepEqual(workerSize(formatById("square")!, "sdxl"), { width: 1024, height: 1024 });
});

test("background job never carries text or logo, and is deterministic", () => {
  const f = formatById("post-16x9")!;
  const a = backgroundJob(cleanPalette(["#3a1d5c", "#F2C4E0", "#FFE9C7"]), f, "sdxl", 7);
  assert.deepEqual(a, backgroundJob(["#3A1D5C", "#F2C4E0", "#FFE9C7"], f, "sdxl", 7));
  assert.match(a.negative, /text/);
  assert.match(a.negative, /logo/);
  assert.doesNotMatch(a.prompt, /SMPL|burn/i);
  assert.equal(colorName("#3A1D5C"), "deep violet");
});

test("layouts pass the brand check for the sample kit in every text format", () => {
  const p = parseAnnouncement("Dev burn 03: 1,000,000 $SMPL");
  for (const f of FORMATS.filter((x) => x.text)) {
    const ls = planLayouts(SAMPLE_KIT, f, p, 1);
    // Every layout but the big number always; the big number when the figure can be shown larger than the headline.
    assert.deepEqual(ls.map((l) => l.variant).filter((v) => v !== "stat"), ["stack", "center", "panel", "float", "badge", "quote"], f.id);
    for (const l of ls) assert.ok(l.pass, `${f.id} ${l.variant}: ${l.checks.filter((c) => !c.pass).map((c) => c.detail).join("; ")}`);
    // Same input, same layout.
    assert.deepEqual(ls, planLayouts(SAMPLE_KIT, f, p, 1));
  }
});

test("token logo needs no background and no text", () => {
  const ls = planLayouts(SAMPLE_KIT, formatById("token-logo")!, null, 1);
  assert.ok(ls.length >= 1);
  assert.ok(ls.every((l) => !l.usesBackground && l.pass && !l.layers.some((x) => x.type === "text")));
});

test("text over a soft scrim is checked against the worst background pixel", () => {
  const r = worstContrastOnScrim("#FFE9C7", "#3A1D5C", 0.86);
  assert.ok(r < contrast("#FFE9C7", "#3A1D5C"));
  assert.ok(r >= 4.5);
});

test("too long a headline fails the text limit", () => {
  const p = parseAnnouncement("This headline is far too long for an X banner and should be rejected by the check");
  const ls = planLayouts(SAMPLE_KIT, formatById("x-banner")!, p, 1);
  assert.ok(ls.every((l) => !l.pass));
});

test("webhook signatures: valid, tampered, stale, malformed", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ id: "d_1", event: "job.verified", job: { id: "0xabc", status: "verified" } });
  const t = 1_800_000_000;
  const header = `t=${t},v1=${signGpuNodePayload(secret, t, body)}`;
  assert.deepEqual(verifyGpuNodeSignature(secret, header, body, t + 10), { ok: true, t });
  assert.equal(verifyGpuNodeSignature(secret, header, body + " ", t).ok, false);
  assert.equal(verifyGpuNodeSignature("whsec_other", header, body, t).ok, false);
  assert.equal(verifyGpuNodeSignature(secret, header, body, t + 3600).ok, false);
  assert.equal(verifyGpuNodeSignature(secret, "v1=zz", body, t).ok, false);
  assert.equal(verifyGpuNodeSignature(secret, null, body, t).ok, false);
});
