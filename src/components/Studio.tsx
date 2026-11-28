"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  LuArrowLeft, LuCheck, LuDownload, LuEye, LuEyeOff, LuGrid2X2, LuImage, LuLoaderCircle, LuPenTool, LuPlus, LuRotateCcw, LuShuffle, LuSparkles, LuSquare, LuUpload, LuX,
} from "react-icons/lu";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isHex } from "@/lib/color";
import { FORMATS, formatById, type Format, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, palette as paletteOf, type ColorRole, type FontKey, type Kit } from "@/lib/kit";
import { sentenceOf, type Direction } from "@/lib/ai-guard";
import { editables } from "@/lib/edit";
import { dominantColors, suggestKit } from "@/lib/palette-extract";
import { planLayouts, type Layout } from "@/lib/layout";
import { features, rank } from "@/lib/ranker";
import { MAX_TEXT, parseAnnouncement, type Parsed } from "@/lib/parse";
import { cn } from "@/lib/utils";
import Workspace from "./Workspace";
import LayoutSvg from "./LayoutSvg";
import { layoutToPng } from "./render";

/**
 * Lumeo Studio (preview). Everything runs in the browser: the kit, the layout plans, the brand checks and the PNG
 * export. Backgrounds are mock gradients from the palette until GPU rendering is connected; when the server reports
 * live compute, "New variation" files a real background job instead (access code required).
 */

type Status = { mode: "live" | "mock"; models: { id: string; nodesOnline: number }[] | null };
type JobState = { status: string; imageUrl: string | null };
type Saved = { colors: string[]; useExtra: boolean; logo: { src: string; aspect: number; name: string }; display: FontKey; body: FontKey; text: string; formatId: FormatId };

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const ROLE_LABEL: Record<ColorRole, string> = { ground: "Background", accent: "Accent", text: "Text", extra: "Extra" };
const FONTS: { key: FontKey; label: string; cssVar: string }[] = [
  { key: "display", label: "Bricolage Grotesque", cssVar: "var(--font-display)" },
  { key: "text", label: "Instrument Sans", cssVar: "var(--font-text)" },
  { key: "mono", label: "JetBrains Mono", cssVar: "var(--font-jetbrains)" },
];
const PRESETS = ["Weekend update: v2 is live", "New release: faster exports for every format", "The docs are live: how Lumeo keeps one brand", "Community call this Friday"];
const STORE = "lumeo.studio.v1";
const CONSENT = "lumeo.consent.v1";

/** How an edited layout differs from its plan: per layer, offsets as a share of the format and a scale factor. */
function editsOf(planned: Layout, edited: Layout) {
  const a = editables(planned);
  return editables(edited).flatMap((e) => {
    const o = a.find((x) => x.index === e.index);
    if (!o) return [];
    const d = { kind: e.kind, dx: (e.rect.x - o.rect.x) / planned.width, dy: (e.rect.y - o.rect.y) / planned.height, k: e.rect.w / o.rect.w };
    return Math.abs(d.dx) > 1e-3 || Math.abs(d.dy) > 1e-3 || Math.abs(d.k - 1) > 1e-3 ? [d] : [];
  });
}

/** Opt-in only: anonymous layout choices, never the logo, the colors or the sentence itself. */
function sendEvent(payload: Record<string, unknown>) {
  try {
    const body = new Blob([JSON.stringify({ v: 1, ...payload })], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/events", body)) void fetch("/api/events", { method: "POST", body, keepalive: true });
  } catch { /* telemetry must never break the studio */ }
}
const POLL_MS = 3000;
const POLL_MAX_MS = 4 * 60_000;

const DEFAULTS: Saved = {
  colors: [...SAMPLE_KIT.colors.map((c) => c.value), "#7B3FE4"],
  useExtra: false,
  logo: { ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" },
  display: "display",
  body: "text",
  text: PRESETS[0],
  formatId: "post-16x9",
};

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return DEFAULTS;
    const s = JSON.parse(raw) as Partial<Saved>;
    return { ...DEFAULTS, ...s, colors: Array.isArray(s.colors) && s.colors.every(isHex) ? s.colors : DEFAULTS.colors, formatId: s.formatId && formatById(s.formatId) ? s.formatId : DEFAULTS.formatId };
  } catch {
    return DEFAULTS;
  }
}

