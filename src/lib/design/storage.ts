import type { Doc } from "./model.ts";

/**
 * Autosave in this browser (IndexedDB): the open design and the kit it is locked to. Nothing is sent anywhere; the
 * person moves designs between devices with Save / Open (.lumeo files).
 */
const DB = "lumeo-design";
const STORE = "docs";
const KEY = "current";

export type Saved = { doc: Doc; kitId: string | null; savedAt: number };

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}

export async function loadSaved(): Promise<Saved | null> {
  try {
    const db = await open();
    return await new Promise((ok) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
      req.onsuccess = () => ok((req.result as Saved | undefined) ?? null);
      req.onerror = () => ok(null);
    });
  } catch {
    return null;
  }
}

export async function save(s: Saved): Promise<boolean> {
  try {
    const db = await open();
    return await new Promise((ok) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(s, KEY);
      tx.oncomplete = () => ok(true);
      tx.onerror = () => ok(false);
    });
  } catch {
    return false;
  }
}
