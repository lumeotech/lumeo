import assert from "node:assert/strict";
import { test } from "node:test";
import { cellMask, exits, lastFork, logoBox, makeMaze, mazeGrid, mazeLink, mazePdf, mazeTree, oneWay, pull, readMazeLink, runOn, SIZE_IDS, wallsOf, wayTo, type Maze, type SizeId } from "../src/lib/maze.ts";

const N = 200, shape = (fill: (x: number, y: number) => boolean) => Uint8Array.from({ length: N * N }, (_, i) => (fill((i % N) + 0.5, Math.floor(i / N) + 0.5) ? 1 : 0));
const far = (x: number, y: number) => Math.hypot(x - N / 2, y - N / 2);
const LOGOS: Record<string, Uint8Array> = {
  ring: shape((x, y) => far(x, y) < 100 && far(x, y) > 52),
  "ring with a dot inside": shape((x, y) => (far(x, y) < 100 && far(x, y) > 68) || far(x, y) < 28),
  "three bars": shape((x) => x < 45 || (x > 78 && x < 122) || x > 155),
  "an E": shape((x, y) => x < 55 || y < 45 || y > 155 || (y > 78 && y < 122)),
};
const build = (s: Uint8Array, size: SizeId, seed: number) => { const g = mazeGrid(1, size), mask = cellMask(s, N, N, g.w, g.h, g.box); return { mask, m: makeMaze(mask, g.w, g.h, seed)! }; };

/** How many ways there are from start to end without stepping on a cell twice, up to 3. */
function ways(m: Maze): number {
  const on = new Uint8Array(m.w * m.h), at = [m.start], next = [exits(m, m.start)];
  let n = 0; on[m.start] = 1;
  while (at.length && n < 3) {
    const c = next[next.length - 1].pop();
    if (c === undefined) { on[at.pop()!] = 0; next.pop(); continue; }
    if (on[c]) continue;
    if (c === m.end) { n++; continue; }
    on[c] = 1; at.push(c); next.push(exits(m, c));
  }
  return n;
}

test("maze: every cell can be reached and there is exactly one way through, at every size", () => {
  for (const [name, s] of Object.entries(LOGOS)) for (const size of SIZE_IDS) for (const seed of [1, 2, 3]) {
    const { m } = build(s, size, seed);
    assert.ok(oneWay(m), `${name} ${size}`);
    assert.equal(ways(m), 1, `${name} ${size}`);
    assert.equal(mazeTree(m).depth.filter((d) => d < 0).length, 0);
  }
});

test("maze: the way through covers at least 85% of the logo and hardly leaves it", () => {
  for (const [name, s] of Object.entries(LOGOS)) for (const seed of [1, 2, 3]) for (const size of ["medium", "large"] as const) {
    const { m, mask } = build(s, size, seed), way = wayTo(mazeTree(m), m.end), hit = way.filter((c) => mask[c]).length, area = mask.reduce((a, b) => a + b, 0);
    assert.ok(hit / area >= 0.85, `${name} ${size}: ${(hit / area).toFixed(3)} covered`);
    // The rest is only the links between separate parts.
    assert.ok(way.length - hit <= way.length * 0.12, `${name} ${size}: ${way.length - hit} of ${way.length} cells off the logo`);
  }
});

test("maze: the walls do not give the logo away", () => {
  for (const [name, s] of Object.entries(LOGOS)) {
    const share = { in: [0, 0], out: [0, 0], edge: [0, 0] }, straight = { in: [0, 0], out: [0, 0] };
    for (let seed = 1; seed <= 6; seed++) {
      const { m, mask } = build(s, "large", seed);
      for (let i = 0; i < m.w * m.h; i++) {
        for (const [j, bit] of [[i % m.w < m.w - 1 ? i + 1 : -1, 1], [i + m.w < m.w * m.h ? i + m.w : -1, 2]]) {
          if (j < 0) continue;
          const at = share[mask[i] !== mask[j] ? "edge" : mask[i] ? "in" : "out"];
          at[0] += m.open[i] & bit ? 1 : 0; at[1]++;
        }
        const e = exits(m, i), at = straight[mask[i] ? "in" : "out"];
        at[0] += e.length === 2 && [2, 2 * m.w].includes(Math.abs(e[0] - e[1])) ? 1 : 0; at[1]++;
      }
    }
    const [a, b, c] = [share.in, share.out, share.edge].map(([x, y]) => x / y), [p, q] = [straight.in, straight.out].map(([x, y]) => x / y);
    // As many walls inside as out, as many openings across the logo's outline as anywhere, corridors as straight.
    assert.ok(Math.abs(a - b) < 0.05, `${name}: ${a.toFixed(3)} open inside, ${b.toFixed(3)} outside`);
    assert.ok(Math.abs(c - b) < 0.08, `${name}: ${c.toFixed(3)} open across the outline, ${b.toFixed(3)} outside`);
    assert.ok(Math.abs(p - q) < 0.09, `${name}: ${p.toFixed(3)} straight inside, ${q.toFixed(3)} outside`);
  }
});

