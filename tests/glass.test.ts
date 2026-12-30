import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, DAY, FRAMES, glassLink, glassOf, groundOf, HEART, HOURS, inches, PAPERS, landsAt, LEAST, PIECES, packMark, patternPdf, patternSvg, pieceAt, readGlassLink, sheetOf, SIZES, sunAt, tilesOf, unpackMark, wallNormal, type Frame, type Glass, type Pt, type Room } from "../src/lib/glass.ts";
import { contrast } from "../src/lib/color.ts";
import { markOf, type Mark } from "../src/lib/logo-mark.ts";

const INKS = ["#D01020", "#1040D0"], RGB = [[208, 16, 32], [16, 64, 208]];
/** `at` gives the number of the color, or -1 outside. */
function logo(at: (x: number, y: number) => number, n = 400): Mark {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = at((x + 0.5) / n, (y + 0.5) / n); if (c >= 0) rgba.set([...RGB[c], 255], (y * n + x) * 4); }
  return markOf({ w: n, h: n, rgba }, INKS);
}
const LOGOS: Record<string, Mark> = {
  disc: logo((x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.5 ? 0 : -1)),
  ring: logo((x, y) => { const r = Math.hypot(x - 0.5, y - 0.5); return r < 0.5 && r > 0.28 ? (x < 0.5 ? 0 : 1) : -1; }),
  cross: logo((x, y) => (Math.abs(x - 0.5) < 0.14 || Math.abs(y - 0.5) < 0.14 ? 0 : -1)),
  stairs: logo((x, y) => (y > 1 - Math.ceil(x * 4) / 4 ? (x < 0.5 ? 0 : 1) : -1)),
  bars: logo((x) => (x % 0.4 < 0.2 ? 0 : -1)),
  thin: logo((x, y) => (Math.abs(x - y) < 0.012 ? 0 : -1)),
};
const cut = (m: Mark, frame: Frame = "arch", want?: number) => { const g = glassOf(m, frame, want); assert.ok(g); return g; };
const whole = (p: Pt[]) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + (x * v - u * y) / 2; }, 0);
const all = (run: (g: Glass, name: string) => void) => { for (const [name, m] of Object.entries(LOGOS)) for (const f of FRAMES) run(cut(m, f), `${name}, ${f}`); };

test("glass: the pieces fill the window exactly, and every line inside it has a piece on both sides", () => all((g, name) => {
  assert.ok(Math.abs(g.pieces.reduce((s, p) => s + p.area, 0) - whole(g.rim)) < 1e-9, name);
  const ways = new Map<string, number>();
  for (const p of g.pieces) p.loop.forEach((v, i) => { const k = `${v}>${p.loop[(i + 1) % p.loop.length]}`; ways.set(k, (ways.get(k) ?? 0) + 1); });
  let open = 0;
  for (const [k, n] of ways) { assert.equal(n, 1, `${name}: a line is used twice from one side`); const [a, b] = k.split(">"); if (!ways.has(`${b}>${a}`)) open += Math.hypot(g.points[+a][0] - g.points[+b][0], g.points[+a][1] - g.points[+b][1]); }
  const around = g.rim.reduce((s, p, i) => { const q = g.rim[(i + 1) % g.rim.length]; return s + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
  assert.ok(Math.abs(open - around) < 1e-9, `${name}: only the rim has one side`);
}));

test("glass: every point of the window is in one piece, and no piece is too small to hold", () => all((g, name) => {
  for (let i = 0; i < 300; i++) {
    const p: Pt = [((i * 0.754877) % 1) * 1.2 - 0.6, ((i * 0.569841) % 1) * 1.1 - 0.55], n = g.pieces.filter((_, k) => pieceAt({ ...g, pieces: [g.pieces[k]] }, p) === 0).length;
    assert.equal(n, 1, `${name} at ${p}`);
  }
  for (const p of g.pieces) assert.ok(p.area >= LEAST && p.room > 0.012, `${name}: piece ${p.no} is ${p.area.toFixed(4)}, ${p.room.toFixed(3)} wide`);
  assert.deepEqual(g.pieces.map((p) => p.no), g.pieces.map((_, i) => i + 1));
}));

test("glass: the glass has the logo's colors where the logo is, and only there", () => {
  const g = cut(LOGOS.ring), at = (x: number, y: number) => g.pieces[pieceAt(g, [x, y])];
  assert.equal(at(-0.39, 0.02).color, "#D01020"); assert.equal(at(0.39, 0.02).color, "#1040D0");
  assert.ok(at(0.02, 0.01).ground); assert.ok(at(0.6, 0.6).ground); assert.ok(!at(-0.02, 0.4).ground);
  for (const p of g.pieces) assert.equal(!p.ground, INKS.includes(p.color));
});

test("glass: no piece keeps a tight inside corner, and more pieces can be asked for", () => {
  const g = cut(LOGOS.cross, "square", PIECES.min);
  for (const p of g.pieces) p.loop.forEach((v, i) => { const [a, b, c] = [g.points[p.loop[(i + p.loop.length - 1) % p.loop.length]], g.points[v], g.points[p.loop[(i + 1) % p.loop.length]]], u = [b[0] - a[0], b[1] - a[1]], w = [c[0] - b[0], c[1] - b[1]]; assert.ok(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]) > -0.5, `piece ${p.no}`); });
  assert.ok(cut(LOGOS.cross, "square", 60).pieces.length > g.pieces.length + 20);
  assert.equal(cut(LOGOS.thin).bolder, true);
});

