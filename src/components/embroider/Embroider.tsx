"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuUpload } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { logoShape } from "@/lib/cast";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { dst, embroider, embroiderLink, logoColors, readEmbroiderLink, runMinutes, SIZE, SIZES, STITCHES_PER_MIN, type Design, type Img, type SizeId } from "@/lib/embroider";
import { cleanGame, decodeGame, encodeGame, fitLogo, type Pixels } from "@/lib/game/link";
import { colorOf, palette } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";
import { paintPreview } from "./draw";

/** Live's Pills, copied: importing them from live/Live pulls that whole studio (and its video stack) into this page. */
function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("min-w-11 flex-1 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** What gets stitched: a kit's logo and colors, or an uploaded logo with its own colors (`colors` null). */
type Source = { key: string; name: string; logo: string | Pixels; colors: string[] | null; ground: string; packed?: string };
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const fromKit = (c: KitChoice): Source => ({ key: c.id, name: c.kit.name, logo: c.kit.logo.src, colors: palette(c.kit), ground: (colorOf(c.kit, "ground") ?? palette(c.kit)[0]).toUpperCase() });
const GARMENTS = [["Black", "#141416"], ["White", "#F2EFE8"], ["Navy", "#1C2840"], ["Grey", "#8E9196"]] as const;

/**
 * The logo cut out the way /print and /cast do it (a mark on a solid plate loses the plate), on a square big enough
 * for 0.1 mm stitches, with its empty margins left out.
 */
async function logoImage(logo: string | Pixels): Promise<Img | null> {
  const src = await openLogo(logo), n = 768, c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true })!, k = (n * 0.92) / Math.max(src.w, src.h);
  c.width = c.height = n;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src.pic, (n - src.w * k) / 2, (n - src.h * k) / 2, src.w * k, src.h * k);
  const data = ctx.getImageData(0, 0, n, n).data, mask = logoShape(data, n);
  if (!mask) return null;
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let i = 0; i < n * n; i++) {
    data[i * 4 + 3] = mask[i] && data[i * 4 + 3] >= 128 ? 255 : 0;
    if (data[i * 4 + 3]) { const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (x1 < x0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) rgba.set(data.subarray(((y + y0) * n + x0) * 4, ((y + y0) * n + x0 + w) * 4), y * w * 4);
  return { w, h, rgba };
}

/** /embroider: a kit's logo as a machine-embroidery file for a cap, a hoodie or a patch, with a stitch-by-stitch preview. */
export default function Embroider() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<Source | null>(null);
  const [upload, setUpload] = useState<Source | null>(null);
  const [size, setSize] = useState<SizeId>("cap");
  const [garment, setGarment] = useState<string | null>(null);
  const [design, setDesign] = useState<Design | null>(null);
  const [state, setState] = useState<"busy" | "ready" | "empty">("busy");
  const [packed, setPacked] = useState<{ kit: string; packed: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const images = useRef(new Map<string, Promise<Img | null>>());

  useEffect(() => {
    const raw = store(), list = kitChoices(raw), want = readEmbroiderLink(location.search, location.hash);
    setKits(list); setSize(want.size);
    setId(list.find((k) => k.id === want.kit)?.id ?? list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (s) setLinked({ key: `link:${want.packed.slice(-24)}`, name: s.game.name, logo: s.logo, colors: s.game.colors, ground: s.game.colors[0], packed: want.packed });
      else toast.error("This link is not complete", { description: "Part of it was probably cut off when it was copied. Showing your own kit instead." });
    }
  }, []);

  const choice = kits.find((k) => k.id === id) ?? null, source = upload ?? linked ?? (choice ? fromKit(choice) : null);
  const fabric = garment ?? source?.ground ?? "#141416";

  // Plan the stitches again when the logo, the size or the garment changes (the garment picks a patch's border thread).
  useEffect(() => {
    if (!source) return;
    let gone = false;
    setState("busy");
    const t = setTimeout(async () => {
      if (!images.current.has(source.key)) images.current.set(source.key, logoImage(source.logo).catch(() => null));
      const img = await images.current.get(source.key)!;
      if (gone) return;
      const d = img && embroider(img, source.colors ?? logoColors(img), size, fabric);
      setDesign(d); setState(d ? "ready" : "empty");
    }, 60);
    return () => { gone = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.key, size, fabric]);

  // An own kit travels inside the link, as /play's games do; a ready-made one by its id.
  useEffect(() => {
    if (!choice?.own || upload || linked) return;
    let gone = false;
    openLogo(choice.kit.logo.src).then((src) => {
      const game = cleanGame({ name: choice.kit.name, title: choice.kit.name, message: "", url: "", colors: palette(choice.kit), display: choice.kit.type.display, body: choice.kit.type.text, scene: null });
      if (!gone && game) setPacked({ kit: choice.id, packed: encodeGame(game, fitLogo((side) => logoPixels(src, side)).bytes) });
    }, () => {});
    return () => { gone = true; };
  }, [choice, upload, linked]);
  let link = "";
  if (typeof location !== "undefined" && !upload) {
    if (linked?.packed) link = embroiderLink(location.origin, { size }, { packed: linked.packed });
    else if (choice && !choice.own) link = embroiderLink(location.origin, { size }, { id: choice.id });
    else if (choice && packed?.kit === choice.id) link = embroiderLink(location.origin, { size }, { packed: packed.packed });
  }

  function pickKit(v: string) { setId(v); setUpload(null); setLinked(null); setGarment(null); setCopied(false); }
  function onFile(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { toast.error("Pick a PNG, JPG, WebP or SVG file."); return; }
    const r = new FileReader();
    r.onload = () => { setUpload({ key: `up:${file.name}:${file.size}:${file.lastModified}`, name: file.name.replace(/\.[a-z]+$/i, "") || "Logo", logo: String(r.result), colors: null, ground: "#141416" }); setGarment(null); setCopied(false); };
    r.onerror = () => toast.error("The file could not be read.");
    r.readAsDataURL(file);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens this kit at this size, stitched again in the browser." }); }
    catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }
  const name = source ? `${slug(source.name)}-${size}` : "logo";
  function saveDst() { if (design && source) saveBlob(new Blob([dst(design, source.name).slice()], { type: "application/octet-stream" }), `${name}.dst`); }
  async function savePng() {
    if (!design) return;
    // Up to 12 px to the mm and at most 1.1 megapixels: every stitch reads, and the PNG stays under 1.5 MB.
    const s = Math.min(12, Math.sqrt(1.1e6 / (design.w * design.h * 1.69))), c = document.createElement("canvas");
    c.width = Math.round(design.w * 1.3 * s); c.height = Math.round(design.h * 1.3 * s);
    paintPreview(c.getContext("2d", { willReadFrequently: true })!, design, fabric, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (blob) saveBlob(blob, `${name}-preview.png`); else toast.error("The browser could not make the picture.");
  }

  const sz = SIZE[size], measure = design ? (sz.round ? `${sz.w} mm round` : `${design.w.toFixed(0)} × ${design.h.toFixed(0)} mm`) : "";
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="relative h-[24rem] bg-[#0c0c0f] sm:h-[34rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]">
        <Preview design={design} fabric={fabric} label={source && design ? `${source.name} logo stitched on ${sz.on}: ${design.stitches.toLocaleString("en-US")} stitches in ${design.threads.length} thread color${design.threads.length === 1 ? "" : "s"}.` : "Stitch preview"} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 p-4 text-[13px] text-white" aria-live="polite">
          {state === "busy" && <span className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 backdrop-blur"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Stitching</span>}
          {state === "ready" && design && <><span className="rounded-full bg-black/60 px-3 py-1.5 tabular-nums backdrop-blur">{sz.name} · {measure}</span><span className="rounded-full bg-black/60 px-3 py-1.5 tabular-nums backdrop-blur">{design.stitches.toLocaleString("en-US")} stitches</span></>}
        </div>
        {state === "empty" && <p className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">This logo has no clear shape to stitch. Pick another kit, or upload a logo with a see-through background.</p>}
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />stitched</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Turn your logo into the file an embroidery shop asks for. Lumeo picks up to four thread colors from your kit, fills each part with stitches over an underlay, edges it, and writes a Tajima DST for caps, hoodies and patches.</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Logo</p>
          {(upload || linked) && <p className="text-[13px] text-muted-foreground">{upload ? `Your upload: ${upload.name}, in its own colors.` : `From the link: ${linked!.name}.`} Pick a kit to go back.</p>}
          <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={pickKit} align="end" className="h-11 w-full px-3 text-sm" />
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary text-sm font-medium transition-colors hover:bg-secondary/80 focus-within:ring-3 focus-within:ring-ring/60">
            <LuUpload className="size-4" aria-hidden />Upload a logo
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Size</p>
          <Pills label="Size" value={size} options={SIZES.map((s) => [s, SIZE[s].name] as const)} onChange={(v) => { setSize(v); setCopied(false); }} />
          <p className="text-[13px] leading-relaxed text-muted-foreground">{size === "cap" ? "Fits a cap front, up to 100 × 55 mm." : size === "chest" ? "A left-chest logo on a hoodie or tee, 90 mm wide at most." : "A 75 mm round patch on felt, with a satin border."}</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium" id="emb-garment">{size === "patch" ? "Felt" : "Garment"}</p>
          <div role="radiogroup" aria-labelledby="emb-garment" className="flex flex-wrap gap-2">
            {([["Kit ground", source?.ground ?? "#141416"], ...GARMENTS] as [string, string][]).map(([label, c], i) => {
              const on = i === 0 ? garment === null : garment === c;
              return (
                <button key={label} type="button" role="radio" aria-checked={on} aria-label={label} title={label} onClick={() => setGarment(i === 0 ? null : c)}
                  className={cn("size-11 rounded-full border-2 transition outline-none focus-visible:ring-3 focus-visible:ring-ring/60", on ? "border-white" : "border-white/15 hover:border-white/50")}>
                  <span className="m-auto block size-7 rounded-full shadow-inner ring-1 ring-white/10" style={{ background: c }} />
                </button>
              );
            })}
          </div>
        </div>

        {design && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/10 pt-6 text-sm">
            <div><dt className="text-[13px] text-muted-foreground">Stitches</dt><dd className="font-medium tabular-nums">{design.stitches.toLocaleString("en-US")}</dd></div>
            <div><dt className="text-[13px] text-muted-foreground">Size</dt><dd className="font-medium tabular-nums">{measure}</dd></div>
            <div><dt className="text-[13px] text-muted-foreground">Run time</dt><dd className="font-medium tabular-nums">About {runMinutes(design)} min</dd></div>
            <div><dt className="text-[13px] text-muted-foreground">Color changes</dt><dd className="font-medium tabular-nums">{design.colorChanges}</dd></div>
            <div className="col-span-2">
              <dt className="text-[13px] text-muted-foreground">Threads, in sewing order</dt>
              <dd className="mt-1.5 flex flex-wrap gap-2">
                {design.threads.map((c, i) => <span key={i} className="inline-flex items-center gap-2 rounded-full bg-secondary py-1 pr-3 pl-1 text-[13px] tabular-nums"><span className="size-5 rounded-full ring-1 ring-white/15" style={{ background: c }} aria-hidden />{i + 1}. {c}</span>)}
              </dd>
            </div>
          </dl>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!design} onClick={saveDst}><LuDownload aria-hidden />.DST file</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!design} onClick={() => void savePng()}><LuImage aria-hidden />PNG</Button>
          </div>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Run time is at {STITCHES_PER_MIN} stitches a minute. Everything is made in this browser; your logo is not uploaded.{upload ? " An uploaded logo has no link: it stays in this browser." : ""} Ask the shop for a test sew-out first: thread, fabric and hooping all change how a design comes out.</p>
        </div>
      </div>
    </main>
  );
}

/** The stitch preview, painted for the box it sits in, again when the design, the garment or the box changes. */
function Preview({ design, fabric, label }: { design: Design | null; fabric: string; label: string }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    const dpr = Math.min(2, devicePixelRatio || 1), read = () => setBox({ w: Math.max(2, Math.round(h.clientWidth * dpr)), h: Math.max(2, Math.round(h.clientHeight * dpr)) });
    read();
    let t = 0;
    const ro = new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(read, 120); });
    ro.observe(h);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !box || !design) return;
    c.width = box.w; c.height = box.h;
    paintPreview(c.getContext("2d", { willReadFrequently: true })!, design, fabric, box.w, box.h);
  }, [design, fabric, box]);
  return <div ref={host} className="absolute inset-0"><canvas ref={canvas} className="size-full" role="img" aria-label={label} /></div>;
}
