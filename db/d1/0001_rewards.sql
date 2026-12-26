-- Cloudflare D1 (binding DB): sign-in, points, Pixel share, its $LUMEO credits and the vault job, kept apart
-- from Neon so a problem there does not stop them. Times are milliseconds, amounts are text (wei does not fit an integer).
-- Apply: npx wrangler d1 migrations apply lumeo --remote
create table auth_nonces (nonce text primary key, expires_at integer not null);
create table sessions (token_hash text primary key, wallet text not null, expires_at integer not null);

create table points (kind text not null, ref text not null, wallet text not null, points integer not null, at integer not null, primary key (kind, ref));
create index points_wallet on points (wallet, kind, at);
create index points_at on points (kind, at);

create table pixel_jobs (id text primary key, kind text not null, input text not null, chat text, reply_to integer, status text not null default 'queued', wallet text, thumb text, check_of text, gpu text, claimed_at integer, done_at integer, at integer not null);
create index pixel_jobs_open on pixel_jobs (status, at);
create index pixel_jobs_wallet on pixel_jobs (wallet, done_at);
create index pixel_jobs_done on pixel_jobs (done_at);
create index pixel_jobs_claimed on pixel_jobs (claimed_at);
create table pixel_library (id text primary key, slug text not null, kind text not null, scene text not null, colors text not null, key text not null, type text not null, wallet text not null, picks integer not null default 0, at integer not null);
create index pixel_library_slug on pixel_library (slug, picks desc, at desc);
create table pixel_rounds (round integer primary key, drawings integer not null, wallets integer not null, total text not null, tx text, at integer not null);

create table vault_meta (key text primary key, value text not null);
create table vault_holders (address text primary key, balance text not null, since integer not null, accum text not null, min_balance text not null);
create table vault_epochs (epoch integer primary key, state text not null, updated_at integer not null);
create table vault_contracts (address text primary key, is_contract integer not null);
create table vault_rules (id integer primary key autoincrement, multiplier integer not null, min_lumeo text not null, from_epoch integer not null, issued_at text not null, signer text not null, message text not null, signature text not null unique);