function Step({ n, title, children, aside }: { n: number; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-5 place-items-center rounded-full bg-orange-400/15 font-mono text-[10px] text-orange-300">{n}</span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** One kit color: a round swatch that opens the system picker, and its exact hex value. */
function ColorRow({ role, value, onChange, onRemove }: { role: ColorRole; value: string; onChange: (v: string) => void; onRemove?: () => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="group flex items-center gap-2.5">
      <label className="relative size-9 shrink-0 cursor-pointer rounded-full ring-1 ring-white/15 transition duration-200 group-hover:ring-white/40 motion-safe:hover:scale-110" style={{ background: value }}>
        <span className="sr-only">{ROLE_LABEL[role]} color</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <span className="w-20 text-xs text-muted-foreground">{ROLE_LABEL[role]}</span>
      <Input
        value={draft}
        onChange={(e) => {
          const v = e.target.value.toUpperCase();
          setDraft(v);
          if (isHex(v)) onChange(v);
        }}
        aria-label={`${ROLE_LABEL[role]} hex value`}
        aria-invalid={!isHex(draft)}
        className="h-8 border-0 bg-white/[0.05] font-mono text-xs shadow-none focus-visible:bg-white/[0.08]"
        maxLength={7}
      />
      {onRemove && <Button size="icon" variant="ghost" className="size-7 shrink-0" onClick={onRemove} aria-label="Remove color"><LuX className="size-3.5" /></Button>}
    </div>
  );
}

/** A format as a tile with its real proportions. */
function FormatTile({ f, active, onClick }: { f: Format; active: boolean; onClick: () => void }) {
  const r = f.width / f.height;
  const w = r >= 1 ? 40 : 40 * r, h = r >= 1 ? 40 / r : 40;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("group flex items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition duration-200", active ? "bg-orange-400/10 ring-orange-400/50" : "bg-white/[0.03] ring-white/10 hover:bg-white/[0.06] hover:ring-white/20")}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#0f0d0c]">
        <span className={cn("rounded-[3px] transition duration-300", active ? "bg-[linear-gradient(120deg,#ffb627,#ff6b35_34%,#e0348c_68%,#7b3fe4)]" : "bg-white/25 group-hover:bg-white/40")} style={{ width: w, height: h }} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{f.name}</span>
        <span className="block font-mono text-[10px] text-muted-foreground">{f.size}</span>
      </span>
    </button>
  );
}

