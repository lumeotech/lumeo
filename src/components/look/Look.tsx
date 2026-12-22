"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LuArrowRight, LuDownload, LuImageUp, LuLoaderCircle, LuPlay, LuSquareDashed, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cleanShot, compareLine, firstLook, labels, LABEL, LOOK_FIX, LOOK_HANDOFF, LOOK_STATE, orderLine, pickFix, placeShot, verdict, type Box, type Known, type LookFix, type Region, type Shot } from "@/lib/look";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { CARD_H, CARD_W, drawCard } from "./card";

type Open = { a: Shot | null; b: Shot | null };
type Side = "a" | "b";
type Result = { img: HTMLImageElement; regions: Region[]; faces: number | null };
type Mark = "logo" | "button";

const GLANCE_MS = 3000;
const ANALYSE_SIDE = 720;
const UPLOAD_SIDE = 1600;

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture could not be opened.")); i.src = src; });

type FaceFinder = { detect: (s: CanvasImageSource) => Promise<{ boundingBox: DOMRectReadOnly }[]> };
/** Faces, where the browser has a face finder built in (the Shape Detection API). Null where it has none. */
async function facesIn(img: HTMLImageElement): Promise<Box[] | null> {
  const F = (globalThis as unknown as { FaceDetector?: new (o: object) => FaceFinder }).FaceDetector;
  if (!F) return null;
  try {
    const found = await new F({ fastMode: true, maxDetectedFaces: 4 }).detect(img);
    return found.map(({ boundingBox: b }) => ({ x: b.x / img.naturalWidth, y: b.y / img.naturalHeight, w: b.width / img.naturalWidth, h: b.height / img.naturalHeight }));
  } catch { return null; }
}

async function analyse(shot: Shot): Promise<Result> {
  const img = await loadImage(shot.src), k = Math.min(1, ANALYSE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
  const faces = await facesIn(img), px = ctx.getImageData(0, 0, c.width, c.height);
  const known: Known[] = [...shot.known, ...(faces ?? []).map((box) => ({ role: "face" as const, box }))];
  return { img, regions: firstLook({ w: px.width, h: px.height, rgba: px.data }, known).regions, faces: faces ? faces.length : null };
}

/** An upload as a shot: drawn on white at most 1600 px on its long side, kept as a JPEG data URL. */
async function shotFromFile(file: File): Promise<Shot> {
  if (!file.type.startsWith("image/")) throw new Error("That file is not a picture. Use a PNG, JPEG or WebP.");
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url), k = Math.min(1, UPLOAD_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    return { src: c.toDataURL("image/jpeg", 0.9), w: c.width, h: c.height, name: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 60) || "Post", known: [], paints: null, design: null, frame: null };
  } finally { URL.revokeObjectURL(url); }
}

