"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuLoaderCircle, LuPlay, LuTriangleAlert, LuUpload, LuX } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contrast, isHex } from "@/lib/color";
import { kitFromStored } from "@/lib/design/kits";
import { formatById } from "@/lib/formats";
import { healthiestColors, kitHealth } from "@/lib/kit-library";
import type { FontKey } from "@/lib/kit";
import { proposeKit, type FoundColor } from "@/lib/link-kit";
import { dominantColors, logoInk, plateOf } from "@/lib/palette-extract";
import { parseAnnouncement } from "@/lib/parse";
import { castImage } from "@/lib/cast";
import { surfaceSrc } from "@/lib/background";
import { planPosts } from "@/lib/poster";
import { newId, type StoredKit } from "@/lib/studio-store";
import { shortLine, type RepoRead } from "@/lib/repo-posts";
import { cn } from "@/lib/utils";
import type { LinkKit, LinkLogo } from "@/server/link-kit";
import { sceneOfPost } from "./BatchView";
import LayoutSvg from "./LayoutSvg";
import MotionPreview from "./MotionPreview";
import { useScenes } from "./useScenes";
import { canMakeVideo } from "./video";

/**
 * The review screen of "a kit from your link" (update 39): the logo choices, the four color roles with where each
 * color came from and a contrast check, the faces, and first of all the first posts drawn in the kit: moving, as a video,
 * then as a still on its scene, with the logo cast in chrome, and as a square. Pixel colors are sampled here, on the
 * device. Saving hands one kit to the library; nothing about the site is kept anywhere else.
 */

export type Logo = { src: string; label: string; aspect: number; pixels: FoundColor[]; plate: string | null; /** It brings its own plate, like an app icon. */ own: boolean };
const ROLE_ROWS: { i: number; label: string; note: string }[] = [
  { i: 0, label: "Background", note: "The ground of every post" },
  { i: 2, label: "Text", note: "Headlines and lines" },
  { i: 1, label: "Primary", note: "Your main brand color" },
  { i: 3, label: "Accent", note: "A second color, optional" },
];
const FACES: [FontKey, string][] = [["display", "Bricolage Grotesque"], ["text", "Instrument Sans"], ["mono", "JetBrains Mono"]];
const FACE_NAME = Object.fromEntries(FACES) as Record<FontKey, string>;
const FALLBACK_LINE = "Weekend update: v2 is live";
const PLAIN = (ground: string) => (contrast("#0B0A0A", ground) >= contrast("#F4F1EA", ground) ? "#0B0A0A" : "#F4F1EA");

/** An SVG logo drawn in currentColor (it takes the page's text color on the site) gets the kit's text color here. */
export function tinted(src: string, color: string) {
  const m = /^data:image\/svg\+xml;base64,(.*)$/.exec(src);
  if (!m) return src;
  const svg = new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)));
  if (!/currentcolor/i.test(svg)) return src;
  const bytes = new TextEncoder().encode(svg.replace(/currentColor/gi, color));
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => {
  const img = new Image();
  const t = window.setTimeout(() => fail(new Error("timeout")), 6000);
  img.onload = () => { clearTimeout(t); ok(img); };
  img.onerror = () => { clearTimeout(t); fail(new Error("image")); };
  img.src = src;
});

/** A logo the kit can keep (SVG or PNG, under the store's size limit), with its aspect and its pixel colors. */
export async function prepare(l: Pick<LinkLogo, "src" | "label" | "aspect">): Promise<Logo | null> {
  try {
    const img = await loadImage(l.src);
    const w = img.naturalWidth, h = img.naturalHeight;
    const aspect = l.aspect ?? (w && h ? w / h : 1);
    if (!(aspect > 0.05 && aspect < 20)) return null;
    let src = l.src;
    if (!/^data:image\/(svg\+xml|png);base64,/.test(src) || src.length > 1_400_000) {
      const side = Math.min(1024, Math.max(w, h) || 512);
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(aspect >= 1 ? side : side * aspect)); c.height = Math.max(1, Math.round(aspect >= 1 ? side / aspect : side));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      src = c.toDataURL("image/png");
      if (src.length > 1_400_000) return null;
    }
    const c = document.createElement("canvas");
    c.width = 96; c.height = Math.max(1, Math.round(96 / aspect));
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const pixels = dominantColors(px)
      .map((d): FoundColor => ({ hex: d.hex, from: "pixels", label: `${l.label}, pixels`, weight: Math.round(d.share * 40), hint: null }));
    return { src, label: l.label, aspect, pixels, plate: plateOf(px, c.width, c.height), own: logoInk(px, c.width, c.height).length === 0 };
  } catch {
    return null;
  }
}

