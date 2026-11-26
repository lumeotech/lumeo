"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckIcon, CpuIcon, DownloadIcon, FrameIcon, Loader2Icon, PlusIcon, SparklesIcon, UploadIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isHex } from "@/lib/color";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, palette as paletteOf, type ColorRole, type Kit } from "@/lib/kit";
import { planLayouts, type Layout } from "@/lib/layout";
import { MAX_TEXT, parseAnnouncement, type Parsed } from "@/lib/parse";
import { cn } from "@/lib/utils";
import LayoutSvg from "./LayoutSvg";
import { layoutToPng } from "./render";

type Status = {
  mode: "live" | "mock";
  baseUrl: string;
  webhook: string;
  liveGeneration: string;
  models: { id: string; listedUsdg: number; unit: string; nodesOnline: number }[] | null;
};

type Job = {
  mode: "live" | "mock";
  id: string | null;
  status: string;
  seed: number;
  job: { model: string; width: number; height: number; steps: number; listedUsdg: number; prompt: string } | null;
};

type JobState = { status: string; imageUrl: string | null; note?: string | null; priceUsdg?: number | null };

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const ROLE_LABEL: Record<ColorRole, string> = { ground: "Ground", accent: "Accent", text: "Text", extra: "Extra" };
const POLL_MS = 3000;
const POLL_MAX_MS = 4 * 60_000;

