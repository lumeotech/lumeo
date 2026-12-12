"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowLeft, LuDownload, LuFilm, LuSparkles } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BOARD_H, BOARD_W, materialColors, planBoard, type TileId } from "@/lib/brand-board";
import { hashText, makeRecipe, markOrder, readVibe, vibeWords } from "@/lib/brand-material";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { saveBlob, slug } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { boardPng, drawBoard, loadScene, tilePng, type Measured, type Pose, type Poses, type Scene } from "./draw";
import type { Stage } from "./stage";

/** One turn of the material, and the length of the loop video. */
const LOOP_SECONDS = 12;
const SAMPLE_LINE = "Say it once, clearly.";

/** How straight the mark's edges are, read from the logo file itself. */
async function measureMark(src: string): Promise<number> {
  const img = new Image(), n = 96, c = Object.assign(document.createElement("canvas"), { width: n, height: n }), ctx = c.getContext("2d")!;
  img.src = src;
  await img.decode();
  const k = Math.min(n / (img.naturalWidth || n), n / (img.naturalHeight || n)) * 0.94, w = (img.naturalWidth || n) * k, h = (img.naturalHeight || n) * k;
  ctx.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
  return markOrder(ctx.getImageData(0, 0, n, n).data, n);
}

/** Asked once, and the context it takes is given back: the stage's is the only one that stays. */
let webgl: boolean | undefined;
const hasWebGL = () => {
  if (webgl !== undefined) return webgl;
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return (webgl = !!gl);
};

const stored = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };

