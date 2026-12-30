"use client";

import { contrast, hexToRgb } from "@/lib/color";
import { countdown, momentAt, type Block, type Freeze } from "@/lib/ice";
import type { Mark } from "@/lib/logo-mark";
import type { Stage, View } from "./stage";

const vivid = (c: string) => { const v = hexToRgb(c); return Math.max(...v) - Math.min(...v); };
/** The room's color: the kit's strongest one that the logo hardly uses and that stands off from it, or a hot one of our own. */
export function roomOf(colors: string[], mark: Mark | null): string {
  const own = mark?.colors ?? [], size = own.map((_, l) => mark!.label.reduce((n, v) => n + +(v === l), 0)), all = size.reduce((a, b) => a + b, 0), used = own.filter((_, l) => size[l] > all * 0.12);
  return [...colors.filter((c) => vivid(c) > 90).sort((a, b) => vivid(b) - vivid(a)), "#FF5A14", "#FFB417", "#E8175D", "#0FA3A3"].find((c) => used.every((u) => contrast(c, u) >= 1.8)) ?? "#FF5A14";
}

/** Draws one moment: `part` is how much of the time has gone, `left` what is left of it in ms. */
export type Shoot = (part: number, left: number, freeze: Pick<Freeze, "words">, t: number, w: number, h: number, passes: number, turn?: number, from?: number, to?: number) => void;
/** What is written on the wall: a sheet whose alpha is the ink, `wide` units across, its middle at x, y. */
export type Wall = { sheet: HTMLCanvasElement; wide: number; x: number; y: number; ink: string };

/** Where everything stands: the camera, the clock or the last words. The real ice and the plain picture before it are both set by this, so one can fade into the other. */
export function setting(block: Pick<Block, "half" | "tall">, room: string, font: string) {
  const paper = document.createElement("canvas"), x = paper.getContext("2d", { willReadFrequently: true })!, ink = contrast("#FFFFFF", room) >= 2 ? "#FFFFFF" : "#1B0B05";
  let shown = "", wall: Wall;
  /** Beside the block on a wide picture, over it on a tall one. The last words go on one line, over the logo. */
  function letter(text: string, over: boolean, tall: boolean) {
    const key = `${text}|${over}|${tall}`;
    if (key === shown) return false;
    shown = key;
    const line = over || tall, size = 300;
    x.font = `800 ${size}px ${font}`;
    paper.width = line ? Math.max(400, Math.ceil(x.measureText(text).width) + 40) : 2400; paper.height = 380;
    x.font = `800 ${size}px ${font}`; x.textBaseline = "alphabetic"; x.fillStyle = ink;
    if (line) { x.textAlign = "center"; x.fillText(text, paper.width / 2, 285); }
    else { const [a, b] = text.split(" "); x.textAlign = "left"; x.fillText(a, 0, 285); x.textAlign = "right"; x.fillText(b, paper.width, 285); }
    const room_ = tall ? 2.5 : 5, wide = line ? Math.min(room_, (paper.width / 380) * (tall ? 0.72 : 0.95)) : 4.6 + (block.half - 0.6) * 2.4;
    wall = { sheet: paper, wide, x: 0, y: line ? block.tall * 1.12 + 0.72 : block.tall * 0.62 + 0.42, ink };
    return true;
  }
  return (part: number, left: number, words: string, w: number, h: number): { view: View; wall: Wall; fresh: boolean } => {
    const tall = w < h * 1.45, high = block.tall + (part >= 1 || tall ? 1.05 : 0.35), wide = tall ? block.half * 2 + 0.7 : 4, far = Math.max(high, wide / (w / h)) / (2 * Math.tan(0.23)) + 0.4;
    const fresh = letter(part >= 1 ? words : countdown(left), part >= 1, tall);
    return { view: { eye: [0, 0.35 + block.tall * 0.35, far], at: [0, high * (tall ? 0.34 : 0.4), 0], fov: 0.46 }, wall, fresh };
  };
}

/** Draws the studio for one moment: the clock or the last words on the wall, the block, its water. */
export function director(stage: Stage, block: Block, room: string, font: string): Shoot {
  const set = setting(block, room, font);
  return (part, left, freeze, t, w, h, passes, turn = 0.3, from = 0, to = passes) => {
    const { view, wall, fresh } = set(part, left, freeze.words, w, h);
    if (fresh) stage.look(room, wall);
    stage.view(view);
    stage.draw({ ...momentAt(block, part), time: t, wet: Math.min(1, part * 12), turn: turn * (part >= 1 ? 0.7 : 1), rings: part <= 0.02 || part >= 1 ? [] : [[-1.06, 0.6, 0], [0.7, 1.35, 0.5], [1.12, 0.3, 0.9]].map(([px, pz, o]) => ({ x: px * block.half, z: pz * block.thick + 0.12, age: ((t * 0.7 + o) % 1.4) })) }, passes, from, to);
  };
}
