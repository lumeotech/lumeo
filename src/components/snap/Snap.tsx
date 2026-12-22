"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LuAperture, LuArrowRight, LuCamera, LuCheck, LuDownload, LuImageUp, LuLoaderCircle, LuWandSparkles, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { contrast } from "@/lib/color";
import { STUDIO_STORE_KEY } from "@/lib/design/kits";
import { startHref } from "@/lib/design/library";
import { FONT_NAME } from "@/lib/brand-sheet";
import { dominantColors } from "@/lib/palette-extract";
import { addToLibrary, cleanSnapName, discShape, NAME_MAX, pairing, photoMood, photoShapes, snapColors, snapPalette, TEXT_MIN, UI_MIN, type Pairing, type Shape, type SnapPalette } from "@/lib/snap";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { FONT_VAR } from "../render";
import { drawPattern, drawPost, fontsFor, letterMark, pngOf, sheet, stamp } from "./draw";

/** The photo is read at this size: enough for colors, edges and shapes, and quick on a phone. */
const READ = 128, MOST = 1600, POST_W = 1600, POST_H = 900;

type Kit = { palette: SnapPalette; pair: Pairing; shapes: Shape[]; fonts: { display: string; body: string }; stamps: HTMLCanvasElement[] };

async function readPhoto(photo: HTMLCanvasElement): Promise<Kit> {
  const k = READ / Math.max(photo.width, photo.height), [c, ctx] = sheet(Math.max(8, Math.round(photo.width * k)), Math.max(8, Math.round(photo.height * k)));
  ctx.imageSmoothingQuality = "high"; ctx.drawImage(photo, 0, 0, c.width, c.height);
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const palette = snapPalette(px), pair = pairing(photoMood(px, c.width, c.height));
  const shapes = photoShapes(px, c.width, c.height, palette.from.map((f) => f.hex));
  const fonts = await fontsFor(pair);
  const motifs = shapes.length ? shapes : [discShape()];
  const stamps = [stamp(motifs[0], palette.accent, 256), stamp(motifs[1] ?? motifs[0], palette.extra, 256)];
  return { palette, pair, shapes, fonts, stamps };
}

