"use client";

import { useEffect, useRef, useState } from "react";
import { LuCheck, LuDownload, LuExternalLink, LuImageUp, LuLink, LuLoaderCircle, LuMoon, LuPipette, LuSun, LuX } from "react-icons/lu";
import { toast } from "sonner";
import { KitSwitcher } from "@/components/KitSwitcher";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { luminance, hexToRgb } from "@/lib/color";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { BOLD_MAX, DARKS, duoLink, LIGHTS, pagesWork, readDuoLink, SHAPES, WORDS_MAX, type Shape } from "@/lib/duo";
import { cleanGame, cleanWords, decodeGame, encodeGame, fitLogo, type Pixels } from "@/lib/game/link";
import { palette, type FontKey } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { deliver } from "../ar/capture";
import { slug } from "../export";
import { logoPixels, openLogo } from "../play/piece";
import { logoSide, pictureSide, wordSide } from "./draw";
import type { DuoDone, DuoJob } from "./duo.worker";

const WORDS = "Lights off, still us", MAX_UPLOAD = 12_000_000;
type Source = { key: string; name: string; logo: string | Pixels; colors: string[]; font: FontKey };
type Picture = { key: string; name: string; src: string };
type Made = Omit<DuoDone, "id" | "png"> & { url: string; blob: Blob; w: number; h: number; light: DuoDone["light"]; dark: DuoDone["dark"] };
const store = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
const fromKit = (c: KitChoice): Source => ({ key: c.id, name: c.kit.name, logo: c.kit.logo.src, colors: palette(c.kit), font: c.kit.type.display });
const darkest = (colors: string[]) => [...colors].sort((a, b) => luminance(hexToRgb(a)) - luminance(hexToRgb(b)))[0] ?? "#000000";
const pct = (v: number) => `${v < 0.1 ? "under 0.1" : v < 10 ? v.toFixed(1) : Math.round(v)}%`;

