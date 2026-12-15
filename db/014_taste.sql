-- Taste votes (src/server/taste/store.ts): one per wallet and pair of community designs.
create table if not exists lumeo_taste (wallet text not null, pair text not null, winner text not null, loser text not null, at timestamptz not null default now(), primary key (wallet, pair));
