/** Where a picture lies in a round or square box: `zoom` from 1 (it just covers the box), `x` and `y` from -1 to 1 of the room it has to move. */
export type Place = { zoom: number; x: number; y: number };

export function placed(w: number, h: number, box: number, { zoom, x, y }: Place) {
  const k = (box / Math.min(w, h)) * zoom, dw = w * k, dh = h * k, roomX = (dw - box) / 2, roomY = (dh - box) / 2;
  return { w: dw, h: dh, x: -roomX + x * roomX, y: -roomY + y * roomY, roomX, roomY };
}

/** The photo's share of the picture's width inside the ring, and the thin gap in the brand's ground color around it. */
const PHOTO = 0.8, GAP = 0.014;

/** A profile picture: the member's photo in a ring of the scene, or, with its background gone, in front of it. */
export function drawWear(ctx: CanvasRenderingContext2D, size: number, scene: CanvasImageSource, ground: string, photo: HTMLCanvasElement | null, behind: boolean, place: Place) {
  ctx.drawImage(scene, 0, 0, size, size);
  if (!photo) return;
  const box = behind ? size : size * PHOTO, at = (size - box) / 2, p = placed(photo.width, photo.height, box, place);
  ctx.save();
  if (!behind) {
    ctx.fillStyle = ground;
    ctx.beginPath(); ctx.arc(size / 2, size / 2, box / 2 + size * GAP, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(size / 2, size / 2, box / 2, 0, 7); ctx.clip();
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, at + p.x, at + p.y, p.w, p.h);
  ctx.restore();
}
