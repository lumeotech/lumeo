import { addRecent, cleanData, MAX_HUBS, recentOf, type AccountData, type Recent } from "@/lib/account";
import { STUDIO_STORE_KEY } from "@/lib/design/kits";
import type { Layout } from "@/lib/layout";
import type { Receipt } from "@/lib/receipt";
import { MY_TEMPLATES_KEY, readTemplates, templatesJson, upsertTemplate, type MyTemplate } from "@/lib/my-templates";
import { readStore, type StoredKit } from "@/lib/studio-store";

/**
 * What this browser holds that an account can keep (update 37): the studio's kits, My templates, recent exports and
 * the Hubs this browser owns. Reading and writing them, and one event so the sync and the dashboard notice changes
 * made in this tab. Signed out, this is all there is: the same data as before accounts existed.
 */

export const RECENT_KEY = "lumeo.recent.v1";
export const ACCOUNT_KEY = "lumeo.account.v1";
const HUB_KEYS = "lumeo.hub.keys";
export const LOCAL_CHANGE = "lumeo:local-change";
/** The account's kits were just written to this browser; an open Studio takes them, or its next save would drop them. */
export const KITS_FROM_ACCOUNT = "lumeo:kits-from-account";
/** A template read in /audit on its way to /design for review (this tab only). */
export const TEMPLATE_HANDOFF = "lumeo.template.handoff";

const SAMPLE_ID = "kit_sample";
const SAMPLE_LOGO = { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const changed = () => window.dispatchEvent(new Event(LOCAL_CHANGE));

/** The signed-in wallet on this browser, the account's Hub links, and the account version this device last matched. */
export type AccountLocal = { wallet: string; hubs: string[]; syncedAt: number; merged: boolean };
export function accountLocal(): AccountLocal | null {
  try { const o = JSON.parse(get(ACCOUNT_KEY) ?? "null") as AccountLocal | null; return o && typeof o.wallet === "string" ? { ...o, hubs: Array.isArray(o.hubs) ? o.hubs : [] } : null; } catch { return null; }
}
export const setAccountLocal = (a: AccountLocal | null) => { if (a) set(ACCOUNT_KEY, JSON.stringify(a)); else { try { localStorage.removeItem(ACCOUNT_KEY); } catch { /* ignore */ } } };

export const loadTemplates = (): MyTemplate[] => readTemplates(get(MY_TEMPLATES_KEY));
export function saveTemplates(ts: MyTemplate[]) { const ok = set(MY_TEMPLATES_KEY, templatesJson(ts)); changed(); return ok; }
export const addTemplate = (t: MyTemplate) => saveTemplates(upsertTemplate(loadTemplates(), t));
export const removeTemplate = (id: string) => saveTemplates(loadTemplates().filter((t) => t.id !== id));

export function loadRecent(): Recent[] {
  try { return cleanData({ recent: JSON.parse(get(RECENT_KEY) ?? "[]") }, SAMPLE_LOGO).recent; } catch { return []; }
}
/** Remembers a download (its words, format, layout and receipt hash; never the image). */
export function rememberExport(l: Layout, o: Parameters<typeof recentOf>[1]) {
  set(RECENT_KEY, JSON.stringify(addRecent(loadRecent(), recentOf(l, o))));
  changed();
}

/** Passes a download's receipt through, remembering the download on the way (for the dashboard). */
export const kept = (l: Layout, kind: Recent["kind"]) => (r: Receipt) => { rememberExport(l, { kind, file: r.file, kit: r.kit.name, sha256: r.sha256 }); return r; };

/** The Hubs this browser owns (it holds their owner key) plus the account's. Only names: owner keys never leave. */
export function hubSlugs(): string[] {
  let own: string[] = [];
  try { own = Object.keys(JSON.parse(get(HUB_KEYS) ?? "{}") as Record<string, string>); } catch { /* none */ }
  return [...new Set([...own, ...(accountLocal()?.hubs ?? [])])].slice(0, MAX_HUBS);
}

export const ownKits = (): StoredKit[] => {
  const raw = get(STUDIO_STORE_KEY);
  return raw ? readStore(raw, null, { kit: { id: SAMPLE_ID, name: "", colors: ["#000000", "#000000", "#000000", "#000000"], useExtra: false, logo: SAMPLE_LOGO, display: "display", body: "text" }, doc: { text: "", formatId: "post-16x9", style: "glow" } }).kits.filter((k) => k.id !== SAMPLE_ID) : [];
};

/** This device's data as an account would keep it (the sample kit left out). */
export const localData = (): AccountData => ({ kits: ownKits(), templates: loadTemplates(), recent: loadRecent(), hubs: hubSlugs() });

/** Puts account data on this device: kits into the studio's library (the active kit kept when it is still there). */
export function applyData(d: AccountData) {
  if (d.kits.length) {
    const raw = get(STUDIO_STORE_KEY);
    let store: { kits: StoredKit[]; activeId: string; doc?: unknown } = { kits: [], activeId: "" };
    try { store = raw ? JSON.parse(raw) : store; } catch { /* replaced below */ }
    const activeId = d.kits.some((k) => k.id === store.activeId) ? store.activeId : d.kits[0].id;
    set(STUDIO_STORE_KEY, JSON.stringify({ ...store, kits: d.kits, activeId }));
    window.dispatchEvent(new Event(KITS_FROM_ACCOUNT));
  }
  set(MY_TEMPLATES_KEY, templatesJson(d.templates));
  set(RECENT_KEY, JSON.stringify(d.recent));
  const a = accountLocal();
  if (a) setAccountLocal({ ...a, hubs: d.hubs });
  changed();
}

/** The owner key of a Hub this browser owns (sent only to prove ownership when crediting a shared design). */
export function hubKeyOf(slug: string): string | null {
  try { return (JSON.parse(get(HUB_KEYS) ?? "{}") as Record<string, string>)[slug] ?? null; } catch { return null; }
}
