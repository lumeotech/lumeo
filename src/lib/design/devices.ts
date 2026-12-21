import { hexToRgb, luminance } from "../color.ts";
import type { Kit } from "../kit.ts";
import { PREVIEW_MAX, renderSide } from "./materials.ts";
import { paintHex, type DeviceAngle, type DeviceKind, type DeviceNode, type Doc } from "./model.ts";

/**
 * Device mockups: a screenshot inside a phone, a laptop or a browser window. A device node stores the kind, the angle,
 * the finish, a kit role for its body and the screenshot; never pixels of the device. In a frame it flattens to an
 * image layer whose src is a key, "material:<kit colors>|device:...", so the canvas, PNG, SVG, video and Every size
 * resolve it through the same cache as the brand materials (components/design/material-render.ts), and
 * device-render.ts draws it in 3D. This file is the pure part: the shapes, the camera, the key and the screen crop.
 */

export const DEVICES: { id: DeviceKind; name: string }[] = [{ id: "phone", name: "Phone" }, { id: "laptop", name: "Laptop" }, { id: "browser", name: "Browser" }];
export const DEVICE_ANGLES: { id: DeviceAngle; name: string }[] = [{ id: "front", name: "Front" }, { id: "left", name: "Left" }, { id: "right", name: "Right" }];
export const FINISHES: { id: DeviceNode["finish"]; name: string }[] = [{ id: "chrome", name: "Chrome" }, { id: "satin", name: "Satin" }];
export const deviceName = (k: DeviceKind) => DEVICES.find((d) => d.id === k)!.name;

// ---- shapes ----------------------------------------------------------------------------------------------------

/** A rounded slab: width, height and depth, its corner radius and the rounding of its edges. Units are about 1 mm. */
export type Slab = { w: number; h: number; d: number; r: number; bevel: number };
export type P3 = [number, number, number];
/** Where a slab sits: turned about x by `tilt`, then moved. */
export type Part = Slab & { at: P3; tilt: number };
/** The screen: a rounded rect on the front of a part, its centre `y` off the part's own. */
export type Screen = { part: number; w: number; h: number; r: number; y: number };

const LID_TILT = -0.2, LID_H = 210, LAP_W = 316, DECK = 216;
/** The browser window's title bar, as high as two lines of tabs and address. */
export const BAR = 27;

export const SHAPES: Record<DeviceKind, { parts: Part[]; screen: Screen }> = {
  phone: { parts: [{ w: 73, h: 152, d: 8.4, r: 12.5, bevel: 2.6, at: [0, 0, 0], tilt: 0 }], screen: { part: 0, w: 66.6, h: 145.6, r: 9.6, y: 0 } },
  laptop: {
    parts: [
      { w: LAP_W, h: LID_H, d: 5, r: 10, bevel: 1.6, at: [0, (LID_H / 2) * Math.cos(LID_TILT) + 2, (LID_H / 2) * Math.sin(LID_TILT)], tilt: LID_TILT },
      { w: LAP_W, h: DECK, d: 9, r: 10, bevel: 2.4, at: [0, -5, DECK / 2 - 2], tilt: -Math.PI / 2 },
    ],
    screen: { part: 0, w: LAP_W - 12, h: LID_H - 20, r: 4.5, y: 3 },
  },
  browser: { parts: [{ w: 300, h: 187.5 + BAR, d: 5, r: 7, bevel: 1.4, at: [0, 0, 0], tilt: 0 }], screen: { part: 0, w: 298, h: 187.5, r: 0, y: -BAR / 2 + 1 } },
};

/** How the whole device is turned (about x, y, z) and how far the camera stands, in device heights or widths. */
export const POSE: Record<DeviceKind, Record<DeviceAngle, P3>> = {
  phone: { front: [0, 0, 0], left: [0.16, 0.52, -0.1], right: [0.16, -0.52, 0.1] },
  laptop: { front: [0.17, 0, 0], left: [0.3, 0.56, 0], right: [0.3, -0.56, 0] },
  browser: { front: [0, 0, 0], left: [0.1, 0.42, 0], right: [0.1, -0.42, 0] },
};
const FAR: Record<DeviceKind, number> = { phone: 620, laptop: 1250, browser: 950 };
/** The point of the device the camera looks at. */
const CENTER: Record<DeviceKind, P3> = { phone: [0, 0, 0], laptop: [0, 78, 60], browser: [0, 0, 0] };
export const cameraOf = (k: DeviceKind) => ({ far: FAR[k], center: CENTER[k] });

