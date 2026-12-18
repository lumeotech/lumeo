import { contrast } from "./color.ts";
import { kitFromStored } from "./design/kits.ts";
import { formatById, type FormatId } from "./formats.ts";
import { SAMPLE_KIT, type Kit } from "./kit.ts";
import { planLayouts } from "./layout.ts";
import { parseAnnouncement } from "./parse.ts";
import { cleanKit, MAX_KITS, newId, readStore, type StoredKit, type StoredLogo } from "./studio-store.ts";

/**
 * The kit library (update 18): many brand kits in one browser, one per client, switched in one click in /studio and
 * /design. Everything stays on the device (the studio's localStorage store); the only way kits leave it is a file the
 * person saves. Pure helpers: the library file, one import for every kind of file, a merge without duplicates, a size
 * guard, and the health of each kit (the six checks in every X format).
 */

/** Browser storage is about 5 MB per site; the store stays under this many characters so saving never fails silently. */
export const STORE_BUDGET = 4_500_000;
export const LIBRARY_VERSION = 1;

const kitFields = (k: StoredKit) => ({ name: k.name, colors: k.colors, useExtra: k.useExtra, logo: k.logo, display: k.display, body: k.body, ...(k.rules ? { rules: k.rules } : {}), ...(k.scene ? { scene: k.scene } : {}), ...(k.chain ? { chain: k.chain } : {}) });

/** Every kit in one file the person can keep or hand to a teammate (logos included). */
export const libraryFile = (kits: StoredKit[]) => JSON.stringify({ lumeoKitLibrary: LIBRARY_VERSION, kits: kits.map(kitFields) }, null, 2);

/**
 * The kits in a file: a library file, a single kit file, or a .lumeo design file (the kit it was saved with).
 * Invalid entries are skipped; null when the file is none of these.
 */
export function parseKitImport(text: string, fallbackLogo: StoredLogo): StoredKit[] | null {
  let o: Record<string, unknown>;
  try { o = JSON.parse(text) as Record<string, unknown>; } catch { return null; }
  if (!o || typeof o !== "object") return null;
  const fresh = (v: unknown) => cleanKit({ ...(v as object), id: newId() }, fallbackLogo);
  if (o.lumeoKitLibrary === LIBRARY_VERSION && Array.isArray(o.kits)) {
    return o.kits.slice(0, MAX_KITS * 2).map(fresh).filter((k): k is StoredKit => !!k);
  }
  if (o.lumeoKit === 1) { const k = fresh(o); return k ? [k] : null; }
  if (typeof o.lumeoDesign === "number" && o.kit && typeof o.kit === "object") { const k = fresh(o.kit); return k ? [k] : null; }
  return null;
}

const sig = (k: StoredKit) => JSON.stringify([k.name.trim().toLowerCase(), k.colors.slice(0, k.useExtra ? 4 : 3).map((c) => c.toUpperCase()), k.useExtra, k.logo.src, k.display, k.body, k.rules ?? null]);
/** Two kits are the same kit when name, colors, logo, typefaces and own rules match (ids differ between devices). */
export const sameKit = (a: StoredKit, b: StoredKit) => sig(a) === sig(b);

/** The approximate size of a store in browser storage, in characters. */
export const storeSize = (v: unknown) => JSON.stringify(v).length;

export type Merge = { kits: StoredKit[]; added: StoredKit[]; duplicates: number; refused: number; reason: "limit" | "size" | null };

/**
 * Adds imported kits to the library: identical kits are skipped, a name already taken becomes "Name (2)", ids are
 * kept unique, and kits stop at the cap or when the store would outgrow browser storage (`rest` is the size of the
 * rest of the store: the working document and so on).
 */
export function mergeKits(existing: StoredKit[], incoming: StoredKit[], opts: { max?: number; budget?: number; rest?: number } = {}): Merge {
  const max = opts.max ?? MAX_KITS, budget = opts.budget ?? STORE_BUDGET;
  const kits = [...existing];
  const added: StoredKit[] = [];
  let duplicates = 0, refused = 0, reason: Merge["reason"] = null;
  let size = storeSize(kits) + (opts.rest ?? 0);
  for (const raw of incoming) {
    if (kits.some((k) => sameKit(k, raw))) { duplicates++; continue; }
    if (kits.length >= max) { refused++; reason ??= "limit"; continue; }
    let name = raw.name, n = 2;
    while (kits.some((k) => k.name.toLowerCase() === name.toLowerCase())) name = `${raw.name.slice(0, 34)} (${n++})`;
    let id = raw.id;
    while (kits.some((k) => k.id === id)) id = newId();
    const kit = { ...raw, id, name };
    const grow = storeSize(kit) + 1;
    if (size + grow > budget) { refused++; reason ??= "size"; continue; }
    size += grow;
    kits.push(kit);
    added.push(kit);
  }
  return { kits, added, duplicates, refused, reason };
}