/** /snap: point the camera at anything, or drop in a photo, and get a brand kit from it. Nothing leaves the browser. */
export default function Snap() {
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [live, setLive] = useState<string[]>([]);
  const [kit, setKit] = useState<Kit | null>(null);
  const [name, setName] = useState("Snap");
  const [busy, setBusy] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const video = useRef<HTMLVideoElement>(null), input = useRef<HTMLInputElement>(null), view = useRef<HTMLCanvasElement>(null), kitRef = useRef<HTMLElement>(null), finder = useRef<HTMLDivElement>(null);
  const reveal = (el: HTMLElement | null) => requestAnimationFrame(() => el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));

  useEffect(() => () => { for (const t of stream?.getTracks() ?? []) t.stop(); }, [stream]);

  // The live camera: its main colors under the viewfinder, read twice a second.
  useEffect(() => {
    if (!stream) return;
    const v0 = video.current;
    if (v0) { v0.srcObject = stream; void v0.play().catch(() => {}); }
    const [, ctx] = sheet(48, 36);
    const tick = setInterval(() => {
      const v = video.current;
      if (!v?.videoWidth) return;
      ctx.drawImage(v, 0, 0, 48, 36);
      setLive(dominantColors(ctx.getImageData(0, 0, 48, 36).data, 5).map((d) => d.hex));
    }, 500);
    return () => clearInterval(tick);
  }, [stream]);

  useEffect(() => {
    if (!photo) return;
    const c = view.current;
    if (c) { c.width = photo.width; c.height = photo.height; c.getContext("2d")!.drawImage(photo, 0, 0); }
    let gone = false;
    void readPhoto(photo).then((k) => { if (!gone) setKit(k); });
    return () => { gone = true; };
  }, [photo]);

  async function camera() {
    if (!navigator.mediaDevices?.getUserMedia) return void toast.error("This browser does not let pages use its camera here.", { description: "Upload a photo instead." });
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1600 }, height: { ideal: 1200 } } });
      setLive([]); setStream(s); reveal(finder.current);
    } catch (e) {
      const n = (e as Error).name, blocked = n === "NotAllowedError" || n === "SecurityError", inUse = n === "NotReadableError" || n === "AbortError";
      toast.error(blocked ? "The camera is blocked for this page" : inUse ? "The camera is busy" : "No camera was found", { description: blocked ? "Allow it from the address bar, or upload a photo instead." : inUse ? "Close other apps or tabs using it and try again, or upload a photo." : "Upload a photo instead." });
    }
  }
  function stop() { for (const t of stream?.getTracks() ?? []) t.stop(); setStream(null); }
  function shoot() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const k = Math.min(1, MOST / Math.max(v.videoWidth, v.videoHeight)), [c, ctx] = sheet(Math.round(v.videoWidth * k), Math.round(v.videoHeight * k));
    ctx.drawImage(v, 0, 0, c.width, c.height);
    stop(); setKit(null); setPhoto(c);
    reveal(kitRef.current);
  }
  async function take(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 15_000_000) return void toast.error("Use a PNG, JPG or WebP under 15 MB.");
    try {
      const img = await createImageBitmap(file), k = Math.min(1, MOST / Math.max(img.width, img.height)), [c, ctx] = sheet(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
      ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, c.width, c.height); img.close();
      stop(); setKit(null); setPhoto(c);
    } catch { toast.error("That picture could not be read."); }
  }

  const brand = cleanSnapName(name) || "Snap";
  const markSrc = useMemo(() => (kit ? letterMark(brand, kit.palette, kit.fonts.display) : null), [kit, brand]);

  function post() {
    const [c, ctx] = sheet(POST_W, POST_H), img = new Image();
    return new Promise<HTMLCanvasElement>((ok) => {
      img.onload = () => { drawPost(ctx, kit!.palette, kit!.pair, kit!.fonts, brand, img, kit!.stamps); ok(c); };
      img.onerror = () => { drawPost(ctx, kit!.palette, kit!.pair, kit!.fonts, brand, null, kit!.stamps); ok(c); };
      img.src = markSrc!;
    });
  }
  async function save(id: string, make: () => Promise<{ blob: Blob; name: string }>) {
    setBusy(id);
    try { const f = await make(); if ((await deliver(f.blob, f.name)) === "saved") toast.success("Downloaded", { description: f.name }); }
    catch (e) { toast.error((e as Error).message || "The picture could not be made."); }
    finally { setBusy(null); }
  }
  const savePost = () => save("post", async () => ({ blob: await pngOf(await post()), name: `${slug(brand)}-first-post.png` }));
  const savePattern = () => save("pattern", async () => {
    const [c, ctx] = sheet(1080, 1080);
    drawPattern(ctx, 0, 0, 1080, 1080, kit!.palette, kit!.stamps, 216);
    return { blob: await pngOf(c), name: `${slug(brand)}-pattern.png` };
  });

  function use(to: "design" | "studio") {
    if (!kit || !markSrc) return;
    const id = `kit_snap${Math.random().toString(36).slice(2, 8)}`;
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* blocked: said below */ }
    const next = addToLibrary(raw, { id, name: brand, colors: snapColors(kit.palette), logo: { src: markSrc, aspect: 1, name: `${slug(brand)}-mark.png` }, display: kit.pair.display, body: kit.pair.body });
    if (!next) return void toast.error("Your kit library is full", { description: "It holds 40 kits. Remove one in Studio, then try again." });
    try { localStorage.setItem(STUDIO_STORE_KEY, next); } catch { return void toast.error("This browser blocks storage, so the kit cannot be opened in another page."); }
    setBusy(to);
    location.assign(to === "design" ? startHref({ sentence: kit.pair.lines.join(" "), format: "post-16x9", kitId: id }) : "/studio");
  }

  const spin = (id: string, icon: React.ReactNode) => (busy === id ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : icon);
  const p = kit?.palette;

  return (
    <div>
      <section className="max-w-3xl">
        <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance sm:text-7xl">Snap anything.<br /><span className="text-sunset-live">Get a brand.</span></h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">Point your camera at a sneaker, a street or a book cover, or drop in a photo. Lumeo reads its colors, edges and shapes and hands back a kit: colors with jobs that pass contrast, a type pairing, a pattern and a first post. It all happens in this browser, so the photo is never uploaded.</p>
      </section>

      <div className="mt-12 grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* The viewfinder: camera, photo, or a place to drop one. */}
        <div ref={finder} className="scroll-mt-24">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); void take(e.dataTransfer.files[0]); }}
            className={cn("relative overflow-hidden rounded-3xl bg-[#0E0D0C] ring-1 ring-white/10 transition-shadow", drag && "ring-2 ring-orange-400/70", !photo || stream ? "aspect-[4/3]" : "")}>
            <Corners />
            {stream ? (
              <>
                <video ref={video} playsInline muted className="absolute inset-0 size-full object-cover" aria-label="The camera" />
                <button type="button" onClick={stop} aria-label="Close the camera" className="absolute top-4 right-4 z-10 grid size-11 place-items-center rounded-full bg-black/55 text-white ring-1 ring-white/20 backdrop-blur-sm hover:bg-black/70 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none"><LuX className="size-5" /></button>
                <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-4 bg-gradient-to-t from-black/70 to-transparent px-5 pt-10 pb-5">
                  <ul className="flex gap-1.5" aria-label="Colors the camera sees">
                    {live.map((c, i) => <li key={i} className="size-7 rounded-md ring-1 ring-white/25 transition-colors duration-300 sm:size-8" style={{ background: c }} />)}
                  </ul>
                  <button type="button" onClick={shoot} aria-label="Snap" className="grid size-[72px] shrink-0 place-items-center rounded-full ring-4 ring-white focus-visible:ring-orange-400 focus-visible:outline-none">
                    <span className="size-14 rounded-full bg-white transition-transform active:scale-90" />
                  </button>
                  <span className="w-[136px] text-right text-xs text-white/70 max-sm:hidden">Fill the frame</span>
                </div>
              </>
            ) : photo ? (
              <div className="relative">
                <canvas ref={view} role="img" aria-label="Your photo" className="block h-auto w-full" />
                {kit?.shapes.map((s, i) => (
                  <div key={i} className="pointer-events-none absolute rounded-md border-2 border-dashed" style={{ left: `${s.box.x * 100}%`, top: `${s.box.y * 100}%`, width: `${s.box.w * 100}%`, height: `${s.box.h * 100}%`, borderColor: "#FFFFFF", boxShadow: "0 0 0 1px rgba(0,0,0,0.5)" }}>
                    <span className="absolute -top-3 -left-3 grid size-6 place-items-center rounded-full bg-white font-mono text-xs font-bold text-black">{i + 1}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="absolute inset-0 grid place-items-center p-6 text-center">
                <div>
                  <LuAperture aria-hidden className="mx-auto size-12 text-white/40" />
                  <p className="mt-4 text-base text-white/80">Anything with color and shape works.</p>
                  <p className="text-sm text-white/50">Or drop a photo here.</p>
                </div>
              </div>
            )}
          </div>
          {!stream && (
            <div className="mt-4 flex flex-wrap gap-3">
              <Button className="h-12 rounded-full px-6 text-base" onClick={camera}><LuCamera aria-hidden />{photo ? "Snap again" : "Open the camera"}</Button>
              <Button variant="secondary" className="h-12 rounded-full px-6 text-base" onClick={() => input.current?.click()}><LuImageUp aria-hidden />{photo ? "Another photo" : "Upload a photo"}</Button>
              <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          )}
          {photo && kit && <p className="mt-3 text-sm text-muted-foreground">{kit.shapes.length ? `The pattern is made from ${kit.shapes.length === 1 ? "the shape marked 1" : "shapes 1 and 2"}.` : "No clear shape in this one, so the pattern uses a plain disc."}</p>}
        </div>

        {/* The kit. */}
        <section ref={kitRef} aria-label="The kit from your photo" className="scroll-mt-24">
          {!p ? (
            <div className="rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/10">
              <h2 className="font-heading text-xl font-bold">{photo ? "Reading your photo" : "What you get"}</h2>
              <ol className="mt-4 space-y-3 text-[15px] text-muted-foreground">
                <li><span className="text-foreground">Colors with jobs.</span> Background, text, accent and a fourth color, picked from the photo and nudged until text reads at {TEXT_MIN}:1 and the accent at {UI_MIN}:1.</li>
                <li><span className="text-foreground">A type pairing.</span> From Lumeo&apos;s three faces, by how busy, colorful and light the photo is.</li>
                <li><span className="text-foreground">A pattern.</span> Cut from the clearest shapes in the photo.</li>
                <li><span className="text-foreground">A first post</span> drawn in the new kit, ready for Design or Studio.</li>
              </ol>
            </div>
          ) : (
            <KitPanel kit={kit!} brand={brand} name={name} setName={setName} />
          )}
        </section>
      </div>

      {kit && markSrc && (
        <section className="mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-heading text-3xl font-extrabold tracking-[-0.03em]">The first post, in the new kit</h2>
            <div className="flex flex-wrap gap-3">
              <Button className="h-12 rounded-full px-6 text-base" disabled={!!busy} onClick={() => use("design")}>{spin("design", <LuArrowRight aria-hidden />)}Use this kit in Design</Button>
              <Button variant="secondary" className="h-12 rounded-full px-6 text-base" disabled={!!busy} onClick={() => use("studio")}>{spin("studio", <LuWandSparkles aria-hidden />)}Open in Studio</Button>
            </div>
          </div>
          <PostPreview kit={kit} brand={brand} markSrc={markSrc} />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="ghost" className="h-11 rounded-full px-4" disabled={!!busy} onClick={savePost}>{spin("post", <LuDownload aria-hidden />)}Post, 1600 x 900</Button>
            <Button variant="ghost" className="h-11 rounded-full px-4" disabled={!!busy} onClick={savePattern}>{spin("pattern", <LuDownload aria-hidden />)}Pattern, 1080 x 1080</Button>
          </div>
        </section>
      )}

      <section className="mt-24 border-t border-white/10 pt-8 text-sm text-muted-foreground">
        <p className="max-w-2xl">The photo is read and drawn in this browser and never uploaded. &quot;Use this kit&quot; puts the kit in this browser&apos;s kit library, with the first letter of the name as a starter mark; swap in your real logo in <Link href="/studio" className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Studio</Link>.</p>
      </section>
    </div>
  );
}

/** Viewfinder crop marks, crisp at the four corners. */
function Corners() {
  const c = "pointer-events-none absolute z-[5] size-7 border-white/70";
  return (
    <>
      <span aria-hidden className={cn(c, "top-4 left-4 rounded-tl-lg border-t-2 border-l-2")} />
      <span aria-hidden className={cn(c, "top-4 right-4 rounded-tr-lg border-t-2 border-r-2")} />
      <span aria-hidden className={cn(c, "bottom-4 left-4 rounded-bl-lg border-b-2 border-l-2")} />
      <span aria-hidden className={cn(c, "right-4 bottom-4 rounded-br-lg border-r-2 border-b-2")} />
    </>
  );
}

/** A glossy chip: the color, a lit top edge and one hard highlight band. */
const chip = (hex: string) => ({ background: `linear-gradient(160deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 32%, rgba(255,255,255,0) 46%, rgba(255,255,255,0.22) 47%, rgba(255,255,255,0.22) 53%, rgba(255,255,255,0) 54%, rgba(0,0,0,0.28) 100%), ${hex}` });

function KitPanel({ kit, brand, name, setName }: { kit: Kit; brand: string; name: string; setName: (v: string) => void }) {
  const p = kit.palette, tile = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = tile.current; if (c) drawPattern(c.getContext("2d")!, 0, 0, 960, 480, p, kit.stamps, 160); }, [kit, p]);
  const roles = [
    { role: "Background", hex: p.ground, note: `Text on it: ${contrast(p.text, p.ground).toFixed(1)}:1` },
    { role: "Text", hex: p.text, note: `${contrast(p.text, p.ground).toFixed(1)}:1, needs ${TEXT_MIN}` },
    { role: "Accent", hex: p.accent, note: `${contrast(p.accent, p.ground).toFixed(1)}:1, needs ${UI_MIN}` },
    { role: "Fourth", hex: p.extra, note: `${contrast(p.extra, p.ground).toFixed(1)}:1, needs ${UI_MIN}` },
  ];
  const font = (k: Pairing["display"]) => ({ fontFamily: `var(${FONT_VAR[k]})` });
  return (
    <div className="space-y-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
      <div className="max-w-sm space-y-2">
        <Label htmlFor="snap-name">Brand name</Label>
        <Input id="snap-name" className="h-11" maxLength={NAME_MAX} value={name} placeholder="Your brand" onChange={(e) => setName(e.target.value)} />
      </div>

      <div>
        <h2 className="font-heading text-xl font-bold">Colors</h2>
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {roles.map((r) => (
            <li key={r.role} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10">
              <span className="size-12 shrink-0 rounded-xl ring-1 ring-white/15" style={chip(r.hex)} />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{r.role}</span>
                <span className="block font-mono text-xs text-muted-foreground">{r.hex}</span>
                <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><LuCheck aria-hidden className="size-3.5 text-emerald-400" />{r.note}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
          <span>Read from the photo</span>
          <span className="flex h-3 flex-1 overflow-hidden rounded-full ring-1 ring-white/10" aria-hidden>
            {p.from.map((f) => <span key={f.hex} style={{ background: f.hex, flexGrow: f.share }} />)}
          </span>
        </div>
      </div>

      <div>
        <h2 className="font-heading text-xl font-bold">Type <span className="ml-2 rounded-full bg-white/[0.06] px-2.5 py-1 align-middle text-xs font-medium text-muted-foreground ring-1 ring-white/10">{kit.pair.name}</span></h2>
        <div className="mt-4 rounded-2xl p-5 ring-1 ring-white/10" style={{ background: p.ground, color: p.text }}>
          <p className="text-4xl leading-none font-extrabold tracking-[-0.03em] break-words" style={font(kit.pair.display)}>{kit.pair.lines[0]} <span style={{ color: p.accent }}>{kit.pair.lines[1]}</span></p>
          <p className="mt-3 text-base" style={font(kit.pair.body)}>{brand}: a whole kit from one photo.</p>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted-foreground">Headlines</dt><dd style={font(kit.pair.display)}>{FONT_NAME[kit.pair.display]}</dd></div>
          <div><dt className="text-muted-foreground">Body</dt><dd style={font(kit.pair.body)}>{FONT_NAME[kit.pair.body]}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">{kit.pair.why}</p>
      </div>

      <div>
        <h2 className="font-heading text-xl font-bold">Pattern</h2>
        <canvas ref={tile} width={960} height={480} role="img" aria-label="The pattern, made from shapes in the photo" className="mt-4 block aspect-[2/1] w-full rounded-2xl ring-1 ring-white/10" />
      </div>
    </div>
  );
}

function PostPreview({ kit, brand, markSrc }: { kit: Kit; brand: string; markSrc: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const img = new Image();
    img.onload = () => drawPost(c.getContext("2d")!, kit.palette, kit.pair, kit.fonts, brand, img, kit.stamps);
    img.src = markSrc;
  }, [kit, brand, markSrc]);
  return <canvas ref={ref} width={POST_W} height={POST_H} role="img" aria-label={`A first post for ${brand}: ${kit.pair.lines.join(" ")}`} className="mt-6 block aspect-video w-full rounded-3xl ring-1 ring-white/10" />;
}
