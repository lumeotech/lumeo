"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuEyeOff, LuImageUp, LuLoaderCircle, LuScanSearch, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cleanMark, LONG_MIN, MARK_MAX, TESTED, type Reading } from "@/lib/mark";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import type { Done, Job } from "./mark.worker";

const LONG_MAX = 4096, SAMPLE = "/board/lumeo-board.webp", TEXT_KEY = "lumeo.mark.text.v1", AMPLIFY = 40;
type Mode = "write" | "read";
type View = "marked" | "original" | "change";
type Picture = { name: string; image: ImageData; shrunk: boolean };
type Result = { text: string; image: ImageData; change: ImageData; psnr: number; most: number; moved: number; kept: { name: string; ok: boolean }[] };

/** Live's Pills, copied: importing them from live/Live pulls that whole studio into this page. */
function Pills<T extends string>({ label, value, options, onChange, wide }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; wide?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("min-w-11 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", wide && "flex-1", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** Opens a picture file as pixels, at most LONG_MAX on its long side. */
async function openPicture(blob: Blob, name: string): Promise<Picture> {
  const bmp = await createImageBitmap(blob).catch(() => { throw new Error("This browser could not open that file. Use a PNG, JPG or WebP."); });
  const k = Math.min(1, LONG_MAX / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const image = g.getImageData(0, 0, w, h);
  c.width = 0;
  return { name, image, shrunk: k < 1 };
}

/** How each pixel moved, AMPLIFY times as strong, around grey. */
function changeOf(a: ImageData, b: ImageData): { image: ImageData; moved: number } {
  const out = new ImageData(a.width, a.height);
  let moved = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    let hit = false;
    for (let c = 0; c < 3; c++) { const d = b.data[i + c] - a.data[i + c]; if (d) hit = true; out.data[i + c] = 128 + d * AMPLIFY; }
    out.data[i + 3] = 255;
    if (hit) moved++;
  }
  return { image: out, moved: moved / (a.width * a.height) };
}

function openWorker() {
  const worker = new Worker(new URL("./mark.worker.ts", import.meta.url), { type: "module" }), waiting: ((d: Done) => void)[] = [];
  worker.onmessage = ({ data }: MessageEvent<Done>) => waiting.shift()?.(data);
  worker.onerror = () => waiting.shift()?.({ ok: false });
  return { ask: (job: Job) => new Promise<Done>((ok) => { waiting.push(ok); worker.postMessage(job); }), close: () => worker.terminate() };
}

/** /mark: hide a short text in a picture, and read it back out of any copy. */
export default function Mark() {
  const [mode, setMode] = useState<Mode>("write");
  const [text, setText] = useState("");
  const [source, setSource] = useState<Picture | null>(null);
  const [sample, setSample] = useState(true);
  const [made, setMade] = useState<Result | null>(null);
  const [view, setView] = useState<View>("marked");
  const [copy, setCopy] = useState<Picture | null>(null);
  const [found, setFound] = useState<Reading | null | undefined>(undefined);
  const [busy, setBusy] = useState<"write" | "read" | null>(null);
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null), worker = useRef<ReturnType<typeof openWorker> | null>(null), turn = useRef(0);
  const word = cleanMark(text);

  useEffect(() => {
    try { setText(cleanMark(localStorage.getItem(TEXT_KEY) ?? "")); } catch { /* none kept */ }
    let gone = false;
    fetch(SAMPLE).then((r) => r.blob()).then((b) => openPicture(b, "lumeo-sample")).then((p) => { if (!gone) setSource((s) => s ?? p); }, () => {});
    return () => { gone = true; worker.current?.close(); worker.current = null; };
  }, []);

  const read = useCallback(async (p: Picture) => {
    const my = ++turn.current;
    setCopy(p); setFound(undefined); setBusy("read");
    const d = await (worker.current ??= openWorker()).ask({ do: "read", picture: p.image });
    if (my !== turn.current) return;
    setBusy(null);
    if (d.ok) setFound(d.read ?? null); else { setCopy(null); toast.error("That picture could not be read here. Try a smaller copy."); }
  }, []);

  const take = useCallback(async (f: File | undefined | null) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|avif)$/.test(f.type)) return void toast.error("Use a PNG, JPG or WebP picture.");
    if (f.size > 40 * 1024 * 1024) return void toast.error("That file is over 40 MB. Use a smaller one.");
    try {
      const p = await openPicture(f, f.name.replace(/\.[^.]+$/, "").slice(0, 60) || "picture");
      if (mode === "read") return void read(p);
      if (Math.max(p.image.width, p.image.height) < LONG_MIN) return void toast.error(`That picture is too small to hold a mark. It needs ${LONG_MIN} pixels on its long side.`);
      turn.current++; setBusy(null); setSource(p); setSample(false); setMade(null); setView("marked");
    } catch (e) { toast.error((e as Error).message); }
  }, [mode, read]);

  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); void take(f); } };
    addEventListener("paste", paste);
    return () => removeEventListener("paste", paste);
  }, [take]);

  async function write() {
    if (!source || !word || busy) return;
    const my = ++turn.current;
    setBusy("write"); setMade(null);
    try { localStorage.setItem(TEXT_KEY, word); } catch { /* kept until the page closes */ }
    const d = await (worker.current ??= openWorker()).ask({ do: "write", picture: source.image, text: word });
    if (my !== turn.current) return;
    setBusy(null);
    if (!d.ok || !d.written) return void toast.error("That picture could not be marked here. Try a smaller one.");
    const image = new ImageData(d.written.data, source.image.width, source.image.height), change = changeOf(source.image, image);
    setMade({ text: word, image, change: change.image, moved: change.moved, psnr: d.written.psnr, most: d.written.most, kept: d.written.kept });
    setView("marked");
  }

  async function save(type: "png" | "jpeg") {
    if (!made || !source) return;
    try {
      const c = document.createElement("canvas"), g = c.getContext("2d")!;
      c.width = made.image.width; c.height = made.image.height;
      g.putImageData(made.image, 0, 0);
      if (type === "jpeg") { g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
      const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The browser could not make the file."))), `image/${type}`, 0.92));
      c.width = 0;
      await deliver(blob, `${slug(source.name)}-marked.${type === "png" ? "png" : "jpg"}`);
    } catch (e) { toast.error((e as Error).message || "The file could not be made."); }
  }

  const change = (v: string) => { setText(v); if (made) { setMade(null); setView("marked"); } };
  const shown = mode === "read" ? copy?.image ?? null : !made || view === "original" ? source?.image ?? null : view === "change" ? made.change : made.image;
  const held = made?.kept.filter((k) => k.ok).length ?? 0;
  const label = mode === "read" ? (copy ? "The copy you dropped" : "No picture yet") : !source ? "No picture yet" : made && view === "change" ? "What the mark changed, 40 times as strong" : made && view === "marked" ? "Your picture with the mark in it" : "Your picture";

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
        className="relative h-[19rem] overflow-hidden bg-[#0c0b0d] sm:h-[36rem] lg:h-[calc(100svh-4rem)]"
      >
        {shown && <Sheet image={shown} label={label} />}
        {!shown && (
          <button type="button" onClick={() => file.current?.click()} className="absolute inset-4 grid place-content-center gap-3 rounded-2xl border border-dashed border-white/25 text-center transition hover:border-white/50 focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:outline-none sm:inset-8">
            <LuImageUp className="mx-auto size-8 text-orange-300" aria-hidden />
            <span className="max-w-xs text-base">{mode === "read" ? "Drop a copy here to read its mark, or click to pick one" : "Drop a picture here, or click to pick one"}</span>
          </button>
        )}
        {mode === "write" && made && <div className="absolute bottom-4 left-1/2 -translate-x-1/2 shadow-2xl"><Pills label="View" value={view} options={[["marked", "Marked"], ["original", "Original"], ["change", "Change x40"]]} onChange={setView} /></div>}
        {busy && <p role="status" className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-sm whitespace-nowrap text-white ring-1 ring-white/15"><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />{busy === "write" ? "Marking it, then testing copies" : "Looking for a mark"}</p>}
        {over && <div className="pointer-events-none absolute inset-0 grid place-content-center bg-black/70 text-lg font-medium ring-4 ring-orange-400 ring-inset">Drop it here</div>}
      </div>

      <div className="space-y-6 px-5 py-8 lg:h-[calc(100svh-4rem)] lg:overflow-y-auto lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Your handle,<br />hidden in the<br />picture</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Write your handle into a picture before you post it. When a copy turns up somewhere, drop it back here and read what is inside. The pictures stay in this browser.</p>
        </div>
        <Pills wide label="What to do" value={mode} options={[["write", "Mark a picture"], ["read", "Read a copy"]]} onChange={(m) => { turn.current++; setBusy(null); setMode(m); }} />
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/avif" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />

        {mode === "write" ? (
          <>
            <div className="space-y-2">
              <Button variant="secondary" className="h-11 w-full rounded-full" onClick={() => file.current?.click()}><LuImageUp aria-hidden />{sample ? "Use your own picture" : "Use another picture"}</Button>
              {source && <p className="text-[13px] text-muted-foreground">{sample ? "This is a sample picture." : `${source.name}, ${source.image.width} x ${source.image.height}.`}{source.shrunk ? ` It was shrunk to ${LONG_MAX} pixels.` : ""}</p>}
            </div>
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void write(); }}>
              <Label htmlFor="mark-text">Text to hide</Label>
              <Input id="mark-text" className="h-11" value={text} placeholder="yourhandle" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby="mark-text-help" onChange={(e) => change(e.target.value)} />
              <p id="mark-text-help" className="text-[13px] leading-relaxed text-muted-foreground">{text && word !== text.trim().replace(/^@/, "") ? <>It will read as <span className="font-mono text-foreground">{word || "nothing"}</span>. </> : null}Up to {MARK_MAX} small letters, digits, dots, dashes and underscores.</p>
              <Button type="submit" className="h-12 w-full rounded-full text-base" disabled={!source || !word || !!busy}>{busy === "write" ? <LuLoaderCircle className="motion-safe:animate-spin" aria-hidden /> : <LuEyeOff aria-hidden />}Mark the picture</Button>
            </form>
            <div aria-live="polite">
              {made && (
                <div className="space-y-3 rounded-2xl bg-white/[0.04] p-4 text-[14px] leading-relaxed">
                  <p><span className="font-mono font-semibold text-orange-300">{made.text}</span> is in the picture. {(made.moved * 100).toFixed(0)}% of the pixels moved, by {made.most === 1 ? "1 step" : `at most ${made.most} steps`} out of 255. PSNR {made.psnr.toFixed(1)} dB.</p>
                  {made.kept.length ? (
                    <>
                      <p className="font-medium">{held === made.kept.length ? `We put copies of this picture through ${made.kept.length} tests, and the mark read back every time.` : held ? "We tested copies of this picture. The mark did not last through all of them." : "The mark did not last in any test copy. This picture is probably too flat or too small for it."}</p>
                      <ul className="space-y-1">{made.kept.map((k) => <li key={k.name} className="flex items-center gap-2">{k.ok ? <LuCheck className="size-4 shrink-0 text-emerald-400" aria-hidden /> : <LuX className="size-4 shrink-0 text-red-400" aria-hidden />}{k.name}<span className="sr-only">{k.ok ? ": reads back" : ": does not read back"}</span></li>)}</ul>
                    </>
                  ) : <p>This browser can&apos;t make test copies, so check one yourself: save it, then read it back.</p>}
                </div>
              )}
            </div>
            {made && (
              <div className="grid grid-cols-2 gap-2">
                <Button className="h-11 rounded-full" onClick={() => void save("png")}><LuDownload aria-hidden />Save PNG</Button>
                <Button variant="secondary" className="h-11 rounded-full" onClick={() => void save("jpeg")}><LuDownload aria-hidden />Save JPEG</Button>
              </div>
            )}
          </>
        ) : (
          <>
            <Button className="h-12 w-full rounded-full text-base" disabled={busy === "read"} onClick={() => file.current?.click()}><LuScanSearch aria-hidden />{copy ? "Read another copy" : "Pick a copy to read"}</Button>
            <div aria-live="polite">
              {found && (
                <div className="space-y-2 rounded-2xl bg-white/[0.04] p-4 text-[14px] leading-relaxed">
                  <p>This picture carries the mark</p>
                  <p className="font-mono text-2xl font-semibold break-all text-orange-300">{found.text}</p>
                  {found.cut > 1.01 && <p>It is a piece of a bigger picture: about {Math.round(20 / found.cut) * 5}% of its long side is left.</p>}
                  <p className="text-muted-foreground">That is what somebody typed when they marked it. It is not proof of who made the picture.</p>
                </div>
              )}
              {found === null && !busy && <div className="space-y-2 rounded-2xl bg-white/[0.04] p-4 text-[14px] leading-relaxed"><p className="font-medium">No mark found</p><p className="text-muted-foreground">Either it was never marked on this page, or the mark did not last. A big crop, a turn, a tilt or heavy compression can lose it.</p></div>}
            </div>
            <p className="text-[13px] leading-relaxed text-muted-foreground">Save the copy from the post itself, at the largest size the site shows.</p>
          </>
        )}

        <div className="space-y-3 border-t border-white/10 pt-6 text-[13px] leading-relaxed text-muted-foreground">
          <p className="text-sm font-medium text-foreground">What it can and can&apos;t do</p>
          <p>Anyone can type any handle, so a mark is not proof of who made a picture. Someone determined can remove it.</p>
          <p>On flat color a pixel moves one step at most, so it doesn&apos;t show. A plain white or black picture holds the mark badly.</p>
          <p>We marked {TESTED.of} varied pictures (posters, screenshots, photos, a logo on white) and counted how many still read back:</p>
          <table className="w-full tabular-nums">
            <caption className="sr-only">Pictures that still read back, out of {TESTED.of}</caption>
            <tbody>{TESTED.rows.map(([name, n]) => <tr key={name} className="border-b border-white/[0.06]"><th scope="row" className="py-1.5 text-left font-normal">{name}</th><td className={cn("py-1.5 pl-3 text-right whitespace-nowrap", n === TESTED.of ? "text-foreground" : n === 0 ? "text-red-300" : "")}>{n === TESTED.of ? "all" : n === 0 ? "none" : `${n} of ${TESTED.of}`}</td></tr>)}</tbody>
          </table>
          <p>We also read {TESTED.unmarked} pictures and noise fields with no mark in them. It found {TESTED.falseFinds === 0 ? "nothing in any of them" : `something in ${TESTED.falseFinds}`}. Turned or tilted copies don&apos;t read, and we have not tested it through each site&apos;s own upload.</p>
        </div>
      </div>
    </main>
  );
}

/** A picture on the stage at its own pixels, fitted to the space. */
function Sheet({ image, label }: { image: ImageData; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    if (c.width !== image.width || c.height !== image.height) { c.width = image.width; c.height = image.height; }
    c.getContext("2d")!.putImageData(image, 0, 0);
  }, [image]);
  return <div className="absolute inset-0 p-4 pb-20 sm:p-10 sm:pb-24"><canvas ref={canvas} role="img" aria-label={label} className="size-full object-contain drop-shadow-[0_24px_40px_rgba(0,0,0,0.6)]" /></div>;
}
