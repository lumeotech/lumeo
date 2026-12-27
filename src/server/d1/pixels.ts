import { LEASE_SECONDS } from "../../lib/pixels.ts";
import type { Drawn, JobRow, PixelStore } from "../pixels/service.ts";
import { rows, type D1, type Row } from "./sql.ts";

const text = (v: unknown) => (v == null ? null : String(v));
const iso = (v: unknown) => new Date(Number(v)).toISOString();
const row = (r: Row): JobRow => ({
  id: String(r.id), kind: r.kind as JobRow["kind"], input: JSON.parse(String(r.input)) as JobRow["input"], chat: text(r.chat), replyTo: r.reply_to == null ? null : Number(r.reply_to),
  status: r.status as JobRow["status"], wallet: text(r.wallet), thumb: text(r.thumb), checkOf: text(r.check_of), at: iso(r.at), gpu: text(r.gpu),
});
const one = (r: Row[]) => (r[0] ? row(r[0]) : null);

/** Keeps an answer for `ms` in this isolate. Only the value is kept: a Worker can't await another request's promise. */
export function remember(ms: number, now = Date.now) {
  let at = -Infinity, value = 0;
  return async (get: () => Promise<number>) => { if (now() - at >= ms) { value = await get(); at = now(); } return value; };
}

/** The Pixel share queue on D1. D1 runs one statement at a time, so a claim never gives one job to two holders.
 *  `daily` keeps the day's count: it reads a row per picture, and the free plan reads 5 million a day. */
export const pixelsOn = (db: D1, daily: ReturnType<typeof remember> = (get) => get()): PixelStore => ({
  add: async (j) => { await rows(db, "insert into pixel_jobs (id, kind, input, chat, reply_to, check_of, at) values (?, ?, ?, ?, ?, ?, ?)", j.id, j.kind, JSON.stringify(j.input), j.chat, j.replyTo, j.checkOf, Date.now()); },
  claim: async (wallet) => one(await rows(db, `update pixel_jobs set status = 'running', wallet = ?, claimed_at = ? where id = (
    select j.id from pixel_jobs j where (j.status = 'queued' or (j.status = 'running' and j.claimed_at < ?))
      and (j.check_of is null or (select o.wallet from pixel_jobs o where o.id = j.check_of) is not ?)
    order by j.check_of is not null, j.at limit 1) returning *`, wallet, Date.now(), Date.now() - LEASE_SECONDS * 1000, wallet)),
  get: async (id) => one(await rows(db, "select * from pixel_jobs where id = ?", id)),
  finish: async (id, wallet, thumb) => one(await rows(db, "update pixel_jobs set status = 'done', thumb = ?, done_at = ? where id = ? and wallet = ? and status = 'running' returning *", thumb, Date.now(), id, wallet)),
  setStatus: async (ids, status) => { await rows(db, "update pixel_jobs set status = ? where id in (select value from json_each(?))", status, JSON.stringify(ids)); },
  // The chat is only kept until its file is sent.
  forget: async (id) => { await rows(db, "update pixel_jobs set chat = null, reply_to = null where id = ?", id); },
  expire: async (minutes) => (await rows(db, "update pixel_jobs set status = 'failed' where status in ('queued', 'running') and at < ? returning *", Date.now() - minutes * 60_000)).map(row),
  toGpu: async (id, gpu) => { await rows(db, "update pixel_jobs set status = 'gpu', gpu = ? where id = ?", gpu, id); },
  onGpu: async () => (await rows(db, "select * from pixel_jobs where status = 'gpu' order by at limit 10")).map(row),
  async mine(wallet, n) {
    const [list, total] = await Promise.all([
      rows(db, "select id, kind, input ->> '$.name' brand, check_of, status, done_at from pixel_jobs where wallet = ? and done_at is not null order by done_at desc limit ?", wallet, n),
      rows(db, "select count(*) n from pixel_jobs where wallet = ? and done_at is not null", wallet),
    ]);
    return { total: Number(total[0]?.n ?? 0), rows: list.map((r): Drawn => ({ id: String(r.id), kind: r.kind as Drawn["kind"], brand: String(r.brand ?? ""), check: !!r.check_of, status: r.status as Drawn["status"], doneAt: iso(r.done_at) })) };
  },
  doneSince: async (since) => Number((await rows(db, "select count(*) n from pixel_jobs where status = 'done' and done_at >= ?", since.getTime()))[0]?.n ?? 0),
  async status() {
    const now = Date.now();
    const r = (await rows(db, `select (select count(*) from pixel_jobs where status = 'queued') queued,
      (select count(distinct wallet) from pixel_jobs where claimed_at > ?) sharers`, now - 180_000))[0];
    const doneToday = await daily(() => this.doneSince(new Date(now - 86_400_000)));
    return { queued: Number(r?.queued ?? 0), sharers: Number(r?.sharers ?? 0), doneToday };
  },
});
