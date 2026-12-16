import "server-only";
import { neon } from "@neondatabase/serverless";
import type { AccountStore, SessionRow } from "./service";

/**
 * Accounts in Neon (db/008_accounts.sql); the tables are created on first use, like the Hub tables. Without
 * DATABASE_URL, `next dev` keeps them in memory and production has no accounts (the routes answer 503).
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

export function accountStore(): AccountStore | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return process.env.NODE_ENV === "development" ? devStore() : null;
  // One store per request: a Neon call that hangs (seen 16 Dec, ~50s) fails after 10s instead of leaving the sign-in waiting.
  const sql = neon(url, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
  const tables = async () => {
    await sql`create table if not exists lumeo_auth_nonces (nonce text primary key, expires_at timestamptz not null)`;
    await sql`create table if not exists lumeo_accounts (id text primary key, wallet text not null unique, created_at timestamptz not null default now())`;
    await sql`create table if not exists lumeo_sessions (token_hash text primary key, account_id text not null, expires_at timestamptz not null, created_at timestamptz not null default now())`;
    await sql`create table if not exists lumeo_account_data (account_id text primary key, data jsonb not null, updated_at timestamptz not null default now())`;
  };
  const go = async () => { if (!ready) { await tables(); ready = true; } };
  const ts = (ms: number) => new Date(ms).toISOString();
  return {
    putNonce: async (n, exp) => {
      await go();
      // Old nonces and sessions go here, so the tables stay small without a cron job.
      await sql`delete from lumeo_auth_nonces where expires_at < now()`;
      await sql`delete from lumeo_sessions where expires_at < now()`;
      await sql`insert into lumeo_auth_nonces (nonce, expires_at) values (${n}, ${ts(exp)})`;
    },
    takeNonce: async (n, now) => { await go(); const r = await sql`delete from lumeo_auth_nonces where nonce = ${n} returning expires_at`; return !!r[0] && Date.parse(String(r[0].expires_at)) > now; },
    accountFor: async (w) => {
      await go();
      const id = `acc_${crypto.randomUUID()}`;
      const r = await sql`insert into lumeo_accounts (id, wallet) values (${id}, ${w}) on conflict (wallet) do update set wallet = excluded.wallet returning id`;
      return String(r[0].id);
    },
    putSession: async (h, accountId, exp) => { await go(); await sql`insert into lumeo_sessions (token_hash, account_id, expires_at) values (${h}, ${accountId}, ${ts(exp)})`; },
    session: async (h, now) => {
      await go();
      const r = await sql`select s.account_id, a.wallet from lumeo_sessions s join lumeo_accounts a on a.id = s.account_id where s.token_hash = ${h} and s.expires_at > ${ts(now)}`;
      return r[0] ? { accountId: String(r[0].account_id), wallet: String(r[0].wallet) } : null;
    },
    dropSession: async (h) => { await go(); await sql`delete from lumeo_sessions where token_hash = ${h}`; },
    data: async (id) => { await go(); const r = await sql`select data, updated_at from lumeo_account_data where account_id = ${id}`; return r[0] ? { data: r[0].data, updatedAt: Date.parse(String(r[0].updated_at)) } : null; },
    putData: async (id, data, now) => {
      await go();
      await sql`insert into lumeo_account_data (account_id, data, updated_at) values (${id}, ${JSON.stringify(data)}::jsonb, ${ts(now)}) on conflict (account_id) do update set data = excluded.data, updated_at = excluded.updated_at`;
    },
  };
}
