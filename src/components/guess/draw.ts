import { logoShape } from "@/lib/cast";
import { logoInks, logoMask, playable, TILES, tileOrder, type Reveal } from "@/lib/guess";

/** A logo read once: the picture, the logo cut from its ground, the order its parts open, its inks. */
export type Logo = { img: HTMLImageElement; cut: HTMLCanvasElement; order: number[]; inks: string[]; /** Mostly dark inks: shown on a light plate, or they vanish on the dark screen. */ light: boolean };

const SIDE = 320; // the logo is read at this size; plenty for 4 x 4 parts and the block step

export function loadLogo(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.naturalWidth ? ok(i) : no(new Error("empty"))); i.onerror = () => no(new Error("no logo")); i.src = src; });
}

export function readLogo(img: HTMLImageElement, seed: string): Logo {
  // Read on a square with room around it, as the cast reads a logo: a mark on a plate (or on a flat ground) is the mark.
  const s = SIDE, k = (s * 0.86) / Math.max(img.naturalWidth, img.naturalHeight);
  const read = document.createElement("canvas");
  read.width = read.height = s;
  const r = read.getContext("2d", { willReadFrequently: true })!;
  r.drawImage(img, (s - img.naturalWidth * k) / 2, (s - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  const px = r.getImageData(0, 0, s, s).data, mask = logoShape(px, s) ?? logoMask(px, s, s);
  // The cut is the mark's own box, so its parts are all mark.
  let x0 = s, y0 = s, x1 = 0, y1 = 0;
  mask.forEach((v, i) => { if (v) { const x = i % s, y = (i / s) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  if (x1 < x0) { x0 = y0 = 0; x1 = y1 = s - 1; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, cut = document.createElement("canvas");
  cut.width = w; cut.height = h;
  const x = cut.getContext("2d")!, data = x.createImageData(w, h);
  const cover = new Array<number>(TILES * TILES).fill(0);
  let lum = 0, n = 0;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const p = (y + y0) * s + i + x0, q = (y * w + i) * 4;
    if (!mask[p]) continue; // ground and plate go; the shape and blocks are the mark alone
    for (let c = 0; c < 4; c++) data.data[q + c] = px[p * 4 + c];
    lum += 0.2126 * px[p * 4] + 0.7152 * px[p * 4 + 1] + 0.0722 * px[p * 4 + 2]; n++;
    cover[Math.min(TILES - 1, Math.floor((y / h) * TILES)) * TILES + Math.min(TILES - 1, Math.floor((i / w) * TILES))]++;
  }
  if (!playable(w, h, n / (w * h))) throw new Error("a wordmark or a bare plate");
  x.putImageData(data, 0, 0);
  const cell = (w * h) / (TILES * TILES);
  return { img, cut, order: tileOrder(cover.map((c) => c / cell), seed), inks: logoInks(px, mask), light: n > 0 && lum / n < 100 };
}

/** Draw the logo as the reveal says, centered in a square canvas of `size` CSS pixels. */
export function drawReveal(c: HTMLCanvasElement, logo: Logo, r: Reveal, size: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = Math.round(size * dpr);
  const x = c.getContext("2d")!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, size, size);
  const { cut } = logo, k = (size * 0.72) / Math.max(cut.width, cut.height);
  const w = cut.width * k, h = cut.height * k, ox = (size - w) / 2, oy = (size - h) / 2;

  if (r.stage !== "silhouette" && logo.light) {
    x.fillStyle = "#ecebe6";
    x.beginPath(); x.roundRect(size * 0.06, size * 0.06, size * 0.88, size * 0.88, size * 0.05); x.fill();
  }
  if (r.stage === "full") { x.drawImage(logo.img, ox, oy, w, h); return; }

  if (r.stage === "silhouette") {
    // The shape in chrome: the cut logo, then a metal gradient kept only where it is.
    x.drawImage(cut, ox, oy, w, h);
    x.globalCompositeOperation = "source-in";
    const g = x.createLinearGradient(ox, oy, ox + w * 0.6, oy + h);
    [["#f7f7f5", 0], ["#9aa0a8", 0.32], ["#e4e6ea", 0.5], ["#5d636c", 0.78], ["#c9ccd2", 1]].forEach(([col, at]) => g.addColorStop(at as number, col as string));
    x.fillStyle = g;
    x.fillRect(ox, oy, w, h);
    x.globalCompositeOperation = "source-over";
    return;
  }

  // Blocks: the logo shrunk to a few cells across in its own colors, scaled up hard-edged.
  const across = 9, bw = across, bh = Math.max(1, Math.round((across * cut.height) / cut.width));
  const small = document.createElement("canvas");
  small.width = bw; small.height = bh;
  const s = small.getContext("2d")!;
  s.imageSmoothingQuality = "high";
  s.drawImage(cut, 0, 0, bw, bh);
  x.imageSmoothingEnabled = false;
  x.drawImage(small, ox, oy, w, h);
  x.imageSmoothingEnabled = true;

  // Parts: the first `tiles` of the order, sharp.
  const tw = cut.width / TILES, th = cut.height / TILES;
  for (const t of logo.order.slice(0, r.tiles)) {
    const tx = t % TILES, ty = Math.floor(t / TILES);
    const at = [ox + tx * tw * k, oy + ty * th * k, tw * k, th * k] as const;
    if (logo.light) x.fillRect(...at); else x.clearRect(...at); // the plate stays under a sharp part
    x.drawImage(cut, tx * tw, ty * th, tw, th, ox + tx * tw * k, oy + ty * th * k, tw * k, th * k);
  }
}
