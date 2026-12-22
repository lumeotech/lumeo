"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LuCamera, LuCheck, LuDownload, LuImageUp, LuLink, LuLoaderCircle, LuPlus, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CREW_MAX, cleanCrew, cleanName, cleanRole, crewLink, FACE, NAME_MAX, readCrewLink, readTag, ROLE_MAX, tagPng, WALL_MAX } from "@/lib/crew";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { cleanGame, decodeGame, encodeGame, fitLogo } from "@/lib/game/link";
import { cn } from "@/lib/utils";
import type { Place } from "@/lib/wear";
import { slug } from "../export";
import { deliver } from "../ar/capture";
import { Pills } from "../live/Live";
import { logoPixels, openLogo } from "../play/piece";
import { drawHeader, drawPfp, drawWall, framed, openArt, PHOTO, pngOf, type Art, type CrewKit, type Member } from "./draw";

const VIEW = 640, PFP = 1024, LIVE = 360, MOST = 1600;
const MIDDLE: Place = { zoom: 1, x: 0, y: 0 };
const WALLS = [{ id: "16:9", name: "Wide", w: 1920, h: 1080 }, { id: "1:1", name: "Square", w: 1080, h: 1080 }] as const;
type WallId = (typeof WALLS)[number]["id"];
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; };

type From = { mode: "lead" } | { mode: "join"; kit: CrewKit; crew: string } | { mode: "broken" };

async function kitOf(c: KitChoice): Promise<CrewKit> {
  return { name: c.kit.name, logo: await openLogo(c.kit.logo.src), colors: c.kit.colors.map((x) => x.value), display: c.kit.type.display, body: c.kit.type.text, scene: c.kit.scene ?? null };
}

/** /crew: with nothing in the address, the lead starts a crew; a join link opens the same kit for a member. Photos are made in each person's browser. */
export default function Crew() {
  const [from, setFrom] = useState<From | null>(null);
  useEffect(() => {
    const want = readCrewLink(location.search, location.hash);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) return setFrom({ mode: "broken" });
      void openLogo(s.logo).then((logo) => setFrom({ mode: "join", crew: s.game.title, kit: { name: s.game.name, logo, colors: s.game.colors, display: s.game.display, body: s.game.body, scene: s.game.scene } }));
    } else if (want.kit) {
      const c = kitChoices(store()).find((k) => k.id === want.kit);
      if (!c) return setFrom({ mode: "broken" });
      void kitOf(c).then((kit) => setFrom({ mode: "join", kit, crew: want.crew || c.kit.name }));
    } else setFrom({ mode: "lead" });
  }, []);

  if (!from) return <div className="min-h-[70svh]" />;
  if (from.mode === "broken") {
    return (
      <div className="mx-auto max-w-xl py-24">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This crew link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied, or the kit only lives in the browser that made it. Ask your crew lead for the link again.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/crew">Start your own crew</a></Button>
      </div>
    );
  }
  return from.mode === "lead" ? <Lead /> : <Page kit={from.kit} crew={from.crew} join />;
}

function Lead() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [kit, setKit] = useState<{ id: string; kit: CrewKit } | null>(null);
  const [crew, setCrew] = useState("");
  const [packed, setPacked] = useState<{ id: string; bytes: Uint8Array } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const raw = store(), list = kitChoices(raw);
    setKits(list); setId(list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
  }, []);
  const choice = kits.find((k) => k.id === id) ?? null;
  useEffect(() => {
    if (!choice) return;
    let gone = false;
    void kitOf(choice).then((k) => {
      if (gone) return;
      setKit({ id: choice.id, kit: k });
      // An own kit travels inside the link, as /play's games do; a ready-made one by its id.
      if (choice.own) setPacked({ id: choice.id, bytes: fitLogo((side) => logoPixels(k.logo, side)).bytes });
    });
    return () => { gone = true; };
  }, [choice]);

  const name = cleanCrew(crew) || choice?.kit.name || "";
  let link = "";
  if (choice && typeof location !== "undefined") {
    if (!choice.own) link = crewLink(location.origin, { id: choice.id, crew: cleanCrew(crew) });
    else if (packed?.id === choice.id) {
      const game = cleanGame({ name: choice.kit.name, title: name, message: "", url: "", colors: choice.kit.colors.map((x) => x.value), display: choice.kit.type.display, body: choice.kit.type.text, scene: choice.kit.scene ?? null });
      if (game) link = crewLink(location.origin, { packed: encodeGame(game, packed.bytes) });
    }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Join link copied", { description: "Post it in the team chat. Everyone makes their picture from it." }); }
    catch { toast.error("The browser did not allow copying."); }
  }

  const start = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
      <div className="space-y-2"><p className="text-sm font-medium">Kit</p><KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => { setId(v); setCopied(false); }} className="h-11 w-full px-3 text-sm" /></div>
      <div className="space-y-2"><Label htmlFor="crew-name">Crew name</Label><Input id="crew-name" className="h-11" maxLength={CREW_MAX} value={crew} placeholder={choice?.kit.name ? `${choice.kit.name} team` : "The team"} onChange={(e) => { setCrew(e.target.value); setCopied(false); }} /></div>
      <Button className="h-11 rounded-full px-5 sm:col-span-2 lg:col-span-1" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the join link"}</Button>
    </div>
  );
  return kit ? <Page kit={kit.kit} crew={name} start={start} /> : <div className="min-h-[70svh]" />;
}