test("glass: the sun is highest at noon, and its light lands where the ray says", () => {
  const room: Room = { up: 1.2, wall: { x: 1.1, turn: 0.75 } };
  assert.ok(Math.abs(sunAt(12)[0]) < 1e-12); assert.ok(-sunAt(12)[1] > -sunAt(10)[1] && -sunAt(10)[1] > -sunAt(8)[1]);
  for (let h = HOURS.min; h <= HOURS.max; h += 0.5) { const s = sunAt(h); assert.ok(Math.abs(Math.hypot(...s) - 1) < 1e-12 && s[1] < 0 && s[2] > 0, `${h}`); }
  // At noon a point as high as h lands h / tan(height of the sun) into the room, straight ahead.
  const up = Math.asin(-sunAt(12)[1]), noon = landsAt(room, sunAt(12), [0.3, 0.2]);
  assert.equal(noon.on, "floor"); assert.ok(Math.abs(noon.at[0] - 0.3) < 1e-12 && Math.abs(noon.at[2] - 1.4 / Math.tan(up)) < 1e-9);
  // Early light crosses to the wall on the right, and stays on its plane.
  const early = landsAt(room, sunAt(7.75), [0.3, 0.2]), n = wallNormal(room);
  assert.equal(early.on, "wall"); assert.ok(early.at[1] > 0 && Math.abs((early.at[0] - 1.1) * n[0] + early.at[2] * n[2]) < 1e-9);
  assert.ok(landsAt(room, sunAt(15), [0, 0]).at[0] < 0);
});

test("glass: a logo that would close up or fall into specks is turned down", () => {
  assert.equal(glassOf(logo(() => -1)), null);
  assert.equal(glassOf(logo((x, y) => ((x * 9) % 1 < 0.12 || (y * 9) % 1 < 0.12 ? 0 : -1))), null);
  assert.equal(glassOf(logo((x, y) => (Math.hypot(((x * 11) % 1) - 0.5, ((y * 11) % 1) - 0.5) < 0.38 ? 0 : -1))), null);
});

test("glass: a pale logo stands on darker glass", () => {
  for (const kit of [[], ["#FAFAFA", "#0A0A0A"], ["#FFFFFF", "#7048E8"]]) for (const c of groundOf(["#FAFAFA"], kit)) assert.ok(contrast(c, "#FAFAFA") > 1.5, c);
  assert.ok(groundOf(["#D01020"]).every((c) => contrast(c, "#D01020") > 1.5));
});

const text = (pdf: Uint8Array) => new TextDecoder("latin1").decode(pdf);
test("glass: the pattern has its true size, and every number lies inside its piece", () => all((g, name) => {
  for (const size of SIZES) {
    const s = sheetOf(g, size, name);
    assert.ok(Math.abs(Math.max(s.w, s.h) - size * 25.4) < 1e-9, name);
    s.pieces.forEach((p, i) => {
      // The four corners of the number, off the line itself.
      const hw = String(p.no).length * 0.278 * p.text, hh = 0.36 * p.text, loop = p.loop;
      for (const [x, y] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
        let d = Infinity;
        loop.forEach((a, j) => { const b = loop[(j + 1) % loop.length], e = [b[0] - a[0], b[1] - a[1]], q = [p.at[0] + x - a[0], p.at[1] + y - a[1]], t = Math.min(1, Math.max(0, (q[0] * e[0] + q[1] * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1))); d = Math.min(d, Math.hypot(q[0] - e[0] * t, q[1] - e[1] * t)); });
        assert.ok(d > HEART / 2, `${name}: number ${p.no} is on its line`);
      }
      assert.equal(pieceAt(g, g.pieces[i].at), i); assert.ok(p.text > 2, `${name}: number ${p.no} is ${p.text.toFixed(1)} mm`);
    });
  }
}));

