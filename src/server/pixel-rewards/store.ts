import "server-only";
import { neon } from "@neondatabase/serverless";
import { GpuNodeError, getJob } from "@/lib/gpunode";
import { nodeDrawing, type Drawing } from "@/lib/pixel-rewards";
import { d1 } from "@/server/d1";
import { roundsOn } from "@/server/d1/rounds";
import type { RewardStore } from "./run.ts";

/** Every Lumeo job a GPU node verified in the hour, credited to the node's owner (owner, 2026-12-23). The jobs are in Neon. */
async function nodeDrawings(from: Date, to: Date): Promise<Drawing[]> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return [];
  // When Neon refuses every query (402) no node job can be filed either, so holders' drawings go ahead without any.
  const jobs = await neon(url)`select id, output_sha256 from lumeo_gpu_jobs where status = 'verified' and ended_at >= ${from.toISOString()} and ended_at < ${to.toISOString()} order by id`
    .catch((e) => { if (/HTTP status 402/.test(String(e))) return []; throw e; });
  const nodes = await Promise.all(jobs.map(async (j) => nodeDrawing(
    // A job the network no longer knows is skipped; any other failure throws, so the hour is retried next tick.
    await getJob(String(j.id)).catch((e) => { if (e instanceof GpuNodeError && e.status === 404) return null; throw e; }),
    (j.output_sha256 as string) ?? null,
  )));
  return nodes.filter((d): d is Drawing => !!d);
}

/**
 * Which hours were credited (db only, never served), and the hour's pictures: the Pixel share points rows, so a
 * picture counts exactly when it earned points (sent, within the day's 20, not taken back by a check), plus the
 * pictures GPU nodes drew.
 */
export function rewardStore(): RewardStore | null {
  const db = d1();
  return db && roundsOn(db, nodeDrawings);
}