/** Live's Pills, copied: importing them from live/Live pulls that whole studio (and its video stack) into this page. */
function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex h-11 rounded-full bg-secondary p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("min-w-11 flex-1 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60", v === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** /duo: one PNG that is one picture on a light page and another on a dark one. */
export default function Duo() {
  const [kits, setKits] = useState<KitChoice[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [linked, setLinked] = useState<(Source & { packed: string }) | null>(null);
  const [bad, setBad] = useState(false);
  const [words, setWords] = useState(WORDS);
  const [pics, setPics] = useState<{ light: Picture | null; dark: Picture | null }>({ light: null, dark: null });
  const [pages, setPages] = useState({ light: "#FFFFFF", dark: "#000000" });
  const [shape, setShape] = useState<Shape>("square");
  const [color, setColor] = useState(false);
  const [bold, setBold] = useState(0);
  const [made, setMade] = useState<Made | null>(null);
  const [state, setState] = useState<"busy" | "ready" | "empty" | "failed">("busy");
  const [night, setNight] = useState(false);
  const [packed, setPacked] = useState<{ kit: string; words: string; packed: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const worker = useRef<Worker | null>(null), turn = useRef(0);

  useEffect(() => {
    const raw = store(), list = kitChoices(raw), want = readDuoLink(location.search, location.hash);
    setKits(list); setPages({ light: want.light, dark: want.dark }); setShape(want.shape); setColor(want.color); setBold(want.bold);
    setId(list.find((k) => k.id === want.kit)?.id ?? list.find((k) => k.id === activeKitId(raw))?.id ?? list[0].id);
    if (want.say) setWords(cleanWords(want.say, WORDS_MAX) || WORDS);
    if (want.packed) {
      const s = decodeGame(want.packed);
      if (!s) return setBad(true);
      setLinked({ key: `link:${want.packed.slice(-24)}`, name: s.game.name, logo: s.logo, colors: s.game.colors, font: s.game.display, packed: want.packed });
      setWords(cleanWords(s.game.message, WORDS_MAX) || WORDS);
    } else if (want.kit && !list.some((k) => k.id === want.kit)) setBad(true);
  }, []);
  // A second link pasted into this tab changes only the part after the #, which does not load the page by itself.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);

  const choice = kits.find((k) => k.id === id) ?? null, source: Source | null = linked ?? (choice ? fromKit(choice) : null);
  const said = cleanWords(words, WORDS_MAX), open = pagesWork(pages), need = !!source && open && (!!pics.dark || !!said);

  // The file is made again, beside the page, whenever anything in it changes. Only the last answer counts.
  useEffect(() => {
    if (!need || !source || bad) return;
    const my = ++turn.current, { w, h } = SHAPES[shape];
    setState("busy");
    const t = setTimeout(async () => {
      try {
        const [a, b] = await Promise.all([
          pics.light ? pictureSide(pics.light.src, "#FFFFFF", w, h) : logoSide(source.logo, color, darkest(source.colors), w, h),
          pics.dark ? pictureSide(pics.dark.src, "#000000", w, h) : wordSide(said, source.font, w, h),
        ]);
        if (my !== turn.current) return;
        if (!a) return setState("empty");
        const k = (worker.current ??= new Worker(new URL("./duo.worker.ts", import.meta.url), { type: "module" }));
        k.onerror = () => { k.terminate(); worker.current = null; setState("failed"); };
        k.onmessage = ({ data: d }: MessageEvent<DuoDone>) => {
          if (d.id !== turn.current) return;
          const blob = new Blob([d.png], { type: "image/png" });
          setMade({ blob, url: URL.createObjectURL(blob), w, h, light: d.light, dark: d.dark, contrast: d.contrast }); setState("ready");
        };
        const job: DuoJob = { id: my, a, b, w, h, pages, color, bold: bold / 10 };
        k.postMessage(job, [a.buffer, b.buffer]);
      } catch { if (my === turn.current) setState("failed"); }
    }, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need, bad, source?.key, pics, pages, shape, color, bold, pics.dark ? "" : said]);
  useEffect(() => { if (made) return () => URL.revokeObjectURL(made.url); }, [made]);

  // An own kit and its message travel inside the link, as /play's games do; a ready-made kit by its id.
  useEffect(() => {
    const own = linked ?? (choice?.own ? fromKit(choice) : null);
    if (!own) return;
    let gone = false;
    const t = setTimeout(() => openLogo(own.logo).then((src) => {
      const game = cleanGame({ name: own.name, title: own.name, message: said, url: "", colors: own.colors, display: own.font, body: "text", scene: null });
      if (!gone && game) setPacked({ kit: own.key, words: said, packed: encodeGame(game, fitLogo((side) => logoPixels(src, side)).bytes) });
    }, () => {}), 300);
    return () => { gone = true; clearTimeout(t); };
  }, [choice, linked, said]);
  let link = "";
  if (typeof location !== "undefined" && source && open && !pics.light && !pics.dark && said) {
    if (!linked && !choice?.own) link = duoLink(location.origin, { ...pages, shape, color, bold }, { id: source.key, words: said });
    else if (packed?.kit === source.key && packed.words === said) link = duoLink(location.origin, { ...pages, shape, color, bold }, { packed: packed.packed });
  }

  function onFile(side: "light" | "dark", file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return void toast.error("Pick a PNG, JPG, WebP or SVG file.");
    if (file.size > MAX_UPLOAD) return void toast.error("That picture is over 12 MB. Pick a smaller one.");
    const r = new FileReader();
    r.onload = () => { setPics((p) => ({ ...p, [side]: { key: `${file.name}:${file.lastModified}`, name: file.name, src: String(r.result) } })); setNight(side === "dark"); };
    r.onerror = () => toast.error("The file could not be read.");
    r.readAsDataURL(file);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); toast.success("Link copied", { description: "It opens this kit and message, and makes the PNG again in the browser." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open it, then copy the address from the address bar." }); }
  }

  if (bad) {
    return (
      <main className="mx-auto max-w-xl px-6 py-32">
        <h1 className="font-heading text-5xl leading-none font-extrabold tracking-[-0.035em]">This link is not complete</h1>
        <p className="mt-5 text-lg text-muted-foreground">Part of it was probably cut off when it was copied, or the kit only lives in the browser that made it. Ask for the link again, or make your own.</p>
        <Button className="mt-8 h-12 rounded-full px-6 text-base" asChild><a href="/duo">Make your own</a></Button>
      </main>
    );
  }

  const on = night ? "dark" : "light", ready = state === "ready" && !!made && need;
  const what = { light: pics.light?.name ?? `${source?.name ?? "The"} logo`, dark: pics.dark?.name ?? `“${said}”` };
  const face = (side: "light" | "dark") => made && <img src={made.url} alt={`On ${pages[side]}: ${what[side]}`} width={made.w} height={made.h} draggable={false} />;
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label="Preview" className="relative h-[27rem] overflow-hidden sm:h-[38rem] lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]" style={{ background: pages.light }}>
        {/* The same file twice, on both pages; the dark one slides over with a hard edge. */}
        {(["light", "dark"] as const).map((side) => (
          <div key={side} aria-hidden={side !== on} className="absolute inset-0 grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center px-8 pt-8 pb-28 lg:px-14 lg:pt-14 motion-safe:transition-[clip-path] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(.76,0,.24,1)] [&_img]:max-h-full [&_img]:w-auto [&_img]:max-w-full [&_img]:object-contain"
            style={{ background: pages[side], clipPath: side === "dark" ? `inset(0 0 0 ${night ? 0 : 100}%)` : undefined }}>{face(side)}</div>
        ))}
        {!ready && (
          <p className="absolute top-4 left-4 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-2xl bg-neutral-900 px-4 py-2 text-sm text-white shadow-lg" role="status">
            {!open ? "These two pages are too close in brightness. Pick a lighter light or a darker dark." : !pics.dark && !said ? "Write a message for the dark page, or use a picture." : state === "empty" ? "This logo has no clear shape. Pick another kit, or use a picture." : state === "failed" ? "The picture could not be made. Try another file, or load the page again."
              : <><LuLoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />Making the PNG</>}
          </p>
        )}
        <button type="button" role="switch" aria-checked={night} aria-label="Dark page" onClick={() => setNight(!night)}
          className="absolute bottom-5 left-1/2 h-16 w-36 -translate-x-1/2 rounded-full bg-[linear-gradient(180deg,#0a0a0c_0%,#1d1d22_49%,#2b2b32_51%,#3a3a43_100%)] shadow-[inset_0_3px_7px_#000,0_1px_0_#ffffff59,0_12px_28px_-8px_#000000b3] ring-1 ring-black/60 outline-none focus-visible:ring-4 focus-visible:ring-orange-500">
          <span aria-hidden className={cn("absolute top-1.5 left-1.5 grid h-13 w-[4.1rem] place-content-center rounded-full ring-1 motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-[cubic-bezier(.76,0,.24,1)]", night
            ? "translate-x-[3.9rem] bg-[linear-gradient(180deg,#6b6b77_0%,#33333b_48%,#17171b_52%,#2a2a31_100%)] text-white ring-black/70 shadow-[inset_0_1px_0_#ffffff80,0_4px_10px_#000]"
            : "bg-[linear-gradient(180deg,#ffffff_0%,#f1f1f4_48%,#d3d3da_52%,#f4f4f7_100%)] text-neutral-900 ring-black/20 shadow-[inset_0_1px_0_#fff,0_4px_10px_#000000b3]")}>
            {night ? <LuMoon className="size-6" /> : <LuSun className="size-6" />}
          </span>
          <LuSun aria-hidden className={cn("absolute top-1/2 left-7 size-5 -translate-y-1/2 text-white/45", !night && "opacity-0")} />
          <LuMoon aria-hidden className={cn("absolute top-1/2 right-7 size-5 -translate-y-1/2 text-white/45", night && "opacity-0")} />
        </button>
      </section>

      <div className="space-y-6 px-5 py-8 lg:px-7">
        <div>
          <h1 className="font-heading text-[2.6rem] leading-[0.95] font-extrabold tracking-[-0.035em]">Two pictures,<br />one PNG</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">People on light mode see your logo. People on dark mode see something else, in the same file. Flip the switch to check both.</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Kit</p>
          {linked && <p className="text-[13px] text-muted-foreground">From the link: {linked.name}. Pick a kit to go back.</p>}
          <KitSwitcher items={kits.map((k) => ({ id: k.id, name: k.name, kit: k.kit, group: k.own ? "Your kits" : "Ready-made" }))} activeId={id} onPick={(v) => { setId(v); setLinked(null); }} align="end" className="h-11 w-full px-3 text-sm" />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">On a light page</p>
          <Picker pic={pics.light} other="the logo" onFile={(f) => onFile("light", f)} onClear={() => setPics((p) => ({ ...p, light: null }))} idle="Logo from the kit" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="duo-words" className="text-sm font-medium">On a dark page</Label>
          {!pics.dark && <Input id="duo-words" value={words} maxLength={WORDS_MAX} placeholder="A short message" className="h-11 rounded-full px-4" onFocus={() => setNight(true)} onChange={(e) => setWords(e.target.value)} />}
          <Picker pic={pics.dark} other="the message" onFile={(f) => onFile("dark", f)} onClear={() => setPics((p) => ({ ...p, dark: null }))} />
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Swatches label="Light page color" items={LIGHTS} value={pages.light} onPick={(light) => { setPages((p) => ({ ...p, light })); setNight(false); }} />
          <Swatches label="Dark page color" items={DARKS} value={pages.dark} onPick={(dark) => { setPages((p) => ({ ...p, dark })); setNight(true); }} />
          <p className="text-[13px] leading-relaxed text-muted-foreground">Match the page your picture will sit on. On any other color the hidden picture starts to show.</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <div className="grid grid-cols-2 gap-2">
            <Pills label="Shape" value={shape} options={(Object.keys(SHAPES) as Shape[]).map((k) => [k, SHAPES[k].name] as const)} onChange={setShape} />
            <Pills label="Tones" value={color ? "color" : "gray"} options={[["gray", "Gray"], ["color", "Color"]]} onChange={(v) => setColor(v === "color")} />
          </div>
          <div>
            <div className="flex items-baseline justify-between"><Label htmlFor="duo-bold" className="text-sm font-medium">Contrast</Label><span className="text-[13px] text-muted-foreground">{bold ? "Stronger, less hidden" : color ? "Best color match" : "Fully hidden"}</span></div>
            <input id="duo-bold" type="range" min={0} max={BOLD_MAX} value={bold} onChange={(e) => setBold(Number(e.target.value))} aria-valuetext={bold ? `${Math.round((bold / BOLD_MAX) * 100)}% stronger` : "Best match"} className="mt-1 h-8 w-full cursor-pointer accent-orange-500" />
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-sm font-medium">Both sides of the file</p>
          <div className="grid grid-cols-2 overflow-hidden rounded-2xl ring-1 ring-white/15">
            {(["light", "dark"] as const).map((side) => <div key={side} className="grid aspect-square place-items-center p-2 [&_img]:h-auto [&_img]:max-w-full" style={{ background: pages[side] }}>{face(side)}</div>)}
          </div>
          <dl className={cn("grid grid-cols-2 gap-3 text-[13px] tabular-nums", !ready && "opacity-40")}>
            {(["light", "dark"] as const).map((side) => (
              <div key={side} className="space-y-0.5">
                <dt className="font-medium">{side === "light" ? "Light page" : "Dark page"}</dt>
                <dd className="text-muted-foreground">Contrast up to {made ? made.contrast[side].toFixed(1) : "0"} to 1</dd>
                <dd className="text-muted-foreground">Off by {made ? pct(made[side].mean) : "0%"} on average, {made ? pct(made[side].worst) : "0%"} in the worst spots</dd>
              </div>
            ))}
          </dl>
          <p className="text-[13px] leading-relaxed text-muted-foreground">Where the two pictures overlap they share the contrast, so both come out softer than the originals. The figures compare each side with that softer version. {color ? "In color, a trace of one side's colors can show on the other." : ""}</p>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6">
          <Button className="h-12 w-full rounded-full text-base" disabled={!ready} onClick={() => made && void deliver(made.blob, `${slug(source?.name ?? "")}-two-in-one.png`)}><LuDownload aria-hidden />Save the PNG</Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="h-11 rounded-full" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy link"}</Button>
            <Button variant="secondary" className="h-11 rounded-full" disabled={!link} asChild={!!link}>{link ? <a href={link} target="_blank" rel="noopener"><LuExternalLink aria-hidden />Open it</a> : <span>Open it</span>}</Button>
          </div>
          {(pics.light || pics.dark) && <p className="text-[13px] leading-relaxed text-muted-foreground">Your pictures stay in this browser, so there is no link for them. Send the PNG itself.</p>}
          <p className="text-[13px] leading-relaxed text-muted-foreground">It works where a site keeps the PNG see-through and shows it on its own page color. A site that turns pictures into JPEG, or puts its own color behind them, shows only one side or a mix. Try it where you plan to post first.</p>
        </div>
      </div>
    </main>
  );
}

/** Uses an own picture for one side, or says what stands there now. */
function Picker({ pic, idle, other, onFile, onClear }: { pic: Picture | null; idle?: string; other: string; onFile: (f: File | undefined) => void; onClear: () => void }) {
  return (
    <div className="flex items-center gap-2">
      {idle && !pic && <span className="flex-1 text-[13px] text-muted-foreground">{idle}</span>}
      <label className={cn("flex h-11 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium transition-colors hover:bg-secondary/80 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60", (pic || !idle) && "flex-1")}>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
        {pic ? <><img src={pic.src} alt="" className="size-7 rounded object-cover" /><span className="truncate">{pic.name}</span></> : <><LuImageUp className="size-4 shrink-0" aria-hidden />Use a picture</>}
      </label>
      {pic && <Button variant="secondary" size="icon" className="size-11 rounded-full" aria-label={`Back to ${other}`} onClick={onClear}><LuX aria-hidden /></Button>}
    </div>
  );
}

function Swatches({ label, items, value, onPick }: { label: string; items: readonly (readonly [string, string])[]; value: string; onPick: (hex: string) => void }) {
  const own = !items.some(([c]) => c === value), ring = (on: boolean) => cn("grid size-11 place-content-center rounded-full border-2 transition", on ? "border-orange-500" : "border-white/15 hover:border-white/50");
  return (
    <div>
      <p className="flex justify-between text-sm font-medium">{label}<span className="font-normal text-muted-foreground tabular-nums">{items.find(([c]) => c === value)?.[1] ?? "Your own"}, {value}</span></p>
      <div className="mt-2 flex flex-wrap gap-2">
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
          {items.map(([c, name]) => (
            <button key={c} type="button" role="radio" aria-checked={c === value} aria-label={name} title={name} onClick={() => onPick(c)} className={cn(ring(c === value), "outline-none focus-visible:ring-3 focus-visible:ring-ring/60")}>
              <span className="block size-7 rounded-full ring-1 ring-white/25" style={{ background: c }} />
            </button>
          ))}
        </div>
        <label title="Pick a color" className={cn(ring(own), "relative cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60")}>
          <LuPipette className="size-4" aria-hidden />
          <input type="color" value={value} onChange={(e) => onPick(e.target.value.toUpperCase())} aria-label={`${label}, your own`} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  );
}
