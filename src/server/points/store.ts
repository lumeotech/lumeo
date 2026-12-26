import "server-only";
import { noStanding, type PointKind, type Standing } from "@/lib/points";
import { d1 } from "@/server/d1";
import { pointsOn } from "@/server/d1/points";

export type PointStore = {
  /** One award per kind and ref (a job, a report, a vote): false when it was already given. */
  add(kind: PointKind, ref: string, wallet: string, points: number): Promise<boolean>;
  /** Takes an award back (a pixel job that a second render disagreed with). */
  take(kind: PointKind, ref: string): Promise<void>;
  since(wallet: string, kind: PointKind, since: Date): Promise<number>;
  /** The top wallets, counting points from `since` on (all of them without it). */
  board(n: number, since?: Date): Promise<Standing[]>;
  of(wallet: string): Promise<Standing>;
};

/** `next dev` keeps points in memory. */
const g = globalThis as { __lumeoPoints?: Map<string, { kind: PointKind; wallet: string; points: number; at: number }> };
function devStore(): PointStore {
  const m = (g.__lumeoPoints ??= new Map());
  const sum = (wallet: string, since = 0) => [...m.values()].filter((p) => p.wallet === wallet && p.at >= since).reduce((s, p) => ({ ...s, total: s.total + p.points, [p.kind]: s[p.kind] + p.points }), noStanding(wallet));
  return {
    add: async (kind, ref, wallet, points) => (m.has(`${kind}:${ref}`) ? false : (m.set(`${kind}:${ref}`, { kind, wallet, points, at: Date.now() }), true)),
    take: async (kind, ref) => { m.delete(`${kind}:${ref}`); },
    since: async (wallet, kind, since) => [...m.values()].filter((p) => p.wallet === wallet && p.kind === kind && p.at >= since.getTime()).length,
    board: async (n, since) => [...new Set([...m.values()].filter((p) => !since || p.at >= since.getTime()).map((p) => p.wallet))].map((w) => sum(w, since?.getTime())).sort((a, b) => b.total - a.total).slice(0, n),
    of: async (wallet) => sum(wallet),
  };
}

/** Points in Cloudflare D1 (db/d1). Null without it. */
export function pointStore(): PointStore | null {
  const db = d1();
  return db ? pointsOn(db) : process.env.NODE_ENV === "development" ? devStore() : null;
}
