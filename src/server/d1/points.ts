import { noStanding, type Standing } from "../../lib/points.ts";
import type { PointStore } from "../points/store.ts";
import { rows, type D1, type Row } from "./sql.ts";

const SUMS = "wallet, sum(points) total, sum(case kind when 'pixel' then points else 0 end) pixel, sum(case kind when 'watch' then points else 0 end) watch, sum(case kind when 'taste' then points else 0 end) taste";
const standing = (r: Row): Standing => ({ wallet: String(r.wallet), total: Number(r.total), pixel: Number(r.pixel), watch: Number(r.watch), taste: Number(r.taste) });

/** Points on D1. */
export const pointsOn = (db: D1): PointStore => ({
  add: async (kind, ref, wallet, points) => (await rows(db, "insert into points (kind, ref, wallet, points, at) values (?, ?, ?, ?, ?) on conflict do nothing returning ref", kind, ref, wallet, points, Date.now())).length > 0,
  take: async (kind, ref) => { await rows(db, "delete from points where kind = ? and ref = ?", kind, ref); },
  since: async (wallet, kind, since) => Number((await rows(db, "select count(*) n from points where wallet = ? and kind = ? and at >= ?", wallet, kind, since.getTime()))[0]?.n ?? 0),
  board: async (n, since) => (await rows(db, `select ${SUMS} from points where at >= ? group by wallet order by total desc, min(at) limit ?`, since?.getTime() ?? 0, n)).map(standing),
  async of(wallet) {
    const r = await rows(db, `select ${SUMS} from points where wallet = ? group by wallet`, wallet);
    return r[0] ? standing(r[0]) : noStanding(wallet);
  },
});
