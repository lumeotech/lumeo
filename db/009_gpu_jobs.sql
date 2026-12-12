-- Studio background jobs on GPU nodes (src/server/compute/store.ts, which also creates this on first use).
-- key: SHA-256 of the exact job params, so a verified job is reused for the same request. team: a short hash of the
-- access code that filed it (daily quota; upscale jobs, key "up:<job id>", are not counted). output_sha256: Lumeo's own hash of the verified output, shown on the receipt.
create table if not exists lumeo_gpu_jobs (
  id text primary key,
  key text not null,
  team text not null,
  params jsonb not null,
  status text not null,
  output_url text,
  output_sha256 text,
  note text,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  retry_of text,
  retried_as text,
  upscaled_as text
);
create index if not exists lumeo_gpu_jobs_key on lumeo_gpu_jobs (key) where status = 'verified';
create index if not exists lumeo_gpu_jobs_created on lumeo_gpu_jobs (created_at);
