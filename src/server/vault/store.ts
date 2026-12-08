import "server-only";
import { neon } from "@neondatabase/serverless";
import { LAUNCH_RULE, type HolderState } from "../../lib/vault.ts";
import type { BlockRef, EpochState, Meter, Rule, VaultStore } from "./runner.ts";

/**
 * Neon (Postgres over HTTPS) store for the LumeoVault distributor. Tables: db/002_vault.sql. Each query or transaction
 * is one HTTPS request, counted on the tick's Meter.
 */
export function vaultSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

type Row = Record<string, unknown>;
type CursorJson = { epoch?: number; block?: string; anchor?: { block: string; t: number } };

const holderArrays = (m: Map<string, HolderState>) => {
  const list = [...m];
  return [
    list.map(([a]) => a.toLowerCase()),
    list.map(([, s]) => s.balance.toString()),
    list.map(([, s]) => s.since),
    list.map(([, s]) => s.accum.toString()),
    list.map(([, s]) => s.min.toString()),
  ];
};
const UPSERT_HOLDERS = `insert into vault_holders (address, balance, since, accum, min_balance)
  select a, b::numeric, t, acc::numeric, m::numeric from unnest($1::text[], $2::text[], $3::bigint[], $4::text[], $5::text[]) as x(a, b, t, acc, m)
  on conflict (address) do update set balance = excluded.balance, since = excluded.since, accum = excluded.accum, min_balance = excluded.min_balance`;
const MERGE_CURSOR = `insert into vault_meta (key, value) values ('cursor', $1::jsonb)
  on conflict (key) do update set value = vault_meta.value || excluded.value`;
const SAVE_EPOCH = `insert into vault_epochs (epoch, state, updated_at) values ($1, $2::jsonb, now())
  on conflict (epoch) do update set state = excluded.state, updated_at = now()`;

export function vaultStore(meter: Meter): VaultStore {
  const sql = vaultSql();
  const q = async (text: string, params: unknown[] = []) => {
    meter.spend();
    return (await sql.query(text, params)) as Row[];
  };
  const tx = async (queries: [string, unknown[]][]) => {
    meter.spend();
    await sql.transaction(queries.map(([text, params]) => sql.query(text, params)));
  };

  return {
    async cursor() {
      const v = ((await q("select value from vault_meta where key = 'cursor'"))[0]?.value ?? {}) as CursorJson;
      return {
        epoch: v.epoch ?? null,
        block: v.block != null ? BigInt(v.block) : null,
        anchor: v.anchor ? { block: BigInt(v.anchor.block), t: v.anchor.t } : null,
      };
    },

    async epoch(e) {
      return ((await q("select state from vault_epochs where epoch = $1", [e]))[0]?.state ?? {}) as EpochState;
    },

    async saveEpoch(e, s) {
      await q(SAVE_EPOCH, [e, JSON.stringify(s)]);
    },

    async holders(addresses) {
      const rows =
        addresses === "all"
          ? await q("select address, balance::text, since, accum::text, min_balance::text from vault_holders")
          : await q("select address, balance::text, since, accum::text, min_balance::text from vault_holders where address = any($1::text[])", [addresses]);
      return new Map(
        rows.map((r) => [
          String(r.address),
          { balance: BigInt(String(r.balance)), since: Number(r.since), accum: BigInt(String(r.accum)), min: BigInt(String(r.min_balance)) },
        ]),
      );
    },

    async saveIndex(changed, block) {
      const queries: [string, unknown[]][] = [];
      if (changed.size) queries.push([UPSERT_HOLDERS, holderArrays(changed)]);
      queries.push([MERGE_CURSOR, [JSON.stringify({ block: block.toString() })]]);
      await tx(queries);
    },

    async saveClose(e, s, next, anchor: BlockRef) {
      await tx([
        ["delete from vault_holders", []],
        [UPSERT_HOLDERS, holderArrays(next)],
        [SAVE_EPOCH, [e, JSON.stringify(s)]],
        [MERGE_CURSOR, [JSON.stringify({ epoch: e, block: anchor.block.toString(), anchor: { block: anchor.block.toString(), t: anchor.t } })]],
      ]);
    },

    async finish(e, s) {
      await tx([
        [SAVE_EPOCH, [e, JSON.stringify(s)]],
        [MERGE_CURSOR, [JSON.stringify({ epoch: e + 1 })]],
      ]);
    },

    async contractFlags(addresses) {
      const rows = await q("select address, is_contract from vault_contracts where address = any($1::text[])", [addresses]);
      return new Map(rows.map((r) => [String(r.address), Boolean(r.is_contract)]));
    },

    async saveContractFlags(flags) {
      if (!flags.size) return;
      const list = [...flags];
      await q(
        `insert into vault_contracts (address, is_contract) select a, c from unnest($1::text[], $2::boolean[]) as x(a, c)
           on conflict (address) do update set is_contract = excluded.is_contract`,
        [list.map(([a]) => a.toLowerCase()), list.map(([, c]) => c)],
      );
    },

    async rules() {
      const rows = await q("select multiplier, min_lumeo::text, from_epoch from vault_rules order by id");
      return rows.map((r) => ({ multiplier: Number(r.multiplier), minLumeo: Number(r.min_lumeo), fromEpoch: Number(r.from_epoch) })) as Rule[];
    },
  };
}

/** Stores a verified rule. Returns false when the same signature was already stored. */
export async function addRule(r: Rule & { issuedAt: string; signer: string; message: string; signature: string }) {
  const rows = (await vaultSql().query(
    `insert into vault_rules (multiplier, min_lumeo, from_epoch, issued_at, signer, message, signature)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (signature) do nothing returning id`,
    [r.multiplier, r.minLumeo, r.fromEpoch, r.issuedAt, r.signer.toLowerCase(), r.message, r.signature.toLowerCase()],
  )) as Row[];
  return rows.length > 0;
}

/** Public record: the signed rules and the latest epochs (newest first), for anyone to recompute a payout. */
export async function vaultRecord(limit = 28) {
  const sql = vaultSql();
  const [rules, epochs] = await Promise.all([
    sql.query("select multiplier, min_lumeo::text as min_lumeo, from_epoch, issued_at, signer, message, signature from vault_rules order by id"),
    sql.query("select epoch, state, updated_at from vault_epochs where epoch >= 0 order by epoch desc limit $1", [limit]),
  ]);
  // The launch rule decides every epoch before the first signed rule's fromEpoch.
  return { launchRule: { minLumeo: LAUNCH_RULE.minLumeo, multiplier: LAUNCH_RULE.multiplier }, rules, epochs };
}
