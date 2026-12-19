"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LuImageUp, LuPause, LuPlay } from "react-icons/lu";
import { FORMATS } from "@/lib/formats";
import { sourceOf } from "@/lib/design/sizes";
import type { Doc, Paint } from "@/lib/design/model";
import { paintHex } from "@/lib/design/model";
import { timeline } from "@/lib/design/timeline";
import {
  addVideoTemplate, countIsOld, daysLeft, fillTemplate, startValues, templateDoc, templateOf, valuesOf, VIDEO_TEMPLATES,
  type Partner, type Values, type VideoTemplate,
} from "@/lib/design/video-templates";
import type { Kit } from "@/lib/kit";
import { logoLost } from "@/lib/layout";
import { logoInk } from "@/lib/palette-extract";
import { openPlayer, type Player } from "./video-render";

/**
 * Video templates in the Templates panel: five videos playing in the kit, with the sentence from Write where it fits.
 * Picking one puts its frames on the canvas and opens the timeline; while one of its frames is selected, its words are
 * here to change, all scenes at once.
 */

const hint = "text-[13px] leading-snug text-muted-foreground";
const box = "h-10 w-full rounded-lg bg-white/[0.06] px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-orange-400/70 max-md:h-11 max-md:text-base";
const line = "flex min-h-9 items-center justify-center gap-2 rounded-lg bg-white/[0.07] px-3 text-[13px] font-medium transition-colors hover:bg-white/[0.12] focus-visible:ring-2 focus-visible:ring-orange-400/70 focus-visible:outline-none max-md:min-h-11 [&>svg]:size-4";

export default function VideoTemplatesPanel({ doc, kit, frameId, idea, tries, onChange, onSeal, onAdd }: {
  doc: Doc; kit: Kit; frameId: string | null; idea: string; tries: number; onChange: (d: Doc, group?: string, name?: string) => void; onSeal: () => void; onAdd: (d: Doc, frames: string[], name: string) => void;
}) {
  const [now] = useState(() => new Date());
  const [still, setStill] = useState(true);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)"), f = () => setStill(q.matches);
    f();
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, []);
  const frame = frameId && sourceOf(doc, frameId), open = templateOf(frame);
  // News someone wrote goes into the previews; a format's sample sentence is not news.
  const words = useDeferredValue(FORMATS.some((f) => f.sample === idea) ? "" : idea);
  const list = useMemo(() => VIDEO_TEMPLATES.map((t) => { const v = startValues(t, kit, words, now); return { t, v, d: templateDoc(kit, t.id, v, now) }; }), [kit, words, now]);

  const root = useRef<HTMLDivElement>(null);
  function add(t: VideoTemplate, v: Values) {
    const r = addVideoTemplate(doc, kit, t.id, v, now);
    onAdd(r.doc, r.frames, `Add ${t.name} video`);
    // The words to change come in at the top of the panel.
    for (let e: HTMLElement | null = root.current; e; e = e.parentElement) e.scrollTop = 0;
  }
  return (
    <div ref={root} className="grid grid-cols-1 gap-5 px-4 pb-5">
      {open && <Words key={`${open.t.id}-${open.tag}`} t={open.t} tag={open.tag} doc={doc} kit={kit} frame={frame!} now={now} onChange={onChange} onSeal={onSeal} />}
      <section className="grid grid-cols-1 gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className={hint}>{open ? "Or start another one." : "Pick one, then change its words here. It exports as an MP4."}</p>
          {!still && (
            <button type="button" aria-label={paused ? "Play the previews" : "Pause the previews"} title={paused ? "Play the previews" : "Pause the previews"} onClick={() => setPaused((p) => !p)}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-white/[0.07] hover:text-foreground focus-visible:outline-2 focus-visible:outline-orange-400 max-md:size-11">
              {paused ? <LuPlay aria-hidden="true" className="size-4" /> : <LuPause aria-hidden="true" className="size-4" />}
            </button>
          )}
        </div>
        {list.map(({ t, v, d }) => {
          const { scenes, total } = timeline(d, d.video);
          return (
            <button key={t.id} type="button" onClick={() => add(t, v)} aria-label={`Add the ${t.name} video: ${t.note}`} className="group/pick grid gap-2 rounded-lg text-left outline-none">
              <span className="block overflow-hidden rounded-md ring-white/25 ring-offset-2 ring-offset-card group-hover/pick:ring-1 group-focus-visible/pick:ring-2 group-focus-visible/pick:ring-orange-400">
                <Moving key={tries} doc={d} kit={kit} poster={t.poster} run={!still && !paused} />
              </span>
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0"><span className="block text-[13px] font-semibold">{t.name}</span><span className="block text-xs text-muted-foreground">{t.note}</span></span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{scenes.length} scenes, {Math.round(total)} s</span>
              </span>
            </button>
          );
        })}
      </section>
    </div>
  );
}

