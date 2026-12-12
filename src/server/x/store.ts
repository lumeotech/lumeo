import { neon } from "@neondatabase/serverless";
import { DEFAULT_GAP_MS, isDue, type XItem, type XStatus } from "../../lib/x-queue.ts";
import type { SealedTokens } from "./oauth.ts";

/**
 * Where the X scheduler keeps its state: Neon (DATABASE_URL, tables in db/011_x_scheduler.sql, also made on first
 * use), or memory for tests and `next dev` without a database. One connected account (the owner's), the OAuth states
 * in flight, the queue, the settings, and the media waiting to post (in 4 MB base64 chunks, deleted once posted).
 */
export type XAccount = SealedTokens & { userId: string; username: string; name: string; connectedAt: number };
export type XMedia = { id: string; mime: string; size: number; chunks: number; createdAt: number };

export interface XStore {
  account(): Promise<XAccount | null>;
  saveAccount(a: XAccount): Promise<void>;
  deleteAccount(): Promise<void>;
  putState(state: string, verifier: string, at: number): Promise<void>;
  /** Reads and deletes a state: each is good once. */
  takeState(state: string): Promise<{ state: string; verifier: string; at: number } | null>;
  items(limit: number): Promise<XItem[]>;
  active(): Promise<XItem[]>;
  item(id: string): Promise<XItem | null>;
  /** Adds the item, or returns the one already filed under the same idempotency key. */
  insert(item: XItem): Promise<XItem>;
  /** Writes the item; with `onlyIf`, only while its stored status is one of those. */
  save(item: XItem, onlyIf?: XStatus[]): Promise<boolean>;
  /** Takes a due item for posting (queued → posting), atomically: false if someone else did, or it is not due. */
  claim(id: string, now: number, leaseUntil: number): Promise<boolean>;
  lastPostedAt(): Promise<number | null>;
  gapMs(): Promise<number>;
  setGapMs(ms: number): Promise<void>;
  putMedia(m: XMedia): Promise<void>;
  putChunk(id: string, index: number, b64: string): Promise<void>;
  media(id: string): Promise<XMedia | null>;
  chunk(id: string, index: number): Promise<string | null>;
  dropMedia(ids: string[]): Promise<void>;
  /** Media older than `before` that no queued, posting or failed item uses. */
  dropStaleMedia(before: number): Promise<void>;
}

const usesMedia = (items: XItem[], id: string) => items.some((i) => ["queued", "posting", "failed"].includes(i.status) && i.posts.some((p) => p.media.includes(id)));

export function memoryStore(): XStore {
  let acct: XAccount | null = null;
  let gap = DEFAULT_GAP_MS;
  const states = new Map<string, { state: string; verifier: string; at: number }>();
  const items = new Map<string, XItem>();
  const media = new Map<string, XMedia>();
  const chunks = new Map<string, string>();
  const c = <T,>(v: T): T => structuredClone(v);
  return {
    account: async () => c(acct),
    saveAccount: async (a) => { acct = c(a); },
    deleteAccount: async () => { acct = null; },
    putState: async (state, verifier, at) => { states.set(state, { state, verifier, at }); },
    takeState: async (s) => { const v = states.get(s) ?? null; states.delete(s); return v; },
    items: async (limit) => [...items.values()].sort((a, b) => b.runAt - a.runAt).slice(0, limit).map(c),
    active: async () => [...items.values()].filter((i) => i.status === "queued" || i.status === "posting").map(c),
    item: async (id) => c(items.get(id) ?? null),
    insert: async (item) => {
      const same = [...items.values()].find((i) => i.idem === item.idem);
      if (same) return c(same);
      items.set(item.id, c(item));
      return c(item);
    },
    save: async (item, onlyIf) => {
      const cur = items.get(item.id);
      if (!cur || (onlyIf && !onlyIf.includes(cur.status))) return false;
      items.set(item.id, c(item));
      return true;
    },
    claim: async (id, now, leaseUntil) => {
      const cur = items.get(id);
      if (!cur || !isDue(cur, now)) return false;
      items.set(id, { ...cur, status: "posting", leaseUntil, updatedAt: now });
      return true;
    },
    lastPostedAt: async () => {
      const times = [...items.values()].map((i) => i.postedAt).filter((t): t is number => t != null);
      return times.length ? Math.max(...times) : null;
    },
    gapMs: async () => gap,
    setGapMs: async (ms) => { gap = ms; },
    putMedia: async (m) => { media.set(m.id, c(m)); },
    putChunk: async (id, i, b64) => { chunks.set(`${id}:${i}`, b64); },
    media: async (id) => c(media.get(id) ?? null),
    chunk: async (id, i) => chunks.get(`${id}:${i}`) ?? null,
    dropMedia: async (ids) => {
      for (const id of ids) {
        const m = media.get(id);
        for (let i = 0; m && i < m.chunks; i++) chunks.delete(`${id}:${i}`);
        media.delete(id);
      }
    },
    async dropStaleMedia(before) {
      const all = [...items.values()];
      await this.dropMedia([...media.values()].filter((m) => m.createdAt < before && !usesMedia(all, m.id)).map((m) => m.id));
    },
  };
}

