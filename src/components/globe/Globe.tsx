"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle, LuSmartphone } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { blend, hexToRgb, rgbToHex } from "@/lib/color";
import type { Img } from "@/lib/embroider";
import { CLIP, DT, PLATE, SHAKE, bold, globeLink, globeOf, handAt, motionOf, poseOf, readGlobeLink, type Globe as Water, type Kind, type Pose } from "@/lib/globe";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import type { Dress, Shot, Stage } from "./stage";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const mix = (a: string, b: string, t: number) => rgbToHex(blend(hexToRgb(b), hexToRgb(a), t));
/** How far apart two colors look: a wall may be as light as the logo when its hue is another one. */
const apart = (a: string, b: string) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const vivid = (c: string) => { const rgb = hexToRgb(c); return Math.max(...rgb) - Math.min(...rgb); };
/** What a slow phone keeps of the flakes and of the pixels' width, each time it is cut down. */
const CUT = 0.65;
const FALLS = [["gold", "Gold"], ["snow", "Snow"], ["logos", "Tiny logos"]] as const, HOW_MANY: Record<Kind, number> = { gold: 2600, snow: 3000, logos: 1600 };

/** The wall: the brand's strongest color that the logo itself hardly uses and gold still shows on, or one that the logo stands off from. */
function wallOf({ colors, mark }: KitLogo): string {
  const size = (mark?.colors ?? []).map((_, l) => mark!.label.reduce((n, v) => n + +(v === l), 0)), all = size.reduce((a, b) => a + b, 0), used = (mark?.colors ?? []).filter((_, l) => size[l] > all * 0.12);
  const free = colors.filter((c) => vivid(c) > 60 && apart(c, "#FFB52E") > 110 && used.every((u) => apart(c, u) > 130)).sort((a, b) => vivid(b) - vivid(a));
  return free[0] ?? ["#00A9A5", "#A98CFF", "#FF4F96", "#2F55FF", "#FFC21F"].find((c) => used.every((u) => apart(c, u) > 130)) ?? "#DDE1E6";
}
/** Letters for the plate, white on black: the stage cuts them into the metal. */
function plateOf(text: string, face: string) {
  if (!text.trim()) return null;
  const c = document.createElement("canvas"), g = c.getContext("2d")!, font = `800 132px ${face}`;
  g.font = font; c.width = Math.ceil(Math.max(420, g.measureText(text).width + 190)); c.height = 256;
  g.fillStyle = "#000"; g.fillRect(0, 0, c.width, 256); g.font = font; g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(text, c.width / 2, 174);
  return c;
}
/** The whole globe in view, whatever the shape of the picture. */
const viewOf = (aspect: number, lift = 0): Pick<Shot, "at" | "eye" | "look" | "fov" | "sun"> => { const far = Math.max(7.9, 7 / Math.min(1, aspect * 1.02)); return { at: [[0, 0, 0]], eye: [0.25, 0.55, far + lift * 6], look: [0, -0.2 - lift, 0], fov: 20, sun: [0.35, 0.25, 1.9, 1.5] }; };

