-- LumeoVault distributor job (src/server/vault). DRAFT: only needed once a LumeoVault is deployed and VAULT_ADDRESS is set.
-- Amounts are token base units (numeric(78,0) holds any uint256); times are unix seconds.

-- 'cursor': {"epoch": n, "block": "123", "anchor": {"block": "120", "t": 1800000000}}
create table if not exists vault_meta (
  key text primary key,
  value jsonb not null
);

-- Every wallet's running $LUMEO state for the epoch being indexed (vault.ts HolderState). Rebuilt at each epoch close.
create table if not exists vault_holders (
  address text primary key,
  balance numeric(78,0) not null,
  since bigint not null,
  accum numeric(78,0) not null,
  min_balance numeric(78,0) not null
);

-- Cache of which addresses are contracts (pools): they never count as holders.
create table if not exists vault_contracts (
  address text primary key,
  is_contract boolean not null
);

-- One row per epoch: what each step did (runner.ts EpochState). The split in state->'split' is the public record.
create table if not exists vault_epochs (
  epoch integer primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Signed rules (vault.ts ruleMessage): the holder minimum and the whitelist multiplier, each from the epoch after it
-- was signed. The latest one with from_epoch <= e applies to epoch e.
create table if not exists vault_rules (
  id bigserial primary key,
  multiplier integer not null,
  min_lumeo bigint not null,
  from_epoch integer not null,
  issued_at timestamptz not null,
  signer text not null,
  message text not null,
  signature text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists vault_rules_from_epoch on vault_rules (from_epoch);
