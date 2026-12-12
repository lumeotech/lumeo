"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  LuArrowLeft, LuBot, LuCheck, LuClipboardCopy, LuCopy, LuDownload, LuEye, LuEyeOff, LuFileDown, LuFileUp, LuGrid2X2, LuImage, LuLayers, LuLink, LuLoaderCircle, LuPenTool, LuPlus,
  LuCalendarDays, LuContrast, LuIdCard, LuRotateCcw, LuRows3, LuShieldCheck, LuShuffle, LuSparkles, LuSquare, LuTrash2, LuTriangleAlert, LuUpload, LuVideo, LuX,
} from "react-icons/lu";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sentenceOf, type Direction } from "@/lib/ai-guard";
import { contrast, isHex } from "@/lib/color";
import { editables } from "@/lib/edit";
import { FORMATS, formatById, type Format } from "@/lib/formats";
import { SAMPLE_KIT, palette as paletteOf, type ColorRole, type FontKey, type Kit } from "@/lib/kit";
import { BG_LABEL, BG_STYLES, planLayouts, VARIANT_LABEL, type Layout } from "@/lib/layout";
import { POST_TEMPLATES } from "@/lib/templates";
import { templateLayout, type MyTemplate } from "@/lib/my-templates";
import { AD_TEMPLATES } from "@/lib/ad-templates";
import { kept, loadTemplates, LOCAL_CHANGE } from "./account/local";
import { dominantColors, suggestKit } from "@/lib/palette-extract";
import { MAX_TEXT, parseAnnouncement, type Parsed } from "@/lib/parse";
import { features, rank } from "@/lib/ranker";
import { proofLine, proofPath, proofUrl, shortTx, type ChainSource } from "@/lib/proof";
import { makeReceipt, receiptJson, sha256Hex, type Receipt } from "@/lib/receipt";
import { STARTER_KITS, type StarterKit } from "@/lib/starter-kits";
import { decodeShare, encodeShare, kitFile, MAX_KITS, newId, openStarter, readStore, type Doc, type Store, type StoredKit } from "@/lib/studio-store";
import { kitFromStored } from "@/lib/design/kits";
import { kitHealth, libraryFile, mergeKits, parseKitImport, STORE_BUDGET, storeSize } from "@/lib/kit-library";
import { KitSwitcher, type KitItem } from "./KitSwitcher";
import CaptionPanel from "./CaptionPanel";
import StudioLanguages from "./StudioLanguages";
import XPreview from "./XPreview";
import { cn } from "@/lib/utils";
import BatchView, { planBatch } from "./BatchView";
import { WEEK_HANDOFF_KEY, type WeekHandoff } from "@/lib/design/week-handoff";
import { readStudioPrefill } from "@/lib/use-cases";
import { copyPng, saveBlob, slug, zipBlobs } from "./export";
import LayoutSvg from "./LayoutSvg";
import { layoutToBlob } from "./render";
import { canMake3d, canMakeVideo, layoutToVideo, videoSize, type VideoDepth } from "./video";
import MotionPreview from "./MotionPreview";
import Motion3DPreview from "./Motion3DPreview";
import ReceiptCard from "./ReceiptCard";
import LinkKitForm from "./LinkKitForm";
import LinkKitReview from "./LinkKitReview";
import RenderBadge from "./RenderBadge";
import AgentPanel from "./AgentPanel";
import { MOTION_LABEL, MOTION_PRESETS, VIDEO_SECONDS, type MotionPreset, type VideoSeconds } from "@/lib/motion";
import OwnRulesForm from "./OwnRulesForm";
import BrandSheet from "./BrandSheet";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { signalColors } from "@/lib/signal";
import Workspace from "./Workspace";
import CardStudio from "./cards/CardStudio";
import { READY_CARDS } from "./cards/CardForm";
import { CARD_LABEL, CARD_TYPES, type CardType } from "@/lib/cards";
// The brand video mode (update 49) loads Remotion's player only when it is opened.
const BrandVideoStudio = dynamic(() => import("./brand-video/BrandVideoStudio"), { ssr: false });

/**
 * Lumeo Studio (preview). Everything runs in the browser: brand kits, layout plans, brand checks and export.
 * Backgrounds are preview scenes from the palette until GPU rendering is connected; when the server reports live
 * compute, "New variation" files a real background job instead (access code required).
 */

type Status = { mode: "live" | "mock"; renderer?: string; models: { id: string; nodesOnline: number }[] | null };
type JobState = { status: string; imageUrl: string | null; provider?: "gpu-nodes" | "workers-ai"; model?: string; receipt?: string | null; explorer?: string | null; upscaling?: boolean; reason?: string };
type View = "one" | "all" | "batch";

const ROLES: ColorRole[] = ["ground", "accent", "text", "extra"];
const ROLE_LABEL: Record<ColorRole, string> = { ground: "Background", accent: "Accent", text: "Text", extra: "Extra" };
const FONTS: { key: FontKey; label: string; cssVar: string }[] = [
  { key: "display", label: "Bricolage Grotesque", cssVar: "var(--font-display)" },
  { key: "text", label: "Instrument Sans", cssVar: "var(--font-text)" },
  { key: "mono", label: "JetBrains Mono", cssVar: "var(--font-jetbrains)" },
];
const STORE_KEY = "lumeo.kits.v2";
const LEGACY_KEY = "lumeo.studio.v1";
const CONSENT = "lumeo.consent.v1";
const WELCOME = "lumeo.studio.welcome.v1"; // the first-run guide (update 36), "done" once closed
const POLL_MS = 3000;
const POLL_MAX_MS = 4 * 60_000;
/** A GPU job with no picture after this long (a network outage, no node online) is rendered on the fallback instead. */
const FALLBACK_AFTER_MS = 45_000;

const SAMPLE: StoredKit = {
  id: "kit_sample", name: "Lumeo sample", colors: [...SAMPLE_KIT.colors.map((c) => c.value), "#7B3FE4"], useExtra: false,
  logo: { ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" }, display: "display", body: "text",
};
const DEFAULT_DOC: Doc = { text: "Weekend update: v2 is live", formatId: "post-16x9", style: "glow" };
const DEFAULT_STORE: Store = { kits: [SAMPLE], activeId: SAMPLE.id, doc: DEFAULT_DOC };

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

function Step({ n, title, children, aside }: { n: number; title: string; children: ReactNode; aside?: ReactNode }) {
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

/** A format as a compact tile with its real proportions. */
function FormatTile({ f, active, onClick }: { f: Format; active: boolean; onClick: () => void }) {
  const r = f.width / f.height;
  const w = r >= 1 ? 30 : 30 * r, h = r >= 1 ? 30 / r : 30;
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={f.use}
      className={cn("group flex min-w-0 items-center gap-2.5 rounded-xl p-2 text-left ring-1 transition duration-200", active ? "bg-orange-400/10 ring-orange-400/50" : "bg-white/[0.03] ring-white/10 hover:bg-white/[0.06] hover:ring-white/20")}>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#0f0d0c]">
        <span className={cn("rounded-[2px] transition duration-300", active ? "bg-[linear-gradient(120deg,#ffb627,#ff6b35_34%,#e0348c_68%,#7b3fe4)]" : "bg-white/25 group-hover:bg-white/40")} style={{ width: w, height: h }} />
      </span>
      <span className="min-w-0">
        <span className="block text-xs leading-tight font-medium">{f.name}</span>
        <span className="block truncate font-mono text-[10px] text-muted-foreground">{f.size}</span>
      </span>
    </button>
  );
}

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex rounded-lg bg-black/30 p-0.5 ring-1 ring-white/10" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={cn("flex-1 rounded-md px-2 py-1 font-mono text-[11px] transition", value === v ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}>
          {text}
        </button>
      ))}
    </div>
  );
}

function KitAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={`${label} kit`} onClick={onClick} disabled={disabled}
      className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] text-muted-foreground transition hover:bg-white/[0.07] hover:text-foreground disabled:opacity-30">
      {children}{label}
    </button>
  );
}

function ToolButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground ring-1 ring-white/10 transition hover:bg-white/[0.07] hover:text-foreground disabled:opacity-30">
      {children}
    </button>
  );
}

