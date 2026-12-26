import { cleanData, mergeData, type AccountData } from "@/lib/account";
import { accountLocal, applyData, localData, setAccountLocal } from "./local";

/**
 * Keeping this device and the account in step (update 37). Signing in merges the two once (nothing is lost, no
 * duplicates). After that the account is replaced by this device's state whenever it changes, and a device that opens
 * with an older copy takes the account's newer one. Signed out, none of this runs and nothing is sent.
 */
const LOGO = { src: "/lumeo-icon.svg", aspect: 1, name: "lumeo-icon.svg" };
let lastSent = "";

/** The server knows no session for this browser. */
class NoSession extends Error {}
type Remote = { data: AccountData; updatedAt: number | null };
async function pull(): Promise<Remote | "signed-out"> {
  const r = await fetch("/api/account", { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (r.status === 401) return "signed-out";
  const j = (await r.json()) as { data?: unknown; updatedAt?: number | null; error?: string };
  if (!r.ok) throw new Error(j.error ?? "The account could not be read.");
  return { data: cleanData(j.data, LOGO), updatedAt: j.updatedAt ?? null };
}

async function push(d: AccountData): Promise<number> {
  const body = JSON.stringify({ data: d });
  const r = await fetch("/api/account", { method: "PUT", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(20_000) });
  const j = (await r.json().catch(() => ({}))) as { updatedAt?: number; error?: string };
  if (!r.ok) throw new Error(j.error ?? "The account could not be saved.");
  lastSent = JSON.stringify(d);
  return j.updatedAt ?? Date.now();
}

/** This device and the account merged, kept on both. Until it has worked once, syncOnce tries again and sends nothing else. */
async function merge(wallet: string): Promise<void> {
  setAccountLocal({ wallet, hubs: accountLocal()?.wallet === wallet ? accountLocal()!.hubs : [], syncedAt: 0, merged: false });
  const remote = await pull();
  if (remote === "signed-out") throw new NoSession("The session did not start. Sign in again.");
  const merged = mergeData(localData(), remote.data);
  setAccountLocal({ wallet, hubs: merged.hubs, syncedAt: 0, merged: true });
  applyData(merged);
  const at = await push(localData());
  setAccountLocal({ ...accountLocal()!, syncedAt: at });
}

/** Right after signing in. While the account's storage can't be read the sign-in still stands: its kits merge later. */
export async function mergeOnSignIn(wallet: string): Promise<void> {
  try { await merge(wallet); } catch (e) { if (accountLocal()?.wallet !== wallet || e instanceof NoSession) { setAccountLocal(null); throw e; } }
}

export type SyncState = "idle" | "saving" | "saved" | "error" | "signed-out";

/**
 * One step of the background sync: take the account's copy when it is newer than what this device last matched
 * (true: local data changed, so the page should reload what it shows), else send this device's data if it changed.
 */
export async function syncOnce(): Promise<{ state: SyncState; pulled: boolean }> {
  const a = accountLocal();
  if (!a) return { state: "idle", pulled: false };
  try {
    if (!a.merged) { await merge(a.wallet); return { state: "saved", pulled: true }; }
    if (!lastSent) {
      const remote = await pull();
      if (remote === "signed-out") { setAccountLocal(null); return { state: "signed-out", pulled: false }; }
      if (remote.updatedAt && remote.updatedAt > a.syncedAt) {
        applyData(remote.data);
        lastSent = JSON.stringify(localData());
        setAccountLocal({ ...accountLocal()!, syncedAt: remote.updatedAt });
        return { state: "saved", pulled: true };
      }
      lastSent = JSON.stringify(remote.data);
    }
    const now = localData();
    if (JSON.stringify(now) === lastSent) return { state: "saved", pulled: false };
    const at = await push(now);
    setAccountLocal({ ...accountLocal()!, syncedAt: at });
    return { state: "saved", pulled: false };
  } catch (e) {
    if (e instanceof NoSession) { setAccountLocal(null); return { state: "signed-out", pulled: false }; }
    return { state: "error", pulled: false };
  }
}

export const forgetSync = () => { lastSent = ""; setAccountLocal(null); };
