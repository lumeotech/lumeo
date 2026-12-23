"use client";

import { useEffect, useRef, useState } from "react";
import { LuArrowUpRight, LuCpu, LuLoaderCircle, LuShuffle } from "react-icons/lu";
import { kitPalette } from "@/lib/design/flatten";
import { ANGLES, MATERIALS, addMaterial, isCastLook, kindOf, materialKey, materialName, nextSeed, type Place } from "@/lib/design/materials";
import type { Doc, FrameNode, MaterialAngle, MaterialLook, MaterialNode } from "@/lib/design/model";
import type { Patch } from "@/lib/design/ops";
import { frameSentence } from "@/lib/design/write";
import type { Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import HolderMosaic from "./MosaicPanel";
import { Num, Section, Seg } from "./Panels";

/**
 * Materials (left rail): Lumeo's own looks, the kit logo in 3D and a GPU node scene, each landing on the selected frame
 * as a layer in the kit's colors. Every tile is the real render of what lands (same seed and kit, same picture).
 */

const hint = "text-[13px] leading-snug text-muted-foreground";
const line = "flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium transition-colors hover:bg-white/[0.12] disabled:opacity-40 max-md:min-h-11 [&>svg]:size-4";
const POLL_MS = 2_500, POLL_MAX_MS = 150_000;
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

let gl2: boolean | null = null;
/** Whether this browser can draw materials at all. */
export function canDraw(): boolean {
  if (gl2 === null) {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl2 = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return gl2;
}

/** A material's or a device's real render, drawn whole into a square tile. */
export function Thumb({ k, logo, label, can, ground }: { k: string; logo: string; label: string; can: boolean; ground?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"busy" | "ok" | "bad">("busy");
  useEffect(() => {
    if (!can) return;
    let live = true;
    setState("busy");
    import("./material-render").then((m) => m.materialPicture(k, 512, logo)).then((pic) => {
      const c = ref.current;
      if (!live || !c) return;
      c.width = c.height = 256;
      const s = (ground ? 224 : 256) / Math.max(pic.width, pic.height), w = pic.width * s, h = pic.height * s;
      c.getContext("2d")!.drawImage(pic, (256 - w) / 2, (256 - h) / 2, w, h);
      setState("ok");
    }, () => { if (live) setState("bad"); });
    return () => { live = false; };
  }, [k, logo, can]);
  return (
    <span className="relative block aspect-square overflow-hidden rounded-md bg-white/[0.05]" style={{ backgroundColor: ground }}>
      <canvas ref={ref} role="img" aria-label={label} className={cn("block size-full transition-opacity duration-200", state !== "ok" && "opacity-0")} />
      {can && state === "busy" && <LuLoaderCircle aria-hidden="true" className="absolute inset-0 m-auto size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />}
      {(!can || state === "bad") && <span className="absolute inset-0 grid place-items-center p-2 text-center text-[11px] text-muted-foreground">{can ? "No preview" : "Needs WebGL 2"}</span>}
    </span>
  );
}

function Tile({ look, seed, angle, kit, can, onPick }: { look: MaterialLook; seed: number; angle: MaterialAngle; kit: Kit; can: boolean; onPick: () => void }) {
  const name = materialName(look), key = materialKey({ look, seed, angle }, kitPalette(kit), kit.logo.src);
  return (
    <button type="button" onClick={onPick} disabled={!can} aria-label={can ? `Add ${name}` : `${name} needs WebGL 2`} className="group/pick disabled:cursor-not-allowed grid content-start gap-1.5 rounded-lg text-left text-[13px] text-muted-foreground outline-none hover:text-foreground">
      <span className="block rounded-md ring-white/25 ring-offset-2 ring-offset-card group-hover/pick:ring-1 group-focus-visible/pick:ring-2 group-focus-visible/pick:ring-orange-400">
        <Thumb k={key} can={can} logo={kit.logo.src} label={`${name} in this kit`} />
      </span>
      <span className="truncate">{name}</span>
    </button>
  );
}

type Show = (r: { doc: Doc; id: string }, name?: string) => void;

export default function MaterialsPanel({ doc, kit, frameId, show, tries }: { doc: Doc; kit: Kit; frameId: string | null; show: Show; tries: number }) {
  const frame = frameId ? (doc.nodes[frameId] as FrameNode) : null;
  const [place, setPlace] = useState<Place>("background");
  const [seed, setSeed] = useState(27);
  const [angle, setAngle] = useState<MaterialAngle>("turned");
  const [can] = useState(canDraw);
  const add = (look: MaterialLook, src?: string, s = seed) => {
    if (!frameId) return;
    show(addMaterial(doc, kit, frameId, { look, seed: s, angle, src }, place), `Add ${materialName(look)}`);
  };
  const shaders = MATERIALS.filter((m) => kindOf(m.look) === "shader"), casts = MATERIALS.filter((m) => kindOf(m.look) === "logo3d");

  return (
    <div className="grid grid-cols-1 gap-4 px-4 pt-1 pb-6">
      <p className={hint}>{!can ? "This browser has no WebGL 2, which draws the materials. Turn on hardware acceleration or try another browser." : frame ? "Drawn by Lumeo in your kit's colors. The same seed always gives the same picture." : "Select a frame first. A material lands on it as a layer."}</p>
      <Seg label="Place as" value={place} onChange={setPlace} options={[["background", "Background"], ["block", "Block"]] as const} />
      <div className="flex items-center gap-2">
        <span className="flex-1 font-mono text-xs text-muted-foreground tabular-nums">Seed {String(seed).padStart(2, "0")}</span>
        <button type="button" onClick={() => setSeed(nextSeed(seed))} className={cn(line, "w-auto")}><LuShuffle aria-hidden="true" />Shuffle</button>
      </div>

      <fieldset disabled={!frame} className="grid grid-cols-1 gap-2.5 disabled:opacity-50">
        <legend className="mb-2 text-[13px] font-semibold">Looks</legend>
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-3">{shaders.map((m) => <Tile key={`${m.look} ${tries}`} look={m.look} seed={seed} angle={angle} kit={kit} can={can} onPick={() => add(m.look)} />)}</div>
      </fieldset>

      <fieldset disabled={!frame} className="grid grid-cols-1 gap-2.5 disabled:opacity-50">
        <legend className="mb-2 text-[13px] font-semibold">Your logo in 3D</legend>
        {kit.logo.src ? (
          <>
            <Seg label="Camera" value={angle} onChange={setAngle} options={ANGLES.map((a) => [a.id, a.name] as const)} />
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-3">{casts.map((m) => <Tile key={`${m.look} ${tries}`} look={m.look} seed={seed} angle={angle} kit={kit} can={can} onPick={() => add(m.look)} />)}</div>
          </>
        ) : <p className={hint}>Add a logo to this kit first.</p>}
      </fieldset>

      <GpuScene doc={doc} frame={frame} onScene={(src, s) => add("gpu", src, s)} />
      <HolderMosaic doc={doc} kit={kit} frame={frame} show={show} />
    </div>
  );
}

/** A scene rendered on GPU nodes (the studio's own scene job), put in the kit's colors. Says plainly when the fallback drew it. */
function GpuScene({ doc, frame, onScene }: { doc: Doc; frame: FrameNode | null; onScene: (src: string, seed: number) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ explorer: string | null } | null>(null);
  const [access, setAccess] = useState("");
  const [mock, setMock] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  async function run(fallback: boolean) {
    if (!frame || busy) return;
    setBusy("Filing the job…"); setError(null); setDone(null);
    const seed = Math.floor(Math.random() * 0xffff_ffff);
    try {
      const res = await fetch("/api/generate", {
        method: "POST", headers: { "content-type": "application/json", ...(access.trim() ? { "x-lumeo-access": access.trim() } : {}) },
        body: JSON.stringify({ format: frame.format ?? "post-16x9", text: frameSentence(doc, frame.id) ?? frame.name, model: "sd15", seed, ...(fallback ? { fallback: true } : {}) }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `The scene job answered ${res.status}.`);
      setMock(j.mode === "mock");
      if (j.mode === "mock") throw new Error("GPU nodes are not set up on this server, so nothing was rendered.");
      if (j.provider === "workers-ai" && j.imageUrl) { onScene(j.imageUrl, seed % 100); setDone({ explorer: null }); return; }
      if (!j.id) throw new Error("GPU nodes did not take the job.");
      const start = Date.now();
      let id = j.id as string;
      while (alive.current && Date.now() - start < POLL_MAX_MS) {
        await sleep(POLL_MS);
        setBusy(`Waiting for a GPU node · ${Math.round((Date.now() - start) / 1000)} s`);
        const s = await (await fetch(`/api/generate/${id}`, { cache: "no-store" })).json();
        if (s.error) throw new Error(s.error);
        if (s.retry) { id = s.retry; continue; }
        if (s.imageUrl) { onScene(s.imageUrl, seed % 100); setDone({ explorer: s.explorer ?? null }); return; }
        if (s.done) throw new Error(`The job ended ${s.status ?? "without a picture"}.`);
      }
      throw new Error("The GPU nodes did not finish in time.");
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  return (
    <fieldset disabled={!frame} className="grid grid-cols-1 gap-2.5 border-t border-white/[0.07] pt-4 disabled:opacity-50">
      <legend className="sr-only">Scene from GPU nodes</legend>
      <p className="text-[13px] font-semibold">Scene from GPU nodes</p>
      <p className={hint}>A node renders a black and white scene for this frame&apos;s words; Lumeo puts it in your kit&apos;s colors. Takes about a minute.</p>
      <button type="button" onClick={() => void run(false)} disabled={!!busy} aria-live="polite" className={line}>
        {busy ? <LuLoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <LuCpu aria-hidden="true" />}{busy ?? "Render a scene"}
      </button>
      {done && <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        {done.explorer ? <>Rendered on a GPU node<a href={done.explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-foreground underline-offset-2 hover:underline">The job<LuArrowUpRight aria-hidden="true" className="size-3" /></a></>
          : "GPU nodes were busy, so the labeled fallback renderer drew this scene."}
      </p>}
      {error && (
        <div role="alert" className="grid grid-cols-1 gap-2 rounded-lg bg-rose-400/[0.08] p-3 text-[13px] text-rose-200">
          <p>{error}</p>
          <p className="text-xs text-rose-200/80">The looks above need no network.{mock ? "" : " Or try the fallback renderer, labeled as such."}</p>
          {!mock && <button type="button" onClick={() => void run(true)} disabled={!!busy} className={line}>Use the fallback renderer</button>}
        </div>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer py-1 hover:text-foreground">Team access code</summary>
        <input value={access} onChange={(e) => setAccess(e.target.value)} type="password" autoComplete="off" aria-label="Team access code" className="mt-1.5 h-9 w-full rounded-lg bg-white/[0.06] px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70" />
      </details>
    </fieldset>
  );
}

/** The selected material's own settings (right panel). */
export function MaterialProps({ kit, n, onPatch }: { kit: Kit; n: MaterialNode; onPatch: (p: Patch) => void }) {
  const kind = kindOf(n.look);
  return (
    <Section title="Material">
      {kind === "shader" && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><span className="w-12 shrink-0">Look</span>
          <select value={n.look} onChange={(e) => onPatch({ look: e.target.value as MaterialLook, name: materialName(e.target.value as MaterialLook) } as Patch)}
            className="h-8 min-w-0 flex-1 rounded-md bg-white/[0.06] px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70">
            {MATERIALS.filter((m) => kindOf(m.look) === "shader").map((m) => <option key={m.look} value={m.look}>{m.name}</option>)}
          </select>
        </label>
      )}
      {kind === "logo3d" && (
        <>
          <Seg label="Finish" value={n.look} onChange={(v) => onPatch({ look: v, name: materialName(v) } as Patch)} options={MATERIALS.filter((m) => isCastLook(m.look)).map((m) => [m.look, m.name] as const)} />
          <Seg label="Camera" value={n.angle ?? "front"} onChange={(v) => onPatch({ angle: v } as Patch)} options={ANGLES.map((a) => [a.id, a.name] as const)} />
        </>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <Num label="Radius" value={n.radius} min={0} onCommit={(v) => onPatch({ radius: v } as Patch)} />
        {kind !== "gpu" && <button type="button" onClick={() => onPatch({ seed: nextSeed(n.seed) } as Patch)} className="flex h-8 items-center justify-center gap-1.5 rounded-md bg-white/[0.07] text-xs font-medium hover:bg-white/[0.12] max-md:h-10"><LuShuffle aria-hidden="true" className="size-3.5" />Shuffle · {String(n.seed).padStart(2, "0")}</button>}
      </div>
      <p className="text-xs text-muted-foreground">{kind === "gpu" ? "A GPU node's scene in the kit's colors." : "Drawn by Lumeo from its seed, in the kit's colors."} Switching the kit re-colors it. SVG export keeps it as a picture.{kind === "logo3d" && !kit.logo.src ? " Add a logo to this kit to see it." : ""}</p>
    </Section>
  );
}