const SAMPLE_STORED: StoredKit = {
  id: "kit_sample", name: "Lumeo sample", colors: [...SAMPLE_KIT.colors.map((c) => c.value), "#7B3FE4"], useExtra: false,
  logo: { ...SAMPLE_KIT.logo, name: "lumeo-icon.svg" }, display: "display", body: "text",
};
const DEFAULT_DOC = { text: "Weekend update: v2 is live", formatId: "post-16x9", style: "glow" } as const;

/** The kits in the studio's stored library (the sample when there is none yet), for pages other than /studio. */
export const storedKits = (raw: string | null) => readStore(raw, null, { kit: SAMPLE_STORED, doc: { ...DEFAULT_DOC } }).kits;

/**
 * Imports kits into the studio's stored library from another page (/design): the merged store to write back, with the
 * first new kit made active so the studio opens on it.
 */
export function importIntoStore(raw: string | null, incoming: StoredKit[]): { raw: string; merge: Merge } {
  const store = readStore(raw, null, { kit: SAMPLE_STORED, doc: { ...DEFAULT_DOC } });
  const merge = mergeKits(store.kits, incoming, { rest: storeSize(store.doc) });
  const next = { ...store, kits: merge.kits, activeId: merge.added[0]?.id ?? store.activeId };
  return { raw: JSON.stringify(next), merge };
}

/** Kits whose name contains the query (case ignored), in library order. */
export const searchKits = <T extends { name: string }>(kits: T[], q: string) => {
  const s = q.trim().toLowerCase();
  return s ? kits.filter((k) => k.name.toLowerCase().includes(s)) : kits;
};

// ---- health ---------------------------------------------------------------------------------------------------

/** The formats a kit is checked in: the five X formats. */
export const HEALTH_FORMATS: FormatId[] = ["post-16x9", "square", "story", "x-banner", "link-preview"];
const SAMPLE_LINE = "Version 2.0 is live: exports are 40% faster";

export type KitHealth = { passed: number; total: number; failures: { format: string; check: string; detail: string }[] };

/**
 * Plans a typical post with the kit in every X format and keeps, per format, the best layout: the kit is healthy when
 * each format has a layout that passes all six checks. A failing format names its first failing check.
 */
export function kitHealth(withRules: Kit, line = SAMPLE_LINE): KitHealth {
  // The sample line is ours, not the team's: its own rules (a disclaimer, a handle) are judged on their real posts.
  const kit = { ...withRules, rules: { ...withRules.rules, own: undefined } };
  const p = parseAnnouncement(line);
  const failures: KitHealth["failures"] = [];
  let passed = 0;
  for (const id of HEALTH_FORMATS) {
    const f = formatById(id)!;
    const layouts = planLayouts(kit, f, f.text ? p : null, 3);
    if (layouts.some((l) => l.pass)) { passed++; continue; }
    const best = [...layouts].sort((a, b) => b.checks.filter((c) => c.pass).length - a.checks.filter((c) => c.pass).length)[0];
    const bad = best?.checks.find((c) => !c.pass);
    failures.push({ format: f.name, check: bad?.name ?? "Layout", detail: bad?.detail ?? "No layout fits this format" });
  }
  return { passed, total: HEALTH_FORMATS.length, failures };
}

export const storedKitHealth = (k: StoredKit) => kitHealth(kitFromStored(k));

/**
 * A kit read from a link (update 39), adjusted so a typical post passes the six checks: the colors as read, then the
 * same with a plain readable text color, then with background and text swapped. The first that passes in every X
 * format wins; otherwise the one that passes in the most. `colors` is [background, primary, text, accent].
 */
export function healthiestColors(colors: string[], useExtra: boolean, logoAspect: number): { colors: string[]; health: KitHealth } {
  const [g, a, t, x] = colors;
  const plain = contrast("#0B0A0A", g) >= contrast("#F4F1EA", g) ? "#0B0A0A" : "#F4F1EA";
  const tries = [[g, a, t, x], [g, a, plain, x], [t, a, g, x]];
  let best: { colors: string[]; health: KitHealth } | null = null;
  for (const c of tries) {
    const health = kitHealth(kitFromStored({ name: "", colors: c, useExtra, logo: { src: "x.png", aspect: logoAspect, name: "" }, display: "display", body: "text" }));
    if (!best || health.passed > best.health.passed) best = { colors: c, health };
    if (health.passed === health.total) break;
  }
  return best!;
}
