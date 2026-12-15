-- The Pixel share queue (src/server/pixels/store.ts). The chat is cleared once its file is sent; no picture is stored.
create table if not exists lumeo_pixel_jobs (id text primary key, kind text not null, input jsonb not null, chat text, reply_to bigint, status text not null default 'queued', wallet text, thumb text, check_of text, claimed_at timestamptz, done_at timestamptz, at timestamptz not null default now());
create index if not exists lumeo_pixel_jobs_open on lumeo_pixel_jobs (status, at);
