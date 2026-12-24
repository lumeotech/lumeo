"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuFileText, LuImage, LuLink, LuLoaderCircle, LuScissors, LuUpload } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo } from "@/lib/game/link";
import type { FontKey } from "@/lib/kit";
import { BRIDGE_MM, BRIDGE_NAME, BRIDGES, cleanStencilWord, cutSvg, readStencilLink, SIZES_CM, sprayColor, stencilLink, tiledPdf, tilePlan, WALL_NAME, WALLS, WORD_MAX, type BridgeWidth, type SizeCm, type StencilWall } from "@/lib/stencil";
import { cn } from "@/lib/utils";
import { slug } from "../export";
import { deliver } from "../ar/capture";
import { Pills } from "../live/Live";
import { logoPixels, openLogo } from "../play/piece";
import { buildStencil, cutMask, paintPlan, paintSpray, type Built, type Cut } from "./draw";

type StencilKit = { name: string; logo: string; colors: string[]; display: FontKey; text: FontKey };
const fromChoice = (c: KitChoice): StencilKit => ({ name: c.kit.name, logo: c.kit.logo.src, colors: c.kit.colors.map((x) => x.value), display: c.kit.type.display, text: c.kit.type.text });
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const WORD_KEY = "lumeo.stencil.word.v1";

