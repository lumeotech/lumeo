import { isHolder, isPapaHolder, PAPA_EXTRA, type HolderView, type Poll, wholeTokens } from "../../lib/holders.ts";

/**
 * Holder access and the poll, with chain and storage passed in so it runs in tests. One wallet, one vote, changeable
 * until the poll closes. The balance is read when a vote is cast and once more for every voter when the poll closes, so
 * tokens passed from wallet to wallet count once.
 * Test wallets (HOLDER_TEST_WALLETS) get access without the balance. Their votes show to themselves and are in no count.
 */
export type Vote = { wallet: string; choice: string };
export type VoteStore = {
  votes(poll: string): Promise<Vote[]>;
  /** One row per wallet and poll; a second vote replaces the first. */
  put(poll: string, v: Vote): Promise<void>;
  result(poll: string): Promise<Record<string, number> | null>;
  /** Keeps the first result written, so two visitors closing the poll at once can't change it. */
  putResult(poll: string, counts: Record<string, number>): Promise<void>;
};
export type Deps = { store: VoteStore; balances: (wallets: string[]) => Promise<bigint[]>; poll: Poll; now?: () => number; testers?: Set<string> };
type Fail = { ok: false; status: number; error: string };

const count = (poll: Poll, votes: Vote[]) => Object.fromEntries(poll.options.map((o) => [o.id, votes.filter((v) => v.choice === o.id).length]));
/** The wallets in HOLDER_TEST_WALLETS: comma separated, any case. */
export const testWallets = (raw: string | undefined) => new Set((raw ?? "").split(",").map((w) => w.trim().toLowerCase()).filter((w) => /^0x[0-9a-f]{40}$/.test(w)));
const closed = (d: Deps) => (d.now?.() ?? Date.now()) >= Date.parse(d.poll.closesAt);

async function counts(d: Deps, all: Vote[]): Promise<Record<string, number> | null> {
  const votes = all.filter((v) => !d.testers?.has(v.wallet));
  if (!closed(d)) return count(d.poll, votes);
  const done = await d.store.result(d.poll.id);
  if (done) return done;
  try {
    const held = await d.balances(votes.map((v) => v.wallet));
    await d.store.putResult(d.poll.id, count(d.poll, votes.filter((_, i) => isHolder(held[i]))));
    return await d.store.result(d.poll.id);
  } catch {
    return null; // the chain can't be read: no result yet, the next visit tries again
  }
}

export async function view(wallet: string | null, d: Deps): Promise<HolderView> {
  const votes = await d.store.votes(d.poll.id);
  const wei = wallet ? await d.balances([wallet]).then((b) => b[0], () => null) : null;
  const testing = !!wallet && !!d.testers?.has(wallet);
  return {
    wallet, tokens: wei === null ? null : wholeTokens(wei), holder: testing || (wei !== null && isHolder(wei)), testing,
    poll: { id: d.poll.id, question: d.poll.question, closesAt: d.poll.closesAt, closed: closed(d), counts: await counts(d, votes), mine: votes.find((v) => v.wallet === wallet)?.choice ?? null },
  };
}

/** More use for a holder: false without a wallet, when the chain can't be read, or when `take` says the extra is used up. */
export async function extraUse(wallet: string | null, balances: Deps["balances"], take: () => boolean): Promise<boolean> {
  if (!wallet) return false;
  try { return isHolder((await balances([wallet]))[0]) && take(); } catch { return false; }
}

/** Extra free renders a day for a $PAPA holder: PAPA_EXTRA, or 0 without a wallet, under the minimum or when the chain can't be read. */
export async function papaExtra(wallet: string | null, balances: Deps["balances"]): Promise<number> {
  if (!wallet) return 0;
  try { return isPapaHolder((await balances([wallet]))[0]) ? PAPA_EXTRA : 0; } catch { return 0; }
}

export async function vote(wallet: string, choice: unknown, d: Deps): Promise<{ ok: true } | Fail> {
  const fail = (status: number, error: string): Fail => ({ ok: false, status, error });
  if (closed(d)) return fail(409, "This vote has closed.");
  if (typeof choice !== "string" || !d.poll.options.some((o) => o.id === choice)) return fail(400, "Pick one of the options.");
  if (!d.testers?.has(wallet)) {
    let wei: bigint;
    try { [wei] = await d.balances([wallet]); } catch { return fail(503, "The chain could not be read. Try again in a minute."); }
    if (!isHolder(wei)) return fail(403, "This wallet holds less than 1,000,000 $LUMEO.");
  }
  await d.store.put(d.poll.id, { wallet, choice });
  return { ok: true };
}
