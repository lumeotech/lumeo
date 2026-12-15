/** Taste votes with storage, holder access and points passed in, so it is tested without them. */
import { POINTS, TASTE_A_DAY } from "../../lib/points.ts";
import { pairKey } from "../../lib/taste.ts";

export type TasteStore = {
  /** Visible community design ids, a random handful. */
  sample(n: number): Promise<string[]>;
  /** Pairs this wallet has already judged, of the ones asked. */
  judged(wallet: string, pairs: string[]): Promise<Set<string>>;
  visible(ids: string[]): Promise<number>;
  /** One vote per wallet and pair: false when it was already in. */
  put(wallet: string, winner: string, loser: string): Promise<boolean>;
  votesSince(wallet: string, since: Date): Promise<number>;
};
export type TasteDeps = { store: TasteStore; access: (wallet: string) => Promise<boolean>; award: (ref: string, wallet: string, points: number) => Promise<unknown>; now?: () => Date };
type Fail = { ok: false; status: number; error: string };
const fail = (status: number, error: string): Fail => ({ ok: false, status, error });
const ID = /^[\w-]{1,40}$/;

/** Two designs this wallet has not judged against each other yet, or null when it has judged every pair it was shown. */
export async function nextPair(wallet: string | null, s: TasteStore): Promise<[string, string] | null> {
  const ids = await s.sample(12);
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < ids.length; i += 2) pairs.push([ids[i], ids[i + 1]]);
  for (let i = 1; i + 1 < ids.length; i += 2) pairs.push([ids[i], ids[i + 1]]);
  if (!wallet) return pairs[0] ?? null;
  const done = await s.judged(wallet, pairs.map(([a, b]) => pairKey(a, b)));
  return pairs.find(([a, b]) => !done.has(pairKey(a, b))) ?? null;
}

export async function judge(wallet: string, winner: unknown, loser: unknown, d: TasteDeps): Promise<{ ok: true; counted: boolean; points: number } | Fail> {
  if (typeof winner !== "string" || typeof loser !== "string" || !ID.test(winner) || !ID.test(loser) || winner === loser) return fail(400, "Pick one of the two designs.");
  if (!(await d.access(wallet))) return fail(403, "Taste votes are for holders: 1,000,000 $LUMEO in the signed-in wallet.");
  if ((await d.store.visible([winner, loser])) !== 2) return fail(404, "One of those designs is not in the gallery any more.");
  const now = d.now?.() ?? new Date(), since = new Date(now.getTime() - 86_400_000);
  const before = await d.store.votesSince(wallet, since);
  if (!(await d.store.put(wallet, winner, loser))) return { ok: true, counted: false, points: 0 };
  const points = before < TASTE_A_DAY ? POINTS.taste : 0;
  if (points) await d.award(`${wallet}:${pairKey(winner, loser)}`, wallet, points);
  return { ok: true, counted: true, points };
}
