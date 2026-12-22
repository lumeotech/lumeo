import { labels, type Region } from "@/lib/look";

/** The share card: 1920x1080, two versions side by side with their numbered regions, on the house off-white grid. */
export const CARD_W = 1920, CARD_H = 1080;
const INK = "#101014", PAPER = "#F3F1EC", AMBER = "#FFB627";
const SUNSET = ["#FFB627", "#FF6B35", "#E0348C", "#7B3FE4"];

export type CardSide = { title: string; img: CanvasImageSource; w: number; h: number; regions: Region[] };

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Numbered regions over a picture drawn at (x, y, w, h): a dark line under a white one, so it reads on any post. */
export function drawRegions(ctx: CanvasRenderingContext2D, regions: Region[], x: number, y: number, w: number, h: number, badge: number, upTo = regions.length) {
  for (const r of regions.slice(0, upTo).reverse()) {
    const bx = x + r.box.x * w, by = y + r.box.y * h, bw = r.box.w * w, bh = r.box.h * h, top = r.rank <= 3;
    ctx.setLineDash(top ? [] : [badge * 0.25, badge * 0.18]);
    ctx.lineWidth = badge * 0.16; ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.strokeRect(bx, by, bw, bh);
    ctx.lineWidth = badge * 0.07; ctx.strokeStyle = top ? AMBER : "#FFFFFF"; ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);
    const tx = Math.max(x, Math.min(bx - badge * 0.35, x + w - badge)), ty = Math.max(y, Math.min(by - badge * 0.35, y + h - badge));
    ctx.fillStyle = top ? AMBER : "#FFFFFF"; ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = badge * 0.08;
    round(ctx, tx, ty, badge, badge, badge * 0.18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = `700 ${Math.round(badge * 0.62)}px ui-monospace, "JetBrains Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(r.rank), tx + badge / 2, ty + badge / 2 + badge * 0.03);
  }
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
}

/** Shortens a line to fit `max` pixels. */
function fit(ctx: CanvasRenderingContext2D, s: string, max: number) {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export function drawCard(ctx: CanvasRenderingContext2D, sides: CardSide[], line1: string, line2: string, font: string) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = "rgba(16,16,20,0.07)"; ctx.lineWidth = 1;
  for (let x = 0; x <= CARD_W; x += 48) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, CARD_H); ctx.stroke(); }
  for (let y = 0; y <= CARD_H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(CARD_W, y + 0.5); ctx.stroke(); }

  const M = 96, mono = `ui-monospace, "JetBrains Mono", monospace`;
  ctx.fillStyle = INK; ctx.font = `600 22px ${mono}`;
  ctx.fillText("LUMEO  ·  FIRST LOOK", M, 92);
  ctx.font = `800 68px ${font}`;
  ctx.fillText(fit(ctx, line1, CARD_W - 2 * M), M, 172);
  const g = ctx.createLinearGradient(M, 0, M + Math.min(CARD_W - 2 * M, ctx.measureText(line2).width), 0);
  SUNSET.forEach((c, i) => g.addColorStop(i / (SUNSET.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillText(fit(ctx, line2, CARD_W - 2 * M), M, 248);

  const top = 300, bottom = 980, gap = 48, cw = (CARD_W - 2 * M - gap * (sides.length - 1)) / sides.length, ch = bottom - top;
  sides.forEach((s, i) => {
    const cx = M + i * (cw + gap);
    ctx.fillStyle = INK; round(ctx, cx, top, cw, ch, 28); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.62)"; ctx.font = `600 22px ${mono}`;
    ctx.fillText(s.title.toUpperCase(), cx + 32, top + 50);
    const room = { w: cw - 64, h: ch - 160 }, k = Math.min(room.w / s.w, room.h / s.h), iw = s.w * k, ih = s.h * k;
    const ix = cx + (cw - iw) / 2, iy = top + 76 + (room.h - ih) / 2;
    ctx.save(); round(ctx, ix, iy, iw, ih, 10); ctx.clip(); ctx.drawImage(s.img, ix, iy, iw, ih); ctx.restore();
    drawRegions(ctx, s.regions, ix, iy, iw, ih, 38, 5);
    ctx.fillStyle = "#FFFFFF"; ctx.font = `600 28px ${font}`;
    const names = labels(s.regions).slice(0, 3).map((l, j) => `${j + 1}  ${l}`).join("     ");
    ctx.fillText(fit(ctx, names || "Nothing stands out", cw - 64), cx + 32, bottom - 34);
  });

  ctx.fillStyle = "rgba(16,16,20,0.62)"; ctx.font = `500 20px ${font}`;
  ctx.fillText("An attention estimate from contrast, color, type size, edges, faces and position. A model, not eye tracking.", M, 1040);
  ctx.fillStyle = INK; ctx.font = `600 22px ${mono}`; ctx.textAlign = "end";
  ctx.fillText("lumeo.technology/look", CARD_W - M, 1040);
  ctx.textAlign = "start";
}
