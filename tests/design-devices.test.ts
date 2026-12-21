import assert from "node:assert/strict";
import { test } from "node:test";
import { autoFixFrame, checkFrame } from "../src/lib/design/checks.ts";
import { addDevice, deviceAt, makeDevice, putInDevice } from "../src/lib/design/device-place.ts";
import {
  DEVICE_ANGLES, deviceAspect, deviceFor, deviceKey, deviceNeeds, DEVICES, isDeviceKey, nearDevice, parseDeviceKey, refit, sameShot, screenCrop, screenQuad, shotOf,
} from "../src/lib/design/devices.ts";
import { designFile, parseDesign } from "../src/lib/design/file.ts";
import { flattenFrame, kitPalette } from "../src/lib/design/flatten.ts";
import { absRect, emptyDoc, insideRect, overlaps, type DeviceNode, type Doc, type FrameNode } from "../src/lib/design/model.ts";
import { addNode, makeNode, updateNode } from "../src/lib/design/ops.ts";
import { adaptToAll } from "../src/lib/design/sizes.ts";
import type { FormatId } from "../src/lib/formats.ts";
import { cleanTemplate, frameToTemplate } from "../src/lib/my-templates.ts";
import { SAMPLE_KIT, type Kit } from "../src/lib/kit.ts";

const kit = SAMPLE_KIT, SHOT = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
const other: Kit = { ...kit, colors: kit.colors.map((c) => ({ ...c, value: c.role === "accent" ? "#3366FF" : c.value })) };
const all = DEVICES.flatMap((d) => DEVICE_ANGLES.map((a) => [d.id, a.id] as const));

function post(format: FormatId = "post-16x9"): { doc: Doc; frame: string; head: string } {
  let d = emptyDoc();
  const f = makeNode(kit, { type: "frame", format }, 0, 0, null);
  d = addNode(d, kit, f);
  const t = makeNode(kit, { type: "text", text: "The new app is live", size: 80, w: 560 }, 120, 320, f.id);
  return { doc: addNode(d, kit, t), frame: f.id, head: t.id };
}

