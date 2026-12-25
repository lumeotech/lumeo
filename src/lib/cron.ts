/**
 * How often the Cron Trigger runs (wrangler.jsonc "triggers"; tests/cron.test.ts compares the two). Not more often: the
 * database sleeps after 5 idle minutes and its free plan covers about 13 awake hours a day, so a 5-minute cron kept it
 * awake all day and used up the month in 17 days (2026-12-26).
 */
export const CRON_MINUTES = 30;

/** Seconds a copy of what only the cron changes stays right: until 5 minutes into the next run, when that run is done. */
export const untilNextRun = (now = Date.now()) => {
  const s = CRON_MINUTES * 60, into = (Math.floor(now / 1000) - 300) % s;
  return s - into;
};
