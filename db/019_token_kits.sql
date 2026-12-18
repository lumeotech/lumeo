-- Kits read from a contract address, counted per UTC day and chain (the chain trial, reports kept outside the repo).
-- Only the day, the chain (robinhood, base, bsc, solana or other) and a count: no address, wallet, IP or kit.
-- src/server/token-kits.ts also creates this on first use.
create table if not exists lumeo_token_kits (
  day date not null,
  chain text not null,
  kits integer not null,
  primary key (day, chain)
);