/** Only ever rendered in the browser (BoardGate loads it without SSR), so the kits are read on the first render. */
export default function BrandBoard() {
  const ref = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null);
  const [choices, setChoices] = useState<KitChoice[]>(() => kitChoices(stored())), [kitId, setKitId] = useState(() => activeKitId(stored()));
  const [take, setTake] = useState(1), [typed, setTyped] = useState(""), [about, setAbout] = useState("");
  const [mark, setMark] = useState<{ src: string; order: number } | null>(null);
  const [measured, setMeasured] = useState<Measured>([]), [state, setState] = useState<"loading" | "live" | "still">("loading");
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const choice = choices.find((c) => c.id === kitId) ?? choices[0], kit = choice.kit;
  const words = useMemo(() => ({ sentence: typed.trim() || SAMPLE_LINE, sample: !typed.trim() }), [typed]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === STUDIO_STORE_KEY) setChoices(kitChoices(e.newValue)); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  // The typed vibe settles before a new material is built from it.
  const [vibeText, setVibeText] = useState("");
  useEffect(() => { const t = setTimeout(() => setVibeText(about.trim()), 500); return () => clearTimeout(t); }, [about]);
  useEffect(() => {
    let gone = false;
    measureMark(kit.logo.src).then((order) => !gone && setMark({ src: kit.logo.src, order }), () => !gone && setMark({ src: kit.logo.src, order: 0 }));
    return () => { gone = true; };
  }, [kit]);
  const order = mark?.src === kit.logo.src ? mark.order : null;
  const made = useMemo(() => {
    if (order === null) return null;
    const vibe = readVibe(kit, { typed: vibeText, markOrder: order });
    return { vibe, recipe: makeRecipe(kit, vibe, take, vibeText) };
  }, [kit, vibeText, order, take]);
  const plan = useMemo(() => planBoard(kit, words, { round: made?.recipe.round, seed: hashText(kit.name + vibeText) + (take - 1) * 7 }), [kit, words, made, take, vibeText]);

  // One WebGL context per take; typing the sentence keeps it.
  const [stage, setStage] = useState<Stage | null | undefined>(undefined), repaint = useRef(() => {});
  useEffect(() => {
    if (!made) return;
    let mine: Stage | null = null, gone = false;
    const lost = () => { if (!gone) { setStage(null); setState("still"); } };
    (async () => {
      if (hasWebGL()) mine = (await import("./stage")).createStage(materialColors(kit), made.recipe, hashText(kit.name + vibeText) + take);
      if (gone) return mine?.dispose();
      mine?.canvas.addEventListener("webglcontextlost", lost);
      setStage(mine);
    })().catch(lost);
    return () => { gone = true; scene.current = null; setStage(undefined); mine?.dispose(); };
  }, [kit, made, take, vibeText]);

  useEffect(() => {
    if (stage === undefined) return;
    let gone = false;
    loadScene(kit, plan).then((loaded) => {
      if (gone) return;
      const s: Scene = { ...loaded, plan, stage }, check = document.createElement("canvas"), found: Measured = [];
      check.width = BOARD_W / 2; check.height = BOARD_H / 2;
      drawBoard(check, s, { scale: 0.5, phase: 0, measured: found });
      scene.current = s;
      setMeasured(found);
      setState(stage ? "live" : "still");
      repaint.current();
    }).catch((e: Error) => { if (!gone) setError(`The board could not be drawn: ${e.message}`); });
    return () => { gone = true; };
  }, [stage, kit, plan]);

  useEffect(() => {
    const canvas = ref.current!;
    if (stage === undefined) return;
    let frame = 0, start = 0, gone = false, tl: { seek: (ms: number) => unknown; duration: number } | null = null;
    const ids: TileId[] = ["logo", "screen", "icon", "tagline", "deck", "posters"], set = (p: Pose) => Object.fromEntries(ids.map((id) => [id, { ...p }])) as Record<TileId, Pose>;
    const poses: Poses = { tiles: set({ alpha: 0, dy: 26 }), words: set({ alpha: 0, dy: 16 }) };
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const paint = (now: number) => {
      if (!tl || !scene.current) return;
      start ||= now;
      const quiet = !stage || motion.matches, ms = now - start;
      tl.seek(quiet ? tl.duration : Math.min(ms, tl.duration));
      const w = Math.min(1920, Math.round(canvas.clientWidth * devicePixelRatio));
      if (canvas.width !== w) { canvas.width = w; canvas.height = Math.round((w * BOARD_H) / BOARD_W); }
      drawBoard(canvas, scene.current, { scale: w / BOARD_W, phase: quiet ? 0 : (ms / 1000 / LOOP_SECONDS) % 1, poses });
      if (!quiet) frame = requestAnimationFrame(paint);
    };
    const again = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
    import("animejs").then(({ createTimeline }) => {
      if (gone) return;
      const t = createTimeline({ autoplay: false, defaults: { ease: "outExpo" } });
      ids.forEach((id, i) => {
        t.add(poses.tiles[id], { alpha: 1, dy: 0, duration: 1100 }, i * 90);
        t.add(poses.words[id], { alpha: 1, dy: 0, duration: 900 }, 420 + i * 90);
      });
      tl = t;
      again();
    });
    repaint.current = again;
    const size = new ResizeObserver(again);
    size.observe(canvas);
    motion.addEventListener("change", again);
    return () => { gone = true; cancelAnimationFrame(frame); size.disconnect(); motion.removeEventListener("change", again); repaint.current = () => {}; };
  }, [stage]);

  const look = made?.recipe.name ?? "material", name = `${slug(kit.name)}-${slug(look)}-${take}`;
  const save = (what: string, make: (s: Scene) => Promise<{ blob: Blob; file: string }>) => async () => {
    if (!scene.current || busy) return;
    setBusy(what); setError(null);
    try {
      const { blob, file } = await make(scene.current);
      saveBlob(blob, file);
    } catch (e) {
      setError(`That export did not work: ${(e as Error).message}`);
    } finally { setBusy(null); }
  };
  const loop = async (s: Scene) => {
    const { canMakeVideo, encode } = await import("../video");
    if (!canMakeVideo()) throw new Error("this browser cannot make videos. Try a recent Chrome, Edge or Safari.");
    const c = Object.assign(document.createElement("canvas"), { width: 1920, height: 1080 });
    const v = await encode(c, LOOP_SECONDS, (t) => drawBoard(c, s, { scale: 1920 / BOARD_W, phase: t / LOOP_SECONDS }), (p) => setBusy(`Loop ${Math.round(p * 100)}%`));
    return { blob: v.blob, file: `${name}-loop.${v.ext}` };
  };

  const need = kit.rules.minTextContrast, low = measured.length ? Math.min(...measured.map((m) => m.ratio)) : null;
  return (
    <div className="space-y-4">
      <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[13rem_1fr_1fr_auto]">
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm leading-none font-medium">Brand kit</p>
          <KitSwitcher className="h-11 w-full text-sm" activeId={choice.id} onPick={(id) => { setKitId(id); setTake(1); }}
            items={choices.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))}
            footer={<Link href="/studio" className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:text-foreground">Edit kits in Studio</Link>} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="board-line">Your sentence</Label>
          <Input id="board-line" value={typed} maxLength={80} placeholder={words.sentence} onChange={(e) => setTyped(e.target.value)} className="h-11" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="board-vibe">Vibe, in your own words</Label>
          <Input id="board-vibe" value={about} maxLength={120} placeholder="calm and natural, like paper" onChange={(e) => { setAbout(e.target.value); setTake(1); }} className="h-11" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" className="size-11" aria-label="Previous take" disabled={take === 1} onClick={() => setTake((t) => t - 1)}><LuArrowLeft aria-hidden /></Button>
          <Button variant="outline" className="h-11 flex-1" onClick={() => setTake((t) => t + 1)}><LuSparkles aria-hidden /> New take</Button>
        </div>
      </div>

      <canvas ref={ref} role="img" aria-label={`Brand board for ${kit.name} in ${look.toLowerCase()}: logo, product screen, app icon, the line “${words.sentence}”, deck cover and three posters.`} className="block w-full rounded-xl" style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}`, background: plan.background }} />

      {/* While a file is made the buttons stay focusable, so a keyboard user keeps their place; save() ignores a second press. */}
      <div className="flex flex-wrap items-center gap-2 [&_button[aria-disabled=true]]:opacity-50">
        <Button className="h-11" disabled={state === "loading"} aria-disabled={!!busy} onClick={save("Board", async (s) => ({ blob: await boardPng(s), file: `${name}-board.png` }))}><LuDownload aria-hidden /> Board PNG</Button>
        <Button variant="outline" className="h-11" disabled={state !== "live"} aria-disabled={!!busy} onClick={save("Loop 0%", loop)}><LuFilm aria-hidden /> {busy?.startsWith("Loop") ? busy : "Loop video"}</Button>
        <span className="text-sm text-muted-foreground max-sm:w-full sm:ml-3">One tile as PNG</span>
        {plan.tiles.map((t) => (
          <Button key={t.id} aria-label={`${t.name} PNG`} variant="outline" className="h-11" disabled={state === "loading"} aria-disabled={!!busy} onClick={save(t.name, async (s) => ({ blob: await tilePng(s, t.id), file: `${name}-${t.id}.png` }))}>{t.name}</Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {busy && !busy.startsWith("Loop") && <>Saving {busy.toLowerCase()}… </>}
        {made && <>Take {take}: {look.toLowerCase()}. {vibeText ? "Your words and the kit" : "The kit"} read as {vibeWords(made.vibe)}. </>}
        {low !== null && <>Lowest text contrast on this board: {low.toFixed(1)}:1, your kit asks for {need}:1. </>}
        {words.sample && <>The sentence is sample text until you type your own. </>}
        {state === "still" && <>This browser has no WebGL, so the board is a still drawn without the materials.</>}
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
