-- The owner's X scheduler (docs/x-scheduler.md, src/server/x/store.ts, which also creates these on first use).
-- Times are epoch milliseconds. Tokens are AES-256-GCM ciphertext (key: the X_TOKEN_KEY Worker secret), never plain.
create table if not exists lumeo_x_account (
  one boolean primary key default true check (one), user_id text not null, username text not null, name text not null,
  access_enc text not null, refresh_enc text, expires_at bigint not null, connected_at bigint not null
);
create table if not exists lumeo_x_oauth_state (state text primary key, verifier text not null, at bigint not null);
create table if not exists lumeo_x_queue (
  id text primary key, idem text not null unique, status text not null, run_at bigint not null, posts jsonb not null,
  attempts integer not null, next_try_at bigint not null, lease_until bigint not null, error text, progress jsonb not null,
  created_at bigint not null, updated_at bigint not null, posted_at bigint
);
create index if not exists lumeo_x_queue_status on lumeo_x_queue (status, run_at);
create table if not exists lumeo_x_settings (key text primary key, value text not null);
-- Media waiting to post, in 4 MB base64 chunks; deleted once posted or canceled, or after 3 days unused.
create table if not exists lumeo_x_media (id text primary key, mime text not null, size bigint not null, chunks integer not null, created_at bigint not null);
create table if not exists lumeo_x_media_chunk (media_id text not null, idx integer not null, data text not null, primary key (media_id, idx));
