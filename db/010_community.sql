-- Community designs: templates teams chose to share (a node tree in kit roles: no logo, colors, fonts, words or
-- pictures of the team), taken by anyone into their own My templates. src/server/community/store.ts also creates this
-- on first use and adds Lumeo's own designs once. Sharing needs a signed-in account (lumeo_accounts.id).
create table if not exists lumeo_community (
  id text primary key,
  account_id text not null,
  title text not null,
  tags text[] not null,
  type text not null,
  format text not null,
  credit text,
  hub text,
  template jsonb not null,
  uses int not null default 0,
  reports int not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists lumeo_community_new on lumeo_community (hidden, created_at desc);
create index if not exists lumeo_community_used on lumeo_community (hidden, uses desc);
create index if not exists lumeo_community_account on lumeo_community (account_id, created_at);
