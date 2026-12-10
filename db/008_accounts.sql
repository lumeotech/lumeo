-- Accounts (update 37): optional wallet sign-in (EIP-4361, a signed message only). src/server/account/store.ts also
-- creates these on first use. A session keeps only the SHA-256 of its token; a nonce is deleted when used.
create table if not exists lumeo_auth_nonces (nonce text primary key, expires_at timestamptz not null);
create table if not exists lumeo_accounts (id text primary key, wallet text not null unique, created_at timestamptz not null default now());
create table if not exists lumeo_sessions (token_hash text primary key, account_id text not null, expires_at timestamptz not null, created_at timestamptz not null default now());
-- The account's kits (logos included), templates (geometry only, never a picture), recent exports and Hub links.
create table if not exists lumeo_account_data (account_id text primary key, data jsonb not null, updated_at timestamptz not null default now());
