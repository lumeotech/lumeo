import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isOutputUrl, outputHeaders, outputType } from "../src/lib/output-proxy.ts";

const BASE = "https://gpunode.example";
const ATTACKER = "https://attacker-store-123.public.blob.vercel-storage.com/a.svg";

test("output proxy: only PNG, JPEG, WebP or WAV pass; an SVG or HTML from any store is refused", () => {
  assert.equal(outputType("image/png"), "image/png");
  assert.equal(outputType("image/JPEG; charset=binary"), "image/jpeg");
  assert.equal(outputType("image/webp"), "image/webp");
  assert.equal(outputType("audio/wav"), "audio/wav");
  assert.match(outputHeaders("audio/wav")["content-disposition"], /lumeo-output.wav/);
  for (const t of ["image/svg+xml", "image/svg+xml; charset=utf-8", "text/html", "image/x-icon", "", null, undefined]) assert.equal(outputType(t), null, String(t));
});

test("output proxy: the answer is a sandboxed image even when opened in a tab", () => {
  const h = outputHeaders("image/png");
  assert.equal(h["content-type"], "image/png");
  assert.match(h["content-security-policy"], /default-src 'none'/);
  assert.match(h["content-security-policy"], /sandbox/);
  assert.match(h["content-disposition"], /filename="lumeo-output\.png"/);
  assert.equal(h["x-content-type-options"], "nosniff");
});

test("output proxy: GpuNode's outputs path, or only GpuNode's own Blob store once GPUNODE_OUTPUT_HOST names it", () => {
  assert.ok(isOutputUrl(`${BASE}/api/network/outputs/abc_1.png`, BASE, null));
  assert.equal(isOutputUrl(`${BASE}/api/hub`, BASE, null), null);
  assert.equal(isOutputUrl("https://evil.example/a.png", BASE, null), null);
  assert.equal(isOutputUrl("https://x.public.blob.vercel-storage.com.evil.example/a.png", BASE, null), null);
  assert.equal(isOutputUrl("https://u:p@gpu-store.public.blob.vercel-storage.com/a.png", BASE, null), null);
  assert.equal(isOutputUrl("http://gpu-store.public.blob.vercel-storage.com/a.png", BASE, null), null);
  const own = "gpu-store.public.blob.vercel-storage.com";
  assert.ok(isOutputUrl(`https://${own}/a.png`, BASE, own));
  assert.equal(isOutputUrl(ATTACKER, BASE, own), null, "another Blob store is refused once the host is set");
});

test("no server fetch uses redirect \"error\": Cloudflare Workers throw on it, so every GPU output failed to load", () => {
  for (const f of ["src/app/api/compute/output/route.ts", "src/server/compute/store.ts", "src/server/hub/gpu.ts"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /redirect: "error"/, f);
  }
});