const turnX = ([x, y, z]: P3, a: number): P3 => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const turnY = ([x, y, z]: P3, a: number): P3 => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const turnZ = ([x, y, z]: P3, a: number): P3 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];

/** A point of a part, as the camera sees it: its place on the plane one unit ahead (three.js: rotation order XYZ). */
function seen(k: DeviceKind, angle: DeviceAngle, part: Part, p: P3): [number, number] {
  const [rx, ry, rz] = POSE[k][angle], c = CENTER[k], q = turnX(p, part.tilt);
  const [x, y, z] = turnX(turnY(turnZ([q[0] + part.at[0] - c[0], q[1] + part.at[1] - c[1], q[2] + part.at[2] - c[2]], rz), ry), rx);
  return [x / (FAR[k] - z), y / (FAR[k] - z)];
}

/** Points around a rounded rect about the origin, counter-clockwise, with their outward normals. */
export function ringOf(w: number, h: number, r: number, seg: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], c) => {
    for (let i = 0; i <= seg; i++) {
      const a = (c + i / seg) * (Math.PI / 2), nx = Math.cos(a), ny = Math.sin(a);
      out.push([sx * (w / 2 - r) + nx * r, sy * (h / 2 - r) + ny * r, nx, ny]);
    }
  });
  return out;
}

export type View = { left: number; right: number; top: number; bottom: number; aspect: number };
const views = new Map<string, View>();
/** The camera's window, cut to the device's outline with a hair of room for its smooth edge: the node's box is the device. */
export function viewOf(k: DeviceKind, angle: DeviceAngle): View {
  const id = `${k}:${angle}`, hit = views.get(id);
  if (hit) return hit;
  const pts = SHAPES[k].parts.flatMap((s) => ringOf(s.w, s.h, s.r, 8).flatMap(([x, y]) => [s.d / 2, -s.d / 2].map((z) => seen(k, angle, s, [x, y, z]))));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = (Math.max(...xs) - Math.min(...xs)) * 0.008;
  const v = { left: Math.min(...xs) - pad, right: Math.max(...xs) + pad, top: Math.max(...ys) + pad, bottom: Math.min(...ys) - pad };
  const view = { ...v, aspect: (v.right - v.left) / (v.top - v.bottom) };
  views.set(id, view);
  return view;
}

/** A device's width over its height at an angle. Its node always keeps it. */
export const deviceAspect = (n: Pick<DeviceNode, "device" | "angle">) => viewOf(n.device, n.angle).aspect;

/** The screen's corners (top left, top right, bottom right, bottom left) as shares of the node's box. */
export function screenQuad(k: DeviceKind, angle: DeviceAngle): [number, number][] {
  const v = viewOf(k, angle), s = SHAPES[k].screen, part = SHAPES[k].parts[s.part];
  return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
    const [x, y] = seen(k, angle, part, [(sx * s.w) / 2, s.y + (sy * s.h) / 2, part.d / 2]);
    return [(x - v.left) / (v.right - v.left), (v.top - y) / (v.top - v.bottom)];
  });
}

/** The box of a device after its kind or angle changed: the same centre and area, so it neither jumps nor grows. */
export function refit(n: DeviceNode, to: Partial<Pick<DeviceNode, "device" | "angle">>) {
  const next = { device: n.device, angle: n.angle, ...to }, w = Math.sqrt(n.w * n.h * deviceAspect(next)), h = w / deviceAspect(next);
  return { ...next, x: n.x + (n.w - w) / 2, y: n.y + (n.h - h) / 2, w, h };
}

// ---- the screenshot --------------------------------------------------------------------------------------------

/** The device a picture most likely is a screenshot of: tall is a phone, a tall page as wide as a desktop is a browser. */
export function deviceFor(w: number, h: number): DeviceKind {
  if (h > w * 1.2) return w >= 1000 && h / w > 2.6 ? "browser" : "phone";
  return w / h > 1.35 && w / h < 1.85 ? "laptop" : "browser";
}

export type Crop = { sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number };
/**
 * Which part of a picture (iw by ih) shows where on a screen (w by h). Fill covers the screen: a tall picture scrolls
 * from its top (0) to its end (1), a wide one is cut evenly left and right. Fit shows all of it on the kit's ground.
 */
