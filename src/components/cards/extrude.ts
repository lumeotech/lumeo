/**
 * The 3D logo (update 33): the kit's own logo file extruded in the browser. Its silhouette is stacked back in a blend
 * of the kit's accent and ground (two kit colors), with a soft shadow, and the logo itself sits on the front face,
 * untouched. Returns a PNG data URL and its ratio, placed on a card like any picture.
 */
const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("The logo could not be read.")); i.src = src; });

export async function extrudeLogo(src: string, aspect: number, side: string, ground: string): Promise<{ src: string; aspect: number }> {
  const img = await load(src);
  const w = 560, h = Math.round(w / Math.max(0.2, aspect)), depth = Math.round(Math.min(w, h) * 0.22), pad = Math.round(depth * 0.9);
  const W = w + depth + pad * 2, H = h + depth + pad * 2;
  // The silhouette in the side color: kit accent with the ground laid over it at 45%.
  const sil = document.createElement("canvas");
  sil.width = w; sil.height = h;
  const s = sil.getContext("2d")!;
  s.drawImage(img, 0, 0, w, h);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = side; s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = "source-atop";
  s.globalAlpha = 0.45; s.fillStyle = ground; s.fillRect(0, 0, w, h);
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const c = out.getContext("2d")!;
  // A slight turn, so the depth reads as depth.
  c.setTransform(1, -0.05, 0.1, 1, pad - h * 0.05, pad + w * 0.05);
  const steps = Math.max(12, Math.round(depth / 2));
  for (let i = steps; i >= 1; i--) {
    const k = (i / steps) * depth;
    if (i === steps) { c.shadowColor = "rgba(0,0,0,0.38)"; c.shadowBlur = depth * 0.9; c.shadowOffsetY = depth * 0.35; } else { c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0; }
    c.globalAlpha = i === 1 ? 1 : 0.96;
    c.drawImage(sil, k * 0.62, k);
  }
  c.globalAlpha = 1;
  c.drawImage(img, 0, 0, w, h);
  return { src: out.toDataURL("image/png"), aspect: W / H };
}

/** An uploaded picture (partner logo, speaker photo) as a data URL and its ratio; PNG, JPG, WebP or SVG up to 1.5 MB. */
export async function readPicture(file: File): Promise<{ src: string; aspect: number }> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error("Use a PNG, JPG, WebP or SVG.");
  if (file.size > 1_500_000) throw new Error("That picture is over 1.5 MB.");
  const src = await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(new Error("The file could not be read.")); r.readAsDataURL(file); });
  const img = await load(src);
  return { src, aspect: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 };
}