function Page({ kit, crew, join = false, start }: { kit: CrewKit; crew: string; join?: boolean; start?: React.ReactNode }) {
  const [art, setArt] = useState<Art | null>(null);
  const [wall, setWall] = useState<(Member & { key: number })[]>([]);
  useEffect(() => { let gone = false; void openArt(kit).then((a) => { if (!gone) setArt(a); }); return () => { gone = true; }; }, [kit]);

  return (
    <div className={cn("transition-opacity duration-500", !art && "opacity-0")}>
      <section className="max-w-3xl">
        <h1 className="font-heading text-5xl leading-[0.95] font-extrabold tracking-[-0.04em] text-balance break-words sm:text-7xl">{join ? <>Join {crew}.</> : <>One team.</>}<br /><span className="text-sunset-live">One look.</span></h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          {join
            ? `Take a photo and you come out in ${kit.name}'s colors, light and ring, framed the same as everyone else on the crew. It is made in this browser, so your photo is not uploaded.`
            : "Send your team one link. Each person takes a photo and comes out in your brand's colors, light and ring, framed the same way, so the whole crew can switch profile pictures on the same day. Photos are made in each person's browser and never uploaded."}
        </p>
      </section>
      {start && <section className="mt-10 rounded-3xl bg-white/[0.03] p-5 ring-1 ring-white/10 sm:p-6"><h2 className="mb-5 font-heading text-xl font-bold">1. Start the crew</h2>{start}</section>}
      {art && <Photo kit={kit} art={art} crew={crew} step={start ? 2 : 1} onWall={(m) => setWall((w) => [...w, { ...m, key: Date.now() }].slice(0, WALL_MAX))} />}
      {art && <Wall kit={kit} art={art} crew={crew} join={join} step={start ? 3 : 2} wall={wall} setWall={setWall} />}
      <section className="mt-24 border-t border-white/10 pt-8 text-sm text-muted-foreground">
        <p className="max-w-2xl">Each picture is drawn in the browser of the person making it. Lumeo stores no photos, names or crews, and the join link carries only the kit and the crew&apos;s name. {join && "Anyone can make a crew link; Lumeo has not checked who made this one."} <Link href="/studio" className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">Make a kit for your brand</Link></p>
      </section>
    </div>
  );
}