export function screenCrop(iw: number, ih: number, w: number, h: number, fit: "fill" | "fit", scroll: number): Crop {
  if (fit === "fit") {
    const k = Math.min(w / iw, h / ih), dw = iw * k, dh = ih * k;
    return { sx: 0, sy: 0, sw: iw, sh: ih, dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh };
  }
  const k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
  return { sx: (iw - sw) / 2, sy: (ih - sh) * Math.max(0, Math.min(1, scroll)), sw, sh, dx: 0, dy: 0, dw: w, dh: h };
}

// ---- key -------------------------------------------------------------------------------------------------------

/**
 * A screenshot is megabytes of data URL, too long to carry in a key that is compared on every change. It gets a short
 * tag, and the renderer looks the picture up here. Same picture, same tag.
 */
const tags = new Map<string, string>(), shots = new Map<string, string>();
export function shotTag(src: string): string {
  const hit = tags.get(src);
  if (hit) return hit;
  let a = 2166136261, b = 5381;
  for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
  const tag = `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${src.length.toString(36)}`;
  tags.set(src, tag); shots.set(tag, src);
  return tag;
}
export const shotOf = (tag: string) => shots.get(tag) ?? null;

type Look = Pick<DeviceNode, "device" | "angle" | "finish" | "src" | "fit" | "scroll">;
/** The image layer src of a device in a kit. Without a screenshot its screen shows the kit's logo on the kit's ground. */
export const deviceKey = (n: Look, body: string, palette: string[], logoSrc: string) =>
  `material:${palette.join(",")}|device:${n.device}:${n.angle}:${n.finish}:${body}:${n.fit}:${Math.round(n.scroll * 1000)}:${n.src ? "shot" : "logo"}:${shotTag(n.src ?? logoSrc)}`;
export const isDeviceKey = (src: string) => src.startsWith("material:") && src.slice(0, 64).includes("|device:");

export type DeviceSpec = { palette: string[]; device: DeviceKind; angle: DeviceAngle; finish: DeviceNode["finish"]; body: string; fit: "fill" | "fit"; scroll: number; shows: "shot" | "logo"; tag: string };
const KEY = /^material:((?:#[0-9a-fA-F]{6},?)+)\|device:(phone|laptop|browser):(front|left|right):(chrome|satin):(#[0-9a-fA-F]{6}):(fill|fit):(\d{1,4}):(shot|logo):(\w+)$/;
export function parseDeviceKey(key: string): DeviceSpec | null {
  const m = KEY.exec(key);
  if (!m) return null;
  return {
    palette: m[1].split(","), device: m[2] as DeviceKind, angle: m[3] as DeviceAngle, finish: m[4] as DeviceNode["finish"], body: m[5], fit: m[6] as "fill" | "fit",
    scroll: Number(m[7]) / 1000, shows: m[8] as "shot" | "logo", tag: m[9],
  };
}

/** Whether two keys show the same screenshot in the same device at the same angle (the kit, finish and scroll may differ). */
export const sameShot = (a: string, b: string) => {
  const p = parseDeviceKey(a), q = parseDeviceKey(b);
  return !!p && !!q && p.device === q.device && p.angle === q.angle && p.tag === q.tag;
};

/** While a device is drawn again (a scroll, a new finish), its last picture at the same angle stands in, so it never blinks. */
export function nearDevice<T>(images: Map<string, T> | undefined, key: string): T | undefined {
  if (!images || !isDeviceKey(key)) return undefined;
  const shape = (k: string) => k.slice(k.indexOf("|")).split(":").slice(0, 3).join(":");
  let near: T | undefined;
  for (const [k, v] of images) if (isDeviceKey(k) && shape(k) === shape(key) && (k.endsWith(key.slice(key.lastIndexOf(":"))) || !near)) near = v;
  return near;
}

/** The kit color that reads best on `on`: the browser window's tabs and address are drawn in it. */
export const inkOn = (on: string, palette: string[]) => {
  const l = luminance(hexToRgb(on));
  return [...palette].sort((a, b) => Math.abs(luminance(hexToRgb(b)) - l) - Math.abs(luminance(hexToRgb(a)) - l))[0];
};

/** The device keys a document shows on the canvas, with the side each is drawn at (as materialNeeds for materials). */
export function deviceNeeds(d: Doc, kit: Kit, palette: string[]): [string, number][] {
  const out = new Map<string, number>();
  for (const n of Object.values(d.nodes)) {
    if (n.type !== "device" || n.hidden) continue;
    const key = deviceKey(n, paintHex(kit, n.paint), palette, kit.logo.src), side = renderSide("shader", Math.min(PREVIEW_MAX, Math.max(n.w, n.h)));
    out.set(key, Math.max(out.get(key) ?? 0, side));
  }
  return [...out];
}
