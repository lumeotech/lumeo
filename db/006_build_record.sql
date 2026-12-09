-- Build Record and Autopilot drafts (updates 27 and 30). src/server/hub/store.ts also creates these on first use.
-- Ships come from public sources only (GitHub releases and commits, contracts of the domain-verified deployer).
create table if not exists lumeo_hub_ships (
  id text not null, slug text not null, kind text not null, repo text, ref text not null, title text not null,
  url text not null, at timestamptz not null, seen_at timestamptz not null default now(), primary key (slug, id)
);
create table if not exists lumeo_hub_record_state (slug text primary key, refreshed_at timestamptz not null, claimed_at timestamptz, nonce bigint);
create table if not exists lumeo_hub_drafts (
  id text primary key, slug text not null, ship_id text not null, headline text not null, caption text not null,
  format text not null, source_url text not null, source_label text not null, status text not null, gpu jsonb not null,
  created_at timestamptz not null default now()
);
