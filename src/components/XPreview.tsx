"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LuChartNoAxesColumn, LuCircleAlert, LuCircleCheck, LuHeart, LuMaximize2, LuMessageCircle, LuRepeat2, LuX } from "react-icons/lu";
import { colorOf, type Kit } from "@/lib/kit";
import type { Layout } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { cropIssues, marksOf, xPlacement, X_FEED_W, X_HEADER_W, type Frac, type XPlacement } from "@/lib/x-preview";
import { layoutToBlob, type Background } from "./render";

/**
 * The visual as X shows it, before export (update 20): a post, a link card or a profile header in X's dark or light
 * theme, drawn at X's web size and scaled to fit, plus what the timeline cuts off or covers. Rendered in this browser;
 * nothing is uploaded.
 */
type Theme = "dark" | "light";
type Mode = "feed" | "whole";
const THEMES: Record<Theme, { bg: string; text: string; muted: string; line: string; pill: string }> = {
  dark: { bg: "#000000", text: "#E7E9EA", muted: "#71767B", line: "#2F3336", pill: "#EFF3F4" },
  light: { bg: "#FFFFFF", text: "#0F1419", muted: "#536471", line: "#EFF3F4", pill: "#0F1419" },
};
const FONT = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const MOCK_W = 600;

function Toggle<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md bg-white/[0.05] p-0.5">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={cn("h-6 flex-auto rounded px-2 text-[11px] whitespace-nowrap transition", v === value ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}>{text}</button>
      ))}
    </div>
  );
}

/** The image inside a box of the shown ratio, showing only the crop. */
function Cropped({ src, crop }: { src: string; crop: Frac }) {
  const cw = crop.x1 - crop.x0, ch = crop.y1 - crop.y0;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" draggable={false} className="absolute max-w-none select-none" style={{ width: `${100 / cw}%`, height: `${100 / ch}%`, left: `${(-crop.x0 / cw) * 100}%`, top: `${(-crop.y0 / ch) * 100}%` }} />;
}

/** A box of the whole image placed inside the cropped view, in %. */
const inView = (b: Frac, crop: Frac) => {
  const cw = crop.x1 - crop.x0, ch = crop.y1 - crop.y0;
  return { left: `${((b.x0 - crop.x0) / cw) * 100}%`, top: `${((b.y0 - crop.y0) / ch) * 100}%`, width: `${((b.x1 - b.x0) / cw) * 100}%`, height: `${((b.y1 - b.y0) / ch) * 100}%` };
};

function Avatar({ kit, size, ring }: { kit: Kit; size: number; ring?: string }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ width: size, height: size, background: colorOf(kit, "ground") ?? "#111", boxShadow: ring ? `0 0 0 4px ${ring}` : undefined }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {kit.logo.src && <img src={kit.logo.src} alt="" className="object-contain" style={{ width: size * 0.62, height: size * 0.62 }} />}
    </span>
  );
}