/** /globe: a logo in a snow globe that is really shaken. */
export default function Globe() {
  const of = useKitLogo(() => readGlobeLink(location.search, location.hash)), { logo } = of, mark = useMemo(() => (logo?.mark && bold(logo.mark) ? logo.mark : null), [logo]);
  const [kind, setKind] = useState<Kind>("gold");
  const [base, setBase] = useState<string | null>(null);
  const [plate, setPlate] = useState<string | null>(null);
  // The logo's own pixels, so it keeps its real colors.
  const [print, setPrint] = useState<{ of: KitLogo; img: Img } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState<"none" | "ask" | "on">("none");
  const [said, setSaid] = useState("");
  /** The plate's letters are drawn once more when their font has come in. */
  const [lettered, setLettered] = useState(false);
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), head = useRef<HTMLHeadingElement>(null);
  /** What moves between frames: where the hand is, where the globe is, how fast it goes, and the last poses the water felt. */
  const run = useRef({ stage: null as Stage | null, water: null as Water | null, grab: null as { x: number; y: number; px: number; py: number } | null, x: 0, y: 0, vx: 0, vy: 0, yaw: 0, push: [0, 0], shook: -1, was: [handAt(0), handAt(0)] as Pose[], quiet: 0, rest: 0, same: 0, slow: 0, cut: 0, side: 0.8, raf: 0, last: 0, late: 0, stop: false });

  useEffect(() => {
    const l = readGlobeLink(location.search, location.hash);
    setKind(l.kind); setBase(l.base); setPlate(l.plate);
    if ("DeviceMotionEvent" in window && matchMedia("(pointer: coarse)").matches) setPhone("ask");
    void document.fonts.load(`800 132px ${getComputedStyle(head.current ?? document.body).fontFamily}`).then(() => setLettered(true), () => null);
    const again = () => location.reload();
    addEventListener("hashchange", again);
    return () => removeEventListener("hashchange", again);
  }, []);
  useEffect(() => {
    if (!logo?.mark) return;
    let gone = false;
    void logoImage(logo.source.logo).then((img) => { if (!gone && img) setPrint({ of: logo, img }); }, () => null);
    return () => { gone = true; };
  }, [logo]);
  const img = print?.of === logo ? print?.img ?? null : null;
  const wall = useMemo(() => (logo ? wallOf(logo) : "#22262E"), [logo]);
  const bases = useMemo(() => ["#141414", ...(logo?.colors ?? []).map((c) => c.toLowerCase()), "#f4f1ea"].filter((c, i, l) => l.slice(0, i).every((b) => apart(b, c) > 60) && apart(c, wall) > 60).slice(0, 5), [logo, wall]);
  const foot = (base && bases.includes(base) ? base : null) ?? bases.slice(1, -1).sort((a, b) => vivid(b) - vivid(a))[0] ?? bases[0], words = plate ?? (of.source?.name ?? "").slice(0, PLATE), cut = useDeferredValue(words);
  const dressOf = (globe: Water): Dress => ({ globe, mark: mark!, img: img!, base: foot, trim: vivid(foot) > 40 && hexToRgb(foot)[2] > hexToRgb(foot)[0] ? "#DDE3EE" : "#FFB52E", floor: "#FFF6E6", plate: plateOf(cut, getComputedStyle(head.current ?? document.body).fontFamily) });

  const pose = (): Pose => { const r = run.current, sway = calm() ? 0 : 1; if (r.shook >= 0) return handAt(r.shook); return poseOf([r.x * sway, r.y * sway, 0], -r.vx * 0.045 * sway, 0, r.yaw * sway); };
  const draw = () => { const r = run.current, h = host.current; if (r.stage && r.water && h) r.stage.draw({ ...viewOf(h.clientWidth / h.clientHeight, 0.17), pose: [r.shook >= 0 && calm() ? handAt(0) : pose()] }); };
  function step() {
    const r = run.current;
    if (r.shook >= 0) { r.shook += DT; if (r.shook > SHAKE) r.shook = -1; }
    // The globe follows the hand on a stiff spring, and goes home when it is let go.
    const tx = r.grab?.px ?? 0, ty = r.grab?.py ?? 0, hard = r.grab ? 320 : 150, slow = r.grab ? 24 : 15;
    r.vx += ((tx - r.x) * hard - r.vx * slow + r.push[0]) * DT; r.vy += ((ty - r.y) * hard - r.vy * slow + r.push[1]) * DT;
    r.x += r.vx * DT; r.y += r.vy * DT;
    // It knocks against the shelf and the edges of the picture instead of leaving it.
    if (Math.abs(r.x) > r.side) { r.x = Math.sign(r.x) * r.side; r.vx *= -0.25; }
    if (r.y < 0 || r.y > 0.4) { r.y = r.y < 0 ? 0 : 0.4; r.vy = 0; }
    r.yaw += (Math.max(-0.75, Math.min(0.75, r.vx * 0.28)) - r.yaw) * 0.2;
    r.push[0] *= 0.7; r.push[1] *= 0.7;
    const now = r.shook >= 0 ? handAt(r.shook) : poseOf([r.x, r.y, 0], -r.vx * 0.045, 0, r.yaw);
    r.water!.step(motionOf(r.was[0], r.was[1], now)); r.was = [r.was[1], now];
    r.quiet = r.shook < 0 && !r.grab && Math.abs(r.vx) + Math.abs(r.vy) + Math.abs(r.x) + r.y < 0.004 ? r.quiet + 1 : 0;
  }
  /** Runs while the globe or its flakes move, then stops. */
  function go() {
    const r = run.current;
    r.quiet = 0;
    if (r.raf || r.stop || !r.water) return;
    r.last = performance.now(); r.late = 1;
    const tick = () => {
      const now = performance.now(), gap = now - r.last;
      r.last = now; r.late = Math.min(3, r.late + gap / 1000 / DT);
      for (let n = 3; n && r.late >= 1; n--) { step(); r.late--; }
      draw();
      // Too slow for this phone, half a second lost against 45 pictures a second: fewer flakes and fewer pixels, twice at most.
      r.slow = Math.max(0, r.slow + Math.min(gap, 100) - 1000 / 45);
      if (r.slow > 500 && r.cut < 2) { r.slow = 0; r.cut++; r.water!.thin(Math.round(r.water!.n * CUT)); fit(); }
      // A few flakes keep leaning on the glass and never lie down; nobody waits for those.
      const rest = r.water!.resting(), n = r.water!.n;
      r.same = rest === r.rest ? r.same + 1 : 0; r.rest = rest;
      r.raf = r.quiet < 30 || (r.quiet < 1500 && rest < n && (rest < n * 0.97 || r.same < 60)) ? requestAnimationFrame(tick) : 0;
    };
    r.raf = requestAnimationFrame(tick);
  }
  /** The picture as large as the stage, a little coarser on a slow phone. */
  function fit() { const r = run.current, h = host.current; if (!r.stage || !h?.clientWidth || !h.clientHeight) return; r.side = Math.min(0.8, (0.6 * h.clientWidth) / h.clientHeight); r.stage.size(h.clientWidth, h.clientHeight, Math.max(1, Math.min(2, devicePixelRatio || 1) * CUT ** r.cut)); }
  function shake() { const r = run.current; if (busy !== null || r.shook >= 0) return; r.shook = 0; setSaid("The globe was shaken. The flakes are falling."); go(); }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    r.stop = false;
    void import("./stage").then(({ openStage }) => {
      const h = host.current;
      if (gone || !canvas.current || !h) return;
      try { r.stage = openStage(canvas.current); } catch { return setStaged("no3d"); }
      watch = new ResizeObserver(() => { fit(); draw(); });
      watch.observe(h);
      fit();
      setStaged("yes");
    }, () => setStaged("no3d"));
    return () => { gone = true; r.stop = true; cancelAnimationFrame(r.raf); r.raf = 0; watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // New water for a new logo or other flakes. It gets one shake, or, where motion is unwelcome, has settled before it is seen.
  useEffect(() => {
    if (staged !== "yes" || !mark || !img) return;
    const r = run.current, few = matchMedia("(pointer: coarse)").matches ? 0.7 : 1;
    r.water = globeOf(mark, { kind, count: Math.round(HOW_MANY[kind] * few * CUT ** r.cut) }); r.was = [pose(), pose()];
    for (let i = 0; i < (calm() ? 9 : 3) / DT; i++) r.water.step();
    r.stage!.paint(wall, mix(wall, "#000000", 0.22)); r.stage!.dress([dressOf(r.water)]); draw();
    if (!calm()) { r.shook = 0; go(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, mark, img, kind]);
  useEffect(() => { const r = run.current; if (staged !== "yes" || !mark || !img || !r.water) return; r.stage!.dress([dressOf(r.water)]); draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foot, cut, lettered]);
  useEffect(() => {
    if (phone !== "on") return;
    let felt = false, down: number[] | null = null;
    const feel = (e: DeviceMotionEvent) => {
      const own = e.acceleration?.x != null, a = own ? e.acceleration : e.accelerationIncludingGravity, r = run.current;
      if (!a || a.x === null) return;
      if (!felt) { felt = true; toast.success("Now shake your phone"); }
      let [x, y, z] = [a.x, a.y ?? 0, a.z ?? 0];
      // A phone that cannot take gravity out itself: what the reading strays from its own slow average.
      if (!own) { const now = [x, y, z], d: number[] = down ?? now; down = d.map((v, i) => v + (now[i] - v) * 0.1); [x, y, z] = now.map((v, i) => v - d[i]); }
      if (Math.hypot(x, y, z) < 1.6) return;
      const most = (v: number) => Math.max(-110, Math.min(110, v));
      r.push = [most(r.push[0] + x * 9), most(r.push[1] + y * 9 + Math.abs(z) * 4)]; go();
    };
    const wait = setTimeout(() => { if (felt) return; setPhone("none"); toast.error("This phone has no motion sensor. The button and your finger still work."); }, 1500);
    addEventListener("devicemotion", feel);
    return () => { clearTimeout(wait); removeEventListener("devicemotion", feel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);
  async function allow() {
    const ask = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    try { if (ask && (await ask.call(DeviceMotionEvent)) !== "granted") throw 0; setPhone("on"); }
    catch { setPhone("none"); toast.error("The phone did not allow it. The button and your finger still work."); }
  }

  const name = of.source?.name ?? "Logo", file = `${slug(name)}-snow-globe`, shared = of.share(), link = shared && typeof location !== "undefined" ? globeLink(location.origin, shared, { kind, base, plate }) : "";
  async function save(what: "video" | "png") {
    const r = run.current;
    if (!mark || !img || !r.water || busy !== null) return;
    const big = document.createElement("canvas"), out = document.createElement("canvas"), over = what === "video" ? 1.5 : 2;
    let own: Stage | null = null;
    setBusy(0);
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (what === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      out.width = 1920; out.height = 1080;
      own = openStage(big, true); own.size(1920 * over, 1080 * over); own.paint(wall, mix(wall, "#000000", 0.22));
      const s = own, ctx = out.getContext("2d")!, shot = (p: Pose, eye = 0) => { const v = viewOf(16 / 9); s.draw({ ...v, eye: [0.25 + eye, 0.55, 7.6], pose: [p] }); ctx.imageSmoothingQuality = "high"; ctx.drawImage(big, 0, 0, 1920, 1080); };
      if (what === "video") {
        const water = globeOf(mark, { kind, count: HOW_MANY[kind] }), at = (t: number) => handAt(t - 0.5);
        for (let i = 0; i < 9 / DT; i++) water.step();
        s.dress([dressOf(water)]);
        let done = 0;
        const got = await video.encode(out, CLIP, (t) => { for (; done * DT < t; done++) water.step(motionOf(at((done - 1) * DT), at(done * DT), at((done + 1) * DT))); shot(at(t), (t / CLIP - 0.5) * 0.9); }, setBusy, null, 60, 16_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        s.dress([dressOf(r.water)]); shot(poseOf([0, 0, 0]));
        await deliver(await new Promise<Blob>((ok, no) => out.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png")), `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "Whoever opens it can shake this globe." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a globe with your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/globe">Make yours</a></Button>
      </main>
    );
  }
  const empty = !!logo && !mark, locked = busy !== null, ready = !!mark && !!img && staged === "yes";
  const reach = (e: React.PointerEvent<HTMLElement>) => { const g = run.current.grab; if (!g) return; const k = 3 / e.currentTarget.clientHeight, { side } = run.current; g.px = Math.max(-side, Math.min(side, (e.clientX - g.x) * k)); g.py = Math.max(0, Math.min(0.4, (g.y - e.clientY) * k)); go(); }, drop = () => { run.current.grab = null; };
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section ref={host} aria-label="Preview" className="relative h-[29rem] touch-pan-y overflow-hidden select-none sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: wall }}
        onPointerDown={(e) => { if (!ready || locked || (e.target as HTMLElement).closest("button")) return; run.current.grab = { x: e.clientX, y: e.clientY, px: 0, py: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={reach} onPointerUp={drop} onPointerCancel={drop}>
        <canvas ref={canvas} className={cn("absolute inset-0 size-full cursor-grab active:cursor-grabbing", !ready && "invisible")} role="img" aria-label={`The ${name} logo in a snow globe`} />
        {!ready && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot show the globe (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari." : empty ? logo?.mark ? "The lines of this logo are too thin to stand in a globe. Pick another kit, or upload a bolder version." : "This logo has no clear shape to stand in a globe. Pick another kit, or upload a logo with a see-through background." : <LuLoaderCircle className="size-7 motion-safe:animate-spin" aria-label="Filling the globe" />}
          </p>
        )}
        {ready && (
          <div className="absolute inset-x-2 bottom-5 flex justify-center gap-2">
            <button type="button" disabled={locked} onClick={shake} className="h-14 rounded-full bg-neutral-950 px-6 font-heading text-lg sm:px-9 sm:text-xl font-extrabold tracking-[-0.02em] text-white outline-none transition-transform focus-visible:ring-4 focus-visible:ring-white disabled:opacity-60 motion-safe:active:scale-95">Shake it</button>
            {phone === "ask" && <Button variant="secondary" className="h-14 rounded-full bg-white px-4 text-sm sm:px-5 sm:text-base text-neutral-950 hover:bg-neutral-100" onClick={() => void allow()}><LuSmartphone aria-hidden />Shake the phone</Button>}
          </div>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 ref={head} className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo in<br />a snow globe</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Drag the globe and shake it, or press the button. The flakes swirl in the water, sink, and settle on your logo.</p>
        </div>
        <LogoPicker of={of} />
        <div className="[&_[role=radiogroup]]:h-13"><Pills label="What falls" value={kind} options={FALLS} onChange={setKind} /></div>
        <div className="space-y-2">
          <p className="text-sm font-medium" aria-hidden>Base color</p>
          <div role="radiogroup" aria-label="Base color" className="flex flex-wrap gap-2">
            {bases.map((c) => <button key={c} type="button" role="radio" aria-checked={c === foot} aria-label={c} onClick={() => setBase(c)} className={cn("size-11 rounded-full border-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/60", c === foot ? "border-foreground" : "border-white/15")}><span className="m-auto block size-8 rounded-full" style={{ background: c }} /></button>)}
          </div>
        </div>
        <div className="space-y-2">
          <label htmlFor="globe-plate" className="text-sm font-medium">Name plate</label>
          <Input id="globe-plate" value={words} maxLength={PLATE} onChange={(e) => setPlate(e.target.value)} className="h-11 rounded-full px-4 text-base" />
          <p className="text-[13px] text-muted-foreground">Up to {PLATE} letters. Leave it empty for a plain base.</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and {CLIP} seconds long: one shake, then everything settles. The picture shows the globe as it is now. Both are made in this browser and nothing is uploaded.</p>
        </div>
      </div>
      <p className="sr-only" role="status">{said}</p>
    </main>
  );
}