type Row = Record<string, unknown>;
const num = (v: unknown) => (v == null ? null : Number(v));
const toItem = (r: Row): XItem => ({
  id: String(r.id), idem: String(r.idem), status: r.status as XStatus, runAt: Number(r.run_at), posts: r.posts as XItem["posts"],
  attempts: Number(r.attempts), nextTryAt: Number(r.next_try_at), leaseUntil: Number(r.lease_until), error: (r.error as string) ?? null,
  progress: r.progress as XItem["progress"], createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), postedAt: num(r.posted_at),
});

export const SCHEMA = [
  `create table if not exists lumeo_x_account (one boolean primary key default true check (one), user_id text not null, username text not null, name text not null, access_enc text not null, refresh_enc text, expires_at bigint not null, connected_at bigint not null)`,
  `create table if not exists lumeo_x_oauth_state (state text primary key, verifier text not null, at bigint not null)`,
  `create table if not exists lumeo_x_queue (id text primary key, idem text not null unique, status text not null, run_at bigint not null, posts jsonb not null, attempts integer not null, next_try_at bigint not null, lease_until bigint not null, error text, progress jsonb not null, created_at bigint not null, updated_at bigint not null, posted_at bigint)`,
  `create index if not exists lumeo_x_queue_status on lumeo_x_queue (status, run_at)`,
  `create table if not exists lumeo_x_settings (key text primary key, value text not null)`,
  `create table if not exists lumeo_x_media (id text primary key, mime text not null, size bigint not null, chunks integer not null, created_at bigint not null)`,
  `create table if not exists lumeo_x_media_chunk (media_id text not null, idx integer not null, data text not null, primary key (media_id, idx))`,
];

