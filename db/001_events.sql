-- Opt-in studio events for training the layout ranker (see src/app/api/events/route.ts and scripts/train-ranker.mjs).
-- No logos, colors or sentences are stored: only layout features, choices and edit offsets.
create table if not exists lumeo_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  payload jsonb not null
);
create index if not exists lumeo_events_created_at on lumeo_events (created_at);

-- Keep a year of events at most:
-- delete from lumeo_events where created_at < now() - interval '365 days';

-- Export for training (one JSON object per line):
-- \copy (select payload from lumeo_events where kind = 'download' order by id) to 'events.jsonl'