export default function Studio() {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<Saved>(DEFAULTS);
  const [status, setStatus] = useState<Status | null>(null);
  const [view, setView] = useState<"one" | "all">("one");
  const [guides, setGuides] = useState(false);
  const [seed, setSeed] = useState(1);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [access, setAccess] = useState("");
  const [jobState, setJobState] = useState<JobState | null>(null);
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState<Layout | null>(null);
  const [consent, setConsent] = useState(false);
  const [exported, setExported] = useState(false);
  const [aiOn, setAiOn] = useState(false);
  const [mode, setMode] = useState<"ai" | "write">("ai");
  const [idea, setIdea] = useState("");
  const [thinking, setThinking] = useState(false);
  const [directions, setDirections] = useState<Direction[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [wantVariant, setWantVariant] = useState<string | null>(null);
  const [logoColors, setLogoColors] = useState<string[] | null>(null);
  const pollRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Restore the last kit from this browser, then keep saving it.
  useEffect(() => {
    setSaved(load());
    try { setConsent(localStorage.getItem(CONSENT) === "yes"); } catch { /* ignore */ }
    setReady(true);
    fetch("/api/compute/status").then((r) => r.json()).then((s) => setStatus({ mode: s.mode, models: Array.isArray(s.models) ? s.models : null })).catch(() => setStatus(null));
    fetch("/api/ai/brief").then((r) => r.json()).then((s) => { setAiOn(!!s.configured); if (!s.configured) setMode("write"); }).catch(() => setMode("write"));
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode or full storage: the studio still works */ }
  }, [saved, ready]);

  const set = <K extends keyof Saved>(k: K, v: Saved[K]) => setSaved((s) => ({ ...s, [k]: v }));
  const { colors, useExtra, logo, display, body, text, formatId } = saved;

  const kit: Kit = useMemo(() => ({
    ...SAMPLE_KIT,
    logo: { src: logo.src, aspect: logo.aspect },
    colors: colors.slice(0, useExtra ? 4 : 3).map((value, i) => ({ role: ROLES[i], value })),
    type: { display, text: body },
  }), [colors, useExtra, logo, display, body]);
  const format = formatById(formatId)!;

  const parsed = useMemo((): { value: Parsed | null; error: string | null } => {
    try { return { value: parseAnnouncement(text), error: null }; } catch (e) { return { value: null, error: (e as Error).message }; }
  }, [text]);

  const layouts = useMemo(() => {
    if (format.text && !parsed.value) return [];
    return rank(planLayouts(kit, format, format.text ? parsed.value : null, seed));
  }, [kit, format, parsed.value, seed]);
  const sel = layouts[Math.min(selected, Math.max(0, layouts.length - 1))];
  // Leaving the plan (new kit, format, sentence or variation) ends an edit.
  useEffect(() => { setEditing(false); setEdited(null); }, [sel?.id, view]);
  const active = edited ?? sel;
  // After an AI direction is applied, select the layout variant the art director asked for.
  useEffect(() => {
    if (!wantVariant) return;
    const i = layouts.findIndex((l) => l.variant === wantVariant && l.pass);
    if (i >= 0) setSelected(i);
    setWantVariant(null);
  }, [layouts, wantVariant]);

  async function getDirections() {
    setThinking(true);
    setAiError(null);
    setDirections([]);
    try {
      const fmt = format.text ? format.id : "post-16x9";
      const res = await fetch("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idea, format: fmt }) });
      const j = (await res.json()) as { directions?: Direction[]; error?: string };
      if (!res.ok || !j.directions) throw new Error(j.error ?? "The AI could not write directions.");
      setDirections(j.directions);
    } catch (e) {
      setAiError((e as Error).message);
    } finally {
      setThinking(false);
    }
  }

  function applyDirection(d: Direction) {
    set("text", sentenceOf(d));
    setWantVariant(d.variant);
    setView("one");
  }
  const onEdit = useCallback((l: Layout) => setEdited(l), []);
  function toggleConsent(on: boolean) {
    setConsent(on);
    try { localStorage.setItem(CONSENT, on ? "yes" : "no"); } catch { /* ignore */ }
  }

  const allFormats = useMemo(() => {
    if (view !== "all") return [];
    return FORMATS.map((f) => {
      const ls = f.text && !parsed.value ? [] : planLayouts(kit, f, f.text ? parsed.value : null, seed);
      const ranked = rank(ls);
      return { f, layout: ranked[0] ?? null };
    });
  }, [view, kit, parsed.value, seed]);

  const bg = { imageUrl: jobState?.imageUrl ?? null, palette: paletteOf(kit), seed };
  const live = status?.mode === "live";

  function onLogo(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(svg\+xml|png)$/.test(file.type)) return setError("Logo: SVG or PNG only.");
    if (file.size > 1_000_000) return setError("Logo: 1 MB at most.");
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
        setError(null);
        setNotice(file.type === "image/png" && Math.min(img.naturalWidth, img.naturalHeight) < 1024 ? "For sharp exports, use a PNG of at least 1024 px on its short side, or an SVG." : null);
        set("logo", { src, aspect, name: file.name });
        // Read the logo's colors on this device and offer them as a starting kit.
        try {
          const c = document.createElement("canvas");
          c.width = 96; c.height = Math.max(1, Math.round(96 / aspect));
          const ctx = c.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(img, 0, 0, c.width, c.height);
            const cs = dominantColors(ctx.getImageData(0, 0, c.width, c.height).data);
            setLogoColors(cs.length ? suggestKit(cs, SAMPLE_KIT.rules.minTextContrast) : null);
          }
        } catch { setLogoColors(null); }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    onLogo(e.dataTransfer.files?.[0]);
  }

  function poll(id: string, started: number) {
    fetch(`/api/generate/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((s) => {
        if (s.error) throw new Error(s.error);
        setJobState({ status: s.status, imageUrl: s.imageUrl ?? null });
        if (!(s.imageUrl || s.done) && Date.now() - started < POLL_MAX_MS) pollRef.current = window.setTimeout(() => poll(id, started), POLL_MS);
        else setBusy(false);
      })
      .catch((e) => { setError(String(e.message ?? e)); setBusy(false); });
  }

  /** A new background variation: a new seed in preview mode, a real GPU job when compute is live. */
  async function variation() {
    setError(null);
    if (!live) { setSeed((s) => s + 1); return; }
    if (parsed.error && format.text) return setError(parsed.error);
    setBusy(true);
    setJobState(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json", ...(access ? { "x-lumeo-access": access } : {}) },
        // Use SDXL only when the network has SDXL nodes online; otherwise SD 1.5, which every image node runs.
        body: JSON.stringify({ format: format.id, text, palette: paletteOf(kit), model: status?.models?.some((m) => m.id === "sdxl" && m.nodesOnline > 0) ? "sdxl" : "sd15" }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `generate answered ${res.status}`);
      setSeed(j.seed ?? seed + 1);
      if (j.mode === "live" && j.id) poll(j.id, Date.now());
      else setBusy(false);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function download(l: Layout, name: string) {
    try {
      const blob = await layoutToPng(l, kit.logo.src, bg);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `lumeo-${name}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      setError(`PNG export: ${(e as Error).message}`);
    }
  }

  async function downloadOne(l: Layout) {
    await download(l, l.id);
    setExported(true);
    if (consent && sel) {
      const changes = edited ? editsOf(sel, edited) : [];
      sendEvent({ kind: "download", format: format.id, variants: layouts.map((x) => x.variant), shown: layouts.map(features), chosen: layouts.indexOf(sel), edited: changes.length > 0, edits: changes, fonts: [display, body], colors: kit.colors.length, textLength: text.length, figures: parsed.value?.figures.length ?? 0 });
    }
  }

  async function downloadAll() {
    if (consent) sendEvent({ kind: "download-all", formats: allFormats.filter((x) => x.layout?.pass).map((x) => x.f.id), fonts: [display, body], colors: kit.colors.length, textLength: text.length });
    for (const { f, layout } of allFormats) {
      if (layout?.pass) {
        await download(layout, `${f.id}-${layout.variant}`);
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }

  function reset() {
    setSaved(DEFAULTS);
    setSeed(1);
    setSelected(0);
    setNotice(null);
    setError(null);
  }

  const passing = layouts.filter((l) => l.pass).length;
  const tooLong = format.text && text.length > format.maxChars;

  return (
    <>
    {editing && sel && (
      <Workspace key={sel.id} planned={sel} initial={edited ?? undefined} kit={kit} format={format} parsed={format.text ? parsed.value : null} bg={bg} source={text} ai={aiOn}
        onClose={() => setEditing(false)} onChange={onEdit} onDownload={(l) => void downloadOne(l)} />
    )}
    <div className="overflow-hidden rounded-3xl bg-card shadow-[0_40px_120px_-50px_rgba(255,107,53,0.35)] ring-1 ring-white/10">
      {/* progress: where the person is in the flow */}
      {(() => {
        const steps = [
          { label: "Brand kit", done: true, note: logo.name === DEFAULTS.logo.name ? "sample" : "yours" },
          { label: "Format", done: true, note: format.name },
          { label: "Words", done: !format.text || !!parsed.value, note: format.text ? (parsed.value ? `${text.length} chars` : "needed") : "none" },
          { label: "Edit", done: !!edited, note: edited ? "edited" : "optional" },
          { label: "Export", done: exported, note: exported ? "done" : "PNG" },
        ];
        const reached = steps.filter((x) => x.done).length;
        return (
          <div className="relative border-b border-white/10 bg-white/[0.02] px-5 py-3">
            <ol className="relative z-10 grid grid-cols-5 gap-2">
              {steps.map((st, i) => (
                <li key={st.label} className="flex min-w-0 items-center gap-2.5">
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full font-mono text-[10px] transition", st.done ? "bg-[linear-gradient(135deg,#ffb627,#ff6b35_50%,#e0348c)] text-white shadow-[0_0_16px_-2px_rgba(255,107,53,0.7)]" : "bg-white/[0.06] text-muted-foreground ring-1 ring-white/10")}>
                    {st.done ? <LuCheck className="size-3" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block truncate text-xs font-medium", st.done ? "text-foreground" : "text-muted-foreground")}>{st.label}</span>
                    <span className="block truncate font-mono text-[10px] text-muted-foreground">{st.note}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/[0.04]"><div className="h-full bg-[linear-gradient(90deg,#ffb627,#ff6b35,#e0348c,#7b3fe4)] transition-all duration-700" style={{ width: `${(reached / steps.length) * 100}%` }} /></div>
          </div>
        );
      })()}
      <div className="grid lg:grid-cols-[300px_minmax(0,1fr)_320px]">
        {/* 1. brand kit */}
        <aside className="space-y-7 border-b border-white/10 bg-white/[0.02] p-5 lg:border-r lg:border-b-0">
          <Step n={1} title="Brand kit" aside={<span className="flex items-center gap-1 font-mono text-[10px] text-emerald-300"><LuCheck className="size-3" />Saved in this browser</span>}>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn("group flex w-full items-center gap-3 rounded-2xl border border-dashed p-3 text-left transition duration-200", dragging ? "border-orange-400 bg-orange-400/10" : "border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.05]")}
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#0f0d0c]"><img src={logo.src} alt="" className="size-9 object-contain" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{logo.name}</span>
                <span className="block text-xs text-muted-foreground">Drop or click · SVG or PNG</span>
              </span>
              <LuUpload className="size-4 text-muted-foreground transition group-hover:text-orange-300 motion-safe:group-hover:-translate-y-0.5" />
            </button>
            <input ref={fileRef} type="file" accept="image/svg+xml,image/png" className="sr-only" onChange={(e) => onLogo(e.target.files?.[0])} />
            {notice && <p className="text-xs text-amber-300">{notice}</p>}
            {logoColors && (
              <div className="flex items-center gap-3 rounded-2xl bg-orange-400/[0.06] p-3 ring-1 ring-orange-400/25">
                <LuSparkles className="size-4 shrink-0 text-orange-300" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium">Colors from your logo</p>
                  <div className="mt-1.5 flex gap-1">{logoColors.map((c) => <span key={c} className="size-5 rounded-full ring-1 ring-white/20" style={{ background: c }} />)}</div>
                </div>
                <Button size="sm" className="h-7 rounded-full px-3 text-xs" onClick={() => { set("colors", [...logoColors, colors[3] ?? "#7B3FE4"]); setLogoColors(null); }}>Apply</Button>
              </div>
            )}
          </Step>

          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted-foreground">Colors</p>
            {colors.slice(0, useExtra ? 4 : 3).map((c, i) => (
              <ColorRow key={i} role={ROLES[i]} value={c} onChange={(v) => set("colors", colors.map((x, j) => (j === i ? v : x)))} onRemove={i === 3 ? () => set("useExtra", false) : undefined} />
            ))}
            {!useExtra && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={() => set("useExtra", true)}>
                <LuPlus className="size-3.5" />Add a fourth color
              </Button>
            )}
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted-foreground">Typefaces</p>
            {([["Headline", "display"], ["Body", "body"]] as const).map(([label, key]) => (
              <div key={key} className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {FONTS.map((ft) => {
                    const on = (key === "display" ? display : body) === ft.key;
                    return (
                      <button key={ft.key} type="button" onClick={() => set(key, ft.key)} aria-pressed={on} title={ft.label}
                        className={cn("rounded-lg py-2 text-lg leading-none ring-1 transition duration-200", on ? "bg-orange-400/10 ring-orange-400/50" : "bg-white/[0.03] ring-white/10 hover:bg-white/[0.06]")}
                        style={{ fontFamily: ft.cssVar, fontWeight: key === "display" ? 800 : 500 }}>
                        Aa
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={reset}><LuRotateCcw className="size-3.5" />Reset to the sample kit</Button>
        </aside>

        {/* canvas */}
        <div id="studio-canvas" className="flex min-h-[600px] min-w-0 scroll-mt-20 flex-col bg-dots">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
            <div className="flex rounded-full bg-black/30 p-1 ring-1 ring-white/10" role="tablist" aria-label="View">
              {([["one", "This format", LuSquare], ["all", "All formats", LuGrid2X2]] as const).map(([v, label, Icon]) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                  className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition", view === v ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="size-3.5" />{label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="h-8 rounded-full text-xs text-muted-foreground" onClick={() => setGuides((g) => !g)} aria-pressed={guides}>
                {guides ? <LuEyeOff className="size-3.5" /> : <LuEye className="size-3.5" />}{guides ? "Hide guides" : "Show guides"}
              </Button>
              <Button variant="ghost" size="sm" className="h-8 rounded-full text-xs text-muted-foreground" onClick={variation} disabled={busy}>
                {busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuShuffle className="size-3.5" />}New variation
              </Button>
            </div>
          </div>

          <div className="flex flex-1 items-start justify-center p-5 sm:p-8">
            {view === "one" ? (
              format.text && parsed.error ? (
                <p className="text-sm text-muted-foreground">{parsed.error}</p>
              ) : layouts.length === 0 ? (
                <p className="max-w-sm text-center text-sm text-muted-foreground">No layout fits this sentence in a {format.name.toLowerCase()}. Try a shorter one.</p>
              ) : (
                <div className={cn("grid w-full gap-6", format.width / format.height >= 2.5 ? "grid-cols-1" : format.width / format.height > 1.2 ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1 sm:grid-cols-3")}>
                  {layouts.map((l, i) => (
                    <button key={l.id} type="button" onClick={() => setSelected(i)} className="group flex min-w-0 flex-col gap-2 text-left" aria-pressed={sel?.id === l.id}>
                      <span className={cn("flex items-center gap-1.5 font-mono text-[10px] capitalize", sel?.id === l.id ? "text-orange-300" : "text-muted-foreground")}>
                        {l.pass ? <LuCheck className="size-3 text-emerald-400" /> : <LuX className="size-3 text-red-400" />}
                        {l.variant}
                        {i === 0 && l.pass && <span className="ml-1 flex items-center gap-1 rounded-full bg-orange-400/15 px-1.5 py-0.5 text-[9px] tracking-wider text-orange-300 uppercase"><LuSparkles className="size-2.5" />Recommended</span>}
                      </span>
                      <span className={cn("block overflow-hidden rounded-lg transition duration-300", sel?.id === l.id ? "ring-2 ring-orange-400 ring-offset-2 ring-offset-[#0f0d0c]" : "ring-1 ring-white/10 group-hover:ring-white/30 motion-safe:group-hover:-translate-y-0.5")}>
                        <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={bg} showGuides={guides} label={`${format.name} layout, ${l.variant}`} />
                      </span>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="grid w-full gap-6 sm:grid-cols-2">
                {allFormats.map(({ f, layout }) => (
                  <div key={f.id} className="group flex min-w-0 flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                        {layout?.pass ? <LuCheck className="size-3 text-emerald-400" /> : <LuX className="size-3 text-red-400" />}{f.name} · {f.size}
                      </span>
                      {layout?.pass && (
                        <button type="button" onClick={() => download(layout, `${f.id}-${layout.variant}`)} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-muted-foreground transition hover:bg-white/10 hover:text-foreground">
                          <LuDownload className="size-3" />PNG
                        </button>
                      )}
                    </div>
                    {layout ? (
                      <span className="block overflow-hidden rounded-lg ring-1 ring-white/10 transition duration-300 group-hover:ring-white/30">
                        <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bg} showGuides={guides} label={`${f.name}, ${layout.variant}`} />
                      </span>
                    ) : (
                      <span className="grid aspect-video place-items-center rounded-lg bg-white/[0.03] p-4 text-center text-xs text-muted-foreground ring-1 ring-white/10">Too long for this format ({text.length}/{f.maxChars} characters)</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <p className="border-t border-white/10 px-5 py-3 text-[11px] text-muted-foreground">
            {jobState?.imageUrl ? "Background rendered on GPU." : "Preview: backgrounds are gradients from your palette. Logo and text are placed by the layout engine, exactly as in export."}
          </p>
        </div>

        {/* 2. format, 3. sentence, export */}
        <aside className="space-y-7 border-t border-white/10 bg-white/[0.02] p-5 lg:border-t-0 lg:border-l">
          <Step n={2} title="Format">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {FORMATS.map((f) => <FormatTile key={f.id} f={f} active={f.id === formatId} onClick={() => { set("formatId", f.id); setSelected(0); setView("one"); }} />)}
            </div>
          </Step>

          <Step n={3} title="One sentence" aside={<span className={cn("font-mono text-[10px]", tooLong ? "text-amber-300" : "text-muted-foreground")}>{text.length}/{format.text ? format.maxChars : MAX_TEXT}</span>}>
            {aiOn && (
              <div className="flex rounded-full bg-black/30 p-1 ring-1 ring-white/10" role="tablist" aria-label="How to write">
                {([["ai", "AI art director"], ["write", "Write it myself"]] as const).map(([m, label]) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                    className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-[11px] transition", mode === m ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>
                    {m === "ai" && <LuSparkles className="size-3" />}{label}
                  </button>
                ))}
              </div>
            )}
            {aiOn && mode === "ai" && (
              <div className="space-y-2.5">
                <Textarea value={idea} maxLength={600} onChange={(e) => setIdea(e.target.value)} placeholder="Tell the AI what you're announcing, in your own words. Numbers are kept exactly." className="min-h-24 border-0 bg-white/[0.05] shadow-none ring-1 ring-white/10 focus-visible:ring-orange-400/50" />
                <Button className="h-9 w-full rounded-full" onClick={getDirections} disabled={thinking || idea.trim().length < 4}>
                  {thinking ? <LuLoaderCircle className="animate-spin" /> : <LuSparkles />}{thinking ? "Art directing…" : "Get 3 directions"}
                </Button>
                {aiError && <p role="alert" className="text-xs text-red-400">{aiError}</p>}
                {thinking && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/[0.04] ring-1 ring-white/10" />)}</div>}
                {directions.map((d) => (
                  <button key={d.name + d.headline} type="button" onClick={() => applyDirection(d)}
                    className="group w-full space-y-1.5 rounded-2xl bg-white/[0.03] p-3 text-left ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:ring-orange-400/40">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] tracking-wider text-orange-300 uppercase">{d.name}</span>
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[9px] text-muted-foreground capitalize">{d.variant} · {d.mood}</span>
                    </div>
                    <p className="font-heading text-[15px] leading-tight font-extrabold">{d.headline}</p>
                    {d.support && <p className="text-xs text-foreground/80">{d.support}</p>}
                    <p className="text-[11px] text-muted-foreground">{d.why}</p>
                    <p className="text-[11px] font-medium text-orange-300 opacity-0 transition group-hover:opacity-100">Use this direction →</p>
                  </button>
                ))}
              </div>
            )}
            <Textarea id="sentence" value={text} maxLength={MAX_TEXT} onChange={(e) => set("text", e.target.value)} placeholder="What are you announcing?" className="min-h-24 border-0 bg-white/[0.05] shadow-none ring-1 ring-white/10 focus-visible:ring-orange-400/50" />
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p} type="button" onClick={() => set("text", p)} className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-muted-foreground ring-1 ring-white/10 transition hover:bg-white/[0.08] hover:text-foreground">
                  {p.split(":")[0]}
                </button>
              ))}
            </div>
            {parsed.value && format.text && (
              <p className="text-[11px] text-muted-foreground">Headline “{parsed.value.headline}”{parsed.value.figures.length ? ` · numbers kept exactly: ${parsed.value.figures.join(", ")}` : ""}</p>
            )}
            {!format.text && <p className="text-[11px] text-muted-foreground">The logo mark has no text: it is your logo on a solid kit color.</p>}
          </Step>

          {live && (
            <div className="space-y-2">
              <Label htmlFor="access" className="text-xs">Access code</Label>
              <Input id="access" type="password" autoComplete="off" value={access} onChange={(e) => setAccess(e.target.value)} className="border-0 bg-white/[0.05] ring-1 ring-white/10" />
            </div>
          )}

          {view === "one" && sel && active && (
            <section className="space-y-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold capitalize">{sel.variant} layout{edited ? " · edited" : ""}</p>
                <span className={cn("rounded-full px-2 py-0.5 font-mono text-[10px]", active.pass ? "bg-emerald-400/10 text-emerald-300" : "bg-red-400/10 text-red-300")}>
                  {active.checks.filter((c) => c.pass).length}/{active.checks.length} checks
                </span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {active.checks.map((c) => (
                  <li key={c.name} className="flex gap-1.5">
                    {c.pass ? <LuCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-400" /> : <LuX className="mt-0.5 size-3.5 shrink-0 text-red-400" />}
                    <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
                  </li>
                ))}
              </ul>
              <Button className="h-10 w-full rounded-full" disabled={!active.pass} onClick={() => downloadOne(active)}>
                <LuDownload />Download PNG
              </Button>
              <Button variant="secondary" className="h-9 w-full rounded-full bg-white/[0.05] ring-1 ring-white/10" onClick={() => setEditing(true)}>
                <LuPenTool />{edited ? "Continue editing" : "Open in editor"}
              </Button>
              {!active.pass && <p className="text-[11px] text-muted-foreground">Only layouts that pass every check can be downloaded.</p>}
              {edited && <button type="button" onClick={() => setEdited(null)} className="flex w-full items-center justify-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground"><LuArrowLeft className="size-3" />Discard edits</button>}
              {active.pass && !edited && <p className="text-center text-[11px] text-muted-foreground">{format.width} × {format.height} px · {passing} of {layouts.length} layouts pass</p>}
            </section>
          )}

          {view === "all" && (
            <section className="space-y-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
              <p className="flex items-center gap-2 text-sm font-semibold"><LuImage className="size-4 text-orange-300" />Every format at once</p>
              <p className="text-xs text-muted-foreground">The best passing layout for each format, from the same sentence and kit.</p>
              <Button className="h-10 w-full rounded-full" onClick={downloadAll} disabled={!allFormats.some((x) => x.layout?.pass)}>
                <LuDownload />Download all ({allFormats.filter((x) => x.layout?.pass).length})
              </Button>
            </section>
          )}

          {error && <p role="alert" className="text-xs text-red-400">{error}</p>}

          <div className="flex items-start gap-2.5 rounded-2xl bg-white/[0.02] p-3 ring-1 ring-white/10">
            <Checkbox id="consent" checked={consent} onCheckedChange={(v) => toggleConsent(v === true)} className="mt-0.5" />
            <label htmlFor="consent" className="text-[11px] leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Help improve Lumeo.</span> Share which layouts you keep and how you edit them. Never your logo, colors or text. <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy</Link>
            </label>
          </div>
        </aside>
      </div>
    </div>
    </>
  );
}
