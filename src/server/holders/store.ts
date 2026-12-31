import "server-only";
import { neon } from "@neondatabase/serverless";
import { PAPA_TOKEN } from "@/lib/holders";
import { SITE } from "@/lib/site";
import { rpcBatch } from "@/server/chain-hub/rpc";
import type { Vote, VoteStore } from "./service";

/** Votes in Neon (db/012_votes.sql, also created on first use); `next dev` without DATABASE_URL keeps them in memory. */
const g = globalThis as { __lumeoVotes?: { votes: Map<string, Vote & { poll: string }>; results: Map<string, Record<string, number>> } };
function devStore(): VoteStore {
  const m = (g.__lumeoVotes ??= { votes: new Map(), results: new Map() });
  return {
    votes: async (poll) => [...m.votes.values()].filter((v) => v.poll === poll).map(({ wallet, choice }) => ({ wallet, choice })),
    put: async (poll, v) => { m.votes.set(`${poll}:${v.wallet}`, { poll, ...v }); },
    result: async (poll) => m.results.get(poll) ?? null,
    putResult: async (poll, c) => { if (!m.results.has(poll)) m.results.set(poll, c); },
  };
}

let ready: Promise<unknown> | null = null;

export function voteStore(): VoteStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  const sql = neon(url);
  ready ??= (async () => {
    await sql`create table if not exists lumeo_votes (poll text not null, wallet text not null, choice text not null, at timestamptz not null default now(), primary key (poll, wallet))`;
    await sql`create table if not exists lumeo_vote_results (poll text primary key, counts jsonb not null, at timestamptz not null default now())`;
  })().catch((e) => { ready = null; throw e; });
  return {
    votes: async (poll) => { await ready; return (await sql`select wallet, choice from lumeo_votes where poll = ${poll}`).map((r) => ({ wallet: String(r.wallet), choice: String(r.choice) })); },
    put: async (poll, v) => { await ready; await sql`insert into lumeo_votes (poll, wallet, choice) values (${poll}, ${v.wallet}, ${v.choice}) on conflict (poll, wallet) do update set choice = excluded.choice, at = now()`; },
    result: async (poll) => { await ready; const r = await sql`select counts from lumeo_vote_results where poll = ${poll}`; return (r[0]?.counts as Record<string, number>) ?? null; },
    putResult: async (poll, c) => { await ready; await sql`insert into lumeo_vote_results (poll, counts) values (${poll}, ${JSON.stringify(c)}::jsonb) on conflict (poll) do nothing`; },
  };
}

/** $LUMEO balances in wei, in the order asked. Throws when any of them can't be read: a missing answer is not a zero. */
export async function lumeoBalances(wallets: string[]): Promise<bigint[]> {
  if (!SITE.contractAddress) throw new Error("the $LUMEO address is not set");
  return tokenBalances(SITE.contractAddress, wallets);
}

export const papaBalances = (wallets: string[]) => tokenBalances(PAPA_TOKEN, wallets);

async function tokenBalances(to: string, wallets: string[]): Promise<bigint[]> {
  const calls = wallets.map((w) => ({ method: "eth_call", params: [{ to, data: `0x70a08231${w.slice(2).toLowerCase().padStart(64, "0")}` }, "latest"] }));
  const out: unknown[] = [];
  for (let i = 0; i < calls.length; i += 20) out.push(...(await rpcBatch(calls.slice(i, i + 20)))); // the free RPC takes 20 a batch
  return out.map((x) => {
    if (typeof x !== "string" || !/^0x[0-9a-f]{1,64}$/i.test(x)) throw new Error("balance not read");
    return BigInt(x);
  });
}