function Photo({ kit, art, crew, step, onWall }: { kit: CrewKit; art: Art; crew: string; step: number; onWall: (m: Member) => void }) {
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [place, setPlace] = useState(MIDDLE);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const view = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null), input = useRef<HTMLInputElement>(null), grab = useRef<{ x: number; y: number; from: Place } | null>(null);

  useEffect(() => () => { for (const t of stream?.getTracks() ?? []) t.stop(); }, [stream]);

  // The circle: the live camera, graded every frame, or the photo taken, graded once per move.
  useEffect(() => {
    const c = view.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    if (stream) {
      let raf = 0;
      const frame = () => {
        const v = video.current;
        if (v && v.videoWidth) drawPfp(ctx, VIEW, framed(v, { zoom: place.zoom, x: 0, y: 0 }, LIVE, art.lut, true, v.videoWidth, v.videoHeight), kit, art);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      return () => cancelAnimationFrame(raf);
    }
    drawPfp(ctx, VIEW, src ? framed(src, place, Math.round(VIEW * PHOTO), art.lut) : null, kit, art);
  }, [stream, src, place, kit, art]);

  async function camera() {
    if (!navigator.mediaDevices?.getUserMedia) return void toast.error("This browser does not let pages use its camera here.", { description: "Upload a photo instead." });
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } } });
      setPlace(MIDDLE); setStream(s);
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = s; void video.current.play().catch(() => {}); } });
    } catch (e) {
      const n = (e as Error).name, blocked = n === "NotAllowedError" || n === "SecurityError", busy = n === "NotReadableError" || n === "AbortError";
      toast.error(blocked ? "The camera is blocked for this page" : busy ? "The camera is busy" : "No camera was found", { description: blocked ? "Allow it from the address bar, or upload a photo instead." : busy ? "Close other apps or tabs using it and try again, or upload a photo." : "Upload a photo instead." });
    }
  }
  function stop() { for (const t of stream?.getTracks() ?? []) t.stop(); setStream(null); setCount(null); }
  function shoot() {
    let n = 3;
    setCount(n);
    const tick = setInterval(() => {
      n -= 1;
      if (n > 0) return setCount(n);
      clearInterval(tick);
      const v = video.current;
      if (!v?.videoWidth) return setCount(null);
      // Kept as the camera showed it (mirrored), so it looks the way it did a second ago.
      const [c, ctx] = sheet(v.videoWidth, v.videoHeight);
      ctx.translate(c.width, 0); ctx.scale(-1, 1); ctx.drawImage(v, 0, 0);
      setSrc(c); setPlace({ zoom: place.zoom, x: 0, y: 0 }); stop();
    }, 1000);
  }
  async function take(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 15_000_000) return void toast.error("Use a PNG, JPG or WebP under 15 MB.");
    try {
      const img = await createImageBitmap(file), k = Math.min(1, MOST / Math.max(img.width, img.height)), [c, ctx] = sheet(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
      ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, c.width, c.height); img.close();
      stop(); setSrc(c); setPlace(MIDDLE);
    } catch { toast.error("That picture could not be read."); }
  }
  const move = (dx: number, dy: number, from = place) => {
    if (!src) return;
    const box = 1, k = (box / Math.min(src.width, src.height)) * from.zoom, roomX = (src.width * k - box) / 2, roomY = (src.height * k - box) / 2;
    const to = (v: number, d: number, room: number) => (room < 0.001 ? 0 : Math.max(-1, Math.min(1, v + d / room)));
    setPlace({ ...from, x: to(from.x, dx, roomX), y: to(from.y, dy, roomY) });
  };

  const who = cleanName(name), what = cleanRole(role), file = `${slug(who || "me")}-${slug(crew || kit.name)}`;
  const pfp = () => { const [c, ctx] = sheet(PFP, PFP); drawPfp(ctx, PFP, framed(src!, place, Math.round(PFP * PHOTO), art.lut), kit, art); return c; };
  async function save(id: string, make: () => Promise<{ blob: Blob; name: string }>) {
    setBusy(id);
    await new Promise((ok) => setTimeout(ok, 30)); // the button shows it is working before the picture is drawn
    try { const f = await make(); if ((await deliver(f.blob, f.name)) === "saved") toast.success("Downloaded", { description: f.name }); }
    catch (e) { toast.error((e as Error).message || "The picture could not be made."); }
    finally { setBusy(null); }
  }
  const savePfp = () => save("pfp", async () => {
    const png = new Uint8Array(await (await pngOf(pfp())).arrayBuffer());
    return { blob: new Blob([tagPng(png, { name: who, role: what, crew })], { type: "image/png" }), name: `${file}-pfp.png` };
  });
  const saveHeader = () => save("header", async () => {
    const [c, ctx] = sheet(1500, 500);
    drawHeader(ctx, crew, [who, what].filter(Boolean).join(" · ") || kit.name, kit, art, []);
    return { blob: await pngOf(c), name: `${file}-x-header.png` };
  });
  const spin = (id: string, icon: React.ReactNode) => (busy === id ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : icon);
  const guide = { left: `${(50 - PHOTO * 50) + FACE.cx * PHOTO * 100 - FACE.rx * PHOTO * 100}%`, top: `${(50 - PHOTO * 50) + FACE.cy * PHOTO * 100 - FACE.ry * PHOTO * 100}%`, width: `${FACE.rx * 2 * PHOTO * 100}%`, height: `${FACE.ry * 2 * PHOTO * 100}%` };

  return (
    <section className="mt-16 grid items-start gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
      <div className="relative mx-auto w-full max-w-[min(460px,84vw)]">
        <canvas ref={view} width={VIEW} height={VIEW} role="img" tabIndex={src && !stream ? 0 : -1}
          aria-label={stream ? "Your camera, in the crew's style" : src ? "Your profile picture. Drag, or use the arrow keys, to move the photo" : "The crew's frame, waiting for your photo"}
          onPointerDown={(e) => { if (!src || stream) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, from: place }; }}
          onPointerMove={(e) => { const g = grab.current, w = e.currentTarget.clientWidth * PHOTO; if (g) move((e.clientX - g.x) / w, (e.clientY - g.y) / w, g.from); }}
          onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}
          onKeyDown={(e) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]; if (d && src && !stream) { e.preventDefault(); move(d[0] / 40, d[1] / 40); } }}
          className={cn("block aspect-square w-full rounded-full outline-none focus-visible:ring-4 focus-visible:ring-orange-400/60", src && !stream && "cursor-grab touch-none active:cursor-grabbing")} />
        {/* Where the face goes: the same for every member, so the wall lines up. */}
        {(stream || !src) && <div aria-hidden className="pointer-events-none absolute rounded-[50%] border-2 border-dashed border-white/70" style={guide} />}
        {count !== null && <p className="pointer-events-none absolute inset-0 grid place-content-center font-heading text-8xl font-extrabold text-white [text-shadow:0_2px_12px_rgba(0,0,0,0.6)]" aria-live="assertive">{count}</p>}
        <video ref={video} muted playsInline className="sr-only" aria-hidden />
      </div>
      <div className="space-y-6">
        <div>
          <h2 className="font-heading text-3xl leading-none font-extrabold tracking-[-0.03em] sm:text-4xl">{step}. Your photo</h2>
          <p className="mt-3 max-w-md text-muted-foreground">{stream ? "Put your face in the dashed oval, look at the camera, then take it. You get three seconds." : "Use the camera or a photo you have, with your face in the dashed oval. The page grades it in the kit's colors and puts the ring round it."}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {stream ? (
            <>
              <Button className="h-12 rounded-full px-6 text-base" disabled={count !== null} onClick={shoot}><LuCamera aria-hidden />Take it</Button>
              <Button variant="secondary" className="h-12 rounded-full px-6 text-base" onClick={stop}>Cancel</Button>
            </>
          ) : (
            <>
              <Button variant={src ? "secondary" : "default"} className="h-12 rounded-full px-6 text-base" onClick={camera}><LuCamera aria-hidden />{src ? "Take another" : "Use the camera"}</Button>
              <Button variant="secondary" className="h-12 rounded-full px-6 text-base" onClick={() => input.current?.click()}><LuImageUp aria-hidden />Upload a photo</Button>
            </>
          )}
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Your photo (PNG, JPG or WebP)" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {(src || stream) && (
          <label className="flex max-w-sm items-center gap-4 text-sm text-muted-foreground">Size
            <input type="range" min={1} max={2.5} step={0.01} value={place.zoom} onChange={(e) => setPlace({ ...place, zoom: +e.target.value })} className="h-11 flex-1 accent-orange-500" />
          </label>
        )}
        <div className="grid max-w-md gap-4 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="crew-you">Your name</Label><Input id="crew-you" className="h-11" maxLength={NAME_MAX} value={name} placeholder="Sam" onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="crew-role">Role</Label><Input id="crew-role" className="h-11" maxLength={ROLE_MAX} value={role} placeholder="Community" onChange={(e) => setRole(e.target.value)} /></div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button className="h-12 rounded-full px-6 text-base" disabled={!src || !!stream || !!busy} onClick={() => void savePfp()}>{spin("pfp", <LuDownload aria-hidden />)}Profile picture</Button>
          <Button variant="secondary" className="h-12 rounded-full px-6 text-base" disabled={!!busy} onClick={() => void saveHeader()}>{spin("header", <LuDownload aria-hidden />)}X header</Button>
          <Button variant="secondary" className="h-12 rounded-full px-6 text-base" disabled={!src || !!stream} onClick={() => { onWall({ pic: pfp(), name: who, role: what }); toast.success("On the team wall"); }}><LuPlus aria-hidden />Add to the wall</Button>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">The profile picture is a {PFP} × {PFP} PNG with the ring inside the circle X shows. Send that file to your crew lead as a file, not as a photo, and your name and role go with it onto the team wall.</p>
      </div>
    </section>
  );
}