export default function Studio() {
  const [ready, setReady] = useState(false);
  const [store, setStore] = useState<Store>(DEFAULT_STORE);
  const [status, setStatus] = useState<Status | null>(null);
  const [view, setView] = useState<View>("one");
  const [guides, setGuides] = useState(false);
  const [seed, setSeed] = useState(1);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [access, setAccess] = useState("");
  const [jobState, setJobState] = useState<JobState | null>(null);
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState<Layout | null>(null);
  const [consent, setConsent] = useState(false);
  const [exported, setExported] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [exportOpts, setExportOpts] = useState<{ type: "png" | "jpeg" | "mp4"; scale: 1 | 2 }>({ type: "png", scale: 1 });
  const [motion, setMotion] = useState<{ preset: MotionPreset; seconds: VideoSeconds; depth: VideoDepth }>({ preset: "rise", seconds: 5, depth: "flat" });
  const [videoOk, setVideoOk] = useState(true);
  const [depthOk, setDepthOk] = useState(false);
  useEffect(() => { setVideoOk(canMakeVideo()); setDepthOk(canMake3d()); }, []);
  const [batch, setBatch] = useState("Weekend update: v2 is live\nCommunity call this Friday\nNew release: faster exports for every format");
  const [aiOn, setAiOn] = useState(false);
  /** The words came from a chain event (agent): its source, for the proof line and the receipt. Ends when the text changes. */
  const [chain, setChain] = useState<{ text: string; source: ChainSource } | null>(null);
  const [proofOn, setProofOn] = useState(true);
  const [qrOn, setQrOn] = useState(true);
  const [mode, setMode] = useState<"ai" | "write" | "agent">("ai");
  const [idea, setIdea] = useState("");
  const [thinking, setThinking] = useState(false);
  const [directions, setDirections] = useState<Direction[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [wantVariant, setWantVariant] = useState<string | null>(null);
  /** Card type (update 31): Announcement is the sentence flow below; the others open the card studio, "video" the brand video. */
  const [cardType, setCardType] = useState<CardType | "video">("announcement");
  const [cardTyped, setCardTyped] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("card");
    if (q === "video") setCardType("video");
    else if (q && (CARD_TYPES as readonly string[]).includes(q) && READY_CARDS.includes(q as CardType)) { setCardType(q as CardType); setCardTyped(true); }
  }, []);
  // My templates (update 37): a team's own layouts, read from its posts or saved in Design; one can lead the plans.
  const [mine, setMine] = useState<MyTemplate[]>([]);
  const [mineId, setMineId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setMine(loadTemplates());
    read();
    const q = new URLSearchParams(window.location.search).get("template");
    if (q && [...loadTemplates(), ...AD_TEMPLATES].some((t) => t.id === q)) { setMineId(q); setWantVariant("mine"); }
    window.addEventListener(LOCAL_CHANGE, read);
    return () => window.removeEventListener(LOCAL_CHANGE, read);
  }, []);
  const [logoColors, setLogoColors] = useState<string[] | null>(null);
  /** The link being read into a kit (update 39), from the form here or from /#link= on the home page. */
  const [linkRead, setLinkRead] = useState<string | null>(null);
  /** "Build my kit" on the home page: /studio#link=… (a fragment, so the link never reaches the server's logs). */
  function linkFromHash() {
    if (!window.location.hash.startsWith("#link=")) return;
    try { setLinkRead(decodeURIComponent(window.location.hash.slice(6)).slice(0, 300)); } catch { /* malformed: ignore */ }
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  const pollRef = useRef<number | null>(null);
  const jobIdRef = useRef<string | null>(null);
  const [receipts, setReceipts] = useState<{ items: Receipt[]; zip: string | null } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const warnedStorage = useRef(false);
  const prefill = useRef<ReturnType<typeof readStudioPrefill> | undefined>(undefined);

  // Restore kits from this browser (or open a shared design), then keep saving.
  useEffect(() => {
    let s: Store = DEFAULT_STORE;
    try { s = readStore(localStorage.getItem(STORE_KEY), localStorage.getItem(LEGACY_KEY), { kit: SAMPLE, doc: DEFAULT_DOC }); } catch { /* storage blocked: start from the sample */ }
    linkFromHash();
    const frag = window.location.hash.startsWith("#s=") ? decodeShare(window.location.hash.slice(3)) : null;
    if (frag) {
      const kit: StoredKit = { id: newId(), name: "Shared design", colors: [...frag.colors, ...(frag.colors.length === 3 ? ["#7B3FE4"] : [])], useExtra: frag.useExtra, logo: SAMPLE.logo, display: frag.display, body: frag.body };
      s = { kits: [...s.kits.slice(0, MAX_KITS - 1), kit], activeId: kit.id, doc: { text: frag.text, formatId: frag.formatId, style: frag.style } };
      setSeed(frag.seed);
      history.replaceState(null, "", window.location.pathname);
      toast("Opened a shared design", { description: "Links carry colors, type and words. Add your own logo in the brand kit." });
    }
    // "Make this" on /use-cases: /studio?text=…&format=… opens with those words and that format (update 26), and the
    // home page's window adds &kit=… for the ready-made kit picked there.
    // Read once: the effect can run twice (React dev mode) and the address is cleaned after the first run.
    if (prefill.current === undefined) prefill.current = frag ? null : readStudioPrefill(window.location.search);
    const pre = prefill.current;
    if (pre) {
      s = { ...s, doc: { ...s.doc, text: pre.text, formatId: pre.formatId ?? s.doc.formatId } };
      if (pre.starter) s = openStarter(s, pre.starter);
      setMode("write");
      if (window.location.search) {
        history.replaceState(null, "", window.location.pathname);
        toast("Example loaded", { description: "Change the words, the format or the kit, then export." });
      }
    }
    setStore(s);
    try { setConsent(localStorage.getItem(CONSENT) === "yes"); setWelcome(localStorage.getItem(WELCOME) !== "done"); } catch { /* ignore */ }
    setReady(true);
    fetch("/api/compute/status").then((r) => r.json()).then((x) => setStatus({ mode: x.mode, renderer: x.renderer, models: Array.isArray(x.models) ? x.models : null })).catch(() => setStatus(null));
    fetch("/api/ai/brief").then((r) => r.json()).then((x) => { setAiOn(!!x.configured); if (!x.configured) setMode("write"); }).catch(() => setMode("write"));
    return () => { if (pollRef.current) clearTimeout(pollRef.current); };
  }, []);
  useEffect(() => {
    window.addEventListener("hashchange", linkFromHash);
    return () => window.removeEventListener("hashchange", linkFromHash);
  }, []);
  // Kits imported in /design (another tab) join this tab's library, so saving here never drops them.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORE_KEY || !e.newValue) return;
      const next = readStore(e.newValue, null, { kit: SAMPLE, doc: DEFAULT_DOC });
      setStore((s) => (JSON.stringify(s) === JSON.stringify(next) ? s : next));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch {
      if (!warnedStorage.current) { warnedStorage.current = true; toast.error("This browser's storage is full", { description: "Kits still work now, but may not be saved. Export a kit file to keep it." }); }
    }
  }, [store, ready]);

  const k = store.kits.find((x) => x.id === store.activeId) ?? store.kits[0];
  const { text, formatId, style } = store.doc;
  const setKit = (patch: Partial<StoredKit>) => setStore((s) => ({ ...s, kits: s.kits.map((x) => (x.id === s.activeId ? { ...x, ...patch } : x)) }));
  const setDoc = (patch: Partial<Doc>) => setStore((s) => ({ ...s, doc: { ...s.doc, ...patch } }));

  const kit: Kit = useMemo(() => ({
    ...SAMPLE_KIT,
    rules: { ...SAMPLE_KIT.rules, own: k.rules },
    name: k.name,
    logo: { src: k.logo.src, aspect: k.logo.aspect },
    colors: k.colors.slice(0, k.useExtra ? 4 : 3).map((value, i) => ({ role: ROLES[i], value })),
    type: { display: k.display, text: k.body },
  }), [k]);
  const format = formatById(formatId)!;
  const kitContrast = contrast(k.colors[2], k.colors[0]);

  const parsed = useMemo((): { value: Parsed | null; error: string | null } => {
    try { return { value: parseAnnouncement(text), error: null }; } catch (e) { return { value: null, error: (e as Error).message }; }
  }, [text]);

  const fromChain = chain && chain.text === text ? chain.source : null;
  const proofText = fromChain && proofOn ? proofLine(fromChain.tx) : null;
  const proofQr = fromChain && qrOn ? proofUrl(fromChain.tx) : null;
  const layouts = useMemo(() => {
    if (format.text && !parsed.value) return [];
    const planned = rank(planLayouts(kit, format, format.text ? parsed.value : null, seed, { proof: proofText, qr: proofQr }));
    const t = mineId && format.text && !proofText ? [...mine, ...AD_TEMPLATES].find((x) => x.id === mineId) : null;
    const own = t ? templateLayout(t, kit, text, format.id) : null;
    return own ? [own, ...planned] : planned;
  }, [kit, format, parsed.value, seed, proofText, proofQr, mineId, mine, text]);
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

  const allFormats = useMemo(() => {
    if (view !== "all") return [];
    return FORMATS.map((f) => {
      const ls = f.text && !parsed.value ? [] : planLayouts(kit, f, f.text ? parsed.value : null, seed, { proof: proofText, qr: proofQr });
      return { f, layout: rank(ls)[0] ?? null };
    });
  }, [view, kit, parsed.value, seed, proofText, proofQr]);
  const batchItems = useMemo(() => (view === "batch" && format.text ? planBatch(batch, kit, format, seed) : []), [view, batch, kit, format, seed]);

  const bg = useMemo(() => ({ imageUrl: jobState?.imageUrl ?? null, palette: paletteOf(kit), seed, style }), [jobState, kit, seed, style]);
  // Live when GPU nodes are configured, or when only the labelled Workers AI fallback is.
  const live = status?.mode === "live" || (!!status?.renderer && status.renderer !== "mock");
  const isVideo = exportOpts.type === "mp4";
  /** The 3D clip (a card on a 16:9 stage) instead of the flat one. */
  const depth3d = isVideo && depthOk && motion.depth === "3d";
  const ext = isVideo ? "mp4" : exportOpts.type === "jpeg" ? "jpg" : "png";

  /* ---------- AI ---------- */

  async function getDirections() {
    setThinking(true);
    setAiError(null);
    setDirections([]);
    try {
      const fmt = format.text ? format.id : "post-16x9";
      const res = await fetch("/api/ai/brief", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idea, format: fmt, brand: k.name }) });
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
    setDoc({ text: sentenceOf(d) });
    setWantVariant(d.variant);
    setView("one");
  }
  const onEdit = useCallback((l: Layout) => setEdited(l), []);
  function toggleConsent(on: boolean) {
    setConsent(on);
    try { localStorage.setItem(CONSENT, on ? "yes" : "no"); } catch { /* ignore */ }
  }

  /* ---------- brand kits ---------- */

  function onLogo(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(svg\+xml|png)$/.test(file.type)) return void toast.error("Logo: SVG or PNG only.");
    if (file.size > 1_000_000) return void toast.error("Logo: 1 MB at most.");
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
        setNotice(file.type === "image/png" && Math.min(img.naturalWidth, img.naturalHeight) < 1024 ? "For sharp exports, use a PNG of at least 1024 px on its short side, or an SVG." : null);
        setKit({ logo: { src, aspect, name: file.name } });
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

  function addKit(kitToAdd: StoredKit): boolean {
    if (store.kits.length >= MAX_KITS) { toast.error(`You can keep up to ${MAX_KITS} kits. Delete one first.`); return false; }
    if (storeSize(store) + storeSize(kitToAdd) > STORE_BUDGET) { toast.error("This browser's storage for kits is full", { description: "Export the library to a file, then delete kits with large PNG logos (an SVG logo is much smaller)." }); return false; }
    setStore((s) => ({ ...s, kits: [...s.kits, kitToAdd], activeId: kitToAdd.id }));
    setLogoColors(null);
    return true;
  }
  /** A kit from your link (update 39), saved from the review: it joins the library, then the first post is next. */
  function saveLinkKit(kitToAdd: StoredKit) {
    if (!addKit(kitToAdd)) return;
    setLinkRead(null);
    setNotice(null);
    setCardType("announcement");
    toast.success(`Saved the ${kitToAdd.name} kit`, { description: "Every layout below is drawn in it. Write what happened, then download." });
    window.setTimeout(() => { const el = document.getElementById("sentence"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); }, 50);
  }
  const newKit = () => addKit({ ...SAMPLE, id: newId(), name: `Brand ${store.kits.length + 1}` });
  function addStarter(s: StarterKit) {
    if (store.kits.length >= MAX_KITS) return void toast.error(`You can keep up to ${MAX_KITS} kits. Delete one first.`);
    addKit({ id: newId(), name: s.name, colors: [...s.colors], useExtra: true, logo: { ...s.logo }, display: s.display, body: s.body });
    setNotice(null);
    toast.success(`Added the ${s.name} kit`, { description: "Drop your logo on it and change any color: it is your kit now." });
  }
  const duplicateKit = () => addKit({ ...k, id: newId(), name: `${k.name} copy`.slice(0, 40) });
  function deleteKit() {
    if (store.kits.length < 2) return;
    const before = store;
    setStore((s) => { const kits = s.kits.filter((x) => x.id !== s.activeId); return { ...s, kits, activeId: kits[0].id }; });
    toast(`Deleted “${k.name}”`, { action: { label: "Undo", onClick: () => setStore(before) } });
  }
  function resetKit() {
    const before = k;
    setKit({ colors: SAMPLE.colors, useExtra: false, logo: SAMPLE.logo, display: "display", body: "text" });
    setLogoColors(null);
    setNotice(null);
    toast("Kit reset to the sample", { action: { label: "Undo", onClick: () => setKit(before) } });
  }
  /** Import a library, kit or design file: identical kits are skipped, the rest join the library. */
  async function importKits(file: File | undefined) {
    if (!file) return;
    const incoming = file.size < 60_000_000 ? parseKitImport(await file.text(), SAMPLE.logo) : null;
    if (!incoming?.length) return void toast.error("That file has no Lumeo kit in it.", { description: "Use a kit file (.lumeo-kit.json), a library file (.lumeo-kits.json) or a .lumeo design." });
    const m = mergeKits(store.kits, incoming, { rest: storeSize(store.doc) });
    if (m.added.length) {
      setStore((s) => ({ ...s, kits: m.kits, activeId: m.added[0].id }));
      setLogoColors(null);
    }
    const notes = [
      m.duplicates ? `${m.duplicates} already in the library` : "",
      m.refused ? `${m.refused} not added: ${m.reason === "limit" ? `the library keeps ${MAX_KITS} kits` : "browser storage is full"}` : "",
    ].filter(Boolean).join(" · ");
    if (m.added.length) toast.success(m.added.length === 1 ? `Imported “${m.added[0].name}”` : `Imported ${m.added.length} kits`, notes ? { description: notes } : undefined);
    else toast(notes ? `No new kits: ${notes}` : "No new kits in that file");
  }
  const exportLibrary = () => saveBlob(new Blob([libraryFile(store.kits)], { type: "application/json" }), `lumeo-kit-library-${store.kits.length}.lumeo-kits.json`);
  const health = useMemo(() => kitHealth(kit), [kit]);
  const kitItems: KitItem[] = useMemo(() => store.kits.map((x) => ({ id: x.id, name: x.name, kit: kitFromStored(x) })), [store.kits]);

  /* ---------- background ---------- */

  /** Polls until the job is verified (its receipt is ready) or has failed; a failed job filed again is followed by its retry. */
  function poll(id: string, started: number) {
    fetch(`/api/generate/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((s) => {
        if (jobIdRef.current !== id) return; // a newer variation took over
        if (s.error) throw new Error(s.error);
        const next = s.retry ?? id;
        jobIdRef.current = next;
        if (!s.imageUrl && !s.done && Date.now() - started > FALLBACK_AFTER_MS) return void fallbackRender();
        setJobState({ status: s.status, imageUrl: s.imageUrl ?? null, provider: "gpu-nodes", model: s.model, receipt: s.receipt ?? null, explorer: s.explorer ?? null, upscaling: !!s.upscaling });
        // The image shows while "verifying"; it can only be downloaded with its receipt once verified.
        if (s.imageUrl) setBusy(false);
        if (!s.done && Date.now() - started < POLL_MAX_MS) pollRef.current = window.setTimeout(() => poll(next, started), POLL_MS);
        else {
          setBusy(false);
          if (!s.imageUrl) toast("GPU render did not finish", { description: "Kept the drawn background. Try New variation again." });
        }
      })
      .catch((e) => { toast.error(String(e.message ?? e)); setBusy(false); });
  }

  /**
   * A new background variation: a new drawn seed, or a real GPU job when compute is live and a team access code is
   * entered. GPU renders are team-only for now, so everyone else keeps drawn backgrounds instead of an error.
   */
  /** The labelled fallback renderer, asked for by the studio when GPU nodes did not answer in time. */
  async function fallbackRender() {
    jobIdRef.current = null;
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json", "x-lumeo-access": access },
        body: JSON.stringify({ format: format.id, text, palette: paletteOf(kit), seed, fallback: true }),
      });
      const j = await res.json();
      if (!res.ok || !j.imageUrl) throw new Error(j.error ?? `generate answered ${res.status}`);
      setJobState({ status: "done", imageUrl: j.imageUrl, provider: "workers-ai", model: j.job?.model, reason: j.fallbackReason });
    } catch (e) {
      toast("GPU nodes did not answer in time", { description: `Kept the drawn background. ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function variation() {
    if (pollRef.current) clearTimeout(pollRef.current);
    if (!live || !access.trim()) { setJobState(null); jobIdRef.current = null; setSeed((s) => s + 1); return; }
    if (parsed.error && format.text) return void toast.error(parsed.error);
    setBusy(true);
    setJobState(null);
    jobIdRef.current = null;
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json", ...(access ? { "x-lumeo-access": access } : {}) },
        // Use SDXL only when the network has SDXL nodes online; otherwise SD 1.5, which every image node runs.
        // The next seed in order, not a random one: the same palette, format and seed is served from the job cache.
        body: JSON.stringify({ format: format.id, text, palette: paletteOf(kit), seed: seed + 1, model: status?.models?.some((m) => m.id === "sdxl" && m.nodesOnline > 0) ? "sdxl" : "sd15" }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `generate answered ${res.status}`);
      setSeed(j.seed ?? seed + 1);
      // The Workers AI fallback answers with the image itself (a data: URL): no job to poll, labelled as the fallback.
      if (j.provider === "workers-ai" && j.imageUrl) {
        jobIdRef.current = null;
        setJobState({ status: "done", imageUrl: j.imageUrl, provider: "workers-ai", model: j.job?.model, reason: j.fallbackReason });
        setBusy(false);
        return;
      }
      jobIdRef.current = j.mode === "live" && j.id ? j.id : null;
      if (j.mode === "live" && j.id) poll(j.id, Date.now());
      else setBusy(false);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  }

  /* ---------- export ---------- */

  const render = (l: Layout, b = bg, opts: { type: "png" | "jpeg"; scale: 1 | 2 } = { type: exportOpts.type === "jpeg" ? "jpeg" : "png", scale: exportOpts.scale }) => layoutToBlob(l, kit.logo.src, b, opts);
  const fileName = (name: string, e: string = ext) => `${slug(k.name)}-${name}${depth3d ? "-3d" : ""}${!isVideo && exportOpts.scale === 2 ? "@2x" : ""}.${e}`;
  /** One file in the chosen type: an image, or a short video (with progress shown on the given toast). */
  async function renderFile(l: Layout, b = bg, progress?: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
    if (!isVideo) return { blob: await render(l, b), ext };
    return layoutToVideo(l, kit.logo.src, b, { preset: motion.preset, seconds: motion.seconds, depth: depth3d ? "3d" : "flat", onProgress: progress });
  }

  /** A receipt for one exported file: its SHA-256, its layout and checks, the kit's colors and the background's source. */
  async function receiptFor(l: Layout, file: string, blob: Blob, b = bg): Promise<Receipt> {
    let background: Receipt["background"] = { source: "drawn", style: b.style, seed: b.seed };
    if (b.imageUrl) {
      let h: string | null = null;
      try { h = await sha256Hex(await (await fetch(b.imageUrl)).blob()); } catch { /* the hash stays empty */ }
      background = jobState?.provider === "workers-ai"
        ? { source: "workers-ai", model: jobState.model ?? "flux-1-schnell", sha256: h }
        : { source: "gpu", job: jobIdRef.current, sha256: h, ...(jobState?.model ? { model: jobState.model } : {}), ...(jobState?.receipt ? { receipt: `${location.origin}${jobState.receipt}` } : {}), ...(jobState?.explorer ? { explorer: jobState.explorer } : {}) };
    }
    return makeReceipt({ file, blob, layout: l, kit: { name: k.name, colors: paletteOf(kit), logoSrc: kit.logo.src || null }, background, source: fromChain });
  }

  async function downloadOne(l: Layout, name = l.id) {
    try {
      const id = isVideo ? toast.loading("Rendering video…") : undefined;
      let last = 0;
      const file = await renderFile(l, bg, (p) => { if (id !== undefined && p - last > 0.05) { last = p; toast.loading(`Rendering video ${Math.round(p * 100)}%`, { id }); } });
      const fname = fileName(name, file.ext);
      saveBlob(file.blob, fname);
      setReceipts({ items: [kept(l, "post")(await receiptFor(l, fname, file.blob))], zip: null });
      setExported(true);
      toast.success("Downloaded", { id, description: isVideo ? `${videoSize(l, depth3d ? "3d" : "flat").width} × ${videoSize(l, depth3d ? "3d" : "flat").height} ${file.ext.toUpperCase()}${depth3d ? " 3D" : ""} · ${motion.seconds} s` : `${l.width * exportOpts.scale} × ${l.height * exportOpts.scale} ${ext.toUpperCase()}` });
      if (consent && sel && l.format === format.id) {
        const changes = edited ? editsOf(sel, edited) : [];
        sendEvent({ kind: "download", format: format.id, variants: layouts.map((x) => x.variant), shown: layouts.map(features), chosen: layouts.indexOf(sel), edited: changes.length > 0, edits: changes, fonts: [k.display, k.body], colors: kit.colors.length, textLength: text.length, figures: parsed.value?.figures.length ?? 0 });
      }
    } catch (e) {
      toast.error(`Export failed: ${(e as Error).message}`);
    }
  }

  async function copyOne(l: Layout) {
    try {
      const ok = await copyPng(await render(l, bg, { type: "png", scale: exportOpts.scale }));
      if (ok) toast.success("Copied to the clipboard"); else toast.error("This browser cannot copy images. Use Download instead.");
    } catch (e) {
      toast.error(`Copy failed: ${(e as Error).message}`);
    }
  }

  async function downloadZip(items: { name: string; layout: Layout; seed?: number }[], zipName: string) {
    if (!items.length) return;
    const noun = isVideo ? "videos" : "images";
    const id = toast.loading(`Rendering ${items.length} ${noun}…`);
    try {
      const files = [];
      const receiptList: Receipt[] = [];
      for (const [n, it] of items.entries()) {
        const b = it.seed === undefined ? bg : { ...bg, seed: it.seed };
        const file = await renderFile(it.layout, b, isVideo ? (p) => toast.loading(`Rendering video ${n + 1} of ${items.length} · ${Math.round(p * 100)}%`, { id }) : undefined);
        const fname = fileName(it.name, file.ext);
        files.push({ name: fname, blob: file.blob });
        receiptList.push(kept(it.layout, "post")(await receiptFor(it.layout, fname, file.blob, b)));
      }
      const zipFile = `${slug(k.name)}-${zipName}.zip`;
      saveBlob(await zipBlobs([...files, { name: "receipts.json", blob: new Blob([receiptJson(receiptList)], { type: "application/json" }) }]), zipFile);
      setReceipts({ items: receiptList, zip: zipFile });
      setExported(true);
      toast.success(`Downloaded ${files.length} ${noun} as one ZIP`, { id });
    } catch (e) {
      toast.error(`Export failed: ${(e as Error).message}`, { id });
    }
  }

  function downloadAll() {
    if (consent) sendEvent({ kind: "download-all", formats: allFormats.filter((x) => x.layout?.pass).map((x) => x.f.id), fonts: [k.display, k.body], colors: kit.colors.length, textLength: text.length });
    void downloadZip(allFormats.flatMap((x) => (x.layout?.pass ? [{ name: `${x.f.id}-${x.layout.variant}`, layout: x.layout }] : [])), "all-formats");
  }
  // The content calendar (update 21): the batch's lines become a week in /design, one day per line.
  function planWeek() {
    try { sessionStorage.setItem(WEEK_HANDOFF_KEY, JSON.stringify({ lines: batch, format: formatId } satisfies WeekHandoff)); } catch { /* storage blocked */ }
    window.location.assign("/design");
  }
  const downloadBatch = () => downloadZip(batchItems.flatMap((it, i) => (it.layout ? [{ name: `${String(i + 1).padStart(2, "0")}-${slug(it.line)}`, layout: it.layout, seed: seed + i }] : [])), `batch-${format.id}`);

  async function shareLink() {
    const url = `${window.location.origin}/studio#s=${encodeShare({ colors: k.colors, useExtra: k.useExtra, display: k.display, body: k.body, text, formatId, style, seed })}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied", { description: "It opens this design with your colors, type and words. The logo is not included." });
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  const passing = layouts.filter((l) => l.pass).length;
  const headLen = parsed.value?.headline.length ?? 0;
  const tooLong = format.text && headLen > format.maxChars;
  const tallPreview = format.width / format.height < 1;

  const steps = [
    { label: "Brand kit", done: true, note: k.name },
    { label: "Format", done: true, note: format.name },
    { label: "Words", done: !format.text || !!parsed.value, note: format.text ? (parsed.value ? `${text.length} chars` : "needed") : "none" },
    { label: "Edit", done: !!edited, note: edited ? "edited" : "optional" },
    { label: "Export", done: exported, note: exported ? "done" : ext.toUpperCase() },
  ];
  const reached = steps.filter((x) => x.done).length;
  // First-run guide: start from the visitor's own brand. A sample or ready-made logo does not count as theirs.
  const ownLogo = k.logo.src !== SAMPLE.logo.src && !STARTER_KITS.some((s) => s.logo.src === k.logo.src);
  const closeWelcome = () => { setWelcome(false); try { localStorage.setItem(WELCOME, "done"); } catch { /* ignore */ } };
  const toSentence = () => {
    setCardType("announcement");
    requestAnimationFrame(() => { const el = document.getElementById("sentence"); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus({ preventScroll: true }); });
  };
  const guide = [
    { label: "Start with your logo", note: "Upload an SVG or PNG, or paste your link: Lumeo reads your site's logo, colors and fonts.", done: ownLogo, action: "Upload logo", onClick: () => fileRef.current?.click(), link: true },
    { label: "Write what happened", note: "One sentence, like “v2 is live”. Lumeo lays it out in your brand.", done: text !== DEFAULT_DOC.text && !!parsed.value, action: "Write it", onClick: toSentence },
    { label: "Download a checked post", note: "Only layouts that pass the six brand checks can be downloaded.", done: exported },
  ];

  return (
    <>
    {linkRead && <LinkKitReview link={linkRead} onClose={() => setLinkRead(null)} onSave={saveLinkKit} />}
    {editing && sel && (
      <Workspace key={sel.id} planned={sel} initial={edited ?? undefined} kit={kit} format={format} parsed={format.text ? parsed.value : null} bg={bg} source={text} ai={aiOn}
        onClose={() => setEditing(false)} onChange={onEdit} onDownload={(l) => void downloadOne(l)} onCopy={(l) => void copyOne(l)} />
    )}
    <div className="overflow-hidden rounded-3xl bg-card shadow-[0_40px_120px_-50px_rgba(255,107,53,0.35)] ring-1 ring-white/10">
      {welcome && (
        <section aria-label="Getting started" className="relative border-b border-white/10 bg-orange-400/[0.05] px-4 py-4 sm:px-5">
          <button type="button" onClick={closeWelcome} aria-label="Close the getting started guide" className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground"><LuX className="size-4" /></button>
          <p className="pr-10 font-heading text-lg font-bold tracking-tight">New here? Make your first post in your own brand.</p>
          <p className="mt-0.5 pr-10 text-sm text-muted-foreground">Set your logo once and every post after it matches. Everything stays in this browser.</p>
          <ol className="mt-3 grid gap-2 md:grid-cols-3">
            {guide.map((g, i) => (
              <li key={g.label} className={cn("flex items-start gap-3 rounded-2xl p-3 ring-1", g.done ? "bg-emerald-400/[0.06] ring-emerald-400/25" : "bg-white/[0.03] ring-white/10")}>
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full font-mono text-[11px]", g.done ? "bg-emerald-400 text-[#0b0a0a]" : "bg-orange-400/15 text-orange-300")}>{g.done ? <LuCheck className="size-3.5" aria-label="Done" /> : i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{g.label}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{g.note}</span>
                  {g.onClick && !g.done && <Button size="sm" variant={i === 0 ? "default" : "secondary"} className="mt-2 h-8 rounded-full px-3 text-xs" onClick={g.onClick}>{g.action}</Button>}
                  {"link" in g && !g.done && <><span className="mt-2 block text-[11px] text-muted-foreground">or paste your link</span><LinkKitForm size="sm" onRead={setLinkRead} className="mt-1" /></>}
                </span>
              </li>
            ))}
          </ol>
          <button type="button" onClick={closeWelcome} className="mt-3 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            {guide.every((g) => g.done) ? "Done, hide this guide" : "Skip for now and try the sample kit"}
          </button>
        </section>
      )}
      {/* progress: where the person is in the flow */}
      <div className="relative border-b border-white/10 bg-white/[0.02] px-4 py-3 sm:px-5">
        <ol className="relative z-10 grid grid-cols-5 gap-1 sm:gap-2">
          {steps.map((st, i) => (
            <li key={st.label} className="flex min-w-0 flex-col items-center gap-1 sm:flex-row sm:gap-2.5">
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full font-mono text-[10px] transition", st.done ? "bg-[linear-gradient(135deg,#ffb627,#ff6b35_50%,#e0348c)] text-white shadow-[0_0_16px_-2px_rgba(255,107,53,0.7)]" : "bg-white/[0.06] text-muted-foreground ring-1 ring-white/10")}>
                {st.done ? <LuCheck className="size-3" /> : i + 1}
              </span>
              <span className="min-w-0 text-center sm:text-left">
                <span className={cn("block truncate text-[10px] font-medium sm:text-xs", st.done ? "text-foreground" : "text-muted-foreground")}>{st.label}</span>
                <span className="hidden truncate font-mono text-[10px] text-muted-foreground sm:block">{st.note}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/[0.04]"><div className="h-full bg-[linear-gradient(90deg,#ffb627,#ff6b35,#e0348c,#7b3fe4)] transition-all duration-700" style={{ width: `${(reached / steps.length) * 100}%` }} /></div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto border-b border-white/10 px-4 py-2.5 sm:px-5" role="radiogroup" aria-label="Card type">
        <span className="shrink-0 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Card type</span>
        {READY_CARDS.map((t) => (
          <button key={t} type="button" role="radio" aria-checked={cardType === t} onClick={() => { setCardType(t); setCardTyped(false); }}
            className={cn("shrink-0 rounded-full px-3 py-1 text-xs ring-1 transition", cardType === t ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
            {CARD_LABEL[t]}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={cardType === "video"} onClick={() => setCardType("video")}
          className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs ring-1 transition", cardType === "video" ? "bg-white text-black ring-white" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
          <LuVideo className="size-3" aria-hidden />Brand video
        </button>
      </div>
      <div className="grid lg:grid-cols-[300px_minmax(0,1fr)_320px]">
        {/* 1. brand kit */}
        <aside className="space-y-6 border-b border-white/10 bg-white/[0.02] p-5 lg:border-r lg:border-b-0">
          <Step n={1} title="Brand kit" aside={<span className="flex items-center gap-1 font-mono text-[10px] text-emerald-300"><LuCheck className="size-3" />Saved in this browser</span>}>
            <div className="space-y-2 rounded-2xl bg-white/[0.03] p-2.5 ring-1 ring-white/10">
              <div className="flex items-center gap-1.5">
                <KitSwitcher items={kitItems} activeId={k.id} onPick={(id) => { setStore((s) => ({ ...s, activeId: id })); setLogoColors(null); }}
                  onImport={(f) => void importKits(f)} onExport={exportLibrary} className="flex-1" />
                <ToolButton label="New kit" onClick={newKit}><LuPlus className="size-3.5" /></ToolButton>
              </div>
              <Input value={k.name} maxLength={40} onChange={(e) => setKit({ name: e.target.value })} onBlur={() => { if (!k.name.trim()) setKit({ name: "Untitled kit" }); }} aria-label="Kit name" placeholder="Kit name" className="h-8 border-0 bg-transparent px-2 text-xs shadow-none focus-visible:bg-white/[0.05]" />
              <div className="grid grid-cols-4 gap-1">
                <KitAction label="Duplicate" onClick={duplicateKit}><LuCopy className="size-3.5" /></KitAction>
                <KitAction label="Export" onClick={() => saveBlob(new Blob([kitFile(k)], { type: "application/json" }), `${slug(k.name)}.lumeo-kit.json`)}><LuFileDown className="size-3.5" /></KitAction>
                <KitAction label="Import" onClick={() => importRef.current?.click()}><LuFileUp className="size-3.5" /></KitAction>
                <KitAction label="Delete" onClick={deleteKit} disabled={store.kits.length < 2}><LuTrash2 className="size-3.5" /></KitAction>
              </div>
              <Sheet>
                <SheetTrigger asChild>
                  <button type="button" className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-xs text-muted-foreground ring-1 ring-white/10 transition hover:bg-white/[0.06] hover:text-foreground">
                    <LuIdCard className="size-3.5" aria-hidden />Brand sheet
                  </button>
                </SheetTrigger>
                <SheetContent side="right" className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-4xl">
                  <SheetHeader>
                    <SheetTitle>{k.name}: brand sheet</SheetTitle>
                    <SheetDescription>One page from this kit: the logo with its clear space and minimum size, the palette, the type, the logo pattern and four applications. Download it as PNG or PDF.</SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-6"><BrandSheet kit={kit} /></div>
                </SheetContent>
              </Sheet>
              {health.passed < health.total && (
                <p className="px-1 text-[11px] leading-snug text-amber-300">
                  This kit passes all six checks in {health.passed} of {health.total} X formats. {health.failures[0].format}: {health.failures[0].check}, {health.failures[0].detail.replace(/\.$/, "")}.
                </p>
              )}
              <input ref={importRef} type="file" accept="application/json,.json,.lumeo" aria-label="Import Lumeo kits from a file" className="sr-only" onChange={(e) => { void importKits(e.target.files?.[0]); e.target.value = ""; }} />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] text-muted-foreground">Ready-made kits · one click, then make it yours</p>
              <div className="grid grid-cols-5 gap-1.5">
                {STARTER_KITS.map((s) => (
                  <button key={s.id} type="button" onClick={() => addStarter(s)} title={`${s.name}: ${s.note}`} aria-label={`Add the ${s.name} kit`}
                    className="group flex flex-col items-center gap-1 rounded-xl bg-white/[0.03] px-1 py-2 ring-1 ring-white/10 transition duration-200 hover:bg-white/[0.07] hover:ring-white/25">
                    <span className="relative grid size-8 place-items-center rounded-full ring-1 ring-white/15" style={{ background: s.colors[0] }}>
                      <img src={s.logo.src} alt="" className="size-5 object-contain" />
                      <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[#141211]" style={{ background: s.colors[1] }} />
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground transition group-hover:text-foreground">{s.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn("group flex w-full items-center gap-3 rounded-2xl border border-dashed p-3 text-left transition duration-200", dragging ? "border-orange-400 bg-orange-400/10" : "border-white/15 bg-white/[0.02] hover:border-white/30 hover:bg-white/[0.05]")}
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#0f0d0c]"><img src={k.logo.src} alt="" className="size-9 object-contain" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{k.logo.name}</span>
                <span className="block text-xs text-muted-foreground">Drop or click · SVG or PNG</span>
              </span>
              <LuUpload className="size-4 text-muted-foreground transition group-hover:text-orange-300 motion-safe:group-hover:-translate-y-0.5" />
            </button>
            <input ref={fileRef} type="file" accept="image/svg+xml,image/png" aria-label="Upload a logo (SVG or PNG)" className="sr-only" onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = ""; }} />
            <div className="space-y-1.5">
              <p className="text-[11px] text-muted-foreground">Or build a kit from your website or X handle</p>
              <LinkKitForm size="sm" onRead={setLinkRead} />
            </div>
            {notice && <p className="text-xs text-amber-300">{notice}</p>}
            {logoColors && (
              <div className="flex items-center gap-3 rounded-2xl bg-orange-400/[0.06] p-3 ring-1 ring-orange-400/25">
                <LuSparkles className="size-4 shrink-0 text-orange-300" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium">Colors from your logo</p>
                  <div className="mt-1.5 flex gap-1">{logoColors.map((c) => <span key={c} className="size-5 rounded-full ring-1 ring-white/20" style={{ background: c }} />)}</div>
                </div>
                <Button size="sm" className="h-7 rounded-full px-3 text-xs" onClick={() => { setKit({ colors: [...logoColors, k.colors[3] ?? "#7B3FE4"] }); setLogoColors(null); }}>Apply</Button>
              </div>
            )}
          </Step>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Colors</p>
              <span title="Contrast between your text and background colors" className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]", kitContrast >= kit.rules.minTextContrast ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300")}>
                {kitContrast >= kit.rules.minTextContrast ? <LuCheck className="size-3" /> : <LuTriangleAlert className="size-3" />}{kitContrast.toFixed(1)}:1
              </span>
            </div>
            {k.colors.slice(0, k.useExtra ? 4 : 3).map((c, i) => (
              <ColorRow key={i} role={ROLES[i]} value={c} onChange={(v) => setKit({ colors: k.colors.map((x, j) => (j === i ? v : x)) })} onRemove={i === 3 ? () => setKit({ useExtra: false }) : undefined} />
            ))}
            {kitContrast < kit.rules.minTextContrast && (
              <p className="text-[11px] leading-relaxed text-amber-300">Text on this background is hard to read (needs {kit.rules.minTextContrast}:1). Lumeo will pick the most readable pair from your kit instead.</p>
            )}
            {!k.useExtra && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={() => setKit({ useExtra: true })}>
                <LuPlus className="size-3.5" />Add a fourth color
              </Button>
            )}
            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" title="Black, white and grey, plus your primary color tuned to read on black. Saved as a new kit, this one stays as it is."
              onClick={() => { if (addKit({ ...k, id: newId(), name: `${k.name} Signal`.slice(0, 40), colors: signalColors(k.colors[1], kit.rules.minTextContrast), useExtra: true })) toast.success("Signal palette saved as a new kit"); }}>
              <LuContrast className="size-3.5" />Signal palette (as a new kit)
            </Button>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted-foreground">Typefaces</p>
            {([["Headline", "display"], ["Body", "body"]] as const).map(([label, key]) => (
              <div key={key} className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {FONTS.map((ft) => {
                    const on = k[key] === ft.key;
                    return (
                      <button key={ft.key} type="button" onClick={() => setKit({ [key]: ft.key })} aria-pressed={on} title={ft.label} aria-label={`${label}: ${ft.label}`}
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

          <OwnRulesForm key={k.id} rules={k.rules} onChange={(rules) => setKit({ rules })} />

          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={resetKit}><LuRotateCcw className="size-3.5" />Reset this kit to the sample</Button>
        </aside>

        {cardType === "video" ? <BrandVideoStudio kit={kit} stored={k} className="lg:col-span-2" /> : cardType !== "announcement" && <CardStudio key={cardType} type={cardType} kit={kit} stored={k} bg={bg} startTyped={cardTyped} className="lg:col-span-2" />}
        {/* canvas */}
        <div id="studio-canvas" hidden={cardType !== "announcement"} className="flex min-h-[600px] min-w-0 scroll-mt-20 flex-col bg-dots">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 px-4 py-3 sm:px-5">
            <div className="flex rounded-full bg-black/30 p-1 ring-1 ring-white/10" role="tablist" aria-label="View">
              {([["one", "This format", LuSquare], ["all", "All formats", LuGrid2X2], ["batch", "Batch", LuRows3]] as const).map(([v, label, Icon]) => (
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
          <div className="flex items-center gap-2 overflow-x-auto border-b border-white/10 px-4 py-2 sm:px-5" role="radiogroup" aria-label="Background style">
            <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] tracking-wider text-muted-foreground uppercase"><LuLayers className="size-3" />Background</span>
            {BG_STYLES.map((st) => (
              <button key={st} type="button" role="radio" aria-checked={style === st} onClick={() => setDoc({ style: st })} disabled={!!jobState?.imageUrl}
                className={cn("shrink-0 rounded-full px-3 py-1 text-xs ring-1 transition disabled:opacity-40", style === st ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "text-muted-foreground ring-white/10 hover:bg-white/[0.06] hover:text-foreground")}>
                {BG_LABEL[st]}
              </button>
            ))}
          </div>

          <div className="flex flex-1 items-start justify-center p-4 sm:p-8">
            {view === "one" ? (
              format.text && parsed.error ? (
                <p className="py-16 text-sm text-muted-foreground">{parsed.error}</p>
              ) : layouts.length === 0 ? (
                <p className="max-w-sm py-16 text-center text-sm text-muted-foreground">No layout fits this sentence in a {format.name.toLowerCase()}. Try a shorter one.</p>
              ) : (
                <div className={cn("grid w-full gap-6", format.width / format.height >= 2.5 ? "grid-cols-1" : format.width / format.height > 1.2 ? "grid-cols-1 xl:grid-cols-2" : "grid-cols-1 sm:grid-cols-3")}>
                  {layouts.map((l, i) => (
                    <button key={l.id} type="button" onClick={() => setSelected(i)} onDoubleClick={() => { setSelected(i); setEditing(true); }} className="group flex min-w-0 flex-col gap-2 text-left" aria-pressed={sel?.id === l.id} title="Click to select, double-click to edit">
                      <span className={cn("flex items-center gap-1.5 font-mono text-[10px] capitalize", sel?.id === l.id ? "text-orange-300" : "text-muted-foreground")}>
                        {l.pass ? <LuCheck className="size-3 text-emerald-400" /> : <LuX className="size-3 text-red-400" />}
                        {VARIANT_LABEL[l.variant]}
                        {i === 0 && l.pass && <span className="ml-1 flex items-center gap-1 rounded-full bg-orange-400/15 px-1.5 py-0.5 text-[9px] tracking-wider text-orange-300 uppercase"><LuSparkles className="size-2.5" />Recommended</span>}
                      </span>
                      <span className={cn("block overflow-hidden rounded-lg transition duration-300", tallPreview && "mx-auto w-full max-w-[260px] sm:max-w-none", sel?.id === l.id ? "ring-2 ring-orange-400 ring-offset-2 ring-offset-[#0f0d0c]" : "ring-1 ring-white/10 group-hover:ring-white/30 motion-safe:group-hover:-translate-y-0.5")}>
                        <LayoutSvg layout={l} logoSrc={kit.logo.src} bg={bg} showGuides={guides} label={`${format.name} layout, ${VARIANT_LABEL[l.variant]}`} />
                      </span>
                    </button>
                  ))}
                </div>
              )
            ) : view === "all" ? (
              <div className="grid w-full gap-6 sm:grid-cols-2">
                {allFormats.map(({ f, layout }) => (
                  <div key={f.id} className="group flex min-w-0 flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                        {layout?.pass ? <LuCheck className="size-3 shrink-0 text-emerald-400" /> : <LuX className="size-3 shrink-0 text-red-400" />}<span className="truncate">{f.name} · {f.size}</span>
                      </span>
                      {layout?.pass && (
                        <button type="button" onClick={() => void downloadOne(layout, `${f.id}-${layout.variant}`)} className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-muted-foreground transition hover:bg-white/10 hover:text-foreground">
                          <LuDownload className="size-3" />{ext.toUpperCase()}
                        </button>
                      )}
                    </div>
                    {layout ? (
                      <span className={cn("block overflow-hidden rounded-lg ring-1 ring-white/10 transition duration-300 group-hover:ring-white/30", f.width / f.height < 1 && "w-full max-w-[220px]")}>
                        <LayoutSvg layout={layout} logoSrc={kit.logo.src} bg={bg} showGuides={guides} label={`${f.name}, ${VARIANT_LABEL[layout.variant]}`} />
                      </span>
                    ) : (
                      <span className="grid aspect-video place-items-center rounded-lg bg-white/[0.03] p-4 text-center text-xs text-muted-foreground ring-1 ring-white/10">{parsed.error ?? `The headline is too long for this format (${headLen}/${f.maxChars} characters)`}</span>
                    )}
                  </div>
                ))}
              </div>
            ) : format.text ? (
              <BatchView value={batch} onChange={setBatch} kit={kit} format={format} seed={seed} bg={bg} guides={guides} />
            ) : (
              <p className="max-w-sm py-16 text-center text-sm text-muted-foreground">Batch needs a format with text. Pick another format on the right.</p>
            )}
          </div>
          {view === "one" && active && (
            <div className="border-t border-white/10 p-4 sm:px-8">
              <XPreview className="mx-auto max-w-[680px]" layout={active} kit={kit} bg={bg} text={parsed.value?.headline ?? ""} />
            </div>
          )}
          <p className="border-t border-white/10 px-5 py-3 text-[11px] text-muted-foreground">
            {jobState?.imageUrl ? (jobState.provider === "workers-ai" ? `Background rendered on Workers AI, the fallback${jobState.reason ? `: ${jobState.reason}` : ""}.` : jobState.status === "verified" ? "Background rendered on GPU nodes, verified." : "Background rendered on GPU nodes, verification running.") : "Preview: backgrounds are drawn from your palette. Logo and text are placed by the layout engine, exactly as in export."}
          </p>
        </div>

        {/* 2. format, 3. sentence, export */}
        <aside hidden={cardType !== "announcement"} className="space-y-6 border-t border-white/10 bg-white/[0.02] p-5 lg:border-t-0 lg:border-l">
          <Step n={2} title="Format" aside={<span className="font-mono text-[10px] text-muted-foreground">{format.width} × {format.height}</span>}>
            <div className="grid grid-cols-2 gap-1.5">
              {FORMATS.map((f) => <FormatTile key={f.id} f={f} active={f.id === formatId} onClick={() => { setDoc({ formatId: f.id }); setSelected(0); if (view === "all") setView("one"); }} />)}
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{format.use}</p>
          </Step>

          {view !== "batch" && (
            <Step n={3} title="One sentence" aside={format.text ? <span className={cn("font-mono text-[10px]", tooLong ? "text-amber-300" : "text-muted-foreground")} title="Headline length and its limit in this format">headline {headLen}/{format.maxChars}</span> : null}>
              <div className="flex rounded-full bg-black/30 p-1 ring-1 ring-white/10" role="tablist" aria-label="How to write">
                {([...(aiOn ? [["ai", "AI art director"]] : []), ["write", "Write it myself"], ["agent", "Agent"]] as [typeof mode, string][]).map(([m, label]) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                    className={cn("flex flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[11px] whitespace-nowrap transition", mode === m ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}>
                    {m === "ai" && <LuSparkles className="size-3" />}{m === "agent" && <LuBot className="size-3" />}{label}
                  </button>
                ))}
              </div>
              {mode === "agent" && <AgentPanel onUse={(t, source) => { setChain({ text: t, source }); setDoc({ text: t }); }} format={format} ai={aiOn} />}
              {aiOn && mode === "ai" && (
                <div className="space-y-2.5">
                  <Textarea value={idea} maxLength={600} onChange={(e) => setIdea(e.target.value)} aria-label="Describe your announcement for the AI" placeholder="Tell the AI what you're announcing, in your own words. Numbers are kept exactly." className="min-h-24 border-0 bg-white/[0.05] shadow-none ring-1 ring-white/10 focus-visible:ring-orange-400/50" />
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
              <Textarea id="sentence" value={text} maxLength={MAX_TEXT} onChange={(e) => setDoc({ text: e.target.value })} aria-label="Your announcement" placeholder="What are you announcing?" className="min-h-24 border-0 bg-white/[0.05] shadow-none ring-1 ring-white/10 focus-visible:ring-orange-400/50" />
              {[{ list: mine, label: "My templates · your own layout for this sentence" }, { list: AD_TEMPLATES, label: "Ad templates · ribbons, two-tone type and your product shot, in your kit" }].map((g) => g.list.length > 0 && (
                <div key={g.label} className="space-y-1.5">
                  <p className="text-[11px] text-muted-foreground">{g.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.list.map((t) => (
                      <button key={t.id} type="button" aria-pressed={mineId === t.id} onClick={() => { const on = mineId !== t.id; setMineId(on ? t.id : null); setWantVariant(on ? "mine" : null); if (!on) setSelected(0); }}
                        className={cn("rounded-full px-2.5 py-1 text-[11px] ring-1 transition", mineId === t.id ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.08] hover:text-foreground")}>
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Templates · a starting sentence with its layout and background</p>
                <div className="flex flex-wrap gap-1.5">
                  {POST_TEMPLATES.map((t) => (
                    <button key={t.id} type="button" onClick={() => { setDoc({ text: t.sentence, style: t.style }); setWantVariant(t.variant); }} title={`${t.note}: ${t.sentence}`}
                      className={cn("rounded-full px-2.5 py-1 text-[11px] ring-1 transition", text === t.sentence ? "bg-orange-400/15 text-orange-200 ring-orange-400/40" : "bg-white/[0.04] text-muted-foreground ring-white/10 hover:bg-white/[0.08] hover:text-foreground")}>
                      {t.name}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">More layouts from other teams, in your kit: <Link href="/community" className="text-orange-300 hover:underline">Community designs</Link>{mine.length > 0 && <> · <Link href={mineId && mine.some((t) => t.id === mineId && t.source !== "community") ? `/community/share?template=${mineId}` : "/community/share"} className="text-orange-300 hover:underline">share yours</Link></>}</p>
              </div>
              {parsed.value && format.text && (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Headline “{parsed.value.headline}”{parsed.value.support ? ` · support “${parsed.value.support}”` : ""}{parsed.value.figures.length ? ` · numbers kept exactly: ${parsed.value.figures.join(", ")}` : ""}
                  {!parsed.value.support && <span className="block text-white/35">Tip: add “: more detail” after the headline for a supporting line.</span>}
                </p>
              )}
              {fromChain && format.text && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-emerald-400/[0.05] px-3 py-2 text-[11px] ring-1 ring-emerald-400/20">
                  <span className="flex items-center gap-1 text-emerald-300"><LuShieldCheck className="size-3.5" />From tx {shortTx(fromChain.tx)}</span>
                  <label className="flex items-center gap-1.5 text-muted-foreground"><input type="checkbox" checked={proofOn} onChange={(e) => setProofOn(e.target.checked)} className="accent-orange-400" />Proof line on the image</label>
                  <label className="flex items-center gap-1.5 text-muted-foreground"><input type="checkbox" checked={qrOn} onChange={(e) => setQrOn(e.target.checked)} className="accent-orange-400" />QR code to the proof</label>
                  <a href={proofPath(fromChain.tx)} target="_blank" rel="noreferrer" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">Proof page</a>
                </div>
              )}
              {tooLong && <p className="text-[11px] text-amber-300">The headline is {headLen - format.maxChars} characters over this format&apos;s limit.</p>}
              {!format.text && <p className="text-[11px] text-muted-foreground">The logo mark has no text: it is your logo on a solid kit color.</p>}
            </Step>
          )}

          {live && (
            <div className="space-y-1.5">
              <Label htmlFor="access" className="text-xs">Team access code <span className="font-normal text-muted-foreground">· GPU backgrounds</span></Label>
              <Input id="access" type="password" autoComplete="off" value={access} onChange={(e) => setAccess(e.target.value)} placeholder="Leave empty for drawn backgrounds" className="h-9 border-0 bg-white/[0.05] text-xs ring-1 ring-white/10" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">GPU-rendered backgrounds are open to the team for now. With the code, &quot;New variation&quot; renders one on GPU nodes.</p>
            </div>
          )}

          <section className="space-y-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10" aria-label="Export">
            {view === "one" && sel && active && (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">{VARIANT_LABEL[sel.variant]} layout{edited ? " · edited" : ""}</p>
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
              </>
            )}
            {view === "one" && sel && active && format.text && parsed.value && (
              <StudioLanguages kit={kit} format={format} parsed={parsed.value} original={active} seed={seed} proof={proofText} qr={proofQr} bg={bg} ai={aiOn}
                brand={k.name} onDownload={(items, name) => void downloadZip(items, name)} />
            )}
            {view === "one" && active && format.text && parsed.value && (
              <CaptionPanel headline={parsed.value.headline} support={parsed.value.support} formatId={format.id} formatName={format.name}
                brand={k.id === SAMPLE.id ? null : k.name} proof={!!(proofText || proofQr)} pass={active.pass} />
            )}
            {view === "all" && (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold"><LuImage className="size-4 text-orange-300" />Every format at once</p>
                <p className="text-xs text-muted-foreground">The best passing layout for each format, from the same sentence and kit.</p>
              </>
            )}
            {view === "batch" && (
              <>
                <p className="flex items-center gap-2 text-sm font-semibold"><LuRows3 className="size-4 text-orange-300" />Batch</p>
                <p className="text-xs text-muted-foreground">One visual per line, in the {format.name.toLowerCase()} format. {batchItems.filter((x) => x.layout).length} of {batchItems.length} pass every check.</p>
              </>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <Segmented label="File type" value={exportOpts.type} options={(videoOk ? [["png", "PNG"], ["jpeg", "JPG"], ["mp4", "Video"]] : [["png", "PNG"], ["jpeg", "JPG"]]) as readonly (readonly ["png" | "jpeg" | "mp4", string])[]} onChange={(type) => setExportOpts((o) => ({ ...o, type }))} />
              {isVideo
                ? <Segmented label="Length" value={motion.seconds} options={VIDEO_SECONDS.map((x) => [x, `${x} s`] as const)} onChange={(seconds) => setMotion((m) => ({ ...m, seconds }))} />
                : <Segmented label="Size" value={exportOpts.scale} options={[[1, "1×"], [2, "2×"]] as const} onChange={(scale) => setExportOpts((o) => ({ ...o, scale }))} />}
            </div>
            {isVideo && (
              <div className="space-y-2">
                <div className={cn("grid gap-1.5", depthOk && "grid-cols-[1fr_auto]")}>
                  <Segmented label="Motion" value={motion.preset} options={MOTION_PRESETS.map((x) => [x, MOTION_LABEL[x]] as const)} onChange={(preset) => setMotion((m) => ({ ...m, preset }))} />
                  {depthOk && <Segmented label="Depth" value={motion.depth} options={[["flat", "Flat"], ["3d", "3D"]] as const} onChange={(depth) => setMotion((m) => ({ ...m, depth }))} />}
                </div>
                {view === "one" && active && (depth3d
                  ? <Motion3DPreview layout={active} logoSrc={kit.logo.src} bg={bg} preset={motion.preset} seconds={motion.seconds} />
                  : <MotionPreview layout={active} logoSrc={kit.logo.src} bg={bg} preset={motion.preset} seconds={motion.seconds} />)}
                <p className="text-[11px] leading-relaxed text-muted-foreground">{depth3d
                  ? "Made in your browser, frame by frame: the visual as a card on a 16:9 stage in your kit's colors. It lands flat, and the last seconds are the checked layout."
                  : "Made in your browser, frame by frame. After the intro, every frame is the checked layout."}</p>
              </div>
            )}

            {view === "one" && sel && active && (
              <>
                <div className="flex gap-1.5">
                  <Button className="h-10 min-w-0 flex-1 rounded-full" disabled={!active.pass} onClick={() => void downloadOne(active)}>
                    <LuDownload />Download {isVideo ? "video" : ext.toUpperCase()}
                  </Button>
                  <Button variant="secondary" size="icon" className="size-10 shrink-0 rounded-full bg-white/[0.05] ring-1 ring-white/10" disabled={!active.pass} onClick={() => void copyOne(active)} aria-label="Copy image to the clipboard" title="Copy image">
                    <LuClipboardCopy />
                  </Button>
                </div>
                <Button variant="secondary" className="h-9 w-full rounded-full bg-white/[0.05] ring-1 ring-white/10" onClick={() => setEditing(true)}>
                  <LuPenTool />{edited ? "Continue editing" : "Open in editor"}
                </Button>
                {!active.pass && <p className="text-[11px] text-muted-foreground">Only layouts that pass every check can be downloaded. Open the editor and use Auto-fix.</p>}
                {edited && <button type="button" onClick={() => setEdited(null)} className="flex w-full items-center justify-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground"><LuArrowLeft className="size-3" />Discard edits</button>}
                {active.pass && !edited && <p className="text-center text-[11px] text-muted-foreground">{isVideo ? `${depth3d ? "1920 × 1080 3D" : `${format.width} × ${format.height}`} · ${motion.seconds} s · 30 fps` : `${format.width * exportOpts.scale} × ${format.height * exportOpts.scale} px`} · {passing} of {layouts.length} layouts pass</p>}
              </>
            )}
            {view === "all" && (
              <Button className="h-10 w-full rounded-full" onClick={downloadAll} disabled={!allFormats.some((x) => x.layout?.pass)}>
                <LuDownload />Download all as ZIP ({allFormats.filter((x) => x.layout?.pass).length})
              </Button>
            )}
            {view === "batch" && (
              <Button className="h-10 w-full rounded-full" onClick={() => void downloadBatch()} disabled={!batchItems.some((x) => x.layout)}>
                <LuDownload />Download ZIP ({batchItems.filter((x) => x.layout).length})
              </Button>
            )}
            {view === "batch" && (
              <Button variant="secondary" className="h-9 w-full rounded-full bg-white/[0.05] ring-1 ring-white/10" onClick={planWeek} disabled={!batch.trim()}>
                <LuCalendarDays />Plan as a week in Design
              </Button>
            )}
            {jobState?.imageUrl && <RenderBadge state={jobState} />}
            {receipts && <ReceiptCard items={receipts.items} zip={receipts.zip} />}
            <button type="button" onClick={() => void shareLink()} className="flex w-full items-center justify-center gap-1.5 rounded-full py-1.5 text-[11px] text-muted-foreground transition hover:bg-white/[0.05] hover:text-foreground">
              <LuLink className="size-3" />Copy a link to this design
            </button>
          </section>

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
