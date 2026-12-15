-- Copycat radar: every new Pons launch and its call, and the picture fingerprints of Hub brands' X accounts (src/server/radar/store.ts also creates them on first use).
create table if not exists lumeo_radar_launches (token text primary key, data jsonb not null, at timestamptz not null, call text, verdict jsonb, checked_at timestamptz);
create index if not exists lumeo_radar_launches_at on lumeo_radar_launches (at desc);
create table if not exists lumeo_radar_marks (handle text primary key, hash text, at timestamptz not null);
