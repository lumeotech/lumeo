"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuBadgeCheck, LuCheck, LuDownload, LuExternalLink, LuFilm, LuLink, LuLoaderCircle, LuPlay, LuShieldAlert } from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DEFAULT_LINE, FORMATS, LIMITS, STYLES, decodeCollab, encodeCollab, lockupName, mergePalette, type FormatId, type Side, type StyleId } from "@/lib/collab";
import { activeKitId, kitChoices, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { fitLogo, packLogo, type Pixels } from "@/lib/game/link";
import { hubPath, SLUG, type Hub } from "@/lib/hub";
import type { FontKey } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob, slug, zipBlobs } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { logoPixels, openLogo } from "../play/piece";
import { FONT_VAR } from "../render";
import { canMakeVideo, encode } from "../video";
import { CLIP, drawCollab, type Art, type Brand } from "./draw";

/** Where a side comes from: a kit in this browser, a published Hub, a logo file, or a collab link someone sent. */
type Source =
  | { kind: "kit"; id: string }
  | { kind: "hub"; slug: string }
  | { kind: "upload"; src: string; name: string; colors: [string, string] }
  | { kind: "link"; side: Side; logo: Pixels };
type Loaded = { side: Side; brand: Brand; bytes: Uint8Array | null; hub: Hub | null; font: FontKey };
type State = { for: Source; ok: Loaded } | { for: Source; error: string } | null;

