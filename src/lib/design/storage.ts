import type { PackedLog } from "./making.ts";
import { describeDesign, oldDesignStep, writeVerdict, type DesignMeta, type DesignRecord, type OldCopy } from "./library.ts";
import type { Doc } from "./model.ts";

/**
 * The designs of this browser (IndexedDB). `docs` holds each design with its kit, `meta` the small card the dashboard
 * lists (name, size, checks, picture), so the list never loads the designs themselves. Nothing is sent anywhere; the
 * person moves designs between devices with files.
 *
 * Before there were many designs the editor kept one, in another database. That one is copied here and never written
 * or deleted, so an older version of the site still finds it. This is a database of its own, not a new version of
 * that one: an upgrade waits for every open tab, and the older site could not open the result.
 */
const DB = "lumeo-designs", OLD_DB = "lumeo-design", OLD_STORE = "docs", OLD_KEY = "current", COPIED = "old-design";

export const newDesignId = () => `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
function settled(tx: IDBTransaction): Promise<void> {
  const p = new Promise<void>((ok, fail) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => fail(tx.error); });
  p.catch(() => { /* a request of the same transaction may fail first and be the one that is caught */ });
  return p;
}
function openDb(name: string, upgrade: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => upgrade(r.result);
  return done(r);
}

// ---- telling the dashboard and other tabs ----
const CHANNEL = "lumeo-designs";
function changed() { try { const c = new BroadcastChannel(CHANNEL); c.postMessage(1); c.close(); } catch { /* an old browser: the list is read again on the next visit */ } }
/** Calls back after any write to the designs, from this tab or another. */
export function onDesignsChange(f: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const c = new BroadcastChannel(CHANNEL);
  c.onmessage = f;
  return () => c.close();
}

async function copyOldDesign(db: IDBDatabase) {
  type Old = { doc: Doc; kitId: string | null; savedAt: number };
  let old: Old | null = null;
  const from = await openDb(OLD_DB, (d) => d.createObjectStore(OLD_STORE));
  try { old = (await done(from.transaction(OLD_STORE).objectStore(OLD_STORE).get(OLD_KEY)) as Old | undefined) ?? null; } finally { from.close(); }
  if (!old?.doc?.roots?.length) return;
  // One transaction decides and writes, so two tabs opened together make one copy.
  const tx = db.transaction(["docs", "meta", "state"], "readwrite"), end = settled(tx), meta = tx.objectStore("meta"), state = tx.objectStore("state");
  const copied = ((await done(state.get(COPIED))) as OldCopy | undefined) ?? null;
  const now = copied ? ((await done(meta.get(copied.id))) as DesignMeta | undefined) : undefined;
  const step = oldDesignStep(old, copied, now);
  if (step !== "skip") {
    const id = step === "refresh" ? copied!.id : newDesignId(), rev = step === "refresh" ? copied!.rev + 1 : 1;
    tx.objectStore("docs").put({ id, doc: old.doc, kitId: old.kitId } satisfies DesignRecord);
    meta.put({ id, rev, savedAt: old.savedAt, look: "", thumb: null, kitId: old.kitId, ...describeDesign(old.doc) } satisfies DesignMeta);
    state.put({ id, rev, at: old.savedAt } satisfies OldCopy, COPIED);
  }
  await end;
}

let opening: Promise<IDBDatabase> | null = null;
/** The database, opened once per page, with the earlier single design copied in. Throws when storage is blocked. */
function designs(): Promise<IDBDatabase> {
  opening ??= (async () => {
    const db = await openDb(DB, (d) => { d.createObjectStore("docs", { keyPath: "id" }); d.createObjectStore("meta", { keyPath: "id" }); d.createObjectStore("state"); });
    db.onclose = () => { opening = null; };
    await copyOldDesign(db).catch(() => { /* tried again on the next visit */ });
    return db;
  })();
  opening.catch(() => { opening = null; });
  return opening;
}
const orNull = async <T>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };

/** Every design, last edited first. Null when this browser does not let the page store anything. */
export const listDesigns = () => orNull(async () => {
  const all = await done((await designs()).transaction("meta").objectStore("meta").getAll() as IDBRequest<DesignMeta[]>);
  return all.sort((a, b) => b.savedAt - a.savedAt);
});

export type Stored = DesignRecord & { meta: DesignMeta };
/** A design, or the one edited last. */
export const loadDesign = (id: string | null) => orNull(async (): Promise<Stored | null> => {
  const want = id ?? (await listDesigns())?.[0]?.id;
  if (!want) return null;
  const tx = (await designs()).transaction(["docs", "meta"]);
  const [rec, meta] = await Promise.all([done(tx.objectStore("docs").get(want)) as Promise<DesignRecord | undefined>, done(tx.objectStore("meta").get(want)) as Promise<DesignMeta | undefined>]);
  return rec && meta ? { ...rec, meta } : null;
});

export type Saving = { state: "saved"; rev: number } | { state: "changed" | "gone" | "off" };
/** Stores a design if nobody wrote to it since revision `seen` (0: a new design). */
export async function saveDesign(rec: DesignRecord, card: Omit<DesignMeta, "id" | "rev">, seen: number): Promise<Saving> {
  try {
    const tx = (await designs()).transaction(["docs", "meta"], "readwrite"), end = settled(tx), meta = tx.objectStore("meta");
    const now = (await done(meta.get(rec.id))) as DesignMeta | undefined;
    const verdict = writeVerdict(now?.rev, seen);
    if (verdict === "ok") { tx.objectStore("docs").put(rec); meta.put({ ...card, id: rec.id, rev: seen + 1 } satisfies DesignMeta); }
    await end;
    if (verdict !== "ok") return { state: verdict };
    changed();
    return { state: "saved", rev: seen + 1 };
  } catch { return { state: "off" }; }
}

export const addDesign = async (d: Omit<DesignRecord, "id">): Promise<string | null> => {
  const id = newDesignId();
  return (await saveDesign({ ...d, id }, { savedAt: Date.now(), look: "", thumb: null, kitId: d.kitId, ...describeDesign(d.doc) }, 0)).state === "saved" ? id : null;
};

export async function renameDesign(id: string, name: string): Promise<boolean> {
  const d = await loadDesign(id);
  // The edit time stays: a new name is not new work, and the card should not jump to the front.
  return !!d && (await saveDesign({ id, doc: { ...d.doc, name }, kitId: d.kitId, kit: d.kit }, { ...d.meta, name }, d.meta.rev)).state === "saved";
}

export async function duplicateDesign(id: string): Promise<boolean> {
  const d = await loadDesign(id);
  if (!d) return false;
  const name = `${d.doc.name.slice(0, 74)} copy`;
  return (await saveDesign({ id: newDesignId(), doc: { ...d.doc, name }, kitId: d.kitId, kit: d.kit }, { ...d.meta, name, savedAt: Date.now() }, 0)).state === "saved";
}

/** Deletes a design and hands it back, so it can be put back. */
export const deleteDesign = (id: string) => orNull(async (): Promise<Stored | null> => {
  const d = await loadDesign(id);
  const tx = (await designs()).transaction(["docs", "meta"], "readwrite"), end = settled(tx);
  tx.objectStore("docs").delete(id); tx.objectStore("meta").delete(id);
  await end;
  changed();
  return d;
});
export const restoreDesign = ({ meta, ...rec }: Stored) => saveDesign(rec, meta, 0);

/** Puts a fresh picture and check result on a card, unless the design changed meanwhile. Not an edit: the time and revision stay. */
export const setLook = (id: string, rev: number, look: Pick<DesignMeta, "look" | "thumb" | "passed" | "total">) => orNull(async () => {
  const tx = (await designs()).transaction("meta", "readwrite"), end = settled(tx), meta = tx.objectStore("meta");
  const now = (await done(meta.get(id))) as DesignMeta | undefined;
  if (now?.rev === rev) meta.put({ ...now, ...look });
  await end;
});

// ---- the steps behind each design (making.ts), so its making-of survives a reload ----
const STEPS = "steps:";
export const saveSteps = (id: string, log: PackedLog) => orNull(async () => {
  const tx = (await designs()).transaction("state", "readwrite"), end = settled(tx);
  tx.objectStore("state").put(log, STEPS + id);
  await end;
  return true;
});
/** The steps kept for a design. Steps of designs that were deleted (and not put back) are let go here. */
export const loadSteps = (id: string) => orNull(async () => {
  const tx = (await designs()).transaction(["meta", "state"], "readwrite"), end = settled(tx), state = tx.objectStore("state");
  const [log, kept, ids] = await Promise.all([done(state.get(STEPS + id)) as Promise<PackedLog | undefined>, done(state.getAllKeys(IDBKeyRange.bound(STEPS, `${STEPS}\uffff`))), done(tx.objectStore("meta").getAllKeys())]);
  for (const k of kept) if (!ids.includes(String(k).slice(STEPS.length))) state.delete(k);
  await end;
  return log ?? null;
});

// ---- rebrand (/rebrand): the designs as they were, kept until the person undoes or lets them go ----

/** One "Rebrand all": what each design was before it, and the revision the rebrand wrote, so undo knows whether it was edited since. */
export type RebrandBatch = { id: string; at: number; from: string; to: string; items: { before: Stored; rev: number }[] };
const BATCH = "rebrand:";

/** Keeps the old versions before any of them is written over. */
export const keepBatch = (b: RebrandBatch) => orNull(async () => {
  const tx = (await designs()).transaction("state", "readwrite"), end = settled(tx);
  tx.objectStore("state").put(b, BATCH + b.id);
  await end;
  return true;
});

/** Every kept rebrand, newest first. */
export const listBatches = () => orNull(async () => {
  const all = await done((await designs()).transaction("state").objectStore("state").getAll(IDBKeyRange.bound(BATCH, `${BATCH}\uffff`)) as IDBRequest<RebrandBatch[]>);
  return all.sort((a, b) => b.at - a.at);
});

export const dropBatch = (id: string) => orNull(async () => {
  const tx = (await designs()).transaction("state", "readwrite"), end = settled(tx);
  tx.objectStore("state").delete(BATCH + id);
  await end;
});

/**
 * Puts every design of a rebrand back as it was. A design edited since the rebrand is not written over: its old version
 * comes back as a copy beside it. Returns how many came back in place and as copies; the batch is let go only when all did.
 */
export async function undoBatch(b: RebrandBatch): Promise<{ back: number; copies: number; failed: number }> {
  let back = 0, copies = 0, failed = 0;
  for (const { before, rev } of b.items) {
    const now = await loadDesign(before.id);
    const { meta, ...rec } = before;
    if (!now || now.meta.rev === rev) {
      const r = await saveDesign(rec, { ...meta, savedAt: Date.now() }, now ? rev : 0);
      if (r.state === "saved") { back++; continue; }
    }
    const name = `${before.doc.name.slice(0, 60)} (before rebrand)`;
    const r = await saveDesign({ ...rec, id: newDesignId(), doc: { ...rec.doc, name } }, { ...meta, name, savedAt: Date.now() }, 0);
    if (r.state === "saved") copies++; else failed++;
  }
  if (!failed) await dropBatch(b.id);
  return { back, copies, failed };
}
