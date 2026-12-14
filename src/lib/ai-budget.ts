import { neon } from "@neondatabase/serverless";

/**
 * One daily budget for every model call on this deployment (the studio's AI, the agent, captions, translations, a
 * visitor's fallback background), so
 * the bill is bounded whatever the per-client limits miss. AI_DAILY_CALLS sets it (default 1,500 calls a UTC day; 0
 * turns the AI off). The count lives in Neon (table lumeo_ai_budget, db/007_ai_budget.sql, created on first use), so
 * every instance shares it. Without DATABASE_URL, or while the database cannot be reached, each instance counts on its
 * own against the same number, so there is still a ceiling.
 */
export const AI_DAILY_DEFAULT = 1500;

export function aiDailyLimit(env: Record<string, string | undefined> = process.env) {
  const raw = env.AI_DAILY_CALLS?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : AI_DAILY_DEFAULT;
}

/** Adds one call to the day's count and answers the new count. */
export type DayCounter = (day: string) => Promise<number>;

export function memoryCounter(): DayCounter {
  const days = new Map<string, number>();
  return async (day) => {
    for (const d of days.keys()) if (d !== day) days.delete(d);
    const n = (days.get(day) ?? 0) + 1;
    days.set(day, n);
    return n;
  };
}

export const utcDay = (now: Date) => now.toISOString().slice(0, 10);

/** Whether one more model call fits today's budget. The shared counter is used first; the local one if it fails. */
export async function takeAiCall(shared: DayCounter | null, local: DayCounter, limit: number, now = new Date()) {
  if (limit <= 0) return false;
  const day = utcDay(now);
  let n: number;
  try {
    n = shared ? await shared(day) : await local(day);
  } catch {
    n = await local(day);
  }
  return n <= limit;
}

let made: Promise<unknown> | null = null;

/** The Neon counter, or null without DATABASE_URL. */
export function neonCounter(): DayCounter | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  const sql = neon(url);
  return async (day) => {
    made ??= sql`create table if not exists lumeo_ai_budget (day date primary key, calls integer not null)`.catch((e) => { made = null; throw e; });
    await made;
    const rows = await sql`insert into lumeo_ai_budget (day, calls) values (${day}, 1) on conflict (day) do update set calls = lumeo_ai_budget.calls + 1 returning calls`;
    return Number(rows[0]?.calls ?? Infinity);
  };
}

const localBudget = memoryCounter();
/** One model call from today's shared budget: false when the day's limit is reached. */
export const takeModelCall = () => takeAiCall(neonCounter(), localBudget, aiDailyLimit());
