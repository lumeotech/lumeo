"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuImage, LuLink, LuLoaderCircle } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { logoShape } from "@/lib/cast";
import { blend, hexToRgb, rgbToHex } from "@/lib/color";
import { logoColors, type Img } from "@/lib/embroider";
import { FIRM, flatAt, jellyLink, jellyOf, readJellyLink, tallOf, type Flavor, type Jelly as Body, type Vec } from "@/lib/jelly";
import { SAMPLE_KIT } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { LogoPicker, Pills, useKitLogo, type KitLogo } from "../kit-logo";
import { logoImage } from "../logo-image";
import { openLogo } from "../play/piece";
import type { JellyStage } from "./stage";
import { drawFlat, eyeOf, flatTable, type Table, type View } from "./view";

const CLIP = 8, STRENGTH = 3.4, /** The jelly's height until the logo is measured. */ TALL = 0.17;
/** The slider's far end is still a jelly and not a rubber. */
const firmly = (v: number) => (v / 100) * 0.75;
const SLAPS: Vec[] = [[2.4, -4.6, 1.1], [-2.5, -4.3, 1.2], [1.3, -4.8, -2.2]];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, small = () => matchMedia("(pointer: coarse), (max-width: 640px)").matches;

const CLOTHS = ["#FFC414", "#38B4FF", "#FF78AE", "#1FD0B2", "#FF4D2E"];
const apart = (a: string, b: string) => { const p = hexToRgb(a), q = hexToRgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }, vivid = (c: string) => { const v = hexToRgb(c); return Math.max(...v) - Math.min(...v); };
/** The cloth is the kit's brightest color that stands off from the logo, or one that does when the kit has none left. */
function tableOf(kit: string[] | null, { w, h, rgba }: Img, flavor: Flavor): Table {
  // A sample of its pixels, each counted for the nearest of the colors.
  const colors = kit ?? logoColors({ w, h, rgba }, 4), size = colors.map(() => 0), all = () => size.reduce((a, b) => a + b, 0), set = colors.map(hexToRgb);
  for (let i = 0; i < w * h; i += 23) if (rgba[i * 4 + 3] > 127) { const far = set.map((c) => Math.hypot(c[0] - rgba[i * 4], c[1] - rgba[i * 4 + 1], c[2] - rgba[i * 4 + 2])); size[far.indexOf(Math.min(...far))]++; }
  const used = colors.filter((_, l) => size[l] > all() * 0.08), off = (c: string) => Math.min(441, ...used.map((u) => apart(c, u)));
  const own = colors.filter((c) => vivid(c) > 110 && Math.max(...hexToRgb(c)) > 190 && off(c) > 150).sort((a, b) => vivid(b) - vivid(a)), spare = [...CLOTHS].sort((a, b) => off(b) - off(a)), cloth = own[0] ?? spare[0];
  const check = [...own, ...spare].find((c) => apart(c, cloth) > 120) ?? spare[1], rim = [...used].sort((a, b) => vivid(b) - vivid(a))[0] ?? cloth;
  // Clear jelly shows by how it bends the checks, so they are stronger there.
  return { cloth, checks: ["#FFFFFF", rgbToHex(blend(hexToRgb(check), [255, 255, 255], flavor === "clear" ? 1 : 0.6))], rim: vivid(rim) > 60 ? rim : cloth };
}
/** The logo cut out small and quick, for the first picture. */
async function glance(logo: KitLogo["source"]["logo"]): Promise<Img | null> {
  const src = await openLogo(logo), k = 256 / Math.max(src.w, src.h), w = Math.max(1, Math.round(src.w * k)), h = Math.max(1, Math.round(src.h * k)), n = 280, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = c.height = n; g.imageSmoothingQuality = "high"; g.drawImage(src.pic, 12, 12, w, h);
  const { data } = g.getImageData(0, 0, n, n), mask = logoShape(data, n);
  if (!mask) return null;
  let x0 = n, y0 = n, x1 = 0, y1 = 0;
  mask.forEach((v, i) => { if (!v) { data[i * 4 + 3] = 0; return; } const x = i % n, y = (i / n) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  if (x1 < x0) return null;
  const W = x1 - x0 + 1, H = y1 - y0 + 1; g.putImageData(new ImageData(data, n, n), 0, 0);
  return { w: W, h: H, rgba: g.getImageData(x0, y0, W, H).data };
}
/** Clear jelly: the logo's shape without its colors. */
const plain = (img: Img): Img => ({ ...img, rgba: Uint8ClampedArray.from(img.rgba, (v, i) => (i % 4 === 3 ? v : 255)) });

const viewOf = (aspect: number, up = 0): View => ({ pitch: 0.82, yaw: -0.16, zoom: Math.min(0.8, aspect * 0.74), x: 0.03, y: 0.1, up });
/** A coin over a part of the logo, `pick` from 0 to 1 says which. */
function drop(j: Body, pick: number, low = false) {
  const spots: [number, number][] = [];
  for (const deep of [0.05, 0.03, 0]) if (!spots.length) for (let x = -0.4; x <= 0.4; x += 0.05) for (let z = -0.4; z <= 0.4; z += 0.05) if (flatAt(j.mould, x, z) < -deep) spots.push([x, z]);
  const [x, z] = spots[Math.min(spots.length - 1, Math.floor(pick * spots.length))] ?? [0, 0];
  j.disc = { r: 0.17, half: 0.034, mass: 0.06, at: [x, j.mould.tall + (low ? 0.16 : 0.75), z], go: [0, 0, 0], spin: low ? [0, 0, 0] : [3 - pick * 5, 0, 1.6], turn: [1, 0, 0, 0, 0, -1, 0, 1, 0], fence: 0.67 };
}
function slap(j: Body, turn: number, force = 1) {
  const by = SLAPS[turn % SLAPS.length].map((v) => v * force) as Vec;
  j.slap(by);
  // A coin on the plate jumps with it.
  if (j.disc) { j.disc.go = [j.disc.go[0] + by[0] * 0.3, j.disc.go[1] + 3.2 * force, j.disc.go[2] + by[2] * 0.3]; j.disc.spin[0] += 2 * force; j.disc.spin[2] -= 3 * force; }
}
const shake = (t: number) => (t < 0 ? 0 : 0.014 * Math.exp(-t * 9) * Math.sin(t * 55));

/** The table in Lumeo's own colors: it comes with the page itself, before any script has run, and has Lumeo's logo on it as soon as the page knows that it is the one. Its box is the narrowest one in which the plate is as big as the height allows. */
function Laid({ logo }: { logo: boolean }) {
  const W = 1081, H = 1000, t = flatTable(viewOf(W / H, 0.05), W, H, { cloth: "", checks: ["", "#FFAFCE"], rim: "#FF6B35" });
  // The drawing in the logo's file is 813 of its 1024 wide.
  const slice = (y: number, x = 0, z = 0) => <image key={y + x} href={SAMPLE_KIT.logo.src} x={-105.5} y={-105.5} width={1024} height={1024} transform={`matrix(${t.lay(813, 813, y, x, z).map((v) => v.toFixed(4)).join(" ")})`} />;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 size-full overflow-visible">
      {t.under.map(([d, fill]) => <path key={fill} d={d} fill={fill} />)}
      <clipPath id="jelly-plate"><path d={t.inside} /></clipPath>
      <path d={t.squares} fill={t.check} clipPath="url(#jelly-plate)" /><path d={t.inside} fill="none" stroke={t.rim} strokeWidth={t.line} />
      {logo && <><g opacity={0.25}>{slice(0, 0.14, 0.1)}</g><g filter="brightness(.84)">{Array.from({ length: 12 }, (_, i) => slice((TALL * i) / 12))}</g>{slice(TALL)}</>}
    </svg>
  );
}

/** /jelly: the logo as a jelly on a plate, to poke, drag and shake. */

export default function Jelly() {
  const of = useKitLogo(() => readJellyLink(location.search, location.hash)), { logo, source } = of;
  const [flavor, setFlavor] = useState<Flavor>("brand");
  const [firm, setFirm] = useState(FIRM);
  // The logo's own pixels: the jelly has its real colors, not the kit's nearest ones.
  const [print, setPrint] = useState<{ of: KitLogo["source"]; img: Img } | null>(null);
  const [staged, setStaged] = useState<"no" | "yes" | "no3d">("no");
  // The real jelly is on the screen; before that, a flat drawing of it is.
  const [real, setReal] = useState(false), [drawn, setDrawn] = useState(false);
  const [served, setServed] = useState<{ of: KitLogo; ok: boolean } | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), flat = useRef<HTMLCanvasElement>(null);
  /** What moves between frames. `scale` is how far the picture has shrunk to keep up with this computer. */
  const run = useRef({ stage: null as JellyStage | null, body: null as Body | null, grab: null as { id: number; from: Vec; under: Vec; ray: Vec; at: number; moved: number } | null, raf: 0, last: 0, since: 0, stir: 0, hit: -9, slaps: 0, scale: 1, before: 0, enough: false, gap: 16, seen: 0, off: false, real: false, wish: null as (() => void) | null });

  useEffect(() => { const l = readJellyLink(location.search, location.hash); setFlavor(l.flavor); setFirm(l.firm); }, []);
  // Another link pasted into this tab may change only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  // Ahead of the exact cut-out: that one and packing the logo for the link hold the page up for most of a second.
  useLayoutEffect(() => {
    if (!source || run.current.real) return;
    let gone = false;
    void glance(source.logo).then((img) => { if (!gone && img && !run.current.real) paint(img, source.colors); }, () => null);
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);
  useEffect(() => {
    if (!source) return;
    let gone = false;
    void logoImage(source.logo).then((img) => { if (!gone && img) setPrint({ of: source, img }); }, () => null);
    return () => { gone = true; };
  }, [source]);
  const skin = logo?.mark && print?.of === logo.source ? print.img : null;

  function paint(img: Img, colors: string[] | null) {
    const c = flat.current;
    if (!c) return;
    const { w, h, view } = place(), k = Math.min(devicePixelRatio || 1, 2), as = readJellyLink(location.search, "").flavor;
    c.width = w * k; c.height = h * k;
    drawFlat(c, view, tableOf(colors, img, logo ? flavor : as), img, logo?.mark ? tallOf(logo.mark) : TALL, (logo ? flavor : as) === "clear");
    c.dataset.flat = "on"; setDrawn(true);
  }
  useEffect(() => {
    if (real || !logo || !skin || !flat.current) return;
    const watch = new ResizeObserver(() => paint(skin, logo.source.colors));
    watch.observe(flat.current);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [real, logo, skin, flavor]);

  const place = () => { const c = canvas.current!, w = c.clientWidth || 1, h = c.clientHeight || 1; return { w, h, view: viewOf(w / h, 0.05) }; };
  /** Fewer pixels while it moves, a clean picture once it is still. */
  function draw(still: boolean) {
    const r = run.current;
    if (!r.stage || !canvas.current) return;
    const { w, h, view } = place(), most = (small() ? 0.42e6 : 1.25e6) * (still ? 1.8 : r.scale), k = Math.min(devicePixelRatio || 1, Math.sqrt(most / (w * h))), W = Math.round(w * k), H = Math.round(h * k);
    if (canvas.current.width !== W || canvas.current.height !== H) r.stage.size(W, H);
    if (!calm()) view.y = view.y! + shake((performance.now() - r.hit) / 1000);
    r.stage.view(view); r.stage.draw(still ? (r.scale < 0.6 ? 3 : 8) : 1);
  }
  /** Runs while something moves, then stops. */
  function go() {
    const r = run.current;
    r.since = performance.now();
    if (r.raf || r.off || !r.body) return;
    r.last = performance.now(); r.gap = 16; r.seen = 0;
    if (r.before) { r.scale /= 0.7; r.before = 0; }
    const tick = () => {
      const now = performance.now(), gap = now - r.last, j = r.body;
      r.last = now; r.raf = 0;
      if (!j) return;
      // Too slow to keep up: first the picture gets smaller, then the jelly moves slower instead of skipping. Where a smaller picture is no faster (a battery saver holds the screen at 30), it goes back to its full size.
      r.gap += (gap - r.gap) * 0.12;
      if (++r.seen > 24) {
        r.seen = 0;
        if (r.before && r.gap > r.before * 0.9) { r.scale /= 0.7; r.before = 0; r.enough = true; }
        else if (!r.enough && r.gap > 24 && r.scale > 0.3) { r.before = r.gap; r.scale *= 0.7; }
        else r.before = 0;
      }
      j.advance(Math.min(gap / 1000, 1 / 12));
      if (calm()) for (let i = 0; i < j.vel.length; i++) j.vel[i] *= 0.86;
      // By speed and not by place: a coin that came to rest on the jelly keeps it dented.
      let fast = j.disc ? Math.hypot(...j.disc.go) + Math.hypot(...j.disc.spin) * j.disc.r : 0;
      for (const v of j.vel) fast = Math.max(fast, Math.abs(v));
      if (fast > 0.05) r.stir = now;
      const moving = r.grab || now - r.since < 400 || (now - r.stir < 250 && now - r.since < 15000);
      draw(!moving);
      if (moving) r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  }

  useEffect(() => {
    let gone = false, watch: ResizeObserver | null = null;
    const r = run.current;
    r.off = false;
    void import("./stage").then(({ openStage }) => {
      const c = canvas.current;
      if (gone || !c) return;
      const s = (r.stage = small() ? openStage(c, 160, 384, 2) : openStage(c, 256, 512, 2));
      return s.ready().then(() => {
        if (gone) return;
        watch = new ResizeObserver(() => { if (r.body && !r.raf) draw(true); });
        watch.observe(c);
        setStaged("yes");
      });
    }).catch(() => { if (!gone) setStaged("no3d"); });
    return () => { gone = true; r.off = true; cancelAnimationFrame(r.raf); r.raf = 0; watch?.disconnect(); r.stage?.close(); r.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (staged !== "yes" || !logo || (logo.mark && !skin)) return;
    const r = run.current, first = served?.of !== logo;
    // The slider sends many values on its way; the jelly is made anew when it pauses.
    const wait = setTimeout(() => {
      const body = logo.mark && jellyOf(logo.mark, firmly(firm), true);
      r.body = body; r.grab = null;
      setServed({ of: logo, ok: !!body });
      if (!body || !skin) return;
      r.stage!.serve(body, flavor === "clear" ? plain(skin) : skin, STRENGTH); r.stage!.set(tableOf(logo.source.colors, skin, flavor));
      // It lands on its plate, so it is clear at once what it is made of.
      const start = () => { if (calm()) draw(true); else { slap(body, 0, first ? 1 : 0.6); go(); } const w = r.wish; r.wish = null; w?.(); };
      if (real) return start();
      // The graphics card still works on its first picture: the drawing stays until that is there.
      draw(false);
      void r.stage!.drawn().then(() => { if (r.off || r.body !== body) return; r.real = true; setReal(true); start(); });
    }, first ? 0 : 90);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged, logo, skin, flavor, firm]);

  const look = (e: { clientX: number; clientY: number }) => { const c = canvas.current!, b = c.getBoundingClientRect(), { view } = place(), at = eyeOf(view, b.width / b.height); return { eye: at.eye, ray: at.ray((e.clientX - b.left) / b.width, 1 - (e.clientY - b.top) / b.height), ahead: at.look.slice(6).map((v) => -v) }; };
  /** Where a pointer meets the jelly. */
  function touch(e: { clientX: number; clientY: number }): { at: Vec; ray: Vec } | null {
    const j = run.current.body;
    if (!j) return null;
    const { eye, ray } = look(e), p = (t: number): Vec => [eye[0] + ray[0] * t, eye[1] + ray[1] * t, eye[2] + ray[2] * t];
    for (let t = Math.max(0, (eye[1] - 0.7) / -ray[1]), i = 0; i < 200; i++) { const q = p(t); if (q[1] < 0) return null; const d = j.depthAt(...q); if (d < 0.004) return { at: q, ray }; t += Math.max(0.004, d * 0.6); }
    return null;
  }
  const down = (e: React.PointerEvent) => {
    const r = run.current, hit = busy === null && !e.button && !r.grab && touch(e);
    if (!hit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const q = r.body!.under(...hit.at);
    r.grab = { id: e.pointerId, from: hit.at, under: q, ray: hit.ray, at: performance.now(), moved: 0 };
    r.body!.hold(q, q.map((v, i) => v + hit.ray[i] * 0.07) as Vec);
    setTouched(true); go();
  };
  const move = (e: React.PointerEvent) => {
    const r = run.current, g = r.grab;
    if (!g) { if (e.pointerType === "mouse") (e.currentTarget as HTMLElement).style.cursor = touch(e) ? "grab" : ""; return; }
    if (g.id !== e.pointerId || !r.body) return;
    const { eye, ray, ahead } = look(e), t = g.from.reduce((s, v, i) => s + (v - eye[i]) * ahead[i], 0) / ray.reduce((s, v, i) => s + v * ahead[i], 0), by = g.from.map((v, i) => eye[i] + ray[i] * t - v), l = Math.hypot(...by), k = Math.min(1, 0.32 / (l || 1));
    g.moved = Math.max(g.moved, l);
    r.body.hold(g.under, g.under.map((v, i) => v + by[i] * k + g.ray[i] * 0.05) as Vec);
    r.since = performance.now();
  };
  const up = (e: React.PointerEvent) => {
    const r = run.current, g = r.grab;
    if (!g || g.id !== e.pointerId) return;
    r.grab = null; r.body?.hold(null);
    // A quick tap is a poke: the finger is gone before the jelly has given way.
    if (g.moved < 0.03 && performance.now() - g.at < 220) r.body?.poke(g.under, g.ray.map((v) => v * (calm() ? 1.2 : 3.4)) as Vec, 0.2);
    go();
  };
  // A finger on the jelly drags the jelly, a finger beside it scrolls the page. Only a listener that is not passive can tell the browser.
  useEffect(() => {
    const c = canvas.current, stop = (e: TouchEvent) => { if (e.touches.length === 1 && touch(e.touches[0])) e.preventDefault(); };
    c?.addEventListener("touchstart", stop, { passive: false });
    return () => c?.removeEventListener("touchstart", stop);
  });
  const keys = (e: React.KeyboardEvent) => {
    const j = run.current.body, by = ({ ArrowLeft: [-3, 0, 0], ArrowRight: [3, 0, 0], ArrowUp: [0, 0, -3], ArrowDown: [0, 0, 3], Enter: [0, -4, 0], " ": [0, -4, 0] } as Record<string, Vec>)[e.key];
    if (!j || !by || busy !== null) return;
    e.preventDefault();
    if (e.repeat) return;
    j.poke([0, j.mould.tall, 0], by.map((v) => v * (calm() ? 0.4 : 1)) as Vec, 0.45);
    setTouched(true); go();
  };
  const hit = () => { const r = run.current; if (!r.real || !r.body) return void (r.wish = hit); slap(r.body, r.slaps++, calm() ? 0.4 : 1); r.hit = performance.now(); setTouched(true); go(); };
  const coin = () => { const r = run.current; if (!r.real || !r.body) return void (r.wish = coin); drop(r.body, Math.random(), calm()); go(); };

  const name = source?.name
 ?? "Logo", file = `${slug(name)}-jelly`, shared = of.share(), link = shared && typeof location !== "undefined" ? jellyLink(location.origin, shared, flavor, firm) : "";
  async function save(kind: "video" | "png") {
    const r = run.current;
    if (!logo?.mark || !skin || !r.body || busy !== null) return;
    const big = document.createElement("canvas");
    let own: JellyStage | null = null;
    setBusy(0); r.off = true; cancelAnimationFrame(r.raf); r.raf = 0;
    try {
      const [{ openStage }, video] = await Promise.all([import("./stage"), import("../video")]);
      if (kind === "video" && !video.canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
      const less = small(), base = { ...viewOf(16 / 9, 0.06), zoom: 0.76 }, img = flavor === "clear" ? plain(skin) : skin, s = (own = openStage(big, less ? 400 : 900, less ? 1024 : 2048));
      await s.ready();
      s.size(1920, 1080); s.set(tableOf(logo.source.colors, skin, flavor));
      if (kind === "video") {
        const j = jellyOf(logo.mark, firmly(firm))!, fps = less ? 30 : 60, plan: [number, () => void][] = [[0.6, () => slap(j, 0)], [2.7, () => drop(j, 0.5)], [5.2, () => slap(j, 1)]];
        s.serve(j, img, STRENGTH);
        let next = 0, struck = -9;
        const got = await video.encode(big, CLIP, (t) => {
          while (plan[next]?.[0] <= t) { if (next !== 1) struck = t; plan[next++][1](); }
          j.advance(1 / fps);
          const u = t / CLIP;
          s.view({ ...base, yaw: -0.5 + 0.62 * u, pitch: 0.76 + 0.1 * Math.sin(Math.PI * u), y: 0.1 + (calm() ? 0 : shake(t - struck)) }); s.draw(less ? 3 : 5);
        }, setBusy, null, fps, 16_000_000);
        await deliver(got.blob, `${file}.${got.ext}`);
      } else {
        s.serve(r.body, img, STRENGTH); s.view(base); s.draw(16);
        const blob = await new Promise<Blob>((ok, no) => big.toBlob((x) => (x ? ok(x) : no(new Error("The browser could not make the picture."))), "image/png"));
        await deliver(blob, `${file}.png`);
      }
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
    finally { own?.close(); setBusy(null); r.off = false; go(); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this jelly, ready to poke." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  if (of.broken) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied. Ask for the link again, or make a jelly of your own logo.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/jelly">Make yours</a></Button>
      </main>
    );
  }
  const done = !!logo && served?.of === logo, empty = !!logo && (!logo.mark || (done && !served.ok)), ready = done && served.ok && real, showing = !empty && staged !== "no3d", locked = busy !== null;
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label="Preview" className="relative h-[29rem] overflow-hidden bg-[#38B6FF] select-none sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]">
        {!drawn && <Laid logo={flavor === "brand" && source?.logo === SAMPLE_KIT.logo.src} />}
        <canvas ref={flat} aria-hidden className={cn("absolute inset-0 size-full", (!drawn || empty) && "invisible")} />
        <canvas ref={canvas} tabIndex={ready ? 0 : -1} role="application" aria-label={`The ${name} logo as jelly. Arrow keys push it, Enter pokes it.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}
          className={cn("absolute inset-0 size-full touch-pan-y outline-none focus-visible:ring-4 focus-visible:ring-neutral-950 focus-visible:ring-inset motion-safe:transition-opacity motion-safe:duration-500", (!real || empty) && "opacity-0")} />
        {!showing && (
          <p className="absolute top-1/2 left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-1/2 rounded-3xl bg-neutral-950 px-6 py-5 text-center text-white" role="status">
            {staged === "no3d" ? "This browser cannot draw the jelly (it needs WebGL 2 with float textures). Try a recent Chrome, Edge, Firefox or Safari." : "This logo has no clear shape to fill with jelly. Pick another kit, or upload a logo with a see-through background."}
          </p>
        )}
        {showing && (
          <>
            {ready && !touched && <p className="pointer-events-none absolute top-4 left-4 rounded-full bg-neutral-950 px-4 py-2 text-sm font-medium text-white">Poke it, or drag it</p>}
            <div className="absolute inset-x-4 bottom-5 flex justify-center gap-2">
              <button type="button" disabled={locked} onClick={hit} className="h-14 rounded-full bg-neutral-950 px-6 font-heading text-lg font-extrabold tracking-[-0.02em] text-white transition-transform outline-none focus-visible:ring-4 focus-visible:ring-white disabled:opacity-60 motion-safe:active:scale-95 sm:h-16 sm:px-9 sm:text-2xl">Slap the table</button>
              <button type="button" disabled={locked} onClick={coin} className="h-14 rounded-full bg-white px-5 font-heading text-lg font-extrabold tracking-[-0.02em] text-neutral-950 transition-transform outline-none focus-visible:ring-4 focus-visible:ring-neutral-950 disabled:opacity-60 motion-safe:active:scale-95 sm:h-16 sm:px-7 sm:text-2xl">Drop a coin</button>
            </div>
          </>
        )}
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in jelly</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">It bends the light, throws a colored shadow and wobbles when you touch it. Tap it, pull it, or slap the table.</p>
        </div>
        <LogoPicker of={of} />
        <Pills label="Flavor" value={flavor} options={[["brand", "Brand colors"], ["clear", "Clear"]] as const} onChange={setFlavor} disabled={locked} />
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-sm"><label htmlFor="jelly-firm" className="font-medium">Firmness</label><span className="text-muted-foreground">{firm < 20 ? "Barely set" : firm < 60 ? "Jelly" : firm < 85 ? "Firm" : "Gummy"}</span></div>
          <input id="jelly-firm" type="range" min={0} max={100} value={firm} disabled={locked} onChange={(e) => setFirm(+e.target.value)} className="h-11 w-full accent-orange-500" />
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready || locked} onClick={() => void save("video")}>{locked ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{locked ? `${Math.round(busy! * 100)}%` : "Save the video"}</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!ready || locked} onClick={() => void save("png")}><LuImage aria-hidden />Picture</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!link || empty} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link"}</Button>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">The video is 1920 × 1080 and {CLIP} seconds long: a slap, a coin, and another slap. The picture shows the jelly as it is now. Both are made in this browser and nothing is uploaded.</p>
        </div>
      </div>
    </main>
  );
}
