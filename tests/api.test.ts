import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { ApiError, bestSvg, keyAllowed, keyHash, parseRequest, planRequest, wantsSvg } from "../src/lib/api/v1.ts";
import { FORMATS } from "../src/lib/formats.ts";

const base = { text: "Orbit 2.0 is live: sync is 40% faster", format: "post-16x9", colors: ["#0E1B3D", "#3DDC97", "#F2F5FA"] };

test("plans passing layouts with checks and a standalone SVG, best first", () => {
  const r = planRequest(parseRequest(base));
  assert.equal(r.format.id, "post-16x9");
  assert.ok(r.layouts.length >= 2);
  assert.ok(r.layouts[0].pass, "the first layout passes");
  assert.equal(r.layouts[0].checks.length, 6);
  const svg = r.layouts[0].svg!;
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 1600 900"/);
  assert.ok(svg.includes("40%"), "the figure is kept exactly");
  assert.ok(!svg.includes("<script"), "no script in the SVG");
  assert.equal(r.parsed?.figures.includes("40%"), true);
});

test("every format answers, including the logo mark without text", () => {
  for (const f of FORMATS) {
    const r = planRequest(parseRequest({ ...base, format: f.id, text: f.text ? base.text : undefined }));
    assert.ok(r.layouts.some((l) => l.pass), f.id);
  }
});

test("the SVG is well-formed XML: every & outside CDATA is an entity", () => {
  for (const f of FORMATS) {
    const r = planRequest(parseRequest({ ...base, format: f.id, text: f.text ? "R&D update: 3 < 4 & \"done\"" : undefined, logo: { url: "https://example.com/l.svg?a=1&b=2" } }));
    for (const l of r.layouts) {
      const outside = l.svg!.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
      assert.doesNotMatch(outside, /&(?!amp;|lt;|gt;|quot;|#\d+;)/, `${f.id} ${l.variant}`);
    }
  }
});

test("text in the SVG is escaped", () => {
  const r = planRequest(parseRequest({ ...base, text: `Q&A <live> "today"` }));
  const svg = r.layouts[0].svg!;
  assert.ok(svg.includes("Q&amp;A") && svg.includes("&lt;live&gt;"));
  assert.ok(!svg.includes("<live>"));
});

test("the plan is only included when asked for", () => {
  assert.equal(planRequest(parseRequest(base)).layouts[0].plan, undefined);
  const r = planRequest(parseRequest({ ...base, include: ["plan"] }));
  assert.equal(r.layouts[0].svg, undefined);
  assert.equal(r.layouts[0].plan?.width, 1600);
});

test("bad requests say what to send instead", () => {
  const bad: [unknown, RegExp][] = [
    [null, /JSON object/],
    [{ ...base, format: "poster" }, /format: one of/],
    [{ ...base, colors: ["#fff"] }, /colors: 2 to 4/],
    [{ ...base, colors: ["red", "blue"] }, /colors/],
    [{ ...base, style: "neon" }, /style: one of/],
    [{ ...base, fonts: { headline: "comic" } }, /fonts.headline/],
    [{ ...base, seed: -1 }, /seed/],
    [{ ...base, logo: { url: "javascript:alert(1)" } }, /logo.url/],
    [{ ...base, logo: { url: "http://example.com/a.svg" } }, /logo.url/],
    [{ ...base, logo: { url: "https://example.com/a.svg", aspect: 40 } }, /logo.aspect/],
    [{ ...base, text: undefined }, /text/],
  ];
  for (const [body, msg] of bad) assert.throws(() => planRequest(parseRequest(body)), (e: unknown) => e instanceof ApiError && msg.test(e.message), JSON.stringify(body));
  assert.throws(() => planRequest(parseRequest({ ...base, text: "x".repeat(161) })), /at most 160/);
});

test("an https logo is placed by reference, never fetched", () => {
  const r = planRequest(parseRequest({ ...base, logo: { url: "https://example.com/logo.svg?a=1&b=2", aspect: 1 } }));
  assert.ok(r.layouts[0].svg!.includes('href="https://example.com/logo.svg?a=1&amp;b=2"'));
});

test("API keys are checked against SHA-256 hashes only", async () => {
  const key = "lk_test_only_not_a_real_key";
  const h = createHash("sha256").update(key).digest("hex");
  assert.equal(await keyHash(key), h);
  assert.equal(await keyAllowed(key, `abc, ${h.toUpperCase()}`), true);
  assert.equal(await keyAllowed("lk_other", h), false);
  assert.equal(await keyAllowed(key, undefined), false);
  assert.equal(await keyAllowed(null, h), false);
});

test("Accept: image/svg+xml gets the best passing layout as one SVG", () => {
  assert.equal(wantsSvg("image/svg+xml"), true);
  assert.equal(wantsSvg("application/json"), false);
  assert.equal(wantsSvg(null), false);
  const r = parseRequest({ ...base, include: ["plan"] });
  const best = bestSvg(r)!;
  const first = planRequest({ ...r, include: ["svg"] }).layouts.find((l) => l.pass)!;
  assert.equal(best.id, first.id);
  assert.match(best.svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 1600 900"/);
  assert.ok(best.svg.includes("40%"));
});

test("tx instead of text: checked before the chain is read, never mixed with typed text", async () => {
  const { txRequest } = await import("../src/lib/api/v1.ts");
  const tx = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
  assert.equal(txRequest({ text: "hello", format: "square" }), null);
  assert.deepEqual(txRequest({ tx, format: "square" }), { tx, token: undefined });
  assert.throws(() => txRequest({ tx: "0x1234" }), ApiError);
  assert.throws(() => txRequest({ tx, text: "typed words" }), /not both/);
  assert.throws(() => txRequest({ tx, token: "nope" }), /token/);
});
