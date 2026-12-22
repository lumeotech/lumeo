"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LuCamera, LuCheck, LuCopy, LuCrosshair, LuDownload, LuLoaderCircle, LuLock, LuShare2, LuVideo, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { arLink, clampSize, clampTurn, CLIP_SECONDS, drift, FINISHES, PHONE_LOGO_BYTES, readArLink, swayAt, type Finish, type Tilt } from "@/lib/ar";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo } from "@/lib/game/link";
import { palette } from "@/lib/kit";
import { encodeQr, qrPathD, QUIET, type QrMatrix } from "@/lib/qr";
import { openShader, shaderScene } from "@/lib/shader-scene";
import { cn } from "@/lib/utils";
import { slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";
import { canClip, canShareFile, deliver, photoOf, startClip, type Clip } from "./capture";
import { castLogo, drawCast, type Cast } from "./cast";
import type { XrStage } from "./xr";

type ArKit = { name: string; logo: string; colors: string[]; scene: string | null };
type Mode = "setup" | "camera" | "still" | "xr";
type Shot = { blob: Blob; url: string; name: string; video: boolean };

const NAMES: Record<Finish, string> = { chrome: "Chrome", liquid: "Liquid", holo: "Holo" };
const BACK = 1024;

/** Draws `src` (w × h) over the whole canvas, cut to fit like a photo. */
function cover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, w: number, h: number) {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = Math.max(W / w, H / h);
  ctx.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
}