test("every screen sits inside its device's box, and left and right mirror each other", () => {
  for (const [k, a] of all) {
    for (const [x, y] of screenQuad(k, a)) assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${k} ${a}: ${x}, ${y}`);
    assert.ok(deviceAspect({ device: k, angle: a }) > 0.4 && deviceAspect({ device: k, angle: a }) < 2, `${k} ${a}`);
  }
  for (const { id: k } of DEVICES) {
    const [tl, tr] = screenQuad(k, "left"), [mtl, mtr] = screenQuad(k, "right");
    assert.ok(Math.abs(tl[0] - (1 - mtr[0])) < 1e-9 && Math.abs(tr[1] - mtl[1]) < 1e-9, k);
  }
  // A turned screen is in perspective: its near edge is longer than its far one.
  const [tl, tr, br, bl] = screenQuad("browser", "left"), len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  assert.ok(Math.abs(len(tl, bl) - len(tr, br)) > 0.04);
});

test("fill scrolls a tall screenshot from its top to its end; fit shows all of it", () => {
  const top = screenCrop(1000, 4000, 300, 600, "fill", 0), end = screenCrop(1000, 4000, 300, 600, "fill", 1);
  assert.deepEqual([top.sx, top.sy, top.sw, top.sh], [0, 0, 1000, 2000]);
  assert.equal(end.sy + end.sh, 4000);
  const wide = screenCrop(2000, 1000, 300, 600, "fill", 0.5);
  assert.deepEqual([wide.sx, wide.sw, wide.sy], [750, 500, 0], "a wide one is cut evenly");
  const fit = screenCrop(1000, 4000, 300, 600, "fit", 1);
  assert.deepEqual([fit.sw, fit.sh, fit.dw, fit.dh, fit.dx], [1000, 4000, 150, 600, 75]);
});

test("a screenshot's shape picks the device", () => {
  assert.deepEqual([deviceFor(390, 844), deviceFor(1440, 900), deviceFor(1440, 6200), deviceFor(1170, 2532), deviceFor(2400, 900)], ["phone", "laptop", "browser", "phone", "browser"]);
});

test("a device flattens to a picture keyed by kit, look and screenshot, and the key reads back", () => {
  const { doc, frame } = post();
  const { doc: d, id } = addDevice(doc, kit, frame, { device: "phone", src: SHOT });
  const n = d.nodes[id] as DeviceNode;
  assert.ok(!JSON.stringify({ ...n, src: null }).includes("#"), "colors are kit roles, never hex");
  const keyIn = (k: Kit) => { const f = flattenFrame(d, k, frame), l = f.layout.layers[f.owners.indexOf(id)]; return l.type === "image" ? l.src : ""; };
  const key = keyIn(kit), spec = parseDeviceKey(key)!;
  assert.ok(isDeviceKey(key) && key.length < 200, "the key never carries the screenshot itself");
  assert.deepEqual([spec.device, spec.angle, spec.finish, spec.shows, spec.palette], ["phone", "left", "chrome", "shot", kitPalette(kit)]);
  assert.equal(shotOf(spec.tag), SHOT);
  assert.notEqual(keyIn(other), key, "another kit draws it again");
  assert.deepEqual(deviceNeeds(d, kit, kitPalette(kit)).map(([k]) => k), [key]);
  for (const bad of [key.replace("phone", "watch"), key.replace("chrome", "rock"), `${key}/x`]) assert.equal(parseDeviceKey(bad), null, bad);
});

test("while a device is redrawn, the same device at the same angle stands in", () => {
  const p = kitPalette(kit), look = { device: "phone", angle: "left", finish: "chrome", src: SHOT, fit: "fill", scroll: 0 } as const;
  const a = deviceKey(look, "#000000", p, ""), b = deviceKey({ ...look, scroll: 0.5 }, "#000000", p, ""), c = deviceKey({ ...look, angle: "front" }, "#000000", p, "");
  assert.equal(nearDevice(new Map([[a, 1]]), b), 1);
  assert.equal(nearDevice(new Map([[a, 1]]), c), undefined);
  assert.equal(sameShot(a, b) && !sameShot(a, c) && !sameShot(a, "material:#000000|shader:silk:1"), true);
  assert.equal(nearDevice(new Map([["material:#000000|shader:silk:1", 1]]), b), undefined);
});

test("a device keeps its shape when resized, and its centre and area when turned", () => {
  const { doc, frame } = post();
  const { doc: d, id } = addDevice(doc, kit, frame, { device: "laptop", src: null });
  const wide = updateNode(d, kit, id, { w: 500, h: 40 }).nodes[id] as DeviceNode;
  assert.ok(Math.abs(wide.w / wide.h - deviceAspect(wide)) < 0.01);
  const n = d.nodes[id] as DeviceNode, r = refit(n, { device: "phone" });
  assert.ok(Math.abs(r.w * r.h - n.w * n.h) < 1 && Math.abs(r.x + r.w / 2 - n.x - n.w / 2) < 1e-6);
});

test("a device saves and opens; older files stay version 1 and 2 and still open; bad values are cleaned", () => {
  const { doc, frame } = post();
  const { doc: d, id } = addDevice(doc, kit, frame, { device: "browser", src: SHOT, scroll: 0.4, finish: "satin" });
  const raw = designFile(d, kit);
  const file = JSON.parse(typeof raw === "string" ? raw : JSON.stringify(raw));
  assert.equal(file.lumeoDesign, 3);
  assert.deepEqual(parseDesign(JSON.stringify(file))!.doc.nodes[id], d.nodes[id]);
  const plain = designFile(doc, kit), old = JSON.parse(typeof plain === "string" ? plain : JSON.stringify(plain));
  assert.equal(old.lumeoDesign, 1, "a design without a device opens in older versions too");
  assert.ok(parseDesign(JSON.stringify(old)));
  const list = Array.isArray(file.doc.nodes) ? file.doc.nodes : Object.values(file.doc.nodes);
  Object.assign(list.find((n: DeviceNode) => n.id === id), { angle: "up", finish: "rock", scroll: 9, src: "https://evil.example/a.png", paint: "#ff0000" });
  const c = parseDesign(JSON.stringify(file))!.doc.nodes[id] as DeviceNode;
  assert.deepEqual([c.angle, c.finish, c.scroll, c.src, c.paint], ["front", "chrome", 1, null, "text"]);
});

test("a device lands beside the words, inside the frame, and the design still passes", () => {
  for (const format of ["post-16x9", "square", "story"] as FormatId[]) for (const { id: device } of DEVICES) {
    const { doc, frame, head } = post(format);
    const { doc: d, id } = addDevice(doc, kit, frame, { device, src: SHOT });
    const f = absRect(d, frame), r = absRect(d, id);
    assert.ok(insideRect(r, f), `${format} ${device} is inside`);
    assert.ok(!overlaps(r, absRect(d, head)), `${format} ${device} stays off the headline`);
    assert.ok(r.w * r.h > f.w * f.h * 0.08, `${format} ${device} is big enough to read`);
  }
});

test("a picture goes into a device under its own id and order, and a drop finds the device under it", () => {
  const { doc, frame } = post();
  const img = makeNode(kit, { type: "image", src: SHOT, w: 600, h: 375 }, 860, 260, frame);
  const d = addNode(doc, kit, img), r = putInDevice(d, kit, img.id, { w: 1440, h: 900 });
  const n = r.doc.nodes[img.id] as DeviceNode;
  assert.deepEqual([n.type, n.device, n.src, n.parent], ["device", "laptop", SHOT, frame]);
  assert.deepEqual((r.doc.nodes[frame] as FrameNode).children.length, (d.nodes[frame] as FrameNode).children.length);
  const b = absRect(r.doc, img.id);
  assert.equal(deviceAt(r.doc, b.x + b.w / 2, b.y + b.h / 2), img.id);
  assert.equal(deviceAt(r.doc, 5, 5), null);
  const loose = makeDevice({ device: "phone", src: null }, { x: 4000, y: 0, w: 200 }, null);
  assert.equal(deviceAt(addNode(r.doc, kit, loose), 4100, 100), loose.id, "off a frame too");
});

test("words over a device fail the checks, and Auto-fix moves the device, not the words", () => {
  const { doc, frame, head } = post();
  const h = absRect(doc, head), n = makeDevice({ device: "browser", src: SHOT }, { x: h.x + 60, y: h.y - 60, w: 620 }, frame);
  const d = addNode(doc, kit, n, 0), bad = checkFrame(d, kit, frame).checks.filter((c) => !c.pass);
  assert.ok(bad.length, "text on a screenshot is not a pass");
  const fixed = autoFixFrame(d, kit, frame);
  assert.ok(checkFrame(fixed, kit, frame).checks.every((c) => c.pass), JSON.stringify(checkFrame(fixed, kit, frame).checks.filter((c) => !c.pass)));
});

test("a device over the logo's clear space is caught", () => {
  const { doc, frame } = post();
  const logo = makeNode(kit, { type: "logo" }, 80, 80, frame), d0 = addNode(doc, kit, logo), l = absRect(d0, logo.id);
  const d = addNode(d0, kit, makeDevice({ device: "phone", src: SHOT }, { x: l.x + l.w + 2, y: l.y, w: 200 }, frame));
  const c = checkFrame(d, kit, frame).checks.find((x) => !x.pass && /device|Phone/i.test(JSON.stringify(x)));
  assert.ok(c, "the check names it");
});

test("Every size keeps the device in shape, inside the frame and off the words", () => {
  for (const { id: device } of DEVICES) {
    const { doc, frame } = post(), { doc: d } = addDevice(doc, kit, frame, { device, src: SHOT });
    const r = adaptToAll(d, kit, frame, ["square", "instagram-portrait", "story", "link-preview", "x-banner"]);
    assert.ok(r.ids.length >= 4);
    for (const id of r.ids) {
      const f = r.doc.nodes[id] as FrameNode, kids = f.children.map((c) => r.doc.nodes[c]), n = kids.find((c) => c.type === "device") as DeviceNode, name = `${device} in ${f.name}`;
      assert.ok(n, name);
      assert.ok(Math.abs(n.w / n.h - deviceAspect(n)) < 0.01, name);
      assert.ok(n.x >= -1 && n.y >= -1 && n.x + n.w <= f.w + 1 && n.y + n.h <= f.h + 1, `${name} stays inside`);
      for (const t of kids.filter((c) => c.type === "text")) assert.ok(!overlaps(absRect(r.doc, t.id), absRect(r.doc, n.id)), `${name} is off the words`);
    }
  }
});

test("a saved template keeps the device and drops the screenshot, which may be private", () => {
  const { doc, frame } = post(), { doc: d } = addDevice(doc, kit, frame, { device: "phone", src: SHOT });
  const t = frameToTemplate(d, kit, frame, "App post")!;
  assert.ok(!JSON.stringify(t).includes(SHOT));
  assert.ok(JSON.stringify(cleanTemplate(JSON.parse(JSON.stringify(t)))).includes('"device"'));
});