export function sourceOf(hex: string, found: FoundColor[]) {
  const f = found.find((c) => c.hex === hex.toUpperCase());
  if (!f) return { text: "Set by you or Lumeo", exact: false };
  if (f.from === "pixels") return { text: `Sampled from ${f.label.replace(/, pixels$/, "").toLowerCase()} pixels`, exact: false };
  return { text: f.from === "theme-color" ? "Exact, from theme-color" : f.from === "manifest" ? `Exact, from the ${f.label}` : `Exact, from CSS ${f.label}`, exact: true };
}

export default function LinkKitReview({ link, onClose, onSave }: { link: string; onClose: () => void; onSave: (kit: StoredKit, from?: { repo: RepoRead; text: string }, video?: boolean) => void }) {
  const [phase, setPhase] = useState<"reading" | "error" | "review">("reading");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<LinkKit | null>(null);
  const [logos, setLogos] = useState<Logo[]>([]);
  const [logoIdx, setLogoIdx] = useState(0);
  const [name, setName] = useState("");
  const [colors, setColors] = useState<string[]>(["#FFFFFF", "#E8590C", "#0B0A0A", "#7B3FE4"]);
  const [useExtra, setUseExtra] = useState(false);
  const [display, setDisplay] = useState<FontKey>("display");
  const [body, setBody] = useState<FontKey>("text");
  const [role, setRole] = useState(1);
  const [ms, setMs] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const t0 = performance.now();
    (async () => {
      try {
        const res = await fetch("/api/kit/from-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link }), signal: ctrl.signal });
        const j = (await res.json()) as LinkKit & { error?: string };
        if (!res.ok || j.error) throw new Error(j.error ?? "Could not read that link.");
        const ready = (await Promise.all(j.logos.map(prepare))).filter((l): l is Logo => !!l);
        if (ctrl.signal.aborted) return;
        // Exact colors first; the pixels of the first logos (every picture, for X) add what the CSS does not say.
        const found = [...j.colors, ...ready.slice(0, 2).flatMap((l) => l.pixels)];
        const p = proposeKit(found);
        const tuned = healthiestColors(p.colors, p.useExtra, ready[0]?.aspect ?? 1);
        setData({ ...j, colors: found });
        setLogos(ready);
        setName(j.name);
        setColors(tuned.colors);
        setUseExtra(p.useExtra);
        if (j.fonts) { setDisplay(j.fonts.display); setBody(j.fonts.text); }
        setMs(performance.now() - t0);
        setPhase("review");
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setError((e as Error).message);
        setPhase("error");
      }
    })();
    return () => ctrl.abort();
  }, [link]);

  useEffect(() => { titleRef.current?.focus(); }, [phase]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const logo = logos[logoIdx] ?? null;
  const stored = useMemo((): StoredKit | null => (logo ? {
    id: "", name: name.trim().slice(0, 40) || "My brand", colors: colors.map((c) => c.toUpperCase()), useExtra,
    logo: { src: tinted(logo.src, colors[2]), aspect: logo.aspect, name: `${data?.source ?? "site"} ${logo.label.toLowerCase()}`.slice(0, 80), ...(logo.own ? { ink: [] } : {}) }, display, body, ...(data?.chain ? { chain: data.chain } : {}),
  } : null), [logo, name, colors, useExtra, display, body, data?.source, data?.chain]);
  const kit = useMemo(() => (stored ? kitFromStored(stored) : null), [stored]);
  const health = useMemo(() => (kit ? kitHealth(kit) : null), [kit]);
  const [push, setPush] = useState(0);
  // Only pushes with words that fit a post in this kit: a long name in the code can be wider than the headline.
  const pushes = useMemo(() => (kit ? (data?.repo?.posts ?? []).filter((p) => planPosts(kit, formatById("post-16x9")!, parseAnnouncement(p.text), 1, {}).some((l) => l.pass)).slice(0, 4) : []), [kit, data]);
  const line = useMemo(() => {
    if (pushes.length) return (pushes[push] ?? pushes[0]).text;
    const h = data?.headings.find((x) => x.length >= 6 && x.length <= 60);
    try { return h ? (parseAnnouncement(h), h) : FALLBACK_LINE; } catch { return FALLBACK_LINE; }
  }, [data, pushes, push]);
  // Three first posts, each as Studio makes it: on the scene for the line, with the logo cast in chrome, and as a square.
  const tones = colors.slice(0, useExtra ? 4 : 3).map((c) => c.toUpperCase()).join();
  const picks = useMemo(() => (kit ? [1, 2, 3].map((seed) => sceneOfPost(kit, seed)) : []), [kit]);
  const scenes = useScenes(useMemo(() => picks.slice(0, 2), [picks]), tones);
  const [chrome, setChrome] = useState<string | null>(null);
  const castLogo = stored?.logo.src;
  useEffect(() => {
    let off = false, url: string | null = null;
    setChrome(null);
    if (castLogo && picks[2]) castImage(castLogo, { src: surfaceSrc("chrome"), look: "chrome", back: picks[2] }, tones.split(",")).then((x) => { if (!off) setChrome((url = URL.createObjectURL(x))); }, () => {});
    return () => { off = true; if (url) URL.revokeObjectURL(url); };
  }, [castLogo, tones, picks[2]]);
  const posts = useMemo(() => {
    if (!kit) return [];
    const p = parseAnnouncement(line), best = (format: "post-16x9" | "square", seed: number, opts: Parameters<typeof planPosts>[4]) => planPosts(kit, formatById(format)!, p, seed, opts).find((l) => l.pass) ?? null;
    const first = best("post-16x9", 1, { scene: scenes[picks[0]] });
    return [
      ...(scenes[picks[0]] && canMakeVideo() ? [{ name: "Video", layout: first }] : []),
      { name: "Post", layout: first },
      ...(chrome ? [{ name: "Logo in chrome", layout: best("post-16x9", 1, { cast: chrome }) }] : []),
      { name: "Square", layout: best("square", 2, { scene: scenes[picks[1]] }) },
    ].flatMap((x) => (x.layout ? [{ name: x.name, layout: x.layout }] : []));
  }, [kit, line, scenes, picks, chrome]);
  const [shown, setShown] = useState("Video");
  const now = posts.find((x) => x.name === shown) ?? posts[0], preview = now?.layout ?? null, moving = now?.name === "Video";
  const movingBg = useMemo(() => ({ imageUrl: scenes[picks[0]] ?? null, scene: picks[0], palette: tones.split(","), seed: 1 }), [scenes, picks, tones]);

  const drawnBg = { imageUrl: null, palette: tones.split(","), seed: 1, style: "glow" as const };
  const found = data?.colors ?? [];
  const chips = useMemo(() => {
    const seen = new Set<string>();
    const pick = (px: boolean, n: number) => [...found].filter((c) => (c.from === "pixels") === px).sort((a, b) => b.weight - a.weight).filter((c) => !seen.has(c.hex) && seen.add(c.hex)).slice(0, n);
    const exact = pick(false, 12);
    return [...exact, ...pick(true, 16 - exact.length)];
  }, [found]);
  const setColor = (i: number, hex: string) => setColors((cs) => cs.map((c, j) => (j === i ? hex.toUpperCase() : c)));
  const textRatio = contrast(colors[2], colors[0]), primaryRatio = contrast(colors[1], colors[0]);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(svg\+xml|png)$/.test(file.type) || file.size > 1_000_000) return setError("Logo: an SVG or PNG under 1 MB.");
    const src = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(file); });
    const l = await prepare({ src, label: "Your upload", aspect: null });
    if (!l) return setError("That logo could not be read.");
    setError(null);
    setLogos((ls) => [l, ...ls]);
    setLogoIdx(0);
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="link-kit-title" className="relative mx-auto max-w-7xl rounded-3xl bg-card shadow-2xl ring-1 ring-white/10">
        <button type="button" onClick={onClose} aria-label="Close the kit review" className="absolute top-4 right-4 grid size-10 place-items-center rounded-full text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground"><LuX className="size-4" /></button>

        {phase === "reading" && (
          <div className="grid min-h-[320px] place-items-center p-10 text-center" aria-live="polite">
            <div>
              <LuLoaderCircle aria-hidden="true" className="mx-auto size-7 animate-spin text-orange-300 motion-reduce:animate-none" />
              <h2 ref={titleRef} tabIndex={-1} id="link-kit-title" className="mt-4 font-heading text-xl font-bold tracking-tight outline-none">Reading {link.replace(/^https?:\/\//, "").slice(0, 60)}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Logo, colors, fonts and name. Usually a few seconds.</p>
            </div>
          </div>
        )}

        {phase === "error" && (
          <div className="grid min-h-[280px] place-items-center p-10 text-center" role="alert">
            <div className="max-w-md">
              <LuTriangleAlert aria-hidden="true" className="mx-auto size-7 text-amber-300" />
              <h2 ref={titleRef} tabIndex={-1} id="link-kit-title" className="mt-4 font-heading text-xl font-bold tracking-tight outline-none">Could not build a kit from that link</h2>
              <p className="mt-2 text-sm text-muted-foreground">{error}</p>
              <Button className="mt-5 rounded-full" onClick={onClose}>Back</Button>
            </div>
          </div>
        )}

        {phase === "review" && data && (
          <div className="p-5 sm:p-7">
            <p className="font-mono text-[11px] tracking-wider text-orange-300 uppercase">Kit from {data.source} · read in {(ms / 1000).toFixed(1)} s</p>
            <h2 ref={titleRef} tabIndex={-1} id="link-kit-title" className="mt-1 pr-12 font-heading text-2xl font-bold tracking-tight outline-none">Check your kit, then save it</h2>
            <p className="mt-1 text-sm text-muted-foreground">Everything below is editable. Nothing about the site is stored; only the kit you save, in this browser.</p>
            {data.notes.length > 0 && (
              <ul className="mt-3 space-y-1 rounded-2xl bg-white/[0.03] p-3 text-xs leading-snug text-muted-foreground ring-1 ring-white/10">
                {data.notes.map((n) => <li key={n} className="flex gap-2"><span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground" />{n}</li>)}
              </ul>
            )}

            <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)]">
              {/* the first post */}
              <section aria-labelledby="lk-preview" className="space-y-3 md:max-lg:col-span-2">
                <h3 id="lk-preview" className="text-sm font-semibold">Your first posts in this kit</h3>
                <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-black/30 ring-1 ring-white/10">
                  {preview && stored ? (
                    <div className={cn("absolute inset-0 m-auto", preview.width > preview.height ? "w-full" : "h-full")} style={{ aspectRatio: `${preview.width} / ${preview.height}` }}>{moving ? <MotionPreview bare layout={preview} logoSrc={stored.logo.src} bg={movingBg} preset="rise" seconds={5} /> : <LayoutSvg layout={preview} logoSrc={stored.logo.src} bg={drawnBg} label={`${now.name} in the ${stored.name} kit`} />}</div>
                  ) : (
                    <div className="grid aspect-video place-items-center p-6 text-center text-xs text-muted-foreground">{logo ? "No layout passes all six checks with these colors yet. Try another text or background color." : "Pick or upload a logo to see the post."}</div>
                  )}
                </div>
                {pushes.length > 0 && (
                  <div role="radiogroup" aria-label="Push to post about" className="divide-y divide-white/[0.07] rounded-xl bg-white/[0.04] text-sm">
                    {pushes.map((p, i) => (
                      <button key={p.id} type="button" role="radio" aria-checked={p.text === line} onClick={() => setPush(i)} className={cn("flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left leading-snug transition", p.text === line ? "font-medium" : "text-muted-foreground hover:text-foreground")}>
                        <LuCheck aria-hidden="true" className={cn("size-4 shrink-0 text-orange-300", p.text !== line && "invisible")} /><span className="line-clamp-2">{shortLine(p.text, data.repo!.name)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {stored && posts.length > 1 && (
                  <div role="radiogroup" aria-label="Post to show" className="grid grid-cols-4 gap-2">
                    {posts.map((x) => (
                      <button key={x.name} type="button" role="radio" aria-checked={x === now} onClick={() => setShown(x.name)}
                        className={cn("rounded-xl p-1.5 text-left ring-1 transition", x === now ? "bg-orange-400/10 ring-orange-400/60" : "bg-white/[0.03] ring-white/10 hover:ring-white/25")}>
                        <span className="relative block aspect-video overflow-hidden rounded-lg bg-black/30"><span className={cn("absolute inset-0 m-auto block", x.layout.width > x.layout.height ? "w-full" : "h-full")} style={{ aspectRatio: `${x.layout.width} / ${x.layout.height}` }}><LayoutSvg layout={x.layout} logoSrc={stored.logo.src} bg={drawnBg} label="" /></span>{x.name === "Video" && <LuPlay aria-hidden="true" className="absolute inset-0 m-auto size-6 rounded-full bg-black/60 p-1.5 text-white" />}</span>
                        <span className="mt-1 block truncate px-0.5 text-[11px] text-muted-foreground">{x.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {health && (
                  <p className={cn("flex items-start gap-1.5 text-xs leading-snug", health.passed === health.total ? "text-emerald-300" : "text-amber-300")}>
                    {health.passed === health.total ? <LuCheck aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" /> : <LuTriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />}
                    {health.passed === health.total ? `Passes the six brand checks in all ${health.total} X formats.` : `Passes the six checks in ${health.passed} of ${health.total} X formats. ${health.failures[0].format}: ${health.failures[0].check}.`}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button className="h-11 rounded-full px-6" disabled={!stored || !preview} onClick={() => stored && onSave({ ...stored, id: newId() }, data.repo && pushes.length ? { repo: data.repo, text: line } : undefined, moving)}>
                    <LuCheck aria-hidden="true" />Save to my kits
                  </Button>
                  <Button variant="ghost" className="h-11 rounded-full px-4 text-muted-foreground" onClick={onClose}>Cancel</Button>
                </div>
                <p className="text-[11px] text-muted-foreground">The kit joins your library in this browser and Studio switches to it. {pushes.length ? "Your push is already written in." : "Then write what happened."}{moving ? " It downloads as a video or a picture." : ""}</p>
              </section>

              {/* logo, name, voice */}
              <section aria-labelledby="lk-logo" className="space-y-3">
                <h3 id="lk-logo" className="text-sm font-semibold">Logo</h3>
                <div role="radiogroup" aria-labelledby="lk-logo" className="grid grid-cols-2 gap-2">
                  {logos.map((l, i) => (
                    <button key={l.src.slice(-40) + i} type="button" role="radio" aria-checked={i === logoIdx} onClick={() => setLogoIdx(i)}
                      className={cn("relative flex flex-col items-stretch gap-1.5 rounded-2xl p-2 text-left ring-1 transition", i === logoIdx ? "bg-orange-400/10 ring-orange-400/60" : "bg-white/[0.03] ring-white/10 hover:ring-white/25")}>
                      <span className="flex h-20 items-center justify-center overflow-hidden rounded-xl p-2" style={{ background: colors[0] }}>
                        <img src={tinted(l.src, colors[2])} alt="" className="max-h-16 max-w-full object-contain" />
                      </span>
                      <span className="truncate px-0.5 text-[11px] text-muted-foreground">{l.label}</span>
                      {i === logoIdx && <LuCheck aria-hidden="true" className="absolute top-3 right-3 size-4 rounded-full bg-orange-400 p-0.5 text-black" />}
                    </button>
                  ))}
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 p-2 text-xs text-muted-foreground transition hover:border-white/30 hover:text-foreground">
                    <LuUpload aria-hidden="true" className="size-4" />Upload instead
                  </button>
                  <input ref={fileRef} type="file" accept="image/svg+xml,image/png" aria-label="Upload a logo (SVG or PNG)" className="sr-only" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
                </div>
                {!logos.length && <p className="text-xs text-amber-300">No logo could be read from the link. Upload yours to save the kit.</p>}
                {error && <p role="alert" className="text-xs text-amber-300">{error}</p>}
                <div className="space-y-1.5 pt-2">
                  <label htmlFor="lk-name" className="text-sm font-semibold">Kit name</label>
                  <Input id="lk-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="h-9" />
                </div>
                {(data.tone || data.description) && (
                  <div className="space-y-1 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10">
                    <p className="text-xs font-semibold">How {data.kind === "x" ? "the profile" : data.kind === "repo" ? "the project" : data.kind === "token" ? "the listing" : "the site"} talks</p>
                    {data.tone && <p className="text-xs text-foreground/90">{data.tone}</p>}
                    {data.description && <p className="text-xs leading-snug text-muted-foreground">“{data.description}”</p>}
                  </div>
                )}
              </section>

              {/* colors and type */}
              <section aria-labelledby="lk-colors" className="space-y-3">
                <h3 id="lk-colors" className="text-sm font-semibold">Colors</h3>
                <div role="radiogroup" aria-label="Pick a role, then a color below" className="space-y-1.5">
                  {ROLE_ROWS.map(({ i, label, note }) => {
                    const src = sourceOf(colors[i], found), off = i === 3 && !useExtra;
                    return (
                      <div key={i} className={cn("flex items-center gap-2.5 rounded-xl p-1.5 ring-1 transition", role === i ? "bg-white/[0.06] ring-orange-400/50" : "ring-transparent", off && "opacity-50")}>
                        <label className="relative size-9 shrink-0 cursor-pointer rounded-full ring-1 ring-white/20" style={{ background: colors[i] }}>
                          <span className="sr-only">{label} color picker</span>
                          <input type="color" value={colors[i]} onChange={(e) => { setColor(i, e.target.value); setRole(i); }} className="absolute inset-0 cursor-pointer opacity-0" />
                        </label>
                        <button type="button" role="radio" aria-checked={role === i} onClick={() => setRole(i)} className="min-w-0 flex-1 text-left">
                          <span className="block text-xs font-medium">{label} <span className="font-mono text-[10px] text-muted-foreground">{colors[i]}</span></span>
                          <span className={cn("block truncate text-[10px]", src.exact ? "text-emerald-300" : "text-muted-foreground")} title={note}>{src.text}</span>
                        </button>
                        {i === 3 && (
                          <label className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
                            <input type="checkbox" checked={useExtra} onChange={(e) => setUseExtra(e.target.checked)} className="accent-orange-400" />Use
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
                {chips.length > 0 && (
                  <div>
                    <p className="text-[11px] text-muted-foreground">Found on {data.kind === "x" ? "the profile" : data.kind === "repo" ? "the project" : data.kind === "token" ? "the listing" : "the site"}: solid ring = exact, dashed = sampled from pixels. Click one to set the {ROLE_ROWS.find((r) => r.i === role)!.label.toLowerCase()}.</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {chips.map((c) => (
                        <button key={c.hex} type="button" onClick={() => { setColor(role, c.hex); if (role === 3) setUseExtra(true); }} title={`${c.hex}, ${sourceOf(c.hex, found).text}`} aria-label={`Use ${c.hex} (${c.from === "pixels" ? "sampled" : "exact"})`}
                          className={cn("size-7 rounded-full transition motion-safe:hover:scale-110", c.from === "pixels" ? "outline-2 outline-offset-2 outline-white/40 outline-dashed" : "ring-2 ring-white/40 ring-offset-2 ring-offset-card")} style={{ background: c.hex }} />
                      ))}
                    </div>
                  </div>
                )}
                <div className="space-y-1 rounded-2xl bg-white/[0.03] p-3 text-xs ring-1 ring-white/10" aria-live="polite">
                  <p className={cn("flex items-center gap-1.5", textRatio >= 4.5 ? "text-emerald-300" : "text-amber-300")}>
                    {textRatio >= 4.5 ? <LuCheck aria-hidden="true" className="size-3.5" /> : <LuTriangleAlert aria-hidden="true" className="size-3.5" />}
                    Text on background {textRatio.toFixed(1)}:1 {textRatio >= 4.5 ? "(passes 4.5:1)" : "(needs 4.5:1)"}
                    {textRatio < 4.5 && <button type="button" onClick={() => setColor(2, PLAIN(colors[0]))} className="ml-auto rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200 hover:bg-amber-400/25">Fix</button>}
                  </p>
                  <p className="text-muted-foreground">Primary on background {primaryRatio.toFixed(1)}:1{primaryRatio < 3 ? ": too low for text, so the contrast check keeps it to shapes" : ""}.</p>
                </div>

                <h3 className="pt-2 text-sm font-semibold">Type</h3>
                {([["Headlines", display, setDisplay, data.fonts?.headline], ["Text", body, setBody, data.fonts?.body]] as const).map(([label, val, set, site]) => (
                  <div key={label} className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">{label}{site ? <>: the site uses <span className="text-foreground">{site}</span>, closest in Lumeo is {FACE_NAME[val]}</> : ""}</p>
                    <div role="radiogroup" aria-label={`${label} typeface`} className="flex rounded-lg bg-black/30 p-0.5 ring-1 ring-white/10">
                      {FACES.map(([k, n]) => (
                        <button key={k} type="button" role="radio" aria-checked={val === k} onClick={() => set(k)}
                          className={cn("flex-1 rounded-md px-2 py-1.5 text-[11px] transition", val === k ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}
                          style={{ fontFamily: k === "display" ? "var(--font-display)" : k === "text" ? "var(--font-text)" : "var(--font-jetbrains)" }}>{n}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>

            </div>
          </div>
        )}
      </div>
    </div>
  );
}
