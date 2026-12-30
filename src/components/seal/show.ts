"use client";

import { pour, press, rimAt, snap, type Look, type Point, type Stamp } from "@/lib/seal";
import { ENVELOPE, openStage, REST, type View } from "./stage";

/** One letter from the first drop of wax to the opened sheet, on one clock. The page, the video and the pictures all play this. */
export type Sealed = { stamp: Stamp; seed: number; look: Look; ink: HTMLCanvasElement };
export type Show = ReturnType<typeof openShow>;
/** Seconds: how long the pressing takes, when the stamp is down in it, and how long a break takes until the letter lies open. */
export const PRESS = 2.9, HIT = 1.65, OPEN = 2.95;
const JUMP = 0.22, DROP = 2.3;
const c01 = (v: number) => Math.min(1, Math.max(0, v)), io = (v: number) => { const k = c01(v); return k * k * (3 - 2 * k); }, soft = (v: number) => { const k = c01(v); return k * k * k * (k * (6 * k - 15) + 10); }, out = (v: number) => 1 - (1 - c01(v)) ** 3, mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A camera over `at`, tilted back and turned. `tall` and `wide` lengths of the desk have to be in the picture. */
type Shot = { at: Point; tall: number; wide: number; tilt: number; turn: number; lift: number };
const REST_SHOT: Shot = { at: [0, -0.34], tall: 4.1, wide: 3.5, tilt: 0.14, turn: 0, lift: 0 };
const POUR_SHOT: Shot = { at: [0, 0.25], tall: 4.4, wide: 3.7, tilt: 0.86, turn: -0.35, lift: 0 };
const FLY_SHOT: Shot = { at: [0, 0.3], tall: 8.4, wide: 6.4, tilt: 0.42, turn: 0.1, lift: 0 };
const OPEN_SHOT: Shot = { at: [0, 0.22], tall: 9.3, wide: 8.3, tilt: 0.1, turn: 0, lift: 0 };
const between = (a: Shot, b: Shot, k: number): Shot => ({ at: [mix(a.at[0], b.at[0], k), mix(a.at[1], b.at[1], k)], tall: Math.exp(mix(Math.log(a.tall), Math.log(b.tall), k)), wide: Math.exp(mix(Math.log(a.wide), Math.log(b.wide), k)), tilt: mix(a.tilt, b.tilt, k), turn: mix(a.turn, b.turn, k), lift: mix(a.lift, b.lift, k) });

