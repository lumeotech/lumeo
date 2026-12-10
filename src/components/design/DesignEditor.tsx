"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  LuCircle, LuFolderOpen, LuFrame, LuHand, LuImagePlus, LuMinus, LuMousePointer2, LuPlus, LuRedo2, LuSave, LuScan, LuShapes, LuSquare, LuType, LuUndo2,
} from "react-icons/lu";
import { decodeRemake } from "@/lib/audit";
import { layoutToFrame, nextSpot, planFrame } from "@/lib/design/adapt";
import { cleanTemplate, exampleSentence, fillPhotoSlot, templateToFrame } from "@/lib/my-templates";
import { loadTemplates, TEMPLATE_HANDOFF } from "../account/local";
import { autoFixFrame, checkAll, checkFrame } from "@/lib/design/checks";
import { designFile, parseDesign, validImageSrc } from "@/lib/design/file";
import { canRedo, canUndo, commit, redo, seal, startHistory, undo, type History } from "@/lib/design/history";
import { activeKitId, kitChoices, kitFromStored, STUDIO_STORE_KEY, type KitChoice } from "@/lib/design/kits";
import { absRect, ASCENT, emptyDoc, fontOf, paintHex, rootFrameOf, unionRect, type Doc, type FrameNode, type TextNode } from "@/lib/design/model";
import {
  addNode, DEFAULT_AUTO, deleteNodes, duplicateNodes, frameAt, groupNodes, makeNode, moveNodes, pasteNodes, reorder, setAutoLayout, ungroup, updateNode,
} from "@/lib/design/ops";
import { loadSaved, save } from "@/lib/design/storage";
import { SAMPLE_KIT, type Kit } from "@/lib/kit";
import { importIntoStore, libraryFile, parseKitImport, storedKits } from "@/lib/kit-library";
import { cleanKit } from "@/lib/studio-store";
import { cn } from "@/lib/utils";
import { saveBlob, slug } from "../export";
import { KitSwitcher } from "../KitSwitcher";
import { FONT_VAR, type Assets } from "../render";
import { loadScriptFonts } from "../script-fonts";
import { isRtl, trackingFor, withScriptFallback } from "@/lib/scripts";
import { ExportPanel, LumeoPanel } from "./Actions";
import { HUB_DRAFT_HANDOFF, shipLayout, type HubDraftHandoff } from "../hub/ShipVisual";
import { takeWeekHandoff } from "./WeekPlanner";
import { CARD_HANDOFF, type CardHandoff } from "../cards/CardStudio";
import type { WeekHandoff } from "@/lib/design/calendar";
import CanvasView, { type Tool, type View } from "./CanvasView";
import { ChecksCard, DesignPanel, IconBtn, LayersPanel } from "./Panels";

/**
 * Lumeo Design (/design): a canvas editor in the spirit of Figma (frames, layers, auto layout, smart guides,
 * undo/redo), locked to one brand kit: colors are kit roles and type is the kit's, every frame runs the six brand
 * checks live with Auto-fix, figures can come from the chain with a proof QR, the AI art director lays frames out, and
 * one frame becomes every X format and a video. Everything stays in this browser (IndexedDB autosave, .lumeo files).
 */

const TOOLS: { tool: Tool; label: string; key: string; icon: typeof LuSquare }[] = [
  { tool: "select", label: "Move", key: "V", icon: LuMousePointer2 },
  { tool: "hand", label: "Hand", key: "H", icon: LuHand },
  { tool: "frame", label: "Frame", key: "F", icon: LuFrame },
  { tool: "rect", label: "Rectangle", key: "R", icon: LuSquare },
  { tool: "ellipse", label: "Ellipse", key: "O", icon: LuCircle },
  { tool: "text", label: "Text", key: "T", icon: LuType },
];

type Tab = "design" | "export" | "lumeo";

const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error("image")); i.src = src; });

/** Reads a picked or dropped picture as a data URL, scaled down to at most 2400 px on its long side. */
async function readPicture(file: File): Promise<{ src: string; w: number; h: number } | null> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 25_000_000) return null;
  const raw = await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file); });
  const img = await loadImage(raw);
  const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 && validImageSrc(raw)) return { src: raw, w: img.naturalWidth, h: img.naturalHeight };
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return { src: c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.9), w: c.width, h: c.height };
}

