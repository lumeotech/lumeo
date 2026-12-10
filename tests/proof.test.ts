import assert from "node:assert/strict";
import { test } from "node:test";
import { exactUnits, type ChainEvent } from "../src/lib/agent.ts";
import { FORMATS } from "../src/lib/formats.ts";
import { SAMPLE_KIT, type ColorRole, type Kit } from "../src/lib/kit.ts";
import { planLayouts } from "../src/lib/layout.ts";
import { parseAnnouncement } from "../src/lib/parse.ts";
import { proofEvent, proofLine, proofUrl, shortTx, sourceOf, withProofLink } from "../src/lib/proof.ts";
import { allow } from "../src/lib/rate.ts";
import { makeReceipt } from "../src/lib/receipt.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";
import { createTxCache, isFinal, withBackoff } from "../src/lib/tx-cache.ts";

const TX = "0x81813c19bbe2cb8bdd8884510f321e531264e5050d02e39adb4f6380f15fbd13";
const token = { address: "0x5be717bedbd31be918e7ba830da24b851055454d", name: "Lumeo", symbol: "LUMEO", decimals: 18 };
const burn: ChainEvent = { id: `${TX}:17`, kind: "burn", token, tx: TX, block: 132269773, logIndex: 17, from: "0x57AB602Dd3221ad5913d0b0CfcBBBEA51Cdbe6D7", to: "0x000000000000000000000000000000000000dEaD", raw: "91435455491427345059578471", exact: exactUnits("91435455491427345059578471", 18) };

test("the proof figure is the exact amount cut to two decimals, never rounded up", () => {
  const p = proofEvent(burn);
  assert.equal(p.exact, "91435455.491427345059578471");
  assert.equal(p.figure, "91,435,455.49");
  assert.equal(p.mustRead, "91,435,455.49 LUMEO");
  const almost = proofEvent({ ...burn, raw: "999999999999999999", exact: exactUnits("999999999999999999", 18) });
  assert.equal(almost.figure, "0.99"); // 0.999999… is never shown as 1
  assert.deepEqual(parseAnnouncement(p.sentence).figures, ["91,435,455.49"]);
});

test("proof links: the page URL, the short line on the image and the post text", () => {
  assert.equal(proofUrl(TX.toUpperCase().replace("0X", "0x")), `https://lumeo.technology/p/${TX}`);
  assert.equal(shortTx(TX), "0x8181…bd13");
  assert.equal(proofLine(TX), "Checked on Robinhood Chain: lumeo.technology/p/0x8181…bd13");
  assert.equal(withProofLink("91,435,455.49 LUMEO burned. ", TX), `91,435,455.49 LUMEO burned.\n\nChecked on Robinhood Chain: https://lumeo.technology/p/${TX}`);
});

test("the proof line sits inside the text box and every check still passes, for every kit and text format", () => {
  const p = parseAnnouncement(proofEvent(burn).sentence);
  for (const s of STARTER_KITS) {
    const kit: Kit = { ...SAMPLE_KIT, colors: s.colors.map((value, i) => ({ role: (["ground", "accent", "text", "extra"] as ColorRole[])[i], value })), type: { display: s.display, text: s.body } };
    for (const f of FORMATS.filter((x) => x.text)) {
      const ls = planLayouts(kit, f, p, 3, { proof: proofLine(TX) });
      assert.ok(ls.some((l) => l.pass), `${s.id} ${f.id}: a layout passes with the proof line`);
      for (const l of ls.filter((x) => x.pass)) {
        const proof = l.layers.find((x) => x.type === "text" && x.block.role === "proof");
        assert.ok(proof && proof.type === "text", `${s.id} ${f.id} ${l.variant}: proof line present`);
        const b = proof.block.box, safe = l.safe;
        assert.ok(b.x >= safe.x - 1 && b.y >= safe.y - 1 && b.x + b.w <= safe.x + safe.w + 1 && b.y + b.h <= safe.y + safe.h + 1, `${s.id} ${f.id} ${l.variant}: proof inside the safe area`);
        assert.ok([proofLine(TX), "Proof: lumeo.technology/p/0x8181…bd13"].includes(proof.block.lines[0].text), proof.block.lines[0].text);
      }
    }
  }
});

test("without a proof, layouts are unchanged", () => {
  const p = parseAnnouncement("Orbit 2.0 is live: sync is 40% faster");
  const f = FORMATS.find((x) => x.id === "post-16x9")!;
  assert.deepEqual(planLayouts(SAMPLE_KIT, f, p, 3), planLayouts(SAMPLE_KIT, f, p, 3, { proof: null }));
});

