"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuPrinter } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { contrast } from "@/lib/color";
import { between, BLEED, CARD, cleanDesign, cleanName, crisp, flick, hang, inksOf, lanyardLink, lanyardPdf, LAYOUT_NAME, LAYOUTS, loop, MARK_MAX, NAME_MAX, poseOf, readLanyardLink, ROLE_MAX, spin, STEP, step, still, toss, type Design, type Hand, type Pose, type Rig, type V3 } from "@/lib/lanyard";
import { withScriptFallback } from "@/lib/scripts";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo } from "../kit-logo";
import { loadScriptFonts } from "../script-fonts";
import { printLogo } from "../print-logo";
import { foilOf, front, rear, webbing, type Print } from "./art";
import type { Cam, Skin, Stage } from "./stage";

/** Badges side by side, the strap over them, the sharpness of their print on screen and in files, and a video's length. */
const MOST = 5, SPACE = 3.95, LEN = 8, SCREEN = 320, FILE = 480, SECONDS = 6, FOV = 24;
const START: Design = { layout: "poster", role: "Day one crew", mark: "07", foil: true };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
type Person = { name: string; role: string; mark: string };
/** One person a line; a role and a number of their own may follow after commas. */
const peopleOf = (text: string, d: Design): Person[] => { const all = text.split("\n").map((l) => l.split(/[,，]/)).filter((p) => cleanName(p[0])).slice(0, MOST).map(([n, r, m]) => ({ name: cleanName(n), role: r?.trim() ? cleanDesign({ role: r }).role : d.role, mark: m?.trim() ? cleanDesign({ mark: m }).mark : d.mark })); return all.length ? all : [{ name: "Your name", role: d.role, mark: d.mark }]; };
const hooksOf = (n: number, len = LEN): V3[] => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * SPACE, len + 3.45, 0]);
/** Far enough back that every badge, its clip and some strap are in the picture. */
function camOf(n: number, aspect: number): Cam { const tan = Math.tan((FOV * Math.PI) / 360), d = Math.max(8.6 / (2 * tan), (n * SPACE + 1.2) / (2 * tan * aspect)); return { eye: [0, 0.45, d], at: [0, 0.45, 0], fov: FOV }; }
/** For a picture of this very moment: every badge whole, with its clip and some strap. */
function boundsCam(poses: Pose[], aspect: number): Cam {
  const spots = poses.flatMap((p) => [...[-1, 1].flatMap((x) => [-1, 1].map((y): V3 => [(x * CARD.w) / 2, (y * CARD.h) / 2, 0])), [0, CARD.h / 2 + 2.7, 0] as V3].map((v) => { const r = spin(p.q, v); return [p.c[0] + r[0], p.c[1] + r[1], p.c[2] + r[2]]; }));
  const lo = [0, 1].map((k) => Math.min(...spots.map((v) => v[k]))), hi = [0, 1].map((k) => Math.max(...spots.map((v) => v[k]))), front = Math.max(...spots.map((v) => v[2]));
  const x = (lo[0] + hi[0]) / 2, y = (lo[1] + hi[1]) / 2, tall = Math.max(hi[1] - lo[1], (hi[0] - lo[0]) / aspect) * 1.12, d = tall / 2 / Math.tan((FOV * Math.PI) / 360) + Math.max(0, front);
  return { eye: [x, y, d], at: [x, y, 0], fov: FOV };
}
/** On the page the button lies over the foot of the stage, so the badge hangs clear of it. `foot`: that part of the height. */
function pageCam(n: number, aspect: number, foot: number): Cam { const tan = Math.tan((FOV * Math.PI) / 360), tall = Math.max(7.95 / (1 - foot), (n * SPACE + 1.2) / aspect), y = tall * (0.5 - foot) - 3.35; return { eye: [0, y, tall / 2 / tan], at: [0, y, 0], fov: FOV }; }
/** Accents go, so that Zoë's file is called zoe. */
const plain = (v: string) => slug(v.normalize("NFD").replace(/\p{M}/gu, ""));
const blobOf = (c: HTMLCanvasElement, type = "image/png", q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), type, q));

