"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, palette as paletteOf, type ColorRole, type Kit } from "@/lib/kit";
import { planLayouts, type Layout } from "@/lib/layout";
import { parseAnnouncement, MAX_TEXT, type Parsed } from "@/lib/parse";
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
  note?: string;
};

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const POLL_MS = 3000;
const POLL_MAX_MS = 4 * 60_000;

export default function Studio() {
  const [status, setStatus] = useState<Status | null>(null);
  const [colors, setColors] = useState<string[]>([...SAMPLE_KIT.colors.map((c) => c.value), "#FFFFFF"]);
  const [useExtra, setUseExtra] = useState(false);
  const [logo, setLogo] = useState(SAMPLE_KIT.logo);
  const [formatId, setFormatId] = useState<FormatId>("post-16x9");
  const [model, setModel] = useState<"sdxl" | "sd15">("sdxl");
  const [text, setText] = useState("Dev burn 03: 1,000,000 $SMPL");
  const [access, setAccess] = useState("");
  const [guides, setGuides] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [jobState, setJobState] = useState<{ status: string; imageUrl: string | null; note?: string | null; priceUsdg?: number | null } | null>(null);
  const [result, setResult] = useState<{ layouts: Layout[]; parsed: Parsed | null; kit: Kit } | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    fetch("/api/gpunode/status").then((r) => r.json()).then(setStatus).catch(() => setStatus(null));
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, []);

  const kit: Kit = useMemo(() => {
    const cs = colors.slice(0, useExtra ? 4 : 3).map((value, i) => ({ role: ROLES[i], value }));
    return { ...SAMPLE_KIT, logo, colors: cs };
  }, [colors, useExtra, logo]);
  const format = formatById(formatId)!;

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
        if (file.type === "image/png" && Math.min(img.naturalWidth, img.naturalHeight) < 1024) setError("Note: the kit asks for PNG logos of 1024 px or more on the short side.");
        else setError(null);
        setLogo({ src, aspect });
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
    setResult(null);
    if (pollRef.current) clearTimeout(pollRef.current);
    let parsed: Parsed | null = null;
    try {
      parsed = format.text ? parseAnnouncement(text) : null;
    } catch (e) {
      return setError((e as Error).message);
    }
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
      setResult({ layouts: planLayouts(kit, format, parsed, j.seed), parsed, kit });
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
      const blob = await layoutToPng(l, result!.kit.logo.src, { imageUrl: jobState?.imageUrl ?? null, palette: paletteOf(result!.kit), seed: job!.seed });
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
  const bg = { imageUrl: jobState?.imageUrl ?? null, palette: result ? paletteOf(result.kit) : [], seed: job?.seed ?? 1 };
  const modelInfo = status?.models?.find((m) => m.id === model);

  return (
    <div className="studio-grid">
      <div className="panel form">
        <div className={`mode${status?.mode !== "live" ? " mock" : ""}`} role="status">
          {!status && "Checking compute mode…"}
          {status?.mode === "mock" && <>MOCK MODE. No GpuNode key is set, so no GPU job is filed and nothing is charged. Backgrounds are placeholder shapes drawn from your palette.</>}
          {status?.mode === "live" && <>LIVE: GpuNode at {status.baseUrl.replace(/^https?:\/\//, "")}. {status.liveGeneration}.</>}
          {status?.models && <> {model.toUpperCase()} nodes online now: {modelInfo?.nodesOnline ?? 0}.</>}
        </div>

        <label className="field">Logo (SVG or PNG, stays in your browser)
          <input type="file" accept="image/svg+xml,image/png" onChange={(e) => onLogo(e.target.files?.[0])} />
        </label>
        <div className="field">Colors (ground, accent, text{useExtra ? ", extra" : ""})
          <div className="swatches">
            {colors.slice(0, useExtra ? 4 : 3).map((c, i) => (
              <input key={i} type="color" aria-label={`${ROLES[i]} color`} value={c} onChange={(e) => {
                const next = [...colors];
                next[i] = e.target.value.toUpperCase();
                setColors(next);
              }} />
            ))}
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 400 }}>
              <input type="checkbox" checked={useExtra} onChange={(e) => setUseExtra(e.target.checked)} />fourth color
            </label>
          </div>
        </div>
        <label className="field">Format
          <select value={formatId} onChange={(e) => setFormatId(e.target.value as FormatId)}>
            {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name} · {f.size}</option>)}
          </select>
        </label>
        {format.text && (
          <>
            <label className="field">One sentence
              <textarea value={text} maxLength={MAX_TEXT} onChange={(e) => setText(e.target.value)} />
            </label>
            <label className="field">Background model
              <select value={model} onChange={(e) => setModel(e.target.value as "sdxl" | "sd15")}>
                <option value="sdxl">SDXL (GpuNode, listed 0.012 USDG per 1024² at 25 steps)</option>
                <option value="sd15">SD 1.5 (GpuNode, listed 0.004 USDG per 512² at 20 steps)</option>
              </select>
            </label>
          </>
        )}
        {live && (
          <label className="field">Access code (live generation spends the Compute Pass)
            <input type="password" autoComplete="off" value={access} onChange={(e) => setAccess(e.target.value)} />
          </label>
        )}
        <button type="button" className="pill pill-grad" disabled={busy} onClick={generate}>
          {busy ? "Working…" : format.text ? "Generate layouts" : "Make token logos"}
        </button>
        {error && <p role="alert" style={{ margin: 0, color: "#b3261e", fontSize: 14 }}>{error}</p>}
      </div>

      <div className="panel out">
        {!result && <p className="note">Results show here. Each one is composed by the layout engine: the logo and text come from the kit, never from the model.</p>}
        {job && (
          <div className="mono" style={{ fontSize: 12, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 4 }}>
            {job.mode === "mock" && job.job && <span>Mock: would file {job.job.model.toUpperCase()} {job.job.width}×{job.job.height}, {job.job.steps} steps, listed {job.job.listedUsdg} USDG. Not sent.</span>}
            {job.mode === "live" && job.id && <span>GpuNode job {job.id.slice(0, 10)}…: {jobState?.status ?? job.status}{jobState?.priceUsdg != null ? `, ${jobState.priceUsdg} USDG held` : ""}{jobState?.note ? ` (${jobState.note})` : ""}</span>}
            {!job.job && <span>Token logo: the mark on a solid kit color, no GPU job.</span>}
            {waitingForImage && busy && <span>Waiting for a node. The layouts below show the plan; the background fills in when the job is done.</span>}
            {waitingForImage && !busy && <span>No image yet. The job keeps running on GpuNode; generate again later or check the job on gpu.invalid.</span>}
          </div>
        )}
        {result && (
          <>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />Show safe area and logo clear space
            </label>
            <div className="results">
              {result.layouts.map((l) => (
                <div className="result" key={l.id}>
                  <LayoutSvg layout={l} logoSrc={result.kit.logo.src} bg={bg} showGuides={guides} label={`${format.name} layout, ${l.variant}`} />
                  <div className="row">
                    <span>{l.variant} · {l.pass ? "brand check passed" : "brand check failed"}</span>
                    <button type="button" className="small-btn" disabled={!l.pass || (l.usesBackground && waitingForImage)} onClick={() => download(l)}>PNG</button>
                  </div>
                  <ul className="checks">
                    {l.checks.map((c) => <li key={c.name} className={c.pass ? "" : "fail"}>{c.pass ? "✓" : "✗"} {c.name}: {c.detail}</li>)}
                  </ul>
                </div>
              ))}
            </div>
            {result.layouts.length === 0 && <p className="note">No layout fits this text in this format. Try a shorter sentence.</p>}
          </>
        )}
      </div>
    </div>
  );
}
