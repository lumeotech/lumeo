const pictures = new Map<string, Promise<HTMLImageElement>>();
/**
 * A picture ready to draw. The site's own files (the surfaces, the ready-made logos) are kept once read, so a kit switch
 * does not ask for them again; a dropped request is tried twice more, and never kept as a failure.
 */
export function picture(src: string): Promise<HTMLImageElement> {
  const had = pictures.get(src);
  if (had) return had;
  const once = () => new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error("a picture it needs did not load"));
    img.src = src;
  });
  const own = src.startsWith("/"), again = (ms: number) => new Promise((ok) => setTimeout(ok, ms)).then(once);
  const read = own ? once().catch(() => again(400)).catch(() => again(1500)) : once();
  if (own && !src.startsWith("/api/")) { pictures.set(src, read); read.catch(() => pictures.delete(src)); }
  return read;
}
