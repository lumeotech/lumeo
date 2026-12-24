import { markQuietly, readMark, type Pixels, type Trial } from "@/lib/mark";

export type Job = { do: "write"; picture: Pixels; text: string } | { do: "read"; picture: Pixels };
type Written = Awaited<ReturnType<typeof markQuietly>>;
export type Done = { ok: true; written?: Written; read?: ReturnType<typeof readMark> } | { ok: false };

/** What a site would do to the picture, done here with the browser's own encoder; null when it has none for this kind of file. */
async function send(p: Pixels, t: Trial): Promise<Pixels | null> {
  if (typeof OffscreenCanvas === "undefined") return null;
  const w = Math.max(1, Math.round(p.width * t.size)), h = Math.max(1, Math.round(p.height * t.size)), c = new OffscreenCanvas(w, h), g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  const image = new ImageData(new Uint8ClampedArray(p.data), p.width, p.height);
  if (t.size === 1) g.putImageData(image, 0, 0);
  else { g.imageSmoothingQuality = "high"; const full = await createImageBitmap(image); g.drawImage(full, 0, 0, w, h); full.close(); }
  for (let i = 0; i < (t.times ?? 1); i++) {
    const blob = await c.convertToBlob({ type: `image/${t.type}`, quality: t.quality / 100 });
    if (blob.type !== `image/${t.type}`) return null;
    const back = await createImageBitmap(blob);
    g.drawImage(back, 0, 0); back.close();
  }
  const d = g.getImageData(0, 0, w, h);
  return { data: d.data, width: w, height: h };
}

/** Marks and reads off the page's thread. One answer for each question, in order. */
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  let out: Done;
  try { out = data.do === "write" ? { ok: true, written: await markQuietly(data.picture, data.text, send) } : { ok: true, read: readMark(data.picture) }; }
  catch { out = { ok: false }; }
  self.postMessage(out, { transfer: out.ok && out.written ? [out.written.data.buffer] : [] });
};
