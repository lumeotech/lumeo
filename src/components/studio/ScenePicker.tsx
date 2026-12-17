"use client";

import { useEffect, useMemo, useState } from "react";
import { LuArrowUpRight, LuCheck, LuCopy, LuLink, LuShuffle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { openShader, parseShader, shaderScene, SHADER_LOOKS, type ShaderLook } from "@/lib/shader-scene";
import { sceneEmbed, sceneUrl, wearPath } from "@/lib/scene-link";
import { cn } from "@/lib/utils";

const NAME: Record<ShaderLook, string> = { silk: "Silk", twist: "Twist", glass: "Glass", orbit: "Orbit", pillars: "Pillars", tiles: "Tiles", pixels: "Pixels" };
const TAKES = 3;

/** The scene a kit calls its own: four looks in its colors, three takes of each. Every post, size and clip then stands on it. */
export default function ScenePicker({ name, colors, value, onPick }: { name: string; colors: string; value: string | undefined; onPick: (scene: string | undefined) => void }) {
  // The kit's first scene leads, and its own saved one is always among them.
  const srcs = useMemo(() => {
    const first = parseShader(shaderScene(colors.split(","), 0).src)!, own = value ? parseShader(value) : null, looks = [...new Set([first.look, ...SHADER_LOOKS])];
    return looks.flatMap((look) => { const t = Math.round((own?.look === look ? own : first).seed * 100); return Array.from({ length: TAKES }, (_, i) => `shader:${look}:${(t + i * 37) % 100}`); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- picking one must not move the others
  }, [colors]);
  const wear = wearPath(value ?? shaderScene(colors.split(","), 0).src, colors.split(","), name);
  const [pics, setPics] = useState<{ colors: string; url: Record<string, string> }>({ colors: "", url: {} });
  useEffect(() => {
    let off = false;
    void (async () => {
      let s: ReturnType<typeof openShader>;
      try { s = openShader(srcs[0], colors.split(","), 300); } catch { return; } // no WebGL 2: the tiles stay plain
      const url: Record<string, string> = {};
      for (const src of srcs) {
        if (off) break;
        s.show(src); s.draw(1); url[src] = s.canvas.toDataURL("image/jpeg", 0.85);
        setPics({ colors, url: { ...url } });
        await new Promise((ok) => setTimeout(ok));
      }
      s.close();
    })();
    return () => { off = true; };
  }, [srcs, colors]);

  return (
    <div className="space-y-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">Pick one and it is this brand&apos;s own: every post, size and video stands on it.</p>
      <div role="radiogroup" aria-label="The kit's scene" className="grid grid-cols-3 gap-1.5">
        {srcs.map((src, i) => {
          const on = value === src, name = `${NAME[parseShader(src)!.look]} ${(i % TAKES) + 1}`;
          return (
            <button key={src} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => onPick(src)}
              className={cn("relative aspect-[4/3] overflow-hidden rounded-xl bg-white/[0.05] ring-1 transition", on ? "ring-2 ring-orange-400" : "ring-white/10 hover:ring-white/40")}>
              {pics.colors === colors && pics.url[src] && <img src={pics.url[src]} alt="" className="size-full object-cover" />}
              {on && <span className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-orange-400 text-black"><LuCheck className="size-3" aria-hidden /></span>}
            </button>
          );
        })}
      </div>
      <button type="button" aria-pressed={!value} onClick={() => onPick(undefined)} className={cn("flex min-h-9 items-center gap-2 rounded-full px-3 text-xs ring-1 transition", value ? "text-muted-foreground ring-white/10 hover:text-foreground" : "bg-orange-400/15 text-orange-200 ring-orange-400/40")}>
        <LuShuffle className="size-3.5" aria-hidden />A new one with every variation
      </button>
      <div className="space-y-2 rounded-xl bg-white/[0.04] p-3">
        <p className="text-xs font-semibold">Let your community wear it</p>
        <p className="text-[11px] leading-relaxed text-muted-foreground">One link: they put their own picture in this scene and take its wallpapers.</p>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="secondary" className="h-9 rounded-full px-3.5 text-xs" onClick={() => void navigator.clipboard.writeText(location.origin + wear).then(() => toast.success("Copied the link for your community"), () => toast.error("Could not copy. Open the page and copy its address."))}><LuLink aria-hidden />Copy the link</Button>
          <a href={wear} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs text-muted-foreground hover:text-foreground">Open it<LuArrowUpRight className="size-3.5" aria-hidden /></a>
        </div>
      </div>
      {value && (
        <div className="space-y-2 rounded-xl bg-white/[0.04] p-3">
          <p className="text-xs font-semibold">Use it on your website</p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">It moves behind your own section. Paste this where the section is.</p>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="secondary" className="h-9 rounded-full px-3.5 text-xs" onClick={() => void navigator.clipboard.writeText(sceneEmbed(value, colors.split(","))).then(() => toast.success("Copied the code for your website"), () => toast.error("Could not copy. Open the scene and copy its address."))}><LuCopy aria-hidden />Copy the code</Button>
            <a href={sceneUrl(value, colors.split(","))} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs text-muted-foreground hover:text-foreground">See it move<LuArrowUpRight className="size-3.5" aria-hidden /></a>
          </div>
        </div>
      )}
    </div>
  );
}
