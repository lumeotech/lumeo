"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCircleCheck, LuCircleDot, LuDownload, LuKeyRound, LuLoaderCircle, LuMagnet, LuPresentation, LuTriangleAlert } from "react-icons/lu";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logoPicture, logoShape } from "@/lib/cast";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { hexToRgb } from "@/lib/color";
import { colorOf, palette } from "@/lib/kit";
import { build, cleanSpec, LIMITS, logoField, logoGrid, MAGNET, OBJECTS, PRESETS, RING_HOLE, stl, thicken, threeMf, type Model, type PrintObject, type Spec } from "@/lib/print";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { Pills } from "../live/Live";
import { FONT_VAR } from "../render";
import type { Stage } from "./stage";

const NAMES: Record<PrintObject, string> = { keychain: "Keychain", coaster: "Coaster", sign: "Desk sign", magnet: "Fridge magnet" };
const ICONS = { keychain: LuKeyRound, coaster: LuCircleDot, sign: LuPresentation, magnet: LuMagnet };
const NOTES: Record<PrintObject, string> = {
  keychain: `A ${RING_HOLE} mm hole in the tab takes a split ring.`,
  coaster: "Lies flat, logo up. Prints without supports.",
  sign: "The sign prints flat and the foot beside it; the sign then stands in the foot's slot, leaning back a little.",
  magnet: `The pocket underneath takes a ${MAGNET.d} × ${MAGNET.t} mm round magnet: press it in, or glue it.`,
};
const WALLS = [[0.6, "0.6 mm"], [0.8, "0.8 mm"], [1.2, "1.2 mm"]] as const;
/** Thin parts are marked red, or cyan on a logo that is red or orange already. */
const markFor = (logo: string) => { const [r, g, b] = hexToRgb(logo); return r > 150 && r > g + 30 && r > b + 30 ? { hex: "#22D3EE", name: "cyan" } : { hex: "#FF2D3D", name: "red" }; };
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

/**
 * The logo (and on a desk sign, the name) as coverage samples on the print's grid: drawn twice as fine, cut from a solid
 * plate if it comes on one (lib/cast logoShape), then averaged down so the traced edge falls between pixels.
 */
function coverage(spec: Spec, img: HTMLImageElement, name: string, family: string): Float32Array | null {
  const g = logoGrid(spec), S = 2, W = g.nx + 1, H = g.ny + 1, BW = W * S, BH = H * S, words = spec.object === "sign" ? name.trim() : "";
  const n = Math.min(BW, BH), cut = document.createElement("canvas"), k = (n * 0.92) / Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
  cut.width = cut.height = n;
  const c = cut.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  c.drawImage(img, (n - img.naturalWidth * k) / 2, (n - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  const mask = logoShape(c.getImageData(0, 0, n, n).data, n);
  if (!mask) return null;
  const big = new Float32Array(BW * BH), ox = words ? 0 : Math.round((BW - n) / 2), oy = Math.round((BH - n) / 2);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (mask[y * n + x]) big[(y + oy) * BW + x + ox] = 1;
  if (words) {
    const left = n + Math.round(BH * 0.12), room = BW - left - S * 2, t = document.createElement("canvas");
    t.width = Math.max(1, room); t.height = BH;
    const x = t.getContext("2d", { willReadFrequently: true })!;
    let px = BH * 0.6;
    x.font = `800 ${px}px ${family}`;
    px = Math.min(px, (px * room) / Math.max(1, x.measureText(words).width));
    x.font = `800 ${px}px ${family}`;
    x.textBaseline = "middle";
    x.fillText(words, 0, BH / 2);
    const a = x.getImageData(0, 0, t.width, BH).data;
    for (let y = 0; y < BH; y++) for (let i = 0; i < t.width; i++) big[y * BW + left + i] = Math.max(big[y * BW + left + i], a[(y * t.width + i) * 4 + 3] / 255);
  }
  const out = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let s = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) s += big[(j * S + y) * BW + i * S + x];
    out[j * W + i] = s / (S * S);
  }
  return out;
}

function Range({ id, label, value, min, max, step, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm"><label htmlFor={id} className="font-medium">{label}</label><span className="text-muted-foreground tabular-nums">{value} mm</span></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="h-11 w-full accent-orange-500" />
    </div>
  );
}