/** /lanyard: one badge design from a logo; whoever opens its link puts their own name on it, throws it around and saves it. */
export default function Lanyard() {
  const of = useKitLogo(() => readLanyardLink(location.search, location.hash)), { logo } = of;
  const [design, setDesign] = useState<Design>(START);
  const [asked, setAsked] = useState<ReturnType<typeof readLanyardLink> | null>(null), made = !!asked?.made;
  const [text, setText] = useState("");
  const [typeset, setTypeset] = useState<{ people: Person[]; face: string } | null>(null);
  const [mark, setMark] = useState<{ of: unknown; pic: HTMLCanvasElement | null } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [busy, setBusy] = useState<{ kind: string; at: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLElement>(null), field = useRef<HTMLInputElement>(null), host = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef({ stage: null as Stage | null, rigs: [] as Rig[], was: [] as Pose[], hands: [] as (Hand | null)[], trail: [] as { t: number; to: V3 }[], age: 0, w: 1, h: 1, raf: 0, last: 0, late: 0, ready: false });

  useEffect(() => { const l = readLanyardLink(location.search, location.hash); if (l.made) setDesign(l.design); setAsked(l); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  useEffect(() => {
    if (!logo) return;
    let gone = false;
    const src = logo.source.logo;
    void printLogo(typeof src === "string" || Math.max(src.w, src.h) > 300 ? src : crisp(src, 1100), 1400).catch(() => null).then((pic) => { if (!gone) setMark({ of: logo, pic }); });
    return () => { gone = true; };
  }, [logo]);

  const people = useMemo(() => peopleOf(text, design), [text, design]), words = people.flatMap((p) => [p.name, p.role, p.mark]).join(" ");
  // The letters have to be there before they are measured: Archivo, and a Noto face for scripts it does not draw.
  useEffect(() => {
    let gone = false;
    const own = root.current && getComputedStyle(root.current).getPropertyValue("--font-lanyard").trim(), stack = `${withScriptFallback(own || "sans-serif", words)}, "Arial Black", Arial, sans-serif`;
    void Promise.all([document.fonts.load(`900 40px ${stack}`, words || "A").catch(() => null), loadScriptFonts([words])]).then(() => { if (!gone) setTypeset({ people, face: stack }); });
    return () => { gone = true; };
  }, [people, words]);

  const pic = mark && mark.of === logo ? mark.pic : null, name = of.source?.name ?? "Logo";
  const inks = useMemo(() => (logo ? inksOf(logo.colors, logo.mark?.colors ?? []) : null), [logo]);
  /** The wall: a brand color the card stands off from, or a quiet one. */
  const wall = useMemo(() => (inks ? [...(logo?.colors ?? []), inks.accent, "#D9DDE3", "#2B2F38"].find((c) => contrast(c, inks.ground) >= 1.7 && contrast(c, inks.panel) >= 1.25) ?? "#8E96A3" : "#2B2F38"), [inks, logo]);
  const prints = useMemo<Print[] | null>(() => (pic && inks && typeset ? typeset.people.map((p) => ({ design: { ...design, role: p.role, mark: p.mark }, name: p.name, brand: name, logo: pic, inks, face: typeset.face })) : null), [pic, inks, typeset, design, name]);
  const skinOf = (p: Print, inch: number, tile: HTMLCanvasElement): Skin => ({ front: front(p, inch), rear: rear(p, inch), foil: [foilOf(p, "front"), foilOf(p, "rear")], tile, edge: p.inks.panel, metal: p.inks.accent });

  /** Hangs the badges afresh when there are more or fewer of them, or when the stage got so tall that the straps would end in the picture. */
  function hangUp(n: number) {
    const r = run.current, c = pageCam(n, r.w / r.h, 100 / r.h), len = Math.max(LEN, Math.ceil(c.eye[1] + c.eye[2] * Math.tan((FOV * Math.PI) / 360)));
    if (r.rigs.length === n && r.rigs[0].len === len) return;
    r.rigs = hooksOf(n, len).map((h) => hang(len, h)); r.was = []; r.hands = [];
  }
  const cam = (r = run.current) => pageCam(r.rigs.length || 1, r.w / r.h, 100 / r.h);
  function draw(k = 1) {
    const r = run.current;
    if (!r.stage || !r.ready) return;
    const now = r.rigs.map(poseOf), poses = r.was.length === now.length ? now.map((p, i) => between(r.was[i], p, k)) : now;
    r.stage.draw(() => ({ badges: poses.map((pose, slot) => ({ slot, pose })), cam: cam(r) }), r.raf ? 1 : 4);
  }
  /** Runs while something swings, then stops. */
  function go() {
    const r = run.current;
    if (r.raf) return;
    r.last = performance.now(); r.late = 0;
    const tick = () => {
      const now = performance.now(); r.late = Math.min(4 * STEP, r.late + (now - r.last) / 1000); r.last = now;
      for (; r.late >= STEP; r.late -= STEP) { r.was = r.rigs.map(poseOf); r.age = r.hands.some(Boolean) ? 0 : r.age + STEP; step(r.rigs, r.hands, 1 + r.age / 4); }
      const on = r.hands.some(Boolean) || r.rigs.some((s) => !still(s));
      if (!on) { r.raf = 0; return draw(); }
      draw(r.late / STEP); r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  }
  /** The speed that carries a badge about to the side of the stage, whatever its width. */
  function reach() { const r = run.current, c = cam(), wide = c.eye[2] * Math.tan((FOV * Math.PI) / 360) * (r.w / r.h) - ((r.rigs.length - 1) / 2) * SPACE; return Math.max(12, Math.min(62, wide * 4.6)); }
  const swing = () => { const r = run.current, push = reach(); r.age = 0; r.rigs.forEach((s, i) => { const way = i % 2 ? -1 : 1; if (calm()) flick(s, [9 * way, 0, 3]); else flick(s, [push * way, 0, push * 0.5], 17 * way); }); go(); };

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { r.stage = openStage(canvas.current); } catch { return setStaged("no3d"); }
      const fit = () => { if (!h.clientWidth || !h.clientHeight) return; const k = Math.min(2, devicePixelRatio || 1); r.w = h.clientWidth; r.h = h.clientHeight; r.stage?.size(Math.round(r.w * k), Math.round(r.h * k)); if (r.rigs.length) hangUp(r.rigs.length); draw(); };
      watch = new ResizeObserver(fit); watch.observe(h); fit(); setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; cancelAnimationFrame(r.raf); r.raf = 0; watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const r = run.current;
    if (staged !== "yes" || !prints || !r.stage) return;
    const { tile } = webbing(prints[0]), first = !r.ready;
    prints.forEach((p, i) => r.stage!.skin(i, skinOf(p, SCREEN, tile)));
    r.stage.wall(wall);
    hangUp(prints.length);
    r.ready = true; draw();
    if (first && !calm()) swing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, prints, wall]);

  /** Where a finger on the stage is, a little in front of the badges. */
  const world = (e: React.PointerEvent): V3 => { const r = run.current, b = host.current!.getBoundingClientRect(), c = cam(), k = (2 * (c.eye[2] - 0.8) * Math.tan((FOV * Math.PI) / 360)) / b.height; return [c.eye[0] + (e.clientX - b.left - r.w / 2) * k, c.eye[1] - (e.clientY - b.top - r.h / 2) * k, 0.8]; };
  function grab(e: React.PointerEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    const r = run.current, to = world(e), i = r.rigs.findIndex((s) => { const a = local(s, to); return Math.abs(a[0]) < CARD.w / 2 + 0.2 && Math.abs(a[1]) < CARD.h / 2 + 0.6; });
    if (i < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault();
    const at = local(r.rigs[i], to); r.hands = r.rigs.map((_, k) => (k === i ? { at: [at[0], at[1], 0], to } : null)); r.trail = []; trail(to); go();
  }
  // A finger that holds the badge moves the badge; anywhere else on the stage it scrolls the page.
  useEffect(() => { const h = host.current; if (!h) return; const hold = (e: TouchEvent) => { if (run.current.hands.some(Boolean)) e.preventDefault(); }; h.addEventListener("touchstart", hold, { passive: false }); h.addEventListener("touchmove", hold, { passive: false }); return () => { h.removeEventListener("touchstart", hold); h.removeEventListener("touchmove", hold); }; }, []);
  const drag = (e: React.PointerEvent) => { const h = run.current.hands.find(Boolean); if (h) { h.to = world(e); trail(h.to); } };
  /** Where the finger was during the last tenth of a second: how fast it lets go. */
  function trail(to: V3) { const r = run.current, t = performance.now(); r.trail = [...r.trail.filter((p) => t - p.t < 100), { t, to }]; }
  function letGo() {
    const r = run.current, i = r.hands.findIndex(Boolean);
    const a = r.trail[0], b = r.trail.at(-1);
    // A finger that stopped before it let go did not throw.
    if (i >= 0 && a && b && b.t > a.t && performance.now() - b.t < 100 && !calm()) { const dt = Math.max(0.016, (b.t - a.t) / 1000); toss(r.rigs[i], [(b.to[0] - a.to[0]) / dt, (b.to[1] - a.to[1]) / dt], reach() * 1.5); }
    r.hands = [];
  }

  const locked = busy !== null, ready = staged === "yes" && !!prints, file = `${plain(name)}-badge${people.length > 1 ? "s" : `-${plain(people[0].name)}`}`, shared = of.share("", false), link = shared && typeof location !== "undefined" ? lanyardLink(location.origin, design, shared) : "";
  async function save(kind: "video" | "png" | "pdf") {
    if (!prints || locked) return;
    if (made && !cleanName(text)) { toast("Add your name first."); return field.current?.focus(); }
    setBusy({ kind, at: 0 });
    // The button's own state is painted before the browser is kept busy.
    await new Promise((ok) => setTimeout(ok, 30));
    let own: Stage | null = null; const out = document.createElement("canvas");
    try {
      if (kind === "pdf") {
        const pages = [];
        for (const p of prints) for (const side of [front, rear]) { const c = side(p, FILE, BLEED); pages.push({ jpeg: new Uint8Array(await (await blobOf(c, "image/jpeg", 0.95)).arrayBuffer()), w: c.width, h: c.height }); }
        await deliver(new Blob([lanyardPdf(pages)], { type: "application/pdf" }), `${file}.pdf`);
      } else {
        const { openStage } = await import("./stage"), n = prints.length, { tile } = webbing(prints[0]);
        own = openStage(out, { dark: kind === "png" ? 4096 : 2048 });
        const s = own;
        prints.forEach((p, i) => s.skin(i, skinOf(p, n > 2 ? SCREEN : FILE, tile)));
        if (kind === "png") {
          const w = Math.min(3600, 1600 + (n - 1) * 640), h = 2000; s.wall(null); s.size(w, h);
          const poses = run.current.rigs.map(poseOf), c = boundsCam(poses, w / h);
          s.draw(() => ({ badges: poses.map((pose, slot) => ({ slot, pose })), cam: c }), 24);
          await deliver(await blobOf(out), `${file}.png`);
        } else {
          const { canMakeVideo, encode } = await import("../video");
          if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
          const frames = SECONDS * 30, all = loop(hooksOf(n), LEN, frames), c = camOf(n, 16 / 9), N = 8;
          s.wall(wall); s.size(1920, 1080);
          const v = await encode(out, SECONDS, (t) => { const f = Math.round(t * 30) % frames, a = all[f], b = all[(f + 1) % frames]; s.draw((k) => ({ badges: a.map((p, slot) => ({ slot, pose: between(p, b[slot], (k / N) * 0.5) })), cam: c }), N); }, (at) => setBusy({ kind, at }), null, 30, 16_000_000);
          await deliver(v.blob, `${file}.${v.ext}`);
        }
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); out.width = out.height = 1; setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "Whoever opens it adds their own name." }); }
    catch { toast.error("The browser did not allow copying."); }
  }
  const set = (d: Partial<Design>) => setDesign((o) => ({ ...o, ...d }));

  // A link that lost its logo on the way must not show somebody else's instead.
  const lost = made && !asked?.packed && of.kits.length > 0 && !of.kits.some((k) => k.id === asked?.kit);
  if (of.broken || lost) return (
    <main className="mx-auto max-w-xl px-6 py-32">
      <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
      <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a badge of your own.</p>
      <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/lanyard">Make a badge</a></Button>
    </main>
  );
  const empty = !!mark && mark.of === logo && !mark.pic;
  const naming = (
    <div className="space-y-2">
      <label htmlFor="lanyard-name" className="block text-sm font-medium">{made ? "Your name" : "Names"}</label>
      {made ? <Input ref={field} id="lanyard-name" value={text} maxLength={NAME_MAX} autoComplete="nickname" placeholder="Type your name" aria-describedby="lanyard-names-note" onChange={(e) => setText(e.target.value.replace(/[,，]/g, " "))} className="h-12 px-4 text-lg md:text-lg" />
        : <Textarea id="lanyard-name" value={text} rows={3} placeholder={"Rio\nAna, Design, 02"} aria-describedby="lanyard-names-note" onChange={(e) => setText(e.target.value)} className="px-4 py-3 text-base md:text-base" />}
      <p id="lanyard-names-note" className="text-[13px] leading-relaxed text-muted-foreground">{made ? "The link holds the design, not your name. It stays in this browser and only goes into the files you save." : "One a line, up to five, to see how it looks. A role and a number can follow after commas. The link holds the design only, never these names."}</p>
    </div>
  );
  return (
    <main ref={root} className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr]">
      <div className={cn("px-5 lg:col-start-2 lg:row-start-1 lg:px-7 lg:pt-8", made ? "space-y-5 pt-6 pb-6" : "order-1 pt-8")}>
        <div>
          <h1 className={cn(made ? "text-[2.1rem] lg:text-[2.6rem]" : "text-[2.6rem]", "font-heading leading-[0.95] font-extrabold tracking-[-0.035em] lg:leading-[0.95]")}>{made ? <>Your name <br className="max-lg:hidden" />goes here</> : <>One badge,<br />every name</>}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{made ? `The ${name} badge is ready. Add your name, then grab it and throw it.` : "Make the design once and send the link. Everyone adds their own name. Grab the badge and throw it."}</p>
        </div>
        {made && naming}
      </div>

      <section ref={host} aria-label="Preview" className={cn(made ? "h-[27rem]" : "h-[31rem]", "relative touch-pan-y overflow-hidden select-none sm:h-[40rem] lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]")} style={{ background: wall }}
        onPointerDown={grab} onPointerMove={drag} onPointerUp={letGo} onPointerCancel={letGo}>
        <canvas ref={canvas} className={cn("absolute inset-0 size-full cursor-grab active:cursor-grabbing", !ready && "invisible")} role="img" aria-label={`${people.length === 1 ? "A badge" : `${people.length} badges`} on a lanyard: ${name}, ${people.map((p) => p.name).join(", ")}`} />
        {(staged === "no3d" || empty || !ready) && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the badge (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : empty ? "This logo came out empty. Pick another kit, or upload a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Printing the badge" />}
          </p>
        )}
        {ready && <button type="button" disabled={locked} onClick={swing} className="absolute bottom-6 left-1/2 h-14 w-max -translate-x-1/2 rounded-full bg-neutral-950 px-8 font-heading text-lg font-extrabold tracking-[-0.02em] text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-white disabled:opacity-60 motion-safe:active:scale-95 sm:h-16 sm:text-xl">Give it a swing</button>}
      </section>

      <div className="order-2 space-y-6 px-5 pt-6 pb-8 lg:col-start-2 lg:row-start-2 lg:px-7">
        {!made && <LogoPicker of={of} />}
        {!made && <Pills label="Layout" value={design.layout} options={LAYOUTS.map((l) => [l, LAYOUT_NAME[l]] as const)} onChange={(layout) => set({ layout })} />}
        {!made && naming}
        {!made && (
          <div className="space-y-4">
            <div className="grid grid-cols-[1fr_6.5rem] gap-3">
              <div className="space-y-2"><label htmlFor="lanyard-role" className="block text-sm font-medium">Role</label><Input id="lanyard-role" value={design.role} maxLength={ROLE_MAX} onChange={(e) => set({ role: e.target.value })} className="h-11 px-4 text-base md:text-base" /></div>
              <div className="space-y-2"><label htmlFor="lanyard-mark" className="block text-sm font-medium">Number</label><Input id="lanyard-mark" value={design.mark} maxLength={MARK_MAX} onChange={(e) => set({ mark: e.target.value })} className="h-11 px-4 text-base md:text-base" /></div>
            </div>
            <label className="flex h-11 w-max cursor-pointer items-center gap-3 text-sm font-medium"><Checkbox checked={design.foil} onCheckedChange={(v) => set({ foil: v === true })} className="size-5" />Foil strip</label>
          </div>
        )}
        <div className="space-y-3 border-t border-white/10 pt-6">
          {!made && <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the team link"}</Button>}
          <Button variant={made ? "default" : "secondary"} className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{busy?.kind === "video" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{busy?.kind === "video" ? `${Math.round(busy.at * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("pdf")}><LuPrinter aria-hidden />Print PDF</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and loops. The picture catches the badge as it is when you press the button, on a see-through background. The PDF is 3.375 × 5.25 in, front and back, with bleed, cut marks and the slot. All of it is made in this browser.</p>
          {made && <p className="text-[13px] leading-relaxed text-muted-foreground">Anyone can make a badge like this, and Lumeo has not checked who made it. It does not show that a person works for {name}, or that {name} knows about it.</p>}
          {made && <a href="/lanyard" className="inline-flex h-11 items-center rounded-md text-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60">Make one for your own team</a>}
        </div>
      </div>
    </main>
  );
}
/** A spot in the world, seen from the card. */
function local(s: Rig, p: V3): V3 { return spin([-s.q[0], -s.q[1], -s.q[2], s.q[3]], [p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]]); }
