"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuFilm, LuLink, LuLoaderCircle, LuMapPin, LuPlay, LuPlus, LuRoute, LuSquare, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, cleanWords, decodeGame, encodeGame, fitLogo, LIMITS, type Pixels } from "@/lib/game/link";
import { lookOf } from "@/lib/game/look";
import { palette, type FontKey } from "@/lib/kit";
import { dominantColors } from "@/lib/palette-extract";
import { openShader, shaderScene } from "@/lib/shader-scene";
import { FINISH_OF, flightSeconds, PATHS, POINTS, readWorldLink, STYLE_NAMES, STYLES, worldLink, type Style, type View } from "@/lib/world";
import { cn } from "@/lib/utils";
import { castLogo, type Cast } from "../ar/cast";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";
import { FONT_VAR } from "../render";
import { canMakeVideo } from "../video";
import type { World as Place } from "./scene";

/** A kit as the world needs it. `logo`: a data: URL or a path of this site. */
type WorldKit = { name: string; logo: string; colors: string[]; scene: string | null; display: FontKey; body: FontKey };
type Made = { kit: string; finish: string; logo: HTMLCanvasElement; pixels: Pixels; still: HTMLCanvasElement | null; cast: Cast | null };

const LINES_KEY = "lumeo.world.lines.v1";
const ABOUT: Record<Style, string> = {
  plaza: "A round court in a ring of tall fins, your tagline running round the top. Chrome logo.",
  gallery: "A long hall with your posters down both walls and your name on the plinth. Liquid logo.",
  terraces: "Three slabs floating in your kit's sky, stepping up to the logo. Holo logo.",
};
const pixelsCanvas = (p: Pixels) => { const c = document.createElement("canvas"); c.width = p.w; c.height = p.h; c.getContext("2d")!.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); return c; };