function Wall({ kit, art, crew, join, step, wall, setWall }: { kit: CrewKit; art: Art; crew: string; join: boolean; step: number; wall: (Member & { key: number })[]; setWall: React.Dispatch<React.SetStateAction<(Member & { key: number })[]>> }) {
  const [format, setFormat] = useState<WallId>("16:9");
  const [busy, setBusy] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const view = useRef<HTMLCanvasElement>(null), input = useRef<HTMLInputElement>(null);
  const size = WALLS.find((w) => w.id === format)!;
  useEffect(() => { const c = view.current; if (c) drawWall(c.getContext("2d")!, size.w, size.h, crew, kit, art, wall); }, [wall, size, crew, kit, art]);

  async function add(files: FileList | null | undefined) {
    const list = [...(files ?? [])].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type) && f.size <= 15_000_000);
    if (!list.length) return void toast.error("Use the PNG files your crew sent you.");
    const added = await Promise.all(list.map(async (f, i) => {
      try {
        const tag = f.type === "image/png" ? readTag(new Uint8Array(await f.arrayBuffer())) : null;
        return { pic: await createImageBitmap(f), name: tag?.name || cleanName(f.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " ").replace(/\s*pfp$/i, "")), role: tag?.role ?? "", key: Date.now() + i };
      } catch { return null; }
    }));
    setWall((w) => [...w, ...added.filter((x) => x !== null)].slice(0, WALL_MAX));
  }
  const edit = (key: number, part: Partial<Member>) => setWall((w) => w.map((m) => (m.key === key ? { ...m, ...part } : m)));
  async function save(id: string, make: () => Promise<{ blob: Blob; name: string }>) {
    setBusy(id);
    try { const f = await make(); if ((await deliver(f.blob, f.name)) === "saved") toast.success("Downloaded", { description: f.name }); }
    catch (e) { toast.error((e as Error).message || "The picture could not be made."); }
    finally { setBusy(null); }
  }
  const team = slug(crew || kit.name);

  return (
    <section className="pt-24">
      <h2 className="font-heading text-3xl leading-none font-extrabold tracking-[-0.03em] sm:text-4xl">{step}. The team wall</h2>
      <p className="mt-3 max-w-xl text-muted-foreground">{join ? "Your crew lead builds this from everyone's profile pictures. You can make one too: drop the PNGs here." : "Drop in the profile pictures your crew sends you. Names and roles come in with them; fix any here."} Up to {WALL_MAX} people.</p>
      <div className="mt-8 grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files); }}
          className={cn("overflow-hidden rounded-2xl ring-1 ring-white/15 transition", over && "ring-4 ring-orange-400")}>
          <canvas ref={view} width={size.w} height={size.h} role="img" aria-label={`The team wall, ${size.name.toLowerCase()}, with ${wall.length} ${wall.length === 1 ? "person" : "people"}`} className={cn("block w-full", format === "1:1" && "mx-auto max-w-[min(100%,36rem)]")} />
        </div>
        <div className="space-y-5">
          <Button variant="secondary" className="h-11 w-full rounded-full" disabled={wall.length >= WALL_MAX} onClick={() => input.current?.click()}><LuImageUp aria-hidden />Add profile pictures</Button>
          <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Profile pictures (PNG)" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
          {wall.length > 0 && (
            <ul className="space-y-2" aria-label="People on the wall">
              {wall.map((m, i) => (
                <li key={m.key} className="flex items-center gap-2">
                  <Input aria-label={`Name ${i + 1}`} className="h-11 min-w-0" maxLength={NAME_MAX} value={m.name} placeholder="Name" onChange={(e) => edit(m.key, { name: e.target.value })} />
                  <Input aria-label={`Role ${i + 1}`} className="h-11 min-w-0" maxLength={ROLE_MAX} value={m.role} placeholder="Role" onChange={(e) => edit(m.key, { role: e.target.value })} />
                  <Button variant="ghost" size="icon" className="size-11 shrink-0 rounded-full" aria-label={`Take ${m.name || `person ${i + 1}`} off the wall`} onClick={() => setWall((w) => w.filter((x) => x.key !== m.key))}><LuX aria-hidden /></Button>
                </li>
              ))}
            </ul>
          )}
          <Pills label="Wall size" value={format} options={WALLS.map((w) => [w.id, w.name] as const)} onChange={setFormat} />
          <div className="grid gap-2">
            <Button className="h-11 rounded-full" disabled={!wall.length || !!busy} onClick={() => void save("wall", async () => { const [c, ctx] = sheet(size.w, size.h); drawWall(ctx, size.w, size.h, crew, kit, art, wall); return { blob: await pngOf(c), name: `${team}-wall-${size.id.replace(":", "x")}.png` }; })}>{busy === "wall" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}Team wall</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!wall.length || !!busy} onClick={() => void save("header", async () => { const [c, ctx] = sheet(1500, 500); drawHeader(ctx, crew, wall.map((m) => cleanName(m.name)).filter(Boolean).join(" · "), kit, art, wall.map((m) => m.pic)); return { blob: await pngOf(c), name: `${team}-x-header.png` }; })}>{busy === "header" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}Team X header</Button>
          </div>
          <p className="text-sm text-muted-foreground">The wide wall is 1920 × 1080 for a post, the square one 1080 × 1080. The team header is 1500 × 500 with everyone&apos;s face, for each of you to put on X.</p>
        </div>
      </div>
    </section>
  );
}
