import assert from "node:assert/strict";
import { test } from "node:test";
import {
  barHeights, bucketize, chartUrl, chartWords, CHART_URL, decodeAbiString, decodeTransfer, exactValue, EXAMPLE_TOKEN, MAX_SPAN, parseChartQuery, steps, TRANSFER_TOPIC,
  type ChartData, type ChartSpec, type TransferLog,
} from "../src/lib/chart.ts";
import { CHART_FORMATS, chartFrame } from "../src/lib/design/chart-frame.ts";
import { checkFrame } from "../src/lib/design/checks.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { cropIssues, marksOf, xPlacement } from "../src/lib/x-preview.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { kitFromStored } from "../src/lib/design/kits.ts";
import { emptyDoc, type QrNode, type TextNode } from "../src/lib/design/model.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";
import { STARTER_KITS } from "../src/lib/starter-kits.ts";

const A = "0x1111111111111111111111111111111111111111", B = "0x2222222222222222222222222222222222222222", C = "0x3333333333333333333333333333333333333333";
const ZERO = "0x0000000000000000000000000000000000000000";
const spec: ChartSpec = { token: EXAMPLE_TOKEN, from: 1001, to: 2200, buckets: 12, metric: "volume" };

test("the proof link round-trips, and only a valid chart gets one", () => {
  const url = chartUrl(spec);
  assert.equal(url, `https://lumeo.technology/chart?t=${EXAMPLE_TOKEN}&a=1001&b=2200&n=12&m=volume`);
  assert.match(url, CHART_URL);
  assert.deepEqual(parseChartQuery(new URL(url).searchParams), spec);
  assert.deepEqual(parseChartQuery({ t: EXAMPLE_TOKEN.toUpperCase().replace("0X", "0x"), a: "1001", b: "2200", n: "12", m: "volume" }), spec);
  for (const bad of [{ ...spec, to: spec.from + MAX_SPAN }, { ...spec, to: 1000 }, { ...spec, buckets: 1 }]) {
    assert.equal(parseChartQuery(new URL(chartUrl(bad)).searchParams), null);
  }
  assert.equal(parseChartQuery({ t: "0x12", a: "1", b: "2", n: "12", m: "volume" }), null);
  assert.equal(parseChartQuery({ t: EXAMPLE_TOKEN, a: "1", b: "2", n: "12", m: "holders" }), null);
  assert.deepEqual(steps({ from: 1001, to: 1250 }), [[1001, 1100], [1101, 1200], [1201, 1250]]);
});

test("bucketing: every log in exactly one block range, volume summed exactly, addresses counted once", () => {
  const big = 123456789012345678901234567890n;
  const logs: TransferLog[] = [
    { block: 1001, from: A, to: B, value: big },
    { block: 1100, from: B, to: C, value: 1n },
    { block: 1100, from: ZERO, to: A, value: 5n }, // a mint: a transfer, but the zero address is nobody
    { block: 2200, from: C, to: A, value: 10n ** 18n },
    { block: 999, from: A, to: B, value: 7n }, // outside the range
  ];
  const r = bucketize(spec, logs);
  assert.equal(r.buckets.length, 12);
  assert.equal(r.buckets[0].from, 1001);
  assert.equal(r.buckets[11].to, 2200);
  for (let i = 1; i < 12; i++) assert.equal(r.buckets[i].from, r.buckets[i - 1].to + 1, "no gap, no overlap");
  assert.equal(r.total.transfers, 4);
  assert.equal(r.total.volume, big + 1n + 5n + 10n ** 18n);
  assert.equal(r.total.addresses, 3);
  assert.equal(r.buckets[0].transfers, 3);
  assert.equal(r.buckets[0].addresses, 3);
  assert.equal(r.buckets[11].transfers, 1);
  assert.equal(r.buckets.reduce((s, b) => s + b.transfers, 0), r.total.transfers);
  assert.equal(exactValue("volume", r.buckets[11], 18), "1");
  assert.equal(exactValue("volume", r.buckets[0], 18), "123456789012.345678901234567896");
  const h = barHeights("volume", r.buckets);
  assert.equal(h[0], 1);
  assert.ok(h[11] >= 0 && h[11] < 0.001 && h[5] === 0, "a sum ten orders smaller is a stub, an empty range is zero");
});

