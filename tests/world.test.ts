import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "../src/lib/game/link.ts";
import { AREAS, decodeFlight, encodeFlight, EYE, flightAt, flightSeconds, groundAt, MONUMENT, PATHS, POINTS, readWorldLink, START, STYLES, walk, worldLink, wrapDeg, type View } from "../src/lib/world.ts";

const ORIGIN = "https://lumeo.technology";
const near = (a: number, b: number, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const square = (side: number): Pixels => {
  const rgba = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if (Math.abs(x - side / 2) < side / 3 && Math.abs(y - side / 2) < side / 4) rgba.set([255, 107, 53, 255], (y * side + x) * 4);
  return { w: side, h: side, rgba };
};

test("world: every style starts on its own floor, looking at the monument", () => {
  for (const s of STYLES) {
    const v = START[s], y = groundAt(s, v.x, v.z);
    assert.notEqual(y, null, s);
    near(v.y, y! + EYE);
    // Facing -z from +z: the monument at the origin is straight ahead.
    assert.ok(v.z > MONUMENT && v.yaw === 0, s);
  }
});

test("world: nobody walks into the monument or off the edge, and a wall lets you slide along it", () => {
  for (const s of STYLES) {
    assert.equal(groundAt(s, 0, 0), null, `${s}: the monument`);
    assert.equal(groundAt(s, 0, 60), null, `${s}: far off`);
    assert.deepEqual(walk(s, 0, 5, 0, 1), { x: 0, z: 5 }, `${s}: straight into the plinth`);
  }
  // In the gallery the side wall stops x, but the step along the hall still goes.
  assert.deepEqual(walk("gallery", 4, 10, 4.5, 10.5), { x: 4, z: 10.5 });
  // The terraces step up towards the monument.
  assert.ok(groundAt("terraces", 0, 18)! < groundAt("terraces", 0, 10)! && groundAt("terraces", 0, 10)! < groundAt("terraces", 0, 4)!);
  assert.equal(AREAS.terraces.length, 3);
});

test("world: a flight passes through every point, eases at both ends and turns the short way", () => {
  const pts: View[] = [
    { x: 0, y: 2, z: 10, yaw: 170, pitch: 0 },
    { x: 5, y: 3, z: 5, yaw: -170, pitch: 10 },
    { x: 0, y: 4, z: -5, yaw: -150, pitch: -5 },
  ];
  assert.deepEqual(flightAt(pts, 0), pts[0]);
  const end = flightAt(pts, 1);
  near(end.x, 0); near(end.z, -5); near(end.yaw, -150);
  // Halfway through two legs is the middle point, exactly.
  const mid = flightAt(pts, 0.5);
  near(mid.x, 5); near(mid.y, 3); near(mid.yaw, -170);
  // 170° to -170° goes through 180°, never back through 0°.
  for (let u = 0; u <= 0.5; u += 0.02) assert.ok(Math.abs(flightAt(pts, u).yaw) >= 165, `u=${u}`);
  // Slow at the start: the first tenth of the time covers much less than a tenth of the first leg.
  assert.ok(Math.hypot(flightAt(pts, 0.05).x, flightAt(pts, 0.05).z - 10) < 0.2);
  assert.equal(flightSeconds(3), 8);
  assert.equal(flightSeconds(5), 14);
});

test("world: the ready-made paths are three to five points and each looks towards the monument", () => {
  for (const s of STYLES) {
    const p = PATHS[s];
    assert.ok(p.length >= POINTS.min && p.length <= POINTS.max, s);
    for (const v of p) {
      // The way the camera looks against the way to the origin: within 45°.
      const look = Math.atan2(-Math.sin((v.yaw * Math.PI) / 180), -Math.cos((v.yaw * Math.PI) / 180)), to = Math.atan2(-v.x, -v.z);
      if (s === "gallery" && Math.abs(v.x) > 2) continue; // these two look across the hall at the posters
      assert.ok(Math.abs(wrapDeg(((look - to) * 180) / Math.PI)) < 45, `${s} ${JSON.stringify(v)}`);
    }
  }
});

test("world: a flight travels in the link and every number in it is held to the world", () => {
  const back = decodeFlight(encodeFlight(PATHS.plaza))!;
  assert.equal(back.length, PATHS.plaza.length);
  back.forEach((v, i) => { near(v.x, PATHS.plaza[i].x, 0.05); near(v.yaw, wrapDeg(PATHS.plaza[i].yaw), 0.5); });
  assert.deepEqual(decodeFlight("1_2_3_400_90~0_0_0_0_0~99_99_-99_0_-90"), [
    { x: 1, y: 2, z: 3, yaw: 40, pitch: 45 },
    { x: 0, y: 0.4, z: 0, yaw: 0, pitch: 0 },
    { x: 40, y: 14, z: -40, yaw: 0, pitch: -45 },
  ]);
  for (const bad of [null, "", "1_2_3_4_5~1_2_3_4_5", "1_2_3_4~1_2_3_4_5~1_2_3_4_5", "a_2_3_4_5~1_2_3_4_5~1_2_3_4_5", Array(6).fill("1_2_3_4_5").join("~")]) assert.equal(decodeFlight(bad), null, String(bad));
});

test("world: a ready-made kit goes by its id with its tagline; anything unknown falls back", () => {
  const link = worldLink(ORIGIN, "terraces", { id: "starter_midnight", line: "Brand in the browser" }, PATHS.terraces), u = new URL(link);
  assert.match(link, /^https:\/\/lumeo\.technology\/world\?style=terraces&kit=starter_midnight&line=Brand\+in\+the\+browser&fly=[\d._~-]+$/);
  const want = readWorldLink(u.search, u.hash);
  assert.equal(want.style, "terraces"); assert.equal(want.kit, "starter_midnight"); assert.equal(want.line, "Brand in the browser"); assert.equal(want.packed, null);
  assert.equal(want.flight?.length, PATHS.terraces.length);
  assert.deepEqual(readWorldLink("?style=castle&line=%E2%80%AEevil%0Aline", ""), { style: "plaza", kit: null, line: "evil line", packed: null, flight: null });
});

test("world: an own kit travels packed after the # in /play's own format", () => {
  const game = cleanGame({ name: "Square One", message: "Made in the browser", colors: ["#0B0A0A", "#FF6B35", "#F4F1EA"], display: "display", body: "text", scene: null })!;
  const link = worldLink(ORIGIN, "gallery", { packed: encodeGame(game, fitLogo(square).bytes) }), u = new URL(link), want = readWorldLink(u.search, u.hash);
  assert.equal(want.style, "gallery"); assert.equal(want.flight, null);
  const s = decodeGame(want.packed!)!;
  assert.equal(s.game.name, "Square One"); assert.equal(s.game.message, "Made in the browser"); assert.deepEqual(s.game.colors, game.colors);
});

test("world: the page is listed, drawn in the browser, and never loads three.js before it is needed", () => {
  const chrome = readFileSync("src/components/Chrome.tsx", "utf8"), page = readFileSync("src/components/world/World.tsx", "utf8"), scene = readFileSync("src/components/world/scene.ts", "utf8");
  assert.match(chrome, /href: "\/world"/);
  assert.match(page, /[^.]import\("\.\/scene"\)/);
  assert.doesNotMatch(page, /from "three"/);
  assert.doesNotMatch(page + scene, /fetch\(/);
  // The clip goes through the shared encoder, at full HD.
  assert.match(scene, /import \{ encode[^}]*\} from "\.\.\/video"/);
  assert.match(scene, /w: 1920, h: 1080/);
});
