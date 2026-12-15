-- Holder points (src/server/points/store.ts): one award per kind and ref, so a job, a report or a vote pays once.
create table if not exists lumeo_points (kind text not null, ref text not null, wallet text not null, points int not null, at timestamptz not null default now(), primary key (kind, ref));
create index if not exists lumeo_points_wallet on lumeo_points (wallet, kind, at);