/** A template playing small, in a loop, while it is in view. Still (its poster scene, all in place) when motion is off. */
function Moving({ doc, kit, poster, run }: { doc: Doc; kit: Kit; poster: number; run: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const at = useRef(0);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { rootMargin: "80px" });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    void openPlayer(doc, kit, doc.video, null, null, 0.3).then((p) => live && setPlayer(p)).catch(() => null);
    return () => { live = false; };
  }, [seen, doc, kit]);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || !player || !seen) return;
    if (!run) { player.draw(ctx, at.current || player.scenes[poster].start, !at.current); return; }
    const t0 = performance.now() - at.current * 1000;
    let raf = 0, last = 0;
    const tick = (n: number) => {
      raf = requestAnimationFrame(tick);
      if (n - last < 32) return; // 30 pictures a second, as the MP4
      last = n;
      at.current = Math.max(0.001, ((n - t0) / 1000) % player.total);
      player.draw(ctx, at.current);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [player, seen, run, poster]);
  return <canvas ref={ref} width={576} height={324} aria-hidden="true" className="block aspect-video w-full bg-white/[0.06]" />;
}

/** The words of the template the selected frame belongs to. Each change lays its scenes out again; layers moved by hand stay put. */
function Words({ t, tag, doc, kit, frame, now, onChange, onSeal }: { t: VideoTemplate; tag: string; doc: Doc; kit: Kit; frame: string; now: Date; onChange: (d: Doc, group?: string, name?: string) => void; onSeal: () => void }) {
  const v = valuesOf(doc, kit, frame)!;
  const [bad, setBad] = useState<string | null>(null);
  const fill = (next: Values) => onChange(fillTemplate(doc, kit, frame, next, now), `video-words-${tag}`, "Edit video words");
  const left = daysLeft(v.text.date ?? "", now);
  return (
    <section className="grid grid-cols-1 gap-3 border-b border-white/[0.07] pb-5">
      <h3 className="text-[13px] font-semibold">Words in this {t.name.toLowerCase()} video</h3>
      {t.fields.map((f) => (
        <label key={f.id} className="grid gap-1.5 text-[13px] text-muted-foreground">{f.label}
          {f.date ? (
            <DateField value={v.text[f.id]} onPick={(d) => { if (daysLeft(d, now) === null) return setBad("That date has passed. Pick today or a later day."); setBad(null); fill({ ...v, text: { ...v.text, [f.id]: d } }); }} />
          ) : <input value={v.text[f.id]} maxLength={f.max} onChange={(e) => fill({ ...v, text: { ...v.text, [f.id]: e.target.value } })} onBlur={onSeal} className={`${box} text-foreground`} />}
        </label>
      ))}
      {t.id === "countdown" && (bad ? <p role="alert" className="text-[13px] text-rose-300">{bad}</p> : countIsOld(doc, kit, frame, now) ? (
        <button type="button" onClick={() => { fill(v); onSeal(); }} className={line}>Count again from today</button>
      ) : left !== null && <p className={hint}>Counted from today. Count again on the day you post it.</p>)}
      {t.id === "milestone" && <p className={hint}>Numbers stay exactly as you type them. Say where the number comes from, so people can check it.</p>}
      {t.partner && <PartnerLogo kit={kit} partner={v.partner ?? null} onPick={(partner) => { fill({ ...v, partner }); onSeal(); }} />}
    </section>
  );
}

/** A date input that keeps what is being typed until it is a whole date. */
function DateField({ value, onPick }: { value: string; onPick: (d: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return <input type="date" value={draft} onChange={(e) => { setDraft(e.target.value); if (/^20\d\d-/.test(e.target.value)) onPick(e.target.value); }} className={`${box} text-foreground [color-scheme:dark]`} />;
}

function PartnerLogo({ kit, partner, onPick }: { kit: Kit; partner: Partner | null; onPick: (p: Partner | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  async function read(file: File | undefined) {
    if (!file) return;
    const p = await readLogo(file, kit).catch(() => null);
    setError(p ? null : "That file did not open as a picture. Use an SVG, PNG, JPG or WebP up to 10 MB.");
    if (p) onPick(p);
  }
  return (
    <div className="grid gap-1.5 text-[13px] text-muted-foreground">
      <span>Partner&apos;s logo</span>
      <div className="flex items-center gap-2">
        {partner && <span className="grid h-10 w-16 shrink-0 place-items-center rounded-md p-1.5" style={{ background: paintHex(kit, partner.on) }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={partner.src} alt="" className="max-h-full max-w-full" /></span>}
        <button type="button" onClick={() => input.current?.click()} className={`${line} flex-1 text-foreground`}><LuImageUp aria-hidden="true" />{partner ? "Change" : "Add their logo"}</button>
        {partner && <button type="button" onClick={() => onPick(null)} className={`${line} text-foreground`}>Remove</button>}
      </div>
      <input ref={input} type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" hidden onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
      {error ? <p role="alert" className="text-rose-300">{error}</p> : !partner && <p className={hint}>Until then their name stands in its place.</p>}
    </div>
  );
}

/** Reads the partner's logo as a PNG (an SVG is drawn large) and picks the kit color it shows on. It stays in this browser. */
async function readLogo(file: File, kit: Kit): Promise<Partner | null> {
  if (file.size > 10_000_000) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const iw = img.naturalWidth || 512, ih = img.naturalHeight || 512, k = file.type === "image/svg+xml" ? 1024 / Math.max(iw, ih) : Math.min(1, 1024 / Math.max(iw, ih));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const px = ctx.getImageData(0, 0, c.width, c.height), ink = logoInk(px.data, px.width, px.height);
    const on = (["text", "ground"] as Paint[]).find((p) => !logoLost(ink, paintHex(kit, p))) ?? "text";
    return { src: c.toDataURL("image/png"), aspect: c.width / c.height, on };
  } finally { URL.revokeObjectURL(url); }
}
