/**
 * The X scheduler queue (src/app/x, src/server/x): item shape, the state machine and the time helpers. Pure, so the
 * page and the cron runner share it.
 *
 *   queued ──claim──▶ posting ──▶ posted
 *     ▲                  │  ╲
 *     └── retry (backoff)┘   ╲──▶ failed (out of tries, or X may have posted: never retried on its own)
 *   queued | failed ──edit──▶ queued        queued | failed ──cancel──▶ canceled
 *
 * Each item carries the owner's idempotency key (one item per compose, however often the form is sent) and its
 * progress: the X ids of the posts already made. A retry carries on after the last recorded post, so a thread never
 * posts the same line twice.
 */
export type XStatus = "queued" | "posting" | "posted" | "failed" | "canceled";
export type XPost = { text: string; media: string[] };
export type XProgress = { tweetIds: string[]; media: Record<string, { id: string; at: number; ready: boolean }> };
export type XItem = {
  id: string;
  idem: string;
  status: XStatus;
  runAt: number;
  posts: XPost[];
  attempts: number;
  nextTryAt: number;
  leaseUntil: number;
  error: string | null;
  progress: XProgress;
  createdAt: number;
  updatedAt: number;
  postedAt: number | null;
};

export const MAX_POSTS = 10;
export const MAX_MEDIA = 4;
export const MAX_TRIES = 5;
export const LEASE_MS = 10 * 60_000;
export const HOUR = 3_600_000;
export const DEFAULT_GAP_MS = 3 * HOUR;
/** X keeps an uploaded media id for 24 hours; reuse one only well inside that. */
export const MEDIA_REUSE_MS = 20 * HOUR;

/** 5 min, 15 min, 45 min, 2 h 15 min: the cron runs every 30 minutes (src/lib/cron.ts), so a try happens at the first run after its wait. */
export const backoffMs = (attempt: number) => Math.min(5 * 60_000 * 3 ** Math.max(0, attempt - 1), 3 * HOUR);

export const editable = (s: XStatus) => s === "queued" || s === "failed";

/** The owner's compose, checked at the trust boundary. Returns the posts or a reason. */
export function cleanPosts(raw: unknown): XPost[] | string {
  if (!Array.isArray(raw) || !raw.length) return "at least one post";
  if (raw.length > MAX_POSTS) return `at most ${MAX_POSTS} posts in a thread`;
  const posts: XPost[] = [];
  for (const p of raw) {
    const text = typeof p?.text === "string" ? p.text.replace(/\r\n/g, "\n") : "";
    const media = Array.isArray(p?.media) ? p.media : [];
    if (text.length > 4000) return "a post is longer than 4,000 characters";
    if (!text.trim() && !media.length) return "a post has no text and no media";
    if (media.length > MAX_MEDIA || media.some((m: unknown) => typeof m !== "string" || !/^[a-z0-9-]{8,64}$/.test(m))) return `up to ${MAX_MEDIA} media per post`;
    posts.push({ text, media });
  }
  return posts;
}

export function newItem(id: string, idem: string, runAt: number, posts: XPost[], now: number): XItem {
  return { id, idem, status: "queued", runAt, posts, attempts: 0, nextTryAt: runAt, leaseUntil: 0, error: null, progress: { tweetIds: [], media: {} }, createdAt: now, updatedAt: now, postedAt: null };
}

/** An edit (time and/or posts) before the item posts. A failed item goes back to the queue with fresh tries. */
export function edited(item: XItem, change: { runAt?: number; posts?: XPost[] }, now: number): XItem | string {
  if (!editable(item.status)) return `can't edit a ${item.status} item`;
  if (item.progress.tweetIds.length && change.posts) return "part of this thread is already on X: only the time can change";
  const runAt = change.runAt ?? item.runAt;
  return { ...item, ...change, runAt, status: "queued", attempts: 0, nextTryAt: runAt, error: null, updatedAt: now };
}

export function canceled(item: XItem, now: number): XItem | string {
  if (!editable(item.status)) return `can't cancel a ${item.status} item`;
  return { ...item, status: "canceled", updatedAt: now };
}

/** Whether the runner may pick this item up now. */
export const isDue = (i: XItem, now: number) =>
  (i.status === "queued" && i.runAt <= now && i.nextTryAt <= now) || (i.status === "posting" && i.leaseUntil <= now);

/** The next item to work on: the oldest due one. */
export const nextDue = (items: XItem[], now: number) => items.filter((i) => isDue(i, now)).sort((a, b) => a.runAt - b.runAt || a.createdAt - b.createdAt)[0] ?? null;

/** When the minimum gap after the last post lets a new main post go (a thread already started is not held). */
export function gapOpensAt(item: XItem, lastPostedAt: number | null, gapMs: number) {
  if (item.progress.tweetIds.length || lastPostedAt == null) return 0;
  return lastPostedAt + gapMs;
}

export const claimed = (i: XItem, now: number): XItem => ({ ...i, status: "posting", leaseUntil: now + LEASE_MS, updatedAt: now });
export const posted = (i: XItem, now: number): XItem => ({ ...i, status: "posted", postedAt: now, error: null, leaseUntil: 0, updatedAt: now });

/** A failed try: back to the queue with backoff, or failed for good when out of tries or when a retry could double post. */
export function afterError(i: XItem, reason: string, now: number, opts: { retry: boolean; retryAfterMs?: number }): XItem {
  const attempts = i.attempts + 1;
  if (!opts.retry || attempts >= MAX_TRIES) return { ...i, status: "failed", attempts, error: reason, leaseUntil: 0, updatedAt: now };
  return { ...i, status: "queued", attempts, error: reason, nextTryAt: now + Math.max(backoffMs(attempts), opts.retryAfterMs ?? 0), leaseUntil: 0, updatedAt: now };
}

/** Wait for X to finish processing a video: stays `posting`, picked up again when the lease runs out. */
export const waiting = (i: XItem, now: number, ms: number): XItem => ({ ...i, leaseUntil: now + Math.max(ms, 30_000), updatedAt: now });

/** Times: the owner writes WIB, the audience reads Eastern. */
export const WIB = "Asia/Jakarta";
export const ET = "America/New_York";

export function fmtIn(ms: number, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
}

/** "2026-12-12T20:00" read as WIB (UTC+7, no daylight time) → epoch ms. */
export function fromWibInput(v: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}:00+07:00`);
  return Number.isNaN(t) ? null : t;
}

export function toWibInput(ms: number) {
  return new Date(ms + 7 * HOUR).toISOString().slice(0, 16);
}

/** The posting window: 20:00 to 23:00 WIB (8 to 11 AM Eastern in winter). */
export const WINDOW_WIB = { from: 20, to: 23 };

/**
 * The first slot from now in the 20:00-23:00 WIB window, on the hour, at least `gapMs` from every queued or posted
 * item. Looks 14 days ahead.
 */
export function suggestSlot(items: XItem[], now: number, gapMs: number): number | null {
  const taken = items.filter((i) => i.status !== "canceled" && i.status !== "failed").map((i) => i.postedAt ?? i.runAt);
  const day0 = Date.parse(`${toWibInput(now).slice(0, 10)}T00:00:00+07:00`);
  for (let d = 0; d < 14; d++) {
    for (let h = WINDOW_WIB.from; h <= WINDOW_WIB.to; h++) {
      const t = day0 + d * 24 * HOUR + h * HOUR;
      if (t > now + 5 * 60_000 && taken.every((x) => Math.abs(x - t) >= gapMs)) return t;
    }
  }
  return null;
}