test("decoding: Transfer logs and token strings, nothing else", () => {
  const topic = (a: string) => `0x${"0".repeat(24)}${a.slice(2)}`;
  const log = { blockNumber: "0x3e9", topics: [TRANSFER_TOPIC, topic(A), topic(B)], data: `0x${(10n ** 18n).toString(16).padStart(64, "0")}` };
  assert.deepEqual(decodeTransfer(log), { block: 1001, from: A, to: B, value: 10n ** 18n });
  assert.equal(decodeTransfer({ ...log, topics: [...log.topics, topic(C)], data: "0x" }), null, "an ERC-721 transfer");
  assert.equal(decodeTransfer({ ...log, removed: true }), null);
  assert.equal(decodeTransfer({ ...log, topics: ["0x" + "ab".repeat(32), topic(A), topic(B)] }), null);
  const abi = "0x" + (32).toString(16).padStart(64, "0") + (4).toString(16).padStart(64, "0") + Buffer.from("WETH").toString("hex").padEnd(64, "0");
  assert.equal(decodeAbiString(abi), "WETH");
  assert.equal(decodeAbiString("0x" + Buffer.from("MKR").toString("hex").padEnd(64, "0")), "MKR");
  assert.equal(decodeAbiString("0xzz"), "");
});

function sample(metric: ChartSpec["metric"], scale = 1n): ChartData {
  const s = { ...spec, metric };
  const logs: TransferLog[] = [];
  for (let i = 0; i < 240; i++) logs.push({ block: 1001 + i * 5, from: i % 3 ? A : B, to: i % 5 ? C : `0x${String(i).padStart(40, "4")}`, value: BigInt((i % 17) + 1) * 10n ** 17n * scale });
  return { spec: s, token: { address: EXAMPLE_TOKEN, symbol: "WETH", name: "Wrapped Ether", decimals: 18 }, time: { from: 1_797_000_000, to: 1_797_000_000 + 3600 }, ...bucketize(s, logs) };
}

test("the card's words: the total as counted, the window, the block range; never a burn", () => {
  const w = chartWords(sample("volume"));
  assert.equal(w.headline, "214.5 WETH moved");
  assert.match(w.support, /^\d\d:\d\d–\d\d:\d\d UTC, \d+ \w{3} 2026 · 1 hour on Robinhood Chain$/);
  assert.equal(w.source, "Blocks 1,001–2,200. Scan to read them again: lumeo.technology/chart");
  assert.equal(chartWords(sample("transfers")).headline, "240 WETH transfers");
  assert.match(chartWords(sample("addresses")).headline, /^\d+ active WETH addresses$/);
  for (const m of ["volume", "transfers", "addresses"] as const) {
    const all = Object.values(chartWords(sample(m))).join(" ");
    assert.ok(!/burn/i.test(all) && !/LUMEO/.test(all), all);
  }
});

test("the card is a frame that passes every check, over every kit, chart format and metric; its QR survives save and open", () => {
  let frames = 0;
  for (const kit of [SAMPLE_KIT, ...STARTER_KITS.map((k) => kitFromStored({ ...k, useExtra: true }))]) {
    for (const f of CHART_FORMATS) {
      for (const [m, scale] of [["volume", 10n ** 9n], ["transfers", 1n], ["addresses", 1n]] as const) {
        const data = sample(m, scale);
        const r = chartFrame(emptyDoc(), kit, data, f);
        assert.ok(r, `${kit.name} ${f} ${m}: no frame`);
        const rep = checkFrame(r.doc, kit, r.id);
        assert.ok(rep.pass, `${kit.name} ${f} ${m}: ${rep.checks.filter((c) => !c.pass).map((c) => `${c.name}: ${c.detail}`).join("; ")}`);
        const nodes = Object.values(r.doc.nodes);
        const head = nodes.find((n): n is TextNode => n.type === "text" && n.role === "headline")!;
        assert.equal(head.text, chartWords(data).headline, `${kit.name} ${f} ${m}: the headline keeps its exact figure`);
        assert.equal(nodes.filter((n) => n.type === "rect" && n.name.startsWith("Bar ")).length, 12);
        const l = flattenFrame(r.doc, kit, r.id).layout;
        const issues = cropIssues(xPlacement(f, l.width, l.height, { alt: true, domain: "a-longer-domain.example.org" }), marksOf(l));
        assert.deepEqual(issues, [], `${kit.name} ${f} ${m}: Preview on X`);
        frames++;
      }
    }
  }
  assert.ok(frames >= 60);
  const r = chartFrame(emptyDoc(), SAMPLE_KIT, sample("transfers"), "post-16x9")!;
  const back = parseDesign(designFile(r.doc))!;
  const qr = Object.values(back.doc.nodes).find((n): n is QrNode => n.type === "qr");
  assert.equal(qr?.data, chartUrl(sample("transfers").spec));
});
