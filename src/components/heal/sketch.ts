import type { Plan } from "../../lib/heal.ts";
import type { Look } from "./stage.ts";
import type { Dish } from "./dish.ts";

/** The whole logo as flat tiles, for the moment before the graphics card has the real ones ready. */
export function sketch(canvas: HTMLCanvasElement, plan: Plan, look: Look, dish: Dish, w: number, h: number) {
  const scale = Math.min(2, devicePixelRatio || 1), x = canvas.getContext("2d"); if (!x) return;
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  x.fillStyle = look.ground; x.fillRect(0, 0, canvas.width, canvas.height);
  for (const a of dish.actors()) {
    x.setTransform(scale * a.size, 0, 0, scale * a.size, scale * a.x, scale * (a.y - a.size * plan.pitch * 0.31));
    x.lineWidth = plan.pitch * 0.09; x.strokeStyle = "rgba(0,0,0,.55)";
    [...plan.colors, look.join].forEach((color, c) => {
      x.beginPath();
      plan.places.forEach((i, k) => { if (plan.at[i] !== c || !a.body.cells[i]) return; const o = plan.corners.subarray(k * 12, k * 12 + 12); x.moveTo(o[0], o[1]); for (let j = 2; j < 12; j += 2) x.lineTo(o[j], o[j + 1]); x.closePath(); });
      x.fillStyle = color; x.fill(); x.stroke();
    });
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
}
