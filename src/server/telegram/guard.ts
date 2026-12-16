/**
 * The group guard, /official and the Monday message (src/lib/guard.ts has the rules). Storage and Telegram are passed in.
 */
import { guardText, officialReply, verdict, weekKey, weekText, type Week } from "../../lib/guard.ts";
import type { Standing } from "../../lib/points.ts";
import type { Reply } from "../../lib/telegram.ts";
import type { ChainStore } from "../chain-hub/service.ts";
import { say, type Telegram } from "./alarm.ts";

type GuardStore = Pick<ChainStore, "brandOfChat" | "project" | "alikesOf" | "getState" | "setState">;

// A group's brand, kept a few minutes per server: busy groups post many links.
const brandOf = new Map<string, { token: string | null; until: number }>();
async function brandOfChat(store: GuardStore, chat: string, now: number): Promise<string | null> {
  const hit = brandOf.get(chat);
  if (hit && hit.until > now) return hit.token;
  const token = await store.brandOfChat(chat);
  if (brandOf.size > 5000) brandOf.clear();
  brandOf.set(chat, { token, until: now + 600_000 });
  return token;
}

export const guardKey = (chat: string, now: Date) => `guard ${chat} ${weekKey(now)}`;

/** True when the message was removed. Admins' messages stay, and nothing is said unless Telegram removed it. */
export async function guard(bot: Telegram, store: GuardStore, m: { chat: string; id: number; from: number | null; text: string }, now: Date): Promise<boolean> {
  const token = await brandOfChat(store, m.chat, now.getTime());
  if (!token) return false;
  const p = await store.project(token);
  if (!p || p.status === "removed") return false;
  const brand = { token, name: p.team?.name ?? p.name, website: p.links.website };
  const v = verdict(m.text, brand, new Set((await store.alikesOf(token, 500)).map((a) => a.token)));
  if (!v) return false;
  if (m.from != null) {
    const who = await bot.call("getChatMember", { chat_id: m.chat, user_id: m.from });
    const status = (who.result as { status?: string } | undefined)?.status;
    if (!who.ok || status === "creator" || status === "administrator") return false;
  }
  if (!(await bot.call("deleteMessage", { chat_id: m.chat, message_id: m.id })).ok) return false;
  await say(bot, m.chat, guardText(brand, v));
  const k = guardKey(m.chat, now);
  await store.setState(k, String(Number((await store.getState(k)) ?? 0) + 1));
  return true;
}

/** /official with a contract, a $ticker, an @account or nothing (then the group's own brand). */
export async function official(store: Pick<ChainStore, "brandOfChat" | "project" | "projects" | "alikesOf" | "tokensOfX" | "tokensOfSymbol">, q: string | null, chat: string): Promise<Reply> {
  let token: string | null = null;
  if (!q) {
    token = await store.brandOfChat(chat);
    if (!token) return { text: "Send it with a contract, ticker or X account, like <code>/official $ORBIT</code>. In a group with Brand alarm on, <code>/official</code> alone names the group's own brand.", buttons: [] };
  } else if (/^0x[0-9a-f]{40}$/i.test(q)) token = q.toLowerCase();
  else {
    const word = q.replace(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i, "").replace(/^[@$]/, "");
    if (!/^\w{1,20}$/.test(word)) return officialReply(null, 0, q);
    const tokens = q.startsWith("@") || /x\.com|twitter\.com/i.test(q) ? await store.tokensOfX(word.toLowerCase()) : [...new Set([...(await store.tokensOfSymbol(word.toUpperCase())), ...(await store.tokensOfX(word.toLowerCase()))])];
    const rows = tokens.length ? await store.projects(tokens) : [];
    token = (rows.find((r) => r.claim && r.status !== "removed") ?? rows.find((r) => r.status !== "removed"))?.token ?? null;
  }
  const p = token ? await store.project(token) : null;
  if (!p || p.status === "removed") return officialReply(null, 0, q ?? "");
  return officialReply(p, p.claim ? (await store.alikesOf(p.token, 100)).length : 0, q ?? "");
}

export type WeekDeps = {
  store: Pick<ChainStore, "alarmChats" | "alikesOf" | "getState" | "setState">;
  bot: Telegram;
  drawn: (since: Date) => Promise<number>;
  /** The copycat radar's verdicts since then, chain-wide; null leaves the part out. */
  radar?: (since: Date) => Promise<import("../../lib/guard.ts").RadarWeek | null>;
  top: (since: Date) => Promise<Standing[]>;
};

/** Groups per run: a Worker run may open 50 connections, and one group takes five. */
const GROUPS_A_RUN = 8;

/** Sends each group with Brand alarm on its week, once per week, a few groups per run. Returns how many were sent. */
export async function sendWeek(d: WeekDeps, now: Date): Promise<number> {
  const wk = weekKey(now), since = new Date(now.getTime() - 7 * 86_400_000);
  const todo: { token: string; name: string; chat: string }[] = [];
  for (const g of await d.store.alarmChats()) {
    if (todo.length >= GROUPS_A_RUN) break;
    if (!(await d.store.getState(`week ${wk} ${g.chat}`))) todo.push(g);
  }
  if (!todo.length) return 0;
  const [drawn, top, radar] = await Promise.all([d.drawn(since), d.top(since), d.radar ? d.radar(since).catch(() => null) : null]);
  let sent = 0;
  for (const g of todo) {
    await d.store.setState(`week ${wk} ${g.chat}`, now.toISOString()); // first, so a slow run never sends twice
    const alikes = (await d.store.alikesOf(g.token, 50)).filter((a) => Date.parse(a.foundAt) >= since.getTime());
    const removed = Number((await d.store.getState(guardKey(g.chat, since))) ?? 0) + Number((await d.store.getState(guardKey(g.chat, now))) ?? 0);
    const w: Week = { name: g.name, alikes, removed, drawn, top, radar };
    if ((await say(d.bot, g.chat, weekText(w))).ok) sent++;
  }
  return sent;
}
