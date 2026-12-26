import type { AccountStore } from "../account/service.ts";
import { rows, stmt, type D1 } from "./sql.ts";

/** Sign-in on D1: nonces and sessions. The wallet itself is the account id. */
export const sessionsOn = (db: D1): Omit<AccountStore, "data" | "putData"> => ({
  async putNonce(nonce, expiresAt) {
    // Old nonces and sessions go here, so the tables stay small without a cron job.
    const now = Date.now();
    await db.batch([
      stmt(db, "delete from auth_nonces where expires_at < ?", now),
      stmt(db, "delete from sessions where expires_at < ?", now),
      stmt(db, "insert into auth_nonces (nonce, expires_at) values (?, ?)", nonce, expiresAt),
    ]);
  },
  async takeNonce(nonce, now) {
    const r = await rows(db, "delete from auth_nonces where nonce = ? returning expires_at", nonce);
    return !!r[0] && Number(r[0].expires_at) > now;
  },
  accountFor: async (wallet) => wallet,
  async putSession(hash, wallet, expiresAt) { await rows(db, "insert into sessions (token_hash, wallet, expires_at) values (?, ?, ?)", hash, wallet, expiresAt); },
  async session(hash, now) {
    const r = await rows(db, "select wallet from sessions where token_hash = ? and expires_at > ?", hash, now);
    return r[0] ? { accountId: String(r[0].wallet), wallet: String(r[0].wallet) } : null;
  },
  async dropSession(hash) { await rows(db, "delete from sessions where token_hash = ?", hash); },
});
