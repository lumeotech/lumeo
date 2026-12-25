/**
 * New pushes on claimed pages: a page claimed through a repo, or whose team links one, is read on every timed run. Its
 * example post then says the newest change, and a team with Telegram connected gets the new ones as drafts. Nothing is
 * posted for anyone.
 */
import { esc } from "../../lib/telegram.ts";
import { CRON_MINUTES } from "../../lib/cron.ts";
import { SITE } from "../../lib/proof.ts";
import { repoPosts, repoUrl, type RepoPost } from "../../lib/repo-posts.ts";
import { github } from "../hub/record.ts";
import { say, type Telegram } from "../telegram/alarm.ts";

export type PushPage = { token: string; name: string; repo: string; chat: string | null };
export type PushStore = {
  getState(k: string): Promise<string | null>;
  setState(k: string, v: string): Promise<void>;
  setAlarm(brand: string, chat: string | null): Promise<void>;
  /** Claimed pages that follow a repo. */
  pushPages(): Promise<PushPage[]>;
};
/** `known`: every release and commit seen so far in the window, so only a new one is news. */
type Saved = { repo: string; known: string[]; posts: RepoPost[] };
const key = (token: string) => `push:${token}`;
const PAGES = 8, KEEP = 3, WINDOW = 20;

/** The newest changes kept for a page, and the repo they came from. A page that changed its repo starts over. */
export async function pushesOf(store: Pick<PushStore, "getState">, token: string, repo: string | null): Promise<RepoPost[]> {
  const s = repo ? JSON.parse((await store.getState(key(token))) ?? "null") as Saved | null : null;
  return s && s.repo === repo ? s.posts : [];
}

export const studioUrl = (text: string) => `${SITE}/studio?text=${encodeURIComponent(text)}`;
export function pushMessage(p: Pick<PushPage, "name" | "repo">, posts: RepoPost[]): string {
  return [
    `<b>New on GitHub for ${esc(p.name)}</b>`,
    ...posts.map((x) => `<code>${esc(x.text)}</code>\n<a href="${esc(studioUrl(x.text))}">Make the post</a> or <a href="${esc(x.url)}">see the change</a>`),
    `From <a href="${repoUrl(p.repo)}">${esc(p.repo)}</a>. Nothing is posted until you do it.`,
  ].join("\n\n");
}

export async function pushTick(d: { store: PushStore; fetch: typeof fetch; githubToken?: string | null; telegram: Telegram | null; now?: () => Date }): Promise<{ read: number; fresh: number; told: number }> {
  const now = d.now?.() ?? new Date(), all = await d.store.pushPages();
  // Eight pages a run, the next eight in the next run.
  const from = all.length > PAGES ? (Math.floor(now.getTime() / (CRON_MINUTES * 60_000)) * PAGES) % all.length : 0;
  const due = [...all.slice(from), ...all.slice(0, from)].slice(0, PAGES);
  let read = 0, fresh = 0, told = 0;
  await Promise.all(due.map(async (p) => {
    const at = now.toISOString();
    const ships = (await Promise.all((["releases", "commits"] as const).map((w) => github(p.repo, w, p.token, at, d, WINDOW)))).flat();
    if (!ships.length) return; // GitHub did not answer, or the repo is empty: what is kept stays
    read++;
    const had = JSON.parse((await d.store.getState(key(p.token))) ?? "null") as Saved | null, before = had?.repo === p.repo ? new Set(had.known) : null;
    const news = before ? repoPosts(ships.filter((s) => !before.has(s.id) && now.getTime() - Date.parse(s.at) < 3 * 86_400_000), p.name, KEEP) : [];
    if (before && ships.every((s) => before.has(s.id))) return;
    if (news.length && p.chat && d.telegram) {
      const text = pushMessage(p, news);
      let r = await say(d.telegram, p.chat, text);
      if (r.movedTo) { await d.store.setAlarm(p.token, r.movedTo); r = await say(d.telegram, r.movedTo, text); }
      if (r.gone) await d.store.setAlarm(p.token, null);
      else if (!r.ok) return; // told on the next run
      if (r.ok) told += news.length;
    }
    fresh += news.length;
    await d.store.setState(key(p.token), JSON.stringify({ repo: p.repo, known: ships.map((s) => s.id), posts: repoPosts(ships, p.name, KEEP) } satisfies Saved));
  }));
  return { read, fresh, told };
}
