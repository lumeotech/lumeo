-- Pixel share: a job no holder drew goes to a GPU node; this is its GPU job id (src/server/pixels/store.ts also adds it on first use).
alter table lumeo_pixel_jobs add column if not exists gpu text;
