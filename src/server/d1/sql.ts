/** The part of Cloudflare's D1 the stores use, so tests can run the same SQL on node:sqlite. */
export type Row = Record<string, unknown>;
export type Stmt = { bind(...v: unknown[]): Stmt; all(): Promise<{ results: Row[] }> };
export type D1 = { prepare(sql: string): Stmt; batch(list: Stmt[]): Promise<unknown> };

export const stmt = (db: D1, sql: string, ...v: unknown[]) => (v.length ? db.prepare(sql).bind(...v) : db.prepare(sql));
export const rows = async (db: D1, sql: string, ...v: unknown[]) => (await stmt(db, sql, ...v).all()).results;
