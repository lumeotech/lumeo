import "server-only";
import { LEASE_SECONDS } from "@/lib/pixels";
import { d1 } from "@/server/d1";
import { pixelsOn, remember } from "@/server/d1/pixels";
import type { Drawn, JobRow, PixelStore } from "./service";

/** `next dev` keeps the queue in memory. */
const g = globalThis as { __lumeoPixels?: Map<string, JobRow & { claimedAt: number; doneAt: number }> };
function devStore(): PixelStore {
  const m = (g.__lumeoPixels ??= new Map()), all = () => [...m.values()].sort((a, b) => a.at.localeCompare(b.at)), copy = (j: JobRow | undefined) => (j ? { ...j } : null);
  return {
    add: async (j) => { m.set(j.id, { ...j, status: "queued", wallet: null, thumb: null, at: new Date().toISOString(), claimedAt: 0, doneAt: 0 }); },
    claim: async (wallet) => {
      const j = [...all().filter((x) => !x.checkOf), ...all().filter((x) => x.checkOf)].find((x) => (x.status === "queued" || (x.status === "running" && x.claimedAt < Date.now() - LEASE_SECONDS * 1000)) && (!x.checkOf || m.get(x.checkOf)?.wallet !== wallet));
      if (!j) return null;
      Object.assign(j, { status: "running", wallet, claimedAt: Date.now() });
      return copy(j);
    },
    get: async (id) => copy(m.get(id)),
    finish: async (id, wallet, thumb) => { const j = m.get(id); if (!j || j.wallet !== wallet || j.status !== "running") return null; Object.assign(j, { status: "done", thumb, doneAt: Date.now() }); return copy(j); },
    setStatus: async (ids, status) => { for (const id of ids) { const j = m.get(id); if (j) j.status = status; } },
    forget: async (id) => { const j = m.get(id); if (j) Object.assign(j, { chat: null, replyTo: null }); },
    expire: async (minutes) => all().filter((j) => (j.status === "queued" || j.status === "running") && Date.parse(j.at) < Date.now() - minutes * 60_000).map((j) => (Object.assign(j, { status: "failed" }), { ...j })),
    toGpu: async (id, gpu) => { const j = m.get(id); if (j) Object.assign(j, { status: "gpu", gpu }); },
    onGpu: async () => all().filter((j) => j.status === "gpu").map((j) => ({ ...j })),
    doneSince: async (since) => all().filter((j) => j.status === "done" && j.doneAt >= since.getTime()).length,
    mine: async (wallet, n) => {
      const own = all().filter((j) => j.wallet === wallet && j.doneAt).reverse();
      return { total: own.length, rows: own.slice(0, n).map((j): Drawn => ({ id: j.id, kind: j.kind, brand: j.input.name, check: !!j.checkOf, status: j.status, doneAt: new Date(j.doneAt).toISOString() })) };
    },
    status: async () => ({ queued: all().filter((j) => j.status === "queued").length, sharers: new Set(all().filter((j) => j.claimedAt > Date.now() - 180_000).map((j) => j.wallet)).size, doneToday: all().filter((j) => j.status === "done" && j.doneAt > Date.now() - 86_400_000).length }),
  };
}

const daily = remember(5 * 60_000);

/** The Pixel share queue in Cloudflare D1 (db/d1). Null without it. */
export function pixelStore(): PixelStore | null {
  const db = d1();
  return db ? pixelsOn(db, daily) : process.env.NODE_ENV === "development" ? devStore() : null;
}
