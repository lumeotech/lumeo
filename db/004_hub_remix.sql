-- Remix (update 28): community posts and memes made with a Hub's kit, waiting for (pending) or approved by the Hub's
-- owner. Rejected ones are deleted. src/server/hub/store.ts also creates this on first use. No sender address is kept.
create table if not exists lumeo_hub_remix (
  id text primary key,
  slug text not null,
  text text not null,
  format text not null,
  credit text not null,
  tx text,
  figure text,
  image text,
  status text not null,
  created_at timestamptz not null default now()
);
create index if not exists lumeo_hub_remix_slug on lumeo_hub_remix (slug, status, created_at);