test("glass: the pages cover the whole pattern, fit the paper and lap over each other", () => {
  for (const f of FRAMES) for (const size of SIZES) for (const paper of ["letter", "a4"] as const) {
    const s = sheetOf(cut(LOGOS.ring, f), size, "Ring"), t = tilesOf(s, paper), P = PAPERS[paper], e = HEART / 2;
    assert.deepEqual([t.w, t.h].sort(), [P.w, P.h].sort());
    for (const [x, y] of s.pieces.flatMap((p) => p.loop)) for (const [dx, dy] of [[-e, -e], [e, e]]) assert.ok(t.pages.some((p) => x + dx >= p.x - 1e-6 && x + dx <= p.x + t.aw + 1e-6 && y + dy >= p.y - 1e-6 && y + dy <= p.y + t.ah + 1e-6), `${f} ${size} ${paper}`);
    for (const p of t.pages) for (const q of t.pages) if (q.row === p.row && q.col === p.col + 1) assert.ok(Math.abs(p.x + t.aw - q.x - 12) < 1e-9);
    const pdf = text(patternPdf(s, paper));
    assert.equal((pdf.match(/\/Type \/Page /g) ?? []).length, t.pages.length + 1);
    assert.ok(pdf.includes(`/MediaBox [0 0 ${Math.round(t.w * 7200 / 25.4) / 100} ${Math.round(t.h * 7200 / 25.4) / 100}]`));
  }
  const svg = patternSvg(sheetOf(cut(LOGOS.ring), 12, "A <b> & c"));
  assert.match(svg, /width="[\d.]+mm" height="306.39mm"/); assert.ok(!svg.includes("<b>")); assert.equal((svg.match(/id="piece-/g) ?? []).length, (svg.match(/<text /g) ?? []).length);
});

test("glass: inches and hours read the way people say them", () => {
  assert.deepEqual([inches(25.4), inches(50.8 + 3.175), inches(12.7), inches(39.6875)], ["1", "2 1/8", "1/2", "1 9/16"]);
  assert.deepEqual([clock(8), clock(12), clock(12.5), clock(15.25)], ["8:00 AM", "12:00 PM", "12:30 PM", "3:15 PM"]);
});

test("glass: a link brings back the same window, and a bent one falls back", () => {
  const read = (l: string) => { const u = new URL(l); return readGlassLink(u.search, u.hash); };
  assert.deepEqual(read(glassLink("https://x.test", { id: "starter_mono" }, { frame: "round", pieces: 62, hour: 13.25 })), { kit: "starter_mono", packed: null, frame: "round", pieces: 62, hour: 13.25 });
  assert.deepEqual(read(glassLink("https://x.test", { packed: "abc_-1" }, { frame: "square", pieces: 16, hour: 8 })), { kit: null, packed: "abc_-1", frame: "square", pieces: 16, hour: 8 });
  assert.deepEqual(readGlassLink("?frame=oval&pieces=9999&at=x", ""), { kit: null, packed: null, frame: "arch", pieces: PIECES.max, hour: DAY.start });
});

test("glass: an uploaded logo comes back from its link with the outlines and colors it was cut along", () => {
  for (const name of ["ring", "stairs", "cross"]) {
    const g = cut(LOGOS[name]), packed = packMark(g, "My logo", ["#102030"]), back = unpackMark(packed);
    assert.ok(back && packed.length < 1500, name);
    assert.deepEqual([back.name, back.kit], ["My logo", ["#102030"]]);
    for (const [, color, d] of back.svg.matchAll(/fill="(#\w+)"[^>]*? d="([^"]+)"/g)) {
      const area = d.split("Z").filter(Boolean).reduce((s, l) => s + whole(l.slice(1).split("L").map((p) => p.split(" ").map(Number) as Pt)), 0) / 1e6;
      const cutArea = g.pieces.filter((p) => !p.ground && p.color === color).reduce((s, p) => s + p.area, 0);
      assert.ok(Math.abs(Math.abs(area) - cutArea) < 0.004, `${name} ${color}: ${area} for ${cutArea}`);
    }
    assert.equal(unpackMark(packed.slice(0, -20)), null);
  }
  for (const bad of ["", "g1.", "g1.zzzz", "abc", "g1.%%%"]) assert.equal(unpackMark(bad), null);
});
