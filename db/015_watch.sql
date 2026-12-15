-- Brand watch reports (src/server/watch/store.ts): one per thing reported, so the first reporter keeps it.
create table if not exists lumeo_watch (id text primary key, key text not null unique, input text not null, wallet text not null, title text not null, detail text not null, status text not null default 'open', at timestamptz not null default now(), decided_at timestamptz);