export default function Look({ header, footer }: { header: React.ReactNode; footer: React.ReactNode }) {
  const [open, setOpen] = useState<Open>({ a: null, b: null });
  const [results, setResults] = useState<{ a: Result | null; b: Result | null }>({ a: null, b: null });
  const [glance, setGlance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // What was open in this tab, then a frame sent from /design.
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    let o: Open = { a: null, b: null };
    try {
      const raw = JSON.parse(sessionStorage.getItem(LOOK_STATE) ?? "null") as Open | null;
      if (raw) o = { a: cleanShot(raw.a), b: cleanShot(raw.b) };
      const sent = cleanShot(JSON.parse(sessionStorage.getItem(LOOK_HANDOFF) ?? "null"));
      sessionStorage.removeItem(LOOK_HANDOFF);
      if (sent) o = placeShot(o, sent);
    } catch { /* storage blocked */ }
    setOpen(o); setStarted(true);
  }, []);
  useEffect(() => {
    if (!started) return;
    try { sessionStorage.setItem(LOOK_STATE, JSON.stringify(open)); } catch { /* too big for this tab's storage: kept until the page closes */ }
  }, [open, started]);
  useEffect(() => {
    let gone = false;
    for (const side of ["a", "b"] as const) {
      const s = open[side];
      if (!s) { setResults((r) => ({ ...r, [side]: null })); continue; }
      analyse(s).then((res) => { if (!gone) setResults((r) => ({ ...r, [side]: res })); }, (e) => toast.error((e as Error).message));
    }
    return () => { gone = true; };
  }, [open]);

  const setSide = (side: Side, s: Shot | null) => setOpen((o) => (side === "a" && !s ? { a: o.b, b: null } : { ...o, [side]: s }));
  async function upload(side: Side, file: File | undefined) {
    if (!file) return;
    try { const s = await shotFromFile(file); setOpen((o) => ({ ...o, [side]: s })); }
    catch (e) { toast.error((e as Error).message); }
  }

  function play() {
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = now - t0;
      if (t > GLANCE_MS + 700) return setGlance(null);
      setGlance(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  async function saveCard() {
    const sides = (["a", "b"] as const).flatMap((s) => (open[s] && results[s] ? [{ shot: open[s]!, res: results[s]! }] : []));
    if (!sides.length || busy) return;
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      c.width = CARD_W; c.height = CARD_H;
      const font = heading.current ? getComputedStyle(heading.current).fontFamily : "system-ui, sans-serif";
      await document.fonts.ready;
      const two = sides.length === 2, moved = two ? compareLine(sides[0].res.regions, sides[1].res.regions) : "";
      drawCard(c.getContext("2d")!, sides.map(({ shot, res }, i) => ({ title: two ? (i ? "After" : "Before") : shot.name, img: res.img, w: shot.w, h: shot.h, regions: res.regions })),
        "What people see first", moved || orderLine(sides[sides.length - 1].res.regions) || "Nothing stands out yet", font);
      const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the picture."))), "image/png"));
      await deliver(blob, `${slug(sides[sides.length - 1].shot.name) || "post"}-first-look.png`);
    } catch (e) { toast.error((e as Error).message || "The card could not be made."); }
    finally { setBusy(false); }
  }

  const any = !!open.a, both = !!(open.a && open.b);
  return (
    <>
      {header}
      <main className="mx-auto max-w-6xl px-5 pt-10 pb-20 sm:px-8 sm:pt-14">
        <div className="max-w-3xl">
          <p className="font-mono text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">First look</p>
          <h1 ref={heading} className="mt-3 font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em] sm:text-6xl">What do people<br />see first?</h1>
          <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            Drop in a post, or send a frame from Design. Lumeo estimates the order the eye moves through it, from contrast, color, type size, edges, faces and where things sit, and says when your logo or your button is buried.
            {" "}<strong className="font-semibold text-foreground">It is a model of attention, not eye tracking.</strong>
          </p>
        </div>

        {!any && started && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <Drop onFile={(f) => void upload("a", f)} title="Upload a post" sub="PNG, JPEG or WebP. It stays in this browser." />
            <a href="/design" className="group flex min-h-44 flex-col justify-between rounded-2xl bg-secondary/60 p-6 ring-1 ring-white/10 transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <span className="font-heading text-xl font-bold">Check a frame from Design</span>
              <span className="flex items-end justify-between gap-4 text-sm text-muted-foreground">
                <span>Open the frame, then choose First look in the Export tab or its right-click menu. Lumeo already knows where its headline, logo and button are.</span>
                <LuArrowRight aria-hidden className="size-5 shrink-0 transition group-hover:translate-x-0.5" />
              </span>
            </a>
          </div>
        )}

        {any && (
          <>
            <div className="mt-10 flex flex-wrap items-center gap-2">
              <Button className="h-11 rounded-full px-5" onClick={play} disabled={glance !== null}><LuPlay aria-hidden />Play the first glance</Button>
              <Button variant="secondary" className="h-11 rounded-full px-5" onClick={() => void saveCard()} disabled={busy || !results.a}>
                {busy ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuDownload aria-hidden />}{both ? "Save the before/after card" : "Save the card"}
              </Button>
              <p className="text-[13px] text-muted-foreground" aria-live="polite">{glance !== null ? "Revealing in the estimated order…" : both ? "A 1920x1080 PNG with both versions." : "Add a second version to compare them side by side."}</p>
            </div>
            <div className={cn("mt-6 grid gap-6", "lg:grid-cols-2")}>
              <Panel side="a" title={both ? "Before" : "Your post"} shot={open.a!} result={results.a} glance={glance} onShot={(s) => setSide("a", s)} />
              {open.b ? <Panel side="b" title="After" shot={open.b} result={results.b} glance={glance} onShot={(s) => setSide("b", s)} />
                : <Drop onFile={(f) => void upload("b", f)} title="Add a second version" sub={open.a?.frame ? "Upload one, or apply the fix in Design and send the frame here again: it lands on this side." : "Upload another take of the same post to see which one gets read the way you want."} tall />}
            </div>
            {both && results.a && results.b && compareLine(results.a.regions, results.b.regions) && (
              <p className="mt-6 font-heading text-2xl font-bold">{compareLine(results.a.regions, results.b.regions)}</p>
            )}
          </>
        )}

        <section className="mt-16 max-w-3xl border-t border-white/10 pt-8">
          <h2 className="font-heading text-xl font-bold">How the estimate is made</h2>
          <ul className="mt-4 space-y-2 text-[15px] leading-relaxed text-muted-foreground">
            <li>Each part of the picture is scored for how much it differs from what is around it in lightness and color, how much fine detail and edge it has, and how close it sits to the middle, where the eye tends to land first.</li>
            <li>Words from Design are also scored by their type size. Faces count extra, where your browser has a face finder built in{results.a?.faces === null ? " (this one does not, so faces are not counted here)" : ""}.</li>
            <li>It runs in this browser; the picture is not uploaded. It cannot know your audience, the feed around the post or what people came for. Read it as a second pair of eyes, not a measurement.</li>
          </ul>
        </section>
      </main>
      {footer}
    </>
  );
}

