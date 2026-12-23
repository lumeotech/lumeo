import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanNode, designFile, parseDesign } from "../src/lib/design/file.ts";
import { flattenFrame } from "../src/lib/design/flatten.ts";
import { addMosaic } from "../src/lib/design/mosaic.ts";
import { emptyDoc, newNodeId, type Doc, type FrameNode, type MosaicNode } from "../src/lib/design/model.ts";
import { dotsPath, holderSet, MAX_DOTS, maskCells, MIN_CELLS, mosaicFields, pickHolders, shortWallet, type Holder, type Mask } from "../src/lib/holder-mosaic.ts";
import { SAMPLE_KIT } from "../src/lib/kit.ts";

const TOKEN = "0x00000000000000000000000000000000000000aa";
const ZERO = "0x0000000000000000000000000000000000000000";
const a = (n: number) => `0x${n.toString(16).padStart(40, "0")}`;
const t = (block: number, from: string, to: string, value: bigint) => ({ block, from, to, value });

/** A filled disc in a square mask. */
function disc(side = 200): Mask {
  const on = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) on[y * side + x] = (x - side / 2) ** 2 + (y - side / 2) ** 2 < (side * 0.45) ** 2 ? 1 : 0;
  return { w: side, h: side, on };
}

test("holders are wallets with a positive balance, oldest first; burns, the token and sold-out wallets are left out", () => {
  const logs = [
    t(1, ZERO, a(1), 100n), // mint
    t(2, a(1), a(2), 40n),
    t(3, a(1), a(3), 60n), // a(1) is out
    t(4, a(2), "0x000000000000000000000000000000000000dead", 10n),
    t(5, a(3), TOKEN, 5n),
    t(6, a(3), a(4), 0n), // zero transfers count for nothing
  ];
  const hs = holderSet(logs, TOKEN);
  assert.deepEqual(hs.map((h) => h.address), [a(2), a(3)]);
  assert.ok(hs[0].first < hs[1].first);
});

test("past the cap the most recently active holders are kept, and the signed-in wallet stays in", () => {
  const hs: Holder[] = Array.from({ length: 10 }, (_, i) => ({ address: a(i + 1), first: i, last: i === 0 ? 100 : i }));
  const { picked, capped } = pickHolders(hs, 4);
  assert.equal(capped, true);
  assert.deepEqual(picked.map((h) => h.address), [a(1), a(8), a(9), a(10)], "by recency, then oldest first");
  assert.ok(pickHolders(hs, 4, a(2)).picked.some((h) => h.address === a(2)));
  assert.equal(pickHolders(hs, 4, a(2)).picked.length, 4);
  assert.deepEqual(pickHolders(hs, 20), { picked: hs, capped: false });
});

test("cells fill the shape, at least as many as wanted, the same every time for a token", () => {
  const m = disc();
  for (const want of [MIN_CELLS, 400, MAX_DOTS]) {
    const { cells, dot } = maskCells(m, want, 7);
    assert.ok(cells.length / 2 >= want && cells.length / 2 < want * 1.4, `${want} → ${cells.length / 2}`);
    assert.ok(dot > 0 && dot < 0.05);
    for (let i = 0; i < cells.length; i += 2) assert.ok((cells[i] - 0.5) ** 2 + (cells[i + 1] - 0.5) ** 2 < 0.46 ** 2, "inside the disc");
  }
  assert.deepEqual(maskCells(m, 200, 7), maskCells(m, 200, 7));
  assert.deepEqual(maskCells({ w: 4, h: 4, on: new Uint8Array(16) }, 50), { cells: [], dot: 0 });
});

test("a new holder fills a new cell and the others keep theirs; a crowd past the cells lays the shape out again", () => {
  const hs: Holder[] = Array.from({ length: 30 }, (_, i) => ({ address: a(i + 1), first: i, last: i }));
  const one = mosaicFields(hs, disc(), TOKEN, null);
  assert.ok(one.cells.length / 2 >= MIN_CELLS, "a small token still gets the whole shape");
  assert.equal(one.filled, 30);
  const two = mosaicFields([...hs, { address: a(99), first: 30, last: 30 }], disc(), TOKEN, a(99), one);
  assert.equal(two.cells, one.cells, "same cells");
  assert.equal(two.filled, 31);
  assert.equal(two.you, 30, "the signed-in wallet is the new dot");
  const crowd: Holder[] = Array.from({ length: 3000 }, (_, i) => ({ address: a(i + 1), first: i, last: i }));
  const big = mosaicFields(crowd, disc(), TOKEN, a(5), one);
  assert.equal(big.filled, MAX_DOTS);
  assert.equal(big.capped, true);
  assert.equal(big.holders, 3000);
  assert.notEqual(big.you, null, "kept although it is old");
  assert.equal(mosaicFields(hs, disc(), TOKEN, a(500)).you, null, "not a holder: no dot");
});

test("the layer draws one circle per cell in kit colors, and a file keeps only dots, never addresses", () => {
  assert.equal(shortWallet("0x91ec00000000000000000000000000000000A3D6"), "0x…a3d6");
  assert.equal((dotsPath([0.5, 0.5, 0.25, 0.25], 0.1, { x: 0, y: 0, w: 100, h: 100 }, 0, 2).match(/M/g) ?? []).length, 2);
  let doc: Doc = emptyDoc();
  const frame: FrameNode = { id: newNodeId(), name: "Post", parent: null, x: 0, y: 0, w: 1080, h: 1080, opacity: 1, type: "frame", format: null, fill: "ground", scene: null, seed: 1, radius: 0, layout: null, children: [] };
  doc = { ...doc, nodes: { [frame.id]: frame }, roots: [frame.id] };
  const hs: Holder[] = Array.from({ length: 50 }, (_, i) => ({ address: a(i + 1), first: i, last: i }));
  const fields = mosaicFields(hs, disc(), TOKEN, a(3));
  const r = addMosaic(doc, SAMPLE_KIT, frame.id, { token: TOKEN, symbol: "ORB", shape: "logo", word: "", mode: "all", block: 10, at: new Date(0).toISOString() }, fields, 1);
  const node = r.doc.nodes[r.id] as MosaicNode;
  assert.ok(node.w > 0 && node.w === node.h);
  const paths = flattenFrame(r.doc, SAMPLE_KIT, frame.id).layout.layers.filter((x) => x.type === "path");
  assert.deepEqual(paths.map((x) => x.type === "path" && x.name), ["Empty cells", "Holders", "You"]);
  const count = (s: string) => (s.match(/M/g) ?? []).length;
  assert.equal(paths.reduce((s, x) => s + (x.type === "path" ? count(x.d) : 0), 0), fields.cells.length / 2);
  const text = designFile(r.doc);
  assert.ok(!text.includes(a(3).slice(2)), "no holder address in the file");
  const back = parseDesign(text)!.doc.nodes[r.id] as MosaicNode;
  assert.deepEqual([back.filled, back.you, back.cells.length], [50, fields.you, fields.cells.length]);
  assert.equal(cleanNode("x", { ...node, cells: [2, 0.5] }), null, "a dot outside the box is refused");
  assert.equal(cleanNode("x", { ...node, token: "orb" }), null);
});
