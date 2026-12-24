"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  LuChevronDown, LuCircle, LuClapperboard, LuFrame, LuHand, LuImagePlus, LuLock, LuMousePointer2, LuPanelLeft, LuRedo2, LuSearch, LuShapes, LuSquare, LuType, LuUndo2, LuX,
} from "react-icons/lu";
import { decodeRemake } from "@/lib/audit";
import { layoutToFrame, nextSpot, planFrame, X_FORMATS } from "@/lib/design/adapt";
import { adaptScenes, refitForKit, sourceOf, updateScenes, type SizeResult } from "@/lib/design/sizes";
import { cleanTemplate, exampleSentence, fillPhotoSlot, templateToFrame } from "@/lib/my-templates";
import { loadTemplates, TEMPLATE_HANDOFF } from "../account/local";
import { fixCaptions, withCaptionChecks } from "@/lib/design/caption-look";
import { autoFixFrame, checkFrame, type FrameReport } from "@/lib/design/checks";
import { commandById, commandForCombo, comboOf, COMMANDS, shownKeys } from "@/lib/design/commands";
import { describeChange } from "@/lib/design/describe";
import { designFile, parseDesign, validImageSrc } from "@/lib/design/file";
import { flattenFrame, kitPalette } from "@/lib/design/flatten";
import { addDevice, deviceAt, makeDevice, putInDevice } from "@/lib/design/device-place";
import { deviceFor, deviceName, deviceNeeds, isDeviceKey, refit as refitDevice, sameShot } from "@/lib/design/devices";
import { materialNeeds } from "@/lib/design/materials";
import { canRedo, canUndo, commit, redo, redoName, seal, startHistory, undo, undoName, type History } from "@/lib/design/history";
import { activeKitId, carriedKit, kitChoices, kitFromStored, storedFromKit, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { sameNodes, subtree } from "@/lib/design/layers";
import { emptyLog, follow, packLog, statesOf, unpackLog } from "@/lib/design/making";
import { absRect, ASCENT, emptyDoc, fontOf, paintHex, rootFrameOf, unionRect, type DeviceNode, type Doc, type FrameNode, type Node, type TextNode } from "@/lib/design/model";
import {
  addNode, deleteNodes, duplicateNodes, frameAt, groupNodes, makeNode, moveNodes, pasteNodes, reorder, setAutoLayout, ungroup, updateNode, updateNodes, DEFAULT_AUTO,
} from "@/lib/design/ops";
import { picture } from "@/lib/picture";
import { alignNodes, type Align } from "@/lib/design/snap";
import { describeDesign, designHref, lookOf, nameFrom, readStart, START_SEED } from "@/lib/design/library";
import { loadDesign, loadSteps, newDesignId, saveDesign, saveSteps } from "@/lib/design/storage";
import { easeOut, lerpView, viewToFit, zoomAt, type View } from "@/lib/design/view";
import { FORMATS, formatById, type FormatId } from "@/lib/formats";
import { SAMPLE_KIT, type Kit } from "@/lib/kit";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { addKits, downloadKits } from "../kit-files";
import { KitSwitcher } from "../KitSwitcher";
import { drawLayout, FONT_VAR, type Assets } from "../render";
import { loadScriptFonts } from "../script-fonts";
import { isRtl, trackingFor, withScriptFallback } from "@/lib/scripts";
import { ExportPanel } from "./Actions";
import { HUB_DRAFT_HANDOFF, shipLayout, type HubDraftHandoff } from "../hub/ShipVisual";
import { takeWeekHandoff } from "./WeekPlanner";
import { drawThumb } from "./thumb";
import { CARD_HANDOFF, type CardHandoff } from "../cards/CardStudio";
import { WEEK_HANDOFF_KEY, type WeekHandoff } from "@/lib/design/calendar";
import CanvasView, { type Tool } from "./CanvasView";
import DevicesPanel, { type DevicePick } from "./DevicesPanel";
import { CommandPalette, Menu, ShortcutSheet, type MenuItem } from "./Overlays";
import Frames from "./Frames";
import MakingOf from "./Making";
import Timeline from "./Timeline";
import { ChecksMark, ChecksPanel, DesignPanel, HistoryGroup, IconBtn, Kbd, KitPanel, LayersPanel, Seg } from "./Panels";
import RailPanels, { Rail, type PanelId } from "./Rail";
import Rulers from "./Rulers";
import VoiceBar, { type VoiceHandle } from "./VoiceBar";
import { applyVoice, parseVoice, targetIds, voiceFrame } from "@/lib/design/voice";
import { LOOK_FIX, LOOK_HANDOFF, type Known, type LookFix, type Shot } from "@/lib/look";
import "./editor.css";

/**
 * Lumeo Design (/design): a canvas editor in the spirit of professional design tools (frames, layers, auto layout,
 * rulers, smart guides and red measuring lines, a command menu, named undo steps), locked to one brand kit: colors are
 * kit roles and type is the kit's, every frame runs the six brand checks live with Auto-fix, figures can come from the
 * chain with a proof QR, the AI art director lays frames out, and one frame becomes every X format and a video.
 * Everything stays in this browser (IndexedDB autosave, .lumeo files). /design?d=<id> opens one design, /design alone the
 * one edited last; a post, card, draft or template sent from another page starts a design of its own.
 */

type Tab = "design" | "checks" | "export";
type Notice = { text: string; action?: { label: string; run: () => void } };
type MenuState = { x: number; y: number; items: MenuItem[]; label: string; align?: "start" | "end" };

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("image")); i.src = src; });

/** Reads a picked or dropped picture as a data URL, scaled down to at most 2400 px on its long side. */
async function readPicture(file: File): Promise<{ src: string; w: number; h: number } | null> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 25_000_000) return null;
  const raw = await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file); });
  const img = await loadImage(raw);
  // A whole page as one tall screenshot keeps its width readable: it is scaled by its area instead.
  const long = Math.max(img.naturalWidth, img.naturalHeight), short = Math.min(img.naturalWidth, img.naturalHeight);
  const k = Math.min(1, long > short * 2.5 ? Math.min(8000 / long, Math.sqrt(2400 * 2400 / (long * short))) : 2400 / long);
  if (k === 1 && validImageSrc(raw)) return { src: raw, w: img.naturalWidth, h: img.naturalHeight };
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const png = file.type === "image/png" ? c.toDataURL("image/png") : "";
  return { src: validImageSrc(png) ? png : c.toDataURL("image/jpeg", 0.9), w: c.width, h: c.height };
}

const STARTER_LINE = "One brand. Every visual.";

/** The first design: a Post image laid out by the engine, ready to edit. */
function starterDoc(kit: Kit): Doc {
  const r = planFrame(emptyDoc("My first design"), kit, STARTER_LINE, "post-16x9", { variant: "stack", seed: 7, at: { x: 0, y: 0 }, name: "Post image" });
  return r?.doc ?? emptyDoc("My first design");
}

/** What another page sent here, as the name of the new design it starts. Only looks: each handoff below takes its own. */
function incomingName(): string | null {
  const t = /^#template=([\w-]{1,40})$/.exec(window.location.hash)?.[1];
  if (t) return loadTemplates().find((x) => x.id === t)?.name ?? null;
  const remade = decodeRemake(window.location.hash);
  if (remade) return nameFrom(remade.sentence);
  try {
    const sent = (key: string) => JSON.parse(sessionStorage.getItem(key) ?? "null") as { name?: string; headline?: string; template?: { name?: string } } | null;
    const draft = sent(HUB_DRAFT_HANDOFF), card = sent(CARD_HANDOFF), template = sent(TEMPLATE_HANDOFF);
    if (draft) return nameFrom(draft.headline ?? "");
    if (card) return (card.name || "Card").slice(0, 80);
    if (template) return template.template?.name?.slice(0, 80) || "From your post";
    return sessionStorage.getItem(WEEK_HANDOFF_KEY) ? "Content week" : null;
  } catch { return null; }
}

function useMedia(q: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(q);
    setOn(m.matches);
    const f = () => setOn(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [q]);
  return on;
}

const TYPE_NAME: Record<Node["type"], string> = { frame: "Frame", text: "Text", rect: "Rectangle", ellipse: "Ellipse", image: "Image", logo: "Logo", qr: "Proof QR", material: "Material", device: "Device", mosaic: "Holder mosaic" };