function Drop({ onFile, title, sub, tall }: { onFile: (f: File | undefined) => void; title: string; sub: string; tall?: boolean }) {
  const [over, setOver] = useState(false);
  return (
    <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files[0]); }}
      className={cn("flex cursor-pointer flex-col justify-between gap-6 rounded-2xl border-2 border-dashed p-6 transition focus-within:ring-2 focus-within:ring-ring", tall ? "min-h-72" : "min-h-44", over ? "border-orange-300 bg-orange-300/5" : "border-white/15 hover:border-white/30")}>
      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <span className="flex items-center gap-3 font-heading text-xl font-bold"><LuImageUp aria-hidden className="size-6 text-orange-300" />{title}</span>
      <span className="text-sm text-muted-foreground">{sub}</span>
    </label>
  );
}

function Panel({ side, title, shot, result, glance, onShot }: { side: Side; title: string; shot: Shot; result: Result | null; glance: number | null; onShot: (s: Shot | null) => void }) {
  const [marking, setMarking] = useState<Mark | null>(null);
  const regions = result?.regions ?? [], names = labels(regions), v = result ? verdict(regions, !!shot.frame) : null, fix = result ? pickFix(regions, shot.paints) : null;
  const reveal = glance === null || !regions.length ? null : Math.min(regions.length, Math.floor(glance / (GLANCE_MS / regions.length)) + 1);
  const mark = (role: Mark, box: Box) => { onShot({ ...shot, known: [...shot.known.filter((k) => k.role !== role), { role, box }] }); setMarking(null); };

  function applyInDesign() {
    if (!fix) return;
    const sent: LookFix = { design: shot.design, frame: shot.frame, say: fix.say };
    try { sessionStorage.setItem(LOOK_FIX, JSON.stringify(sent)); } catch { return void toast.error("This browser blocked the hand-over. Say it in Design's Talk to edit instead: " + fix.say); }
    location.href = shot.design ? `/design?d=${encodeURIComponent(shot.design)}` : "/design";
  }

  return (
    <section aria-labelledby={`look-${side}`} className="min-w-0 rounded-2xl bg-secondary/40 p-4 ring-1 ring-white/10 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={`look-${side}`} className="min-w-0 truncate"><span className="font-mono text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">{title}</span> <span className="ml-1 text-sm">{shot.name}</span></h2>
        <button type="button" aria-label={`Remove ${title.toLowerCase()}`} onClick={() => onShot(null)} className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-white/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"><LuX aria-hidden className="size-5" /></button>
      </div>
      <Picture shot={shot} regions={regions} reveal={reveal} marking={marking} onMark={mark} ready={!!result} />

      {result && (
        <div className="mt-4 space-y-4">
          {regions.length ? (
            <ol className="space-y-1.5" aria-label="Estimated order">
              {regions.map((r, i) => (
                <li key={i} className="flex min-h-11 items-center gap-3 text-[15px]">
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-md font-mono text-sm font-bold text-[#101014]", r.rank <= 3 ? "bg-[#FFB627]" : "bg-white")}>{r.rank}</span>
                  <span className="min-w-0 flex-1 truncate">{names[i]}</span>
                  {r.role === "spot" && !shot.frame && (
                    <span className="flex shrink-0 gap-1">
                      {(["logo", "button"] as const).map((role) => (
                        <button key={role} type="button" onClick={() => mark(role, r.box)} className="h-9 rounded-full px-3 text-xs text-muted-foreground ring-1 ring-white/15 transition hover:text-foreground hover:ring-white/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">This is the {role}</button>
                      ))}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ) : <p className="text-[15px] text-muted-foreground">Nothing in this picture stands out from the rest, so there is no order to show.</p>}

          {v?.line && <p className={cn("text-[15px] leading-relaxed", v.late.length ? "text-amber-200" : "text-foreground")}>{v.line}</p>}

          {fix && (
            <div className="rounded-xl bg-background/60 p-4 ring-1 ring-white/10">
              <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">One fix</p>
              <p className="mt-1.5 text-[15px] leading-relaxed">{fix.advice}</p>
              {shot.frame
                ? <Button className="mt-3 h-11 rounded-full px-5" onClick={applyInDesign}>Apply it in Design<LuArrowRight aria-hidden /></Button>
                : <p className="mt-2 text-[13px] text-muted-foreground">Make the change where the post was made, then upload the new version as the after.</p>}
              {shot.frame && <p className="mt-2 text-[13px] text-muted-foreground">Design makes it with Talk to edit (&ldquo;{fix.say}&rdquo;) and keeps every brand check the frame passes.</p>}
            </div>
          )}

          {!shot.frame && (
            <div className="flex flex-wrap items-center gap-2">
              {(["logo", "button"] as const).map((role) => (
                <Button key={role} variant={marking === role ? "default" : "secondary"} className="h-11 rounded-full px-4" aria-pressed={marking === role} onClick={() => setMarking(marking === role ? null : role)}>
                  <LuSquareDashed aria-hidden />{shot.known.some((k) => k.role === role) ? `Mark the ${role} again` : `Mark the ${role}`}
                </Button>
              ))}
              <p className="w-full text-[13px] text-muted-foreground" aria-live="polite">{marking ? `Drag a box around the ${marking} on the picture.` : "Not in the list? Mark it, and it is ranked with the rest."}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** The post with its numbered regions over it. During the first glance a dark veil lifts off one region at a time. */
function Picture({ shot, regions, reveal, marking, onMark, ready }: { shot: Shot; regions: Region[]; reveal: number | null; marking: Mark | null; onMark: (role: Mark, b: Box) => void; ready: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const rect = (d: NonNullable<typeof draft>): Box => ({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) });
  const shown = reveal === null ? regions : regions.slice(0, reveal);
  const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
  const veil = useId();

  return (
    <div ref={box} className={cn("relative mx-auto w-full rounded-lg bg-black", marking && "cursor-crosshair touch-none")} style={{ aspectRatio: `${shot.w} / ${shot.h}`, maxHeight: "70svh", maxWidth: `calc(70svh * ${shot.w / shot.h})` }}
      onPointerDown={marking ? (e) => { const p = at(e); e.currentTarget.setPointerCapture(e.pointerId); setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); } : undefined}
      onPointerMove={marking && draft ? (e) => { const p = at(e); setDraft({ ...draft, x1: p.x, y1: p.y }); } : undefined}
      onPointerUp={marking && draft ? () => { const b = rect(draft); setDraft(null); if (b.w > 0.02 && b.h > 0.02) onMark(marking, b); } : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shot.src} alt={`${shot.name}, with the estimated order of attention marked`} className="absolute inset-0 size-full rounded-lg select-none" draggable={false} />
      {reveal !== null && (
        <svg className="absolute inset-0 size-full overflow-hidden rounded-lg" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
          <defs><mask id={veil}><rect width="1" height="1" fill="white" />{shown.map((r, i) => <rect key={i} x={r.box.x} y={r.box.y} width={r.box.w} height={r.box.h} fill="black" />)}</mask></defs>
          <rect width="1" height="1" fill="rgba(6,6,8,0.82)" mask={`url(#${veil})`} />
        </svg>
      )}
      {!marking && shown.map((r) => (
        <div key={r.rank} className="pointer-events-none absolute rounded-[3px]"
          style={{ left: pct(r.box.x), top: pct(r.box.y), width: pct(r.box.w), height: pct(r.box.h), outline: `2px ${r.rank <= 3 ? "solid #FFB627" : "dashed #FFFFFF"}`, boxShadow: "0 0 0 3px rgba(0,0,0,0.75), inset 0 0 0 1px rgba(0,0,0,0.75)" }}>
          <span className={cn("absolute top-0 grid size-7", r.box.x > 0.07 ? "right-full mr-1.5" : "left-0 -translate-x-1/2 -translate-y-1/2", "place-items-center rounded-md font-mono text-sm font-bold text-[#101014] ring-1 ring-black/80", r.rank <= 3 ? "bg-[#FFB627]" : "bg-white")}>{r.rank}</span>
        </div>
      ))}
      {marking && shot.known.filter((k) => k.role === "logo" || k.role === "button").map((k) => (
        <div key={k.role} className="pointer-events-none absolute outline-2 outline-white/70 outline-dashed" style={{ left: pct(k.box.x), top: pct(k.box.y), width: pct(k.box.w), height: pct(k.box.h) }}>
          <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white">{LABEL[k.role]}</span>
        </div>
      ))}
      {draft && <div className="pointer-events-none absolute bg-white/10 outline-2 outline-[#FFB627]" style={{ left: pct(rect(draft).x), top: pct(rect(draft).y), width: pct(rect(draft).w), height: pct(rect(draft).h) }} />}
      {!ready && <div className="absolute inset-0 grid place-items-center bg-black/50"><LuLoaderCircle aria-label="Estimating" className="size-6 text-white motion-safe:animate-spin" /></div>}
    </div>
  );
}