/** /ar: the kit's logo as a glossy object in the room. Android Chrome places it on a surface (WebXR); other phones float it in the camera view; a desktop uses the webcam and shows a code for the phone. */
export default function Ar() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<{ kit: ArKit; packed: string } | null>(null);
  const [badLink, setBadLink] = useState(false);
  const [look, setLook] = useState<Finish>("chrome");
  const [cast, setCast] = useState<Cast | null>(null);
  const [progress, setProgress] = useState(0);
  const [castError, setCastError] = useState("");
  const [mode, setMode] = useState<Mode>("setup");
  const [note, setNote] = useState("");
  const [size, setSize] = useState(1);
  const [turn, setTurn] = useState(0);
  const [placed, setPlaced] = useState(false);
  const [rec, setRec] = useState<number | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [env, setEnv] = useState({ xr: false, desk: false, coarse: false, clips: false });
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [flash, setFlash] = useState(0);

  const canvas = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null), overlay = useRef<HTMLDivElement>(null), firstAction = useRef<HTMLButtonElement>(null);
  const still = useRef<HTMLCanvasElement | null>(null), stream = useRef<MediaStream | null>(null), clip = useRef<{ clip: Clip; timer: number } | null>(null);
  const xrMod = useRef<typeof import("./xr") | null>(null), xr = useRef<XrStage | null>(null);
  const tilt = useRef<{ from: Tilt | null; now: Tilt | null }>({ from: null, now: null }), pos = useRef({ x: 0, y: 0 });
  const live = useRef({ mode, size, turn, cast: null as Cast | null });
  useEffect(() => { live.current.mode = mode; live.current.size = size; live.current.turn = turn; });

  // The kit: the one the address names, else the studio's active one; a kit packed after the # wins.
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* no storage: the ready-made kits are still there */ }
    const list = kitChoices(raw), want = readArLink(location.search, location.hash), coarse = matchMedia("(pointer: coarse)").matches;
    setKits(list); setLook(want.look);
    setId(list.find((k) => k.id === want.kit)?.id ?? list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    setEnv({ xr: false, desk: !coarse && matchMedia("(hover: hover)").matches, coarse, clips: canClip() });
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) setBadLink(true);
      else void openLogo(s.logo).then((src) => setLinked({ packed: want.packed!, kit: { name: s.game.name, logo: (src.pic as HTMLCanvasElement).toDataURL(), colors: s.game.colors, scene: s.game.scene } }));
    }
    navigator.xr?.isSessionSupported("immersive-ar").then((ok) => {
      if (!ok) return;
      // Loaded now, so the tap that opens AR does not wait for it (the browser only opens AR straight from a tap).
      void import("./xr").then((m) => { xrMod.current = m; setEnv((e) => ({ ...e, xr: true })); });
    }, () => {});
  }, []);

  const choice = kits.find((k) => k.id === id);
  const kit = useMemo<ArKit | null>(() => linked?.kit ?? (choice ? { name: choice.name, logo: choice.kit.logo.src, colors: palette(choice.kit), scene: choice.kit.scene ?? null } : null), [linked, choice]);
  const kitKey = kit ? JSON.stringify([kit.logo.length > 200 ? `${kit.logo.length}:${kit.logo.slice(-120)}` : kit.logo, kit.colors, kit.scene]) : "";

  // The cast and the kit's scene behind it (shown when there is no camera picture).
  useEffect(() => {
    if (!kit) return;
    let gone = false, made: Cast | null = null;
    setCast(null); setProgress(0); setCastError(""); live.current.cast = null;
    try {
      const back = openShader(shaderScene(kit.colors, 0, kit.scene).src, kit.colors, BACK), c = document.createElement("canvas");
      back.draw(1);
      c.width = c.height = BACK;
      c.getContext("2d")!.drawImage(back.canvas, 0, 0);
      back.close();
      still.current = c;
    } catch { still.current = null; }
    castLogo(kit.logo, look, kit.colors, kit.scene, env.coarse ? 384 : 512, (p) => { if (!gone) setProgress(p); }).then(
      (c) => { if (gone) return c.close(); made = c; live.current.cast = c; setCast(c); },
      (e: Error) => { if (!gone) setCastError(/WebGL/.test(e.message) ? "This browser cannot draw the logo in 3D. It needs WebGL 2: try a recent Chrome, Safari or Firefox." : "This kit's logo has no clear outline to cast. Pick another kit, or add a logo with a see-through background in Studio."); },
    );
    return () => { gone = true; if (live.current.cast === made) live.current.cast = null; made?.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kitKey stands for the kit
  }, [kitKey, look, env.coarse]);

  // One drawing loop for the preview and the camera view; WebXR draws its own.
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now(), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const c = canvas.current, L = live.current;
      if (!c || L.mode === "xr") return;
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
      if (!w || !h) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const ctx = c.getContext("2d")!, v = video.current;
      if (L.mode === "camera" && v && v.readyState >= 2 && v.videoWidth) cover(ctx, v, v.videoWidth, v.videoHeight);
      else if (still.current) cover(ctx, still.current, BACK, BACK);
      else { ctx.fillStyle = "#0b0a0a"; ctx.fillRect(0, 0, w, h); }
      if (!L.cast) return;
      const t = tilt.current, d = L.mode === "camera" && t.from && t.now ? drift(t.from, t.now, screen.orientation?.angle ?? 0, h / 60) : { x: 0, y: 0, turn: 0 };
      try { drawCast(ctx, L.cast, swayAt((now - t0) / 1000, L.turn + d.turn, calm), w / 2 + pos.current.x * dpr + d.x, h * 0.48 + pos.current.y * dpr + d.y, Math.min(w, h) * 0.34 * L.size); }
      catch { /* the cast was just replaced */ }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => { xr.current?.set(size, turn); }, [size, turn]);

  // The code for the phone: a ready-made kit by name, an own kit packed into the link.
  useEffect(() => {
    if (!env.desk || !kit) return;
    let gone = false;
    setPhone(""); setCopied(false);
    (async () => {
      if (linked) return arLink(location.origin, look, { packed: linked.packed });
      if (choice && !choice.own) return arLink(location.origin, look, { id: choice.id });
      const src = await openLogo(kit.logo), game = cleanGame({ name: kit.name, colors: kit.colors, display: choice?.kit.type.display, body: choice?.kit.type.text, scene: kit.scene });
      return game ? arLink(location.origin, look, { packed: encodeGame(game, fitLogo((side) => logoPixels(src, side), PHONE_LOGO_BYTES).bytes) }) : "";
    })().then((l) => { if (!gone) setPhone(l); }, () => {});
    return () => { gone = true; };
  }, [env.desk, kit, linked, choice, look]);
  const qr = useMemo<QrMatrix | null>(() => { try { return phone ? encodeQr(phone, "L") : null; } catch { return null; } }, [phone]);

  function stopCamera() {
    for (const tr of stream.current?.getTracks() ?? []) tr.stop();
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    removeEventListener("deviceorientation", onTilt);
    tilt.current = { from: null, now: null };
  }
  function onTilt(e: DeviceOrientationEvent) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    const now = { alpha: e.alpha, beta: e.beta, gamma: e.gamma };
    tilt.current.now = now;
    tilt.current.from ??= now;
  }
  const recenter = () => { pos.current = { x: 0, y: 0 }; tilt.current.from = tilt.current.now; };

  function begin(next: Mode, why = "") {
    pos.current = { x: 0, y: 0 };
    flushSync(() => { setMode(next); setNote(why); setPlaced(false); });
  }

  async function openCamera() {
    // iPhone asks for motion in the same tap as the camera, or not at all.
    const D = (typeof DeviceOrientationEvent === "undefined" ? undefined : DeviceOrientationEvent) as unknown as { requestPermission?: () => Promise<string> } | undefined;
    const motion = env.coarse ? (typeof D?.requestPermission === "function" ? D.requestPermission().catch(() => "denied") : Promise.resolve("granted")) : Promise.resolve("no");
    if (!navigator.mediaDevices?.getUserMedia) return begin("still", "This browser does not let web pages use its camera here, so your logo stands in front of your kit's scene.");
    begin("camera");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: env.coarse ? "environment" : "user" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (live.current.mode !== "camera") { for (const tr of s.getTracks()) tr.stop(); return; }
      stream.current = s;
      video.current!.srcObject = s;
      await video.current!.play();
    } catch (e) {
      stopCamera();
      const name = (e as Error).name;
      return begin("still", name === "NotAllowedError" || name === "SecurityError"
        ? "The camera is blocked for this page, so your logo stands in front of your kit's scene. To use the camera, allow it in your browser's site settings, then close this and open the camera again."
        : name === "NotFoundError" || name === "OverconstrainedError" ? "No camera was found, so your logo stands in front of your kit's scene." : "The camera did not start, so your logo stands in front of your kit's scene. Another app may be using it.");
    }
    if ((await motion) === "granted") addEventListener("deviceorientation", onTilt);
  }

  function placeInRoom() {
    const m = xrMod.current;
    if (!m || !cast || !overlay.current) return;
    begin("xr");
    m.startXr(overlay.current, cast, {
      placed: () => setPlaced(true),
      ended: () => { xr.current = null; if (clip.current) void stopClip(); setMode((was) => (was === "xr" ? "setup" : was)); },
    }).then((s) => { xr.current = s; s.set(live.current.size, live.current.turn); }, (e: Error) => {
      setMode("setup");
      toast.error("AR did not start", { description: `${e.message} The camera view still works.` });
    });
  }

  function close() {
    if (clip.current) void stopClip();
    if (mode === "xr") xr.current?.end();
    stopCamera();
    setMode("setup");
  }
  useEffect(() => () => { stopCamera(); xr.current?.end(); clip.current?.clip.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (mode === "setup") return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !shot) close(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  const fileName = (ext: string) => `${slug(kit?.name ?? "logo")}-in-the-room.${ext}`;
  function review(blob: Blob, ext: string, isVideo: boolean) {
    setShot((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob), name: fileName(ext), video: isVideo }; });
  }
  async function photo() {
    setFlash((n) => n + 1);
    try {
      if (mode === "xr") {
        const b = await xr.current!.photo();
        xr.current?.end(); // the share sheet does not open over AR
        review(b, "jpg", false);
      } else review(await photoOf(canvas.current!), "jpg", false);
    } catch (e) { toast.error("No photo", { description: (e as Error).message }); }
  }
  function startRec() {
    try {
      const src = mode === "xr" ? xr.current!.film(true) : canvas.current!, c = startClip(src), from = performance.now();
      const timer = window.setInterval(() => { const s = (performance.now() - from) / 1000; setRec(s); if (s >= CLIP_SECONDS) void stopClip(); }, 100);
      clip.current = { clip: c, timer };
      setRec(0);
    } catch (e) { toast.error("No clip", { description: (e as Error).message }); }
  }
  async function stopClip() {
    const c = clip.current;
    if (!c) return;
    clip.current = null;
    clearInterval(c.timer);
    setRec(null);
    xr.current?.film(false);
    const blob = await c.clip.stop();
    if (live.current.mode === "xr") xr.current?.end();
    if (blob.size) review(blob, c.clip.ext, true);
  }

  async function send() {
    if (!shot) return;
    const r = await deliver(shot.blob, shot.name);
    if (r === "saved") toast.success("Saved to your downloads", { description: shot.name });
  }
  function closeReview() { setShot((old) => { if (old) URL.revokeObjectURL(old.url); return null; }); }
  useEffect(() => { if (shot) firstAction.current?.focus(); }, [shot]);

  // Gestures on the camera view: one finger moves the logo, two pinch its size; the wheel sizes it too.
  const fingers = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef({ d: 0, size: 1 });
  const spread = () => { const [a, b] = [...fingers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const gestures = {
    onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
      e.currentTarget.setPointerCapture(e.pointerId);
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size === 2) pinch.current = { d: spread(), size: live.current.size };
    },
    onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
      const was = fingers.current.get(e.pointerId);
      if (!was) return;
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size === 1) { pos.current.x += e.clientX - was.x; pos.current.y += e.clientY - was.y; }
      else if (pinch.current.d > 0) setSize(clampSize((pinch.current.size * spread()) / pinch.current.d));
    },
    onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) { fingers.current.delete(e.pointerId); },
    onPointerCancel(e: React.PointerEvent<HTMLCanvasElement>) { fingers.current.delete(e.pointerId); },
    onWheel(e: React.WheelEvent<HTMLCanvasElement>) { setSize((s) => clampSize(s * Math.exp(-e.deltaY * 0.0015))); },
  };

  async function copyLink() {
    try { await navigator.clipboard.writeText(phone); setCopied(true); toast.success("Link copied", { description: "Open it on your phone." }); }
    catch { toast.error("The browser did not allow copying"); }
  }
  function useOwnKit() { history.replaceState(null, "", location.pathname); setLinked(null); setBadLink(false); }

  const ready = !!cast, capturing = mode !== "xr" || !!xr.current?.canCapture, xrNoCapture = mode === "xr" && !!xr.current && !xr.current.canCapture;
  const pill = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-black/55 px-4 text-sm font-medium text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
  const round = "grid size-12 place-items-center rounded-full bg-black/55 text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40";
  const slider = "h-11 w-full cursor-pointer accent-white";

  return (
    <>
      <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="relative h-[min(44svh,26rem)] overflow-hidden sm:h-[min(62svh,34rem)] bg-[#0b0a0a] lg:h-[calc(100svh-4rem)]" style={{ background: kit?.colors[0] }}>
          {mode === "setup" && <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />}
          {!ready && (
            <div className="absolute inset-0 grid place-content-center p-6 text-center" role="status">
              {castError ? <p className="max-w-sm text-base text-white">{castError}</p> : (
                <p className="flex items-center gap-2 rounded-full bg-black/55 px-4 py-2 text-sm text-white tabular-nums backdrop-blur-md"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Casting your logo in {NAMES[look].toLowerCase()} · {Math.round(progress * 100)}%</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
          <div>
            <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your logo,<br />in the room</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Point your phone at a desk, the floor or the street and your kit&apos;s logo stands there as a solid, glossy object. Turn it, size it, then take a photo or a short clip.</p>
          </div>

          {badLink && <p className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-200 ring-1 ring-amber-400/30">This link is not complete; part of it was probably cut off. Showing a kit from this browser instead.</p>}
          {linked ? (
            <div className="space-y-2 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10">
              <p className="text-sm font-medium">Kit from a link: {linked.kit.name}</p>
              <p className="text-[13px] leading-relaxed text-muted-foreground">Anyone can make a link like this; Lumeo has not checked who made it.</p>
              <button type="button" onClick={useOwnKit} className="text-sm font-medium underline underline-offset-2">Use a kit of mine instead</button>
            </div>
          ) : (
            <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={setId} align="end" className="h-11 w-full px-3 text-sm" /></div>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Finish</legend>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Finish">
              {FINISHES.map((f) => (
                <button key={f} type="button" role="radio" aria-checked={look === f} onClick={() => setLook(f)}
                  className={cn("h-11 rounded-full text-sm font-medium ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70", look === f ? "bg-foreground text-background ring-foreground" : "bg-white/[0.04] ring-white/10 hover:bg-white/[0.08]")}>{NAMES[f]}</button>
              ))}
            </div>
          </fieldset>

          {env.desk && (
            <div className="space-y-3 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10">
              <p className="text-sm font-medium">Scan it with your phone</p>
              <div className="mx-auto w-full max-w-64 rounded-lg bg-white p-2">
                {qr ? (
                  <svg viewBox={`0 0 ${qr.size + 2 * QUIET} ${qr.size + 2 * QUIET}`} className="block aspect-square w-full" role="img" aria-label="QR code that opens this kit on a phone">
                    <path d={qrPathD(qr)} fill="#0b0a0a" shapeRendering="crispEdges" />
                  </svg>
                ) : <div className="aspect-square w-full" />}
              </div>
              <p className="text-[13px] leading-relaxed text-muted-foreground">The room view is made for a phone. This code opens the same kit and finish there; the link carries the kit itself, so nothing is stored on a server.</p>
              <button type="button" disabled={!phone} onClick={copyLink} className="flex h-11 items-center gap-2 text-sm font-medium underline-offset-2 hover:underline disabled:opacity-50">{copied ? <LuCheck className="size-4" aria-hidden /> : <LuCopy className="size-4" aria-hidden />}{copied ? "Copied" : "Copy the link instead"}</button>
            </div>
          )}

          <div className="space-y-3">
            {env.xr && <Button className="h-12 w-full rounded-full text-base" disabled={!ready} onClick={placeInRoom}><LuCrosshair aria-hidden />Place it in the room</Button>}
            <Button variant={env.xr || env.desk ? "secondary" : "default"} className={cn("w-full rounded-full", env.xr || env.desk ? "h-11" : "h-12 text-base")} disabled={!ready} onClick={openCamera}><LuCamera aria-hidden />{env.xr ? "Camera view" : env.desk ? "Try it with the webcam" : "Open the camera"}</Button>
            <button type="button" disabled={!ready} onClick={() => begin("still")} className="h-11 w-full text-center text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50">Without the camera</button>
            <p className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground"><LuLock className="mt-0.5 size-3.5 shrink-0" aria-hidden />Your browser asks before it opens the camera. The picture stays on this device: nothing is uploaded, and photos and clips go straight to your share sheet or downloads.</p>
          </div>
        </div>
      </main>

      {/* Kept in the page (not display:none) so iPhones keep painting its frames. */}
      <video ref={video} muted playsInline aria-hidden="true" className="pointer-events-none fixed top-0 left-0 size-px opacity-0" />

      {mode !== "setup" && (
        <div ref={overlay} className={cn("fixed inset-0 z-[70] flex flex-col justify-between text-white select-none", mode === "xr" ? "bg-transparent" : "bg-black")} role="dialog" aria-modal="true" aria-label="Your logo in the room">
          {mode !== "xr" && <canvas ref={canvas} className="absolute inset-0 size-full touch-none" aria-label="Camera view with your logo. Drag to move it, pinch or scroll to size it." {...gestures} />}
          {flash > 0 && <div key={flash} className="pointer-events-none absolute inset-0 bg-white animate-out fade-out duration-300 [animation-fill-mode:forwards] motion-reduce:hidden" aria-hidden="true" />}

          <div className="relative flex items-start justify-between gap-3 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <button type="button" onClick={close} className={round} aria-label="Close"><LuX className="size-5" aria-hidden /></button>
            <p className="mt-1 max-w-[16rem] rounded-2xl bg-black/55 px-3.5 py-2 text-center text-[13px] leading-snug ring-1 ring-white/15 backdrop-blur-md" aria-live="polite">
              {mode === "xr" ? (placed ? "Tap another spot to move it. Walk round it to see its sides." : "Point at the floor or a table, then tap where your logo goes.") : env.coarse ? "Drag to move it, pinch to size it." : "Drag to move it, scroll to size it."}
            </p>
            {mode === "camera" && env.coarse ? <button type="button" onClick={recenter} className={round} aria-label="Bring the logo back to the middle"><LuCrosshair className="size-5" aria-hidden /></button> : <span className="size-12" />}
          </div>

          <div className="relative space-y-3 bg-gradient-to-t from-black/70 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {note && <p className="mx-auto max-w-md rounded-xl bg-black/65 p-3 text-[13px] leading-relaxed ring-1 ring-white/15">{note}</p>}
            {xrNoCapture && <p className="mx-auto max-w-md rounded-xl bg-black/65 p-3 text-[13px] leading-relaxed ring-1 ring-white/15">This phone keeps the camera picture away from the page in AR, so take a screenshot. For a photo or clip from Lumeo, close this and use the camera view.</p>}
            <div className="mx-auto grid max-w-md grid-cols-2 gap-x-4">
              <label className="text-xs font-medium">Size<input type="range" min={0.35} max={2.5} step={0.01} value={size} onChange={(e) => setSize(clampSize(+e.target.value))} className={slider} /></label>
              <label className="text-xs font-medium">Turn<input type="range" min={-1} max={1} step={0.01} value={turn} onChange={(e) => setTurn(clampTurn(+e.target.value))} className={slider} /></label>
            </div>
            <div className="mx-auto flex max-w-md items-center justify-center gap-8">
              {env.clips && capturing ? (
                <button type="button" onClick={() => (rec == null ? startRec() : void stopClip())} className={cn(round, rec != null && "bg-red-600 hover:bg-red-600")} aria-label={rec == null ? `Record a clip, up to ${CLIP_SECONDS} seconds` : "Stop recording"} aria-pressed={rec != null}>
                  {rec == null ? <LuVideo className="size-5" aria-hidden /> : <span className="text-xs font-semibold tabular-nums">{Math.ceil(CLIP_SECONDS - rec)}</span>}
                </button>
              ) : <span className="size-12" />}
              <button type="button" onClick={photo} disabled={!capturing || rec != null || (mode === "xr" && !placed)} aria-label="Take a photo"
                className="grid size-[4.5rem] place-items-center rounded-full ring-4 ring-white transition active:scale-95 focus-visible:outline-none focus-visible:ring-orange-400 disabled:opacity-40">
                <span className="size-14 rounded-full bg-white" />
              </button>
              <span className="size-12" />
            </div>
          </div>
        </div>
      )}

      {shot && (
        <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-5 bg-black/90 p-5 text-white" role="dialog" aria-modal="true" aria-label={shot.video ? "Your clip" : "Your photo"} onKeyDown={(e) => { if (e.key === "Escape") closeReview(); }}>
          {shot.video
            ? <video src={shot.url} className="max-h-[68svh] max-w-full rounded-xl" autoPlay loop muted playsInline controls />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={shot.url} alt="Your photo of the logo" className="max-h-[68svh] max-w-full rounded-xl object-contain" />}
          <div className="flex flex-wrap justify-center gap-3">
            <Button ref={firstAction} className="h-12 rounded-full px-6 text-base" onClick={send}>{canShareFile(shot.blob, shot.name) ? <LuShare2 aria-hidden /> : <LuDownload aria-hidden />}{canShareFile(shot.blob, shot.name) ? "Share or save" : "Download"}</Button>
            <Button variant="secondary" className="h-12 rounded-full px-6 text-base" onClick={closeReview}>{mode === "setup" ? "Done" : "Back to the camera"}</Button>
          </div>
        </div>
      )}
    </>
  );
}