export default function DesignEditor() {
  const [choices, setChoices] = useState<KitChoice[]>([]);
  const [fileKit, setFileKit] = useState<KitChoice | null>(null);
  const [kitId, setKitId] = useState<string | null>(null);
  const kitIdRef = useRef<string | null>(null);
  kitIdRef.current = kitId;
  const [hist, setHist] = useState<History<Doc>>(() => startHistory(emptyDoc()));
  const [ready, setReady] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [shape, setShape] = useState<"rect" | "ellipse">("rect");
  const [view, setView] = useState<View>({ x: 80, y: 80, zoom: 0.5 });
  const [editing, setEditing] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [showSafe, setShowSafe] = useState(true);
  const [rulers, setRulers] = useState(true);
  const [panels, setPanels] = useState(true);
  const [tab, setTab] = useState<Tab>("design");
  /** The video timeline under the canvas, open from the frame it was opened on (its first scene). */
  const [video, setVideo] = useState<{ first: string | null } | null>(null);
  /** The open panel of the left rail; "props" is the right side, which a phone opens from the same rail. */
  const [panel, setPanel] = useState<PanelId | "props" | null>(null);
  const [lastPanel, setLastPanel] = useState<PanelId | null>(null);
  if (panel && panel !== "props" && panel !== lastPanel) setLastPanel(panel);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [palette, setPalette] = useState(false);
  const [sheet, setSheet] = useState(false);
  /** The open making-of: the states it plays and the frame it is about. */
  const [making, setMaking] = useState<{ states: Doc[]; first: string } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });
  // Studio's Batch can hand its lines to the week planner (update 21): Write opens with them.
  const [incoming, setIncoming] = useState<string | null>(null);
  const [weekHandoff, setWeekHandoff] = useState<WeekHandoff | null>(null);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [saved, setSaved] = useState<"new" | "saved" | "saving" | "off">("new");
  /** Another tab wrote to this design, or deleted it: nothing is saved over that until the person chooses. */
  const [clash, setClash] = useState<"changed" | "gone" | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const clip = useRef<{ doc: Doc; ids: string[] } | null>(null);
  const canvasBox = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLInputElement>(null);
  const voice = useRef<VoiceHandle>(null);
  const mobile = useMedia("(max-width: 767px)");
  const narrow = useMedia("(max-width: 1279px)");
  // Too small for both sides: an open panel takes the place of the right side.
  const tight = useMedia("(max-width: 1023px)");
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);

  const allKits = useMemo(() => (fileKit ? [fileKit, ...choices] : choices), [choices, fileKit]);
  const kit: Kit = useMemo(() => allKits.find((c) => c.id === kitId)?.kit ?? allKits[0]?.kit ?? SAMPLE_KIT, [allKits, kitId]);
  const doc = hist.present;

  // Changes between begin and end (a scrub on a number field) become one undo step.
  const groupRef = useRef<string | null>(null);
  const groupSeq = useRef(0);
  const change = useCallback((d: Doc, group?: string, name?: string) => setHist((h) => commit(h, d, group ?? groupRef.current, name ?? describeChange(h.present, d))), []);
  const sealH = useCallback(() => setHist((h) => seal(h)), []);
  const historyGroup = useMemo(() => ({ begin: () => { groupRef.current = `scrub-${groupSeq.current++}`; }, end: () => { groupRef.current = null; setHist((h) => seal(h)); } }), []);
  const flash = useCallback((text: string, action?: Notice["action"]) => {
    const n = { text, action };
    setNotice(n);
    window.setTimeout(() => setNotice((x) => (x === n ? null : x)), action ? 5000 : 3200);
  }, []);

  // ---- the open design in this browser's storage ----
  /** What is stored of the open design: its id, the revision this tab last saw, and what it holds. */
  const design = useRef<{ id: string; rev: number; doc: Doc | null; kitId: string | null }>({ id: newDesignId(), rev: 0, doc: null, kitId: null });
  const started = useRef(false);
  const live = useRef<{ doc: Doc; kit: Kit; kitId: string | null; assets: Assets | null; reports: Record<string, FrameReport>; on: boolean }>(null!);
  const writing = useRef<Promise<void>>(Promise.resolve());
  /** Stores the open design if it changed since it was last stored. One write at a time, each with the newest state. */
  const store = useCallback(() => (writing.current = writing.current.then(async () => {
    const now = live.current, d = design.current;
    if (!now.on || (d.doc === now.doc && d.kitId === now.kitId) || (!d.rev && !now.doc.roots.length)) return;
    const r = await saveDesign({ id: d.id, doc: now.doc, kitId: now.kitId, kit: storedFromKit(now.kit, now.kitId) },
      { savedAt: Date.now(), look: now.assets ? lookOf(now.kit) : "", thumb: now.assets && drawThumb(now.doc, now.kit, now.assets), kitId: now.kitId, ...describeDesign(now.doc, (id) => now.reports[id]) }, d.rev);
    if (design.current !== d) return; // another design was opened meanwhile
    if (r.state === "saved") {
      if (!d.rev) {
        window.history.replaceState(null, "", designHref(d.id));
        // Ask once that the browser keeps the designs when it runs out of space.
        try { if (!localStorage.getItem("lumeo.persist")) { localStorage.setItem("lumeo.persist", "asked"); void navigator.storage?.persist?.(); } } catch { /* storage blocked */ }
      }
      Object.assign(d, { rev: r.rev, doc: now.doc, kitId: now.kitId });
      setSaved("saved");
    } else if (r.state === "off") setSaved("off");
    else setClash(r.state);
  })), []);
  // The steps behind the design (its making-of): the undo history, and the states that fall off its end. Stored a moment
  // after the last change, apart from the design, so editing and saving never wait for them.
  const log = useRef(emptyLog()), logged = useRef(hist), stepsKept = useRef<{ of: History<Doc>; ok: boolean }>({ of: hist, ok: true });
  useEffect(() => { log.current = follow(log.current, logged.current, hist); logged.current = hist; }, [hist]);
  const keepSteps = useCallback(() => {
    const h = logged.current;
    if (!live.current.on || !design.current.rev || stepsKept.current.of === h || !h.past.length) return;
    stepsKept.current = { of: h, ok: stepsKept.current.ok };
    void saveSteps(design.current.id, packLog(log.current, h)).then((ok) => { stepsKept.current.ok = !!ok; });
  }, []);
  useEffect(() => { const t = window.setTimeout(keepSteps, 3000); return () => window.clearTimeout(t); }, [hist, keepSteps]);
  /** Goes on with a document as a design of its own, next to the ones already stored. */
  const beginDesign = (d: Doc) => { keepSteps(); log.current = emptyLog(); design.current = { id: newDesignId(), rev: 0, doc: null, kitId: null }; setClash(null); setIncoming(null); setHist(startHistory(d)); setSelection([]); window.history.replaceState(null, "", window.location.pathname); };

  // ---- start: kits from the studio, then the design asked for, one that another page sent, or the last one ----
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* storage blocked */ }
    const list = kitChoices(raw);
    setChoices(list);
    if (started.current) return;
    started.current = true;
    const sent = incomingName(), week = takeWeekHandoff();
    setIncoming(sent);
    if (week) setWeekHandoff(week);
    if (week || !window.matchMedia("(max-width: 1023px)").matches) setPanel("write");
    (async () => {
      const want = new URLSearchParams(window.location.search).get("d"), start = readStart(window.location.hash);
      const rec = sent || start ? null : await loadDesign(want);
      const opened = rec ? parseDesign(designFile(rec.doc)) : null;
      const own = rec ? carriedKit(rec, list) : list.find((c) => c.id === start?.kitId);
      if (own && !list.includes(own)) setFileKit(own);
      const pick = own ?? list.find((c) => c.id === activeKitId(raw)) ?? list[0], k = pick?.kit ?? SAMPLE_KIT;
      let first: Doc;
      if (rec && opened) {
        first = opened.doc;
        design.current = { id: rec.id, rev: rec.meta.rev, doc: first, kitId: pick?.id ?? null };
        log.current = unpackLog(await loadSteps(rec.id));
        window.history.replaceState(null, "", designHref(rec.id));
        setSaved("saved");
      } else if (start) {
        // The checks measure real type, so lay out once the typefaces are in.
        await document.fonts.ready;
        const doc = emptyDoc(start.sentence ? nameFrom(start.sentence) : formatById(start.format)!.name);
        const made = planFrame(doc, k, start.sentence ?? STARTER_LINE, start.format, { variant: start.variant ?? "stack", seed: START_SEED, at: { x: 0, y: 0 } });
        first = made ? (checkFrame(made.doc, k, made.id).pass ? made.doc : autoFixFrame(made.doc, k, made.id)) : doc;
        window.history.replaceState(null, "", window.location.pathname);
      } else {
        first = sent ? emptyDoc(sent) : want ? emptyDoc() : starterDoc(k);
        // A first look at the starter is not a design yet: it is stored when something changes.
        Object.assign(design.current, { doc: first, kitId: pick?.id ?? null });
        if (want) { flash("That design is not in this browser. It may have been deleted, or made on another device."); window.history.replaceState(null, "", window.location.pathname); }
      }
      setKitId(pick?.id ?? null);
      setHist(startHistory(first));
      // A new design starts with its frame selected, so the first sentence typed goes into it.
      if (!rec && first.roots.length === 1) setSelection(first.roots);
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- kits changed in /studio in another tab show up here without a reload ----
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STUDIO_STORE_KEY) return;
      // A kit in use that was deleted in /studio stays here until another is picked, so the design does not recolor.
      setChoices((prev) => {
        const next = kitChoices(e.newValue);
        const cur = prev.find((c) => c.id === kitIdRef.current);
        return cur && cur.own && !next.some((c) => c.id === cur.id) ? [{ ...cur, name: cur.name.endsWith("(deleted in Studio)") ? cur.name : `${cur.name} (deleted in Studio)` }, ...next] : next;
      });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // ---- assets: the kit logo, pictures in the design, the kit typefaces ----
  /** Goes up with each "Try again" after a file of the kit did not load: everything that needed it asks once more. */
  const [tries, setTries] = useState(0);
  const imageSrcs = useMemo(() => [...new Set(Object.values(doc.nodes).flatMap((n) => (n.type === "image" ? [n.src] : [])))], [doc]);
  const imgCache = useRef(new Map<string, HTMLImageElement | HTMLCanvasElement>());
  useEffect(() => {
    let live = true;
    (async () => {
      const css = getComputedStyle(document.documentElement);
      const family = (f: keyof typeof FONT_VAR) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
      await Promise.all((["display", "text", "mono"] as const).flatMap((f) => [400, 500, 600, 700, 800].map((w) => document.fonts.load(`${w} 32px ${family(f)}`).catch(() => null))));
      let logo: HTMLImageElement;
      try { logo = await picture(kit.logo.src); } catch {
        if (live) flash(`${kit.name}'s logo did not load, so the canvas shows the sample one.`, { label: "Try again", run: () => setTries((n) => n + 1) });
        logo = await loadImage(SAMPLE_KIT.logo.src);
      }
      for (const s of imageSrcs) if (!imgCache.current.has(s)) { try { imgCache.current.set(s, await loadImage(s)); } catch { /* skipped */ } }
      if (live) setAssets({ logo, bgImage: null, family, images: new Map(imgCache.current) });
    })();
    return () => { live = false; };
  }, [kit, imageSrcs, tries, flash]);

  // Brand materials: drawn once per look, seed, kit and size by their own renderers (material-render.ts), then kept
  // with the pictures, so the canvas only copies bitmaps.
  const materialList = useMemo(() => JSON.stringify([...materialNeeds(doc, kitPalette(kit), kit.logo.src), ...deviceNeeds(doc, kit, kitPalette(kit))]), [doc, kit]);
  const drawing = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    let live = true;
    const needs = JSON.parse(materialList) as [string, number][];
    // A device's old picture stays until the next one is drawn, as it stands in for it (nearDevice).
    const drop = (old: (k: string) => boolean) => { for (const k of imgCache.current.keys()) if (k.startsWith("material:") && !needs.some(([n]) => n === k) && old(k)) imgCache.current.delete(k); };
    drop((k) => !isDeviceKey(k));
    // One at a time, and a picture nobody needs any more (a scroll slider on the move) is never drawn.
    for (const [key, side] of needs) {
      const have = imgCache.current.get(key);
      if (have && Math.max(have.width, have.height) >= side) continue;
      drawing.current = drawing.current.then(async () => {
        if (!live) return;
        try {
          const pic = await (await import("./material-render")).materialPicture(key, side, kit.logo.src, true);
          // A step of a scroll in progress still shows: it stands in for the next one.
          imgCache.current.set(key, pic);
          drop((k) => k !== key && sameShot(k, key));
          setAssets((a) => (a ? { ...a, images: new Map(imgCache.current) } : a));
        } catch (e) { if (live) flash(`A ${isDeviceKey(key) ? "device" : "material"} was not drawn: ${(e as Error).message}.`, { label: "Try again", run: () => setTries((n) => n + 1) }); }
      });
    }
    drawing.current = drawing.current.then(() => { if (live) drop(() => true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the list carries the kit's colors and logo
  }, [materialList, tries]);

  // Words in another script (update 34): its Noto family and the kit faces' extended-Latin slices load once they are
  // on the canvas, then the canvas draws again with them.
  const scriptWords = useMemo(() => [...new Set(Object.values(doc.nodes).flatMap((n) => (n.type === "text" && /[^\u0000-\u007f]/.test(n.text) ? [n.text] : [])))].sort().join("\n"), [doc]);
  useEffect(() => {
    if (!scriptWords || !assets) return;
    let live = true;
    const fonts = (["display", "text"] as const).flatMap((f) => [400, 800].map((w) => `${w} 32px ${assets.family(f)}`));
    void loadScriptFonts(scriptWords.split("\n"), fonts).then((got) => { if (live && got) setAssets((a) => (a ? { ...a } : a)); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptWords, !!assets]);

  // The six checks per frame, run again only for frames that changed (a drag in one frame leaves the others alone).
  const checkCache = useRef(new Map<string, { nodes: Node[]; kit: Kit; report: FrameReport }>());
  const reports = useMemo(() => {
    const out: Record<string, FrameReport> = {};
    for (const id of doc.roots) {
      if (doc.nodes[id]?.type !== "frame") continue;
      const nodes = subtree(doc, id), hit = checkCache.current.get(id);
      const report = hit && hit.kit === kit && sameNodes(hit.nodes, nodes) ? hit.report : checkFrame(doc, kit, id);
      if (report !== hit?.report) checkCache.current.set(id, { nodes, kit, report });
      out[id] = report;
    }
    return out;
  }, [doc, kit]);

  // With captions on, the video's frames have a row for them. The PNGs carry no captions, so they go by `reports`.
  const videoReports = useMemo(() => withCaptionChecks(doc, kit, reports), [doc, kit, reports]);

  // Once something is on the canvas, an emptied canvas offers the sizes again.
  useEffect(() => { if (doc.roots.length) setIncoming(null); }, [doc.roots.length]);

  // ---- autosave: half a second after a change, and at once when the page goes away ----
  live.current = { doc, kit, kitId, assets, reports, on: ready && !clash };
  useEffect(() => {
    const d = design.current;
    if (!ready || clash || (d.doc === doc && d.kitId === kitId) || (!d.rev && !doc.roots.length)) return;
    setSaved((s) => (s === "off" ? s : "saving")); // the warning stays until a save works
    const t = window.setTimeout(store, 500);
    return () => window.clearTimeout(t);
  }, [doc, kitId, ready, clash, store]);
  useEffect(() => {
    const leaving = () => { if (document.visibilityState === "hidden") { void store(); keepSteps(); } };
    document.addEventListener("visibilitychange", leaving);
    window.addEventListener("pagehide", store);
    return () => { document.removeEventListener("visibilitychange", leaving); window.removeEventListener("pagehide", store); void store(); };
  }, [store, keepSteps]);

  const focusFrame = selection.length && doc.nodes[selection[0]] ? rootFrameOf(doc, selection[0]) : null;
  const report = focusFrame ? reports[focusFrame] ?? null : null;

  // Selection only keeps ids that still exist (after undo, delete, open).
  useEffect(() => { setSelection((s) => (s.every((id) => doc.nodes[id]) ? s : s.filter((id) => doc.nodes[id]))); }, [doc]);
  useEffect(() => { if (editing && !doc.nodes[editing]) setEditing(null); }, [doc, editing]);

  // ---- view: animated moves, fit, zoom ----
  useEffect(() => {
    const el = canvasBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCanvasSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const viewRef = useRef(view);
  viewRef.current = view;
  const anim = useRef(0);
  const setViewNow = useCallback((v: View) => { cancelAnimationFrame(anim.current); setView(v); }, []);
  /** Glides to a view in about 220 ms (at once when the visitor asks for less motion). */
  const animateTo = useCallback((to: View) => {
    const el = canvasBox.current;
    cancelAnimationFrame(anim.current);
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setView(to); return; }
    const from = viewRef.current, W = el.clientWidth, H = el.clientHeight, t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 220);
      setView(t >= 1 ? to : lerpView(from, to, easeOut(t), W, H));
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, []);
  const fit = useCallback((ids?: string[], instant = false) => {
    const el = canvasBox.current;
    const r = unionRect((ids?.length ? ids : doc.roots).filter((id) => doc.nodes[id]).map((id) => absRect(doc, id)));
    if (!el || !r) return;
    const v = viewToFit(r, el.clientWidth, el.clientHeight, ids?.length ? (mobile ? 40 : 96) : 64, ids?.length ? 4 : 1);
    if (mobile && panel) v.y += 26; // clear of the marks above a short canvas
    if (instant) setViewNow(v); else animateTo(v);
  }, [doc, mobile, panel, animateTo, setViewNow]);
  const zoomBy = (k: number) => { const el = canvasBox.current; if (el) animateTo(zoomAt(viewRef.current, k, el.clientWidth / 2, el.clientHeight / 2)); };
  const zoomTo100 = () => { const el = canvasBox.current; if (el) animateTo(zoomAt(viewRef.current, 1 / viewRef.current.zoom, el.clientWidth / 2, el.clientHeight / 2)); };
  const didFit = useRef(false);
  useEffect(() => { if (ready && !didFit.current && canvasBox.current) { didFit.current = true; requestAnimationFrame(() => fit(undefined, true)); } }, [ready, fit]);
  const pendingFocus = useRef<string[] | null>(null);
  // after a frame, so a fit-all scheduled on load (also a frame later) does not undo it
  useEffect(() => { if (pendingFocus.current) { const ids = pendingFocus.current; pendingFocus.current = null; requestAnimationFrame(() => fit(ids)); } }, [doc, fit]);
  // "Fix it in /design" from the brand audit (/audit): the post's words and X format arrive in the URL fragment and
  // become a new frame laid out with the kit, next to the design that is open.
  const remade = useRef(false);
  useEffect(() => {
    if (!ready || remade.current) return;
    remade.current = true;
    const r = decodeRemake(window.location.hash);
    if (!r) return;
    window.history.replaceState(null, "", window.location.pathname);
    // the kit the post was audited against, when this browser has it
    const audited = r.kitId ? allKits.find((c) => c.id === r.kitId) : null;
    if (audited) setKitId(audited.id);
    const k = audited?.kit ?? kit;
    // The checks measure real type, so plan once the kit's typefaces are in; Auto-fix what the plan's estimate missed.
    void document.fonts.ready.then(() => {
      const out = planFrame(doc, k, r.sentence, r.format, { name: `Remade · ${r.sentence.slice(0, 32)}` });
      if (!out) return flash("The audited post's text could not be laid out; write it in the Write panel.");
      const d = checkFrame(out.doc, k, out.id).pass ? out.doc : autoFixFrame(out.doc, k, out.id);
      change(d);
      setSelection([out.id]);
      pendingFocus.current = [out.id];
      flash("Remade on-brand from the audit: the frame is checked against the kit like any other.");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // "Open in Design" from a Hub's drafts or Build Record (update 30): the post arrives in the Hub's kit, with the
  // ship's line and QR, as a new frame next to the open design. The Hub's kit is used like a kit opened from a file.
  const drafted = useRef(false);
  useEffect(() => {
    if (!ready || drafted.current) return;
    drafted.current = true;
    let h: HubDraftHandoff | null = null;
    try {
      const raw = sessionStorage.getItem(HUB_DRAFT_HANDOFF);
      if (raw) { sessionStorage.removeItem(HUB_DRAFT_HANDOFF); h = JSON.parse(raw) as HubDraftHandoff; }
    } catch { /* storage blocked */ }
    if (!h?.kit || !h.headline) return;
    const fk = { id: `hub_${h.slug}`, name: `${h.hubName} (Hub)`, kit: kitFromStored(h.kit), own: false };
    setFileKit(fk);
    setKitId(fk.id);
    const hd = h;
    void document.fonts.ready.then(() => {
      const l = shipLayout(hd.kit, hd.slug, hd.shipId, hd.headline, hd.format, false);
      if (!l) return flash("That draft could not be laid out in the Hub's kit.");
      const box = unionRect(doc.roots.map((id) => absRect(doc, id)));
      const out = layoutToFrame(doc, fk.kit, l, box ? { x: box.x + box.w + 200, y: box.y } : { x: 0, y: 0 }, { name: `Draft · ${hd.headline.slice(0, 32)}`, seed: 1 });
      change(out.doc);
      setSelection([out.id]);
      pendingFocus.current = [out.id];
      flash(`Opened in ${hd.hubName}'s kit: edit it, then export from the Export tab.`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // "Open in Design" from Studio's card types (update 31): the planned card arrives as a new frame in the same kit.
  const carded = useRef(false);
  useEffect(() => {
    if (!ready || carded.current) return;
    carded.current = true;
    let h: CardHandoff | null = null;
    try {
      const raw = sessionStorage.getItem(CARD_HANDOFF);
      if (raw) { sessionStorage.removeItem(CARD_HANDOFF); h = JSON.parse(raw) as CardHandoff; }
    } catch { /* storage blocked */ }
    if (!h?.kit || !h.layout?.layers) return;
    const mine = choices.find((c) => c.id === h.kit.id), fk = mine ?? { id: `card_${h.kit.id}`, name: `${h.kit.name} (from Studio)`, kit: kitFromStored(h.kit), own: false };
    if (!mine) setFileKit(fk);
    setKitId(fk.id);
    const hd = h;
    void document.fonts.ready.then(() => {
      const box = unionRect(doc.roots.map((id) => absRect(doc, id)));
      const out = layoutToFrame(doc, fk.kit, hd.layout, box ? { x: box.x + box.w + 200, y: box.y } : { x: 0, y: 0 }, { name: hd.name || "Card", seed: 1 });
      change(out.doc);
      setSelection([out.id]);
      pendingFocus.current = [out.id];
      flash("Card opened in Design: every figure, the chart and the proof QR are layers you can edit.");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // First look (/look) sends one fix back as a Talk to edit sentence: it is made here, under the same brand-check guard.
  const sendToLookRef = useRef<() => Promise<void>>(async () => {});
  const looked = useRef(false);
  useEffect(() => {
    if (!ready || looked.current) return;
    looked.current = true;
    let h: LookFix | null = null;
    try {
      const raw = sessionStorage.getItem(LOOK_FIX);
      if (raw) { sessionStorage.removeItem(LOOK_FIX); h = JSON.parse(raw) as LookFix; }
    } catch { /* storage blocked */ }
    const cmd = typeof h?.say === "string" ? parseVoice(h.say) : null;
    if (!h || !cmd || (cmd.kind !== "color" && cmd.kind !== "scale")) return;
    const frame = h.frame && doc.nodes[h.frame]?.type === "frame" ? h.frame : voiceFrame(doc, null);
    if (!frame) return;
    void document.fonts.ready.then(() => {
      const r = applyVoice(doc, kit, frame, cmd);
      if ("error" in r) return flash(`First look's fix was not made. ${r.error}`);
      change(r.doc, undefined, "First look fix");
      setSelection([frame]);
      flash(`${r.did} Send the frame to First look again to compare.`, { label: "First look", run: () => void sendToLookRef.current() });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  // My templates (update 37): a post read in /audit (sessionStorage), or a saved template opened from the dashboard
  // (#template=<id>), arrives as a new frame with its own words, to review and save in Templates.
  const templated = useRef(false);
  useEffect(() => {
    if (!ready || templated.current) return;
    templated.current = true;
    let h: { template?: unknown; kitId?: string | null; photo?: unknown } | null = null;
    try {
      const raw = sessionStorage.getItem(TEMPLATE_HANDOFF);
      if (raw) { sessionStorage.removeItem(TEMPLATE_HANDOFF); h = JSON.parse(raw); }
    } catch { /* storage blocked */ }
    const fromHash = /^#template=([\w-]{1,40})$/.exec(window.location.hash)?.[1];
    const t = h ? cleanTemplate(h.template) : fromHash ? loadTemplates().find((x) => x.id === fromHash) ?? null : null;
    if (fromHash) window.history.replaceState(null, "", window.location.pathname);
    if (!t) return;
    const own = h?.kitId ? allKits.find((c) => c.id === h.kitId) : null;
    if (own) setKitId(own.id);
    const k = own?.kit ?? kit;
    void document.fonts.ready.then(() => {
      const out = templateToFrame(doc, k, t, exampleSentence(t), nextSpot(doc), t.name);
      if (!out) return flash("That template could not be laid out.");
      const photo = typeof h?.photo === "string" && h.photo.startsWith("data:image/") ? h.photo : null;
      change(photo ? fillPhotoSlot(out.doc, out.id, photo) : out.doc);
      setSelection([out.id]);
      pendingFocus.current = [out.id];
      if (h) openPanel("templates");
      flash(h ? "Read from your post (an estimate): fix the slots, then save it as your template in Templates." : `Opened ${t.name}: edit it like any frame.`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // ---- actions ----
  /** Switches the kit; frames that passed and would fail in it are refitted. Kit after kit starts from the design as it was, so switching back restores it. */
  const refit = useRef<{ base: Doc; kit: Kit; out: Doc } | null>(null);
  const pickKit = (id: string, to = allKits.find((c) => c.id === id)?.kit) => {
    setKitId(id);
    if (!to || to === kit) return;
    const from = refit.current?.out === doc ? refit.current : { base: doc, kit };
    const r = refitForKit(from.base, from.kit, to);
    refit.current = { ...from, out: r.doc };
    if (r.doc !== doc) change(r.doc, undefined, `Fit to ${to.name}`);
    const n = (k: number) => `${k} frame${k === 1 ? "" : "s"}`;
    if (r.left) flash(`${n(r.left)} need${r.left === 1 ? "s" : ""} a fix in ${to.name}: open Checks.`);
    else if (r.fitted) flash(`${n(r.fitted)} refitted to ${to.name}, so ${r.fitted === 1 ? "it still passes" : "they still pass"}.`);
  };
  const remove = () => { if (selection.length) { change(deleteNodes(doc, kit, selection)); setSelection([]); } };
  const duplicate = () => { if (!selection.length) return; const r = duplicateNodes(doc, kit, selection); change(r.doc, undefined, r.ids.length === 1 ? `Duplicate ${doc.nodes[selection[0]]?.name ?? "layer"}` : `Duplicate ${r.ids.length} layers`); setSelection(r.ids); };
  const group = () => { const r = groupNodes(doc, kit, selection); if (r.id) { change(r.doc, undefined, `Group ${selection.length} layers`); setSelection([r.id]); } };
  const unGroup = () => { const id = selection[0]; if (doc.nodes[id]?.type === "frame" && doc.nodes[id].parent) { const r = ungroup(doc, kit, id); change(r.doc, undefined, `Ungroup ${doc.nodes[id].name}`); setSelection(r.ids); } };
  const autoFix = () => { if (focusFrame) { change(fixCaptions(autoFixFrame(doc, kit, focusFrame), kit, focusFrame), undefined, `Auto-fix ${doc.nodes[focusFrame]?.name ?? "frame"}`); flash("Auto-fix applied: the frame is re-checked against the kit."); } };
  const toggleAuto = () => {
    const id = selection[0];
    const n = doc.nodes[id];
    if (n?.type === "frame") change(setAutoLayout(doc, kit, id, n.layout ? null : DEFAULT_AUTO), undefined, n.layout ? `Remove auto layout from ${n.name}` : `Auto layout on ${n.name}`);
    else if (selection.length) { const r = groupNodes(doc, kit, selection); if (r.id) { change(setAutoLayout(r.doc, kit, r.id, { ...DEFAULT_AUTO, pad: 0 }), undefined, "Auto layout"); setSelection([r.id]); } }
  };
  const toggleFlag = (key: "hidden" | "locked") => {
    if (!selection.length) return;
    const on = !selection.every((id) => doc.nodes[id]?.[key]);
    change(updateNodes(doc, kit, selection, { [key]: on || undefined }));
  };
  const doUndo = () => { const nm = undoName(hist); if (!nm) return; setHist(undo); flash(`Undid ${nm}`, { label: "Redo", run: () => setHist(redo) }); };
  const doRedo = () => { const nm = redoName(hist); if (!nm) return; setHist(redo); flash(`Redid ${nm}`, { label: "Undo", run: () => setHist(undo) }); };
  const copy = () => { if (selection.length) clip.current = { doc, ids: selection }; };
  const paste = (at?: { x: number; y: number }) => {
    if (!clip.current) return false;
    const c = clip.current;
    let r;
    if (at) {
      const box = unionRect(c.ids.filter((id) => c.doc.nodes[id]).map((id) => absRect(c.doc, id)));
      r = pasteNodes(doc, kit, c.doc, c.ids, frameAt(doc, at.x, at.y, []), box ? { x: at.x - box.x, y: at.y - box.y } : { x: 0, y: 0 });
    } else {
      const sel = selection[0] ? doc.nodes[selection[0]] : null;
      const into = sel?.type === "frame" && !c.ids.includes(sel.id) ? sel.id : undefined;
      r = pasteNodes(doc, kit, c.doc, c.ids, into, into ? { x: 0, y: 0 } : { x: 24, y: 24 });
    }
    change(r.doc, undefined, r.ids.length === 1 ? `Paste ${r.doc.nodes[r.ids[0]]?.name ?? "layer"}` : `Paste ${r.ids.length} layers`);
    setSelection(r.ids);
    return true;
  };
  const nudge = (dx: number, dy: number) => { if (selection.length) change(moveNodes(doc, kit, selection, dx, dy), "nudge"); };
  const align = (a: Align) => { if (selection.length) change(alignNodes(doc, kit, selection, a)); };
  // A size that still fails after Auto-fix is named, never hidden.
  const failed = (rs: SizeResult[]) => rs.filter((x) => !x.pass).map((x) => `${formatById(x.format)?.name ?? x.format} (${x.failing.join(", ")})`);
  const everySize = (formats?: FormatId[]) => {
    if (!focusFrame) return flash("Select a frame first: every size starts from one frame.");
    const r = adaptScenes(doc, kit, focusFrame, formats);
    if (!r.ids.length) return flash("Those sizes are already on the canvas. Update sizes lays them out again from the original.");
    change(r.doc, undefined, "Every size");
    // The original stays selected: Write and the canvas change it, and Update sizes carries that to the copies.
    setSelection([sourceOf(doc, focusFrame)]);
    pendingFocus.current = [sourceOf(doc, focusFrame), ...r.ids];
    const bad = failed(r.results), n = new Set(r.results.map((x) => x.format)).size, made = `Added ${n} size${n > 1 ? "s" : ""}${r.ids.length > n ? ` of all ${r.ids.length / n} scenes` : ""}`;
    flash(bad.length ? `${made}. Still failing a check: ${bad.join("; ")}.` : `${made}, each passing all six checks.`);
  };
  const updateSizes = (reset: boolean) => {
    if (!focusFrame) return;
    const r = updateScenes(doc, kit, focusFrame, { reset });
    if (!r.results.length) return flash("This frame has no sizes yet.");
    change(r.doc, undefined, "Update sizes");
    const bad = failed(r.results);
    flash(`Updated ${r.results.length} size${r.results.length > 1 ? "s" : ""}${r.kept ? `, keeping ${r.kept} layer${r.kept > 1 ? "s" : ""} you moved by hand` : ""}.${bad.length ? ` Still failing a check: ${bad.join("; ")}.` : ""}`);
  };
  const openSide = (t: Tab) => { setTab(t); setPanels(true); if (mobile) setPanel("props"); else if (tight) setPanel(null); };
  const openMakingOf = () => { const first = focusFrame ?? doc.roots.find((id) => doc.nodes[id]?.type === "frame"); if (first) setMaking({ states: statesOf(log.current, hist), first }); };
  const openPanel = (p: PanelId) => {
    setPanel(p); setPanels(true);
    if (p === "write") requestAnimationFrame(() => document.getElementById("dz-say")?.focus());
  };

  /** Copies the focused frame (or the selected top-level layer) as a PNG at its own size. */
  async function copyPng() {
    const id = focusFrame ?? (selection[0] && doc.nodes[selection[0]]?.parent === null ? selection[0] : null);
    if (!id || !assets) return flash("Select a frame to copy it as a picture.");
    const n = doc.nodes[id];
    const c = document.createElement("canvas");
    c.width = Math.round(n.w); c.height = Math.round(n.h);
    drawLayout(c.getContext("2d")!, flattenFrame(doc, kit, id).layout, assets, { imageUrl: null, palette: [], seed: 1 });
    try {
      const blob = await new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("png"))), "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flash(`Copied ${n.name} as a PNG${reports[id] && !reports[id].pass ? ` (it does not pass all its checks yet: ${reports[id].passed}/${reports[id].checks.length})` : ""}.`);
    } catch { flash("This browser would not copy a picture. Use the Export tab."); }
  }

  /** First look (/look): the focused frame as a picture, with where its headline, logo and button sit, so the estimate knows them. */
  async function sendToLook() {
    const id = focusFrame;
    if (!id || !assets) return flash("Select a frame to see what people see first in it.");
    const f = doc.nodes[id] as FrameNode, at = absRect(doc, id);
    const c = document.createElement("canvas");
    c.width = Math.round(f.w); c.height = Math.round(f.h);
    drawLayout(c.getContext("2d")!, flattenFrame(doc, kit, id).layout, assets, { imageUrl: null, palette: [], seed: 1 });
    const known: Known[] = [];
    for (const role of ["headline", "support", "logo", "button"] as const) {
      const ids = targetIds(doc, id, role), r = unionRect(ids.map((n) => absRect(doc, n)));
      if (!r) continue;
      const lead = doc.nodes[ids[0]];
      known.push({ role, box: { x: (r.x - at.x) / at.w, y: (r.y - at.y) / at.h, w: r.w / at.w, h: r.h / at.h }, ...(lead.type === "text" ? { text: lead.size / at.h } : {}) });
    }
    const shape = targetIds(doc, id, "button").map((n) => doc.nodes[n]).find((n) => n.type === "rect" || n.type === "ellipse");
    await store();
    const d = design.current;
    const shot = (src: string): Shot => ({
      src, w: c.width, h: c.height, name: f.name, known, frame: id, design: d.rev ? d.id : null,
      paints: { ground: paintHex(kit, f.fill ?? "ground"), button: shape?.type === "rect" || shape?.type === "ellipse" ? shape.fill : null, roles: Object.fromEntries(kit.colors.map((x) => [x.role, paintHex(kit, x.role)])) },
    });
    try { sessionStorage.setItem(LOOK_HANDOFF, JSON.stringify(shot(c.toDataURL("image/png")))); }
    catch {
      // A big frame as PNG can be more than the tab's storage holds; a JPEG is a fraction of it.
      try { sessionStorage.setItem(LOOK_HANDOFF, JSON.stringify(shot(c.toDataURL("image/jpeg", 0.9)))); } catch { return flash("This browser would not hand the frame over. Export it as a PNG and upload it on the First look page."); }
    }
    window.location.href = "/look";
  }
  sendToLookRef.current = sendToLook;

  /** Adds a node in the selected frame (or the frame under the view's centre), centred in it. */
  function insert(make: (parent: string | null, at: { x: number; y: number }) => ReturnType<typeof makeNode>) {
    const el = canvasBox.current!;
    const cx = (el.clientWidth / 2 - view.x) / view.zoom, cy = (el.clientHeight / 2 - view.y) / view.zoom;
    const sel = selection[0] ? doc.nodes[selection[0]] : null;
    const parent = sel?.type === "frame" ? sel.id : sel?.parent ?? frameAt(doc, cx, cy);
    const pr = parent ? absRect(doc, parent) : null;
    const node = make(parent, pr ? { x: pr.w / 2, y: pr.h / 2 } : { x: cx, y: cy });
    node.x -= node.w / 2; node.y -= node.h / 2;
    change(addNode(doc, kit, node), undefined, `Add ${node.name}`);
    setSelection([node.id]);
  }
  const center = () => ({ x: (canvasBox.current!.clientWidth / 2 - view.x) / view.zoom, y: (canvasBox.current!.clientHeight / 2 - view.y) / view.zoom });
  const addLogo = () => insert((parent, at) => makeNode(kit, { type: "logo", w: 140 }, at.x, at.y, parent));
  async function addPictures(files: FileList | File[], at?: { x: number; y: number }) {
    let d = doc, name: string | undefined;
    const ids: string[] = [], images: string[] = [];
    // A picture dropped on a device, or added while one is selected, goes onto its screen.
    let screen = at ? deviceAt(d, at.x, at.y) : sel1?.type === "device" ? sel1.id : null;
    for (const file of [...files].slice(0, 12)) {
      const pic = await readPicture(file);
      if (!pic) { flash(`${file.name}: use a PNG, JPEG, WebP or GIF under 25 MB.`); continue; }
      if (screen) {
        d = updateNode(d, kit, screen, { src: pic.src, scroll: 0 } as Partial<DeviceNode>);
        name = `Screenshot on ${d.nodes[screen].name}`;
        ids.push(screen);
        screen = null;
        continue;
      }
      // With Devices open, a picture is a screenshot: it lands in the device it most likely came from.
      if (panel === "devices") {
        const spec = { device: deviceFor(pic.w, pic.h), src: pic.src }, under = at ? frameAt(d, at.x, at.y) : null, root = at ? under && rootFrameOf(d, under) : focusFrame;
        const o = root ? absRect(d, root) : null, c = at ?? center();
        const r = root && o ? addDevice(d, kit, root, spec, at && { x: at.x - o.x, y: at.y - o.y }) : null;
        const loose = r ? null : makeDevice(spec, { x: c.x - 300, y: c.y - 300, w: 600 }, null);
        d = r ? r.doc : addNode(d, kit, loose!);
        ids.push(r ? r.id : loose!.id);
        name = `Add ${deviceName(spec.device)}`;
        continue;
      }
      const parent = at ? frameAt(d, at.x, at.y) : selection[0] && d.nodes[selection[0]]?.type === "frame" ? selection[0] : null;
      const pr = parent ? absRect(d, parent) : null;
      const k = Math.min(1, (pr ? Math.min(pr.w, pr.h) * 0.6 : 800) / Math.max(pic.w, pic.h));
      const w = pic.w * k, h = pic.h * k;
      const base = at ?? (pr ? { x: pr.x + pr.w / 2, y: pr.y + pr.h / 2 } : center());
      const node = makeNode(kit, { type: "image", src: pic.src, w, h, name: file.name.replace(/\.[a-z]+$/i, "").slice(0, 60) || "Image" }, base.x - w / 2 - (pr?.x ?? 0) + ids.length * 24, base.y - h / 2 - (pr?.y ?? 0) + ids.length * 24, parent);
      d = addNode(d, kit, node);
      ids.push(node.id); images.push(node.id);
    }
    if (!ids.length) return;
    change(d, undefined, name);
    setSelection(ids);
    if (ids.length === 1 && images.length === 1) flash("Placed as a picture. Is it a screenshot?", { label: "Put in a device", run: () => intoDevice.current(images[0]) });
  }
  /** Puts a picture on the canvas into a device, the likeliest one for its shape unless one was picked. */
  function toDevice(id: string, pick?: DevicePick) {
    const now = live.current.doc, img = now.nodes[id];
    if (img?.type !== "image") return;
    const pic = imgCache.current.get(img.src), size = pic && "naturalWidth" in pic && pic.naturalWidth ? { w: pic.naturalWidth, h: pic.naturalHeight } : { w: img.w, h: img.h };
    const r = putInDevice(now, kit, id, size, pick);
    change(r.doc, undefined, `Put ${img.name} in a device`);
    setSelection([id]);
  }
  const intoDevice = useRef(toDevice);
  intoDevice.current = toDevice;
  function pickDevice(pick: DevicePick) {
    if (sel1?.type === "image") return toDevice(sel1.id, pick);
    if (sel1?.type === "device") return change(updateNode(doc, kit, sel1.id, { ...refitDevice(sel1, pick), name: sel1.name === deviceName(sel1.device) ? deviceName(pick.device) : sel1.name } as Partial<DeviceNode>));
    if (!focusFrame) return;
    const r = addDevice(doc, kit, focusFrame, { ...pick, src: null });
    change(r.doc, undefined, `Add ${deviceName(pick.device)}`);
    setSelection([r.id]);
  }
  /** A new frame of a format, laid out in the kit so it starts on-brand, next to what is there. */
  function startFormat(format: FormatId) {
    void document.fonts.ready.then(() => {
      const r = planFrame(doc, kit, STARTER_LINE, format, { variant: "stack", seed: 7, at: nextSpot(doc), name: formatById(format)?.name ?? "Frame" });
      if (!r) return flash("That format could not be laid out in this kit.");
      change(r.doc, undefined, `Add ${formatById(format)?.name ?? "frame"}`);
      setSelection([r.id]);
      pendingFocus.current = [r.id];
    });
  }

  function saveFile() {
    const kitOut = storedFromKit(kit, allKits.find((c) => c.kit === kit)?.id);
    saveBlob(new Blob([designFile(doc, kitOut)], { type: "application/json" }), `${slug(doc.name)}.lumeo`);
    flash("Saved as a .lumeo file (design and kit).");
  }
  async function openFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const opened = parseDesign(await file.text());
    if (!opened) { flash("That file is not a Lumeo design."); return; }
    await store(); // the open design stays as it is; the file opens as a new one
    const k = carriedKit({ kit: opened.kit }, choices);
    if (k) { if (!choices.includes(k)) setFileKit(k); setKitId(k.id); }
    beginDesign(opened.doc);
    didFit.current = false;
    pendingFocus.current = opened.doc.roots;
    flash(`Opened ${file.name}.`);
  }

  // ---- every command, by id: the keyboard, the command menu and the menus all run these ----
  const sel1 = selection.length === 1 ? doc.nodes[selection[0]] : null;
  const has = selection.length > 0;
  const enabled = (id: string): boolean => {
    switch (id) {
      case "edit.undo": return canUndo(hist);
      case "edit.redo": return canRedo(hist);
      case "edit.paste": case "edit.pasteHere": return !!clip.current;
      case "edit.copy": case "edit.cut": case "edit.duplicate": case "edit.delete": case "object.front": case "object.forward": case "object.backward": case "object.back":
      case "object.hide": case "object.lock": case "view.selection": case "object.alignLeft": case "object.alignCenter": case "object.alignRight": case "object.alignTop":
      case "object.alignMiddle": case "object.alignBottom": case "object.autoLayout": return has;
      case "edit.rename": return !!sel1;
      case "object.group": return selection.length > 1 || (!!sel1 && sel1.parent !== null);
      case "object.ungroup": return !!sel1 && sel1.type === "frame" && sel1.parent !== null;
      case "lumeo.autofix": return !!report && !report.pass;
      case "lumeo.formats": case "object.copyPng": case "lumeo.look": return !!focusFrame;
      case "lumeo.making": return doc.roots.some((id) => doc.nodes[id]?.type === "frame");
      default: return true;
    }
  };
  const runners: Record<string, () => unknown> = {
    "tool.select": () => setTool("select"), "tool.frame": () => setTool("frame"), "tool.rect": () => { setShape("rect"); setTool("rect"); }, "tool.ellipse": () => { setShape("ellipse"); setTool("ellipse"); },
    "tool.text": () => setTool("text"), "tool.hand": () => setTool("hand"), "insert.image": () => picker.current?.click(), "insert.logo": addLogo,
    "edit.undo": doUndo, "edit.redo": doRedo, "edit.copy": copy, "edit.cut": () => { copy(); remove(); }, "edit.paste": () => paste(), "edit.duplicate": duplicate, "edit.delete": remove,
    "edit.selectAll": () => { const p = selection[0] ? doc.nodes[selection[0]]?.parent ?? null : null; setSelection(p ? [...(doc.nodes[p] as FrameNode).children] : [...doc.roots]); },
    "edit.rename": () => { if (sel1) { setRenaming(sel1.id); openPanel("layers"); } },
    "edit.escape": () => { setTool("select"); setSelection((s) => { const p = s[0] ? doc.nodes[s[0]]?.parent : null; return p ? [p] : []; }); },
    "edit.enter": () => { if (sel1?.type === "text") startEdit(sel1.id); else if (sel1?.type === "frame" && sel1.children.length) setSelection([...sel1.children]); },
    "edit.nudgeLeft": () => nudge(-1, 0), "edit.nudgeRight": () => nudge(1, 0), "edit.nudgeUp": () => nudge(0, -1), "edit.nudgeDown": () => nudge(0, 1),
    "edit.nudgeLeft10": () => nudge(-10, 0), "edit.nudgeRight10": () => nudge(10, 0), "edit.nudgeUp10": () => nudge(0, -10), "edit.nudgeDown10": () => nudge(0, 10),
    "object.group": group, "object.ungroup": unGroup, "object.autoLayout": toggleAuto,
    "object.front": () => change(reorder(doc, kit, selection, "front")), "object.forward": () => change(reorder(doc, kit, selection, "forward")),
    "object.backward": () => change(reorder(doc, kit, selection, "backward")), "object.back": () => change(reorder(doc, kit, selection, "back")),
    "object.hide": () => toggleFlag("hidden"), "object.lock": () => toggleFlag("locked"),
    "object.alignLeft": () => align("left"), "object.alignCenter": () => align("center"), "object.alignRight": () => align("right"),
    "object.alignTop": () => align("top"), "object.alignMiddle": () => align("middle"), "object.alignBottom": () => align("bottom"),
    "object.copyPng": () => void copyPng(),
    "view.zoomIn": () => zoomBy(1.5), "view.zoomOut": () => zoomBy(1 / 1.5), "view.zoom100": zoomTo100, "view.fit": () => fit(), "view.selection": () => fit(selection),
    "view.rulers": () => setRulers((r) => !r), "view.safe": () => setShowSafe((s) => !s), "view.panels": () => setPanels((s) => !s),
    "view.palette": () => { setMenu(null); setPalette(true); }, "view.shortcuts": () => { setMenu(null); setSheet(true); },
    "lumeo.autofix": autoFix, "lumeo.formats": () => everySize(), "lumeo.write": () => openPanel("write"), "lumeo.templates": () => openPanel("templates"), "lumeo.devices": () => openPanel("devices"), "lumeo.cards": () => openPanel("cards"), "lumeo.languages": () => openPanel("languages"), "lumeo.checks": () => openSide("checks"), "lumeo.voice": () => voice.current?.press(), "lumeo.rebrand": () => { void store().then(() => { window.location.href = "/rebrand"; }); }, "lumeo.making": openMakingOf, "lumeo.export": () => openSide("export"), "lumeo.look": () => void sendToLook(),
    "file.open": () => opener.current?.click(), "file.save": saveFile,
  };
  const run = (id: string) => { if (enabled(id)) runners[id]?.(); };
  const keysOf = (id: string) => { const c = commandById(id); return c?.keys ? shownKeys(c, mac) : undefined; };
  const item = (id: string, label?: string): Exclude<MenuItem, "sep"> => ({ label: label ?? commandById(id)?.label ?? id, keys: keysOf(id), run: () => run(id), disabled: !enabled(id) });

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (palette || sheet || menu || making) return;
      const t = e.target as HTMLElement;
      if (t?.closest?.("input,textarea,select,[contenteditable],[role=dialog],[role=menu]")) return;
      const id = commandForCombo(comboOf(e));
      if (!id) return;
      // The browser keeps its own copy and paste of pictures when there is nothing of ours to paste.
      if (id === "edit.paste" && !clip.current) return;
      if (id === "edit.copy" && !selection.length) return;
      e.preventDefault();
      run(id);
    };
    window.addEventListener("keydown", onKey);
    const onUp = (e: KeyboardEvent) => { if (e.key.startsWith("Arrow")) sealH(); };
    window.addEventListener("keyup", onUp);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onUp); };
  });

  // Paste pictures from the clipboard.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea")) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) { e.preventDefault(); addPictures(files); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  // ---- text editing overlay ----
  const editNode = editing ? (doc.nodes[editing] as TextNode | undefined) : undefined;
  const editBox = editNode ? absRect(doc, editNode.id) : null;
  function startEdit(id: string | null) {
    if (id && (doc.nodes[id] as TextNode)?.source) { flash("This figure is read from the chain and cannot be retyped."); return; }
    setEditing(id);
    if (!id) sealH();
  }

  const kitOwn = allKits.find((c) => c.kit === kit);
  /** Import a library, kit or design file into the kit library (shared with /studio) and switch to the first new kit. */
  async function importKits(file: File) {
    const { raw, added, said } = await addKits(file);
    flash(said);
    if (raw) { const next = kitChoices(raw); setChoices(next); pickKit(added!, next.find((c) => c.id === added)?.kit); }
  }

  // ---- menus ----
  function openCanvasMenu(at: { x: number; y: number; world: { x: number; y: number } }, ids = selection) {
    const any = ids.length > 0;
    const items: MenuItem[] = any ? [
      ...(sel1?.type === "image" ? [{ label: "Put in a device", run: () => toDevice(sel1.id) }, "sep"] as MenuItem[] : []),
      item("edit.copy"), item("edit.cut"), { label: "Paste here", keys: keysOf("edit.paste"), run: () => paste(at.world), disabled: !clip.current }, item("edit.duplicate"), item("edit.delete"), "sep",
      item("object.front"), item("object.forward"), item("object.backward"), item("object.back"), "sep",
      item("object.group"), item("object.ungroup"), item("object.autoLayout", sel1?.type === "frame" && sel1.layout ? "Remove auto layout" : "Add auto layout"), "sep",
      item("object.hide", ids.every((id) => doc.nodes[id]?.hidden) ? "Show" : "Hide"), item("object.lock", ids.every((id) => doc.nodes[id]?.locked) ? "Unlock" : "Lock"), item("edit.rename"), "sep",
      item("view.selection"), item("object.copyPng", "Copy frame as PNG"), item("lumeo.look", "First look: what people see first"),
      ...(report && !report.pass ? (["sep", item("lumeo.autofix", `Auto-fix ${doc.nodes[focusFrame!]?.name ?? "frame"} (${report.passed}/${report.checks.length})`)] as MenuItem[]) : []),
    ] : [
      { label: "Paste here", keys: keysOf("edit.paste"), run: () => paste(at.world), disabled: !clip.current }, item("edit.selectAll"), "sep",
      item("view.fit"), item("view.zoom100"), "sep",
      { ...item("view.rulers", "Rulers"), checked: rulers }, { ...item("view.safe", "Safe area and clear space"), checked: showSafe }, "sep",
      item("view.palette"), item("view.shortcuts"),
    ];
    setMenu({ x: at.x, y: at.y, items, label: "Canvas actions" });
  }
  const openAt = (e: { currentTarget: Element }, items: MenuItem[], label: string, align: "start" | "end" = "start") => {
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({ x: align === "end" ? r.right : r.left, y: r.bottom + 6, items, label, align });
  };
  const mainMenu: MenuItem[] = [
    { label: "All designs", run: () => { void store().then(() => { window.location.href = "/dashboard"; }); } },
    { label: "New design", run: () => { void store().then(() => { beginDesign(emptyDoc()); setSaved("new"); }); } }, "sep",
    { label: "Edit kits in Studio", run: () => { window.location.href = "/studio"; } },
    { label: "Rebrand all designs", run: () => { void store().then(() => { window.location.href = "/rebrand"; }); } }, "sep",
    item("file.open"), item("file.save"), "sep",
    item("view.palette"), item("view.shortcuts"), "sep",
    { ...item("view.panels", "Panels"), checked: panels },
  ];
  const zoomMenu: MenuItem[] = [
    item("view.zoomIn"), item("view.zoomOut"), item("view.zoom100"), item("view.fit"), item("view.selection"), "sep",
    { ...item("view.rulers", "Rulers"), checked: rulers }, { ...item("view.safe", "Safe area and clear space"), checked: showSafe }, { ...item("view.panels", "Panels"), checked: panels },
  ];

  // ---- panels (kept out of the per-frame work of panning and zooming) ----
  const names = useMemo(() => Object.fromEntries(doc.roots.map((id) => [id, doc.nodes[id]?.name ?? "Frame"])), [doc]);
  const menuRef = useRef(openCanvasMenu);
  menuRef.current = openCanvasMenu;
  const onLayerMenu = useCallback((e: { clientX: number; clientY: number }, id: string) => menuRef.current({ x: e.clientX, y: e.clientY, world: { x: 0, y: 0 } }, [id]), []);
  const layers = useMemo(() => <LayersPanel doc={doc} kit={kit} selection={selection} reports={reports} renaming={renaming} onRenaming={setRenaming} onSelect={setSelection} onChange={change} onMenu={onLayerMenu} />, [doc, kit, selection, reports, renaming, change, onLayerMenu]);
  const addLogoRef = useRef(addLogo);
  addLogoRef.current = addLogo;
  const pickDeviceRef = useRef(pickDevice);
  pickDeviceRef.current = pickDevice;
  const devicesPanel = useMemo(() => <DevicesPanel kit={kit} tries={tries} frame={!!focusFrame} selected={sel1} onPick={(p) => pickDeviceRef.current(p)} onScreenshot={() => picker.current?.click()} />, [kit, focusFrame, sel1, tries]);
  const leftPanel = useMemo(() => lastPanel && (
    <RailPanels panel={lastPanel} onClose={() => setPanel(null)} doc={doc} kit={kit} frameId={focusFrame} onChange={change} onSelect={setSelection} onFocus={(ids) => { pendingFocus.current = ids; }} onSeal={sealH} onVideo={(first) => { setVideo({ first }); if (mobile) setPanel(null); }}
      weekHandoff={weekHandoff} onWeekHandoffUsed={() => setWeekHandoff(null)} kitPanel={<KitPanel kit={kit} onLogo={() => addLogoRef.current()} />} devicesPanel={devicesPanel} layers={layers} tries={tries} />
  ), [doc, kit, focusFrame, lastPanel, weekHandoff, devicesPanel, layers, change, sealH, tries, mobile]);
  const makingRef = useRef(openMakingOf);
  makingRef.current = openMakingOf;
  const rightPanel = useMemo(() => (
    <>
      <div className="flex items-start">
        <div className="grid min-w-0 flex-1"><ChecksMark report={focusFrame ? videoReports[focusFrame] ?? null : null} reports={videoReports} onOpen={() => setTab("checks")} /></div>
        {mobile && <button type="button" aria-label="Close panel" onClick={() => setPanel(null)} className="mt-3 mr-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground"><LuX aria-hidden="true" className="size-[18px]" /></button>}
      </div>
      <div className="sticky top-0 z-10 bg-card px-3 pt-1 pb-2.5"><Seg label="Right panel" value={tab} onChange={setTab} options={[["design", "Design"], ["checks", "Checks"], ["export", "Export"]] as const} /></div>
      {tab === "design" && <DesignPanel doc={doc} kit={kit} selection={selection} onChange={change} onDevice={() => intoDevice.current(selection[0])} onScreenshot={() => picker.current?.click()} />}
      {tab === "checks" && <ChecksPanel report={focusFrame ? videoReports[focusFrame] ?? null : null} frameName={focusFrame ? doc.nodes[focusFrame]?.name ?? null : null} reports={videoReports} names={names} onFix={autoFix} onShow={(ids) => ids.length && setSelection(ids)} />}
      {tab === "export" && <ExportPanel doc={doc} kit={kit} frameId={focusFrame} report={report} reports={reports} onFix={autoFix} onEverySize={everySize} onUpdateSizes={updateSizes} onVideo={() => { setVideo({ first: focusFrame }); if (mobile) setPanel(null); }} onFirstLook={() => void sendToLookRef.current()} onMaking={() => makingRef.current()} />}
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [doc, kit, selection, reports, videoReports, report, focusFrame, tab, names, mobile]);

  const goRef = useRef<(id: string) => void>(() => {});
  goRef.current = (id) => { setSelection([id]); fit([id]); };
  const goToFrame = useCallback((id: string) => goRef.current(id), []);
  const strip = useMemo(() => doc.roots.length > 0 && (
    <Frames key={tries} doc={doc} kit={kit} reports={reports} current={focusFrame} onPick={goToFrame}
      onAdd={(e) => openAt(e, FORMATS.filter((f) => f.text).map((f) => ({ label: `${f.name} · ${f.width} × ${f.height}`, run: () => startFormat(f.id) })), "Add a frame")} />
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [doc, kit, reports, focusFrame, goToFrame, tries]);

  // On a phone an open panel takes half the screen, so the frame moves into the half that is left.
  const sheetOpen = mobile && (panel !== null || !!video);
  const goFit = useRef(() => {});
  goFit.current = () => fit(focusFrame ? [focusFrame] : undefined);
  useEffect(() => { if (mobile && didFit.current) requestAnimationFrame(() => goFit.current()); }, [sheetOpen, mobile]);
  const failing = report && !report.pass ? report : null;
  const exportButton = (
    <button type="button" onClick={() => openSide(failing ? "checks" : "export")} title={failing ? "Downloads open when every check passes" : undefined}
      className={cn("flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold transition-colors max-md:h-11", failing ? "bg-rose-400/[0.14] text-rose-200 hover:bg-rose-400/[0.22]" : "bg-primary text-primary-foreground hover:bg-white")}>
      {failing ? <><LuLock aria-hidden="true" className="size-4" />{failing.passed}/{failing.checks.length} checks</> : "Export"}
    </button>
  );

  // ---- the frame the rulers count from, and the selection band ----
  const rulerOrigin = useMemo(() => { const r = focusFrame && doc.nodes[focusFrame] ? absRect(doc, focusFrame) : null; return r ? { x: r.x, y: r.y } : { x: 0, y: 0 }; }, [doc, focusFrame]);
  const band = useMemo(() => unionRect(selection.filter((id) => doc.nodes[id]).map((id) => absRect(doc, id))), [doc, selection]);

  const tools: { tool: Tool; id: string; label: string; icon: typeof LuSquare }[] = [
    { tool: "select", id: "tool.select", label: "Move", icon: LuMousePointer2 },
    { tool: "frame", id: "tool.frame", label: "Frame", icon: LuFrame },
    { tool: shape, id: `tool.${shape}`, label: shape === "rect" ? "Rectangle" : "Ellipse", icon: shape === "rect" ? LuSquare : LuCircle },
    { tool: "text", id: "tool.text", label: "Text", icon: LuType },
  ];
  const tip = "top";
  const saveLabel = clash ? "Not saved" : saved === "saving" ? "Saving…" : saved === "saved" ? "Saved" : saved === "new" ? "No changes yet" : "Not saved";
  const empty = ready && !doc.roots.length && !incoming;

  const dock = (
    <div role="toolbar" aria-label="Tools" className={cn("dz-rise absolute z-20 flex items-center gap-0.5 rounded-xl border border-white/10 bg-[#1e1d1b]/95 p-1 shadow-[0_12px_40px_rgba(0,0,0,0.5)] backdrop-blur", sheetOpen ? "top-2 right-2" : "bottom-4 left-1/2 -translate-x-1/2")}>
      {/* Under an open panel on a phone only undo and redo stay, so the frame keeps the room. */}
      {!sheetOpen && <>
      {tools.filter((t) => !mobile || t.tool !== "frame").map((t) => (
        <div key={t.id} className="relative flex items-center">
          <IconBtn label={t.label} keys={keysOf(t.id)} side={tip} active={tool === t.tool} onClick={() => setTool(t.tool)} className={mobile ? "size-11" : "size-9"}><t.icon className="size-[17px]" /></IconBtn>
          {(t.tool === "rect" || t.tool === "ellipse") && !mobile && (
            <button type="button" aria-label="Shapes" onClick={(e) => openAt(e, [{ ...item("tool.rect"), checked: shape === "rect" }, { ...item("tool.ellipse"), checked: shape === "ellipse" }], "Shapes")}
              className="grid h-9 w-3.5 place-items-center rounded text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"><LuChevronDown className="size-3" /></button>
          )}
        </div>
      ))}
      <IconBtn label="Place image" keys={keysOf("insert.image")} side={tip} onClick={() => picker.current?.click()} className={mobile ? "size-11" : "size-9"}><LuImagePlus className="size-[17px]" /></IconBtn>
      {!mobile && <IconBtn label="Place kit logo" keys={keysOf("insert.logo")} side={tip} onClick={addLogo} className="size-9"><LuShapes className="size-[17px]" /></IconBtn>}
      {!mobile && <IconBtn label="Hand" keys={keysOf("tool.hand")} side={tip} active={tool === "hand"} onClick={() => setTool("hand")} className="size-9"><LuHand className="size-[17px]" /></IconBtn>}
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/10" />
      </>}
      <IconBtn label={undoName(hist) ? `Undo ${undoName(hist)}` : "Nothing to undo"} keys={keysOf("edit.undo")} side={tip} disabled={!canUndo(hist)} onClick={doUndo} className={mobile ? "size-11" : "size-9"}><LuUndo2 className="size-[17px]" /></IconBtn>
      <IconBtn label={redoName(hist) ? `Redo ${redoName(hist)}` : "Nothing to redo"} keys={keysOf("edit.redo")} side={tip} disabled={!canRedo(hist)} onClick={doRedo} className={mobile ? "size-11" : "size-9"}><LuRedo2 className="size-[17px]" /></IconBtn>
    </div>
  );

  const canvas = (
    <main ref={canvasBox} className="relative min-w-0 flex-1" aria-label="Canvas"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        const r = canvasBox.current!.getBoundingClientRect();
        addPictures(e.dataTransfer.files, { x: (e.clientX - r.left - view.x) / view.zoom, y: (e.clientY - r.top - view.y) / view.zoom });
      }}>
      {ready && (
        <CanvasView doc={doc} kit={kit} assets={assets} reports={reports} selection={selection} editing={editing} tool={tool} view={view} showSafe={showSafe}
          onView={setViewNow} onSelect={setSelection} onChange={change} onSeal={sealH} onTool={setTool} onEditText={startEdit} onMenu={(at) => openCanvasMenu(at)} />
      )}
      {rulers && !mobile && canvasSize.w > 0 && <Rulers view={view} w={canvasSize.w} h={canvasSize.h} origin={rulerOrigin} band={band} />}
      {empty && <EmptyState kit={kit} onFormat={startFormat} onWrite={() => openPanel("write")} onTemplates={() => openPanel("templates")} onOpen={() => opener.current?.click()} mobile={mobile} />}
      {editNode && editBox && (
        <textarea autoFocus value={editNode.text} spellCheck={false} dir={isRtl(editNode.text) ? "rtl" : "auto"} aria-label="Edit text"
          onChange={(e) => change(updateNode(doc, kit, editNode.id, { text: e.target.value } as Partial<TextNode>), `type-${editNode.id}`)}
          onBlur={() => startEdit(null)}
          onKeyDown={(e) => { if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) (e.target as HTMLTextAreaElement).blur(); e.stopPropagation(); }}
          onFocus={(e) => e.currentTarget.select()}
          className="absolute z-10 resize-none overflow-hidden border-0 bg-transparent p-0 outline-1 outline-orange-400 outline-dashed"
          style={{
            left: editBox.x * view.zoom + view.x, top: editBox.y * view.zoom + view.y, width: Math.max(editNode.autoWidth ? editBox.w + editNode.size : editBox.w, 20) * view.zoom, height: (editBox.h + editNode.size * 0.4) * view.zoom,
            fontFamily: withScriptFallback(`var(${FONT_VAR[fontOf(kit, editNode.font)]})`, editNode.text), fontSize: editNode.size * view.zoom, fontWeight: editNode.weight, lineHeight: editNode.lineHeight,
            letterSpacing: `${trackingFor(editNode.text, editNode.letterSpacing)}em`, color: paintHex(kit, editNode.color), textAlign: editNode.align === "middle" ? "center" : isRtl(editNode.text) ? "right" : "left", whiteSpace: editNode.autoWidth ? "pre" : "pre-wrap",
            paddingTop: (editNode.size * (ASCENT - 0.8 * editNode.lineHeight + (editNode.lineHeight - 1) / 2)) * view.zoom, caretColor: "#FF8A4C",
          }} />
      )}
      {ready && !empty && !sheetOpen && (
        <VoiceBar handle={voice} doc={doc} kit={kit} focus={focusFrame} selection={selection} mobile={mobile}
          onChange={(d, name) => change(d, undefined, name)}
          onSelect={(ids) => { setSelection(ids); if (ids[0] && !doc.nodes[ids[0]]) pendingFocus.current = focusFrame ? [focusFrame, ids[0]] : [ids[0]]; }}
          onUndo={() => { const nm = undoName(hist); if (nm) setHist(undo); return nm; }}
          onRedo={() => { const nm = redoName(hist); if (nm) setHist(redo); return nm; }} />
      )}
      {mobile && report && (
        <button type="button" onClick={() => openSide("checks")} className={cn("absolute top-2 left-2 z-20 flex h-11 items-center gap-2 rounded-lg border px-3 text-[13px]", report.pass ? "border-emerald-400/25 bg-emerald-500/10" : "border-rose-400/30 bg-rose-500/10")}>
          <b className={cn("font-mono", report.pass ? "text-emerald-400" : "text-rose-300")}>{report.passed}/{report.checks.length}</b>{report.pass ? `All ${report.checks.length === 7 ? "seven" : "six"} checks pass` : "Tap to fix"}
        </button>
      )}
      {!empty && dock}
      {(clash || saved === "off") && (
        <div role="alert" className="absolute inset-x-3 top-8 z-30 mx-auto flex w-fit max-w-[min(560px,calc(100%-24px))] flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-[#2b2724] px-4 py-3 text-[13px] shadow-lg">
          <p className="min-w-0 flex-1 basis-56">{clash === "changed" ? "This design was changed in another tab. Nothing here has been saved over it." : clash === "gone" ? "This design was deleted in another tab. What you see is still here." : "Not saved: this browser's storage is full or blocked. Save a file so you keep this design."}</p>
          {clash === "changed" && <button type="button" onClick={() => window.location.reload()} className="min-h-9 font-medium text-orange-300 hover:text-orange-200">Open that version</button>}
          {clash ? <button type="button" onClick={() => beginDesign(clash === "changed" ? { ...doc, name: `${doc.name.slice(0, 74)} copy` } : doc)} className="min-h-9 font-medium text-orange-300 hover:text-orange-200">{clash === "changed" ? "Keep mine as a copy" : "Keep it"}</button>
            : <button type="button" onClick={saveFile} className="min-h-9 font-medium text-orange-300 hover:text-orange-200">Save a .lumeo file</button>}
        </div>
      )}
      {notice && (
        <div key={notice.text} role="status" className="dz-rise absolute left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-white/10 bg-[#262422] px-3.5 py-2 text-[12.5px] text-foreground shadow-lg"
          style={{ bottom: sheetOpen ? 12 : 76 }}>
          <span>{notice.text}</span>
          {notice.action && <button type="button" onClick={() => { notice.action!.run(); setNotice(null); }} className="font-medium text-orange-300 hover:text-orange-200">{notice.action.label}</button>}
        </div>
      )}
    </main>
  );

  const files = (
    <>
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { if (e.target.files) addPictures(e.target.files); e.target.value = ""; }} />
      <input ref={opener} type="file" accept=".lumeo,application/json" hidden onChange={openFile} />
    </>
  );

  const overlays = (
    <>
      {menu && <Menu {...menu} onClose={() => setMenu(null)} />}
      {palette && (
        <CommandPalette mac={mac} onClose={() => setPalette(false)} onRun={(id) => run(id)}
          actions={COMMANDS.map((c) => ({ ...c, enabled: enabled(c.id) }))}
          layers={Object.values(doc.nodes).map((n) => ({ id: n.id, name: n.name, where: n.parent ? doc.nodes[rootFrameOf(doc, n.id) ?? ""]?.name ?? TYPE_NAME[n.type] : TYPE_NAME[n.type] }))}
          onPick={(id) => { setSelection([id]); pendingFocus.current = [id]; requestAnimationFrame(() => fit([id])); }} />
      )}
      {sheet && <ShortcutSheet mac={mac} onClose={() => setSheet(false)} />}
      {making && <MakingOf {...making} kit={kit} reports={reports} kept={stepsKept.current.ok} onClose={() => setMaking(null)} />}
    </>
  );

  if (mobile) {
    return (
      <HistoryGroup.Provider value={historyGroup}>
        <div className="flex h-dvh flex-col overflow-clip bg-background text-foreground">
          <header className="flex h-14 shrink-0 items-center gap-1 border-b border-white/[0.07] bg-card px-1.5">
            <button type="button" aria-label="Menu" onClick={(e) => openAt(e, mainMenu, "Lumeo menu")} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/[0.06]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/lumeo-icon.svg" alt="" className="size-5" />
            </button>
            <input value={doc.name} onChange={(e) => change({ ...doc, name: e.target.value.slice(0, 80) }, "rename")} onBlur={sealH} aria-label="Design name"
              className="h-11 min-w-0 flex-1 rounded-lg bg-transparent px-1.5 text-base font-medium outline-none focus:bg-white/[0.06]" />
            <KitSwitcher align="end" className="h-11 w-24 shrink-0" activeId={kitOwn?.id ?? null} onPick={pickKit} onImport={(f) => void importKits(f)} onExport={downloadKits}
              items={allKits.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : c.id.startsWith("starter_") ? "Ready-made" : "From the open file" }))} />
            {doc.roots.length > 0 && (
              <button type="button" aria-label={video ? "Close the video timeline" : "Video"} aria-pressed={!!video} onClick={() => { setVideo((v) => (v ? null : { first: focusFrame })); setPanel(null); }}
                className={cn("grid size-11 shrink-0 place-items-center rounded-lg", video ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:bg-white/[0.06]")}>
                <LuClapperboard aria-hidden="true" className="size-[18px]" />
              </button>
            )}
            {exportButton}
          </header>
          <div className="relative flex min-h-0 flex-1">{canvas}</div>
          {video && !panel && <Timeline mobile doc={doc} kit={kit} reports={videoReports} first={video.first} onChange={change} onSeal={sealH} onPick={goToFrame} onSelect={setSelection} onClose={() => setVideo(null)} onGif={() => openSide("export")} />}
          <section aria-label="Panel" hidden={!panel} className="z-30 h-[min(50dvh,430px)] shrink-0 border-t border-white/[0.07] bg-card">
            <div hidden={panel === "props"} className="flex h-full flex-col">{leftPanel}</div>
            {panel === "props" && <div className="h-full overflow-y-auto">{rightPanel}</div>}
          </section>
          {!panel && !video && strip}
          <Rail panel={panel} onPanel={setPanel} mobile />
          {files}
          {overlays}
        </div>
      </HistoryGroup.Provider>
    );
  }

  const leftOpen = panels && !!panel && panel !== "props";
  return (
    <HistoryGroup.Provider value={historyGroup}>
      <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        {/* top bar */}
        <header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-white/[0.07] bg-card px-2.5">
          <button type="button" aria-label="Lumeo menu" aria-haspopup="menu" onClick={(e) => openAt(e, mainMenu, "Lumeo menu")} className="flex h-8 items-center gap-1 rounded-md px-1.5 hover:bg-white/[0.06]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/lumeo-icon.svg" alt="" className="size-[18px]" />
            <LuChevronDown aria-hidden="true" className="size-3 text-muted-foreground" />
          </button>
          <IconBtn label={panels ? "Hide panels" : "Show panels"} keys={keysOf("view.panels")} onClick={() => setPanels((s) => !s)} className="size-8"><LuPanelLeft className="size-4" /></IconBtn>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px]">
            <Link href="/dashboard" className="flex h-7 shrink-0 items-center rounded-md px-1.5 text-muted-foreground hover:bg-white/[0.05] hover:text-foreground">Designs</Link>
            <span aria-hidden="true" className="text-muted-foreground">/</span>
            <input value={doc.name} onChange={(e) => change({ ...doc, name: e.target.value.slice(0, 80) }, "rename")} onBlur={sealH} aria-label="Design name"
              className="h-7 w-32 min-w-0 rounded-md bg-transparent px-1.5 font-medium outline-none hover:bg-white/[0.05] focus:bg-white/[0.07] xl:w-48" />
          </nav>
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite" title={saved === "saved" ? "Saved in this browser" : saved === "off" ? "This browser's storage is full or blocked. Save a .lumeo file from the menu." : undefined}>
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", clash ? "bg-rose-400" : saved === "saved" ? "bg-emerald-400" : saved === "saving" ? "animate-pulse bg-amber-300" : saved === "new" ? "bg-white/30" : "bg-rose-400")} />{saveLabel}
          </span>
          <div className="flex-1" />
          <KitSwitcher align="end" className="h-9 w-36 shrink-0 xl:w-44" activeId={kitOwn?.id ?? null} onPick={pickKit} onImport={(f) => void importKits(f)} onExport={downloadKits}
            items={allKits.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : c.id.startsWith("starter_") ? "Ready-made" : "From the open file" }))} />
          <button type="button" aria-haspopup="menu" aria-label={`Zoom ${Math.round(view.zoom * 100)}%`} onClick={(e) => openAt(e, zoomMenu, "Zoom", "end")}
            className="flex h-9 w-[72px] shrink-0 items-center justify-between rounded-lg px-2.5 text-[13px] tabular-nums hover:bg-white/[0.07]">
            {Math.round(view.zoom * 100)}%<LuChevronDown aria-hidden="true" className="size-3 text-muted-foreground" />
          </button>
          <button type="button" onClick={() => setPalette(true)} aria-label="Command menu" className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-white/[0.07] hover:text-foreground lg:flex">
            <LuSearch aria-hidden="true" className="size-3.5" /><span className="font-mono text-[11px]">{mac ? "⌘K" : "Ctrl K"}</span>
          </button>
          {doc.roots.length > 0 && (
            <button type="button" aria-pressed={!!video} onClick={() => setVideo((v) => (v ? null : { first: focusFrame }))}
              className={cn("flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] transition-colors", video ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground")}>
              <LuClapperboard aria-hidden="true" className="size-4" />Video
            </button>
          )}
          {exportButton}
          {files}
        </header>

        <div className="flex min-h-0 flex-1">
          <Rail panel={leftOpen ? panel : null} onPanel={(p) => { setPanel(p); if (p) setPanels(true); }} mobile={false} />
          <aside aria-label="Panel" hidden={!leftOpen} className={cn("flex shrink-0 flex-col border-r border-white/[0.07] bg-card", narrow ? "w-[256px]" : "w-72")}>{leftPanel}</aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1">{canvas}</div>
            {!video && strip}
          </div>
          {panels && !(tight && leftOpen) && (
            <aside aria-label="Properties" className={cn("flex shrink-0 flex-col border-l border-white/[0.07] bg-card", narrow ? "w-[264px]" : "w-[296px]")}>
              <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">{rightPanel}</div>
            </aside>
          )}
        </div>
        {video && <Timeline doc={doc} kit={kit} reports={videoReports} first={video.first} onChange={change} onSeal={sealH} onPick={goToFrame} onSelect={setSelection} onClose={() => setVideo(null)} onGif={() => openSide("export")} />}
        {overlays}
      </div>
    </HistoryGroup.Provider>
  );
}

/** The empty canvas: pick a size (it starts laid out in the kit), a template, or a file. */
function EmptyState({ kit, onFormat, onWrite, onTemplates, onOpen, mobile }: { kit: Kit; onFormat: (f: FormatId) => void; onWrite: () => void; onTemplates: () => void; onOpen: () => void; mobile: boolean }) {
  const shape = (f: FormatId) => { const fm = formatById(f)!; const k = Math.min(84 / fm.width, 52 / fm.height); return { width: fm.width * k, height: fm.height * k }; };
  const Tile = ({ f }: { f: FormatId }): ReactNode => {
    const fm = formatById(f)!;
    return (
      <button type="button" onClick={() => onFormat(f)} className="group grid justify-items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] px-2 pt-3.5 pb-3 transition-colors hover:border-orange-400/70 hover:bg-white/[0.04] focus-visible:border-orange-400">
        <span className="grid h-[56px] place-items-center"><span className="rounded-[3px] border border-white/15 transition-colors group-hover:border-orange-400/60" style={{ ...shape(f), background: `linear-gradient(135deg, ${kit.colors.find((c) => c.role === "ground")?.value ?? "#111"}, ${kit.colors.find((c) => c.role === "accent")?.value ?? "#f60"}40)` }} /></span>
        <span className="text-[12.5px] font-medium">{fm.name}</span>
        <span className="font-mono text-[11px] text-muted-foreground">{fm.width} × {fm.height}</span>
      </button>
    );
  };
  return (
    <div className="dz-fade absolute inset-0 z-10 grid place-items-center overflow-y-auto p-4">
      <div className="w-full max-w-[660px] text-center">
        <p className="font-mono text-[11px] tracking-[0.06em] text-orange-300 uppercase">{kit.name}</p>
        <h2 className="mt-2 font-heading text-[22px] font-semibold tracking-tight">Start a design in your kit</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">Pick a size. It starts laid out in the kit, and every frame is checked as you work.</p>
        <div className={"mt-6 grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-2.5"}>{X_FORMATS.map((f) => <Tile key={f} f={f} />)}</div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onTemplates} className="h-8 rounded-lg px-3 text-[12.5px] ring-1 ring-white/10 hover:bg-white/[0.05]">Start from a template</button>
          <button type="button" onClick={onWrite} className="h-8 rounded-lg px-3 text-[12.5px] ring-1 ring-white/10 hover:bg-white/[0.05]">Write one line, lay it out</button>
          <button type="button" onClick={onOpen} className="h-8 rounded-lg px-3 text-[12.5px] ring-1 ring-white/10 hover:bg-white/[0.05]">Open a .lumeo file</button>
        </div>
        {!mobile && <p className="mt-4 font-mono text-[11px] text-muted-foreground">or drop an image anywhere · press <Kbd>?</Kbd> for shortcuts</p>}
      </div>
    </div>
  );
}