export function neonStore(url: string): XStore {
  const sql = neon(url);
  let made: Promise<unknown> | null = null;
  const ready = () => (made ??= sql.transaction(SCHEMA.map((s) => sql.query(s))).catch((e) => { made = null; throw e; }));
  const q = async (text: string, params: unknown[] = []) => { await ready(); return (await sql.query(text, params)) as Row[]; };
  const itemParams = (i: XItem) => [i.id, i.idem, i.status, i.runAt, JSON.stringify(i.posts), i.attempts, i.nextTryAt, i.leaseUntil, i.error, JSON.stringify(i.progress), i.createdAt, i.updatedAt, i.postedAt];

  return {
    async account() {
      const [r] = await q(`select * from lumeo_x_account`);
      return r ? { userId: String(r.user_id), username: String(r.username), name: String(r.name), accessEnc: String(r.access_enc), refreshEnc: (r.refresh_enc as string) ?? null, expiresAt: Number(r.expires_at), connectedAt: Number(r.connected_at) } : null;
    },
    async saveAccount(a) {
      await q(
        `insert into lumeo_x_account (one, user_id, username, name, access_enc, refresh_enc, expires_at, connected_at) values (true, $1, $2, $3, $4, $5, $6, $7)
         on conflict (one) do update set user_id = $1, username = $2, name = $3, access_enc = $4, refresh_enc = $5, expires_at = $6, connected_at = $7`,
        [a.userId, a.username, a.name, a.accessEnc, a.refreshEnc, a.expiresAt, a.connectedAt],
      );
    },
    async deleteAccount() { await q(`delete from lumeo_x_account`); },
    async putState(state, verifier, at) {
      await q(`delete from lumeo_x_oauth_state where at < $1`, [at - 3_600_000]);
      await q(`insert into lumeo_x_oauth_state (state, verifier, at) values ($1, $2, $3)`, [state, verifier, at]);
    },
    async takeState(state) {
      const [r] = await q(`delete from lumeo_x_oauth_state where state = $1 returning *`, [state]);
      return r ? { state: String(r.state), verifier: String(r.verifier), at: Number(r.at) } : null;
    },
    items: async (limit) => (await q(`select * from lumeo_x_queue order by run_at desc limit $1`, [limit])).map(toItem),
    active: async () => (await q(`select * from lumeo_x_queue where status in ('queued', 'posting')`)).map(toItem),
    async item(id) { const [r] = await q(`select * from lumeo_x_queue where id = $1`, [id]); return r ? toItem(r) : null; },
    async insert(i) {
      const [r] = await q(
        `insert into lumeo_x_queue (id, idem, status, run_at, posts, attempts, next_try_at, lease_until, error, progress, created_at, updated_at, posted_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) on conflict (idem) do nothing returning *`,
        itemParams(i),
      );
      if (r) return toItem(r);
      const [same] = await q(`select * from lumeo_x_queue where idem = $1`, [i.idem]);
      return toItem(same);
    },
    async save(i, onlyIf) {
      const rows = await q(
        `update lumeo_x_queue set status = $3, run_at = $4, posts = $5, attempts = $6, next_try_at = $7, lease_until = $8, error = $9, progress = $10, updated_at = $12, posted_at = $13
         where id = $1 and idem = $2 and ($11::text[] is null or status = any($11::text[])) returning id`,
        [...itemParams(i).slice(0, 10), onlyIf ?? null, i.updatedAt, i.postedAt],
      );
      return rows.length > 0;
    },
    async claim(id, now, leaseUntil) {
      const rows = await q(
        `update lumeo_x_queue set status = 'posting', lease_until = $3, updated_at = $2
         where id = $1 and ((status = 'queued' and run_at <= $2 and next_try_at <= $2) or (status = 'posting' and lease_until <= $2)) returning id`,
        [id, now, leaseUntil],
      );
      return rows.length > 0;
    },
    async lastPostedAt() { const [r] = await q(`select max(posted_at) as t from lumeo_x_queue`); return num(r?.t); },
    async gapMs() {
      const [r] = await q(`select value from lumeo_x_settings where key = 'gap_ms'`);
      return r ? Number(r.value) : DEFAULT_GAP_MS;
    },
    async setGapMs(ms) { await q(`insert into lumeo_x_settings (key, value) values ('gap_ms', $1) on conflict (key) do update set value = $1`, [String(ms)]); },
    async putMedia(m) {
      await q(`insert into lumeo_x_media (id, mime, size, chunks, created_at) values ($1, $2, $3, $4, $5) on conflict (id) do nothing`, [m.id, m.mime, m.size, m.chunks, m.createdAt]);
    },
    async putChunk(id, i, b64) {
      await q(`insert into lumeo_x_media_chunk (media_id, idx, data) values ($1, $2, $3) on conflict (media_id, idx) do update set data = $3`, [id, i, b64]);
    },
    async media(id) {
      const [r] = await q(`select * from lumeo_x_media where id = $1`, [id]);
      return r ? { id: String(r.id), mime: String(r.mime), size: Number(r.size), chunks: Number(r.chunks), createdAt: Number(r.created_at) } : null;
    },
    async chunk(id, i) { const [r] = await q(`select data from lumeo_x_media_chunk where media_id = $1 and idx = $2`, [id, i]); return r ? String(r.data) : null; },
    async dropMedia(ids) {
      if (!ids.length) return;
      await q(`delete from lumeo_x_media_chunk where media_id = any($1::text[])`, [ids]);
      await q(`delete from lumeo_x_media where id = any($1::text[])`, [ids]);
    },
    async dropStaleMedia(before) {
      const stale = await q(
        `select m.id from lumeo_x_media m where m.created_at < $1 and not exists (
           select 1 from lumeo_x_queue x where x.status in ('queued', 'posting', 'failed') and x.posts::text like '%"' || m.id || '"%')`,
        [before],
      );
      await this.dropMedia(stale.map((r) => String(r.id)));
    },
  };
}

let dev: XStore | null = null;
/** Neon with DATABASE_URL; memory in `next dev` without it; otherwise null (the scheduler answers "not set up"). */
export function xStore(env: Record<string, string | undefined> = process.env): XStore | null {
  const url = env.DATABASE_URL?.trim();
  if (url) return neonStore(url);
  return env.NODE_ENV === "development" ? (dev ??= memoryStore()) : null;
}
