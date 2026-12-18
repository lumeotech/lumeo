"use client";

/**
 * Jobs on GPU nodes from the browser: file one, then read its route until it is done. Shared by the brand video's
 * GpuAssist and the design editor's voice-over.
 */
const POLL_MS = 2_500, POLL_MAX_MS = 150_000;
/** A scene job with no picture after this long (no node online) is drawn on the labelled fallback instead, as in the studio. */
export const FALLBACK_AFTER_MS = 45_000;
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export const accessHeaders = (access: string) => ({ "content-type": "application/json", ...(access.trim() ? { "x-lumeo-access": access.trim() } : {}) });

/**
 * Polls a job route until it is done; answers its last read. Stops when `alive()` turns false. `slow` runs once after
 * FALLBACK_AFTER_MS and may end the wait.
 */
export async function until<T extends { done?: boolean; error?: string; retry?: string }>(url: (id: string) => string, first: string, alive: () => boolean, slow?: () => Promise<T | null>): Promise<T & { id: string }> {
  const start = Date.now();
  let id = first, asked = !slow;
  while (alive() && Date.now() - start < POLL_MAX_MS) {
    if (!asked && Date.now() - start >= FALLBACK_AFTER_MS) {
      asked = true;
      const r = await slow!();
      if (r) return { ...r, id };
    }
    await sleep(POLL_MS);
    const s = (await (await fetch(url(id), { cache: "no-store" })).json()) as T;
    if (s.error) throw new Error(s.error);
    if (s.retry) id = s.retry;
    else if (s.done) return { ...s, id };
  }
  throw new Error("The GPU nodes did not finish in time. Try again.");
}

export type AssistResult = { done?: boolean; error?: string; status?: string; text?: string | null; audioUrl?: string | null; explorer?: string | null; note?: string | null };

/** A voice-over or a shorter sentence through /api/video/assist, polled until done. */
export async function assist(body: { kind: "voice" | "shorter"; sentence: string; template?: string; voice?: string }, access: string, alive: () => boolean): Promise<AssistResult & { id: string }> {
  const res = await fetch("/api/video/assist", { method: "POST", headers: accessHeaders(access), body: JSON.stringify(body) });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error ?? `assist answered ${res.status}`);
  const s = await until<AssistResult>((id) => `/api/video/assist/${id}`, j.id, alive);
  return { ...s, explorer: s.explorer ?? j.explorer ?? null };
}