function PanelTitle({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">{children}</p>;
}

/** One kit color: a swatch that opens the system color picker, and the exact hex value. No borders on the swatch. */
function ColorRow({ role, value, onChange, onRemove }: { role: ColorRole; value: string; onChange: (v: string) => void; onRemove?: () => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="flex items-center gap-2.5">
      <label className="relative size-8 shrink-0 cursor-pointer rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.08)]" style={{ background: value }}>
        <span className="sr-only">{ROLE_LABEL[role]} color</span>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <span className="w-14 text-xs text-muted-foreground">{ROLE_LABEL[role]}</span>
      <Input
        value={draft}
        onChange={(e) => {
          const v = e.target.value.toUpperCase();
          setDraft(v);
          if (isHex(v)) onChange(v);
        }}
        aria-label={`${ROLE_LABEL[role]} hex value`}
        className="h-8 border-0 bg-neutral-100 font-mono text-xs shadow-none focus-visible:bg-white"
        maxLength={7}
      />
      {onRemove && (
        <Button size="icon" variant="ghost" className="size-7 shrink-0" onClick={onRemove} aria-label="Remove color"><XIcon className="size-3.5" /></Button>
      )}
    </div>
  );
}

export default function Studio() {
  const [status, setStatus] = useState<Status | null>(null);
  const [colors, setColors] = useState<string[]>([...SAMPLE_KIT.colors.map((c) => c.value), "#FFFFFF"]);
  const [useExtra, setUseExtra] = useState(false);
  const [logo, setLogo] = useState({ ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" });
  const [formatId, setFormatId] = useState<FormatId>("post-16x9");
  const [model, setModel] = useState<"sdxl" | "sd15">("sdxl");
  const [text, setText] = useState("Dev burn 03: 1,000,000 $SMPL");
  const [access, setAccess] = useState("");
  const [guides, setGuides] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [jobState, setJobState] = useState<JobState | null>(null);
  const [selected, setSelected] = useState(0);
  const pollRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/gpunode/status").then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, []);

  const kit: Kit = useMemo(() => {
    const cs = colors.slice(0, useExtra ? 4 : 3).map((value, i) => ({ role: ROLES[i], value }));
    return { ...SAMPLE_KIT, logo: { src: logo.src, aspect: logo.aspect }, colors: cs };
  }, [colors, useExtra, logo]);
  const format = formatById(formatId)!;

  // The plan updates live as the kit, format or sentence change; Generate only fetches the background.
  const draft = useMemo((): { parsed: Parsed | null; layouts: Layout[]; error: string | null } => {
    try {
      const parsed = format.text ? parseAnnouncement(text) : null;
      return { parsed, layouts: planLayouts(kit, format, parsed, job?.seed ?? 1), error: null };
    } catch (e) {
      return { parsed: null, layouts: [], error: (e as Error).message };
    }
  }, [kit, format, text, job?.seed]);
  const sel = draft.layouts[Math.min(selected, Math.max(0, draft.layouts.length - 1))];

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
        setNotice(file.type === "image/png" && Math.min(img.naturalWidth, img.naturalHeight) < 1024 ? "The kit asks for PNG logos of 1024 px or more on the short side." : null);
        setLogo({ src, aspect, name: file.name });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }

  function poll(id: string, started: number) {
    fetch(`/api/generate/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((s) => {
        if (s.error) throw new Error(s.error);
        setJobState(s);
        const showable = s.imageUrl || s.done;
        if (!showable && Date.now() - started < POLL_MAX_MS) pollRef.current = window.setTimeout(() => poll(id, started), POLL_MS);
        else setBusy(false);
      })
      .catch((e) => {
        setError(String(e.message ?? e));
        setBusy(false);
      });
  }

  async function generate() {
    setError(null);
    setJob(null);
    setJobState(null);
    if (pollRef.current) clearTimeout(pollRef.current);
    if (draft.error) return setError(draft.error);
    setBusy(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json", ...(access ? { "x-lumeo-access": access } : {}) },
        body: JSON.stringify({ format: format.id, text, palette: paletteOf(kit), model }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `generate answered ${res.status}`);
      setJob(j);
      if (j.mode === "live" && j.id) poll(j.id, Date.now());
      else {
        setJobState({ status: j.status, imageUrl: null });
        setBusy(false);
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function download(l: Layout) {
    try {
      const blob = await layoutToPng(l, kit.logo.src, { imageUrl: jobState?.imageUrl ?? null, palette: paletteOf(kit), seed: job?.seed ?? 1 });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `lumeo-${l.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      setError(`PNG export: ${(e as Error).message}`);
    }
  }

  const live = status?.mode === "live";
  const waitingForImage = job?.mode === "live" && format.text && !jobState?.imageUrl;
  const bg = { imageUrl: jobState?.imageUrl ?? null, palette: paletteOf(kit), seed: job?.seed ?? 1 };
  const modelInfo = status?.models?.find((m) => m.id === model);
  const canDownload = (l: Layout) => l.pass && !(l.usesBackground && waitingForImage);

  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.25)] ring-1 ring-black/5">
      <div className="grid lg:grid-cols-[272px_minmax(0,1fr)_300px]">
        {/* kit */}
        <aside className="space-y-6 bg-neutral-50/80 p-5">
          <div className="space-y-2.5">
            <PanelTitle>Logo</PanelTitle>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left shadow-sm ring-1 ring-black/5 transition hover:bg-neutral-50"
            >
              <img src={logo.src} alt="" className="size-10 rounded-lg object-contain" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{logo.name}</span>
                <span className="block text-xs text-muted-foreground">SVG or PNG · stays in your browser</span>
              </span>
              <UploadIcon className="size-4 text-muted-foreground" />
            </button>
            <input ref={fileRef} type="file" accept="image/svg+xml,image/png" className="sr-only" onChange={(e) => onLogo(e.target.files?.[0])} />
            {notice && <p className="text-xs text-amber-700">{notice}</p>}
          </div>

          <div className="space-y-2.5">
            <PanelTitle>Colors</PanelTitle>
            {colors.slice(0, useExtra ? 4 : 3).map((c, i) => (
              <ColorRow
                key={i}
                role={ROLES[i]}
                value={c}
                onChange={(v) => setColors((cs) => cs.map((x, j) => (j === i ? v : x)))}
                onRemove={i === 3 ? () => setUseExtra(false) : undefined}
              />
            ))}
            {!useExtra && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={() => setUseExtra(true)}>
                <PlusIcon className="size-3.5" />Add a fourth color
              </Button>
            )}
          </div>

          <div className="space-y-1.5">
            <PanelTitle>Type</PanelTitle>
            <p className="font-heading text-lg leading-none font-extrabold">Bricolage Grotesque 800</p>
            <p className="text-sm">Instrument Sans 500</p>
          </div>

          <div className="space-y-1.5">
            <PanelTitle>Rules</PanelTitle>
            <p className="text-xs text-muted-foreground">Logo clear space {kit.rules.logoClearSpace} × height · text contrast {kit.rules.minTextContrast}:1</p>
          </div>
        </aside>

        {/* canvas */}
        <div className="flex min-h-[560px] min-w-0 flex-col bg-dots">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
            <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground"><FrameIcon className="size-3.5" />{format.name} · {format.width}×{format.height} · {draft.layouts.length} layouts</span>
            <div className="flex items-center gap-2">
              <Checkbox id="guides" checked={guides} onCheckedChange={(v) => setGuides(v === true)} />
              <Label htmlFor="guides" className="text-xs font-normal text-muted-foreground">Safe area and clear space</Label>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center p-5 sm:p-8">
            {draft.error ? (
              <p className="text-sm text-muted-foreground">{draft.error}</p>
            ) : draft.layouts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No layout fits this text in this format. Try a shorter sentence.</p>
            ) : (
              <div className={cn("grid w-full gap-6", format.width / format.height >= 2.5 ? "grid-cols-1" : format.width / format.height > 1.2 ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1 sm:grid-cols-3")}>
                {draft.layouts.map((l, i) => (
                  <button key={l.id} type="button" onClick={() => setSelected(i)} className="group flex min-w-0 flex-col gap-1.5 text-left" aria-pressed={sel?.id === l.id}>
                    <span className={cn("flex items-center gap-1.5 font-mono text-[10px]", sel?.id === l.id ? "text-brand" : "text-muted-foreground")}>
                      {l.pass ? <CheckIcon className="size-3 text-emerald-600" /> : <XIcon className="size-3 text-red-600" />}
                      {l.variant}
                    </span>
                    <span className={cn("block overflow-hidden rounded-[6px] shadow-sm transition", sel?.id === l.id ? "ring-2 ring-brand ring-offset-2 ring-offset-neutral-50" : "ring-1 ring-black/5 group-hover:ring-black/15")}>
                      <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={bg} showGuides={guides} label={`${format.name} layout, ${l.variant}`} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="px-5 pb-4 text-[11px] text-muted-foreground">
            {jobState?.imageUrl ? "Background: generated on GpuNode." : job?.mode === "live" ? "Background: waiting for the GpuNode job." : "Background: mock scene from your palette (no GPU job)."}
          </p>
        </div>

        {/* generate */}
        <aside className="space-y-5 bg-neutral-50/80 p-5">
          <div className="space-y-2">
            <Label className="text-xs">Format</Label>
            <Select value={formatId} onValueChange={(v) => { setFormatId(v as FormatId); setSelected(0); }}>
              <SelectTrigger className="w-full border-0 bg-white shadow-sm ring-1 ring-black/5"><SelectValue /></SelectTrigger>
              <SelectContent>{FORMATS.map((f) => <SelectItem key={f.id} value={f.id}>{f.name} · {f.size}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {format.text && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between"><Label htmlFor="sentence" className="text-xs">One sentence</Label><span className="font-mono text-[10px] text-muted-foreground">{text.length}/{MAX_TEXT}</span></div>
                <Textarea id="sentence" value={text} maxLength={MAX_TEXT} onChange={(e) => setText(e.target.value)} className="min-h-20 border-0 bg-white shadow-sm ring-1 ring-black/5" />
                {draft.parsed && <p className="text-[11px] text-muted-foreground">Headline “{draft.parsed.headline}”{draft.parsed.figures.length ? ` · figures kept as typed: ${draft.parsed.figures.join(", ")}` : ""}</p>}
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Background model</Label>
                <Select value={model} onValueChange={(v) => setModel(v as "sdxl" | "sd15")}>
                  <SelectTrigger className="w-full border-0 bg-white shadow-sm ring-1 ring-black/5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sdxl">SDXL · listed 0.012 USDG / 1024²</SelectItem>
                    <SelectItem value="sd15">SD 1.5 · listed 0.004 USDG / 512²</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {live && (
            <div className="space-y-2">
              <Label htmlFor="access" className="text-xs">Access code</Label>
              <Input id="access" type="password" autoComplete="off" value={access} onChange={(e) => setAccess(e.target.value)} className="border-0 bg-white shadow-sm ring-1 ring-black/5" />
              <p className="text-[11px] text-muted-foreground">Live generation spends the Compute Pass.</p>
            </div>
          )}
          <Button className="h-10 w-full rounded-full" disabled={busy || !!draft.error} onClick={generate}>
            {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            {busy ? "Working…" : format.text ? "Generate background" : "Make token logos"}
          </Button>
          {error && <p role="alert" className="text-xs text-red-600">{error}</p>}

          <div className="space-y-2 rounded-xl bg-white p-3 text-xs shadow-sm ring-1 ring-black/5" role="status">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium"><CpuIcon className="size-3.5" />Compute</span>
              <Badge variant="secondary" className={cn("font-mono text-[10px] font-normal", status?.mode === "mock" && "bg-amber-100 text-amber-900")}>{status ? (status.mode === "mock" ? "Mock mode" : "GpuNode live") : "…"}</Badge>
            </div>
            <p className="text-muted-foreground">
              {status?.mode === "mock" && "No GpuNode key is set: no GPU job is filed and nothing is charged."}
              {status?.mode === "live" && `GpuNode at ${status.baseUrl.replace(/^https?:\/\//, "")}. ${status.liveGeneration}.`}
              {status?.models && ` ${model.toUpperCase()} nodes online: ${modelInfo?.nodesOnline ?? 0}.`}
            </p>
            {job?.job && (
              <p className="font-mono text-[10px] text-muted-foreground">
                {job.mode === "mock" ? "Would file" : "Filed"} {job.job.model.toUpperCase()} {job.job.width}×{job.job.height}, {job.job.steps} steps, listed {job.job.listedUsdg} USDG{job.mode === "mock" ? ". Not sent." : "."}
              </p>
            )}
            {job?.mode === "live" && job.id && (
              <p className="font-mono text-[10px]">Job {job.id.slice(0, 10)}… {jobState?.status ?? job.status}{jobState?.note ? ` (${jobState.note})` : ""}</p>
            )}
            {waitingForImage && !busy && <p className="text-muted-foreground">No image yet. The job keeps running on GpuNode.</p>}
          </div>

          {sel && (
            <div className="space-y-2">
              <PanelTitle>Brand check · {sel.variant}</PanelTitle>
              <ul className="space-y-1.5 text-xs">
                {sel.checks.map((c) => (
                  <li key={c.name} className="flex gap-1.5">
                    {c.pass ? <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-emerald-600" /> : <XIcon className="mt-0.5 size-3.5 shrink-0 text-red-600" />}
                    <span><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">{c.detail}</span></span>
                  </li>
                ))}
              </ul>
              <Button variant="secondary" className="w-full rounded-full bg-white shadow-sm ring-1 ring-black/5" disabled={!canDownload(sel)} onClick={() => download(sel)}>
                <DownloadIcon />Download PNG
              </Button>
              {!sel.pass && <p className="text-[11px] text-muted-foreground">Layouts that fail the brand check can't be downloaded.</p>}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