function Swatches({ label, colors, value, onChange }: { label: string; colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" id={`print-${label}`}>{label}</p>
      <div role="radiogroup" aria-labelledby={`print-${label}`} className="flex gap-2">
        {colors.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === value} aria-label={c} onClick={() => onChange(c)}
            className={cn("size-11 rounded-full border-2 transition outline-none focus-visible:ring-3 focus-visible:ring-ring/60", c === value ? "border-white" : "border-white/15 hover:border-white/50")}>
            <span className="m-auto block size-7 rounded-full shadow-inner" style={{ background: c }} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** /print: the kit's logo as a keychain, coaster, desk sign or fridge magnet, ready for a 3D printer. All of it in this browser. */
export default function Print() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [spec, setSpec] = useState<Spec>(() => cleanSpec({ object: "keychain" }));
  const [name, setName] = useState("");
  const [two, setTwo] = useState(true);
  const [colors, setColors] = useState({ base: "#16161B", logo: "#FF6B35" });
  const [thick, setThick] = useState(false);
  const [model, setModel] = useState<Model | null>(null);
  const [state, setState] = useState<"busy" | "ready" | "empty" | "no3d">("busy");
  const [staged, setStaged] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), framed = useRef(""), builtFor = useRef("");
  const img = useRef<{ src: string; pic: Promise<HTMLImageElement> } | null>(null);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list);
    setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
  }, []);
  const kit = kits.find((k) => k.id === id)?.kit ?? null, inks = useMemo(() => (kit ? palette(kit) : []), [kit]);
  useEffect(() => {
    if (!kit) return;
    setName(kit.name);
    setColors({ base: (colorOf(kit, "ground") ?? inks[0]).toUpperCase(), logo: (colorOf(kit, "accent") ?? inks[1] ?? inks[0]).toUpperCase() });
  }, [kit, inks]);

  useEffect(() => {
    if (!canvas.current) return;
    let gone = false;
    void import("./stage").then(({ openStage }) => {
      if (gone) return;
      try { stage.current = openStage(canvas.current!, matchMedia("(prefers-reduced-motion: reduce)").matches); setStaged(true); } catch { setState("no3d"); }
    });
    return () => { gone = true; stage.current?.close(); stage.current = null; };
  }, []);

  // Draw the logo onto the print's grid and build the solids; a slider drag waits until the hand rests.
  useEffect(() => {
    if (!kit) return;
    let gone = false;
    setState((s) => (s === "no3d" ? s : "busy"));
    const timer = setTimeout(async () => {
      if (img.current?.src !== kit.logo.src) img.current = { src: kit.logo.src, pic: logoPicture(kit.logo.src) };
      const family = getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[kit.type.display]).trim() || "sans-serif";
      await document.fonts.load(`800 40px ${family}`).catch(() => {});
      const pic = await img.current.pic.catch(() => null), cov = pic && coverage(spec, pic, name, family);
      if (gone) return;
      if (!cov) { setModel(null); setState((s) => (s === "no3d" ? s : "empty")); return; }
      const field = logoField(spec, cov);
      builtFor.current = spec.object;
      setModel(build(spec, thick ? thicken(field, spec.wall) : field));
      setState((s) => (s === "no3d" ? s : "ready"));
    }, 160);
    return () => { gone = true; clearTimeout(timer); };
  }, [kit, spec, name, thick]);

  useEffect(() => {
    if (!model || !stage.current) return;
    // Reframe for a new object, once its own model is in (not the last object's, still showing).
    const logo = two ? colors.logo : colors.base;
    stage.current.show(model, { base: colors.base, logo, mark: markFor(logo).hex }, framed.current !== builtFor.current);
    framed.current = builtFor.current;
  }, [model, colors, two, staged]);

  const pick = (object: PrintObject) => { setSpec((s) => cleanSpec({ object, wall: s.wall })); setThick(false); };
  const set = (k: keyof Spec) => (v: number) => setSpec((s) => cleanSpec({ ...s, [k]: v }));
  const save = (kind: "stl" | "3mf") => {
    if (!model || !kit) return;
    const data = kind === "stl" ? stl(model) : threeMf(model, `${kit.name} ${NAMES[spec.object].toLowerCase()}`, two ? colors : null);
    saveBlob(new Blob([data.slice()], { type: kind === "stl" ? "model/stl" : "model/3mf" }), `${slug(kit.name)}-${spec.object}.${kind}`);
  };
  const p = PRESETS[spec.object], lines = model?.checks.find((c) => c.id === "lines");
  const size = model ? model.size.map((v) => Math.round(v * 10) / 10).join(" × ") : "";

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="relative h-[24rem] bg-[#0c0c0f] sm:h-[34rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]">
        <canvas ref={canvas} className="size-full touch-none" role="img" aria-label={kit ? `${kit.name} ${NAMES[spec.object].toLowerCase()} in 3D. Drag to turn it.` : "3D preview"} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 p-4 text-[13px] text-white/75" aria-live="polite">
          {state === "busy" && <span className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Building the model</span>}
          {state === "ready" && model && <><span className="rounded-full bg-white/10 px-3 py-1.5 tabular-nums">{size} mm</span><span className="hidden rounded-full bg-white/10 px-3 py-1.5 sm:inline">Drag to turn · scroll to zoom</span></>}
        </div>
        {state === "empty" && <p className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">This kit&apos;s logo has no clear shape to print. Pick another kit, or add a logo with a see-through background in Studio.</p>}
        {state === "no3d" && <p className="absolute inset-0 grid place-content-center p-8 text-center text-white" role="status">This browser cannot show the 3D preview (it needs WebGL). The files below still download.</p>}
      </div>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in your hand</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Turn your brand&apos;s logo into a keychain, a coaster, a desk sign or a fridge magnet for a 3D printer. Sizes are in millimetres, lines too thin to print are caught first, and the 3MF keeps the logo and the base apart for two colors.</p>
        </div>
        <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={setId} align="end" className="h-11 w-full px-3 text-sm" /></div>

        <div className="space-y-2">
          <p className="text-sm font-medium" id="print-object">Object</p>
          <div role="radiogroup" aria-labelledby="print-object" className="grid grid-cols-2 gap-2">
            {OBJECTS.map((o) => {
              const Icon = ICONS[o];
              return (
                <button key={o} type="button" role="radio" aria-checked={o === spec.object} onClick={() => pick(o)}
                  className={cn("flex h-12 items-center gap-2.5 rounded-xl border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", o === spec.object ? "border-orange-400/70 bg-orange-500/10 text-foreground" : "border-white/10 text-muted-foreground hover:border-white/25 hover:text-foreground")}>
                  <Icon className="size-4 shrink-0" aria-hidden />{NAMES[o]}
                </button>
              );
            })}
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{NOTES[spec.object]}</p>
        </div>

        {spec.object === "sign" && <div className="space-y-2"><Label htmlFor="print-name">Name on the sign</Label><Input id="print-name" className="h-11" maxLength={28} value={name} onChange={(e) => setName(e.target.value)} /></div>}

        <div className="space-y-1">
          <Range id="print-size" label={spec.object === "coaster" || spec.object === "magnet" ? "Across" : "Width"} value={spec.size} min={p.size[0]} max={p.size[2]} step={1} onChange={set("size")} />
          <Range id="print-base" label="Base" value={spec.base} min={LIMITS.base[0]} max={LIMITS.base[1]} step={0.1} onChange={set("base")} />
          <Range id="print-raise" label="Logo stands up" value={spec.raise} min={LIMITS.raise[0]} max={LIMITS.raise[1]} step={0.1} onChange={set("raise")} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium" id="print-wall">Thinnest line it can print</p>
          <Pills label="Thinnest line it can print" value={spec.wall} options={WALLS} onChange={(v) => { set("wall")(v); setThick(false); }} />
          <p className="text-[13px] leading-relaxed text-muted-foreground">Two passes of the nozzle: 0.8 mm for the usual 0.4 mm nozzle.</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium" id="print-colors">Colors</p>
            <Pills label="Colors" value={two ? "two" : "one"} options={[["one", "One"], ["two", "Two"]]} onChange={(v) => setTwo(v === "two")} />
          </div>
          <Swatches label={two ? "Base" : "Filament"} colors={inks} value={colors.base} onChange={(c) => setColors((x) => ({ ...x, base: c }))} />
          {two && <Swatches label="Logo" colors={inks} value={colors.logo} onChange={(c) => setColors((x) => ({ ...x, logo: c }))} />}
          {two && <p className="text-[13px] leading-relaxed text-muted-foreground">The 3MF has the base and the logo as two objects in these colors. A multi-color printer takes them as they are; on a single-color printer, pause at {spec.base} mm and swap filament.</p>}
        </div>

        <div className="space-y-2 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Before you print</p>
          <ul className="space-y-2.5">
            {model?.checks.map((c) => (
              <li key={c.id} className="flex gap-2.5 text-sm">
                {c.ok ? <LuCircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-label="Passes" /> : <LuTriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-400" aria-label="Needs a look" />}
                <span><span className="font-medium">{c.label}</span><span className="block text-[13px] text-muted-foreground">{c.detail}</span></span>
              </li>
            ))}
          </ul>
          {lines && !lines.ok && <><p className="text-[13px] text-muted-foreground">The thin parts show in {markFor(two ? colors.logo : colors.base).name} on the model.</p><Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => setThick(true)}>Thicken the thin lines</Button></>}
          {thick && <p className="text-[13px] text-muted-foreground">Thin lines are grown to {spec.wall} mm; the rest of the logo is as drawn.</p>}
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-12 rounded-full text-base" disabled={!model} onClick={() => save("3mf")}><LuDownload aria-hidden />3MF</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!model} onClick={() => save("stl")}><LuDownload aria-hidden />STL</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{model ? `${model.triangles.toLocaleString("en-US")} triangles${model.checks.find((c) => c.id === "closed")?.ok ? ", closed" : ""}, in millimetres. ` : ""}STL is one color. The files are made in this browser; your logo is not uploaded.</p>
        </div>
      </div>
    </main>
  );
}
