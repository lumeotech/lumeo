-- Hubs (update 27): a project's official brand page at /b/<slug>. src/server/hub/store.ts also creates this table on
-- first use, so running this file by hand is optional. key_hash is the SHA-256 of the owner key (the key never leaves
-- the owner's browser except to sign in an edit); content holds the kit (with the logo), links and checked posts.
create table if not exists lumeo_hubs (
  slug text primary key,
  domain text not null unique,
  key_hash text not null,
  content jsonb not null,
  verified_at timestamptz not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