test("maze: the same seed gives the same maze, another seed another", () => {
  const { m } = build(LOGOS.ring, "medium", 5);
  assert.deepEqual(build(LOGOS.ring, "medium", 5).m, m);
  assert.notDeepEqual(build(LOGOS.ring, "medium", 6).m.open, m.open);
});

test("maze: nothing to draw gives no maze, a wide logo gets a wide one with the logo inside it", () => {
  assert.equal(makeMaze(new Uint8Array(400), 20, 20, 1), null);
  for (const a of [0.2, 0.5, 1, 2.5, 5]) for (const size of SIZE_IDS) {
    const g = mazeGrid(a, size), b = logoBox(g.w, g.h, a);
    assert.ok(g.w % 2 === 0 && g.h % 2 === 0 && (a > 1 ? g.w > g.h : a < 1 ? g.h > g.w : g.w === g.h));
    assert.ok(b.x >= 1 && b.y >= 1 && b.x + b.w <= g.w - 1 && b.y + b.h <= g.h - 1, `${a} ${size}`);
    assert.ok(Math.abs(b.w / b.h - a) < 1e-9);
  }
});

test("maze: a pull follows the corridor and stops at walls, a run stops at a fork, back goes to the last one", () => {
  const { m } = build(LOGOS["an E"], "medium", 4), t = mazeTree(m), way = wayTo(t, m.end);
  // Pulled along cell by cell, the tip walks the whole way.
  let c = m.start;
  for (const to of way) c = pull(m, c, (to % m.w) + 0.5, Math.floor(to / m.w) + 0.5);
  assert.equal(c, m.end);
  // Pulled anywhere at once, it only ever ends on a cell it could walk to.
  for (let i = 0; i < m.w * m.h; i += 7) assert.ok(t.depth[pull(m, m.start, (i % m.w) + 0.5, Math.floor(i / m.w) + 0.5)] >= 0);
  const next = exits(m, m.start)[0], stop = runOn(m, m.start, next);
  assert.ok(exits(m, stop).length !== 2 || stop === m.end);
  const fork = lastFork(m, t, m.end);
  assert.ok(t.depth[fork] < t.depth[m.end] && (fork === m.start || exits(m, fork).length >= 3));
  assert.equal(lastFork(m, t, m.start), m.start);
});

test("maze: the link carries the maze itself, and anything that is not a maze is turned down", () => {
  const { m } = build(LOGOS["three bars"], "large", 9), link = mazeLink("https://lumeo.technology", m, "1.abc.def"), hash = new URL(link).hash;
  assert.equal(new URL(link).pathname + new URL(link).search, "/maze");
  assert.deepEqual(readMazeLink(hash), { maze: m, packed: "1.abc.def" });
  assert.equal(readMazeLink(""), null);
  assert.equal(readMazeLink(hash.slice(0, 200)), null);
  const [v, cells, ...rest] = hash.slice(1).split(".");
  assert.equal(readMazeLink([v, cells.slice(0, -4), ...rest].join(".")), null);
  // One wall knocked out makes a loop: a second way round.
  const i = m.open.findIndex((o, k) => !(o & 1) && k % m.w < m.w - 1), loop = { ...m, open: m.open.map((o, k) => (k === i ? o | 1 : o)) };
  assert.equal(oneWay(loop), false);
  assert.equal(readMazeLink(new URL(mazeLink("https://lumeo.technology", loop, "1.abc.def")).hash), null);
});

test("maze: the walls drawn are the walls there are, and the print keeps the name to its second page", () => {
  const { m } = build(LOGOS.ring, "medium", 3), length = wallsOf(m).reduce((s, [a, b, c, d]) => s + Math.abs(a - c) + Math.abs(b - d), 0);
  const inner = m.w * (m.h - 1) + m.h * (m.w - 1) - (m.w * m.h - 1);
  assert.equal(length, 2 * (m.w + m.h) + inner);
  const pdf = new TextDecoder("latin1").decode(mazePdf(m, "Fen (wick)")), pages = pdf.split("/Type /Page ");
  assert.equal(pages.length - 1, 2);
  assert.ok(!pages[1].includes("Fen") && pages[2].includes("(The answer: Fen \\(wick\\))"));
});