/** `grid`: how finely the wax is worked out; `shade`: the shadow map's side. */
export function openShow(canvas: HTMLCanvasElement, { grid, shade, fine = 160 }: { grid: number; shade: number; fine?: number }) {
  const s = openStage(canvas, shade), blank = "#ffffff", e = s.add({ wax: blank, paper: blank, ribbon: blank, inside: blank }), stamp = s.stamp(blank), fall = s.stream(blank, fine), sheet = document.createElement("canvas");
  sheet.width = sheet.height = 4;
  const l = s.letter(sheet, blank); e.root.add(l.root); e.root.rotation.z = 0.1;
  let on: Sealed | null = null, wax: ReturnType<typeof press> | null = null, mode: "rest" | "press" | "open" = "rest", t = 0, todo: (() => void)[] = [], aspect = 1;
  const aim: Point = [0, 0], lamps: Point = [0, 0]; let greet = 1;

  /** Puts everything where it is at `t`. */
  function pose() {
    const u = mode === "open" ? t : 0, p = mode === "press" ? t : null;
    stamp.visible = fall.mesh.visible = false; l.root.visible = false;
    if (p === null) { e.run(null); e.pose(u > JUMP ? u - JUMP : null, DROP); if (u <= JUMP) e.squeeze([1, 1]); e.crack(u > 0 ? u * 9 : -1); }
    else {
      const run = c01((p - 0.1) / 1.2), hit = c01((p - HIT) / 0.1);
      e.pose(null); e.crack(-1); e.run(p < HIT ? 0.05 + 0.95 * run ** 0.9 : null); e.squeeze(p < HIT ? null : [mix(0.9, 1, hit), mix(1.35, 1, hit)]);
      fall.mesh.visible = p < 1.5; if (fall.mesh.visible) fall.flow(REST + 0.16 + 0.05 * run + 9 * Math.max(0, (p - 1.28) / 0.2) + 9 * Math.max(0, 1 - p / 0.12), 9, p, run > 0.9 ? 0.8 : 1);
      const rise = p < HIT ? c01((HIT - p) / 0.36) ** 1.5 * 6 : p < 2 ? 0 : ((p - 2) / 0.3) ** 2 * 6;
      stamp.visible = p > HIT - 0.42 && p < 2.42; stamp.position.set(0, 0, REST + 0.155 + 0.1 * (1 - hit) + rise); stamp.rotation.set(p > 2 ? 0.9 * (p - 2) : 0, 0, 0);
    }
    e.open(9.5 * io((u - 0.72) / 0.5) ** 1.6, soft((u - 1.02) / 0.62));
    if (u > 1.35) {
      // Up out of the envelope, flat between its lining and its front, then over the edge and down in front of it.
      const up = soft((u - 1.42) / 0.55), over = io((u - 1.95) / 0.6), z = Math.max(0.02, over);
      l.root.visible = true; l.root.scale.set(1, 1, over ? z : 0.02);
      l.root.position.set(0.05 * over, mix(mix(ENVELOPE.tip + 1, 4.4, up), 1.72, over), mix(-0.009, 0.5, over) + 0.7 * Math.sin(Math.PI * over));
      l.root.rotation.z = -0.075 * over; l.open(out((u - 2.3) / 0.6), out((u - 2.12) / 0.6));
    }
  }
  function shot(): Shot {
    if (mode === "press") return t < 2 ? between(REST_SHOT, POUR_SHOT, soft(t / 0.45)) : between(POUR_SHOT, REST_SHOT, soft((t - 2) / 0.85));
    if (mode === "open") return t < 1.3 ? between(REST_SHOT, FLY_SHOT, io((t - JUMP) / 0.8)) : between(FLY_SHOT, OPEN_SHOT, io((t - 1.3) / 1.5));
    return REST_SHOT;
  }
  function look(v: Shot): View {
    const tall = Math.max(v.tall, v.wide / aspect), fov = 24, d = tall / 2 / Math.tan((fov * Math.PI) / 360), z = 0.1, across = tall * Math.max(1, aspect);
    return { at: [v.at[0], v.at[1], z], eye: [v.at[0] + d * Math.sin(v.tilt) * Math.sin(v.turn), v.at[1] - d * Math.sin(v.tilt) * Math.cos(v.turn), z + d * Math.cos(v.tilt)], fov, lamps: [lamps[0], lamps[1]], reach: Math.min(8, across * 0.62) };
  }
  function goal(): Point {
    if (mode === "press") return t < 1.9 ? [-1.6, -1.8] : [mix(-1.6, 0.4, io((t - 1.9) / 1)), mix(-1.8, 0.3, io((t - 1.9) / 1))];
    return [0.4 + aim[0] * 1.9 - 2.6 * greet * greet, 0.3 + aim[1] * 1.4];
  }

  return {
    /** Dresses the set. Only what changed is worked out again. */
    wear(next: Sealed) {
      const { look: c } = next;
      if (on?.stamp !== next.stamp || on.seed !== next.seed) {
        wax = press(next.stamp, next.seed, grid); e.pool(pour(next.seed, Math.min(grid, 220)), next.seed); e.wax(wax, next.seed);
        mode = "rest"; t = 0; todo = [];
      }
      if (on?.ink !== next.ink) l.wear(next.ink); else l.paint();
      on = next; e.paint(c); s.desk(c.inside); l.back(c.wax);
      for (const o of stamp.children) { const m = (o as unknown as { material: { uniforms: { uInside: { value: { setStyle(v: string): void } } } } }).material; m.uniforms.uInside.value.setStyle(c.wax); }
      (fall.mesh.material.uniforms.uColor.value as { setStyle(v: string): void }).setStyle(c.wax);
      pose();
    },
    ready() { s.ready(); },
    size(w: number, h: number) { aspect = w / h; s.size(w, h); },
    get mode() { return mode; },
    get done() { return mode === "rest" || (mode === "press" ? t >= PRESS : t >= OPEN); },
    rest() { mode = "rest"; t = 0; pose(); },
    press() { mode = "press"; t = 0; pose(); },
    /** Breaks the seal where it was pressed. `now`: without the way there. */
    snap(at: Point, now = false) {
      if (!on || !wax || mode === "open") return;
      mode = "open"; t = 0; todo = e.snap(snap(wax, on.seed, at));
      if (now) { for (const cut of todo.splice(0)) cut(); t = OPEN; }
      pose();
    },
    /** Straight to the opened letter or the finished seal. */
    end() { for (const cut of todo.splice(0)) cut(); greet = 0; t = mode === "press" ? PRESS : mode === "open" ? OPEN : 0; pose(); },
    aim(x: number, y: number) { aim[0] = x; aim[1] = y; },
    /** The point of the seal at x, y of the picture (-1 to 1, y up), or null beside it. */
    pick(x: number, y: number): Point | null {
      if (mode === "open") return null;
      const eye = s.camera.position, far = eye.clone().set(x, y, 0.5).unproject(s.camera).sub(eye), k = (REST + 0.17 - eye.z) / far.z, a = eye.x + far.x * k, b = eye.y + far.y * k, g = -e.root.rotation.z, px = a * Math.cos(g) - b * Math.sin(g), py = a * Math.sin(g) + b * Math.cos(g);
      return on && Math.hypot(px, py) < rimAt(Math.atan2(py, px), on.seed) * 1.03 ? [px, py] : null;
    },
    /** Goes on by `dt` seconds and says whether anything still moves. */
    step(dt: number): boolean {
      // The pieces are cut one a picture while the cracks run; the jump waits for the last one.
      todo.shift()?.();
      if (mode !== "rest") t = Math.min(t + dt, todo.length ? JUMP * 0.95 : mode === "press" ? PRESS : OPEN);
      if (mode === "press" && t >= PRESS) { mode = "rest"; t = 0; }
      greet = mode === "press" ? 0 : Math.max(0, greet - dt / 1.6);
      const want = goal(), k = mode === "press" ? 1 : 1 - Math.exp(-dt * 8); lamps[0] += (want[0] - lamps[0]) * k; lamps[1] += (want[1] - lamps[1]) * k;
      pose();
      return todo.length > 0 || (mode === "press" || (mode === "open" && t < OPEN)) || greet > 0 || Math.abs(want[0] - lamps[0]) + Math.abs(want[1] - lamps[1]) > 0.004;
    },
    /** The lamps where they belong right now, for a still. */
    settle() { greet = 0; const w = goal(); lamps[0] = w[0]; lamps[1] = w[1]; },
    greet() { greet = 1; const w = goal(); lamps[0] = w[0]; lamps[1] = w[1]; },
    draw() { s.draw(look(shot())); },
    /** The seal and nothing else, on a see-through ground. */
    drawAlone() { e.alone(true); s.draw({ ...look({ ...REST_SHOT, at: [0, 0], tall: 2.5, wide: 2.5, tilt: 0 }), lamps: [0.3, 0.3] }); e.alone(false); },
    close() { s.close(); },
  };
}
