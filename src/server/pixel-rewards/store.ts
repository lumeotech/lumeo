import "server-only";
import { neon } from "@neondatabase/serverless";
import { GpuNodeError, getJob } from "@/lib/gpunode";
import { nodeDrawing, type Drawing } from "@/lib/pixel-rewards";
import type { RewardStore } from "./run.ts";

let ready: Promise<unknown> | null = null;

/**
 * Which hours were credited (db only, never served), and the hour's pictures: the Pixel share points rows, so a
 * picture counts exactly when it earned points (sent, within the day's 20, not taken back by a check), plus every
 * Lumeo job a GPU node verified that hour, credited to the node's owner (owner, 2026-12-23).
 */
export function rewardStore(): RewardStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  const sql = neon(url);
  ready ??= sql`create table if not exists lumeo_pixel_rounds (round int primary key, drawings int not null, wallets int not null, total text not null, tx text, at timestamptz not null default now())`.catch((e) => { ready = null; throw e; });
  return {
    last: async () => { await ready; const r = await sql`select max(round) r from lumeo_pixel_rounds`; return r[0]?.r == null ? null : Number(r[0].r); },
    save: async (r) => { await ready; await sql`insert into lumeo_pixel_rounds (round, drawings, wallets, total, tx) values (${r.round}, ${r.drawings}, ${r.wallets}, ${r.total}, ${r.tx}) on conflict (round) do nothing`; },
    drawings: async (from, to) => {
      await ready;
      const rows = await sql`select p.ref, p.wallet, j.thumb from lumeo_points p left join lumeo_pixel_jobs j on j.id = p.ref
        where p.kind = 'pixel' and p.at >= ${from.toISOString()} and p.at < ${to.toISOString()} order by p.ref`;
      const jobs = await sql`select id, output_sha256 from lumeo_gpu_jobs where status = 'verified' and ended_at >= ${from.toISOString()} and ended_at < ${to.toISOString()} order by id`;
      const nodes = await Promise.all(jobs.map(async (j) => nodeDrawing(
        // A job the network no longer knows is skipped; any other failure throws, so the hour is retried next tick.
        await getJob(String(j.id)).catch((e) => { if (e instanceof GpuNodeError && e.status === 404) return null; throw e; }),
        (j.output_sha256 as string) ?? null,
      )));
      return [...rows.map((r) => ({ id: String(r.ref), wallet: String(r.wallet), thumb: (r.thumb as string) ?? null })), ...nodes.filter((d): d is Drawing => !!d)];
    },
  };
}