test("tx cache: one load for concurrent asks, failures and empty answers are read again, oldest dropped first", async () => {
  let loads = 0;
  const c = createTxCache<{ v: number }>({ max: 2 });
  const slow = () => new Promise<{ v: number }>((r) => setTimeout(() => r({ v: ++loads }), 10));
  const [a, b] = await Promise.all([c.get("a", slow), c.get("a", slow)]);
  assert.equal(loads, 1);
  assert.deepEqual([a.value, b.value], [{ v: 1 }, { v: 1 }]);
  assert.equal((await c.get("a", slow)).from, "memory");
  assert.equal((await c.get("missing", async () => null)).value, null);
  assert.equal((await c.get("missing", async () => ({ v: 9 }))).value?.v, 9);
  await assert.rejects(c.get("bad", async () => { throw new Error("busy"); }));
  assert.equal((await c.get("bad", async () => ({ v: 7 }))).value?.v, 7);
  assert.equal(c.size(), 2); // a, missing, bad: the oldest one went
});

test("tx cache: a shared store answers other isolates and receives new reads", async () => {
  const shared = new Map<string, { v: number }>([["x", { v: 42 }]]);
  const store = { get: async (k: string) => shared.get(k) ?? null, put: async (k: string, v: { v: number }) => void shared.set(k, v) };
  const c = createTxCache({ store });
  assert.deepEqual(await c.get("x", async () => { throw new Error("should not load"); }), { value: { v: 42 }, from: "store" });
  await c.get("y", async () => ({ v: 1 }));
  assert.deepEqual(shared.get("y"), { v: 1 });
});

test("backoff: busy reads are retried, a missing transaction is not", async () => {
  let n = 0;
  const waits: number[] = [];
  const sleep = async (ms: number) => void waits.push(ms);
  assert.equal(await withBackoff(async () => { if (++n < 3) throw new Error("HTTP 429"); return "ok"; }, 3, 400, sleep), "ok");
  assert.deepEqual(waits, [400, 800]);
  let m = 0;
  await assert.rejects(withBackoff(async () => { m++; throw new Error('Transaction receipt with hash "0x…" could not be found.'); }, 3, 400, sleep));
  assert.equal(m, 1);
  assert.ok(isFinal(new Error("returned no data")));
  assert.ok(!isFinal(new Error("HTTP request failed. Status: 429")));
});

test("rate limit: the limit holds per key", () => {
  const key = `test:${Math.random()}`;
  for (let i = 0; i < 3; i++) assert.ok(allow(key, 3, 60_000));
  assert.equal(allow(key, 3, 60_000), false);
  assert.ok(allow(`${key}:other`, 3, 60_000));
});

test("a receipt names the transaction its words came from", async () => {
  const r = await makeReceipt({
    file: "burn.png", blob: new Blob(["png bytes"], { type: "image/png" }),
    layout: { id: "post-16x9-stack-3", variant: "stack", format: "post-16x9", width: 1600, height: 900, checks: [{ name: "Text contrast", pass: true }] },
    kit: { name: "Midnight", colors: ["#0d1b2a"], logoSrc: null }, background: { source: "drawn", style: "glow", seed: 3 },
    source: sourceOf(proofEvent(burn)),
  });
  assert.deepEqual(r.source, { chain: 4663, tx: TX, block: 132269773, token: token.address, exact: "91435455.491427345059578471" });
  const typed = await makeReceipt({ file: "a.png", blob: new Blob(["x"]), layout: { id: "a", variant: "stack", format: "square", width: 1, height: 1, checks: [] }, kit: { name: "k", colors: [], logoSrc: null }, background: { source: "drawn", style: "glow", seed: 1 } });
  assert.equal("source" in typed, false);
});

test("the example transaction is recognised in any case, and other hashes are not", async () => {
  const { EXAMPLE_TX, isExampleTx } = await import("../src/lib/proof.ts");
  assert.ok(isExampleTx(EXAMPLE_TX));
  assert.ok(isExampleTx(EXAMPLE_TX.toUpperCase().replace("0X", "0x")));
  assert.ok(isExampleTx(` ${EXAMPLE_TX} `));
  assert.equal(isExampleTx(EXAMPLE_TX.replace(/.$/, "4")), false);
  assert.equal(isExampleTx("0x" + "0".repeat(64)), false);
});