/** /world: a brand kit as a small place to walk through, and a camera flight through it saved as a 1080p clip. */
export default function World() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<{ kit: WorldKit; line: string; packed: string } | null>(null);
  const [badLink, setBadLink] = useState(false);
  const [style, setStyle] = useState<Style>("plaza");
  const [lines, setLines] = useState<Record<string, string>>({});
  const [line, setLine] = useState("");
  const [points, setPoints] = useState<View[]>([]);
  const [made, setMade] = useState<Made | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [flying, setFlying] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [env, setEnv] = useState({ coarse: false, video: false });
  const canvas = useRef<HTMLCanvasElement>(null), place = useRef<Place | null>(null), keep = useRef<{ style: Style; view: View } | null>(null);

  // The kit: the one the address names, else the studio's active one; a kit packed after the # wins.
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* no storage: the ready-made kits are still there */ }
    const list = kitChoices(raw), want = readWorldLink(location.search, location.hash);
    let saved: Record<string, string> = {};
    try { saved = JSON.parse(localStorage.getItem(LINES_KEY) ?? "{}") ?? {}; } catch { /* nothing kept */ }
    const pick = list.find((k) => k.id === want.kit)?.id ?? list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id;
    if (want.kit === pick && want.line) saved = { ...saved, [pick]: want.line };
    setKits(list); setId(pick); setLines(saved); setStyle(want.style); setPoints(want.flight ?? []);
    setEnv({ coarse: matchMedia("(pointer: coarse)").matches, video: canMakeVideo() });
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) setBadLink(true);
      else void openLogo(s.logo).then((src) => setLinked({ packed: want.packed!, line: s.game.message, kit: { name: s.game.name, logo: (src.pic as HTMLCanvasElement).toDataURL(), colors: s.game.colors, scene: s.game.scene, display: s.game.display, body: s.game.body } }));
    }
  }, []);

  const choice = kits.find((k) => k.id === id);
  const kit = useMemo<WorldKit | null>(() => linked?.kit ?? (choice ? { name: choice.name, logo: choice.kit.logo.src, colors: palette(choice.kit), scene: choice.kit.scene ?? null, display: choice.kit.type.display, body: choice.kit.type.text } : null), [linked, choice]);
  const kitKey = kit ? JSON.stringify([kit.logo.length > 200 ? `${kit.logo.length}:${kit.logo.slice(-120)}` : kit.logo, kit.colors, kit.scene, kit.name]) : "";
  const finish = FINISH_OF[style];
  // The tagline: the link's, else the one this browser keeps for the kit. Typed words reach the world after a pause.
  const typed = linked ? linked.line : (id ? lines[id] ?? "" : "");
  useEffect(() => { setLine(typed); }, [typed]);
  const [settled, setSettled] = useState("");
  useEffect(() => { const t = setTimeout(() => setSettled(cleanWords(line, LIMITS.message)), 350); return () => clearTimeout(t); }, [line]);

  // The logo cast in this style's finish, the kit's scene, and the logo itself.
  useEffect(() => {
    if (!kit) return;
    let gone = false, cast: Cast | null = null;
    setMade(null); setProgress(0); setError(""); setReady(false);
    (async () => {
      const src = await openLogo(kit.logo), pixels = logoPixels(src, 512);
      let still: HTMLCanvasElement | null = null;
      try {
        const back = openShader(shaderScene(kit.colors, 0, kit.scene).src, kit.colors, 1024);
        back.draw(1);
        still = document.createElement("canvas"); still.width = still.height = 1024;
        still.getContext("2d")!.drawImage(back.canvas, 0, 0);
        back.close();
      } catch { still = null; }
      // A logo with no outline to cast still stands, flat.
      cast = await castLogo(kit.logo, finish, kit.colors, kit.scene, env.coarse ? 384 : 512, (p) => { if (!gone) setProgress(p); }).catch(() => null);
      if (gone) return cast?.close();
      setMade({ kit: kitKey, finish, logo: pixelsCanvas(pixels), pixels, still, cast });
    })().catch(() => { if (!gone) setError("This kit's logo could not be read. Pick another kit, or add the logo again in Studio."); });
    return () => { gone = true; cast?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kitKey stands for the kit
  }, [kitKey, finish, env.coarse]);

  // The world, built again when the kit, the style or the tagline changes; the walk carries on where it was.
  useEffect(() => {
    // A cast of another kit or finish is already closed.
    if (!made || !kit || made.kit !== kitKey || made.finish !== finish || !canvas.current) return;
    let gone = false, mine: Place | null = null;
    setReady(false);
    (async () => {
      const css = getComputedStyle(document.documentElement), family = (f: FontKey) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
      const display = family(kit.display), body = family(kit.body);
      await Promise.all([document.fonts.load(`800 80px ${display}`, `${kit.name}${settled}Aa`), document.fonts.load(`500 30px ${body}`, `${settled}#0123456789ABCDEF`)]).catch(() => null);
      const [{ createWorld }] = await Promise.all([import("./scene"), new Promise((ok) => setTimeout(ok, 30))]);
      if (gone || !canvas.current) return;
      const look = lookOf(kit.name, kit.colors, kit.scene, dominantColors(made.pixels.rgba)[0]?.hex ?? kit.colors[1]);
      mine = createWorld(canvas.current, style, look, { name: kit.name, line: settled, colors: kit.colors, logo: made.logo, scene: made.still, display, body }, made.cast, { mirror: !env.coarse });
      if (keep.current?.style === style) mine.setView(keep.current.view);
      place.current = mine;
      setError(""); setReady(true);
    })().catch((e) => { console.warn("[world]", e); if (!gone) setError("This browser could not draw the world. It needs WebGL 2: try a recent Chrome, Edge, Firefox or Safari."); });
    return () => {
      gone = true;
      if (mine) { keep.current = { style, view: mine.view() }; mine.dispose(); }
      if (place.current === mine) place.current = null;
      setFlying(false);
    };
  }, [made, kit, kitKey, finish, style, settled, env.coarse]);

  function pickStyle(s: Style) { if (s === style) return; setStyle(s); setPoints([]); setCopied(false); }
  function setTagline(v: string) {
    setLine(v); setCopied(false);
    if (linked || !id) return;
    const next = { ...lines, [id]: v };
    setLines(next);
    try { localStorage.setItem(LINES_KEY, JSON.stringify(next)); } catch { /* kept until the page closes */ }
  }
  const addPoint = () => { const v = place.current?.view(); if (v && points.length < POINTS.max) { setPoints([...points, v]); setCopied(false); } };
  const usePath = () => { setPoints(PATHS[style].map((p) => ({ ...p }))); setCopied(false); };
  const canFly = points.length >= POINTS.min && ready && busy == null;
  function preview() {
    if (!place.current || !canFly) return;
    if (flying) return place.current.stop();
    setFlying(true);
    place.current.fly(points, () => setFlying(false));
  }
  async function record() {
    if (!place.current || !canFly || !kit) return;
    place.current.stop();
    setBusy(0);
    await new Promise((ok) => setTimeout(ok, 50)); // the button shows it is working before the drawing starts
    try {
      const v = await place.current.record(points, setBusy), name = `${slug(kit.name)}-world-${style}.${v.ext}`;
      if ((await deliver(v.blob, name)) === "saved") toast.success("Saved to your downloads", { description: name });
    } catch (e) { toast.error("The clip did not work", { description: (e as Error).message }); } finally { setBusy(null); }
  }

  // The logo as a link carries it, packed once per kit.
  const packedLogo = useMemo(() => (made && !linked && choice?.own ? fitLogo((side) => logoPixels({ pic: made.logo, w: made.logo.width, h: made.logo.height }, side)).bytes : null), [made, linked, choice]);
  const link = useMemo(() => {
    if (!kit || !made) return "";
    const flight = points.length >= POINTS.min ? points : null;
    if (linked) return worldLink(location.origin, style, { packed: linked.packed }, flight);
    if (choice && !choice.own) return worldLink(location.origin, style, { id: choice.id, line: settled }, flight);
    const game = cleanGame({ name: kit.name, message: settled, colors: kit.colors, display: kit.display, body: kit.body, scene: kit.scene });
    return game && packedLogo ? worldLink(location.origin, style, { packed: encodeGame(game, packedLogo) }, flight) : "";
  }, [kit, made, points, linked, choice, style, settled, packedLogo]);
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens this world, no account needed." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the world from the link below and copy the address from there." }); }
  }
  function useOwnKit() { history.replaceState(null, "", location.pathname); setLinked(null); setBadLink(false); }

  const segment = (on: boolean) => cn("h-11 rounded-full text-sm font-medium ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70", on ? "bg-foreground text-background ring-foreground" : "bg-white/[0.04] ring-white/10 hover:bg-white/[0.08]");
  const chip = "rounded-full bg-black/55 px-3.5 py-2 text-[13px] leading-snug text-white ring-1 ring-white/15 backdrop-blur-md";

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label={kit ? `${kit.name}'s world` : "The world"} className="relative h-[min(58svh,30rem)] overflow-hidden select-none sm:h-[min(64svh,36rem)] lg:h-[calc(100svh-4rem)]" style={{ background: kit?.colors[0] ?? "#0b0a0a" }}>
        <canvas ref={canvas} tabIndex={0} className="absolute inset-0 size-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400/70"
          aria-label={env.coarse ? "The world. Drag sideways to turn, drag up to walk forward." : "The world. Walk with W A S D or the arrow keys, drag to turn and walk, scroll to walk."} />
        {(!ready || error) && (
          <div className="absolute inset-0 grid place-content-center p-6 text-center" role="status">
            {error ? <p className="max-w-sm text-base text-white">{error}</p> : (
              <p className={cn(chip, "flex items-center gap-2 tabular-nums")}><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />{made ? "Building the world…" : `Casting your logo in ${finish} · ${Math.round(progress * 100)}%`}</p>
            )}
          </div>
        )}
        {ready && !error && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
            <p className={chip}>{flying ? "Flying your path" : env.coarse ? "Drag sideways to turn, up to walk" : "W A S D or arrows to walk · drag to turn"}</p>
            {flying && <button type="button" onClick={preview} className={cn(chip, "pointer-events-auto flex h-11 items-center gap-2 font-medium hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white")}><LuSquare className="size-3.5" aria-hidden />Stop</button>}
          </div>
        )}
        {busy != null && (
          <div className="absolute inset-0 grid place-content-center bg-black/60 p-6 text-center backdrop-blur-sm" role="status" aria-live="polite">
            <p className={cn(chip, "flex items-center gap-2 text-sm tabular-nums")}><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Making the 1080p clip · {Math.round(busy * 100)}%</p>
          </div>
        )}
      </section>

      <div className="space-y-7 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your brand,<br />as a place</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Your kit becomes a small 3D place: the logo stands as a glossy monument, your posters and tagline hang on the walls, and everything is in your colors and type. Walk round it, then fly a camera through and post the clip.</p>
        </div>

        {badLink && <p className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-200 ring-1 ring-amber-400/30">This link is not complete; part of it was probably cut off. Showing a kit from this browser instead.</p>}
        {linked ? (
          <div className="space-y-2 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10">
            <p className="text-sm font-medium">World from a link: {linked.kit.name}</p>
            <p className="text-[13px] leading-relaxed text-muted-foreground">Anyone can make a link like this; Lumeo has not checked who made it.</p>
            <button type="button" onClick={useOwnKit} className="h-11 text-sm font-medium underline underline-offset-2">Use a kit of mine instead</button>
          </div>
        ) : (
          <>
            <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(k) => { setId(k); setCopied(false); }} align="end" className="h-11 w-full px-3 text-sm" /></div>
            <div className="space-y-2"><Label htmlFor="world-line">Tagline</Label><Input id="world-line" className="h-11" maxLength={LIMITS.message} value={line} placeholder="One brand, every visual" onChange={(e) => setTagline(e.target.value)} /></div>
          </>
        )}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Style</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Style">
            {STYLES.map((s) => <button key={s} type="button" role="radio" aria-checked={style === s} onClick={() => pickStyle(s)} className={segment(style === s)}>{STYLE_NAMES[s]}</button>)}
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{ABOUT[style]}</p>
        </fieldset>

        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium">Record a flight</p>
            {points.length >= POINTS.min && <p className="text-[13px] text-muted-foreground tabular-nums">{flightSeconds(points.length) + 1.5} s</p>}
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Walk to a spot, face what you want to show and add it as a camera point. Three to five points; the camera glides through them in order.</p>
          {points.length > 0 && (
            <ol className="space-y-1.5">
              {points.map((p, i) => (
                <li key={i} className="flex h-11 items-center gap-2.5 rounded-lg bg-white/[0.04] pr-1 pl-3 text-sm ring-1 ring-white/10">
                  <LuMapPin className="size-4 text-muted-foreground" aria-hidden />
                  <span className="flex-1">Point {i + 1}</span>
                  <button type="button" aria-label={`Show point ${i + 1}`} onClick={() => place.current?.setView(p)} disabled={!ready || flying} className="h-9 rounded-md px-2.5 text-[13px] text-muted-foreground hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50">Go</button>
                  <button type="button" aria-label={`Remove point ${i + 1}`} onClick={() => { setPoints(points.filter((_, k) => k !== i)); setCopied(false); }} disabled={flying || busy != null} className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-white/[0.06] hover:text-foreground disabled:opacity-50"><LuX className="size-4" aria-hidden /></button>
                </li>
              ))}
            </ol>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 rounded-full" disabled={!ready || flying || points.length >= POINTS.max} onClick={addPoint}><LuPlus aria-hidden />Add this view</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!ready || flying} onClick={usePath}><LuRoute aria-hidden />Ready-made path</Button>
          </div>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!canFly} onClick={preview}>{flying ? <LuSquare aria-hidden /> : <LuPlay aria-hidden />}{flying ? "Stop the preview" : "Preview the flight"}</Button>
          <Button className="h-12 w-full rounded-full text-base" disabled={!canFly || !env.video} onClick={record}>{busy != null ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuFilm aria-hidden />}{busy != null ? `Making it · ${Math.round(busy * 100)}%` : "Save the flight · 1080p"}</Button>
          {!env.video && <p className="text-[13px] leading-relaxed text-amber-200">This browser cannot make video files. Try a recent Chrome, Edge or Safari.</p>}
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the world's link"}</Button>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The link opens this world in this style{points.length >= POINTS.min ? ", with your flight ready to play" : ""}. {choice && !choice.own && !linked ? "It names the ready-made kit." : "Your kit travels inside the link, so nothing is uploaded."}</p>
        </div>
      </div>
    </main>
  );
}
