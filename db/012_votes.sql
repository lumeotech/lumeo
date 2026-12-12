-- Holder votes: one per wallet and poll (the wallet's later choice replaces the earlier one), and the final counts,
-- written once after the poll closes. src/server/holders/store.ts also creates these on first use.
create table if not exists lumeo_votes (
  poll text not null,
  wallet text not null,
  choice text not null,
  at timestamptz not null default now(),
  primary key (poll, wallet)
);
create table if not exists lumeo_vote_results (
  poll text primary key,
  counts jsonb not null,
  at timestamptz not null default now()
);
