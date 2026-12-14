"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LuDownload, LuImageUp, LuLink, LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cutGround } from "@/lib/cutout";
import { palette, SAMPLE_KIT } from "@/lib/kit";
import { readScene } from "@/lib/scene-link";
import { openShader, shaderScene } from "@/lib/shader-scene";
import { cn } from "@/lib/utils";
import { drawWear, placed, type Place } from "@/lib/wear";
import { saveBlob, slug } from "../export";

const OUT = 1024, MOST = 1200;
const WALLS = [{ id: "desktop", name: "Desktop", size: [3840, 2160] }, { id: "phone", name: "Phone", size: [1290, 2796] }] as const;
const MIDDLE: Place = { zoom: 1, x: 0, y: 0 };
const OWN = { scene: shaderScene(palette(SAMPLE_KIT), 0).src, colors: palette(SAMPLE_KIT), name: "Lumeo" };

const fileOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be saved"))), "image/png"));

/** A picture on a canvas of its own, no larger than it needs to be. */
async function read(file: File) {
  const img = await createImageBitmap(file), k = Math.min(1, MOST / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const px = ctx.getImageData(0, 0, c.width, c.height);
  if (!cutGround(px.data, c.width, c.height)) return { photo: c, cut: null };
  const cut = document.createElement("canvas");
  cut.width = c.width; cut.height = c.height;
  cut.getContext("2d")!.putImageData(px, 0, 0);
  return { photo: c, cut };
}

/** A brand's page for its community: your picture in the brand's scene, and the scene as a wallpaper. The address carries the scene and colors (lib/scene-link.ts); pictures never leave the browser. */
export default function Wear() {
  const [link, setLink] = useState<(typeof OWN & { own: boolean }) | null>(null);
  const [walls, setWalls] = useState<Record<string, string>>({});
  const [scene, setScene] = useState<HTMLCanvasElement | null>(null);
  const [pic, setPic] = useState<Awaited<ReturnType<typeof read>> | null>(null);
  const [behind, setBehind] = useState(false);
  const [place, setPlace] = useState(MIDDLE);
  const [busy, setBusy] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const big = useRef<HTMLCanvasElement>(null), small = useRef<HTMLCanvasElement>(null), input = useRef<HTMLInputElement>(null), grab = useRef<{ x: number; y: number; from: Place } | null>(null);

  useEffect(() => { const l = readScene(location.search); setLink(l ? { ...l, name: l.name || "this brand", own: false } : { ...OWN, own: true }); }, []);
  useEffect(() => {
    if (!link) return;
    try {
      const urls: Record<string, string> = {};
      for (const w of WALLS) { const s = openShader(link.scene, link.colors, [w.size[0] / 4, w.size[1] / 4].map(Math.round) as [number, number]); s.draw(1); urls[w.id] = s.canvas.toDataURL("image/jpeg", 0.9); s.close(); }
      const s = openShader(link.scene, link.colors, OUT), copy = document.createElement("canvas");
      s.draw(1);
      copy.width = copy.height = OUT;
      copy.getContext("2d")!.drawImage(s.canvas, 0, 0);
      s.close();
      setWalls(urls); setScene(copy);
    } catch { toast.error("This browser cannot draw the scene", { description: "It needs WebGL 2. Try a recent Chrome, Edge, Firefox or Safari." }); }
  }, [link]);

  const photo = behind ? pic?.cut ?? null : pic?.photo ?? null;
  useEffect(() => {
    const c = big.current, s = small.current;
    if (!c || !s || !scene || !link) return;
    drawWear(c.getContext("2d")!, OUT, scene, link.colors[0], photo, behind, place);
    const ctx = s.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(c, 0, 0, s.width, s.height);
  }, [scene, link, photo, behind, place]);

  async function take(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 15_000_000) return void toast.error("Use a PNG, JPG or WebP under 15 MB.");
    try { const p = await read(file); setPic(p); setBehind(!!p.cut); setPlace(MIDDLE); } catch { toast.error("That picture could not be read."); }
  }
  const move = (dx: number, dy: number, from = place) => {
    if (!photo) return;
    const p = placed(photo.width, photo.height, behind ? 1 : 0.8, from), to = (v: number, d: number, room: number) => (room < 0.001 ? 0 : Math.max(-1, Math.min(1, v + d / room)));
    setPlace({ ...from, x: to(from.x, dx, p.roomX), y: to(from.y, dy, p.roomY) });
  };
  async function save(id: string, make: () => Promise<{ blob: Blob; name: string; text: string }>) {
    setBusy(id);
    await new Promise((ok) => setTimeout(ok, 30)); // the button shows it is working before the picture is drawn
    try { const f = await make(); saveBlob(f.blob, f.name); toast.success("Downloaded", { description: f.text }); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }
  const brand = link ? slug(link.name) : "brand";
  const saveWall = (w: (typeof WALLS)[number]) => save(w.id, async () => {
    const s = openShader(link!.scene, link!.colors, [...w.size]);
    try { s.draw(1); return { blob: await fileOf(s.canvas), name: `${brand}-wallpaper-${w.id}.png`, text: `${w.size[0]} × ${w.size[1]} PNG` }; } finally { s.close(); }
  });
  const spin = (id: string, icon: React.ReactNode) => (busy === id ? <LuLoaderCircle className="animate-spin" aria-hidden /> : icon);

  return (
    <div className={cn("transition-opacity duration-500", !link && "opacity-0")}>
      <section className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="max-lg:contents">
          <div className="max-lg:order-1">
            <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance break-words sm:text-7xl">Wear {link?.name ?? "the brand"}.<br /><span className="text-sunset-live">Keep your face.</span></h1>
            <p className="mt-5 max-w-md text-lg text-muted-foreground">Your profile picture, standing in {link?.name === "this brand" || !link ? "the brand" : link.name}&apos;s scene. It is made in this browser, so your picture is not uploaded.</p>
          </div>
          <div className="space-y-5 max-lg:order-3 lg:mt-9">
            {pic && (
              <>
                <div role="radiogroup" aria-label="Where the scene goes" className="inline-flex rounded-full bg-white/[0.06] p-1">
                  {([[false, "Around you"], [true, "Behind you"]] as const).map(([v, label]) => (
                    <button key={label} type="button" role="radio" aria-checked={behind === v} disabled={v && !pic.cut} onClick={() => { setBehind(v); setPlace(MIDDLE); }}
                      className={cn("h-10 rounded-full px-5 text-sm font-medium transition disabled:opacity-40", behind === v ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>{label}</button>
                  ))}
                </div>
                {!pic.cut && <p className="max-w-sm text-sm text-muted-foreground">Behind you needs a picture with a plain background or a cut-out PNG.</p>}
                <label className="flex max-w-sm items-center gap-4 text-sm text-muted-foreground">Size
                  <input type="range" min={1} max={3} step={0.01} value={place.zoom} onChange={(e) => setPlace({ ...place, zoom: +e.target.value })} className="h-11 flex-1 accent-orange-500" />
                </label>
              </>
            )}
            <div className="flex flex-wrap gap-2.5">
              {pic && <Button className="h-12 rounded-full px-6 text-base" disabled={!!busy} onClick={() => save("pic", async () => ({ blob: await fileOf(big.current!), name: `me-in-${brand}.png`, text: `${OUT} × ${OUT} PNG, ready for X, Telegram or Discord` }))}>{spin("pic", <LuDownload aria-hidden />)}Download</Button>}
              <Button variant={pic ? "secondary" : "default"} className="h-12 rounded-full px-6 text-base" onClick={() => input.current?.click()}><LuImageUp aria-hidden />{pic ? "Use another" : "Add your picture"}</Button>
            </div>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Your picture (PNG, JPG or WebP)" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[min(460px,78vw)] max-lg:order-2" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files?.[0]); }}>
          <canvas ref={big} width={OUT} height={OUT} role="img" tabIndex={pic ? 0 : -1} aria-label={pic ? "Your profile picture. Drag, or use the arrow keys, to move it" : "The brand's scene, waiting for your picture"}
            onPointerDown={(e) => { if (!photo) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, from: place }; }}
            onPointerMove={(e) => { const g = grab.current, w = e.currentTarget.clientWidth; if (g) move((e.clientX - g.x) / w, (e.clientY - g.y) / w, g.from); }}
            onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
            onKeyDown={(e) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]; if (d && photo) { e.preventDefault(); move(d[0] / 50, d[1] / 50); } }}
            className={cn("block aspect-square w-full rounded-full shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] outline-none focus-visible:ring-4 focus-visible:ring-orange-400/60", pic && "cursor-grab touch-none active:cursor-grabbing", over && "ring-4 ring-orange-400")} />
          {/* as small as a feed shows it */}
          <canvas ref={small} width={192} height={192} aria-hidden="true" className={cn("absolute right-0 bottom-0 size-[20%] rounded-full ring-8 ring-background transition-opacity", !pic && "opacity-0")} />
        </div>
      </section>

      <section className="pt-28">
        <h2 className="font-heading text-4xl leading-none font-extrabold tracking-[-0.035em] sm:text-5xl">Take the wallpaper</h2>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">The same scene, drawn again at the full size of your screen.</p>
        <div className="mt-10 grid items-end gap-x-10 gap-y-10 sm:grid-cols-[minmax(0,1fr)_minmax(0,212px)]">
          {WALLS.map((w) => (
            <div key={w.id} className={cn(w.id === "phone" && "max-sm:mx-auto max-sm:w-56")}>
              <div className={cn("overflow-hidden bg-white/[0.04] ring-1 ring-white/15", w.id === "phone" ? "rounded-[2.4rem] ring-8 ring-black outline outline-1 outline-white/20" : "rounded-2xl")} style={{ aspectRatio: w.size[0] / w.size[1] }}>
                {walls[w.id] && <img src={walls[w.id]} alt={`${link!.name} wallpaper for ${w.name.toLowerCase()}`} className="size-full object-cover" />}
              </div>
              <div className="mt-5 flex items-center justify-between gap-3 max-sm:justify-center">
                <Button variant="secondary" className="h-11 rounded-full px-5" disabled={!scene || !!busy} onClick={() => void saveWall(w)}>{spin(w.id, <LuDownload aria-hidden />)}{w.name}</Button>
                {w.id === "desktop" && <span className="text-sm text-muted-foreground tabular-nums">{w.size[0]} × {w.size[1]}</span>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-24 flex flex-wrap items-center justify-between gap-6 border-t border-white/10 pt-8">
        <p className="max-w-lg text-muted-foreground">{link?.own ? "This is Lumeo's own scene. A brand made in Studio gets a page like this one." : `Anyone with this link can wear ${link?.name ?? "the brand"}.`} <Link href="/studio" className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Make one for your brand</Link></p>
        <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => void navigator.clipboard.writeText(location.href).then(() => toast.success("Copied the link"), () => toast.error("Could not copy. Use the address bar."))}><LuLink aria-hidden />Copy this page&apos;s link</Button>
      </section>
    </div>
  );
}
