import type { Drawing } from "../../lib/pixel-rewards.ts";
import type { RewardStore } from "../pixel-rewards/run.ts";
import { rows, type D1 } from "./sql.ts";

/** Credited hours and each hour's pictures on D1; `nodes` adds the pictures GPU nodes drew for Lumeo that hour. */
export const roundsOn = (db: D1, nodes: (from: Date, to: Date) => Promise<Drawing[]>): RewardStore => ({
  async last() { const r = await rows(db, "select max(round) r from pixel_rounds"); return r[0]?.r == null ? null : Number(r[0].r); },
  async save(r) { await rows(db, "insert into pixel_rounds (round, drawings, wallets, total, tx, at) values (?, ?, ?, ?, ?, ?) on conflict (round) do nothing", r.round, r.drawings, r.wallets, r.total, r.tx, Date.now()); },
  async drawings(from, to) {
    const own = await rows(db, "select p.ref, p.wallet, j.thumb from points p left join pixel_jobs j on j.id = p.ref where p.kind = 'pixel' and p.at >= ? and p.at < ? order by p.ref", from.getTime(), to.getTime());
    return [...own.map((r) => ({ id: String(r.ref), wallet: String(r.wallet), thumb: r.thumb == null ? null : String(r.thumb) })), ...(await nodes(from, to))];
  },
});