const stored = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const nameOf = (c: KitChoice) => (c.id === "kit_sample" ? "Lumeo" : c.name);
const family = (f: FontKey) => getComputedStyle(document.documentElement).getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
/** "lumeo.technology/b/orbit", "/b/orbit" or "Orbit" → "orbit". */
const slugOf = (v: string) => v.trim().toLowerCase().replace(/^.*\/b\//, "").replace(/[/?#].*$/, "");
const MAX_UPLOAD = 2_000_000;

async function load(s: Source, kits: KitChoice[]): Promise<Loaded> {
  const brand = async (side: Side, from: string | Pixels) => { const l = await openLogo(from); return { brand: { ...l, name: side.name, colors: side.colors }, l }; };
  if (s.kind === "hub") {
    const res = await fetch(`/api/hub/${encodeURIComponent(s.slug)}`).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { hub?: Hub; error?: string } | null;
    if (!res?.ok || !body?.hub) throw new Error(body?.error ?? "The Hub could not be read. Check your connection and try again.");
    const hub = body.hub, side = { name: hub.name, colors: hub.kit.colors.slice(0, hub.kit.useExtra ? 4 : 3), hub: hub.slug };
    return { side, ...(await brand(side, hub.kit.logo.src)), bytes: null, hub, font: hub.kit.display };
  }
  if (s.kind === "link") { const { brand: b } = await brand(s.side, s.logo); return { side: s.side, brand: b, bytes: packLogo(s.logo, 16), hub: null, font: "display" }; }
  let side: Side, src: string, font: FontKey = "display";
  if (s.kind === "kit") {
    const kit = kits.find((k) => k.id === s.id) ?? kits[0];
    side = { name: nameOf(kit), colors: kit.kit.colors.map((c) => c.value), hub: null }; src = kit.kit.logo.src; font = kit.kit.type.display;
  } else {
    side = { name: s.name.trim() || "Partner", colors: s.colors.map((c) => c.toUpperCase()), hub: null }; src = s.src;
  }
  const { brand: b, l } = await brand(side, src);
  return { side, brand: b, bytes: fitLogo((n) => logoPixels(l, n)).bytes, hub: null, font };
}

/** Loads a side whenever its source changes; a slower answer for an older source is dropped. */
function useSide(source: Source | null, kits: KitChoice[]): State {
  const [state, setState] = useState<State>(null);
  useEffect(() => {
    if (!source || (source.kind === "hub" && !source.slug) || (source.kind === "upload" && !source.src)) { setState(null); return; }
    let gone = false;
    load(source, kits).then((ok) => !gone && setState({ for: source, ok }), (e: Error) => !gone && setState({ for: source, error: e.message || "This logo could not be read." }));
    return () => { gone = true; };
  }, [source, kits]);
  return state?.for === source ? state : null;
}

/** Only ever rendered in the browser (CollabLoader loads it without SSR), so the kits and the link are read on the first render. */
export default function Collab() {
  const [kits] = useState(() => kitChoices(stored(STUDIO_STORE_KEY)));
  const [opened] = useState(() => (location.hash.length > 1 ? decodeCollab(location.hash) ?? ("broken" as const) : null));
  const fromLink = opened && opened !== "broken" ? opened : null;
  const [srcA, setA] = useState<Source>(() => {
    if (fromLink) return fromLink.collab.a.hub ? { kind: "hub", slug: fromLink.collab.a.hub } : { kind: "link", side: fromLink.collab.a, logo: fromLink.logos.a! };
    return { kind: "kit", id: kits.find((k) => k.id === activeKitId(stored(STUDIO_STORE_KEY)))?.id ?? kits[0].id };
  });
  const [srcB, setB] = useState<Source>(() => {
    if (fromLink) return fromLink.collab.b.hub ? { kind: "hub", slug: fromLink.collab.b.hub } : { kind: "link", side: fromLink.collab.b, logo: fromLink.logos.b! };
    // A ready-made kit stands in as the partner, so the page shows a real lockup before anything is typed.
    return { kind: "kit", id: kits.find((k) => !k.own && k.id !== (srcA as { id?: string }).id)?.id ?? kits[0].id };
  });
  const [style, setStyle] = useState<StyleId>(fromLink?.collab.style ?? "coins");
  const [line, setLine] = useState(fromLink ? fromLink.collab.line : DEFAULT_LINE);
  const [format, setFormat] = useState<FormatId>("16x9");
  const [busy, setBusy] = useState<string | null>(null), [progress, setProgress] = useState(0), [copied, setCopied] = useState(false);
  const a = useSide(srcA, kits), b = useSide(srcB, kits);
  const A = a && "ok" in a ? a.ok : null, B = b && "ok" in b ? b.ok : null;
  const fmt = FORMATS.find((f) => f.id === format)!;

  const art = useMemo<Art | null>(() => (A && B ? { a: A.brand, b: B.brand, style, line: line.trim(), display: family(A.font), body: family("text") } : null), [A, B, style, line]);
  const collab = A && B ? { a: A.side, b: B.side, style, line: line.trim() } : null;
  const link = collab ? `${location.origin}/collab#${encodeCollab(collab, { a: A!.bytes, b: B!.bytes })}` : "";
  const name = collab ? `${slug(collab.a.name)}-x-${slug(collab.b.name)}` : "collab";
  useEffect(() => setCopied(false), [link]);
  // A collab link pasted into an open /collab tab only changes the #: start over from it.
  useEffect(() => { const again = () => location.reload(); addEventListener("hashchange", again); return () => removeEventListener("hashchange", again); }, []);

  // ---- the preview ----
  const view = useRef<HTMLCanvasElement>(null), playing = useRef(0);
  useEffect(() => {
    const c = view.current;
    if (!c || !art) return;
    cancelAnimationFrame(playing.current);
    const draw = () => drawCollab(c.getContext("2d")!, c.width, c.height, art);
    draw();
    // The kit's fonts may still be on their way; draw again once they are in.
    let gone = false;
    void Promise.all([document.fonts.load(`800 40px ${art.display}`, lockupName(art)), document.fonts.load(`500 40px ${art.body}`, art.line || " ")]).catch(() => null).then(() => !gone && draw());
    return () => { gone = true; };
  }, [art, format]);
  const play = () => {
    const c = view.current;
    if (!c || !art) return;
    cancelAnimationFrame(playing.current);
    const start = performance.now(), ctx = c.getContext("2d")!;
    const tick = (now: number) => { const t = (now - start) / 1000; drawCollab(ctx, c.width, c.height, art, t >= CLIP ? Infinity : t); if (t < CLIP) playing.current = requestAnimationFrame(tick); };
    playing.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(playing.current), []);

  // ---- exports ----
  const still = (f: (typeof FORMATS)[number]) => new Promise<Blob>((ok, no) => {
    const c = document.createElement("canvas");
    c.width = f.w; c.height = f.h;
    drawCollab(c.getContext("2d")!, f.w, f.h, art!);
    c.toBlob((blob) => (blob ? ok(blob) : no(new Error("The picture could not be made."))), "image/png");
  });
  async function run(what: string, job: () => Promise<void>) {
    if (busy || !art) return;
    setBusy(what);
    try { await job(); } catch (e) { toast.error((e as Error).message || "That did not work. Try again."); } finally { setBusy(null); setProgress(0); }
  }
  const savePost = () => run("post", async () => saveBlob(await still(fmt), `${name}-${fmt.id}.png`));
  const saveAll = () => run("all", async () => saveBlob(await zipBlobs(await Promise.all(FORMATS.map(async (f) => ({ name: `${name}-${f.id}.png`, blob: await still(f) })))), `${name}-posts.zip`));
  const saveClip = () => run("clip", async () => {
    if (!canMakeVideo()) throw new Error("This browser cannot make videos. Try a recent Chrome, Edge or Safari.");
    const c = document.createElement("canvas");
    c.width = fmt.w; c.height = fmt.h;
    const ctx = c.getContext("2d", { alpha: false })!, s = art!;
    const v = await encode(c, CLIP, (t) => drawCollab(ctx, fmt.w, fmt.h, s, t), setProgress);
    saveBlob(v.blob, `${name}-${fmt.id}.${v.ext}`);
  });
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); toast.success("Link copied", { description: "Send it to the other team. It opens this collab, ready to export." }); }
    catch { toast.error("The browser did not allow copying", { description: "Open the link and copy the address from there." }); }
  }

  const palette = A && B ? mergePalette(A.side.colors, B.side.colors) : [];
  const hubs = [A, B].filter((x): x is Loaded & { hub: Hub } => !!x?.hub);

  return (
    <div className="space-y-12">
      {opened === "broken" && <p role="alert" className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200 ring-1 ring-amber-400/30">This collab link is not complete. Part of it was probably cut off when it was copied. Ask for the link again, or start your own below.</p>}
      {fromLink && <p className="flex gap-2.5 rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-muted-foreground ring-1 ring-white/10"><LuShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />You opened a collab link. Lumeo has not checked who made it. A side marked verified was read from its official Hub just now; the other side is a logo the sender added.</p>}

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <div className="relative mx-auto overflow-hidden rounded-2xl bg-white/[0.04] ring-1 ring-white/10" style={{ aspectRatio: `${fmt.w} / ${fmt.h}`, width: `min(100%, calc(70svh * ${fmt.w / fmt.h}))` }}>
            <canvas key={format} ref={view} width={fmt.w} height={fmt.h} role="img" aria-label={collab ? `${lockupName(collab)} announcement, ${fmt.name}` : "Preview"} className={cn("block h-full w-full transition-opacity", !art && "opacity-0")} />
            {!art && <div role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">{a && "error" in a ? `Your side: ${a.error}` : b && "error" in b ? `Partner: ${b.error}` : [srcA, srcB].some((s) => s.kind === "upload" && !s.src) ? "Add a logo file to see the lockup." : [srcA, srcB].some((s) => s.kind === "hub" && !s.slug) ? "Type a Hub name and press Load to see the lockup." : "Reading both logos…"}</div>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segments label="Size" value={format} onChange={setFormat} items={FORMATS.map((f) => ({ id: f.id, name: f.name }))} />
            <Segments label="Style" value={style} onChange={setStyle} items={STYLES.map((s) => ({ id: s.id, name: s.name }))} />
            <Button variant="ghost" className="h-11 rounded-full px-4" disabled={!art} onClick={play}><LuPlay aria-hidden />Play the clip</Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <Button className="h-12 rounded-full text-base" disabled={!art || !!busy} onClick={savePost}>{busy === "post" ? <LuLoaderCircle aria-hidden className="animate-spin" /> : <LuDownload aria-hidden />}Post, {fmt.name}</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!art || !!busy} onClick={saveAll}>{busy === "all" ? <LuLoaderCircle aria-hidden className="animate-spin" /> : <LuDownload aria-hidden />}All three sizes</Button>
            <Button variant="secondary" className="h-12 rounded-full text-base" disabled={!art || !!busy} onClick={saveClip}>{busy === "clip" ? <LuLoaderCircle aria-hidden className="animate-spin" /> : <LuFilm aria-hidden />}{busy === "clip" ? `Clip ${Math.round(progress * 100)}%` : `${CLIP} s clip, MP4`}</Button>
          </div>
        </div>

        <div className="space-y-7">
          <SidePanel title={fromLink ? "First brand" : "Your side"} source={srcA} set={setA} state={a} kits={kits} />
          <SidePanel title={fromLink ? "Second brand" : "Partner"} source={srcB} set={setB} state={b} kits={kits} />
          <label className="block space-y-2">
            <span className="text-sm font-medium">Line under the names</span>
            <input value={line} maxLength={LIMITS.line} onChange={(e) => setLine(e.target.value)} placeholder={DEFAULT_LINE} className="h-11 w-full rounded-lg bg-white/[0.05] px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400" />
          </label>
          <div className="space-y-2">
            <Button className="h-12 w-full rounded-full text-base" disabled={!link} onClick={copy}>{copied ? <LuCheck aria-hidden /> : <LuLink aria-hidden />}{copied ? "Copied" : "Copy the link for the other team"}</Button>
            <p className="text-[13px] leading-relaxed text-muted-foreground">The link opens this same collab, so both teams export the same post and clip. Nothing is uploaded: a logo travels inside the link as a small picture, up to 160 pixels wide. A side with a Hub travels as its name and keeps its full logo, so posts made from a Hub are the sharpest.</p>
          </div>
        </div>
      </div>

      {palette.length > 0 && (
        <section aria-labelledby="palette" className="space-y-4">
          <h2 id="palette" className="font-heading text-2xl font-extrabold tracking-tight">The shared palette</h2>
          <p className="max-w-2xl text-muted-foreground">Two colors from each brand, so both stay recognisable. When the two brands share a color, the second one brings another of its own.</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {palette.map((s, i) => (
              <li key={i} className="overflow-hidden rounded-2xl ring-1 ring-white/10">
                <div className="h-20" style={{ background: s.hex }} />
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm"><span className="font-mono">{s.hex}</span><span className="truncate text-muted-foreground">{(s.from === "a" ? A : B)!.side.name}</span></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hubs.length > 0 && (
        <section aria-labelledby="hubs" className="space-y-4">
          <h2 id="hubs" className="font-heading text-2xl font-extrabold tracking-tight">Official links</h2>
          <div className="grid gap-4 md:grid-cols-2">{hubs.map((h) => <HubCard key={h.hub.slug} hub={h.hub} />)}</div>
        </section>
      )}
    </div>
  );
}

function Segments<T extends string>({ label, value, onChange, items }: { label: string; value: T | null; onChange: (v: T) => void; items: { id: T; name: string }[] }) {
  return (
    <fieldset className="flex rounded-xl bg-white/[0.05] p-1">
      <legend className="sr-only">{label}</legend>
      {items.map((it) => (
        <label key={it.id} className={cn("grid h-9 cursor-pointer place-items-center rounded-lg px-3 text-sm whitespace-nowrap transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400", value === it.id ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground")}>
          <input type="radio" name={label} className="sr-only" checked={value === it.id} onChange={() => onChange(it.id)} />{it.name}
        </label>
      ))}
    </fieldset>
  );
}

const KINDS = [{ id: "kit", name: "Kit" }, { id: "hub", name: "Hub" }, { id: "upload", name: "Logo" }] as const;

function SidePanel({ title, source, set, state, kits }: { title: string; source: Source; set: (s: Source) => void; state: State; kits: KitChoice[] }) {
  const [typed, setTyped] = useState(source.kind === "hub" ? source.slug : "");
  const [upload, setUpload] = useState<Extract<Source, { kind: "upload" }>>(source.kind === "upload" ? source : { kind: "upload", src: "", name: "", colors: ["#101014", "#F5F5F5"] });
  const [problem, setProblem] = useState<string | null>(null);
  const ok = state && "ok" in state ? state.ok : null, id = title.toLowerCase().replace(/\W+/g, "-");
  const pick = (k: (typeof KINDS)[number]["id"]) => {
    if (k === source.kind) return;
    setProblem(null);
    set(k === "kit" ? { kind: "kit", id: kits[0].id } : k === "hub" ? { kind: "hub", slug: SLUG.test(slugOf(typed)) ? slugOf(typed) : "" } : upload);
  };
  const changeUpload = (u: typeof upload) => { setUpload(u); set(u); };
  const file = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|svg\+xml|jpeg|webp)$/.test(f.type)) { setProblem("Use a PNG, SVG, JPG or WebP file."); return; }
    if (f.size > MAX_UPLOAD) { setProblem("That file is over 2 MB. A logo file is usually much smaller."); return; }
    setProblem(null);
    const r = new FileReader();
    r.onload = () => changeUpload({ ...upload, src: String(r.result), name: upload.name || f.name.replace(/\.[^.]+$/, "").slice(0, LIMITS.name) });
    r.readAsDataURL(f);
  };
  const submitHub = () => { const s = slugOf(typed); if (!SLUG.test(s)) { setProblem("A Hub name is 3 to 32 lowercase letters, digits and dashes, as in lumeo.technology/b/name."); return; } setProblem(null); set({ kind: "hub", slug: s }); };

  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-sm font-medium">{title}</h2>
        {ok?.hub ? <span className="inline-flex items-center gap-1 text-xs text-emerald-300"><LuBadgeCheck aria-hidden className="size-3.5" />Verified Hub · {ok.hub.domain}</span> : source.kind === "link" ? <span className="text-xs text-muted-foreground">From the link</span> : null}
      </div>
      <Segments label={`${title}: where from`} value={source.kind === "link" ? null : source.kind} onChange={pick} items={[...KINDS]} />
      {source.kind === "kit" && (
        <KitSwitcher className="h-11 w-full px-3 text-sm" align="end" activeId={source.id} onPick={(k) => set({ kind: "kit", id: k })}
          items={kits.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : "Ready-made" }))}
          footer={<Link href="/studio" className="inline-flex h-7 items-center rounded-md px-2 text-[11px] text-muted-foreground hover:text-foreground">Edit kits in Studio</Link>} />
      )}
      {source.kind === "hub" && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submitHub(); }}>
          <label className="min-w-0 flex-1"><span className="sr-only">Hub name or link</span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Hub name, as in /b/name" autoComplete="off" spellCheck={false} aria-describedby={problem ? `${id}-note` : undefined}
              className="h-11 w-full rounded-lg bg-white/[0.05] px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400" />
          </label>
          <Button type="submit" variant="secondary" className="h-11 px-4">Load</Button>
        </form>
      )}
      {source.kind === "upload" && (
        <div className="space-y-3">
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-white/[0.05] px-3 text-sm ring-1 ring-white/10 transition hover:bg-white/[0.08] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-orange-400">
            <input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" className="sr-only" onChange={(e) => file(e.target.files?.[0])} />
            {upload.src ? <><img src={upload.src} alt="" className="h-6 max-w-16 object-contain" />Change the logo</> : "Add a logo file"}
          </label>
          <label className="block"><span className="sr-only">Name</span>
            <input value={upload.name} maxLength={LIMITS.name} onChange={(e) => changeUpload({ ...upload, name: e.target.value })} placeholder="Project name" className="h-11 w-full rounded-lg bg-white/[0.05] px-3.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["Background", "Accent"] as const).map((n, i) => (
              <label key={n} className="flex h-11 items-center gap-2.5 rounded-lg bg-white/[0.05] px-2 text-sm">
                <input type="color" value={upload.colors[i]} onChange={(e) => { const c = [...upload.colors] as [string, string]; c[i] = e.target.value; changeUpload({ ...upload, colors: c }); }} className="size-8 cursor-pointer rounded-md border-0 bg-transparent p-0" />
                {n}
              </label>
            ))}
          </div>
        </div>
      )}
      {source.kind === "link" && <p className="text-sm text-muted-foreground">{source.side.name}, with the logo the sender added as a small picture. If this side is yours, pick your kit, Hub or logo file for a sharper export.</p>}
      {(problem || (state && "error" in state)) && <p id={`${id}-note`} role="alert" className="text-sm text-amber-300">{problem ?? (state as { error: string }).error}</p>}
    </section>
  );
}

function HubCard({ hub }: { hub: Hub }) {
  const verified = new Date(hub.verifiedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <article className="rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/10">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl" style={{ background: hub.kit.colors[0] }}><img src={hub.kit.logo.src} alt="" className="max-h-8 max-w-9 object-contain" /></span>
        <div className="min-w-0">
          <h3 className="truncate font-heading text-lg font-bold">{hub.name}</h3>
          <p className="flex items-center gap-1 text-xs text-emerald-300"><LuBadgeCheck aria-hidden className="size-3.5" />Official Hub of {hub.domain} · domain verified {verified}</p>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        <li><a href={`https://${hub.domain}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-sm hover:bg-white/[0.1]">{hub.domain}<LuExternalLink aria-hidden className="size-3.5" /></a></li>
        {hub.links.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-sm hover:bg-white/[0.1]">{l.label}<LuExternalLink aria-hidden className="size-3.5" /></a></li>)}
        <li><Link href={hubPath(hub.slug)} className="inline-flex h-9 items-center rounded-full px-3 text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">Open the Hub</Link></li>
      </ul>
    </article>
  );
}