function Mock({ p, src, kit, theme, text, domain }: { p: XPlacement; src: string; kit: Kit; theme: Theme; text: string; domain: string }) {
  const t = THEMES[theme];
  const name = kit.name.trim() || "Your brand";
  const handle = "@" + (name.toLowerCase().replace(/[^a-z0-9_]+/g, "").slice(0, 15) || "yourbrand");
  const label = "rounded px-1 text-[13px] font-bold leading-5 text-white";
  if (p.view === "header") {
    const d = 134;
    return (
      <div style={{ width: X_HEADER_W, background: t.bg, color: t.text, fontFamily: FONT }}>
        <div className="relative overflow-hidden" style={{ height: p.shownH }}><Cropped src={src} crop={p.crop} /></div>
        <div className="relative px-4 pb-4" style={{ paddingTop: d / 2 + 12 }}>
          <span className="absolute left-4" style={{ top: -d / 2 }}><Avatar kit={kit} size={d} ring={t.bg} /></span>
          <span className="absolute top-3 right-4 rounded-full px-4 py-1.5 text-[15px] font-bold" style={{ background: t.pill, color: t.bg }}>Follow</span>
          <p className="text-xl leading-6 font-extrabold">{name}</p>
          <p className="text-[15px]" style={{ color: t.muted }}>{handle}</p>
        </div>
      </div>
    );
  }
  const card = p.view === "card";
  return (
    <div className="flex gap-3 px-4 pt-3 pb-2" style={{ width: MOCK_W, background: t.bg, color: t.text, fontFamily: FONT }}>
      <Avatar kit={kit} size={40} />
      <div className="min-w-0" style={{ width: X_FEED_W }}>
        <p className="flex gap-1 text-[15px] leading-5"><span className="truncate font-bold">{name}</span><span className="shrink-0" style={{ color: t.muted }}>{handle} · now</span></p>
        {text && <p className="mt-0.5 text-[15px] leading-5 break-words">{text}</p>}
        <div className="relative mt-3 overflow-hidden rounded-2xl" style={{ width: X_FEED_W, height: p.shownH, boxShadow: `inset 0 0 0 1px ${t.line}` }}>
          <Cropped src={src} crop={p.crop} />
          {p.covers.map((c) => (
            <span key={c.name} className={cn("absolute flex items-center", label)} style={{ ...inView(c.box, p.crop), background: "rgba(0,0,0,0.77)" }}>{card ? domain : "ALT"}</span>
          ))}
        </div>
        {card && <p className="mt-1 text-[13px]" style={{ color: t.muted }}>From {domain}</p>}
        <div className="mt-3 flex justify-between pr-8 text-[13px]" style={{ color: t.muted }}>
          <LuMessageCircle className="size-[18px]" /><LuRepeat2 className="size-[18px]" /><LuHeart className="size-[18px]" /><LuChartNoAxesColumn className="size-[18px]" />
        </div>
      </div>
    </div>
  );
}

