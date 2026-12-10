-- One daily budget for every model call on the deployment (src/lib/ai-budget.ts, AI_DAILY_CALLS, default 1500 a UTC
-- day). src/lib/ai-budget.ts also creates this on first use.
create table if not exists lumeo_ai_budget (
  day date primary key,
  calls integer not null
);
