import "server-only";
import { neon } from "@neondatabase/serverless";
import { utcDay } from "@/lib/ai-budget";
import { countedChain } from "@/lib/token-link";

let made: Promise<unknown> | null = null;

/**
 * Adds one to today's count of kits read from a contract address on `chain` (db/019_token_kits.sql). Only the day, the
 * chain and the count are kept. Without DATABASE_URL, or when the database fails, nothing is counted: the kit is
 * never held up by this.
 */
export async function countTokenKit(chain: string, now = new Date()): Promise<void> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return;
  try {
    const sql = neon(url);
    made ??= sql`create table if not exists lumeo_token_kits (day date not null, chain text not null, kits integer not null, primary key (day, chain))`.catch((e) => { made = null; throw e; });
    await made;
    await sql`insert into lumeo_token_kits (day, chain, kits) values (${utcDay(now)}, ${countedChain(chain)}, 1) on conflict (day, chain) do update set kits = lumeo_token_kits.kits + 1`;
  } catch { /* a count is not worth an error */ }
}