/** The whole image: the part the timeline cuts off dimmed, what X draws over it outlined. */
function Whole({ p, src, layout, bad }: { p: XPlacement; src: string; layout: Layout; bad: Frac[] }) {
  const pct = (b: Frac) => ({ left: `${b.x0 * 100}%`, top: `${b.y0 * 100}%`, width: `${(b.x1 - b.x0) * 100}%`, height: `${(b.y1 - b.y0) * 100}%` });
  return (
    <div className="relative mx-auto overflow-hidden rounded-lg" style={{ aspectRatio: `${layout.width} / ${layout.height}`, maxWidth: `calc(60vh * ${layout.width / layout.height})` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="absolute inset-0 size-full" />
      <div className="absolute outline-2 outline-white/80 outline-dashed" style={{ ...pct(p.crop), boxShadow: "0 0 0 9999px rgba(0,0,0,0.6)" }} />
      {p.covers.map((c) => <div key={c.name} title={c.name} className={cn("absolute bg-amber-300/30 outline-2 outline-amber-300 outline-dashed", c.round && "rounded-t-full")} style={pct(c.box)} />)}
      {bad.map((b, i) => <div key={i} className="absolute rounded-sm outline-2 outline-rose-400" style={pct(b)} />)}
    </div>
  );
}

export default function XPreview({ layout, kit, bg, text, className, expandable }: { layout: Layout; kit: Kit; bg: Background; text: string; className?: string; expandable?: boolean }) {
  const [large, setLarge] = useState(false);
  useEffect(() => {
    if (!large) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setLarge(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [large]);
  const [theme, setTheme] = useState<Theme>("dark");
  const [mode, setMode] = useState<Mode>("feed");
  const [domain, setDomain] = useState("yoursite.com");
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const mock = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 0.5, h: 0 });

  // Render the visual (debounced: Studio re-plans on every keystroke). The shown image is freed only once a newer one
  // replaces it, or when the preview goes away.
  const shown = useRef<string | null>(null);
  useEffect(() => () => { if (shown.current) URL.revokeObjectURL(shown.current); }, []);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      layoutToBlob(layout, kit.logo.src, bg).then((blob) => {
        if (!live) return;
        const url = URL.createObjectURL(blob);
        const old = shown.current;
        shown.current = url;
        setSrc(url); setFailed(false);
        if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
      }).catch(() => live && setFailed(true));
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [layout, kit.logo.src, bg]);

  const cleanDomain = domain.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").slice(0, 40) || "yoursite.com";
  const p = useMemo(() => xPlacement(layout.format, layout.width, layout.height, { alt: true, domain: cleanDomain }), [layout, cleanDomain]);
  const marks = useMemo(() => marksOf(layout), [layout]);
  const issues = useMemo(() => cropIssues(p, marks), [p, marks]);
  const bad = useMemo(() => marks.filter((m) => cropIssues(p, [m]).length).map((m) => m.box), [p, marks]);

  // Scale the X-sized mock to the panel.
  useEffect(() => {
    const measure = () => {
      const w = box.current?.clientWidth ?? 0;
      const mw = p.view === "header" ? X_HEADER_W : MOCK_W;
      const scale = w ? Math.min(1, w / mw) : 0.5;
      setFit({ scale, h: (mock.current?.offsetHeight ?? 0) * scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    if (mock.current) ro.observe(mock.current);
    return () => ro.disconnect();
  }, [p.view, src, mode, theme, text, large]);

  const section = (
    <section className={cn("space-y-2.5 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10", large ? "max-h-full w-[min(680px,100%)] overflow-auto bg-[#0d0c0c] p-5" : className)} aria-label="Preview on X"
      onClick={large ? (e) => e.stopPropagation() : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold">Preview on X</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Toggle label="Theme" value={theme} onChange={setTheme} options={[["dark", "Dark"], ["light", "Light"]]} />
          <Toggle label="View" value={mode} onChange={setMode} options={[["feed", "Feed"], ["whole", "Whole image"]]} />
          {(expandable || large) && (
            <button type="button" onClick={() => setLarge(!large)} aria-label={large ? "Close the larger preview" : "Open a larger preview"} title={large ? "Close (Esc)" : "Larger"}
              className="flex size-7 items-center justify-center rounded-md bg-white/[0.05] text-muted-foreground hover:text-foreground">{large ? <LuX className="size-3.5" /> : <LuMaximize2 className="size-3.5" />}</button>
          )}
        </div>
      </div>
      {p.view === "card" && (
        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">Link domain
          <input value={domain} onChange={(e) => setDomain(e.target.value)} maxLength={60} spellCheck={false} aria-label="Link domain shown on the card"
            className="h-6 min-w-0 flex-1 rounded bg-white/[0.05] px-2 font-mono text-[11px] text-foreground ring-1 ring-white/10 outline-none" />
        </label>
      )}
      <div ref={box} className="overflow-hidden rounded-xl ring-1 ring-white/10" style={mode === "feed" ? { height: fit.h || undefined } : undefined}>
        {!src ? (
          <div className="flex aspect-video items-center justify-center text-[11px] text-muted-foreground">{failed ? "The preview could not be drawn." : "Drawing the preview…"}</div>
        ) : mode === "feed" ? (
          <div ref={mock} style={{ transform: `scale(${fit.scale})`, transformOrigin: "top left", width: p.view === "header" ? X_HEADER_W : MOCK_W }}>
            <Mock p={p} src={src} kit={kit} theme={theme} text={text} domain={cleanDomain} />
          </div>
        ) : (
          <Whole p={p} src={src} layout={layout} bad={bad} />
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">{p.note}{p.view === "post" ? " With alt text, X puts an ALT label on the lower left." : ""}</p>
      {issues.length ? (
        <ul className="space-y-1 text-[11px] text-amber-200">
          {issues.map((s) => <li key={s} className="flex gap-1.5"><LuCircleAlert className="mt-px size-3.5 shrink-0" />{s}</li>)}
        </ul>
      ) : (
        <p className="flex items-center gap-1.5 text-[11px] text-emerald-300"><LuCircleCheck className="size-3.5" />Nothing is cut off or covered.</p>
      )}
      <p className="text-[10px] text-muted-foreground/80">An estimate: X does not publish its crop rules, and its apps differ a little.</p>
    </section>
  );
  if (!large) return section;
  return (
    <>
      <p className={cn("text-[11px] text-muted-foreground", className)}>Preview on X is open in a larger view.</p>
      <div role="dialog" aria-modal="true" aria-label="Preview on X" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm" onClick={() => setLarge(false)}>{section}</div>
    </>
  );
}