/** /stencil: the maker. A link opens it on the kit it carries: a ready-made kit by id, or an own kit packed after the #. */
export default function Stencil() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<StencilKit | null>(null);
  const [broken, setBroken] = useState(false);
  const [upload, setUpload] = useState<{ src: string; name: string } | null>(null);
  const [word, setWord] = useState("");
  const [size, setSize] = useState<SizeCm>(20);
  const [bridge, setBridge] = useState<BridgeWidth>("normal");
  const [wall, setWall] = useState<StencilWall>("concrete");
  const [view, setView] = useState<"wall" | "plan">("wall");
  const [cut, setCut] = useState<{ key: string; cut: Cut | null } | null>(null);
  const [packed, setPacked] = useState<{ key: string; bytes: Uint8Array } | null>(null);
  const [copied, setCopied] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const want = readStencilLink(location.search, location.hash), raw = store(), list = kitChoices(raw);
    setSize(want.size); setBridge(want.bridge); setWall(want.wall); setKits(list);
    let kept = "";
    try { kept = cleanStencilWord(localStorage.getItem(WORD_KEY)); } catch { /* none kept */ }
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) { setBroken(true); return; }
      void openLogo(s.logo).then((src) => {
        setLinked({ name: s.game.name, logo: (src.pic as HTMLCanvasElement).toDataURL(), colors: s.game.colors, display: s.game.display, text: s.game.body });
        setWord(cleanStencilWord(s.game.title === s.game.name ? "" : s.game.title));
      });
      return;
    }
    const pick = list.find((k) => k.id === want.kit) ?? list.find((k) => k.id === activeKitId(raw)) ?? list[0];
    setId(pick.id);
    setWord(want.word ?? kept);
  }, []);

  const choice = kits.find((k) => k.id === id) ?? null;
  const kit = linked ?? (choice ? fromChoice(choice) : null);
  const logoSrc = upload?.src ?? kit?.logo ?? "";
  const name = upload ? upload.name : kit?.name ?? "";
  const cutKey = `${logoSrc.length}:${logoSrc.slice(-64)}|${word}|${kit?.display}`;

  // The shape to cut, again when the logo, the word or the face change; typing settles first.
  useEffect(() => {
    if (!kit || !logoSrc) return;
    let gone = false;
    const t = setTimeout(() => {
      openLogo(logoSrc).catch(() => null).then((src) => cutMask(src, word, kit.display)).then((c) => { if (!gone) setCut({ key: cutKey, cut: c }); }, () => { if (!gone) setCut({ key: cutKey, cut: null }); });
    }, 200);
    return () => { gone = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutKey]);
  const ready = cut?.key === cutKey ? cut : null;
  const built = useMemo(() => (ready?.cut ? buildStencil(ready.cut, size, bridge) : null), [ready, size, bridge]);

  // An own kit or an uploaded logo travels inside the link, as /play's games do; a ready-made kit by its id.
  const own = !!linked || !!upload || !!choice?.own;
  useEffect(() => {
    if (!own || !logoSrc) return;
    let gone = false;
    openLogo(logoSrc).then((src) => { if (!gone) setPacked({ key: logoSrc, bytes: fitLogo((side) => logoPixels(src, side)).bytes }); }, () => {});
    return () => { gone = true; };
  }, [own, logoSrc]);
  let link = "";
  if (kit && typeof location !== "undefined") {
    const look = { size, bridge, wall };
    if (!own && choice) link = stencilLink(location.origin, look, { id: choice.id, word });
    else if (packed?.key === logoSrc) {
      const game = cleanGame({ name, title: word || name, message: "", url: "", colors: kit.colors, display: kit.display, body: kit.text, scene: null });
      if (game) link = stencilLink(location.origin, look, { packed: encodeGame(game, packed.bytes) });
    }
  }

  const changeWord = (v: string) => {
    setWord(v); setCopied(false);
    try { localStorage.setItem(WORD_KEY, v); } catch { /* kept until the page closes */ }
  };
  function pickFile(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) { toast.error("Use a PNG, JPG, WebP or SVG file."); return; }
    if (f.size > 8 * 1024 * 1024) { toast.error("That file is over 8 MB. Use a smaller logo file."); return; }
    const r = new FileReader();
    r.onload = () => { setUpload({ src: String(r.result), name: f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Logo" }); setCopied(false); };
    r.readAsDataURL(f);
  }

  const base = `${slug(name || "logo")}-stencil-${size}cm`, title = name || "Logo";
  async function save(kind: "svg" | "pdf" | "png") {
    if (!built) return;
    try {
      if (kind === "svg") await deliver(new Blob([cutSvg(built.loops, built.sheet, title)], { type: "image/svg+xml" }), `${base}-cut.svg`);
      else if (kind === "pdf") await deliver(new Blob([tiledPdf(built.loops, built.sheet, title) as BlobPart], { type: "application/pdf" }), `${base}-print.pdf`);
      else {
        const c = document.createElement("canvas");
        c.width = 1920; c.height = 1080;
        paintSpray(c.getContext("2d")!, built, wall, sprayColor(kit?.colors ?? [], wall), 1920, 1080);
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
        c.width = 0;
        await deliver(blob, `${base}-${wall}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "It opens this stencil with the same size and bridges." }); }
    catch { toast.error("The browser did not allow copying. Copy the address from the address bar."); }
  }

  if (broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This stencil link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a stencil from your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/stencil">Make your own</a></Button>
      </main>
    );
  }

  const st = built?.stencil, pages = built ? tilePlan(built.sheet.w, built.sheet.h).pages.length : 0;
  const look = (fn: () => void) => { fn(); setCopied(false); };
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="relative">
        <Preview built={built} view={view} wall={wall} color={sprayColor(kit?.colors ?? [], wall)} waiting={!ready} name={name} className="h-[28rem] sm:h-[38rem] lg:h-[calc(100svh-4rem)]" />
        <div className="absolute top-4 left-4"><Pills label="View" value={view} options={[["wall", "On the wall"], ["plan", "Cut plan"]] as const} onChange={setView} /></div>
      </div>
      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />cut as a stencil</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Lumeo traces your logo, finds the pieces that would fall out when you cut it (the middle of an O, an A, a B) and adds bridges to hold them. Get a file for a cutting machine, a print to cut by hand, and a picture of it sprayed on a wall.</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Logo</p>
          {linked ? <p className="flex h-11 items-center rounded-md border border-white/10 px-3 text-sm">{linked.name}</p>
            : <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => look(() => { setId(v); setUpload(null); })} align="end" className="h-11 w-full px-3 text-sm" />}
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
          <div className="flex gap-2">
            <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={() => file.current?.click()}><LuUpload aria-hidden />{upload ? "Upload another" : "Upload a logo"}</Button>
            {upload && <Button variant="ghost" className="h-11 rounded-full" onClick={() => look(() => setUpload(null))}>Use the kit&apos;s</Button>}
          </div>
          {upload && <p className="text-[13px] text-muted-foreground">Using {upload.name}. It stays in this browser.</p>}
        </div>
        <div className="space-y-2"><Label htmlFor="stencil-word">Word under it (optional)</Label><Input id="stencil-word" className="h-11" maxLength={WORD_MAX} value={word} placeholder="A short word" onChange={(e) => changeWord(e.target.value)} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Width</p><Pills label="Width" value={size} options={SIZES_CM.map((s) => [s, `${s} cm`] as const)} onChange={(v) => look(() => setSize(v))} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Bridges</p><Pills label="Bridges" value={bridge} options={BRIDGES.map((b) => [b, `${BRIDGE_NAME[b]} ${BRIDGE_MM[b]} mm`] as const)} onChange={(v) => look(() => setBridge(v))} /></div>
        <div className="space-y-2"><p className="text-sm font-medium">Wall</p><Pills label="Wall" value={wall} options={WALLS.map((w) => [w, WALL_NAME[w]] as const)} onChange={(v) => look(() => setWall(v))} /></div>

        <div className="rounded-2xl bg-white/[0.04] p-4 text-[14px] leading-relaxed" aria-live="polite">
          {!ready ? <p className="flex items-center gap-2 text-muted-foreground"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Tracing the logo</p>
            : !st ? <p>This logo has no shape to cut. Try another logo file, or type a word.</p>
              : st.bridges.length ? <p><span className="font-semibold text-orange-300">{st.bridges.length} {st.bridges.length === 1 ? "bridge" : "bridges"}</span> added to hold {st.islands} {st.islands === 1 ? "piece" : "pieces"} that would fall out. They show in orange on the cut plan.</p>
                : <p>Nothing falls out of this one, so it needs no bridges.</p>}
          {built && <p className="mt-1 text-muted-foreground">Sheet {(built.sheet.w / 10).toFixed(1)} x {(built.sheet.h / 10).toFixed(1)} cm, {pages === 1 ? "one A4 page" : `${pages} A4 pages`} to print.</p>}
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium">Save it</p>
          <Button className="h-12 w-full rounded-full text-base" disabled={!built} onClick={() => void save("svg")}><LuScissors aria-hidden />Cut file (SVG, mm)</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 rounded-full" disabled={!built} onClick={() => void save("pdf")}><LuFileText aria-hidden />Print (PDF)</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!built} onClick={() => void save("png")}><LuImage aria-hidden />Wall picture</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The cut file is one closed line per cut, at real size, for a Cricut, a Silhouette or a laser. The print fills the cuts in black on A4, with crop marks and a strip of overlap between pages, to cut with a knife.</p>
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the stencil's link"}</Button>
          {own && link && <p className="text-[13px] leading-relaxed text-muted-foreground">The logo is inside the link, as a small copy. Nothing is uploaded.</p>}
        </div>
      </div>
    </main>
  );
}

/** The stencil on screen, sprayed on the wall or as its cut plan, painted for the box it sits in. */
function Preview({ built, view, wall, color, waiting, name, className }: { built: Built | null; view: "wall" | "plan"; wall: StencilWall; color: string; waiting: boolean; name: string; className?: string }) {
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const h = host.current;
    if (!h) return;
    const dpr = Math.min(2, devicePixelRatio || 1), read = () => setSize({ w: Math.max(2, Math.round(h.clientWidth * dpr)), h: Math.max(2, Math.round(h.clientHeight * dpr)) });
    read();
    let t = 0;
    const ro = new ResizeObserver(() => { clearTimeout(t); t = window.setTimeout(read, 120); });
    ro.observe(h);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, []);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !size || !built) return;
    c.width = size.w; c.height = size.h;
    const ctx = c.getContext("2d")!;
    if (view === "wall") paintSpray(ctx, built, wall, color, size.w, size.h); else paintPlan(ctx, built, size.w, size.h);
  }, [built, view, wall, color, size]);
  const label = !built ? "Stencil" : view === "wall" ? `${name} stencil sprayed on a ${WALL_NAME[wall].toLowerCase()} wall.` : `Cut plan for the ${name} stencil: cuts in black, ${built.stencil.bridges.length} added bridges in orange.`;
  return (
    <div ref={host} className={cn("relative overflow-hidden bg-[#0d0d10]", className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" role="img" aria-label={label} />
      {waiting && (
        <div className="absolute inset-0 grid place-content-center p-6 text-white" role="status">
          <p className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Tracing the logo</p>
        </div>
      )}
      {!built && !waiting && <div className="absolute inset-0 grid place-content-center p-6 text-center text-white"><p className="max-w-sm">No shape to cut yet. Try another logo file, or type a word.</p></div>}
    </div>
  );
}
