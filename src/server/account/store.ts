import "server-only";
import { neon } from "@neondatabase/serverless";
import { d1 } from "@/server/d1";
import { sessionsOn } from "@/server/d1/sessions";
import type { AccountStore, SessionRow } from "./service";

/**
 * Accounts: sign-in in Cloudflare D1 (db/d1), saved kits in Neon (db/008_accounts.sql). Without D1, `next dev` keeps
 * both in memory and production has no accounts (the routes answer 503).
 */
type Mem = { nonces: Map<string, number>; accounts: Map<string, string>; sessions: Map<string, SessionRow & { exp: number }>; data: Map<string, { data: unknown; updatedAt: number }> };
// On globalThis: next dev builds each route on its own, so a module-level map would differ between /nonce and /verify.
const g = globalThis as { __lumeoAccounts?: Mem };
function devStore(): AccountStore {
  const m = (g.__lumeoAccounts ??= { nonces: new Map(), accounts: new Map(), sessions: new Map(), data: new Map() });
  return {
    putNonce: async (n, exp) => { m.nonces.set(n, exp); },
    takeNonce: async (n, now) => { const exp = m.nonces.get(n); m.nonces.delete(n); return exp !== undefined && exp > now; },
    accountFor: async (w) => { if (!m.accounts.has(w)) m.accounts.set(w, `acc_${crypto.randomUUID()}`); return m.accounts.get(w)!; },
    putSession: async (h, accountId, exp) => { const wallet = [...m.accounts].find(([, id]) => id === accountId)![0]; m.sessions.set(h, { accountId, wallet, exp }); },
    session: async (h, now) => { const s = m.sessions.get(h); return s && s.exp > now ? { accountId: s.accountId, wallet: s.wallet } : null; },
    dropSession: async (h) => { m.sessions.delete(h); },
    data: async (id) => structuredClone(m.data.get(id) ?? null),
    putData: async (id, data, now) => { m.data.set(id, { data: structuredClone(data), updatedAt: now }); },
  };
}

// A flag, not a shared promise: on Workers a request awaiting a promise another request started can hang for good.
let ready = false;

/** Saved kits and templates, in Neon by wallet: they survive the move of sign-in to D1, and wait while Neon is down. */
function savedData(): Pick<AccountStore, "data" | "putData"> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) { const off = async (): Promise<never> => { throw new Error("no storage for account data"); }; return { data: off, putData: off }; }
  // A Neon call that hangs (seen 16 Dec, ~50s) fails after 10s.
  const sql = neon(url, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
  const go = async () => {
    if (ready) return;
    await sql`create table if not exists lumeo_accounts (id text primary key, wallet text not null unique, created_at timestamptz not null default now())`;
    await sql`create table if not exists lumeo_account_data (account_id text primary key, data jsonb not null, updated_at timestamptz not null default now())`;
    ready = true;
  };
  return {
    data: async (wallet) => {
      await go();
      const r = await sql`select d.data, d.updated_at from lumeo_account_data d join lumeo_accounts a on a.id = d.account_id where a.wallet = ${wallet}`;
      return r[0] ? { data: r[0].data, updatedAt: Date.parse(String(r[0].updated_at)) } : null;
    },
    putData: async (wallet, data, now) => {
      await go();
      const id = (await sql`insert into lumeo_accounts (id, wallet) values (${`acc_${crypto.randomUUID()}`}, ${wallet}) on conflict (wallet) do update set wallet = excluded.wallet returning id`)[0].id;
      await sql`insert into lumeo_account_data (account_id, data, updated_at) values (${id}, ${JSON.stringify(data)}::jsonb, ${new Date(now).toISOString()}) on conflict (account_id) do update set data = excluded.data, updated_at = excluded.updated_at`;
    },
  };
}

export function accountStore(): AccountStore | null {
  const db = d1();
  return db ? { ...sessionsOn(db), ...savedData() } : process.env.NODE_ENV === "development" ? devStore() : null;
}
