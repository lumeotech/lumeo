import type { HolderState } from "../../lib/vault.ts";
import type { BlockRef, EpochState, Meter, Rule, VaultStore } from "../vault/runner.ts";
import { rows, stmt, type D1, type Row, type Stmt } from "./sql.ts";

type CursorJson = { epoch?: number; block?: string; anchor?: { block: string; t: number } };

// One JSON parameter instead of one per value: D1 takes at most 100 parameters a statement.
const holderJson = (m: Map<string, HolderState>) => JSON.stringify([...m].map(([a, s]) => [a.toLowerCase(), s.balance.toString(), s.since, s.accum.toString(), s.min.toString()]));
const UPSERT_HOLDERS = `insert into vault_holders (address, balance, since, accum, min_balance)
  select value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4 from json_each(?) where true
  on conflict (address) do update set balance = excluded.balance, since = excluded.since, accum = excluded.accum, min_balance = excluded.min_balance`;
const MERGE_CURSOR = `insert into vault_meta (key, value) values ('cursor', ?)
  on conflict (key) do update set value = json_patch(vault_meta.value, excluded.value)`;
const SAVE_EPOCH = `insert into vault_epochs (epoch, state, updated_at) values (?, ?, ?)
  on conflict (epoch) do update set state = excluded.state, updated_at = excluded.updated_at`;

/** The LumeoVault distributor's store on D1. Each query or batch (one transaction) counts on the tick's Meter. */
export function vaultOn(db: D1, meter: Meter): VaultStore {
  const q = (sql: string, ...v: unknown[]) => { meter.spend(); return rows(db, sql, ...v); };
  const tx = async (list: Stmt[]) => { meter.spend(); await db.batch(list); };
  const cursor = (c: CursorJson) => stmt(db, MERGE_CURSOR, JSON.stringify(c));
  const epoch = (e: number, s: EpochState) => stmt(db, SAVE_EPOCH, e, JSON.stringify(s), Date.now());
  return {
    async cursor() {
      const v = JSON.parse(String((await q("select value from vault_meta where key = 'cursor'"))[0]?.value ?? "{}")) as CursorJson;
      return { epoch: v.epoch ?? null, block: v.block != null ? BigInt(v.block) : null, anchor: v.anchor ? { block: BigInt(v.anchor.block), t: v.anchor.t } : null };
    },
    epoch: async (e) => JSON.parse(String((await q("select state from vault_epochs where epoch = ?", e))[0]?.state ?? "{}")) as EpochState,
    saveEpoch: async (e, s) => { await q(SAVE_EPOCH, e, JSON.stringify(s), Date.now()); },
    async holders(addresses) {
      const list = addresses === "all" ? await q("select * from vault_holders") : await q("select * from vault_holders where address in (select value from json_each(?))", JSON.stringify(addresses));
      return new Map(list.map((r) => [String(r.address), { balance: BigInt(String(r.balance)), since: Number(r.since), accum: BigInt(String(r.accum)), min: BigInt(String(r.min_balance)) }]));
    },
    async saveIndex(changed, block) {
      await tx([...(changed.size ? [stmt(db, UPSERT_HOLDERS, holderJson(changed))] : []), cursor({ block: block.toString() })]);
    },
    async saveClose(e, s, next, anchor: BlockRef) {
      const block = anchor.block.toString();
      await tx([stmt(db, "delete from vault_holders"), stmt(db, UPSERT_HOLDERS, holderJson(next)), epoch(e, s), cursor({ epoch: e, block, anchor: { block, t: anchor.t } })]);
    },
    async finish(e, s) { await tx([epoch(e, s), cursor({ epoch: e + 1 })]); },
    async contractFlags(addresses) {
      const list = await q("select address, is_contract from vault_contracts where address in (select value from json_each(?))", JSON.stringify(addresses));
      return new Map(list.map((r) => [String(r.address), !!r.is_contract]));
    },
    async saveContractFlags(flags) {
      if (!flags.size) return;
      await q("insert into vault_contracts (address, is_contract) select value ->> 0, value ->> 1 from json_each(?) where true on conflict (address) do update set is_contract = excluded.is_contract",
        JSON.stringify([...flags].map(([a, c]) => [a.toLowerCase(), c ? 1 : 0])));
    },
    rules: async () => (await q("select multiplier, min_lumeo, from_epoch from vault_rules order by id")).map((r): Rule => ({ multiplier: Number(r.multiplier), minLumeo: Number(r.min_lumeo), fromEpoch: Number(r.from_epoch) })),
  };
}

export type SignedRule = Rule & { issuedAt: string; signer: string; message: string; signature: string };
/** Stores a verified rule. Returns false when the same signature was already stored. */
export const addRuleOn = async (db: D1, r: SignedRule) => (await rows(db,
  "insert into vault_rules (multiplier, min_lumeo, from_epoch, issued_at, signer, message, signature) values (?, ?, ?, ?, ?, ?, ?) on conflict (signature) do nothing returning id",
  r.multiplier, String(r.minLumeo), r.fromEpoch, r.issuedAt, r.signer.toLowerCase(), r.message, r.signature.toLowerCase())).length > 0;

/** The signed rules and the latest epochs, newest first. */
export async function recordOn(db: D1, limit: number): Promise<{ rules: Row[]; epochs: Row[] }> {
  const [rules, epochs] = await Promise.all([
    rows(db, "select multiplier, min_lumeo, from_epoch, issued_at, signer, message, signature from vault_rules order by id"),
    rows(db, "select epoch, state, updated_at from vault_epochs where epoch >= 0 order by epoch desc limit ?", limit),
  ]);
  return { rules, epochs: epochs.map((r) => ({ epoch: r.epoch, state: JSON.parse(String(r.state)), updated_at: new Date(Number(r.updated_at)).toISOString() })) };
}
