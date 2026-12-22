import { logoInks, logoMask, TILES, tileOrder, type Reveal } from "@/lib/guess";

/** A logo read once: the picture, the logo cut from its ground, the order its parts open, its inks. */
export type Logo = { img: HTMLImageElement; cut: HTMLCanvasElement; order: number[]; inks: string[]; /** Mostly dark inks: shown on a light plate, or they vanish on the dark screen. */ light: boolean };

const SIDE = 320; // the logo is read at this size; plenty for 4 x 4 parts and the block step

export function loadLogo(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.naturalWidth ? ok(i) : no(new Error("empty"))); i.onerror = () => no(new Error("no logo")); i.src = src; });
}

export function readLogo(img: HTMLImageElement, seed: string): Logo {
  const k = SIDE / Math.max(img.naturalWidth, img.naturalHeight);
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const cut = document.createElement("canvas");
  cut.width = w; cut.height = h;
  const x = cut.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  const data = x.getImageData(0, 0, w, h), mask = logoMask(data.data, w, h);
  const inks = logoInks(data.data, mask);
  const cover = new Array<number>(TILES * TILES).fill(0);
  let lum = 0, n = 0;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const p = y * w + i;
    if (mask[p]) { lum += 0.2126 * data.data[p * 4] + 0.7152 * data.data[p * 4 + 1] + 0.0722 * data.data[p * 4 + 2]; n++; }
    if (mask[p]) cover[Math.min(TILES - 1, Math.floor((y / h) * TILES)) * TILES + Math.min(TILES - 1, Math.floor((i / w) * TILES))]++;
    else data.data[p * 4 + 3] = 0; // ground goes; the shape and blocks are the logo alone
  }
  const cell = (w * h) / (TILES * TILES);
  x.putImageData(data, 0, 0);
  return { img, cut, order: tileOrder(cover.map((c) => c / cell), seed), inks, light: n > 0 && lum / n < 100 };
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
