/** Brand watch reports, with the check, storage and points passed in so it is tested without the network. */
import { parseAsk, type Answer } from "../../lib/brand-check.ts";
import { POINTS } from "../../lib/points.ts";
import { REPORTS_A_DAY, watchKey, type WatchRow, type WatchStatus } from "../../lib/watch.ts";

export type WatchStore = {
  byKey(key: string): Promise<WatchRow | null>;
  add(row: WatchRow): Promise<boolean>;
  since(wallet: string, since: Date): Promise<number>;
  list(status: WatchStatus, n: number): Promise<WatchRow[]>;
  mine(wallet: string, n: number): Promise<WatchRow[]>;
  decide(id: string, status: "caught" | "dismissed"): Promise<WatchRow | null>;
};
export type WatchDeps = { store: WatchStore; check: (input: string) => Promise<Answer>; award: (ref: string, wallet: string, points: number) => Promise<unknown>; now?: () => Date; id?: () => string };
type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

/** "clean": the check shows it is the brand's own. "known": someone reported it first. "open": the report waits for the owner. */
export async function report(wallet: string, input: unknown, d: WatchDeps): Promise<{ ok: true; state: "clean" | "known" | "open"; answer: Answer; row: WatchRow | null } | Fail> {
  if (typeof input !== "string") return fail(400, "Paste a post, an X account, a website or a contract.");
  const ask = parseAsk(input);
  if ("error" in ask) return fail(400, ask.error);
  const now = d.now?.() ?? new Date();
  if ((await d.store.since(wallet, new Date(now.getTime() - 86_400_000))) >= REPORTS_A_DAY) return fail(429, `That is ${REPORTS_A_DAY} reports today. Send more tomorrow.`);
  const answer = await d.check(input);
  if (answer.tone === "good") return { ok: true, state: "clean", answer, row: null };
  const key = watchKey(ask), known = await d.store.byKey(key);
  if (known) return { ok: true, state: "known", answer, row: known };
  const row: WatchRow = { id: d.id?.() ?? crypto.randomUUID(), key, input: input.trim().slice(0, 300), wallet, title: answer.title, detail: answer.detail, status: "open", at: now.toISOString() };
  if (!(await d.store.add(row))) return { ok: true, state: "known", answer, row: await d.store.byKey(key) };
  return { ok: true, state: "open", answer, row };
}

/** The owner marks a report: caught gives the reporter the points once. */
export async function decide(id: unknown, status: unknown, d: WatchDeps): Promise<{ ok: true; row: WatchRow } | Fail> {
  if (typeof id !== "string" || (status !== "caught" && status !== "dismissed")) return fail(400, "Mark it caught or dismissed.");
  const row = await d.store.decide(id, status);
  if (!row) return fail(404, "There is no such report.");
  if (status === "caught") await d.award(row.id, row.wallet, POINTS.watch);
  return { ok: true, row };
}