/** The first design: a Post image laid out by the engine, ready to edit. */
function starterDoc(kit: Kit): Doc {
  const r = planFrame(emptyDoc("My first design"), kit, "One brand. Every visual.", "post-16x9", { variant: "stack", seed: 7, at: { x: 0, y: 0 }, name: "Post image" });
  return r?.doc ?? emptyDoc("My first design");
}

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
  const [view, setView] = useState<View>({ x: 80, y: 80, zoom: 0.5 });
  const [editing, setEditing] = useState<string | null>(null);
  const [showSafe, setShowSafe] = useState(true);
  const [tab, setTab] = useState<Tab>("design");
  // Studio's Batch can hand its lines to the week planner (update 21): open the Lumeo tab with them.
  const [weekHandoff, setWeekHandoff] = useState<WeekHandoff | null>(null);
  useEffect(() => { const h = takeWeekHandoff(); if (h) { setWeekHandoff(h); setTab("lumeo"); } }, []);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "off">("saved");
  const [notice, setNotice] = useState<string | null>(null);
  const clip = useRef<{ doc: Doc; ids: string[] } | null>(null);
  const canvasBox = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLInputElement>(null);

  const allKits = useMemo(() => (fileKit ? [fileKit, ...choices] : choices), [choices, fileKit]);
  const kit: Kit = useMemo(() => allKits.find((c) => c.id === kitId)?.kit ?? allKits[0]?.kit ?? SAMPLE_KIT, [allKits, kitId]);
  const doc = hist.present;

  const change = useCallback((d: Doc, group?: string) => setHist((h) => commit(h, d, group ?? null)), []);
  const sealH = useCallback(() => setHist((h) => seal(h)), []);
  const flash = (m: string) => { setNotice(m); window.setTimeout(() => setNotice((x) => (x === m ? null : x)), 3200); };

  // ---- start: kits from the studio, the autosaved design (or a first one) ----
  useEffect(() => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(STUDIO_STORE_KEY); } catch { /* storage blocked */ }
    const list = kitChoices(raw);
    setChoices(list);
    (async () => {
      const s = await loadSaved();
      const opened = s ? parseDesign(designFile(s.doc)) : null;
      const id = s?.kitId && list.some((c) => c.id === s.kitId) ? s.kitId : activeKitId(raw) ?? list[0]?.id ?? null;
      setKitId(id);
      const k = list.find((c) => c.id === id)?.kit ?? SAMPLE_KIT;
      setHist(startHistory(opened && opened.doc.roots.length ? opened.doc : starterDoc(k)));
      setReady(true);
    })();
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

  // ---- autosave ----
  useEffect(() => {
    if (!ready) return;
    setSaved("saving");
    const t = window.setTimeout(async () => setSaved((await save({ doc, kitId, savedAt: Date.now() })) ? "saved" : "off"), 500);
    return () => window.clearTimeout(t);
  }, [doc, kitId, ready]);

  // ---- assets: the kit logo, pictures in the design, the kit typefaces ----
  const imageSrcs = useMemo(() => [...new Set(Object.values(doc.nodes).flatMap((n) => (n.type === "image" ? [n.src] : [])))], [doc]);
  const imgCache = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    let live = true;
    (async () => {
      const css = getComputedStyle(document.documentElement);
      const family = (f: keyof typeof FONT_VAR) => css.getPropertyValue(FONT_VAR[f]).trim() || "sans-serif";
      await Promise.all((["display", "text", "mono"] as const).flatMap((f) => [400, 500, 600, 700, 800].map((w) => document.fonts.load(`${w} 32px ${family(f)}`).catch(() => null))));
      let logo: HTMLImageElement;
      try { logo = await loadImage(kit.logo.src); } catch { logo = await loadImage(SAMPLE_KIT.logo.src); }
      for (const s of imageSrcs) if (!imgCache.current.has(s)) { try { imgCache.current.set(s, await loadImage(s)); } catch { /* skipped */ } }
      if (live) setAssets({ logo, bgImage: null, family, images: new Map(imgCache.current) });
    })();
    return () => { live = false; };
  }, [kit, imageSrcs]);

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

  const reports = useMemo(() => checkAll(doc, kit), [doc, kit]);
  const focusFrame = selection.length && doc.nodes[selection[0]] ? rootFrameOf(doc, selection[0]) : null;
  const report = focusFrame ? reports[focusFrame] ?? null : null;

  // Selection only keeps ids that still exist (after undo, delete, open).
  useEffect(() => { setSelection((s) => (s.every((id) => doc.nodes[id]) ? s : s.filter((id) => doc.nodes[id]))); }, [doc]);
  useEffect(() => { if (editing && !doc.nodes[editing]) setEditing(null); }, [doc, editing]);

  // ---- view helpers ----
  const fit = useCallback((ids?: string[]) => {
    const el = canvasBox.current;
    const r = unionRect((ids?.length ? ids : doc.roots).filter((id) => doc.nodes[id]).map((id) => absRect(doc, id)));
    if (!el || !r) return;
    const W = el.clientWidth, H = el.clientHeight, pad = 64;
    const zoom = Math.max(0.02, Math.min(4, Math.min((W - 2 * pad) / r.w, (H - 2 * pad) / r.h)));
    setView({ zoom, x: (W - r.w * zoom) / 2 - r.x * zoom, y: (H - r.h * zoom) / 2 - r.y * zoom });
  }, [doc]);
  const didFit = useRef(false);
  useEffect(() => { if (ready && !didFit.current && canvasBox.current) { didFit.current = true; requestAnimationFrame(() => fit()); } }, [ready, fit]);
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
      if (!out) return flash("The audited post's text could not be laid out; write it in the Lumeo tab.");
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
    const fk = { id: `card_${h.kit.id}`, name: `${h.kit.name} (from Studio)`, kit: kitFromStored(h.kit), own: false };
    setFileKit(fk);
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
  // My templates (update 37): a post read in /audit (sessionStorage), or a saved template opened from the dashboard
  // (#template=<id>), arrives as a new frame with its own words, to review and save on the Lumeo tab.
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
      setTab("lumeo");
      flash(h ? "Read from your post (an estimate): fix the slots, then save it as your template on the Lumeo tab." : `Opened ${t.name}: edit it like any frame.`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const zoomBy = (k: number) => {
    const el = canvasBox.current;
    if (!el) return;
    const cx = el.clientWidth / 2, cy = el.clientHeight / 2;
    const zoom = Math.max(0.02, Math.min(8, view.zoom * k));
    setView({ zoom, x: cx - ((cx - view.x) / view.zoom) * zoom, y: cy - ((cy - view.y) / view.zoom) * zoom });
  };

  // ---- actions ----
  const remove = () => { if (selection.length) { change(deleteNodes(doc, kit, selection)); setSelection([]); } };
  const duplicate = () => { if (!selection.length) return; const r = duplicateNodes(doc, kit, selection); change(r.doc); setSelection(r.ids); };
  const group = () => { const r = groupNodes(doc, kit, selection); if (r.id) { change(r.doc); setSelection([r.id]); } };
  const unGroup = () => { const id = selection[0]; if (doc.nodes[id]?.type === "frame" && doc.nodes[id].parent) { const r = ungroup(doc, kit, id); change(r.doc); setSelection(r.ids); } };
  const autoFix = () => { if (focusFrame) { change(autoFixFrame(doc, kit, focusFrame)); flash("Auto-fix applied: the frame is re-checked against the kit."); } };
  const toggleAuto = () => {
    const id = selection[0];
    const n = doc.nodes[id];
    if (n?.type === "frame") change(setAutoLayout(doc, kit, id, n.layout ? null : DEFAULT_AUTO));
    else if (selection.length) { const r = groupNodes(doc, kit, selection); if (r.id) { change(setAutoLayout(r.doc, kit, r.id, { ...DEFAULT_AUTO, pad: 0 })); setSelection([r.id]); } }
  };

  /** Adds a node in the selected frame (or the frame under the view's centre), centred in it. */
  function insert(make: (parent: string | null, at: { x: number; y: number }) => ReturnType<typeof makeNode>) {
    const el = canvasBox.current!;
    const cx = (el.clientWidth / 2 - view.x) / view.zoom, cy = (el.clientHeight / 2 - view.y) / view.zoom;
    const sel = selection[0] ? doc.nodes[selection[0]] : null;
    const parent = sel?.type === "frame" ? sel.id : sel?.parent ?? frameAt(doc, cx, cy);
    const pr = parent ? absRect(doc, parent) : null;
    const node = make(parent, pr ? { x: pr.w / 2, y: pr.h / 2 } : { x: cx, y: cy });
    node.x -= node.w / 2; node.y -= node.h / 2;
    change(addNode(doc, kit, node));
    setSelection([node.id]);
  }
  const addLogo = () => insert((parent, at) => makeNode(kit, { type: "logo", w: 140 }, at.x, at.y, parent));
  async function addPictures(files: FileList | File[], at?: { x: number; y: number }) {
    let d = doc;
    const ids: string[] = [];
    for (const file of [...files].slice(0, 12)) {
      const pic = await readPicture(file);
      if (!pic) { flash(`${file.name}: use a PNG, JPEG, WebP or GIF under 25 MB.`); continue; }
      const parent = at ? frameAt(d, at.x, at.y) : selection[0] && d.nodes[selection[0]]?.type === "frame" ? selection[0] : null;
      const pr = parent ? absRect(d, parent) : null;
      const k = Math.min(1, (pr ? Math.min(pr.w, pr.h) * 0.6 : 800) / Math.max(pic.w, pic.h));
      const w = pic.w * k, h = pic.h * k;
      const base = at ?? (pr ? { x: pr.x + pr.w / 2, y: pr.y + pr.h / 2 } : { x: (canvasBox.current!.clientWidth / 2 - view.x) / view.zoom, y: (canvasBox.current!.clientHeight / 2 - view.y) / view.zoom });
      const node = makeNode(kit, { type: "image", src: pic.src, w, h, name: file.name.replace(/\.[a-z]+$/i, "").slice(0, 60) || "Image" }, base.x - w / 2 - (pr?.x ?? 0) + ids.length * 24, base.y - h / 2 - (pr?.y ?? 0) + ids.length * 24, parent);
      d = addNode(d, kit, node);
      ids.push(node.id);
    }
    if (ids.length) { change(d); setSelection(ids); }
  }

  function saveFile() {
    const own = allKits.find((c) => c.kit === kit);
    const kitOut = { name: kit.name, colors: [...kit.colors.map((c) => c.value), ...(kit.colors.length === 3 ? ["#7B3FE4"] : [])], useExtra: kit.colors.length === 4, logo: { ...kit.logo, name: "logo" }, display: kit.type.display, body: kit.type.text, id: own?.id };
    saveBlob(new Blob([designFile(doc, kitOut)], { type: "application/json" }), `${slug(doc.name)}.lumeo`);
    flash("Saved as a .lumeo file (design and kit).");
  }
  async function openFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const opened = parseDesign(await file.text());
    if (!opened) { flash("That file is not a Lumeo design."); return; }
    const k = cleanKit(opened.kit, { src: SAMPLE_KIT.logo.src, aspect: SAMPLE_KIT.logo.aspect, name: "lumeo-icon.svg" });
    if (k) {
      const same = choices.find((c) => c.id === k.id);
      if (same) setKitId(same.id);
      else { const fk = { id: `file_${k.id}`, name: `${k.name} (from file)`, kit: kitFromStored(k), own: false }; setFileKit(fk); setKitId(fk.id); }
    }
    setHist(startHistory(opened.doc));
    setSelection([]);
    didFit.current = false;
    pendingFocus.current = opened.doc.roots;
    flash(`Opened ${file.name}.`);
  }

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.closest?.("input,textarea,select,[contenteditable]")) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === "z") { e.preventDefault(); setHist((h) => (e.shiftKey ? redo(h) : undo(h))); return; }
      if (mod && k === "y") { e.preventDefault(); setHist(redo); return; }
      if (mod && k === "d") { e.preventDefault(); duplicate(); return; }
      if (mod && k === "g") { e.preventDefault(); if (e.shiftKey) unGroup(); else group(); return; }
      if (mod && k === "c") { if (selection.length) clip.current = { doc, ids: selection }; return; }
      if (mod && k === "x") { if (selection.length) { clip.current = { doc, ids: selection }; remove(); } return; }
      if (mod && k === "v") {
        if (!clip.current) return;
        e.preventDefault();
        const sel = selection[0] ? doc.nodes[selection[0]] : null;
        const into = sel?.type === "frame" && !clip.current.ids.includes(sel.id) ? sel.id : undefined;
        const r = pasteNodes(doc, kit, clip.current.doc, clip.current.ids, into, into ? { x: 0, y: 0 } : { x: 24, y: 24 });
        change(r.doc); setSelection(r.ids); return;
      }
      if (mod && k === "a") { e.preventDefault(); const p = selection[0] ? doc.nodes[selection[0]]?.parent ?? null : null; setSelection(p ? (doc.nodes[p] as FrameNode).children : doc.roots); return; }
      if (mod && k === "s") { e.preventDefault(); saveFile(); return; }
      if (mod && k === "o") { e.preventDefault(); opener.current?.click(); return; }
      if (mod && (k === "=" || k === "+")) { e.preventDefault(); zoomBy(1.25); return; }
      if (mod && k === "-") { e.preventDefault(); zoomBy(0.8); return; }
      if (mod && k === "0") { e.preventDefault(); fit(); return; }
      if (mod && k === "]") { e.preventDefault(); change(reorder(doc, kit, selection, e.shiftKey ? "front" : "forward")); return; }
      if (mod && k === "[") { e.preventDefault(); change(reorder(doc, kit, selection, e.shiftKey ? "back" : "backward")); return; }
      if (mod) return;
      if (k === "delete" || k === "backspace") { e.preventDefault(); remove(); return; }
      if (k === "escape") { setTool("select"); setSelection((s) => { const p = s[0] ? doc.nodes[s[0]]?.parent : null; return p ? [p] : []; }); return; }
      if (k === "enter" && selection.length === 1) { const n = doc.nodes[selection[0]]; if (n?.type === "text") setEditing(n.id); else if (n?.type === "frame" && n.children.length) setSelection([...n.children]); return; }
      if (e.shiftKey && k === "a") { e.preventDefault(); toggleAuto(); return; }
      if (k.startsWith("arrow") && selection.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        change(moveNodes(doc, kit, selection, k === "arrowleft" ? -d : k === "arrowright" ? d : 0, k === "arrowup" ? -d : k === "arrowdown" ? d : 0), "nudge");
        return;
      }
      const t2 = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (t2) { setTool(t2.tool); return; }
      if (k === "l") { addLogo(); return; }
      if (k === "g") { setShowSafe((s) => !s); return; }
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
  const studioRaw = () => { try { return localStorage.getItem(STUDIO_STORE_KEY); } catch { return null; } };
  /** Import a library, kit or design file into the kit library (shared with /studio) and switch to the first new kit. */
  async function importKits(file: File) {
    const incoming = file.size < 60_000_000 ? parseKitImport(await file.text(), { src: SAMPLE_KIT.logo.src, aspect: SAMPLE_KIT.logo.aspect, name: "lumeo-icon.svg" }) : null;
    if (!incoming?.length) return flash("That file has no Lumeo kit in it.");
    const { raw, merge } = importIntoStore(studioRaw(), incoming);
    if (merge.added.length) {
      try { localStorage.setItem(STUDIO_STORE_KEY, raw); } catch { return flash("This browser's storage is full: the kits could not be saved."); }
      setChoices(kitChoices(raw));
      setKitId(merge.added[0].id);
    }
    flash(merge.added.length ? `Imported ${merge.added.length} kit${merge.added.length > 1 ? "s" : ""}${merge.duplicates ? `, ${merge.duplicates} already here` : ""}${merge.refused ? `, ${merge.refused} not added (${merge.reason === "limit" ? "the library is full" : "storage is full"})` : ""}.`
      : merge.refused ? `No kits added: ${merge.reason === "limit" ? "the library is full" : "storage is full"}.` : "Those kits are already in the library.");
  }
  const exportLibrary = () => { const kits = storedKits(studioRaw()); saveBlob(new Blob([libraryFile(kits)], { type: "application/json" }), `lumeo-kit-library-${kits.length}.lumeo-kits.json`); };
  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      {/* top bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-white/[0.07] bg-card/60 px-2">
        <Link href="/" className="flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-white/[0.06]" title="Lumeo home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/lumeo-icon.svg" alt="" className="size-5" />
          <span className="font-heading text-sm font-extrabold tracking-tight">Lumeo <span className="text-orange-300">Design</span></span>
        </Link>
        <input value={doc.name} onChange={(e) => change({ ...doc, name: e.target.value.slice(0, 80) }, "rename")} onBlur={sealH} aria-label="Design name"
          className="h-7 w-24 rounded-md bg-transparent px-2 text-xs xl:w-44 text-muted-foreground outline-none hover:bg-white/[0.05] focus:bg-white/[0.06] focus:text-foreground" />
        <div className="mx-1 h-5 w-px bg-white/10" />
        <div className="flex items-center gap-0.5" role="toolbar" aria-label="Tools">
          {TOOLS.map((t) => <IconBtn key={t.tool} label={`${t.label} (${t.key})`} active={tool === t.tool} onClick={() => setTool(t.tool)}><t.icon className="size-4" /></IconBtn>)}
          <IconBtn label="Image" onClick={() => picker.current?.click()}><LuImagePlus className="size-4" /></IconBtn>
          <IconBtn label="Kit logo (L)" onClick={addLogo}><LuShapes className="size-4" /></IconBtn>
        </div>
        <div className="mx-1 h-5 w-px bg-white/10" />
        <IconBtn label="Undo (Ctrl Z)" disabled={!canUndo(hist)} onClick={() => setHist(undo)}><LuUndo2 className="size-4" /></IconBtn>
        <IconBtn label="Redo (Ctrl Shift Z)" disabled={!canRedo(hist)} onClick={() => setHist(redo)}><LuRedo2 className="size-4" /></IconBtn>
        <div className="flex-1" />
        <IconBtn label="Safe area and clear space (G)" active={showSafe} onClick={() => setShowSafe((s) => !s)}><LuScan className="size-4" /></IconBtn>
        <div className="flex items-center rounded-md bg-white/[0.04]">
          <IconBtn label="Zoom out" onClick={() => zoomBy(0.8)}><LuMinus className="size-3.5" /></IconBtn>
          <button type="button" onClick={() => fit()} title="Zoom to fit (Ctrl 0)" className="w-12 font-mono text-[11px] text-muted-foreground hover:text-foreground">{Math.round(view.zoom * 100)}%</button>
          <IconBtn label="Zoom in" onClick={() => zoomBy(1.25)}><LuPlus className="size-3.5" /></IconBtn>
        </div>
        <KitSwitcher align="end" className="w-36 shrink-0 xl:w-44" activeId={kitOwn?.id ?? null} onPick={setKitId} onImport={(f) => void importKits(f)} onExport={exportLibrary}
          items={allKits.map((c) => ({ id: c.id, name: c.name, kit: c.kit, group: c.own ? "Your kits" : c.id.startsWith("starter_") ? "Ready-made" : "From the open file" }))} />
        <Link href="/studio" className="hidden text-[11px] text-muted-foreground hover:text-foreground xl:block">Edit kits in Studio</Link>
        <div className="mx-1 h-5 w-px bg-white/10" />
        <IconBtn label="Open a .lumeo file (Ctrl O)" onClick={() => opener.current?.click()}><LuFolderOpen className="size-4" /></IconBtn>
        <IconBtn label="Save as a .lumeo file (Ctrl S)" onClick={saveFile}><LuSave className="size-4" /></IconBtn>
        {/* Short below 1280 px, so the bar fits a 1024 px app window (update 25). */}
        <span className="w-12 text-right text-[10px] text-muted-foreground xl:w-24" aria-live="polite">{saved === "saving" ? "Saving…" : saved === "saved" ? <>Saved<span className="hidden xl:inline"> in this browser</span></> : "Not saved"}</span>
        <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { if (e.target.files) addPictures(e.target.files); e.target.value = ""; }} />
        <input ref={opener} type="file" accept=".lumeo,application/json" hidden onChange={openFile} />
      </header>

      <div className="flex min-h-0 flex-1">
        {/* layers */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-white/[0.07] bg-card/40">
          <p className="border-b border-white/[0.07] px-3.5 py-2.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Layers</p>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <LayersPanel doc={doc} kit={kit} selection={selection} reports={reports} onSelect={setSelection} onChange={change} />
          </div>
        </aside>

        {/* canvas */}
        <main ref={canvasBox} className="relative min-w-0 flex-1"
          onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            const r = canvasBox.current!.getBoundingClientRect();
            addPictures(e.dataTransfer.files, { x: (e.clientX - r.left - view.x) / view.zoom, y: (e.clientY - r.top - view.y) / view.zoom });
          }}>
          {ready && (
            <CanvasView doc={doc} kit={kit} assets={assets} reports={reports} selection={selection} editing={editing} tool={tool} view={view} showSafe={showSafe}
              onView={setView} onSelect={setSelection} onChange={change} onSeal={sealH} onTool={setTool} onEditText={startEdit} />
          )}
          {editNode && editBox && (
            <textarea autoFocus value={editNode.text} spellCheck={false} dir={isRtl(editNode.text) ? "rtl" : "auto"}
              onChange={(e) => change(updateNode(doc, kit, editNode.id, { text: e.target.value } as Partial<TextNode>), `type-${editNode.id}`)}
              onBlur={() => startEdit(null)}
              onKeyDown={(e) => { if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) (e.target as HTMLTextAreaElement).blur(); e.stopPropagation(); }}
              onFocus={(e) => e.currentTarget.select()}
              className="absolute resize-none overflow-hidden border-0 bg-transparent p-0 outline-1 outline-orange-400 outline-dashed"
              style={{
                left: editBox.x * view.zoom + view.x, top: editBox.y * view.zoom + view.y, width: Math.max(editNode.autoWidth ? editBox.w + editNode.size : editBox.w, 20) * view.zoom, height: (editBox.h + editNode.size * 0.4) * view.zoom,
                fontFamily: withScriptFallback(`var(${FONT_VAR[fontOf(kit, editNode.font)]})`, editNode.text), fontSize: editNode.size * view.zoom, fontWeight: editNode.weight, lineHeight: editNode.lineHeight,
                letterSpacing: `${trackingFor(editNode.text, editNode.letterSpacing)}em`, color: paintHex(kit, editNode.color), textAlign: editNode.align === "middle" ? "center" : isRtl(editNode.text) ? "right" : "left", whiteSpace: editNode.autoWidth ? "pre" : "pre-wrap",
                paddingTop: (editNode.size * (ASCENT - 0.8 * editNode.lineHeight + (editNode.lineHeight - 1) / 2)) * view.zoom, caretColor: "#FF8A4C",
              }} />
          )}
          {notice && <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/80 px-4 py-2 text-xs text-foreground ring-1 ring-white/10" role="status">{notice}</div>}
        </main>

        {/* right: checks + tabs */}
        <aside className="flex w-[300px] shrink-0 flex-col border-l border-white/[0.07] bg-card/40">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ChecksCard report={report} frameName={focusFrame ? doc.nodes[focusFrame]?.name ?? null : null} onFix={autoFix} onShow={(ids) => ids.length && setSelection(ids)} />
            <div className="sticky top-0 z-10 flex gap-1 border-b border-white/[0.07] bg-[#191717] px-2 py-1.5" role="tablist">
              {(["design", "export", "lumeo"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                  className={cn("h-7 flex-1 rounded-md text-xs font-medium transition", tab === t ? "bg-white/[0.1] text-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {t === "design" ? "Design" : t === "export" ? "Export" : "Lumeo"}
                </button>
              ))}
            </div>
            {tab === "design" && <DesignPanel doc={doc} kit={kit} selection={selection} onChange={change} />}
            {tab === "export" && <ExportPanel doc={doc} kit={kit} frameId={focusFrame} report={report} reports={reports} onFix={autoFix} />}
            {tab === "lumeo" && <LumeoPanel doc={doc} kit={kit} frameId={focusFrame} weekHandoff={weekHandoff} onWeekHandoffUsed={() => setWeekHandoff(null)} onChange={(d) => change(d)} onSelect={setSelection} onFocus={(ids) => { pendingFocus.current = ids; }} />}
          </div>
        </aside>
      </div>
    </div>
  );
}
